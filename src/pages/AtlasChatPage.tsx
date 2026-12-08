import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock3,
  Eraser,
  LoaderCircle,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, PageHeading, StatusBadge } from '../components/ui.tsx';

function AtlasAvatarMini() {
  const uid = useId().replace(/:/g, '');
  const gradId = `atlas-mini-${uid}`;
  return (
    <svg width="26" height="26" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path d="M18 7V11" stroke={`url(#${gradId})`} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="18" cy="5" r="2.2" fill={`url(#${gradId})`} />
      <rect x="6.5" y="11" width="23" height="19.5" rx="7.5" fill={`url(#${gradId})`} />
      <rect x="10" y="15" width="16" height="11" rx="4.5" fill="#0B1120" />
      <rect x="13" y="17.5" width="2.6" height="4.2" rx="1.3" fill="#67E8F9" />
      <rect x="20.4" y="17.5" width="2.6" height="4.2" rx="1.3" fill="#67E8F9" />
    </svg>
  );
}

const CEO_QUICK_PROMPTS = [
  "Prepare this week's financial report.",
  'Ask the Finance employee to review expenses.',
  'Show me all active projects.',
  "Summarize today's office activities.",
  'Which AI employees are currently working?',
  'Show pending approvals.',
];

export function AtlasChatPage() {
  const {
    employees,
    records,
    conversations,
    approvals,
    pendingApprovalsCount,
    createConversation,
    deleteConversation,
    clearConversation,
    sendAtlasMessage,
    decideApproval,
    notify,
  } = useWorkspace();

  const atlas = employees.find((e) => e.id === 'director') ?? employees[0];
  const [activeConvId, setActiveConvId] = useState<string | null>(
    () => conversations[0]?.id ?? null
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeConvId && conversations.length > 0) {
      setActiveConvId(conversations[0].id);
    } else if (activeConvId && !conversations.some((c) => c.id === activeConvId)) {
      setActiveConvId(conversations[0]?.id ?? null);
    }
  }, [conversations, activeConvId]);

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, sending]);

  async function handleNewConversation() {
    try {
      const conv = await createConversation('New conversation');
      setActiveConvId(conv.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not start conversation', 'error');
    }
  }

  async function handleClearConversation() {
    if (!activeConversation) return;
    try {
      await clearConversation(activeConversation.id);
      notify('Conversation cleared', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not clear conversation', 'error');
    }
  }

  async function handleDeleteConversation(id: string) {
    try {
      await deleteConversation(id);
      notify('Conversation deleted', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete conversation', 'error');
    }
  }

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!textOverride) setInput('');
    setSending(true);
    try {
      const res = await sendAtlasMessage({
        conversationId: activeConvId ?? undefined,
        message: text,
      });
      setActiveConvId(res.conversation.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not reach Atlas', 'error');
      if (!textOverride) setInput(text);
    } finally {
      setSending(false);
    }
  }

  async function handleApprovalDecision(
    approvalId: string,
    decision: 'Approved' | 'Rejected'
  ) {
    setDecidingId(approvalId);
    try {
      await decideApproval(approvalId, decision);
      notify(`Request ${decision.toLowerCase()}`, decision === 'Approved' ? 'success' : 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not process decision', 'error');
    } finally {
      setDecidingId(null);
    }
  }

  const pendingApprovals = approvals.filter((a) => a.status === 'Awaiting Approval');
  const activeTasks = records
    .filter(
      (r) =>
        r.kind === 'task' &&
        ['Pending', 'Assigned', 'In Progress', 'Awaiting Approval', 'Working'].includes(
          r.payload.status ?? ''
        )
    )
    .slice(0, 6);

  return (
    <>
      <PageHeading
        title={`Chat with ${atlas.name} — AI Manager`}
        subtitle={`Direct CEO command channel with ${atlas.name} (${atlas.role}) to delegate tasks, audit finances, and authorize approvals.`}
      >
        <Button variant="outline" onClick={() => void handleNewConversation()}>
          <MessageSquarePlus size={15} /> New conversation
        </Button>
        {activeConversation && activeConversation.messages.length > 0 && (
          <Button variant="outline" onClick={() => void handleClearConversation()}>
            <Eraser size={15} /> Clear
          </Button>
        )}
      </PageHeading>

      <div className="atlas-chat-grid">
        {/* Conversation Sidebar */}
        <aside className="panel atlas-conv-sidebar">
          <div className="atlas-sidebar-top">
            <h3>Conversations</h3>
            <span className="count-chip">{conversations.length}</span>
          </div>

          <div className="atlas-conv-list">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`atlas-conv-item ${conv.id === activeConvId ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="atlas-conv-select"
                  onClick={() => setActiveConvId(conv.id)}
                >
                  <strong>{conv.title || 'New conversation'}</strong>
                  <small className="tabular-nums">
                    {conv.messages.length} msg ·{' '}
                    {new Date(conv.updatedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </small>
                </button>
                <button
                  type="button"
                  aria-label={`Delete conversation ${conv.title}`}
                  className="atlas-conv-delete"
                  onClick={() => void handleDeleteConversation(conv.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}

            {!conversations.length && (
              <p className="text-xs text-[var(--muted-foreground)] p-3 leading-relaxed">
                Start a conversation with {atlas.name} using natural English instructions.
              </p>
            )}
          </div>

          {/* Pending Approvals Queue */}
          <div className="atlas-approvals-box">
            <div className="flex items-center justify-between mb-2">
              <h4>CEO Approval Queue</h4>
              <span className="count-chip">{pendingApprovalsCount}</span>
            </div>
            {pendingApprovals.length ? (
              <div className="flex flex-col gap-2">
                {pendingApprovals.map((app) => (
                  <div key={app.id} className="atlas-approval-card">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <ShieldAlert size={13} className="text-[var(--orange)] shrink-0" />
                      <span className="truncate">{app.title}</span>
                    </div>
                    <p>{app.description}</p>
                    <div className="flex gap-1.5 mt-2">
                      <Button
                        size="sm"
                        disabled={decidingId === app.id}
                        onClick={() => void handleApprovalDecision(app.id, 'Approved')}
                      >
                        <Check size={12} /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={decidingId === app.id}
                        onClick={() => void handleApprovalDecision(app.id, 'Rejected')}
                      >
                        <X size={12} /> Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--muted-foreground)]">
                No destructive or external actions awaiting approval.
              </p>
            )}
          </div>

          {/* Active Delegated Tasks Snapshot */}
          <div className="atlas-tasks-box">
            <div className="flex items-center justify-between mb-2">
              <h4>Active AI Tasks</h4>
              <span className="count-chip">{activeTasks.length}</span>
            </div>
            {activeTasks.length ? (
              <div className="flex flex-col gap-2">
                {activeTasks.map((t) => {
                  const emp = employees.find((e) => e.id === t.payload.employee);
                  return (
                    <div key={t.id} className="atlas-mini-task">
                      <div className="min-w-0 flex-1">
                        <strong className="block text-[11px] truncate">
                          {t.payload.name}
                        </strong>
                        <small className="text-[10px] text-[var(--muted-foreground)]">
                          {emp?.name ?? t.payload.employee}
                        </small>
                      </div>
                      <StatusBadge status={t.payload.status ?? 'Pending'} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--muted-foreground)]">
                All assigned employee tasks are completed.
              </p>
            )}
          </div>
        </aside>

        {/* Main Chat Thread */}
        <section className="panel atlas-chat-main">
          <div className="atlas-chat-header">
            <div className="flex items-center gap-3">
              <span className="bot-avatar tone-blue">
                <AtlasAvatarMini />
                <i />
              </span>
              <div>
                <h3>
                  {atlas.name} · {atlas.role}
                </h3>
                <p>
                  Coordinates {employees.length} AI team members · Live workspace &amp; financial
                  awareness
                </p>
              </div>
            </div>
            <span className="subtle-chip">
              <Sparkles size={13} /> CEO Control Enabled
            </span>
          </div>

          <div className="atlas-messages">
            {(!activeConversation || activeConversation.messages.length === 0) && (
              <div className="atlas-empty-chat">
                <span className="empty-icon">
                  <AtlasAvatarMini />
                </span>
                <h3>Brief {atlas.name}, your AI Office Manager</h3>
                <p>
                  Give instructions in plain English. {atlas.name} can inspect live projects &amp;
                  finances, delegate work to specialists like{' '}
                  {employees.find((e) => e.id === 'finance')?.name || 'Ledger'}, track task
                  statuses, and request your approval before any destructive or external action.
                </p>
                <div className="atlas-quick-prompts">
                  {CEO_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="atlas-prompt-chip"
                      onClick={() => void handleSend(prompt)}
                      disabled={sending}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeConversation?.messages.map((msg) => {
              const isCeo = msg.role === 'ceo';
              const linkedApprovals = (msg.approvalIds ?? [])
                .map((id) => approvals.find((a) => a.id === id))
                .filter((a): a is NonNullable<typeof a> => Boolean(a));
              const linkedTasks = (msg.delegatedTaskIds ?? [])
                .map((id) => records.find((r) => r.id === id))
                .filter((r): r is NonNullable<typeof r> => Boolean(r));

              return (
                <div
                  key={msg.id}
                  className={`atlas-bubble-row ${isCeo ? 'is-ceo' : 'is-atlas'}`}
                >
                  <div className={`atlas-bubble ${isCeo ? 'ceo' : 'atlas'}`}>
                    <div className="atlas-bubble-meta">
                      <strong>{isCeo ? 'CEO (You)' : `${atlas.name} · AI Manager`}</strong>
                      <span className="tabular-nums">
                        <Clock3 size={11} />
                        {new Date(msg.createdAt).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="atlas-bubble-content prewrap">{msg.content}</div>

                    {msg.toolActions && msg.toolActions.length > 0 && (
                      <div className="atlas-tool-pills">
                        {msg.toolActions.map((act, i) => (
                          <span key={i}>
                            <CheckCircle2 size={11} /> {act}
                          </span>
                        ))}
                      </div>
                    )}

                    {linkedTasks.length > 0 && (
                      <div className="atlas-inline-cards">
                        {linkedTasks.map((t) => {
                          const emp = employees.find((e) => e.id === t.payload.employee);
                          return (
                            <div key={t.id} className="atlas-inline-task">
                              <div>
                                <strong>{t.payload.name}</strong>
                                <small>
                                  Assigned to {emp?.name ?? t.payload.employee}
                                </small>
                              </div>
                              <StatusBadge status={t.payload.status ?? 'Assigned'} />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {linkedApprovals.length > 0 && (
                      <div className="atlas-inline-cards">
                        {linkedApprovals.map((app) => (
                          <div key={app.id} className="atlas-approval-card">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-xs">{app.title}</strong>
                              <StatusBadge status={app.status} />
                            </div>
                            <p>{app.description}</p>
                            {app.status === 'Awaiting Approval' && (
                              <div className="flex gap-2 mt-2">
                                <Button
                                  size="sm"
                                  disabled={decidingId === app.id}
                                  onClick={() => void handleApprovalDecision(app.id, 'Approved')}
                                >
                                  <Check size={12} /> Approve action
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={decidingId === app.id}
                                  onClick={() => void handleApprovalDecision(app.id, 'Rejected')}
                                >
                                  <X size={12} /> Reject
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="atlas-bubble-row is-atlas">
                <div className="atlas-bubble atlas atlas-typing">
                  <LoaderCircle size={15} className="animate-spin text-[var(--primary)]" />
                  <span>
                    {atlas.name} is reviewing workspace records &amp; coordinating team…
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form
            className="atlas-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Message ${atlas.name} (e.g. "Ask ${employees.find((e) => e.id === 'finance')?.name || 'Ledger'} to review expenses" or "Show pending approvals")…`}
              disabled={sending}
            />
            <Button type="submit" disabled={sending || !input.trim()}>
              {sending ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
              Send
            </Button>
          </form>
        </section>
      </div>
    </>
  );
}
