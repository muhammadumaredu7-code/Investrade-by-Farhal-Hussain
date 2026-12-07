import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/authContext.js';
import toast from 'react-hot-toast';
import {
  Search,
  Globe,
  TrendingUp,
  Menu,
  X,
  ChevronDown,
  Sparkles,
  ArrowRight,
  UserRound,
} from 'lucide-react';

import logo from '../../assets/logo2.png';
import { useAppContext } from '../../context/AppContext';

const getUserInitials = (user) => {
  const nameParts = (user?.name || user?.email || 'Investrade User')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return nameParts.slice(0, 2).map((part) => part[0].toUpperCase()).join('');
};

const getDashboardPath = (user) => {
  const userId = user?._id || user?.id;
  return userId ? `/dashboard/${encodeURIComponent(userId)}` : '/dashboard';
};

const withAboutNavigation = (items) => {
  const aboutIndex = items.findIndex((item) => (
    item.href === '/about' || item.name?.trim().toLowerCase().includes('about')
  ));

  if (aboutIndex === -1) {
    const academyIndex = items.findIndex((item) => item.name?.trim().toLowerCase() === 'academy');
    const aboutMenu = {
      name: 'About',
      type: 'dropdown',
      items: [
        { title: 'About Investrade', desc: 'Learn about our story and mission.', href: '/about' },
        { title: 'Our DREAM Approach', desc: 'Explore our trading philosophy.', href: '/dream' },
      ],
    };
    const insertIndex = academyIndex === -1 ? items.length : academyIndex + 1;
    return [...items.slice(0, insertIndex), aboutMenu, ...items.slice(insertIndex)];
  }

  const aboutItem = items[aboutIndex];
  const submenuItems = aboutItem.type === 'dropdown' && Array.isArray(aboutItem.items)
    ? [...aboutItem.items]
    : [{
        title: aboutItem.name || 'About Investrade',
        desc: 'Learn about our story and mission.',
        href: aboutItem.href || '/about',
      }];

  if (!submenuItems.some((item) => item.href === '/about')) {
    submenuItems.unshift({
      title: 'About Investrade',
      desc: 'Learn about our story and mission.',
      href: '/about',
    });
  }
  if (!submenuItems.some((item) => item.href === '/dream')) {
    submenuItems.push({
      title: 'Our DREAM Approach',
      desc: 'Explore our trading philosophy.',
      href: '/dream',
    });
  }

  return items.map((item, index) => (
    index === aboutIndex
      ? { ...aboutItem, type: 'dropdown', items: submenuItems }
      : item
  ));
};

const ProfileAvatar = ({ user, onImageError, className }) => (
  user.image ? (
    <img
      src={user.image}
      alt=""
      referrerPolicy="no-referrer"
      onError={onImageError}
      className={`${className} rounded-full border border-[#a3e635]/40 object-cover shadow-[0_0_16px_rgba(163,230,53,0.16)]`}
    />
  ) : (
    <span className={`${className} flex items-center justify-center rounded-full border border-[#a3e635]/40 bg-[#a3e635]/10 font-bold text-[#bef264]`}>
      {getUserInitials(user)}
    </span>
  )
);

const Header = () => {
  const { user, isLoading, signOut } = useAuth();
  const { siteContent } = useAppContext();
  const headerData = siteContent.headerData || {};
  const configuredNavigation = (siteContent.navigation || []).filter((item) => (
    item.href !== '/dashboard/products'
    && item.name?.trim().toLowerCase() !== 'my products'
  ));
  const navigation = withAboutNavigation(configuredNavigation);
  const logoSource = headerData.logoUrl || logo;
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [failedLogoSource, setFailedLogoSource] = useState('');
  const [failedProfileImage, setFailedProfileImage] = useState('');
  const logoError = failedLogoSource === logoSource;
  const profileImageFailed = failedProfileImage === user?.image;

  const handleProfileImageError = () => {
    if (user?.image) setFailedProfileImage(user.image);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      setMobileMenuOpen(false);
    } catch (error) {
      console.error('Unable to sign out.', error);
      toast.error(error.message || 'Could not sign out. Please try again.');
    }
  };

  // Scroll handler
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Keyboard shortcut Ctrl + K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="w-full bg-[#030706] text-white font-sans fixed top-0 left-0 z-50 transition-all duration-300 select-none border-b border-emerald-950/40">
      
      {/* ---------------- MAIN HEADER NAVIGATION ---------------- */}
      <nav
        className={`w-full px-4 sm:px-6 lg:px-8 transition-all duration-300 ${
          scrolled
            ? 'py-3 bg-[#030706]/90 backdrop-blur-xl shadow-lg shadow-emerald-950/20'
            : 'py-4 bg-[#030706]'
        }`}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          
          {/* 1. LOGO SECTION */}
          <div className="flex items-center gap-8">
            <Link
              to="/home"
              aria-label="Investrade home"
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveDropdown(null);
              }}
              className="flex items-center gap-3 group relative"
            >
              {/* Green Theme Glow effect */}
              <div className="absolute -inset-2 bg-gradient-to-r from-emerald-600/30 to-green-500/10 rounded-full blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

              {!logoError ? (
                <img
                  src={logoSource}
                  alt={headerData.logoAlt || 'Investrade Logo'}
                  className="h-9 sm:h-10 w-auto object-contain transition-transform duration-300 group-hover:scale-105 relative z-10"
                  onError={() => setFailedLogoSource(logoSource)}
                />
              ) : (
                <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-2xl tracking-wide relative z-10">
                  <div className="bg-[#a3e635]/20 p-2 rounded-xl border border-emerald-500/40 text-emerald-400">
                    <TrendingUp className="w-6 h-6" />
                  </div>
                  <span>{headerData.fallbackBrandName || 'Investrade'}</span>
                </div>
              )}
            </Link>

            {/* 2. DESKTOP NAVIGATION LINKS */}
            <div className="hidden lg:flex items-center gap-1">
              {navigation.map((nav, idx) => (
                <div
                  key={idx}
                  className="relative"
                  onMouseEnter={() => setActiveDropdown(nav.name)}
                  onMouseLeave={() => setActiveDropdown(null)}
                >
                  {nav.type === 'link' ? (
                    nav.href?.startsWith('/') ? (
                      <Link
                        to={nav.href}
                        className="flex items-center gap-1.5 border-b-2 border-transparent px-4 py-2 text-sm font-medium text-gray-300 hover:text-[#a3e635] hover:border-[#a3e635] rounded-lg transition-all duration-200"
                      >
                        {nav.name}
                      </Link>
                    ) : (
                      <a
                        href={nav.href || '#'}
                        className="flex items-center gap-1.5 border-b-2 border-transparent px-4 py-2 text-sm font-medium text-gray-300 hover:text-[#a3e635] hover:border-[#a3e635] rounded-lg transition-all duration-200"
                      >
                        {nav.name}
                      </a>
                    )
                  ) : (
                    <button className="flex items-center gap-1.5 border-b-2 border-transparent px-4 py-2 text-sm font-medium text-gray-300 hover:text-[#a3e635] hover:border-[#a3e635] rounded-lg transition-all duration-200">
                      {nav.name}
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          activeDropdown === nav.name ? 'rotate-180 text-emerald-400' : 'text-gray-500'
                        }`}
                      />
                    </button>
                  )}

                  {/* SIMPLE DROPDOWN MENU */}
                  {nav.type === 'dropdown' && activeDropdown === nav.name && (
                    <div className="absolute top-full left-0 w-64 bg-[#06110a] border border-emerald-900/40 rounded-xl shadow-2xl p-2 z-50 backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 duration-200">
                      {nav.items.map((item, i) => {
                        const ItemLink = item.href?.startsWith('/') ? Link : 'a';
                        const linkProps = item.href?.startsWith('/')
                          ? { to: item.href }
                          : { href: item.href || '#' };
                        return (
                          <ItemLink
                            key={i}
                            {...linkProps}
                            onClick={() => setActiveDropdown(null)}
                            className="flex flex-col rounded-lg p-2.5 transition-transform duration-200 hover:translate-x-1 group/item"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-gray-200 group-hover/item:text-emerald-400 transition-colors">
                                {item.title}
                              </span>
                              {item.badge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#a3e635]/20 text-emerald-400 border border-emerald-500/30">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5">{item.desc}</p>
                          </ItemLink>
                        );
                      })}
                    </div>
                  )}

                  {/* MEGA MENU */}
                  {nav.type === 'mega' && activeDropdown === nav.name && (
                    <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-[600px] bg-[#06110a] border border-emerald-900/40 rounded-2xl shadow-2xl p-5 z-50 backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="grid grid-cols-3 gap-4">
                        <div className="col-span-2 grid grid-cols-2 gap-2">
                          {nav.items.map((item, i) => (
                            <a
                              key={i}
                              href="#"
                              className="p-3 rounded-xl border border-transparent hover:border-[#a3e635]/40 hover:-translate-y-0.5 transition-all group/mega"
                            >
                              <div className="text-sm font-semibold text-gray-200 group-hover/mega:text-emerald-400 transition-colors">
                                {item.title}
                              </div>
                              <div className="text-xs text-gray-400 mt-1 leading-snug">
                                {item.desc}
                              </div>
                            </a>
                          ))}
                        </div>

                        {/* Mega Menu Featured Card */}
                        {nav.featured && (
                          <div className="bg-gradient-to-br from-emerald-950/60 to-black p-4 rounded-xl border border-emerald-800/40 flex flex-col justify-between">
                            <div>
                              <div className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#a3e635]/20 text-emerald-400 border border-emerald-500/30 mb-2">
                                <Sparkles className="w-3 h-3 text-amber-300" /> FEATURED
                              </div>
                              <h4 className="text-sm font-bold text-white mb-1">
                                {nav.featured.title}
                              </h4>
                              <p className="text-xs text-gray-400 leading-relaxed">
                                {nav.featured.desc}
                              </p>
                            </div>
                            <a
                              href="#"
                              className="mt-3 inline-flex items-center text-xs font-semibold text-emerald-400 hover:text-emerald-300 gap-1 group/btn"
                            >
                              Explore Now
                              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 3. RIGHT CONTROLS & CTA */}
          <div className="flex items-center gap-3">
            {/* Command Search Trigger Button */}
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[#0b1a11] border border-emerald-900/50 hover:border-[#a3e635]/60 hover:text-white hover:shadow-[0_0_16px_rgba(163,230,53,0.12)] text-gray-400 rounded-lg transition-all text-xs"
            >
              <Search className="w-3.5 h-3.5 text-sky-400" />
              <span>Search market...</span>
              <kbd className="bg-black/60 text-[10px] text-emerald-500/80 px-1.5 py-0.5 rounded border border-emerald-900/60">
                Ctrl K
              </kbd>
            </button>

            {/* Language Selector */}
            <button className="hidden sm:flex items-center p-2 text-gray-400 hover:text-[#a3e635] hover:scale-110 hover:drop-shadow-[0_0_8px_rgba(163,230,53,0.55)] rounded-lg transition-all">
              <Globe className="w-4 h-4 text-sky-400" />
            </button>

            {!isLoading && (
              user ? (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    to="/edit-profile"
                    aria-label={`Edit profile for ${user.name || user.email}`}
                    className="flex min-w-0 max-w-[190px] items-center gap-2 rounded-xl border border-emerald-900/50 bg-[#07130c]/80 px-2 py-1.5 transition-colors hover:border-[#a3e635]/40"
                  >
                    {profileImageFailed ? (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#a3e635]/40 bg-[#a3e635]/10 text-xs font-bold text-[#bef264]">
                        {getUserInitials(user)}
                      </span>
                    ) : (
                      <ProfileAvatar
                        user={user}
                        onImageError={handleProfileImageError}
                        className="h-9 w-9 shrink-0"
                      />
                    )}
                    <span className="min-w-0 text-left leading-tight">
                      <span className="block truncate text-xs font-bold text-white">
                        {user.name || 'Investrade member'}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-gray-400">
                        {user.email}
                      </span>
                    </span>
                  </Link>
                  <Link
                    to={user.role === 'admin' ? '/admin/dashboard' : getDashboardPath(user)}
                    className="inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-[#a3e635] to-[#bef264] px-3.5 py-2 text-xs font-black text-black"
                  >
                    {user.role === 'admin' ? 'Admin Panel' : 'Dashboard'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="rounded-lg border border-emerald-800/60 px-3.5 py-2 text-xs font-bold text-gray-200 transition-colors hover:border-rose-400/50 hover:text-rose-300"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    to="/login"
                    aria-label="Open login page"
                    className="inline-flex items-center justify-center rounded-lg border border-emerald-800/60 bg-[#07130c] px-3.5 py-2 text-xs font-bold text-gray-200 transition-all duration-200 hover:border-[#a3e635]/60 hover:text-[#a3e635]"
                  >
                    <UserRound className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    aria-label="Open sign up page"
                    className="inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-[#a3e635] to-[#bef264] px-3.5 py-2 text-xs font-black text-black shadow-[0_8px_24px_rgba(163,230,53,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(163,230,53,0.32)]"
                  >
                    Sign Up
                  </Link>
                </div>
              )
            )}

            {/* Mobile Hamburger Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 text-gray-300 hover:text-[#a3e635] hover:scale-110 transition-transform"
            >
              {mobileMenuOpen
                ? <X className="w-6 h-6 text-rose-400" />
                : <Menu className="w-6 h-6 text-sky-300" />}
            </button>
          </div>
        </div>
      </nav>

      {/* ---------------- MOBILE RESPONSIVE DRAWER ---------------- */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#030706] border-b border-emerald-900/40 px-4 pt-2 pb-6 space-y-3 animate-in fade-in duration-200">
          {!isLoading && user ? (
            <div className="space-y-3">
              <Link
                to="/edit-profile"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-emerald-900/50 bg-[#07130c]/80 p-3"
              >
                {profileImageFailed ? (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#a3e635]/40 bg-[#a3e635]/10 text-sm font-bold text-[#bef264]">
                    {getUserInitials(user)}
                  </span>
                ) : (
                  <ProfileAvatar
                    user={user}
                    onImageError={handleProfileImageError}
                    className="h-11 w-11 shrink-0"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">
                    {user.name || 'Investrade member'}
                  </span>
                  <span className="block truncate text-xs text-gray-400">{user.email}</span>
                </span>
              </Link>
              <div className="grid grid-cols-2 gap-2">
              <Link
                to={user.role === 'admin' ? '/admin/dashboard' : getDashboardPath(user)}
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-2.5 text-sm font-black text-black"
              >
                {user.role === 'admin' ? 'Admin Panel' : 'Dashboard'}
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center justify-center rounded-xl border border-emerald-800/60 px-4 py-2.5 text-sm font-bold text-gray-200"
              >
                Sign out
              </button>
              </div>
            </div>
          ) : !isLoading && (
            <div className="grid grid-cols-2 gap-2">
            <Link
              to="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex items-center justify-center rounded-xl border border-emerald-800/60 bg-[#07130c] px-4 py-2.5 text-sm font-bold text-gray-200 transition-colors hover:border-[#a3e635]/60 hover:text-[#a3e635]"
            >
              <UserRound className="mr-2 h-4 w-4" aria-hidden="true" />
              Login
            </Link>
            <Link
              to="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-2.5 text-sm font-black text-black"
            >
              Sign Up
            </Link>
            </div>
          )}

          {/* Mobile Search Button */}
          <button
            onClick={() => {
              setSearchOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-[#0a1710] border border-emerald-900/50 rounded-xl text-gray-400 text-xs"
          >
            <span className="flex items-center gap-2">
              <Search className="w-4 h-4 text-sky-400" /> Search assets or items...
            </span>
            <kbd className="bg-black text-[10px] text-emerald-400 px-1.5 py-0.5 rounded">Ctrl K</kbd>
          </button>

          {/* Navigation Accordion */}
          <div className="space-y-1">
            {navigation.map((nav, idx) => (
              <div key={idx} className="border-b border-emerald-950/60 pb-1">
                {nav.type === 'link' ? (
                  nav.href?.startsWith('/') ? (
                    <Link
                      to={nav.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-2 px-3 text-sm font-semibold text-gray-300 hover:text-emerald-400"
                    >
                      {nav.name}
                    </Link>
                  ) : (
                    <a
                      href={nav.href || '#'}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-2 px-3 text-sm font-semibold text-gray-300 hover:text-emerald-400"
                    >
                      {nav.name}
                    </a>
                  )
                ) : (
                  <div>
                    <button
                      onClick={() => setActiveDropdown(activeDropdown === nav.name ? null : nav.name)}
                      className="w-full flex items-center justify-between py-2 px-3 text-sm font-semibold text-gray-300 hover:text-emerald-400"
                    >
                      {nav.name}
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          activeDropdown === nav.name ? 'rotate-180 text-emerald-400' : 'text-gray-500'
                        }`}
                      />
                    </button>

                    {activeDropdown === nav.name && (
                      <div className="pl-4 pr-2 py-2 space-y-2 bg-[#06110a] rounded-lg my-1">
                        {nav.items.map((item, i) => {
                          const ItemLink = item.href?.startsWith('/') ? Link : 'a';
                          const linkProps = item.href?.startsWith('/')
                            ? { to: item.href }
                            : { href: item.href || '#' };
                          return (
                            <ItemLink
                              key={i}
                              {...linkProps}
                              onClick={() => {
                                setMobileMenuOpen(false);
                                setActiveDropdown(null);
                              }}
                              className="block py-1.5 text-xs text-gray-300 hover:text-emerald-400"
                            >
                              <div className="font-semibold">{item.title}</div>
                              {item.desc && <div className="text-[10px] text-gray-500">{item.desc}</div>}
                            </ItemLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- COMMAND SEARCH MODAL OVERLAY ---------------- */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="w-full max-w-xl bg-[#06110a] border border-emerald-800/50 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input Bar */}
            <div className="flex items-center px-4 py-3 border-b border-emerald-900/40">
              <Search className="w-5 h-5 text-sky-400 mr-3" />
              <input
                type="text"
                autoFocus
                placeholder="Search coins, indices, features..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-white placeholder-gray-500 text-sm focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="p-1 text-gray-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Suggestions / Results */}
            <div className="p-4 space-y-3">
              <div className="text-[11px] font-semibold text-emerald-500/80 uppercase tracking-wider">
                Popular Searches
              </div>
              <div className="flex flex-wrap gap-2">
                {['Bitcoin Spot', 'Ethereum Futures', 'NVDA Stock', 'Gold Spot', '100x Leverage'].map((tag, i) => (
                  <button
                    key={i}
                    onClick={() => setSearchQuery(tag)}
                    className="px-3 py-1.5 rounded-lg bg-[#a3e635]/40 border border-emerald-900/40 hover:border-[#a3e635] hover:text-[#a3e635] hover:-translate-y-0.5 text-xs text-gray-300 transition-all"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-[#030805] px-4 py-2.5 border-t border-emerald-950 text-[11px] text-gray-500 flex justify-between items-center">
              <span>Press ESC to close</span>
              <span className="text-emerald-500/80">Investrade Market Engine</span>
            </div>
          </div>
        </div>
      )}

      {/* Marquee Animation Dynamic Style */}
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          display: flex;
          width: max-content;
          animation: marquee 30s linear infinite;
        }
      `}</style>
    </header>
  );
};

export default Header;