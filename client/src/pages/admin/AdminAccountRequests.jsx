import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Download,
  ExternalLink,
  Filter,
  Info,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X
} from 'lucide-react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import { useAppContext } from '../../context/AppContext';
import { API_BASE_URL } from '../../config/api.js';


const statusOptions = [
  { value: 'PENDING', label: 'Pending', classes: 'border-amber-300/20 bg-amber-300/10 text-amber-200' },
  { value: 'REVIEWING', label: 'Reviewing', classes: 'border-sky-300/20 bg-sky-300/10 text-sky-200' },
  { value: 'VERIFICATION_CDC', label: 'Verification via CDC', classes: 'border-violet-300/20 bg-violet-300/10 text-violet-200' },
  { value: 'VERIFICATION_NCCPL', label: 'Verification via NCCPL', classes: 'border-indigo-300/20 bg-indigo-300/10 text-indigo-200' },
  { value: 'APPROVED', label: 'Approved', classes: 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200' },
  { value: 'REJECTED', label: 'Rejected', classes: 'border-rose-300/20 bg-rose-300/10 text-rose-200' }
];

const marketOptions = [
  { id: 'psx', label: 'PSX', name: 'Pakistan Stock Exchange (PSX)', accountTypes: ['PSX Saahulat', 'PSX Normal / Standard'] },
  { id: 'forex', label: 'Forex', name: 'FOREX MARKETS', accountTypes: ['Forex trading account'] },
  { id: 'pmex', label: 'PMEX', name: 'PMEX (Pakistan Mercantile Exchange)', accountTypes: ['PMEX trading account'] }
];

const emptyRequestForm = {
  marketId: 'forex',
  accountType: 'Forex trading account',
  fullName: '',
  email: '',
  phone: '',
  occupation: '',
  message: '',
  referralRemarks: '',
  status: 'PENDING',
  clientMessage: '',
  verificationVideoUrl: ''
};

const formatSubmittedAt = (value) => {
  const submittedAt = new Date(value);
  return Number.isNaN(submittedAt.getTime())
    ? 'Date unavailable'
    : submittedAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

const getSafeDownloadStem = (value) => String(value || 'account-application')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/gi, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 100) || 'account-application';

const formatInformationValue = (value, level = 0) => {
  const indentation = '  '.repeat(level);
  if (value === null || value === undefined || value === '') return `${indentation}Not provided`;
  if (Array.isArray(value)) {
    if (!value.length) return `${indentation}Not provided`;
    return value.map((item) => (
      item && typeof item === 'object'
        ? `${indentation}-\n${formatInformationValue(item, level + 1)}`
        : `${indentation}- ${String(item)}`
    )).join('\n');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) return `${indentation}Not provided`;
    return entries.map(([label, entry]) => (
      entry && typeof entry === 'object'
        ? `${indentation}${label}:\n${formatInformationValue(entry, level + 1)}`
        : `${indentation}${label}: ${entry === '' || entry === null || entry === undefined ? 'Not provided' : String(entry)}`
    )).join('\n');
  }
  return `${indentation}${String(value)}`;
};

const getPsxInformationSections = (request) => {
  const responses = request.formResponses || {};
  const applicant = request.details?.applicant || {};
  const nominee = request.details?.nominee || {};
  const firstProvided = (...values) => values.find((value) => (
    value !== undefined && value !== null && String(value).trim() !== ''
  )) || '';
  const selectedOccupations = (request.selectedOccupations || [])
    .map((occupation) => typeof occupation === 'string' ? occupation : occupation.label)
    .filter(Boolean)
    .join(', ');
  const accountDetails = {
    'Account type': request.accountType || '',
    'Full name': firstProvided(applicant['Applicant Full Name (As per CNIC)'], applicant['Full name'], responses.fullName, request.fullName),
    CNIC: firstProvided(applicant['CNIC Number'], applicant.CNIC, responses.cnic),
    Mobile: firstProvided(applicant['Mobile Number (Registered on Client CNIC)'], applicant.Mobile, responses.mobileNumber, request.phone),
    Email: firstProvided(applicant['Email Address'], applicant.Email, responses.email, request.email),
    'Bank IBAN': firstProvided(applicant['Bank IBAN Number'], applicant['Bank IBAN'], responses.ibanNumber),
    Occupation: firstProvided(applicant.Occupation, responses.occupation, request.occupation)
  };
  if (request.accountType !== 'PSX Saahulat') {
    accountDetails['Selected occupations'] = firstProvided(applicant['Selected occupations'], selectedOccupations, responses.selectedOccupations);
  }

  return [
    ['REFERRAL REMARKS', request.referralRemarks || ''],
    ['ACCOUNT APPLICATION DETAILS', accountDetails],
    ['NOMINEE DETAILS', {
      'Relationship with nominee': firstProvided(nominee['Relationship with nominee'], nominee['Relationship with Nominee'], responses.nomineeRelation),
      'Full name': firstProvided(nominee['Nominee Full Name'], nominee['Full name'], responses.nomineeName),
      CNIC: firstProvided(nominee['Nominee CNIC'], nominee.CNIC, responses.nomineeCnic),
      'Date of birth': firstProvided(nominee['Nominee Date of Birth'], nominee['Date of birth'], responses.nomineeDateOfBirth),
      Phone: firstProvided(nominee['Nominee Phone Number'], nominee.Phone, responses.nomineePhone),
      Email: firstProvided(nominee['Nominee Email Address'], nominee.Email, responses.nomineeEmail)
    }]
  ];
};

const AdminAccountRequests = () => {
  const {
    accountRequests,
    updateAccountRequest,
    deleteAccountRequest
  } = useAppContext();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [marketFilter, setMarketFilter] = useState('ALL');
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [requestForm, setRequestForm] = useState(emptyRequestForm);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [serverAccountRequests, setServerAccountRequests] = useState([]);
  const [requestLoadError, setRequestLoadError] = useState('');
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [downloadingDocumentsId, setDownloadingDocumentsId] = useState(null);
  const [informationFormats, setInformationFormats] = useState({});
  const [downloadingInformationId, setDownloadingInformationId] = useState(null);

  const allAccountRequests = useMemo(() => {
    const serverIds = new Set(serverAccountRequests.map((request) => request.id));
    return [
      ...serverAccountRequests,
      ...accountRequests.filter((request) => !serverIds.has(request.id))
    ];
  }, [accountRequests, serverAccountRequests]);

  const accountApiRequest = async (path, options = {}) => {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...options.headers
      }
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The account request could not be saved.');
    }
    return result;
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadAccountRequests = async () => {
      try {
        const fetchPage = async (page) => {
          const response = await fetch(`${API_BASE_URL}/api/accounts?limit=100&page=${page}`, {
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal
          });
          const result = await response.json();
          if (!response.ok || !result.success) {
            throw new Error(result.message || 'Account requests could not be loaded.');
          }
          return result;
        };
        const firstPage = await fetchPage(1);
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, (Number(firstPage.pages) || 1) - 1) }, (_value, index) => fetchPage(index + 2))
        );
        const accounts = [...firstPage.accounts, ...remainingPages.flatMap((page) => page.accounts)];
        setServerAccountRequests(accounts.map((account) => ({
          ...account,
          isServerRecord: true,
          requestedAt: account.createdAt || account.requestedAt
        })));
        setRequestLoadError('');
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Unable to load database account requests.', error);
        setRequestLoadError(error.message || 'Account requests could not be loaded.');
      }
    };

    void loadAccountRequests();
    return () => controller.abort();
  }, []);

  const pendingCount = allAccountRequests.filter((request) => request.status === 'PENDING').length;
  const reviewingCount = allAccountRequests.filter((request) => request.status === 'REVIEWING').length;
  const connectedSources = new Set(allAccountRequests.map((request) => request.source).filter(Boolean)).size;

  const downloadAllInformation = async (request, format) => {
    const requestKey = request.id || request.email || request.fullName;
    if (downloadingInformationId === requestKey) return;
    setDownloadingInformationId(requestKey);

    const reportSections = request.marketId === 'psx'
      ? getPsxInformationSections(request)
      : [
        ['APPLICATION REFERENCE', request.id || 'Not available'],
        ['APPLICANT INFORMATION', {
          'Full name': request.fullName || '',
          Email: request.email || '',
          Phone: request.phone || '',
          Occupation: request.occupation || ''
        }],
        ['ACCOUNT APPLICATION', {
          Market: request.market || request.marketId || '',
          'Market ID': request.marketId || '',
          'Account type': request.accountType || '',
          'Referral remarks': request.referralRemarks || '',
          Status: request.status || '',
          'Submitted at': formatSubmittedAt(request.requestedAt || request.createdAt),
          'Last updated': request.updatedAt ? formatSubmittedAt(request.updatedAt) : 'Not provided',
          Source: request.source || '',
          'MT5 login ID': request.mt5LoginId || request.mt5Id || ''
        }],
        ['SELECTED OCCUPATIONS', request.selectedOccupations || []],
        ['SUBMITTED FORM RESPONSES', request.formResponses || {}],
        ['FULL APPLICATION DETAILS', request.details || {}],
        ['CLIENT MESSAGE', request.message || ''],
        ['ADMIN UPDATE', {
          Message: request.clientMessage || '',
          'Verification video URL': request.verificationVideoUrl || ''
        }],
        ['UPLOADED DOCUMENTS', (request.documents || []).map((document) => ({
          Label: document.label || document.originalName || document.key,
          'Original filename': document.originalName || '',
          'Download filename': document.downloadFilename || '',
          Format: document.format || '',
          'Size in bytes': document.bytes || 0
        }))]
      ];
    const generatedAt = new Date().toLocaleString();
    const fileStem = `${getSafeDownloadStem(`${request.marketId || request.market}-${request.fullName}`)}-application-information`;
    const isPsxRequest = request.marketId === 'psx';

    try {
      if (format === 'pdf') {
        const { jsPDF } = await import('jspdf');
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 16;
        const contentWidth = pageWidth - margin * 2;
        const footerY = pageHeight - 12;
        let cursorY = 38;

        const addPageHeader = () => {
          pdf.setFillColor(5, 15, 8);
          pdf.rect(0, 0, pageWidth, 29, 'F');
          pdf.setTextColor(163, 230, 53);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(15);
          pdf.text('INVESTRADE', margin, 13);
          pdf.setTextColor(255, 255, 255);
          pdf.setFontSize(9);
          pdf.text(isPsxRequest ? 'PSX ACCOUNT APPLICATION INFORMATION' : 'ACCOUNT APPLICATION INFORMATION', margin, 21);
          pdf.setTextColor(210, 220, 210);
          pdf.setFontSize(8);
          pdf.setFont('helvetica', 'normal');
          if (!isPsxRequest) {
            pdf.text(`Reference: ${request.id || 'Not available'}`, pageWidth - margin, 15, { align: 'right' });
            pdf.text(`Generated: ${generatedAt}`, pageWidth - margin, 21, { align: 'right' });
          }
        };

        addPageHeader();
        for (const [heading, value] of reportSections) {
          const lines = pdf.splitTextToSize(formatInformationValue(value), contentWidth - 8);
          if (cursorY + 10 > footerY) {
            pdf.addPage();
            addPageHeader();
            cursorY = 38;
          }

          pdf.setFillColor(239, 246, 233);
          pdf.roundedRect(margin, cursorY, contentWidth, 8, 1.5, 1.5, 'F');
          pdf.setTextColor(48, 74, 34);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8);
          pdf.text(heading, margin + 4, cursorY + 5.3);
          cursorY += 12;

          pdf.setTextColor(43, 52, 45);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8.5);
          for (const line of lines) {
            if (cursorY > footerY - 3) {
              pdf.addPage();
              addPageHeader();
              cursorY = 38;
            }
            pdf.text(line, margin + 3, cursorY);
            cursorY += 4.5;
          }
          cursorY += 4;
        }

        const pageCount = pdf.getNumberOfPages();
        for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
          pdf.setPage(pageNumber);
          pdf.setDrawColor(220, 228, 218);
          pdf.line(margin, footerY - 2, pageWidth - margin, footerY - 2);
          pdf.setTextColor(110, 120, 112);
          pdf.setFontSize(7.5);
          pdf.text('Confidential account application information', margin, footerY + 3);
          pdf.text(`Page ${pageNumber} of ${pageCount}`, pageWidth - margin, footerY + 3, { align: 'right' });
        }

        pdf.save(`${fileStem}.pdf`);
      } else {
        const report = [
          isPsxRequest ? 'INVESTRADE | PSX ACCOUNT APPLICATION INFORMATION' : 'INVESTRADE | ACCOUNT APPLICATION INFORMATION',
          ...(!isPsxRequest ? [`Generated: ${generatedAt}`] : []),
          '='.repeat(52),
          '',
          ...reportSections.flatMap(([heading, value]) => [
            heading,
            formatInformationValue(value, 1),
            ''
          ])
        ].join('\n');
        const file = new Blob([report], { type: 'text/plain;charset=utf-8' });
        const downloadUrl = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `${fileStem}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }
      toast.success(`Application information downloaded as ${format.toUpperCase()}.`);
    } catch (error) {
      console.error(`Unable to generate the ${format.toUpperCase()} application report.`, error);
      toast.error(`The ${format.toUpperCase()} report could not be generated.`);
    } finally {
      setDownloadingInformationId(null);
    }
  };

  const downloadAllDocuments = async (request) => {
    if (!request.id || !request.isServerRecord || !request.documents?.length) {
      toast.error('There are no saved application documents to download.');
      return;
    }

    setDownloadingDocumentsId(request.id);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/accounts/${encodeURIComponent(request.id)}/documents/download-all`,
        { credentials: 'include' }
      );
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || 'The documents could not be downloaded.');
      }

      const archive = await response.blob();
      if (!archive.size) throw new Error('The downloaded document archive is empty.');
      const downloadUrl = URL.createObjectURL(archive);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${getSafeDownloadStem(`${request.marketId || request.market}-${request.fullName}`)}-documents.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      toast.success('All application documents downloaded.');
    } catch (error) {
      console.error('Unable to download the account document archive.', error);
      toast.error(error.message || 'The documents could not be downloaded.');
    } finally {
      setDownloadingDocumentsId(null);
    }
  };

  const filteredRequests = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return allAccountRequests.filter((request) => {
      const matchesStatus = statusFilter === 'ALL' || request.status === statusFilter;
      const matchesMarket = marketFilter === 'ALL' || request.marketId === marketFilter;
      const searchableContent = [
        request.fullName,
        request.email,
        request.phone,
        request.market,
        request.accountType,
        request.occupation,
        request.userId,
        request.mt5LoginId,
        request.source,
        request.referralRemarks
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesStatus && matchesMarket && (!normalizedSearch || searchableContent.includes(normalizedSearch));
    }).sort((first, second) => new Date(second.requestedAt) - new Date(first.requestedAt));
  }, [allAccountRequests, marketFilter, searchTerm, statusFilter]);

  const openCreateModal = () => {
    setEditingRequest(null);
    setRequestForm(emptyRequestForm);
    setRequestModalOpen(true);
  };

  const openEditModal = (request) => {
    setEditingRequest(request);
    setRequestForm({
      marketId: request.marketId || 'forex',
      accountType: request.accountType || 'Forex trading account',
      fullName: request.fullName || '',
      email: request.email || '',
      phone: request.phone || '',
      occupation: request.occupation || '',
      message: request.message || '',
      referralRemarks: request.referralRemarks || '',
      status: request.status || 'PENDING',
      clientMessage: request.clientMessage || '',
      verificationVideoUrl: request.verificationVideoUrl || ''
    });
    setRequestModalOpen(true);
  };

  const handleMarketChange = (marketId) => {
    const market = marketOptions.find((option) => option.id === marketId) || marketOptions[0];
    setRequestForm((current) => ({
      ...current,
      marketId,
      accountType: market.accountTypes[0]
    }));
  };

  const handleRequestSave = async (event) => {
    event.preventDefault();
    const market = marketOptions.find((option) => option.id === requestForm.marketId);
    if (!market) {
      toast.error('Select a valid account market.');
      return;
    }

    const details = editingRequest?.marketId === market.id
      ? { ...editingRequest.details }
      : undefined;
    if (details?.applicant) {
      details.applicant = {
        ...details.applicant,
        'Full name': requestForm.fullName.trim(),
        Email: requestForm.email.trim(),
        Mobile: requestForm.phone.trim(),
        Occupation: requestForm.occupation.trim() || details.applicant.Occupation
      };
    }
    if (details?.contact) {
      details.contact = {
        ...details.contact,
        'Full name': requestForm.fullName.trim(),
        Email: requestForm.email.trim(),
        Phone: requestForm.phone.trim(),
        Request: requestForm.message.trim()
      };
    }

    const requestData = {
      market: market.name,
      marketId: market.id,
      accountType: requestForm.accountType,
      fullName: requestForm.fullName.trim(),
      email: requestForm.email.trim(),
      phone: requestForm.phone.trim(),
      occupation: requestForm.occupation.trim(),
      message: requestForm.message.trim(),
      referralRemarks: requestForm.referralRemarks.trim(),
      clientMessage: requestForm.clientMessage.trim(),
      verificationVideoUrl: requestForm.verificationVideoUrl.trim(),
      source: editingRequest?.source || 'Admin-created request',
      details
    };

    try {
      if (editingRequest) {
        if (editingRequest.isServerRecord) {
          const result = await accountApiRequest(`/api/accounts/${encodeURIComponent(editingRequest.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...requestData, status: requestForm.status })
          });
          setServerAccountRequests((current) => current.map((request) => (
            request.id === editingRequest.id
              ? { ...result.account, isServerRecord: true, requestedAt: result.account.createdAt }
              : request
          )));
        } else {
          updateAccountRequest(editingRequest.id, { ...requestData, status: requestForm.status });
        }
        toast.success('Account request updated.');
      } else {
        const result = await accountApiRequest('/api/accounts/admin-intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...requestData, status: requestForm.status })
        });
        setServerAccountRequests((current) => [{
          ...result.account,
          isServerRecord: true,
          requestedAt: result.account.createdAt || result.account.requestedAt
        }, ...current]);
        toast.success('Account request created.');
      }
      setRequestModalOpen(false);
      setEditingRequest(null);
    } catch (error) {
      console.error('Unable to save account request.', error);
      toast.error(error.message || 'Request could not be saved. Please try again.');
    }
  };

  const saveReviewUpdate = async (request) => {
    const draft = reviewDrafts[request.id] || {
      status: request.status || 'PENDING',
      clientMessage: request.clientMessage || '',
      verificationVideoUrl: request.verificationVideoUrl || ''
    };
    if (['VERIFICATION_CDC', 'VERIFICATION_NCCPL'].includes(draft.status) && !draft.verificationVideoUrl.trim()) {
      toast.error('Add the CDC/NCCPL verification video link before saving this status.');
      return;
    }

    try {
      if (request.isServerRecord) {
        const result = await accountApiRequest(`/api/accounts/${encodeURIComponent(request.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(draft)
        });
        setServerAccountRequests((current) => current.map((item) => (
          item.id === request.id
            ? { ...result.account, isServerRecord: true, requestedAt: result.account.createdAt }
            : item
        )));
      } else {
        updateAccountRequest(request.id, {
          status: draft.status,
          clientMessage: draft.clientMessage,
          verificationVideoUrl: draft.verificationVideoUrl
        });
      }
      toast.success('Application status and client update saved.');
    } catch (error) {
      console.error('Unable to save the application review update.', error);
      toast.error(error.message || 'The review update could not be saved.');
    }
  };

  const handleDeleteRequest = async () => {
    if (!deleteTarget) return;
    try {
      let wasAlreadyDeleted = false;
      if (deleteTarget.isServerRecord) {
        const result = await accountApiRequest(`/api/accounts/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
        wasAlreadyDeleted = Boolean(result.alreadyDeleted);
        setServerAccountRequests((current) => current.filter((request) => request.id !== deleteTarget.id));
      } else {
        deleteAccountRequest(deleteTarget.id);
      }
      toast.success(wasAlreadyDeleted
        ? 'This request was already deleted and has been removed from the list.'
        : 'Account request deleted.');
      setDeleteTarget(null);
    } catch (error) {
      console.error('Unable to delete account request.', error);
      toast.error(error.message || 'Request could not be deleted. Please try again.');
    }
  };

  const overview = [
    { label: 'Requests received', value: allAccountRequests.length, icon: ClipboardList, color: 'text-cyan-200 bg-cyan-300/10 border-cyan-300/15' },
    { label: 'Pending review', value: pendingCount, icon: Building2, color: 'text-amber-200 bg-amber-300/10 border-amber-300/15' },
    { label: 'In review', value: reviewingCount, icon: CheckCircle2, color: 'text-sky-200 bg-sky-300/10 border-sky-300/15' },
    { label: 'Connected sources', value: connectedSources, icon: ExternalLink, color: 'text-violet-200 bg-violet-300/10 border-violet-300/15' }
  ];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#070b09] text-white selection:bg-amber-300 selection:text-black">
      <AdminSidebar />

      <main className="relative z-10 min-h-screen space-y-6 px-4 pb-10 pt-20 sm:space-y-8 sm:px-6 lg:ml-72 lg:px-8 lg:pt-8">
        <div className="pointer-events-none absolute -right-20 top-8 h-72 w-72 rounded-full bg-cyan-400/[0.07] blur-[110px]" />

        <header className="relative overflow-hidden rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-[#101d20] via-[#10151a] to-[#12131a] p-5 shadow-2xl sm:p-8">
          <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full bg-cyan-300/[0.07] blur-3xl" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="min-w-0 space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/[0.08] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200 sm:text-xs">
                <ClipboardList className="h-4 w-4" />
                Client onboarding
              </span>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
                  Account Requests
                </h1>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-gray-300 sm:text-sm">
                  Review account applications, contact clients, and keep onboarding status up to date.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.07] px-4 py-3 text-xs font-semibold text-emerald-200">
                <ShieldCheck className="h-4 w-4" />
                Admin workspace
              </span>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 py-3 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-200"
              >
                <Plus className="h-4 w-4" />
                Add request
              </button>
            </div>
          </div>
        </header>

        <section aria-label="Account request overview" className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {overview.map(({ label, value, icon: Icon, color }) => (
            <article key={label} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-3 shadow-lg sm:gap-4 sm:p-5">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border sm:h-11 sm:w-11 ${color}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-white sm:text-2xl">{value}</p>
                <p className="text-[10px] leading-tight text-gray-400 sm:text-xs">{label}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-4 shadow-xl sm:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Applications</h2>
              <p className="mt-1 text-xs text-gray-400">
                {filteredRequests.length} of {allAccountRequests.length} request{allAccountRequests.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_160px_160px]">
              <label className="min-w-0 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                Search applications
                <span className="relative mt-1.5 block">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Client, email, phone, or account..."
                    aria-label="Search account requests"
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] py-2.5 pl-9 pr-3 text-xs font-normal normal-case tracking-normal text-white outline-none transition placeholder:text-gray-500 focus:border-cyan-300/40"
                  />
                </span>
              </label>
              <label className="min-w-0 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                Status
                <span className="relative mt-1.5 block">
                  <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Filter account requests by status"
                    className="w-full appearance-none rounded-xl border border-white/10 bg-[#080d0a] py-2.5 pl-9 pr-3 text-xs font-normal normal-case tracking-normal text-white outline-none transition focus:border-cyan-300/40"
                  >
                    <option value="ALL">All statuses</option>
                    {statusOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </span>
              </label>
              <label className="min-w-0 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                Market
                <span className="relative mt-1.5 block">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <select
                    value={marketFilter}
                    onChange={(event) => setMarketFilter(event.target.value)}
                    aria-label="Filter account requests by market"
                    className="w-full appearance-none rounded-xl border border-white/10 bg-[#080d0a] py-2.5 pl-9 pr-3 text-xs font-normal normal-case tracking-normal text-white outline-none transition focus:border-cyan-300/40"
                  >
                    <option value="ALL">All markets</option>
                    {marketOptions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
            <p className="text-xs leading-relaxed text-gray-300">
              PSX, PMEX, and Forex applications are stored in the database with the submitting user ID. Sample records remain separate from client submissions. Uploaded identity and banking documents are available only to authorized admins.
            </p>
          </div>
          {requestLoadError && (
            <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] px-4 py-3 text-xs text-rose-200">
              Could not load saved account requests: {requestLoadError}
            </p>
          )}

          {filteredRequests.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {filteredRequests.map((request) => {
                const currentStatus = statusOptions.find(({ value }) => value === request.status) || statusOptions[0];
                const informationFormatKey = request.id || request.email || request.fullName;
                const informationFormat = informationFormats[informationFormatKey] || 'txt';
                const reviewDraft = reviewDrafts[request.id] || {
                  status: request.status || 'PENDING',
                  clientMessage: request.clientMessage || '',
                  verificationVideoUrl: request.verificationVideoUrl || ''
                };
                const needsVerificationVideo = ['VERIFICATION_CDC', 'VERIFICATION_NCCPL'].includes(reviewDraft.status);
                const nomineeRelation = request.details?.nominee?.['Relationship with nominee']
                  || request.details?.nominee?.['Relationship with Nominee']
                  || request.formResponses?.nomineeRelation
                  || request.nomineeRelation;
                const screenshot = request.screenshotDataUrl
                  ? { url: request.screenshotDataUrl, originalName: request.screenshotFileName }
                  : request.documents?.find((document) => document.key === 'exnessScreenshot');
                return (
                  <article key={request.id} className="min-w-0 space-y-4 rounded-2xl border border-white/[0.08] bg-[#090f0b] p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/15 bg-cyan-300/[0.08] text-cyan-200">
                          <UserRound className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="break-words font-bold text-white">{request.fullName || 'Client name unavailable'}</h3>
                              {request.isDemo && (
                                <span className="rounded-full border border-violet-300/20 bg-violet-300/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-violet-200">
                                  Sample data
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-gray-400">{request.accountType || request.market}</p>
                        </div>
                      </div>
                      <span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${currentStatus.classes}`}>
                        {currentStatus.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs sm:grid-cols-2">
                      <p className="flex min-w-0 items-center gap-2 text-gray-300">
                        <Building2 className="h-4 w-4 shrink-0 text-cyan-200" />
                        <span className="min-w-0 truncate"><span className="text-gray-500">Market:</span> {request.market || 'Not specified'}</span>
                      </p>
                      <p className="flex min-w-0 items-center gap-2 text-gray-400">
                        <CalendarDays className="h-4 w-4 shrink-0 text-gray-500" />
                        <span><span className="text-gray-500">Submitted:</span> {formatSubmittedAt(request.requestedAt)}</span>
                      </p>
                      <a href={`mailto:${request.email}`} className="flex min-w-0 items-center gap-2 text-gray-300 transition hover:text-cyan-200">
                        <Mail className="h-4 w-4 shrink-0 text-cyan-200" />
                        <span className="min-w-0 truncate"><span className="text-gray-500">Email:</span> {request.email || 'Not provided'}</span>
                      </a>
                      <a href={`tel:${request.phone}`} className="flex min-w-0 items-center gap-2 text-gray-300 transition hover:text-cyan-200">
                        <Phone className="h-4 w-4 shrink-0 text-cyan-200" />
                        <span className="min-w-0 truncate"><span className="text-gray-500">Phone:</span> {request.phone || 'Not provided'}</span>
                      </a>
                      {request.occupation && (
                        <p className="text-gray-400 sm:col-span-2">
                          <span className="text-gray-500">Occupation:</span> {request.occupation}
                        </p>
                      )}
                      {request.referralRemarks && (
                        <p className="break-words text-cyan-100 sm:col-span-2">
                          <span className="text-gray-500">Referral remarks:</span> {request.referralRemarks}
                        </p>
                      )}
                      {typeof nomineeRelation === 'string' && nomineeRelation.trim() && (
                        <p className="text-gray-300 sm:col-span-2">
                          <span className="text-gray-500">Relationship with nominee:</span> {nomineeRelation}
                        </p>
                      )}
                      {request.userId && (
                        <p className="break-all text-gray-300 sm:col-span-2">
                          <span className="text-gray-500">Submitted by (User ID):</span> {request.userId}
                        </p>
                      )}
                      {(request.mt5LoginId || request.mt5Id) && (
                        <p className="text-gray-300 sm:col-span-2">
                          <span className="text-gray-500">MT5 Login ID:</span> {request.mt5LoginId || request.mt5Id}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
                        <label className="flex min-h-10 shrink-0 items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2 text-[10px] font-semibold text-gray-300 sm:justify-start">
                          <span>Format</span>
                          <select
                            value={informationFormat}
                            onChange={(event) => setInformationFormats((current) => ({
                              ...current,
                              [informationFormatKey]: event.target.value
                            }))}
                            aria-label={`Information download format for ${request.fullName || 'account request'}`}
                            className="min-h-7 rounded-md border border-white/10 bg-[#101713] px-2 text-xs font-bold text-white outline-none focus:border-cyan-300/40"
                          >
                            <option value="txt">TXT (.txt)</option>
                            <option value="pdf">PDF (.pdf)</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => downloadAllInformation(request, informationFormat)}
                          disabled={downloadingInformationId === informationFormatKey}
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.05] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-wait disabled:opacity-60"
                        >
                          <Download className="h-4 w-4" />
                          {downloadingInformationId === informationFormatKey
                            ? 'Preparing report...'
                            : `Download information (.${informationFormat})`}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadAllDocuments(request)}
                        disabled={!request.isServerRecord || !request.documents?.length || downloadingDocumentsId === request.id}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.05] px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Download className="h-4 w-4" />
                        {downloadingDocumentsId === request.id ? 'Preparing document bundle...' : `Download all documents${request.documents?.length ? ` (${request.documents.length})` : ''}`}
                      </button>
                    </div>

                    {screenshot?.url && (
                      <a
                        href={screenshot.downloadUrl || screenshot.url}
                        download={screenshot.downloadFilename || screenshot.originalName || 'Exness-Account-Screenshot'}
                        className="group block overflow-hidden rounded-xl border border-white/[0.08] bg-black/20"
                      >
                        <img
                          src={screenshot.url}
                          alt={`Forex account screenshot from ${request.fullName || 'client'}`}
                          className="max-h-64 w-full object-contain transition group-hover:opacity-90"
                        />
                        <span className="block border-t border-white/[0.06] px-3 py-2 text-[10px] text-gray-400">
                          {screenshot.label || 'Forex account screenshot'} · Click to download as {screenshot.downloadFilename || screenshot.originalName || 'Exness-Account-Screenshot'}
                        </span>
                      </a>
                    )}

                    {request.message && (
                      <p className="rounded-xl border border-white/[0.06] px-3 py-2.5 text-xs leading-relaxed text-gray-300">
                        {request.message}
                      </p>
                    )}

                    {request.details && (
                      <details className="group rounded-xl border border-cyan-300/10 bg-cyan-300/[0.03]">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-xs font-semibold text-cyan-100 marker:hidden">
                          <span>View full application details</span>
                          <span className="text-[10px] font-medium text-gray-500 group-open:hidden">
                            {request.details.documents?.length || 0} document entries
                          </span>
                          <span className="hidden text-[10px] font-medium text-gray-500 group-open:inline">Hide details</span>
                        </summary>
                        <div className="space-y-4 border-t border-white/[0.06] p-3 sm:p-4">
                          {request.marketId === 'psx' && (
                            <p className="flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[0.05] px-3 py-2.5 text-[10px] leading-relaxed text-amber-100">
                              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              Automated checks validate input formats and file types only; they cannot confirm document authenticity. Review every field and document manually before approval.
                            </p>
                          )}
                          {request.documents?.length > 0 && (
                            <section>
                              <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">Uploaded application documents</h4>
                              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {request.documents.map((document) => (
                                  <li key={`${document.key}-${document.originalName}`} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                    <a
                                      href={document.downloadUrl || document.url}
                                      download={document.downloadFilename || document.label || document.originalName}
                                      className="block min-w-0 break-words text-xs font-semibold text-cyan-100 transition hover:text-cyan-200"
                                    >
                                      {document.resourceType === 'image' && (
                                        <span className="mb-2 block overflow-hidden rounded-lg border border-white/[0.06] bg-black/30">
                                          <img
                                            src={document.url}
                                            alt={`${document.label || document.originalName || 'Uploaded document'} preview`}
                                            loading="lazy"
                                            className="max-h-48 w-full object-contain"
                                            onError={(event) => {
                                              event.currentTarget.hidden = true;
                                              event.currentTarget.nextElementSibling?.classList.remove('hidden');
                                            }}
                                          />
                                          <span className="hidden px-3 py-6 text-center text-[10px] font-medium text-gray-500">
                                            Image preview is unavailable. Use the download link below.
                                          </span>
                                        </span>
                                      )}
                                      <span className="flex min-w-0 items-start gap-2">
                                        <Download className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        <span>{document.label || document.originalName || 'Download document'}</span>
                                      </span>
                                    </a>
                                    <p className="mt-1 break-words text-[10px] text-gray-500">Download as {document.downloadFilename || document.originalName}</p>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          )}
                          {Object.entries(request.details)
                            .filter(([section]) => section !== 'documents')
                            .map(([section, fields]) => (
                              <section key={section}>
                                <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                  {section === 'applicant' ? 'Applicant details' : section === 'nominee' ? 'Nominee details' : 'Request details'}
                                </h4>
                                <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  {Object.entries(fields).map(([label, value]) => (
                                    <div key={label} className="min-w-0 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2">
                                      <dt className="text-[10px] text-gray-500">{label}</dt>
                                      <dd className="mt-0.5 break-words text-xs text-gray-200">{value || 'Not provided'}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </section>
                            ))}
                          {request.details.documents?.length > 0 && (
                            <section>
                              <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">Document checklist</h4>
                              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {request.details.documents.map((document) => (
                                  <li key={document.label} className="flex min-w-0 items-start justify-between gap-3 rounded-lg border border-white/[0.05] bg-black/20 px-3 py-2 text-xs">
                                    <span className="text-gray-300">{document.label}</span>
                                    <span className="shrink-0 text-right text-[10px] text-amber-200">{document.status}</span>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          )}
                          {request.isDemo && (
                            <p className="rounded-lg border border-violet-300/10 bg-violet-300/[0.04] px-3 py-2 text-[10px] leading-relaxed text-violet-100/80">
                              Sample values are for preview only. No actual identity, banking, nominee, or uploaded file data is included.
                            </p>
                          )}
                        </div>
                      </details>
                    )}

                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveReviewUpdate(request);
                      }}
                      className="space-y-3 border-t border-white/[0.06] pt-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <label className="min-w-0 flex-1 space-y-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                          Application status
                          <select
                            value={reviewDraft.status}
                            onChange={(event) => setReviewDrafts((current) => ({
                              ...current,
                              [request.id]: { ...reviewDraft, status: event.target.value }
                            }))}
                            aria-label={`Update status for ${request.fullName || 'account request'}`}
                            className="w-full rounded-lg border border-white/10 bg-[#101713] px-3 py-2.5 text-xs font-semibold normal-case tracking-normal text-white outline-none focus:border-cyan-300/40"
                          >
                            {statusOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        </label>
                        <button
                          type="submit"
                          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-cyan-300 px-4 py-2 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-200 sm:shrink-0"
                        >
                          Save client update
                        </button>
                      </div>
                      {needsVerificationVideo && (
                        <div className="rounded-xl border border-violet-300/15 bg-violet-300/[0.04] p-3">
                          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                            Client verification instructions
                          </p>
                          <label className="block space-y-1.5 text-[10px] font-semibold text-gray-400">
                            CDC / NCCPL verification video URL *
                            <input
                              required
                              type="url"
                              value={reviewDraft.verificationVideoUrl}
                              onChange={(event) => setReviewDrafts((current) => ({
                                ...current,
                                [request.id]: { ...reviewDraft, verificationVideoUrl: event.target.value }
                              }))}
                              placeholder="https://youtu.be/... or https://drive.google.com/..."
                              className="w-full rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal text-white outline-none placeholder:text-gray-600 focus:border-violet-300/40"
                            />
                          </label>
                          <p className="mt-1 text-[10px] text-gray-500">Use an HTTPS YouTube or Google Drive video link. The client sees an embedded player on the application tracker.</p>
                        </div>
                      )}
                      <label className="block space-y-1.5 text-[10px] font-semibold text-gray-400">
                        Custom message for the client <span className="font-normal text-gray-500">(optional, max 5,000 characters)</span>
                        <textarea
                          rows={3}
                          maxLength={5000}
                          value={reviewDraft.clientMessage}
                          onChange={(event) => setReviewDrafts((current) => ({
                            ...current,
                            [request.id]: { ...reviewDraft, clientMessage: event.target.value }
                          }))}
                          placeholder="Write the next steps or a personalized update for this client."
                          className="w-full resize-y rounded-lg border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs font-normal text-white outline-none placeholder:text-gray-600 focus:border-cyan-300/40"
                        />
                      </label>
                      <p className="text-[10px] text-gray-500">Source: {request.source || 'Account opening'}</p>
                      <div className="flex gap-2 sm:justify-end">
                        <button
                          type="button"
                          onClick={() => openEditModal(request)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.06] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15 sm:flex-none"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(request)}
                          aria-label={`Delete ${request.fullName || 'account request'}`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-300/15 bg-rose-300/[0.05] px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-300/15 sm:flex-none"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </form>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl flex-col items-center py-8 text-center sm:py-10">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.08] text-cyan-200">
                <ClipboardList className="h-7 w-7" />
              </span>
              <h3 className="mt-5 text-lg font-bold text-white">
                {allAccountRequests.length ? 'No matching requests' : 'No account requests yet'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-400">
                {allAccountRequests.length
                  ? 'Try changing your search or status filter.'
                  : 'New Forex, PMEX, and PSX applications will appear here after submission.'}
              </p>
              {!allAccountRequests.length && (
                <Link
                  to="/account-opening"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-gray-200 transition hover:border-cyan-300/25 hover:bg-cyan-300/[0.07] hover:text-cyan-100"
                >
                  View client account-opening page
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}
        </section>
      </main>

      {requestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleRequestSave}
            className="my-auto max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl border border-cyan-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                  {editingRequest ? 'Manage application' : 'Manual intake'}
                </span>
                <h2 className="mt-1 text-xl font-black text-white sm:text-2xl">
                  {editingRequest ? 'Edit account request' : 'Create account request'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  Add or update client contact and account details. Do not enter CNIC, bank, or document data.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                aria-label="Close request form"
                className="rounded-xl border border-white/10 p-2 text-gray-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-gray-300">
                Market
                <select
                  required
                  value={requestForm.marketId}
                  onChange={(event) => handleMarketChange(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                >
                  {marketOptions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300">
                Account type
                <select
                  required
                  value={requestForm.accountType}
                  onChange={(event) => setRequestForm({ ...requestForm, accountType: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                >
                  {(marketOptions.find(({ id }) => id === requestForm.marketId)?.accountTypes || []).map((accountType) => (
                    <option key={accountType} value={accountType}>{accountType}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                Client full name
                <input
                  required
                  autoComplete="name"
                  value={requestForm.fullName}
                  onChange={(event) => setRequestForm({ ...requestForm, fullName: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300">
                Email address
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={requestForm.email}
                  onChange={(event) => setRequestForm({ ...requestForm, email: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300">
                Phone number
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  value={requestForm.phone}
                  onChange={(event) => setRequestForm({ ...requestForm, phone: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
              {requestForm.marketId === 'psx' && (
                <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                  Occupation
                  <select
                    value={requestForm.occupation}
                    onChange={(event) => setRequestForm({ ...requestForm, occupation: event.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                  >
                    <option value="">Not specified</option>
                    <option value="Student / Household">Student / Household</option>
                    <option value="Employee / Salaried">Employee / Salaried</option>
                    <option value="Business / Owner">Business / Owner</option>
                  </select>
                </label>
              )}
              <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                Client request / notes <span className="font-normal text-gray-500">(optional)</span>
                <textarea
                  rows="3"
                  value={requestForm.message}
                  onChange={(event) => setRequestForm({ ...requestForm, message: event.target.value })}
                  className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                Referral remarks <span className="font-normal text-gray-500">(optional)</span>
                <input
                  type="text"
                  maxLength={250}
                  value={requestForm.referralRemarks}
                  onChange={(event) => setRequestForm({ ...requestForm, referralRemarks: event.target.value })}
                  placeholder="Dealer code C/O name, commission ID"
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                Review status
                <select
                  value={requestForm.status}
                  onChange={(event) => setRequestForm({ ...requestForm, status: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40 sm:max-w-xs"
                >
                  {statusOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {['VERIFICATION_CDC', 'VERIFICATION_NCCPL'].includes(requestForm.status) && (
                <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                  CDC / NCCPL verification video URL *
                  <input
                    required
                    type="url"
                    value={requestForm.verificationVideoUrl}
                    onChange={(event) => setRequestForm({ ...requestForm, verificationVideoUrl: event.target.value })}
                    placeholder="https://youtu.be/... or https://drive.google.com/..."
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                  />
                </label>
              )}
              <label className="space-y-1.5 text-xs font-semibold text-gray-300 sm:col-span-2">
                Custom message for the client <span className="font-normal text-gray-500">(optional)</span>
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={requestForm.clientMessage}
                  onChange={(event) => setRequestForm({ ...requestForm, clientMessage: event.target.value })}
                  placeholder="Share application instructions or a personalized update."
                  className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-gray-300 transition hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-200"
              >
                {editingRequest ? <Edit3 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {editingRequest ? 'Save changes' : 'Create request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-rose-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/15 bg-rose-300/[0.08] text-rose-200">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-bold text-white">Delete account request?</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  {deleteTarget.isServerRecord
                    ? `This permanently deletes ${deleteTarget.fullName || 'this client'}'s request and its uploaded documents from the database.`
                    : `This permanently removes ${deleteTarget.fullName || 'this client'}'s request from this browser session.`}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 transition hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteRequest}
                className="rounded-xl bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-[#190708] transition hover:bg-rose-300"
              >
                Delete request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAccountRequests;
