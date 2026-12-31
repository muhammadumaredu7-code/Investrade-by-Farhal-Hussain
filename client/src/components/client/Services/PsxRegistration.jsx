import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  UserCheck,
  Building2,
  FileCheck,
  X
} from 'lucide-react';
import { useAppContext } from '../../../context/AppContext';
import { useAuth } from '../../../context/authContext.js';
import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import MediaImagePreview from '../../MediaImagePreview.jsx';
import { storeAuthRedirect } from '../../../utils/authRedirect.js';
import {
  buildAccountOpeningReferralUrl,
  getAccountOpeningReferralStorageKey,
  saveAccountOpeningReferralContext
} from '../../../utils/accountOpeningReferral.js';

const NOMINEE_RELATION_OPTIONS = [
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Spouse',
  'Son',
  'Daughter',
  'Grandfather',
  'Grandmother',
  'Paternal Uncle (Chacha / Taya)',
  'Maternal Uncle (Mamu)',
  'Paternal Aunt (Phuppo)',
  'Maternal Aunt (Khala)',
  'Cousin',
  'Legal Guardian',
  'Friend',
  'Other'
];
const DEFAULT_NOMINEE_RELATION_FIELD = {
  id: 'nomineeRelation',
  key: 'nomineeRelation',
  section: 'nominee',
  label: 'Relationship with Nominee',
  type: 'select',
  placeholder: 'Select your relationship',
  required: true,
  visibleFor: ['sahulat', 'normal'],
  options: NOMINEE_RELATION_OPTIONS
};
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const SUPPORTED_DOCUMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);
const fieldValidation = {
  fullName: { maxLength: 120 },
  cnic: { maxLength: 15, pattern: '(?:[0-9]{13}|[0-9]{5}-[0-9]{7}-[0-9])', title: 'Enter 13 CNIC digits, with or without hyphens.' },
  mobileNumber: { maxLength: 18, pattern: '(?:03[0-9]{2}(?:-| )?[0-9]{7}|(?:\\+?92|0092)(?:-| )?3[0-9]{2}(?:-| )?[0-9]{7})', title: 'Enter a valid Pakistani mobile number.' },
  email: { maxLength: 254 },
  ibanNumber: { maxLength: 34, pattern: 'PK[0-9]{2}[ ]?[A-Z]{4}(?:[ ]?[0-9]{4}){4}', title: 'Enter a valid Pakistani IBAN.' },
  nomineeName: { maxLength: 120 },
  nomineeCnic: { maxLength: 15, pattern: '(?:[0-9]{13}|[0-9]{5}-[0-9]{7}-[0-9])', title: 'Enter 13 CNIC digits, with or without hyphens.' },
  nomineePhone: { maxLength: 18, pattern: '(?:03[0-9]{2}(?:-| )?[0-9]{7}|(?:\\+?92|0092)(?:-| )?3[0-9]{2}(?:-| )?[0-9]{7})', title: 'Enter a valid Pakistani mobile number.' },
  nomineeEmail: { maxLength: 254 }
};

const PSX_DRAFT_STORAGE_PREFIX = 'investrade-psx-registration-draft';

const getPsxDraftStorageKey = ({ accountType, referralUserId, referralRemarks, userId }) => {
  const referralIdentity = referralUserId && referralRemarks
    ? `referral-${encodeURIComponent(referralUserId)}-${encodeURIComponent(referralRemarks)}`
    : `user-${encodeURIComponent(userId || 'anonymous')}`;
  return `${PSX_DRAFT_STORAGE_PREFIX}-${referralIdentity}-${accountType}`;
};

const writePsxDraft = (storageKey, draft) => {
  window.localStorage.setItem(storageKey, JSON.stringify({
    ...draft,
    savedAt: new Date().toISOString()
  }));
};

const getInitialFormData = (registrationFields, accountType) => Object.fromEntries(
  registrationFields.map((field) => [
    field.key,
    field.key === 'occupation' && accountType === 'sahulat' ? 'Student / Household' : ''
  ])
);

const PsxRegistration = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { siteContent } = useAppContext();
  const registrationConfig = siteContent.accountOpeningPage.psxRegistration;
  const documentUploadGuidelines = registrationConfig.documentUploadGuidelines;
  const configuredRegistrationFields = registrationConfig.formFields || [];
  const hasNomineeRelationField = configuredRegistrationFields.some((field) => field.key === 'nomineeRelation');
  const nomineeNameFieldIndex = configuredRegistrationFields.findIndex((field) => field.key === 'nomineeName');
  const registrationFields = hasNomineeRelationField
    ? configuredRegistrationFields
    : [
      ...configuredRegistrationFields.slice(0, nomineeNameFieldIndex === -1 ? undefined : nomineeNameFieldIndex),
      DEFAULT_NOMINEE_RELATION_FIELD,
      ...configuredRegistrationFields.slice(nomineeNameFieldIndex === -1 ? configuredRegistrationFields.length : nomineeNameFieldIndex)
    ];
  const documentUploads = registrationConfig.documentUploads || [];
  const [searchParams] = useSearchParams();
  const accountType = searchParams.get('type') === 'normal' ? 'normal' : 'sahulat';
  const referralRemarks = searchParams.get('referral') || '';
  const referralUserId = searchParams.get('referrer') || '';
  const referralUrl = referralUserId && referralRemarks
    ? buildAccountOpeningReferralUrl('psx', referralUserId, referralRemarks)
    : '';
  const draftStorageKey = getPsxDraftStorageKey({
    accountType,
    referralUserId,
    referralRemarks,
    userId: user?._id || user?.id
  });

  const loadSavedDraft = () => {
    try {
      const savedDraft = window.localStorage.getItem(draftStorageKey);
      if (!savedDraft) return getInitialFormData(registrationFields, accountType);
      const parsedDraft = JSON.parse(savedDraft);
      if (
        parsedDraft?.accountType !== accountType
        || parsedDraft.referrerId !== referralUserId
        || parsedDraft.referralRemarks !== referralRemarks
        || (parsedDraft.referralUrl && parsedDraft.referralUrl !== referralUrl)
        || !parsedDraft.formResponses
        || typeof parsedDraft.formResponses !== 'object'
        || Array.isArray(parsedDraft.formResponses)
      ) {
        throw new Error('The saved PSX draft has an invalid format.');
      }
      const allowedKeys = new Set(registrationFields.map((field) => field.key));
      if (Object.keys(parsedDraft.formResponses).some((key) => !allowedKeys.has(key))) {
        throw new Error('The saved PSX draft contains unsupported fields.');
      }
      return {
        ...getInitialFormData(registrationFields, accountType),
        ...Object.fromEntries(
          Object.entries(parsedDraft.formResponses).filter(([, value]) => typeof value === 'string')
        )
      };
    } catch (error) {
      console.error('Unable to restore the PSX registration draft.', error);
      return getInitialFormData(registrationFields, accountType);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [accountType]);

  const [formData, setFormData] = useState(loadSavedDraft);
  const formDataRef = useRef(formData);
  const [files, setFiles] = useState(() => Object.fromEntries(documentUploads.map((upload) => [upload.key, null])));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [bankAccountListOpen, setBankAccountListOpen] = useState(false);

  useEffect(() => {
    const userId = user?._id || user?.id;
    if (!userId || !referralUrl) return;
    try {
      saveAccountOpeningReferralContext(userId, 'psx', referralUserId, referralRemarks);
    } catch (error) {
      console.error('Unable to save the PSX referral link.', error);
      toast.error('Your PSX referral link could not be saved on this device.');
    }
  }, [referralRemarks, referralUrl, referralUserId, user?._id, user?.id]);

  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  const saveDraft = (showConfirmation = false) => {
    const formResponses = formDataRef.current;
    if (!Object.values(formResponses).some((value) => String(value || '').trim())) {
      if (showConfirmation) toast.error('Enter at least one detail before saving your information.');
      return false;
    }
    try {
      writePsxDraft(draftStorageKey, {
        accountType,
        referrerId: referralUserId,
        referralRemarks,
        referralUrl,
        formResponses
      });
      if (showConfirmation) toast.success('Your PSX form information was saved.');
      return true;
    } catch (error) {
      console.error('Unable to save the PSX registration draft.', error);
      if (showConfirmation) toast.error('Your information could not be saved. Please try again.');
      return false;
    }
  };

  useEffect(() => {
    if (!Object.values(formData).some((value) => String(value || '').trim())) return;
    try {
      writePsxDraft(draftStorageKey, {
        accountType,
        referrerId: referralUserId,
        referralRemarks,
        referralUrl,
        formResponses: formData
      });
    } catch (error) {
      console.error('Unable to auto-save the PSX registration draft.', error);
    }
  }, [accountType, draftStorageKey, formData, referralRemarks, referralUrl, referralUserId]);

  useEffect(() => {
    const handlePageExit = () => {
      const formResponses = formDataRef.current;
      if (!Object.values(formResponses).some((value) => String(value || '').trim())) return;
      try {
        writePsxDraft(draftStorageKey, {
          accountType,
          referrerId: referralUserId,
          referralRemarks,
          referralUrl,
          formResponses
        });
      } catch (error) {
        console.error('Unable to save the PSX registration draft on page exit.', error);
      }
    };
    window.addEventListener('pagehide', handlePageExit);
    return () => window.removeEventListener('pagehide', handlePageExit);
  }, [accountType, draftStorageKey, referralRemarks, referralUrl, referralUserId]);

  const removeSavedDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
      const userId = user?._id || user?.id;
      if (userId && referralUrl) {
        window.localStorage.removeItem(getAccountOpeningReferralStorageKey(userId, 'psx'));
      }
      const initialFormData = getInitialFormData(registrationFields, accountType);
      setFormData(initialFormData);
      formDataRef.current = initialFormData;
      setFiles(Object.fromEntries(documentUploads.map((upload) => [upload.key, null])));
      toast.success('Saved PSX form information was removed.');
    } catch (error) {
      console.error('Unable to remove the PSX registration draft.', error);
      toast.error('Saved information could not be removed. Please try again.');
    }
  };

  const handleFileChange = (e, key) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!SUPPORTED_DOCUMENT_TYPES.has(file.type)) {
      toast.error('Upload a JPG, PNG, WebP, GIF, or PDF document.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_DOCUMENT_SIZE) {
      toast.error('Each document must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }
    setFiles((prev) => ({ ...prev, [key]: file }));
  };

  const removeFile = (key) => {
    setFiles((prev) => ({ ...prev, [key]: null }));
  };

  const getRegistrationValue = (fieldId) => {
    const field = registrationFields.find((item) => item.id === fieldId);
    if (!field) return '';
    const profileValue = {
      mobileNumber: user?.phone || user?.phoneNumber
    }[field.key];
    return formData[field.key] || profileValue || '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?._id) {
      toast.error('Please sign in before submitting your PSX application.');
      storeAuthRedirect(window.location.pathname + window.location.search);
      navigate('/login');
      return;
    }

    const missingRequiredDocument = documentUploads.find((upload) => (
      upload.visibleFor?.includes(accountType)
      && upload.key !== 'incomeProof'
      && (upload.required || (
        upload.requiredForOccupation
        && getRegistrationValue('occupation') === upload.requiredForOccupation
      ))
      && !files[upload.key]
    ));
    if (missingRequiredDocument) {
      toast.error(`Upload ${missingRequiredDocument.label || 'the required document'} before submitting.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const submittedFormData = {
        ...formData,
        nomineePhone: formData.nomineePhone || formData.nomineephone || '',
        fullName: getRegistrationValue('fullName').trim(),
        email: getRegistrationValue('email').trim(),
        mobileNumber: getRegistrationValue('mobileNumber').trim()
      };
      const getSectionDetails = (section) => Object.fromEntries(
        registrationFields
          .filter((field) => field.section === section && submittedFormData[field.key]?.trim())
          .map((field) => [field.label, submittedFormData[field.key].trim()])
      );
      const requestBody = new FormData();
      requestBody.append('marketId', 'psx');
      requestBody.append('accountType', accountType === 'sahulat' ? 'PSX Saahulat' : 'PSX Normal / Standard');
      requestBody.append('fullName', submittedFormData.fullName);
      requestBody.append('email', submittedFormData.email);
      requestBody.append('phone', submittedFormData.mobileNumber);
      requestBody.append('occupation', submittedFormData.occupation || '');
      requestBody.append('source', 'PSX registration form');
      requestBody.append('formResponses', JSON.stringify(submittedFormData));
      if (referralUserId && referralRemarks) {
        requestBody.append('referrerId', referralUserId);
        requestBody.append('referralRemarks', referralRemarks);
      }
      requestBody.append('details', JSON.stringify({
        applicant: getSectionDetails('applicant'),
        nominee: getSectionDetails('nominee')
      }));
      Object.entries(files).forEach(([key, file]) => {
        if (file) requestBody.append(key, file);
      });

      const response = await apiFetch(`${API_BASE_URL}/api/accounts`, {
        method: 'POST',
        credentials: 'include',
        body: requestBody
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.account?.id) {
        throw new Error(result.message || 'Your PSX application could not be saved.');
      }

      setIsSubmitted(true);
      window.localStorage.removeItem(draftStorageKey);
      toast.success('Your PSX application has been securely submitted for review.');
    } catch (error) {
      console.error('Unable to submit PSX account request.', error);
      toast.error(error.message || 'Your application could not be saved. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">
      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-4xl mx-auto relative z-10 space-y-10">
          
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-black uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5" />
              <span>Pakistan Stock Exchange (PSX) Portal</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
              {accountType === 'sahulat' ? (
                <>PSX <span className="text-[#a3e635]">Saahulat Trading</span> Account</>
              ) : (
                <>PSX <span className="text-sky-400">Normal / Standard</span> Account</>
              )}
            </h1>

            <p className="text-xs sm:text-sm text-gray-400 max-w-xl mx-auto">
              {accountType === 'sahulat'
                ? "Tailored for Students, Household, & Housewives. Simplified onboarding with low document requirements."
                : "Institutional grade account for Businessmen & Salaried Individuals with full trading volume limits."}
            </p>
          </div>

          {/* ---------------- 2. SCAN QUALITY WARNING BANNER ---------------- */}
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex items-start gap-3 shadow-xl backdrop-blur-md">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
            <div className="text-xs space-y-1">
              <span className="font-extrabold text-amber-300 block uppercase tracking-wider">
                Document Upload Guidelines
              </span>
              <p className="text-gray-300 leading-relaxed">
                {documentUploadGuidelines}
              </p>
            </div>
          </div>

          {/* ---------------- 3. REGISTRATION FORM ---------------- */}
          {isSubmitted ? (
            <div className="p-10 rounded-3xl bg-[#040e04] border border-[#a3e635]/50 text-center space-y-4 shadow-[0_0_50px_rgba(163,230,53,0.3)]">
              <CheckCircle2 className="w-16 h-16 text-[#a3e635] mx-auto animate-bounce" />
              <h2 className="text-2xl font-black text-white">Application Successfully Submitted!</h2>
              <p className="text-xs sm:text-sm text-gray-300 max-w-md mx-auto leading-relaxed">
                Thank you for submitting your form. If you have any query, please contact us.
              </p>
              <div className="pt-4">
                <Link
                  to="/account-opening?track=true"
                  className="px-8 py-3 rounded-2xl bg-[#a3e635] text-black font-black text-xs inline-flex items-center gap-2 hover:bg-[#84cc16] transition-colors"
                >
                  <span>Track your application</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 sm:p-10 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-8">
              
              {/* SECTION A: BASIC APPLICANT DETAILS */}
              <div className="space-y-4 border-b border-[#a3e635]/15 pb-6">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#a3e635]" />
                  {registrationConfig.applicantSectionHeading || 'Applicant Basic Information'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {registrationFields.filter((field) => field.section === 'applicant' && field.visibleFor?.includes(accountType)).map((field) => (
                    <div key={field.id || field.key} className={`space-y-1 ${field.key === 'ibanNumber' || field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                      <label className="text-xs font-bold text-gray-300">{field.label} {field.required ? '*' : '(Optional)'}</label>
                      {field.type === 'select' ? (
                        <select
                          required={field.required}
                          value={getRegistrationValue(field.id)}
                          onChange={(event) => setFormData((current) => ({ ...current, [field.key]: event.target.value }))}
                          className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                        >
                          <option value="" disabled>{field.placeholder || 'Select an option'}</option>
                          {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input
                          type={['text', 'email', 'tel', 'date'].includes(field.type) ? field.type : 'text'}
                          required={field.required}
                          maxLength={fieldValidation[field.key]?.maxLength}
                          pattern={fieldValidation[field.key]?.pattern}
                          title={fieldValidation[field.key]?.title}
                          autoComplete={['fullName', 'email'].includes(field.key) ? 'off' : undefined}
                          placeholder={field.placeholder}
                          value={getRegistrationValue(field.id)}
                          onChange={(event) => setFormData((current) => ({ ...current, [field.key]: event.target.value }))}
                          className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION B: NOMINEE DETAILS */}
              <div className="space-y-4 border-b border-[#a3e635]/15 pb-6">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-violet-300" />
                  {registrationConfig.nomineeSectionHeading || 'Nominee Information'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {registrationFields.filter((field) => field.section === 'nominee' && field.visibleFor?.includes(accountType)).map((field) => (
                    <div key={field.id || field.key} className={`space-y-1 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                      <label className="text-xs font-bold text-gray-300">{field.label} {field.required ? '*' : '(Optional)'}</label>
                      {field.type === 'select' ? (
                        <select
                          required={field.required}
                          value={getRegistrationValue(field.id)}
                          onChange={(event) => setFormData((current) => ({ ...current, [field.key]: event.target.value }))}
                          className="w-full bg-[#081806] border border-violet-300/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-violet-300 transition-colors"
                        >
                          <option value="" disabled>{field.placeholder || 'Select an option'}</option>
                          {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input
                          type={['text', 'email', 'tel', 'date'].includes(field.type) ? field.type : 'text'}
                          required={field.required}
                          maxLength={fieldValidation[field.key]?.maxLength}
                          pattern={fieldValidation[field.key]?.pattern}
                          title={fieldValidation[field.key]?.title}
                          autoComplete="off"
                          placeholder={field.placeholder}
                          value={getRegistrationValue(field.id)}
                          onChange={(event) => setFormData((current) => ({ ...current, [field.key]: event.target.value }))}
                          className="w-full bg-[#081806] border border-violet-300/20 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-violet-300 transition-colors"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION C: DOCUMENT UPLOADS */}
              <div className="space-y-6">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#a3e635]" />
                  {registrationConfig.documentSectionHeading || 'Required Scanned Documents Upload'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {documentUploads.filter((upload) => upload.visibleFor?.includes(accountType)).map((upload) => (
                    <div key={upload.id || upload.key} className="space-y-2">
                      <FileUploadBox
                        label={upload.label}
                        required={upload.key !== 'incomeProof' && (upload.required || (upload.requiredForOccupation && getRegistrationValue('occupation') === upload.requiredForOccupation))}
                        file={files[upload.key]}
                        onFileSelect={(event) => handleFileChange(event, upload.key)}
                        onRemove={() => removeFile(upload.key)}
                      />
                      {upload.key === 'depositSlip' && (
                        <button
                          type="button"
                          onClick={() => setBankAccountListOpen(true)}
                          className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-cyan-300/25 bg-cyan-300/[0.06] px-3 py-2 text-xs font-bold text-cyan-100 transition hover:border-cyan-200/50 hover:bg-cyan-300/10"
                        >
                          <Building2 className="h-4 w-4" />
                          Bank Account Number
                        </button>
                      )}
                    </div>
                  ))}

                </div>
              </div>

              {/* SUBMIT BUTTON */}
              <div className="grid gap-3 pt-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => saveDraft(true)}
                  disabled={isSubmitting}
                  className="min-h-12 rounded-2xl border border-cyan-300/25 bg-cyan-300/[0.06] px-5 py-3 text-sm font-extrabold text-cyan-100 transition hover:border-cyan-200/50 hover:bg-cyan-300/10 disabled:cursor-wait disabled:opacity-60"
                >
                  Save information
                </button>
                <button
                  type="button"
                  onClick={removeSavedDraft}
                  disabled={isSubmitting}
                  className="min-h-12 rounded-2xl border border-rose-300/25 bg-rose-300/[0.05] px-5 py-3 text-sm font-extrabold text-rose-100 transition hover:border-rose-200/50 hover:bg-rose-300/10 disabled:cursor-wait disabled:opacity-60"
                >
                  Remove saved information
                </button>
              </div>
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(163,230,53,0.4)] hover:shadow-[0_0_45px_rgba(163,230,53,0.7)] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Encrypting & Submitting Scanned Documents...</span>
                  ) : (
                    <>
                      <span>Submit PSX Registration Documents</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

            </form>
          )}

        </div>
      </main>

      {bankAccountListOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="bank-account-list-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-cyan-200/20 bg-[#08120b] shadow-2xl"
          >
            <header className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
              <div>
                <h2 id="bank-account-list-title" className="text-sm font-extrabold text-white">Bank Account Number</h2>
                <p className="mt-1 text-[11px] text-gray-400">Use the account details shown for your application.</p>
              </div>
              <button
                type="button"
                onClick={() => setBankAccountListOpen(false)}
                aria-label="Close bank account details"
                className="rounded-lg border border-white/10 p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="max-h-[calc(90vh-76px)] overflow-auto p-3 sm:p-5">
              {registrationConfig.bankAccountListImage ? (
                <MediaImagePreview
                  src={registrationConfig.bankAccountListImage}
                  alt="Admin-provided bank account list"
                  imageClassName="mx-auto max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
                  loading="eager"
                />
              ) : (
                <p className="rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-4 text-sm text-amber-100">
                  Bank account details are not available right now. Please contact our support team.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

    </div>
  );
};

// Reusable Custom File Upload Box Component
const FileUploadBox = ({ label, file, onFileSelect, onRemove, required = true }) => {
  return (
    <div className="space-y-1">
      <label className="text-xs font-bold text-gray-300 block truncate">
        {label} {required ? '*' : '(Optional)'}
      </label>
      
      {file ? (
        <div className="p-3 rounded-xl bg-[#a3e635]/15 border border-[#a3e635]/50 flex items-center justify-between text-xs text-white">
          <div className="flex items-center gap-2 truncate">
            <FileCheck className="w-4 h-4 text-[#a3e635] shrink-0" />
            <span className="truncate font-semibold">{file.name}</span>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="p-1 rounded-lg bg-black/40 hover:bg-black text-gray-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <label className="p-3.5 rounded-xl bg-[#081806] border border-dashed border-[#a3e635]/30 hover:border-[#a3e635]/60 flex items-center justify-between cursor-pointer transition-colors group">
          <div className="flex items-center gap-2 text-xs text-gray-400 group-hover:text-gray-200">
            <Upload className="w-4 h-4 text-[#a3e635]" />
            <span className="text-[11px]">Upload Scan Quality File</span>
          </div>
          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#a3e635]/10 text-[#a3e635] border border-[#a3e635]/20">
            Select
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
            onChange={onFileSelect}
            className="hidden"
            tabIndex={-1}
          />
        </label>
      )}
    </div>
  );
};

export default PsxRegistration;