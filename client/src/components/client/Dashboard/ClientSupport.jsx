import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Headphones,
  MessageCircle,
  RefreshCw,
  Send,
  UserRound
} from 'lucide-react';
import { Link } from 'react-router-dom';
import ClientSidebar from './Sidebar.jsx';
import { useAuth } from '../../../context/authContext.js';
import { requestContactApi, uploadSupportVoiceReply } from '../../../utils/contactApi.js';
import { getUserDisplayName } from '../../../utils/userDisplay.js';
import { SupportVoicePlayer, SupportVoiceRecorder } from '../../SupportVoiceMessage.jsx';

const statusLabels = {
  new: 'Awaiting support',
  in_progress: 'In progress',
  resolved: 'Resolved'
};

const statusStyles = {
  new: 'border-cyan-300/20 bg-cyan-300/[0.08] text-cyan-100',
  in_progress: 'border-amber-300/20 bg-amber-300/[0.08] text-amber-100',
  resolved: 'border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-100'
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Just now'
    : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

const fetchMySupportMessages = async () => {
  const result = await requestContactApi('/messages/mine');
  if (!Array.isArray(result.messages)) {
    throw new Error('Your support inbox returned an invalid response.');
  }
  return result.messages;
};

const Avatar = ({ name, image, currentUserImage, className = '' }) => {
  const source = image || currentUserImage;
  const [failedImage, setFailedImage] = useState('');
  const imageFailed = failedImage === source;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[0.06] text-xs font-bold text-cyan-100 ${className}`}>
      {source && !imageFailed ? (
        <img src={source} alt="" onError={() => setFailedImage(source)} className="h-full w-full object-cover" />
      ) : (
        name?.trim()?.[0]?.toUpperCase() || <UserRound className="h-4 w-4" aria-hidden="true" />
      )}
    </span>
  );
};

const ClientSupport = () => {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadTickets = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    try {
      const messages = await fetchMySupportMessages();
      setTickets(messages);
      setSelectedId((current) => messages.some((ticket) => ticket._id === current)
        ? current
        : messages[0]?._id || '');
      setError('');
      return true;
    } catch (loadError) {
      console.error('Unable to load client support messages.', loadError);
      setError(loadError.message || 'Your support messages could not be loaded.');
      return false;
    } finally {
      setLoading(false);
      if (quiet) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let timeoutId;
    const pollSupportInbox = async () => {
      try {
        const messages = await fetchMySupportMessages();
        if (active) {
          setTickets(messages);
          setSelectedId((current) => messages.some((ticket) => ticket._id === current)
            ? current
            : messages[0]?._id || '');
          setError('');
        }
      } catch (loadError) {
        if (active) {
          console.error('Unable to load client support messages.', loadError);
          setError(loadError.message || 'Your support messages could not be loaded.');
        }
      } finally {
        if (active) setLoading(false);
      }
      if (active) timeoutId = window.setTimeout(pollSupportInbox, 30000);
    };

    void pollSupportInbox();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, []);

  const selectedTicket = useMemo(
    () => tickets.find((ticket) => ticket._id === selectedId) || tickets[0],
    [tickets, selectedId]
  );

  const sendReply = async (event) => {
    event.preventDefault();
    if (!selectedTicket || !draft.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await requestContactApi(`/messages/${encodeURIComponent(selectedTicket._id)}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: draft.trim() })
      });
      setTickets((current) => current.map((ticket) => ticket._id === selectedTicket._id
        ? result.supportMessage
        : ticket));
      setDraft('');
    } catch (sendError) {
      console.error('Unable to send support reply.', sendError);
      setError(sendError.message || 'Your reply could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const sendVoiceReply = async (audioBlob, durationSeconds) => {
    if (!selectedTicket || sending) return false;
    setSending(true);
    setError('');
    try {
      const result = await uploadSupportVoiceReply(selectedTicket._id, audioBlob, durationSeconds);
      setTickets((current) => current.map((ticket) => ticket._id === selectedTicket._id
        ? result.supportMessage
        : ticket));
      return true;
    } catch (sendError) {
      console.error('Unable to send support voice message.', sendError);
      setError(sendError.message || 'Your voice message could not be sent.');
      return false;
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] text-white selection:bg-lime-300 selection:text-black">
      <ClientSidebar />
      <main className="min-h-screen px-4 pb-8 pt-20 sm:px-7 sm:pb-10 sm:pt-8 lg:pl-[19rem] lg:pr-10">
        <div className="mx-auto max-w-7xl space-y-6">
          <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                <Headphones className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-200/80">
                  Investrade <span className="px-1 text-gray-600">/</span> Client support
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Support messages</h1>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-gray-400">
                  Follow your requests and continue the conversation with our support team.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadTickets({ quiet: true })}
              disabled={refreshing}
              className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-semibold text-gray-200 transition hover:border-cyan-300/25 hover:bg-cyan-300/[0.06] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh messages
            </button>
          </header>

          {error && (
            <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.05] px-4 py-3 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadTickets({ quiet: true })}
                className="shrink-0 font-bold underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <div role="status" className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] text-sm text-gray-400">
              <RefreshCw className="h-4 w-4 animate-spin text-cyan-200" aria-hidden="true" />
              Loading your support messages...
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
                <MessageCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-white">No support conversations yet</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-400">
                Send us a message and our team’s replies will appear here.
              </p>
              <Link
                to="/home"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-xs font-extrabold text-[#07100b] transition hover:-translate-y-0.5 hover:bg-lime-200"
              >
                Contact support <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <section className="grid min-h-[36rem] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a100c] lg:grid-cols-[minmax(17rem,0.75fr)_minmax(0,1.25fr)]">
              <aside className="border-b border-white/[0.08] lg:border-b-0 lg:border-r">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
                  <p className="text-xs font-semibold text-gray-200">Your requests</p>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-gray-400">{tickets.length}</span>
                </div>
                <div className="max-h-[34rem] overflow-y-auto">
                  {tickets.map((ticket) => {
                    const latestReply = ticket.replies?.[ticket.replies.length - 1];
                    return (
                      <button
                        type="button"
                        key={ticket._id}
                        onClick={() => setSelectedId(ticket._id)}
                        className={`block w-full border-b border-white/[0.05] p-4 text-left transition hover:bg-white/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-300/40 ${
                          selectedTicket?._id === ticket._id ? 'bg-cyan-300/[0.06]' : ''
                        }`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-semibold text-white">{ticket.subject}</span>
                          <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-bold ${statusStyles[ticket.status] || statusStyles.new}`}>
                            {statusLabels[ticket.status] || 'Awaiting support'}
                          </span>
                        </span>
                        <span className="mt-2 block line-clamp-2 text-[11px] leading-relaxed text-gray-500">
                          {latestReply?.audioUrl ? 'Voice message' : latestReply?.message || ticket.message}
                        </span>
                        <span className="mt-3 flex items-center gap-1.5 text-[10px] text-gray-600">
                          <Clock3 className="h-3 w-3" aria-hidden="true" />
                          {formatDate(latestReply?.createdAt || ticket.updatedAt || ticket.createdAt)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {selectedTicket ? (
                <div className="flex min-h-[34rem] min-w-0 flex-col">
                  <header className="flex flex-col gap-3 border-b border-white/[0.07] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-white">{selectedTicket.subject}</h2>
                      <p className="mt-1 text-[11px] text-gray-500">Opened {formatDate(selectedTicket.createdAt)}</p>
                    </div>
                    <span className={`w-fit rounded-full border px-3 py-1.5 text-[10px] font-bold ${statusStyles[selectedTicket.status] || statusStyles.new}`}>
                      {statusLabels[selectedTicket.status] || 'Awaiting support'}
                    </span>
                  </header>

                  <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                    <div className="flex items-end justify-end gap-2.5">
                      <div className="max-w-[88%] space-y-1.5 sm:max-w-[78%]">
                        <p className="pr-1 text-right text-[10px] font-semibold text-gray-500">Your request · {formatDate(selectedTicket.createdAt)}</p>
                        <div className="rounded-2xl rounded-br-md border border-lime-300/20 bg-lime-300/[0.08] px-4 py-3 text-sm leading-relaxed text-gray-100">
                          <p className="whitespace-pre-wrap break-words">{selectedTicket.message}</p>
                        </div>
                      </div>
                      <Avatar name={getUserDisplayName(user)} image={user?.image} className="h-8 w-8" />
                    </div>

                    {(selectedTicket.replies || []).map((reply, index) => {
                      const isAdmin = reply.senderRole === 'admin';
                      return (
                        <div key={reply._id || `${reply.createdAt}-${index}`} className={`flex items-end gap-2.5 ${isAdmin ? '' : 'justify-end'}`}>
                          {isAdmin && <Avatar name={reply.senderName || 'Support'} image={reply.senderImage} className="h-8 w-8" />}
                          <div className={`max-w-[88%] space-y-1.5 sm:max-w-[78%] ${isAdmin ? '' : 'order-first'}`}>
                            <p className={`px-1 text-[10px] font-semibold text-gray-500 ${isAdmin ? '' : 'text-right'}`}>
                              {isAdmin ? reply.senderName || 'Investrade Support' : 'You'} · {formatDate(reply.createdAt)}
                            </p>
                            <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                              isAdmin
                                ? 'rounded-bl-md border border-cyan-300/15 bg-cyan-300/[0.07] text-gray-100'
                                : 'rounded-br-md border border-lime-300/20 bg-lime-300/[0.08] text-gray-100'
                            }`}>
                              {reply.message && <p className="whitespace-pre-wrap break-words">{reply.message}</p>}
                              {reply.audioUrl && (
                                <SupportVoicePlayer
                                  src={reply.audioUrl}
                                  durationSeconds={reply.audioDurationSeconds}
                                />
                              )}
                            </div>
                          </div>
                          {!isAdmin && <Avatar name={getUserDisplayName(user)} image={user?.image} className="h-8 w-8" />}
                        </div>
                      );
                    })}
                    {selectedTicket.status === 'resolved' && (
                      <p className="flex items-center justify-center gap-2 py-2 text-[11px] font-semibold text-emerald-200">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> This request is marked as resolved.
                      </p>
                    )}
                  </div>

                  <form onSubmit={sendReply} className="border-t border-white/[0.07] bg-black/10 p-4 sm:p-5">
                    <label className="sr-only" htmlFor="client-support-reply">Write a reply</label>
                    <div className="flex items-end gap-2">
                      <textarea
                        id="client-support-reply"
                        rows={2}
                        maxLength={5000}
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="Write a reply to support..."
                        className="min-h-12 flex-1 resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3.5 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-cyan-300/35"
                      />
                      <button
                        type="submit"
                        disabled={!draft.trim() || sending}
                        className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-lime-300 px-4 text-xs font-extrabold text-[#07100b] transition hover:-translate-y-0.5 hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sending ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                        <span className="hidden sm:inline">{sending ? 'Sending' : 'Send reply'}</span>
                      </button>
                    </div>
                    <SupportVoiceRecorder
                      key={selectedTicket._id}
                      onSend={sendVoiceReply}
                      disabled={sending}
                      className="mt-3"
                    />
                    <p className="mt-2 text-[10px] text-gray-600">Replies from support will appear here automatically.</p>
                  </form>
                </div>
              ) : null}
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default ClientSupport;
