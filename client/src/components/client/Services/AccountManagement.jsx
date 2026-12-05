import { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Download,
  Upload,
  Globe2,
  Building2,
  CheckSquare,
  Square,
  ArrowRight,
  Copy,
  Printer,
  FileCheck,
  X,
  PhoneCall,
  TrendingUp,
  Pencil,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

import { useAppContext } from '../../../context/AppContext.jsx';
import { API_BASE_URL } from '../../../config/api.js';
import { inspectAccountManagementAgreement } from '../../../utils/accountManagementSignature.js';

const createFormNumber = (marketId) => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Array.from(window.crypto.getRandomValues(new Uint8Array(8)))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `AM-${marketId.toUpperCase()}-${date}-${randomPart}`;
};

const trackedStatusLabels = {
  PENDING: 'Request received',
  REVIEWING: 'Under review',
  CREDENTIALS_REQUIRED: 'Action required: submit read-only MT5 credentials',
  CREDENTIALS_SUBMITTED: 'Read-only credentials received',
  APPROVED: 'Approved',
  REJECTED: 'Rejected'
};
const clientEditableStatuses = new Set([
  'PENDING',
  'REVIEWING',
  'CREDENTIALS_REQUIRED',
  'CREDENTIALS_SUBMITTED'
]);

const AccountManagement = () => {
  const {
    siteContent,
    accountManagementPdf,
    accountManagementPdfLoaded,
    accountManagementPdfError
  } = useAppContext();
  const data = siteContent.accountManagementPage;
  const copy = data?.pageCopy || {};
  const [selectedMarketId, setSelectedMarketId] = useState('forex');

  // Workflow Steps: terms -> agreement form -> success
  const [currentStep, setCurrentStep] = useState('terms');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Form & Upload States
  const [clientInfo, setClientInfo] = useState({
    fullName: '',
    email: '',
    phone: '',
    accountNumber: ''
  });
  const [signedFormFile, setSignedFormFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isScanningSignature, setIsScanningSignature] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [generatedAgreement, setGeneratedAgreement] = useState(null);
  const [signatureCheckMessage, setSignatureCheckMessage] = useState('');
  const [submittedRequestStatus, setSubmittedRequestStatus] = useState('');
  const [submittedTrackingCode, setSubmittedTrackingCode] = useState('');
  const [trackingEmailSent, setTrackingEmailSent] = useState(true);
  const [trackingCodeCopied, setTrackingCodeCopied] = useState(false);
  const [trackEmail, setTrackEmail] = useState('');
  const [trackCode, setTrackCode] = useState('');
  const [trackedApplication, setTrackedApplication] = useState(null);
  const [trackingError, setTrackingError] = useState('');
  const [trackingNotice, setTrackingNotice] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [isEditingTrackedApplication, setIsEditingTrackedApplication] = useState(false);
  const [editingFormNumber, setEditingFormNumber] = useState('');
  const [isDeletingTrackedApplication, setIsDeletingTrackedApplication] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [credentialInput, setCredentialInput] = useState({ mt5LoginId: '', investorPassword: '' });
  const [isSubmittingCredentials, setIsSubmittingCredentials] = useState(false);
  const [trackingReturnStep, setTrackingReturnStep] = useState('terms');
  const [submissionError, setSubmissionError] = useState('');
  const clientFormRef = useRef(null);
  const signedFileInputRef = useRef(null);
  const signatureScanIdRef = useRef(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (!data?.markets?.length) return null;

  const currentMarket = data.markets.find((m) => m.id === selectedMarketId) || data.markets[0];

  const handleAcceptTerms = () => {
    if (!termsAccepted) return;
    setCurrentStep('download_fill');
    window.scrollTo({ top: 350, behavior: 'smooth' });
  };

  const handleFileChange = async (e) => {
    const fileInput = e.currentTarget;
    const file = fileInput.files?.[0];
    if (!file) return;
    const scanId = signatureScanIdRef.current + 1;
    signatureScanIdRef.current = scanId;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!file.type.startsWith('image/') && !isPdf) {
      setSubmissionError('Please choose a PDF or image of the signed agreement.');
      setSignedFormFile(null);
      setSignatureCheckMessage('');
      setIsScanningSignature(false);
      fileInput.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSubmissionError('The signed agreement must be 10 MB or smaller.');
      setSignedFormFile(null);
      setSignatureCheckMessage('');
      setIsScanningSignature(false);
      fileInput.value = '';
      return;
    }

    setSignedFormFile(null);
    setSignatureCheckMessage('');
    setSubmissionError('');
    setIsScanningSignature(true);
    try {
      const inspection = await inspectAccountManagementAgreement(file, generatedAgreement.formNumber);
      if (scanId !== signatureScanIdRef.current) return;
      if (!inspection.formNumberMatches) {
        setSubmissionError(inspection.scannedFormNumber
          ? 'This is an older or different agreement. Please download the latest form and upload its signed copy.'
          : "We couldn't read the verification QR code. Upload a clear scan of the signed page with the QR code visible.");
        fileInput.value = '';
        return;
      }
      if (!inspection.signatureFound) {
        setSubmissionError("We couldn't detect a handwritten signature in the agreement's signature box. Please sign inside the marked box and upload a clear, full-page scan.");
        fileInput.value = '';
        return;
      }
      setSignedFormFile(file);
      setSignatureCheckMessage('The verification QR and signature were detected. Please review the file before submitting.');
    } catch (error) {
      if (scanId !== signatureScanIdRef.current) return;
      console.error('Unable to inspect the uploaded account management agreement.', error);
      setSubmissionError(error.message.startsWith('Please upload')
        ? error.message
        : 'We could not scan this file. Please upload a clear, full-page PDF or image of the agreement.');
      fileInput.value = '';
    } finally {
      if (scanId === signatureScanIdRef.current) setIsScanningSignature(false);
    }
  };

  const updateClientInfo = (field, value) => {
    signatureScanIdRef.current += 1;
    setIsScanningSignature(false);
    setClientInfo((current) => ({ ...current, [field]: value }));
    setGeneratedAgreement(null);
    setSignedFormFile(null);
    setSignatureCheckMessage('');
    if (signedFileInputRef.current) signedFileInputRef.current.value = '';
    setSubmissionError('');
  };

  const startEditingTrackedApplication = () => {
    if (!trackedApplication || !clientEditableStatuses.has(trackedApplication.status)) return;
    const formNumber = trackedApplication.formNumber || createFormNumber(trackedApplication.marketId);
    setEditingFormNumber(formNumber);
    setClientInfo({
      fullName: trackedApplication.fullName || '',
      email: trackedApplication.email || trackEmail,
      phone: trackedApplication.phone || '',
      accountNumber: trackedApplication.accountNumber || ''
    });
    setSelectedMarketId(trackedApplication.marketId);
    setTermsAccepted(true);
    setGeneratedAgreement(null);
    setSignedFormFile(null);
    setSignatureCheckMessage('');
    setSubmissionError('');
    setTrackingError('');
    setIsEditingTrackedApplication(true);
    setShowDeleteConfirmation(false);
    setTrackingReturnStep('track');
    setCurrentStep('download_fill');
    window.scrollTo({ top: 350, behavior: 'smooth' });
  };

  const handleDeleteTrackedApplication = async () => {
    if (!trackedApplication) return;
    setIsDeletingTrackedApplication(true);
    setTrackingError('');
    setTrackingNotice('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/account-management/track`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trackEmail.trim(), trackingCode: trackCode.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Your request could not be deleted.');
      }
      setTrackedApplication(null);
      setShowDeleteConfirmation(false);
      setTrackingReturnStep('terms');
      setTrackingNotice(result.message || 'Your request was deleted.');
    } catch (error) {
      console.error('Unable to delete tracked account management request.', error);
      setTrackingError(error.message || 'Your request could not be deleted.');
    } finally {
      setIsDeletingTrackedApplication(false);
    }
  };

  const handleTrackApplication = async (event) => {
    event.preventDefault();
    setIsTracking(true);
    setTrackingError('');
    setTrackingNotice('');
    setShowDeleteConfirmation(false);
    setTrackedApplication(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/account-management/track`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trackEmail.trim(), trackingCode: trackCode.trim() })
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error('The tracking service returned an unreadable response. Please try again later.');
      }
      if (!response.ok || !result?.success || !result.request) {
        throw new Error(result?.message || 'We could not find this application.');
      }
      setTrackedApplication(result.request);
      setCredentialInput({ mt5LoginId: '', investorPassword: '' });
    } catch (error) {
      console.error('Unable to track account management application.', error);
      setTrackingError(error instanceof TypeError && error.message === 'Failed to fetch'
        ? 'We could not reach the tracking service. Please check your connection and try again.'
        : error.message || 'We could not load this application.');
    } finally {
      setIsTracking(false);
    }
  };

  const handleSubmitCredentials = async (event) => {
    event.preventDefault();
    if (trackedApplication?.status !== 'CREDENTIALS_REQUIRED') return;
    setIsSubmittingCredentials(true);
    setTrackingError('');
    setTrackingNotice('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/account-management/track/credentials`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trackEmail.trim(),
          trackingCode: trackCode.trim(),
          mt5LoginId: credentialInput.mt5LoginId.trim(),
          investorPassword: credentialInput.investorPassword
        })
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error('The credential service returned an unreadable response. Please try again later.');
      }
      if (!response.ok || !result?.success || !result.request) {
        throw new Error(result?.message || 'Read-only credentials could not be submitted.');
      }
      setTrackedApplication(result.request);
      setCredentialInput({ mt5LoginId: '', investorPassword: '' });
    } catch (error) {
      console.error('Unable to submit MT5 read-only credentials.', error);
      setTrackingError(error instanceof TypeError && error.message === 'Failed to fetch'
        ? 'We could not reach the credential service. Please check your connection and try again.'
        : error.message || 'Read-only credentials could not be submitted.');
    } finally {
      setIsSubmittingCredentials(false);
    }
  };

  const handleCopyTrackingCode = async () => {
    try {
      await navigator.clipboard.writeText(submittedTrackingCode);
      setTrackingCodeCopied(true);
    } catch (error) {
      console.error('Unable to copy the account management tracking code.', error);
      setTrackingError('Could not copy the tracking code. Please select and copy it manually.');
    }
  };

  const handleGenerateAgreement = async () => {
    if (!clientFormRef.current?.reportValidity()) return;

    signatureScanIdRef.current += 1;
    setIsScanningSignature(false);
    setSignedFormFile(null);
    setSignatureCheckMessage('');
    if (signedFileInputRef.current) signedFileInputRef.current.value = '';
    setIsGeneratingPdf(true);
    setSubmissionError('');
    try {
      const formNumber = isEditingTrackedApplication
        ? editingFormNumber || trackedApplication?.formNumber || createFormNumber(currentMarket.id)
        : createFormNumber(currentMarket.id);
      const [{ jsPDF }, qrcodeModule] = await Promise.all([
        import('jspdf'),
        import('qrcode')
      ]);
      const qrCodeDataUrl = await qrcodeModule.default.toDataURL(formNumber, {
        errorCorrectionLevel: 'H',
        margin: 1,
        width: 256
      });
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margin = 18;
      const contentWidth = 174;
      const navy = [13, 30, 48];
      const green = [105, 181, 54];
      const pale = [244, 247, 242];
      const gray = [87, 98, 108];
      const pageWidth = 210;
      const generatedDate = new Date().toLocaleDateString();
      let y = 0;

      const drawHeader = (title, subtitle) => {
        pdf.setFillColor(...navy);
        pdf.rect(0, 0, pageWidth, 43, 'F');
        pdf.setFillColor(...green);
        pdf.rect(0, 43, pageWidth, 1.5, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(20);
        pdf.text('INVESTRADE', margin, 16);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(208, 221, 231);
        pdf.text('ACCOUNT MANAGEMENT SERVICES', margin, 23);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.text(title, margin, 34);
        if (subtitle) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          pdf.setTextColor(208, 221, 231);
          pdf.text(subtitle, pageWidth - margin, 34, { align: 'right' });
        }
        pdf.setTextColor(25, 35, 44);
      };

      const drawFooter = () => {
        const pageNumber = pdf.getCurrentPageInfo().pageNumber;
        const pageCount = pdf.getNumberOfPages();
        pdf.setDrawColor(220, 226, 230);
        pdf.line(margin, 281, pageWidth - margin, 281);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.setTextColor(...gray);
        pdf.text('INVESTRADE  |  ACCOUNT MANAGEMENT AGREEMENT', margin, 287);
        pdf.text(`PAGE ${pageNumber} OF ${pageCount}`, pageWidth - margin, 287, { align: 'right' });
      };

      const drawSectionTitle = (title, top) => {
        pdf.setFillColor(...green);
        pdf.roundedRect(margin, top - 4, 1.5, 7, 0.6, 0.6, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.setTextColor(...navy);
        pdf.text(title.toUpperCase(), margin + 5, top + 1);
        pdf.setTextColor(25, 35, 44);
      };

      drawHeader(`${currentMarket.shortName} ACCOUNT MANAGEMENT`, 'PERSONALIZED CLIENT AGREEMENT');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(...gray);
      pdf.text(`Agreement date: ${generatedDate}`, pageWidth - margin, 53, { align: 'right' });
      pdf.setTextColor(25, 35, 44);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(
        pdf.splitTextToSize(
          `This agreement records the account details, management mandate, and terms agreed between the client and Investrade for ${currentMarket.name}.`,
          contentWidth
        ),
        margin,
        53
      );

      drawSectionTitle('Client information', 68);
      const clientFields = [
        ['CLIENT NAME', clientInfo.fullName],
        ['EMAIL ADDRESS', clientInfo.email],
        ['PHONE NUMBER', clientInfo.phone],
        [currentMarket.id === 'forex' ? 'MT5 ACCOUNT ID' : 'BROKER / CDC ACCOUNT ID', clientInfo.accountNumber]
      ];
      clientFields.forEach(([label, value], index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const x = margin + column * 88;
        const boxY = 74 + row * 22;
        pdf.setFillColor(...pale);
        pdf.setDrawColor(225, 231, 226);
        pdf.roundedRect(x, boxY, 84, 18, 2, 2, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.5);
        pdf.setTextColor(...gray);
        pdf.text(label, x + 3, boxY + 5);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(...navy);
        pdf.text(pdf.splitTextToSize(String(value || ''), 77).slice(0, 2), x + 3, boxY + 11);
      });

      drawSectionTitle('Account mandate', 123);
      const mandateFields = [
        ['MINIMUM EQUITY', currentMarket.minEquity],
        ['TARGET RETURN', currentMarket.targetReturn],
        ['PROFIT SHARING', currentMarket.profitSharing]
      ];
      mandateFields.forEach(([label, value], index) => {
        const x = margin + index * 59;
        pdf.setFillColor(...navy);
        pdf.roundedRect(x, 129, 55, 24, 2, 2, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6);
        pdf.setTextColor(178, 205, 220);
        pdf.text(label, x + 3, 135);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(pdf.splitTextToSize(String(value || ''), 49).slice(0, 2), x + 3, 142);
      });

      drawSectionTitle('Management terms & conditions', 163);
      y = 171;
      currentMarket.terms.forEach((term, index) => {
        const clause = String(term || '').replace(/^\s*\d+[.)]\s*/, '');
        const lines = pdf.splitTextToSize(clause, contentWidth - 13);
        const blockHeight = Math.max(9, lines.length * 4.1 + 3);
        if (y + blockHeight > 274) {
          pdf.addPage();
          drawHeader('AGREEMENT TERMS', 'CONTINUED');
          y = 56;
        }
        pdf.setFillColor(...green);
        pdf.circle(margin + 3, y - 1, 2.5, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7);
        pdf.setTextColor(255, 255, 255);
        pdf.text(String(index + 1), margin + 3, y + 1, { align: 'center' });
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(...navy);
        pdf.text(lines, margin + 9, y);
        y += blockHeight;
      });

      pdf.addPage();
      drawHeader('CLIENT ACKNOWLEDGMENT & SIGNATURE', 'FINAL PAGE');
      pdf.addImage(qrCodeDataUrl, 'PNG', pageWidth - margin - 31, 8, 29, 29);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6);
      pdf.setTextColor(255, 255, 255);
      pdf.text('SCAN TO VERIFY', pageWidth - margin - 16.5, 40, { align: 'center' });
      pdf.setTextColor(...navy);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(
        pdf.splitTextToSize(
          'I confirm that I have read and understood the account management terms on the preceding page(s), and authorize Investrade to manage the account identified in this agreement in accordance with those terms.',
          130
        ),
        margin,
        55
      );
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.text('CLIENT SIGNATURE', margin, 68);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(...gray);
      pdf.text('Sign within the box below. Please keep the verification QR visible.', margin, 73);
      pdf.setDrawColor(...green);
      pdf.setLineWidth(0.5);
      pdf.roundedRect(margin, 78, contentWidth, 45, 2, 2, 'S');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(...gray);
      pdf.text('CLIENT SIGNATURE', margin + 4, 118);
      pdf.setDrawColor(190, 199, 205);
      pdf.line(margin + 40, 118, pageWidth - margin - 4, 118);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7);
      pdf.setTextColor(...navy);
      pdf.text('DATE', margin, 143);
      pdf.setDrawColor(190, 199, 205);
      pdf.line(margin + 15, 143, margin + 75, 143);
      pdf.text('INVESTRADE REPRESENTATIVE', margin + 91, 143);
      pdf.line(margin + 139, 143, pageWidth - margin, 143);

      pdf.setFillColor(248, 249, 246);
      pdf.setDrawColor(225, 231, 226);
      pdf.roundedRect(margin, 164, contentWidth, 35, 2, 2, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...navy);
      pdf.text('IMPORTANT RISK DISCLOSURE', margin + 5, 173);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(...gray);
      pdf.text(
        pdf.splitTextToSize(
          'Trading and investment activities involve risk. Returns are not guaranteed, and the value of investments may go down as well as up. Past performance or target returns are not a guarantee of future results.',
          contentWidth - 10
        ),
        margin + 5,
        181
      );

      for (let page = 1; page <= pdf.getNumberOfPages(); page += 1) {
        pdf.setPage(page);
        drawFooter();
      }

      const blob = pdf.output('blob');
      const filename = `account-management-${clientInfo.fullName.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'agreement'}.pdf`;
      setGeneratedAgreement({ blob, filename, formNumber });
      setSignedFormFile(null);

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Unable to generate the account management agreement PDF.', error);
      setSubmissionError('Could not generate the agreement PDF. Please try again.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!generatedAgreement || !signedFormFile) return;
    setIsUploading(true);
    setSubmissionError('');
    try {
      const formData = new FormData();
      formData.append('fullName', clientInfo.fullName.trim());
      formData.append('email', clientInfo.email.trim());
      formData.append('phone', clientInfo.phone.trim());
      formData.append('accountNumber', clientInfo.accountNumber.trim());
      formData.append('formNumber', generatedAgreement.formNumber);
      formData.append('termsAccepted', 'true');
      formData.append('signedFormFile', signedFormFile);

      if (isEditingTrackedApplication) {
        formData.append('trackingEmail', trackEmail.trim());
        formData.append('trackingCode', trackCode.trim());
      }

      const response = await fetch(
        isEditingTrackedApplication
          ? `${API_BASE_URL}/api/account-management/track`
          : `${API_BASE_URL}/api/account-management/${encodeURIComponent(currentMarket.id)}`,
        {
          method: isEditingTrackedApplication ? 'PATCH' : 'POST',
          credentials: 'include',
          body: formData
        }
      );
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error('The server returned an unreadable response. Please contact support before trying again.');
      }
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'The account management request could not be submitted.');
      }
      if (!result?.request?.status) {
        throw new Error(isEditingTrackedApplication
          ? 'Your update may have been saved, but its confirmation could not be loaded. Track the request again before retrying.'
          : 'The request may have been received, but its tracking details could not be confirmed. Please contact support before submitting again.');
      }

      if (isEditingTrackedApplication) {
        if (!result.request.email) {
          throw new Error('Your update may have been saved, but its confirmation could not be loaded. Track the request again before retrying.');
        }
        setTrackedApplication(result.request);
        setTrackEmail(result.request.email);
        setCredentialInput({ mt5LoginId: '', investorPassword: '' });
        setTrackingNotice('Request updated. It has returned to pending review, and previously submitted credentials were cleared.');
        setIsEditingTrackedApplication(false);
        setShowDeleteConfirmation(false);
        setTrackingReturnStep('terms');
        setCurrentStep('track');
        setSubmissionError('');
        window.scrollTo({ top: 300, behavior: 'smooth' });
        return;
      }

      if (!result.trackingCode || typeof result.trackingEmailSent !== 'boolean') {
        throw new Error('The request may have been received, but its tracking details could not be confirmed. Please contact support before submitting again.');
      }

      setSubmittedRequestStatus(result.request.status);
      setSubmittedTrackingCode(result.trackingCode);
      setTrackingEmailSent(result.trackingEmailSent);
      setTrackEmail(clientInfo.email.trim());
      setTrackCode(result.trackingCode);
      setTrackingCodeCopied(false);
      setCurrentStep('success');
      window.scrollTo({ top: 300, behavior: 'smooth' });
    } catch (error) {
      console.error('Unable to submit the account management request.', error);
      setSubmissionError(error instanceof TypeError && error.message === 'Failed to fetch'
        ? "We couldn't confirm your submission. Check your connection; if the issue continues, contact support before submitting again."
        : error.message || 'Could not submit the request. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadForm = () => {
    if (!accountManagementPdf?.file) return;

    const url = URL.createObjectURL(accountManagementPdf.file);
    const a = document.createElement('a');
    a.href = url;
    a.download = accountManagementPdf.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadGeneratedAgreement = () => {
    if (!generatedAgreement) return;
    const url = URL.createObjectURL(generatedAgreement.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = generatedAgreement.filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-5xl mx-auto relative z-10 space-y-12">
          
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight">
              {copy.brandPrefix} <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(163,230,53,0.5)]">{data.heading || 'Account Management'}</span>
            </h1>

            <p className="text-gray-400 text-sm sm:text-base leading-relaxed">
              {data.subheading}
            </p>
          </div>

          {/* ---------------- 2. MARKET SELECTOR TABS (FOREX vs PSX) ---------------- */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto">
            {data.markets.map((market) => {
              const isSelected = currentMarket.id === market.id;
              const Icon = market.id === 'forex' ? Globe2 : Building2;

              return (
                <button
                  key={market.id}
                  disabled={isEditingTrackedApplication || isScanningSignature || isGeneratingPdf || isUploading}
                  onClick={() => {
                    signatureScanIdRef.current += 1;
                    setIsScanningSignature(false);
                    setSelectedMarketId(market.id);
                    setCurrentStep('terms');
                    setTermsAccepted(false);
                    setSignedFormFile(null);
                    setGeneratedAgreement(null);
                    setSignatureCheckMessage('');
                    setSubmittedRequestStatus('');
                    setClientInfo((current) => ({ ...current, accountNumber: '' }));
                    if (signedFileInputRef.current) signedFileInputRef.current.value = '';
                    setSubmissionError('');
                  }}
                  className={`p-5 rounded-2xl border transition-all duration-300 flex items-center justify-between group cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#a3e635]/20 via-[#0a2008] to-[#040e04] border-[#a3e635] shadow-[0_0_30px_rgba(163,230,53,0.35)] scale-[1.02]'
                      : 'bg-[#040e04]/80 border-[#a3e635]/20 hover:border-[#a3e635]/50 hover:bg-[#081806]'
                  }`}
                >
                  <div className="flex items-center gap-3 text-left">
                    <div
                      className={`p-3 rounded-xl border ${
                        isSelected
                          ? 'bg-[#a3e635] text-black border-[#a3e635]'
                          : 'bg-[#a3e635]/10 text-[#a3e635] border-[#a3e635]/20'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider">
                        {market.shortName || market.name} {copy.marketManagementSuffix}
                      </h3>
                      <p className="text-[11px] text-gray-400 font-medium">{market.badge}</p>
                      {market.description && <p className="mt-1 text-left text-[10px] leading-relaxed text-gray-500">{market.description}</p>}
                    </div>
                  </div>

                  <div
                    className={`w-3.5 h-3.5 rounded-full border ${
                      isSelected
                        ? 'bg-[#a3e635] border-[#a3e635] shadow-[0_0_10px_#a3e635]'
                        : 'border-gray-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex justify-center -mt-7">
            <button
              type="button"
              onClick={() => {
                if (currentStep === 'track') {
                  setCurrentStep(trackingReturnStep);
                } else {
                  setTrackingReturnStep(currentStep);
                  setTrackingError('');
                  setCurrentStep('track');
                }
              }}
              className="text-xs font-bold text-lime-200 underline underline-offset-4 transition hover:text-white"
            >
              {currentStep === 'track' ? 'Back to application' : 'Track an existing application'}
            </button>
          </div>

          {currentStep === 'track' && (
            <section className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-[#a3e635]/30 bg-[#040e04]/90 p-6 shadow-2xl backdrop-blur-xl sm:p-10">
              <div>
                <span className="rounded-full border border-[#a3e635]/30 bg-[#a3e635]/10 px-3 py-1 text-[10px] font-extrabold uppercase text-[#a3e635]">
                  Application tracking
                </span>
                <h2 className="mt-3 text-2xl font-black text-white">Check your request status</h2>
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Enter the email address used for your request and the tracking code sent after submission.
                </p>
              </div>

              <form onSubmit={handleTrackApplication} className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-bold text-gray-300">
                  Email address
                  <input
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    value={trackEmail}
                    onChange={(event) => {
                      setTrackEmail(event.target.value);
                      setTrackedApplication(null);
                      setTrackingError('');
                      setTrackingNotice('');
                    }}
                    className="mt-1 w-full rounded-xl border border-[#a3e635]/30 bg-[#081806] px-4 py-3 text-xs text-white outline-none focus:border-[#a3e635]"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold text-gray-300">
                  Application tracking code
                  <input
                    type="text"
                    required
                    minLength={48}
                    maxLength={48}
                    autoComplete="off"
                    value={trackCode}
                    onChange={(event) => {
                      setTrackCode(event.target.value.toUpperCase());
                      setTrackedApplication(null);
                      setTrackingError('');
                      setTrackingNotice('');
                    }}
                    className="mt-1 w-full rounded-xl border border-[#a3e635]/30 bg-[#081806] px-4 py-3 font-mono text-xs uppercase text-white outline-none focus:border-[#a3e635]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isTracking || !trackEmail.trim() || trackCode.trim().length !== 48}
                  className="rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-black hover:bg-[#84cc16] disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
                >
                  {isTracking ? 'Checking status...' : 'Track application'}
                </button>
              </form>

              {trackingNotice && (
                <p role="status" className="rounded-xl border border-lime-300/20 bg-lime-300/[0.06] p-3 text-xs text-lime-100">
                  {trackingNotice}
                </p>
              )}
              {trackingError && <p role="alert" className="text-xs text-rose-300">{trackingError}</p>}

              {trackedApplication && (
                <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#081806] p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Market</p>
                      <p className="mt-1 text-sm font-bold text-white">{trackedApplication.market}</p>
                    </div>
                    <span className="w-fit rounded-full border border-[#a3e635]/25 bg-[#a3e635]/10 px-3 py-1.5 text-[10px] font-bold text-[#a3e635]">
                      {trackedStatusLabels[trackedApplication.status] || trackedApplication.status}
                    </span>
                  </div>

                  {trackedApplication.reviewNote && (
                    <div className="rounded-xl border border-sky-300/20 bg-sky-300/[0.06] p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-sky-200">Message from Investrade</p>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-gray-200">{trackedApplication.reviewNote}</p>
                    </div>
                  )}

                  {trackedApplication.status === 'CREDENTIALS_REQUIRED' && (
                    <form onSubmit={handleSubmitCredentials} className="space-y-4 border-t border-white/[0.08] pt-4">
                      <div>
                        <h3 className="text-sm font-bold text-white">Submit read-only MT5 credentials</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                          Provide your MT5 account ID and Investor password only. This password is read-only and cannot place trades. It is encrypted before storage.
                        </p>
                      </div>
                      <label className="block space-y-1 text-xs font-bold text-gray-300">
                        MT5 account ID
                        <input
                          type="text"
                          required
                          maxLength={64}
                          autoComplete="off"
                          value={credentialInput.mt5LoginId}
                          onChange={(event) => setCredentialInput((current) => ({ ...current, mt5LoginId: event.target.value }))}
                          className="mt-1 w-full rounded-xl border border-[#a3e635]/30 bg-[#020802] px-4 py-3 text-xs text-white outline-none focus:border-[#a3e635]"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-bold text-gray-300">
                        MT5 Investor / read-only password
                        <input
                          type="password"
                          required
                          maxLength={256}
                          autoComplete="off"
                          value={credentialInput.investorPassword}
                          onChange={(event) => setCredentialInput((current) => ({ ...current, investorPassword: event.target.value }))}
                          className="mt-1 w-full rounded-xl border border-[#a3e635]/30 bg-[#020802] px-4 py-3 text-xs text-white outline-none focus:border-[#a3e635]"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={isSubmittingCredentials || !credentialInput.mt5LoginId.trim() || !credentialInput.investorPassword}
                        className="w-full rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-black hover:bg-[#84cc16] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSubmittingCredentials ? 'Submitting securely...' : 'Submit read-only credentials'}
                      </button>
                    </form>
                  )}

                  {trackedApplication.status === 'CREDENTIALS_SUBMITTED' && (
                    <p className="text-xs text-lime-200">
                      Your encrypted read-only credentials were received. You can return here with your tracking code to follow updates.
                    </p>
                  )}

                  {clientEditableStatuses.has(trackedApplication.status) ? (
                    <section className="space-y-3 border-t border-white/[0.08] pt-4">
                      <div>
                        <h3 className="text-xs font-bold text-white">Manage your request</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                          You can edit or delete this request until it is approved or rejected. Editing requires a newly signed agreement and returns the request to pending review.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={startEditingTrackedApplication}
                          disabled={isDeletingTrackedApplication}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-lime-300/25 bg-lime-300/[0.06] px-4 py-2.5 text-xs font-bold text-lime-100 transition hover:bg-lime-300/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit request
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirmation(true)}
                          disabled={isDeletingTrackedApplication}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300/20 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-300/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete request
                        </button>
                      </div>
                      {showDeleteConfirmation && (
                        <div className="rounded-xl border border-rose-300/25 bg-rose-300/[0.06] p-4">
                          <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-200" aria-hidden="true" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-rose-100">Permanently delete this request?</p>
                              <p className="mt-1 text-[11px] leading-relaxed text-rose-100/70">
                                This also removes the signed agreement. This action cannot be undone.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTrackedApplication()}
                                  disabled={isDeletingTrackedApplication}
                                  className="rounded-lg bg-rose-300 px-3 py-2 text-[11px] font-extrabold text-[#190707] transition hover:bg-rose-200 disabled:cursor-wait disabled:opacity-60"
                                >
                                  {isDeletingTrackedApplication ? 'Deleting request...' : 'Yes, delete request'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShowDeleteConfirmation(false)}
                                  disabled={isDeletingTrackedApplication}
                                  className="rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-gray-200 transition hover:bg-white/5 disabled:opacity-50"
                                >
                                  Keep request
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </section>
                  ) : (
                    <p className="border-t border-white/[0.08] pt-4 text-[11px] leading-relaxed text-gray-400">
                      This request is finalized. Please contact Investrade support if you need changes.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ---------------- 3. STEP 1: TERMS & CONDITIONS REVIEW ---------------- */}
          {currentStep === 'terms' && (
            <div className="p-6 sm:p-10 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-8 animate-in fade-in duration-300">
              
              <div className="border-b border-[#a3e635]/20 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase">
                    {copy.stepOneLabel}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white mt-2">
                    {currentMarket.name} {copy.termsHeadingSuffix}
                  </h2>
                </div>

                <div className="p-3 rounded-2xl bg-[#081806] border border-[#a3e635]/30 text-xs font-extrabold text-[#a3e635] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  <span>{copy.profitSplitLabel}: {currentMarket.profitSharing}</span>
                </div>
              </div>

              {/* Specs Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#081806] border border-[#a3e635]/20">
                  <div className="text-[10px] text-gray-400 font-bold uppercase">{copy.minimumEquityLabel}</div>
                  <div className="text-base font-black text-white">{currentMarket.minEquity}</div>
                </div>

                <div className="p-4 rounded-2xl bg-[#081806] border border-[#a3e635]/20">
                  <div className="text-[10px] text-gray-400 font-bold uppercase">{copy.targetReturnLabel}</div>
                  <div className="text-base font-black text-[#a3e635]">{currentMarket.targetReturn}</div>
                </div>
              </div>

              {/* Legal Terms Box */}
              <div className="space-y-4">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#a3e635]" />
                  {copy.clausesHeading}
                </h3>

                <div className="p-5 rounded-2xl bg-[#020802] border border-[#a3e635]/20 space-y-3 max-h-72 overflow-y-auto">
                  {currentMarket.terms.map((term, idx) => (
                    <div key={idx} className="flex items-start gap-3 text-xs text-gray-300 leading-relaxed border-b border-[#a3e635]/10 pb-2.5 last:border-0">
                      <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0 mt-0.5" />
                      <span>{term}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Accept Terms Checkbox */}
              <div
                onClick={() => setTermsAccepted(!termsAccepted)}
                className="p-4 rounded-2xl bg-[#081806] border border-[#a3e635]/30 flex items-center gap-3 cursor-pointer hover:border-[#a3e635] transition-colors"
              >
                {termsAccepted ? (
                  <CheckSquare className="w-5 h-5 text-[#a3e635]" />
                ) : (
                  <Square className="w-5 h-5 text-gray-500" />
                )}
                <span className="text-xs font-bold text-gray-200">
                  {copy.termsConsent} {currentMarket.name}.
                </span>
              </div>

              <button
                onClick={handleAcceptTerms}
                disabled={!termsAccepted}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(163,230,53,0.4)] hover:scale-105 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>{copy.acceptTermsButton}</span>
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </button>

            </div>
          )}

          {/* ---------------- 4. STEP 2: GENERATE, SIGN & UPLOAD ---------------- */}
          {currentStep === 'download_fill' && (
            <div className="p-6 sm:p-10 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-8 animate-in fade-in duration-300">
              
              <div className="border-b border-[#a3e635]/20 pb-6">
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase">
                  {copy.stepTwoLabel}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-2">
                  {copy.agreementHeading}
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  {isEditingTrackedApplication
                    ? 'Update your contact or account details, then generate, sign, and upload a replacement agreement.'
                    : copy.agreementInstructions}
                </p>
              </div>

              {isEditingTrackedApplication && (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
                  <p className="text-xs font-bold text-amber-100">Editing request {trackedApplication?.formNumber || 'details'}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-amber-100/75">
                    Your revised agreement must be signed. Saving changes returns the request to pending review and clears any previously submitted MT5 credentials.
                  </p>
                </div>
              )}

              {/* Action Box: Download Standard Agreement Template */}
              <div className="p-6 rounded-2xl bg-[#081806] border border-[#a3e635]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                <div className="space-y-1">
                  <div className="text-sm font-black text-white flex items-center gap-2">
                    <Printer className="w-4 h-4 text-[#a3e635]" />
                    <span>{copy.downloadSectionHeading}</span>
                  </div>
                  <p className="text-xs text-gray-400">
                    {copy.downloadInstructions}
                    {accountManagementPdfLoaded && accountManagementPdf && (
                      <span className="mt-1 block text-[10px] text-[#a3e635]">{accountManagementPdf.name}</span>
                    )}
                    {accountManagementPdfLoaded && !accountManagementPdf && (
                      <span className="mt-1 block text-[10px] text-amber-200">{copy.agreementPdfUnavailable}</span>
                    )}
                    {!accountManagementPdfLoaded && <span className="mt-1 block text-[10px]">Loading agreement PDF...</span>}
                    {accountManagementPdfError && (
                      <span role="alert" className="mt-1 block text-[10px] text-rose-300">{accountManagementPdfError}</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadForm}
                  disabled={!accountManagementPdfLoaded || !accountManagementPdf?.file || Boolean(accountManagementPdfError)}
                  className="px-6 py-3 rounded-xl bg-[#a3e635] text-black font-extrabold text-xs flex items-center justify-center gap-2 hover:bg-[#84cc16] transition-colors cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download className="w-4 h-4" />
                  <span>{copy.downloadButton}</span>
                </button>
              </div>

              {/* Upload Form */}
              <form ref={clientFormRef} onSubmit={handleFormSubmit} className="space-y-6">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300">{copy.fullNameLabel}</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      placeholder={copy.fullNamePlaceholder}
                      value={clientInfo.fullName}
                      onChange={(e) => updateClientInfo('fullName', e.target.value)}
                      className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300">{copy.emailLabel}</label>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      placeholder={copy.emailPlaceholder}
                      value={clientInfo.email}
                      onChange={(e) => updateClientInfo('email', e.target.value)}
                      className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300">{copy.phoneLabel}</label>
                    <input
                      type="tel"
                      required
                      minLength={7}
                      maxLength={32}
                      autoComplete="tel"
                      placeholder={copy.phonePlaceholder}
                      value={clientInfo.phone}
                      onChange={(e) => updateClientInfo('phone', e.target.value)}
                      className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300">
                      {currentMarket.id === 'forex' ? 'MT5 ID *' : copy.accountNumberLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      placeholder={currentMarket.id === 'forex' ? 'e.g. Exness MT5 ID' : copy.accountNumberPlaceholder}
                      value={clientInfo.accountNumber}
                      onChange={(e) => updateClientInfo('accountNumber', e.target.value)}
                      className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635]"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void handleGenerateAgreement()}
                    disabled={isGeneratingPdf || isScanningSignature || isUploading}
                    className="w-full rounded-xl bg-[#a3e635] px-5 py-3.5 text-xs font-extrabold text-black transition-colors hover:bg-[#84cc16] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGeneratingPdf ? 'Generating PDF...' : generatedAgreement ? 'Regenerate & Download Agreement PDF' : 'Generate & Download Agreement PDF'}
                  </button>
                  {generatedAgreement && (
                    <div className="flex flex-col items-center gap-2">
                      <p role="status" className="text-center text-[11px] text-[#a3e635]">
                        Your personalized agreement has been downloaded. Sign it, then upload the signed copy below.
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadGeneratedAgreement}
                        className="text-[11px] font-bold text-lime-200 underline underline-offset-4 hover:text-white"
                      >
                        Download agreement again
                      </button>
                    </div>
                  )}
                  {submissionError && (
                    <p role="alert" className="text-xs text-rose-300">{submissionError}</p>
                  )}
                </div>

                {/* File Upload Container */}
                {generatedAgreement && <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-300 block">
                    {copy.uploadLabel}
                  </label>
                  <p className="text-[10px] leading-relaxed text-gray-500">
                    A PDF is recommended for the complete agreement. For an image, upload a clear, full-page scan of the signed signature page with the verification QR visible. Signature checking detects visible ink only; it cannot verify who signed.
                  </p>

                  {isScanningSignature ? (
                    <p role="status" className="rounded-xl border border-sky-300/20 bg-sky-300/[0.06] p-4 text-xs text-sky-100">
                      Checking the signature box...
                    </p>
                  ) : signedFormFile ? (
                    <div className="p-4 rounded-xl bg-[#a3e635]/15 border border-[#a3e635]/50 flex items-center justify-between text-xs text-white">
                      <div className="flex items-center gap-2 truncate">
                        <FileCheck className="w-5 h-5 text-[#a3e635] shrink-0" />
                        <span className="truncate font-bold">{signedFormFile.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSignedFormFile(null);
                          setSignatureCheckMessage('');
                          if (signedFileInputRef.current) signedFileInputRef.current.value = '';
                        }}
                        className="p-1 rounded-lg bg-black/40 hover:bg-black text-gray-300 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="p-8 rounded-2xl bg-[#081806] border-2 border-dashed border-[#a3e635]/30 hover:border-[#a3e635] flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors group">
                      <Upload className="w-8 h-8 text-[#a3e635] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-extrabold text-gray-200">
                        {copy.uploadButton}
                      </span>
                      <span className="text-[10px] text-gray-500">{copy.uploadRequirements}</span>
                      <input
                        ref={signedFileInputRef}
                        type="file"
                        accept="image/*,.pdf"
                        disabled={isScanningSignature || isUploading}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  )}
                {signatureCheckMessage && (
                  <p role="status" className="text-[11px] text-[#a3e635]">{signatureCheckMessage}</p>
                )}
                </div>}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      signatureScanIdRef.current += 1;
                      setIsScanningSignature(false);
                      setSignedFormFile(null);
                      setSignatureCheckMessage('');
                      if (signedFileInputRef.current) signedFileInputRef.current.value = '';
                      if (isEditingTrackedApplication) {
                        setIsEditingTrackedApplication(false);
                        setTrackingReturnStep('terms');
                        setGeneratedAgreement(null);
                        setClientInfo({ fullName: '', email: '', phone: '', accountNumber: '' });
                        setTermsAccepted(false);
                        setCurrentStep('track');
                      } else {
                        setCurrentStep('terms');
                      }
                    }}
                    disabled={isScanningSignature || isUploading}
                    className="px-6 py-3.5 rounded-xl bg-[#081806] border border-[#a3e635]/30 text-gray-300 font-bold text-xs hover:text-white cursor-pointer"
                  >
                    {isEditingTrackedApplication ? 'Cancel editing' : copy.backButton}
                  </button>

                  <button
                    type="submit"
                    disabled={isUploading || isScanningSignature || !generatedAgreement || !signedFormFile}
                    className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(163,230,53,0.4)] hover:scale-[1.02] transition-all cursor-pointer disabled:opacity-40"
                  >
                    {isUploading
                      ? isEditingTrackedApplication ? 'Saving changes...' : copy.uploadingButton
                      : isEditingTrackedApplication ? 'Save updated request' : copy.submitButton}
                  </button>
                </div>

              </form>

            </div>
          )}

          {/* ---------------- 5. STEP 3: SUCCESS CONFIRMATION ---------------- */}
          {currentStep === 'success' && (
            <div className="p-8 sm:p-12 rounded-3xl bg-[#040e04] border border-[#a3e635]/50 text-center space-y-6 shadow-[0_0_60px_rgba(163,230,53,0.3)] animate-in fade-in duration-500 max-w-2xl mx-auto">
              <div className="p-4 rounded-full bg-[#a3e635]/15 border border-[#a3e635]/40 text-[#a3e635] w-fit mx-auto animate-bounce">
                <CheckCircle2 className="w-12 h-12" />
              </div>

              <div className="space-y-2">
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 text-[#a3e635] text-[10px] font-black uppercase">
                  {copy.submissionBadge}
                </span>
                <h2 className="text-2xl sm:text-4xl font-black text-white">
                  {copy.successHeading}
                </h2>
                <p className="text-sm text-[#a3e635] font-extrabold">
                  {copy.successSubheading}
                </p>
              </div>

              <p className="text-xs text-gray-300 leading-relaxed max-w-md mx-auto">
                {copy.successDescription}
              </p>

              {submittedTrackingCode && (
                <div className="mx-auto max-w-md rounded-xl border border-sky-300/20 bg-sky-300/[0.06] p-4 text-left">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-sky-200">Your application tracking code</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <code className="break-all font-mono text-sm font-bold text-white">{submittedTrackingCode}</code>
                    <button
                      type="button"
                      onClick={() => void handleCopyTrackingCode()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-gray-200 hover:bg-white/5"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      {trackingCodeCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-gray-400">
                    {trackingEmailSent
                      ? 'We also emailed this code to you. Keep it private; you will need it with your email to track the request.'
                      : 'We could not email this code. Save it now; you will need it with your email to track the request.'}
                  </p>
                  {trackingError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{trackingError}</p>}
                  <button
                    type="button"
                    onClick={() => {
                      setTrackingReturnStep('success');
                      setCurrentStep('track');
                    }}
                    className="mt-3 text-[10px] font-bold text-lime-200 underline underline-offset-4 hover:text-white"
                  >
                    Track this application
                  </button>
                </div>
              )}

              {submittedRequestStatus && (
                <div role="status" className="mx-auto max-w-md rounded-xl border border-[#a3e635]/20 bg-[#081806] px-4 py-3 text-left">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Request status</p>
                  <p className="mt-1 text-sm font-bold text-[#a3e635]">
                    {submittedRequestStatus === 'PENDING' ? 'Awaiting admin review' : submittedRequestStatus}
                  </p>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-[#081806] border border-[#a3e635]/20 flex items-center justify-center gap-3 text-xs text-gray-300">
                <PhoneCall className="w-4 h-4 text-[#a3e635]" />
                <span>{copy.priorityHelplineLabel}: <strong>{copy.priorityHelplineNumber}</strong></span>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => {
                    setCurrentStep('terms');
                    setTermsAccepted(false);
                    setSignedFormFile(null);
                    setGeneratedAgreement(null);
                    if (signedFileInputRef.current) signedFileInputRef.current.value = '';
                    setSubmissionError('');
                  }}
                  className="px-8 py-3 rounded-2xl bg-[#a3e635] text-black font-extrabold text-xs hover:bg-[#84cc16] transition-colors cursor-pointer"
                >
                  {copy.submitAnotherButton}
                </button>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
};

export default AccountManagement;