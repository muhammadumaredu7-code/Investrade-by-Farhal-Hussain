const AUTH_REDIRECT_STORAGE_KEY = 'investrade-auth-redirect';

const getSafeInternalPath = (value) => {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return '';
  }
  return value;
};

export const storeAuthRedirect = (path) => {
  const safePath = getSafeInternalPath(path);
  if (!safePath) return;
  window.sessionStorage.setItem(AUTH_REDIRECT_STORAGE_KEY, safePath);
};

export const getPendingAuthRedirect = () => (
  getSafeInternalPath(window.sessionStorage.getItem(AUTH_REDIRECT_STORAGE_KEY))
);

export const consumeAuthRedirect = (fallback = '/home') => {
  const redirectTo = getPendingAuthRedirect();
  window.sessionStorage.removeItem(AUTH_REDIRECT_STORAGE_KEY);
  return redirectTo || fallback;
};
