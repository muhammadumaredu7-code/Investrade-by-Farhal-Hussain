import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Inbox,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  UserRound
} from 'lucide-react';
import toast from 'react-hot-toast';
import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import { requestContactApi, uploadSupportVoiceReply } from '../../utils/contactApi.js';
import { SupportVoicePlayer, SupportVoiceRecorder } from '../../components/SupportVoiceMessage.jsx';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const statusLabels = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved'
};

const statusStyles = {
  new: 'border-cyan-300/25 bg-cyan-300/10 text-cyan-100',
  in_progress: 'border-amber-300/25 bg-amber-300/10 text-amber-100',
  resolved: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
};

const fetchSupportMessages = async (page, status) => {
  const query = new URLSearchParams({ page: String(page), limit: '25', status });
  const result = await requestContactApi(`/messages?${query}`);
  if (!Array.isArray(result.messages) || !result.pagination) {
    throw new Error('The support inbox returned an invalid response.');
  }
  return result;
};

const SupportAvatar = ({ name, image, className = 'h-10 w-10' }) => {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[0.05] text-xs font-bold text-cyan-100 ${className}`}>
      {image && !imageFailed ? (
        <img src={image} alt="" onError={() => setImageFailed(true)} className="h-full w-full object-cover" />
      ) : (
        name?.trim()?.[0]?.toUpperCase() || <UserRound className="h-4 w-4" aria-hidden="true" />
      )}
    </span>
  );
};

const AdminSupport = () => {
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [replySending, setReplySending] = useState(false);

  const loadMessages = useCallback(async () => {
    try {
      const result = await fetchSupportMessages(page, statusFilter);
      if (page > result.pagination.pages) {
        setPage(result.pagination.pages);
        return;
      }
      setError('');
      setMessages(result.messages);
      setPagination(result.pagination);
      setSelectedId((current) => result.messages.some((item) => item._id === current)
        ? current
        : result.messages[0]?._id || '');
    } catch (loadError) {
      console.error('Unable to load support inbox.', loadError);
      setError(loadError.message || 'Support messages could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    let active = true;
    const refreshInbox = async () => {
      try {
        const result = await fetchSupportMessages(page, statusFilter);
        if (!active) return;
        if (page > result.pagination.pages) {
          setPage(result.pagination.pages);
          return;
        }
        setError('');
        setMessages(result.messages);
        setPagination(result.pagination);
        setSelectedId((current) => result.messages.some((item) => item._id === current)
          ? current
          : result.messages[0]?._id || '');
      } catch (loadError) {
        if (!active) return;
        console.error('Unable to load support inbox.', loadError);
        setError(loadError.message || 'Support messages could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void refreshInbox();
    const intervalId = window.setInterval(() => void refreshInbox(), 30000);
    window.addEventListener('focus', refreshInbox);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshInbox);
    };
  }, [page, statusFilter]);

  const filteredMessages = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return messages;
    return messages.filter((item) => [
      item.name,
      item.email,
      item.whatsappNumber,
      item.country,
      item.subject,
      item.message
    ]
      .some((value) => String(value || '').toLowerCase().includes(query)));
  }, [messages, search]);

  const selectedMessage = filteredMessages.find((item) => item._id === selectedId) || filteredMessages[0];

  const sendReply = async (event) => {
    event.preventDefault();
    if (!selectedMessage || !replyDraft.trim() || replySending) return;
    setReplySending(true);
    try {
      const result = await requestContactApi(`/messages/${encodeURIComponent(selectedMessage._id)}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: replyDraft.trim() })
      });
      if (statusFilter !== 'all' && result.supportMessage.status !== statusFilter) {
        setReplyDraft('');
        setLoading(true);
        await loadMessages();
      } else {
        setMessages((current) => current.map((item) => item._id === selectedMessage._id
          ? result.supportMessage
          : item));
        setReplyDraft('');
      }
      toast.success('Reply sent to the client inbox.');
    } catch (sendError) {
      console.error('Unable to send support reply.', sendError);
      toast.error(sendError.message || 'Reply could not be sent.');
    } finally {
      setReplySending(false);
    }
  };

  const sendVoiceReply = async (audioBlob, durationSeconds) => {
    if (!selectedMessage || replySending) return false;
    setReplySending(true);
    try {
      const result = await uploadSupportVoiceReply(selectedMessage._id, audioBlob, durationSeconds);
      if (statusFilter !== 'all' && result.supportMessage.status !== statusFilter) {
        setLoading(true);
        await loadMessages();
      } else {
        setMessages((current) => current.map((item) => item._id === selectedMessage._id
          ? result.supportMessage
          : item));
      }
      toast.success('Voice message sent to the client inbox.');
      return true;
    } catch (sendError) {
      console.error('Unable to send support voice message.', sendError);
      toast.error(sendError.message || 'Voice message could not be sent.');
      return false;
    } finally {
      setReplySending(false);
    }
  };

  const updateStatus = async (item, status) => {
    if (!item?._id || !statusLabels[status] || item.status === status) return;
    setUpdatingId(item._id);
    try {
      const result = await requestContactApi(`/messages/${encodeURIComponent(item._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (statusFilter !== 'all' && status !== statusFilter) {
        setLoading(true);
        setError('');
        await loadMessages();
      } else {
        setMessages((current) => current.map((message) => message._id === item._id
          ? result.supportMessage
          : message));
      }
      toast.success('Support status updated.');
    } catch (updateError) {
      console.error('Unable to update support message status.', updateError);
      toast.error(updateError.message || 'Support status could not be updated.');
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] text-white selection:bg-cyan-300 selection:text-black">
      <AdminSidebar />
      <main className="min-h-screen px-4 pb-8 pt-20 sm:px-8 sm:pb-10 sm:pt-8 lg:pl-[19rem] lg:pr-10">
        <div className="mx-auto max-w-7xl space-y-6">
          <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-200/80">
                  Investrade <span className="px-1 text-gray-600">/</span> Support inbox
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Chat &amp; Support</h1>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-gray-400">
                  Review client inquiries and follow up using their WhatsApp or account email.
                </p>
              </div>
            </div>
            <div className="flex w-fit flex-wrap items-center justify-end gap-2">
              <AdminReportButton
                title="Investrade Support Requests"
                fileName="investrade-support-requests"
                rows={filteredMessages}
                columns={[
                  { key: 'name', label: 'Name' },
                  { key: 'email', label: 'Email' },
                  { key: 'whatsappNumber', label: 'WhatsApp' },
                  { key: 'subject', label: 'Subject' },
                  { key: 'status', label: 'Status' },
                  { key: 'message', label: 'Message' },
                  { key: 'createdAt', label: 'Submitted', value: (row) => row.createdAt ? formatDate(row.createdAt) : '-' }
                ]}
              />
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError('');
                  void loadMessages();
                }}
                disabled={loading}
                className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-semibold text-gray-200 transition hover:border-cyan-300/25 hover:bg-cyan-300/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh inbox
              </button>
            </div>
          </header>

          <section className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search this page"
                className="w-full rounded-xl border border-white/10 bg-[#0a100c] py-3 pl-10 pr-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-cyan-300/35"
              />
            </label>
            <label className="sr-only" htmlFor="support-status-filter">Filter by status</label>
            <select
              id="support-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setLoading(true);
                setError('');
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="min-w-40 rounded-xl border border-white/10 bg-[#0a100c] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/35"
            >
              <option value="all">All requests</option>
              <option value="new">New</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs text-gray-400">
              <Inbox className="h-4 w-4 text-cyan-200" aria-hidden="true" />
              <span><strong className="text-white">{pagination.total}</strong> request{pagination.total === 1 ? '' : 's'}</span>
            </div>
          </section>

          {error ? (
            <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-5 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError('');
                  void loadMessages();
                }}
                className="shrink-0 font-bold underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          ) : loading ? (
            <div role="status" className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] text-sm text-gray-400">
              <RefreshCw className="h-4 w-4 animate-spin text-cyan-200" aria-hidden="true" />
              Loading support requests...
            </div>
          ) : pagination.total === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
                <Inbox className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-white">Your inbox is clear</h2>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-gray-400">
                New client messages sent from the Contact page will appear here.
              </p>
            </div>
          ) : (
            <section className="grid min-h-[34rem] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a100c] lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
              <div className="flex min-h-0 flex-col border-b border-white/[0.08] lg:border-b-0 lg:border-r">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                  <p className="text-xs font-semibold text-gray-300">Messages</p>
                  <span className="text-[10px] text-gray-500">Page {pagination.page} of {Math.max(1, pagination.pages)}</span>
                </div>
                <div className="max-h-[34rem] overflow-y-auto">
                  {filteredMessages.length > 0 ? filteredMessages.map((item) => (
                    <button
                      type="button"
                      key={item._id}
                      onClick={() => {
                        setSelectedId(item._id);
                        setReplyDraft('');
                      }}
                      className={`block w-full border-b border-white/[0.05] p-4 text-left transition hover:bg-white/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-300/40 ${
                        selectedMessage?._id === item._id ? 'bg-cyan-300/[0.06]' : ''
                      }`}
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <SupportAvatar name={item.name} image={item.profileImage} className="h-9 w-9" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-white">{item.name}</span>
                            <span className="mt-1 block truncate text-[11px] text-gray-500">{item.email || item.whatsappNumber}</span>
                          </span>
                        </span>
                        <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-bold ${statusStyles[item.status] || statusStyles.new}`}>
                          {statusLabels[item.status] || 'New'}
                        </span>
                      </span>
                      <span className="mt-3 block truncate text-xs font-semibold text-gray-200">{item.subject}</span>
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-relaxed text-gray-500">
                        {item.replies?.[item.replies.length - 1]?.audioUrl
                          ? 'Voice message'
                          : item.replies?.[item.replies.length - 1]?.message || item.message}
                      </span>
                      <span className="mt-3 flex items-center gap-1.5 text-[10px] text-gray-600">
                        <Clock3 className="h-3 w-3" aria-hidden="true" />{formatDate(item.createdAt)}
                      </span>
                    </button>
                  )) : (
                    <p className="px-4 py-8 text-center text-xs text-gray-500">No messages match your search.</p>
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-white/[0.07] p-3">
                  <button
                    type="button"
                    disabled={pagination.page <= 1 || loading}
                    onClick={() => {
                      setLoading(true);
                      setPage((current) => Math.max(1, current - 1));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-gray-300 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.pages || loading}
                    onClick={() => {
                      setLoading(true);
                      setPage((current) => current + 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-gray-300 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {selectedMessage ? (
                <article className="min-w-0 p-5 sm:p-7">
                  <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200/70">Client inquiry</p>
                      <h2 className="mt-2 break-words text-xl font-bold text-white">{selectedMessage.subject}</h2>
                      <p className="mt-2 text-xs text-gray-500">Received {formatDate(selectedMessage.createdAt)}</p>
                    </div>
                    <label className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      Request status
                      <select
                        value={selectedMessage.status}
                        disabled={updatingId === selectedMessage._id}
                        onChange={(event) => void updateStatus(selectedMessage, event.target.value)}
                        className="mt-1.5 block rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs normal-case tracking-normal text-white outline-none focus:border-cyan-300/40 disabled:opacity-50"
                      >
                        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/15 p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <SupportAvatar name={selectedMessage.name} image={selectedMessage.profileImage} className="h-12 w-12" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{selectedMessage.name}</p>
                        <p className="mt-1 truncate text-xs text-gray-400">{selectedMessage.email || 'No email on file'}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedMessage.email && (
                        <a
                          href={`mailto:${encodeURIComponent(selectedMessage.email)}?subject=${encodeURIComponent(`Re: ${selectedMessage.subject}`)}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.06] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/10"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email
                        </a>
                      )}
                      {selectedMessage.whatsappNumber && (
                        <a
                          href={`https://wa.me/${String(selectedMessage.whatsappNumber).replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-300/10"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/[0.07] bg-black/10 p-3">
                      <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" /> WhatsApp number
                      </p>
                      <p className="mt-1.5 break-all text-xs font-semibold text-gray-200">{selectedMessage.whatsappNumber || 'Not provided'}</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-black/10 p-3">
                      <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Country
                      </p>
                      <p className="mt-1.5 text-xs font-semibold text-gray-200">{selectedMessage.country || 'Not provided'}</p>
                    </div>
                  </div>
                  <div className="mt-6">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400">Conversation</h3>
                    <div className="mt-3 space-y-4 rounded-xl border border-white/[0.07] bg-black/15 p-4">
                      <div className="flex items-start gap-3">
                        <SupportAvatar name={selectedMessage.name} image={selectedMessage.profileImage} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-semibold text-gray-500">
                            {selectedMessage.name} · {formatDate(selectedMessage.createdAt)}
                          </p>
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-200">
                            {selectedMessage.message}
                          </p>
                        </div>
                      </div>
                      {(selectedMessage.replies || []).map((reply, index) => {
                        const isAdminReply = reply.senderRole === 'admin';
                        return (
                          <div key={reply._id || `${reply.createdAt}-${index}`} className={`flex items-start gap-3 ${isAdminReply ? '' : 'justify-end'}`}>
                            {isAdminReply && (
                              <SupportAvatar name={reply.senderName || 'Support'} image={reply.senderImage} />
                            )}
                            <div className={`min-w-0 max-w-[88%] ${isAdminReply ? 'flex-1' : ''}`}>
                              <p className={`text-[10px] font-semibold text-gray-500 ${isAdminReply ? '' : 'text-right'}`}>
                                {isAdminReply ? reply.senderName || 'Investrade Support' : 'Client'} · {formatDate(reply.createdAt)}
                              </p>
                              <div className={`mt-2 rounded-xl border px-3.5 py-3 text-sm leading-6 ${
                                isAdminReply
                                  ? 'border-cyan-300/15 bg-cyan-300/[0.06] text-gray-100'
                                  : 'border-white/10 bg-white/[0.035] text-gray-200'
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
                            {!isAdminReply && (
                              <SupportAvatar name={selectedMessage.name} image={selectedMessage.profileImage} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <form onSubmit={sendReply} className="mt-5 border-t border-white/[0.07] pt-5">
                    <label htmlFor="admin-support-reply" className="mb-2 block text-xs font-bold text-gray-300">
                      Reply to client
                    </label>
                    <div className="flex items-end gap-2">
                      <textarea
                        id="admin-support-reply"
                        rows={3}
                        maxLength={5000}
                        value={replyDraft}
                        onChange={(event) => setReplyDraft(event.target.value)}
                        placeholder="Write a clear, helpful response..."
                        className="min-h-20 flex-1 resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3.5 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-cyan-300/35"
                      />
                      <button
                        type="submit"
                        disabled={!replyDraft.trim() || replySending}
                        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-cyan-200 px-3.5 text-xs font-extrabold text-[#07100b] transition hover:-translate-y-0.5 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {replySending ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                        <span className="hidden sm:inline">{replySending ? 'Sending' : 'Send reply'}</span>
                      </button>
                    </div>
                    <SupportVoiceRecorder
                      key={selectedMessage._id}
                      onSend={sendVoiceReply}
                      disabled={replySending}
                      className="mt-3"
                    />
                    <p className="mt-2 text-[10px] text-gray-600">The client will see your reply in their dashboard support inbox.</p>
                  </form>
                  {selectedMessage.status === 'resolved' && (
                    <p className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> This request is marked as resolved.
                    </p>
                  )}
                </article>
              ) : (
                <div className="flex items-center justify-center p-8 text-sm text-gray-500">Select a message to view its details.</div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminSupport;
