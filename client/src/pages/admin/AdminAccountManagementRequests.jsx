import { useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, EyeOff, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import { API_BASE_URL, apiFetch } from '../../config/api.js';
import { downloadAuthenticatedFile, openAuthenticatedFile } from '../../utils/authenticatedDownloads.js';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const statusOptions = [
  ['PENDING', 'Pending'],
  ['REVIEWING', 'Reviewing'],
  ['CREDENTIALS_REQUIRED', 'Enter credentials'],
  ['CREDENTIALS_SUBMITTED', 'Credentials submitted'],
  ['APPROVED', 'Approved'],
  ['REJECTED', 'Rejected']
];

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

const AdminAccountManagementRequests = () => {
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [loadingCredentialsId, setLoadingCredentialsId] = useState('');
  const [reviewNotes, setReviewNotes] = useState({});
  const [revealedCredentials, setRevealedCredentials] = useState({});
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadRequests = async () => {
      setIsLoading(true);
      try {
        const fetchPage = async (page) => {
          const response = await apiFetch(`${API_BASE_URL}/api/account-management?limit=100&page=${page}`, {
            credentials: 'include',
            signal: controller.signal
          });
          const result = await response.json();
          if (!response.ok || !result.success || !Array.isArray(result.requests)) {
            throw new Error(result.message || 'Managed account requests could not be loaded.');
          }
          return result;
        };

        const firstPage = await fetchPage(1);
        const otherPages = await Promise.all(
          Array.from({ length: Math.max(0, (Number(firstPage.pages) || 1) - 1) }, (_value, index) => fetchPage(index + 2))
        );
        if (controller.signal.aborted) return;
        setRequests([...firstPage.requests, ...otherPages.flatMap((page) => page.requests)]);
        setLoadError('');
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Unable to load managed account requests.', error);
        setLoadError(error.message || 'Managed account requests could not be loaded.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    void loadRequests();
    return () => controller.abort();
  }, [reloadCount]);

  const updateRequest = async (request, changes, successMessage) => {
    setUpdatingId(request.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/account-management/${encodeURIComponent(request.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'The request status could not be updated.');
      }
      setRequests((current) => current.map((item) => (
        item.id === request.id ? { ...item, ...result.request } : item
      )));
      if (changes.notifyClient && result.notificationSent === false) {
        toast.error('Message saved, but email delivery failed. The client can still see it in application tracking.');
      } else {
        toast.success(successMessage);
      }
    } catch (error) {
      console.error('Unable to update managed account request.', error);
      toast.error(error.message || 'The request could not be updated.');
    } finally {
      setUpdatingId('');
    }
  };

  const updateStatus = (request, status) => (
    updateRequest(request, { status }, 'Request status updated.')
  );

  const sendClientMessage = (request) => (
    updateRequest(request, {
      status: request.status,
      reviewNote: reviewNotes[request.id] ?? request.reviewNote ?? '',
      notifyClient: true
    }, 'Message sent to client.')
  );

  const toggleCredentials = async (request) => {
    if (revealedCredentials[request.id]) {
      setRevealedCredentials((current) => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
      return;
    }

    setLoadingCredentialsId(request.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/account-management/${encodeURIComponent(request.id)}/credentials`, {
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.credentials) {
        throw new Error(result.message || 'Read-only credentials could not be loaded.');
      }
      setRevealedCredentials((current) => ({ ...current, [request.id]: result.credentials }));
    } catch (error) {
      console.error('Unable to reveal account management credentials.', error);
      toast.error(error.message || 'Read-only credentials could not be loaded.');
    } finally {
      setLoadingCredentialsId('');
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] text-white">
      <AdminSidebar />
      <main className="min-h-screen px-4 pb-10 pt-20 sm:px-8 sm:pt-8 lg:pl-[19rem] lg:pr-10">
        <div className="mx-auto max-w-7xl">
          <header className="mb-7 flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-lime-300/80">Investrade / Administration</p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Managed Account Requests</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-400">
                Review client-submitted Forex and PSX account management agreements.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <AdminReportButton
                title="Investrade Managed Account Requests"
                fileName="investrade-managed-account-requests"
                rows={requests}
                columns={[
                  { key: 'trackingCode', label: 'Tracking Code' },
                  { key: 'fullName', label: 'Customer' },
                  { key: 'email', label: 'Email' },
                  { key: 'phone', label: 'Phone' },
                  { key: 'marketId', label: 'Market' },
                  { key: 'status', label: 'Status' },
                  { key: 'createdAt', label: 'Submitted', value: (row) => row.createdAt ? new Date(row.createdAt).toLocaleString() : '-' }
                ]}
              />
              <div className="inline-flex items-center gap-2 rounded-lg border border-lime-300/20 bg-lime-300/[0.06] px-3 py-2 text-xs font-semibold text-lime-200">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {requests.length} request{requests.length === 1 ? '' : 's'}
              </div>
            </div>
          </header>

          {loadError ? (
            <div className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-5">
              <p role="alert" className="text-sm text-rose-200">{loadError}</p>
              <button
                type="button"
                onClick={() => setReloadCount((count) => count + 1)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-gray-200 hover:bg-white/5"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : isLoading ? (
            <p role="status" className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-5 py-10 text-center text-sm text-gray-400">
              Loading managed account requests...
            </p>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-12 text-center">
              <p className="text-sm font-semibold text-gray-200">No managed account requests yet</p>
              <p className="mt-2 text-xs text-gray-500">Signed agreements submitted by clients will appear here.</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {requests.map((request) => (
                <article key={request.id} className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-lime-300">
                        {request.market || request.marketId}
                      </p>
                      <h2 className="mt-1 break-words text-base font-semibold text-white">{request.fullName}</h2>
                      <p className="mt-1 break-all text-xs text-gray-400">{request.email}</p>
                    </div>
                    <label className="flex shrink-0 flex-col gap-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      Status
                      <select
                        value={request.status}
                        disabled={updatingId === request.id}
                        onChange={(event) => void updateStatus(request, event.target.value)}
                        className="rounded-lg border border-white/10 bg-[#07110a] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-lime-300/50 disabled:opacity-50"
                      >
                        {statusOptions
                          .filter(([value]) => request.marketId === 'forex' || !value.startsWith('CREDENTIALS_'))
                          .map(([value, label]) => (
                            <option
                              key={value}
                              value={value}
                              disabled={value === 'CREDENTIALS_SUBMITTED' && !request.hasSubmittedCredentials}
                            >
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>

                  <dl className="mt-5 grid gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Phone</dt>
                      <dd className="mt-1 break-words text-xs text-gray-200">{request.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Form No.</dt>
                      <dd className="mt-1 break-words text-xs text-gray-200">{request.formNumber || 'Not assigned (legacy form)'}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                        {request.marketId === 'forex' ? 'MT5 ID' : 'Broker / CDC Account ID'}
                      </dt>
                      <dd className="mt-1 break-words text-xs text-gray-200">{request.accountNumber}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Submitted</dt>
                      <dd className="mt-1 text-xs text-gray-200">{formatDate(request.createdAt || request.requestedAt)}</dd>
                    </div>
                    {request.credentialAccountNumber && (
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Submitted MT5 ID</dt>
                        <dd className="mt-1 break-words text-xs text-gray-200">{request.credentialAccountNumber}</dd>
                      </div>
                    )}
                  </dl>

                  {request.hasSubmittedCredentials && (
                    <div className="mt-4 rounded-lg border border-white/[0.08] bg-black/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Investor / read-only access</p>
                          <p className="mt-1 text-[10px] text-gray-400">
                            Submitted {formatDate(request.credentialsSubmittedAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void toggleCredentials(request)}
                          disabled={loadingCredentialsId === request.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-gray-200 hover:bg-white/5 disabled:opacity-50"
                        >
                          {revealedCredentials[request.id] ? <EyeOff className="h-3 w-3" aria-hidden="true" /> : <Eye className="h-3 w-3" aria-hidden="true" />}
                          {loadingCredentialsId === request.id
                            ? 'Loading...'
                            : revealedCredentials[request.id] ? 'Hide credentials' : 'Reveal credentials'}
                        </button>
                      </div>
                      {revealedCredentials[request.id] && (
                        <dl className="mt-3 grid gap-2 border-t border-white/[0.08] pt-3 sm:grid-cols-2">
                          <div>
                            <dt className="text-[10px] text-gray-500">MT5 ID</dt>
                            <dd className="mt-1 break-all font-mono text-xs text-gray-200">{revealedCredentials[request.id].mt5LoginId}</dd>
                          </div>
                          <div>
                            <dt className="text-[10px] text-gray-500">Investor password</dt>
                            <dd className="mt-1 break-all font-mono text-xs text-amber-100">{revealedCredentials[request.id].investorPassword}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  )}

                  <div className="mt-5 border-t border-white/[0.08] pt-4">
                    {request.signedForm ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void openAuthenticatedFile(
                              `${API_BASE_URL}/api/account-management/${encodeURIComponent(request.id)}/signed-form`
                            ).catch((error) => toast.error(error.message || 'The signed agreement could not be opened.'));
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-lime-300/20 bg-lime-300/[0.06] px-3 py-2 text-xs font-semibold text-lime-200 transition hover:bg-lime-300/10"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Open agreement
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void downloadAuthenticatedFile(
                              `${API_BASE_URL}/api/account-management/${encodeURIComponent(request.id)}/signed-form?download=1`,
                              request.signedForm.originalName || 'signed-agreement'
                            ).catch((error) => toast.error(error.message || 'The signed agreement could not be downloaded.'));
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-gray-200 transition hover:bg-white/5"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Download
                        </button>
                        <span className="w-full truncate text-[10px] text-gray-500" title={request.signedForm.originalName}>
                          {request.signedForm.originalName || 'Signed agreement'}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-200">Signed agreement is not available.</p>
                    )}
                  </div>

                  <div className="mt-4 border-t border-white/[0.08] pt-4">
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500" htmlFor={`client-message-${request.id}`}>
                      Message to client
                    </label>
                    <textarea
                      id={`client-message-${request.id}`}
                      value={reviewNotes[request.id] ?? request.reviewNote ?? ''}
                      maxLength={2000}
                      rows={3}
                      onChange={(event) => setReviewNotes((current) => ({ ...current, [request.id]: event.target.value }))}
                      placeholder="Add guidance if the read-only credentials need to be corrected."
                      className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-[#07110a] px-3 py-2 text-xs text-white outline-none placeholder:text-gray-600 focus:border-lime-300/50"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] text-gray-500">Saved to the client tracker and emailed when possible.</p>
                      <button
                        type="button"
                        onClick={() => void sendClientMessage(request)}
                        disabled={updatingId === request.id || !(reviewNotes[request.id] ?? request.reviewNote ?? '').trim()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-2 text-[10px] font-bold text-black hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        {updatingId === request.id ? 'Sending...' : 'Send message'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminAccountManagementRequests;
