import { API_BASE_URL } from '../config/api.js';

export const startPaymentCheckout = async ({ itemType, itemId, plan = '', paymentMethod }) => {
  const response = await fetch(`${API_BASE_URL}/api/payments/checkout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemType, itemId, plan, paymentMethod })
  });
  const result = await response.json();
  if (!response.ok || !result.success || !result.redirectUrl) {
    throw new Error(result.message || 'Payment checkout could not be started.');
  }
  window.location.assign(result.redirectUrl);
};
