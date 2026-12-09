import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { buildSiteSearchIndex, searchSiteIndex } from '../../utils/siteSearch.js';
import { getUserDisplayName } from '../../utils/userDisplay.js';
import { resolveSiteHref } from '../../utils/siteLinks.js';

const isSafeExternalHref = (href) => /^(https?:\/\/|mailto:|tel:)/i.test(href || '');

const getUserInitials = (user) => {
  const nameParts = getUserDisplayName(user, 'Investrade User')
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

const withServicesNavigation = (items) => {
  const servicesIndex = items.findIndex((item) => item.name?.trim().toLowerCase() === 'services');
  const servicesItem = servicesIndex === -1
    ? { name: 'Services', type: 'dropdown', items: [] }
    : items[servicesIndex];
  const serviceItems = servicesItem.type === 'dropdown' && Array.isArray(servicesItem.items)
    ? [...servicesItem.items]
    : [];
  const requiredItems = [
    {
      title: 'Trading Solutions',
      desc: 'Explore Investrade services and trading tools.',
      badge: 'NEW',
      href: '/services',
    },
    {
      title: 'Contact Us',
      desc: 'Speak with our support team.',
      href: '/contact',
    },
  ];

  requiredItems.forEach((requiredItem) => {
    if (!serviceItems.some((item) => item.href === requiredItem.href)) {
      serviceItems.push(requiredItem);
    }
  });

  const updatedServicesItem = { ...servicesItem, type: 'dropdown', items: serviceItems };
  return servicesIndex === -1
    ? [...items, updatedServicesItem]
    : items.map((item, index) => (index === servicesIndex ? updatedServicesItem : item));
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
  const {
    siteContent,
    products,
    productsLoading,
    academyCourses,
    academyCoursesLoading,
    vipMarkets,
    vipMarketsLoading,
    blogsLoading
  } = useAppContext();
  const navigate = useNavigate();
  const headerData = siteContent.headerData || {};
  const navigation = useMemo(() => withAboutNavigation(withServicesNavigation((siteContent.navigation || []).filter((item) => (
    item.href !== '/dashboard/products'
    && item.name?.trim().toLowerCase() !== 'my products'
  )))), [siteContent.navigation]);
  const logoSource = headerData.logoUrl || logo;
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [failedLogoSource, setFailedLogoSource] = useState('');
  const [failedProfileImage, setFailedProfileImage] = useState('');
  const searchIndex = useMemo(() => buildSiteSearchIndex({
    navigation,
    siteContent,
    products,
    academyCourses,
    vipMarkets
  }), [navigation, siteContent, products, academyCourses, vipMarkets]);
  const searchResults = useMemo(
    () => searchSiteIndex(searchIndex, searchQuery),
    [searchIndex, searchQuery]
  );
  const quickSearchItems = useMemo(() => searchIndex.filter((item) => (
    item.type === 'Page'
    && ['/products', '/academy', '/blogs', '/market-watch', '/community', '/vip-groups'].includes(item.path)
  )), [searchIndex]);
  const displayedSearchItems = searchQuery.trim() ? searchResults : quickSearchItems;
  const searchSourcesLoading = productsLoading || academyCoursesLoading || vipMarketsLoading || blogsLoading;
  const logoError = failedLogoSource === logoSource;
  const profileImageFailed = failedProfileImage === user?.image;

  const handleSearchSelection = (item) => {
    setSearchOpen(false);
    setSearchQuery('');
    setActiveSearchIndex(0);
    setMobileMenuOpen(false);
    navigate(item.path);
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown' && displayedSearchItems.length) {
      event.preventDefault();
      setActiveSearchIndex((current) => Math.min(current + 1, displayedSearchItems.length - 1));
    } else if (event.key === 'ArrowUp' && displayedSearchItems.length) {
      event.preventDefault();
      setActiveSearchIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter' && displayedSearchItems[activeSearchIndex]) {
      event.preventDefault();
      handleSearchSelection(displayedSearchItems[activeSearchIndex]);
    }
  };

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
    <header className="fixed inset-x-0 top-0 z-50 select-none font-sans text-white">
      
      {/* ---------------- MAIN HEADER NAVIGATION ---------------- */}
      <nav
        className="mx-auto w-full max-w-[1480px] px-3 pt-3 sm:px-5 lg:px-7"
      >
        <div className={`relative mx-auto grid min-h-14 max-w-[1440px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-full border border-white/10 px-4 py-2 shadow-xl backdrop-blur-xl transition-all duration-300 sm:px-6 ${
          scrolled ? 'bg-black/95 shadow-black/40' : 'bg-black/95 shadow-black/30'
        }`}>
          
          {/* 1. LOGO SECTION */}
          <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              to="/home"
              aria-label="Investrade home"
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveDropdown(null);
              }}
              className="relative flex shrink-0 items-center gap-3 group"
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
          </div>

            {/* 2. DESKTOP NAVIGATION LINKS */}
            <div className="col-start-2 row-start-1 hidden min-w-0 items-center justify-center gap-0 min-[1200px]:flex">
              {navigation.map((nav, idx) => (
                <div
                  key={idx}
                  className="relative"
                  onMouseEnter={() => setActiveDropdown(nav.name)}
                  onMouseLeave={() => setActiveDropdown(null)}
                >
                  {nav.type === 'link' ? (
                    resolveSiteHref(nav.href, nav.name)?.startsWith('/') ? (
                      <Link
                        to={resolveSiteHref(nav.href, nav.name)}
                        className="flex items-center gap-1 border-b-2 border-transparent px-2.5 py-2 text-[13px] font-semibold text-gray-200 transition-all duration-200 hover:border-[#a3e635] hover:text-[#a3e635] xl:px-3"
                      >
                        {nav.name}
                      </Link>
                    ) : isSafeExternalHref(resolveSiteHref(nav.href, nav.name)) ? (
                      <a
                        href={resolveSiteHref(nav.href, nav.name)}
                        className="flex items-center gap-1 border-b-2 border-transparent px-2.5 py-2 text-[13px] font-semibold text-gray-200 transition-all duration-200 hover:border-[#a3e635] hover:text-[#a3e635] xl:px-3"
                      >
                        {nav.name}
                      </a>
                    ) : (
                      <span aria-disabled="true" className="flex items-center gap-1 px-2.5 py-2 text-[13px] font-semibold text-gray-500 xl:px-3">
                        {nav.name}
                      </span>
                    )
                  ) : (
                    <button className="flex items-center gap-1 border-b-2 border-transparent px-2.5 py-2 text-[13px] font-semibold text-gray-200 transition-all duration-200 hover:border-[#a3e635] hover:text-[#a3e635] xl:px-3">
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
                        const itemHref = resolveSiteHref(item.href, item.title);
                        const isInternal = itemHref.startsWith('/');
                        if (!isInternal && !isSafeExternalHref(itemHref)) {
                          return (
                            <span key={i} aria-disabled="true" className="flex flex-col rounded-lg p-2.5 text-gray-500">
                              <span className="text-sm font-semibold">{item.title}</span>
                              <span className="mt-0.5 text-xs">{item.desc}</span>
                            </span>
                          );
                        }
                        const ItemLink = isInternal ? Link : 'a';
                        const linkProps = isInternal
                          ? { to: itemHref }
                          : { href: itemHref };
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
                          {nav.items.map((item, i) => {
                            const itemClassName = 'p-3 rounded-xl border border-transparent hover:border-[#a3e635]/40 hover:-translate-y-0.5 transition-all group/mega';
                            const itemHref = resolveSiteHref(item.href, item.title);
                            if (itemHref.startsWith('/')) {
                              return (
                                <Link key={i} to={itemHref} onClick={() => setActiveDropdown(null)} className={itemClassName}>
                                  <div className="text-sm font-semibold text-gray-200 group-hover/mega:text-emerald-400 transition-colors">{item.title}</div>
                                  <div className="text-xs text-gray-400 mt-1 leading-snug">{item.desc}</div>
                                </Link>
                              );
                            }
                            if (isSafeExternalHref(itemHref)) {
                              return (
                                <a key={i} href={itemHref} onClick={() => setActiveDropdown(null)} className={itemClassName}>
                                  <div className="text-sm font-semibold text-gray-200 group-hover/mega:text-emerald-400 transition-colors">{item.title}</div>
                                  <div className="text-xs text-gray-400 mt-1 leading-snug">{item.desc}</div>
                                </a>
                              );
                            }
                            return null;
                          })}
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
                            {resolveSiteHref(nav.featured.href, nav.featured.title).startsWith('/') ? (
                              <Link
                                to={resolveSiteHref(nav.featured.href, nav.featured.title)}
                                onClick={() => setActiveDropdown(null)}
                                className="mt-3 inline-flex items-center text-xs font-semibold text-emerald-400 hover:text-emerald-300 gap-1 group/btn"
                              >
                                Explore Now
                                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1" />
                              </Link>
                            ) : isSafeExternalHref(resolveSiteHref(nav.featured.href, nav.featured.title)) ? (
                              <a
                                href={resolveSiteHref(nav.featured.href, nav.featured.title)}
                                onClick={() => setActiveDropdown(null)}
                                className="mt-3 inline-flex items-center text-xs font-semibold text-emerald-400 hover:text-emerald-300 gap-1 group/btn"
                              >
                                Explore Now
                                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1" />
                              </a>
                            ) : (
                              <Link
                                to="/about"
                              onClick={() => setActiveDropdown(null)}
                              className="mt-3 inline-flex items-center text-xs font-semibold text-emerald-400 hover:text-emerald-300 gap-1 group/btn"
                            >
                              Explore Now
                              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1" />
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

          {/* 3. RIGHT CONTROLS & CTA */}
          <div className="col-start-3 row-start-1 flex shrink-0 items-center justify-self-end gap-2 sm:gap-2.5">
            {/* Command Search Trigger Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search market"
              className="hidden h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 text-gray-200 transition-all hover:border-white/30 hover:bg-white/10 hover:text-white sm:flex"
            >
              <Search className="h-4 w-4" />
              <span className="text-xs font-medium">Search</span>
            </button>

            {/* Language Selector */}
            <button
              type="button"
              aria-label="Language options"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-gray-300 transition-all hover:border-white/30 hover:bg-white/10 hover:text-white sm:flex"
            >
              <Globe className="h-4 w-4" />
            </button>

            {!isLoading && (
              user ? (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    to="/edit-profile"
                    aria-label={`Edit profile for ${getUserDisplayName(user)}`}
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
                        {getUserDisplayName(user)}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-gray-400">
                        {user.email}
                      </span>
                    </span>
                  </Link>
                  <Link
                    to={user.role === 'admin' ? '/admin/dashboard' : getDashboardPath(user)}
                    className="inline-flex items-center justify-center rounded-full bg-[#00e51b] px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-[#29f23d]"
                  >
                    {user.role === 'admin' ? 'Admin Panel' : 'Dashboard'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-gray-200 transition-colors hover:border-rose-400/50 hover:text-rose-300"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    to="/login"
                    aria-label="Open login page"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00e51b] px-4 py-2 text-xs font-bold text-black transition-all duration-200 hover:bg-[#29f23d]"
                  >
                    Sign in
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/signup"
                    aria-label="Open sign up page"
                    className="inline-flex items-center justify-center rounded-full px-2 py-2 text-xs font-semibold text-gray-200 transition-colors hover:text-white"
                  >
                    Sign up
                  </Link>
                </div>
              )
            )}

            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-100 transition-colors hover:bg-white/10 hover:text-[#a3e635] min-[1200px]:hidden"
            >
              {mobileMenuOpen
                ? <X className="h-5 w-5 text-[#a3e635]" />
                : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* ---------------- MOBILE RESPONSIVE DRAWER ---------------- */}
      {mobileMenuOpen && (
        <div id="mobile-navigation" className="mx-auto mt-2 max-w-[1440px] space-y-3 rounded-3xl border border-white/10 bg-black/98 px-4 pb-6 pt-3 shadow-xl backdrop-blur-xl animate-in fade-in duration-200 min-[1200px]:hidden">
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
                    {getUserDisplayName(user)}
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
                  resolveSiteHref(nav.href, nav.name)?.startsWith('/') ? (
                    <Link
                      to={resolveSiteHref(nav.href, nav.name)}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-2 px-3 text-sm font-semibold text-gray-300 hover:text-emerald-400"
                    >
                      {nav.name}
                    </Link>
                  ) : isSafeExternalHref(resolveSiteHref(nav.href, nav.name)) ? (
                    <a
                      href={resolveSiteHref(nav.href, nav.name)}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-2 px-3 text-sm font-semibold text-gray-300 hover:text-emerald-400"
                    >
                      {nav.name}
                    </a>
                  ) : (
                    <span aria-disabled="true" className="block py-2 px-3 text-sm font-semibold text-gray-500">
                      {nav.name}
                    </span>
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
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/80 px-4 pb-8 pt-20 backdrop-blur-md animate-in fade-in duration-200 sm:pt-24"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSearchOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search Investrade"
            className="flex max-h-[calc(100vh-7rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#050806] shadow-2xl shadow-black/60"
          >
            {/* Input Bar */}
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
              <Search className="h-5 w-5 shrink-0 text-[#a3e635]" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                aria-label="Search pages, products, courses, and blogs"
                aria-autocomplete="list"
                aria-controls="site-search-results"
                aria-activedescendant={displayedSearchItems[activeSearchIndex]
                  ? `site-search-result-${activeSearchIndex}`
                  : undefined}
                placeholder="Search pages, products, courses, articles..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActiveSearchIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-gray-500"
              />
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-4 pb-2 pt-4 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                {searchQuery.trim() ? 'Search results' : 'Quick access'}
              </div>
              {searchQuery.trim() && searchResults.length > 0 && (
                <span className="text-[11px] text-gray-500">
                  {searchResults.length} {searchResults.length === 1 ? 'result' : 'results'}
                </span>
              )}
            </div>

            {displayedSearchItems.length > 0 ? (
              <div
                id="site-search-results"
                role="listbox"
                aria-label={searchQuery.trim() ? 'Search results' : 'Quick access links'}
                className="max-h-[60vh] space-y-1 overflow-y-auto px-2 pb-3 sm:px-3"
              >
                {displayedSearchItems.map((item, index) => (
                  <button
                    key={item.id}
                    id={`site-search-result-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeSearchIndex === index}
                    onMouseEnter={() => setActiveSearchIndex(index)}
                    onClick={() => handleSearchSelection(item)}
                    className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors sm:px-4 ${
                      activeSearchIndex === index
                        ? 'bg-white/[0.08]'
                        : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/40 text-gray-300 group-hover:border-[#a3e635]/30 group-hover:text-[#a3e635]">
                      <Search className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-gray-100">{item.title}</span>
                        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400">
                          {item.type}
                        </span>
                      </span>
                      {item.description && (
                        <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-gray-400">
                          {item.description}
                        </span>
                      )}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#a3e635]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-5 pb-8 pt-4 text-sm text-gray-400">
                <p className="font-medium text-gray-200">
                  {searchSourcesLoading
                    ? 'Loading available site content...'
                    : `No results found for "${searchQuery.trim()}".`}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {searchSourcesLoading
                    ? 'Products, courses, and articles will appear as they load.'
                    : 'Try another title, category, or keyword.'}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-4 py-3 text-[10px] text-gray-500 sm:px-5">
              <span>
                {searchQuery.trim()
                  ? `${searchResults.length} matching ${searchResults.length === 1 ? 'item' : 'items'}`
                  : 'Search Investrade'}
              </span>
              <span className="hidden items-center gap-3 sm:flex">
                <span><kbd className="rounded border border-white/10 px-1 py-0.5 text-gray-300">↑</kbd> <kbd className="rounded border border-white/10 px-1 py-0.5 text-gray-300">↓</kbd> navigate</span>
                <span><kbd className="rounded border border-white/10 px-1 py-0.5 text-gray-300">Enter</kbd> open</span>
                <span><kbd className="rounded border border-white/10 px-1 py-0.5 text-gray-300">Esc</kbd> close</span>
              </span>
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