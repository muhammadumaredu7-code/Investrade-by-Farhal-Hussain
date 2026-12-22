const ACCOUNT_OPENING_REFERRAL_STORAGE_PREFIX = 'investrade-account-opening-referral';

export const getAccountOpeningReferralStorageKey = (userId, marketId) => (
  `${ACCOUNT_OPENING_REFERRAL_STORAGE_PREFIX}-${encodeURIComponent(userId)}-${encodeURIComponent(marketId)}`
);

export const buildAccountOpeningReferralUrl = (marketId, referrerId, referralRemarks) => {
  const url = new URL('/account-opening', window.location.origin);
  url.searchParams.set('market', marketId);
  url.searchParams.set('referrer', referrerId);
  url.searchParams.set('referral', referralRemarks);
  return url.toString();
};

export const saveAccountOpeningReferralContext = (userId, marketId, referrerId, referralRemarks) => {
  window.localStorage.setItem(
    getAccountOpeningReferralStorageKey(userId, marketId),
    JSON.stringify({
      marketId,
      referrerId,
      referralRemarks,
      referralUrl: buildAccountOpeningReferralUrl(marketId, referrerId, referralRemarks)
    })
  );
};
