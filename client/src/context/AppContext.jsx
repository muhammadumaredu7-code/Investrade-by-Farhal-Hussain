import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import dummyData from '../assets/dummyData.json';
import { API_BASE_URL } from '../config/api.js';
import { requestAboutApi } from '../utils/aboutApi.js';
import { requestContactApi } from '../utils/contactApi.js';
import { requestFooterApi } from '../utils/footerApi.js';
import { useAuth } from './authContext.js';


const AppContext = createContext(null);

const ACCOUNT_REQUESTS_STORAGE_KEY = 'investrade-account-requests';
const DELETED_DEMO_REQUESTS_STORAGE_KEY = 'investrade-deleted-demo-account-requests';
const SITE_CONTENT_STORAGE_KEY = 'investrade-site-content';
const AGREEMENT_PDF_DATABASE = 'investrade-account-management';
const AGREEMENT_PDF_STORE = 'documents';
const AGREEMENT_PDF_ID = 'agreement-form';
const MAX_AGREEMENT_PDF_SIZE = 20 * 1024 * 1024;

const normalizeProductRecord = (product) => ({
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

const normalizeCourseEnrollment = (enrollment) => ({
  ...enrollment,
  id: enrollment.id || enrollment._id,
  courseId: enrollment.courseId?.toString?.() || enrollment.courseId,
  title: enrollment.courseTitle || '',
  category: enrollment.courseCategory || '',
  level: enrollment.courseLevel || '',
  thumbnail: enrollment.courseThumbnail || '',
  instructor: enrollment.instructorName || '',
  progressPercentage: Number(enrollment.progressPercentage) || 0,
  completedModules: Number(enrollment.completedModules) || 0,
  totalModules: Number(enrollment.totalModules) || 0
});

const normalizeVipSubscription = (subscription) => {
  if (subscription.expiryDate && Number.isFinite(new Date(subscription.expiryDate).getTime())) {
    return subscription;
  }

  const duration = String(subscription.plan || '').trim().toLowerCase();
  const match = duration.match(/\b(\d+|one|a|an)[\s-]*(years?|yrs?|months?|mos?|weeks?|wks?|days?)\b/);
  if (!match) return subscription;

  let quantity = ['one', 'a', 'an'].includes(match[1]) ? 1 : Number(match[1]);
  const startsAt = new Date(subscription.startDate || subscription.paymentConfirmedAt || subscription.createdAt || '');
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isFinite(startsAt.getTime())) {
    return subscription;
  }

  let unit = match[2];
  if (/^years?$|^yrs?$/.test(unit)) {
    unit = 'months';
    quantity *= 12;
  }

  if (/^mos?$|^months?$/.test(unit)) {
    const originalDay = startsAt.getUTCDate();
    startsAt.setUTCDate(1);
    startsAt.setUTCMonth(startsAt.getUTCMonth() + quantity);
    const lastDayOfTargetMonth = new Date(Date.UTC(
      startsAt.getUTCFullYear(),
      startsAt.getUTCMonth() + 1,
      0
    )).getUTCDate();
    startsAt.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  } else if (/^wks?$|^weeks?$/.test(unit)) {
    startsAt.setUTCDate(startsAt.getUTCDate() + quantity * 7);
  } else if (/^days?$/.test(unit)) {
    startsAt.setUTCDate(startsAt.getUTCDate() + quantity);
  } else {
    return subscription;
  }

  return Number.isFinite(startsAt.getTime())
    ? { ...subscription, expiryDate: startsAt.toISOString() }
    : subscription;
};

const openAgreementPdfDatabase = () => new Promise((resolve, reject) => {
  if (!window.indexedDB) {
    reject(new Error('This browser does not support persistent agreement file storage.'));
    return;
  }

  const request = window.indexedDB.open(AGREEMENT_PDF_DATABASE, 1);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(AGREEMENT_PDF_STORE)) {
      request.result.createObjectStore(AGREEMENT_PDF_STORE, { keyPath: 'id' });
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Agreement file storage could not be opened.'));
});

const readAgreementPdf = async () => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readonly');
    const request = transaction.objectStore(AGREEMENT_PDF_STORE).get(AGREEMENT_PDF_ID);
    let document = null;
    request.onsuccess = () => {
      document = request.result || null;
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(document);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The agreement PDF could not be loaded.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Loading the agreement PDF was interrupted.'));
    };
  });
};

const writeAgreementPdf = async (document) => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readwrite');
    transaction.objectStore(AGREEMENT_PDF_STORE).put(document);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The agreement PDF could not be saved.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Saving the agreement PDF was interrupted.'));
    };
  });
};

const removeAgreementPdf = async () => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readwrite');
    transaction.objectStore(AGREEMENT_PDF_STORE).delete(AGREEMENT_PDF_ID);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The agreement PDF could not be deleted.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Deleting the agreement PDF was interrupted.'));
    };
  });
};

const validateAgreementPdf = async (file) => {
  if (!file || !file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
    throw new Error('Choose a valid PDF file only.');
  }
  if (file.size > MAX_AGREEMENT_PDF_SIZE) {
    throw new Error('Choose a PDF smaller than 20 MB.');
  }

  const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (signature.length !== 5 || String.fromCharCode(...signature) !== '%PDF-') {
    throw new Error('The selected file is not a valid PDF document.');
  }
};

const mergeSiteContent = (defaults, stored) => {
  if (Array.isArray(defaults)) return Array.isArray(stored) ? stored : defaults;
  if (defaults && typeof defaults === 'object') {
    const storedObject = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [
      key,
      mergeSiteContent(value, storedObject[key])
    ]));
  }
  return stored === undefined ? defaults : stored;
};

const ensureNomineeRelationField = (content) => {
  const accountOpeningPage = content.accountOpeningPage;
  const psxRegistration = accountOpeningPage?.psxRegistration;
  const formFields = psxRegistration?.formFields;
  if (!Array.isArray(formFields)) return content;

  const hasLegacyNomineePhone = formFields.some((field) => field?.key === 'nomineephone');
  const normalizedFields = formFields.map((field) => (
    field?.key === 'nomineephone'
      ? { ...field, id: 'nomineePhone', key: 'nomineePhone' }
      : field
  ));
  if (normalizedFields.some((field) => field.key === 'nomineeRelation')) {
    return !hasLegacyNomineePhone
      ? content
      : {
          ...content,
          accountOpeningPage: {
            ...accountOpeningPage,
            psxRegistration: {
              ...psxRegistration,
              formFields: normalizedFields
            }
          }
        };
  }

  const defaultField = dummyData.accountOpeningPage.psxRegistration.formFields
    .find((field) => field.key === 'nomineeRelation');
  const nomineeNameIndex = formFields.findIndex((field) => field.key === 'nomineeName');
  const migratedFields = [...normalizedFields];
  migratedFields.splice(nomineeNameIndex === -1 ? migratedFields.length : nomineeNameIndex, 0, defaultField);

  return {
    ...content,
    accountOpeningPage: {
      ...accountOpeningPage,
      psxRegistration: {
        ...psxRegistration,
        formFields: migratedFields
      }
    }
  };
};

const loadSiteContent = () => {
  const defaults = {
    headerData: dummyData.headerData,
    navigation: dummyData.navigation,
    footerData: dummyData.footerData,
    heroData: dummyData.heroData,
    aboutPage: dummyData.aboutPage,
    aboutSection: dummyData.aboutSection,
    contactPage: dummyData.contactPage,
    reviewsData: dummyData.reviewsData,
    blogs: dummyData.blogs,
    communityPage: dummyData.communityPage,
    accountManagementPage: dummyData.accountManagementPage,
    accountOpeningPage: dummyData.accountOpeningPage,
    multicardsPage: dummyData.multicardsPage
  };

  try {
    const storedContent = window.localStorage.getItem(SITE_CONTENT_STORAGE_KEY);
    if (!storedContent) return defaults;
    const mergedContent = ensureNomineeRelationField(mergeSiteContent(defaults, JSON.parse(storedContent)));
    return {
      ...mergedContent,
      aboutPage: dummyData.aboutPage,
      aboutSection: dummyData.aboutSection
    };
  } catch (error) {
    console.error('Unable to load saved site content.', error);
    return defaults;
  }
};

const readStoredAccountRequests = () => {
  const storedRequests = window.sessionStorage.getItem(ACCOUNT_REQUESTS_STORAGE_KEY);
  if (!storedRequests) return [];

  try {
    const parsedRequests = JSON.parse(storedRequests);
    return Array.isArray(parsedRequests) ? parsedRequests : [];
  } catch (error) {
    console.error('Unable to read saved account requests.', error);
    return [];
  }
};

const loadAccountRequests = () => {
  const savedRequests = readStoredAccountRequests();
  const deletedDemoIds = JSON.parse(
    window.sessionStorage.getItem(DELETED_DEMO_REQUESTS_STORAGE_KEY) || '[]'
  );
  const requestsById = new Map(
    dummyData.accountRequestDemoData
      .filter((request) => !deletedDemoIds.includes(request.id))
      .map((request) => [request.id, request])
  );
  savedRequests.forEach((request) => requestsById.set(request.id, request));
  return [...requestsById.values()];
};

export const AppContextProvider = ({ children }) => {
  const { user, isLoading: authLoading } = useAuth();
  const [vipMarkets, setVipMarkets] = useState([]);
  const [vipMarketsLoading, setVipMarketsLoading] = useState(true);
  const [vipMarketsError, setVipMarketsError] = useState('');
  const [vipSubscriptionState, setVipSubscriptionState] = useState({
    userId: null,
    subscriptions: [],
    error: ''
  });
  const currentUserId = user?._id || user?.id || null;
  const hasCurrentVipSubscriptionState = Boolean(currentUserId)
    && vipSubscriptionState.userId === currentUserId;
  const vipSubscriptions = hasCurrentVipSubscriptionState ? vipSubscriptionState.subscriptions : [];
  const vipSubscriptionsLoading = Boolean(currentUserId) && !hasCurrentVipSubscriptionState;
  const vipSubscriptionsError = hasCurrentVipSubscriptionState ? vipSubscriptionState.error : '';
  const updateVipSubscriptions = useCallback((update) => {
    setVipSubscriptionState((current) => {
      const currentSubscriptions = current.userId === currentUserId ? current.subscriptions : [];
      const nextSubscriptions = typeof update === 'function' ? update(currentSubscriptions) : update;
      return {
        userId: currentUserId,
        subscriptions: Array.isArray(nextSubscriptions) ? nextSubscriptions.map(normalizeVipSubscription) : [],
        error: ''
      };
    });
  }, [currentUserId]);
  const [signalFeed, setSignalFeed] = useState({
    userId: null,
    signals: [],
    loading: false,
    error: ''
  });
  const signals = signalFeed.userId === currentUserId ? signalFeed.signals : [];
  const signalsLoading = authLoading
    || (Boolean(currentUserId) && signalFeed.userId !== currentUserId)
    || signalFeed.loading;
  const signalsError = signalFeed.userId === currentUserId ? signalFeed.error : '';
  const setSignals = useCallback((update) => {
    setSignalFeed((current) => {
      const currentSignals = current.userId === currentUserId ? current.signals : [];
      const nextSignals = typeof update === 'function' ? update(currentSignals) : update;
      return {
        userId: currentUserId,
        signals: Array.isArray(nextSignals) ? nextSignals : [],
        loading: current.userId === currentUserId ? current.loading : false,
        error: current.userId === currentUserId ? current.error : ''
      };
    });
  }, [currentUserId]);
  const [academyCourses, setAcademyCourses] = useState([]);
  const [academyCoursesLoading, setAcademyCoursesLoading] = useState(true);
  const [academyCoursesError, setAcademyCoursesError] = useState('');
  const [courseEnrollmentState, setCourseEnrollmentState] = useState({
    userId: null,
    enrollments: [],
    loading: false,
    error: ''
  });
  const hasCurrentCourseEnrollmentState = Boolean(currentUserId)
    && courseEnrollmentState.userId === currentUserId;
  const courseEnrollments = hasCurrentCourseEnrollmentState ? courseEnrollmentState.enrollments : [];
  const courseEnrollmentsLoading = Boolean(currentUserId)
    && (!hasCurrentCourseEnrollmentState || courseEnrollmentState.loading);
  const courseEnrollmentsError = hasCurrentCourseEnrollmentState ? courseEnrollmentState.error : '';
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [accountRequests, setAccountRequests] = useState(loadAccountRequests);
  const [siteContent, setSiteContent] = useState(() => ({
    ...loadSiteContent(),
    blogs: []
  }));
  const [aboutContentLoading, setAboutContentLoading] = useState(true);
  const [aboutContentError, setAboutContentError] = useState('');
  const [footerContentLoading, setFooterContentLoading] = useState(true);
  const [footerContentError, setFooterContentError] = useState('');
  const [contactContentLoading, setContactContentLoading] = useState(true);
  const [contactContentError, setContactContentError] = useState('');
  const [blogsLoading, setBlogsLoading] = useState(true);
  const [blogsError, setBlogsError] = useState('');
  const [accountOpeningContentLoading, setAccountOpeningContentLoading] = useState(true);
  const [multicardsContentLoading, setMulticardsContentLoading] = useState(true);
  const [multicardsContentError, setMulticardsContentError] = useState('');
  const [accountManagementPdf, setAccountManagementPdf] = useState(null);
  const [accountManagementPdfLoaded, setAccountManagementPdfLoaded] = useState(false);
  const [accountManagementPdfError, setAccountManagementPdfError] = useState('');

  const applySavedFooter = useCallback((footer) => {
    if (!footer || typeof footer !== 'object') {
      throw new Error('The saved Footer response is invalid.');
    }
    const savedFooter = mergeSiteContent(dummyData.footerData, footer);
    setSiteContent((current) => ({ ...current, footerData: savedFooter }));
    setFooterContentError('');
    setFooterContentLoading(false);
    return savedFooter;
  }, []);

  const applySavedAbout = useCallback((result) => {
    if (!result?.aboutSection || !result?.aboutPage) {
      throw new Error('The saved About response is invalid.');
    }
    const aboutSection = mergeSiteContent(dummyData.aboutSection, result.aboutSection);
    const aboutPage = mergeSiteContent(dummyData.aboutPage, result.aboutPage);
    setSiteContent((current) => ({ ...current, aboutSection, aboutPage }));
    setAboutContentError('');
    setAboutContentLoading(false);
    return { aboutSection, aboutPage };
  }, []);

  const refreshAboutContent = useCallback(async () => {
    setAboutContentLoading(true);
    setAboutContentError('');
    try {
      return applySavedAbout(await requestAboutApi());
    } catch (error) {
      setAboutContentError(error.message || 'About content could not be loaded.');
      console.error('Unable to load About content from the database.', error);
      throw error;
    } finally {
      setAboutContentLoading(false);
    }
  }, [applySavedAbout]);

  const saveAboutContent = useCallback(async (aboutData) => {
    if (!aboutData || typeof aboutData !== 'object' || Array.isArray(aboutData)) {
      throw new Error('About content must be a valid object.');
    }
    const collectionFields = new Set(['features', 'stats', 'detailedStory', 'values', 'timeline']);
    const metadataFields = new Set(['_id', 'id', '__v', 'createdAt', 'updatedAt']);
    const payload = Object.fromEntries(Object.entries(aboutData).map(([section, value]) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${section} must be a valid About content object.`);
      }
      return [section, Object.fromEntries(Object.entries(value).filter(([key]) => (
        !collectionFields.has(key) && !metadataFields.has(key)
      )))];
    }));
    const sendRequest = async (method, body) => {
      const result = await requestAboutApi('', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aboutData: body })
      });
      if (!result.aboutSection || !result.aboutPage) {
        throw new Error('The saved About response is invalid.');
      }
      return result;
    };

    let result;
    try {
      result = await sendRequest('PATCH', payload);
    } catch (error) {
      if (error.status !== 404) throw error;
      const fullContent = {
        aboutSection: { ...siteContent.aboutSection, ...aboutData.aboutSection },
        aboutPage: { ...siteContent.aboutPage, ...aboutData.aboutPage }
      };
      try {
        result = await sendRequest('POST', fullContent);
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        result = await sendRequest('PATCH', payload);
      }
    }

    return applySavedAbout(result);
  }, [applySavedAbout, siteContent.aboutPage, siteContent.aboutSection]);

  const mutateAboutCollection = useCallback(async (section, collection, method, itemId, item) => {
    const allowedCollections = {
      aboutSection: ['features'],
      aboutPage: ['stats', 'detailedStory', 'values', 'timeline']
    };
    if (!allowedCollections[section]?.includes(collection)) {
      throw new Error('This About collection cannot be edited with this action.');
    }
    const path = `/collections/${encodeURIComponent(section)}/${encodeURIComponent(collection)}${
      itemId === null ? '' : `/${encodeURIComponent(itemId)}`
    }`;
    const result = await requestAboutApi(path, {
      method,
      ...(item === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      })
    });
    applySavedAbout(result);
    return result;
  }, [applySavedAbout]);

  const addAboutCollectionItem = useCallback((section, collection, item) => {
    return mutateAboutCollection(section, collection, 'POST', null, item);
  }, [mutateAboutCollection]);

  const updateAboutCollectionItem = useCallback((section, collection, itemId, item) => {
    return mutateAboutCollection(section, collection, 'PATCH', itemId, item);
  }, [mutateAboutCollection]);

  const deleteAboutCollectionItem = useCallback((section, collection, itemId) => {
    return mutateAboutCollection(section, collection, 'DELETE', itemId);
  }, [mutateAboutCollection]);

  useEffect(() => {
    void refreshAboutContent().catch(() => {});
  }, [refreshAboutContent]);

  const refreshFooterData = useCallback(async () => {
    setFooterContentLoading(true);
    setFooterContentError('');
    try {
      const result = await requestFooterApi();
      return applySavedFooter(result.footer);
    } catch (error) {
      setFooterContentError(error.message || 'Footer content could not be loaded.');
      console.error('Unable to load Footer content from the database.', error);
      throw error;
    } finally {
      setFooterContentLoading(false);
    }
  }, [applySavedFooter]);

  const saveFooterData = useCallback(async (footerData) => {
    if (!footerData || typeof footerData !== 'object' || Array.isArray(footerData)) {
      throw new Error('Footer content must be a valid object.');
    }
    const collectionFields = new Set(['usefulLinks', 'socialLinks', 'communityGroups', 'legalLinks']);
    const metadataFields = new Set(['_id', 'id', '__v', 'createdAt', 'updatedAt']);
    const payload = Object.fromEntries(Object.entries(footerData)
      .filter(([key]) => !collectionFields.has(key) && !metadataFields.has(key)));

    const result = await requestFooterApi('', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ footerData: payload })
    });
    return applySavedFooter(result.footer);
  }, [applySavedFooter]);

  const addFooterCollectionItem = useCallback(async (collection, item) => {
    if (!['usefulLinks', 'socialLinks', 'communityGroups'].includes(collection)) {
      throw new Error('This Footer collection cannot be edited with this action.');
    }
    const {
      _id,
      id,
      __v,
      createdAt,
      updatedAt,
      ...payload
    } = item;
    void _id;
    void id;
    void __v;
    void createdAt;
    void updatedAt;
    const result = await requestFooterApi(`/collections/${collection}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    applySavedFooter(result.footer);
    return result.item;
  }, [applySavedFooter]);

  const updateFooterCollectionItem = useCallback(async (collection, itemId, item) => {
    if (!['usefulLinks', 'socialLinks', 'communityGroups'].includes(collection)) {
      throw new Error('This Footer collection cannot be edited with this action.');
    }
    const {
      _id,
      id,
      __v,
      createdAt,
      updatedAt,
      ...payload
    } = item;
    void _id;
    void id;
    void __v;
    void createdAt;
    void updatedAt;
    const result = await requestFooterApi(
      `/collections/${collection}/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }
    );
    applySavedFooter(result.footer);
    return result.item;
  }, [applySavedFooter]);

  const deleteFooterCollectionItem = useCallback(async (collection, itemId) => {
    if (!['usefulLinks', 'socialLinks', 'communityGroups'].includes(collection)) {
      throw new Error('This Footer collection cannot be edited with this action.');
    }
    const result = await requestFooterApi(
      `/collections/${collection}/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    );
    applySavedFooter(result.footer);
    return result;
  }, [applySavedFooter]);

  const addFooterLegalDocument = useCallback(async (label, file) => {
    const formData = new FormData();
    formData.set('label', label);
    formData.set('file', file);
    const result = await requestFooterApi('/collections/legalLinks', {
      method: 'POST',
      body: formData
    });
    applySavedFooter(result.footer);
    return result.item;
  }, [applySavedFooter]);

  const updateFooterLegalDocument = useCallback(async (itemId, label, file) => {
    const formData = new FormData();
    formData.set('label', label);
    if (file) formData.set('file', file);
    const result = await requestFooterApi(`/collections/legalLinks/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: formData
    });
    applySavedFooter(result.footer);
    return result.item;
  }, [applySavedFooter]);

  const deleteFooterLegalDocument = useCallback(async (itemId) => {
    const result = await requestFooterApi(`/collections/legalLinks/${encodeURIComponent(itemId)}`, {
      method: 'DELETE'
    });
    setSiteContent((current) => ({
      ...current,
      footerData: {
        ...current.footerData,
        legalLinks: current.footerData.legalLinks.filter((item) => item._id !== itemId && item.id !== itemId)
      }
    }));
    return result;
  }, []);

  useEffect(() => {
    void refreshFooterData().catch(() => {});
  }, [refreshFooterData]);

  const refreshBlogs = useCallback(async () => {
    setBlogsLoading(true);
    setBlogsError('');
    try {
      const blogs = [];
      let page = 1;
      let pages = 1;
      do {
        const response = await fetch(
          `${API_BASE_URL}/api/system-analytics/blogs?page=${page}&limit=100`,
          { credentials: 'include' }
        );
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.blogs) || !result.pagination) {
          throw new Error(result.message || 'Blogs could not be loaded from the server.');
        }
        blogs.push(...result.blogs);
        pages = Number(result.pagination.pages) || 1;
        page += 1;
      } while (page <= pages);

      setSiteContent((current) => ({ ...current, blogs }));
      return blogs;
    } catch (error) {
      setBlogsError(error.message || 'Blogs could not be loaded from the server.');
      console.error('Unable to load blogs from the database.', error);
      throw error;
    } finally {
      setBlogsLoading(false);
    }
  }, []);

  const updateBlogs = useCallback((update) => {
    setSiteContent((current) => ({
      ...current,
      blogs: typeof update === 'function' ? update(current.blogs) : update
    }));
  }, []);

  const refreshContactPage = useCallback(async () => {
    setContactContentLoading(true);
    setContactContentError('');
    try {
      const result = await requestContactApi();
      if (!result.contactPage || typeof result.contactPage !== 'object') {
        throw new Error('The saved Contact page response is invalid.');
      }
      const contactPage = mergeSiteContent(dummyData.contactPage, result.contactPage);
      setSiteContent((current) => ({ ...current, contactPage }));
      return contactPage;
    } catch (error) {
      if (error.status === 404) {
        setSiteContent((current) => ({
          ...current,
          contactPage: current.contactPage || dummyData.contactPage
        }));
        return null;
      }
      setContactContentError(error.message || 'Contact page content could not be loaded.');
      console.error('Unable to load Contact page content from the database.', error);
      throw error;
    } finally {
      setContactContentLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshContactPage().catch(() => {});
  }, [refreshContactPage]);

  const saveContactPage = useCallback(async (contactPage) => {
    const body = JSON.stringify({ contactPage });
    let result;
    try {
      result = await requestContactApi('', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body
      });
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        result = await requestContactApi('', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body
        });
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        result = await requestContactApi('', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body
        });
      }
    }

    if (!result.contactPage || typeof result.contactPage !== 'object') {
      throw new Error('The saved Contact page response is invalid.');
    }
    const savedPage = mergeSiteContent(dummyData.contactPage, result.contactPage);
    setContactContentError('');
    setSiteContent((current) => ({ ...current, contactPage: savedPage }));
    return savedPage;
  }, []);

  useEffect(() => {
    void refreshBlogs().catch(() => {});
  }, [refreshBlogs, user?._id]);

  useEffect(() => {
    let active = true;
    const loadAccountOpeningContent = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/system-analytics/account-opening`);
        if (response.status === 204) return;
        const result = await response.json();
        if (!response.ok || !result.success || !result.accountOpeningPage) {
          throw new Error(result.message || 'Account opening content could not be loaded.');
        }

        const accountOpeningPage = ensureNomineeRelationField(
          mergeSiteContent(dummyData.accountOpeningPage, result.accountOpeningPage)
        );
        if (active) {
          setSiteContent((current) => ({ ...current, accountOpeningPage }));
        }
      } catch (error) {
        console.error('Unable to load account opening content from the database.', error);
      } finally {
        if (active) setAccountOpeningContentLoading(false);
      }
    };

    void loadAccountOpeningContent();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadMulticardsContent = async () => {
      setMulticardsContentLoading(true);
      setMulticardsContentError('');
      try {
        const response = await fetch(`${API_BASE_URL}/api/system-analytics/multicards`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.multicardsPage) {
          throw new Error(result.message || 'Multicards content could not be loaded.');
        }
        const multicardsPage = mergeSiteContent(dummyData.multicardsPage, result.multicardsPage);
        if (active) {
          setSiteContent((current) => ({ ...current, multicardsPage }));
        }
      } catch (error) {
        if (active) setMulticardsContentError(error.message || 'Multicards content could not be loaded.');
        console.error('Unable to load Multicards content from the database.', error);
      } finally {
        if (active) setMulticardsContentLoading(false);
      }
    };

    void loadMulticardsContent();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadCommunityPage = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/system-analytics/community`, {
          credentials: 'include'
        });
        if (response.status === 404) return;
        const result = await response.json();
        if (!response.ok || !result.success || !result.communityPage) {
          throw new Error(result.message || 'Community page content could not be loaded.');
        }
        if (result.isDefault) return;

        const pageFields = { ...result.communityPage };
        delete pageFields.initialPosts;
        const communityPage = {
          ...mergeSiteContent(dummyData.communityPage, pageFields),
          initialPosts: []
        };
        if (active) {
          setSiteContent((current) => ({ ...current, communityPage }));
        }
      } catch (error) {
        console.error('Unable to load community page content from the database.', error);
      }
    };

    void loadCommunityPage();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const storedContent = { ...siteContent };
    delete storedContent.blogs;
    delete storedContent.aboutPage;
    delete storedContent.aboutSection;
    window.localStorage.setItem(SITE_CONTENT_STORAGE_KEY, JSON.stringify(storedContent));
  }, [siteContent]);

  const fetchProducts = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/products`);
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.products)) {
      throw new Error(result.message || 'Products could not be loaded.');
    }
    return result.products.map(normalizeProductRecord);
  }, []);

  const fetchAcademyCourses = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/courses`);
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.courses)) {
      throw new Error(result.message || 'Academy courses could not be loaded.');
    }
    return result.courses.map((course) => ({
      ...course,
      id: course.id || course._id,
      instructor: {
        name: course.instructor?.name || '',
        role: course.instructor?.role || '',
        avatar: course.instructor?.avatar || ''
      },
      comments: Array.isArray(course.comments) ? course.comments : [],
      modules: Array.isArray(course.modules) ? course.modules : []
    }));
  }, []);

  const fetchMyCourseEnrollments = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/course-enrollments/me`, {
      credentials: 'include'
    });
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.enrollments)) {
      throw new Error(result.message || 'Your Academy enrollments could not be loaded.');
    }
    return result.enrollments.map(normalizeCourseEnrollment);
  }, []);

  const refreshCourseEnrollments = useCallback(async () => {
    if (!currentUserId) return [];
    setCourseEnrollmentState((current) => ({
      userId: currentUserId,
      enrollments: current.userId === currentUserId ? current.enrollments : [],
      loading: true,
      error: ''
    }));
    try {
      const enrollments = await fetchMyCourseEnrollments();
      setCourseEnrollmentState({
        userId: currentUserId,
        enrollments,
        loading: false,
        error: ''
      });
      return enrollments;
    } catch (error) {
      console.error('Unable to load Academy enrollments from the database.', error);
      setCourseEnrollmentState((current) => ({
        userId: currentUserId,
        enrollments: current.userId === currentUserId ? current.enrollments : [],
        loading: false,
        error: error.message || 'Your Academy enrollments could not be loaded.'
      }));
      return null;
    }
  }, [currentUserId, fetchMyCourseEnrollments]);

  useEffect(() => {
    if (currentUserId) void refreshCourseEnrollments();
  }, [currentUserId, refreshCourseEnrollments]);

  const refreshAcademyCourses = useCallback(async () => {
    setAcademyCoursesLoading(true);
    setAcademyCoursesError('');
    try {
      const courses = await fetchAcademyCourses();
      setAcademyCourses(courses);
      return courses;
    } catch (error) {
      console.error('Unable to load Academy courses from the database.', error);
      setAcademyCoursesError(error.message || 'Academy courses could not be loaded.');
      return null;
    } finally {
      setAcademyCoursesLoading(false);
    }
  }, [fetchAcademyCourses]);

  useEffect(() => {
    let active = true;
    const loadAcademyCourses = async () => {
      try {
        const courses = await fetchAcademyCourses();
        if (active) {
          setAcademyCourses(courses);
          setAcademyCoursesError('');
        }
      } catch (error) {
        console.error('Unable to load Academy courses from the database.', error);
        if (active) setAcademyCoursesError(error.message || 'Academy courses could not be loaded.');
      } finally {
        if (active) setAcademyCoursesLoading(false);
      }
    };
    void loadAcademyCourses();
    return () => {
      active = false;
    };
  }, [fetchAcademyCourses]);

  const refreshProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError('');
    try {
      const nextProducts = await fetchProducts();
      setProducts(nextProducts);
      return nextProducts;
    } catch (error) {
      console.error('Unable to load products from the database.', error);
      setProductsError(error.message || 'Products could not be loaded.');
      return null;
    } finally {
      setProductsLoading(false);
    }
  }, [fetchProducts]);

  useEffect(() => {
    let active = true;
    const loadProducts = async () => {
      try {
        const nextProducts = await fetchProducts();
        if (active) {
          setProducts(nextProducts);
          setProductsError('');
        }
      } catch (error) {
        console.error('Unable to load products from the database.', error);
        if (active) setProductsError(error.message || 'Products could not be loaded.');
      } finally {
        if (active) setProductsLoading(false);
      }
    };
    void loadProducts();
    return () => {
      active = false;
    };
  }, [fetchProducts]);

  const fetchVipMarkets = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/products/vip-groups`);
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.groups)) {
      throw new Error(result.message || 'VIP groups could not be loaded.');
    }
    return result.groups;
  }, []);

  const refreshVipMarkets = useCallback(async () => {
    setVipMarketsLoading(true);
    setVipMarketsError('');
    try {
      const groups = await fetchVipMarkets();
      setVipMarkets(groups);
      return groups;
    } catch (error) {
      console.error('Unable to load VIP groups.', error);
      setVipMarketsError(error.message || 'VIP groups could not be loaded.');
      return null;
    } finally {
      setVipMarketsLoading(false);
    }
  }, [fetchVipMarkets]);

  useEffect(() => {
    let active = true;
    const loadVipMarkets = async () => {
      try {
        const groups = await fetchVipMarkets();
        if (active) {
          setVipMarkets(groups);
          setVipMarketsError('');
        }
      } catch (error) {
        console.error('Unable to load VIP groups.', error);
        if (active) setVipMarketsError(error.message || 'VIP groups could not be loaded.');
      } finally {
        if (active) setVipMarketsLoading(false);
      }
    };
    void loadVipMarkets();
    return () => {
      active = false;
    };
  }, [fetchVipMarkets]);

  useEffect(() => {
    if (!currentUserId) return undefined;

    let active = true;
    const loadVipSubscriptions = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/products/vip-subscriptions/me`, {
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.subscriptions)) {
          throw new Error(result.message || 'VIP subscriptions could not be loaded.');
        }
        if (active) {
          setVipSubscriptionState({
            userId: currentUserId,
            subscriptions: result.subscriptions.map(normalizeVipSubscription),
            error: ''
          });
        }
      } catch (error) {
        console.error('Unable to load VIP subscriptions.', error);
        if (active) {
          setVipSubscriptionState({
            userId: currentUserId,
            subscriptions: [],
            error: error.message || 'VIP subscriptions could not be loaded.'
          });
        }
      }
    };
    void loadVipSubscriptions();
    return () => {
      active = false;
    };
  }, [currentUserId]);

  const refreshSignals = useCallback(async (requestSignal) => {
    if (!currentUserId) {
      setSignalFeed({ userId: null, signals: [], loading: false, error: '' });
      return [];
    }

    setSignalFeed((current) => ({
      userId: currentUserId,
      signals: current.userId === currentUserId ? current.signals : [],
      loading: true,
      error: current.userId === currentUserId ? current.error : ''
    }));
    try {
      const response = await fetch(`${API_BASE_URL}/api/signals`, {
        credentials: 'include',
        cache: 'no-store',
        signal: requestSignal
      });
      const result = await response.json();
      if (!response.ok || !result?.success || !Array.isArray(result.signals)) {
        throw new Error(result?.message || 'Live signals could not be loaded.');
      }
      if (!requestSignal?.aborted) {
        setSignalFeed((current) => current.userId === currentUserId
          ? { ...current, signals: result.signals, error: '' }
          : current);
      }
      return result.signals;
    } catch (error) {
      if (!requestSignal?.aborted) {
        setSignalFeed((current) => current.userId === currentUserId
          ? { ...current, error: error.message || 'Live signals could not be loaded.' }
          : current);
      }
      throw error;
    } finally {
      if (!requestSignal?.aborted) {
        setSignalFeed((current) => current.userId === currentUserId
          ? { ...current, loading: false }
          : current);
      }
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!authLoading && !currentUserId) {
      setSignalFeed({ userId: null, signals: [], loading: false, error: '' });
    }
  }, [authLoading, currentUserId]);

  useEffect(() => {
    let isMounted = true;
    const loadAgreementPdf = async () => {
      try {
        const document = await readAgreementPdf();
        if (document) {
          if (isMounted) setAccountManagementPdf(document);
          return;
        }

        const response = await fetch(`${API_BASE_URL}/api/account-management/agreement-form`);
        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.message || 'The standard agreement PDF could not be loaded.');
        }
        const file = await response.blob();
        if (isMounted) {
          setAccountManagementPdf({
            id: AGREEMENT_PDF_ID,
            name: 'forex-account-management-agreement.pdf',
            file,
            size: file.size,
            updatedAt: new Date().toISOString()
          });
        }
      } catch (error) {
        console.error('Unable to load account management agreement PDF.', error);
        if (isMounted) setAccountManagementPdfError(error.message);
      } finally {
        if (isMounted) setAccountManagementPdfLoaded(true);
      }
    };

    void loadAgreementPdf();
    return () => {
      isMounted = false;
    };
  }, []);

  const saveAccountRequests = (nextRequests) => {
    window.sessionStorage.setItem(ACCOUNT_REQUESTS_STORAGE_KEY, JSON.stringify(nextRequests));
    setAccountRequests(nextRequests);
  };

  const addAccountRequest = (requestDetails) => {
    const request = {
      ...requestDetails,
      id: `acct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      requestedAt: new Date().toISOString(),
      status: requestDetails.status || 'PENDING'
    };
    saveAccountRequests([request, ...accountRequests]);
    return request;
  };

  const updateAccountRequest = (requestId, updates) => {
    const requestExists = accountRequests.some((request) => request.id === requestId);
    if (!requestExists) throw new Error(`Account request not found: ${requestId}`);

    const nextRequests = accountRequests.map((request) => (
      request.id === requestId
        ? { ...request, ...updates, id: request.id, updatedAt: new Date().toISOString() }
        : request
    ));
    saveAccountRequests(nextRequests);
  };

  const updateAccountRequestStatus = (requestId, status) => {
    updateAccountRequest(requestId, { status });
  };

  const deleteAccountRequest = (requestId) => {
    if (!accountRequests.some((request) => request.id === requestId)) {
      throw new Error(`Account request not found: ${requestId}`);
    }
    if (dummyData.accountRequestDemoData.some((request) => request.id === requestId)) {
      const deletedDemoIds = JSON.parse(
        window.sessionStorage.getItem(DELETED_DEMO_REQUESTS_STORAGE_KEY) || '[]'
      );
      if (!deletedDemoIds.includes(requestId)) {
        window.sessionStorage.setItem(
          DELETED_DEMO_REQUESTS_STORAGE_KEY,
          JSON.stringify([...deletedDemoIds, requestId])
        );
      }
    }
    saveAccountRequests(accountRequests.filter((request) => request.id !== requestId));
  };

  const updateSiteContent = (contentKey, contentValue) => {
    const nextContent = { ...siteContent, [contentKey]: contentValue };
    window.localStorage.setItem(SITE_CONTENT_STORAGE_KEY, JSON.stringify(nextContent));
    setSiteContent(nextContent);
  };

  const saveAccountOpeningPage = async (accountOpeningPage) => {
    const sendRequest = async (method) => {
      const response = await fetch(`${API_BASE_URL}/api/system-analytics/account-opening`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountOpeningPage })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.accountOpeningPage) {
        throw Object.assign(new Error(result.message || 'Account opening content could not be saved.'), {
          status: response.status
        });
      }
      return result.accountOpeningPage;
    };

    let savedPage;
    try {
      savedPage = await sendRequest('PUT');
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        savedPage = await sendRequest('POST');
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        savedPage = await sendRequest('PUT');
      }
    }

    const mergedPage = ensureNomineeRelationField(
      mergeSiteContent(dummyData.accountOpeningPage, savedPage)
    );
    setSiteContent((current) => ({ ...current, accountOpeningPage: mergedPage }));
    return mergedPage;
  };

  const saveMulticardsPage = async (multicardsPage) => {
    const sendRequest = async (method) => {
      const response = await fetch(`${API_BASE_URL}/api/system-analytics/multicards`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ multicardsPage })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.multicardsPage) {
        throw Object.assign(new Error(result.message || 'Multicards content could not be saved.'), {
          status: response.status
        });
      }
      return result.multicardsPage;
    };

    let savedPage;
    try {
      savedPage = await sendRequest('PUT');
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        savedPage = await sendRequest('POST');
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        savedPage = await sendRequest('PUT');
      }
    }

    const mergedPage = mergeSiteContent(dummyData.multicardsPage, savedPage);
    setMulticardsContentError('');
    setSiteContent((current) => ({ ...current, multicardsPage: mergedPage }));
    return mergedPage;
  };

  const saveCommunityPage = async (communityPage) => {
    const pageFields = {
      badge: communityPage.badge,
      heading: communityPage.heading,
      subheading: communityPage.subheading
    };
    const sendRequest = async (method) => {
      const response = await fetch(`${API_BASE_URL}/api/system-analytics/community`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ communityPage: pageFields })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.communityPage) {
        throw Object.assign(new Error(result.message || 'Community page content could not be saved.'), {
          status: response.status
        });
      }
      return result.communityPage;
    };

    let savedPage;
    try {
      savedPage = await sendRequest('PATCH');
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        savedPage = await sendRequest('POST');
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        savedPage = await sendRequest('PATCH');
      }
    }

    const mergedPage = {
      ...mergeSiteContent(dummyData.communityPage, savedPage),
      initialPosts: []
    };
    setSiteContent((current) => ({ ...current, communityPage: mergedPage }));
    return mergedPage;
  };

  const saveAccountManagementPdf = async (file) => {
    await validateAgreementPdf(file);
    const document = {
      id: AGREEMENT_PDF_ID,
      name: file.name,
      file: file.slice(0, file.size, 'application/pdf'),
      size: file.size,
      updatedAt: new Date().toISOString()
    };
    await writeAgreementPdf(document);
    setAccountManagementPdf(document);
    setAccountManagementPdfError('');
  };

  const deleteAccountManagementPdf = async () => {
    await removeAgreementPdf();
    setAccountManagementPdf(null);
    setAccountManagementPdfError('');
  };

  return (
    <AppContext.Provider value={{ vipMarkets, setVipMarkets, vipMarketsLoading, vipMarketsError, refreshVipMarkets, vipSubscriptions, setVipSubscriptions: updateVipSubscriptions, vipSubscriptionsLoading, vipSubscriptionsError, signals, setSignals, signalsLoading, signalsError, refreshSignals, academyCourses, setAcademyCourses, academyCoursesLoading, academyCoursesError, refreshAcademyCourses, courseEnrollments, courseEnrollmentsLoading, courseEnrollmentsError, refreshCourseEnrollments, products, setProducts, productsLoading, productsError, refreshProducts, accountRequests, addAccountRequest, updateAccountRequestStatus, deleteAccountRequest, siteContent, updateSiteContent, aboutContentLoading, aboutContentError, refreshAboutContent, saveAboutContent, addAboutCollectionItem, updateAboutCollectionItem, deleteAboutCollectionItem, footerContentLoading, footerContentError, refreshFooterData, saveFooterData, addFooterCollectionItem, updateFooterCollectionItem, deleteFooterCollectionItem, addFooterLegalDocument, updateFooterLegalDocument, deleteFooterLegalDocument, blogsLoading, blogsError, refreshBlogs, updateBlogs, contactContentLoading, contactContentError, refreshContactPage, saveContactPage, accountOpeningContentLoading, saveAccountOpeningPage, saveMulticardsPage, multicardsContentLoading, multicardsContentError, saveCommunityPage, accountManagementPdf, accountManagementPdfLoaded, accountManagementPdfError, saveAccountManagementPdf, deleteAccountManagementPdf }}>
      {children}
    </AppContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppContextProvider');
  return context;
};