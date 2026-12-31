import { API_BASE_URL, apiFetch} from '../config/api.js';

export const startPaymentCheckout = async ({ itemType, itemId, plan = '', paymentMethod }) => {
  const response = await apiFetch(`${API_BASE_URL}/api/payments/checkout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemType, itemId, plan, paymentMethod })
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Payment checkout could not be started.');
  }
  if ((paymentMethod === 'bank_transfer' || result.paymentMethod === 'bank_transfer') && result.merchantTradeNo) {
    window.location.assign(`/payment-bank-transfer?merchantTradeNo=${encodeURIComponent(result.merchantTradeNo)}`);
    return;
  }
  if (!result.redirectUrl) throw new Error('The payment provider did not return a checkout link.');
  window.location.assign(result.redirectUrl);
};
