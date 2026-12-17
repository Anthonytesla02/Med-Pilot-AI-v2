import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import type {
  ChatSourceCitation,
  KnowledgeChunkRecord,
  KnowledgeDocument,
} from '../../types/medpilot';

interface AdminKnowledgeTabProps {
  documents: KnowledgeDocument[];
  onDocumentsChange: (next: KnowledgeDocument[]) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminKnowledgeTab({
  documents,
  onDocumentsChange,
  onNotice,
  onError,
}: AdminKnowledgeTabProps) {
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadEdition, setUploadEdition] = useState('');
  const [uploadYear, setUploadYear] = useState('');
  const [uploadSourceName, setUploadSourceName] = useState('');
  const [replacesDocumentId, setReplacesDocumentId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [expandedChunksDocId, setExpandedChunksDocId] = useState<string | null>(null);
  const [chunks, setChunks] = useState<KnowledgeChunkRecord[]>([]);
  const [chunksTotal, setChunksTotal] = useState(0);
  const [chunkSearch, setChunkSearch] = useState('');
  const [loadingChunks, setLoadingChunks] = useState(false);
  const [editingChunkId, setEditingChunkId] = useState<string | null>(null);
  const [chunkDraft, setChunkDraft] = useState<{
    chapter: string;
    section: string;
    subsection: string;
    content: string;
  }>({ chapter: '', section: '', subsection: '', content: '' });
  const [savingChunkId, setSavingChunkId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchDocId, setSearchDocId] = useState('');
  const [searchMaxPassages, setSearchMaxPassages] = useState('');
  const [searchMinSimilarity, setSearchMinSimilarity] = useState('');
  const [searchResults, setSearchResults] = useState<ChatSourceCitation[]>([]);
  const [searching, setSearching] = useState(false);

  const reloadDocuments = async () => {
    const docsRes = await medPilotApi.adminListKnowledge();
    onDocumentsChange(docsRes.documents || []);
  };

  const handleUploadPdf = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim() || !uploadFile) return;
    setUploading(true);
    try {
      const yearNum = Number(uploadYear);
      const initRes = await medPilotApi.adminUploadKnowledge({
        documentTitle: uploadTitle.trim(),
        ...(uploadEdition.trim() ? { edition: uploadEdition.trim() } : {}),
        ...(Number.isFinite(yearNum) && yearNum >= 1900 ? { publishedYear: Math.round(yearNum) } : {}),
        ...(uploadSourceName.trim() ? { sourceName: uploadSourceName.trim() } : {}),
        ...(replacesDocumentId ? { replacesDocumentId } : {}),
        fileName: uploadFile.name,
        fileSizeBytes: uploadFile.size,
      });

      const putRes = await fetch(initRes.upload.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': uploadFile.type || 'application/pdf' },
        body: uploadFile,
      });
      if (!putRes.ok) {
        throw new Error(`Storage upload failed (HTTP ${putRes.status}).`);
      }

      setUploadTitle('');
      setUploadEdition('');
      setUploadYear('');
      setUploadSourceName('');
      setReplacesDocumentId('');
      setUploadFile(null);
      onNotice('PDF uploaded. Click Ingest to extract and embed passages.');
      await reloadDocuments();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleIngestDocument = async (documentId: string) => {
    setBusyDocId(documentId);
    try {
      let done = false;
      let loops = 0;
      while (!done && loops < 40) {
        const res = await medPilotApi.adminIngestKnowledge(documentId, false);
        done = res.done;
        loops += 1;
        onNotice(
          `Ingesting: ${res.pagesExtracted ?? 0}/${res.totalPages ?? '?'} pages, ${res.embeddedCount ?? 0} embedded chunks (${res.status})`,
        );
      }
      await reloadDocuments();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Knowledge ingestion failed.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleActivateDocument = async (documentId: string) => {
    setBusyDocId(documentId);
    try {
      await medPilotApi.adminActivateKnowledge(documentId, true);
      onNotice('Active STG knowledge base updated.');
      await reloadDocuments();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to activate document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDeactivateDocument = async (documentId: string) => {
    setBusyDocId(documentId);
    try {
      await medPilotApi.adminDeactivateKnowledge(documentId, false);
      onNotice('STG document deactivated.');
      await reloadDocuments();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to deactivate document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleReembedDocument = async (documentId: string, force = false) => {
    setBusyDocId(documentId);
    try {
      await medPilotApi.adminReembedKnowledge(documentId, force);
      onNotice('Re-embedding queued. Run Ingest until done to finish embedding chunks.');
      await reloadDocuments();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to queue re-embedding.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDeleteDocument = async (doc: KnowledgeDocument) => {
    setBusyDocId(doc.id);
    try {
      await medPilotApi.adminDeleteKnowledge(doc.id);
      onDocumentsChange(documents.filter((d) => d.id !== doc.id));
      setConfirmDeleteId(null);
      if (expandedChunksDocId === doc.id) {
        setExpandedChunksDocId(null);
        setChunks([]);
      }
      onNotice(`Deleted inactive knowledge document "${doc.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete knowledge document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const loadChunksForDoc = async (documentId: string, queryText = '') => {
    setLoadingChunks(true);
    try {
      const res = await medPilotApi.adminListKnowledgeChunks({
        documentId,
        ...(queryText.trim() ? { search: queryText.trim() } : {}),
        limit: 30,
        offset: 0,
      });
      setChunks(res.chunks);
      setChunksTotal(res.total);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load document chunks.');
    } finally {
      setLoadingChunks(false);
    }
  };

  const handleToggleChunksPanel = async (documentId: string) => {
    if (expandedChunksDocId === documentId) {
      setExpandedChunksDocId(null);
      setEditingChunkId(null);
      return;
    }
    setExpandedChunksDocId(documentId);
    setChunkSearch('');
    setEditingChunkId(null);
    await loadChunksForDoc(documentId, '');
  };

  const handleToggleChunkActive = async (chunk: KnowledgeChunkRecord) => {
    setSavingChunkId(chunk.id);
    try {
      const res = await medPilotApi.adminUpdateKnowledgeChunk({
        chunkId: chunk.id,
        isActive: !chunk.isActive,
      });
      setChunks((prev) => prev.map((c) => (c.id === chunk.id ? res.chunk : c)));
      onNotice(`Chunk marked ${res.chunk.isActive ? 'active' : 'inactive'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update chunk status.');
    } finally {
      setSavingChunkId(null);
    }
  };

  const handleSaveChunkEdit = async (chunkId: string) => {
    setSavingChunkId(chunkId);
    try {
      const res = await medPilotApi.adminUpdateKnowledgeChunk({
        chunkId,
        chapter: chunkDraft.chapter.trim() || null,
        section: chunkDraft.section.trim() || null,
        subsection: chunkDraft.subsection.trim() || null,
        content: chunkDraft.content,
      });
      setChunks((prev) => prev.map((c) => (c.id === chunkId ? res.chunk : c)));
      setEditingChunkId(null);
      onNotice('Updated STG passage chunk.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save chunk edits.');
    } finally {
      setSavingChunkId(null);
    }
  };

  const handleTestSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const maxP = Number(searchMaxPassages);
      const minS = Number(searchMinSimilarity);
      const res = await medPilotApi.adminTestKnowledgeSearch(
        searchQuery.trim(),
        searchDocId || undefined,
        {
          ...(Number.isFinite(maxP) && maxP > 0 ? { maxPassages: Math.round(maxP) } : {}),
          ...(Number.isFinite(minS) && minS > 0 && minS <= 1 ? { minSimilarity: minS } : {}),
        },
      );
      setSearchResults(res.passages || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Vector search test failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload STG PDF */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
          Upload STG Knowledge PDF
        </h2>
        <form onSubmit={handleUploadPdf} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label htmlFor="kb-title" className="block text-xs text-slate-500 mb-1">
              Document Title
            </label>
            <input
              id="kb-title"
              type="text"
              required
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="Standard Treatment Guidelines"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="kb-edition" className="block text-xs text-slate-500 mb-1">
              Edition
            </label>
            <input
              id="kb-edition"
              type="text"
              value={uploadEdition}
              onChange={(e) => setUploadEdition(e.target.value)}
              placeholder="7th Edition"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="kb-year" className="block text-xs text-slate-500 mb-1">
              Year (opt)
            </label>
            <input
              id="kb-year"
              type="number"
              value={uploadYear}
              onChange={(e) => setUploadYear(e.target.value)}
              placeholder="2017"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-sm"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="kb-replaces" className="block text-xs text-slate-500 mb-1">
              Replaces Previous Document (opt)
            </label>
            <select
              id="kb-replaces"
              value={replacesDocumentId}
              onChange={(e) => setReplacesDocumentId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            >
              <option value="">None (New Document)</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} {doc.edition ? `(${doc.edition})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="kb-source" className="block text-xs text-slate-500 mb-1">
              Source Name (opt)
            </label>
            <input
              id="kb-source"
              type="text"
              value={uploadSourceName}
              onChange={(e) => setUploadSourceName(e.target.value)}
              placeholder="Ministry of Health Ghana"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="kb-file" className="block text-xs text-slate-500 mb-1">
              Text-based PDF File (max 50 MB)
            </label>
            <input
              id="kb-file"
              type="file"
              accept="application/pdf"
              required
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 dark:text-slate-300"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={uploading}
              className="w-full min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload PDF
            </button>
          </div>
        </form>
      </section>

      {/* Document List & Chunks */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Knowledge Documents ({documents.length})
          </h2>
          <button
            type="button"
            onClick={() => void reloadDocuments()}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {documents.length === 0 ? (
          <p className="text-sm text-slate-500">No STG documents uploaded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {documents.map((doc) => {
              const isBusy = busyDocId === doc.id;
              const isExpanded = expandedChunksDocId === doc.id;
              return (
                <div key={doc.id} className="py-3.5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-slate-900 dark:text-white">
                        {doc.title} {doc.edition ? `(${doc.edition})` : ''}
                        {doc.published_year ? ` · ${doc.published_year}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Status: {doc.status} · Chunks: {doc.chunk_count ?? 0} · Embedded:{' '}
                        {doc.embedded_count ?? 0}
                        {doc.is_active ? ' · ACTIVE' : ' · Inactive'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleIngestDocument(doc.id)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        Ingest
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReembedDocument(doc.id, false)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Re-embed
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleChunksPanel(doc.id)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        Chunks
                      </button>

                      {doc.is_active ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeactivateDocument(doc.id)}
                          className="min-h-[38px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium"
                        >
                          Deactivate
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleActivateDocument(doc.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Activate
                          </button>

                          {confirmDeleteId === doc.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteDocument(doc)}
                                className="min-h-[38px] px-3 rounded-xl bg-red-700 text-white text-xs font-semibold"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Delete document ${doc.title}`}
                              onClick={() => setConfirmDeleteId(doc.id)}
                              className="min-h-[38px] px-3 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                          Document Chunks ({chunks.length} shown / {chunksTotal} total)
                        </p>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadChunksForDoc(doc.id, chunkSearch);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="search"
                            value={chunkSearch}
                            onChange={(e) => setChunkSearch(e.target.value)}
                            placeholder="Filter chunks text..."
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <button
                            type="submit"
                            className="min-h-[36px] px-3 rounded-lg bg-teal-700 text-white text-xs font-medium"
                          >
                            Filter
                          </button>
                        </form>
                      </div>

                      {loadingChunks ? (
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading chunks...
                        </p>
                      ) : chunks.length === 0 ? (
                        <p className="text-xs text-slate-500">No chunks found for this document.</p>
                      ) : (
                        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                          {chunks.map((chunk) => {
                            const isEditing = editingChunkId === chunk.id;
                            return (
                              <div
                                key={chunk.id}
                                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono text-slate-500 dark:text-slate-400">
                                    {[
                                      chunk.chapter,
                                      chunk.section,
                                      chunk.subsection,
                                      chunk.pageStart ? `p.${chunk.pageStart}` : null,
                                      chunk.isActive ? 'Active' : 'Inactive',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={savingChunkId === chunk.id}
                                      onClick={() => void handleToggleChunkActive(chunk)}
                                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                                    >
                                      {chunk.isActive ? (
                                        <EyeOff className="w-3 h-3" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                      {chunk.isActive ? 'Disable' : 'Enable'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isEditing) {
                                          setEditingChunkId(null);
                                        } else {
                                          setEditingChunkId(chunk.id);
                                          setChunkDraft({
                                            chapter: chunk.chapter ?? '',
                                            section: chunk.section ?? '',
                                            subsection: chunk.subsection ?? '',
                                            content: chunk.content,
                                          });
                                        }
                                      }}
                                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                                    >
                                      {isEditing ? 'Cancel' : 'Edit'}
                                    </button>
                                  </div>
                                </div>

                                {isEditing ? (
                                  <div className="space-y-2 pt-1">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <input
                                        type="text"
                                        value={chunkDraft.chapter}
                                        onChange={(e) =>
                                          setChunkDraft((d) => ({ ...d, chapter: e.target.value }))
                                        }
                                        placeholder="Chapter"
                                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
                                      />
                                      <input
                                        type="text"
                                        value={chunkDraft.section}
                                        onChange={(e) =>
                                          setChunkDraft((d) => ({ ...d, section: e.target.value }))
                                        }
                                        placeholder="Section"
                                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
                                      />
                                      <input
                                        type="text"
                                        value={chunkDraft.subsection}
                                        onChange={(e) =>
                                          setChunkDraft((d) => ({ ...d, subsection: e.target.value }))
                                        }
                                        placeholder="Subsection"
                                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
                                      />
                                    </div>
                                    <textarea
                                      rows={4}
                                      value={chunkDraft.content}
                                      onChange={(e) =>
                                        setChunkDraft((d) => ({ ...d, content: e.target.value }))
                                      }
                                      className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={savingChunkId === chunk.id}
                                      onClick={() => void handleSaveChunkEdit(chunk.id)}
                                      className="min-h-[34px] px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                                    >
                                      <Save className="w-3 h-3" /> Save Chunk
                                    </button>
                                  </div>
                                ) : (
                                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                                    {chunk.content}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Vector Search Test */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
          Test Vector Retrieval
        </h2>
        <form onSubmit={handleTestSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <label htmlFor="kb-search-q" className="block text-xs text-slate-500 mb-1">
              Query
            </label>
            <input
              id="kb-search-q"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., treatment of uncomplicated malaria"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="kb-search-doc" className="block text-xs text-slate-500 mb-1">
              Document Scope (opt)
            </label>
            <select
              id="kb-search-doc"
              value={searchDocId}
              onChange={(e) => setSearchDocId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            >
              <option value="">Active Document</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} {d.edition ? `(${d.edition})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <label htmlFor="kb-search-max" className="block text-xs text-slate-500 mb-1">
              Max
            </label>
            <input
              id="kb-search-max"
              type="number"
              min="1"
              max="20"
              value={searchMaxPassages}
              onChange={(e) => setSearchMaxPassages(e.target.value)}
              placeholder="8"
              className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <label htmlFor="kb-search-sim" className="block text-xs text-slate-500 mb-1">
              Min Sim
            </label>
            <input
              id="kb-search-sim"
              type="number"
              step="0.05"
              min="0.1"
              max="1"
              value={searchMinSimilarity}
              onChange={(e) => setSearchMinSimilarity(e.target.value)}
              placeholder="0.40"
              className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={searching}
              className="w-full min-h-[42px] px-4 rounded-xl bg-teal-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Test
            </button>
          </div>
        </form>
        {searchResults.length > 0 && (
          <div className="space-y-2 pt-2">
            {searchResults.map((hit, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs"
              >
                <p className="font-semibold text-teal-700 dark:text-teal-400">
                  {hit.documentTitle} · {hit.section || hit.chapter || 'Passage'}
                  {typeof hit.similarity === 'number'
                    ? ` · sim ${hit.similarity.toFixed(2)}`
                    : ''}
                </p>
                {hit.excerpt && (
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{hit.excerpt}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
