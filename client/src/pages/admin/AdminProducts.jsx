import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Sparkles,
  Bot,
  ShoppingCart,
  Plus,
  Edit,
  Trash2,
  Search,
  BellRing,
  X,
  Save,
  ChevronDown,
  CheckCircle2,
  XCircle,
  CalendarDays,
  Clock3,
  Download,
  ImagePlus,
  Upload,
  Video
} from 'lucide-react';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import dummyData from '../../assets/dummyData.json';
import { useAppContext } from '../../context/AppContext.jsx';
import { API_BASE_URL, apiFetch } from '../../config/api.js';
import { downloadAuthenticatedFile } from '../../utils/authenticatedDownloads.js';
import { isSupportedProductVideoUrl } from '../../utils/productVideo.js';
import { calculateVipPlanPrices } from '../../utils/currency.js';
import { useUsdPkrRate } from '../../hooks/useUsdPkrRate.js';
import ProductMedia from '../../components/ProductMedia.jsx';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const getProductPricingPlans = (product) => (
  Array.isArray(product.pricingPlans) && product.pricingPlans.length
    ? product.pricingPlans.map((plan, index) => ({
        ...plan,
        id: plan.id || `${product.id}-plan-${index}`,
        basePricePKR: plan.basePricePKR || plan.pricePKR || ''
      }))
    : [{
        id: 'standard',
        duration: 'Standard',
        basePricePKR: product.pricePKR || '',
        pricePKR: product.pricePKR || '',
        priceUSD: product.priceUSD || '',
        discount: '',
        isPopular: false
      }]
);

const normalizeProductResponse = (product) => ({
  ...product,
  id: product.id || product._id,
  isActive: product.isActive !== false,
  pricingPlans: (Array.isArray(product.pricingPlans) ? product.pricingPlans : []).map((plan, index) => ({
    ...plan,
    id: plan.id || `${product.id || product._id}-plan-${index}`
  })),
  features: Array.isArray(product.features) ? product.features : [],
  specs: (Array.isArray(product.specs) ? product.specs : []).map((spec) => {
    if (typeof spec !== 'string') return spec;
    const separator = spec.indexOf(':');
    return separator === -1
      ? { label: 'Specification', value: spec }
      : { label: spec.slice(0, separator).trim(), value: spec.slice(separator + 1).trim() };
  })
});

const getProductSpecsText = (specs = []) => specs.map((spec) => (
  typeof spec === 'string'
    ? spec
    : `${spec.label || ''}${spec.value ? `: ${spec.value}` : ''}`
)).join('\n');

const getPurchaseTimer = (purchase, now) => {
  if (purchase.status === 'PENDING') return { label: 'Starts after approval', state: 'pending' };
  if (purchase.status !== 'APPROVED' && purchase.status !== 'EXPIRED') {
    return { label: 'Not active', state: 'inactive' };
  }
  if (!purchase.expiresAt) return { label: 'Lifetime access', state: 'lifetime' };

  const expiryTime = new Date(purchase.expiresAt).getTime();
  if (!Number.isFinite(expiryTime)) return { label: 'Expiry date unavailable', state: 'unavailable' };

  const remaining = expiryTime - now;
  if (remaining <= 0) return { label: 'Expired', state: 'expired' };

  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining / 3_600_000) % 24);
  const minutes = Math.floor((remaining / 60_000) % 60);
  const seconds = Math.floor((remaining / 1_000) % 60);

  return {
    label: `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`,
    state: 'active'
  };
};

const AdminProducts = () => {
  const {
    products,
    setProducts,
    productsLoading,
    productsError,
    refreshProducts
  } = useAppContext();
  const { exchangeRate, exchangeRateLoading, exchangeRateError, retryExchangeRate } = useUsdPkrRate();
  const data = dummyData.productsPage;
  const [activeTab, setActiveTab] = useState('manage'); // 'manage' or 'purchases'

  // Database-backed product purchase records
  const [purchasesList, setPurchasesList] = useState([]);
  const [purchasesLoading, setPurchasesLoading] = useState(false);
  const [purchasesError, setPurchasesError] = useState('');
  const [purchasesReloadKey, setPurchasesReloadKey] = useState(0);
  const [updatingPurchaseId, setUpdatingPurchaseId] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState(null);

  // Modal State for Product Create / Edit
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productImageFile, setProductImageFile] = useState(null);
  const [productVideoFile, setProductVideoFile] = useState(null);
  const [isVideoSectionOpen, setIsVideoSectionOpen] = useState(true);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState(null);
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [productForm, setProductForm] = useState({
    title: '',
    category: 'Bots & Signals',
    badge: 'POPULAR',
    shortDesc: '',
    pricingPlans: [{ id: 'new-plan', duration: '', basePricePKR: '', discount: '', isPopular: false }],
    winRate: '88%',
    subscribers: '100+',
    mediaUrl: '',
    howItWorksVideoUrl: '',
    detailedDescription: '',
    featuresText: '',
    specsText: '',
    isActive: true
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const timerId = window.setInterval(() => setCurrentTime(Date.now()), 1_000);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (activeTab !== 'purchases') return undefined;
    let active = true;
    const loadPurchases = async () => {
      setPurchasesLoading(true);
      setPurchasesError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/products/product-purchases`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.purchases)) {
          throw new Error(result.message || 'Product purchases could not be loaded.');
        }
        if (active) setPurchasesList(result.purchases);
      } catch (error) {
        if (active) setPurchasesError(error.message || 'Product purchases could not be loaded.');
      } finally {
        if (active) setPurchasesLoading(false);
      }
    };
    void loadPurchases();
    return () => {
      active = false;
    };
  }, [activeTab, purchasesReloadKey]);

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // --- PRODUCTS CRUD HANDLERS ---
  const handleOpenProductModal = (product = null) => {
    setImagePreviewError(false);
    setProductImageFile(null);
    setProductVideoFile(null);
    setIsVideoSectionOpen(true);
    if (product) {
      setEditingProduct(product);
      setProductForm({
        title: product.title,
        category: product.category,
        badge: product.badge || 'POPULAR',
        shortDesc: product.shortDesc,
        pricingPlans: getProductPricingPlans(product),
        winRate: product.winRate,
        subscribers: product.subscribers,
        mediaUrl: product.mediaUrl,
        howItWorksVideoUrl: product.howItWorksVideoUrl || '',
        detailedDescription: product.detailedDescription || '',
        featuresText: (product.features || []).join('\n'),
        specsText: getProductSpecsText(product.specs || []),
        isActive: product.isActive !== false
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        title: '',
        category: 'Bots & Signals',
        badge: 'NEW BOT',
        shortDesc: '',
        pricingPlans: [{ id: 'new-plan', duration: '1 Month', basePricePKR: '', discount: '', isPopular: false }],
        winRate: '85.0%',
        subscribers: '50+',
        mediaUrl: '',
        howItWorksVideoUrl: '',
        detailedDescription: '',
        featuresText: '',
        specsText: '',
        isActive: true
      });
    }
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!exchangeRate?.rate) {
      triggerToast('The live USD/PKR rate is unavailable. Retry the rate before saving.');
      return;
    }

    const pricingPlans = productForm.pricingPlans
      .map((plan) => ({
        ...plan,
        duration: plan.duration.trim(),
        discount: plan.discount.trim()
      }))
      .map((plan) => {
        const prices = calculateVipPlanPrices(plan.basePricePKR, exchangeRate.rate, plan.discount);
        return prices ? { ...plan, ...prices } : { ...plan, pricePKR: '', priceUSD: '' };
      });

    if (!productForm.title.trim() || (!productImageFile && !productForm.mediaUrl.trim()) || pricingPlans.length === 0 || pricingPlans.some((plan) => (
      !plan.duration || !String(plan.basePricePKR || '').trim() || !plan.pricePKR || !plan.priceUSD
    ))) {
      triggerToast('Add product media, product name, and valid prices for every pricing plan.');
      return;
    }
    if (!productImageFile && !isSupportedProductVideoUrl(productForm.mediaUrl.trim())) {
      triggerToast('Enter a valid public HTTPS product media URL or upload an image.');
      return;
    }
    const keepsExistingCloudinaryVideo = editingProduct?.howItWorksVideoSource === 'cloudinary'
      && productForm.howItWorksVideoUrl === editingProduct.howItWorksVideoUrl;
    if (
      productForm.howItWorksVideoUrl.trim()
      && !productVideoFile
      && !keepsExistingCloudinaryVideo
      && !isSupportedProductVideoUrl(productForm.howItWorksVideoUrl.trim())
    ) {
      triggerToast('Enter a valid HTTPS video link. Temporary blob links cannot be shared; use a public media URL instead.');
      return;
    }

    const payload = new FormData();
    payload.append('title', productForm.title.trim());
    payload.append('category', productForm.category);
    payload.append('badge', productForm.badge.trim());
    payload.append('shortDesc', productForm.shortDesc.trim());
    payload.append('detailedDescription', productForm.detailedDescription.trim());
    payload.append('pricingPlans', JSON.stringify(pricingPlans));
    payload.append('features', JSON.stringify(productForm.featuresText.split(/\r?\n/).map((feature) => feature.trim()).filter(Boolean)));
    payload.append('specs', JSON.stringify(productForm.specsText.split(/\r?\n/).map((spec) => spec.trim()).filter(Boolean)));
    payload.append('winRate', productForm.winRate.trim());
    payload.append('subscribers', productForm.subscribers.trim());
    payload.append('isActive', String(Boolean(productForm.isActive)));
    if (productImageFile) {
      payload.append('image', productImageFile);
    } else {
      payload.append('mediaUrl', productForm.mediaUrl.trim());
    }
    payload.append('howItWorksVideoUrl', productForm.howItWorksVideoUrl.trim());
    if (productVideoFile) payload.append('howItWorksVideo', productVideoFile);

    setIsSavingProduct(true);
    try {
      const endpoint = editingProduct
        ? `${API_BASE_URL}/api/products/${encodeURIComponent(editingProduct.id)}`
        : `${API_BASE_URL}/api/products`;
      const response = await apiFetch(endpoint, {
        method: editingProduct ? 'PATCH' : 'POST',
        credentials: 'include',
        body: payload
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.product) {
        throw new Error(result.message || 'Product could not be saved.');
      }

      const savedProduct = normalizeProductResponse(result.product);
      setProducts((current) => editingProduct
        ? current.map((product) => product.id === savedProduct.id ? savedProduct : product)
        : [savedProduct, ...current.filter((product) => product.id !== savedProduct.id)]);
      setShowProductModal(false);
      setEditingProduct(null);
      setProductImageFile(null);
      setProductVideoFile(null);
      triggerToast(editingProduct ? 'Product details updated successfully.' : 'Product published to the catalog.');
    } catch (error) {
      console.error('Unable to save product to the database.', error);
      triggerToast(error.message || 'Product could not be saved. Please try again.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id, title) => {
    if (!window.confirm(`Are you sure you want to delete product "${title}"?`)) return;
    setDeletingProductId(id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Product could not be deleted.');
      }
      setProducts((current) => current.filter((product) => product.id !== id));
      triggerToast(`Product "${title}" deleted.`);
    } catch (error) {
      console.error('Unable to delete product from the database.', error);
      triggerToast(error.message || 'Product could not be deleted. Please try again.');
    } finally {
      setDeletingProductId(null);
    }
  };

  const updatePricingPlan = (planId, field, value) => {
    setProductForm((current) => ({
      ...current,
      pricingPlans: current.pricingPlans.map((plan) => (
        plan.id === planId ? { ...plan, [field]: value } : plan
      ))
    }));
  };

  const addPricingPlan = () => {
    setProductForm((current) => ({
      ...current,
      pricingPlans: [
        ...current.pricingPlans,
        { id: `plan-${Date.now()}-${current.pricingPlans.length}`, duration: '', basePricePKR: '', discount: '', isPopular: false }
      ]
    }));
  };

  const removePricingPlan = (planId) => {
    setProductForm((current) => ({
      ...current,
      pricingPlans: current.pricingPlans.filter((plan) => plan.id !== planId)
    }));
  };

  const handleProductImageUpload = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      triggerToast('Choose a valid image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      triggerToast('Product images must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProductImageFile(file);
        setProductForm((current) => ({ ...current, mediaUrl: reader.result }));
        setImagePreviewError(false);
      }
    };
    reader.onerror = () => triggerToast('Unable to read this image. Please try another file.');
    reader.readAsDataURL(file);
  };

  const handleProductVideoUpload = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) {
      triggerToast('Choose an MP4, WebM, or MOV video.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      triggerToast('Product videos must be 50 MB or smaller.');
      return;
    }

    setProductVideoFile(file);
    setProductForm((current) => ({ ...current, howItWorksVideoUrl: '' }));
  };

  // --- PURCHASES APPROVAL HANDLERS ---
  const handlePurchaseStatus = async (id, newStatus) => {
    setUpdatingPurchaseId(id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/products/product-purchases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const result = await response.json();
      if (result.purchase) {
        setPurchasesList((current) => current.map((purchase) => (
          purchase.id === id ? result.purchase : purchase
        )));
      }
      if (!response.ok || !result.success || !result.purchase) {
        throw new Error(result.message || 'Purchase status could not be updated.');
      }
      const emailSummary = newStatus === 'APPROVED'
        ? ` Customer receipt emailed: ${result.emailDelivery?.customer ? 'yes' : 'no'}; admin receipts sent: ${result.emailDelivery?.adminsSent || 0}.`
        : '';
      triggerToast(`Purchase order marked as "${newStatus}".${emailSummary} ${result.warnings?.join(' ') || ''}`.trim());
    } catch (error) {
      triggerToast(error.message || 'Purchase status could not be updated.');
    } finally {
      setUpdatingPurchaseId(null);
    }
  };

  const handleResendPurchaseReceipt = async (purchase) => {
    setUpdatingPurchaseId(purchase.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/products/product-purchases/${encodeURIComponent(purchase.id)}/receipt`, {
        method: 'POST',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.purchase) {
        throw new Error(result.message || 'Receipt emails could not be sent.');
      }
      setPurchasesList((current) => current.map((item) => (
        item.id === purchase.id ? result.purchase : item
      )));
      const warnings = result.warnings?.join(' ') || '';
      triggerToast(
        `Receipt email sent to client: ${result.emailDelivery?.customer ? 'yes' : 'no'}; admin receipts sent: ${result.emailDelivery?.adminsSent || 0}. ${warnings}`.trim()
      );
    } catch (error) {
      triggerToast(error.message || 'Receipt emails could not be sent.');
    } finally {
      setUpdatingPurchaseId(null);
    }
  };

  if (!data) return null;

  // Search Filter
  const filteredProducts = products.filter(
    (p) =>
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredPurchases = purchasesList.filter(
    (pur) =>
      String(pur.userName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(pur.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(pur.productTitle || '').toLowerCase().includes(searchQuery.toLowerCase())
  );
  const getDisplayStatus = (purchase) => (
    purchase.status === 'APPROVED' && purchase.expiresAt
      && new Date(purchase.expiresAt).getTime() <= currentTime
      ? 'EXPIRED'
      : purchase.status
  );
  const getTimerStyle = (state) => {
    if (state === 'expired') return 'border-rose-400/25 bg-rose-400/10 text-rose-200';
    if (state === 'active') return 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200';
    if (state === 'lifetime') return 'border-violet-400/20 bg-violet-400/[0.07] text-violet-200';
    if (state === 'pending') return 'border-amber-400/20 bg-amber-400/[0.07] text-amber-200';
    return 'border-white/10 bg-white/[0.04] text-gray-400';
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#020602] text-white selection:bg-amber-400 selection:text-black">
      {/* ---------------- 1. ADMIN SIDEBAR ---------------- */}
      <AdminSidebar />

      {/* ---------------- TOASTER ---------------- */}
      {toastMessage && (
        <div className="fixed right-4 top-24 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border-2 border-amber-400 bg-[#1c1800] p-4 text-white shadow-[0_0_30px_rgba(251,191,36,0.6)] animate-in fade-in duration-300 sm:right-8 sm:max-w-md">
          <BellRing className="w-5 h-5 text-amber-400 shrink-0 animate-bounce" />
          <p className="text-xs font-extrabold">{toastMessage}</p>
        </div>
      )}

      {/* ---------------- 2. MAIN CONTENT AREA ---------------- */}
      <main className="relative z-10 mx-auto min-h-screen w-full min-w-0 space-y-6 px-4 pb-10 pt-20 sm:space-y-8 sm:px-6 lg:ml-72 lg:w-[calc(100%-18rem)] lg:px-8 lg:pt-8 2xl:px-12">
        
        {/* Background Ambient Glow */}
        <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[400px] bg-gradient-to-tr from-amber-400/20 via-yellow-500/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* ---------------- 3. PAGE HEADER ---------------- */}
        <div className="flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-amber-400/35 bg-gradient-to-r from-[#0e0c02] via-[#1c1800] to-[#0e0c02] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-7 xl:flex-row xl:items-center">
          <div className="min-w-0 space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
              <span>{dummyData.adminProductsManagementPage?.badge || 'Store Control'}</span>
            </div>

            <h1 className="break-words text-2xl font-black tracking-tight text-white sm:text-3xl xl:text-4xl">
              Products & Purchases Control
            </h1>

            <p className="max-w-2xl text-xs leading-relaxed text-gray-300 sm:text-sm">
              {dummyData.adminProductsManagementPage?.subheading}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 xl:w-auto">
            <AdminReportButton
              title={activeTab === 'manage' ? 'Investrade Product Catalog' : 'Investrade Product Purchases'}
              fileName={activeTab === 'manage' ? 'investrade-product-catalog' : 'investrade-product-purchases'}
              rows={activeTab === 'manage' ? filteredProducts : filteredPurchases}
              columns={activeTab === 'manage'
                ? [
                    { key: 'title', label: 'Product' },
                    { key: 'category', label: 'Category' },
                    { key: 'badge', label: 'Badge' },
                    { key: 'subscribers', label: 'Subscribers' },
                    { key: 'winRate', label: 'Win Rate' },
                    { key: 'isActive', label: 'Active', value: (row) => row.isActive ? 'Yes' : 'No' }
                  ]
                : [
                    { key: 'userName', label: 'Customer' },
                    { key: 'email', label: 'Email' },
                    { key: 'productTitle', label: 'Product' },
                    { key: 'plan', label: 'Plan' },
                    { key: 'status', label: 'Status' },
                    { key: 'pricePKR', label: 'PKR Price' },
                    { key: 'createdAt', label: 'Purchased', value: (row) => row.createdAt ? new Date(row.createdAt).toLocaleString() : '-' }
                  ]}
            />
            {activeTab === 'manage' && (
              <button
                onClick={() => handleOpenProductModal()}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-400 px-5 py-3.5 text-xs font-extrabold text-black shadow-[0_0_25px_rgba(251,191,36,0.4)] transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-amber-200 sm:w-auto sm:text-sm"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Add New FinTech Product</span>
              </button>
            )}
          </div>
        </div>

        {/* ---------------- 4. MAIN TOGGLE TABS (Manage Products vs Purchases History) ---------------- */}
        <div className="flex min-w-0 flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="grid w-full min-w-0 grid-cols-2 gap-1.5 rounded-2xl border border-amber-400/30 bg-[#080702] p-1.5 shadow-xl lg:max-w-2xl">
            <button
              onClick={() => setActiveTab('manage')}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-[10px] font-extrabold transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-200/50 sm:gap-2 sm:px-3 sm:text-xs ${
                activeTab === 'manage'
                  ? 'bg-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.5)] scale-[1.02]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Bot className="w-4 h-4" />
              <span className="truncate">Products ({products.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('purchases')}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-[10px] font-extrabold transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-200/50 sm:gap-2 sm:px-3 sm:text-xs ${
                activeTab === 'purchases'
                  ? 'bg-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.5)] scale-[1.02]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="truncate">Purchases ({purchasesList.length})</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={activeTab === 'manage' ? 'Search products...' : 'Search buyer email or item...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#121003] border border-amber-400/30 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: PRODUCTS MANAGEMENT (CRUD)                        */}
        {/* ======================================================== */}
        {activeTab === 'manage' && (
          <>
            {productsLoading && products.length === 0 && (
              <div role="status" className="rounded-2xl border border-amber-400/20 bg-[#080702]/80 p-8 text-center text-sm text-gray-300">
                Loading products from the catalog...
              </div>
            )}
            {productsError && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-4 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between">
                <span>{productsError}</span>
                <button
                  type="button"
                  onClick={() => void refreshProducts()}
                  className="min-h-10 rounded-lg border border-rose-200/20 px-4 font-bold transition hover:bg-rose-200/10"
                >
                  Retry loading products
                </button>
              </div>
            )}
            {!productsLoading && !productsError && filteredProducts.length === 0 && (
              <div className="rounded-2xl border border-amber-400/15 bg-[#080702]/80 p-8 text-center">
                <Bot className="mx-auto h-8 w-8 text-amber-300" />
                <h3 className="mt-3 text-sm font-bold text-white">
                  {products.length ? 'No products match your search.' : 'Your product catalog is ready.'}
                </h3>
                <p className="mt-1 text-xs text-gray-400">
                  {products.length ? 'Try another product title or category.' : 'Add a product to publish it to the client catalog.'}
                </p>
              </div>
            )}
            <div className="grid min-w-0 grid-cols-1 gap-4 animate-in fade-in duration-300 xl:grid-cols-2 2xl:gap-6">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                className="rounded-3xl bg-[#080702]/90 border border-amber-400/30 hover:border-amber-400/60 transition-all duration-300 shadow-2xl backdrop-blur-2xl flex flex-col justify-between overflow-hidden group"
              >
                <div>
                  {/* Media Banner */}
                  <div className="h-48 w-full overflow-hidden relative">
                    <ProductMedia
                      url={prod.mediaUrl}
                      title={prod.title}
                      controls={false}
                      className="h-full w-full"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080702] via-transparent to-transparent opacity-90"></div>

                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-amber-300 text-[10px] font-extrabold border border-amber-400/30">
                      {prod.category}
                    </span>

                    {prod.badge && (
                      <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase shadow-md">
                        {prod.badge}
                      </span>
                    )}
                    <span className={`absolute bottom-3 right-3 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase ${
                      prod.isActive === false
                        ? 'border-gray-300/20 bg-gray-950/85 text-gray-300'
                        : 'border-emerald-300/25 bg-emerald-950/85 text-emerald-200'
                    }`}>
                      {prod.isActive === false ? 'Hidden from clients' : 'Published'}
                    </span>
                  </div>

                  {/* Body Content */}
                  <div className="p-6 space-y-3">
                    <h3 className="text-lg font-black text-white group-hover:text-amber-300 transition-colors">
                      {prod.title}
                    </h3>

                    <p className="text-xs text-gray-300 line-clamp-2 leading-relaxed">
                      {prod.shortDesc}
                    </p>

                    {prod.howItWorksVideoUrl && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/20 bg-amber-300/[0.07] px-2.5 py-1 text-[9px] font-bold text-amber-100">
                        <Video className="h-3 w-3" /> How AI Bot Works video is live
                      </span>
                    )}

                    <div className="space-y-2 pt-2">
                      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                        <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
                        {getProductPricingPlans(prod).length} pricing {getProductPricingPlans(prod).length === 1 ? 'option' : 'options'}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {getProductPricingPlans(prod).map((plan) => (
                          <div key={plan.id} className="min-w-0 rounded-xl border border-amber-400/15 bg-[#121003] p-2.5">
                            <span className="block truncate text-[10px] font-semibold text-gray-400">{plan.duration}</span>
                            <span className="mt-1 block truncate font-mono text-xs font-bold text-amber-300">{plan.pricePKR}</span>
                            <span className="mt-0.5 block truncate font-mono text-[10px] text-gray-300">{plan.priceUSD}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
                      <span>Win Rate: <strong className="text-amber-300">{prod.winRate}</strong></span>
                      <span>Subscribers: <strong className="text-white">{prod.subscribers}</strong></span>
                    </div>
                  </div>
                </div>

                {/* Footer Action Buttons */}
                <div className="px-6 py-4 border-t border-amber-400/15 bg-[#121003]/80 flex items-center justify-between gap-3">
                  <button
                    onClick={() => handleOpenProductModal(prod)}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/40 text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit Product Details</span>
                  </button>

                  <button
                    onClick={() => handleDeleteProduct(prod.id, prod.title)}
                    disabled={deletingProductId === prod.id}
                    title="Delete Product"
                    aria-label={`Delete ${prod.title}`}
                    className="p-2.5 rounded-xl bg-[#080702] border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white transition-all cursor-pointer disabled:cursor-wait disabled:opacity-50"
                  >
                    {deletingProductId === prod.id ? <Clock3 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>

              </div>
            ))}
            </div>
          </>
        )}

        {/* ======================================================== */}
        {/* TAB 2: CLIENT PURCHASES & SUBSCRIPTIONS AUDIT            */}
        {/* ======================================================== */}
        {activeTab === 'purchases' && (
          <div className="min-w-0 space-y-5 rounded-2xl border border-amber-400/30 bg-[#080702]/90 p-4 shadow-2xl backdrop-blur-xl animate-in fade-in duration-300 sm:space-y-6 sm:rounded-3xl sm:p-6 lg:p-8">
            <h3 className="flex items-start gap-2 border-b border-amber-400/20 pb-4 text-base font-black text-white sm:text-lg">
              <ShoppingCart className="w-5 h-5 text-amber-400" />
              Client Product Subscriptions ({filteredPurchases.length})
            </h3>
            <p className="text-xs leading-relaxed text-gray-400">
              These orders are activated immediately and do not represent real payments. Subscription records and any admin status changes are saved in the database.
            </p>
            {purchasesError && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-4 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between">
                <span>{purchasesError}</span>
                <button
                  type="button"
                  onClick={() => setPurchasesReloadKey((current) => current + 1)}
                  className="min-h-10 rounded-lg border border-rose-200/20 px-4 font-bold transition hover:bg-rose-200/10"
                >
                  Retry loading purchases
                </button>
              </div>
            )}
            {purchasesLoading && (
              <p role="status" className="rounded-xl border border-amber-400/15 bg-[#121003]/70 p-5 text-center text-xs text-gray-300">
                Loading product purchases from the database...
              </p>
            )}
            {!purchasesLoading && !purchasesError && filteredPurchases.length === 0 && (
              <p className="rounded-xl border border-white/[0.07] p-6 text-center text-sm text-gray-400">
                {purchasesList.length ? 'No purchases match your search.' : 'No product subscriptions have been created yet.'}
              </p>
            )}

            <div className="space-y-3 lg:hidden">
              {filteredPurchases.map((pur) => {
                const timer = getPurchaseTimer(pur, currentTime);
                const displayStatus = getDisplayStatus(pur);

                return (
                  <article key={pur.id} className="space-y-3 rounded-xl border border-amber-400/15 bg-[#121003]/80 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="break-words text-sm font-bold text-white">{pur.userName}</h4>
                      <p className="break-all text-[10px] text-gray-400">{pur.email}</p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-black uppercase ${
                      displayStatus === 'APPROVED'
                        ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                        : displayStatus === 'PENDING'
                          ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                          : 'border-red-400/30 bg-red-400/10 text-red-300'
                    }`}>
                      {displayStatus}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3 text-xs">
                    <div className="col-span-2 min-w-0">
                      <dt className="text-[10px] text-gray-500">Product</dt>
                      <dd className="break-words font-semibold text-amber-200">{pur.productTitle}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] text-gray-500">Amount (not charged)</dt>
                      <dd className="break-words font-mono font-semibold text-gray-200">{pur.pricePaid}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] text-gray-500">Purchase date</dt>
                      <dd className="break-words text-gray-300">{pur.purchasedOn}</dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-[10px] text-gray-500">Subscription timer</dt>
                      <dd className={`mt-1 inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-bold ${getTimerStyle(timer.state)}`}>
                        {timer.state === 'active' || timer.state === 'pending' ? <Clock3 className="h-3.5 w-3.5" /> : null}
                        {timer.label}
                      </dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-[10px] text-gray-500">Payment method</dt>
                      <dd className="break-words text-gray-300">{pur.paymentMethodLabel || pur.paymentMethod} · Not charged</dd>
                      {pur.receiptAvailable && (
                        <button
                          type="button"
                          onClick={() => {
                            void downloadAuthenticatedFile(
                              `${API_BASE_URL}/api/products/product-purchases/${encodeURIComponent(pur.id)}/receipt`,
                              `${pur.productTitle || 'product'}-receipt.pdf`
                            ).catch((error) => toast.error(error.message || 'The receipt could not be downloaded.'));
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-200 underline decoration-emerald-200/40 underline-offset-2 hover:text-emerald-100"
                        >
                          <Download className="h-3 w-3" /> Receipt PDF
                          {pur.receiptSentAt ? ' · emailed to client' : ' · client email pending'}
                        </button>
                      )}
                      {pur.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => handleResendPurchaseReceipt(pur)}
                          disabled={updatingPurchaseId === pur.id}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-200 underline decoration-amber-200/40 underline-offset-2 hover:text-amber-100 disabled:opacity-50"
                        >
                          {pur.receiptAvailable ? 'Resend receipt to both sides' : 'Generate & email receipt'}
                        </button>
                      )}
                      {pur.adminEmailsSentAt && (
                        <p className="mt-1 text-[10px] text-gray-400">Admin receipt email sent</p>
                      )}
                      {pur.paymentProofUrl && (
                        <a
                          href={pur.paymentProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex text-[10px] font-bold text-cyan-200 underline decoration-cyan-200/40 underline-offset-2 hover:text-cyan-100"
                        >
                          View payment proof
                        </a>
                      )}
                    </div>
                  </dl>
                  {displayStatus === 'PENDING' && (
                    <div className="flex gap-2 border-t border-white/[0.06] pt-3">
                      <button
                        type="button"
                        onClick={() => handlePurchaseStatus(pur.id, 'APPROVED')}
                        disabled={updatingPurchaseId === pur.id}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2.5 text-xs font-bold text-black transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePurchaseStatus(pur.id, 'REJECTED')}
                        disabled={updatingPurchaseId === pur.id}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-500/15 px-3 py-2.5 text-xs font-bold text-red-200 transition hover:bg-red-500/25 focus:outline-none focus:ring-2 focus:ring-red-300"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  )}
                  </article>
                );
              })}
              {filteredPurchases.length === 0 && (
                <p className="rounded-xl border border-white/[0.07] p-6 text-center text-sm text-gray-400">No purchases match your search.</p>
              )}
            </div>

            <div className="hidden overflow-x-auto rounded-xl border border-amber-400/15 lg:block">
              <table className="w-full min-w-[850px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-amber-400/20 text-[11px] font-black uppercase text-gray-400">
                    <th className="py-3 px-4">Client Name & Email</th>
                    <th className="py-3 px-4">Purchased Product</th>
                    <th className="py-3 px-4">Amount (not charged)</th>
                    <th className="py-3 px-4">Method / Channel</th>
                    <th className="py-3 px-4">Purchase Date</th>
                    <th className="py-3 px-4">Subscription Timer</th>
                    <th className="py-3 px-4 text-right">Approval Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-400/10 text-xs">
                  {filteredPurchases.map((pur) => {
                    const timer = getPurchaseTimer(pur, currentTime);
                    const displayStatus = getDisplayStatus(pur);

                    return (
                      <tr key={pur.id} className="transition-colors hover:bg-[#121003]">
                      <td className="py-4 px-4">
                        <div className="font-black text-white">{pur.userName}</div>
                        <div className="text-[10px] text-gray-400 font-mono">{pur.email}</div>
                      </td>

                      <td className="py-4 px-4 font-bold text-amber-300">{pur.productTitle}</td>

                      <td className="py-4 px-4 font-mono font-bold text-white">{pur.pricePaid}</td>

                      <td className="py-4 px-4 text-gray-300">
                        <span>{pur.paymentMethodLabel || pur.paymentMethod} · Not charged</span>
                        {pur.receiptAvailable && (
                          <button
                            type="button"
                            onClick={() => {
                              void downloadAuthenticatedFile(
                                `${API_BASE_URL}/api/products/product-purchases/${encodeURIComponent(pur.id)}/receipt`,
                                `${pur.productTitle || 'product'}-receipt.pdf`
                              ).catch((error) => toast.error(error.message || 'The receipt could not be downloaded.'));
                            }}
                            className="mt-1 flex items-center gap-1 text-[10px] font-bold text-emerald-200 underline decoration-emerald-200/40 underline-offset-2 hover:text-emerald-100"
                          >
                            <Download className="h-3 w-3" /> Receipt PDF
                          </button>
                        )}
                        {pur.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleResendPurchaseReceipt(pur)}
                            disabled={updatingPurchaseId === pur.id}
                            className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-200 underline decoration-amber-200/40 underline-offset-2 hover:text-amber-100 disabled:opacity-50"
                          >
                            {pur.receiptAvailable ? 'Resend to both sides' : 'Generate & email receipt'}
                          </button>
                        )}
                        {pur.receiptSentAt && (
                          <span className="mt-1 block text-[10px] text-gray-400">Client receipt emailed</span>
                        )}
                        {pur.adminEmailsSentAt && (
                          <span className="mt-1 block text-[10px] text-gray-400">Admin receipt emailed</span>
                        )}
                        {pur.paymentProofUrl && (
                          <a
                            href={pur.paymentProofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-2 text-[10px] font-bold text-cyan-200 underline decoration-cyan-200/40 underline-offset-2 hover:text-cyan-100"
                          >
                            Proof
                          </a>
                        )}
                      </td>

                      <td className="py-4 px-4 text-gray-400 font-mono">{pur.purchasedOn}</td>

                      <td className="px-4 py-4">
                        <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-bold ${getTimerStyle(timer.state)}`}>
                          {timer.state === 'active' || timer.state === 'pending' ? <Clock3 className="h-3.5 w-3.5" /> : null}
                          {timer.label}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-right">
                        {displayStatus === 'PENDING' ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handlePurchaseStatus(pur.id, 'APPROVED')}
                              disabled={updatingPurchaseId === pur.id}
                              title="Approve Subscription"
                              aria-label={`Approve ${pur.userName}'s purchase`}
                              className="p-1.5 rounded-lg bg-amber-400 text-black hover:bg-yellow-300 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handlePurchaseStatus(pur.id, 'REJECTED')}
                              disabled={updatingPurchaseId === pur.id}
                              title="Reject Purchase"
                              aria-label={`Reject ${pur.userName}'s purchase`}
                              className="p-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                              displayStatus === 'APPROVED'
                                ? 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30'
                                : displayStatus === 'EXPIRED'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  : 'bg-red-500/20 text-red-400 border-red-500/50'
                            }`}
                          >
                            {displayStatus}
                          </span>
                        )}
                      </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>

      {/* ---------------- 5. CREATE / EDIT PRODUCT MODAL ---------------- */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-5">
          <div className="relative my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col space-y-4 overflow-hidden rounded-2xl border border-amber-400/40 bg-[#080702] p-4 shadow-[0_0_50px_rgba(251,191,36,0.35)] animate-in fade-in duration-300 sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-3xl sm:p-6 lg:p-8">
            
            <button
              onClick={() => setShowProductModal(false)}
              type="button"
              aria-label="Close product form"
              className="absolute right-4 top-4 z-10 rounded-lg p-1 text-gray-400 transition hover:bg-amber-400/10 hover:text-white sm:right-6 sm:top-6"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="flex shrink-0 items-center gap-2 pr-10 text-lg font-black text-white sm:text-xl">
              <Bot className="w-5 h-5 text-amber-400" />
              {editingProduct ? 'Edit FinTech Product' : 'Add New FinTech Product'}
            </h3>

            <form onSubmit={handleSaveProduct} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1 sm:pr-2">
              
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Product Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Investrade AI Signal Engine"
                  value={productForm.title}
                  onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Category *</label>
                  <select
                    value={productForm.category}
                    onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="Bots & Signals">Bots & Signals</option>
                    <option value="Staking & Earn">Staking & Earn</option>
                    <option value="Copy Trading">Copy Trading</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Badge Label</label>
                  <input
                    type="text"
                    placeholder="e.g. MOST POPULAR"
                    value={productForm.badge}
                    onChange={(e) => setProductForm({ ...productForm, badge: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-amber-400/20 bg-[#0d0b03] p-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <ImagePlus className="h-4 w-4 text-amber-300" /> Product media
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                    Upload an image up to 5 MB or use a public HTTPS image, video, audio, or provider URL.
                  </p>
                </div>

                <div className="relative h-40 overflow-hidden rounded-xl border border-white/10 bg-black/30">
                  {productForm.mediaUrl && !imagePreviewError ? (
                    <ProductMedia
                      url={productForm.mediaUrl}
                      title="Product preview"
                      className="h-full w-full"
                      mediaClassName="h-full w-full object-cover"
                      onMediaError={() => setImagePreviewError(true)}
                      showExternalLink
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-500">
                      <ImagePlus className="h-8 w-8" />
                      <span className="text-xs">Media preview</span>
                    </div>
                  )}
                  <label className="absolute bottom-3 right-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-black/75 px-3 py-2 text-xs font-bold text-white backdrop-blur transition hover:border-amber-300/40 hover:text-amber-200">
                    <Upload className="h-3.5 w-3.5" />
                    Upload image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProductImageUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[10px] font-semibold text-gray-400">
                  Media URL
                  <input
                    type="url"
                    placeholder="https://example.com/product-media.mp4"
                    value={productForm.mediaUrl}
                    onChange={(event) => {
                      setProductImageFile(null);
                      setProductForm((current) => ({ ...current, mediaUrl: event.target.value }));
                      setImagePreviewError(false);
                    }}
                    className="w-full rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs text-white outline-none focus:border-amber-300/60"
                  />
                </label>
              </div>

              <section className="overflow-hidden rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-300/[0.12] via-[#151102] to-[#0d0b03] shadow-[0_0_28px_rgba(251,191,36,0.12)]">
                <button
                  type="button"
                  aria-expanded={isVideoSectionOpen}
                  onClick={() => setIsVideoSectionOpen((open) => !open)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-amber-300/[0.06]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-200/30 bg-amber-300/15 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.2)]">
                      <Video className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-base font-black tracking-wide text-amber-200 sm:text-lg">How AI Bot Works</span>
                      <span className="mt-0.5 block text-[10px] font-medium text-amber-100/65">Add a social video link or upload one to Cloudinary</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-amber-200 transition-transform ${isVideoSectionOpen ? 'rotate-180' : ''}`} />
                </button>

                {isVideoSectionOpen && (
                  <div className="space-y-3 border-t border-amber-300/20 p-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-amber-100">Media URL</label>
                      <input
                        type="url"
                        placeholder="Paste a public HTTPS image, audio, video, or provider link"
                        value={productForm.howItWorksVideoUrl}
                        onChange={(event) => {
                          setProductVideoFile(null);
                          setProductForm((current) => ({ ...current, howItWorksVideoUrl: event.target.value }));
                        }}
                        className="w-full rounded-xl border border-amber-300/25 bg-black/35 px-3 py-2.5 text-xs text-white outline-none transition placeholder:text-gray-600 focus:border-amber-200/70"
                      />
                      <p className="text-[10px] leading-relaxed text-gray-400">
                        Use a public HTTPS image, audio, video, or provider link. Temporary blob links are not shareable. Google Drive links must be accessible to viewers. Add a link or upload a video, not both.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200/30 bg-amber-200/[0.09] px-3 py-2.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-200/[0.16]">
                        <Upload className="h-4 w-4" />
                        Upload video to Cloudinary
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          onChange={handleProductVideoUpload}
                          className="sr-only"
                        />
                      </label>
                      {(productVideoFile || productForm.howItWorksVideoUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setProductVideoFile(null);
                            setProductForm((current) => ({ ...current, howItWorksVideoUrl: '' }));
                          }}
                          className="rounded-xl border border-rose-300/20 px-3 py-2.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-300/10"
                        >
                          Remove video
                        </button>
                      )}
                    </div>

                    {productVideoFile && (
                      <p className="rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] px-3 py-2 text-[10px] font-semibold text-emerald-100">
                        Ready to upload: {productVideoFile.name}
                      </p>
                    )}
                    {!productVideoFile && productForm.howItWorksVideoUrl && (
                      <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-gray-300">
                        Current video is saved with this product and shown on its client details page.
                      </p>
                    )}
                  </div>
                )}
              </section>

              <div className="space-y-3 rounded-2xl border border-amber-400/20 bg-[#0d0b03] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                      <CalendarDays className="h-4 w-4 text-amber-300" /> Duration pricing
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                      Enter the original PKR price. USD and discounted prices update automatically using the live rate.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addPricingPlan}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/[0.08] px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-300/15"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add duration
                  </button>
                </div>

                <div className="space-y-3">
                  {productForm.pricingPlans.map((plan, index) => (
                    <div key={plan.id} className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3 sm:grid-cols-2">
                      <label className="space-y-1 text-[10px] font-semibold text-gray-400">
                        Duration *
                        <input
                          type="text"
                          required
                          placeholder="e.g. 1 Month, 1 Year, Lifetime"
                          value={plan.duration}
                          onChange={(event) => updatePricingPlan(plan.id, 'duration', event.target.value)}
                          className="w-full rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs text-white outline-none focus:border-amber-300/60"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-semibold text-gray-400">
                        Base price PKR *
                        <input
                          type="text"
                          required
                          placeholder="e.g. 12,000 PKR"
                          value={plan.basePricePKR || ''}
                          onChange={(event) => updatePricingPlan(plan.id, 'basePricePKR', event.target.value)}
                          className="w-full rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-300/60"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-semibold text-gray-400">
                        Final price PKR
                        <input
                          type="text"
                          readOnly
                          value={calculateVipPlanPrices(plan.basePricePKR, exchangeRate?.rate, plan.discount)?.pricePKR || ''}
                          className="w-full cursor-not-allowed rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs font-mono text-gray-400 outline-none"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-semibold text-gray-400">
                        Final price USD
                        <input
                          type="text"
                          readOnly
                          value={calculateVipPlanPrices(plan.basePricePKR, exchangeRate?.rate, plan.discount)?.priceUSD || ''}
                          className="w-full cursor-not-allowed rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs font-mono text-gray-400 outline-none"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-semibold text-gray-400">
                        Offer label
                        <input
                          type="text"
                          placeholder="e.g. Save 20%"
                          value={plan.discount || ''}
                          onChange={(event) => updatePricingPlan(plan.id, 'discount', event.target.value)}
                          className="w-full rounded-lg border border-amber-400/20 bg-[#121003] px-3 py-2 text-xs text-white outline-none focus:border-amber-300/60"
                        />
                      </label>
                      <div className="col-span-full flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 pb-2 text-[10px] font-semibold text-gray-300">
                          <input
                            type="checkbox"
                            checked={Boolean(plan.isPopular)}
                            onChange={(event) => updatePricingPlan(plan.id, 'isPopular', event.target.checked)}
                            className="accent-amber-400"
                          />
                          Popular
                        </label>
                        <button
                          type="button"
                          onClick={() => removePricingPlan(plan.id)}
                          disabled={productForm.pricingPlans.length === 1}
                          aria-label={`Remove pricing duration ${index + 1}`}
                          title={productForm.pricingPlans.length === 1 ? 'At least one pricing duration is required' : 'Remove duration'}
                          className="mb-1 rounded-lg border border-rose-400/20 p-2 text-rose-300 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2 text-[10px]">
                  {exchangeRateError ? (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-rose-200">
                      <span>{exchangeRateError}</span>
                      <button type="button" onClick={retryExchangeRate} disabled={exchangeRateLoading} className="font-bold underline underline-offset-2 disabled:opacity-50">
                        Retry rate
                      </button>
                    </div>
                  ) : exchangeRate ? (
                    <p role="status" className={exchangeRate.stale ? 'text-amber-200' : 'text-gray-400'}>
                      1 USD = {exchangeRate.rate.toFixed(2)} PKR · Updated {new Date(exchangeRate.updatedAt).toLocaleString()}
                      {exchangeRate.stale ? ' · Using the last available rate' : ''}
                    </p>
                  ) : (
                    <p role="status" className="text-gray-400">
                      {exchangeRateLoading ? 'Loading the live USD/PKR rate...' : 'The USD/PKR rate is unavailable.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Win Rate</label>
                  <input
                    type="text"
                    placeholder="e.g. 88.4%"
                    value={productForm.winRate}
                    onChange={(e) => setProductForm({ ...productForm, winRate: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Subscribers Count</label>
                  <input
                    type="text"
                    placeholder="e.g. 1,420+"
                    value={productForm.subscribers}
                    onChange={(e) => setProductForm({ ...productForm, subscribers: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Short Description *</label>
                <textarea
                  required
                  rows="2"
                  placeholder="Brief summary..."
                  value={productForm.shortDesc}
                  onChange={(e) => setProductForm({ ...productForm, shortDesc: e.target.value })}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Detailed Product Overview</label>
                <textarea
                  rows={4}
                  placeholder="Explain what the product includes and how it works..."
                  value={productForm.detailedDescription}
                  onChange={(event) => setProductForm((current) => ({ ...current, detailedDescription: event.target.value }))}
                  className="w-full resize-y rounded-xl border border-amber-400/30 bg-[#121003] px-4 py-2 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-bold text-gray-300">
                  Product features
                  <textarea
                    rows={5}
                    placeholder={'One feature per line\nInstant signal delivery\nAutomated risk tools'}
                    value={productForm.featuresText}
                    onChange={(event) => setProductForm((current) => ({ ...current, featuresText: event.target.value }))}
                    className="w-full resize-y rounded-xl border border-amber-400/30 bg-[#121003] px-3 py-2 text-xs font-normal text-white outline-none focus:border-amber-400"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold text-gray-300">
                  Technical specifications
                  <textarea
                    rows={5}
                    placeholder={'One specification per line\nPlatform: MT5\nLatency: Under 10 ms'}
                    value={productForm.specsText}
                    onChange={(event) => setProductForm((current) => ({ ...current, specsText: event.target.value }))}
                    className="w-full resize-y rounded-xl border border-amber-400/30 bg-[#121003] px-3 py-2 text-xs font-normal text-white outline-none focus:border-amber-400"
                  />
                  <span className="block text-[10px] font-normal text-gray-500">Use “Label: value” to show a specification label and value.</span>
                </label>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-3 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(productForm.isActive)}
                  onChange={(event) => setProductForm((current) => ({ ...current, isActive: event.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-amber-400"
                />
                <span>
                  <span className="block font-bold text-white">Publish this product to clients</span>
                  <span className="mt-1 block text-[10px] font-normal leading-relaxed text-gray-400">
                    Unpublished products remain available in admin but are hidden from the client catalog.
                  </span>
                </span>
              </label>

              <div className="sticky bottom-0 flex flex-col-reverse justify-end gap-2 border-t border-amber-400/10 bg-[#080702] pt-3 sm:flex-row sm:gap-3">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#121003] text-gray-300 text-xs font-bold hover:text-white"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="px-6 py-2.5 rounded-xl bg-amber-400 text-black font-extrabold text-xs flex items-center gap-2 hover:bg-yellow-300 transition-all cursor-pointer shadow-[0_0_20px_rgba(251,191,36,0.4)] disabled:cursor-wait disabled:opacity-60"
                >
                  <Save className="w-4 h-4 stroke-[2.5]" />
                  <span>{isSavingProduct ? 'Saving product...' : editingProduct ? 'Save Product' : 'Publish Product'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};

export default AdminProducts;