import { useCallback, useEffect, useState } from 'react';
import { Building2, Check, Clock3, ExternalLink, LoaderCircle, QrCode, RefreshCw, Save, Trash2, X } from 'lucide-react';
import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import { API_BASE_URL, apiFetch} from '../../config/api.js';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const requestJson = async (url, options = {}) => {
  const response = await apiFetch(url, { credentials: 'include', ...options });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Request could not be completed.');
  return result;
};

const formatDate = (value) => value
  ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(new Date(value))
  : 'Not detected';

const AdminBankTransfers = () => {
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [qrFile, setQrFile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rejectionReasons, setRejectionReasons] = useState({});

  const loadData = useCallback(async () => {
    const [settingsResult, reviewsResult] = await Promise.all([
      requestJson(`${API_BASE_URL}/api/payments/bank-transfer/settings`),
      requestJson(`${API_BASE_URL}/api/payments/bank-transfer/reviews`)
    ]);
    setSettings(settingsResult.settings);
    setDraft(settingsResult.settings);
    setReviews(reviewsResult.reviews);
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      try {
        const [settingsResult, reviewsResult] = await Promise.all([
          requestJson(`${API_BASE_URL}/api/payments/bank-transfer/settings`),
          requestJson(`${API_BASE_URL}/api/payments/bank-transfer/reviews`)
        ]);
        if (active) {
          setSettings(settingsResult.settings);
          setDraft(settingsResult.settings);
          setReviews(reviewsResult.reviews);
        }
      } catch (loadError) {
        if (active) setError(loadError.message || 'Bank transfer data could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitialData();
    return () => {
      active = false;
    };
  }, [loadData]);

  const setField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const body = new FormData();
      ['bankName', 'accountName', 'accountNumber', 'iban', 'maxScreenshotAgeValue', 'maxScreenshotAgeUnit'].forEach((field) => {
        body.append(field, String(draft[field] ?? ''));
      });
      body.append('qrCodeUrl', qrFile ? '' : draft.qrCodeUrl || '');
      if (qrFile) body.append('qrCode', qrFile);
      const result = await requestJson(`${API_BASE_URL}/api/payments/bank-transfer/settings`, {
        method: 'PUT',
        body
      });
      setSettings(result.settings);
      setDraft(result.settings);
      setQrFile(null);
      setNotice(result.settings.isConfigured
        ? 'Bank transfer details saved. The payment option is now available to customers.'
        : 'Customers cannot pay until valid bank details are saved.');
    } catch (saveError) {
      setError(saveError.message || 'Bank transfer settings could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const resetSettings = async () => {
    if (!window.confirm('Reset bank details to demo placeholders? This disables bank transfer checkout.')) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await requestJson(`${API_BASE_URL}/api/payments/bank-transfer/settings`, { method: 'DELETE' });
      setSettings(result.settings);
      setDraft(result.settings);
      setQrFile(null);
      setNotice('Bank details reset to placeholders. Customer transfers are disabled.');
    } catch (resetError) {
      setError(resetError.message || 'Bank transfer settings could not be reset.');
    } finally {
      setSaving(false);
    }
  };

  const reviewPayment = async (review, action) => {
    setActingId(review.id);
    setError('');
    setNotice('');
    try {
      const result = await requestJson(`${API_BASE_URL}/api/payments/bank-transfer/reviews/${encodeURIComponent(review.id)}/${action}`, {
        method: 'POST',
        headers: action === 'reject' ? { 'Content-Type': 'application/json' } : undefined,
        body: action === 'reject' ? JSON.stringify({ reason: rejectionReasons[review.id] || '' }) : undefined
      });
      setNotice([result.message, ...(result.warnings || [])].filter(Boolean).join(' '));
      await loadData();
    } catch (actionError) {
      setError(actionError.message || 'Payment review could not be updated.');
    } finally {
      setActingId('');
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] text-white">
      <AdminSidebar />
      <main className="min-h-screen px-4 pb-10 pt-20 sm:px-8 sm:pt-8 lg:pl-[19rem] lg:pr-10">
        <div className="mx-auto max-w-7xl">
          <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300/80">Investrade / Administration</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Bank transfers &amp; payment reviews</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-400">Manage the temporary bank details, set the screenshot age limit, and approve genuine transfers to activate purchases.</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <AdminReportButton
                title="Investrade Bank Transfer Reviews"
                fileName="investrade-bank-transfer-reviews"
                rows={reviews}
                columns={[
                  { key: 'reference', label: 'Reference' },
                  { key: 'customerName', label: 'Customer' },
                  { key: 'customerEmail', label: 'Email' },
                  { key: 'amount', label: 'Amount' },
                  { key: 'currency', label: 'Currency' },
                  { key: 'status', label: 'Status' },
                  { key: 'createdAt', label: 'Submitted', value: (row) => row.createdAt ? formatDate(row.createdAt) : '-' }
                ]}
              />
              <button type="button" onClick={() => void loadData().catch((loadError) => setError(loadError.message))} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-gray-200 hover:bg-white/[0.06]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
              </button>
            </div>
          </header>

          {error && <p className="mb-5 rounded-xl border border-rose-300/25 bg-rose-300/[0.07] p-4 text-sm text-rose-100" role="alert">{error}</p>}
          {notice && <p className="mb-5 rounded-xl border border-[#a3e635]/20 bg-[#a3e635]/[0.06] p-4 text-sm text-[#d8fba3]" role="status">{notice}</p>}
          {loading || !draft ? (
            <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 p-12 text-sm text-gray-300"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading bank transfer workspace…</div>
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200"><Building2 className="h-5 w-5" /></span>
                    <div><h2 className="font-bold">Customer bank details</h2><p className="mt-1 text-xs text-gray-500">Editable temporary payment settings</p></div>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${settings?.isConfigured ? 'border-[#a3e635]/25 bg-[#a3e635]/10 text-[#c5f56a]' : 'border-amber-300/25 bg-amber-300/10 text-amber-100'}`}>
                    {settings?.isConfigured ? 'CHECKOUT ACTIVE' : 'DEMO / INCOMPLETE'}
                  </span>
                </div>
                {!settings?.isConfigured && <p className="mb-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-xs leading-relaxed text-amber-100">Demo placeholders are not shown to customers. Save valid bank details to enable checkout; adding a QR code is optional.</p>}
                <form onSubmit={saveSettings} className="space-y-4">
                  {[
                    ['bankName', 'Bank name', 'e.g. your bank name'],
                    ['accountName', 'Account holder name', 'Name registered on the account'],
                    ['accountNumber', 'Account number', 'Digits only'],
                    ['iban', 'IBAN', 'Pakistan IBAN']
                  ].map(([field, label, placeholder]) => (
                    <label key={field} className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-gray-300">{label}</span>
                      <input value={draft[field] || ''} onChange={(event) => setField(field, event.target.value)} placeholder={placeholder} required className="w-full rounded-xl border border-white/10 bg-black/20 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#a3e635]/50" />
                    </label>
                  ))}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-gray-300">Maximum screenshot age</span>
                    <span className="flex items-center gap-3">
                      <input type="number" min="1" max={({ hours: 48, days: 365, months: 120, years: 10 })[draft.maxScreenshotAgeUnit || 'hours']} step="1" value={draft.maxScreenshotAgeValue ?? draft.maxScreenshotAgeHours ?? 2} onChange={(event) => setField('maxScreenshotAgeValue', event.target.value)} required className="w-28 rounded-xl border border-white/10 bg-black/20 px-3.5 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50" />
                      <select value={draft.maxScreenshotAgeUnit || 'hours'} onChange={(event) => setField('maxScreenshotAgeUnit', event.target.value)} className="rounded-xl border border-white/10 bg-[#111] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50">
                        {['hours', 'days', 'months', 'years'].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </span>
                    <span className="mt-1.5 block text-[10px] text-gray-500">Hours: up to 48 · Days: up to 365 · Months: up to 120 · Years: up to 10</span>
                  </label>
                  <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-gray-200"><QrCode className="h-4 w-4 text-[#a3e635]" /> Transfer QR code <span className="text-[10px] font-medium text-gray-500">(optional)</span></div>
                    <input type="file" accept="image/jpeg,image/png" onChange={(event) => setQrFile(event.target.files?.[0] || null)} className="mt-3 block w-full text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" />
                    {qrFile ? <p className="mt-2 text-[11px] text-gray-400">{qrFile.name}</p> : draft.qrCodeUrl ? <a href={draft.qrCodeUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-cyan-200 hover:underline">View current QR image <ExternalLink className="h-3 w-3" /></a> : <p className="mt-2 text-[11px] text-amber-200">No QR image saved yet.</p>}
                    <p className="mt-2 text-[10px] text-gray-500">Selecting a new image replaces the current QR code. JPG or PNG, up to 5 MB.</p>
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button type="submit" disabled={saving} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-4 py-3 text-sm font-extrabold text-[#11180a] hover:bg-[#baf35a] disabled:opacity-50"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save bank details'}</button>
                    <button type="button" onClick={() => void resetSettings()} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300/20 px-4 py-3 text-xs font-semibold text-rose-100 hover:bg-rose-300/[0.06] disabled:opacity-50"><Trash2 className="h-4 w-4" /> Reset</button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/20 bg-amber-400/10 text-amber-200"><Clock3 className="h-5 w-5" /></span><div><h2 className="font-bold">Awaiting approval</h2><p className="mt-1 text-xs text-gray-500">{reviews.length} transfer{reviews.length === 1 ? '' : 's'} in the review queue</p></div></div>
                  <span className="rounded-full border border-amber-300/20 bg-amber-300/[0.07] px-2.5 py-1 text-[10px] font-bold text-amber-100">MANUAL REVIEW</span>
                </div>
                {reviews.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 px-5 py-12 text-center"><Check className="mx-auto h-7 w-7 text-gray-600" /><p className="mt-3 text-sm font-semibold text-gray-300">No transfers waiting</p><p className="mt-1 text-xs text-gray-500">New payment screenshots will appear here and be emailed to admins.</p></div>
                ) : (
                  <div className="space-y-4">
                    {reviews.map((review) => (
                      <article key={review.id} className="rounded-xl border border-white/[0.09] bg-black/20 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div><h3 className="font-bold text-white">{review.itemTitle}</h3><p className="mt-1 text-xs text-gray-400">{review.customerName} · {review.customerEmail}</p><p className="mt-1 break-all font-mono text-[10px] text-gray-600">{review.merchantTradeNo}</p></div>
                          <p className="text-right text-sm font-extrabold text-[#c5f56a]">PKR {Number(review.amount).toLocaleString('en-PK')}</p>
                        </div>
                        <div className="mt-3 grid gap-2 rounded-lg bg-white/[0.035] p-3 text-xs sm:grid-cols-2">
                          <p><span className="text-gray-500">Transfer timestamp: </span><span className="text-gray-200">{formatDate(review.transferTimestamp)} PKT</span></p>
                          <p><span className="text-gray-500">Submitted: </span><span className="text-gray-200">{formatDate(review.submittedAt)} PKT</span></p>
                        </div>
                        <a href={review.proofUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.05] px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/10"><ExternalLink className="h-3.5 w-3.5" /> Open transfer screenshot</a>
                        <label className="mt-3 block"><span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">Rejection reason (optional)</span><input value={rejectionReasons[review.id] || ''} onChange={(event) => setRejectionReasons((current) => ({ ...current, [review.id]: event.target.value }))} maxLength={500} placeholder="Tell the customer what needs attention" className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-xs text-white outline-none focus:border-white/25" /></label>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button type="button" disabled={Boolean(actingId)} onClick={() => void reviewPayment(review, 'approve')} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#a3e635] px-3 py-2.5 text-xs font-extrabold text-[#11180a] disabled:opacity-50">{actingId === review.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve &amp; activate</button>
                          <button type="button" disabled={Boolean(actingId)} onClick={() => void reviewPayment(review, 'reject')} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-300/20 bg-rose-300/[0.05] px-3 py-2.5 text-xs font-bold text-rose-100 hover:bg-rose-300/10 disabled:opacity-50"><X className="h-4 w-4" /> Reject screenshot</button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminBankTransfers;
