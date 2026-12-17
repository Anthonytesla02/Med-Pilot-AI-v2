const DEFAULT_PUBLIC_GMAIL_SYNC_URL = 'https://med-pilot-ai.ai.studio/api/payments/selar/gmail-sync';

/**
 * Ensures the Gmail Apps Script ALWAYS posts to the public production endpoint rather than
 * cookie-gated AI Studio preview hostnames (`ais-dev-*.run.app`, `ais-pre-*.run.app`, or `localhost`).
 */
export function resolvePublicSelarGmailSyncUrl(rawEndpointOrOrigin?: string | null): string {
  const trimmed = (rawEndpointOrOrigin || '').trim();
  if (!trimmed) return DEFAULT_PUBLIC_GMAIL_SYNC_URL;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isEphemeralPreview =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-') ||
      host.endsWith('.run.app');
    if (isEphemeralPreview || parsed.protocol !== 'https:') {
      return DEFAULT_PUBLIC_GMAIL_SYNC_URL;
    }
    return `${parsed.origin}/api/payments/selar/gmail-sync`;
  } catch {
    return DEFAULT_PUBLIC_GMAIL_SYNC_URL;
  }
}

/**
 * Generates a copy-paste-ready Google Apps Script that runs in the admin's Gmail account
 * on a time-driven trigger and securely forwards verified Selar sale confirmation emails to Med Pilot AI.
 * Includes LockService concurrency protection, Gmail RPC retries, per-run batch & execution-time caps,
 * and per-message error isolation so triggers never pile up or hit the 6-to-8-minute Google Apps Script timeout.
 * Uses only single-line `//` comments and avoids `*` tokens inside the emitted script.
 * Never embeds any live secret in client code — the admin sets SELAR_WEBHOOK_SECRET in script.google.com.
 */
export function buildSelarGmailAppsScript(webhookEndpointUrl: string): string {
  const cleanUrl = resolvePublicSelarGmailSyncUrl(webhookEndpointUrl);
  return [
    '// Med Pilot AI - Automatic Selar Receipt Sync (Google Apps Script)',
    '// Runs safely via Time-driven Triggers (no Deployment needed), forwards verified',
    '// Selar.com sale emails to your published app, and unlocks credits automatically.',
    '',
    `var MEDPILOT_GMAIL_SYNC_URL = ${JSON.stringify(cleanUrl)};`,
    "var SELAR_WEBHOOK_SECRET = 'PASTE_YOUR_SELAR_WEBHOOK_SECRET_HERE';",
    "var SYNCED_LABEL_NAME = 'MedPilot-Synced';",
    'var MAX_THREADS_PER_RUN = 10;',
    'var MAX_BODY_CHARS = 32000;',
    'var MAX_RUNTIME_MS = 240000;',
    '',
    'function withGmailRetry_(label, fn) {',
    '  var lastErr = null;',
    '  for (var attempt = 0; attempt < 3; attempt++) {',
    '    try {',
    '      return fn();',
    '    } catch (err) {',
    '      lastErr = err;',
    "      Logger.log('Transient Gmail RPC error (' + label + ', try ' + (attempt + 1) + '): ' + err);",
    '      if (attempt < 2) {',
    '        Utilities.sleep(attempt === 0 ? 800 : 2000);',
    '      }',
    '    }',
    '  }',
    '  throw lastErr;',
    '}',
    '',
    'function getOrCreateSyncedLabel_() {',
    "  return withGmailRetry_('getLabel', function() {",
    '    return GmailApp.getUserLabelByName(SYNCED_LABEL_NAME) || GmailApp.createLabel(SYNCED_LABEL_NAME);',
    '  });',
    '}',
    '',
    'function syncSelarReceiptsToMedPilot() {',
    '  var startedAt = Date.now();',
    '  var lock = LockService.getScriptLock();',
    '  if (!lock.tryLock(1000)) {',
    "    Logger.log('Another syncSelarReceiptsToMedPilot run is still active; skipping overlap.');",
    '    return;',
    '  }',
    '',
    '  try {',
    '    var secret = (',
    "      PropertiesService.getScriptProperties().getProperty('SELAR_WEBHOOK_SECRET') ||",
    '      SELAR_WEBHOOK_SECRET',
    '    ).trim();',
    "    if (!secret || secret === 'PASTE_YOUR_SELAR_WEBHOOK_SECRET_HERE') {",
    "      throw new Error('Set SELAR_WEBHOOK_SECRET in Script Properties or at the top of Code.gs.');",
    '    }',
    '',
    "    var query = '(from:selar.co OR from:selar.com) (subject:\"You made a sale\" OR subject:\"New Sale\" OR subject:\"Order Confirmation\" OR subject:\"Payment Receipt\" OR \"Order ID\") -label:' + SYNCED_LABEL_NAME + ' newer_than:7d';",
    '    var threads = [];',
    '    try {',
    "      threads = withGmailRetry_('search', function() {",
    '        return GmailApp.search(query, 0, MAX_THREADS_PER_RUN);',
    '      });',
    '    } catch (searchErr) {',
    "      Logger.log('Gmail search temporarily unavailable; will retry next trigger: ' + searchErr);",
    '      return;',
    '    }',
    '',
    '    if (!threads || threads.length === 0) {',
    '      return;',
    '    }',
    '',
    '    var label = getOrCreateSyncedLabel_();',
    "    Logger.log('Found ' + threads.length + ' Selar thread(s) to sync to ' + MEDPILOT_GMAIL_SYNC_URL);",
    '',
    '    for (var i = 0; i < threads.length; i++) {',
    '      if (Date.now() - startedAt > MAX_RUNTIME_MS) {',
    "        Logger.log('Soft runtime budget reached; remaining threads will sync on next trigger.');",
    '        break;',
    '      }',
    '',
    '      var thread = threads[i];',
    '      var messages = [];',
    '      try {',
    "        messages = withGmailRetry_('getMessages', function() { return thread.getMessages(); });",
    '      } catch (msgListErr) {',
    "        Logger.log('Skipping thread temporarily due to Gmail RPC error: ' + msgListErr);",
    '        continue;',
    '      }',
    '',
    '      var threadFullyHandled = true;',
    '',
    '      for (var j = 0; j < messages.length; j++) {',
    '        if (Date.now() - startedAt > MAX_RUNTIME_MS) {',
    '          threadFullyHandled = false;',
    '          break;',
    '        }',
    '',
    '        var msg = messages[j];',
    '        var msgId = "";',
    '        try {',
    '          msgId = msg.getId();',
    "          var plainBody = (msg.getPlainBody() || '').slice(0, MAX_BODY_CHARS);",
    "          var htmlBody = (msg.getBody() || '').slice(0, MAX_BODY_CHARS);",
    '          var payload = {',
    '            messageId: msgId,',
    "            subject: msg.getSubject() || '',",
    "            from: msg.getFrom() || '',",
    "            merchantEmail: msg.getTo() || '',",
    "            date: msg.getDate() ? msg.getDate().toISOString() : '',",
    '            textBody: plainBody,',
    '            htmlBody: htmlBody',
    '          };',
    '',
    '          var res = UrlFetchApp.fetch(MEDPILOT_GMAIL_SYNC_URL, {',
    "            method: 'post',",
    "            contentType: 'application/json',",
    '            headers: {',
    "              'x-selar-webhook-secret': secret",
    '            },',
    '            payload: JSON.stringify(payload),',
    '            followRedirects: false,',
    '            muteHttpExceptions: true',
    '          });',
    '',
    '          var code = res.getResponseCode();',
    "          var bodyText = res.getContentText() || '{}';",
    '          var json = {};',
    '          try { json = JSON.parse(bodyText); } catch (e) {}',
    '',
    '          if (code >= 200 && code < 300 && json.received) {',
    "            Logger.log('Synced message ' + msgId + ' -> ' + bodyText);",
    '          } else if (code === 400 || code === 404 || code === 409 || code === 422) {',
    "            Logger.log('Skipped message ' + msgId + ' (HTTP ' + code + '): ' + bodyText.slice(0, 300));",
    '          } else if (code === 401 || code === 403) {',
    "            Logger.log('Auth failed (HTTP ' + code + '). Verify SELAR_WEBHOOK_SECRET matches server secret.');",
    '            return;',
    '          } else {',
    '            threadFullyHandled = false;',
    "            Logger.log('Retry needed for message ' + msgId + ' (HTTP ' + code + '): ' + bodyText.slice(0, 300));",
    '          }',
    '        } catch (msgErr) {',
    '          threadFullyHandled = false;',
    "          Logger.log('Transient error on message ' + msgId + ': ' + msgErr);",
    '        }',
    '      }',
    '',
    '      if (threadFullyHandled) {',
    '        try {',
    "          withGmailRetry_('addLabel', function() { thread.addLabel(label); });",
    '        } catch (labelErr) {',
    "          Logger.log('Could not apply MedPilot-Synced label yet: ' + labelErr);",
    '        }',
    '      }',
    '    }',
    '  } finally {',
    '    try {',
    '      lock.releaseLock();',
    '    } catch (releaseErr) {}',
    '  }',
    '}',
  ].join('\n');
}
