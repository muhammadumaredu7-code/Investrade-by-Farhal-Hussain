import toast from 'react-hot-toast';

import { API_BASE_URL, apiFetch} from '../config/api.js';

const getSafeDownloadStem = (value) => String(value || 'account-application')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/gi, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 100) || 'account-application';

const formatSubmittedAt = (value) => {
  const submittedAt = new Date(value);
  return Number.isNaN(submittedAt.getTime())
    ? 'Date unavailable'
    : submittedAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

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

const getInformationSections = (request) => (
  request.marketId === 'psx'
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
      ]
);

export const downloadAccountInformation = async (request, format) => {
  const reportSections = getInformationSections(request);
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
  }
};

export const downloadAccountDocuments = async (request, { referral = false } = {}) => {
  if (!request.id || !request.documents?.length) {
    toast.error('There are no saved application documents to download.');
    return;
  }

  try {
    const path = referral
      ? `/api/accounts/referrals/${encodeURIComponent(request.id)}/documents/download-all`
      : `/api/accounts/${encodeURIComponent(request.id)}/documents/download-all`;
    const response = await apiFetch(`${API_BASE_URL}${path}`, { credentials: 'include' });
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
  }
};
