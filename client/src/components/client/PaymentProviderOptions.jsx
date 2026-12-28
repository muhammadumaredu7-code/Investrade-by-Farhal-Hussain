import { Building2, Coins, LoaderCircle, LockKeyhole } from 'lucide-react';

const formatAmount = (value) => {
  const match = String(value || '').match(/[\d,.]+/);
  if (!match) return null;
  const amount = Number(match[0].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const PaymentProviderOptions = ({
  onSelect,
  fiatPrice,
  cryptoPrice,
  isProcessing,
  error
}) => {
  const fiatAmount = formatAmount(fiatPrice);
  const cryptoAmount = formatAmount(cryptoPrice);

  return (
    <section aria-busy={isProcessing} className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-gray-300">
          <LockKeyhole className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-white">Choose your payment method</h4>
          <p className="mt-1 text-xs leading-relaxed text-gray-400">
            Select a provider to continue to its secure checkout.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-300/25 bg-rose-300/[0.07] p-3 text-xs leading-relaxed text-rose-100">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelect('bank_transfer')}
          disabled={isProcessing}
          className="group flex min-h-36 flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:border-[#a3e635]/60 hover:bg-[#a3e635]/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635] disabled:cursor-wait disabled:opacity-60"
        >
          <span className="flex w-full items-start justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="rounded-xl border border-[#a3e635]/25 bg-[#a3e635]/10 p-2.5 text-[#a3e635]">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold text-white">Bank transfer</span>
                <span className="mt-1 block text-[11px] leading-relaxed text-gray-400">
                  Temporary manual payment · admin verified
                </span>
              </span>
            </span>
            {fiatAmount && (
              <span className="shrink-0 text-right">
                <span className="block text-sm font-bold text-white">{fiatAmount}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">PKR</span>
              </span>
            )}
          </span>
          <span className="mt-4 flex min-h-9 items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-bold text-gray-200 transition group-hover:bg-white/10">
            {isProcessing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {isProcessing ? 'Preparing payment…' : 'Continue with bank transfer'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelect('crypto')}
          disabled={isProcessing}
          className="group flex min-h-36 flex-col justify-between rounded-2xl border border-[#f0b90b]/30 bg-[#f0b90b]/[0.04] p-4 text-left transition hover:border-[#f0b90b]/70 hover:bg-[#f0b90b]/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0b90b] disabled:cursor-wait disabled:opacity-60"
        >
          <span className="flex w-full items-start justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="rounded-xl border border-[#f0b90b]/30 bg-[#f0b90b]/10 p-2.5 text-[#f0b90b]">
                <Coins className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold text-white">Binance Pay</span>
                <span className="mt-1 block text-[11px] text-gray-400">Pay with USDT</span>
              </span>
            </span>
            {cryptoAmount && (
              <span className="shrink-0 text-right">
                <span className="block text-sm font-bold text-white">{cryptoAmount}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#f0b90b]">USDT</span>
              </span>
            )}
          </span>
          <span className="mt-4 flex min-h-9 items-center justify-center gap-2 rounded-xl bg-[#f0b90b] px-3 py-2 text-xs font-extrabold text-[#17130a] transition group-hover:bg-[#ffcf33]">
            {isProcessing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {isProcessing ? 'Opening secure checkout…' : 'Continue with Binance Pay'}
          </span>
        </button>
      </div>

      <p className="text-center text-[11px] leading-relaxed text-gray-500">
        Temporary bank transfer is available while the payment gateway integration is being finalized.
      </p>

      <p className="text-center text-[11px] leading-relaxed text-gray-500">
        Access is activated only after an administrator verifies your transfer.
      </p>
    </section>
  );
};

export default PaymentProviderOptions;
