import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Quote,
  Sparkles,
  Star,
  Users
} from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAppContext } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/authContext.js';
import {
  createReview,
  deleteReview,
  getMyReviews,
  getPublicReviews,
  updateReview
} from '../../utils/reviewsApi.js';

const emptyDraft = { rating: 5, review: '' };
const accountRoleLabels = {
  admin: 'Admin',
  client: 'Client',
  team_member: 'Team Member',
  user: 'Client',
  vip_client: 'VIP Client'
};

const ReviewTickerCard = ({ review }) => (
  <article
    aria-label={`${review.name}, ${review.rating} out of 5 stars`}
    className="reviews-ticker-card"
  >
    <div className="flex items-start justify-between gap-5">
      <div className="flex gap-1" aria-label={`${review.rating} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-4 w-4 ${star <= review.rating ? 'fill-[#a3e635] text-[#a3e635]' : 'text-gray-700'}`}
          />
        ))}
      </div>
      <Quote aria-hidden="true" className="h-8 w-8 shrink-0 text-[#a3e635]/25" />
    </div>
    <p className="flex-1 text-sm leading-7 text-gray-200">
      “{review.review}”
    </p>
    <div className="flex items-center gap-3">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0b1b08] text-lg font-black text-[#a3e635]">
        {review.image ? (
          <img src={review.image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          review.name?.slice(0, 1).toUpperCase()
        )}
      </div>
      <div className="min-w-0">
        <h3 className="truncate text-sm font-extrabold text-white">{review.name}</h3>
        {review.role && <p className="mt-0.5 truncate text-xs font-semibold text-[#a3e635]">{review.role}</p>}
        {review.location && <p className="mt-0.5 truncate text-[11px] text-gray-500">{review.location}</p>}
      </div>
      <CheckCircle2 aria-label="Verified review" className="ml-auto h-4 w-4 shrink-0 text-[#a3e635]" />
    </div>
  </article>
);

const Reviews = () => {
  const { siteContent } = useAppContext();
  const { user, isLoading: authLoading } = useAuth();
  const data = siteContent.reviewsData || {};
  const [reviews, setReviews] = useState([]);
  const [myReviewState, setMyReviewState] = useState({ userId: '', review: null });
  const userId = user?._id || user?.id || '';
  const myReview = userId && myReviewState.userId === String(userId) ? myReviewState.review : null;
  const accountRole = `Investrade ${accountRoleLabels[user?.role] || 'Client'}`;
  const [draft, setDraft] = useState(emptyDraft);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const refreshReviews = useCallback(async () => {
    const result = await getPublicReviews();
    setReviews(result.reviews);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    getPublicReviews()
      .then((result) => {
        if (active) {
          setReviews(result.reviews);
          setError('');
        }
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Reviews could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [user?.name, user?.username, user?.email, user?.image, user?.country, user?.role]);

  useEffect(() => {
    let active = true;
    if (!userId || authLoading) return () => { active = false; };

    getMyReviews()
      .then((result) => {
        if (active) setMyReviewState({ userId: String(userId), review: result.reviews[0] || null });
      })
      .catch((loadError) => {
        if (active) toast.error(loadError.message || 'Your review could not be loaded.');
      });
    return () => { active = false; };
  }, [
    authLoading,
    userId,
    user?.name,
    user?.username,
    user?.email,
    user?.image,
    user?.country,
    user?.role
  ]);

  const openReviewForm = () => {
    setDraft(myReview
      ? { rating: myReview.rating, review: myReview.review }
      : emptyDraft);
    setFormOpen(true);
  };

  const handleSaveReview = async (event) => {
    event.preventDefault();
    const payload = {
      rating: Number(draft.rating),
      review: draft.review.trim()
    };
    if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
      toast.error('Choose a rating from 1 to 5 stars.');
      return;
    }
    if (payload.review.length < 10) {
      toast.error('Please write at least 10 characters for your review.');
      return;
    }

    setSaving(true);
    try {
      const result = myReview
        ? await updateReview(myReview.id, payload)
        : await createReview(payload);
      setMyReviewState({ userId: String(userId), review: result.review });
      setFormOpen(false);
      toast.success(result.message);
      try {
        await refreshReviews();
      } catch (refreshError) {
        console.error('Review was saved, but the public review list could not be refreshed.', refreshError);
        setError(refreshError.message || 'The public review list could not be refreshed.');
        toast.error('Your review was saved, but the public list could not be refreshed.');
      }
    } catch (saveError) {
      console.error('Unable to save client review.', saveError);
      toast.error(saveError.message || 'Your review could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!myReview || !window.confirm('Delete your review? This cannot be undone.')) return;
    setSaving(true);
    try {
      const result = await deleteReview(myReview.id);
      setMyReviewState({ userId: String(userId), review: null });
      setFormOpen(false);
      setDraft(emptyDraft);
      toast.success(result.message);
      try {
        await refreshReviews();
      } catch (refreshError) {
        console.error('Review was deleted, but the public review list could not be refreshed.', refreshError);
        setError(refreshError.message || 'The public review list could not be refreshed.');
        toast.error('Your review was deleted, but the public list could not be refreshed.');
      }
    } catch (deleteError) {
      console.error('Unable to delete client review.', deleteError);
      toast.error(deleteError.message || 'Your review could not be deleted.');
    } finally {
      setSaving(false);
    }
  };

  const averageRating = reviews.length
    ? (reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1)
    : '0.0';
  const heading = data.heading || 'Trusted by traders worldwide';

  return (
    <section className="relative w-full overflow-hidden bg-[#020602] px-4 py-20 font-sans text-white sm:px-6 lg:px-8">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[380px] w-[850px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#a3e635]/10 via-[#bef264]/[0.08] to-[#84cc16]/10 opacity-60" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] opacity-30 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />

      <div className="relative z-10 mx-auto max-w-6xl space-y-10">
        <header className="mx-auto max-w-2xl space-y-3 text-center">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#a3e635]/30 bg-[#a3e635]/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#a3e635]">
              <Sparkles className="h-3.5 w-3.5" />
              {data.badge || 'Client Feedback'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#a3e635]/40 bg-[#081b08] px-3.5 py-1.5 text-xs font-black text-white">
              <Users className="h-3.5 w-3.5 text-[#a3e635]" />
              {reviews.length} reviews
            </span>
          </div>
          <h2 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">
            {heading}
          </h2>
          <p className="text-xs text-gray-400 sm:text-sm">
            {data.subheading || 'Read feedback from Investrade clients and traders.'}
          </p>
          <div className="inline-flex items-center gap-2 text-sm text-amber-200" aria-label={`${averageRating} average rating out of 5`}>
            <span className="font-bold">{averageRating}</span>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star key={star} className={`h-4 w-4 ${Number(averageRating) >= star ? 'fill-current' : 'text-gray-600'}`} />
            ))}
            <span className="text-xs text-gray-400">average rating</span>
          </div>
        </header>

        <div className="mx-auto max-w-6xl">
          {loading ? (
            <p className="rounded-3xl border border-white/10 bg-[#040e04] p-10 text-center text-sm text-gray-400" role="status">
              Loading client reviews...
            </p>
          ) : error ? (
            <div className="rounded-3xl border border-rose-300/20 bg-[#040e04] p-8 text-center">
              <p className="text-sm text-rose-200" role="alert">{error}</p>
              <button type="button" onClick={() => { setLoading(true); refreshReviews().catch((loadError) => setError(loadError.message)).finally(() => setLoading(false)); }} className="mt-4 rounded-lg border border-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/5">
                Try again
              </button>
            </div>
          ) : reviews.length ? (
            <div
              className="reviews-ticker-viewport"
              role="region"
              aria-label="Client reviews ticker"
              aria-live="off"
              tabIndex={0}
            >
              <div
                className={`reviews-ticker-track${reviews.length > 1 ? ' reviews-ticker-moving' : ''}`}
                style={{ '--reviews-ticker-duration': `${Math.max(30, reviews.length * 5)}s` }}
              >
                {[0, ...(reviews.length > 1 ? [1] : [])].map((copy) => (
                  <div key={copy} className="reviews-ticker-group" aria-hidden={copy === 1 ? 'true' : undefined}>
                    {reviews.map((review) => (
                      <ReviewTickerCard key={`${copy}-${review.id}`} review={review} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-3xl border border-dashed border-[#a3e635]/20 bg-[#040e04] p-10 text-center text-sm text-gray-400">
              No reviews yet. Be the first to share your experience.
            </p>
          )}
        </div>

        <div className="mx-auto max-w-4xl rounded-2xl border border-white/[0.08] bg-[#080d0a]/90 p-5 sm:p-7">
          {authLoading ? (
            <p className="text-center text-xs text-gray-400" role="status">Checking your account...</p>
          ) : !user ? (
            <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
              <div>
                <h3 className="font-bold text-white">Share your experience</h3>
                <p className="mt-1 text-xs text-gray-400">Sign in to submit and manage your review.</p>
              </div>
              <Link to="/login" className="rounded-xl bg-[#a3e635] px-5 py-2.5 text-xs font-extrabold text-black hover:bg-[#bef264]">Sign in to review</Link>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-bold text-white">{myReview ? 'Your review' : 'Share your experience'}</h3>
                  <p className="mt-1 text-xs text-emerald-200">
                    {myReview ? 'Your review is published.' : `Posting as ${accountRole}.`}
                  </p>
                </div>
                {!formOpen && (
                  <div className="flex gap-2">
                    <button type="button" onClick={openReviewForm} className="rounded-xl border border-[#a3e635]/30 px-4 py-2.5 text-xs font-bold text-[#a3e635] hover:bg-[#a3e635]/10">
                      {myReview ? 'Edit review' : 'Write a review'}
                    </button>
                    {myReview && (
                      <button type="button" disabled={saving} onClick={handleDeleteReview} className="rounded-xl border border-rose-300/20 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50">
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
              {formOpen && (
                <form onSubmit={handleSaveReview} className="mt-5 space-y-4 border-t border-white/[0.08] pt-5">
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-gray-300">Your rating</span>
                    <div className="flex gap-1" role="radiogroup" aria-label="Choose a rating">
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <button key={rating} type="button" role="radio" aria-checked={Number(draft.rating) === rating} aria-label={`${rating} star${rating > 1 ? 's' : ''}`} onClick={() => setDraft((current) => ({ ...current, rating }))} className="rounded-md p-1 text-amber-300 hover:scale-110">
                          <Star className={`h-7 w-7 ${rating <= draft.rating ? 'fill-current' : 'text-gray-600'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="block space-y-1.5 text-xs font-semibold text-gray-300">
                    Your review
                    <textarea required minLength={10} maxLength={2000} rows={5} value={draft.review} onChange={(event) => setDraft((current) => ({ ...current, review: event.target.value }))} placeholder="Tell us about your experience with Investrade..." className="w-full resize-y rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-[#a3e635]/50" />
                    <span className="block text-right font-normal text-gray-500">{draft.review.length}/2000</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-white/5 disabled:opacity-50">Cancel</button>
                    <button type="submit" disabled={saving} className="rounded-xl bg-[#a3e635] px-5 py-2.5 text-xs font-extrabold text-black hover:bg-[#bef264] disabled:opacity-50">{saving ? 'Saving...' : myReview ? 'Save changes' : 'Submit review'}</button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default Reviews;
