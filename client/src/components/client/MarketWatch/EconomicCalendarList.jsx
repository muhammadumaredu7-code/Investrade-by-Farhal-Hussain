import { useMemo, useState } from 'react';
import { Calendar, Filter, RefreshCw } from 'lucide-react';

const formatEventTime = (date) => new Intl.DateTimeFormat('en-PK', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Karachi'
}).format(new Date(date));

const formatEventDay = (date) => new Intl.DateTimeFormat('en-PK', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  timeZone: 'Asia/Karachi'
}).format(new Date(date));

const getEventDayKey = (date) => new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Karachi'
}).format(new Date(date));

const EconomicCalendarList = ({ events, now, loading, error, onRefresh }) => {
  const [period, setPeriod] = useState('upcoming');
  const [impactFilter, setImpactFilter] = useState('all');

  const visibleEvents = useMemo(() => {
    const datedEvents = events.filter((event) => Number.isFinite(new Date(event.date).getTime()));
    const upcoming = datedEvents
      .filter((event) => new Date(event.date).getTime() >= now)
      .sort((first, second) => new Date(first.date).getTime() - new Date(second.date).getTime());
    const past = datedEvents
      .filter((event) => new Date(event.date).getTime() < now)
      .sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime())
      .slice(0, 20);
    return (period === 'upcoming' ? upcoming : past).filter(
      (event) => impactFilter === 'all' || event.impact.toLowerCase() === impactFilter
    );
  }, [events, impactFilter, now, period]);

  const groups = useMemo(() => {
    const grouped = new Map();
    for (const event of visibleEvents) {
      const key = getEventDayKey(event.date);
      if (!grouped.has(key)) grouped.set(key, { label: formatEventDay(event.date), events: [] });
      grouped.get(key).events.push(event);
    }
    return [...grouped.entries()];
  }, [visibleEvents]);

  return (
    <section className="overflow-hidden rounded-3xl border border-[#a3e635]/20 bg-[#090811]/90 shadow-2xl backdrop-blur-xl">
      <div className="flex flex-col gap-4 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/15 bg-amber-300/[0.08] text-amber-200">
              <Calendar className="h-4 w-4" />
            </span>
            <h3 className="text-lg font-black text-white sm:text-xl">Economic releases</h3>
          </div>
          <p className="mt-1 text-xs text-gray-400">
            Forecast, previous and reported actual values · Times shown in PKT
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-black/20 p-1" aria-label="Calendar period">
            {[
              ['upcoming', 'Upcoming'],
              ['past', 'Past · 20']
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className={`rounded-lg px-3 py-2 text-[10px] font-black transition ${
                  period === value
                    ? 'bg-amber-300 text-[#171006] shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <Filter className="h-3.5 w-3.5 text-violet-200" />
            <select
              value={impactFilter}
              onChange={(event) => setImpactFilter(event.target.value)}
              aria-label="Filter economic event impact"
              className="bg-transparent text-[10px] font-bold text-white outline-none"
            >
              <option value="all" className="bg-[#100d1c]">All impact</option>
              <option value="high" className="bg-[#100d1c]">High impact</option>
              <option value="medium" className="bg-[#100d1c]">Medium impact</option>
              <option value="low" className="bg-[#100d1c]">Low impact</option>
            </select>
          </label>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh economic calendar"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[10px] font-bold text-gray-300 transition hover:border-amber-300/30 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="hidden grid-cols-[82px_minmax(0,1fr)_minmax(100px,0.55fr)_minmax(100px,0.55fr)] gap-3 px-5 py-3 text-[9px] font-black uppercase tracking-[0.16em] text-gray-500 sm:grid sm:px-6">
        <span>Time · PKT</span>
        <span>Event</span>
        <span>Forecast / previous</span>
        <span>Actual</span>
      </div>

      {loading ? (
        <div role="status" className="space-y-3 p-5 sm:p-6">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-16 animate-pulse rounded-xl border border-white/[0.05] bg-white/[0.03]" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="p-6 text-center text-sm text-rose-200">
          Calendar data is unavailable. Use Refresh to try again.
        </div>
      ) : visibleEvents.length === 0 ? (
        <div role="status" className="p-8 text-center">
          <div className="text-sm font-bold text-white">No matching releases</div>
          <p className="mt-1 text-xs text-gray-500">
            {period === 'past'
              ? 'No past releases are available in the current calendar feed.'
              : 'There are no upcoming releases for this impact filter.'}
          </p>
        </div>
      ) : (
        <div className="max-h-[620px] space-y-5 overflow-y-auto p-4 sm:p-5">
          {groups.map(([dayKey, group]) => (
            <section key={dayKey} aria-label={group.label}>
              <h4 className="mb-2 px-1 text-[9px] font-black uppercase tracking-[0.2em] text-violet-200/70">{group.label}</h4>
              <div className="space-y-2">
                {group.events.map((event) => {
                  const impact = event.impact.toLowerCase();
                  const impactStyle = impact === 'high'
                    ? 'bg-rose-400 text-rose-950'
                    : impact === 'medium'
                      ? 'bg-amber-300 text-amber-950'
                      : impact === 'holiday'
                        ? 'bg-gray-500 text-white'
                        : 'bg-yellow-200 text-yellow-950';
                  const eventKey = event.id || `${event.date}-${event.country}-${event.title}`;
                  return (
                    <details key={eventKey} className="group rounded-xl border border-white/[0.07] bg-white/[0.025] transition open:border-amber-300/30 open:bg-amber-300/[0.035]">
                      <summary className="list-none cursor-pointer px-3 py-3 outline-none sm:px-4">
                        <div className="grid gap-2 sm:grid-cols-[82px_minmax(0,1fr)_minmax(100px,0.55fr)_minmax(100px,0.55fr)] sm:items-center sm:gap-3">
                          <span className="text-xs font-black tabular-nums text-gray-300">{formatEventTime(event.date)}</span>
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className={`h-2 w-2 shrink-0 rounded-full ${impact === 'high' ? 'bg-rose-400' : impact === 'medium' ? 'bg-amber-300' : impact === 'holiday' ? 'bg-gray-400' : 'bg-yellow-200'}`} />
                              <span className="min-w-0 truncate text-xs font-extrabold text-white">{event.title}</span>
                              <span className="shrink-0 rounded-md border border-white/[0.08] bg-black/20 px-1.5 py-0.5 text-[8px] font-black uppercase text-violet-200">{event.country || 'Global'}</span>
                              <span className={`hidden shrink-0 rounded px-1.5 py-0.5 text-[8px] font-black uppercase sm:inline-flex ${impactStyle}`}>{event.impact}</span>
                            </div>
                          </div>
                          <div className="pl-4 text-[10px] text-gray-400 sm:pl-0">
                            <span className="sm:hidden">Forecast </span><span className="font-bold text-gray-200">{event.forecast || '—'}</span>
                            <span className="mx-1.5 text-gray-600">/</span>
                            <span className="sm:hidden">Prev </span>{event.previous || '—'}
                          </div>
                          <div className="pl-4 text-[10px] sm:pl-0">
                            <span className="sm:hidden text-gray-500">Actual </span>
                            <span className={`font-black ${event.actual ? 'text-emerald-300' : 'text-gray-500'}`}>{event.actual || '—'}</span>
                          </div>
                        </div>
                      </summary>
                      <div className="grid gap-3 border-t border-white/[0.06] px-4 py-3 text-[10px] sm:grid-cols-4">
                        <div><span className="block text-gray-500">Impact</span><span className="mt-1 block font-bold text-gray-200">{event.impact}</span></div>
                        <div><span className="block text-gray-500">Forecast</span><span className="mt-1 block font-bold text-gray-200">{event.forecast || 'Not provided'}</span></div>
                        <div><span className="block text-gray-500">Previous</span><span className="mt-1 block font-bold text-gray-200">{event.previous || 'Not provided'}</span></div>
                        <div><span className="block text-gray-500">Actual</span><span className="mt-1 block font-bold text-emerald-200">{event.actual || 'Not reported yet'}</span></div>
                      </div>
                    </details>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
};

export default EconomicCalendarList;
