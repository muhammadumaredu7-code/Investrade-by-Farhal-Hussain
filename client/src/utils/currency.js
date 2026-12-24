export const parseCurrencyAmount = (value) => {
  const normalized = String(value ?? '').trim().replace(/(?:PKR|USD|\$)/gi, '').replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
};

const formatAmount = (amount, minimumFractionDigits, maximumFractionDigits) => (
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits,
    maximumFractionDigits
  }).format(amount)
);

export const formatPkrPrice = (amount) => (
  Number.isFinite(amount) ? `${formatAmount(amount, 0, 2)} PKR` : ''
);

export const formatUsdPrice = (amount) => (
  Number.isFinite(amount) ? `$${formatAmount(amount, 2, 2)}` : ''
);

export const convertPkrToUsd = (pkrValue, exchangeRate) => {
  const amount = parseCurrencyAmount(pkrValue);
  if (amount === null || !Number.isFinite(exchangeRate) || exchangeRate <= 0) return '';
  return formatUsdPrice(amount / exchangeRate);
};

export const getDiscountPercent = (discountLabel) => {
  const label = String(discountLabel || '');
  const match = label.match(/(-?\d+(?:\.\d+)?)\s*%/);
  if (!match) return label.includes('%') ? null : 0;

  const percent = Number(match[1]);
  return Number.isFinite(percent) && percent >= 0 && percent < 100 ? percent : null;
};

export const calculateVipPlanPrices = (basePricePKR, exchangeRate, discountLabel) => {
  const baseAmountPKR = parseCurrencyAmount(basePricePKR);
  const discountPercent = getDiscountPercent(discountLabel);
  if (
    baseAmountPKR === null
    || baseAmountPKR <= 0
    || !Number.isFinite(exchangeRate)
    || exchangeRate <= 0
    || discountPercent === null
  ) {
    return null;
  }

  const finalPricePKR = baseAmountPKR * (1 - discountPercent / 100);
  return {
    basePricePKR: formatPkrPrice(baseAmountPKR),
    basePriceUSD: formatUsdPrice(baseAmountPKR / exchangeRate),
    pricePKR: formatPkrPrice(finalPricePKR),
    priceUSD: formatUsdPrice(finalPricePKR / exchangeRate),
    discountPercent
  };
};
