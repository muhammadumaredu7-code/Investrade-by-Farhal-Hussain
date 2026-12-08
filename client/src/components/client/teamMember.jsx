import { useState, useEffect } from 'react';
import {
  Sparkles,
  ArrowRight,
  Users,
  ShieldCheck,
  Globe2,
  RefreshCw,
  UserRound
} from 'lucide-react';
import dummyData from '../../assets/dummyData.json';
import { API_BASE_URL } from '../../config/api.js';

const TeamMemberCard = ({ member }) => {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="rounded-3xl bg-gradient-to-b from-white/[0.06] to-[#040e04]/95 border border-white/10 overflow-hidden hover:border-[#a3e635]/40 transition-all duration-500 group hover:-translate-y-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-2xl flex flex-col justify-between">
      <div>
        <div className="h-72 w-full overflow-hidden relative bg-[#08120a]">
          {member.image && !imageFailed ? (
            <img
              src={member.image}
              alt={`${member.name}'s profile`}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-400/10 via-[#08120a] to-lime-400/10">
              <span className="flex h-24 w-24 items-center justify-center rounded-full border border-cyan-300/20 bg-black/20 text-cyan-100">
                <UserRound className="h-12 w-12" aria-hidden="true" />
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#040e04] via-black/5 to-transparent"></div>
          <span className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md text-white/90 text-[10px] font-bold border border-white/15">
            Investrade Team
          </span>
        </div>

        <div className="p-6 space-y-3 relative z-10 -mt-7">
          <div className="inline-block px-3 py-1.5 rounded-full bg-cyan-300/10 text-cyan-100 text-[10px] font-extrabold uppercase tracking-wide border border-cyan-300/25">
            Team Member
          </div>
          <h3 className="text-xl font-extrabold text-white group-hover:text-[#c8f56b] transition-colors">
            {member.name}
          </h3>
          <p className="min-h-24 line-clamp-4 whitespace-pre-wrap rounded-xl border-l-2 border-cyan-300/40 bg-cyan-300/[0.05] px-3 py-2 text-sm leading-relaxed text-cyan-50/90">
            {member.responsibility}
          </p>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-white/[0.08] bg-black/20 flex items-center gap-2 text-[11px] font-semibold text-gray-400">
        <ShieldCheck className="h-4 w-4 text-cyan-200" aria-hidden="true" />
        Active team member
      </div>
    </article>
  );
};

const Team = () => {
  const data = dummyData.teamPage;
  const [members, setMembers] = useState([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamError, setTeamError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    const loadTeamMembers = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/users/team-members`, {
          credentials: 'include'
        });
        let result;
        try {
          result = await response.json();
        } catch {
          throw new Error('The team directory returned an unreadable response.');
        }
        if (!response.ok || !result?.success || !Array.isArray(result.members)) {
          throw new Error(result?.message || 'Team members could not be loaded.');
        }
        if (active) {
          setMembers(result.members);
          setTeamError('');
        }
      } catch (error) {
        if (active) {
          console.error('Unable to load public team members.', error);
          setTeamError(error.message || 'Team members could not be loaded.');
        }
      } finally {
        if (active) setTeamLoading(false);
      }
    };

    void loadTeamMembers();
    return () => {
      active = false;
    };
  }, [retryCount]);

  if (!data) return null;

  const statIcons = [Users, ShieldCheck, Globe2];
  const stats = data.stats.map((stat, index) => index === 0
    ? { ...stat, value: teamLoading ? '...' : String(members.length), label: 'Team Members' }
    : stat);

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-7xl mx-auto relative z-10 space-y-16">
          
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center max-w-4xl mx-auto space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.12]">
              {data.heading.split('Investrade')[0]}{' '}
              <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(163,230,53,0.5)]">
                Investrade
              </span>
            </h1>

            <p className="text-gray-400 text-sm sm:text-base leading-relaxed max-w-3xl mx-auto">
              {data.subheading}
            </p>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
              {stats.map((stat, idx) => {
                const StatIcon = statIcons[idx % statIcons.length];
                const colors = [
                  'text-cyan-300 bg-cyan-400/10 border-cyan-300/20',
                  'text-violet-300 bg-violet-400/10 border-violet-300/20',
                  'text-amber-300 bg-amber-400/10 border-amber-300/20'
                ];
                return (
                <div key={stat.id} className="p-5 rounded-2xl bg-gradient-to-br from-white/[0.06] to-white/[0.015] border border-white/10 backdrop-blur-xl text-left transition-all hover:-translate-y-1 hover:border-white/20">
                  <div className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center mb-4 ${colors[idx % colors.length]}`}>
                    <StatIcon className="w-5 h-5" />
                  </div>
                  <div className="text-2xl font-black text-white">{stat.value}</div>
                  <div className="text-xs text-gray-400 font-semibold mt-1">{stat.label}</div>
                </div>
                );
              })}
            </div>
          </div>

          {/* ---------------- 2. TEAM MEMBERS GRID ---------------- */}
          <div className="space-y-5">
          <div className="text-center">
            <h2 className="text-2xl font-black text-white sm:text-3xl">Meet our team</h2>
            <p className="mt-2 text-xs text-gray-500">
              {teamLoading ? 'Loading team profiles...' : `${members.length} active team ${members.length === 1 ? 'member' : 'members'}`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
            {teamLoading && Array.from({ length: 3 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-[27rem] animate-pulse rounded-3xl border border-white/10 bg-white/[0.03]" />
            ))}
            {!teamLoading && teamError && (
              <div role="alert" className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-6 text-center">
                <p className="text-sm text-rose-100">{teamError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setTeamLoading(true);
                    setRetryCount((count) => count + 1);
                  }}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-200/20 px-3 py-2 text-xs font-bold text-rose-100 hover:bg-rose-200/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Try again
                </button>
              </div>
            )}
            {!teamLoading && !teamError && members.length === 0 && (
              <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-cyan-200" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-white">Team profiles will appear here</p>
                <p className="mt-1 text-xs text-gray-500">No active team members have been added yet.</p>
              </div>
            )}
            {!teamLoading && !teamError && members.map((member) => (
              <TeamMemberCard key={member.id} member={member} />
            ))}
          </div>
          </div>

          {/* ---------------- 4. JOIN TEAM CTA BANNER ---------------- */}
          <div className="relative rounded-3xl bg-gradient-to-r from-[#0a2208] via-[#10330d] to-[#0a2208] border border-[#a3e635]/40 p-8 sm:p-12 text-center overflow-hidden shadow-[0_0_60px_rgba(163,230,53,0.2)]">
            <div className="relative z-10 max-w-2xl mx-auto space-y-5">
              <h2 className="text-2xl sm:text-4xl font-black text-white">
                Want To Build The Future Of Trading With <span className="text-[#a3e635]">Investrade</span>?
              </h2>
              <p className="text-gray-300 text-xs sm:text-sm">
                We are always seeking quantitative developers, risk managers, and financial market analysts.
              </p>
              <div className="pt-2 flex justify-center">
                <a
                  href="#"
                  className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-all duration-300 shadow-[0_0_30px_rgba(163,230,53,0.5)] hover:scale-105"
                >
                  <span>Explore Careers</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>

        </div>
      </main>

    </div>
  );
};

export default Team;