import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx-js-style';

const safeFileName = (value) => String(value || 'admin-report')
  .trim()
  .replace(/[^a-z0-9]+/gi, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase() || 'admin-report';

const formatValue = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '-';
    }
  }
  return String(value);
};

const getReportStamp = () => new Intl.DateTimeFormat('en-PK', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Karachi'
}).format(new Date());

export const downloadAdminReport = async ({ title, fileName, columns = [], rows = [], format = 'pdf' }) => {
  const safeColumns = columns.filter((column) => column?.key || column?.label);
  if (!safeColumns.length) throw new Error('At least one report column is required.');

  const dataRows = rows.map((row) => safeColumns.map((column) => (
    formatValue(typeof column.value === 'function' ? column.value(row) : row[column.key])
  )));

  if (format === 'excel') {
    const worksheetRows = [
      [title],
      ['Generated', getReportStamp()],
      [],
      safeColumns.map((column) => column.label),
      ...dataRows
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, safeColumns.length - 1) } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, safeColumns.length - 1) } }
    ];
    worksheet['!cols'] = safeColumns.map((column, index) => ({
      wch: Math.min(34, Math.max(12, ...dataRows.map((row) => row[index]?.length || 12)))
    }));
    worksheet['!autofilter'] = {
      ref: `A4:${XLSX.utils.encode_col(safeColumns.length - 1)}${worksheetRows.length}`
    };
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    XLSX.writeFile(workbook, `${safeFileName(fileName)}.xlsx`, { compression: true });
    return;
  }

  const pdf = new jsPDF({ orientation: safeColumns.length > 5 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 36;
  const usableWidth = pageWidth - (margin * 2);
  const headerHeight = 58;

  pdf.setFillColor(8, 18, 12);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(title, margin, 34);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(190, 202, 194);
  pdf.setFontSize(8);
  pdf.text(`Investrade Administration  |  ${getReportStamp()}  |  ${rows.length} records`, margin, 50);

  const rowHeight = 22;
  const colWidth = usableWidth / safeColumns.length;
  let y = 72;

  const drawHeader = () => {
    pdf.setFillColor(163, 230, 53);
    pdf.roundedRect(margin, y, usableWidth, headerHeight / 2, 5, 5, 'F');
    pdf.setTextColor(8, 18, 12);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    safeColumns.forEach((column, index) => {
      const x = margin + (index * colWidth);
      pdf.text(String(column.label).slice(0, 22), x + 6, y + 18);
    });
    y += headerHeight / 2;
  };

  drawHeader();

  dataRows.forEach((row, rowIndex) => {
    if (y + rowHeight > pageHeight - 42) {
      pdf.addPage();
      pdf.setFillColor(8, 18, 12);
      pdf.rect(0, 0, pageWidth, pageHeight, 'F');
      y = 42;
      drawHeader();
    }

    pdf.setFillColor(rowIndex % 2 === 0 ? 16 : 20, rowIndex % 2 === 0 ? 28 : 32, rowIndex % 2 === 0 ? 21 : 25);
    pdf.rect(margin, y, usableWidth, rowHeight, 'F');
    pdf.setTextColor(235, 240, 237);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    row.forEach((value, index) => {
      const x = margin + (index * colWidth);
      const lines = pdf.splitTextToSize(String(value), Math.max(35, colWidth - 12));
      pdf.text(lines.slice(0, 2), x + 6, y + 14);
    });
    y += rowHeight;
  });

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setTextColor(132, 145, 136);
    pdf.setFontSize(8);
    pdf.text(`Investrade  /  Confidential  /  Page ${page} of ${pageCount}`, margin, pageHeight - 20);
  }

  pdf.save(`${safeFileName(fileName)}.pdf`);
};
