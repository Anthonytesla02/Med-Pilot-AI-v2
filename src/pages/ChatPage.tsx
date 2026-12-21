import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Coins,
  Menu,
  Pencil,
  Plus,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import {
  ChatConversationListSkeleton,
  ChatMessagesSkeleton,
} from '../components/Skeleton';
import { MedPilotApiError, medPilotApi, streamChatAction } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import type { ChatConversation, ChatMessage } from '../types/medpilot';

export function ChatPage() {
  const { profile, refreshProfile } = useAuth();
  const onboarding = useOnboardingOptional();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
  const skipNextFetchRef = useRef<string | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  const chatSampleSeq = onboarding?.chatSampleTrigger?.seq ?? 0;
  const chatSamplePrompt = onboarding?.chatSampleTrigger?.prompt ?? '';

  useEffect(() => {
    if (!chatSampleSeq || !chatSamplePrompt) return;
    setInputText(chatSamplePrompt);
    window.setTimeout(() => {
      const el = composerInputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 30);
  }, [chatSampleSeq, chatSamplePrompt]);

  const loadConversations = useCallback(async (selectFirstIfNone = true) => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await medPilotApi.listConversations();
      const list = res.conversations || [];
      setConversations(list);
      if (selectFirstIfNone && list.length > 0) {
        setActiveConversationId((prev) => prev ?? list[0].id);
      }
    } catch (err) {
      if (err instanceof MedPilotApiError) {
        setError({ message: err.message, isConfigMissing: err.isConfigMissing });
      } else {
        setError({ message: 'Unable to load chat conversations.', isConfigMissing: false });
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations(true);
  }, [loadConversations]);

  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }

    if (skipNextFetchRef.current === activeConversationId) {
      skipNextFetchRef.current = null;
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    medPilotApi
      .getConversation(activeConversationId)
      .then((res) => {
        if (!cancelled) {
          const mapped: ChatMessage[] = (res.messages || []).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            createdAt: m.created_at || new Date().toISOString(),
            citations: m.citations,
            insufficientEvidence: m.metadata?.insufficientEvidence,
          }));
          setMessages(mapped);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError({
            message: err instanceof Error ? err.message : 'Unable to load conversation messages.',
            isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConversationId]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isStreaming]);

  const handleNewConversation = async () => {
    setError(null);
    try {
      const res = await medPilotApi.createConversation('New Clinical Consultation');
      setConversations((prev) => [res.conversation, ...prev]);
      skipNextFetchRef.current = res.conversation.id;
      setActiveConversationId(res.conversation.id);
      setMessages([]);
      setDrawerOpen(false);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to start a new conversation.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    }
  };

  const handleRenameSubmit = async (conversationId: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    try {
      const res = await medPilotApi.renameConversation(conversationId, trimmed);
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, title: res.conversation.title } : c)),
      );
      setEditingId(null);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to rename conversation.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    try {
      await medPilotApi.deleteConversation(conversationId);
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== conversationId);
        if (activeConversationId === conversationId) {
          setActiveConversationId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      setConfirmDeleteId(null);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to delete conversation.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const hasInsufficientCredits = Boolean(profile && profile.credits < 1);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isStreaming) return;

    if (hasInsufficientCredits) {
      setError({
        message: 'Insufficient credits. Every new message costs 1 credit — top up on Pricing to continue.',
        isConfigMissing: false,
      });
      return;
    }

    setError(null);
    setInputText('');

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const assistantPlaceholderId = `assistant-${Date.now()}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantPlaceholderId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamChatAction(
        { conversationId: activeConversationId ?? undefined, message: trimmed },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            if (meta.conversationId && !activeConversationId) {
              skipNextFetchRef.current = meta.conversationId;
              setActiveConversationId(meta.conversationId);
            }
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantPlaceholderId
                  ? {
                      ...msg,
                      citations: meta.citations,
                      insufficientEvidence: meta.insufficientEvidence,
                    }
                  : msg,
              ),
            );
          },
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantPlaceholderId
                  ? { ...msg, content: msg.content + delta }
                  : msg,
              ),
            );
          },
          onDone: (done) => {
            if (done.conversationId && !activeConversationId) {
              skipNextFetchRef.current = done.conversationId;
              setActiveConversationId(done.conversationId);
            }
          },
        },
      );

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantPlaceholderId
            ? { ...result.assistantMessage, isStreaming: false }
            : msg,
        ),
      );

      if (result.conversationId && result.conversationId !== activeConversationId) {
        skipNextFetchRef.current = result.conversationId;
        setActiveConversationId(result.conversationId);
      }

      void loadConversations(false);
      void refreshProfile();
      onboarding?.reportEvent('chat_sent');
    } catch (err) {
      if (err instanceof MedPilotApiError && err.code === 'REQUEST_ABORTED') {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantPlaceholderId ? { ...msg, isStreaming: false } : msg,
          ),
        );
      } else {
        setMessages((prev) => prev.filter((msg) => msg.id !== assistantPlaceholderId));
        setError({
          message:
            err instanceof Error ? err.message : 'Failed to receive response from Med Pilot backend.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const renderConversationList = () => (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Consultations
        </span>
        <button
          type="button"
          onClick={handleNewConversation}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loadingList ? (
          <ChatConversationListSkeleton />
        ) : conversations.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
            No saved consultations yet. Ask an STG question below to begin.
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeConversationId;
            const dateStr = conv.updated_at || conv.created_at;
            const isEditing = editingId === conv.id;
            const isDeleting = confirmDeleteId === conv.id;

            return (
              <div
                key={conv.id}
                className={`rounded-xl transition-colors ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                {isEditing ? (
                  <div className="p-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameSubmit(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      aria-label="Conversation title"
                      className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg border border-teal-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(conv.id)}
                      aria-label="Save title"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-teal-700 text-white"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : isDeleting ? (
                  <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-red-700 dark:text-red-400 font-medium truncate">
                      Delete consultation?
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeleteConversation(conv.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-medium"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveConversationId(conv.id);
                        setDrawerOpen(false);
                      }}
                      className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-left"
                    >
                      <p className={`text-sm truncate ${active ? 'font-medium' : ''}`}>
                        {conv.title || 'Clinical Consultation'}
                      </p>
                      {dateStr && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {new Date(dateStr).toLocaleDateString()}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Rename ${conv.title || 'consultation'}`}
                      onClick={() => {
                        setEditingId(conv.id);
                        setEditingTitle(conv.title || '');
                        setConfirmDeleteId(null);
                      }}
                      className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${conv.title || 'consultation'}`}
                      onClick={() => {
                        setConfirmDeleteId(conv.id);
                        setEditingId(null);
                      }}
                      className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const chatGridHeightClass =
    onboarding?.isActive && !onboarding?.isCollapsed
      ? 'min-h-[380px] lg:h-[clamp(380px,calc(100vh-23.5rem),540px)]'
      : 'min-h-[420px] lg:h-[clamp(440px,calc(100vh-12.5rem),700px)]';

  return (
    <AuthenticatedShell pageTitle="STG Clinical Chat">
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch ${chatGridHeightClass}`}>
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {renderConversationList()}
        </aside>

        {/* Main Chat Panel */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open consultation history"
                className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                  Ghana STG Assistant
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Answers from Ghana&apos;s official treatment book (STG).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                data-testid="chat-credit-cost"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-300 bg-[#F6F8F8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>1 credit / msg</span>
              </span>
              <button
                type="button"
                onClick={handleNewConversation}
                className="lg:hidden inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                New
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {error && (
              <BackendStatusBanner
                message={error.message}
                isConfigMissing={error.isConfigMissing}
                onRetry={() => loadConversations(false)}
              />
            )}

            {loadingMessages ? (
              <ChatMessagesSkeleton />
            ) : messages.length === 0 ? (
              <div className="py-6 sm:py-10 max-w-2xl mx-auto space-y-6">
                <div className="text-center">
                  <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                    <BookOpen className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display font-bold text-lg text-slate-900 dark:text-white">
                    What would you like to do today?
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                    Tap a question below to try the AI assistant, or jump straight to tests, courses, or credits.
                  </p>
                </div>

                {/* One-tap Sample Questions */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Try asking (tap to fill the box below):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      'What is the first-line treatment for uncomplicated malaria?',
                      'What is the amoxicillin dose for a child with pneumonia?',
                      'How do I manage mild hypertension in adults?',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          setInputText(prompt);
                          composerInputRef.current?.focus();
                        }}
                        className="app-press text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-800/70 hover:border-teal-600 dark:hover:border-teal-500 px-3.5 py-3 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-snug transition-colors cursor-pointer"
                      >
                        &ldquo;{prompt}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Jump Shortcuts */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Or jump straight to another part of the app:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <Link
                      to="/tests"
                      className="app-press rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 text-center transition-colors"
                    >
                      Take a Test
                    </Link>
                    <Link
                      to="/modules"
                      className="app-press rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 text-center transition-colors"
                    >
                      Open Courses
                    </Link>
                    <Link
                      to="/cases"
                      className="app-press rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 text-center transition-colors"
                    >
                      Patient Cases
                    </Link>
                    <Link
                      to="/pricing"
                      className="app-press rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:border-teal-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-300 text-center transition-colors"
                    >
                      Buy Credits
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-teal-700 text-white'
                        : 'bg-[#F6F8F8] dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {msg.content || (msg.isStreaming ? 'Retrieving Ghana STG context...' : '')}
                  </div>

                  {msg.insufficientEvidence && (
                    <div className="mt-2 max-w-[92%] sm:max-w-[82%] rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      <span>
                        Limited STG passages matched this query directly. Verify against the full Ghana STG manual before clinical decisions.
                      </span>
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={endOfMessagesRef} />
          </div>

          <form
            onSubmit={handleSend}
            data-tour-highlighted={
              onboarding?.activeTarget === 'chat-composer' ? 'true' : undefined
            }
            className={`p-3 sm:p-4 border-t bg-white dark:bg-slate-900 transition-shadow ${
              onboarding?.activeTarget === 'chat-composer'
                ? 'border-teal-600 ring-2 ring-inset ring-teal-600/80 bg-teal-50/40 dark:bg-teal-950/20'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            {hasInsufficientCredits && (
              <div className="mb-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span>Each new message costs 1 credit. Your balance is 0 credits.</span>
                <Link
                  to="/pricing"
                  className="font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
                >
                  Top Up Credits
                </Link>
              </div>
            )}
            {onboarding?.activeTarget === 'chat-composer' && (
              <p className="mb-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                Task 1: Type a clinical question below (or tap Try Sample Question above) and click Send.
              </p>
            )}
            <div className="flex items-end gap-2">
              <label htmlFor="chat-prompt-input" className="sr-only">
                Clinical question
              </label>
              <textarea
                ref={composerInputRef}
                id="chat-prompt-input"
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend(e);
                  }
                }}
                placeholder="Ask a clinical question grounded in Ghana STG..."
                className="flex-1 min-h-[44px] max-h-32 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-white text-sm resize-none focus:outline-none focus:ring-2 focus:ring-teal-600 scroll-mb-28"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  aria-label="Stop response"
                  className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white inline-flex items-center justify-center shrink-0"
                >
                  <Square className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  aria-label="Send message"
                  className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-1.5 text-sm font-medium shrink-0 transition-colors"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
            </div>
          </form>
        </section>
      </div>

      {/* Mobile Conversation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col animate-drawer-in">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-display font-semibold text-sm">Consultation History</span>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{renderConversationList()}</div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
