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
import { API_BASE_URL, apiFetch} from '../../config/api.js';

const getHighResolutionProfileImage = (image) => {
  if (!image) return '';

  try {
    const url = new URL(image);
    if (url.hostname !== 'res.cloudinary.com') return image;

    const uploadMarker = '/image/upload/';
    const uploadIndex = url.pathname.indexOf(uploadMarker);
    if (uploadIndex === -1) return image;

    const pathAfterUpload = url.pathname.slice(uploadIndex + uploadMarker.length);
    const assetStart = pathAfterUpload.search(/(?:^|\/)v\d+\//);
    const assetPath = assetStart <= 0 ? pathAfterUpload : pathAfterUpload.slice(assetStart + 1);
    url.pathname = `${url.pathname.slice(0, uploadIndex)}${uploadMarker}f_auto,q_auto:best,w_1200,c_limit/${assetPath}`;
    return url.toString();
  } catch {
    return image;
  }
};

const TeamMemberCard = ({ member, index }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const profileImage = getHighResolutionProfileImage(member.image);

  return (
    <article
      style={{ animationDelay: `${index * 100}ms` }}
      className="team-profile-enter group relative flex w-full max-w-sm flex-col justify-between overflow-hidden rounded-[1.75rem] border border-white/10 bg-gradient-to-b from-[#101b15] via-[#09120d] to-[#050a07] shadow-[0_22px_55px_rgba(0,0,0,0.48)] transition duration-500 hover:-translate-y-2 hover:border-lime-300/40 hover:shadow-[0_28px_70px_rgba(132,204,22,0.15)]"
    >
      <div className="pointer-events-none absolute -inset-px rounded-[1.75rem] bg-gradient-to-br from-cyan-300/20 via-transparent to-lime-300/20 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#08120a]">
          {profileImage && !imageFailed ? (
            <img
              src={profileImage}
              alt={`${member.name}'s profile`}
              loading="lazy"
              decoding="async"
              sizes="(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 100vw"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.06] group-hover:saturate-110"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_50%_35%,rgba(34,211,238,0.18),transparent_58%),linear-gradient(145deg,#10251a,#07100b)]">
              <span className="flex h-24 w-24 items-center justify-center rounded-full border border-cyan-200/25 bg-black/20 text-cyan-100 shadow-[0_0_45px_rgba(34,211,238,0.14)]">
                <UserRound className="h-11 w-11" aria-hidden="true" />
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b07] via-black/5 to-transparent" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[10px] font-bold text-white/90 shadow-lg backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_10px_rgba(190,242,100,0.8)]" />
            Investrade Team
          </span>
          <span className="absolute bottom-4 right-4 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-[10px] font-semibold text-white/80 opacity-0 backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 translate-y-2">
            Meet our specialist
          </span>
        </div>

        <div className="relative z-10 -mt-5 space-y-3 p-5 sm:p-6">
          <div className="inline-flex items-center rounded-full border border-cyan-300/25 bg-[#07130e] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-cyan-100 shadow-lg">
            Team Member
          </div>
          <h3 className="text-xl font-extrabold leading-tight text-white transition-colors duration-300 group-hover:text-lime-200 sm:text-2xl">
            {member.name}
          </h3>
          <p className="min-h-24 line-clamp-4 whitespace-pre-wrap rounded-xl border border-cyan-200/10 border-l-2 border-l-cyan-300/60 bg-gradient-to-r from-cyan-300/[0.08] to-transparent px-3.5 py-3 text-sm leading-relaxed text-cyan-50/90">
            {member.responsibility}
          </p>
        </div>
      </div>

      <div className="relative flex items-center justify-between border-t border-white/[0.08] bg-black/20 px-5 py-4 sm:px-6">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-gray-400">
          <ShieldCheck className="h-4 w-4 text-cyan-200" aria-hidden="true" />
          Active team member
        </span>
        <span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_12px_rgba(190,242,100,0.65)] transition-transform duration-300 group-hover:scale-150" />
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
        const response = await apiFetch(`${API_BASE_URL}/api/users/team-members`, {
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

          <div className="flex flex-wrap justify-center gap-6 lg:gap-8">
            {teamLoading && Array.from({ length: 3 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-[26rem] w-full max-w-sm animate-pulse rounded-[1.75rem] border border-white/10 bg-white/[0.03]" />
            ))}
            {!teamLoading && teamError && (
              <div role="alert" className="w-full max-w-2xl rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-6 text-center">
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
              <div className="w-full max-w-2xl rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-cyan-200" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-white">Team profiles will appear here</p>
                <p className="mt-1 text-xs text-gray-500">No active team members have been added yet.</p>
              </div>
            )}
            {!teamLoading && !teamError && members.map((member, index) => (
              <TeamMemberCard key={member.id} member={member} index={index} />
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
                  href="mailto:Info@Investrade.Pk?subject=Career%20inquiry"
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