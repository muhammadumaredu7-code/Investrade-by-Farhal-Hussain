import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Sparkles,
  User,
  Mail,
  ArrowLeft,
  Save,
  ShieldCheck,
  KeyRound,
  ToggleLeft,
  ToggleRight,
  Camera,
  Upload,
  Trash2,
  AtSign,
  Hash,
  AlertTriangle,
  X,
  MailCheck,
  Copy,
  ExternalLink
} from 'lucide-react';
import PhoneInput, {
  isSupportedCountry,
  isValidPhoneNumber,
  parsePhoneNumber
} from 'react-phone-number-input';
import phoneCountryLabels from 'react-phone-number-input/locale/en.json';

import dummyData from '../assets/dummyData.json';
import { API_BASE_URL, apiFetch} from '../config/api.js';
import { useAuth } from '../context/authContext.js';

const getCountryCode = (country) => {
  const value = typeof country === 'string' ? country.trim() : '';
  if (!value) return undefined;
  const code = value.toUpperCase();
  if (isSupportedCountry(code)) return code;
  const match = Object.entries(phoneCountryLabels).find(
    ([key, label]) => key.length === 2 && label?.toLowerCase() === value.toLowerCase()
  );
  return match?.[0];
};

const getPhoneCountryCode = (country, phone) => {
  if (phone) {
    try {
      const parsed = parsePhoneNumber(phone);
      if (parsed?.country && isSupportedCountry(parsed.country)) return parsed.country;
    } catch {
      // Fall back to the saved country for legacy phone values.
    }
  }
  return getCountryCode(country);
};

const normalizePhoneNumber = (phone, country) => {
  if (!phone) return '';
  try {
    return parsePhoneNumber(phone, country)?.number || '';
  } catch {
    return '';
  }
};

const roleLabels = {
  admin: 'Administrator',
  vip_client: 'VIP Client',
  team_member: 'Team Member',
  client: 'Client',
  user: 'Client'
};

const EditProfile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshUser, updateUser, clearLocalUser } = useAuth();
  const activeRole = location.pathname.startsWith('/admin') ? 'admin' : 'client';
  const userId = user?._id || user?.id;
  const fallbackPath = activeRole === 'admin'
    ? '/admin/dashboard'
    : userId
      ? `/dashboard/${encodeURIComponent(userId)}`
      : '/dashboard';

  const [profile, setProfile] = useState(() => (
    {
      ...(dummyData.unifiedProfilePage?.roles?.[activeRole] || {}),
      avatar: '',
      phone: '',
      country: '',
      username: '',
      psxAccountNumber: '',
      mt5Id: '',
      referralRemarks: '',
      exnessPartnerLink: '',
      exnessPartnerCode: '',
      googleId: '',
      role: '',
      responsibility: ''
    }
  ));
  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [isImageSubmitting, setIsImageSubmitting] = useState(false);
  const avatarInputRef = useRef(null);
  const avatarPreviewUrlRef = useRef('');

  // Admin Specific Security Options
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [ipWhitelisting, setIpWhitelisting] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [isPasswordSubmitting, setIsPasswordSubmitting] = useState(false);
  const [isPasswordCodeSubmitting, setIsPasswordCodeSubmitting] = useState(false);
  const [isPasswordCodeRequested, setIsPasswordCodeRequested] = useState(false);
  const [passwordStep, setPasswordStep] = useState('code');
  const [passwordVerificationToken, setPasswordVerificationToken] = useState('');
  const [passwordResendTimer, setPasswordResendTimer] = useState(0);
  const [passwordError, setPasswordError] = useState('');
  const [passwordFields, setPasswordFields] = useState({
    newPassword: '',
    confirmPassword: '',
    verificationCode: ''
  });
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleteCodeRequested, setIsDeleteCodeRequested] = useState(false);
  const [isDeleteSubmitting, setIsDeleteSubmitting] = useState(false);
  const [deleteCode, setDeleteCode] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleteResendTimer, setDeleteResendTimer] = useState(0);
  const inputClassName = 'w-full rounded-xl border border-white/10 bg-[#080d13] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-600 hover:border-white/20 focus:border-cyan-300/50 focus:ring-2 focus:ring-cyan-300/10';
  const iconInputClassName = `${inputClassName} pl-11`;
  const phoneCountry = getPhoneCountryCode(profile.country, profile.phone) || 'PK';

  const triggerToast = (msg) => {
    toast.success(msg, {
      duration: 3000,
      style: {
        background: '#0b1220',
        color: '#f8fafc',
        border: '1px solid rgba(52,211,153,0.35)',
        boxShadow: '0 18px 45px rgba(15,23,42,0.65)',
        borderRadius: '16px',
        padding: '12px 16px',
        fontSize: '14px',
        fontWeight: 700,
      },
      iconTheme: {
        primary: '#34d399',
        secondary: '#0b1220',
      },
    });
  };

  const triggerErrorToast = (msg) => {
    toast.error(msg, {
      duration: 3000,
      style: {
        background: '#1f0d10',
        color: '#fff1f2',
        border: '1px solid rgba(251,113,133,0.4)',
        boxShadow: '0 18px 45px rgba(15,23,42,0.65)',
        borderRadius: '16px',
        padding: '12px 16px',
        fontSize: '14px',
        fontWeight: 700,
      },
      iconTheme: {
        primary: '#fb7185',
        secondary: '#1f0d10',
      },
    });
  };

  useEffect(() => {
    if (location.state?.toast) {
      triggerToast(location.state.toast);
    }
  }, [location.state?.toast]);

  useEffect(() => () => {
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
  }, []);

  useEffect(() => {
    if (deleteResendTimer <= 0) return undefined;
    const timer = setTimeout(() => {
      setDeleteResendTimer((remaining) => Math.max(remaining - 1, 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [deleteResendTimer]);

  useEffect(() => {
    if (passwordResendTimer <= 0) return undefined;
    const timer = setTimeout(() => {
      setPasswordResendTimer((remaining) => Math.max(remaining - 1, 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [passwordResendTimer]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    void refreshUser()
      .then((user) => {
        if (!active || !user) return;
        const countryCode = getPhoneCountryCode(user.country, user.contact) || 'PK';
        setProfile((current) => ({
          ...current,
          name: user.name || '',
          fullName: user.name || '',
          email: user.email || '',
          phone: normalizePhoneNumber(user.contact || '', countryCode),
          country: phoneCountryLabels[countryCode] || user.country || '',
          username: user.username || '',
          psxAccountNumber: user.psxAccountNumber || '',
          mt5Id: user.mt5Id || '',
          referralRemarks: user.referralRemarks || '',
          exnessPartnerLink: user.exnessPartnerLink || '',
          exnessPartnerCode: user.exnessPartnerCode || '',
          googleId: user.googleId || '',
          avatar: user.image || '',
          role: user.role || '',
          responsibility: user.responsibility || ''
        }));
      })
      .catch((error) => console.error('Unable to load the saved profile.', error));
    return () => {
      active = false;
    };
  }, [refreshUser]);

  // Form Submit Handler
  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!profile.phone || !isValidPhoneNumber(profile.phone)) {
      triggerErrorToast('Enter a valid phone number with its country calling code.');
      return;
    }
    if (!profile.country) {
      triggerErrorToast('Select a country for your phone number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.fullName,
          contact: profile.phone,
          country: profile.country,
          username: profile.username,
          psxAccountNumber: profile.psxAccountNumber,
          mt5Id: profile.mt5Id,
          ...( ['admin', 'team_member'].includes(profile.role)
            ? { referralRemarks: profile.referralRemarks }
            : {}),
          ...(profile.role === 'team_member' ? {
            exnessPartnerLink: profile.exnessPartnerLink,
            exnessPartnerCode: profile.exnessPartnerCode
          } : {})
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.user) {
        throw new Error(result.message || 'Your profile could not be saved.');
      }
      updateUser(result.user);
      setProfile((current) => ({
        ...current,
        name: result.user.name || '',
        fullName: result.user.name || '',
        email: result.user.email || '',
        username: result.user.username || '',
        phone: normalizePhoneNumber(result.user.contact || '', getPhoneCountryCode(result.user.country, result.user.contact) || 'PK'),
        country: result.user.country || '',
        psxAccountNumber: result.user.psxAccountNumber || '',
        mt5Id: result.user.mt5Id || '',
        referralRemarks: result.user.referralRemarks || '',
        exnessPartnerLink: result.user.exnessPartnerLink || '',
        exnessPartnerCode: result.user.exnessPartnerCode || '',
        googleId: result.user.googleId || current.googleId || '',
        avatar: result.user.image || '',
        role: result.user.role || '',
        responsibility: result.user.responsibility || ''
      }));
      triggerToast('Profile updated successfully.');
    } catch (error) {
      triggerErrorToast(error.message || 'Your profile could not be saved.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyReferralLink = async (marketId) => {
    const remarks = profile.referralRemarks.trim();
    if (!remarks || !userId) {
      triggerErrorToast('Add and save your referral remarks before copying a referral link.');
      return;
    }
    if (user?.referralRemarks !== remarks) {
      triggerErrorToast('Save your referral remarks before copying a referral link.');
      return;
    }
    if (marketId === 'forex' && (
      !profile.exnessPartnerLink.trim()
      || !profile.exnessPartnerCode.trim()
      || user?.exnessPartnerLink !== profile.exnessPartnerLink.trim()
      || user?.exnessPartnerCode !== profile.exnessPartnerCode.trim()
    )) {
      triggerErrorToast('Save your Exness partner link and code before copying the Forex referral link.');
      return;
    }

    const url = new URL('/account-opening', window.location.origin);
    url.searchParams.set('market', marketId);
    url.searchParams.set('referrer', userId);
    url.searchParams.set('referral', remarks);
    try {
      await navigator.clipboard.writeText(url.toString());
      triggerToast(`${marketId.toUpperCase()} referral link copied.`);
    } catch (error) {
      console.error('Unable to copy the referral link.', error);
      triggerErrorToast('Could not copy the referral link. Please try again.');
    }
  };

  const handleRequestPasswordCode = async () => {
    setPasswordError('');
    setIsPasswordCodeSubmitting(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/password-code`, {
        method: 'POST',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.retryAfterSeconds) setPasswordResendTimer(result.retryAfterSeconds);
        else if (response.status !== 429) setIsPasswordCodeRequested(false);
        throw new Error(result.message || 'A verification code could not be sent.');
      }
      setPasswordFields((fields) => ({ ...fields, verificationCode: '' }));
      setIsPasswordCodeRequested(true);
      setPasswordVerificationToken('');
      setPasswordStep('code');
      setPasswordResendTimer(result.retryAfterSeconds || 60);
      triggerToast(result.message || 'A verification code has been sent to your email.');
    } catch (error) {
      setPasswordError(error.message || 'A verification code could not be sent.');
    } finally {
      setIsPasswordCodeSubmitting(false);
    }
  };

  const handleVerifyPasswordCode = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setIsPasswordCodeSubmitting(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/password-code/verify`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: passwordFields.verificationCode })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.verificationToken) {
        if ([404, 410, 429].includes(response.status)) setIsPasswordCodeRequested(false);
        throw new Error(result.message || 'The verification code could not be confirmed.');
      }
      setPasswordVerificationToken(result.verificationToken);
      setPasswordFields((fields) => ({ ...fields, verificationCode: '' }));
      setPasswordStep('password');
      setPasswordResendTimer(0);
      triggerToast(result.message || 'Email code verified.');
    } catch (error) {
      setPasswordError(error.message || 'The verification code could not be confirmed.');
    } finally {
      setIsPasswordCodeSubmitting(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordError('');
    if (!passwordVerificationToken) {
      setPasswordError('Verify the email code before setting a new password.');
      return;
    }
    if (passwordFields.newPassword !== passwordFields.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsPasswordSubmitting(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/password`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationToken: passwordVerificationToken,
          newPassword: passwordFields.newPassword
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (response.status === 410) {
          setPasswordVerificationToken('');
          setPasswordStep('code');
          setIsPasswordCodeRequested(false);
          setPasswordResendTimer(0);
        }
        throw new Error(result.message || 'Your password could not be changed.');
      }
      setPasswordFields({
        newPassword: '',
        confirmPassword: '',
        verificationCode: ''
      });
      setIsPasswordCodeRequested(false);
      setPasswordVerificationToken('');
      setPasswordStep('code');
      setPasswordResendTimer(0);
      setIsPasswordDialogOpen(false);
      triggerToast(result.message || 'Password changed successfully.');
    } catch (error) {
      setPasswordError(error.message || 'Your password could not be changed.');
    } finally {
      setIsPasswordSubmitting(false);
    }
  };

  const openPasswordDialog = () => {
    setPasswordError('');
    setIsPasswordDialogOpen(true);
    setPasswordFields((fields) => ({
      ...fields,
      newPassword: '',
      confirmPassword: '',
      verificationCode: ''
    }));
    if (profile.googleId || user?.googleId) {
      setPasswordStep('google');
      return;
    }
    if (passwordVerificationToken || isPasswordCodeRequested || passwordResendTimer > 0) return;
    setPasswordStep('code');
    void handleRequestPasswordCode();
  };

  const closePasswordDialog = () => {
    if (isPasswordSubmitting || isPasswordCodeSubmitting) return;
    setIsPasswordDialogOpen(false);
    setPasswordFields({
      newPassword: '',
      confirmPassword: '',
      verificationCode: ''
    });
    setPasswordError('');
  };

  const handleAvatarSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!acceptedTypes.includes(file.type)) {
      triggerErrorToast('Choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      triggerErrorToast('Profile images must be 5 MB or smaller.');
      return;
    }
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
    avatarPreviewUrlRef.current = URL.createObjectURL(file);
    setAvatarPreview(avatarPreviewUrlRef.current);
    setSelectedAvatar(file);
  };

  const clearAvatarSelection = () => {
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
    avatarPreviewUrlRef.current = '';
    setAvatarPreview('');
    setSelectedAvatar(null);
  };

  const handleAvatarUpload = async () => {
    if (!selectedAvatar) return;
    setIsImageSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('image', selectedAvatar);
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/image`, {
        method: 'POST',
        credentials: 'include',
        body: formData
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.user) {
        throw new Error(result.message || 'Profile photo could not be uploaded.');
      }
      setProfile((current) => ({ ...current, avatar: result.user.image || '' }));
      clearAvatarSelection();
      updateUser(result.user);
      triggerToast('Profile photo updated successfully.');
      if (result.warning) triggerErrorToast(result.warning);
    } catch (error) {
      triggerErrorToast(error.message || 'Profile photo could not be uploaded.');
    } finally {
      setIsImageSubmitting(false);
    }
  };

  const handleAvatarDelete = async () => {
    if (selectedAvatar) {
      clearAvatarSelection();
      return;
    }
    if (!profile.avatar) return;
    setIsImageSubmitting(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/image`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.user) {
        throw new Error(result.message || 'Profile photo could not be removed.');
      }
      setProfile((current) => ({ ...current, avatar: '' }));
      updateUser(result.user);
      triggerToast('Profile photo removed.');
      if (result.warning) triggerErrorToast(result.warning);
    } catch (error) {
      triggerErrorToast(error.message || 'Profile photo could not be removed.');
    } finally {
      setIsImageSubmitting(false);
    }
  };

  const handleRequestAccountDeletionCode = async () => {
    setIsDeleteSubmitting(true);
    setDeleteError('');
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me/delete-code`, {
        method: 'POST',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.retryAfterSeconds) setDeleteResendTimer(result.retryAfterSeconds);
        throw new Error(result.message || 'Confirmation code could not be sent.');
      }
      setIsDeleteCodeRequested(true);
      setDeleteCode('');
      setDeleteResendTimer(result.retryAfterSeconds || 60);
    } catch (error) {
      setDeleteError(error.message || 'Confirmation code could not be sent.');
    } finally {
      setIsDeleteSubmitting(false);
    }
  };

  const handleAccountDeletion = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(deleteCode)) {
      setDeleteError('Enter the complete 6-digit confirmation code.');
      return;
    }

    setIsDeleteSubmitting(true);
    setDeleteError('');
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/me`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: deleteCode })
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Account could not be deleted.');
      }
      clearLocalUser();
      triggerToast(result.message || 'Your account has been permanently deleted.');
      if (result.warning) triggerErrorToast(result.warning);
      navigate('/home', { replace: true });
    } catch (error) {
      setDeleteError(error.message || 'Account could not be deleted.');
    } finally {
      setIsDeleteSubmitting(false);
    }
  };

  const closeDeleteDialog = () => {
    if (isDeleteSubmitting) return;
    setIsDeleteDialogOpen(false);
    setIsDeleteCodeRequested(false);
    setDeleteCode('');
    setDeleteError('');
    setDeleteResendTimer(0);
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#020602] text-white selection:bg-[#a3e635] selection:text-black">
      {/* ---------------- 1. CLIENT DASHBOARD SIDEBAR ---------------- */}

      {/* ---------------- TOASTER NOTIFICATION ---------------- */}
      {/* ---------------- 2. MAIN CONTENT AREA ---------------- */}
      <main className="relative z-10 mx-auto w-full max-w-7xl min-w-0 space-y-6 px-3 pb-10 pt-20 sm:space-y-8 sm:px-6 lg:px-8 lg:pt-8 2xl:px-12">
        
        {/* Background Ambient Glows */}
        <div className="pointer-events-none absolute left-1/3 top-1/4 h-[400px] w-[min(800px,100vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-cyan-500/10 via-violet-500/10 to-emerald-500/10 blur-[150px]"></div>

        {/* Cyber Mesh Grid */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] opacity-25 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)]"></div>

        <button
          type="button"
          onClick={() => navigate(location.key === 'default' ? fallbackPath : -1)}
          className="relative inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-gray-300 transition hover:border-cyan-300/30 hover:bg-cyan-300/[0.08] hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-300/40"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>

        {/* ---------------- 3. PAGE HEADER ---------------- */}
        <div className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-[#071713] via-[#08101a] to-[#100b1a] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
          <div className="relative min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-1 text-[10px] font-black uppercase tracking-wider text-cyan-200 sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span>{dummyData.unifiedProfilePage?.badge || 'Control Center'}</span>
            </div>

            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
              {dummyData.unifiedProfilePage?.heading || 'Profile & Security'}
            </h1>

            <p className="max-w-xl text-xs leading-relaxed text-gray-300 sm:text-sm">
              {dummyData.unifiedProfilePage?.subheading}
            </p>
          </div>
        </div>

        {/* ---------------- 4. UNIFIED PROFILE FORM ---------------- */}
        <form onSubmit={handleProfileSubmit} className="relative space-y-5 sm:space-y-7">
          
          {/* SECTION A: PROFILE AVATAR & CREDENTIALS */}
          <div className="space-y-5 rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-[#08131a]/95 via-[#080b12]/95 to-[#0d0a16]/95 p-5 shadow-2xl backdrop-blur-xl sm:space-y-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <h3 className="flex items-center gap-2 text-base font-black text-white">
                <span className="rounded-xl border border-cyan-300/20 bg-cyan-400/10 p-2"><User className="h-4 w-4 text-cyan-300" /></span>
                {profile.role === 'team_member'
                  ? 'Team Member Credentials'
                  : activeRole === 'admin'
                    ? 'Administrator Credentials'
                    : 'Client Credentials'}
              </h3>

              <span
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                  profile.role === 'team_member'
                    ? 'bg-cyan-400/15 text-cyan-200 border-cyan-400/40'
                    : activeRole === 'admin'
                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                    : 'bg-[#a3e635]/20 text-[#a3e635] border-[#a3e635]/40'
                }`}
              >
                {roleLabels[profile.role] || profile.badge || activeRole}
              </span>
            </div>

            {/* Profile image */}
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative">
                {avatarPreview || profile.avatar ? (
                  <img
                    src={avatarPreview || profile.avatar}
                    alt={`${profile.fullName || 'Profile'} avatar`}
                    className={`h-24 w-24 rounded-3xl border-2 object-cover shadow-lg sm:h-28 sm:w-28 ${
                      activeRole === 'admin' ? 'border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.3)]' : 'border-[#a3e635] shadow-[0_0_25px_rgba(163,230,53,0.3)]'
                    }`}
                  />
                ) : (
                  <div className={`flex h-24 w-24 items-center justify-center rounded-3xl border-2 bg-white/[0.05] text-3xl font-black text-white sm:h-28 sm:w-28 ${
                    activeRole === 'admin' ? 'border-amber-400' : 'border-[#a3e635]'
                  }`}>
                    {profile.fullName?.trim()?.[0]?.toUpperCase() || <User className="h-9 w-9 text-gray-500" />}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-1 text-center sm:text-left">
                <h4 className="text-lg font-black text-white">{profile.fullName || 'User Name'}</h4>
                {profile.role !== 'team_member' && (
                  <p className={`text-xs font-bold ${activeRole === 'admin' ? 'text-amber-300' : 'text-[#a3e635]'}`}>
                    {profile.occupation}
                  </p>
                )}
                {profile.role === 'team_member' && profile.responsibility && (
                  <div className="mt-3 inline-flex max-w-xl rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-left shadow-[0_0_16px_rgba(103,232,249,0.08)]">
                    <p className="whitespace-pre-wrap text-sm font-semibold leading-relaxed text-cyan-100">{profile.responsibility}</p>
                  </div>
                )}
                <p className="text-[11px] text-gray-400">PNG, JPG, or WebP · maximum 5 MB</p>
                <div className="flex flex-wrap justify-center gap-2 pt-2 sm:justify-start">
                  <label
                    htmlFor="profile-avatar-file"
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/10 px-3 py-2 text-xs font-bold text-[#bef264] transition hover:bg-[#a3e635]/20 ${
                      isImageSubmitting ? 'pointer-events-none opacity-50' : ''
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Choose photo
                  </label>
                  <input
                    ref={avatarInputRef}
                    id="profile-avatar-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleAvatarSelection}
                  />
                  {selectedAvatar && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleAvatarUpload()}
                        disabled={isImageSubmitting}
                        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#bef264] px-3 py-2 text-xs font-black text-black transition disabled:cursor-wait disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {isImageSubmitting ? 'Uploading…' : 'Upload photo'}
                      </button>
                      <button
                        type="button"
                        onClick={clearAvatarSelection}
                        disabled={isImageSubmitting}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-gray-300 transition hover:border-rose-400/40 hover:text-rose-300 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {!selectedAvatar && profile.avatar && (
                    <button
                      type="button"
                      onClick={() => void handleAvatarDelete()}
                      disabled={isImageSubmitting}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-gray-300 transition hover:border-rose-400/40 hover:text-rose-300 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isImageSubmitting ? 'Removing…' : 'Remove photo'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Inputs Grid */}
            <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
              
              {/* Full Name */}
              <div className="space-y-1">
                <label htmlFor="profile-name" className="text-xs font-bold text-gray-300">Full Name *</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-300" />
                  <input
                    type="text"
                    id="profile-name"
                    required
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    className={iconInputClassName}
                  />
                </div>
              </div>

              {/* Email Address */}
              <div className="min-w-0 space-y-1">
                <label htmlFor="profile-email" className="text-xs font-bold text-gray-300">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" aria-hidden="true" />
                  <input
                    id="profile-email"
                    type="email"
                    value={profile.email || ''}
                    readOnly
                    aria-describedby="profile-email-provider-note"
                    className={`${inputClassName} cursor-text pl-11 pr-10 text-gray-200`}
                  />
                  <ShieldCheck className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-300" aria-label="Verified email" />
                </div>
                <p id="profile-email-provider-note" className="text-[10px] text-gray-500">Verified and read-only. This email cannot be changed here.</p>
              </div>

              {/* Phone Number */}
              <div className="min-w-0 space-y-1 md:col-span-2">
                <label htmlFor="profile-phone" className="text-xs font-bold text-gray-300">Phone Number *</label>
                <PhoneInput
                  id="profile-phone"
                  defaultCountry={phoneCountry}
                  international
                  countryCallingCodeEditable={false}
                  addInternationalOption={false}
                  countrySelectProps={{ 'aria-label': 'Country and calling code' }}
                  autoComplete="tel"
                  required
                  placeholder="Enter your phone number"
                  value={profile.phone || undefined}
                  onCountryChange={(countryCode) => {
                    setProfile((current) => ({
                      ...current,
                      country: countryCode ? phoneCountryLabels[countryCode] || countryCode : ''
                    }));
                  }}
                  onChange={(phone) => {
                    setProfile((current) => {
                      let country = current.country;
                      if (phone) {
                        try {
                          const parsed = parsePhoneNumber(phone);
                          if (parsed?.country) country = phoneCountryLabels[parsed.country] || country;
                        } catch {
                          country = current.country;
                        }
                      }
                      return { ...current, phone: phone || '', country };
                    });
                  }}
                  aria-describedby="profile-phone-help"
                />
                <p id="profile-phone-help" className="text-[10px] leading-relaxed text-gray-500">
                  Choose your country to set the calling code. The number is saved in international format.
                </p>
              </div>

              {/* Username */}
              <div className="space-y-1">
                <label htmlFor="profile-username" className="text-xs font-bold text-gray-300">Username</label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-300" />
                  <input
                    type="text"
                    id="profile-username"
                    autoComplete="username"
                    maxLength={50}
                    placeholder="Choose a username"
                    value={profile.username || ''}
                    onChange={(e) => setProfile({ ...profile, username: e.target.value })}
                    className={iconInputClassName}
                  />
                </div>
              </div>

            </div>
          </div>

          <section className="space-y-5 rounded-3xl border border-[#a3e635]/15 bg-gradient-to-br from-[#08130d]/95 via-[#080b12]/95 to-[#0d0a16]/95 p-5 shadow-2xl backdrop-blur-xl sm:p-8">
            <div className="border-b border-white/10 pb-4">
              <h3 className="flex items-center gap-2 text-base font-black text-white">
                <span className="rounded-xl border border-[#a3e635]/20 bg-[#a3e635]/10 p-2">
                  <Hash className="h-4 w-4 text-[#a3e635]" />
                </span>
                Trading Account Details
              </h3>
              <p className="mt-2 text-xs text-gray-400">Add your PSX and MT5 account identifiers to your profile.</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="profile-psx-account" className="text-xs font-bold text-gray-300">PSX Account Number</label>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-300" />
                  <input
                    type="text"
                    id="profile-psx-account"
                    autoComplete="off"
                    maxLength={80}
                    placeholder="Enter your PSX account number"
                    value={profile.psxAccountNumber || ''}
                    onChange={(e) => setProfile({ ...profile, psxAccountNumber: e.target.value })}
                    className={iconInputClassName}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="profile-mt5-id" className="text-xs font-bold text-gray-300">MT5 ID</label>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" />
                  <input
                    type="text"
                    id="profile-mt5-id"
                    autoComplete="off"
                    maxLength={80}
                    placeholder="Enter your MT5 ID"
                    value={profile.mt5Id || ''}
                    onChange={(e) => setProfile({ ...profile, mt5Id: e.target.value })}
                    className={iconInputClassName}
                  />
                </div>
              </div>
            </div>
          </section>

          {['admin', 'team_member'].includes(profile.role) && (
            <section className="space-y-4 rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-[#08130d]/95 via-[#080b12]/95 to-[#0d0a16]/95 p-5 shadow-2xl backdrop-blur-xl sm:p-8">
              <div>
                <h3 className="text-base font-black text-white">Referral details</h3>
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Save the remarks that should appear on client applications, then copy a market-specific link to share.
                </p>
              </div>
              <label htmlFor="profile-referral-remarks" className="block space-y-1.5 text-xs font-bold text-gray-300">
                Your Referal Remarks
                <input
                  type="text"
                  id="profile-referral-remarks"
                  maxLength={250}
                  placeholder="your dealer code C/O your Name, your Commision ID"
                  value={profile.referralRemarks || ''}
                  onChange={(event) => setProfile((current) => ({ ...current, referralRemarks: event.target.value }))}
                  className={inputClassName}
                />
              </label>
              {profile.role === 'team_member' && (
                <div className="grid gap-4 md:grid-cols-2">
                  <label htmlFor="profile-exness-partner-link" className="block space-y-1.5 text-xs font-bold text-gray-300">
                    Exness Partner Link
                    <input
                      type="url"
                      id="profile-exness-partner-link"
                      maxLength={2048}
                      placeholder="https://one.exnessonelink.com/..."
                      value={profile.exnessPartnerLink || ''}
                      onChange={(event) => setProfile((current) => ({ ...current, exnessPartnerLink: event.target.value }))}
                      className={inputClassName}
                    />
                    <span className="block text-[10px] font-normal text-gray-500">Use an HTTPS Exness or Exness OneLink partner URL.</span>
                  </label>
                  <label htmlFor="profile-exness-partner-code" className="block space-y-1.5 text-xs font-bold text-gray-300">
                    Exness Partner Code
                    <input
                      type="text"
                      id="profile-exness-partner-code"
                      maxLength={80}
                      placeholder="Enter your Exness partner code"
                      value={profile.exnessPartnerCode || ''}
                      onChange={(event) => setProfile((current) => ({ ...current, exnessPartnerCode: event.target.value }))}
                      className={inputClassName}
                    />
                  </label>
                </div>
              )}
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void copyReferralLink('psx')}
                  disabled={!profile.referralRemarks.trim() || user?.referralRemarks !== profile.referralRemarks.trim()}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-4 py-3 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Copy className="h-4 w-4" />
                  Copy PSX referral link
                </button>
                <button
                  type="button"
                  onClick={() => void copyReferralLink('pmex')}
                  disabled={!profile.referralRemarks.trim() || user?.referralRemarks !== profile.referralRemarks.trim()}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-4 py-3 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Copy className="h-4 w-4" />
                  Copy PMEX referral link
                </button>
                {profile.role === 'team_member' && (
                  <button
                    type="button"
                    onClick={() => void copyReferralLink('forex')}
                    disabled={
                      !profile.referralRemarks.trim()
                      || user?.referralRemarks !== profile.referralRemarks.trim()
                      || !profile.exnessPartnerLink.trim()
                      || !profile.exnessPartnerCode.trim()
                      || user?.exnessPartnerLink !== profile.exnessPartnerLink.trim()
                      || user?.exnessPartnerCode !== profile.exnessPartnerCode.trim()
                    }
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-4 py-3 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Copy className="h-4 w-4" />
                    Copy Forex referral link
                  </button>
                )}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-5 rounded-3xl border border-emerald-300/15 bg-emerald-400/[0.05] p-5 shadow-xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <span className="shrink-0 rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-3">
              <ShieldCheck className="h-5 w-5 text-emerald-300" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-base font-black text-white">Account security</h3>
              <p className="text-xs leading-relaxed text-gray-400">
                Use your chosen sign-in method to keep your Investrade account secure. Your verified email cannot be edited here.
              </p>
            </div>
            <button
              type="button"
              onClick={openPasswordDialog}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-5 py-3 text-sm font-black text-emerald-100 transition hover:border-emerald-200/60 hover:bg-emerald-400/20 focus:outline-none focus:ring-2 focus:ring-emerald-300/40 sm:w-auto"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Change password
            </button>
          </section>

          <section className="flex flex-col gap-5 rounded-3xl border border-rose-400/20 bg-gradient-to-br from-rose-950/30 via-[#100b10]/90 to-[#0d0a16]/95 p-5 shadow-xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-4">
              <span className="shrink-0 rounded-2xl border border-rose-400/25 bg-rose-400/10 p-3">
                <AlertTriangle className="h-5 w-5 text-rose-300" />
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">Delete account permanently</h3>
                <p className="max-w-2xl text-xs leading-relaxed text-gray-400">
                  Your Investrade user profile and profile photo will be permanently deleted. This cannot be undone.
                  We&apos;ll email a confirmation code to {profile.email || 'your registered email'} before deleting anything.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsDeleteDialogOpen(true);
                setDeleteError('');
              }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-5 py-3 text-sm font-black text-rose-200 transition hover:border-rose-300/60 hover:bg-rose-500/20 focus:outline-none focus:ring-2 focus:ring-rose-300/40"
            >
              <Trash2 className="h-4 w-4" />
              Delete account
            </button>
          </section>

          {/* SECTION C: ADMIN SECURITY OVERRIDES */}
          {activeRole === 'admin' && (
            <div className="space-y-4 rounded-3xl border border-amber-300/20 bg-gradient-to-br from-[#171108]/70 to-[#0c0b12]/95 p-5 shadow-2xl backdrop-blur-xl animate-in fade-in duration-300 sm:p-8">
              <h3 className="flex items-center gap-2 border-b border-amber-300/15 pb-4 text-base font-black text-amber-200">
                <span className="rounded-xl border border-amber-300/20 bg-amber-400/10 p-2"><ShieldCheck className="h-4 w-4 text-amber-300" /></span>
                System Admin Security Controls
              </h3>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={twoFactorEnabled}
                  onClick={() => setTwoFactorEnabled(!twoFactorEnabled)}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-amber-300/15 bg-black/20 p-4 text-left transition hover:border-amber-300/40 focus:outline-none focus:ring-2 focus:ring-amber-300/30"
                >
                  <div>
                    <div className="text-xs font-bold text-white">Require 2FA For Admin Access</div>
                    <div className="text-[10px] text-gray-400">Enforce Google Authenticator OTP</div>
                  </div>
                  {twoFactorEnabled ? (
                    <ToggleRight className="w-7 h-7 text-amber-400" />
                  ) : (
                    <ToggleLeft className="w-7 h-7 text-gray-600" />
                  )}
                </button>

                <button
                  type="button"
                  aria-pressed={ipWhitelisting}
                  onClick={() => setIpWhitelisting(!ipWhitelisting)}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-amber-300/15 bg-black/20 p-4 text-left transition hover:border-amber-300/40 focus:outline-none focus:ring-2 focus:ring-amber-300/30"
                >
                  <div>
                    <div className="text-xs font-bold text-white">Restrict Admin Login by IP</div>
                    <div className="text-[10px] text-gray-400">Limit login to authorized office IPs</div>
                  </div>
                  {ipWhitelisting ? (
                    <ToggleRight className="w-7 h-7 text-amber-400" />
                  ) : (
                    <ToggleLeft className="w-7 h-7 text-gray-600" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* SAVE BUTTON */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-xs font-extrabold shadow-xl transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-white/30 disabled:cursor-wait disabled:opacity-50 sm:text-sm ${
                activeRole === 'admin'
                  ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-black shadow-[0_0_30px_rgba(251,191,36,0.4)]'
                  : 'bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black shadow-[0_0_30px_rgba(163,230,53,0.4)]'
              }`}
            >
              <Save className="w-4 h-4 stroke-[2.5]" />
              <span>
                {isSubmitting
                  ? "Encrypting & Saving Profile..."
                  : `Save ${activeRole === 'admin' ? 'Administrator' : 'Client'} Settings`}
              </span>
            </button>
          </div>

        </form>

        {isDeleteDialogOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDeleteDialog();
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              className="my-auto w-full max-w-lg rounded-3xl border border-rose-400/25 bg-[#0b0d0c] p-6 shadow-[0_24px_90px_rgba(0,0,0,0.8)] sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-2.5">
                    <AlertTriangle className="h-5 w-5 text-rose-300" />
                  </span>
                  <div>
                    <h2 id="delete-account-title" className="text-lg font-black text-white">
                      Confirm account deletion
                    </h2>
                    <p className="mt-1 text-xs text-gray-400">This action is permanent and cannot be undone.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDeleteDialog}
                  disabled={isDeleteSubmitting}
                  aria-label="Close account deletion dialog"
                  className="rounded-lg p-2 text-gray-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 rounded-2xl border border-rose-400/15 bg-rose-500/[0.06] p-4">
                <p className="text-xs leading-relaxed text-gray-300">
                  To protect your account, we&apos;ll send a one-time code to
                  <span className="ml-1 font-bold text-white">{profile.email || 'your registered email'}</span>.
                  Your profile will only be deleted after that code is confirmed.
                </p>
              </div>

              {deleteError && (
                <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {deleteError}
                </p>
              )}

              {!isDeleteCodeRequested ? (
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeDeleteDialog}
                    disabled={isDeleteSubmitting}
                    className="rounded-xl border border-white/10 px-5 py-3 text-sm font-bold text-gray-300 transition hover:bg-white/[0.06]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestAccountDeletionCode()}
                    disabled={isDeleteSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-black text-white transition hover:bg-rose-400 disabled:cursor-wait disabled:opacity-60"
                  >
                    <MailCheck className="h-4 w-4" />
                    {isDeleteSubmitting ? 'Sending code…' : 'Email me a code'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAccountDeletion} className="mt-6 space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="delete-account-code" className="block text-xs font-bold text-gray-200">
                      6-digit email confirmation code
                    </label>
                    <input
                      id="delete-account-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      autoFocus
                      value={deleteCode}
                      onChange={(event) => {
                        setDeleteCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                        setDeleteError('');
                      }}
                      placeholder="000000"
                      className="w-full rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-center text-xl font-black tracking-[0.4em] text-white outline-none transition placeholder:text-gray-600 focus:border-rose-300/50 focus:ring-2 focus:ring-rose-300/10"
                    />
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => void handleRequestAccountDeletionCode()}
                      disabled={isDeleteSubmitting || deleteResendTimer > 0}
                      className="text-left text-xs font-bold text-gray-400 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deleteResendTimer > 0 ? `Resend code in ${deleteResendTimer}s` : 'Resend confirmation code'}
                    </button>
                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={closeDeleteDialog}
                        disabled={isDeleteSubmitting}
                        className="rounded-xl border border-white/10 px-5 py-3 text-sm font-bold text-gray-300 transition hover:bg-white/[0.06]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isDeleteSubmitting || deleteCode.length !== 6}
                        className="rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-3 text-sm font-black text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isDeleteSubmitting ? 'Deleting account…' : 'Verify & delete'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {isPasswordDialogOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closePasswordDialog();
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="change-password-title"
              className="my-auto w-full max-w-lg rounded-3xl border border-emerald-300/25 bg-[#0b0d0c] p-5 shadow-[0_24px_90px_rgba(0,0,0,0.8)] sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="shrink-0 rounded-xl border border-emerald-300/25 bg-emerald-400/10 p-2.5">
                    <KeyRound className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="change-password-title" className="text-lg font-black text-white">
                      {passwordStep === 'google' ? 'Google account password' : 'Change password'}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-gray-400">
                      {passwordStep === 'google'
                        ? 'Your account is securely connected to Google.'
                        : passwordStep === 'code'
                        ? `Enter the 6-digit code sent to ${profile.email || 'your registered email'}.`
                        : 'Email verified. You can now set a new password.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePasswordDialog}
                  disabled={isPasswordSubmitting || isPasswordCodeSubmitting}
                  aria-label="Close change password dialog"
                  className="shrink-0 rounded-lg p-2 text-gray-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {passwordError && (
                <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {passwordError}
                </p>
              )}

              <form
                onSubmit={passwordStep === 'code' ? handleVerifyPasswordCode : handlePasswordChange}
                className="mt-6 space-y-4"
              >
                {passwordStep === 'google' ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-sky-300/20 bg-sky-400/[0.06] p-5">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-300/20 bg-sky-300/10 text-sky-200">
                          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-white">You signed in with Google</p>
                          <p className="mt-2 text-xs leading-relaxed text-gray-300">
                            If you want to change or secure your password, manage it through Google Password Manager. Password changes cannot be made from Investrade for this Google account.
                          </p>
                        </div>
                      </div>
                    </div>
                    <a
                      href="https://passwords.google.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-300 px-5 py-3 text-sm font-black text-[#07120b] transition hover:bg-sky-200"
                    >
                      Open Google Password Manager
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={closePasswordDialog}
                      className="w-full rounded-xl border border-white/10 px-5 py-3 text-sm font-bold text-gray-300 transition hover:bg-white/[0.06]"
                    >
                      Close
                    </button>
                  </div>
                ) : passwordStep === 'code' ? (
                  isPasswordCodeRequested ? (
                    <>
                      <div className="space-y-2">
                        <label htmlFor="password-verification-code" className="block text-xs font-bold text-gray-200">
                          6-digit email verification code
                        </label>
                        <input
                          id="password-verification-code"
                          name="verificationCode"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          required
                          autoFocus
                          value={passwordFields.verificationCode}
                          onChange={(event) => {
                            setPasswordFields((fields) => ({
                              ...fields,
                              verificationCode: event.target.value.replace(/\D/g, '').slice(0, 6)
                            }));
                            setPasswordError('');
                          }}
                          placeholder="000000"
                          className="w-full rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-center text-xl font-black tracking-[0.4em] text-white outline-none transition placeholder:text-gray-600 focus:border-cyan-300/50 focus:ring-2 focus:ring-cyan-300/10"
                        />
                        <p className="text-[11px] leading-relaxed text-gray-500">
                          Check your inbox and spam folder. For your security, never share this code.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRequestPasswordCode()}
                        disabled={isPasswordCodeSubmitting || passwordResendTimer > 0}
                        className="w-full rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3 text-sm font-bold text-cyan-100 transition hover:border-cyan-200/60 hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isPasswordCodeSubmitting
                          ? 'Sending code…'
                          : passwordResendTimer > 0
                            ? `Resend code in ${passwordResendTimer}s`
                            : 'Resend verification code'}
                      </button>
                    </>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.05] p-4">
                      <p className="text-sm text-gray-300">
                        {isPasswordCodeSubmitting
                          ? 'Sending a verification code to your registered email…'
                          : 'A verification code could not be sent yet. Try again.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleRequestPasswordCode()}
                        disabled={isPasswordCodeSubmitting || passwordResendTimer > 0}
                        className="w-full rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3 text-sm font-bold text-cyan-100 transition hover:border-cyan-200/60 hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isPasswordCodeSubmitting
                          ? 'Sending code…'
                          : passwordResendTimer > 0
                            ? `Try again in ${passwordResendTimer}s`
                            : 'Send verification code'}
                      </button>
                    </div>
                  )
                ) : (
                  <>
                    <div role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-400/[0.06] px-4 py-3 text-xs font-semibold text-emerald-100">
                      Email code verified. Set a new password within 5 minutes.
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="new-password" className="block text-xs font-bold text-gray-200">New password</label>
                      <input
                        id="new-password"
                        name="newPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        autoFocus
                        value={passwordFields.newPassword}
                        onChange={(event) => {
                          setPasswordFields((fields) => ({ ...fields, newPassword: event.target.value }));
                          setPasswordError('');
                        }}
                        className={inputClassName}
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="confirm-password" className="block text-xs font-bold text-gray-200">Confirm new password</label>
                      <input
                        id="confirm-password"
                        name="confirmPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        value={passwordFields.confirmPassword}
                        onChange={(event) => {
                          setPasswordFields((fields) => ({ ...fields, confirmPassword: event.target.value }));
                          setPasswordError('');
                        }}
                        className={inputClassName}
                      />
                    </div>
                  </>
                )}
                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closePasswordDialog}
                    disabled={isPasswordSubmitting || isPasswordCodeSubmitting}
                    className="rounded-xl border border-white/10 px-5 py-3 text-sm font-bold text-gray-300 transition hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={passwordStep === 'code'
                      ? !isPasswordCodeRequested || isPasswordCodeSubmitting || isPasswordSubmitting
                      : !passwordVerificationToken || isPasswordCodeSubmitting || isPasswordSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-[#07120b] transition hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    {isPasswordCodeSubmitting
                      ? 'Verifying code…'
                      : isPasswordSubmitting
                        ? 'Updating password…'
                        : passwordStep === 'code'
                          ? 'Verify email code'
                          : 'Set new password'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

      </main>
    </div>
  );
};

export default EditProfile;