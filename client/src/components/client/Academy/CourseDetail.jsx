import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PlayCircle,
  Lock,
  Unlock,
  X,
  Heart,
  MessageSquare,
  Send,
  BookOpen,
  ArrowLeft,
  Video,
  CreditCard,
  Coins
} from 'lucide-react';



import { useAppContext } from '../../../context/AppContext.jsx';
import { useAuth } from '../../../context/authContext.js';
import { getUserDisplayName } from '../../../utils/userDisplay.js';
import { API_BASE_URL } from '../../../config/api.js';
import { startPaymentCheckout } from '../../../utils/paymentCheckout.js';

const CourseDetail = () => {
  const { id } = useParams();
  const {
    academyCourses,
    academyCoursesLoading,
    academyCoursesError,
    refreshAcademyCourses,
    courseEnrollments,
    courseEnrollmentsLoading,
    courseEnrollmentsError,
    refreshCourseEnrollments
  } = useAppContext();
  const { user, isLoading: authLoading } = useAuth();
  const course = academyCourses.find((item) => item.id === id);
  const courseEnrollment = courseEnrollments.find((enrollment) => enrollment.courseId === course?.id);
  const hasAccess = courseEnrollment && ['ACTIVE', 'COMPLETED'].includes(courseEnrollment.status);
  const enrollmentPending = courseEnrollment?.status === 'PENDING';
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [activeModuleIndex, setActiveModuleIndex] = useState(0);
  const [courseInteraction, setCourseInteraction] = useState(null);
  const [interactionRetryKey, setInteractionRetryKey] = useState(0);
  const [interactionErrorState, setInteractionErrorState] = useState(null);
  const [isLiking, setIsLiking] = useState(false);
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [commentText, setCommentText] = useState('');
  const currentUserId = user?.id || null;
  const currentInteraction = courseInteraction?.courseId === course?.id
    && courseInteraction?.userId === currentUserId ? courseInteraction : null;
  const interactionError = interactionErrorState?.courseId === course?.id
    && interactionErrorState?.userId === currentUserId ? interactionErrorState.message : '';
  const interactionLoading = Boolean(course && !currentInteraction && !interactionError);
  const liked = Boolean(currentInteraction?.likedByMe);
  const likeCount = Number(currentInteraction?.likesCount ?? course?.likesCount) || 0;
  const comments = Array.isArray(currentInteraction?.comments)
    ? currentInteraction.comments
    : Array.isArray(course?.comments) ? course.comments : [];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    if (!course?.id) return undefined;
    let active = true;
    const courseId = course.id;

    const loadInteractions = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/courses/${encodeURIComponent(courseId)}/interactions`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.interaction) {
          throw new Error(result.message || 'Course feedback could not be loaded.');
        }
        if (active) {
          setCourseInteraction({ courseId, userId: currentUserId, ...result.interaction });
        }
      } catch (error) {
        if (active) {
          setInteractionErrorState({
            courseId,
            userId: currentUserId,
            message: error.message || 'Course feedback could not be loaded.'
          });
        }
      }
    };

    void loadInteractions();
    return () => {
      active = false;
    };
  }, [course?.id, currentUserId, user?.name, user?.username, user?.image, interactionRetryKey]);

  if (!course) {
    return (
      <main className="min-h-screen bg-[#020602] px-4 pb-20 pt-32 text-white">
        <section className="mx-auto max-w-2xl rounded-3xl border border-[#a3e635]/20 bg-[#040e04]/90 p-8 text-center">
          <h1 className="text-xl font-bold">
            {academyCoursesLoading ? 'Loading course…' : academyCoursesError ? 'Academy is unavailable' : 'Course not found'}
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            {academyCoursesLoading
              ? 'Please wait while course details are loaded.'
              : academyCoursesError || 'This course may have been removed from the catalog.'}
          </p>
          {academyCoursesError && (
            <button type="button" onClick={() => void refreshAcademyCourses()} className="mt-5 min-h-10 rounded-xl border border-rose-200/20 px-4 text-xs font-bold text-rose-100 hover:bg-rose-300/10">
              Retry loading course
            </button>
          )}
          <Link to="/academy" className="mt-5 inline-flex min-h-10 items-center justify-center rounded-xl bg-[#a3e635] px-4 text-xs font-bold text-black">
            Back to Academy
          </Link>
        </section>
      </main>
    );
  }

  const openPaymentModal = () => {
    setCheckoutError('');
    setIsPaymentModalOpen(true);
  };

  const handlePaymentSubmit = async (paymentMethod) => {
    if (!user) {
      setCheckoutError('Sign in to create your Academy enrollment.');
      return;
    }

    setCheckoutError('');
    setIsProcessing(true);
    try {
      await startPaymentCheckout({
        itemType: 'course',
        itemId: course.id,
        paymentMethod
      });
    } catch (error) {
      setCheckoutError(error.message || 'Course enrollment could not be saved.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLikeToggle = async () => {
    if (!user) {
      toast.error('Sign in to like this course.');
      return;
    }
    if (isLiking) return;

    setIsLiking(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/courses/${encodeURIComponent(course.id)}/like`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liked: !liked })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.interaction) {
        throw new Error(result.message || 'Your course like could not be saved.');
      }
      setCourseInteraction({ courseId: course.id, userId: currentUserId, ...result.interaction });
    } catch (error) {
      toast.error(error.message || 'Your course like could not be saved.');
    } finally {
      setIsLiking(false);
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    const trimmedComment = commentText.trim();
    if (!trimmedComment || isPostingComment) return;

    setIsPostingComment(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/courses/${encodeURIComponent(course.id)}/comments`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: trimmedComment })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.interaction) {
        throw new Error(result.message || 'Your comment could not be posted.');
      }
      setCourseInteraction({ courseId: course.id, userId: currentUserId, ...result.interaction });
      setCommentText('');
      toast.success('Your comment has been posted.');
    } catch (error) {
      toast.error(error.message || 'Your comment could not be posted.');
    } finally {
      setIsPostingComment(false);
    }
  };

  // Helper function to render embed frame for YouTube, Drive, Instagram, TikTok
  const renderVideoEmbed = (url) => {
    if (!url) return null;

    // Google Drive Conversion
    let embedSrc = url;
    if (url.includes('drive.google.com') && !url.includes('/preview')) {
      embedSrc = url.replace(/\/view.*$/, '/preview');
    }

    return (
      <div className="aspect-video w-full bg-black rounded-3xl overflow-hidden border border-[#a3e635]/30 shadow-2xl relative z-10">
        <iframe
          src={embedSrc}
          title={course.title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        ></iframe>
      </div>
    );
  };

  const currentModule = course.modules[activeModuleIndex] || course.modules[0];

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        <div className="max-w-6xl mx-auto relative z-10 space-y-10">
          
          {/* Back Navigation */}
          <Link
            to="/academy"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#040e04] border border-[#a3e635]/20 text-xs font-bold text-gray-300 hover:text-white hover:border-[#a3e635]/50 transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-[#a3e635]" />
            <span>Back to Academy Catalog</span>
          </Link>

          {/* ---------------- 1. COURSE HEADER & PURCHASE STATE BAR ---------------- */}
          <div className="p-8 sm:p-10 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-black uppercase">
                  {course.category}
                </span>
                <span className="text-xs text-gray-400 font-bold">{course.level}</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-snug">
                {course.title}
              </h1>

              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                {course.shortDesc}
              </p>
            </div>

            {/* Price & Purchase Action Box */}
            <div className="p-6 rounded-2xl bg-[#081806] border border-[#a3e635]/30 text-center space-y-4 shrink-0">
              <div>
                <div className="text-[10px] text-gray-400 font-bold uppercase">Course Price</div>
                <div className="text-2xl font-black text-[#a3e635]">{course.pricePKR}</div>
                <div className="text-xs text-gray-400 font-bold">({course.priceUSD})</div>
              </div>

              {hasAccess ? (
                <div className="px-6 py-3 rounded-xl bg-[#a3e635]/20 text-[#a3e635] border border-[#a3e635]/40 text-xs font-extrabold flex items-center gap-2">
                  <Unlock className="w-4 h-4" />
                  <span>UNLOCKED & ENROLLED</span>
                </div>
              ) : enrollmentPending ? (
                <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-5 py-3 text-xs font-bold text-amber-100">
                  Enrollment awaiting review
                </div>
              ) : courseEnrollmentsLoading || authLoading ? (
                <div role="status" className="rounded-xl border border-white/10 px-5 py-3 text-xs text-gray-400">
                  Checking enrollment…
                </div>
              ) : courseEnrollmentsError ? (
                <div role="alert" className="space-y-2 text-xs text-rose-200">
                  <p>{courseEnrollmentsError}</p>
                  <button type="button" onClick={() => void refreshCourseEnrollments()} className="rounded-lg border border-rose-200/20 px-3 py-2 font-bold hover:bg-rose-300/10">
                    Retry
                  </button>
                </div>
              ) : user ? (
                <button
                  type="button"
                  onClick={openPaymentModal}
                  className="w-full px-8 py-3.5 rounded-xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-xs shadow-[0_0_20px_rgba(163,230,53,0.5)] hover:scale-105 transition-all cursor-pointer"
                >
                  ENROLL IN DEMO MODE
                </button>
              ) : (
                <Link
                  to="/login"
                  className="block w-full rounded-xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] px-8 py-3.5 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(163,230,53,0.5)] transition-all hover:scale-105"
                >
                  SIGN IN TO ENROLL
                </Link>
              )}
              <p className="text-[10px] text-gray-500">Demo enrollment only. No real payment is processed.</p>
            </div>
          </div>

          {/* ---------------- 2. VIDEO PLAYER & LECTURES LIST ---------------- */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Left: Video Player */}
            <div className="lg:col-span-8 space-y-4">
              {hasAccess ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-[#040e04] border border-[#a3e635]/30 flex items-center justify-between text-xs font-extrabold text-white">
                    <span className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-[#a3e635]" />
                      Currently Playing: {currentModule?.title}
                    </span>
                    <span className="text-[10px] font-bold text-[#a3e635] uppercase">
                      HD Stream Active
                    </span>
                  </div>

                  {renderVideoEmbed(currentModule?.videoUrl)}
                </div>
              ) : (
                <div className="relative rounded-3xl overflow-hidden border border-[#a3e635]/30 shadow-2xl group">
                  <img
                    src={course.thumbnail}
                    alt={course.title}
                    className="w-full h-[380px] object-cover filter blur-sm brightness-50"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-3 z-10">
                    <Lock className="w-12 h-12 text-[#a3e635] animate-bounce" />
                    <h3 className="text-xl font-black text-white">Lectures Are Locked</h3>
                    <p className="text-xs text-gray-300 max-w-sm">
                      Please enroll in the course to unlock HD video streams, source codes, and direct instructor Q&A.
                    </p>
                    <button
                      onClick={openPaymentModal}
                      className="px-6 py-2.5 rounded-xl bg-[#a3e635] text-black font-extrabold text-xs shadow-lg hover:scale-105 transition-transform cursor-pointer"
                    >
                      Enroll Now To Watch
                    </button>
                  </div>
                </div>
              )}

              {/* Like Button & Interactive Counter */}
              <div className="p-4 rounded-2xl bg-[#040e04] border border-[#a3e635]/20 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  aria-pressed={liked}
                  disabled={!user || authLoading || isLiking}
                  onClick={handleLikeToggle}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                    liked
                      ? 'bg-[#a3e635] text-black border-[#a3e635] shadow-[0_0_15px_rgba(163,230,53,0.5)]'
                      : 'bg-[#081806] text-gray-300 border-[#a3e635]/30 hover:border-[#a3e635] hover:text-[#a3e635]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <Heart className={`w-4 h-4 ${liked ? 'fill-black' : ''}`} />
                  <span>{isLiking ? 'Saving…' : `${likeCount} Likes`}</span>
                </button>

                {!authLoading && !user && (
                  <Link to="/login" className="text-xs font-semibold text-[#a3e635] hover:underline">
                    Sign in to like or comment
                  </Link>
                )}

                <div className="text-xs text-gray-400 font-bold sm:text-right">
                  {comments.length} Discussion Comments
                </div>
              </div>
            </div>

            {/* Right: Modules & Playlist */}
            <div className="lg:col-span-4 space-y-4">
              <div className="p-5 rounded-3xl bg-[#040e04] border border-[#a3e635]/30 space-y-4">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#a3e635]" />
                  Course Content ({course.modules.length} Modules)
                </h3>

                <div className="space-y-2">
                  {course.modules.map((mod, idx) => (
                    <button
                      key={idx}
                      onClick={() => hasAccess && setActiveModuleIndex(idx)}
                      disabled={!hasAccess}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                        activeModuleIndex === idx && hasAccess
                          ? 'bg-[#a3e635]/20 border-[#a3e635] text-white shadow-md'
                          : 'bg-[#081806] border-[#a3e635]/20 text-gray-300 hover:border-[#a3e635]/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <PlayCircle className={`w-4 h-4 ${activeModuleIndex === idx && hasAccess ? 'text-[#a3e635]' : 'text-gray-500'}`} />
                        <span className="text-xs font-extrabold line-clamp-1">{mod.title}</span>
                      </div>

                      {hasAccess ? (
                        <Unlock className="w-3.5 h-3.5 text-[#a3e635] shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-gray-600 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* ---------------- 3. LIKE & COMMENT DISCUSSION SECTION ---------------- */}
          <div className="space-y-8 bg-[#040e04]/90 border border-[#a3e635]/30 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
            <h3 className="text-2xl font-black text-white flex items-center gap-2">
              <MessageSquare className="w-6 h-6 text-[#a3e635]" />
              Student Feedback & Discussion ({comments.length})
            </h3>

            {interactionError && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-rose-200">{interactionError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setCourseInteraction(null);
                    setInteractionErrorState(null);
                    setInteractionRetryKey((current) => current + 1);
                  }}
                  className="min-h-10 shrink-0 rounded-lg border border-rose-200/20 px-4 text-xs font-semibold text-rose-100 hover:bg-rose-300/10"
                >
                  Retry
                </button>
              </div>
            )}
            {interactionLoading && (
              <p role="status" className="text-xs text-gray-400">Refreshing course feedback…</p>
            )}

            {authLoading ? (
              <p role="status" className="text-xs text-gray-400">Checking your account…</p>
            ) : user ? (
              <form onSubmit={handleCommentSubmit} className="space-y-4 bg-[#020602] p-5 rounded-2xl border border-[#a3e635]/20">
                <div className="flex items-center gap-3">
                  {user.image ? (
                    <img src={user.image} alt="" className="h-9 w-9 rounded-xl border border-[#a3e635]/30 object-cover" />
                  ) : (
                    <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#a3e635]/30 bg-[#a3e635]/10 text-xs font-bold text-[#a3e635]">
                      {getUserDisplayName(user, 'Student').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <p className="text-xs text-gray-400">
                    Commenting as <span className="font-bold text-white">{getUserDisplayName(user, 'Student')}</span>
                  </p>
                </div>

                <label htmlFor="course-comment" className="sr-only">Your course comment</label>
                <textarea
                  id="course-comment"
                  rows="3"
                  required
                  maxLength={2000}
                  placeholder="Ask a question or share your course feedback…"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl p-4 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#a3e635]"
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[11px] text-gray-500">{commentText.length}/2,000 characters</span>
                  <button
                    type="submit"
                    disabled={isPostingComment || !commentText.trim()}
                    className="min-h-10 px-6 py-2.5 rounded-xl bg-[#a3e635] hover:bg-[#84cc16] text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_0_15px_rgba(163,230,53,0.4)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isPostingComment ? 'Posting…' : 'Post comment'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#a3e635]/20 bg-[#020602] p-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-300">Sign in to join the course discussion.</p>
                <Link to="/login" className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#a3e635] px-5 text-xs font-extrabold text-black hover:bg-[#84cc16]">
                  Sign in
                </Link>
              </div>
            )}

            {/* Comments List */}
            <div className="space-y-4">
              {comments.length === 0 ? (
                <p className="rounded-2xl border border-white/[0.08] bg-[#081806]/40 px-4 py-8 text-center text-sm text-gray-500">
                  No comments yet. Start the conversation.
                </p>
              ) : comments.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl bg-[#081806]/60 border border-[#a3e635]/15 flex items-start gap-3">
                  {c.userAvatar ? (
                    <img src={c.userAvatar} alt="" className="w-10 h-10 rounded-xl object-cover border border-[#a3e635]/30 shrink-0" />
                  ) : (
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#a3e635]/30 bg-[#a3e635]/10 text-xs font-bold text-[#a3e635]">
                      {(c.userName || 'S').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-extrabold text-white">{c.userName}</h5>
                      <time dateTime={c.createdAt || undefined} className="text-[10px] text-gray-500 font-bold">
                        {c.createdAt && !Number.isNaN(new Date(c.createdAt).getTime())
                          ? new Date(c.createdAt).toLocaleString()
                          : c.date || 'Recently'}
                      </time>
                    </div>
                    <p className="text-xs text-gray-300 leading-relaxed">{c.comment}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </main>

      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-lg rounded-3xl bg-[#040e04] border border-[#a3e635]/40 p-6 sm:p-8 shadow-[0_0_60px_rgba(163,230,53,0.3)] space-y-6">
            <div className="flex items-center justify-between border-b border-[#a3e635]/20 pb-4">
              <div>
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-[10px] font-black uppercase">
                  Demo Enrollment
                </span>
                <h3 className="text-xl font-black text-white mt-1">{course.title}</h3>
                <p className="text-sm font-bold text-[#a3e635] mt-1">Listed price: {course.pricePKR} ({course.priceUSD})</p>
              </div>
              <button
                type="button"
                aria-label="Close checkout"
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-2 rounded-xl bg-[#081806] text-gray-400 hover:text-white border border-[#a3e635]/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-cyan-300/25 bg-cyan-300/[0.06] p-4">
              <p className="text-sm font-bold text-cyan-100">Choose a secure payment provider</p>
              <p className="mt-2 text-xs leading-relaxed text-gray-300">
                Normal payment uses Safepay. Crypto payment uses Binance Pay. You will be redirected to the selected provider.
              </p>
            </div>
            {checkoutError && (
              <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/[0.06] p-3 text-xs text-rose-200">
                {checkoutError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handlePaymentSubmit('normal')}
                disabled={isProcessing}
                className="flex min-h-24 items-center gap-3 rounded-2xl border border-[#a3e635]/30 bg-[#081806] p-4 text-left transition hover:border-[#a3e635] disabled:opacity-60"
              >
                <CreditCard className="h-6 w-6 shrink-0 text-[#a3e635]" />
                <span>
                  <span className="block text-sm font-black text-white">Normal payment</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-gray-400">Card / bank payment through Safepay</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handlePaymentSubmit('crypto')}
                disabled={isProcessing}
                className="flex min-h-24 items-center gap-3 rounded-2xl border border-cyan-300/30 bg-cyan-300/[0.06] p-4 text-left transition hover:border-cyan-300 disabled:opacity-60"
              >
                <Coins className="h-6 w-6 shrink-0 text-cyan-300" />
                <span>
                  <span className="block text-sm font-black text-white">Pay with crypto</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-gray-400">USDT payment through Binance Pay</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CourseDetail;