import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import dummyData from '../assets/dummyData.json';
import { scanTradingView } from '../utils/tradingViewScanner.js';
import axios from "axios";


const AppContext = createContext(null);

const ACCOUNT_REQUESTS_STORAGE_KEY = 'investrade-account-requests';
const DELETED_DEMO_REQUESTS_STORAGE_KEY = 'investrade-deleted-demo-account-requests';
const SITE_CONTENT_STORAGE_KEY = 'investrade-site-content';
const SIGNALS_STORAGE_KEY = 'investrade-signals';
const AGREEMENT_PDF_DATABASE = 'investrade-account-management';
const AGREEMENT_PDF_STORE = 'documents';
const AGREEMENT_PDF_ID = 'agreement-form';
const MAX_AGREEMENT_PDF_SIZE = 20 * 1024 * 1024;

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

const readLegalLinkFile = async (fileId) => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readonly');
    const request = transaction.objectStore(AGREEMENT_PDF_STORE).get(fileId);
    let file = null;
    request.onsuccess = () => {
      file = request.result?.file || null;
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(file);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The legal document could not be loaded.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Loading the legal document was interrupted.'));
    };
  });
};

const writeLegalLinkFile = async (fileId, file) => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readwrite');
    transaction.objectStore(AGREEMENT_PDF_STORE).put({
      id: fileId,
      name: file.name,
      type: file.type,
      size: file.size,
      file: file.slice(0, file.size, file.type),
      updatedAt: new Date().toISOString()
    });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The legal document could not be saved.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Saving the legal document was interrupted.'));
    };
  });
};

const removeLegalLinkFile = async (fileId) => {
  const database = await openAgreementPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AGREEMENT_PDF_STORE, 'readwrite');
    transaction.objectStore(AGREEMENT_PDF_STORE).delete(fileId);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('The legal document could not be deleted.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('Deleting the legal document was interrupted.'));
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
  if (!Array.isArray(formFields) || formFields.some((field) => field.key === 'nomineeRelation')) return content;

  const defaultField = dummyData.accountOpeningPage.psxRegistration.formFields
    .find((field) => field.key === 'nomineeRelation');
  const nomineeNameIndex = formFields.findIndex((field) => field.key === 'nomineeName');
  const migratedFields = [...formFields];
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
    accountOpeningPage: dummyData.accountOpeningPage
  };

  try {
    const storedContent = window.localStorage.getItem(SITE_CONTENT_STORAGE_KEY);
    if (!storedContent) return defaults;
    return ensureNomineeRelationField(mergeSiteContent(defaults, JSON.parse(storedContent)));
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

const parseSignalPrice = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const parsed = Number(String(value || '').replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
};

const getLiveTradingSymbol = (value, marketId = 'forex') => {
  const pair = String(value || '').trim();
  if (!pair) return '';
  if (pair.includes(':')) return pair.toUpperCase();

  const normalized = pair.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^(XAU|GOLD)/.test(normalized)) return 'OANDA:XAUUSD';
  if (/^(XAG|SILVER)/.test(normalized)) return 'OANDA:XAGUSD';
  if (/^(BTC|BITCOIN)/.test(normalized)) return 'BITSTAMP:BTCUSD';
  if (/^(ETH|ETHEREUM)/.test(normalized)) return 'BITSTAMP:ETHUSD';
  if (/^USTEC/.test(normalized)) return 'TVC:USTEC';
  if (/^NASDAQ/.test(normalized) && normalized.length > 6) return 'TVC:NDQ';
  if (marketId === 'psx') return `PSX:${normalized}`;
  if (/^[A-Z]{6}$/.test(normalized)) return `FX:${normalized}`;
  return '';
};

const evaluateLiveSignal = (signal, currentPrice) => {
  const status = String(signal.status || '').toUpperCase();
  if (['CLOSED', 'SL HIT', 'ALL TP HIT'].includes(status)) return signal;

  const price = parseSignalPrice(currentPrice);
  const entry = parseSignalPrice(signal.entry);
  if (price === null || entry === null) return signal;

  const isBuy = String(signal.type || '').toUpperCase().includes('BUY');
  const entryReached = signal.entryHit === true || (isBuy ? price >= entry : price <= entry);

  if (!entryReached) {
    if (signal.status === 'PENDING' && signal.entryHit !== false) {
      return { ...signal, status: 'PENDING', entryHit: false, closed: false };
    }
    return signal.status === 'PENDING' ? signal : { ...signal, status: 'PENDING', entryHit: false, closed: false };
  }

  const sl = parseSignalPrice(signal.sl);
  if (sl !== null && (isBuy ? price <= sl : price >= sl)) {
    return { ...signal, status: 'SL HIT', closed: true, entryHit: true, tp1Hit: false, tp2Hit: false, tp3Hit: false };
  }

  const targets = ['tp1', 'tp2', 'tp3'].filter((key) => parseSignalPrice(signal[key]) !== null);
  const hitTps = targets.filter((key) => {
    const target = parseSignalPrice(signal[key]);
    return isBuy ? price >= target : price <= target;
  });
  const storedTps = targets.filter((key) => signal[`${key}Hit`] === true);
  const mergedTps = [...new Set([...storedTps, ...hitTps])];

  if (targets.length > 0 && targets.every((key) => mergedTps.includes(key))) {
    return {
      ...signal,
      status: 'ALL TP HIT',
      closed: true,
      entryHit: true,
      tp1Hit: mergedTps.includes('tp1'),
      tp2Hit: mergedTps.includes('tp2'),
      tp3Hit: mergedTps.includes('tp3')
    };
  }

  if (mergedTps.length > 0) {
    return {
      ...signal,
      status: 'TP HIT',
      closed: false,
      entryHit: true,
      tp1Hit: mergedTps.includes('tp1'),
      tp2Hit: mergedTps.includes('tp2'),
      tp3Hit: mergedTps.includes('tp3')
    };
  }

  if (signal.status !== 'ACTIVE' || signal.entryHit !== true) {
    return { ...signal, status: 'ACTIVE', entryHit: true, closed: false };
  }
  return signal;
};

export const AppContextProvider = ({ children }) => {
  const [vipMarkets, setVipMarkets] = useState(dummyData.vipGroupsPage.markets);
  const [vipSubscriptions, setVipSubscriptions] = useState(dummyData.clientDashboardVipPage.subscriptions);
  const [signals, setSignals] = useState(() => {
    try {
      const storedSignals = window.localStorage.getItem(SIGNALS_STORAGE_KEY);
      return storedSignals ? JSON.parse(storedSignals) : dummyData.clientDashboardSignalsPage.signals;
    } catch (error) {
      console.error('Unable to load saved signals.', error);
      return dummyData.clientDashboardSignalsPage.signals;
    }
  });
  const signalsRef = useRef(signals);
  const [academyCourses, setAcademyCourses] = useState(dummyData.academyPage.courses);
  const [courseEnrollments, setCourseEnrollments] = useState(dummyData.clientDashboardCoursesPage.enrolledCourses);
  const [products, setProducts] = useState(dummyData.productsPage.products);
  const [accountRequests, setAccountRequests] = useState(loadAccountRequests);
  const [siteContent, setSiteContent] = useState(loadSiteContent);
  const [accountManagementPdf, setAccountManagementPdf] = useState(null);
  const [accountManagementPdfLoaded, setAccountManagementPdfLoaded] = useState(false);
  const [accountManagementPdfError, setAccountManagementPdfError] = useState('');

  useEffect(() => {
    window.localStorage.setItem(SIGNALS_STORAGE_KEY, JSON.stringify(signals));
    signalsRef.current = signals;
  }, [signals]);

  useEffect(() => {
    const syncSignalsFromStorage = (event) => {
      if (event.key !== SIGNALS_STORAGE_KEY || !event.newValue) return;
      try {
        const nextSignals = JSON.parse(event.newValue);
        if (Array.isArray(nextSignals)) setSignals(nextSignals);
      } catch (error) {
        console.error('Unable to sync live signals between tabs.', error);
      }
    };

    window.addEventListener('storage', syncSignalsFromStorage);
    return () => window.removeEventListener('storage', syncSignalsFromStorage);
  }, []);

  useEffect(() => {
    let isActive = true;

    const refreshLiveSignals = async () => {
      const liveSignals = signalsRef.current.filter((signal) =>
        !['CLOSED', 'SL HIT', 'ALL TP HIT'].includes(String(signal.status || '').toUpperCase()) &&
        getLiveTradingSymbol(signal.pair, signal.marketId)
      );
      if (liveSignals.length === 0) return;

      await Promise.all(liveSignals.map(async (signal) => {
        const symbol = getLiveTradingSymbol(signal.pair, signal.marketId);
        const market = signal.marketId === 'psx'
          ? 'pakistan'
          : symbol.startsWith('FX:') || symbol.startsWith('OANDA:')
            ? symbol.startsWith('OANDA:')
              ? 'cfd'
              : 'forex'
            : symbol.startsWith('BITSTAMP:') || symbol.startsWith('BINANCE:')
              ? 'crypto'
              : 'america';

        try {
          const response = await scanTradingView(market, {
            symbols: { tickers: [symbol], query: { types: [] } },
            columns: ['close']
          }, {
            cacheMs: 20_000
          });
          if (!response.ok) return;

          const data = response.data;
          const row = data?.data?.[0]?.d;
          const price = parseSignalPrice(row?.[0]);
          if (!isActive || price === null) return;

          setSignals((currentSignals) =>
            currentSignals.map((currentSignal) =>
              currentSignal.id === signal.id
                ? evaluateLiveSignal(currentSignal, price)
                : currentSignal
            )
          );
        } catch (error) {
          console.error(`Unable to refresh live price for ${signal.pair}.`, error);
        }
      }));
    };

    refreshLiveSignals();
    const intervalId = window.setInterval(refreshLiveSignals, 60000);
    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    readAgreementPdf()
      .then((document) => {
        if (isMounted) setAccountManagementPdf(document);
      })
      .catch((error) => {
        console.error('Unable to load account management agreement PDF.', error);
        if (isMounted) setAccountManagementPdfError(error.message);
      })
      .finally(() => {
        if (isMounted) setAccountManagementPdfLoaded(true);
      });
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

  const getLegalLinkFile = useCallback((fileId) => readLegalLinkFile(fileId), []);

  const saveLegalLinkFile = async (fileId, file) => {
    const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const isPdf = file.type === 'application/pdf' && file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf && !allowedImageTypes.includes(file.type)) {
      throw new Error('Choose a PDF, JPG, PNG, WebP, or GIF file.');
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new Error('Choose a document smaller than 20 MB.');
    }
    if (isPdf) {
      const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...signature) !== '%PDF-') {
        throw new Error('The selected file is not a valid PDF document.');
      }
    }
    await writeLegalLinkFile(fileId, file);
  };

  const deleteLegalLinkFile = async (fileId) => {
    if (fileId) await removeLegalLinkFile(fileId);
  };

  return (
    <AppContext.Provider value={{ vipMarkets, setVipMarkets, vipSubscriptions, setVipSubscriptions, signals, setSignals, academyCourses, setAcademyCourses, courseEnrollments, setCourseEnrollments, products, setProducts, accountRequests, addAccountRequest, updateAccountRequest, updateAccountRequestStatus, deleteAccountRequest, siteContent, updateSiteContent, accountManagementPdf, accountManagementPdfLoaded, accountManagementPdfError, saveAccountManagementPdf, deleteAccountManagementPdf, getLegalLinkFile, saveLegalLinkFile, deleteLegalLinkFile }}>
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