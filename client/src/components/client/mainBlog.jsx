import { useState, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  BookOpen,
  Play
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext.jsx';

const MainBlog = () => {
  const { siteContent, blogsLoading, blogsError, refreshBlogs } = useAppContext();
  const { pathname } = useLocation();
  const blogs = siteContent.blogs;
  const [, setIsPaused] = useState(false);
  const sliderRef = useRef(null);
  const [searchText, setSearchText] = useState('');
  const isBlogsPage = pathname === '/blogs';
  const visibleBlogs = isBlogsPage
    ? blogs.filter((blog) => `${blog.title} ${blog.category} ${blog.shortDesc}`.toLowerCase().includes(searchText.trim().toLowerCase()))
    : blogs;

  // Manual Scroll Handlers
  const handleScrollLeft = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: -360, behavior: 'smooth' });
    }
  };

  const handleScrollRight = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: 360, behavior: 'smooth' });
    }
  };

  if (blogsLoading && !blogs.length) {
    return (
      <section className="bg-[#020602] px-4 py-20 text-center text-sm text-gray-400">
        Loading published blogs...
      </section>
    );
  }
  if (!blogs.length && !blogsError) {
    return (
      <section className="bg-[#020602] px-4 py-20 text-center text-sm text-gray-400">
        No blog posts have been published yet.
      </section>
    );
  }

  return (
    <section className="w-full bg-[#020602] text-white font-sans py-20 px-4 sm:px-6 lg:px-8 relative overflow-hidden select-none border-t border-[#a3e635]/20">
      
      {/* ---------------- 1. BACKGROUND GLOWS & GRID ---------------- */}
      <div className="absolute top-1/2 left-10 -translate-y-1/2 w-96 h-96 bg-[#a3e635]/10 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-[#84cc16]/10 rounded-full blur-[140px] pointer-events-none"></div>

      {/* Cyber Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30 pointer-events-none"></div>

      <div className="max-w-7xl mx-auto relative z-10 space-y-10">
        
        {/* ---------------- 2. HEADER & NAVIGATION BUTTONS ---------------- */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_15px_rgba(163,230,53,0.2)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>Market Research & Insights</span>
            </div>

            <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
              {isBlogsPage ? 'Investrade ' : 'Latest '}
              <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_25px_rgba(163,230,53,0.4)]">
                {isBlogsPage ? 'Blogs' : 'Investrade Blogs'}
              </span>
            </h2>

            <p className="text-gray-400 text-xs sm:text-sm max-w-xl">
              Explore published articles, trading strategies, and market analysis from the Investrade team.
            </p>
          </div>

          {/* Left / Right Control Arrows */}
          {!isBlogsPage && <div className="flex items-center gap-3 self-start sm:self-auto">
            <button
              onClick={handleScrollLeft}
              className="p-3 rounded-2xl bg-[#081806] hover:bg-[#a3e635] text-gray-300 hover:text-black border border-[#a3e635]/30 hover:border-[#a3e635] transition-all duration-300 shadow-md group cursor-pointer"
              aria-label="Scroll Left"
            >
              <ChevronLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
            </button>

            <button
              onClick={handleScrollRight}
              className="p-3 rounded-2xl bg-[#081806] hover:bg-[#a3e635] text-gray-300 hover:text-black border border-[#a3e635]/30 hover:border-[#a3e635] transition-all duration-300 shadow-md group cursor-pointer"
              aria-label="Scroll Right"
            >
              <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>}
        </div>

        {isBlogsPage && (
          <label className="block max-w-xl">
            <span className="sr-only">Search blog posts</span>
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search articles by title, category, or summary..."
              className="w-full rounded-2xl border border-[#a3e635]/25 bg-[#040e04] px-4 py-3 text-sm text-white outline-none placeholder:text-gray-500 focus:border-[#a3e635]/60"
            />
          </label>
        )}

        {blogsError && (
          <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
            <p>{blogsError}</p>
            <button type="button" onClick={() => void refreshBlogs().catch(() => {})} className="font-bold underline underline-offset-2">
              Retry
            </button>
          </div>
        )}

        {/* ---------------- 3. CONTINUOUS SMOOTH CAROUSEL SLIDER ---------------- */}
        <div
          className={`relative w-full py-4 ${isBlogsPage ? '' : 'overflow-x-auto scrollbar-none'}`}
          ref={sliderRef}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className={isBlogsPage ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3' : 'flex w-max items-center gap-6'}>
            {visibleBlogs.map((item) => (
              <Link
                key={item.id || item.slug}
                to={`/blog/${item.slug || item.id}`}
                className={`${isBlogsPage ? '' : 'w-[310px] shrink-0 sm:w-[350px]'} rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/20 hover:border-[#a3e635]/60 overflow-hidden backdrop-blur-xl transition-all duration-500 group hover:-translate-y-2 shadow-[0_15px_35px_rgba(0,0,0,0.8)] flex flex-col justify-between`}
              >
                <div>
                  {/* Image & Category Tag */}
                  <div className="h-48 w-full overflow-hidden relative">
                    {item.mediaType === 'video' ? (
                      item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={`${item.title} video thumbnail`}
                          loading="lazy"
                          className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-700"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-black/70 text-[#a3e635]">
                          <span className="flex items-center gap-2 rounded-full border border-[#a3e635]/40 bg-black/60 px-4 py-2 text-xs font-bold">
                            <Play className="h-4 w-4 fill-current" /> Video
                          </span>
                        </div>
                      )
                    ) : (
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                    )}
                    {item.mediaType === 'video' && item.thumbnailUrl && (
                      <span className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white">
                        <Play className="h-3 w-3 fill-current" /> Video
                      </span>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#040e04] via-transparent to-transparent opacity-80"></div>

                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-[#a3e635] text-[10px] font-extrabold border border-[#a3e635]/30">
                      {item.category}
                    </span>

                    {item.badge && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#a3e635] text-black text-[9px] font-black uppercase shadow-[0_0_10px_rgba(163,230,53,0.5)]">
                        {item.badge}
                      </span>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-gray-400 font-medium">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#a3e635]" /> {item.readTime}
                      </span>
                      <span>{item.publishDate}</span>
                    </div>

                    <h3 className="text-base font-extrabold text-white group-hover:text-[#a3e635] transition-colors leading-snug line-clamp-2">
                      {item.title}
                    </h3>

                    <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed">
                      {item.shortDesc}
                    </p>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-5 py-3.5 border-t border-[#a3e635]/15 bg-[#020802]/60 flex items-center justify-between text-xs text-gray-400">
                  <div className="flex items-center gap-2">
                    {item.author?.avatar ? (
                      <img
                        src={item.author.avatar}
                        alt={item.author.name || 'Blog author'}
                        className="w-6 h-6 rounded-lg object-cover border border-[#a3e635]/30"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/10 text-[9px] font-bold text-[#a3e635]">
                        {item.author?.name?.charAt(0)?.toUpperCase() || 'I'}
                      </span>
                    )}
                    <span className="font-bold text-gray-300 text-[11px] truncate max-w-[110px]">
                      {item.author?.name || 'Investrade'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1 text-gray-400">
                      <Heart className="w-3.5 h-3.5 text-[#a3e635]" /> {item.likesCount || 0}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#a3e635] group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
          {isBlogsPage && !blogsLoading && visibleBlogs.length === 0 && (
            <p className="rounded-2xl border border-dashed border-white/10 px-4 py-10 text-center text-sm text-gray-400">
              No articles match your search.
            </p>
          )}
        </div>

        {/* ---------------- 4. VIEW ALL BLOGS BUTTON ---------------- */}
        {!isBlogsPage && <div className="flex justify-center pt-2">
          <Link
            to="/blogs"
            className="inline-flex items-center gap-3 px-8 py-3.5 rounded-2xl bg-[#081806] hover:bg-[#a3e635]/10 border border-[#a3e635]/30 hover:border-[#a3e635]/60 text-gray-200 hover:text-white font-extrabold text-xs transition-all duration-300 backdrop-blur-md shadow-lg group cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#a3e635]" />
            <span>Explore All Research Articles</span>
            <ArrowRight className="w-4 h-4 text-[#a3e635] group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>}

      </div>

      <style>{`
        /* Hide scrollbar for Chrome, Safari and Opera */
        .scrollbar-none::-webkit-scrollbar {
          display: none;
        }
        /* Hide scrollbar for IE, Edge and Firefox */
        .scrollbar-none {
          -ms-overflow-style: none;  /* IE and Edge */
          scrollbar-width: none;  /* Firefox */
        }
      `}</style>
    </section>
  );
};

export default MainBlog;