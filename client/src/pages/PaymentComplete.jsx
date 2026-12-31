import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { API_BASE_URL, apiFetch} from '../config/api.js';

const PaymentComplete = () => {
  const [searchParams] = useSearchParams();
  const merchantTradeNo = (searchParams.get('merchantTradeNo') || '')
    .split(/[?&]/)[0]
    .trim();
  const cancelled = searchParams.get('cancelled') === 'true';
  const [status, setStatus] = useState(
    cancelled ? 'cancelled' : merchantTradeNo ? 'checking' : 'error'
  );
  const [error, setError] = useState(
    merchantTradeNo ? '' : 'The payment reference is missing.'
  );

  useEffect(() => {
    if (cancelled || !merchantTradeNo) return;
    let active = true;
    let attempts = 0;
    const checkStatus = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/payments/status/${encodeURIComponent(merchantTradeNo)}`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Payment status could not be checked.');
        }
        if (!active) return;
        if (result.status === 'paid') {
          setStatus('paid');
          return;
        }
        if (result.status === 'pending_review') {
          setStatus('pending_review');
          return;
        }
        if (result.status === 'rejected') {
          setStatus('rejected');
          return;
        }
        attempts += 1;
        if (attempts >= 20) {
          setStatus('pending');
          return;
        }
        window.setTimeout(checkStatus, 1500);
      } catch (requestError) {
        if (active) {
          setError(requestError.message || 'Payment status could not be checked.');
          setStatus('error');
        }
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, [cancelled, merchantTradeNo]);

  const content = status === 'paid'
    ? {
        Icon: CheckCircle2,
        title: 'Payment confirmed',
        message: 'Your purchase has been completed and access has been activated.',
        color: 'text-[#a3e635]'
      }
    : status === 'cancelled'
      ? {
          Icon: XCircle,
          title: 'Payment cancelled',
          message: 'No payment was completed. You can return and choose a provider again.',
          color: 'text-rose-300'
        }
      : status === 'pending'
        ? {
            Icon: Clock3,
            title: 'Payment is still pending',
            message: 'The provider has not confirmed this payment yet. Please wait a moment and refresh this page.',
            color: 'text-amber-300'
          }
        : status === 'pending_review'
          ? {
              Icon: Clock3,
              title: 'Payment screenshot under review',
              message: 'Your bank transfer proof has been received. Access will be activated after an administrator approves it.',
              color: 'text-amber-300'
            }
          : status === 'rejected'
            ? {
                Icon: XCircle,
                title: 'Payment screenshot not approved',
                message: 'Your transfer proof was not approved. Please contact support for help.',
                color: 'text-rose-300'
              }
        : status === 'error'
          ? {
              Icon: XCircle,
              title: 'Unable to confirm payment',
              message: error,
              color: 'text-rose-300'
            }
          : {
              Icon: Clock3,
              title: 'Checking payment',
              message: 'We are confirming your payment with the selected provider.',
              color: 'text-cyan-300'
            };

  const { Icon, title, message, color } = content;
  return (
    <main className="min-h-screen bg-[#020602] px-4 py-28 text-white">
      <div className="mx-auto max-w-lg rounded-3xl border border-[#a3e635]/30 bg-[#040e04] p-8 text-center shadow-[0_0_60px_rgba(163,230,53,0.2)]">
        <Icon className={`mx-auto h-14 w-14 ${color}`} />
        <h1 className="mt-5 text-2xl font-black">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-300">{message}</p>
        {merchantTradeNo && (
          <p className="mt-4 break-all text-[11px] text-gray-500">Reference: {merchantTradeNo}</p>
        )}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/dashboard" className="rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-black">
            Go to dashboard
          </Link>
          <Link to="/home" className="rounded-xl border border-white/15 px-5 py-3 text-xs font-bold text-gray-200">
            Return home
          </Link>
        </div>
      </div>
    </main>
  );
};

export default PaymentComplete;