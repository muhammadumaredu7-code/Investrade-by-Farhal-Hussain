import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Building2,
  CalendarDays,
  ClipboardList,
  Download,
  ExternalLink,
  Mail,
  Phone,
  Search,
  UserRound
} from 'lucide-react';

import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import { useAppContext } from '../../../context/AppContext.jsx';
import {
  downloadAccountDocuments,
  downloadAccountInformation
} from '../../../utils/accountRequestDownloads.js';
import ClientSidebar from './Sidebar.jsx';

const statusStyles = {
  PENDING: 'border-amber-300/20 bg-amber-300/10 text-amber-200',
  REVIEWING: 'border-sky-300/20 bg-sky-300/10 text-sky-200',
  VERIFICATION_CDC: 'border-violet-300/20 bg-violet-300/10 text-violet-200',
  VERIFICATION_NCCPL: 'border-violet-300/20 bg-violet-300/10 text-violet-200',
  APPROVED: 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200',
  REJECTED: 'border-rose-300/20 bg-rose-300/10 text-rose-200'
};
const statusOptions = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'REVIEWING', label: 'Reviewing' },
  { value: 'VERIFICATION_CDC', label: 'Verification via CDC' },
  { value: 'VERIFICATION_NCCPL', label: 'Verification via NCCPL' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' }
];
const verificationStatuses = new Set(['VERIFICATION_CDC', 'VERIFICATION_NCCPL']);

const formatDate = (date) => {
  if (!date) return 'Not provided';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return 'Not provided';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(parsed);
};

const statusLabel = (status) => String(status || 'PENDING')
  .toLowerCase()
  .replace(/_/g, ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const TeamMemberAccountRequests = () => {
  const { siteContent } = useAppContext();
  const savedVerificationVideoUrls = siteContent?.accountOpeningPage?.verificationVideoUrls || {};
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [marketFilter, setMarketFilter] = useState('ALL');
  const [informationFormats, setInformationFormats] = useState({});
  const [downloadingInformationId, setDownloadingInformationId] = useState(null);
  const [downloadingDocumentsId, setDownloadingDocumentsId] = useState(null);
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [savingReviewId, setSavingReviewId] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const controller = new AbortController();

    const loadRequests = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/accounts/referrals/mine`, {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Account requests could not be loaded.');
        }
        setRequests(Array.isArray(result.accounts) ? result.accounts : []);
      } catch (error) {
        if (error.name === 'AbortError') return;
        setLoadError(error.message || 'Account requests could not be loaded.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadRequests();
    return () => controller.abort();
  }, []);

  const markets = useMemo(() => [...new Set(requests.map((request) => request.marketId).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second)), [requests]);

  const filteredRequests = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesStatus = statusFilter === 'ALL' || request.status === statusFilter;
      const matchesMarket = marketFilter === 'ALL' || request.marketId === marketFilter;
      const searchable = [
        request.fullName,
        request.email,
        request.phone,
        request.accountType,
        request.market,
        request.occupation,
        request.referralRemarks
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesStatus && matchesMarket && (!normalizedSearch || searchable.includes(normalizedSearch));
    });
  }, [marketFilter, requests, searchTerm, statusFilter]);

  const downloadInformation = async (request, format) => {
    const requestKey = request.id || request.email || request.fullName;
    if (downloadingInformationId === requestKey) return;
    setDownloadingInformationId(requestKey);
    try {
      await downloadAccountInformation(request, format);
    } finally {
      setDownloadingInformationId(null);
    }
  };

  const downloadDocuments = async (request) => {
    if (downloadingDocumentsId === request.id) return;
    setDownloadingDocumentsId(request.id);
    try {
      await downloadAccountDocuments(request, { referral: true });
    } finally {
      setDownloadingDocumentsId(null);
    }
  };

  const saveReviewUpdate = async (request) => {
    const draft = reviewDrafts[request.id] || {
      status: request.status || 'PENDING',
      clientMessage: request.clientMessage || '',
      verificationVideoUrl: request.verificationVideoUrl || ''
    };
    const defaultVideoUrl = draft.status === 'VERIFICATION_CDC'
      ? savedVerificationVideoUrls.cdc
      : draft.status === 'VERIFICATION_NCCPL'
        ? savedVerificationVideoUrls.nccpl
        : '';
    const reviewUpdate = {
      ...draft,
      verificationVideoUrl: draft.verificationVideoUrl.trim() || defaultVideoUrl || ''
    };
    if (verificationStatuses.has(reviewUpdate.status) && !reviewUpdate.verificationVideoUrl.trim()) {
      toast.error('Add the CDC/NCCPL verification video link before saving this status.');
      return;
    }

    setSavingReviewId(request.id);
    try {
      const response = await apiFetch(
        `${API_BASE_URL}/api/accounts/referrals/${encodeURIComponent(request.id)}/review`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reviewUpdate)
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success || !result.account) {
        throw new Error(result.message || 'The client update could not be saved.');
      }

      setRequests((current) => current.map((item) => (
        item.id === request.id ? result.account : item
      )));
      setReviewDrafts((current) => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
      toast.success(result.message || 'Application status and client update saved.');
    } catch (error) {
      console.error('Unable to save the referral account review update.', error);
      toast.error(error.message || 'The client update could not be saved.');
    } finally {
      setSavingReviewId(null);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#020602] text-white">
      <ClientSidebar />
      <main className="relative z-10 w-full min-w-0 space-y-6 px-4 pb-10 pt-20 sm:px-6 lg:ml-72 lg:w-[calc(100%-18rem)] lg:px-8 lg:pt-8 2xl:px-12">
        <header className="relative overflow-hidden rounded-3xl border border-emerald-300/20 bg-gradient-to-br from-[#071713] via-[#08110d] to-[#0a0d09] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
              <ClipboardList className="h-3.5 w-3.5" />
              Referral account requests
            </div>
            <h1 className="mt-4 text-2xl font-black tracking-tight text-white sm:text-3xl">My Account Requests</h1>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-gray-300 sm:text-sm">
              Review account applications submitted through your referral link. Only your attributed requests are shown here.
            </p>
          </div>
        </header>

        <section aria-label="Account request filters" className="grid gap-3 rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px] sm:p-5">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Search requests
            <span className="relative mt-1.5 block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Client, email, phone, or account..."
                className="w-full rounded-xl border border-white/10 bg-[#080d0a] py-2.5 pl-9 pr-3 text-xs font-normal normal-case tracking-normal text-white outline-none focus:border-emerald-300/40"
              />
            </span>
          </label>
          <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-white outline-none focus:border-emerald-300/40"
            >
              <option value="ALL">All statuses</option>
              {Object.keys(statusStyles).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          </label>
          <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Market
            <select
              value={marketFilter}
              onChange={(event) => setMarketFilter(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-white outline-none focus:border-emerald-300/40"
            >
              <option value="ALL">All markets</option>
              {markets.map((market) => <option key={market} value={market}>{market.toUpperCase()}</option>)}
            </select>
          </label>
        </section>

        <div aria-live="polite">
          {loading ? (
            <section role="status" className="rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-8 text-center text-sm text-gray-300">
              Loading your referral account requests…
            </section>
          ) : loadError ? (
            <section role="alert" className="rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-6 text-center">
              <p className="text-sm text-rose-200">{loadError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 min-h-10 rounded-xl border border-rose-300/20 px-4 text-xs font-bold text-rose-100 hover:bg-rose-300/10"
              >
                Retry
              </button>
            </section>
          ) : filteredRequests.length === 0 ? (
            <section className="rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-8 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-gray-600" />
              <h2 className="mt-3 text-sm font-bold text-white">
                {requests.length ? 'No matching account requests' : 'No referred account requests yet'}
              </h2>
              <p className="mt-1 text-xs text-gray-400">
                {requests.length
                  ? 'Try changing your search or filters.'
                  : 'Applications submitted through your referral link will appear here.'}
              </p>
            </section>
          ) : (
            <section className="grid gap-4 xl:grid-cols-2">
              {filteredRequests.map((request) => {
                const reviewDraft = reviewDrafts[request.id] || {
                  status: request.status || 'PENDING',
                  clientMessage: request.clientMessage || '',
                  verificationVideoUrl: request.verificationVideoUrl || ''
                };
                const needsVerificationVideo = verificationStatuses.has(reviewDraft.status);
                return (
                <article key={request.id} className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-4 shadow-lg sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.08] text-emerald-200">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="break-words font-bold text-white">{request.fullName || 'Client name unavailable'}</h2>
                        <p className="mt-1 text-xs text-gray-400">{request.accountType || request.market || 'Account application'}</p>
                      </div>
                    </div>
                    <span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${statusStyles[request.status] || statusStyles.PENDING}`}>
                      {statusLabel(request.status)}
                    </span>
                  </div>

                  <dl className="mt-4 grid gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-2 text-gray-300">
                      <Building2 className="h-4 w-4 shrink-0 text-emerald-200" />
                      <dt className="text-gray-500">Market:</dt>
                      <dd className="truncate">{request.market || request.marketId || 'Not specified'}</dd>
                    </div>
                    <div className="flex items-center gap-2 text-gray-300">
                      <CalendarDays className="h-4 w-4 shrink-0 text-gray-500" />
                      <dt className="text-gray-500">Submitted:</dt>
                      <dd>{formatDate(request.createdAt)}</dd>
                    </div>
                    <a href={`mailto:${request.email}`} className="flex min-w-0 items-center gap-2 text-gray-300 hover:text-emerald-200">
                      <Mail className="h-4 w-4 shrink-0 text-emerald-200" />
                      <dt className="text-gray-500">Email:</dt>
                      <dd className="min-w-0 truncate">{request.email || 'Not provided'}</dd>
                    </a>
                    <a href={`tel:${request.phone}`} className="flex min-w-0 items-center gap-2 text-gray-300 hover:text-emerald-200">
                      <Phone className="h-4 w-4 shrink-0 text-emerald-200" />
                      <dt className="text-gray-500">Phone:</dt>
                      <dd className="truncate">{request.phone || 'Not provided'}</dd>
                    </a>
                    {request.occupation && (
                      <div className="text-gray-300 sm:col-span-2">
                        <dt className="inline text-gray-500">Occupation:</dt>{' '}
                        <dd className="inline">{request.occupation}</dd>
                      </div>
                    )}
                    {request.referralRemarks && (
                      <div className="break-words text-emerald-100 sm:col-span-2">
                        <dt className="inline text-gray-500">Referral remarks:</dt>{' '}
                        <dd className="inline">{request.referralRemarks}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2 text-[10px] font-semibold text-gray-300 sm:justify-start">
                      <span>Format</span>
                      <select
                        value={informationFormats[request.id] || 'txt'}
                        onChange={(event) => setInformationFormats((current) => ({
                          ...current,
                          [request.id]: event.target.value
                        }))}
                        aria-label={`Information download format for ${request.fullName || 'account request'}`}
                        className="min-h-7 rounded-md border border-white/10 bg-[#101713] px-2 text-xs font-bold text-white outline-none focus:border-emerald-300/40"
                      >
                        <option value="txt">TXT (.txt)</option>
                        <option value="pdf">PDF (.pdf)</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => void downloadInformation(request, informationFormats[request.id] || 'txt')}
                      disabled={downloadingInformationId === request.id}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.05] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-wait disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      {downloadingInformationId === request.id
                        ? 'Preparing report...'
                        : `Download all information (.${informationFormats[request.id] || 'txt'})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadDocuments(request)}
                      disabled={!request.documents?.length || downloadingDocumentsId === request.id}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.05] px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Download className="h-4 w-4" />
                      {downloadingDocumentsId === request.id
                        ? 'Preparing document bundle...'
                        : `Download all documents${request.documents?.length ? ` (${request.documents.length})` : ''}`}
                    </button>
                  </div>

                  <section className="mt-4 space-y-3 rounded-xl border border-cyan-300/10 bg-cyan-300/[0.03] p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-xs font-bold text-cyan-100">Status & client update</h3>
                      <span className="text-[10px] text-gray-500">Updates appear in the client’s application tracker</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <label className="block space-y-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                        Application status
                        <select
                          value={reviewDraft.status}
                          onChange={(event) => {
                            const status = event.target.value;
                            const configuredUrl = status === 'VERIFICATION_CDC'
                              ? savedVerificationVideoUrls.cdc
                              : status === 'VERIFICATION_NCCPL'
                                ? savedVerificationVideoUrls.nccpl
                                : '';
                            setReviewDrafts((current) => ({
                              ...current,
                              [request.id]: {
                                ...reviewDraft,
                                status,
                                verificationVideoUrl: configuredUrl
                                  || (status === reviewDraft.status ? reviewDraft.verificationVideoUrl : '')
                              }
                            }));
                          }}
                          aria-label={`Update status for ${request.fullName || 'account request'}`}
                          className="w-full rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-semibold normal-case tracking-normal text-white outline-none focus:border-cyan-300/40"
                        >
                          {statusOptions.map(({ value, label }) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => void saveReviewUpdate(request)}
                        disabled={savingReviewId === request.id}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-4 py-2 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-60"
                      >
                        {savingReviewId === request.id ? 'Saving update…' : 'Save client update'}
                      </button>
                    </div>

                    {needsVerificationVideo && (
                      <label className="block space-y-1.5 text-[10px] font-semibold text-gray-400">
                        CDC / NCCPL verification video URL *
                        <input
                          required
                          type="url"
                          value={reviewDraft.verificationVideoUrl}
                          onChange={(event) => setReviewDrafts((current) => ({
                            ...current,
                            [request.id]: { ...reviewDraft, verificationVideoUrl: event.target.value }
                          }))}
                          placeholder="https://youtu.be/... or https://drive.google.com/..."
                          className="w-full rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal text-white outline-none placeholder:text-gray-600 focus:border-violet-300/40"
                        />
                      </label>
                    )}

                    <label className="block space-y-1.5 text-[10px] font-semibold text-gray-400">
                      Custom message for the client <span className="font-normal text-gray-500">(optional, max 5,000 characters)</span>
                      <textarea
                        rows={3}
                        maxLength={5000}
                        value={reviewDraft.clientMessage}
                        onChange={(event) => setReviewDrafts((current) => ({
                          ...current,
                          [request.id]: { ...reviewDraft, clientMessage: event.target.value }
                        }))}
                        placeholder="Write the next steps or a personalized update for this client."
                        className="w-full resize-y rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal text-white outline-none placeholder:text-gray-600 focus:border-cyan-300/40"
                      />
                    </label>
                    {request.verificationVideoUrl && !needsVerificationVideo && (
                      <a
                        href={request.verificationVideoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-200 underline underline-offset-2"
                      >
                        View saved verification video <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </section>

                  {request.documents?.length > 0 && (
                    <details className="mt-4 rounded-xl border border-emerald-300/10 bg-emerald-300/[0.03]">
                      <summary className="cursor-pointer px-3 py-3 text-xs font-semibold text-emerald-100">
                        View uploaded documents ({request.documents.length})
                      </summary>
                      <ul className="grid gap-2 border-t border-white/[0.06] p-3 sm:grid-cols-2">
                        {request.documents.map((document) => (
                          <li key={`${document.key}-${document.originalName}`}>
                            <a
                              href={document.downloadUrl || document.url}
                              download={document.downloadFilename || document.originalName}
                              className="flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 text-xs font-semibold text-emerald-100 hover:border-emerald-300/20 hover:bg-emerald-300/[0.05]"
                            >
                              <Download className="h-4 w-4 shrink-0" />
                              <span className="min-w-0 break-words">{document.label || document.originalName || 'Download document'}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default TeamMemberAccountRequests;
