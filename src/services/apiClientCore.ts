import type { ApiErrorResponse, ApiSuccessResponse } from '../types/medpilot';

export const DEFAULT_MEDPILOT_API_URL =
  'https://med-pilot-ai-v2.lovable.app/api/public/medpilot-api';

export class MedPilotApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: unknown;
  readonly isSessionExpired: boolean;
  readonly isConfigMissing: boolean;

  constructor(params: {
    message: string;
    status: number;
    code: string;
    requestId?: string;
    details?: unknown;
    isSessionExpired?: boolean;
    isConfigMissing?: boolean;
  }) {
    super(params.message);
    this.name = 'MedPilotApiError';
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
    this.details = params.details;
    this.isSessionExpired = Boolean(params.isSessionExpired);
    this.isConfigMissing = Boolean(params.isConfigMissing);
  }
}

export function buildMedPilotEndpointUrl(configuredUrl?: string): string {
  const candidate = (configuredUrl || DEFAULT_MEDPILOT_API_URL).trim().replace(/\/+$/, '');
  if (!candidate || candidate.includes('YOUR_PROJECT')) {
    throw new MedPilotApiError({
      message: 'Backend endpoint URL is not configured.',
      status: 0,
      code: 'BACKEND_NOT_CONFIGURED',
      isConfigMissing: true,
    });
  }
  return candidate;
}

export function buildApiHeaders(params: {
  accessToken?: string | null;
  acceptStream?: boolean;
  idempotencyKey?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: params.acceptStream ? 'text/event-stream, application/json' : 'application/json',
  };

  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }
  if (params.idempotencyKey) {
    headers['Idempotency-Key'] = params.idempotencyKey;
  }

  return headers;
}

export function buildDedupeKey(action: string, payload: unknown): string {
  const stablePayload = payload === undefined ? '' : JSON.stringify(payload);
  return `${action}::${stablePayload}`;
}

export function parseApiJsonEnvelope<T>(status: number, body: unknown): ApiSuccessResponse<T> {
  if (status === 401) {
    const errBody = body as Partial<ApiErrorResponse> | undefined;
    throw new MedPilotApiError({
      message: errBody?.error?.message || 'Your session has expired. Please sign in again.',
      status: 401,
      code: errBody?.error?.code || 'UNAUTHORIZED',
      requestId: errBody?.requestId,
      details: errBody?.error?.details,
      isSessionExpired: true,
    });
  }

  if (typeof body !== 'object' || body === null) {
    throw new MedPilotApiError({
      message: `Unexpected response from backend (HTTP ${status}).`,
      status,
      code: 'INVALID_RESPONSE',
    });
  }

  interface RawEnvelope {
    success?: boolean;
    data?: T;
    requestId?: string;
    error?: {
      code?: string;
      message?: string;
      details?: unknown;
    };
  }

  const candidate = body as RawEnvelope;
  if (status >= 400 || candidate.success === false) {
    throw new MedPilotApiError({
      message: candidate.error?.message || `Backend request failed with HTTP ${status}.`,
      status,
      code: candidate.error?.code || 'API_ERROR',
      requestId: candidate.requestId,
      details: candidate.error?.details,
    });
  }

  if (candidate.success === true) {
    return {
      success: true,
      data: candidate.data as T,
      requestId: candidate.requestId || 'unknown',
    };
  }

  throw new MedPilotApiError({
    message: 'Backend returned an invalid envelope format.',
    status,
    code: 'INVALID_ENVELOPE',
  });
}

export interface ParsedSseEvent {
  event: string;
  data: string;
}

/**
 * Incrementally parses SSE frames from a UTF-8 buffer, returning parsed events and any trailing incomplete buffer.
 */
export function parseSseBuffer(buffer: string): { events: ParsedSseEvent[]; remainder: string } {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const events: ParsedSseEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }

  return { events, remainder };
}
