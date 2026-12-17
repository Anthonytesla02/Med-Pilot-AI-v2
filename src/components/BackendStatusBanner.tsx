import { AlertCircle, RefreshCw, Settings2 } from 'lucide-react';

interface BackendStatusBannerProps {
  title?: string;
  message: string;
  isConfigMissing?: boolean;
  onRetry?: () => void;
}

export function BackendStatusBanner({
  title,
  message,
  isConfigMissing = false,
  onRetry,
}: BackendStatusBannerProps) {
  return (
    <div
      role="alert"
      className={`rounded-xl border p-4 overflow-hidden ${
        isConfigMissing
          ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
          : 'border-red-200 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/30 text-red-950 dark:text-red-100'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {isConfigMissing ? (
          <Settings2 className="w-5 h-5 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700 dark:text-red-400" aria-hidden="true" />
        )}
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold break-words">
            {title || (isConfigMissing ? 'Backend Configuration Required' : 'Backend Service Error')}
          </h3>
          <p className="mt-1 text-sm opacity-90 leading-relaxed break-words">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry Request
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
