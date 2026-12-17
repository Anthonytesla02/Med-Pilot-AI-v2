import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import type { AdminDrugRecord } from '../../types/medpilot';
import {
  DRUG_PRACTICE_CATEGORIES,
  buildAdminDrugStatusUpdatePayload,
} from '../../utils/lovableBackendUpdates';

interface AdminDrugsTabProps {
  drugs: AdminDrugRecord[];
  onDrugsChange: (next: AdminDrugRecord[]) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminDrugsTab({
  drugs,
  onDrugsChange,
  onNotice,
  onError,
}: AdminDrugsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [loadingList, setLoadingList] = useState(false);

  const [brandName, setBrandName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [drugCategory, setDrugCategory] = useState<string>('Analgesics');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [busyDrugId, setBusyDrugId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refreshList = async (nextStatus = statusFilter, nextCat = categoryFilter) => {
    setLoadingList(true);
    try {
      const res = await medPilotApi.adminListDrugs({
        ...(nextStatus !== 'all' ? { status: nextStatus } : {}),
        ...(nextCat !== 'all' ? { category: nextCat } : {}),
      });
      onDrugsChange(res.drugs || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load drugs registry.');
    } finally {
      setLoadingList(false);
    }
  };

  const handleCreateDrug = async (e: FormEvent) => {
    e.preventDefault();
    if (!brandName.trim() || !activeIngredient.trim()) return;
    setCreating(true);
    try {
      await medPilotApi.adminCreateDrug({
        brand_name: brandName.trim(),
        active_ingredient: activeIngredient.trim(),
        drug_category: drugCategory,
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      setBrandName('');
      setActiveIngredient('');
      setDescription('');
      onNotice('Added new drug record (pending review, inactive until approved).');
      await refreshList();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create drug entry.');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateDrugStatus = async (drugId: string, status: 'approved' | 'rejected') => {
    setBusyDrugId(drugId);
    try {
      const payload = buildAdminDrugStatusUpdatePayload(status);
      await medPilotApi.adminUpdateDrug(drugId, payload);
      onNotice(
        status === 'approved'
          ? 'Drug approved and activated for Drug-Brand Practice.'
          : 'Drug rejected and deactivated.',
      );
      await refreshList();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update drug record.');
    } finally {
      setBusyDrugId(null);
    }
  };

  const handleToggleActive = async (drug: AdminDrugRecord) => {
    setBusyDrugId(drug.id);
    try {
      await medPilotApi.adminUpdateDrug(drug.id, { is_active: !drug.is_active });
      onNotice(`Marked "${drug.brand_name}" as ${!drug.is_active ? 'active' : 'inactive'}.`);
      await refreshList();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to toggle drug active state.');
    } finally {
      setBusyDrugId(null);
    }
  };

  const handleDeleteDrug = async (drug: AdminDrugRecord) => {
    setBusyDrugId(drug.id);
    try {
      await medPilotApi.adminDeleteDrug(drug.id);
      onDrugsChange(drugs.filter((d) => d.id !== drug.id));
      setConfirmDeleteId(null);
      onNotice(`Deleted drug record "${drug.brand_name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete drug record.');
    } finally {
      setBusyDrugId(null);
    }
  };

  const filteredDrugs = useMemo(() => {
    return drugs.filter((d) => {
      if (statusFilter !== 'all' && d.review_status !== statusFilter) return false;
      if (categoryFilter !== 'all' && d.drug_category !== categoryFilter) return false;
      return true;
    });
  }, [drugs, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Add Drug Brand Record
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            New records start as pending &amp; inactive. Approve them below to include them in learner drug-brand quizzes (each category needs at least 4 distinct active ingredients).
          </p>
        </div>

        <form onSubmit={handleCreateDrug} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label htmlFor="drug-brand-input" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Brand Name
            </label>
            <input
              id="drug-brand-input"
              type="text"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g., Lonart"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="drug-ingredient-input" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Active Ingredient
            </label>
            <input
              id="drug-ingredient-input"
              type="text"
              required
              value={activeIngredient}
              onChange={(e) => setActiveIngredient(e.target.value)}
              placeholder="e.g., Artemether-Lumefantrine"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="drug-category-select" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Category
            </label>
            <select
              id="drug-category-select"
              value={drugCategory}
              onChange={(e) => setDrugCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            >
              {DRUG_PRACTICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="drug-desc-input" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Note (optional)
            </label>
            <input
              id="drug-desc-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short pharmacy note"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="w-full min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add Drug</span>
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Drug-Brand Registry ({filteredDrugs.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter drugs by review status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as typeof statusFilter;
                setStatusFilter(next);
                void refreshList(next, categoryFilter);
              }}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>

            <select
              aria-label="Filter drugs by category"
              value={categoryFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryFilter(next);
                void refreshList(statusFilter, next);
              }}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
            >
              <option value="all">All Categories</option>
              {DRUG_PRACTICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={loadingList}
              onClick={() => void refreshList()}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              {loadingList ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {filteredDrugs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No drug entries match this filter.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredDrugs.map((drug) => {
              const isBusy = busyDrugId === drug.id;
              return (
                <div
                  key={drug.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-sm text-slate-900 dark:text-white">
                      {drug.brand_name || 'Brand'} → {drug.active_ingredient || 'Active Ingredient'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {drug.drug_category} · Review: {drug.review_status} ·{' '}
                      {drug.is_active ? 'Active' : 'Inactive'}
                      {drug.description ? ` · ${drug.description}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateDrugStatus(drug.id, 'approved')}
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateDrugStatus(drug.id, 'rejected')}
                      className="min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(drug)}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                    >
                      {drug.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{drug.is_active ? 'Deactivate' : 'Activate'}</span>
                    </button>

                    {confirmDeleteId === drug.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteDrug(drug)}
                          className="min-h-[36px] px-3 rounded-lg bg-red-700 text-white text-xs font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Delete drug ${drug.brand_name}`}
                        onClick={() => setConfirmDeleteId(drug.id)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
