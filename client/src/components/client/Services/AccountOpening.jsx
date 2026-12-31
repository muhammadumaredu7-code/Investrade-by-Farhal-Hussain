import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import DeleteApplicationDialog from './DeleteApplicationDialog.jsx';
import {
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Globe2,
  Building2,
  Coins,
  ArrowRight,
  Zap,
  Wallet,
  Lock,
  X,
  ExternalLink,
  UserCheck,
  Briefcase,
  GraduationCap,
  House,
  UserRound,
  Check,
  Copy,
  MessageCircle,
  ChevronDown,
  Upload,
  BadgeCheck,
  Download,
  Edit3,
  Trash2
} from 'lucide-react';

import dummyData from '../../../assets/dummyData.json';
import { useAppContext } from '../../../context/AppContext';
import { useAuth } from '../../../context/authContext.js';
import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import { storeAuthRedirect } from '../../../utils/authRedirect.js';
import {
  buildAccountOpeningReferralUrl,
  getAccountOpeningReferralStorageKey,
  saveAccountOpeningReferralContext
} from '../../../utils/accountOpeningReferral.js';

const occupationIconMap = {
  BriefcaseBusiness: Briefcase,
  GraduationCap,
  House,
  UserRound
};

const MAX_TRANSFER_SCREENSHOT_SIZE = 1024 * 1024;
const ACCEPTED_TRANSFER_SCREENSHOT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_ACCOUNT_DOCUMENT_SIZE = 10 * 1024 * 1024;
const ACCEPTED_ACCOUNT_DOCUMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);
const PENDING_FOREX_REGISTRATION_KEY = 'investrade-pending-forex-registration';
const REQUEST_DRAFT_STORAGE_PREFIX = 'investrade-account-opening-draft';
const LEGACY_FOREX_REFERRAL_STORAGE_PREFIX = 'investrade-forex-referral';
const PSX_TRANSFER_WHATSAPP_MESSAGE = [
  'Hello Investrade Support,',
  '',
  'I already have a PSX account and would like to transfer it to Investrade for professional trading guidance, market insights and signals, and dedicated customer support.',
  '',
  'Please guide me through the transfer process and let me know the required documents. Thank you.'
].join('\n');
const applicationStatusClasses = {
  PENDING: 'border-amber-300/25 bg-amber-300/10 text-amber-200',
  REVIEWING: 'border-sky-300/25 bg-sky-300/10 text-sky-200',
  VERIFICATION_CDC: 'border-violet-300/25 bg-violet-300/10 text-violet-200',
  VERIFICATION_NCCPL: 'border-indigo-300/25 bg-indigo-300/10 text-indigo-200',
  APPROVED: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200',
  REJECTED: 'border-rose-300/25 bg-rose-300/10 text-rose-200'
};

const getAccountVideoEmbedUrl = (videoUrl) => {
  if (!videoUrl?.trim()) return '';

  try {
    const url = new URL(videoUrl.trim());
    const hostname = url.hostname.toLowerCase();

    if (hostname === 'youtu.be' || hostname.endsWith('.youtube.com') || hostname === 'youtube.com') {
      const videoId = hostname === 'youtu.be'
        ? url.pathname.split('/').filter(Boolean)[0]
        : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
      return videoId ? `https://www.youtube.com/embed/${videoId}` : '';
    }

    if (hostname === 'drive.google.com') {
      const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get('id');
      return fileId ? `https://drive.google.com/file/d/${fileId}/preview` : '';
    }
  } catch {
    return '';
  }

  return '';
};

const getContactWhatsAppNumber = (contactInfo = []) => {
  const phone = contactInfo.find((item) => item.icon === 'Phone')?.value || '';
  const phoneDigits = String(phone).replace(/\D/g, '');
  return /^[1-9]\d{7,14}$/.test(phoneDigits) ? phoneDigits : '';
};

const getRequestDraftStorageKey = (userId, marketId, referrerId, referralRemarks) => {
  const identity = referrerId && referralRemarks
    ? `referral-${encodeURIComponent(referrerId)}-${encodeURIComponent(referralRemarks)}`
    : `user-${encodeURIComponent(userId || 'anonymous')}`;
  return `${REQUEST_DRAFT_STORAGE_PREFIX}-${identity}-${encodeURIComponent(marketId)}`;
};

const getLegacyForexReferralStorageKey = (userId) => (
  `${LEGACY_FOREX_REFERRAL_STORAGE_PREFIX}-${encodeURIComponent(userId)}`
);

const readSavedReferralContext = (userId, marketId) => {
  let savedReferral = window.localStorage.getItem(getAccountOpeningReferralStorageKey(userId, marketId));
  if (!savedReferral && marketId === 'forex') {
    savedReferral = window.localStorage.getItem(getLegacyForexReferralStorageKey(userId));
  }
  if (!savedReferral) return null;

  const parsedReferral = JSON.parse(savedReferral);
  if (
    parsedReferral?.marketId !== marketId
    || typeof parsedReferral.referrerId !== 'string'
    || !parsedReferral.referrerId
    || typeof parsedReferral.referralRemarks !== 'string'
    || !parsedReferral.referralRemarks
    || parsedReferral.referralUrl !== buildAccountOpeningReferralUrl(
      marketId,
      parsedReferral.referrerId,
      parsedReferral.referralRemarks
    )
  ) {
    throw new Error('The saved account-opening referral link has an invalid format.');
  }
  return parsedReferral;
};

const writeRequestDraft = (storageKey, draft) => {
  window.localStorage.setItem(storageKey, JSON.stringify({
    ...draft,
    savedAt: new Date().toISOString()
  }));
};

const AccountOpening = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { siteContent } = useAppContext();
  const transferWhatsAppNumber = getContactWhatsAppNumber(
    siteContent.contactPage?.contactInfo ?? dummyData.contactPage.contactInfo
  );
  const transferWhatsAppHref = transferWhatsAppNumber
    ? `https://wa.me/${transferWhatsAppNumber}?text=${encodeURIComponent(PSX_TRANSFER_WHATSAPP_MESSAGE)}`
    : '';
  const isTrackingApplications = searchParams.get('track') === 'true';
  const routeMarketId = searchParams.get('market');
  const pageData = siteContent.accountOpeningPage;
  const registrationConfig = pageData?.psxRegistration || {};
  const occupationOptions = pageData.occupationOptions || [];
  const [selectedMarketId, setSelectedMarketId] = useState(() => (
    ['psx', 'pmex', 'forex'].includes(searchParams.get('market'))
      ? searchParams.get('market')
      : 'forex'
  ));
  const [isTransferAccountView, setIsTransferAccountView] = useState(false);
  const referralRemarks = searchParams.get('referral') || '';
  const referralUserId = searchParams.get('referrer') || '';
  const [forexReferralResult, setForexReferralResult] = useState(null);
  const currentForexReferralKey = `${referralUserId}|${referralRemarks}`;
  const hasCurrentForexReferralResult = forexReferralResult?.key === currentForexReferralKey;
  const forexReferralDetails = hasCurrentForexReferralResult
    ? forexReferralResult.referral
    : null;
  const forexReferralStatus = !referralUserId && !referralRemarks
    ? 'idle'
    : !referralUserId || !referralRemarks
      ? 'error'
      : hasCurrentForexReferralResult
        ? forexReferralResult.status
        : 'loading';

  // PSX Selection Modal State
  const [isPsxModalOpen, setIsPsxModalOpen] = useState(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [isForexFollowupOpen, setIsForexFollowupOpen] = useState(false);
  const [isMt5GuideOpen, setIsMt5GuideOpen] = useState(false);
  const [isRequestSubmittedOpen, setIsRequestSubmittedOpen] = useState(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [hasSavedRequestDraft, setHasSavedRequestDraft] = useState(false);
  const [pendingForexRequest, setPendingForexRequest] = useState(null);
  const [trackedApplications, setTrackedApplications] = useState([]);
  const [trackedApplicationsUserId, setTrackedApplicationsUserId] = useState(null);
  const [hasLoadedTrackedApplications, setHasLoadedTrackedApplications] = useState(false);
  const [isLoadingTracking, setIsLoadingTracking] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackingRetry, setTrackingRetry] = useState(0);
  const [editingApplication, setEditingApplication] = useState(null);
  const [applicationEditData, setApplicationEditData] = useState(null);
  const [applicationEditFiles, setApplicationEditFiles] = useState({});
  const [isSavingApplication, setIsSavingApplication] = useState(false);
  const [deletingApplication, setDeletingApplication] = useState(null);
  const [isDeletingApplication, setIsDeletingApplication] = useState(false);
  const pendingRequestRestoreRef = useRef(false);
  const [transferScreenshot, setTransferScreenshot] = useState(null);
  const [mt5Id, setMt5Id] = useState('');
  const [submittedMt5Id, setSubmittedMt5Id] = useState('');
  const [selectedOccupations, setSelectedOccupations] = useState([]);
  const [requestForm, setRequestForm] = useState(() => Object.fromEntries(
    (pageData?.requestFields || []).map((field) => [field.key, ''])
  ));
  const requestFormRef = useRef(requestForm);

  useEffect(() => {
    if (!referralUserId || !referralRemarks) return undefined;
    const controller = new AbortController();
    const loadReferralDetails = async () => {
      try {
        const params = new URLSearchParams({ referral: referralRemarks });
        const response = await apiFetch(
          `${API_BASE_URL}/api/users/referrals/${encodeURIComponent(referralUserId)}/forex?${params}`,
          { signal: controller.signal }
        );
        const result = await response.json();
        if (!response.ok || !result.success || !result.referral) {
          throw new Error(result.message || 'Forex referral details could not be loaded.');
        }
        setForexReferralResult({
          key: currentForexReferralKey,
          referral: result.referral,
          status: 'loaded'
        });
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Unable to load Forex referral details.', error);
        setForexReferralResult({
          key: currentForexReferralKey,
          referral: null,
          status: 'error'
        });
      }
    };

    void loadReferralDetails();
    return () => controller.abort();
  }, [currentForexReferralKey, referralRemarks, referralUserId]);
  const currentTrackedApplications = trackedApplicationsUserId === user?._id ? trackedApplications : [];
  const currentTrackingError = trackedApplicationsUserId === user?._id ? trackingError : '';
  const hasLoadedCurrentApplications = trackedApplicationsUserId === user?._id && hasLoadedTrackedApplications;
  const isLoadingCurrentApplications = Boolean(user?._id) && (
    trackedApplicationsUserId !== user._id
    || isLoadingTracking
    || (!hasLoadedCurrentApplications && !currentTrackingError)
  );

  useEffect(() => {
    requestFormRef.current = requestForm;
  }, [requestForm]);

  useEffect(() => {
    if (!editingApplication) return undefined;

    const body = document.body;
    const root = document.documentElement;
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    const previousBodyOverflow = body.style.overflow;
    const previousRootOverflow = root.style.overflow;
    const previousPaddingRight = body.style.paddingRight;

    if (scrollbarWidth > 0) {
      const currentPaddingRight = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }
    body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';

    return () => {
      body.style.overflow = previousBodyOverflow;
      root.style.overflow = previousRootOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [editingApplication]);

  useEffect(() => {
    const userId = user?._id || user?.id;
    if (
      isAuthLoading
      || !userId
      || routeMarketId !== selectedMarketId
      || !referralUserId
      || !referralRemarks
    ) return;
    try {
      saveAccountOpeningReferralContext(userId, selectedMarketId, referralUserId, referralRemarks);
    } catch (error) {
      console.error('Unable to save the account-opening referral link.', error);
      toast.error('Your account-opening referral link could not be saved on this device.');
    }
  }, [
    isAuthLoading,
    routeMarketId,
    referralRemarks,
    referralUserId,
    selectedMarketId,
    user?._id,
    user?.id
  ]);

  useEffect(() => {
    const userId = user?._id || user?.id;
    if (!userId && !(referralUserId && referralRemarks)) return;
    if (!Object.values(requestForm).some((value) => String(value || '').trim())) return;
    try {
      writeRequestDraft(
        getRequestDraftStorageKey(userId, selectedMarketId, referralUserId, referralRemarks),
        {
          marketId: selectedMarketId,
          referrerId: referralUserId,
          referralRemarks,
          referralUrl: referralUserId && referralRemarks
            ? buildAccountOpeningReferralUrl(selectedMarketId, referralUserId, referralRemarks)
            : '',
          formResponses: requestForm
        }
      );
    } catch (error) {
      console.error('Unable to auto-save the account-opening draft.', error);
    }
  }, [referralRemarks, referralUserId, requestForm, selectedMarketId, user?._id, user?.id]);

  useEffect(() => {
    const handlePageExit = () => {
      const userId = user?._id || user?.id;
      if (!userId && !(referralUserId && referralRemarks)) return;
      const formResponses = requestFormRef.current;
      if (!Object.values(formResponses).some((value) => String(value || '').trim())) return;
      try {
        writeRequestDraft(
          getRequestDraftStorageKey(userId, selectedMarketId, referralUserId, referralRemarks),
          {
            marketId: selectedMarketId,
            referrerId: referralUserId,
            referralRemarks,
            referralUrl: referralUserId && referralRemarks
              ? buildAccountOpeningReferralUrl(selectedMarketId, referralUserId, referralRemarks)
              : '',
            formResponses
          }
        );
      } catch (error) {
        console.error('Unable to save the account-opening draft on page exit.', error);
      }
    };
    window.addEventListener('pagehide', handlePageExit);
    return () => window.removeEventListener('pagehide', handlePageExit);
  }, [referralRemarks, referralUserId, selectedMarketId, user?._id, user?.id]);



  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (isAuthLoading || !user?._id) return undefined;

    const controller = new AbortController();
    const loadTrackedApplications = async () => {
      setTrackedApplicationsUserId(user._id);
      setHasLoadedTrackedApplications(false);
      setIsLoadingTracking(true);
      setTrackingError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/accounts/mine`, {
          credentials: 'include',
          signal: controller.signal
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.accounts)) {
          throw new Error(result.message || 'Your applications could not be loaded.');
        }
        setTrackedApplications(result.accounts);
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Unable to load the signed-in user account applications.', error);
        setTrackingError(error.message || 'Your applications could not be loaded.');
      } finally {
        if (!controller.signal.aborted) {
          setHasLoadedTrackedApplications(true);
          setIsLoadingTracking(false);
        }
      }
    };

    void loadTrackedApplications();
    const refreshAfterReturn = () => setTrackingRetry((attempt) => attempt + 1);
    window.addEventListener('pageshow', refreshAfterReturn);
    return () => {
      controller.abort();
      window.removeEventListener('pageshow', refreshAfterReturn);
    };
  }, [isAuthLoading, trackingRetry, user?._id]);

  useEffect(() => {
    const restorePendingForexRequest = async () => {
      if (pendingRequestRestoreRef.current) return;
      let storedRequest;
      try {
        const pendingRequest = window.sessionStorage.getItem(PENDING_FOREX_REGISTRATION_KEY);
        if (!pendingRequest) return;
        storedRequest = JSON.parse(pendingRequest);
      } catch (error) {
        console.error('Unable to restore the pending Forex registration.', error);
        toast.error('Your pending account form could not be restored. Please contact our team.');
        return;
      }

      if (!storedRequest?.accountId || !storedRequest?.completionToken) {
        console.error('The pending Forex registration is missing its account ID or completion token.');
        toast.error('Your secure account-completion link could not be identified. Please restart the request.');
        return;
      }

      pendingRequestRestoreRef.current = true;
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/accounts/forex/complete/${encodeURIComponent(storedRequest.accountId)}`, {
          headers: { 'X-Forex-Completion-Token': storedRequest.completionToken }
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Your Forex account request could not be loaded.');
        }

        if (result.account.mt5LoginId && result.account.status !== 'PENDING') {
          window.sessionStorage.removeItem(PENDING_FOREX_REGISTRATION_KEY);
          setSubmittedMt5Id(result.account.mt5LoginId);
          setIsRequestSubmittedOpen(true);
          return;
        }

        setPendingForexRequest(result.account);
        setSelectedMarketId('forex');
        setIsRequestModalOpen(false);
        setIsMt5GuideOpen(false);
        setIsForexFollowupOpen(true);
      } catch (error) {
        pendingRequestRestoreRef.current = false;
        console.error('Unable to load the pending Forex registration.', error);
        toast.error(error.message || 'Your pending account form could not be loaded.');
      }
    };

    void restorePendingForexRequest();
    window.addEventListener('pageshow', restorePendingForexRequest);
    return () => window.removeEventListener('pageshow', restorePendingForexRequest);
  }, []);

  const openApplicationEditor = (application) => {
    setEditingApplication(application);
    setApplicationEditData({
      fullName: application.fullName || '',
      email: application.email || '',
      phone: application.phone || '',
      occupation: application.occupation || '',
      message: application.message || '',
      formResponses: { ...(application.formResponses || {}) }
    });
    setApplicationEditFiles({});
  };

  const updateTrackedApplication = (application) => {
    setTrackedApplications((current) => current.map((item) => (
      item.id === application.id ? application : item
    )));
  };

  const handleApplicationEditSubmit = async (event) => {
    event.preventDefault();
    if (!editingApplication || !applicationEditData || !user?._id) return;

    setIsSavingApplication(true);
    try {
      const requestBody = new FormData();
      requestBody.append('fullName', applicationEditData.fullName.trim());
      requestBody.append('email', applicationEditData.email.trim());
      requestBody.append('phone', applicationEditData.phone.trim());
      requestBody.append('occupation', applicationEditData.occupation.trim());
      requestBody.append('message', applicationEditData.message.trim());
      requestBody.append('formResponses', JSON.stringify({
        ...applicationEditData.formResponses,
        fullName: applicationEditData.fullName.trim(),
        email: applicationEditData.email.trim(),
        ...(editingApplication.marketId === 'psx'
          ? { mobileNumber: applicationEditData.phone.trim() }
          : { phone: applicationEditData.phone.trim() }),
        occupation: applicationEditData.occupation.trim(),
        message: applicationEditData.message.trim()
      }));
      Object.entries(applicationEditFiles).forEach(([key, file]) => {
        if (file) requestBody.append(key, file);
      });

      const response = await apiFetch(`${API_BASE_URL}/api/accounts/mine/${encodeURIComponent(editingApplication.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        body: requestBody
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.account) {
        throw new Error(result.message || 'The application could not be updated.');
      }

      updateTrackedApplication(result.account);
      setEditingApplication(null);
      setApplicationEditData(null);
      setApplicationEditFiles({});
      toast.success('Your application details have been updated.');
    } catch (error) {
      console.error('Unable to update the client account application.', error);
      toast.error(error.message || 'Your application could not be updated.');
    } finally {
      setIsSavingApplication(false);
    }
  };

  const handleApplicationDelete = async () => {
    if (!deletingApplication) return;

    setIsDeletingApplication(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/accounts/mine/${encodeURIComponent(deletingApplication.id)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'The application could not be deleted.');
      }

      setTrackedApplications((current) => current.filter((item) => item.id !== deletingApplication.id));
      setDeletingApplication(null);
      toast.success('Your application has been deleted.');
    } catch (error) {
      console.error('Unable to delete the client account application.', error);
      toast.error(error.message || 'Your application could not be deleted.');
    } finally {
      setIsDeletingApplication(false);
    }
  };

  if (isTrackingApplications) {
    return (
      <>
      <main className="relative min-h-screen bg-[#020602] px-3 pb-12 pt-24 text-white sm:px-6 sm:pb-16 sm:pt-28 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] opacity-20" />
        <section className="relative mx-auto max-w-6xl space-y-5 sm:space-y-6">
          <header className="flex flex-col gap-4 rounded-3xl border border-[#a3e635]/20 bg-[#040e04]/90 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 lg:p-8">
            <div className="min-w-0 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#a3e635] sm:text-xs">Client applications</p>
              <h1 className="text-xl font-black sm:text-3xl">Track your application</h1>
              <p className="max-w-xl text-xs leading-relaxed text-gray-400 sm:text-sm">
                Review the latest status of account applications submitted from your profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/account-opening')}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-gray-200 transition hover:border-[#a3e635]/40 hover:text-[#a3e635] sm:w-auto"
            >
              <ArrowRight className="h-4 w-4 rotate-180" />
              Back to account opening
            </button>
          </header>

          {isAuthLoading ? (
            <div role="status" className="mx-auto w-full max-w-3xl rounded-2xl border border-white/10 bg-[#040e04]/80 p-5 text-center text-sm text-gray-300 sm:p-6">
              Checking your sign-in status...
            </div>
          ) : !user?._id ? (
            <div className="mx-auto w-full max-w-3xl rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-5 text-center sm:p-6">
              <p className="font-semibold text-white">Sign in to track your applications</p>
              <p className="mt-2 text-sm text-gray-400">Applications are private and visible only to the account that submitted them.</p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="mt-5 rounded-xl bg-[#a3e635] px-5 py-3 text-sm font-extrabold text-black transition hover:bg-[#bef264]"
              >
                Sign in
              </button>
            </div>
          ) : isLoadingCurrentApplications ? (
            <div role="status" className="mx-auto w-full max-w-3xl rounded-2xl border border-white/10 bg-[#040e04]/80 p-5 text-center text-sm text-gray-300 sm:p-6">
              Loading your applications...
            </div>
          ) : currentTrackingError ? (
            <div role="alert" className="mx-auto w-full max-w-3xl rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-5 text-center sm:p-6">
              <p className="font-semibold text-rose-100">Applications could not be loaded</p>
              <p className="mt-2 break-words text-sm text-gray-300">{currentTrackingError}</p>
              <button
                type="button"
                onClick={() => {
                  setHasLoadedTrackedApplications(false);
                  setTrackingRetry((attempt) => attempt + 1);
                }}
                className="mt-5 rounded-xl border border-rose-200/20 px-5 py-3 text-sm font-semibold text-rose-100 transition hover:bg-rose-300/10"
              >
                Try again
              </button>
            </div>
          ) : currentTrackedApplications.length ? (
            <div className={`grid grid-cols-1 items-start gap-4 ${currentTrackedApplications.length > 1 ? 'lg:grid-cols-2' : ''}`}>
              {currentTrackedApplications.map((application) => {
                const status = String(application.status || 'PENDING').toUpperCase();
                const statusClass = applicationStatusClasses[status] || applicationStatusClasses.PENDING;
                const submittedDate = new Date(application.createdAt);
                const statusLabel = status === 'VERIFICATION_CDC'
                  ? 'Verification via CDC'
                  : status === 'VERIFICATION_NCCPL'
                    ? 'Verification via NCCPL'
                    : status.replaceAll('_', ' ');
                const verificationVideoUrl = application.verificationVideoUrl || '';
                const verificationVideoEmbedUrl = getAccountVideoEmbedUrl(verificationVideoUrl);
                const formFields = application.marketId === 'psx'
                  ? registrationConfig.formFields || []
                  : [];
                const responseFields = application.formResponses || {};
                return (
                  <details key={application.id} className="group h-fit min-w-0 space-y-4 rounded-2xl border border-white/[0.09] bg-[#040e04]/90 p-4 shadow-xl sm:p-6 lg:p-7">
                    <summary className="cursor-pointer list-none space-y-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635] marker:hidden">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Market</p>
                        <h2 className="mt-1 break-words text-lg font-bold text-white">{application.market || application.marketId}</h2>
                        <p className="mt-1 break-words text-sm text-gray-400">{application.accountType}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 border-t border-white/[0.07] pt-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Submitted</dt>
                        <dd className="mt-1 break-words text-sm text-gray-200">
                          {Number.isNaN(submittedDate.getTime())
                            ? 'Date unavailable'
                            : submittedDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Application reference</dt>
                        <dd className="mt-1 break-all font-mono text-sm text-gray-200">{application.id}</dd>
                      </div>
                      {application.mt5LoginId && (
                        <div className="min-w-0 sm:col-span-2">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-500">MT5 login ID</dt>
                          <dd className="mt-1 break-all text-sm text-gray-200">{application.mt5LoginId}</dd>
                        </div>
                      )}
                    </dl>
                    <p className="text-[10px] font-semibold text-[#a3e635] group-open:hidden">Select this application to view details, instructions, and documents</p>
                    </summary>
                    {application.clientMessage && (
                      <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[0.05] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Message from our team</p>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-200">{application.clientMessage}</p>
                      </div>
                    )}
                    {['VERIFICATION_CDC', 'VERIFICATION_NCCPL'].includes(status) && (
                      <details className="rounded-xl border border-violet-300/20 bg-violet-300/[0.05] p-4">
                        <summary className="cursor-pointer list-none text-sm font-bold text-white">
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-violet-200">Verification guide</span>
                            How to do verification via {status === 'VERIFICATION_CDC' ? 'CDC' : 'NCCPL'}
                        </summary>
                        <div className="mt-3">
                          {verificationVideoEmbedUrl ? (
                            <div className="aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
                              <iframe
                                src={verificationVideoEmbedUrl}
                                title={`How to do verification via ${status === 'VERIFICATION_CDC' ? 'CDC' : 'NCCPL'}`}
                                className="h-full w-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                loading="lazy"
                              />
                            </div>
                          ) : (
                            <p className="text-xs leading-relaxed text-gray-300">
                              The verification video is not available yet. Please follow the team message or contact support.
                            </p>
                          )}
                        </div>
                      </details>
                    )}
                    <section className="space-y-4 border-t border-white/[0.06] pt-4">
                        <h3 className="text-xs font-bold text-[#a3e635]">Application details and documents</h3>
                        <section>
                          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Applicant contact</h3>
                          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {[
                              ['Full name', application.fullName],
                              ['Email', application.email],
                              ['Phone', application.phone],
                              ['Occupation', application.occupation]
                            ].filter(([, value]) => value).map(([label, value]) => (
                              <div key={label} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                <dt className="text-[10px] text-gray-500">{label}</dt>
                                <dd className="mt-0.5 break-words text-xs text-gray-200">{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </section>
                        {Object.keys(responseFields).length > 0 && (
                          <section>
                            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Application answers</h3>
                            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {Object.entries(responseFields)
                                .filter(([key, value]) => value !== '' && value !== null && value !== undefined && !['fullName', 'email', 'phone', 'mobileNumber', 'mt5LoginId'].includes(key))
                                .map(([key, value]) => {
                                  const fieldLabel = formFields.find((field) => field.key === key)?.label
                                    || key.replace(/([A-Z])/g, ' $1').replace(/^./, (character) => character.toUpperCase());
                                  return (
                                    <div key={key} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                      <dt className="text-[10px] text-gray-500">{fieldLabel}</dt>
                                      <dd className="mt-0.5 break-words text-xs text-gray-200">
                                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                      </dd>
                                    </div>
                                  );
                                })}
                            </dl>
                          </section>
                        )}
                        {application.documents?.length > 0 && (
                          <section>
                            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Uploaded documents</h3>
                            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {application.documents.map((document) => (
                                <li key={`${document.key}-${document.originalName}`} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                  <a
                                    href={document.downloadUrl || document.url}
                                    download={document.downloadFilename || document.label || document.originalName}
                                    className="flex min-w-0 items-start gap-2 break-words text-xs font-semibold text-cyan-100 transition hover:text-cyan-200"
                                  >
                                    <Download className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    <span>{document.label || document.originalName}</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}
                        {application.marketId !== 'forex' && application.referralRemarks && (
                          <section>
                            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Referral remarks</h3>
                            <p className="rounded-lg border border-cyan-300/15 bg-cyan-300/[0.04] px-3 py-2 text-xs text-cyan-100">
                              {application.referralRemarks}
                            </p>
                          </section>
                        )}
                        {application.details?.applicant && (
                          <section>
                            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Account application details</h3>
                            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {Object.entries(application.details.applicant).map(([label, value]) => (
                                <div key={label} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                  <dt className="text-[10px] text-gray-500">{label}</dt>
                                  <dd className="mt-0.5 break-words text-xs text-gray-200">{String(value || 'Not provided')}</dd>
                                </div>
                              ))}
                            </dl>
                          </section>
                        )}
                        {application.details?.nominee && (
                          <section>
                            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Nominee details</h3>
                            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {Object.entries(application.details.nominee).map(([label, value]) => (
                                <div key={label} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                  <dt className="text-[10px] text-gray-500">{label}</dt>
                                  <dd className="mt-0.5 break-words text-xs text-gray-200">{String(value || 'Not provided')}</dd>
                                </div>
                              ))}
                            </dl>
                          </section>
                        )}
                        {application.message && (
                          <section>
                            <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">Your message</h3>
                            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-gray-300">{application.message}</p>
                          </section>
                        )}
                    </section>
                    <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => openApplicationEditor(application)}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-4 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/10"
                      >
                        <Edit3 className="h-4 w-4" />
                        Edit application
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingApplication(application)}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-300/20 bg-rose-300/[0.05] px-4 py-2.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-300/10"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete application
                      </button>
                    </div>
                  </details>
                );
              })}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-3xl rounded-2xl border border-white/10 bg-[#040e04]/80 p-5 text-center sm:p-6">
              <p className="font-semibold text-white">No applications found</p>
              <p className="mt-2 text-sm text-gray-400">New applications submitted while signed in will appear here.</p>
              <button
                type="button"
                onClick={() => navigate('/account-opening')}
                className="mt-5 rounded-xl bg-[#a3e635] px-5 py-3 text-sm font-extrabold text-black transition hover:bg-[#bef264]"
              >
                Open an account
              </button>
            </div>
          )}

          {editingApplication && applicationEditData && (
            createPortal(
            <div
              className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-black/85 backdrop-blur-md"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex min-h-full justify-center p-3 sm:p-4">
              <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-application-title"
                onSubmit={handleApplicationEditSubmit}
                className="my-auto w-full min-w-0 max-w-5xl space-y-4 rounded-3xl border border-[#a3e635]/20 bg-[#071008] p-3 shadow-2xl sm:space-y-5 sm:p-6"
              >
                <header className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#a3e635]">Application reference</p>
                    <h2 id="edit-application-title" className="mt-1 text-xl font-black text-white">Edit your application</h2>
                    <p className="mt-1 break-all font-mono text-[10px] text-gray-500">{editingApplication.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingApplication(null);
                      setApplicationEditData(null);
                    }}
                    aria-label="Close application editor"
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 p-2 text-gray-400 transition hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </header>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    { key: 'fullName', label: 'Applicant full name', type: 'text' },
                    { key: 'email', label: 'Email address', type: 'email' },
                    { key: 'phone', label: 'Phone number', type: 'tel' }
                  ].map(({ key, label, type }) => (
                    <label key={key} className="space-y-1.5 text-xs font-semibold text-gray-300">
                      {label} *
                      <input
                        required
                        type={type}
                        value={applicationEditData[key]}
                        onChange={(event) => setApplicationEditData((current) => ({ ...current, [key]: event.target.value }))}
                        className="w-full rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50"
                      />
                    </label>
                  ))}
                  {editingApplication.marketId === 'psx' && (registrationConfig.formFields || [])
                    .filter((field) => field.visibleFor?.includes(editingApplication.accountType === 'PSX Saahulat' ? 'sahulat' : 'normal'))
                    .filter((field) => !['fullName', 'email', 'mobileNumber', 'phone', 'message', 'occupation'].includes(field.key))
                    .map((field) => (
                      <label key={field.key} className={`space-y-1.5 text-xs font-semibold text-gray-300 ${field.type === 'textarea' || field.key === 'ibanNumber' ? 'sm:col-span-2' : ''}`}>
                        {field.label}{field.required ? ' *' : ' (optional)'}
                        {field.type === 'select' ? (
                          <select
                            required={field.required}
                            value={applicationEditData.formResponses[field.key] || ''}
                            onChange={(event) => setApplicationEditData((current) => ({
                              ...current,
                              formResponses: { ...current.formResponses, [field.key]: event.target.value },
                              ...(field.key === 'occupation' ? { occupation: event.target.value } : {})
                            }))}
                            className="w-full rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50"
                          >
                            <option value="">{field.placeholder || 'Select an option'}</option>
                            {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        ) : (
                          <input
                            required={field.required}
                            type={['text', 'email', 'tel', 'date'].includes(field.type) ? field.type : 'text'}
                            value={applicationEditData.formResponses[field.key] || ''}
                            onChange={(event) => setApplicationEditData((current) => ({
                              ...current,
                              formResponses: { ...current.formResponses, [field.key]: event.target.value }
                            }))}
                            className="w-full rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50"
                          />
                        )}
                      </label>
                    ))}
                  {editingApplication.marketId !== 'psx' && Object.entries(applicationEditData.formResponses)
                    .filter(([key, value]) => value !== '' && value !== null && value !== undefined
                      && !['fullName', 'email', 'phone', 'mobileNumber', 'message', 'occupation', 'mt5LoginId'].includes(key))
                    .map(([key, value]) => {
                      const isPartnerField = ['exnessPartnerLink', 'exnessPartnerCode'].includes(key);
                      return (
                        <label key={key} className="space-y-1.5 text-xs font-semibold capitalize text-gray-300">
                          {key.replace(/([A-Z])/g, ' $1')}
                          <input
                            type="text"
                            value={String(value)}
                            readOnly={isPartnerField}
                            onChange={isPartnerField ? undefined : (event) => setApplicationEditData((current) => ({
                              ...current,
                              formResponses: { ...current.formResponses, [key]: event.target.value }
                            }))}
                            className={`w-full rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50 ${
                              isPartnerField ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.03] text-gray-400' : ''
                            }`}
                          />
                        </label>
                      );
                    })}
                  {editingApplication.marketId === 'psx' && editingApplication.accountType === 'PSX Normal / Standard' && (
                    <label className="space-y-1.5 text-xs font-semibold text-gray-300">
                      Occupation *
                      <select
                        required
                        value={applicationEditData.occupation || applicationEditData.formResponses.occupation || ''}
                        onChange={(event) => setApplicationEditData((current) => ({
                          ...current,
                          occupation: event.target.value,
                          formResponses: { ...current.formResponses, occupation: event.target.value }
                        }))}
                        className="w-full rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50"
                      >
                        <option value="">Select an occupation</option>
                        {(registrationConfig.formFields || []).find((field) => field.key === 'occupation')?.options?.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                    Message / request notes
                    <textarea
                      rows={3}
                      value={applicationEditData.message}
                      onChange={(event) => setApplicationEditData((current) => ({
                        ...current,
                        message: event.target.value,
                        formResponses: { ...current.formResponses, message: event.target.value }
                      }))}
                      className="w-full resize-y rounded-xl border border-white/10 bg-[#0b160d] px-3 py-3 text-sm text-white outline-none focus:border-[#a3e635]/50"
                    />
                  </label>
                </div>

                {(editingApplication.marketId === 'psx'
                  ? (registrationConfig.documentUploads || []).filter((document) => document.visibleFor?.includes(editingApplication.accountType === 'PSX Saahulat' ? 'sahulat' : 'normal'))
                  : (editingApplication.documents || []).map((document) => ({
                    key: document.key,
                    label: document.label || document.originalName,
                    visibleFor: ['sahulat', 'normal']
                  }))
                ).length > 0 && (
                  <section className="space-y-3 rounded-xl border border-white/[0.08] bg-black/10 p-4">
                    <div>
                      <h3 className="text-xs font-bold text-white">Replace uploaded documents</h3>
                      <p className="mt-1 text-[10px] leading-relaxed text-gray-500">Choose a new file only for a document you need to replace. Existing files are kept otherwise.</p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(editingApplication.marketId === 'psx'
                        ? (registrationConfig.documentUploads || []).filter((document) => document.visibleFor?.includes(editingApplication.accountType === 'PSX Saahulat' ? 'sahulat' : 'normal'))
                        : (editingApplication.documents || []).map((document) => ({
                          key: document.key,
                          label: document.label || document.originalName,
                          visibleFor: ['sahulat', 'normal']
                        }))
                      ).map((document) => (
                        <label key={document.key} className="min-w-0 space-y-1.5 text-[10px] font-semibold text-gray-400">
                          <span className="block break-words">{document.label}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              if (!ACCEPTED_ACCOUNT_DOCUMENT_TYPES.has(file.type)) {
                                toast.error('Upload a JPG, PNG, WebP, GIF, or PDF document.');
                                event.target.value = '';
                                return;
                              }
                              if (file.size > MAX_ACCOUNT_DOCUMENT_SIZE) {
                                toast.error('Each document must be 10 MB or smaller.');
                                event.target.value = '';
                                return;
                              }
                              setApplicationEditFiles((current) => ({
                                ...current,
                                [document.key]: file
                              }));
                            }}
                            className="block w-full min-w-0 rounded-lg border border-white/10 bg-[#0b160d] p-2 text-[10px] text-gray-300 file:mr-2 file:rounded-md file:border-0 file:bg-[#a3e635]/15 file:px-2 file:py-1 file:text-[10px] file:font-bold file:text-[#a3e635]"
                          />
                        </label>
                      ))}
                    </div>
                  </section>
                )}

                <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingApplication(null);
                      setApplicationEditData(null);
                    }}
                    className="min-h-11 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 transition hover:bg-white/[0.05]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingApplication}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-5 py-2.5 text-xs font-extrabold text-black transition hover:bg-[#bef264] disabled:cursor-wait disabled:opacity-60"
                  >
                    {isSavingApplication ? 'Saving changes...' : 'Save application'}
                  </button>
                </div>
              </form>
              </div>
            </div>,
            document.body
            )
          )}

        </section>
      </main>
      <DeleteApplicationDialog
        application={deletingApplication}
        isDeleting={isDeletingApplication}
        onCancel={() => setDeletingApplication(null)}
        onConfirm={() => void handleApplicationDelete()}
      />
      </>
    );
  }

  if (!pageData?.markets?.length) return null;

  const marketOptions = ['pmex', 'forex', 'psx']
    .map((marketId) => pageData.markets.find((market) => market.id === marketId))
    .filter(Boolean);
  const currentMarket =
    pageData.markets.find((m) => m.id === selectedMarketId) || pageData.markets[0];
  const selectedMarketApplication = currentTrackedApplications.find(
    (application) => application.marketId === selectedMarketId
  );
  const defaultForexMarket = dummyData.accountOpeningPage.markets.find((market) => market.id === 'forex');
  const defaultForexVideoUrl = defaultForexMarket?.videoUrl;
  const defaultTransferVideoUrl = dummyData.accountOpeningPage.markets.find((market) => market.id === 'forex')?.transferVideoUrl;
  const accountVideoUrl = selectedMarketId === 'forex'
    ? (isTransferAccountView
      ? currentMarket.transferVideoUrl?.trim() || defaultTransferVideoUrl?.trim()
      : currentMarket.videoUrl?.trim() || defaultForexVideoUrl?.trim())
    : currentMarket.videoUrl?.trim();
  const accountVideoEmbedUrl = getAccountVideoEmbedUrl(accountVideoUrl);
  const mt5GuideEmbedUrl = getAccountVideoEmbedUrl(pageData.verificationVideoUrls?.mt5);
  const referralDetailsUnavailable = Boolean(
    (referralUserId || referralRemarks) && forexReferralStatus !== 'loaded'
  );
  const partnerLink = referralDetailsUnavailable
    ? ''
    : forexReferralDetails?.isTeamMember
      ? forexReferralDetails.exnessPartnerLink || ''
      : pageData.referralLinks.exnessIb || dummyData.accountOpeningPage.referralLinks.exnessIb;
  const partnerCode = referralDetailsUnavailable
    ? ''
    : forexReferralDetails?.isTeamMember
      ? forexReferralDetails.exnessPartnerCode || ''
      : currentMarket.partnerCode?.trim() || (selectedMarketId === 'forex' ? defaultForexMarket?.partnerCode : '');
  const getPsxRegistrationUrl = (type) => {
    const params = new URLSearchParams({ type });
    if (referralUserId && referralRemarks) {
      params.set('referrer', referralUserId);
      params.set('referral', referralRemarks);
    }
    return `/psx-registration?${params.toString()}`;
  };

  const handleCopyPartnerDetail = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch (error) {
      console.error(`Unable to copy ${label.toLowerCase()}.`, error);
      toast.error(`Could not copy ${label.toLowerCase()}. Please select and copy it manually.`);
    }
  };

  const getRequestFieldValue = (fieldId) => {
    const field = pageData.requestFields?.find((item) => item.id === fieldId);
    if (!field) return '';
    const profileValue = {
      fullName: user?.name || user?.fullName,
      email: user?.email,
      phone: user?.phone || user?.phoneNumber
    }[field.key];
    return requestForm[field.key] || profileValue || '';
  };

  const rememberAccountApplication = (application) => {
    if (!user?._id || !application?.id) return;
    setTrackedApplicationsUserId(user._id);
    setTrackedApplications((current) => [
      application,
      ...current.filter((savedApplication) => savedApplication.id !== application.id)
    ]);
    setHasLoadedTrackedApplications(true);
    setTrackingError('');
  };

  const handleTransferScreenshotChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      setTransferScreenshot(null);
      return;
    }

    if (!ACCEPTED_TRANSFER_SCREENSHOT_TYPES.includes(file.type)) {
      setTransferScreenshot(null);
      event.target.value = '';
      toast.error('Upload a PNG, JPG, or WebP screenshot.');
      return;
    }

    if (file.size > MAX_TRANSFER_SCREENSHOT_SIZE) {
      setTransferScreenshot(null);
      event.target.value = '';
      toast.error('Choose a screenshot smaller than 1 MB.');
      return;
    }

    setTransferScreenshot(file);
  };

  const handleSelectMarket = (marketId) => {
    setSelectedMarketId(marketId);
    setIsTransferAccountView(false);

    const url = new URL(window.location.href);
    url.searchParams.set('market', marketId);
    const currentReferralMatchesMarket = searchParams.get('market') === marketId
      && referralUserId
      && referralRemarks;
    if (!currentReferralMatchesMarket) {
      url.searchParams.delete('referrer');
      url.searchParams.delete('referral');

      const userId = user?._id || user?.id;
      if (userId) {
        try {
          const savedReferral = readSavedReferralContext(userId, marketId);
          if (savedReferral) {
            url.searchParams.set('referrer', savedReferral.referrerId);
            url.searchParams.set('referral', savedReferral.referralRemarks);
          }
        } catch (error) {
          console.error('Unable to restore the selected market referral link.', error);
          toast.error('The saved referral link for this market could not be restored.');
        }
      }
    }

    navigate(`${url.pathname}${url.search}${url.hash}`, { replace: true });
  };

  // Primary Button Click Handler
  const handleProceedClick = () => {
    if (user?._id && currentTrackingError) {
      setHasLoadedTrackedApplications(false);
      setTrackingRetry((attempt) => attempt + 1);
      return;
    }
    if (selectedMarketApplication) {
      navigate('/account-opening?track=true');
      return;
    }
    if (selectedMarketId === 'psx') setIsPsxModalOpen(true);
    else openRequestModal();
  };

  const openRequestModal = () => {
    setIsRequestModalOpen(true);
    setHasSavedRequestDraft(false);

    const userId = user?._id || user?.id;
    const storageKey = getRequestDraftStorageKey(
      userId,
      selectedMarketId,
      referralUserId,
      referralRemarks
    );
    try {
      const savedDraft = window.localStorage.getItem(storageKey);
      if (!savedDraft) return;

      const parsedDraft = JSON.parse(savedDraft);
      if (
        parsedDraft?.marketId !== selectedMarketId
        || parsedDraft.referrerId !== referralUserId
        || parsedDraft.referralRemarks !== referralRemarks
        || !parsedDraft.formResponses
        || typeof parsedDraft.formResponses !== 'object'
        || Array.isArray(parsedDraft.formResponses)
      ) {
        throw new Error('The saved account-opening draft has an invalid format.');
      }

      const allowedFieldKeys = new Set((pageData.requestFields || []).map((field) => field.key));
      const restoredForm = Object.fromEntries(
        (pageData.requestFields || []).map((field) => [
          field.key,
          typeof parsedDraft.formResponses[field.key] === 'string'
            ? parsedDraft.formResponses[field.key]
            : ''
        ])
      );
      if (Object.keys(parsedDraft.formResponses).some((key) => !allowedFieldKeys.has(key))) {
        throw new Error('The saved account-opening draft contains unsupported fields.');
      }

      setRequestForm(restoredForm);
      setHasSavedRequestDraft(true);
    } catch (error) {
      console.error('Unable to restore the account-opening draft.', error);
      toast.error('Your saved draft could not be restored. Please enter the details again.');
    }
  };

  const persistRequestDraft = (showConfirmation = false) => {
    const userId = user?._id || user?.id;
    if (!userId && !(referralUserId && referralRemarks)) {
      if (showConfirmation) toast.error('Please sign in before saving an account-opening draft.');
      return;
    }
    if (!Object.values(requestFormRef.current).some((value) => String(value || '').trim())) {
      if (showConfirmation) toast.error('Enter at least one detail before saving your draft.');
      return;
    }

    try {
      writeRequestDraft(
        getRequestDraftStorageKey(userId, selectedMarketId, referralUserId, referralRemarks),
        {
          marketId: selectedMarketId,
          referrerId: referralUserId,
          referralRemarks,
          formResponses: requestFormRef.current
        }
      );
      if (showConfirmation) {
        setHasSavedRequestDraft(true);
        setIsRequestModalOpen(false);
        toast.success('Draft saved. You can continue from this form later.');
      }
    } catch (error) {
      console.error('Unable to save the account-opening draft.', error);
      if (showConfirmation) toast.error('Your draft could not be saved. Please try again.');
    }
  };

  const saveRequestDraft = () => persistRequestDraft(true);

  const clearSavedRequestDraft = () => {
    const userId = user?._id || user?.id;
    if (!userId && !(referralUserId && referralRemarks)) return;
    try {
      window.localStorage.removeItem(
        getRequestDraftStorageKey(userId, selectedMarketId, referralUserId, referralRemarks)
      );
      setHasSavedRequestDraft(false);
    } catch (error) {
      console.error('Unable to clear the account-opening draft.', error);
      toast.error('The request was submitted, but its saved draft could not be removed.');
    }
  };

  const handleExternalRequestSubmit = async (event) => {
    event.preventDefault();
    const isForexRequest = selectedMarketId === 'forex';
    if (!user?._id) {
      toast.error('Please sign in before submitting an account request.');
      storeAuthRedirect(window.location.pathname + window.location.search);
      navigate('/login');
      return;
    }

    if (isForexRequest && (referralUserId || referralRemarks) && forexReferralStatus !== 'loaded') {
      toast.error(forexReferralStatus === 'error'
        ? 'This Forex referral link could not be verified. Please ask your Team Member for a new link.'
        : 'Loading your Team Member’s Forex referral details. Please try again in a moment.');
      return;
    }
    if (isForexRequest && forexReferralDetails?.isTeamMember && (!partnerLink || !partnerCode)) {
      toast.error('Your Team Member’s Exness partner link or code is missing. Please contact them before continuing.');
      return;
    }

    const referralUrl = isForexRequest && forexReferralDetails?.isTeamMember
      ? partnerLink
      : currentMarket.registrationUrl?.trim()
        || (selectedMarketId === 'forex'
          ? pageData.referralLinks.exnessIb
          : selectedMarketId === 'pmex' ? pageData.referralLinks.pmexPortal : '');
    if (!referralUrl) {
      toast.error('Registration link is not configured for this market. Please contact our team.');
      return;
    }

    try {
      setIsSubmittingRequest(true);
      const requestDetails = {
        market: currentMarket.name,
        marketId: selectedMarketId,
        accountType: currentMarket.accountType || `${currentMarket.name} account`,
        fullName: getRequestFieldValue('fullName').trim(),
        email: getRequestFieldValue('email').trim(),
        phone: getRequestFieldValue('phone').trim(),
        message: getRequestFieldValue('message').trim(),
        formResponses: requestForm,
        source: 'Account opening page',
        ...(referralUserId && referralRemarks ? {
          referrerId: referralUserId,
          referralRemarks
        } : {})
      };

      if (isForexRequest) {
        const response = await apiFetch(`${API_BASE_URL}/api/accounts/forex`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestDetails)
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.account?.id) {
          throw new Error(result.message || 'Your Forex request could not be saved.');
        }

        if (!result.completionToken) {
          throw new Error('A secure completion token was not returned. Please try again.');
        }
        rememberAccountApplication({
          ...result.account,
          market: currentMarket.name,
          accountType: requestDetails.accountType,
          referralRemarks: result.account.referralRemarks || referralRemarks,
          createdAt: result.account.requestedAt
        });
        clearSavedRequestDraft();
        window.sessionStorage.setItem(PENDING_FOREX_REGISTRATION_KEY, JSON.stringify({
          accountId: result.account.id,
          completionToken: result.completionToken
        }));
        window.location.assign(result.registrationUrl || referralUrl);
        return;
      }

      const response = await apiFetch(`${API_BASE_URL}/api/accounts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestDetails)
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.account?.id) {
        throw new Error(result.message || 'Your account request could not be saved.');
      }

      rememberAccountApplication({
        ...result.account,
        market: currentMarket.name,
        accountType: requestDetails.accountType,
        createdAt: result.account.requestedAt
      });
      setIsRequestModalOpen(false);
      setRequestForm(Object.fromEntries((pageData.requestFields || []).map((field) => [field.key, ''])));
      clearSavedRequestDraft();
      toast.success('Your request has been saved. The broker registration page is opening.');
      window.location.assign(referralUrl);
    } catch (error) {
      console.error('Unable to submit account request.', error);
      toast.error(error.message || (isForexRequest
        ? 'Your account details could not be saved before redirecting. Please try again.'
        : 'Your request could not be saved. Please try again.'));
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleForexFollowupSubmit = async (event) => {
    event.preventDefault();
    if (!pendingForexRequest) {
      toast.error('Your pending account request was not found. Please start again.');
      setIsForexFollowupOpen(false);
      return;
    }
    if (!transferScreenshot) {
      toast.error('Please upload your Exness account screenshot to continue.');
      return;
    }

    try {
      setIsSubmittingRequest(true);
      const pendingRegistration = JSON.parse(
        window.sessionStorage.getItem(PENDING_FOREX_REGISTRATION_KEY) || '{}'
      );
      if (!pendingRegistration.completionToken) {
        throw new Error('The secure completion link is missing. Please restart the Forex request.');
      }
      const formData = new FormData();
      formData.append('mt5LoginId', mt5Id.trim());
      formData.append('screenshot', transferScreenshot);
      const response = await apiFetch(
        `${API_BASE_URL}/api/accounts/forex/${encodeURIComponent(pendingForexRequest.id)}/complete`,
        {
          method: 'PATCH',
          headers: { 'X-Forex-Completion-Token': pendingRegistration.completionToken },
          body: formData
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your Forex details could not be submitted for review.');
      }

      window.sessionStorage.removeItem(PENDING_FOREX_REGISTRATION_KEY);
      rememberAccountApplication(result.account);
      setPendingForexRequest(null);
      setIsForexFollowupOpen(false);
      setIsMt5GuideOpen(false);
      setSubmittedMt5Id(result.account.mt5LoginId || mt5Id.trim());
      setMt5Id('');
      setTransferScreenshot(null);
      setIsRequestSubmittedOpen(true);
    } catch (error) {
      console.error('Unable to submit Forex account details for review.', error);
      toast.error(error.message || 'Your account details could not be submitted. Please try again.');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const toggleOccupation = (occupationId) => {
    setSelectedOccupations((current) =>
      current.includes(occupationId)
        ? current.filter((id) => id !== occupationId)
        : [...current, occupationId]
    );
  };

  const isSaahulatEligible = selectedOccupations.some((occupation) =>
    occupationOptions.some((option) => option.id === occupation && option.eligibleTypes?.includes('sahulat'))
  );
  const isNormalEligible = selectedOccupations.some((occupation) =>
    occupationOptions.some((option) => option.id === occupation && option.eligibleTypes?.includes('normal'))
  );

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-14 pb-6 px-3 sm:px-5 sm:pt-16 sm:pb-8 lg:px-8 relative select-none">
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid Overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-7xl mx-auto relative z-10 space-y-4 sm:space-y-5">
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center max-w-3xl mx-auto space-y-1 sm:space-y-2">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>{pageData.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight">
              <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(163,230,53,0.5)]">
                {pageData.heading}
              </span>
            </h1>

            <p className="text-gray-400 text-sm sm:text-base leading-relaxed">
              {pageData.subheading}
            </p>
          </div>

          {/* ---------------- 2. MARKET SELECTOR TABS (PSX, FOREX, PMEX) ---------------- */}
          <div className="grid grid-cols-3 gap-2 max-w-4xl mx-auto sm:gap-3">
            {marketOptions.map((market) => {
              const isSelected = currentMarket.id === market.id;
              let Icon = Globe2;
              if (market.id === 'psx') Icon = Building2;
              if (market.id === 'pmex') Icon = Coins;

              return (
                <button
                  key={market.id}
                  onClick={() => handleSelectMarket(market.id)}
                  className={`p-2 sm:p-3 rounded-2xl border transition-all duration-300 flex items-center justify-between group cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#a3e635]/20 via-[#0a2008] to-[#040e04] border-[#a3e635] shadow-[0_0_30px_rgba(163,230,53,0.35)] scale-[1.02]'
                      : 'bg-[#040e04]/80 border-[#a3e635]/20 hover:border-[#a3e635]/50 hover:bg-[#081806]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-left sm:gap-3">
                    <div
                      className={`p-1.5 sm:p-3 rounded-xl border ${
                        isSelected
                          ? 'bg-[#a3e635] text-black border-[#a3e635]'
                          : 'bg-[#a3e635]/10 text-[#a3e635] border-[#a3e635]/20'
                      }`}
                    >
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[10px] font-black text-white uppercase tracking-wider sm:text-sm">
                        {market.name.split(' ')[0]}
                      </h3>
                      <p className="hidden text-[11px] text-gray-400 font-medium sm:block">{market.badge}</p>
                    </div>
                  </div>

                  <div
                    className={`h-2 w-2 shrink-0 rounded-full border sm:h-3 sm:w-3 ${
                      isSelected
                        ? 'bg-[#a3e635] border-[#a3e635] shadow-[0_0_10px_#a3e635]'
                        : 'border-gray-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* ---------------- 3. DETAILED MARKET REQUIREMENTS CARD ---------------- */}
          <div className="relative group max-w-5xl mx-auto">
            <div className="absolute -inset-2 bg-gradient-to-r from-[#a3e635]/30 via-[#bef264]/20 to-[#84cc16]/30 rounded-3xl blur-2xl opacity-75 group-hover:opacity-100 transition-opacity duration-700 animate-pulse"></div>

            <div className="relative rounded-3xl bg-[#040e04]/95 border border-[#a3e635]/35 p-3 sm:p-4 lg:p-5 shadow-[0_25px_60px_rgba(0,0,0,0.95)] backdrop-blur-2xl space-y-3 sm:space-y-4">
              {/* Header Info */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#a3e635]/20 pb-5">
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-black uppercase">
                    {currentMarket.badge}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    {currentMarket.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-300 max-w-2xl leading-relaxed">
                    {currentMarket.description}
                  </p>
                </div>

                <div className="w-full shrink-0 md:w-auto">
                  <button
                    type="button"
                    onClick={handleProceedClick}
                    disabled={isAuthLoading || isLoadingCurrentApplications}
                    className="w-full px-5 py-3 rounded-2xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] hover:from-[#bef264] hover:to-[#a3e635] text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all duration-300 shadow-[0_0_30px_rgba(163,230,53,0.4)] hover:scale-[1.02] shrink-0 cursor-pointer disabled:cursor-wait disabled:opacity-70 md:w-auto md:px-8"
                  >
                    <span>
                      {isAuthLoading || isLoadingCurrentApplications
                        ? 'Checking application...'
                        : currentTrackingError && user?._id
                          ? 'Retry application check'
                          : selectedMarketApplication
                            ? 'Track your application'
                            : 'Proceed Account Registration'}
                    </span>
                    {selectedMarketApplication && !currentTrackingError ? (
                      <ArrowRight className="w-4 h-4" />
                    ) : selectedMarketId === 'forex' ? (
                      <ExternalLink className="w-4 h-4" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                  </button>
                  {selectedMarketApplication && (
                    <p className="mt-2 text-center text-[10px] font-semibold text-gray-400 md:text-right">
                      Application status: {selectedMarketApplication.status || 'PENDING'}
                    </p>
                  )}
                  {currentTrackingError && user?._id && (
                    <p role="alert" className="mt-2 max-w-xs text-center text-[10px] leading-relaxed text-rose-200 md:text-right">
                      Application status could not be checked. Retry before starting another request.
                    </p>
                  )}
                </div>
              </div>

              {/* Quick Specs */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                <div className="p-2.5 rounded-2xl bg-[#081806] border border-[#a3e635]/20 flex items-center gap-2 sm:p-3 sm:gap-3">
                  <Wallet className="w-5 h-5 text-[#a3e635] shrink-0" />
                  <div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase">Min Initial Deposit</div>
                    <div className="text-sm font-black text-white">{currentMarket.minDeposit}</div>
                  </div>
                </div>

                <div className="p-2.5 rounded-2xl bg-[#081806] border border-[#a3e635]/20 flex items-center gap-2 sm:p-3 sm:gap-3">
                  <Zap className="w-5 h-5 text-[#a3e635] shrink-0" />
                  <div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase">Execution Speed</div>
                    <div className="text-sm font-black text-white">{currentMarket.executionSpeed}</div>
                  </div>
                </div>

                <div className="col-span-2 p-2.5 rounded-2xl bg-[#081806] border border-[#a3e635]/20 flex items-center gap-2 sm:col-span-1 sm:p-3 sm:gap-3">
                  <Lock className="w-5 h-5 text-[#a3e635] shrink-0" />
                  <div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase">Leverage / Margin</div>
                    <div className="text-sm font-black text-white">{currentMarket.maxLeverage}</div>
                  </div>
                </div>
              </div>

              {selectedMarketId === 'forex' ? (
                <section id="account-opening-instructions" className="space-y-3">
                  <details className="group rounded-2xl border border-[#a3e635]/20 bg-[#020802]">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-base font-black text-white outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635]">
                      <span>{isTransferAccountView ? 'Transfer Account to Get Benefits' : 'How to Open an Account'}</span>
                      <ChevronDown className="h-5 w-5 shrink-0 text-[#a3e635] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                      {accountVideoEmbedUrl ? (
                        <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#a3e635]/20 bg-black">
                          <iframe
                            src={accountVideoEmbedUrl}
                            title={isTransferAccountView ? 'Transfer Account to Get Benefits' : 'How to Open a Forex Account'}
                            className="h-full w-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-[#a3e635]/20 bg-[#020802] p-6 text-center text-sm text-gray-400">
                          {accountVideoUrl
                            ? 'Enter a valid YouTube or Google Drive video URL in Account Opening Manage.'
                            : `Add a ${isTransferAccountView ? 'transfer account' : 'account opening'} YouTube or Google Drive video URL in Account Opening Manage.`}
                        </div>
                      )}
                    </div>
                  </details>
                  <button
                    type="button"
                    onClick={() => setIsTransferAccountView((current) => !current)}
                    aria-pressed={isTransferAccountView}
                    className="text-sm font-semibold text-[#a3e635] transition-colors hover:text-[#bef264]"
                  >
                    {isTransferAccountView ? 'How to open a new account?' : 'Already have an account?'}
                  </button>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      { label: 'Partner Link', value: partnerLink },
                      { label: 'Partner Code', value: partnerCode }
                    ].map(({ label, value }) => (
                      <div key={label} className="space-y-2 rounded-2xl border border-[#a3e635]/20 bg-[#020802] p-3">
                        <label className="block text-xs font-bold text-gray-300">{label}</label>
                        <div className="flex min-w-0 gap-2">
                          <input
                            type="text"
                            value={value || ''}
                            readOnly
                            aria-label={label}
                            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#081806] px-3 py-2 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyPartnerDetail(label, value)}
                            disabled={!value}
                            aria-label={`Copy ${label}`}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#a3e635]/10 px-3 py-2 text-xs font-bold text-[#a3e635] transition hover:bg-[#a3e635]/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : (
                /* Requirements & Benefits Split */
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {/* Requirements Checklist */}
                  <div className="p-3 rounded-2xl bg-[#020802] border border-[#a3e635]/20 space-y-2">
                    <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[#a3e635]" />
                      Document Requirements
                    </h3>
                    <div className="space-y-2">
                      {currentMarket.requirements.map((req, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-xs text-gray-300">
                          <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0 mt-0.5" />
                          <span>{req}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Account Benefits */}
                  <div className="p-3 rounded-2xl bg-[#020802] border border-[#a3e635]/20 space-y-2">
                    <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#a3e635]" />
                      Account Features & Benefits
                    </h3>
                    <div className="space-y-2">
                      {currentMarket.benefits.map((ben, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-xs text-gray-300">
                          <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0 mt-0.5" />
                          <span>{ben}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {selectedMarketId === 'psx' && (
                <section className="flex flex-col gap-3 rounded-2xl border border-[#a3e635]/25 bg-[#081806] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#a3e635]/25 bg-[#a3e635]/10 text-[#a3e635]">
                      <MessageCircle className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-white sm:text-base">
                        Already have a PSX account? Transfer to Investrade
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-gray-400">
                        Chat with our team on WhatsApp for guidance with your account transfer.
                      </p>
                    </div>
                  </div>
                  {transferWhatsAppHref ? (
                    <a
                      href={transferWhatsAppHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-[#07100b] transition hover:bg-[#bef264] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a3e635]"
                    >
                      Transfer via WhatsApp
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  ) : (
                    <p role="status" className="text-xs text-amber-200">
                      WhatsApp support is currently unavailable. Please contact our team through the Contact page.
                    </p>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ---------------- 4. PSX OCCUPATION CLASSIFIER MODAL ---------------- */}
      {isPsxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-2xl rounded-3xl bg-[#040e04] border border-[#a3e635]/40 p-6 sm:p-8 shadow-[0_0_60px_rgba(163,230,53,0.3)] space-y-6">
            <div className="flex items-center justify-between border-b border-[#a3e635]/20 pb-4">
              <div>
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-[10px] font-black uppercase">
                  PSX Account Classifier
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white mt-1">
                  Select Your Employment Status
                </h3>
              </div>
              <button
                onClick={() => setIsPsxModalOpen(false)}
                className="p-2 rounded-xl bg-[#081806] text-gray-400 hover:text-white border border-[#a3e635]/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step 1: Occupation Options */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-gray-300">Select all occupations that apply</label>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {occupationOptions.map((item) => {
                  const ItemIcon = occupationIconMap[item.icon] || UserCheck;
                  const isSelected = selectedOccupations.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleOccupation(item.id)}
                      aria-pressed={isSelected}
                      className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#a3e635]/20 border-[#a3e635] text-white shadow-[0_0_15px_rgba(163,230,53,0.3)]'
                          : 'bg-[#081806] border-[#a3e635]/20 text-gray-300 hover:border-[#a3e635]/50'
                      }`}
                    >
                      <ItemIcon className={`w-5 h-5 ${isSelected ? 'text-[#a3e635]' : 'text-gray-400'}`} />
                      <span className="text-xs font-extrabold">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Dynamic Account Recommendation Box */}
            {selectedOccupations.length > 0 && (
              <div className="pt-2 animate-in fade-in duration-300">
                {isSaahulatEligible && (
                  <div className="p-5 rounded-2xl bg-gradient-to-r from-[#a3e635]/15 via-[#082006] to-[#040e04] border border-[#a3e635]/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-full bg-[#a3e635] text-black text-[10px] font-black uppercase">
                        Recommended: PSX Saahulat Account
                      </span>
                      <Check className="w-5 h-5 text-[#a3e635]" />
                    </div>

                    <h4 className="text-base font-black text-white">Simplified Account Opening (No Income Proof Needed)</h4>
                    <p className="text-xs text-gray-300 leading-relaxed">
                      Based on your selected occupations ({selectedOccupations.map((occupation) => occupationOptions.find((item) => item.id === occupation)?.label).join(', ')}), you may be eligible for a PSX Saahulat Account. Review the official requirements before applying.
                    </p>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate(getPsxRegistrationUrl('sahulat'))}
                        className="w-full py-3 rounded-xl bg-[#a3e635] text-black font-extrabold text-xs flex items-center justify-center gap-2 hover:bg-[#84cc16] transition-colors cursor-pointer"
                      >
                        <span>Open PSX Saahulat Account Now</span>
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {isNormalEligible && (
                  <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-500/15 via-[#04121a] to-[#040e04] border border-sky-400/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-full bg-sky-400 text-black text-[10px] font-black uppercase">
                        Recommended: PSX Normal Trading Account
                      </span>
                      <Check className="w-5 h-5 text-sky-400" />
                    </div>

                    <h4 className="text-base font-black text-white">Full Standard Trading Account (Unlimited Limits)</h4>
                    <p className="text-xs text-gray-300 leading-relaxed">
                      Based on your selected occupations ({selectedOccupations.map((occupation) => occupationOptions.find((item) => item.id === occupation)?.label).join(', ')}), you may be eligible for a PSX Normal / Regular Account. Review the official requirements before applying.
                    </p>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate(getPsxRegistrationUrl('normal'))}
                        className="w-full py-3 rounded-xl bg-sky-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 hover:bg-sky-300 transition-colors cursor-pointer"
                      >
                        <span>Open PSX Normal Account Now</span>
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {isRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md">
          <form
            onSubmit={handleExternalRequestSubmit}
            className="relative my-auto w-full max-w-xl space-y-5 rounded-3xl border border-[#a3e635]/35 bg-[#040e04] p-5 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#a3e635]/15 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#a3e635]">Account assistance request</span>
                <h3 className="mt-1 text-xl font-black text-white sm:text-2xl">{currentMarket.name}</h3>
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Share your contact details before continuing to the external registration portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRequestModalOpen(false)}
                aria-label="Close request form"
                className="rounded-xl border border-white/10 p-2 text-gray-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(pageData.requestFields || []).map((field) => (
                <label key={field.id || field.key} className={`space-y-1.5 text-xs font-semibold text-gray-300 ${field.type === 'textarea' || field.key === 'fullName' ? 'sm:col-span-2' : ''}`}>
                  {field.label} {field.required ? '*' : <span className="font-normal text-gray-500">(optional)</span>}
                  {field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      placeholder={field.placeholder}
                      value={getRequestFieldValue(field.id)}
                      onChange={(event) => setRequestForm((current) => ({ ...current, [field.key]: event.target.value }))}
                      className="w-full resize-y rounded-xl border border-white/10 bg-[#081806] px-4 py-3 text-sm text-white outline-none transition focus:border-[#a3e635]/60"
                    />
                  ) : (
                    <input
                      required={field.required}
                      type={['text', 'email', 'tel'].includes(field.type) ? field.type : 'text'}
                      autoComplete={field.autocomplete || 'off'}
                      placeholder={field.placeholder}
                      value={requestForm[field.key] || ''}
                      onChange={(event) => setRequestForm((current) => ({ ...current, [field.key]: event.target.value }))}
                      className="w-full rounded-xl border border-white/10 bg-[#081806] px-4 py-3 text-sm text-white outline-none transition focus:border-[#a3e635]/60"
                    />
                  )}
                </label>
              ))}
            </div>

            {selectedMarketId !== 'forex' && referralRemarks && (
              <label className="block space-y-1.5 text-xs font-semibold text-gray-300">
                Referral remarks
                <input
                  type="text"
                  value={referralRemarks}
                  readOnly
                  className="w-full cursor-not-allowed rounded-xl border border-cyan-300/20 bg-[#081806] px-4 py-3 text-sm text-cyan-100 outline-none"
                />
                <span className="block text-[10px] font-normal text-gray-500">Included with your account request for our team to review.</span>
              </label>
            )}

            {hasSavedRequestDraft && (
              <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[0.05] px-3 py-2.5 text-[11px] leading-relaxed text-cyan-100">
                Your saved draft has been restored. Review the details before continuing.
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3 text-[11px] leading-relaxed text-gray-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              {selectedMarketId === 'forex'
                ? 'Your request is securely saved to your account before you continue to Exness. We will ask for your MT5 ID and account screenshot when you return.'
                : 'Your request is saved to the account database and linked to your signed-in profile. Do not enter identity or bank details in this assistance form.'}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={saveRequestDraft}
                disabled={isSubmittingRequest}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-300/[0.06] px-5 py-3 text-sm font-extrabold text-cyan-100 transition hover:border-cyan-200/50 hover:bg-cyan-300/10 disabled:cursor-wait disabled:opacity-70"
              >
                Save & Continue Later
              </button>
              <button
                type="button"
                onClick={() => {
                  const userId = user?._id || user?.id;
                  try {
                    window.localStorage.removeItem(
                      getRequestDraftStorageKey(
                        userId,
                        selectedMarketId,
                        referralUserId,
                        referralRemarks
                      )
                    );
                    if (userId) {
                      window.localStorage.removeItem(
                        getAccountOpeningReferralStorageKey(userId, selectedMarketId)
                      );
                      if (selectedMarketId === 'forex') {
                        window.localStorage.removeItem(getLegacyForexReferralStorageKey(userId));
                      }
                    }
                    setRequestForm(Object.fromEntries(
                      (pageData.requestFields || []).map((field) => [field.key, ''])
                    ));
                    setHasSavedRequestDraft(false);
                    toast.success('Saved account-opening information was removed.');
                  } catch (error) {
                    console.error('Unable to remove the account-opening draft.', error);
                    toast.error('Saved information could not be removed. Please try again.');
                  }
                }}
                disabled={isSubmittingRequest}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-300/25 bg-rose-300/[0.05] px-5 py-3 text-sm font-extrabold text-rose-100 transition hover:border-rose-200/50 hover:bg-rose-300/10 disabled:cursor-wait disabled:opacity-70"
              >
                Remove saved information
              </button>
              <button
                type="submit"
                disabled={isSubmittingRequest}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-5 py-3 text-sm font-extrabold text-black transition hover:bg-[#bef264] disabled:cursor-wait disabled:opacity-70"
              >
                {isSubmittingRequest ? 'Saving your request...' : selectedMarketId === 'forex' ? 'Continue to Exness' : 'Submit request and continue'}
                {!isSubmittingRequest && <ExternalLink className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </div>
      )}

      {isForexFollowupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md">
          <form
            onSubmit={handleForexFollowupSubmit}
            className="relative my-auto w-full max-w-xl space-y-5 rounded-3xl border border-[#a3e635]/35 bg-[#040e04] p-5 shadow-[0_0_60px_rgba(163,230,53,0.15)] sm:p-8"
          >
            <div className="flex items-start gap-4 border-b border-[#a3e635]/15 pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#a3e635]/20 bg-[#a3e635]/10 text-[#a3e635]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#a3e635]">Registration follow-up</span>
                <h3 className="mt-1 text-xl font-black text-white sm:text-2xl">Complete your Forex application</h3>
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Welcome back{pendingForexRequest?.fullName ? `, ${pendingForexRequest.fullName}` : ''}. Enter your MT5 Login ID and upload a screenshot of your Exness account.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="forex-mt5-login-id" className="block space-y-1.5 text-xs font-semibold text-gray-300">
                MT5 Login ID *
                <input
                  id="forex-mt5-login-id"
                  type="text"
                  required
                  minLength={4}
                  maxLength={24}
                  autoComplete="off"
                  placeholder="Enter your MT5 Login ID"
                  value={mt5Id}
                  onChange={(event) => setMt5Id(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#081806] px-4 py-3 text-sm text-white outline-none transition focus:border-[#a3e635]/60"
                />
              </label>
              <button
                type="button"
                disabled={!mt5GuideEmbedUrl}
                aria-expanded={isMt5GuideOpen}
                aria-controls="mt5-account-guide"
                onClick={() => setIsMt5GuideOpen((open) => !open)}
                className="text-left text-xs font-semibold text-cyan-200 underline decoration-cyan-200/30 underline-offset-4 transition hover:text-cyan-100 disabled:cursor-not-allowed disabled:text-gray-500 disabled:no-underline"
              >
                How to create an MT5 account
              </button>
              {!mt5GuideEmbedUrl && (
                <p className="text-[10px] text-gray-500">The video guide is not available yet.</p>
              )}
              {isMt5GuideOpen && mt5GuideEmbedUrl && (
                <section id="mt5-account-guide" className="rounded-xl border border-cyan-300/15 bg-cyan-300/[0.04] p-3">
                  <h4 className="mb-2 text-xs font-bold text-cyan-100">MT5 account setup guide</h4>
                  <div className="aspect-video overflow-hidden rounded-lg border border-white/10 bg-black">
                    <iframe
                      src={mt5GuideEmbedUrl}
                      title="How to create an MT5 account"
                      className="h-full w-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      loading="lazy"
                    />
                  </div>
                </section>
              )}
            </div>

            <label className="block space-y-1.5 text-xs font-semibold text-gray-300">
              Exness Account Screenshot *
              <span className="flex min-h-[52px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#a3e635]/30 bg-[#081806] px-4 py-3 text-sm text-gray-300 transition hover:border-[#a3e635]/60">
                <Upload className="h-4 w-4 shrink-0 text-[#a3e635]" />
                <span className="truncate">{transferScreenshot?.name || 'Choose your Exness screenshot'}</span>
                <input
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleTransferScreenshotChange}
                  className="sr-only"
                />
              </span>
              <span className="block text-[10px] font-normal text-gray-500">PNG, JPG, or WebP · maximum 1 MB</span>
            </label>

            <div className="flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3 text-[11px] leading-relaxed text-gray-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              Your details and screenshot are stored only in this browser session for admin review. Do not upload passwords or identity documents.
            </div>

            <button
              type="submit"
              disabled={isSubmittingRequest}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-5 py-3 text-sm font-extrabold text-black transition hover:bg-[#bef264] disabled:cursor-wait disabled:opacity-70"
            >
              {isSubmittingRequest ? 'Submitting for review...' : 'Submit for review'}
              {!isSubmittingRequest && <ArrowRight className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                window.sessionStorage.removeItem(PENDING_FOREX_REGISTRATION_KEY);
                setPendingForexRequest(null);
                setIsForexFollowupOpen(false);
                setIsMt5GuideOpen(false);
                setIsTransferAccountView(false);
                window.requestAnimationFrame(() => {
                  document.getElementById('account-opening-instructions')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center'
                  });
                });
              }}
              className="w-full text-center text-xs font-semibold text-gray-400 underline decoration-gray-600 underline-offset-4 transition hover:text-[#a3e635] hover:decoration-[#a3e635]"
            >
              I can&apos;t create account
            </button>
          </form>
        </div>
      )}

      {isRequestSubmittedOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-submitted-title"
            className="relative w-full max-w-md space-y-5 rounded-3xl border border-[#a3e635]/30 bg-[#040e04] p-6 text-center shadow-[0_0_60px_rgba(163,230,53,0.15)] sm:p-8"
          >
            <button
              type="button"
              onClick={() => setIsRequestSubmittedOpen(false)}
              aria-label="Close confirmation"
              className="absolute right-4 top-4 rounded-xl border border-white/10 p-2 text-gray-400 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#a3e635]/30 bg-[#a3e635]/10 text-[#a3e635]">
              <BadgeCheck className="h-9 w-9" />
            </span>
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#a3e635]">Application received</p>
              <h3 id="request-submitted-title" className="text-2xl font-black text-white">Your form is in review</h3>
              <p className="text-sm leading-relaxed text-gray-400">
                Your Forex application has been submitted successfully and is now under review by our team.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#081806] p-4 text-left">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">MT5 Login ID</p>
              <p className="mt-1 break-all text-sm font-bold text-white">{submittedMt5Id}</p>
            </div>
            <p className="text-xs leading-relaxed text-gray-500">
              Our team will review your details and contact you using the information you provided.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsRequestSubmittedOpen(false);
                navigate('/account-opening?track=true');
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-5 py-3 text-sm font-extrabold text-black transition hover:bg-[#bef264]"
            >
              Track your application
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        </div>
      )}

    </div>
  );
};

export default AccountOpening;