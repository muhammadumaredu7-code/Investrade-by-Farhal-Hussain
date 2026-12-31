import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  Cpu,
  ArrowLeft,
  X,
  Package,
  Video
} from 'lucide-react';

import { useAppContext } from '../../../context/AppContext.jsx';
import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import { startPaymentCheckout } from '../../../utils/paymentCheckout.js';
import ProductMedia from '../../ProductMedia.jsx';
import {
  getProductMediaType,
  getProductVideoEmbedUrl,
  isDirectProductVideoUrl,
  isSupportedProductVideoUrl
} from '../../../utils/productVideo.js';
import PaymentProviderOptions from '../PaymentProviderOptions.jsx';

const ProductDetail = () => {
  const { id } = useParams();
  const { products, productsLoading, productsError, refreshProducts } = useAppContext();
  const product = products.find((item) => item.id === id && item.isActive !== false) || null;
  const [planSelection, setPlanSelection] = useState(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [purchase, setPurchase] = useState(null);
  const [myPurchases, setMyPurchases] = useState([]);
  const [purchasesLoading, setPurchasesLoading] = useState(true);
  const [purchasesError, setPurchasesError] = useState('');
  const [purchasesRetryKey, setPurchasesRetryKey] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [openWalkthroughForProduct, setOpenWalkthroughForProduct] = useState(null);
  const isHowItWorksVideoOpen = openWalkthroughForProduct === id;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    let active = true;
    const loadMyPurchases = async () => {
      setPurchasesLoading(true);
      setPurchasesError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/products/product-purchases/me`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (response.status === 401) {
          if (active) setMyPurchases([]);
          return;
        }
        if (!response.ok || !result.success || !Array.isArray(result.purchases)) {
          throw new Error(result.message || 'Your product subscriptions could not be checked.');
        }
        if (active) setMyPurchases(result.purchases);
      } catch (error) {
        if (active) setPurchasesError(error.message || 'Your product subscriptions could not be checked.');
      } finally {
        if (active) setPurchasesLoading(false);
      }
    };
    void loadMyPurchases();
    return () => {
      active = false;
    };
  }, [id, purchasesRetryKey]);

  useEffect(() => {
    const timerId = window.setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => window.clearInterval(timerId);
  }, []);

  if (productsLoading && products.length === 0) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-[#020602] px-4 pt-24 text-sm text-gray-300">
        Loading product details...
      </main>
    );
  }

  if (!product) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 bg-[#020602] px-4 pt-24 text-center text-white">
        <Package className="h-10 w-10 text-[#a3e635]" />
        <h1 className="text-xl font-black">{productsError ? 'Product catalog unavailable' : 'Product not found'}</h1>
        <p className="max-w-md text-sm text-gray-400">
          {productsError || 'This product may have been removed or is no longer available.'}
        </p>
        {productsError && (
          <button
            type="button"
            onClick={() => void refreshProducts()}
            className="rounded-xl border border-cyan-300/25 bg-cyan-300/[0.08] px-4 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/15"
          >
            Retry
          </button>
        )}
        <Link to="/products" className="rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-black">
          Browse products
        </Link>
      </main>
    );
  }

  const pricingPlans = Array.isArray(product.pricingPlans) && product.pricingPlans.length
    ? product.pricingPlans
    : [{ id: 'standard', duration: 'Standard', pricePKR: product.pricePKR, priceUSD: product.priceUSD }];
  const selectedPlanId = planSelection?.productId === product.id ? planSelection.planId : null;
  const selectedPlan = pricingPlans.find((plan) => plan.id === selectedPlanId) || pricingPlans[0];
  const activeSubscription = myPurchases.find((item) => {
    if (item.productId !== product.id || item.status?.toUpperCase() !== 'APPROVED') return false;
    if (!item.expiresAt) return true;
    return new Date(item.expiresAt).getTime() > currentTime;
  });
  const howItWorksVideoUrl = product.howItWorksVideoUrl || '';
  const howItWorksMediaType = getProductMediaType(howItWorksVideoUrl);
  const howItWorksEmbedUrl = product.howItWorksVideoSource === 'cloudinary'
    ? ''
    : getProductVideoEmbedUrl(howItWorksVideoUrl);
  const isDirectHowItWorksVideo = product.howItWorksVideoSource === 'cloudinary'
    || isDirectProductVideoUrl(howItWorksVideoUrl);
  const isSafeHowItWorksVideoUrl = isSupportedProductVideoUrl(howItWorksVideoUrl);

  const handlePaymentSubmit = async (paymentMethod) => {
    setCheckoutError('');
    setIsProcessing(true);
    try {
      await startPaymentCheckout({
        itemType: 'product',
        itemId: product.id,
        plan: selectedPlan.duration,
        paymentMethod
      });
    } catch (error) {
      setCheckoutError(error.message || 'Product subscription could not be saved.');
    } finally {
      setIsProcessing(false);
    }
  };

  const openPurchaseModal = () => {
    setIsSuccess(false);
    setCheckoutError('');
    setPurchase(null);
    setIsPurchaseModalOpen(true);
  };

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        <div className="max-w-5xl mx-auto relative z-10 space-y-10">
          
          {/* Back Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#040e04] border border-[#a3e635]/20 text-xs font-bold text-gray-300 hover:text-white hover:border-[#a3e635]/50 transition-all"
            >
              <ArrowLeft className="w-4 h-4 text-[#a3e635]" />
              <span>Back to All Products</span>
            </Link>
            <Link
              to="/dashboard/products"
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-300/[0.08] px-4 py-2 text-xs font-bold text-cyan-100 transition hover:border-cyan-200/50 hover:bg-cyan-300/15"
            >
              <Package className="h-4 w-4" />
              My subscribed products
            </Link>
          </div>

          {/* ---------------- 1. PRODUCT HEADER & BANNER ---------------- */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3">
                <span className="px-3.5 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-black uppercase">
                  {product.category}
                </span>
                {product.badge && (
                  <span className="px-3 py-1 rounded-full bg-[#a3e635] text-black text-[10px] font-black uppercase shadow-lg">
                    {product.badge}
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
                {product.title}
              </h1>

              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                {product.shortDesc}
              </p>

              {/* Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3.5 rounded-2xl bg-[#040e04] border border-[#a3e635]/20">
                  <div className="text-[10px] text-gray-400 font-bold uppercase">Accuracy / Win-Rate</div>
                  <div className="text-base font-black text-[#a3e635]">{product.winRate}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#040e04] border border-[#a3e635]/20">
                  <div className="text-[10px] text-gray-400 font-bold uppercase">Active Users</div>
                  <div className="text-base font-black text-white">{product.subscribers}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#040e04] border border-[#a3e635]/20 col-span-2 sm:col-span-1">
                  <div className="text-[10px] text-gray-400 font-bold uppercase">Price</div>
                  <div className="text-base font-black text-[#a3e635]">{selectedPlan.pricePKR}</div>
                </div>
              </div>
            </div>

            {/* Product Media Card */}
            <div className="lg:col-span-5 relative group">
              <div className="absolute -inset-2 bg-gradient-to-r from-[#a3e635]/30 to-[#84cc16]/30 rounded-3xl blur-xl opacity-75"></div>
              <div className="relative rounded-3xl overflow-hidden border border-[#a3e635]/40 shadow-2xl h-80">
                <ProductMedia
                  url={product.mediaUrl}
                  title={product.title}
                  className="h-full w-full"
                  mediaClassName="h-full w-full object-cover"
                  showExternalLink
                />
              </div>
            </div>

          </div>

          {howItWorksVideoUrl && (
            <section className="overflow-hidden rounded-3xl border border-[#a3e635]/25 bg-gradient-to-br from-[#0b1708] via-[#040e04] to-[#071108] shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
              <div className="flex flex-col gap-3 border-b border-[#a3e635]/15 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#a3e635]/25 bg-[#a3e635]/[0.08] px-3 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-[#c8f58d]">
                    <Video className="h-3.5 w-3.5" /> Product walkthrough
                  </span>
                  <h2 className="mt-3 text-2xl font-black tracking-tight text-white sm:text-3xl">How AI Bot Works</h2>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400">
                    Watch the product walkthrough to learn how {product.title} works.
                  </p>
                </div>
                <button
                  type="button"
                  aria-expanded={isHowItWorksVideoOpen}
                  aria-controls="how-it-works-video"
                  onClick={() => setOpenWalkthroughForProduct((openProductId) => (
                    openProductId === id ? null : id
                  ))}
                  className="inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-xl border border-[#a3e635]/35 bg-[#a3e635]/10 px-4 py-2.5 text-xs font-extrabold text-[#d9f99d] shadow-[0_0_22px_rgba(163,230,53,0.12)] transition hover:border-[#a3e635]/60 hover:bg-[#a3e635]/15 focus:outline-none focus:ring-2 focus:ring-[#a3e635]/50"
                >
                  <Video className="h-4 w-4" />
                  {isHowItWorksVideoOpen ? 'Hide Media' : 'View Media'}
                </button>
              </div>
              <div id="how-it-works-video" hidden={!isHowItWorksVideoOpen}>
                {isHowItWorksVideoOpen && (
                  <div className="p-3 sm:p-5 lg:p-7">
                    <div className="mx-auto aspect-video w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_16px_50px_rgba(0,0,0,0.45)]">
                      {isDirectHowItWorksVideo ? (
                        <video
                          src={howItWorksVideoUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-contain"
                          aria-label={`How AI Bot Works: ${product.title}`}
                        />
                      ) : howItWorksMediaType === 'image' || howItWorksMediaType === 'audio' ? (
                        <ProductMedia
                          url={howItWorksVideoUrl}
                          title={`${product.title} walkthrough`}
                          className="h-full w-full"
                          mediaClassName="h-full w-full object-contain"
                          showExternalLink
                        />
                      ) : howItWorksEmbedUrl ? (
                        <iframe
                          src={howItWorksEmbedUrl}
                          title={`How AI Bot Works: ${product.title}`}
                          className="h-full w-full"
                          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      ) : isSafeHowItWorksVideoUrl ? (
                        <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
                          <Video className="h-9 w-9 text-[#a3e635]" />
                          <p className="text-sm text-gray-300">This media can be opened from its original source.</p>
                          <a
                            href={howItWorksVideoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-xl bg-[#a3e635] px-4 py-2.5 text-xs font-extrabold text-black transition hover:bg-lime-300"
                          >
                            Open media
                          </a>
                        </div>
                      ) : (
                        <p role="status" className="px-5 text-center text-sm text-gray-300">
                          This video link is unavailable. Please contact support.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ---------------- 2. DETAILED SPECS & FEATURES ---------------- */}
          <div className="p-8 sm:p-10 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-8">
            
            <div className="space-y-3">
              <h2 className="text-xl sm:text-2xl font-black text-white">Product Overview & Architecture</h2>
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed text-justify">
                {product.detailedDescription}
              </p>
            </div>

            {/* Technical Specs Grid */}
            {product.specs?.length > 0 && <div className="space-y-4">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#a3e635]" />
                Technical Specifications
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {product.specs.map((spec, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-[#081806] border border-[#a3e635]/20 flex items-center justify-between">
                    <span className="text-xs text-gray-400 font-bold">{spec.label || 'Specification'}</span>
                    <span className="text-xs font-black text-white">{spec.value || ''}</span>
                  </div>
                ))}
              </div>
            </div>}

            {/* Features Checklist */}
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#a3e635]" />
                Included Product Features
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {product.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-[#081806] border border-[#a3e635]/20 text-xs text-gray-200">
                    <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4 border-t border-[#a3e635]/20 pt-6">
              <div>
                <h3 className="text-base font-extrabold text-white">Choose your duration</h3>
                <p className="mt-1 text-xs text-gray-400">Select the subscription period and view its individual price.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pricingPlans.map((plan) => {
                  const selected = selectedPlan.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setPlanSelection({ productId: product.id, planId: plan.id })}
                      aria-pressed={selected}
                      className={`relative rounded-2xl border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-[#a3e635]/50 ${
                        selected
                          ? 'border-[#a3e635]/60 bg-[#a3e635]/[0.08] shadow-[0_0_20px_rgba(163,230,53,0.1)]'
                          : 'border-white/10 bg-white/[0.025] hover:border-[#a3e635]/30'
                      }`}
                    >
                      {plan.isPopular && (
                        <span className="absolute right-3 top-3 rounded-full bg-violet-300/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-violet-200">
                          Popular
                        </span>
                      )}
                      <span className="block text-xs font-semibold text-gray-300">{plan.duration}</span>
                      {plan.basePricePKR && plan.basePricePKR !== plan.pricePKR && (
                        <span className="mt-2 block text-[10px] text-gray-500 line-through">
                          {plan.basePricePKR}{plan.basePriceUSD ? ` (${plan.basePriceUSD})` : ''}
                        </span>
                      )}
                      <span className="mt-2 block text-lg font-black text-[#a3e635]">{plan.pricePKR}</span>
                      <span className="mt-0.5 block text-xs font-medium text-gray-400">{plan.priceUSD}</span>
                      {plan.discount && <span className="mt-2 block text-[10px] font-semibold text-emerald-200">{plan.discount}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CTA Purchase Button */}
            <div className="pt-4 border-t border-[#a3e635]/20 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-xs text-gray-400 font-bold">{selectedPlan.duration} plan</div>
                <div className="text-2xl font-black text-[#a3e635]">{selectedPlan.pricePKR} <span className="text-xs text-gray-400">({selectedPlan.priceUSD})</span></div>
              </div>

              {purchasesLoading ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-8 py-4 text-xs font-bold text-gray-400 sm:w-auto"
                >
                  Checking subscription...
                </button>
              ) : purchasesError ? (
                <div className="flex w-full flex-col items-start gap-2 sm:w-auto">
                  <p role="alert" className="max-w-sm text-xs text-rose-200">{purchasesError}</p>
                  <button
                    type="button"
                    onClick={() => setPurchasesRetryKey((current) => current + 1)}
                    className="text-xs font-bold text-cyan-200 underline underline-offset-2"
                  >
                    Retry subscription check
                  </button>
                </div>
              ) : activeSubscription ? (
                <Link
                  to="/dashboard/products"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-cyan-300/30 bg-cyan-300/[0.08] px-8 py-4 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-300/15 sm:w-auto"
                >
                  <Package className="h-4 w-4" />
                  <span>View subscription</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  onClick={openPurchaseModal}
                  className="w-full rounded-2xl bg-gradient-to-r from-[#a3e635] via-[#84cc16] to-[#a3e635] px-10 py-4 text-xs font-extrabold text-black shadow-[0_0_30px_rgba(163,230,53,0.4)] transition-all hover:scale-105 hover:from-[#bef264] hover:to-[#a3e635] sm:w-auto sm:text-sm"
                >
                  <span>Subscribe / Purchase Now</span>
                  <ArrowRight className="ml-2 inline h-4 w-4 stroke-[3]" />
                </button>
              )}
            </div>

          </div>

        </div>
      </main>

      {/* ---------------- 3. PURCHASE MODAL ---------------- */}
      {isPurchaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#040e04] border border-[#a3e635]/40 p-6 sm:p-8 shadow-[0_0_60px_rgba(163,230,53,0.3)] space-y-6">
            <div className="flex items-center justify-between border-b border-[#a3e635]/20 pb-4">
              <div>
                <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-[10px] font-black uppercase">
                  Checkout · {selectedPlan.duration}
                </span>
                <h3 className="text-xl font-black text-white mt-1">{product.title}</h3>
                <p className="mt-1 text-xs font-bold text-[#a3e635]">{selectedPlan.pricePKR} ({selectedPlan.priceUSD})</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPurchaseModalOpen(false)}
                disabled={isProcessing}
                aria-label="Close checkout"
                className="p-2 rounded-xl bg-[#081806] text-gray-400 hover:text-white border border-[#a3e635]/30 cursor-pointer disabled:cursor-wait disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isSuccess ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#a3e635] mx-auto" />
                <h4 className="text-xl font-black text-white">Subscription activated</h4>
                <p className="text-xs leading-relaxed text-gray-300">
                  Your product subscription is active. No real payment was processed or charged.
                </p>
                {purchase?.id && <p className="text-[11px] text-gray-400">Order reference: <span className="font-mono text-gray-200">{purchase.id}</span></p>}
                <p className="text-xs text-gray-300">
                  {purchase?.receiptSentAt || purchase?.emailDelivery?.customer
                    ? 'Your confirmation email has been sent.'
                    : 'Your order was saved, but the confirmation email could not be sent.'}
                </p>
                {purchase?.warnings?.length > 0 && (
                  <p className="text-[11px] leading-relaxed text-amber-200">{purchase.warnings.join(' ')}</p>
                )}
                <Link
                  to="/dashboard/products"
                  onClick={() => setIsPurchaseModalOpen(false)}
                  className="mt-2 rounded-xl bg-[#a3e635] px-5 py-3 text-xs font-extrabold text-black hover:bg-[#84cc16]"
                >
                  View my subscriptions
                </Link>
              </div>
            ) : (
              <PaymentProviderOptions
                onSelect={(paymentMethod) => void handlePaymentSubmit(paymentMethod)}
                fiatPrice={selectedPlan.pricePKR}
                cryptoPrice={selectedPlan.priceUSD}
                isProcessing={isProcessing}
                error={checkoutError}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetail;