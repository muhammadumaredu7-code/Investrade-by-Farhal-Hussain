import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const fromDateKey = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatRangeLabel = (from, to) => {
  if (!from && !to) return 'Select date range';
  const format = (value) => new Intl.DateTimeFormat('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(fromDateKey(value));
  if (from && to) return `${format(from)} - ${format(to)}`;
  return format(from || to);
};

const DateRangeCalendar = ({ fromDate, toDate, onChange, dark = true }) => {
  const rootRef = useRef(null);
  const initialDate = fromDateKey(fromDate) || new Date();
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(fromDate);
  const [draftTo, setDraftTo] = useState(toDate);
  const [selectingTo, setSelectingTo] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(
    new Date(initialDate.getFullYear(), initialDate.getMonth(), 1)
  );

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const openCalendar = () => {
    setDraftFrom(fromDate);
    setDraftTo(toDate);
    setSelectingTo(Boolean(fromDate && !toDate));
    const date = fromDateKey(fromDate) || new Date();
    setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setOpen(true);
  };

  const selectDay = (date) => {
    const key = toDateKey(date);
    if (!draftFrom || draftTo || !selectingTo) {
      setDraftFrom(key);
      setDraftTo('');
      setSelectingTo(true);
      return;
    }
    if (key < draftFrom) {
      setDraftFrom(key);
      setDraftTo(draftFrom);
    } else {
      setDraftTo(key);
    }
    setSelectingTo(false);
  };

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: totalDays }, (_, index) => new Date(year, month, index + 1))
  ];

  const isSelected = (key) => key === draftFrom || key === draftTo;
  const isInRange = (key) => draftFrom && draftTo && key > draftFrom && key < draftTo;

  const moveMonth = (amount) => {
    setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  };

  const monthLabel = new Intl.DateTimeFormat('en-PK', {
    month: 'long',
    year: 'numeric'
  }).format(visibleMonth);

  const panel = dark
    ? 'border-white/10 bg-[#11100b] text-white shadow-black/40'
    : 'border-white/10 bg-[#10141c] text-white shadow-black/40';

  return (
    <div ref={rootRef} className="relative min-w-0">
      <span className="mb-1 block text-[9px] font-black uppercase tracking-wider text-gray-500">Date Range</span>
      <button
        type="button"
        onClick={openCalendar}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-[11px] font-bold outline-none transition ${
          dark ? 'border-white/10 bg-[#080702] hover:border-amber-400/40' : 'border-white/10 bg-[#080b12] hover:border-violet-300/40'
        }`}
        aria-expanded={open}
      >
        <span className={fromDate || toDate ? 'text-white' : 'text-gray-500'}>
          {formatRangeLabel(fromDate, toDate)}
        </span>
        <CalendarDays className="h-4 w-4 shrink-0 text-gray-400" />
      </button>

      {open && (
        <div className={`absolute right-0 z-[60] mt-2 w-[min(310px,calc(100vw-32px))] rounded-2xl border p-3 shadow-2xl sm:p-4 ${panel}`}>
          <div className="mb-4 flex items-center justify-between">
            <button type="button" onClick={() => moveMonth(-1)} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-sm font-black">{monthLabel}</div>
            <button type="button" onClick={() => moveMonth(1)} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center">
            {WEEKDAYS.map((day, index) => (
              <div key={`${day}-${index}`} className="py-1 text-[10px] font-black text-gray-500">{day}</div>
            ))}
            {cells.map((date, index) => {
              if (!date) return <div key={`blank-${index}`} />;
              const key = toDateKey(date);
              const selected = isSelected(key);
              const ranged = isInRange(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectDay(date)}
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition ${
                    selected
                      ? 'bg-emerald-400 text-[#07120d] shadow-lg shadow-emerald-500/20'
                      : ranged
                        ? 'bg-emerald-400/20 text-emerald-200'
                        : 'text-gray-200 hover:bg-white/10'
                  }`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => {
                setDraftFrom('');
                setDraftTo('');
                onChange('', '');
                setSelectingTo(false);
                setOpen(false);
              }}
              className="flex items-center gap-1 text-[10px] font-black uppercase text-gray-400 hover:text-white"
            >
              <X className="h-3 w-3" /> Clear
            </button>
            <button
              type="button"
              disabled={!draftFrom}
              onClick={() => {
                onChange(draftFrom, draftTo);
                setOpen(false);
              }}
              className="rounded-lg bg-emerald-400 px-4 py-2 text-[10px] font-black uppercase text-[#07120d] transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DateRangeCalendar;
