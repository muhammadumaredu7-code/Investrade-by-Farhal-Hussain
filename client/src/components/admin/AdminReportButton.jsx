import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { downloadAdminReport } from '../../utils/adminReports.js';

const AdminReportButton = ({ title, fileName, columns, rows = [], disabled = false, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState('');
  const menuRef = useRef(null);

  useEffect(() => {
    const closeMenu = (event) => {
      if (!menuRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

  const handleDownload = async (format) => {
    if (disabled || generating) return;
    setGenerating(format);
    setOpen(false);
    try {
      await downloadAdminReport({ title, fileName, columns, rows, format });
      toast.success(`${format === 'excel' ? 'Excel' : 'PDF'} report downloaded.`);
    } catch (error) {
      toast.error(error.message || 'Report could not be generated.');
    } finally {
      setGenerating('');
    }
  };

  return (
    <div ref={menuRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled || generating}
        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-amber-300/25 bg-gradient-to-r from-amber-300/[0.12] to-amber-400/[0.06] px-3.5 py-2 text-xs font-black text-amber-100 shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition hover:border-amber-200/45 hover:bg-amber-300/[0.16] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {generating ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-200/30 border-t-amber-200" /> : <Download className="h-4 w-4" />}
        <span>{generating ? 'Generating...' : 'Download Report'}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 z-[80] mt-2 w-52 overflow-hidden rounded-xl border border-white/10 bg-[#0d120f] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
          <button type="button" onClick={() => void handleDownload('pdf')} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-xs font-bold text-white transition hover:bg-rose-300/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-300/20 bg-rose-300/10 text-rose-200"><FileText className="h-4 w-4" /></span>
            <span><span className="block">PDF Report</span><span className="mt-0.5 block text-[10px] font-medium text-gray-500">Professional printable</span></span>
          </button>
          <button type="button" onClick={() => void handleDownload('excel')} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-xs font-bold text-white transition hover:bg-emerald-300/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300/20 bg-emerald-300/10 text-emerald-200"><FileSpreadsheet className="h-4 w-4" /></span>
            <span><span className="block">Excel Report</span><span className="mt-0.5 block text-[10px] font-medium text-gray-500">Filtered spreadsheet</span></span>
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminReportButton;
