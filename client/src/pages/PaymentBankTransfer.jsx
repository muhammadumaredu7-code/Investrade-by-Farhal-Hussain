import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, Check, Clock3, Copy, FileImage, LoaderCircle, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { API_BASE_URL, apiFetch} from '../config/api.js';

const requestJson = async (url, options = {}) => {
  const response = await apiFetch(url, { credentials: 'include', ...options });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Payment information could not be loaded.');
  return result;
};

const formatPKR = (amount) => Number(amount || 0).toLocaleString('en-PK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const PaymentBankTransfer = () => {
  const [searchParams] = useSearchParams();
  const merchantTradeNo = (searchParams.get('merchantTradeNo') || '').trim();
  const [settings, setSettings] = useState(null);
  const [order, setOrder] = useState(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : '', [file]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (!merchantTradeNo) throw new Error('The payment reference is missing.');
        const [settingsResult, orderResult] = await Promise.all([
          requestJson(`${API_BASE_URL}/api/payments/bank-transfer/settings`),
          requestJson(`${API_BASE_URL}/api/payments/bank-transfer/orders/${encodeURIComponent(merchantTradeNo)}`)
        ]);
        if (active) {
          setSettings(settingsResult.settings);
          setOrder(orderResult.order);
        }
      } catch (requestError) {
        if (active) setError(requestError.message || 'Payment details could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [merchantTradeNo]);

  useEffect(() => {
    if (!['pending_review', 'approving'].includes(order?.status)) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const result = await requestJson(`${API_BASE_URL}/api/payments/bank-transfer/orders/${encodeURIComponent(merchantTradeNo)}`);
        if (active) setOrder(result.order);
      } catch {
        if (active) setError('Payment status could not be refreshed. Please reload this page.');
      }
    };
    const intervalId = window.setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [merchantTradeNo, order?.status]);

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage('Copied to clipboard.');
    } catch {
      setError('Could not copy this value. Please select and copy it manually.');
    }
  };

  const submitProof = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!file) {
      setError('Choose a JPG or PNG screenshot of your completed bank transfer.');
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append('paymentProof', file);
      const result = await requestJson(
        `${API_BASE_URL}/api/payments/bank-transfer/submit/${encodeURIComponent(merchantTradeNo)}`,
        { method: 'POST', body }
      );
      setOrder((current) => ({ ...current, status: result.status }));
      setMessage(result.message);
      if (result.warnings?.length) setError(result.warnings.join(' '));
      setFile(null);
    } catch (requestError) {
      setError(requestError.message || 'The screenshot could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitted = ['pending_review', 'approving', 'paid', 'rejected'].includes(order?.status);
  return (
    <main className="min-h-screen bg-[#020602] px-4 py-16 text-white sm:py-24">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#a3e635]/25 bg-[#a3e635]/10 text-[#a3e635]">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[#a3e635]">Temporary bank transfer</p>
          <h1 className="mt-2 text-2xl font-black sm:text-3xl">Complete your payment</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-gray-400">
            Transfer the exact amount, then upload a clear screenshot. We scan its date and time; an admin verifies the proof before activating your purchase.
          </p>
        </header>

        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-sm text-gray-300" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-[#a3e635]" /> Loading secure payment details…
          </div>
        ) : error && !order ? (
          <div className="rounded-2xl border border-rose-300/25 bg-rose-300/[0.07] p-5 text-sm text-rose-100" role="alert">{error}</div>
        ) : !settings?.isConfigured ? (
          <div className="rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-6 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-amber-200" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-white">Bank transfer setup is not ready</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-300">An administrator must save the real bank details and QR code before customers can transfer money. No dummy account details are shown here.</p>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-7">
              <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Order</p>
                  <h2 className="mt-1 text-lg font-bold text-white">{order.itemTitle}</h2>
                  <p className="mt-1 break-all font-mono text-[11px] text-gray-500">{order.merchantTradeNo}</p>
                </div>
                <div className="rounded-xl border border-[#a3e635]/20 bg-[#a3e635]/[0.07] px-4 py-3 sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Transfer exactly</p>
                  <p className="mt-1 text-xl font-black text-[#c5f56a]">PKR {formatPKR(order.amount)}</p>
                </div>
              </div>

              <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
                <div className="space-y-3">
                  {[
                    ['Bank', settings.bankName],
                    ['Account name', settings.accountName],
                    ['Account number', settings.accountNumber],
                    ['IBAN', settings.iban]
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/20 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
                        <p className="mt-1 break-all text-sm font-semibold text-gray-100">{value}</p>
                      </div>
                      {label !== 'Bank' && (
                        <button type="button" onClick={() => void copy(value)} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label={`Copy ${label}`}>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {settings.qrCodeUrl && (
                  <div className="mx-auto w-full max-w-48 rounded-xl border border-white/10 bg-white p-3">
                    <img src={settings.qrCodeUrl} alt="Bank transfer payment QR code" className="aspect-square w-full object-contain" />
                    <p className="mt-2 text-center text-[10px] font-semibold text-gray-700">Scan to transfer</p>
                  </div>
                )}
              </div>
            </section>

            {['pending_review', 'approving'].includes(order.status) ? (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-5">
                <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" aria-hidden="true" />
                <div><h2 className="font-bold text-amber-100">{order.status === 'approving' ? 'Payment approval in progress' : 'Screenshot received · under review'}</h2><p className="mt-1 text-sm leading-relaxed text-gray-300">We scanned the transfer timestamp and sent the proof to the admin review queue. Access will be activated after approval.</p></div>
              </div>
            ) : order.status === 'paid' ? (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#a3e635]/25 bg-[#a3e635]/[0.06] p-5">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#a3e635]" aria-hidden="true" />
                <div><h2 className="font-bold text-[#d8fba3]">Payment approved</h2><p className="mt-1 text-sm text-gray-300">Your purchase has been activated.</p></div>
              </div>
            ) : order.status === 'rejected' ? (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-300/25 bg-rose-300/[0.06] p-5">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-200" aria-hidden="true" />
                <div><h2 className="font-bold text-rose-100">Payment screenshot was not approved</h2><p className="mt-1 text-sm text-gray-300">Please contact support or start a new checkout before submitting another transfer.</p></div>
              </div>
            ) : (
              <form onSubmit={submitProof} className="mt-5 rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-7">
                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-[#a3e635]" aria-hidden="true" />
                  <div><h2 className="font-bold text-white">Upload transfer screenshot</h2><p className="mt-1 text-xs leading-relaxed text-gray-400">The screenshot timestamp must be no more than {settings.maxScreenshotAgeValue ?? settings.maxScreenshotAgeHours} {settings.maxScreenshotAgeUnit || 'hours'} old. Upload a clear JPG or PNG showing the completed transfer date and time.</p></div>
                </div>
                <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/20 px-4 py-7 text-center transition hover:border-[#a3e635]/50">
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    onChange={(event) => {
                      setError('');
                      setFile(event.target.files?.[0] || null);
                    }}
                  />
                  {previewUrl ? (
                    <img src={previewUrl} alt="Selected transfer screenshot preview" className="max-h-56 rounded-lg object-contain" />
                  ) : (
                    <>
                      <FileImage className="h-8 w-8 text-gray-500" aria-hidden="true" />
                      <span className="mt-3 text-sm font-semibold text-gray-200">Choose a screenshot</span>
                      <span className="mt-1 text-xs text-gray-500">PNG or JPG · max 5 MB</span>
                    </>
                  )}
                  {file && <span className="mt-3 text-xs text-gray-400">{file.name}</span>}
                </label>
                {error && <p className="mt-4 rounded-lg border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs text-rose-100" role="alert">{error}</p>}
                {message && <p className="mt-4 text-xs text-[#c5f56a]" role="status">{message}</p>}
                <button type="submit" disabled={submitting || !file} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-4 py-3 text-sm font-extrabold text-[#11180a] transition hover:bg-[#baf35a] disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Scanning timestamp and submitting…</> : <><Upload className="h-4 w-4" aria-hidden="true" /> Submit payment screenshot</>}
                </button>
                <p className="mt-3 text-center text-[11px] leading-relaxed text-gray-500">Your screenshot is stored securely and only shared with the payment review team.</p>
              </form>
            )}
          </>
        )}
        {error && order && <p className="mt-4 rounded-lg border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs text-rose-100" role="alert">{error}</p>}
        {message && !submitted && <p className="mt-3 text-center text-xs text-[#c5f56a]" role="status">{message}</p>}
        <div className="mt-6 text-center"><Link to="/dashboard" className="text-xs font-semibold text-gray-400 hover:text-white">Return to dashboard</Link></div>
      </div>
    </main>
  );
};

export default PaymentBankTransfer;
