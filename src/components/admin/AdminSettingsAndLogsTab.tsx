import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Coins,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import type {
  AdminAiUsageEntry,
  AdminAuditLogEntry,
  AdminSettingRecord,
  CreditPack,
} from '../../types/medpilot';
import {
  KNOWN_ADMIN_SETTING_META,
  formatAdminSettingForInput,
  parseAdminSettingInputValue,
} from '../../utils/lovableBackendUpdates';

interface AdminSettingsAndLogsTabProps {
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminSettingsAndLogsTab({ onNotice, onError }: AdminSettingsAndLogsTabProps) {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<AdminSettingRecord[]>([]);
  const [settingInputs, setSettingInputs] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [customKey, setCustomKey] = useState('');
  const [customValue, setCustomValue] = useState('');

  const [packs, setPacks] = useState<CreditPack[]>([]);
  const [packForm, setPackForm] = useState<{
    id?: string;
    code: string;
    name: string;
    priceGhs: string;
    credits: string;
    sortOrder: string;
    isActive: boolean;
  }>({
    code: '',
    name: '',
    priceGhs: '10.00',
    credits: '50',
    sortOrder: '1',
    isActive: true,
  });
  const [savingPack, setSavingPack] = useState(false);

  const [aiUsageLogs, setAiUsageLogs] = useState<AdminAiUsageEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [logsView, setLogsView] = useState<'aiUsage' | 'audit'>('aiUsage');
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  const loadAllSettingsAndLogs = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, packsRes, aiRes, auditRes] = await Promise.allSettled([
        medPilotApi.adminGetSettings(),
        medPilotApi.adminListCreditPacks(),
        medPilotApi.adminListAiUsageLogs(30, 0),
        medPilotApi.adminListAuditLogs(30, 0),
      ]);

      if (settingsRes.status === 'fulfilled') {
        const list = settingsRes.value.settings || [];
        setSettings(list);
        const map: Record<string, string> = {};
        for (const meta of KNOWN_ADMIN_SETTING_META) {
          map[meta.key] = '';
        }
        for (const item of list) {
          map[item.key] = formatAdminSettingForInput(item.value);
        }
        setSettingInputs(map);
      }

      if (packsRes.status === 'fulfilled') {
        setPacks(packsRes.value.packs || []);
      }

      if (aiRes.status === 'fulfilled') {
        setAiUsageLogs(aiRes.value.logs || []);
      }

      if (auditRes.status === 'fulfilled') {
        setAuditLogs(auditRes.value.logs || []);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load backend settings & logs.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadAllSettingsAndLogs();
  }, [loadAllSettingsAndLogs]);

  const handleSaveSetting = async (key: string) => {
    const raw = settingInputs[key] ?? '';
    const parsed = parseAdminSettingInputValue(key, raw);
    if (parsed.ok === false) {
      onError(parsed.error);
      return;
    }

    setSavingKey(key);
    try {
      await medPilotApi.adminUpdateSetting(key, parsed.value);
      setSettings((prev) => {
        const exists = prev.some((s) => s.key === key);
        if (exists) {
          return prev.map((s) => (s.key === key ? { ...s, value: parsed.value } : s));
        }
        return [...prev, { key, value: parsed.value }];
      });
      onNotice(`Updated setting "${key}" on backend.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Unable to update setting "${key}".`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleAddCustomSetting = async (e: FormEvent) => {
    e.preventDefault();
    const key = customKey.trim();
    if (!key) return;
    setSavingKey(key);
    try {
      let value: unknown = customValue.trim();
      if (
        (typeof value === 'string' && value.startsWith('[')) ||
        (typeof value === 'string' && value.startsWith('{'))
      ) {
        try {
          value = JSON.parse(value);
        } catch {
          // Keep as string if not JSON
        }
      } else if (typeof value === 'string' && value !== '' && !Number.isNaN(Number(value))) {
        value = Number(value);
      }
      await medPilotApi.adminUpdateSetting(key, value);
      setSettingInputs((prev) => ({ ...prev, [key]: formatAdminSettingForInput(value) }));
      setCustomKey('');
      setCustomValue('');
      onNotice(`Saved setting "${key}".`);
      const refreshed = await medPilotApi.adminGetSettings().catch(() => null);
      if (refreshed) setSettings(refreshed.settings);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Unable to save "${key}".`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleUpsertPack = async (e: FormEvent) => {
    e.preventDefault();
    const code = packForm.code.trim().toLowerCase();
    const name = packForm.name.trim();
    const ghs = Number(packForm.priceGhs);
    const credits = Math.round(Number(packForm.credits));
    const sortOrder = Math.round(Number(packForm.sortOrder) || 0);
    if (!code || !name || !Number.isFinite(ghs) || ghs <= 0 || !Number.isFinite(credits) || credits <= 0) {
      onError('Provide valid pack code, name, price in GHS, and credits.');
      return;
    }

    setSavingPack(true);
    try {
      await medPilotApi.adminUpsertCreditPack({
        ...(packForm.id ? { id: packForm.id } : {}),
        code,
        name,
        pricePesewas: Math.round(ghs * 100),
        credits,
        isActive: packForm.isActive,
        sortOrder,
      });
      const res = await medPilotApi.adminListCreditPacks();
      setPacks(res.packs || []);
      setPackForm({
        code: '',
        name: '',
        priceGhs: '10.00',
        credits: '50',
        sortOrder: String((res.packs?.length ?? 0) + 1),
        isActive: true,
      });
      onNotice(`Saved credit pack "${name}" (${code}).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save credit pack.');
    } finally {
      setSavingPack(false);
    }
  };

  const handleRefreshLogsOnly = async () => {
    setRefreshingLogs(true);
    try {
      const [aiRes, auditRes] = await Promise.all([
        medPilotApi.adminListAiUsageLogs(30, 0),
        medPilotApi.adminListAuditLogs(30, 0),
      ]);
      setAiUsageLogs(aiRes.logs);
      setAuditLogs(auditRes.logs);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to refresh backend logs.');
    } finally {
      setRefreshingLogs(false);
    }
  };

  const allSettingKeys = Array.from(
    new Set([
      ...KNOWN_ADMIN_SETTING_META.map((m) => m.key),
      ...settings.map((s) => s.key),
    ]),
  );

  if (loading) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Loading backend settings, credit packs, AI usage &amp; audit logs...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Backend Settings */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>Backend Runtime Settings</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live app settings stored on Lovable backend (costs, RAG thresholds, Groq/NVIDIA models, CORS origins).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAllSettingsAndLogs()}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {allSettingKeys.map((key) => {
            const meta = KNOWN_ADMIN_SETTING_META.find((m) => m.key === key);
            const currentVal = settingInputs[key] ?? '';
            const isSaving = savingKey === key;
            return (
              <div
                key={key}
                className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
              >
                <div className="lg:col-span-5">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {meta?.label || key}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono text-[11px]">{key}</span>
                    {meta?.hint ? ` · ${meta.hint}` : ''}
                  </p>
                </div>
                <div className="lg:col-span-5">
                  <input
                    type="text"
                    aria-label={`Setting value for ${key}`}
                    value={currentVal}
                    onChange={(e) =>
                      setSettingInputs((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    placeholder="Not set"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="lg:col-span-2 flex justify-end">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveSetting(key)}
                    className="w-full lg:w-auto min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Save</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddCustomSetting}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-4">
            <label htmlFor="custom-setting-key" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Setting Key
            </label>
            <input
              id="custom-setting-key"
              type="text"
              value={customKey}
              onChange={(e) => setCustomKey(e.target.value)}
              placeholder="e.g. rag_min_similarity"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-6">
            <label htmlFor="custom-setting-val" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Setting Value
            </label>
            <input
              id="custom-setting-val"
              type="text"
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder="Value (number, string, or JSON array)"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!customKey.trim() || savingKey === customKey.trim()}
              className="w-full min-h-[40px] px-3 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Set Key</span>
            </button>
          </div>
        </form>
      </section>

      {/* Credit Packs Management */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>Backend Credit Packs ({packs.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create or edit credit bundles returned by <span className="font-mono">pricing.list</span> and Paystack/backend checkout.
          </p>
        </div>

        {packs.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {packs.map((pack) => (
              <div
                key={pack.id || pack.code}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">
                    {pack.name} · <span className="font-mono text-teal-700 dark:text-teal-400">{pack.code}</span>
                  </p>
                  <p className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {pack.currency} {pack.price.toFixed(2)} ({pack.pricePesewas} pesewas) · {pack.credits} credits · Sort #{pack.sortOrder ?? 0} · {pack.isActive === false ? 'Inactive' : 'Active'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPackForm({
                      id: pack.id,
                      code: pack.code,
                      name: pack.name,
                      priceGhs: pack.price.toFixed(2),
                      credits: String(pack.credits),
                      sortOrder: String(pack.sortOrder ?? 0),
                      isActive: pack.isActive !== false,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 self-start sm:self-center"
                >
                  Edit Pack
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleUpsertPack}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Code</label>
            <input
              type="text"
              required
              value={packForm.code}
              onChange={(e) => setPackForm((p) => ({ ...p, code: e.target.value }))}
              placeholder="standard"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Pack Name</label>
            <input
              type="text"
              required
              value={packForm.name}
              onChange={(e) => setPackForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Standard Pack"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Price (GHS)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={packForm.priceGhs}
              onChange={(e) => setPackForm((p) => ({ ...p, priceGhs: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Credits</label>
            <input
              type="number"
              min="1"
              required
              value={packForm.credits}
              onChange={(e) => setPackForm((p) => ({ ...p, credits: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Order</label>
            <input
              type="number"
              value={packForm.sortOrder}
              onChange={(e) => setPackForm((p) => ({ ...p, sortOrder: e.target.value }))}
              className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={packForm.isActive}
                onChange={(e) => setPackForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="rounded border-slate-300 text-teal-700"
              />
              Active
            </label>
            <button
              type="submit"
              disabled={savingPack}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {savingPack && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{packForm.id ? 'Update' : 'Save Pack'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* AI Usage & Audit Logs */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogsView('aiUsage')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                logsView === 'aiUsage'
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI Usage Logs ({aiUsageLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLogsView('audit')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                logsView === 'audit'
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Audit Log ({auditLogs.length})</span>
            </button>
          </div>

          <button
            type="button"
            disabled={refreshingLogs}
            onClick={() => void handleRefreshLogsOnly()}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
          >
            {refreshingLogs ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Refresh Logs</span>
          </button>
        </div>

        {logsView === 'aiUsage' ? (
          aiUsageLogs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
              No AI usage log entries returned yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {aiUsageLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">
                      <span className="font-mono text-teal-700 dark:text-teal-400">{entry.action}</span>
                      {entry.userEmail ? ` · ${entry.userEmail}` : entry.userId ? ` · ${entry.userId}` : ''}
                    </p>
                    <p className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {[
                        entry.provider,
                        entry.model,
                        entry.status,
                        typeof entry.creditsCharged === 'number' ? `${entry.creditsCharged} cr` : null,
                        typeof entry.tokensUsed === 'number' ? `${entry.tokensUsed} tok` : null,
                        typeof entry.latencyMs === 'number' ? `${entry.latencyMs}ms` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : auditLogs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
            No admin audit log entries returned yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-white truncate">
                    <span className="font-mono text-teal-700 dark:text-teal-400">{entry.action}</span>
                    {entry.adminEmail ? ` · ${entry.adminEmail}` : ''}
                  </p>
                  <p className="font-mono text-slate-500 dark:text-slate-400 truncate">
                    {[
                      entry.targetType,
                      entry.targetId,
                      entry.details ? JSON.stringify(entry.details).slice(0, 120) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
