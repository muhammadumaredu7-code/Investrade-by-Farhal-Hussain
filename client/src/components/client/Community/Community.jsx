import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Heart,
  MessageSquare,
  Share2,
  Send,
  CheckCircle2,
  PlusCircle,
  Check,
  Upload,
  Image
} from 'lucide-react';
import toast from 'react-hot-toast';

import { useAppContext } from '../../../context/AppContext.jsx';
import { useAuth } from '../../../context/authContext.js';
import { getUserDisplayName } from '../../../utils/userDisplay.js';
import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import BlogThumbnailMedia from '../../BlogThumbnailMedia.jsx';
import CommunityPostMedia from '../../CommunityPostMedia.jsx';
import { getProductMediaType } from '../../../utils/productVideo.js';
import {
  getCommunityMediaType,
  getCommunityMediaValidationError,
  uploadCommunityMedia
} from '../../../utils/communityMedia.js';

const requestCommunityApi = async (path, options = {}) => {
  const response = await apiFetch(`${API_BASE_URL}/api/system-analytics/community${path}`, {
    credentials: 'include',
    ...options
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The community service returned an unreadable response.');
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'The community request could not be completed.');
  }
  return result;
};

const normalizeCommunityPost = (post) => ({
  ...post,
  id: post.id || post._id,
  mediaUrl: post.mediaUrl || post.image || '',
  mediaType: post.mediaType || (post.mediaUrl || post.image ? 'image' : ''),
  author: post.author || {},
  comments: Array.isArray(post.comments) ? post.comments : [],
  likesCount: Number(post.likesCount) || 0,
  isLiked: post.isLiked === true
});

const formatCommunityTime = (value, fallback = '') => {
  const date = new Date(value || '');
  if (!Number.isFinite(date.getTime())) return fallback || 'Recently';

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (elapsedSeconds < 60) return 'Just now';
  if (elapsedSeconds < 3600) return `${Math.floor(elapsedSeconds / 60)}m ago`;
  if (elapsedSeconds < 86400) return `${Math.floor(elapsedSeconds / 3600)}h ago`;
  if (elapsedSeconds < 604800) return `${Math.floor(elapsedSeconds / 86400)}d ago`;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date);
};

const Community = () => {
  const { siteContent } = useAppContext();
  const { user, isLoading: isAuthLoading } = useAuth();
  const data = siteContent.communityPage;
  const headingWords = (data?.heading?.trim() || 'Investrade Community').split(/\s+/);
  const highlightedHeadingWord = headingWords.pop();
  const headingPrefix = headingWords.join(' ');
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  
  // New Post Form State
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostCategory, setNewPostCategory] = useState('Technical Analysis');
  const [newPostMedia, setNewPostMedia] = useState(null);
  const [newPostMediaPreview, setNewPostMediaPreview] = useState('');
  const [newPostMediaUrl, setNewPostMediaUrl] = useState('');
  const [newPostMediaType, setNewPostMediaType] = useState('image');
  const [newPostThumbnailFile, setNewPostThumbnailFile] = useState(null);
  const [newPostThumbnailPreview, setNewPostThumbnailPreview] = useState('');
  const [newPostThumbnailUrl, setNewPostThumbnailUrl] = useState('');
  const [mediaUploadProgress, setMediaUploadProgress] = useState(0);
  const mediaInputRef = useRef(null);
  const thumbnailInputRef = useRef(null);
  const [isCreatingPost, setIsCreatingPost] = useState(false);

  // Comment Input States (keyed by postId)
  const [commentInputs, setCommentInputs] = useState({});

  // Active Comment Box Toggle (keyed by postId)
  const [openCommentBox, setOpenCommentBox] = useState({});

  // Share Toast Notification State
  const [copiedPostId, setCopiedPostId] = useState(null);
  const [pendingPostActions, setPendingPostActions] = useState({});

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => () => {
    if (newPostMediaPreview) URL.revokeObjectURL(newPostMediaPreview);
  }, [newPostMediaPreview]);

  useEffect(() => () => {
    if (newPostThumbnailPreview) URL.revokeObjectURL(newPostThumbnailPreview);
  }, [newPostThumbnailPreview]);

  const fetchPosts = useCallback(async () => {
    const result = await requestCommunityApi('/posts?limit=100');
    if (!Array.isArray(result.initialPosts)) {
      throw new Error('The community feed returned an invalid response.');
    }
    return result.initialPosts.map(normalizeCommunityPost);
  }, []);

  useEffect(() => {
    if (isAuthLoading) return undefined;
    let active = true;
    fetchPosts()
      .then((nextPosts) => {
        if (active) {
          setPosts(nextPosts);
          setPostsError('');
        }
      })
      .catch((error) => {
        if (active) setPostsError(error.message || 'Community posts could not be loaded.');
      })
      .finally(() => {
        if (active) setPostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthLoading, user?._id, user?.name, user?.username, user?.image, fetchPosts]);

  const refreshPosts = async () => {
    setPostsLoading(true);
    try {
      setPosts(await fetchPosts());
      setPostsError('');
    } catch (error) {
      setPostsError(error.message || 'Community posts could not be loaded.');
    } finally {
      setPostsLoading(false);
    }
  };

  useEffect(() => {
    if (postsLoading || !window.location.hash) return;
    let postId = window.location.hash.slice(1);
    try {
      postId = decodeURIComponent(postId);
    } catch {
      return;
    }
    window.requestAnimationFrame(() => {
      document.getElementById(postId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [posts, postsLoading]);

  if (!data) return null;

  const categories = ['All', 'Technical Analysis', 'PSX Discussion', 'Forex Signals', 'General Market'];

  // Handle New Post Creation
  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!['admin', 'team_member'].includes(user?.role)) {
      toast.error('Only team members and administrators can publish community posts.');
      return;
    }
    if (!newPostContent.trim()) return;

    setIsCreatingPost(true);
    setMediaUploadProgress(0);
    try {
      const uploadedMedia = newPostMedia
        ? await uploadCommunityMedia(newPostMedia, setMediaUploadProgress)
        : {};
      const uploadedThumbnail = newPostThumbnailFile
        ? await uploadCommunityMedia(newPostThumbnailFile, setMediaUploadProgress)
        : {};
      const mediaUrl = uploadedMedia.mediaUrl || newPostMediaUrl.trim();
      const mediaType = uploadedMedia.mediaType || newPostMediaType;
      const thumbnailUrl = mediaType === 'video'
        ? uploadedThumbnail.mediaUrl || newPostThumbnailUrl.trim()
        : '';
      const result = await requestCommunityApi('/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newPostContent.trim(),
          category: newPostCategory,
          ...(mediaUrl ? {
            mediaUrl,
            mediaType,
            mediaPublicId: uploadedMedia.mediaPublicId || '',
            thumbnailUrl,
            thumbnailPublicId: uploadedThumbnail.mediaPublicId || ''
          } : {})
        })
      });
      setPosts((current) => [normalizeCommunityPost(result.post), ...current]);
      setNewPostContent('');
      setNewPostMedia(null);
      setNewPostMediaPreview('');
      setNewPostMediaUrl('');
      setNewPostMediaType('image');
      setNewPostThumbnailFile(null);
      setNewPostThumbnailPreview('');
      setNewPostThumbnailUrl('');
      setMediaUploadProgress(0);
      if (mediaInputRef.current) mediaInputRef.current.value = '';
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
      toast.success('Your post has been published.');
    } catch (error) {
      toast.error(error.message || 'Your post could not be published.');
    } finally {
      setIsCreatingPost(false);
    }
  };

  const handleSelectPostMedia = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationError = getCommunityMediaValidationError(file);
    if (validationError) {
      toast.error(validationError);
      event.target.value = '';
      return;
    }
    const mediaType = getCommunityMediaType(file);
    setNewPostMediaPreview(URL.createObjectURL(file));
    setNewPostMedia(file);
    setNewPostMediaUrl('');
    setNewPostMediaType(mediaType);
    if (mediaType !== 'video') {
      setNewPostThumbnailFile(null);
      setNewPostThumbnailPreview('');
      setNewPostThumbnailUrl('');
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    }
    setMediaUploadProgress(0);
  };

  const handleChangePostMediaUrl = (mediaUrl) => {
    const mediaType = mediaUrl ? getProductMediaType(mediaUrl) : 'image';
    setNewPostMedia(null);
    setNewPostMediaPreview('');
    setNewPostMediaUrl(mediaUrl);
    setNewPostMediaType(mediaType);
    if (mediaType !== 'video') {
      setNewPostThumbnailFile(null);
      setNewPostThumbnailPreview('');
      setNewPostThumbnailUrl('');
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    }
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  };

  const handleSelectThumbnail = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationError = getCommunityMediaValidationError(file);
    if (validationError || !file.type.startsWith('image/')) {
      toast.error(validationError || 'Choose an image file for the video thumbnail.');
      event.target.value = '';
      return;
    }
    setNewPostThumbnailFile(file);
    setNewPostThumbnailPreview(URL.createObjectURL(file));
    setNewPostThumbnailUrl('');
  };

  const handleRemovePostMedia = () => {
    setNewPostMedia(null);
    setNewPostMediaPreview('');
    setNewPostMediaUrl('');
    setNewPostMediaType('image');
    setNewPostThumbnailFile(null);
    setNewPostThumbnailPreview('');
    setNewPostThumbnailUrl('');
    setMediaUploadProgress(0);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
  };

  const handleRemovePostThumbnail = () => {
    setNewPostThumbnailFile(null);
    setNewPostThumbnailPreview('');
    setNewPostThumbnailUrl('');
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
  };

  // Toggle Like Handler
  const handleToggleLike = async (post) => {
    if (!user) {
      toast.error('Sign in to like community posts.');
      return;
    }
    if (pendingPostActions[post.id]) return;

    setPendingPostActions((current) => ({ ...current, [post.id]: true }));
    try {
      const result = await requestCommunityApi(`/posts/${encodeURIComponent(post.id)}/like`, {
        method: post.isLiked ? 'DELETE' : 'PUT'
      });
      const updatedPost = normalizeCommunityPost(result.post);
      setPosts((current) => current.map((item) => item.id === updatedPost.id ? updatedPost : item));
    } catch (error) {
      toast.error(error.message || 'Your like could not be saved.');
    } finally {
      setPendingPostActions((current) => ({ ...current, [post.id]: false }));
    }
  };

  // Add Comment Handler
  const handleAddComment = async (postId, e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Sign in to comment on community posts.');
      return;
    }
    const text = commentInputs[postId]?.trim();
    if (!text) return;
    if (pendingPostActions[postId]) return;

    setPendingPostActions((current) => ({ ...current, [postId]: true }));
    try {
      const result = await requestCommunityApi(`/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const updatedPost = normalizeCommunityPost(result.post);
      setPosts((current) => current.map((post) => post.id === updatedPost.id ? updatedPost : post));
      setCommentInputs((current) => ({ ...current, [postId]: '' }));
      toast.success('Your comment has been posted.');
    } catch (error) {
      toast.error(error.message || 'Your comment could not be posted.');
    } finally {
      setPendingPostActions((current) => ({ ...current, [postId]: false }));
    }
  };

  const handleSharePost = async (post) => {
    const shareUrl = `${window.location.origin}/community#${encodeURIComponent(post.id)}`;
    try {
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Investrade Community',
            text: post.content.slice(0, 180),
            url: shareUrl
          });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      if (!navigator.clipboard?.writeText) {
        throw new Error('Sharing is unavailable in this browser.');
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopiedPostId(post.id);
      window.setTimeout(() => setCopiedPostId(null), 3000);
      toast.success('Post link copied.');
    } catch (error) {
      toast.error(error.message || 'The post link could not be shared.');
    }
  };

  // Filtered Posts
  const filteredPosts = activeCategory === 'All'
    ? posts
    : posts.filter((p) => p.category === activeCategory);
  const currentUserName = getUserDisplayName(user, 'Community Member');
  const canCreatePosts = ['admin', 'team_member'].includes(user?.role);

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-4xl mx-auto relative z-10 space-y-12">
          
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
              {headingPrefix && `${headingPrefix} `}
              <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(163,230,53,0.5)]">{highlightedHeadingWord}</span>
            </h1>

            <p className="text-gray-400 text-sm sm:text-base leading-relaxed">
              {data.subheading}
            </p>
          </div>

          {canCreatePosts && (
          <div className="p-6 sm:p-8 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-4">
            <div className="flex items-center gap-2 border-b border-[#a3e635]/20 pb-3">
              <PlusCircle className="w-5 h-5 text-[#a3e635]" />
              <h3 className="text-base font-black text-white">Share Your Trade Setup or Question</h3>
            </div>

            <p className="text-xs text-gray-400">
              Posting as <span className="font-bold text-white">{currentUserName}</span>
            </p>

            <form onSubmit={handleCreatePost} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <select
                  value={newPostCategory}
                  onChange={(e) => setNewPostCategory(e.target.value)}
                  aria-label="Post category"
                  disabled={isAuthLoading || isCreatingPost}
                  className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635] cursor-pointer disabled:opacity-50"
                >
                  <option value="Technical Analysis">Technical Analysis</option>
                  <option value="PSX Discussion">PSX Discussion</option>
                  <option value="Forex Signals">Forex Signals</option>
                  <option value="General Market">General Market</option>
                </select>
                <select
                  value={newPostMediaType}
                  onChange={(event) => {
                    const mediaType = event.target.value;
                    setNewPostMediaType(mediaType);
                    if (mediaType !== 'video') handleRemovePostThumbnail();
                  }}
                  aria-label="Media type"
                  disabled={Boolean(newPostMedia) || isAuthLoading || isCreatingPost}
                  className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a3e635] cursor-pointer disabled:opacity-50"
                >
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                  <option value="embed">Video provider / embed</option>
                  <option value="link">Other media link</option>
                </select>
              </div>

              <input
                type="url"
                value={newPostMediaUrl}
                onChange={(event) => handleChangePostMediaUrl(event.target.value)}
                placeholder="Optional public HTTPS image, video, audio, provider, or Drive URL"
                aria-label="Post media URL"
                disabled={isAuthLoading || isCreatingPost}
                className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#a3e635] disabled:opacity-50"
              />

              <textarea
                rows={3}
                required
                maxLength={10000}
                placeholder="What is your market bias today? Share entry levels, stop loss, or market news..."
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                disabled={isAuthLoading || isCreatingPost}
                className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl p-4 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#a3e635] disabled:opacity-50"
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1">
                <div className="w-full sm:flex-1 space-y-3">
                  <label className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#a3e635]/40 bg-[#081806] px-4 py-3 text-xs font-bold text-gray-200 transition-colors hover:border-[#a3e635] hover:text-[#a3e635] focus-within:ring-2 focus-within:ring-[#a3e635]/50 ${isAuthLoading || isCreatingPost ? 'pointer-events-none opacity-50' : ''}`}>
                    <Upload className="h-4 w-4 text-[#a3e635]" />
                    <span>{newPostMedia ? 'Choose a different file' : 'Upload image or video (optional)'}</span>
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                      onChange={handleSelectPostMedia}
                      disabled={isAuthLoading || isCreatingPost}
                      className="sr-only"
                    />
                  </label>

                  {(newPostMedia || newPostMediaUrl) && (
                    <div className="space-y-2 rounded-xl border border-[#a3e635]/20 bg-[#081806]/80 p-3">
                      <CommunityPostMedia
                        url={newPostMediaPreview || newPostMediaUrl}
                        title="Community post"
                        mediaType={newPostMediaType}
                        thumbnailUrl={newPostThumbnailPreview || newPostThumbnailUrl}
                        controls
                        showExternalLink
                        className="max-h-64 overflow-hidden rounded-lg bg-black"
                        mediaClassName="max-h-64 w-full object-contain"
                      />
                      {newPostMedia && (
                        <p className="truncate text-[11px] text-gray-400">
                          {newPostMedia.name} · {(newPostMedia.size / (1024 * 1024)).toFixed(1)} MB
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={handleRemovePostMedia}
                        disabled={isCreatingPost}
                        aria-label="Remove selected media"
                        className="rounded-lg border border-rose-300/15 px-3 py-1.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
                      >
                        Remove media
                      </button>
                    </div>
                  )}

                  {newPostMediaType === 'video' && (newPostMedia || newPostMediaUrl) && (
                    <div className="space-y-3 rounded-xl border border-[#a3e635]/20 bg-[#081806]/80 p-3">
                      <input
                        type="url"
                        value={newPostThumbnailUrl}
                        onChange={(event) => {
                          setNewPostThumbnailUrl(event.target.value);
                          setNewPostThumbnailFile(null);
                          setNewPostThumbnailPreview('');
                          if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
                        }}
                        placeholder="Optional video thumbnail HTTPS URL"
                        aria-label="Optional video thumbnail URL"
                        disabled={isAuthLoading || isCreatingPost}
                        className="w-full bg-[#040e04] border border-[#a3e635]/25 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#a3e635] disabled:opacity-50"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#a3e635]/25 px-3 py-2 text-[10px] font-bold text-gray-200 hover:text-[#a3e635]">
                          <Image className="h-3.5 w-3.5 text-[#a3e635]" />
                          {newPostThumbnailFile ? 'Choose a different thumbnail' : 'Upload optional thumbnail'}
                          <input
                            ref={thumbnailInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleSelectThumbnail}
                            disabled={isAuthLoading || isCreatingPost}
                            className="sr-only"
                          />
                        </label>
                        {(newPostThumbnailFile || newPostThumbnailUrl) && (
                          <button
                            type="button"
                            onClick={handleRemovePostThumbnail}
                            disabled={isCreatingPost}
                            className="rounded-lg border border-rose-300/15 px-2.5 py-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
                          >
                            Remove thumbnail
                          </button>
                        )}
                      </div>
                      {(newPostThumbnailFile || newPostThumbnailUrl) && (
                        <BlogThumbnailMedia
                          url={newPostThumbnailPreview || newPostThumbnailUrl}
                          title="Video thumbnail"
                          controls
                          showExternalLink
                          className="max-h-48 overflow-hidden rounded-lg bg-black"
                          mediaClassName="max-h-48 w-full object-contain"
                        />
                      )}
                      <p className="text-[10px] text-gray-500">
                        Optional JPG, PNG, WebP, or GIF; with no custom image, the video/provider preview is used.
                      </p>
                    </div>
                  )}

                  {isCreatingPost && (newPostMedia || newPostThumbnailFile) && (
                    <div role="status" className="space-y-1.5">
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-[#a3e635] transition-[width]" style={{ width: `${mediaUploadProgress}%` }} />
                      </div>
                      <p className="text-[11px] text-gray-400">
                        {mediaUploadProgress >= 100 ? 'Saving your post...' : `Uploading media ${mediaUploadProgress}%`}
                      </p>
                    </div>
                  )}

                  <p className="text-[10px] text-gray-500">Media URLs may be public HTTPS images, video, audio, provider, or external links. Uploads: JPG/PNG/WebP/GIF up to 10 MB; MP4/WebM/MOV up to 50 MB.</p>
                </div>

                <button
                  type="submit"
                  disabled={isAuthLoading || isCreatingPost}
                  className="w-full sm:w-auto px-8 py-2.5 rounded-xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] text-black font-extrabold text-xs flex items-center justify-center gap-2 hover:scale-105 transition-all shadow-[0_0_20px_rgba(163,230,53,0.4)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isCreatingPost ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/30 border-t-black" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{isCreatingPost ? ((newPostMedia || newPostThumbnailFile) && mediaUploadProgress < 100 ? 'Uploading...' : 'Publishing...') : 'Publish Post'}</span>
                </button>
              </div>
            </form>
          </div>
          )}

          {/* ---------------- 3. CATEGORY FILTERS ---------------- */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {categories.map((cat, idx) => (
              <button
                key={idx}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all duration-300 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-[#a3e635] text-black shadow-[0_0_20px_rgba(163,230,53,0.5)] scale-105'
                    : 'bg-[#040e04] text-gray-400 hover:text-white border border-[#a3e635]/20 hover:border-[#a3e635]/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* ---------------- 4. COMMUNITY POSTS FEED ---------------- */}
          <div className="space-y-6">
            {postsLoading && (
              <p role="status" className="rounded-2xl border border-[#a3e635]/20 bg-[#040e04]/80 px-5 py-4 text-center text-sm text-gray-300">
                Loading community posts...
              </p>
            )}
            {postsError && (
              <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-400/10 px-5 py-4 text-center text-sm text-red-200">
                <p>{postsError}</p>
                <button type="button" onClick={() => void refreshPosts()} className="mt-3 font-bold underline underline-offset-2">
                  Try again
                </button>
              </div>
            )}
            {!postsLoading && !postsError && filteredPosts.length === 0 && (
              <p className="rounded-2xl border border-[#a3e635]/20 bg-[#040e04]/80 px-5 py-8 text-center text-sm text-gray-400">
                No posts in this category yet. Be the first to share a setup.
              </p>
            )}
            {filteredPosts.map((post, index) => (
              <div
                key={post.id}
                id={post.id}
                className="p-6 sm:p-8 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/25 shadow-xl backdrop-blur-xl space-y-5 hover:border-[#a3e635]/50 transition-all"
              >
                {/* Author Info Bar */}
                <div className="flex items-center justify-between border-b border-[#a3e635]/15 pb-4">
                  <div className="flex items-center gap-3">
                    {post.author.avatar ? (
                      <img
                        src={post.author.avatar}
                        alt={post.author.name}
                        className="w-11 h-11 rounded-2xl object-cover border-2 border-[#a3e635]/40 shadow-md"
                      />
                    ) : (
                      <div aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#a3e635]/40 bg-[#a3e635]/10 font-black text-[#a3e635]">
                        {post.author.name?.charAt(0)?.toUpperCase() || 'T'}
                      </div>
                    )}
                    <div>
                      <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                        {post.author.name || 'Community Member'}
                        {post.author.isVerified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#a3e635] fill-black" />
                        )}
                      </h4>
                      <p className="text-[11px] text-[#a3e635] font-semibold">{post.author.role}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-[10px] font-black uppercase">
                      {post.category}
                    </span>
                    <div className="text-[10px] text-gray-500 font-bold mt-1">
                      {formatCommunityTime(post.createdAt, post.time)}
                    </div>
                  </div>
                </div>

                {/* Content Text */}
                <p className={`text-xs sm:text-sm leading-relaxed font-normal ${post.isUnavailable ? 'rounded-xl border border-amber-300/15 bg-amber-300/[0.04] px-4 py-3 text-amber-100' : 'text-gray-200'}`}>
                  {post.isUnavailable
                    ? 'This post is unavailable due to privacy and policy.'
                    : post.content}
                </p>

                {/* Optional Chart Image */}
                {!post.isUnavailable && post.mediaUrl && (
                  <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#a3e635]/20 bg-black shadow-lg">
                    <CommunityPostMedia
                      url={post.mediaUrl}
                      title={`Post shared by ${post.author.name || 'a community member'}`}
                      mediaType={post.mediaType}
                      thumbnailUrl={post.thumbnailUrl || ''}
                      loading={index < 2 ? 'eager' : 'lazy'}
                      fetchPriority={index === 0 ? 'high' : 'auto'}
                      controls
                      showExternalLink
                      className="h-full w-full"
                      mediaClassName="h-full w-full object-contain"
                    />
                  </div>
                )}

                {/* Actions Bar (Like, Comment, Share) */}
                {!post.isUnavailable && (
                  <div className="pt-4 border-t border-[#a3e635]/15 flex items-center justify-between text-xs font-bold text-gray-300">
                  <div className="flex items-center gap-4">
                    {/* Like Button */}
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post)}
                      disabled={pendingPostActions[post.id]}
                      aria-pressed={post.isLiked}
                      title={user ? (post.isLiked ? 'Unlike post' : 'Like post') : 'Sign in to like this post'}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl border transition-all cursor-pointer ${
                        post.isLiked
                          ? 'bg-[#a3e635] text-black border-[#a3e635] shadow-[0_0_15px_rgba(163,230,53,0.5)]'
                          : 'bg-[#081806] border-[#a3e635]/30 hover:border-[#a3e635] hover:text-[#a3e635]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.isLiked ? 'fill-black' : ''}`} />
                      <span>{post.likesCount} Likes</span>
                    </button>

                    {/* Toggle Comment Section */}
                    <button
                      onClick={() =>
                        setOpenCommentBox((prev) => ({
                          ...prev,
                          [post.id]: !prev[post.id]
                        }))
                      }
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#081806] border border-[#a3e635]/30 hover:border-[#a3e635] hover:text-[#a3e635] transition-all cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-[#a3e635]" />
                      <span>{post.comments.length} Comments</span>
                    </button>
                  </div>

                  {/* Share Button */}
                  <button
                    type="button"
                    onClick={() => void handleSharePost(post)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#081806] border border-[#a3e635]/30 hover:border-[#a3e635] hover:text-[#a3e635] transition-all cursor-pointer"
                  >
                    {copiedPostId === post.id ? (
                      <>
                        <Check className="w-4 h-4 text-[#a3e635]" />
                        <span className="text-[#a3e635]">Link Copied!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4 text-[#a3e635]" />
                        <span className="hidden sm:inline">Share</span>
                      </>
                    )}
                  </button>
                  </div>
                )}

                {/* Expandable Comments Section */}
                {!post.isUnavailable && openCommentBox[post.id] && (
                  <div className="pt-4 space-y-4 border-t border-[#a3e635]/10 animate-in fade-in duration-300">
                    
                    {/* Add Comment Form */}
                    <form
                      onSubmit={(e) => handleAddComment(post.id, e)}
                      className="space-y-3 bg-[#020602] p-4 rounded-2xl border border-[#a3e635]/20"
                    >
                      {user ? (
                        <>
                          <p className="text-[11px] text-gray-400">
                            Commenting as <span className="font-bold text-white">{currentUserName}</span>
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              required
                              maxLength={5000}
                              placeholder="Write a comment..."
                              value={commentInputs[post.id] || ''}
                              onChange={(e) =>
                                setCommentInputs((current) => ({
                                  ...current,
                                  [post.id]: e.target.value
                                }))
                              }
                              className="w-full bg-[#081806] border border-[#a3e635]/30 rounded-xl px-4 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#a3e635]"
                            />

                            <button
                              type="submit"
                              disabled={pendingPostActions[post.id]}
                              className="px-4 py-2 rounded-xl bg-[#a3e635] text-black font-extrabold text-xs flex items-center gap-1.5 hover:bg-[#84cc16] transition-colors cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{pendingPostActions[post.id] ? 'Sending...' : 'Reply'}</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-gray-400">
                          Sign in to join the discussion.{' '}
                          <Link to="/login" className="font-bold text-[#a3e635] underline underline-offset-2">Sign in</Link>
                        </p>
                      )}
                    </form>

                    {/* Comments List */}
                    <div className="space-y-3">
                      {post.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="p-3.5 rounded-2xl bg-[#081806]/80 border border-[#a3e635]/15 flex items-start gap-3"
                        >
                          {comment.userAvatar ? (
                            <img
                              src={comment.userAvatar}
                              alt={comment.userName}
                              className="w-8 h-8 rounded-xl object-cover border border-[#a3e635]/30 shrink-0"
                            />
                          ) : (
                            <div aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#a3e635]/30 bg-[#a3e635]/10 text-xs font-black text-[#a3e635]">
                              {comment.userName?.charAt(0)?.toUpperCase() || 'T'}
                            </div>
                          )}
                          <div className="flex-1 space-y-0.5">
                            <div className="flex items-center justify-between">
                              <h5 className="text-xs font-black text-white">{comment.userName}</h5>
                              <span className="text-[10px] text-gray-500">
                                {formatCommunityTime(comment.date, comment.time)}
                              </span>
                            </div>
                            <p className={`text-xs leading-relaxed ${comment.isUnavailable ? 'text-amber-100' : 'text-gray-300'}`}>
                              {comment.isUnavailable
                                ? 'This comment is unavailable due to privacy and policy.'
                                : comment.text}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                  </div>
                )}

              </div>
            ))}
          </div>

        </div>
      </main>

    </div>
  );
};

export default Community;