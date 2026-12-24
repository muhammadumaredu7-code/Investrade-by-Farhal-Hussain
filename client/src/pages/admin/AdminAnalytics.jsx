import { useCallback, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  Download,
  FileText,
  Image,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X
} from 'lucide-react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import dummyData from '../../assets/dummyData.json';
import { contentIconMap, getContentIcon } from '../../components/client/ContentIcons.jsx';
import BlogThumbnailMedia from '../../components/BlogThumbnailMedia.jsx';
import CommunityPostMedia from '../../components/CommunityPostMedia.jsx';
import { API_BASE_URL } from '../../config/api.js';
import { useAppContext } from '../../context/AppContext.jsx';
import {
  getBlogMediaValidationError,
  isBlogVideoEmbedUrl,
  normalizeBlogVideoUrl,
  uploadBlogMedia
} from '../../utils/blogMedia.js';
import { requestBlogApi } from '../../utils/blogApi.js';
import {
  createAdminReview,
  deleteAdminReview,
  getAdminReviews,
  updateAdminReview
} from '../../utils/reviewsApi.js';
import {
  getCommunityMediaValidationError,
  uploadCommunityMedia
} from '../../utils/communityMedia.js';
import { getProductMediaType } from '../../utils/productVideo.js';

const iconOptions = contentIconMap;

const imageFieldPattern = /image|avatar|mediaurl|logo/i;
const iconFieldPattern = /(^|[.])icon$/i;
const communityCategories = ['Technical Analysis', 'PSX Discussion', 'Forex Signals', 'General Market'];

const requestCommunityManagementApi = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}/api/system-analytics/community${path}`, {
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

const compressImage = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Unable to read this image file.'));
  reader.onload = () => {
    const image = new window.Image();
    image.onerror = () => reject(new Error('This image could not be decoded.'));
    image.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Image processing is not supported by this browser.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = 0.82;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 520_000 && quality > 0.42) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 520_000) {
        reject(new Error('This image is too large after compression. Choose a smaller image.'));
        return;
      }
      resolve(dataUrl);
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

const IconPicker = ({ value, onChange }) => {
  const IconPreview = iconOptions[value] || Sparkles;
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
        <IconPreview className="h-5 w-5" />
      </span>
      <select
        value={iconOptions[value] ? value : 'Sparkles'}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
      >
        {Object.keys(iconOptions).map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>
  );
};

const ImageFieldEditor = ({ value, onChange }) => {
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error('Choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Choose an image smaller than 8 MB.');
      return;
    }
    setUploading(true);
    try {
      onChange(await compressImage(file));
      toast.success('Image uploaded and optimized.');
    } catch (error) {
      console.error('Unable to process content image.', error);
      toast.error(error.message || 'Image could not be processed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Paste an image URL or upload an image"
        className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
      />
      {value && (
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-black/20 p-2.5">
          <img src={value} alt="Content preview" className="h-16 w-20 rounded-lg object-cover" />
          <span className="min-w-0 break-all text-[10px] text-gray-500">{value.startsWith('data:') ? 'Optimized uploaded image' : value}</span>
          <button type="button" onClick={() => onChange('')} className="ml-auto shrink-0 rounded-lg border border-rose-300/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10">
            Remove
          </button>
        </div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15">
        <Image className="h-4 w-4" />
        {uploading ? 'Optimizing image...' : 'Upload image'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} onChange={handleUpload} className="sr-only" />
      </label>
      <p className="text-[10px] leading-relaxed text-gray-500">JPG, PNG, WebP, or GIF up to 8 MB. Uploaded images are resized/compressed for browser storage.</p>
    </div>
  );
};

const CommunityMediaFieldEditor = ({
  value,
  mediaType,
  mediaPublicId,
  thumbnailUrl,
  thumbnailPublicId,
  onChange,
  onUploadingChange
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleMediaUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = getCommunityMediaValidationError(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setUploading(true);
    onUploadingChange(true);
    setUploadProgress(0);
    try {
      const media = await uploadCommunityMedia(file, setUploadProgress);
      onChange({
        ...media,
        thumbnailUrl: media.mediaType === 'video' ? thumbnailUrl : '',
        thumbnailPublicId: media.mediaType === 'video' ? thumbnailPublicId : ''
      });
      toast.success('Community media uploaded to Cloudinary.');
    } catch (error) {
      console.error('Unable to upload community media.', error);
      toast.error(error.message || 'Community media could not be uploaded.');
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  const handleThumbnailUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = getCommunityMediaValidationError(file);
    if (validationError || !file.type.startsWith('image/')) {
      toast.error(validationError || 'Choose an image file for the video thumbnail.');
      return;
    }

    setUploading(true);
    onUploadingChange(true);
    setUploadProgress(0);
    try {
      const thumbnail = await uploadCommunityMedia(file, setUploadProgress);
      onChange({
        mediaUrl: value,
        mediaType,
        mediaPublicId,
        thumbnailUrl: thumbnail.mediaUrl,
        thumbnailPublicId: thumbnail.mediaPublicId
      });
      toast.success('Video thumbnail uploaded to Cloudinary.');
    } catch (error) {
      console.error('Unable to upload community video thumbnail.', error);
      toast.error(error.message || 'Community video thumbnail could not be uploaded.');
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  const updateMediaUrl = (mediaUrl) => {
    const nextType = mediaUrl ? getProductMediaType(mediaUrl) : 'image';
    onChange({
      mediaUrl,
      mediaType: nextType,
      mediaPublicId: '',
      thumbnailUrl: nextType === 'video' ? thumbnailUrl : '',
      thumbnailPublicId: nextType === 'video' ? thumbnailPublicId : ''
    });
  };

  const updateMediaType = (nextType) => {
    onChange({
      mediaUrl: value,
      mediaType: nextType,
      mediaPublicId,
      thumbnailUrl: nextType === 'video' ? thumbnailUrl : '',
      thumbnailPublicId: nextType === 'video' ? thumbnailPublicId : ''
    });
  };

  const updateThumbnailUrl = (nextThumbnailUrl) => onChange({
    mediaUrl: value,
    mediaType,
    mediaPublicId,
    thumbnailUrl: nextThumbnailUrl,
    thumbnailPublicId: ''
  });

  return (
    <div className="space-y-3">
      <input
        type="url"
        value={value}
        disabled={uploading}
        onChange={(event) => updateMediaUrl(event.target.value)}
        placeholder="Paste a public HTTPS image, video, audio, provider, or Drive URL"
        aria-label="Community post media URL"
        className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
      />
      <select
        value={mediaType}
        disabled={uploading}
        onChange={(event) => updateMediaType(event.target.value)}
        aria-label="Community post media type"
        className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
      >
        <option value="image">Image</option>
        <option value="video">Video</option>
        <option value="audio">Audio</option>
        <option value="embed">Video provider / embed</option>
        <option value="link">Other media link</option>
      </select>
      {value && (
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/20">
          <CommunityPostMedia
            url={value}
            title="Community post"
            mediaType={mediaType}
            thumbnailUrl={thumbnailUrl}
            controls
            showExternalLink
            className="max-h-64 w-full"
            mediaClassName="max-h-64 w-full object-contain"
          />
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] px-3 py-2">
            <span className="min-w-0 truncate text-[10px] text-gray-500">{mediaType} media attached</span>
            <button type="button" disabled={uploading} onClick={() => onChange({ mediaUrl: '', mediaType: 'image', mediaPublicId: '', thumbnailUrl: '', thumbnailPublicId: '' })} className="shrink-0 rounded-lg border border-rose-300/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50">
              Remove media
            </button>
          </div>
        </div>
      )}
      {value && mediaType === 'video' && (
        <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/20 p-3">
          <input
            type="url"
            value={thumbnailUrl}
            disabled={uploading}
            onChange={(event) => updateThumbnailUrl(event.target.value)}
            placeholder="Optional video thumbnail HTTPS URL"
            aria-label="Optional video thumbnail URL"
            className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
          />
          {thumbnailUrl && (
            <BlogThumbnailMedia
              url={thumbnailUrl}
              title="Community video thumbnail"
              controls
              showExternalLink
              className="max-h-48 overflow-hidden rounded-lg bg-black"
              mediaClassName="max-h-48 w-full object-contain"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15">
              <Image className="h-4 w-4" />
              {uploading ? `Uploading ${uploadProgress}%...` : 'Upload optional thumbnail'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={uploading}
                onChange={handleThumbnailUpload}
                className="sr-only"
              />
            </label>
            {thumbnailUrl && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => updateThumbnailUrl('')}
                className="rounded-lg border border-rose-300/15 px-2.5 py-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
              >
                Remove thumbnail
              </button>
            )}
          </div>
          <p className="text-[10px] leading-relaxed text-gray-500">
            Optional: paste an image URL or upload JPG, PNG, WebP, or GIF. Without a custom thumbnail, the video/provider preview is used.
          </p>
        </div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15">
        <Upload className="h-4 w-4" />
        {uploading ? `Uploading media ${uploadProgress}%...` : value ? 'Replace media file' : 'Upload image or video'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
          disabled={uploading}
          onChange={handleMediaUpload}
          className="sr-only"
        />
      </label>
      <p className="text-[10px] leading-relaxed text-gray-500">Public HTTPS media URLs support images, video, audio, providers, and external links. Uploaded files: JPG, PNG, WebP, GIF up to 10 MB; MP4, WebM, MOV up to 50 MB.</p>
    </div>
  );
};

const BlogMediaFieldEditor = ({ value, mediaType, mediaPublicId, onChange, onUploadingChange }) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileChange = (event) => {
    const nextFile = event.target.files?.[0] || null;
    event.target.value = '';
    if (!nextFile) return;
    const validationError = getBlogMediaValidationError(nextFile, mediaType);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setUploading(true);
    onUploadingChange(true);
    setUploadProgress(0);
    void uploadBlogMedia(nextFile, mediaType, setUploadProgress)
      .then((media) => {
        onChange(media);
        toast.success('Media uploaded to Cloudinary.');
      })
      .catch((error) => {
        console.error('Unable to upload blog media.', error);
        toast.error(error.message || 'Media could not be uploaded.');
      })
      .finally(() => {
        setUploading(false);
        onUploadingChange(false);
      });
  };

  return (
    <div className="space-y-3">
      <input
        type="url"
        value={value}
        disabled={uploading}
        onChange={(event) => onChange({ mediaUrl: event.target.value, mediaPublicId: '' })}
        onBlur={(event) => {
          if (mediaType !== 'video') return;
          const normalizedUrl = normalizeBlogVideoUrl(event.target.value);
          if (normalizedUrl !== value) onChange({ mediaUrl: normalizedUrl, mediaPublicId: '' });
        }}
        placeholder={mediaType === 'video'
          ? 'YouTube/Vimeo embed URL or direct MP4, WebM, MOV URL'
          : 'Paste a secure image URL'}
        className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
      />
      {value && (
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/20">
          {mediaType === 'video' ? (
            isBlogVideoEmbedUrl(value) ? (
              <iframe src={value} title="Blog video preview" className="aspect-video w-full border-0" allowFullScreen />
            ) : (
              <video src={value} title="Blog video preview" controls playsInline preload="metadata" className="max-h-64 w-full bg-black object-contain" />
            )
          ) : (
            <img src={value} alt="Blog cover preview" className="max-h-64 w-full object-contain" />
          )}
        </div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-300/15">
        <Upload className="h-4 w-4" />
        {uploading ? `Uploading to Cloudinary ${uploadProgress}%...` : `Upload ${mediaType} to Cloudinary`}
        <input
          type="file"
          accept={mediaType === 'video'
            ? 'video/mp4,video/webm,video/quicktime'
            : 'image/jpeg,image/png,image/webp,image/gif'}
          disabled={uploading}
          onChange={handleFileChange}
          className="sr-only"
        />
      </label>
      <p className="text-[10px] leading-relaxed text-gray-500">
        {mediaType === 'video'
          ? 'MP4, WebM or MOV up to 50 MB. You can also use an HTTPS YouTube/Vimeo embed URL or direct video URL.'
          : 'JPG, PNG, WebP or GIF up to 10 MB. You can also paste any secure image URL.'}
      </p>
      {mediaPublicId && (
        <p className="text-[10px] text-emerald-200">Uploaded to Cloudinary.</p>
      )}
    </div>
  );
};

const BlogThumbnailFieldEditor = ({ value, thumbnailPublicId, onChange, onUploadingChange }) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (!file) return;
    const validationError = getBlogMediaValidationError(file, 'image');
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setUploading(true);
    onUploadingChange(true);
    setUploadProgress(0);
    void uploadBlogMedia(file, 'image', setUploadProgress)
      .then((media) => {
        onChange({ thumbnailUrl: media.mediaUrl, thumbnailPublicId: media.mediaPublicId });
        toast.success('Video thumbnail uploaded to Cloudinary.');
      })
      .catch((error) => {
        console.error('Unable to upload the blog video thumbnail.', error);
        toast.error(error.message || 'Video thumbnail could not be uploaded.');
      })
      .finally(() => {
        setUploading(false);
        onUploadingChange(false);
      });
  };

  return (
    <div className="space-y-3">
      <input
        type="url"
        value={value}
        disabled={uploading}
        onChange={(event) => onChange({ thumbnailUrl: event.target.value, thumbnailPublicId: '' })}
        placeholder="HTTPS image, video, audio, provider, or Drive URL"
        className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
      />
      <p className="text-[10px] leading-relaxed text-gray-500">
        For Google Drive links, set access to Anyone with the link.
      </p>
      {value && (
        <BlogThumbnailMedia
          url={value}
          title="Video thumbnail"
          controls
          showExternalLink
          className="max-h-64 w-full overflow-hidden rounded-xl border border-white/[0.08] bg-black"
          mediaClassName="max-h-64 w-full object-contain"
        />
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-300/15">
        <Upload className="h-4 w-4" />
        {uploading ? `Uploading thumbnail ${uploadProgress}%...` : 'Upload optional thumbnail'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={uploading}
          onChange={handleFileChange}
          className="sr-only"
        />
      </label>
      <p className="text-[10px] leading-relaxed text-gray-500">
        Use any public HTTPS image, video, audio, or supported provider link. Drive files must be shared with Anyone with the link. You can also upload a JPG, PNG, WebP, or GIF image.
      </p>
      {thumbnailPublicId && <p className="text-[10px] text-emerald-200">Thumbnail uploaded to Cloudinary.</p>}
    </div>
  );
};

const managementSections = [
  {
    id: 'footer',
    label: 'Footer Manage',
    description: 'Manage footer content, social channels, groups and legal documents.',
    icon: FileText,
    accent: 'text-indigo-200 border-indigo-300/20 bg-indigo-300/10',
    sources: [{
      key: 'footerData',
      label: 'Footer content',
      collections: ['usefulLinks', 'socialLinks', 'communityGroups', 'legalLinks']
    }]
  },
  {
    id: 'hero',
    label: 'Hero Manage',
    description: 'Homepage headline, calls to action, slogans and highlight cards.',
    icon: Activity,
    accent: 'text-amber-200 border-amber-300/20 bg-amber-300/10',
    sources: [{ key: 'heroData', label: 'Homepage hero', collections: ['slogans', 'highlights'] }]
  },
  {
    id: 'about',
    label: 'About Manage',
    description: 'Homepage about summary and the full About page content.',
    icon: FileText,
    accent: 'text-violet-200 border-violet-300/20 bg-violet-300/10',
    sources: [
      { key: 'aboutSection', label: 'Homepage about section', collections: ['features'] },
      { key: 'aboutPage', label: 'About page', collections: ['stats', 'detailedStory', 'values', 'timeline'] }
    ]
  },
  {
    id: 'contact',
    label: 'Contact Manage',
    description: 'Contact page details, response stats, support channels and FAQs.',
    icon: Mail,
    accent: 'text-cyan-200 border-cyan-300/20 bg-cyan-300/10',
    sources: [{ key: 'contactPage', label: 'Contact page', collections: ['supportStats', 'contactInfo', 'faqs'] }]
  },
  {
    id: 'multicards',
    label: 'Services Manage',
    description: 'Manage /services cards and their feature highlights, plus free-signal steps and partnership benefits.',
    icon: Package,
    accent: 'text-lime-200 border-lime-300/20 bg-lime-300/10',
    sources: [{
      key: 'multicardsPage',
      label: 'Multicards page',
      collections: ['services', 'freeSignals.steps', 'partnerSection.benefits']
    }]
  },
  {
    id: 'reviews',
    label: 'Reviews Manage',
    description: 'View all review page information and manage individual client testimonials.',
    icon: Star,
    accent: 'text-yellow-200 border-yellow-300/20 bg-yellow-300/10',
    sources: [{ key: 'reviewsData', label: 'Reviews page', collections: ['testimonials'] }]
  },
  {
    id: 'blogs',
    label: 'Blogs Manage',
    description: 'Create, update, publish and remove blog posts.',
    icon: BookOpen,
    accent: 'text-emerald-200 border-emerald-300/20 bg-emerald-300/10',
    sources: [{ key: 'blogs', label: 'Blog posts', collections: [] }]
  },
  {
    id: 'community',
    label: 'Community Manage',
    description: 'Edit shared community page copy and moderate live member posts.',
    icon: Users,
    accent: 'text-sky-200 border-sky-300/20 bg-sky-300/10',
    sources: [{ key: 'communityPage', label: 'Community page', collections: ['initialPosts'] }]
  },
  {
    id: 'account-management',
    label: 'Account Manage',
    description: 'Manage the full page copy, market details, descriptions and client terms.',
    icon: Building2,
    accent: 'text-lime-200 border-lime-300/20 bg-lime-300/10',
    sources: [{ key: 'accountManagementPage', label: 'Account management page', collections: ['markets'] }]
  },
  {
    id: 'account-opening',
    label: 'Account Opening Manage',
    description: 'Manage account opening page fields, referral links, registration guidance and market requirements.',
    icon: Building2,
    accent: 'text-teal-200 border-teal-300/20 bg-teal-300/10',
    sources: [{
      key: 'accountOpeningPage',
      label: 'Account opening page',
      collections: ['markets', 'occupationOptions', 'requestFields', 'psxRegistration.formFields', 'psxRegistration.documentUploads']
    }]
  }
];

const getAtPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);

const setAtPath = (object, path, value) => {
  const keys = path.split('.');
  let current = object;
  keys.slice(0, -1).forEach((key) => {
    current[key] = current[key] ?? {};
    current = current[key];
  });
  current[keys[keys.length - 1]] = value;
};

const getEditableFields = (value, prefix = '', includeStringArrays = false) => {
  if (Array.isArray(value) || value === null || typeof value !== 'object') {
    return prefix && (
      typeof value === 'string'
      || typeof value === 'number'
      || typeof value === 'boolean'
      || (includeStringArrays && Array.isArray(value) && value.every((item) => typeof item === 'string'))
    )
      ? [{ path: prefix, value }]
      : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    if (['id', '_id', '__v', 'createdAt', 'updatedAt'].includes(key) || child === null) return [];
    const childPath = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(child)) {
      return includeStringArrays && child.every((item) => typeof item === 'string')
        ? [{ path: childPath, value: child }]
        : [];
    }
    return typeof child === 'object'
      ? getEditableFields(child, childPath, includeStringArrays)
      : [{ path: childPath, value: child }];
  });
};

const makeBlankRecord = (template) => {
  if (Array.isArray(template)) return [];
  if (template && typeof template === 'object') {
    return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, makeBlankRecord(value)]));
  }
  if (typeof template === 'number') return 0;
  if (typeof template === 'boolean') return false;
  return '';
};

const isValidContactUrl = (icon, value) => {
  if (!value) return true;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    if (icon === 'Mail') {
      return url.hostname === 'mail.google.com'
        && url.pathname === '/mail/'
        && url.searchParams.get('view') === 'cm'
        && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.searchParams.get('to') || '');
    }
    if (icon === 'Phone') {
      return (url.hostname === 'wa.me' && /^[1-9]\d{7,14}$/.test(url.pathname.slice(1)))
        || (
          url.hostname === 'api.whatsapp.com'
          && url.pathname === '/send'
          && /^[1-9]\d{7,14}$/.test(url.searchParams.get('phone') || '')
        );
    }
    return false;
  } catch {
    return false;
  }
};

const readableLabel = (path) => path
  .split('.')
  .pop()
  .replace(/([A-Z])/g, ' $1')
  .replace(/^./, (letter) => letter.toUpperCase());

const formatContentValue = (value) => {
  if (typeof value === 'string') return value || 'Not set';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `${value.length} items`;
  return '';
};

const formatFileSize = (size) => `${(size / (1024 * 1024)).toFixed(2)} MB`;

const makeSlug = (title) => title
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const AdminAnalytics = () => {
  const {
    siteContent,
    updateSiteContent,
    aboutContentLoading,
    aboutContentError,
    refreshAboutContent,
    saveAboutContent,
    addAboutCollectionItem,
    updateAboutCollectionItem,
    deleteAboutCollectionItem,
    blogsLoading,
    blogsError,
    refreshBlogs,
    contactContentLoading,
    contactContentError,
    refreshContactPage,
    saveContactPage,
    accountOpeningContentLoading,
    saveAccountOpeningPage,
    saveCommunityPage,
    saveMulticardsPage,
    multicardsContentLoading,
    multicardsContentError,
    accountManagementPdf,
    accountManagementPdfLoaded,
    accountManagementPdfError,
    saveAccountManagementPdf,
    deleteAccountManagementPdf,
    footerContentLoading,
    footerContentError,
    refreshFooterData,
    saveFooterData,
    addFooterCollectionItem,
    updateFooterCollectionItem,
    deleteFooterCollectionItem,
    addFooterLegalDocument,
    updateFooterLegalDocument,
    deleteFooterLegalDocument
  } = useAppContext();
  const [activeSectionId, setActiveSectionId] = useState('hero');
  const [activeSourceKey, setActiveSourceKey] = useState('heroData');
  const [contentDraft, setContentDraft] = useState(null);
  const [bankAccountImageDraft, setBankAccountImageDraft] = useState(null);
  const [bankAccountImageSaving, setBankAccountImageSaving] = useState(false);
  const [recordDraft, setRecordDraft] = useState(null);
  const [editingRecordIndex, setEditingRecordIndex] = useState(null);
  const [deleteRecordIndex, setDeleteRecordIndex] = useState(null);
  const [agreementPdfBusy, setAgreementPdfBusy] = useState(false);
  const [deleteAgreementPdfOpen, setDeleteAgreementPdfOpen] = useState(false);
  const [legalLinkFileBusy, setLegalLinkFileBusy] = useState(false);
  const [pendingLegalFile, setPendingLegalFile] = useState(null);
  const [footerContentSaving, setFooterContentSaving] = useState(false);
  const [aboutContentSaving, setAboutContentSaving] = useState(false);
  const [communityPosts, setCommunityPosts] = useState([]);
  const [communityPostsLoading, setCommunityPostsLoading] = useState(false);
  const [communityPostsError, setCommunityPostsError] = useState('');
  const [communityPostsPage, setCommunityPostsPage] = useState(1);
  const [communityPostsTotal, setCommunityPostsTotal] = useState(0);
  const [communityPostsTotalPages, setCommunityPostsTotalPages] = useState(1);
  const [communityPostSaving, setCommunityPostSaving] = useState(false);
  const [communityMediaUploading, setCommunityMediaUploading] = useState(false);
  const [expandedCommunityComments, setExpandedCommunityComments] = useState({});
  const [communityBanConfirmation, setCommunityBanConfirmation] = useState(null);
  const [blogPostSaving, setBlogPostSaving] = useState(false);
  const [blogMediaUploading, setBlogMediaUploading] = useState(false);
  const [reviewRecords, setReviewRecords] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const loadReviews = useCallback(async () => {
    setReviewLoading(true);
    try {
      const result = await getAdminReviews();
      if (!Array.isArray(result.reviews)) throw new Error('The review list response is invalid.');
      setReviewRecords(result.reviews);
      setReviewError('');
      return true;
    } catch (error) {
      console.error('Unable to load reviews for admin management.', error);
      setReviewError(error.message || 'Reviews could not be loaded.');
      return false;
    } finally {
      setReviewLoading(false);
    }
  }, []);

  const loadCommunityPosts = useCallback(async (page = 1, append = false) => {
    try {
      const result = await requestCommunityManagementApi(`/posts?page=${page}&limit=100`);
      if (!Array.isArray(result.initialPosts) || !result.pagination) {
        throw new Error('The community posts response is invalid.');
      }
      setCommunityPostsError('');
      setCommunityPosts((current) => append
        ? [...current, ...result.initialPosts]
        : result.initialPosts);
      setCommunityPostsPage(page);
      setCommunityPostsTotal(Number(result.pagination.total) || 0);
      setCommunityPostsTotalPages(Number(result.pagination.pages) || 1);
      return true;
    } catch (error) {
      setCommunityPostsError(error.message || 'Community posts could not be loaded.');
      return false;
    } finally {
      setCommunityPostsLoading(false);
    }
  }, []);

  const submitCommunityModeration = async (path, payload) => {
    setCommunityPostSaving(true);
    try {
      const result = await requestCommunityManagementApi(path, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const refreshed = await loadCommunityPosts();
      toast.success(refreshed
        ? result.message
        : `${result.message} The list could not be refreshed yet.`);
      return true;
    } catch (error) {
      console.error('Unable to apply community moderation action.', error);
      toast.error(error.message || 'The moderation action could not be completed.');
      return false;
    } finally {
      setCommunityPostSaving(false);
    }
  };

  const confirmCommunityMemberBan = async () => {
    if (!communityBanConfirmation) return;
    const { userId, banned } = communityBanConfirmation;
    const updated = await submitCommunityModeration(
      `/moderation/members/${encodeURIComponent(userId)}`,
      { banned }
    );
    if (updated) setCommunityBanConfirmation(null);
  };

  const saveBlogPosts = async (event) => {
    event.preventDefault();
    const nextBlog = structuredClone(recordDraft);
    if (!nextBlog.title?.trim() || !nextBlog.category?.trim() || !nextBlog.shortDesc?.trim() || !nextBlog.content?.trim()) {
      toast.error('Complete the blog title, category, summary, and article content.');
      return;
    }
    if (!nextBlog.mediaUrl?.trim()) {
      toast.error('Add a blog cover image or a supported video URL.');
      return;
    }
    if (!['image', 'video'].includes(nextBlog.mediaType)) {
      toast.error('Choose whether the blog media is an image or video.');
      return;
    }

    for (const field of [
      'id', '_id', '__v', 'createdAt', 'updatedAt', 'publishDate', 'readTime',
      'author', 'likesCount', 'likedBy', 'isLiked', 'comments'
    ]) {
      delete nextBlog[field];
    }
    if (!nextBlog.slug?.trim()) delete nextBlog.slug;

    setBlogPostSaving(true);
    try {
      const existingBlog = editingRecordIndex === null ? null : records[editingRecordIndex];
      const path = editingRecordIndex === null
        ? ''
        : `/${encodeURIComponent(existingBlog.id || existingBlog.slug)}`;
      const result = await requestBlogApi(path, {
        method: editingRecordIndex === null ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextBlog)
      });
      setRecordDraft(null);
      setEditingRecordIndex(null);
      try {
        await refreshBlogs();
        toast.success(result.message || 'Blog post saved.');
      } catch {
        toast.success(`${result.message || 'Blog post saved.'} The list could not be refreshed yet.`);
      }
    } catch (error) {
      console.error('Unable to save blog post.', error);
      toast.error(error.message || 'The blog post could not be saved.');
    } finally {
      setBlogPostSaving(false);
    }
  };

  const activeSection = managementSections.find(({ id }) => id === activeSectionId) || managementSections[0];
  const [selectedSourceKey, selectedCollectionKey] = activeSourceKey.split(':');
  const activeSource = activeSection.sources.find(({ key }) => key === selectedSourceKey) || activeSection.sources[0];
  const currentData = activeSource.key === 'communityPage'
    ? { ...siteContent.communityPage, initialPosts: communityPosts }
    : activeSource.key === 'reviewsData'
      ? { ...(siteContent.reviewsData || {}), testimonials: reviewRecords, totalCount: reviewRecords.length }
    : siteContent[activeSource.key];
  const currentCollection = activeSource.collections.includes(selectedCollectionKey)
    ? selectedCollectionKey
    : activeSource.collections[0] || null;
  const collectionPath = currentCollection;
  const isAboutCollection = ['aboutSection', 'aboutPage'].includes(activeSource.key) && Boolean(currentCollection);
  const isServiceCollection = activeSource.key === 'multicardsPage' && currentCollection === 'services';
  const isReviewManagement = activeSource.key === 'reviewsData';
  const records = collectionPath
    ? getAtPath(currentData, collectionPath) || []
    : Array.isArray(currentData) ? currentData : [];
  const contentFields = Array.isArray(currentData)
    ? []
    : getEditableFields(currentData).filter(({ path }) => !(
      activeSource.key === 'accountOpeningPage'
      && path === 'psxRegistration.bankAccountListImage'
    ));
  const bankAccountListImage = activeSource.key === 'accountOpeningPage'
    ? getAtPath(currentData, 'psxRegistration.bankAccountListImage') || ''
    : '';
  const setSection = (section) => {
    setActiveSectionId(section.id);
    setActiveSourceKey(section.sources[0].key);
    setContentDraft(null);
    setBankAccountImageDraft(null);
    if (section.id === 'reviews') void loadReviews();
    if (section.id === 'community') {
      setCommunityPostsLoading(true);
      setCommunityPostsError('');
      void loadCommunityPosts();
    }
    if (section.id === 'blogs') void refreshBlogs().catch(() => {});
  };

  const commitSource = async (nextValue) => {
    try {
      const contentToSave = activeSource.key === 'reviewsData' && !Array.isArray(nextValue)
        ? { ...nextValue, totalCount: nextValue.testimonials?.length || 0 }
        : nextValue;
      if (activeSource.key === 'footerData') {
        if (footerContentLoading) {
          toast.error('Footer content is still loading. Please try again in a moment.');
          return false;
        }
        if (footerContentError) {
          toast.error('Footer content could not be loaded. Retry before making changes.');
          return false;
        }
        await saveFooterData(contentToSave);
        return true;
      }
      if (activeSource.key === 'aboutSection' || activeSource.key === 'aboutPage') {
        if (aboutContentLoading) {
          toast.error('About content is still loading. Please try again in a moment.');
          return false;
        }
        if (aboutContentError) {
          toast.error('About content could not be loaded. Retry before making changes.');
          return false;
        }
        await saveAboutContent({ [activeSource.key]: contentToSave });
        return true;
      }
      if (activeSource.key === 'communityPage') {
        await saveCommunityPage(contentToSave);
        return true;
      }
      if (activeSource.key === 'multicardsPage') {
        if (multicardsContentLoading) {
          toast.error('Multicards content is still loading. Please try again in a moment.');
          return false;
        }
        if (multicardsContentError) {
          toast.error('Multicards content could not be loaded. Retry before making changes.');
          return false;
        }
        await saveMulticardsPage(contentToSave);
        return true;
      }
      if (activeSource.key === 'accountOpeningPage') {
        if (accountOpeningContentLoading) {
          toast.error('Account-opening content is still loading. Please try again in a moment.');
          return false;
        }
        await saveAccountOpeningPage(contentToSave);
      } else if (activeSource.key === 'contactPage') {
        if (contactContentLoading) {
          toast.error('Contact page content is still loading. Please try again in a moment.');
          return false;
        }
        if (contactContentError) {
          toast.error('Contact page content could not be loaded. Retry before making changes.');
          return false;
        }
        await saveContactPage(contentToSave);
      } else {
        updateSiteContent(activeSource.key, contentToSave);
      }
      return true;
    } catch (error) {
      console.error('Unable to save managed site content.', error);
      toast.error(error.message || 'Changes could not be saved. Please try again.');
      return false;
    }
  };

  const saveContentFields = async (event) => {
    event.preventDefault();
    if (await commitSource(contentDraft)) {
      setContentDraft(null);
      toast.success(`${activeSource.label} updated.`);
    }
  };

  const saveBankAccountListImage = async (event) => {
    event.preventDefault();
    if (accountOpeningContentLoading) {
      toast.error('Account-opening content is still loading. Please try again in a moment.');
      return;
    }

    const nextPage = structuredClone(currentData);
    setAtPath(nextPage, 'psxRegistration.bankAccountListImage', bankAccountImageDraft || '');
    setBankAccountImageSaving(true);
    try {
      await saveAccountOpeningPage(nextPage);
      setBankAccountImageDraft(null);
      toast.success(bankAccountImageDraft ? 'Bank account list image saved.' : 'Bank account list image removed.');
    } catch (error) {
      console.error('Unable to save the bank account list image.', error);
      toast.error(error.message || 'The bank account list image could not be saved.');
    } finally {
      setBankAccountImageSaving(false);
    }
  };

  const handleAgreementPdfUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAgreementPdfBusy(true);
    try {
      await saveAccountManagementPdf(file);
      toast.success(accountManagementPdf ? 'Agreement PDF replaced.' : 'Agreement PDF uploaded.');
    } catch (error) {
      console.error('Unable to save account management agreement PDF.', error);
      toast.error(error.message || 'Agreement PDF could not be saved.');
    } finally {
      setAgreementPdfBusy(false);
    }
  };

  const handleAgreementPdfDelete = async () => {
    setAgreementPdfBusy(true);
    try {
      await deleteAccountManagementPdf();
      setDeleteAgreementPdfOpen(false);
      toast.success('Agreement PDF deleted.');
    } catch (error) {
      console.error('Unable to delete account management agreement PDF.', error);
      toast.error(error.message || 'Agreement PDF could not be deleted.');
    } finally {
      setAgreementPdfBusy(false);
    }
  };

  const handleLegalLinkFileUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Choose a PDF, JPG, PNG, WebP, or GIF file.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Choose a document smaller than 20 MB.');
      return;
    }

    setPendingLegalFile(file);
    updateRecordField('fileName', file.name);
    updateRecordField('fileType', file.type);
    toast.success('Document selected. Save the item to upload it.');
  };

  const closeRecordEditor = () => {
    setRecordDraft(null);
    setPendingLegalFile(null);
    setEditingRecordIndex(null);
  };

  const removeLegalLinkFile = () => {
    setPendingLegalFile(null);
    const savedRecord = editingRecordIndex === null ? null : records[editingRecordIndex];
    updateRecordField('fileName', savedRecord?.fileName || '');
    updateRecordField('fileType', savedRecord?.fileType || '');
  };

  const openRecordEditor = (index = null) => {
    if (isAboutCollection && (aboutContentLoading || aboutContentError)) {
      toast.error(aboutContentLoading
        ? 'Wait for About content to finish loading.'
        : 'Retry loading About content before editing it.');
      return;
    }
    if (activeSource.key === 'footerData' && (footerContentLoading || footerContentError)) {
      toast.error(footerContentLoading
        ? 'Wait for Footer content to finish loading.'
        : 'Retry loading Footer content before editing it.');
      return;
    }
    setPendingLegalFile(null);
    if (activeSource.key === 'reviewsData') {
      if (reviewLoading || reviewError) {
        toast.error(reviewLoading ? 'Wait for reviews to finish loading.' : 'Retry loading reviews before editing them.');
        return;
      }
      const original = index === null
        ? { name: '', role: 'Investrade Client', location: '', image: '', rating: 5, review: '' }
        : structuredClone(records[index]);
      setRecordDraft(original);
      setEditingRecordIndex(index);
      return;
    }
    if (activeSource.key === 'blogs') {
      const template = records[0] || dummyData.blogs[0];
      const original = index === null ? makeBlankRecord(template) : structuredClone(records[index]);
      original.thumbnailUrl = original.thumbnailUrl || '';
      original.thumbnailPublicId = original.thumbnailPublicId || '';
      if (index === null) {
        original.mediaType = 'image';
        original.mediaPublicId = '';
        original.likesCount = 0;
        original.comments = [];
      }
      setRecordDraft(original);
      setEditingRecordIndex(index);
      return;
    }

    if (activeSource.key === 'communityPage') {
      const savedRecord = index === null ? null : records[index];
      const original = savedRecord
        ? {
          ...structuredClone(savedRecord),
          mediaUrl: savedRecord.mediaUrl || savedRecord.image || '',
          mediaType: savedRecord.mediaType || 'image',
          mediaPublicId: savedRecord.mediaPublicId || '',
          thumbnailUrl: savedRecord.thumbnailUrl || '',
          thumbnailPublicId: savedRecord.thumbnailPublicId || ''
        }
        : {
          category: 'Technical Analysis',
          content: '',
          mediaUrl: '',
          mediaType: 'image',
          mediaPublicId: '',
          thumbnailUrl: '',
          thumbnailPublicId: ''
        };
      setRecordDraft(original);
      setEditingRecordIndex(index);
      return;
    }

    const isLegalLink = activeSource.key === 'footerData' && currentCollection === 'legalLinks';
    const template = records[0]
      || (Array.isArray(currentData) ? dummyData[activeSource.key][0] : getAtPath(dummyData[activeSource.key], collectionPath)?.[0]);
    if (!template) {
      toast.error('No template is available for this content type.');
      return;
    }
    const original = index === null
      ? isLegalLink ? { label: '', fileName: '' } : makeBlankRecord(template)
      : structuredClone(records[index]);
    if (activeSource.key === 'contactPage' && currentCollection === 'contactInfo') {
      original.contactUrl = original.contactUrl || '';
    }
    setRecordDraft(original);
    setEditingRecordIndex(index);
  };

  const saveRecord = async (event) => {
    event.preventDefault();
    const nextRecord = structuredClone(recordDraft);
    if (activeSource.key === 'reviewsData') {
      nextRecord.name = typeof nextRecord.name === 'string' ? nextRecord.name.trim() : '';
      nextRecord.review = typeof nextRecord.review === 'string' ? nextRecord.review.trim() : '';
      nextRecord.rating = Number(nextRecord.rating);
      if (!nextRecord.name) {
        toast.error('Enter the reviewer name.');
        return;
      }
      if (!Number.isInteger(nextRecord.rating) || nextRecord.rating < 1 || nextRecord.rating > 5) {
        toast.error('Choose a rating from 1 to 5 stars.');
        return;
      }
      if (nextRecord.review.length < 10 || nextRecord.review.length > 2000) {
        toast.error('Review text must be between 10 and 2,000 characters.');
        return;
      }

      const reviewId = editingRecordIndex === null ? null : records[editingRecordIndex]?.id;
      if (editingRecordIndex !== null && !reviewId) {
        toast.error('This review is missing its ID and cannot be updated.');
        return;
      }
      setReviewSaving(true);
      try {
        const result = editingRecordIndex === null
          ? await createAdminReview(nextRecord)
          : await updateAdminReview(reviewId, nextRecord);
        setRecordDraft(null);
        setEditingRecordIndex(null);
        const refreshed = await loadReviews();
        toast.success(refreshed ? result.message : `${result.message} The list could not be refreshed yet.`);
      } catch (error) {
        console.error('Unable to save managed review.', error);
        toast.error(error.message || 'The review could not be saved.');
      } finally {
        setReviewSaving(false);
      }
      return;
    }
    if (activeSource.key === 'blogs') {
      await saveBlogPosts(event);
      return;
    }

    if (activeSource.key === 'communityPage') {
      if (!communityCategories.includes(nextRecord.category)) {
        toast.error('Choose a supported community category.');
        return;
      }
      if (typeof nextRecord.content !== 'string' || !nextRecord.content.trim()) {
        toast.error('Write the post content before saving.');
        return;
      }
      if (communityMediaUploading) {
        toast.error('Wait for the media upload to finish before saving.');
        return;
      }

      const existingRecord = editingRecordIndex === null ? null : records[editingRecordIndex];
      const mediaUrl = typeof nextRecord.mediaUrl === 'string' ? nextRecord.mediaUrl.trim() : '';
      const postPayload = {
        category: nextRecord.category,
        content: nextRecord.content.trim(),
        mediaUrl,
        mediaType: nextRecord.mediaType || 'image',
        mediaPublicId: nextRecord.mediaPublicId || '',
        thumbnailUrl: nextRecord.mediaType === 'video' ? nextRecord.thumbnailUrl || '' : '',
        thumbnailPublicId: nextRecord.mediaType === 'video' ? nextRecord.thumbnailPublicId || '' : ''
      };

      setCommunityPostSaving(true);
      try {
        const path = editingRecordIndex === null
          ? '/posts'
          : `/collections/initialPosts/${encodeURIComponent(existingRecord.id)}`;
        const result = await requestCommunityManagementApi(path, {
          method: editingRecordIndex === null ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(postPayload)
        });
        const refreshed = await loadCommunityPosts();
        setRecordDraft(null);
        toast.success(refreshed ? result.message : 'Post saved. The list could not be refreshed yet.');
      } catch (error) {
        console.error('Unable to save community post.', error);
        toast.error(error.message || 'Community post could not be saved.');
      } finally {
        setCommunityPostSaving(false);
      }
      return;
    }

    if (isServiceCollection) {
      for (const field of ['title', 'href', 'badge', 'subtitle', 'description', 'cta']) {
        nextRecord[field] = typeof nextRecord[field] === 'string' ? nextRecord[field].trim() : '';
      }
      if (['title', 'href', 'badge', 'subtitle', 'description', 'cta'].some((field) => !nextRecord[field])) {
        toast.error('Complete the service title, page path, badge, subtitle, description, and button label.');
        return;
      }
      if (!nextRecord.href.startsWith('/') || nextRecord.href.startsWith('//') || nextRecord.href.includes('\\')) {
        toast.error('Use an internal page path starting with one slash, such as /products.');
        return;
      }
      nextRecord.highlights = Array.isArray(nextRecord.highlights)
        ? nextRecord.highlights.map((highlight) => String(highlight).trim()).filter(Boolean)
        : [];
      if (nextRecord.highlights.length > 12) {
        toast.error('A service can have up to 12 feature highlights.');
        return;
      }
    }

    if (isAboutCollection) {
      if (aboutContentLoading || aboutContentError) {
        toast.error(aboutContentLoading
          ? 'Wait for About content to finish loading.'
          : 'Retry loading About content before editing it.');
        return;
      }
      const featureCollection = activeSource.key === 'aboutSection' && currentCollection === 'features';
      const existingRecord = editingRecordIndex === null ? null : records[editingRecordIndex];
      const itemId = featureCollection
        ? String(editingRecordIndex)
        : existingRecord?.id || existingRecord?._id || String(editingRecordIndex);
      const itemPayload = featureCollection
        ? { value: typeof nextRecord === 'string' ? nextRecord.trim() : '' }
        : Object.fromEntries(Object.entries(nextRecord).filter(([key]) => (
          !['_id', '__v', 'createdAt', 'updatedAt'].includes(key)
          && (editingRecordIndex !== null || key !== 'id')
        )));
      if (featureCollection && (!itemPayload.value || itemPayload.value.length > 240)) {
        toast.error('Enter a feature between 1 and 240 characters.');
        return;
      }

      setAboutContentSaving(true);
      try {
        if (editingRecordIndex === null) {
          await addAboutCollectionItem(activeSource.key, currentCollection, itemPayload);
        } else {
          await updateAboutCollectionItem(activeSource.key, currentCollection, itemId, itemPayload);
        }
        setRecordDraft(null);
        setEditingRecordIndex(null);
        toast.success(editingRecordIndex === null ? 'About item added.' : 'About item updated.');
      } catch (error) {
        console.error('Unable to save About item.', error);
        toast.error(error.message || 'About item could not be saved.');
      } finally {
        setAboutContentSaving(false);
      }
      return;
    }

    if (activeSource.key === 'footerData' && currentCollection === 'legalLinks') {
      const label = nextRecord.label?.trim();
      const existingRecord = editingRecordIndex === null ? null : records[editingRecordIndex];
      if (!label) {
        toast.error('Enter a legal link label before saving.');
        return;
      }
      if (!pendingLegalFile && !existingRecord?.fileId) {
        toast.error('Upload a PDF or image for this legal link before saving.');
        return;
      }

      setLegalLinkFileBusy(true);
      try {
        if (existingRecord) {
          await updateFooterLegalDocument(existingRecord._id || existingRecord.id, label, pendingLegalFile);
        } else {
          await addFooterLegalDocument(label, pendingLegalFile);
        }
        setRecordDraft(null);
        setPendingLegalFile(null);
        setEditingRecordIndex(null);
        toast.success(existingRecord ? 'Legal document updated.' : 'Legal document added.');
      } catch (error) {
        console.error('Unable to save footer legal document.', error);
        toast.error(error.message || 'Legal document could not be saved.');
      } finally {
        setLegalLinkFileBusy(false);
      }
      return;
    }

    if (
      activeSource.key === 'footerData'
      && ['usefulLinks', 'socialLinks', 'communityGroups'].includes(currentCollection)
    ) {
      if (footerContentLoading || footerContentError) {
        toast.error(footerContentLoading
          ? 'Wait for Footer content to finish loading.'
          : 'Retry loading Footer content before editing it.');
        return;
      }

      const requiredLabel = currentCollection === 'usefulLinks' ? nextRecord.label : nextRecord.name;
      const href = nextRecord.href?.trim();
      if (!requiredLabel?.trim() || !href) {
        toast.error('Enter both a name and destination before saving.');
        return;
      }
      if (currentCollection === 'socialLinks') {
        if (!(href.startsWith('mailto:') || /^https:\/\//i.test(href))) {
          toast.error('Enter an HTTPS social profile link or a mailto address.');
          return;
        }
        nextRecord.name = nextRecord.name.trim();
        nextRecord.handle = nextRecord.handle?.trim() || '';
      } else {
        if (!/^(?:\/(?!\/)|https:\/\/|mailto:|tel:)/i.test(href)) {
          toast.error('Use a site path, HTTPS URL, mailto address, or telephone link.');
          return;
        }
        if (currentCollection === 'usefulLinks') nextRecord.label = nextRecord.label.trim();
        else nextRecord.name = nextRecord.name.trim();
      }
      nextRecord.href = href;

      const existingRecord = editingRecordIndex === null ? null : records[editingRecordIndex];
      const itemId = existingRecord?._id || existingRecord?.id;
      if (existingRecord && !itemId) {
        toast.error('This Footer item is missing its ID and cannot be updated.');
        return;
      }

      setFooterContentSaving(true);
      try {
        if (existingRecord) {
          await updateFooterCollectionItem(currentCollection, itemId, nextRecord);
        } else {
          await addFooterCollectionItem(currentCollection, nextRecord);
        }
        setRecordDraft(null);
        setEditingRecordIndex(null);
        toast.success(existingRecord ? 'Footer item updated.' : 'Footer item added.');
      } catch (error) {
        console.error('Unable to save Footer item.', error);
        toast.error(error.message || 'Footer item could not be saved.');
      } finally {
        setFooterContentSaving(false);
      }
      return;
    }

    if (nextRecord && typeof nextRecord === 'object' && !Array.isArray(nextRecord)) {
      if (activeSource.key === 'navigation') {
        if (!nextRecord.name?.trim()) {
          toast.error('Enter a navigation label before saving.');
          return;
        }
        if (!['link', 'dropdown'].includes(nextRecord.type)) {
          toast.error('Choose whether this navigation item is a link or dropdown.');
          return;
        }
        nextRecord.name = nextRecord.name.trim();
        if (nextRecord.type === 'link' && !nextRecord.href?.trim()) {
          toast.error('Enter a destination URL for this navigation link.');
          return;
        }
        if (nextRecord.type === 'dropdown') {
          if (!nextRecord.items?.length) {
            toast.error('Add at least one dropdown item.');
            return;
          }
          if (nextRecord.items.some((item) => !item.title?.trim() || !item.href?.trim())) {
            toast.error('Each dropdown item needs a title and destination URL.');
            return;
          }
          nextRecord.items = nextRecord.items.map((item) => ({
            ...item,
            title: item.title.trim(),
            href: item.href.trim()
          }));
        }
      }
      if (activeSource.key === 'contactPage' && currentCollection === 'contactInfo') {
        if (!isValidContactUrl(nextRecord.icon, nextRecord.contactUrl?.trim())) {
          toast.error('Use a Gmail compose URL for email cards or a WhatsApp URL for phone cards.');
          return;
        }
        nextRecord.contactUrl = nextRecord.contactUrl?.trim() || '';
      }
      if (activeSource.key === 'accountManagementPage') {
        if (!nextRecord.name?.trim()) {
          toast.error('Enter a market name before saving.');
          return;
        }
        nextRecord.name = nextRecord.name.trim();
        nextRecord.shortName = nextRecord.shortName?.trim() || nextRecord.name;
      }
      if (activeSource.key === 'accountOpeningPage' && currentCollection === 'markets') {
        if (!nextRecord.name?.trim()) {
          toast.error('Enter a market name before saving.');
          return;
        }
        const marketId = editingRecordIndex === null
          ? makeSlug(nextRecord.name)
          : records[editingRecordIndex].id;
        if (!marketId) {
          toast.error('Use a market name containing letters or numbers.');
          return;
        }
        if (records.some((record, index) => record.id === marketId && index !== editingRecordIndex)) {
          toast.error('A market with this name already exists. Choose a different name.');
          return;
        }
        nextRecord.id = marketId;
        nextRecord.name = nextRecord.name.trim();
      }
      if (activeSource.key === 'accountOpeningPage' && currentCollection === 'occupationOptions') {
        if (!nextRecord.label?.trim()) {
          toast.error('Enter an occupation label before saving.');
          return;
        }
        const occupationId = editingRecordIndex === null
          ? makeSlug(nextRecord.label)
          : records[editingRecordIndex].id;
        if (!occupationId) {
          toast.error('Use an occupation label containing letters or numbers.');
          return;
        }
        if (records.some((record, index) => record.id === occupationId && index !== editingRecordIndex)) {
          toast.error('An occupation with this label already exists.');
          return;
        }
        nextRecord.id = occupationId;
        nextRecord.label = nextRecord.label.trim();
      }
      if (
        activeSource.key === 'accountOpeningPage'
        && ['requestFields', 'psxRegistration.formFields', 'psxRegistration.documentUploads'].includes(currentCollection)
      ) {
        if (!nextRecord.label?.trim()) {
          toast.error('Enter a field label before saving.');
          return;
        }
        const isRequiredNomineeRelation = currentCollection === 'psxRegistration.formFields'
          && records[editingRecordIndex]?.key === 'nomineeRelation';
        const isRequiredNomineePhone = currentCollection === 'psxRegistration.formFields'
          && records[editingRecordIndex]?.id === 'nomineePhone';
        const fieldKey = isRequiredNomineeRelation
          ? 'nomineeRelation'
          : isRequiredNomineePhone
            ? 'nomineePhone'
          : (nextRecord.key || (editingRecordIndex === null ? nextRecord.label : records[editingRecordIndex].key))
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        if (!fieldKey) {
          toast.error('Use a field label or key containing letters or numbers.');
          return;
        }
        if (records.some((record, index) => record.key === fieldKey && index !== editingRecordIndex)) {
          toast.error('A field with this key already exists. Choose a different key.');
          return;
        }
        nextRecord.id = editingRecordIndex === null ? fieldKey : records[editingRecordIndex].id;
        nextRecord.key = fieldKey;
        nextRecord.label = nextRecord.label.trim();
        if (isRequiredNomineeRelation) {
          nextRecord.section = 'nominee';
          nextRecord.type = 'select';
          nextRecord.required = true;
          nextRecord.visibleFor = ['sahulat', 'normal'];
          nextRecord.options = records[editingRecordIndex].options;
        }
        if (currentCollection === 'requestFields' && !['text', 'email', 'tel', 'textarea'].includes(nextRecord.type)) {
          toast.error('Choose a supported input type: text, email, tel, or textarea.');
          return;
        }
        if (currentCollection === 'psxRegistration.formFields' && !['text', 'email', 'tel', 'date', 'select'].includes(nextRecord.type)) {
          toast.error('Choose a supported PSX input type.');
          return;
        }
        if (currentCollection === 'psxRegistration.formFields' && nextRecord.type === 'select' && !nextRecord.options?.length) {
          toast.error('Add at least one option for this select field.');
          return;
        }
        if (
          ['psxRegistration.formFields', 'psxRegistration.documentUploads'].includes(currentCollection)
          && !nextRecord.visibleFor?.some((type) => ['sahulat', 'normal'].includes(type))
        ) {
          toast.error('Select whether this field appears for Saahulat, Normal, or both account types.');
          return;
        }
        if (currentCollection === 'psxRegistration.formFields' && !['applicant', 'nominee'].includes(nextRecord.section)) {
          toast.error('Choose whether the field belongs to applicant or nominee information.');
          return;
        }
      }
      if (editingRecordIndex === null && activeSource.key !== 'accountOpeningPage') {
        nextRecord.id = `${activeSection.id}-${crypto.randomUUID()}`;
      }
      if (nextRecord.title && nextRecord.slug !== undefined) nextRecord.slug = makeSlug(nextRecord.title);
      const nextCollection = [...records];
      if (editingRecordIndex === null) nextCollection.unshift(nextRecord);
      else nextCollection[editingRecordIndex] = nextRecord;

      const nextSource = Array.isArray(currentData) ? nextCollection : structuredClone(currentData);
      if (!Array.isArray(currentData)) setAtPath(nextSource, collectionPath, nextCollection);
      if (await commitSource(nextSource)) {
        setRecordDraft(null);
        setEditingRecordIndex(null);
        toast.success(editingRecordIndex === null ? 'Item created.' : 'Item updated.');
      }
      return;
    }

    const nextCollection = [...records];
    if (editingRecordIndex === null) nextCollection.unshift(nextRecord);
    else nextCollection[editingRecordIndex] = nextRecord;
    const nextSource = Array.isArray(currentData) ? nextCollection : structuredClone(currentData);
    if (!Array.isArray(currentData)) setAtPath(nextSource, collectionPath, nextCollection);
    if (await commitSource(nextSource)) {
      setRecordDraft(null);
      toast.success(editingRecordIndex === null ? 'Item created.' : 'Item updated.');
    }
  };

  const deleteRecord = async () => {
    const requestedDeleteRecord = records[deleteRecordIndex];
    if (isAboutCollection) {
      if (aboutContentLoading || aboutContentError) {
        toast.error(aboutContentLoading
          ? 'Wait for About content to finish loading.'
          : 'Retry loading About content before editing it.');
        return;
      }
      const itemId = activeSource.key === 'aboutSection' && currentCollection === 'features'
        ? String(deleteRecordIndex)
        : requestedDeleteRecord?.id || requestedDeleteRecord?._id || String(deleteRecordIndex);
      setAboutContentSaving(true);
      try {
        await deleteAboutCollectionItem(activeSource.key, currentCollection, itemId);
        setDeleteRecordIndex(null);
        toast.success('About item deleted.');
      } catch (error) {
        console.error('Unable to delete About item.', error);
        toast.error(error.message || 'About item could not be deleted.');
      } finally {
        setAboutContentSaving(false);
      }
      return;
    }
    if (activeSource.key === 'reviewsData') {
      if (!requestedDeleteRecord?.id) {
        toast.error('This review is missing its ID and cannot be deleted.');
        return;
      }
      setReviewSaving(true);
      try {
        const result = await deleteAdminReview(requestedDeleteRecord.id);
        setDeleteRecordIndex(null);
        const refreshed = await loadReviews();
        toast.success(refreshed ? result.message : `${result.message} The list could not be refreshed yet.`);
      } catch (error) {
        console.error('Unable to delete managed review.', error);
        toast.error(error.message || 'The review could not be deleted.');
      } finally {
        setReviewSaving(false);
      }
      return;
    }
    if (
      activeSource.key === 'accountOpeningPage'
      && currentCollection === 'psxRegistration.formFields'
      && requestedDeleteRecord?.key === 'nomineeRelation'
    ) {
      toast.error('The nominee relationship field is required and cannot be deleted.');
      setDeleteRecordIndex(null);
      return;
    }

    if (
      activeSource.key === 'accountManagementPage'
      || (activeSource.key === 'accountOpeningPage' && currentCollection === 'markets')
      || (activeSource.key === 'accountOpeningPage' && currentCollection === 'occupationOptions')
      || (activeSource.key === 'accountOpeningPage' && ['requestFields', 'psxRegistration.formFields', 'psxRegistration.documentUploads'].includes(currentCollection))
    ) {
      if (records.length <= 1) {
        const minimumItemMessage = currentCollection === 'occupationOptions'
          ? 'Keep at least one occupation option available.'
          : currentCollection === 'markets'
            ? 'Keep at least one market available on this page.'
            : 'Keep at least one input or upload field available in this form.';
        toast.error(minimumItemMessage);
        setDeleteRecordIndex(null);
        return;
      }
    }
    if (activeSource.key === 'communityPage') {
      setCommunityPostSaving(true);
      try {
        const postId = requestedDeleteRecord?.id;
        if (!postId) throw new Error('This community post is missing its ID and cannot be deleted.');
        await requestCommunityManagementApi(`/collections/initialPosts/${encodeURIComponent(postId)}`, {
          method: 'DELETE'
        });
        const refreshed = await loadCommunityPosts();
        setDeleteRecordIndex(null);
        toast.success(refreshed ? 'Community post deleted.' : 'Post deleted. The list could not be refreshed yet.');
      } catch (error) {
        console.error('Unable to delete community post.', error);
        toast.error(error.message || 'Community post could not be deleted.');
      } finally {
        setCommunityPostSaving(false);
      }
      return;
    }
    if (activeSource.key === 'blogs') {
      setBlogPostSaving(true);
      try {
        const blogId = requestedDeleteRecord?.id || requestedDeleteRecord?.slug;
        if (!blogId) throw new Error('This blog is missing its ID and cannot be deleted.');
        const result = await requestBlogApi(`/${encodeURIComponent(blogId)}`, { method: 'DELETE' });
        setDeleteRecordIndex(null);
        try {
          await refreshBlogs();
          toast.success(result.message || 'Blog post deleted.');
        } catch {
          toast.success(`${result.message || 'Blog post deleted.'} The list could not be refreshed yet.`);
        }
      } catch (error) {
        console.error('Unable to delete blog post.', error);
        toast.error(error.message || 'The blog post could not be deleted.');
      } finally {
        setBlogPostSaving(false);
      }
      return;
    }
    if (activeSource.key === 'footerData' && currentCollection === 'legalLinks') {
      const itemId = requestedDeleteRecord?._id || requestedDeleteRecord?.id;
      if (!itemId) {
        toast.error('This legal document is missing its ID and cannot be deleted.');
        return;
      }
      setLegalLinkFileBusy(true);
      try {
        await deleteFooterLegalDocument(itemId);
        setDeleteRecordIndex(null);
        toast.success('Legal document deleted.');
      } catch (error) {
        console.error('Unable to delete footer legal document.', error);
        toast.error(error.message || 'Legal document could not be deleted.');
      } finally {
        setLegalLinkFileBusy(false);
      }
      return;
    }
    if (
      activeSource.key === 'footerData'
      && ['usefulLinks', 'socialLinks', 'communityGroups'].includes(currentCollection)
    ) {
      if (footerContentLoading || footerContentError) {
        toast.error(footerContentLoading
          ? 'Wait for Footer content to finish loading.'
          : 'Retry loading Footer content before editing it.');
        return;
      }
      const itemId = requestedDeleteRecord?._id || requestedDeleteRecord?.id;
      if (!itemId) {
        toast.error('This Footer item is missing its ID and cannot be deleted.');
        return;
      }
      setFooterContentSaving(true);
      try {
        await deleteFooterCollectionItem(currentCollection, itemId);
        setDeleteRecordIndex(null);
        toast.success('Footer item deleted.');
      } catch (error) {
        console.error('Unable to delete Footer item.', error);
        toast.error(error.message || 'Footer item could not be deleted.');
      } finally {
        setFooterContentSaving(false);
      }
      return;
    }
    const nextCollection = records.filter((_, index) => index !== deleteRecordIndex);
    const nextSource = Array.isArray(currentData) ? nextCollection : structuredClone(currentData);
    if (!Array.isArray(currentData)) setAtPath(nextSource, collectionPath, nextCollection);
    if (await commitSource(nextSource)) {
      setDeleteRecordIndex(null);
      toast.success('Item deleted.');
    }
  };

  const updateRecordField = (path, value) => {
    setRecordDraft((current) => {
      const next = structuredClone(current);
      if (path === '$value') return value;
      setAtPath(next, path, value);
      return next;
    });
  };

  const updateNavigationItems = (items) => {
    setRecordDraft((current) => ({ ...current, items }));
  };

  const updateContentField = (path, value) => {
    setContentDraft((current) => {
      const next = structuredClone(current);
      setAtPath(next, path, value);
      return next;
    });
  };

  const draftFields = recordDraft && typeof recordDraft === 'object'
    ? (activeSource.key === 'communityPage'
      ? getEditableFields(recordDraft).filter(({ path }) => ['category', 'content', 'mediaUrl'].includes(path))
      : getEditableFields(
        recordDraft,
        '',
        ['accountManagementPage', 'accountOpeningPage'].includes(activeSource.key) || isServiceCollection
      ).filter(({ path }) => !(activeSource.key === 'reviewsData' && path === 'role') && !(
      activeSource.key === 'blogs'
        && [
          'author.avatar', 'author.name', 'author.role', 'isLiked', 'likesCount',
          'mediaPublicId', 'publishDate', 'readTime', 'thumbnailPublicId', 'thumbnailUrl'
        ].includes(path)
    ) && !(
      activeSource.key === 'footerData'
      && currentCollection === 'legalLinks'
      && ['href', 'fileId', 'fileName', 'fileType', 'fileSize', 'fileUrl', 'resourceType'].includes(path)
    ) && !(
      activeSource.key === 'accountOpeningPage'
      && currentCollection === 'psxRegistration.formFields'
      && recordDraft.key === 'nomineeRelation'
      && ['id', 'key', 'section', 'type', 'required', 'visibleFor', 'options'].includes(path)
    ) && !(
      activeSource.key === 'contactPage'
      && currentCollection === 'contactInfo'
      && path === 'contactUrl'
      && !['Mail', 'Phone'].includes(recordDraft.icon)
      )))
    : [{ path: '$value', value: recordDraft }];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#070b09] text-white selection:bg-amber-300 selection:text-black">
      <AdminSidebar />
      <main className="relative z-10 min-h-screen space-y-6 px-4 pb-10 pt-20 sm:px-6 lg:ml-72 lg:px-8 lg:pt-8">
        <div className="pointer-events-none absolute -right-20 top-8 h-72 w-72 rounded-full bg-emerald-400/[0.07] blur-[110px]" />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="h-fit rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-3 shadow-xl">
            <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">Manage website</p>
            <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-1" aria-label="Website content sections">
              {managementSections.map(({ id, label, icon: Icon, accent }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(managementSections.find((section) => section.id === id))}
                  aria-current={activeSectionId === id ? 'page' : undefined}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-left text-xs font-semibold transition sm:gap-3 ${
                    activeSectionId === id
                      ? `bg-white/[0.06] ${accent}`
                      : 'border-transparent text-gray-400 hover:border-white/[0.08] hover:bg-white/[0.03] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                  <ArrowUpRight className="ml-auto hidden h-3.5 w-3.5 shrink-0 opacity-60 xl:block" />
                </button>
              ))}
            </nav>
          </aside>

          <section className="min-w-0 space-y-5 rounded-2xl border border-white/[0.08] bg-[#101713]/90 p-4 shadow-xl sm:p-6">
            <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${activeSection.accent}`}>
                  <activeSection.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-white sm:text-xl">{activeSection.label}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400">{activeSection.description}</p>
                </div>
              </div>
              {activeSection.sources.length > 1 && (
                <label className="w-full text-[10px] font-semibold uppercase tracking-wide text-gray-500 sm:w-auto">
                  Content source
                  <select
                    value={activeSource.key}
                    onChange={(event) => {
                      setActiveSourceKey(event.target.value);
                      setBankAccountImageDraft(null);
                    }}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs normal-case tracking-normal text-white outline-none focus:border-cyan-300/40 sm:min-w-52"
                  >
                    {activeSection.sources.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
              )}
            </div>

            {activeSource.key === 'contactPage' && (
              <div className={`flex flex-col gap-3 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                contactContentError
                  ? 'border-rose-300/20 bg-rose-300/[0.05] text-rose-100'
                  : 'border-cyan-300/15 bg-cyan-300/[0.04] text-gray-300'
              }`}>
                <p role={contactContentError ? 'alert' : 'status'}>
                  {contactContentLoading
                    ? 'Loading the live Contact page content...'
                    : contactContentError
                      ? `Contact content is unavailable: ${contactContentError}`
                      : 'Changes here are saved to the Contact API and appear on the client Contact page.'}
                </p>
                {contactContentError && (
                  <button
                    type="button"
                    onClick={() => void refreshContactPage().catch(() => {})}
                    className="shrink-0 font-bold text-rose-100 underline underline-offset-2"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {(activeSource.key === 'aboutSection' || activeSource.key === 'aboutPage') && (
              <div className={`flex flex-col gap-3 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                aboutContentError
                  ? 'border-rose-300/20 bg-rose-300/[0.05] text-rose-100'
                  : 'border-violet-300/15 bg-violet-300/[0.04] text-gray-300'
              }`}>
                <p role={aboutContentError ? 'alert' : 'status'}>
                  {aboutContentLoading
                    ? 'Loading About content from MongoDB...'
                    : aboutContentError
                      ? `About content is unavailable: ${aboutContentError}`
                      : 'About page and homepage content are shared through MongoDB and appear on the public site.'}
                </p>
                {aboutContentError && (
                  <button
                    type="button"
                    onClick={() => void refreshAboutContent().catch(() => {})}
                    className="shrink-0 font-bold text-rose-100 underline underline-offset-2"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {activeSource.key === 'footerData' && (
              <div className={`flex flex-col gap-3 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                footerContentError
                  ? 'border-rose-300/20 bg-rose-300/[0.05] text-rose-100'
                  : 'border-indigo-300/15 bg-indigo-300/[0.04] text-gray-300'
              }`}>
                <p role={footerContentError ? 'alert' : 'status'}>
                  {footerContentLoading
                    ? 'Loading the shared Footer content...'
                    : footerContentError
                      ? `Footer content is unavailable: ${footerContentError}`
                      : 'Footer edits are saved to the shared database and appear on client pages. Social profiles need their real URLs configured here.'}
                </p>
                {footerContentError && (
                  <button
                    type="button"
                    onClick={() => void refreshFooterData().catch(() => {})}
                    className="shrink-0 font-bold text-rose-100 underline underline-offset-2"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {activeSource.key === 'accountOpeningPage' && (
              <section className="space-y-4 rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
                      <Image className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-white">Bank account list image</h3>
                      <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-gray-400">
                        Upload or replace the picture clients see when they click “Bank Account Number” below the PSX deposit slip. Remove it any time.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={accountOpeningContentLoading}
                    onClick={() => setBankAccountImageDraft(String(bankAccountListImage))}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 py-2.5 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    {bankAccountListImage ? 'Manage image' : 'Upload image'}
                  </button>
                </div>
                {bankAccountListImage ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-black/20 p-3 sm:flex-row sm:items-center">
                    <img
                      src={bankAccountListImage}
                      alt="Current bank account list"
                      className="max-h-40 w-full rounded-lg object-contain sm:w-56"
                    />
                    <p className="text-[11px] text-emerald-200">Image is set and available to PSX applicants.</p>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/10 px-4 py-4 text-center text-xs text-gray-500">
                    No bank account list image uploaded. Clients will see a contact-support message until one is added.
                  </p>
                )}
              </section>
            )}

            {activeSource.key === 'accountManagementPage' && (
              <div className="space-y-4 rounded-2xl border border-lime-300/15 bg-lime-300/[0.04] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lime-300/20 bg-lime-300/10 text-lime-200">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-white">Client agreement PDF</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                        Upload the PDF clients should download. Only valid PDF files up to 20 MB are accepted.
                      </p>
                    </div>
                  </div>
                  <label className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                    agreementPdfBusy || !accountManagementPdfLoaded || accountManagementPdfError
                      ? 'cursor-not-allowed bg-lime-300/40 text-[#07100b]/70'
                      : 'bg-lime-300 text-[#07100b] hover:bg-lime-200'
                  }`}>
                    <Upload className="h-4 w-4" />
                    {agreementPdfBusy ? 'Saving PDF...' : accountManagementPdf ? 'Replace PDF' : 'Upload PDF'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={agreementPdfBusy || !accountManagementPdfLoaded || Boolean(accountManagementPdfError)}
                      onChange={handleAgreementPdfUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                {accountManagementPdfError && (
                  <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs text-rose-200">
                    Agreement PDF storage is unavailable: {accountManagementPdfError}
                  </p>
                )}

                {!accountManagementPdfLoaded ? (
                  <p className="text-xs text-gray-400">Checking saved agreement PDF...</p>
                ) : accountManagementPdf ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-black/20 p-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-lime-100">{accountManagementPdf.name}</p>
                      <p className="mt-1 text-[10px] text-gray-500">
                        {formatFileSize(accountManagementPdf.size)} · Updated {new Date(accountManagementPdf.updatedAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const url = URL.createObjectURL(accountManagementPdf.file);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = accountManagementPdf.name;
                          link.click();
                          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-300/15 px-3 py-2 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-300/10"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                      <button
                        type="button"
                        disabled={agreementPdfBusy}
                        onClick={() => setDeleteAgreementPdfOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300/15 px-3 py-2 text-[11px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/10 px-4 py-4 text-center text-xs text-gray-500">
                    No client agreement PDF uploaded. Clients cannot download the agreement until a PDF is added.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isReviewManagement ? 'Review page information' : 'Page content'}
                  </h3>
                  <p className="mt-1 text-[11px] text-gray-500">
                    {isReviewManagement
                      ? 'Page headings and review totals are shown here. Only individual review records can be edited.'
                      : 'Update headings, descriptions, links and other text fields.'}
                  </p>
                </div>
                {contentFields.length > 0 && !isReviewManagement && (
                  <button
                    type="button"
                    disabled={['aboutSection', 'aboutPage'].includes(activeSource.key) && (aboutContentLoading || aboutContentError)}
                    onClick={() => setContentDraft(structuredClone(currentData))}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit page fields
                  </button>
                )}
              </div>
              {contentFields.length ? (
                <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {contentFields.map(({ path, value }) => (
                    <div key={path} className="min-w-0 rounded-xl border border-white/[0.06] bg-black/15 p-3">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{readableLabel(path)}</dt>
                      <dd className="mt-1 break-words text-xs leading-relaxed text-gray-200">{formatContentValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-xs text-gray-500">
                  Manage your content records below.
                </p>
              )}
            </div>

            {(activeSource.collections.length > 0 || Array.isArray(currentData)) && (
              <div className="space-y-4 border-t border-white/[0.07] pt-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Content lists</h3>
                    <p className="mt-1 text-[11px] text-gray-500">
                      {isReviewManagement
                        ? 'Every review is listed below. Add, edit or remove review records; other review-page fields are read-only.'
                        : isServiceCollection
                          ? 'Add, edit or remove service cards and the highlight bullets shown to clients on /services.'
                        : isAboutCollection
                          ? 'Add, edit or remove About page statistics, stories, values, timeline milestones, and homepage feature highlights.'
                        : 'Manage repeating cards, stats, FAQs, slogans and posts.'}
                    </p>
                  </div>
                  {activeSource.collections.length > 1 && (
                    <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      List
                      <select
                        value={currentCollection}
                        onChange={(event) => {
                          setActiveSourceKey(`${activeSource.key}:${event.target.value}`);
                          setBankAccountImageDraft(null);
                        }}
                        className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs normal-case tracking-normal text-white outline-none focus:border-cyan-300/40 sm:min-w-52"
                      >
                        {activeSource.collections.map((collection) => (
                          <option key={collection} value={collection}>{readableLabel(collection)}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-gray-400">
                    {activeSource.key === 'communityPage'
                      ? `Showing ${records.length} of ${communityPostsTotal} community posts`
                      : `${records.length} item${records.length === 1 ? '' : 's'}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => openRecordEditor()}
                    disabled={
                      (activeSource.key === 'communityPage' && (communityPostsLoading || communityPostsError || communityPostSaving))
                      || (activeSource.key === 'blogs' && (blogsLoading || blogsError || blogPostSaving))
                      || (activeSource.key === 'footerData' && (footerContentLoading || footerContentError || footerContentSaving))
                      || (isAboutCollection && (aboutContentLoading || aboutContentError || aboutContentSaving))
                      || (activeSource.key === 'reviewsData' && (reviewLoading || Boolean(reviewError) || reviewSaving))
                      || (isAboutCollection && (aboutContentLoading || aboutContentError || aboutContentSaving))
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-300 px-3.5 py-2.5 text-xs font-extrabold text-[#07100b] transition hover:bg-emerald-200"
                  >
                    <Plus className="h-4 w-4" />
                    {isServiceCollection
                      ? 'Add service'
                      : isAboutCollection && currentCollection === 'features'
                        ? 'Add feature'
                        : 'Add item'}
                  </button>
                </div>

                {activeSource.key === 'reviewsData' && (
                  <div className="flex flex-col gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-3 text-xs text-gray-300 sm:flex-row sm:items-center sm:justify-between">
                    {reviewLoading ? (
                      <p role="status">Loading reviews from the shared database...</p>
                    ) : reviewError ? (
                      <p role="alert" className="text-rose-200">{reviewError}</p>
                    ) : (
                      <p>
                          {reviewRecords.length} reviews in the shared database. Client reviews publish immediately; the account role is sourced from the client profile.
                      </p>
                    )}
                    {reviewError && (
                      <button type="button" disabled={reviewLoading} onClick={() => void loadReviews()} className="font-bold text-amber-100 underline underline-offset-2 disabled:opacity-50">
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {activeSource.key === 'communityPage' && (
                  <div className="flex flex-col gap-2 rounded-xl border border-sky-300/15 bg-sky-300/[0.04] p-3 text-xs text-gray-300 sm:flex-row sm:items-center sm:justify-between">
                    {communityPostsLoading ? (
                      <p role="status">Loading posts from the live community feed...</p>
                    ) : communityPostsError ? (
                      <p role="alert" className="text-rose-200">{communityPostsError}</p>
                    ) : (
                      <p>These are live member and admin posts. Edits and moderation actions appear on the public community feed.</p>
                    )}
                    {activeSource.key === 'blogs' && (
                      <div className="flex flex-col gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.04] p-3 text-xs text-gray-300 sm:flex-row sm:items-center sm:justify-between">
                        {blogsLoading ? (
                          <p role="status">Loading blog posts from the live database...</p>
                        ) : blogsError ? (
                          <p role="alert" className="text-rose-200">{blogsError}</p>
                        ) : (
                          <p>These are the published blog posts shown on the client Blogs page and article pages.</p>
                        )}
                        {blogsError && (
                          <button type="button" onClick={() => void refreshBlogs().catch(() => {})} className="font-bold text-emerald-200 underline underline-offset-2">
                            Retry
                          </button>
                        )}
                      </div>
                    )}
                    {communityPostsError ? (
                      <button type="button" onClick={() => { setCommunityPostsLoading(true); void loadCommunityPosts(); }} className="font-bold text-sky-200 underline underline-offset-2">
                        Retry
                      </button>
                    ) : communityPostsTotalPages > communityPostsPage ? (
                      <button
                        type="button"
                        disabled={communityPostsLoading}
                        onClick={() => { setCommunityPostsLoading(true); void loadCommunityPosts(communityPostsPage + 1, true); }}
                        className="shrink-0 rounded-lg border border-sky-300/20 px-3 py-2 font-semibold text-sky-100 hover:bg-sky-300/10 disabled:opacity-50"
                      >
                        Load more
                      </button>
                    ) : null}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {records.map((record, index) => {
                    const isRequiredNomineeRelation = activeSource.key === 'accountOpeningPage'
                      && currentCollection === 'psxRegistration.formFields'
                      && record.key === 'nomineeRelation';
                    const RecordIcon = getContentIcon(record.icon);
                    const title = typeof record === 'string'
                      ? record
                      : record.title || record.name || record.label || record.author?.name || record.year || `${readableLabel(currentCollection)} ${index + 1}`;
                    const summary = typeof record === 'string'
                      ? ''
                      : record.description || record.content || record.review || record.desc || record.sub || record.role
                        || (record.options?.length ? `Options: ${record.options.join(', ')}` : '')
                        || (record.visibleFor?.length ? `Shown for: ${record.visibleFor.join(', ')}` : '')
                        || (activeSource.key === 'footerData' ? record.handle || record.href : '')
                        || record.fileName;
                    return (
                      <article key={record.id || `${activeSource.key}-${index}`} className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#090f0b] p-4">
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-gray-300">
                                {record.icon ? <RecordIcon className="h-4 w-4" /> : activeSectionId === 'reviews' ? <Star className="h-4 w-4" /> : activeSectionId === 'community' ? <MessageCircle className="h-4 w-4" /> : <Image className="h-4 w-4" />}
                              </span>
                              <div className="min-w-0">
                                <h4 className="break-words text-xs font-bold text-white">{title}</h4>
                                {(record.category || record.key || record.type) && <p className="mt-1 break-all text-[10px] text-cyan-200">{[record.category, record.key && `key: ${record.key}`, record.type].filter(Boolean).join(' · ')}</p>}
                              </div>
                            </div>
                            {typeof record.required === 'boolean' && (
                              <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${record.required ? 'bg-amber-300/10 text-amber-200' : 'bg-white/[0.05] text-gray-400'}`}>
                                {record.required ? 'Required' : 'Optional'}
                              </span>
                            )}
                            {record.rating && (
                              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-amber-200" aria-label={`${record.rating} out of 5 stars`}>
                                {isReviewManagement
                                  ? [1, 2, 3, 4, 5].map((star) => <Star key={star} className={`h-3 w-3 ${star <= record.rating ? 'fill-current' : 'text-gray-700'}`} />)
                                  : <Star className="h-3 w-3 fill-current" />}
                                {record.rating}
                              </span>
                            )}
                          </div>
                          {(record.image || record.mediaUrl || record.author?.avatar || record.imageUrl) && (
                            activeSource.key === 'communityPage' && (record.mediaUrl || record.image) ? (
                              <CommunityPostMedia
                                url={record.mediaUrl || record.image}
                                title={`${record.author?.name || 'Community'} post`}
                                mediaType={record.mediaType || 'image'}
                                thumbnailUrl={record.thumbnailUrl || ''}
                                controls
                                showExternalLink
                                className="mt-3 max-h-56 w-full overflow-hidden rounded-xl border border-white/[0.06] bg-black"
                                mediaClassName="max-h-56 w-full object-contain"
                              />
                            ) : record.mediaType === 'video' && activeSource.key === 'blogs' ? (
                              record.thumbnailUrl ? (
                                <BlogThumbnailMedia
                                  url={record.thumbnailUrl}
                                  title={`${record.title || 'Blog'} video thumbnail`}
                                  className="mt-3 h-32 w-full overflow-hidden rounded-xl border border-white/[0.06]"
                                  mediaClassName="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="mt-3 flex aspect-video w-full items-center justify-center gap-2 rounded-xl border border-white/[0.06] bg-black/50 text-xs font-semibold text-emerald-100">
                                  <Play className="h-4 w-4" /> Video thumbnail not set
                                </div>
                              )
                            ) : (
                              <img
                                src={record.mediaUrl || record.image || record.author?.avatar || record.imageUrl}
                                alt=""
                                className="mt-3 h-32 w-full rounded-xl border border-white/[0.06] object-cover"
                              />
                            )
                          )}
                          {summary && (
                            <p className={`mt-3 text-xs leading-relaxed text-gray-400 ${isReviewManagement ? 'whitespace-pre-wrap' : 'line-clamp-3'}`}>
                              {summary}
                            </p>
                          )}
                          {isServiceCollection && record.highlights?.length > 0 && (
                            <ul className="mt-3 space-y-1.5">
                              {record.highlights.slice(0, 3).map((highlight, highlightIndex) => (
                                <li key={`${record.id}-highlight-${highlightIndex}`} className="flex items-start gap-2 text-[10px] leading-relaxed text-emerald-100/75">
                                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
                                  <span className="line-clamp-1">{highlight}</span>
                                </li>
                              ))}
                              {record.highlights.length > 3 && (
                                <li className="pl-5 text-[10px] text-gray-500">
                                  +{record.highlights.length - 3} more highlights
                                </li>
                              )}
                            </ul>
                          )}
                          {isReviewManagement && (
                            <p className="mt-2 text-[10px] leading-relaxed text-gray-500">
                              {[record.role, record.location].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {record.publishDate && <p className="mt-2 text-[10px] text-gray-500">{record.publishDate} · {record.readTime}</p>}
                          {activeSource.key === 'blogs' && (
                            <p className="mt-2 text-[10px] text-gray-500">
                              {Number(record.likesCount) || 0} likes · {Array.isArray(record.comments) ? record.comments.length : 0} comments · /blog/{record.slug || record.id}
                            </p>
                          )}
                          {activeSource.key === 'communityPage' && (
                            <div className="mt-2 space-y-3">
                              <p className="text-[10px] text-gray-500">
                                {Number(record.likesCount) || 0} likes · {Array.isArray(record.comments) ? record.comments.length : 0} comments
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={communityPostSaving}
                                  onClick={() => void submitCommunityModeration(
                                    `/moderation/posts/${encodeURIComponent(record.id)}`,
                                    { unavailable: !record.isUnavailable }
                                  )}
                                  className="rounded-lg border border-amber-300/15 px-2.5 py-1.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-300/10 disabled:opacity-50"
                                >
                                  {record.isUnavailable ? 'Restore post' : 'Hide post'}
                                </button>
                                {record.author?.isAdmin ? (
                                  <span className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-gray-500">Admin account</span>
                                ) : record.author?.userId ? (
                                  <button
                                    type="button"
                                    disabled={communityPostSaving}
                                    onClick={() => setCommunityBanConfirmation({
                                      userId: record.author.userId,
                                      memberName: record.author.name || 'this member',
                                      banned: !record.author.isCommunityBanned
                                    })}
                                    className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold disabled:opacity-50 ${
                                      record.author.isCommunityBanned
                                        ? 'border-emerald-300/15 text-emerald-100 hover:bg-emerald-300/10'
                                        : 'border-rose-300/15 text-rose-100 hover:bg-rose-300/10'
                                    }`}
                                  >
                                    {record.author.isCommunityBanned ? 'Unban member' : 'Ban member'}
                                  </button>
                                ) : (
                                  <span className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-gray-500">Member account not linked</span>
                                )}
                                <button
                                  type="button"
                                  aria-expanded={Boolean(expandedCommunityComments[record.id])}
                                  disabled={communityPostSaving}
                                  onClick={() => setExpandedCommunityComments((current) => ({
                                    ...current,
                                    [record.id]: !current[record.id]
                                  }))}
                                  className="rounded-lg border border-sky-300/15 px-2.5 py-1.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-300/10 disabled:opacity-50"
                                >
                                  {expandedCommunityComments[record.id] ? 'Hide comments' : 'Manage comments'}
                                </button>
                              </div>
                              {expandedCommunityComments[record.id] && (
                                <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/20 p-2">
                                  {record.comments?.length ? record.comments.map((comment) => (
                                    <div key={comment.id} className="space-y-2 rounded-lg border border-white/[0.06] p-2.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-[10px] font-semibold text-gray-300">
                                          {comment.userName || 'Community Member'}
                                          {comment.isUnavailable && <span className="ml-2 text-amber-200">Hidden by admin</span>}
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                          <button
                                            type="button"
                                            disabled={communityPostSaving}
                                            onClick={() => void submitCommunityModeration(
                                              `/moderation/posts/${encodeURIComponent(record.id)}/comments/${encodeURIComponent(comment.id)}`,
                                              { unavailable: !comment.isUnavailable }
                                            )}
                                            className="rounded-md border border-amber-300/15 px-2 py-1 text-[9px] font-semibold text-amber-100 hover:bg-amber-300/10 disabled:opacity-50"
                                          >
                                            {comment.isUnavailable ? 'Restore comment' : 'Hide comment'}
                                          </button>
                                          {!comment.isAdmin && comment.userId ? (
                                            <button
                                              type="button"
                                              disabled={communityPostSaving}
                                              onClick={() => setCommunityBanConfirmation({
                                                userId: comment.userId,
                                                memberName: comment.userName || 'this member',
                                                banned: !comment.isCommunityBanned
                                              })}
                                              className={`rounded-md border px-2 py-1 text-[9px] font-semibold disabled:opacity-50 ${
                                                comment.isCommunityBanned
                                                  ? 'border-emerald-300/15 text-emerald-100 hover:bg-emerald-300/10'
                                                  : 'border-rose-300/15 text-rose-100 hover:bg-rose-300/10'
                                              }`}
                                            >
                                              {comment.isCommunityBanned ? 'Unban member' : 'Ban member'}
                                            </button>
                                          ) : comment.isAdmin ? (
                                            <span className="self-center text-[9px] text-gray-500">Admin account</span>
                                          ) : null}
                                        </div>
                                      </div>
                                      <p className={`whitespace-pre-wrap break-words text-[10px] leading-relaxed ${
                                        comment.isUnavailable ? 'text-amber-100' : 'text-gray-400'
                                      }`}>
                                        {comment.text}
                                      </p>
                                    </div>
                                  )) : (
                                    <p className="px-2 py-3 text-center text-[10px] text-gray-500">No comments on this post yet.</p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2 border-t border-white/[0.06] pt-3">
                          <button
                            type="button"
                            disabled={(communityPostSaving && activeSource.key === 'communityPage')
                              || (blogPostSaving && activeSource.key === 'blogs')
                              || (isAboutCollection && (aboutContentLoading || aboutContentError || aboutContentSaving))}
                            onClick={() => openRecordEditor(index)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.05] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/10 disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          {activeSource.key !== 'communityPage' && (
                            <button
                              type="button"
                              disabled={isRequiredNomineeRelation
                                || (blogPostSaving && activeSource.key === 'blogs')
                                || (isAboutCollection && (aboutContentLoading || aboutContentError || aboutContentSaving))}
                              onClick={() => setDeleteRecordIndex(index)}
                              aria-label={`Delete ${title}`}
                              title={isRequiredNomineeRelation ? 'This required field cannot be deleted.' : undefined}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-300/15 bg-rose-300/[0.04] px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-300/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-rose-300/[0.04]"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {!records.length && !communityPostsLoading && !communityPostsError && !reviewLoading && !reviewError && (
                    <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-xs text-gray-500 md:col-span-2">
                      {activeSource.key === 'communityPage' ? 'No live community posts yet. Publish the first post from here or the client community page.' : 'No items in this list yet. Use Add item to create the first one.'}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-start gap-2 rounded-xl border border-amber-300/10 bg-amber-300/[0.04] p-3 text-[10px] leading-relaxed text-gray-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              {activeSource.key === 'communityPage'
                ? 'Community page copy and posts are saved to the shared backend and are visible on the public community feed.'
                : activeSource.key === 'aboutSection' || activeSource.key === 'aboutPage'
                  ? 'About page content is stored in MongoDB and shared with every visitor. Public pages use the same saved content.'
                : 'Changes are stored in this browser and reflected on public pages in this application. For multiple admin devices, connect a shared backend.'}
            </div>
          </section>
        </div>
      </main>

      {contentDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={saveContentFields} className="my-auto max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl border border-cyan-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">{activeSource.label}</span>
                <h2 className="mt-1 text-xl font-black text-white">Edit page fields</h2>
              </div>
              <button type="button" onClick={() => setContentDraft(null)} aria-label="Close editor" className="rounded-xl border border-white/10 p-2 text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {getEditableFields(contentDraft, '', ['accountManagementPage', 'accountOpeningPage'].includes(activeSource.key))
                .filter(({ path }) => !(activeSource.key === 'accountOpeningPage' && path === 'psxRegistration.bankAccountListImage'))
                .map(({ path, value }) => (
                <label key={path} className="space-y-1.5 text-xs font-semibold text-gray-300">
                  {readableLabel(path)}
                {Array.isArray(value) ? (
                  <textarea
                    rows={Math.max(3, value.length)}
                    value={value.join('\n')}
                    onChange={(event) => updateContentField(path, event.target.value.split('\n').map((item) => item.trim()).filter(Boolean))}
                    className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
                  />
                ) : imageFieldPattern.test(path) ? (
                  <ImageFieldEditor
                    value={String(value)}
                    onChange={(nextValue) => updateContentField(path, nextValue)}
                  />
                ) : iconFieldPattern.test(path) ? (
                  <IconPicker value={String(value)} onChange={(nextValue) => updateContentField(path, nextValue)} />
                ) : typeof value === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={(event) => updateContentField(path, event.target.checked)}
                    className="ml-2 accent-cyan-300"
                  />
                ) : typeof value === 'number' ? (
                  <input
                    type="number"
                    value={value}
                    onChange={(event) => updateContentField(path, Number(event.target.value))}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
                  />
                ) : (
                  <textarea
                    rows={String(value).length > 80 ? 4 : 2}
                    value={value}
                    onChange={(event) => updateContentField(path, event.target.value)}
                    className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
                  />
                  )}
                </label>
              ))}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setContentDraft(null)} className="rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-gray-300 hover:bg-white/[0.05]">Cancel</button>
              <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-xs font-extrabold text-[#07100b] hover:bg-cyan-200">
                <Save className="h-4 w-4" /> Save page content
              </button>
            </div>
          </form>
        </div>
      )}

      {bankAccountImageDraft !== null && activeSource.key === 'accountOpeningPage' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveBankAccountListImage}
            className="my-auto max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl border border-cyan-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Account Opening</span>
                <h2 className="mt-1 text-xl font-black text-white">Manage bank account list image</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  Upload or paste an image URL. This image appears to PSX clients when they click “Bank Account Number.”
                </p>
              </div>
              <button
                type="button"
                disabled={bankAccountImageSaving}
                onClick={() => setBankAccountImageDraft(null)}
                aria-label="Close bank account list image manager"
                className="rounded-xl border border-white/10 p-2 text-gray-400 hover:text-white disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ImageFieldEditor
              value={bankAccountImageDraft}
              onChange={setBankAccountImageDraft}
            />
            <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={bankAccountImageSaving}
                onClick={() => setBankAccountImageDraft(null)}
                className="rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-gray-300 hover:bg-white/[0.05] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bankAccountImageSaving || accountOpeningContentLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-xs font-extrabold text-[#07100b] hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {bankAccountImageSaving ? 'Saving...' : bankAccountImageDraft ? 'Save image' : 'Remove image'}
              </button>
            </div>
          </form>
        </div>
      )}

      {recordDraft !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={saveRecord} className="my-auto max-h-[92vh] w-full max-w-3xl space-y-5 overflow-y-auto rounded-3xl border border-emerald-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">{readableLabel(currentCollection || activeSource.label)}</span>
                <h2 className="mt-1 text-xl font-black text-white">
                  {activeSource.key === 'reviewsData'
                    ? `${editingRecordIndex === null ? 'Create' : 'Edit'} client review`
                    : activeSource.key === 'communityPage'
                    ? `${editingRecordIndex === null ? 'Create' : 'Edit'} community post`
                    : isServiceCollection
                    ? `${editingRecordIndex === null ? 'Create' : 'Edit'} service card`
                    : `${editingRecordIndex === null ? 'Create' : 'Edit'} content item`}
                </h2>
                <p className="mt-1 text-xs text-gray-400">
                  {activeSource.key === 'reviewsData'
                    ? 'Manage the reviewer, their star rating, and whether the review is visible publicly.'
                    : activeSource.key === 'communityPage'
                    ? 'This post will be saved to the shared feed and visible to community members.'
                    : isServiceCollection
                    ? 'Manage the client-facing card details and add one highlight per line.'
                    : 'Update fields used by the corresponding public website section.'}
                </p>
                {activeSource.key === 'blogs' && (
                  <p className="mt-2 max-w-xl rounded-lg border border-emerald-300/15 bg-emerald-300/[0.04] px-3 py-2 text-[11px] leading-relaxed text-emerald-100">
                    Publish date is timestamped automatically, read time is calculated from the article, and the author profile is taken from your signed-in admin account.
                  </p>
                )}
                {activeSource.key === 'accountOpeningPage'
                  && currentCollection === 'psxRegistration.formFields'
                  && recordDraft.key === 'nomineeRelation' && (
                    <p className="mt-2 max-w-xl text-[11px] leading-relaxed text-amber-200">
                      This required dropdown is part of the PSX application validation. Its key, options, visibility, and input type are fixed to keep submitted applications valid.
                    </p>
                  )}
              </div>
              <button type="button" disabled={legalLinkFileBusy || footerContentSaving || communityPostSaving || communityMediaUploading || blogMediaUploading} onClick={closeRecordEditor} aria-label="Close item editor" className="rounded-xl border border-white/10 p-2 text-gray-400 hover:text-white disabled:cursor-not-allowed disabled:opacity-50">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {draftFields.map(({ path, value }) => {
                const FieldWrapper = path === 'mediaUrl' && activeSource.key === 'communityPage' ? 'div' : 'label';
                return (
                <div key={path} className={`space-y-2 ${(path === 'review' && activeSource.key === 'reviewsData') || (typeof value === 'string' && value.length > 90) ? 'sm:col-span-2' : ''}`}>
                        <FieldWrapper className="block space-y-1.5 text-xs font-semibold text-gray-300">
                  {activeSource.key === 'contactPage' && currentCollection === 'contactInfo' && path === 'contactUrl'
                    ? 'Gmail / WhatsApp URL'
                    : isServiceCollection && path === 'href'
                    ? 'Client page path'
                    : isServiceCollection && path === 'highlights'
                    ? 'Feature highlights'
                    : path === '$value' ? 'Text' : readableLabel(path)}
                {path === 'name' && activeSource.key === 'footerData' && currentCollection === 'socialLinks' ? (
                  <select
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="">Choose a platform</option>
                    {['Email', 'Facebook', 'Instagram', 'YouTube', 'WhatsApp', 'Telegram', 'Discord'].map((platform) => (
                      <option key={platform} value={platform}>{platform}</option>
                    ))}
                    {value && !['Email', 'Facebook', 'Instagram', 'YouTube', 'WhatsApp', 'Telegram', 'Discord'].includes(String(value)) && (
                      <option value={String(value)}>{String(value)}</option>
                    )}
                  </select>
                ) : path === 'href' && activeSource.key === 'footerData' && currentCollection === 'socialLinks' ? (
                  <input
                    type="text"
                    inputMode="url"
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    placeholder={recordDraft.name === 'Email' ? 'mailto:info@example.com' : 'https://your-profile.example'}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  />
                ) : path === 'mediaType' && activeSource.key === 'blogs' ? (
                  <select
                    value={String(value)}
                    disabled={blogMediaUploading}
                    onChange={(event) => {
                      updateRecordField('mediaUrl', '');
                      updateRecordField('mediaPublicId', '');
                      updateRecordField('thumbnailUrl', '');
                      updateRecordField('thumbnailPublicId', '');
                      updateRecordField('mediaType', event.target.value);
                    }}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="image">Image cover</option>
                    <option value="video">Video</option>
                  </select>
                ) : path === 'mediaUrl' && activeSource.key === 'blogs' ? (
                  <BlogMediaFieldEditor
                    value={String(value)}
                    mediaType={recordDraft.mediaType}
                    mediaPublicId={recordDraft.mediaPublicId || ''}
                    onUploadingChange={setBlogMediaUploading}
                    onChange={(media) => {
                      updateRecordField('mediaUrl', media.mediaUrl);
                      updateRecordField('mediaPublicId', media.mediaPublicId);
                    }}
                  />
                ) : path === 'contactUrl' && activeSource.key === 'contactPage' && currentCollection === 'contactInfo' ? (
                  <input
                    type="url"
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    placeholder={recordDraft.icon === 'Mail'
                      ? 'https://mail.google.com/mail/?view=cm&fs=1&to=...'
                      : 'https://wa.me/923001234567'}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  />
                ) : path === 'category' && activeSource.key === 'communityPage' ? (
                  <select
                      value={String(value)}
                      onChange={(event) => updateRecordField(path, event.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                      {communityCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                ) : path === 'rating' && activeSource.key === 'reviewsData' ? (
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Review rating">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <button
                        key={rating}
                        type="button"
                        role="radio"
                        aria-checked={Number(value) === rating}
                        aria-label={`${rating} star${rating > 1 ? 's' : ''}`}
                        onClick={() => updateRecordField(path, rating)}
                        className="rounded-md p-1 text-amber-300 hover:scale-110"
                      >
                        <Star className={`h-6 w-6 ${rating <= Number(value) ? 'fill-current' : 'text-gray-600'}`} />
                      </button>
                    ))}
                    <span className="ml-2 text-xs text-gray-400">{value} / 5</span>
                  </div>
                ) : path === 'content' && activeSource.key === 'communityPage' ? (
                  <textarea
                      rows={6}
                      required
                      maxLength={10000}
                      value={String(value)}
                      onChange={(event) => updateRecordField(path, event.target.value)}
                      className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  />
                ) : path === 'mediaUrl' && activeSource.key === 'communityPage' ? (
                  <CommunityMediaFieldEditor
                      value={String(value)}
                      mediaType={recordDraft.mediaType}
                      mediaPublicId={recordDraft.mediaPublicId || ''}
                      thumbnailUrl={recordDraft.thumbnailUrl || ''}
                      thumbnailPublicId={recordDraft.thumbnailPublicId || ''}
                      onUploadingChange={setCommunityMediaUploading}
                      onChange={(media) => {
                        updateRecordField('mediaUrl', media.mediaUrl);
                        updateRecordField('mediaType', media.mediaType);
                        updateRecordField('mediaPublicId', media.mediaPublicId);
                        updateRecordField('thumbnailUrl', media.thumbnailUrl);
                        updateRecordField('thumbnailPublicId', media.thumbnailPublicId);
                      }}
                  />
                ) : path === 'href' && isServiceCollection ? (
                  <input
                    type="text"
                    required
                    inputMode="url"
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    placeholder="/products"
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  />
                ) : path === 'type' && activeSource.key === 'navigation' ? (
                  <select
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="link">Link</option>
                    <option value="dropdown">Dropdown</option>
                  </select>
                ) : path === 'type' && activeSource.key === 'accountOpeningPage' ? (
                  <select
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="">Choose input type</option>
                    {(currentCollection === 'requestFields'
                      ? ['text', 'email', 'tel', 'textarea']
                      : ['text', 'email', 'tel', 'date', 'select']
                    ).map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                ) : path === 'section' && activeSource.key === 'accountOpeningPage' ? (
                  <select
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="">Choose a section</option>
                    <option value="applicant">Applicant</option>
                    <option value="nominee">Nominee</option>
                  </select>
                ) : path === 'requiredForOccupation' && activeSource.key === 'accountOpeningPage' ? (
                  <select
                    value={String(value)}
                    onChange={(event) => updateRecordField(path, event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                  >
                    <option value="">Not occupation-specific</option>
                    {['Employee / Salaried', 'Business / Owner'].map((occupation) => <option key={occupation} value={occupation}>{occupation}</option>)}
                  </select>
                ) : Array.isArray(value) ? (
                  <>
                    <textarea
                      rows={Math.max(3, value.length)}
                      value={value.join('\n')}
                      onChange={(event) => updateRecordField(path, event.target.value.split('\n').map((item) => item.trim()).filter(Boolean))}
                      className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40"
                    />
                    {isServiceCollection && path === 'highlights' && (
                      <span className="block text-[10px] font-normal text-gray-500">
                        One highlight per line, up to 12. These appear as check-mark bullets on the client service card.
                      </span>
                    )}
                  </>
                ) : imageFieldPattern.test(path) ? (
                  <ImageFieldEditor
                    value={String(value)}
                    onChange={(nextValue) => updateRecordField(path, nextValue)}
                  />
                ) : iconFieldPattern.test(path) ? (
                  <IconPicker value={String(value)} onChange={(nextValue) => updateRecordField(path, nextValue)} />
                ) : typeof value === 'boolean' ? (
                    <input type="checkbox" checked={value} onChange={(event) => updateRecordField(path, event.target.checked)} className="ml-2 accent-emerald-300" />
                  ) : typeof value === 'number' ? (
                    <input type="number" value={value} onChange={(event) => updateRecordField(path, Number(event.target.value))} className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40" />
                  ) : (
                    <textarea rows={String(value).length > 90 ? 5 : 2} value={value} onChange={(event) => updateRecordField(path, event.target.value)} className="w-full resize-y rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40" />
                  )}
                </FieldWrapper>
                  {path === 'mediaType' && activeSource.key === 'blogs' && recordDraft.mediaType === 'video' && (
                    <div className="space-y-1.5 text-xs font-semibold text-gray-300">
                      <p>Optional video thumbnail</p>
                      <BlogThumbnailFieldEditor
                        value={recordDraft.thumbnailUrl || ''}
                        thumbnailPublicId={recordDraft.thumbnailPublicId || ''}
                        onUploadingChange={setBlogMediaUploading}
                        onChange={(thumbnail) => {
                          updateRecordField('thumbnailUrl', thumbnail.thumbnailUrl);
                          updateRecordField('thumbnailPublicId', thumbnail.thumbnailPublicId);
                        }}
                      />
                    </div>
                  )}
                </div>
        );
      })}
            </div>
            {activeSource.key === 'footerData' && currentCollection === 'legalLinks' && (
              <section className="space-y-3 rounded-2xl border border-indigo-300/15 bg-indigo-300/[0.04] p-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Legal document</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                    Upload a PDF or image. The footer link will open this document. Maximum file size: 20 MB.
                  </p>
                </div>
                {(pendingLegalFile?.name || recordDraft.fileName) && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5">
                    <span className="min-w-0 break-all text-xs text-gray-200">
                      {pendingLegalFile?.name || recordDraft.fileName}
                      {pendingLegalFile ? ' · Selected, not uploaded yet' : ' · Saved in shared storage'}
                    </span>
                    {pendingLegalFile && (
                      <button
                        type="button"
                        disabled={legalLinkFileBusy}
                        onClick={removeLegalLinkFile}
                        className="shrink-0 rounded-lg border border-rose-300/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
                      >
                        Cancel selection
                      </button>
                    )}
                  </div>
                )}
                <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-300/20 bg-indigo-300/[0.06] px-3.5 py-2.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-300/15 ${legalLinkFileBusy ? 'pointer-events-none opacity-50' : ''}`}>
                  <Upload className="h-4 w-4" />
                  {legalLinkFileBusy ? 'Saving document...' : recordDraft.fileName ? 'Replace document' : 'Upload PDF or image'}
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
                    disabled={legalLinkFileBusy}
                    onChange={handleLegalLinkFileUpload}
                    className="sr-only"
                  />
                </label>
              </section>
            )}
            {activeSource.key === 'navigation' && recordDraft.type === 'dropdown' && (
              <section className="space-y-4 rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Dropdown menu items</h3>
                    <p className="mt-1 text-[11px] text-gray-400">Manage each title, description, badge and destination shown in the menu.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateNavigationItems([
                      ...(recordDraft.items || []),
                      { title: '', desc: '', badge: '', href: '' }
                    ])}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-300/20 px-3.5 py-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/10"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add dropdown item
                  </button>
                </div>
                {(recordDraft.items || []).map((item, index) => (
                  <div key={`${index}-${item.title}`} className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3 sm:grid-cols-2">
                    {[
                      ['title', 'Item title'],
                      ['desc', 'Description'],
                      ['badge', 'Badge'],
                      ['href', 'Destination URL']
                    ].map(([field, label]) => (
                      <label key={field} className="space-y-1.5 text-xs font-semibold text-gray-300">
                        {label}
                        <input
                          value={item[field] || ''}
                          onChange={(event) => updateRecordField(`items.${index}.${field}`, event.target.value)}
                          placeholder={field === 'href' ? '/page or https://...' : `Enter ${label.toLowerCase()}`}
                          className="w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/40"
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      onClick={() => updateNavigationItems(recordDraft.items.filter((_, itemIndex) => itemIndex !== index))}
                      className="inline-flex items-center justify-center gap-1.5 justify-self-start rounded-lg border border-rose-300/15 px-3 py-2 text-[11px] font-semibold text-rose-200 hover:bg-rose-300/10 sm:col-span-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove dropdown item
                    </button>
                  </div>
                ))}
                {!recordDraft.items?.length && (
                  <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-xs text-gray-500">Add a dropdown item to populate this menu.</p>
                )}
              </section>
            )}
            <div className="flex items-start gap-2 rounded-xl border border-amber-300/10 bg-amber-300/[0.04] p-3 text-[10px] leading-relaxed text-gray-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              {activeSource.key === 'reviewsData'
                ? 'Reviews are published immediately. Client account roles are fetched from the profile and shown with the Investrade prefix.'
                : activeSource.key === 'blogs'
                ? 'Blog content, author details, and media are saved to the shared backend. Likes and reader comments are preserved when editing a post.'
                : activeSource.key === 'communityPage'
                ? 'Hide policy-violating posts or comments to replace them with a privacy notice. Community bans do not suspend member accounts and can be reversed.'
                : 'Nested list fields such as comments are preserved on existing items and start empty on new items.'}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
              <button type="button" disabled={legalLinkFileBusy || footerContentSaving || aboutContentSaving || communityPostSaving || communityMediaUploading || blogMediaUploading || blogPostSaving || reviewSaving} onClick={closeRecordEditor} className="rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-gray-300 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={legalLinkFileBusy || footerContentSaving || aboutContentSaving || communityPostSaving || communityMediaUploading || blogMediaUploading || blogPostSaving || reviewSaving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 py-3 text-xs font-extrabold text-[#07100b] hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60">
                <Check className="h-4 w-4" />
                {legalLinkFileBusy
                  ? 'Saving document...'
                  : footerContentSaving
                  ? 'Saving Footer...'
                  : aboutContentSaving
                  ? 'Saving About...'
                  : blogPostSaving
                  ? 'Saving blog...'
                  : communityPostSaving
                  ? 'Saving post...'
                  : reviewSaving
                  ? 'Saving review...'
                  : activeSource.key === 'reviewsData'
                    ? editingRecordIndex === null ? 'Create review' : 'Save review'
                  : activeSource.key === 'blogs'
                    ? editingRecordIndex === null ? 'Publish blog' : 'Save blog'
                    : activeSource.key === 'communityPage'
                    ? editingRecordIndex === null ? 'Publish post' : 'Save post'
                    : editingRecordIndex === null ? 'Create item' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteRecordIndex !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-rose-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/15 bg-rose-300/[0.08] text-rose-200"><Trash2 className="h-5 w-5" /></span>
              <div>
                <h2 className="font-bold text-white">
                  {activeSource.key === 'blogs' ? 'Delete this blog post?' : 'Delete this content item?'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  {activeSource.key === 'reviewsData'
                    ? 'This review will be permanently removed from the shared database and client-facing review page.'
                    : activeSource.key === 'blogs'
                    ? 'This blog will be permanently removed from the shared database and client-facing blog pages.'
                    : activeSource.key === 'footerData'
                      ? 'This Footer item will be removed from the shared database and client-facing Footer.'
                      : 'This item will be removed from the public content in this browser.'}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={blogPostSaving || legalLinkFileBusy || footerContentSaving} onClick={() => setDeleteRecordIndex(null)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-white/[0.05] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={blogPostSaving || legalLinkFileBusy || footerContentSaving} onClick={deleteRecord} className="rounded-xl bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-[#190708] hover:bg-rose-300 disabled:opacity-50">
                {blogPostSaving || legalLinkFileBusy || footerContentSaving ? 'Deleting...' : activeSource.key === 'blogs' ? 'Delete blog' : 'Delete item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {communityBanConfirmation && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-rose-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/15 bg-rose-300/[0.08] text-rose-200"><ShieldCheck className="h-5 w-5" /></span>
              <div>
                <h2 className="font-bold text-white">
                  {communityBanConfirmation.banned ? 'Ban member from the community?' : 'Restore community access?'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  {communityBanConfirmation.banned
                    ? `${communityBanConfirmation.memberName} will no longer be able to publish posts, comment, or react. Their Investrade account and sign-in will remain active. You can unban them later.`
                    : `${communityBanConfirmation.memberName} will be able to publish posts, comment, and react again.`}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={communityPostSaving}
                onClick={() => setCommunityBanConfirmation(null)}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-white/[0.05] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={communityPostSaving}
                onClick={() => void confirmCommunityMemberBan()}
                className="rounded-xl bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-[#190708] hover:bg-rose-300 disabled:opacity-50"
              >
                {communityPostSaving
                  ? 'Saving...'
                  : communityBanConfirmation.banned ? 'Ban from community' : 'Restore access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteAgreementPdfOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-rose-300/15 bg-[#0b120e] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/15 bg-rose-300/[0.08] text-rose-200"><Trash2 className="h-5 w-5" /></span>
              <div>
                <h2 className="font-bold text-white">Delete client agreement PDF?</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">Clients will no longer be able to download the agreement until another PDF is uploaded.</p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={agreementPdfBusy} onClick={() => setDeleteAgreementPdfOpen(false)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-white/[0.05] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={agreementPdfBusy} onClick={handleAgreementPdfDelete} className="rounded-xl bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-[#190708] hover:bg-rose-300 disabled:opacity-50">
                {agreementPdfBusy ? 'Deleting...' : 'Delete PDF'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAnalytics;
