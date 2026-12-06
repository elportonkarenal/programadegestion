import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  increment,
} from 'firebase/firestore';
import {
  ShoppingCart,
  Package,
  Wallet,
  Users,
  Search,
  Plus,
  Minus,
  Trash2,
  ScanBarcode,
  Mic,
  MicOff,
  Camera,
  Check,
  X,
  AlertTriangle,
  TrendingUp,
  Printer,
  MessageCircle,
  Lock,
  Unlock,
  UserCheck,
  RefreshCw,
  DollarSign,
  CreditCard,
  Smartphone,
  BookOpen,
  Scale,
  Edit3,
  FileText,
  Sparkles,
  Cloud,
  ArrowUpRight,
  Settings,
  Store,
  BarChart3,
  Award,
  Percent,
  Tag,
  Layers,
} from 'lucide-react';

// ============================================================================
// CONFIGURACIÓN DE FIREBASE Y ENTORNO (COMPATIBLE CON PREVIEW, VITE Y VERCEL)
// ============================================================================
const getEnvVar = (key, fallback = '') => {
  try {
    const metaEnv = import.meta?.env;
    if (metaEnv && metaEnv[key]) {
      return String(metaEnv[key]);
    }
  } catch (e) {}
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return String(process.env[key]);
    }
  } catch (e) {}
  try {
    if (typeof window !== 'undefined' && window.__ENV__ && window.__ENV__[key]) {
      return String(window.__ENV__[key]);
    }
  } catch (e) {}
  return fallback;
};

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: getEnvVar('VITE_FIREBASE_API_KEY', 'AIzaSyAYc-X5tn9JbyK3okJOhNqt63mDmXI_nRU'),
  authDomain: getEnvVar('VITE_FIREBASE_AUTH_DOMAIN', 'almacen-karen-a1151.firebaseapp.com'),
  projectId: getEnvVar('VITE_FIREBASE_PROJECT_ID', 'almacen-karen-a1151'),
  storageBucket: getEnvVar('VITE_FIREBASE_STORAGE_BUCKET', 'almacen-karen-a1151.firebasestorage.app'),
  messagingSenderId: getEnvVar('VITE_FIREBASE_MESSAGING_SENDER_ID', '391376636179'),
  appId: getEnvVar('VITE_FIREBASE_APP_ID', '1:391376636179:web:5c2c04d6e3754b5cc032e6'),
};

const GEMINI_API_KEY = getEnvVar('VITE_GEMINI_API_KEY', '');

async function resolveAvailableGeminiModels(apiKey) {
  const fallbackList = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-3.0-flash',
  ];

  const isExcludedModel = (name) =>
    /(-tts|audio|live|imagen|veo|embedding)/i.test(name);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return fallbackList;

    const data = await res.json();
    const supported = (data?.models || [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => Boolean(name) && !isExcludedModel(name));

    const preferredFlash = supported.filter(
      (name) => name.includes('2.5-flash') || name.includes('flash')
    );
    const others = supported.filter((name) => !preferredFlash.includes(name));
    const merged = Array.from(new Set([...preferredFlash, ...others, ...fallbackList])).filter(
      (name) => !isExcludedModel(name)
    );

    return merged.length > 0 ? merged : fallbackList;
  } catch {
    return fallbackList;
  }
}

async function callGeminiAPI(apiKey, contents, generationConfig = {}) {
  const modelsToTry = await resolveAvailableGeminiModels(apiKey);
  let lastError = null;

  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, generationConfig }),
    });

    const data = await res.json();

    if (res.ok) {
      return data;
    }

    const msg = data?.error?.message || `Error HTTP ${res.status}`;
    lastError = new Error(msg);

    const shouldTryNextModel =
      res.status === 404 ||
      res.status === 400 ||
      res.status === 429 ||
      res.status === 503 ||
      msg.toLowerCase().includes('no longer available') ||
      msg.toLowerCase().includes('not found') ||
      msg.toLowerCase().includes('not supported') ||
      msg.toLowerCase().includes('modality is not enabled') ||
      msg.toLowerCase().includes('high demand') ||
      msg.toLowerCase().includes('overloaded') ||
      msg.toLowerCase().includes('unavailable');

    if (!shouldTryNextModel) {
      throw lastError;
    }
  }

  throw lastError || new Error('Ningún modelo de Gemini respondió correctamente.');
}

let firebaseApp = null;
let auth = null;
let db = null;
let firebaseInitError = null;

try {
  const rawGlobalConfig =
    typeof window !== 'undefined' && typeof window.__firebase_config !== 'undefined'
      ? JSON.parse(window.__firebase_config)
      : null;
  const activeConfig =
    rawGlobalConfig && rawGlobalConfig.apiKey ? rawGlobalConfig : DEFAULT_FIREBASE_CONFIG;

  if (activeConfig && activeConfig.apiKey && activeConfig.projectId) {
    firebaseApp = initializeApp(activeConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
  } else {
    firebaseInitError = 'Faltan credenciales de Firebase';
  }
} catch (err) {
  firebaseInitError = err?.message || 'Error inicializando Firebase';
}

const APP_ID =
  typeof window !== 'undefined' && typeof window.__app_id !== 'undefined'
    ? window.__app_id
    : 'almacen-control-pro';

// ============================================================================
// CONSTANTES Y UTILIDADES
// ============================================================================
const CATEGORIAS = [
  'Almacén',
  'Bebidas',
  'Fiambrería',
  'Panadería',
  'Lácteos',
  'Verdulería',
  'Limpieza',
  'Golosinas',
  'Varios',
];

const DEFAULT_CASHIERS = [
  { id: 'cajero-1', name: 'Dueño / Principal', pin: '1234', isAdmin: true },
  { id: 'cajero-2', name: 'Turno Mañana', pin: '1111', isAdmin: false },
  { id: 'cajero-3', name: 'Turno Tarde', pin: '2222', isAdmin: false },
];

const INITIAL_SAMPLE_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'Yerba Mate Playadito 1kg',
    category: 'Almacén',
    code: '7793704000016',
    cost: 2900,
    price: 3800,
    stock: 18,
    minStock: 6,
    isWeighed: false,
    expiryDate: '',
  },
  {
    id: 'prod-2',
    name: 'Aceite Girasol Cocinero 1.5L',
    category: 'Almacén',
    code: '7790070411819',
    cost: 2200,
    price: 2900,
    stock: 12,
    minStock: 5,
    isWeighed: false,
    expiryDate: '',
  },
  {
    id: 'prod-3',
    name: 'Coca-Cola Sabor Original 2.25L',
    category: 'Bebidas',
    code: '7790895000997',
    cost: 2450,
    price: 3200,
    stock: 24,
    minStock: 8,
    isWeighed: false,
    expiryDate: '',
  },
  {
    id: 'prod-4',
    name: 'Queso Cremoso Punta del Agua (x Kg)',
    category: 'Fiambrería',
    code: '2000101',
    cost: 6200,
    price: 8400,
    stock: 6.5,
    minStock: 2,
    isWeighed: true,
    expiryDate: '',
  },
  {
    id: 'prod-5',
    name: 'Jamón Cocido Natural (x Kg)',
    category: 'Fiambrería',
    code: '2000102',
    cost: 8500,
    price: 11600,
    stock: 4.0,
    minStock: 1.5,
    isWeighed: true,
    expiryDate: '',
  },
  {
    id: 'prod-6',
    name: 'Pan Francés / Mignón (x Kg)',
    category: 'Panadería',
    code: '2000103',
    cost: 1400,
    price: 2200,
    stock: 10.0,
    minStock: 3,
    isWeighed: true,
    expiryDate: '',
  },
  {
    id: 'prod-7',
    name: 'Leche Entera La Serenísima 1L',
    category: 'Lácteos',
    code: '7790742034506',
    cost: 1150,
    price: 1500,
    stock: 15,
    minStock: 6,
    isWeighed: false,
    expiryDate: '',
  },
  {
    id: 'prod-8',
    name: 'Papa Negra Lavada (x Kg)',
    category: 'Verdulería',
    code: '2000104',
    cost: 650,
    price: 1000,
    stock: 25.0,
    minStock: 5,
    isWeighed: true,
    expiryDate: '',
  },
  {
    id: 'prod-9',
    name: 'Lavandina Ayudín Clásica 1L',
    category: 'Limpieza',
    code: '7793253001234',
    cost: 1200,
    price: 1700,
    stock: 14,
    minStock: 4,
    isWeighed: false,
    expiryDate: '',
  },
  {
    id: 'prod-10',
    name: 'Alfajor Jorgito Chocolate',
    category: 'Golosinas',
    code: '7790580123451',
    cost: 600,
    price: 900,
    stock: 30,
    minStock: 10,
    isWeighed: false,
    expiryDate: '',
  },
];

const formatMoney = (val) => {
  const num = Number(val) || 0;
  return '$' + Math.round(num).toLocaleString('es-AR');
};

const roundPrice = (rawPrice, step = 100, threshold = 40) => {
  const price = Number(rawPrice) || 0;
  if (step <= 1) return Math.round(price);
  const base = Math.floor(price / step) * step;
  const remainder = price - base;
  return remainder >= threshold ? base + step : base;
};

const formatDateTime = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const isToday = (ts) => {
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
};

// ============================================================================
// COMPONENTE PRINCIPAL: APP
// ============================================================================
export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [storeCode, setStoreCode] = useState(() => {
    try {
      return localStorage.getItem('almacen_store_code') || 'ALMACEN-KAREN';
    } catch {
      return 'ALMACEN-KAREN';
    }
  });
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [tempStoreCode, setTempStoreCode] = useState(storeCode);

  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cashiers, setCashiers] = useState(DEFAULT_CASHIERS);
  const [cart, setCart] = useState([]);
  const [storeSettings, setStoreSettings] = useState({
    name: 'Mi Almacén',
    roundStep: 100,
    roundThreshold: 40,
    adminPin: '1234',
    defaultMarkup: 35,
    markupMode: 'general',
    categoryMarkups: {
      Almacén: 35,
      Bebidas: 30,
      Fiambrería: 45,
      Panadería: 40,
      Lácteos: 30,
      Verdulería: 50,
      Limpieza: 35,
      Golosinas: 50,
      Varios: 35,
    },
  });

  const [activeTab, setActiveTab] = useState('pos');
  const [activeCashier, setActiveCashier] = useState(null);
  const [showTurnModal, setShowTurnModal] = useState(true);
  const [pinTargetCashier, setPinTargetCashier] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [newCashierName, setNewCashierName] = useState('');
  const [newCashierPin, setNewCashierPin] = useState('');

  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [showAdminPinModal, setShowAdminPinModal] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinError, setAdminPinError] = useState('');

  const [toast, setToast] = useState(null);
  const [firestorePermissionDenied, setFirestorePermissionDenied] = useState(false);
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        setAuthReady(true);
      } else {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.warn('Auth anónima no disponible o bloqueada:', err?.message || err);
          setAuthReady(true);
        }
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!db || !authReady) return;

    if (!user) {
      setProducts((prev) => (prev.length > 0 ? prev : INITIAL_SAMPLE_PRODUCTS));
      return;
    }

    const cleanCode =
      storeCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'ALMACEN-KAREN';
    const baseRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'stores', cleanCode);

    const handleSnapshotError = (label) => (err) => {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('permission') || err?.code === 'permission-denied') {
        setFirestorePermissionDenied(true);
        setProducts((prev) => (prev.length > 0 ? prev : INITIAL_SAMPLE_PRODUCTS));
      } else {
        console.error(`Error ${label}:`, err);
      }
    };

    const unsubProducts = onSnapshot(
      collection(baseRef, 'products'),
      async (snap) => {
        setFirestorePermissionDenied(false);
        if (snap.empty) {
          try {
            const settingsSnap = await getDoc(doc(baseRef, 'meta', 'settings'));
            const alreadySeeded =
              settingsSnap.exists() && Boolean(settingsSnap.data()?.seeded);

            if (!alreadySeeded) {
              const batch = writeBatch(db);
              INITIAL_SAMPLE_PRODUCTS.forEach((p) => {
                batch.set(doc(baseRef, 'products', p.id), p);
              });
              batch.set(
                doc(baseRef, 'meta', 'settings'),
                { seeded: true },
                { merge: true }
              );
              await batch.commit();
            } else {
              setProducts([]);
            }
          } catch (seedErr) {
            setProducts((prev) => (prev.length > 0 ? prev : INITIAL_SAMPLE_PRODUCTS));
            handleSnapshotError('sembrando productos')(seedErr);
          }
        } else {
          const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
          setProducts(list);
        }
      },
      handleSnapshotError('productos')
    );

    const unsubSales = onSnapshot(
      collection(baseRef, 'sales'),
      (snap) => {
        setFirestorePermissionDenied(false);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setSales(list);
      },
      handleSnapshotError('ventas')
    );

    const unsubExpenses = onSnapshot(
      collection(baseRef, 'expenses'),
      (snap) => {
        setFirestorePermissionDenied(false);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setExpenses(list);
      },
      handleSnapshotError('gastos')
    );

    const unsubCustomers = onSnapshot(
      collection(baseRef, 'customers'),
      (snap) => {
        setFirestorePermissionDenied(false);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setCustomers(list);
      },
      handleSnapshotError('clientes')
    );

    const unsubConfig = onSnapshot(
      doc(baseRef, 'meta', 'settings'),
      (snap) => {
        setFirestorePermissionDenied(false);
        if (snap.exists()) {
          const data = snap.data();
          if (data.cashiers && Array.isArray(data.cashiers) && data.cashiers.length > 0) {
            setCashiers(data.cashiers);
          }
          if (data.storeSettings) {
            setStoreSettings((prev) => ({ ...prev, ...data.storeSettings }));
          }
        } else {
          setDoc(doc(baseRef, 'meta', 'settings'), {
            cashiers: DEFAULT_CASHIERS,
            storeSettings,
          }).catch(() => {});
        }
      },
      handleSnapshotError('settings')
    );

    return () => {
      unsubProducts();
      unsubSales();
      unsubExpenses();
      unsubCustomers();
      unsubConfig();
    };
  }, [user, authReady, storeCode]);

  const getStoreDocRef = () => {
    const cleanCode =
      storeCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'ALMACEN-KAREN';
    return doc(db, 'artifacts', APP_ID, 'public', 'data', 'stores', cleanCode);
  };

  const handleSelectCashier = (cashier) => {
    setPinError('');
    setPinInput('');
    if (cashier.pin) {
      setPinTargetCashier(cashier);
    } else {
      setActiveCashier(cashier);
      setShowTurnModal(false);
      showToast(`Bienvenido/a, ${cashier.name}`);
    }
  };

  const handleConfirmCashierPin = (e) => {
    e.preventDefault();
    if (!pinTargetCashier) return;
    if (pinInput.trim() === String(pinTargetCashier.pin).trim()) {
      setActiveCashier(pinTargetCashier);
      setPinTargetCashier(null);
      setPinInput('');
      setPinError('');
      setShowTurnModal(false);
      showToast(`Bienvenido/a, ${pinTargetCashier.name}`);
    } else {
      setPinError('Contraseña incorrecta');
    }
  };

  const handleCreateCashier = async (e) => {
    e.preventDefault();
    if (!newCashierName.trim()) return;
    const newItem = {
      id: 'cajero-' + Date.now(),
      name: newCashierName.trim(),
      pin: newCashierPin.trim() || '',
      isAdmin: false,
    };
    const updated = [...cashiers, newItem];
    setCashiers(updated);
    setNewCashierName('');
    setNewCashierPin('');
    if (db && user) {
      await setDoc(
        doc(getStoreDocRef(), 'meta', 'settings'),
        { cashiers: updated, storeSettings },
        { merge: true }
      ).catch(() => {});
    }
    showToast(`Cajero "${newItem.name}" agregado`);
  };

  const handleDeleteCashier = async (id) => {
    if (cashiers.length <= 1) {
      showToast('Debe quedar al menos un cajero', 'error');
      return;
    }
    const updated = cashiers.filter((c) => c.id !== id);
    setCashiers(updated);
    if (db && user) {
      await setDoc(
        doc(getStoreDocRef(), 'meta', 'settings'),
        { cashiers: updated },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleSaveStoreCode = (e) => {
    e.preventDefault();
    const cleaned = tempStoreCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleaned) return;
    setStoreCode(cleaned);
    try {
      localStorage.setItem('almacen_store_code', cleaned);
    } catch {}
    setShowSyncModal(false);
    showToast(`Sincronizado con código: ${cleaned}`);
  };

  const handleAdminUnlockSubmit = (e) => {
    e.preventDefault();
    const masterPin = storeSettings.adminPin || '1234';
    if (adminPinInput === masterPin) {
      setIsAdminUnlocked(true);
      setShowAdminPinModal(false);
      setAdminPinInput('');
      setAdminPinError('');
      showToast('Modo Administrador desbloqueado');
    } else {
      setAdminPinError('PIN incorrecto (por defecto: 1234)');
    }
  };

  const todaySales = useMemo(() => sales.filter((s) => isToday(s.timestamp)), [sales]);
  const todayExpenses = useMemo(() => expenses.filter((e) => isToday(e.timestamp)), [expenses]);
  const lowStockCount = useMemo(
    () => products.filter((p) => Number(p.stock) <= Number(p.minStock || 0)).length,
    [products]
  );

  if (firebaseInitError) {
    return (
      <div className="min-h-screen w-full bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center">
          <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Error de Conexión</h1>
          <p className="text-slate-400 text-sm">{firebaseInitError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-none bg-slate-100 text-slate-900 flex flex-col md:flex-row font-sans">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-ticket-area, #printable-ticket-area * {
            visibility: visible !important;
          }
          #printable-ticket-area {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            background: white !important;
            color: black !important;
            padding: 8px !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {toast && (
        <div
          className={`fixed top-4 right-4 z-[100] px-4 py-3 rounded-2xl shadow-xl font-semibold text-sm flex items-center gap-2 transition-all ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-emerald-600 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <Check className="w-4 h-4" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      <header className="md:hidden bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">{storeSettings.name}</div>
            <button
              type="button"
              onClick={() => {
                setTempStoreCode(storeCode);
                setShowSyncModal(true);
              }}
              className="text-[11px] text-emerald-400 flex items-center gap-1 truncate"
            >
              <Cloud className="w-3 h-3 shrink-0" />
              <span className="truncate">{storeCode}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPinTargetCashier(null);
              setShowTurnModal(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="max-w-[76px] truncate">
              {activeCashier ? activeCashier.name : 'Turno'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              isAdminUnlocked ? setIsAdminUnlocked(false) : setShowAdminPinModal(true)
            }
            aria-label={
              isAdminUnlocked ? 'Bloquear modo administrador' : 'Desbloquear modo administrador'
            }
            className={`p-2 rounded-xl text-xs font-semibold flex items-center justify-center ${
              isAdminUnlocked
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-200 border border-slate-700'
            }`}
          >
            {isAdminUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <aside className="hidden md:flex md:w-72 md:flex-col bg-slate-900 text-white p-5 shrink-0 justify-between sticky top-0 h-screen">
        <div>
          <div className="flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-extrabold text-lg tracking-tight leading-none">
                {storeSettings.name}
              </h1>
              <span className="text-[11px] font-bold tracking-widest text-emerald-400 uppercase">
                Mostrador Pro
              </span>
            </div>
          </div>

          <nav className="space-y-2">
            <button
              onClick={() => setActiveTab('pos')}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left transition-all ${
                activeTab === 'pos'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <ShoppingCart className="w-5 h-5 shrink-0" />
              <div>
                <div className="font-bold text-sm">Punto de Venta</div>
                <div className="text-[11px] opacity-80">Balanza, señas y cobro</div>
              </div>
            </button>

            <button
              onClick={() => setActiveTab('products')}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left transition-all ${
                activeTab === 'products'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <Package className="w-5 h-5 shrink-0" />
              <div>
                <div className="font-bold text-sm">Productos y Stock</div>
                <div className="text-[11px] opacity-80">Precios, barras y boletas</div>
              </div>
            </button>

            <button
              onClick={() => setActiveTab('cash')}
              className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-left transition-all ${
                activeTab === 'cash'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <Wallet className="w-5 h-5 shrink-0" />
                <div>
                  <div className="font-bold text-sm">Caja y Faltantes</div>
                  <div className="text-[11px] opacity-80">Cierre diario y alertas</div>
                </div>
              </div>
              {lowStockCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500 text-slate-950">
                  {lowStockCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('customers')}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left transition-all ${
                activeTab === 'customers'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <Users className="w-5 h-5 shrink-0" />
              <div>
                <div className="font-bold text-sm">Clientes y Fiados</div>
                <div className="text-[11px] opacity-80">Agenda y WhatsApp</div>
              </div>
            </button>

            <button
              onClick={() => setActiveTab('business')}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left transition-all ${
                activeTab === 'business'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <Store className="w-5 h-5 shrink-0" />
              <div>
                <div className="font-bold text-sm">Mi Negocio</div>
                <div className="text-[11px] opacity-80">Aumentos, márgenes y ranking</div>
              </div>
            </button>
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-slate-800">
          <button
            onClick={() => {
              setPinTargetCashier(null);
              setShowTurnModal(true);
            }}
            className="w-full p-3 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between text-left transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="truncate">
                <div className="text-xs font-bold text-white truncate">
                  Cajero: {activeCashier ? activeCashier.name : 'Sin asignar'}
                </div>
                <div className="text-[10px] text-slate-400">Turno activo en mostrador</div>
              </div>
            </div>
            <span className="text-[11px] font-bold text-sky-400 shrink-0">Cambiar</span>
          </button>

          <button
            onClick={() =>
              isAdminUnlocked ? setIsAdminUnlocked(false) : setShowAdminPinModal(true)
            }
            className="w-full p-3 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between text-left transition"
          >
            <div className="flex items-center gap-2.5">
              {isAdminUnlocked ? (
                <Unlock className="w-4 h-4 text-emerald-400" />
              ) : (
                <Lock className="w-4 h-4 text-amber-400" />
              )}
              <div>
                <div className="text-xs font-bold text-white">
                  {isAdminUnlocked ? 'Admin Activo' : 'Modo Cajero'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isAdminUnlocked ? 'Costos visibles' : 'Costos protegidos'}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-bold text-emerald-400">
              {isAdminUnlocked ? 'Bloquear' : 'Desbloquear'}
            </span>
          </button>

          <button
            onClick={() => {
              setTempStoreCode(storeCode);
              setShowSyncModal(true);
            }}
            className="w-full p-3 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between text-left transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="truncate">
                <div className="text-xs font-bold text-white truncate">
                  Código: {storeCode}
                </div>
                <div className="text-[10px] text-slate-400">Vincular PC + Celular</div>
              </div>
            </div>
            <Settings className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 w-full pb-20 md:pb-6">
        {firestorePermissionDenied && (
          <div className="mx-4 md:mx-6 mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold">
                  Firestore bloqueó la lectura/escritura (Missing or insufficient permissions)
                </div>
                <p className="mt-0.5 text-amber-900">
                  En <strong>Firebase Console → Firestore Database → Reglas</strong>, asegurá{' '}
                  <strong>Authentication → Anónimo</strong> activado y publicá{' '}
                  <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono">
                    allow read, write: if request.auth != null;
                  </code>{' '}
                  (mientras tanto ves productos de muestra locales).
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'pos' && (
          <POSModule
            products={products}
            customers={customers}
            todaySales={todaySales}
            cart={cart}
            setCart={setCart}
            roundStep={storeSettings.roundStep}
            roundThreshold={storeSettings.roundThreshold}
            storeName={storeSettings.name}
            activeCashier={activeCashier}
            db={db}
            user={user}
            getStoreDocRef={getStoreDocRef}
            showToast={showToast}
          />
        )}

        {activeTab === 'products' && (
          <ProductsModule
            products={products}
            setProducts={setProducts}
            isAdminUnlocked={isAdminUnlocked}
            roundStep={storeSettings.roundStep}
            roundThreshold={storeSettings.roundThreshold}
            defaultMarkup={storeSettings.defaultMarkup ?? 35}
            markupMode={storeSettings.markupMode || 'general'}
            categoryMarkups={storeSettings.categoryMarkups || {}}
            storeName={storeSettings.name}
            db={db}
            user={user}
            firestorePermissionDenied={firestorePermissionDenied}
            getStoreDocRef={getStoreDocRef}
            showToast={showToast}
            onRequestAdmin={() => setShowAdminPinModal(true)}
          />
        )}

        {activeTab === 'cash' && (
          <CashModule
            todaySales={todaySales}
            todayExpenses={todayExpenses}
            products={products}
            activeCashier={activeCashier}
            db={db}
            user={user}
            getStoreDocRef={getStoreDocRef}
            showToast={showToast}
          />
        )}

        {activeTab === 'customers' && (
          <CustomersModule
            customers={customers}
            storeName={storeSettings.name}
            activeCashier={activeCashier}
            db={db}
            user={user}
            getStoreDocRef={getStoreDocRef}
            showToast={showToast}
          />
        )}

        {activeTab === 'business' && (
          <BusinessModule
            products={products}
            setProducts={setProducts}
            sales={sales}
            expenses={expenses}
            storeSettings={storeSettings}
            setStoreSettings={setStoreSettings}
            isAdminUnlocked={isAdminUnlocked}
            onRequestAdmin={() => setShowAdminPinModal(true)}
            db={db}
            user={user}
            firestorePermissionDenied={firestorePermissionDenied}
            getStoreDocRef={getStoreDocRef}
            showToast={showToast}
          />
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-slate-900 text-slate-300 border-t border-slate-800 grid grid-cols-5 py-2 z-30">
        <button
          onClick={() => setActiveTab('pos')}
          className={`flex flex-col items-center justify-center gap-1 py-1 ${
            activeTab === 'pos' ? 'text-emerald-400 font-bold' : ''
          }`}
        >
          <ShoppingCart className="w-5 h-5" />
          <span className="text-[10px]">Vender</span>
        </button>

        <button
          onClick={() => setActiveTab('products')}
          className={`flex flex-col items-center justify-center gap-1 py-1 ${
            activeTab === 'products' ? 'text-emerald-400 font-bold' : ''
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="text-[10px]">Stock</span>
        </button>

        <button
          onClick={() => setActiveTab('cash')}
          className={`flex flex-col items-center justify-center gap-1 py-1 relative ${
            activeTab === 'cash' ? 'text-emerald-400 font-bold' : ''
          }`}
        >
          <Wallet className="w-5 h-5" />
          <span className="text-[10px]">Caja</span>
          {lowStockCount > 0 && (
            <span className="absolute top-0.5 right-3 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
              {lowStockCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('customers')}
          className={`flex flex-col items-center justify-center gap-1 py-1 ${
            activeTab === 'customers' ? 'text-emerald-400 font-bold' : ''
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px]">Fiados</span>
        </button>

        <button
          onClick={() => setActiveTab('business')}
          className={`flex flex-col items-center justify-center gap-1 py-1 ${
            activeTab === 'business' ? 'text-emerald-400 font-bold' : ''
          }`}
        >
          <Store className="w-5 h-5" />
          <span className="text-[10px]">Negocio</span>
        </button>
      </nav>

      {showTurnModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Users className="w-6 h-6 text-sky-600" />
                <h2 className="text-xl font-extrabold text-slate-900">
                  {activeCashier ? 'Cajeros y Turnos' : 'Inicio de Turno - Identificate'}
                </h2>
              </div>
              {activeCashier && (
                <button
                  onClick={() => {
                    setPinTargetCashier(null);
                    setShowTurnModal(false);
                  }}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {pinTargetCashier ? (
              <form onSubmit={handleConfirmCashierPin} className="space-y-4">
                <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-center">
                  <div className="text-xs text-sky-700 font-semibold uppercase">
                    Ingresando como
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {pinTargetCashier.name}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    Contraseña / PIN del cajero
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center text-2xl font-bold tracking-widest focus:outline-none focus:border-sky-500"
                  />
                  {pinError && (
                    <p className="text-rose-600 text-xs font-semibold mt-1.5 text-center">
                      {pinError}
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPinTargetCashier(null)}
                    className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-700 font-bold text-sm"
                  >
                    Volver
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-2xl bg-sky-600 text-white font-bold text-sm hover:bg-sky-700"
                  >
                    Entrar al Turno
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="text-xs text-slate-500 mb-4 text-center">
                  Seleccioná quién entra al turno (pedirá su PIN si tiene contraseña configurada):
                </p>

                <div className="space-y-2.5 max-h-60 overflow-y-auto mb-5">
                  {cashiers.map((c) => {
                    const isCurrent = activeCashier?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between gap-2 p-3 rounded-2xl border transition ${
                          isCurrent
                            ? 'border-sky-500 bg-sky-50/70'
                            : 'border-slate-200 hover:border-sky-400 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectCashier(c)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left"
                        >
                          <div
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              isCurrent ? 'border-sky-600' : 'border-slate-300'
                            }`}
                          >
                            {isCurrent && (
                              <div className="w-2 h-2 rounded-full bg-sky-600" />
                            )}
                          </div>
                          <span className="font-bold text-slate-900 text-sm truncate">
                            {c.name}
                          </span>
                          {c.pin && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center gap-1 shrink-0">
                              <Lock className="w-2.5 h-2.5" /> PIN
                            </span>
                          )}
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold shrink-0">
                              ACTIVO
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteCashier(c.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                          title="Eliminar cajero"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleCreateCashier}
                  className="pt-4 border-t border-slate-100"
                >
                  <div className="text-xs font-extrabold text-slate-700 mb-2 text-center">
                    Agregar cajero con su contraseña (PIN):
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCashierName}
                      onChange={(e) => setNewCashierName(e.target.value)}
                      placeholder="Nombre (ej: Sofía)"
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newCashierPin}
                      onChange={(e) => setNewCashierPin(e.target.value)}
                      placeholder="PIN (ej: 4545)"
                      className="w-24 px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-sky-600 text-white font-bold text-sm hover:bg-sky-700 shrink-0"
                    >
                      + Crear
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 text-center mt-2.5">
                    Por defecto: Dueño (1234), Turno Mañana (1111), Turno Tarde (2222).
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {showAdminPinModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-500" />
                <h3 className="font-extrabold text-lg">Modo Administrador</h3>
              </div>
              <button
                onClick={() => setShowAdminPinModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Ingresá el PIN de dueño para ver costos, márgenes y editar precios masivamente:
            </p>
            <form onSubmit={handleAdminUnlockSubmit} className="space-y-4">
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={adminPinInput}
                onChange={(e) => setAdminPinInput(e.target.value)}
                placeholder="••••"
                className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center text-2xl font-bold tracking-widest"
              />
              {adminPinError && (
                <p className="text-rose-600 text-xs font-semibold text-center">
                  {adminPinError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700"
              >
                Desbloquear
              </button>
            </form>
          </div>
        </div>
      )}

      {showSyncModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-lg">Sincronizar PC y Celular</h3>
              </div>
              <button
                onClick={() => setShowSyncModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Escribí el <strong>mismo código</strong> en todos tus dispositivos (PC y celulares) para compartir productos, stock, ventas y fiados en tiempo real:
            </p>
            <form onSubmit={handleSaveStoreCode} className="space-y-4">
              <input
                type="text"
                value={tempStoreCode}
                onChange={(e) => setTempStoreCode(e.target.value.toUpperCase())}
                placeholder="EJ: ALMACEN-KAREN"
                className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center text-lg font-extrabold tracking-wider uppercase"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700"
              >
                Guardar y Sincronizar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MÓDULO 1: PUNTO DE VENTA (POS) + BALANZA + VOZ IA + TICKETS
// ============================================================================
function POSModule({
  products,
  customers,
  todaySales,
  cart,
  setCart,
  roundStep,
  roundThreshold,
  storeName,
  activeCashier,
  db,
  user,
  getStoreDocRef,
  showToast,
}) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');

  const [scaleProduct, setScaleProduct] = useState(null);
  const [scaleGrams, setScaleGrams] = useState('250');
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showTicketsModal, setShowTicketsModal] = useState(false);
  const [printableTicketSale, setPrintableTicketSale] = useState(null);

  const [looseSaleModal, setLooseSaleModal] = useState(false);
  const [looseSaleAmount, setLooseSaleAmount] = useState('');

  const [checkoutMode, setCheckoutMode] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Efectivo');
  const [cashReceived, setCashReceived] = useState('');
  const [mixedCash, setMixedCash] = useState('');
  const [mixedDigitalMethod, setMixedDigitalMethod] = useState('Mercado Pago / QR');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');

  const searchInputRef = useRef(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'Todos' || p.category === selectedCategory;
      const matchQuery =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, search, selectedCategory]);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = products.find(
        (p) => (p.code || '').trim().toLowerCase() === search.trim().toLowerCase()
      );
      if (exact) {
        e.preventDefault();
        handleProductClick(exact);
        setSearch('');
      }
    }
  };

  const handleProductClick = (product) => {
    if (product.isWeighed) {
      setScaleProduct(product);
      setScaleGrams('250');
    } else {
      addToCart(product, 1);
    }
  };

  const addToCart = (product, qty = 1, customSubtotal = null) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.id === product.id && !product.isWeighed
      );
      if (existingIndex >= 0) {
        const updated = [...prev];
        const nextQty = updated[existingIndex].qty + qty;
        updated[existingIndex] = {
          ...updated[existingIndex],
          qty: nextQty,
          subtotal: roundPrice(nextQty * product.price, roundStep, roundThreshold),
        };
        return updated;
      }
      const rawSub =
        customSubtotal !== null ? customSubtotal : qty * Number(product.price || 0);
      return [
        ...prev,
        {
          cartItemId: product.id + '-' + Date.now() + '-' + Math.random(),
          id: product.id,
          name: product.name,
          price: Number(product.price || 0),
          isWeighed: !!product.isWeighed,
          qty,
          subtotal: roundPrice(rawSub, roundStep, roundThreshold),
        },
      ];
    });
  };

  const handleConfirmScale = (e) => {
    e.preventDefault();
    if (!scaleProduct) return;
    const grams = parseFloat(scaleGrams) || 0;
    if (grams <= 0) return;
    const kg = grams / 1000;
    const rawSub = kg * Number(scaleProduct.price || 0);
    addToCart(scaleProduct, kg, rawSub);
    setScaleProduct(null);
  };

  const calculateSmartLineSubtotal = (product, qty, unitPrice) => {
    const cleanQty = Number(qty) || 0;
    const baseUnit = Number(unitPrice) || 0;

    // 1. Verificar si aplica Promoción / Oferta por cantidad (ej: 2 x $2500 o 3 x $5000)
    const promoQty = Number(product?.promoQty || 0);
    const promoPrice = Number(product?.promoPrice || 0);
    if (promoQty >= 2 && promoPrice > 0 && cleanQty >= promoQty) {
      const promoGroups = Math.floor(cleanQty / promoQty);
      const remainderUnits = cleanQty % promoQty;
      // Si el resto alcanza para mayorista, aplicar mayorista al resto; si no, precio unitario/oferta
      const wholesaleMin = Number(product?.wholesaleMinQty || 0);
      const wholesaleUnit = Number(product?.wholesalePrice || 0);
      const remainderUnitPrice =
        wholesaleMin >= 2 && wholesaleUnit > 0 && remainderUnits >= wholesaleMin
          ? wholesaleUnit
          : baseUnit;
      return roundPrice(
        promoGroups * promoPrice + remainderUnits * remainderUnitPrice,
        roundStep,
        roundThreshold
      );
    }

    // 2. Verificar si aplica Precio Mayorista / Pack por cantidad mínima
    const wholesaleMin = Number(product?.wholesaleMinQty || 0);
    const wholesaleUnit = Number(product?.wholesalePrice || 0);
    if (wholesaleMin >= 2 && wholesaleUnit > 0 && cleanQty >= wholesaleMin) {
      return roundPrice(cleanQty * wholesaleUnit, roundStep, roundThreshold);
    }

    return roundPrice(cleanQty * baseUnit, roundStep, roundThreshold);
  };

  const addToCartWithTier = (product, qty = 1) => {
    const unitPrice = Number(product.price || 0);
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.id === product.id && !product.isWeighed
      );
      if (existingIndex >= 0) {
        const updated = [...prev];
        const nextQty = updated[existingIndex].qty + qty;
        const nextSubtotal = calculateSmartLineSubtotal(product, nextQty, unitPrice);
        const appliedTier = getAppliedTierLabel(product, nextQty);
        updated[existingIndex] = {
          ...updated[existingIndex],
          qty: nextQty,
          subtotal: nextSubtotal,
          appliedTier,
        };
        return updated;
      }
      const sub = calculateSmartLineSubtotal(product, qty, unitPrice);
      const appliedTier = getAppliedTierLabel(product, qty);
      return [
        ...prev,
        {
          cartItemId: product.id + '-' + Date.now() + '-' + Math.random(),
          id: product.id,
          name: product.name,
          price: unitPrice,
          isWeighed: false,
          qty,
          subtotal: sub,
          appliedTier,
        },
      ];
    });
  };

  const getAppliedTierLabel = (product, qty) => {
    const cleanQty = Number(qty) || 0;
    const promoQty = Number(product?.promoQty || 0);
    const promoPrice = Number(product?.promoPrice || 0);
    if (promoQty >= 2 && promoPrice > 0 && cleanQty >= promoQty) {
      return product.promoLabel?.trim() || `Oferta ${promoQty}x${formatMoney(promoPrice)}`;
    }
    const wholesaleMin = Number(product?.wholesaleMinQty || 0);
    const wholesaleUnit = Number(product?.wholesalePrice || 0);
    if (wholesaleMin >= 2 && wholesaleUnit > 0 && cleanQty >= wholesaleMin) {
      return `Mayorista (${formatMoney(wholesaleUnit)} c/u)`;
    }
    return '';
  };

  const addCustomLine = (label, amount) => {
    setCart((prev) => [
      ...prev,
      {
        cartItemId: 'custom-' + Date.now() + '-' + Math.random(),
        id: null,
        name: label,
        price: amount,
        isWeighed: false,
        qty: 1,
        subtotal: amount,
      },
    ]);
  };

  const updateCartQty = (cartItemId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId !== cartItemId) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          const matchedProd = products.find((p) => p.id === item.id);
          if (matchedProd && !item.isWeighed) {
            return {
              ...item,
              qty: nextQty,
              subtotal: calculateSmartLineSubtotal(matchedProd, nextQty, item.price),
              appliedTier: getAppliedTierLabel(matchedProd, nextQty),
            };
          }
          return {
            ...item,
            qty: nextQty,
            subtotal: roundPrice(nextQty * item.price, roundStep, roundThreshold),
          };
        })
        .filter(Boolean)
    );
  };

  const removeCartItem = (cartItemId) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const cartTotal = useMemo(
    () => cart.reduce((acc, item) => acc + Number(item.subtotal || 0), 0),
    [cart]
  );

  const handleFinalizeSale = async () => {
    if (cart.length === 0) return;

    let payments = [];
    let customerName = '';

    if (checkoutMode === 'single') {
      payments = [{ method: paymentMethod, amount: cartTotal }];
    } else if (checkoutMode === 'mixed') {
      const cashPart = Math.min(cartTotal, Math.max(0, Number(mixedCash) || 0));
      const digitalPart = Math.max(0, cartTotal - cashPart);
      if (cashPart > 0) payments.push({ method: 'Efectivo', amount: cashPart });
      if (digitalPart > 0)
        payments.push({ method: mixedDigitalMethod, amount: digitalPart });
    } else if (checkoutMode === 'fiado') {
      const cust = customers.find((c) => c.id === selectedCustomerId);
      if (!cust) {
        showToast('Seleccioná un cliente de la libreta', 'error');
        return;
      }
      customerName = cust.name;
      payments = [{ method: 'Fiado', amount: cartTotal }];
    }

    const saleRecord = {
      timestamp: Date.now(),
      items: cart,
      total: cartTotal,
      payments,
      customerId: checkoutMode === 'fiado' ? selectedCustomerId : null,
      customerName,
      cashierName: activeCashier ? activeCashier.name : 'Mostrador',
    };

    try {
      if (db && user) {
        const storeRef = getStoreDocRef();
        const docRef = await addDoc(collection(storeRef, 'sales'), saleRecord);
        saleRecord.id = docRef.id;

        const batch = writeBatch(db);
        cart.forEach((item) => {
          if (item.id) {
            const prodRef = doc(storeRef, 'products', item.id);
            batch.update(prodRef, { stock: increment(-Number(item.qty || 0)) });
          }
        });

        if (checkoutMode === 'fiado' && selectedCustomerId) {
          const custRef = doc(storeRef, 'customers', selectedCustomerId);
          batch.update(custRef, { debt: increment(cartTotal) });
        }

        await batch.commit();
      } else {
        saleRecord.id = 'local-' + Date.now();
      }

      setCart([]);
      setCheckoutMode(null);
      setCashReceived('');
      setMixedCash('');
      setPrintableTicketSale(saleRecord);
      showToast(`Venta registrada por ${formatMoney(cartTotal)}`);
    } catch (err) {
      console.error('Error al cobrar:', err);
      showToast('Error al guardar la venta', 'error');
    }
  };

  const buildWhatsAppTicketText = (sale) => {
    const lines = [
      `*${storeName}*`,
      `Fecha: ${formatDateTime(sale.timestamp)}`,
      `Atendido por: ${sale.cashierName || 'Mostrador'}`,
      sale.customerName ? `Cliente: ${sale.customerName}` : '',
      '------------------------',
      ...(sale.items || []).map((i) => {
        const qtyLabel = i.isWeighed ? `${(i.qty * 1000).toFixed(0)}g` : `${i.qty}x`;
        return `${qtyLabel} ${i.name}: ${formatMoney(i.subtotal)}`;
      }),
      '------------------------',
      `*TOTAL: ${formatMoney(sale.total)}*`,
      `Pago: ${(sale.payments || []).map((p) => `${p.method} (${formatMoney(p.amount)})`).join(' + ')}`,
      '¡Gracias por su compra!',
    ].filter(Boolean);
    return encodeURIComponent(lines.join('\n'));
  };

  return (
    <div className="p-4 md:p-6 max-w-none w-full grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Buscar producto o pasar código de barras..."
              className="w-full pl-11 pr-9 py-3 rounded-2xl bg-white border border-slate-200 shadow-sm text-sm focus:outline-none focus:border-emerald-500"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowVoiceModal(true)}
            className="px-4 py-3 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm flex items-center gap-2 shadow-sm shrink-0"
          >
            <Mic className="w-4 h-4" />
            <span>Dictar Pedido</span>
          </button>

          <button
            onClick={() => setShowScannerModal(true)}
            className="px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm shrink-0"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Escanear</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            onClick={() => addCustomLine('Seña Envase Retornable', 2000)}
            className="py-2.5 px-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Seña ($ 2.000)
          </button>
          <button
            onClick={() => addCustomLine('Devolución Envase', -2000)}
            className="py-2.5 px-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" /> Dev. Envase
          </button>
          <button
            onClick={() => {
              setLooseSaleAmount('');
              setLooseSaleModal(true);
            }}
            className="py-2.5 px-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Venta Suelta
          </button>
          <button
            onClick={() => setShowTicketsModal(true)}
            className="py-2.5 px-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <FileText className="w-4 h-4" /> Tickets Hoy ({todaySales.length})
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {['Todos', ...CATEGORIAS].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredProducts.map((p) => {
            const lowStock = Number(p.stock) <= Number(p.minStock || 0);
            const hasWholesale =
              !p.isWeighed &&
              Number(p.wholesaleMinQty || 0) >= 2 &&
              Number(p.wholesalePrice || 0) > 0;
            const hasPromo =
              !p.isWeighed &&
              Number(p.promoQty || 0) >= 2 &&
              Number(p.promoPrice || 0) > 0;

            return (
              <div
                key={p.id}
                onClick={() =>
                  p.isWeighed ? handleProductClick(p) : addToCartWithTier(p, 1)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    p.isWeighed ? handleProductClick(p) : addToCartWithTier(p, 1);
                  }
                }}
                className="bg-white hover:border-emerald-500 border border-slate-200 rounded-2xl p-3.5 text-left transition shadow-sm flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
                      {p.category}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                        lowStock
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.isWeighed ? `${Number(p.stock).toFixed(1)}kg` : `${p.stock}u`}
                    </span>
                  </div>

                  {(hasPromo || hasWholesale) && (
                    <div className="flex flex-wrap gap-1 mb-1.5">
                      {hasPromo && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-extrabold flex items-center gap-0.5">
                          <Tag className="w-2.5 h-2.5" />
                          {p.promoLabel?.trim() ||
                            `${p.promoQty}x ${formatMoney(p.promoPrice)}`}
                        </span>
                      )}
                      {hasWholesale && (
                        <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-extrabold flex items-center gap-0.5">
                          <Layers className="w-2.5 h-2.5" />
                          Pack x{p.wholesaleMinQty}: {formatMoney(p.wholesalePrice)} c/u
                        </span>
                      )}
                    </div>
                  )}

                  <div className="font-bold text-slate-900 text-sm line-clamp-2 leading-snug mb-2">
                    {p.name}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-lg font-extrabold text-emerald-700">
                        {formatMoney(p.price)}
                      </span>
                      {p.isWeighed && (
                        <span className="text-[11px] text-slate-400 ml-0.5">/kg</span>
                      )}
                    </div>
                    <div className="w-8 h-8 shrink-0 rounded-xl bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-700 flex items-center justify-center transition">
                      {p.isWeighed ? (
                        <Scale className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </div>
                  </div>

                  {(hasPromo || hasWholesale) && (
                    <div className="flex gap-1 pt-0.5">
                      {hasPromo && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCartWithTier(p, Number(p.promoQty));
                            showToast(
                              `Oferta agregada: ${p.promoQty}x ${p.name}`
                            );
                          }}
                          className="flex-1 py-1 px-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold text-center truncate"
                        >
                          +{p.promoQty} Oferta ({formatMoney(p.promoPrice)})
                        </button>
                      )}
                      {hasWholesale && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCartWithTier(p, Number(p.wholesaleMinQty));
                            showToast(
                              `Pack x${p.wholesaleMinQty} agregado: ${p.name}`
                            );
                          }}
                          className="flex-1 py-1 px-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-extrabold text-center truncate"
                        >
                          +Pack x{p.wholesaleMinQty} (
                          {formatMoney(
                            Number(p.wholesaleMinQty) * Number(p.wholesalePrice)
                          )}
                          )
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm sticky top-5 flex flex-col max-h-[calc(100vh-2.5rem)]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-600" />
              <h2 className="font-extrabold text-base text-slate-900">Cuenta Actual</h2>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-xs font-bold text-rose-600 hover:underline"
              >
                Vaciar
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-14 text-center text-slate-400">
              <ShoppingCart className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-bold text-sm text-slate-500">
                Tocá productos para sumar a la cuenta
              </p>
              <p className="text-xs mt-1">
                Redondeo automático a ${roundStep} (corte en ${roundThreshold})
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {cart.map((item) => (
                <div
                  key={item.cartItemId}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-slate-900 truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.isWeighed
                        ? `${(item.qty * 1000).toFixed(0)} gr × ${formatMoney(item.price)}/kg`
                        : `${item.qty} u × ${formatMoney(item.price)}`}
                    </div>
                    {item.appliedTier && (
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                        {item.appliedTier}
                      </span>
                    )}
                  </div>

                  {!item.isWeighed && item.id && (
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
                      <button
                        onClick={() => updateCartQty(item.cartItemId, -1)}
                        className="p-1 text-slate-600 hover:text-rose-600"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-extrabold px-1.5">{item.qty}</span>
                      <button
                        onClick={() => updateCartQty(item.cartItemId, 1)}
                        className="p-1 text-slate-600 hover:text-emerald-600"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="font-extrabold text-sm text-slate-900 text-right shrink-0">
                    {formatMoney(item.subtotal)}
                  </div>

                  <button
                    onClick={() => removeCartItem(item.cartItemId)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Total a Cobrar
              </span>
              <span className="text-3xl font-black text-slate-900">
                {formatMoney(cartTotal)}
              </span>
            </div>

            <button
              disabled={cart.length === 0}
              onClick={() => {
                setPaymentMethod('Efectivo');
                setCashReceived('');
                setCheckoutMode('single');
              }}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition"
            >
              <Check className="w-5 h-5" /> COBRAR (1 MEDIO)
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                disabled={cart.length === 0}
                onClick={() => {
                  setMixedCash('');
                  setCheckoutMode('mixed');
                }}
                className="py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" /> Pago Mixto (2)
              </button>
              <button
                disabled={cart.length === 0}
                onClick={() => {
                  setSelectedCustomerId(customers[0]?.id || '');
                  setCheckoutMode('fiado');
                }}
                className="py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-900 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" /> Anotar Fiado
              </button>
            </div>
          </div>
        </div>
      </div>

      {looseSaleModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = parseFloat(looseSaleAmount || '0');
              if (num > 0) {
                addCustomLine('Venta Suelta / Varios', roundPrice(num, roundStep, roundThreshold));
                setLooseSaleModal(false);
                setLooseSaleAmount('');
              }
            }}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Venta Suelta</h3>
              <button
                type="button"
                onClick={() => setLooseSaleModal(false)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Monto de venta suelta ($):
              </label>
              <input
                type="number"
                autoFocus
                required
                value={looseSaleAmount}
                onChange={(e) => setLooseSaleAmount(e.target.value)}
                placeholder="0"
                className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center text-2xl font-black"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-extrabold text-sm"
            >
              Sumar a la Cuenta
            </button>
          </form>
        </div>
      )}

      {scaleProduct && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-base">{scaleProduct.name}</h3>
              </div>
              <button
                onClick={() => setScaleProduct(null)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Precio por Kilo: <strong>{formatMoney(scaleProduct.price)}</strong>
            </p>

            <div className="grid grid-cols-4 gap-2 mb-4">
              {[100, 250, 500, 1000].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setScaleGrams(String(g))}
                  className={`py-2 rounded-xl text-xs font-extrabold border ${
                    scaleGrams === String(g)
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {g === 1000 ? '1 Kg' : `${g}g`}
                </button>
              ))}
            </div>

            <form onSubmit={handleConfirmScale} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Peso en gramos (g):
                </label>
                <input
                  type="number"
                  autoFocus
                  value={scaleGrams}
                  onChange={(e) => setScaleGrams(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center text-2xl font-black"
                />
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50 text-center">
                <div className="text-xs text-emerald-700 font-bold">Subtotal redondeado</div>
                <div className="text-2xl font-black text-emerald-800">
                  {formatMoney(
                    roundPrice(
                      ((parseFloat(scaleGrams) || 0) / 1000) * scaleProduct.price,
                      roundStep,
                      roundThreshold
                    )
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-extrabold text-sm"
              >
                Agregar a la Cuenta
              </button>
            </form>
          </div>
        </div>
      )}

      {checkoutMode && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">
                {checkoutMode === 'single' && 'Confirmar Cobro'}
                {checkoutMode === 'mixed' && 'Pago Mixto (2 Medios)'}
                {checkoutMode === 'fiado' && 'Anotar en Libreta de Fiados'}
              </h3>
              <button
                onClick={() => setCheckoutMode(null)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-400">Total</span>
              <span className="text-2xl font-black text-emerald-400">
                {formatMoney(cartTotal)}
              </span>
            </div>

            {checkoutMode === 'single' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Efectivo', icon: DollarSign },
                    { id: 'Mercado Pago / QR', icon: Smartphone },
                    { id: 'Transferencia', icon: ArrowUpRight },
                    { id: 'Débito / Crédito', icon: CreditCard },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`p-3 rounded-2xl border text-left font-bold text-xs flex items-center gap-2 ${
                          paymentMethod === m.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{m.id}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'Efectivo' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-600">
                      Paga con ($):
                    </label>
                    <input
                      type="number"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      placeholder={String(cartTotal)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-lg"
                    />
                    {Number(cashReceived) > cartTotal && (
                      <div className="flex justify-between text-sm font-extrabold text-emerald-700 pt-1">
                        <span>Vuelto al cliente:</span>
                        <span>{formatMoney(Number(cashReceived) - cartTotal)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {checkoutMode === 'mixed' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Monto en Efectivo ($):
                  </label>
                  <input
                    type="number"
                    value={mixedCash}
                    onChange={(e) => setMixedCash(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-lg"
                  />
                </div>
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-sky-800">
                    Resto en {mixedDigitalMethod}:
                  </span>
                  <span className="text-lg font-black text-sky-900">
                    {formatMoney(Math.max(0, cartTotal - (Number(mixedCash) || 0)))}
                  </span>
                </div>
                <select
                  value={mixedDigitalMethod}
                  onChange={(e) => setMixedDigitalMethod(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                >
                  <option>Mercado Pago / QR</option>
                  <option>Transferencia</option>
                  <option>Débito / Crédito</option>
                </select>
              </div>
            )}

            {checkoutMode === 'fiado' && (
              <div className="space-y-3">
                {customers.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
                    Todavía no tenés clientes cargados. Agregalos desde la pestaña{' '}
                    <strong>Clientes y Fiados</strong>.
                  </p>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Seleccionar Cliente:
                    </label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm font-bold"
                    >
                      <option value="">-- Elegir cliente --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Saldo actual: {formatMoney(c.debt || 0)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={handleFinalizeSale}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm"
            >
              Confirmar Operación
            </button>
          </div>
        </div>
      )}

      {showVoiceModal && (
        <VoiceOrderModal
          products={products}
          customers={customers}
          onApplyOrder={(matchedItems, detectedCustomerId) => {
            matchedItems.forEach(({ product, qty }) => {
              if (product.isWeighed) {
                addToCart(product, qty, qty * product.price);
              } else {
                addToCart(product, qty);
              }
            });
            if (detectedCustomerId) {
              setSelectedCustomerId(detectedCustomerId);
            }
            setShowVoiceModal(false);
            showToast(`${matchedItems.length} producto(s) agregados al carrito`);
          }}
          onClose={() => setShowVoiceModal(false)}
        />
      )}

      {showScannerModal && (
        <BarcodeScannerModal
          onRawDetected={(code) => {
            const found = products.find(
              (p) => (p.code || '').trim().toLowerCase() === code.trim().toLowerCase()
            );
            if (found) {
              handleProductClick(found);
              showToast(`Agregado: ${found.name}`);
            } else {
              setSearch(code);
              showToast(`Código ${code} no registrado en catálogo`, 'error');
            }
            setShowScannerModal(false);
          }}
          onManualCode={(code) => {
            const found = products.find(
              (p) => (p.code || '').trim().toLowerCase() === code.trim().toLowerCase()
            );
            if (found) {
              handleProductClick(found);
              showToast(`Agregado: ${found.name}`);
            } else {
              setSearch(code);
              showToast(`Código ${code} no registrado`, 'error');
            }
            setShowScannerModal(false);
          }}
          onClose={() => setShowScannerModal(false)}
        />
      )}

      {showTicketsModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-lg">
                Ventas de Hoy ({todaySales.length})
              </h3>
              <button
                onClick={() => setShowTicketsModal(false)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5">
              {todaySales.length === 0 ? (
                <p className="text-center text-slate-400 py-10 text-sm">
                  Aún no hay ventas registradas hoy.
                </p>
              ) : (
                todaySales.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">
                        {formatMoney(s.total)}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          - {formatDateTime(s.timestamp)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Cajero: <strong>{s.cashierName || 'Mostrador'}</strong> •{' '}
                        {(s.payments || []).map((p) => p.method).join(' + ')}
                        {s.customerName ? ` (${s.customerName})` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setShowTicketsModal(false);
                        setPrintableTicketSale(s);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" /> Ticket
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {printableTicketSale && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
                Comprobante Listo
              </span>
              <button
                onClick={() => setPrintableTicketSale(null)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              id="printable-ticket-area"
              className="p-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 font-mono text-xs space-y-2 text-slate-800"
            >
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <div className="font-black text-sm uppercase">{storeName}</div>
                <div>{formatDateTime(printableTicketSale.timestamp)}</div>
                <div className="font-bold mt-0.5">
                  Atendido por: {printableTicketSale.cashierName || 'Mostrador'}
                </div>
                {printableTicketSale.customerName && (
                  <div>Cliente: {printableTicketSale.customerName}</div>
                )}
              </div>

              <div className="space-y-1 border-b border-dashed border-slate-300 pb-2">
                {(printableTicketSale.items || []).map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">
                      {it.isWeighed ? `${(it.qty * 1000).toFixed(0)}g` : `${it.qty}x`}{' '}
                      {it.name}
                    </span>
                    <span className="font-bold shrink-0">
                      {formatMoney(it.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between font-black text-sm pt-1">
                <span>TOTAL</span>
                <span>{formatMoney(printableTicketSale.total)}</span>
              </div>
              <div className="text-[11px] text-slate-600">
                Forma de pago:{' '}
                {(printableTicketSale.payments || [])
                  .map((p) => `${p.method} (${formatMoney(p.amount)})`)
                  .join(' + ')}
              </div>
              <div className="text-center text-[10px] pt-2 text-slate-500">
                ¡Muchas gracias por su compra!
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => window.print()}
                className="py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Imprimir Ticket
              </button>
              <a
                href={`https://wa.me/?text=${buildWhatsAppTicketText(printableTicketSale)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MÓDULO 2: PRODUCTOS Y STOCK + ESCÁNER ALTA + IMPORTADOR IA + ETIQUETAS
// ============================================================================
function ProductsModule({
  products,
  setProducts,
  isAdminUnlocked,
  roundStep,
  roundThreshold,
  defaultMarkup = 35,
  markupMode = 'general',
  categoryMarkups = {},
  storeName,
  db,
  user,
  firestorePermissionDenied,
  getStoreDocRef,
  showToast,
  onRequestAdmin,
}) {
  const [search, setSearch] = useState('');
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkPercent, setBulkPercent] = useState('10');
  const [bulkCategory, setBulkCategory] = useState('Todos');
  const [showInvoiceImporter, setShowInvoiceImporter] = useState(false);
  const [showProductFormScanner, setShowProductFormScanner] = useState(false);
  const [printLabelProduct, setPrintLabelProduct] = useState(null);

  const [formState, setFormState] = useState({
    name: '',
    category: 'Almacén',
    code: '',
    cost: '',
    price: '',
    wholesaleMinQty: '',
    wholesalePrice: '',
    promoLabel: '',
    promoQty: '',
    promoPrice: '',
    stock: '',
    minStock: '5',
    isWeighed: false,
    expiryDate: '',
  });

  const getMarkupForCategory = (cat) => {
    if (markupMode === 'category' && categoryMarkups && categoryMarkups[cat] !== undefined) {
      return Number(categoryMarkups[cat]) || 0;
    }
    return Number(defaultMarkup) || 35;
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [products, search]);

  const openNewProductModal = () => {
    setEditingProduct(null);
    setFormState({
      name: '',
      category: 'Almacén',
      code: '',
      cost: '',
      price: '',
      wholesaleMinQty: '',
      wholesalePrice: '',
      promoLabel: '',
      promoQty: '',
      promoPrice: '',
      stock: '',
      minStock: '5',
      isWeighed: false,
      expiryDate: '',
    });
    setShowFormModal(true);
  };

  const openEditProductModal = (prod) => {
    setEditingProduct(prod);
    setFormState({
      name: prod.name || '',
      category: prod.category || 'Almacén',
      code: prod.code || '',
      cost: String(prod.cost ?? ''),
      price: String(prod.price ?? ''),
      wholesaleMinQty: prod.wholesaleMinQty ? String(prod.wholesaleMinQty) : '',
      wholesalePrice: prod.wholesalePrice ? String(prod.wholesalePrice) : '',
      promoLabel: prod.promoLabel || '',
      promoQty: prod.promoQty ? String(prod.promoQty) : '',
      promoPrice: prod.promoPrice ? String(prod.promoPrice) : '',
      stock: String(prod.stock ?? ''),
      minStock: String(prod.minStock ?? '5'),
      isWeighed: !!prod.isWeighed,
      expiryDate: prod.expiryDate || '',
    });
    setShowFormModal(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!formState.name.trim()) return;

    const payload = {
      name: formState.name.trim(),
      category: formState.category,
      code: formState.code.trim(),
      cost: parseFloat(formState.cost) || 0,
      price: parseFloat(formState.price) || 0,
      wholesaleMinQty: parseInt(formState.wholesaleMinQty, 10) || 0,
      wholesalePrice: parseFloat(formState.wholesalePrice) || 0,
      promoLabel: formState.promoLabel.trim(),
      promoQty: parseInt(formState.promoQty, 10) || 0,
      promoPrice: parseFloat(formState.promoPrice) || 0,
      stock: parseFloat(formState.stock) || 0,
      minStock: parseFloat(formState.minStock) || 0,
      isWeighed: !!formState.isWeighed,
      expiryDate: formState.expiryDate || '',
    };

    if (!db || !user || firestorePermissionDenied) {
      if (editingProduct) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProduct.id ? { ...p, ...payload } : p))
        );
      } else {
        setProducts((prev) =>
          [
            ...prev,
            {
              id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
              ...payload,
            },
          ].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        );
      }
      setShowFormModal(false);
      showToast(
        editingProduct
          ? 'Producto actualizado (modo local)'
          : 'Producto creado (modo local)'
      );
      return;
    }

    try {
      const storeRef = getStoreDocRef();
      if (editingProduct) {
        await updateDoc(doc(storeRef, 'products', editingProduct.id), payload);
      } else {
        await addDoc(collection(storeRef, 'products'), payload);
      }
      setShowFormModal(false);
      showToast(editingProduct ? 'Producto actualizado' : 'Producto creado');
    } catch (err) {
      console.error(err);
      showToast(
        `Error al guardar producto: ${err?.message || 'revisá conexión'}`,
        'error'
      );
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!id) return;
    if (!db || !user || firestorePermissionDenied) {
      setProducts((prev) => prev.filter((p) => p.id !== id));
      showToast('Producto eliminado (modo local)');
      return;
    }
    try {
      const storeRef = getStoreDocRef();
      await setDoc(
        doc(storeRef, 'meta', 'settings'),
        { seeded: true },
        { merge: true }
      );
      await deleteDoc(doc(storeRef, 'products', String(id)));
      setProducts((prev) => prev.filter((p) => p.id !== id));
      showToast('Producto eliminado');
    } catch (err) {
      console.error('Error al eliminar producto:', err);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      showToast(`Producto quitado localmente (${err?.message || 'revisá permisos'})`, 'error');
    }
  };

  const handleClearAllProducts = async () => {
    if (products.length === 0) return;
    if (!db || !user || firestorePermissionDenied) {
      setProducts([]);
      showToast('Catálogo vaciado (modo local)');
      return;
    }
    try {
      const storeRef = getStoreDocRef();
      const batch = writeBatch(db);
      products.forEach((p) => {
        if (p.id) {
          batch.delete(doc(storeRef, 'products', String(p.id)));
        }
      });
      batch.set(
        doc(storeRef, 'meta', 'settings'),
        { seeded: true },
        { merge: true }
      );
      await batch.commit();
      setProducts([]);
      showToast('Todos los productos fueron eliminados');
    } catch (err) {
      console.error('Error al vaciar productos:', err);
      showToast(`No se pudo vaciar: ${err?.message || 'revisá permisos'}`, 'error');
    }
  };

  const handleBulkPriceIncrease = async (e) => {
    e.preventDefault();
    const pct = parseFloat(bulkPercent) || 0;
    if (pct === 0 || !db || !user) return;
    const factor = 1 + pct / 100;
    const storeRef = getStoreDocRef();
    const batch = writeBatch(db);
    let count = 0;

    products.forEach((p) => {
      if (bulkCategory === 'Todos' || p.category === bulkCategory) {
        const newCost = Math.round((Number(p.cost) || 0) * factor);
        const newPrice = roundPrice((Number(p.price) || 0) * factor, roundStep, roundThreshold);
        batch.update(doc(storeRef, 'products', p.id), {
          cost: newCost,
          price: newPrice,
        });
        count++;
      }
    });

    await batch.commit();
    setShowBulkModal(false);
    showToast(`Precios actualizados en ${count} productos`);
  };

  const handleBatchImport = async (importedItems) => {
    const validItems = (importedItems || []).filter((r) => (r.name || '').trim());
    if (validItems.length === 0) {
      showToast('Agregá al menos un producto con nombre antes de confirmar', 'error');
      return;
    }

    if (!db || !user || firestorePermissionDenied) {
      setProducts((prev) => {
        const updated = [...prev];
        validItems.forEach((item) => {
          const idx = updated.findIndex(
            (p) => (p.name || '').trim().toLowerCase() === item.name.trim().toLowerCase()
          );
          if (idx >= 0) {
            updated[idx] = {
              ...updated[idx],
              cost: Number(item.cost) || 0,
              price: Number(item.price) || 0,
              stock: (Number(updated[idx].stock) || 0) + (Number(item.qty) || 0),
            };
          } else {
            updated.push({
              id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
              name: item.name.trim(),
              category: item.category || 'Almacén',
              code: '',
              cost: Number(item.cost) || 0,
              price: Number(item.price) || 0,
              stock: Number(item.qty) || 0,
              minStock: 5,
              isWeighed: false,
              expiryDate: '',
            });
          }
        });
        return updated.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      });
      setShowInvoiceImporter(false);
      showToast(`${validItems.length} producto(s) cargados (modo local)`);
      return;
    }

    try {
      const storeRef = getStoreDocRef();
      const batch = writeBatch(db);

      validItems.forEach((item) => {
        const cleanName = item.name.trim();
        const itemQty = Number(item.qty) || 0;
        const itemCost = Number(item.cost) || 0;
        const itemPrice = Number(item.price) || 0;

        const existing = products.find(
          (p) => (p.name || '').trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (existing) {
          batch.update(doc(storeRef, 'products', existing.id), {
            cost: itemCost,
            price: itemPrice,
            stock: increment(itemQty),
          });
        } else {
          const newRef = doc(collection(storeRef, 'products'));
          batch.set(newRef, {
            name: cleanName,
            category: item.category || 'Almacén',
            code: '',
            cost: itemCost,
            price: itemPrice,
            stock: itemQty,
            minStock: 5,
            isWeighed: false,
            expiryDate: '',
          });
        }
      });

      await batch.commit();
      setShowInvoiceImporter(false);
      showToast(`${validItems.length} producto(s) ingresados al stock`);
    } catch (err) {
      console.error('Error al importar boleta:', err);
      showToast(
        `No se pudo guardar en la nube: ${err?.message || 'revisá conexión o permisos'}`,
        'error'
      );
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-none w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-900">Productos y Stock</h2>
          <p className="text-xs text-slate-500">
            {products.length} artículos en catálogo
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {products.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllProducts}
              className="px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" /> Borrar Todo
            </button>
          )}

          <button
            onClick={() => setShowInvoiceImporter(true)}
            className="px-4 py-2.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Sparkles className="w-4 h-4" /> Importar Boleta IA
          </button>

          <button
            onClick={() =>
              isAdminUnlocked ? setShowBulkModal(true) : onRequestAdmin()
            }
            className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <TrendingUp className="w-4 h-4" /> Aumento %
          </button>

          <button
            onClick={openNewProductModal}
            className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Nuevo Producto
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar por nombre, categoría o código de barras..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-slate-200 text-sm"
        />
      </div>

      {/* Vista en tarjetas para celular (sin scroll horizontal) */}
      <div className="md:hidden space-y-3">
        {filteredProducts.map((p) => {
          const cost = Number(p.cost || 0);
          const price = Number(p.price || 0);
          const margin = cost > 0 ? Math.round(((price - cost) / cost) * 100) : 100;
          const isLow = Number(p.stock) <= Number(p.minStock || 0);
          const hasWholesale =
            Number(p.wholesaleMinQty || 0) >= 2 && Number(p.wholesalePrice || 0) > 0;
          const hasPromo =
            Number(p.promoQty || 0) >= 2 && Number(p.promoPrice || 0) > 0;

          return (
            <div
              key={p.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-extrabold uppercase mb-1">
                    {String(p.category || 'Almacén')}
                  </span>
                  <div className="font-extrabold text-slate-900 text-sm leading-snug">
                    {String(p.name || '')}
                  </div>
                  {p.code && (
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {String(p.code)}
                    </div>
                  )}
                  {(hasWholesale || hasPromo) && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {hasWholesale && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-extrabold">
                          Mayorista x{p.wholesaleMinQty}: {formatMoney(p.wholesalePrice)} c/u
                        </span>
                      )}
                      {hasPromo && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold">
                          {p.promoLabel || `Oferta ${p.promoQty}x ${formatMoney(p.promoPrice)}`}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                    isLow
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {p.isWeighed
                    ? `${Number(p.stock || 0).toFixed(2)} kg`
                    : `${Number(p.stock || 0)} u`}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div>
                  <span className="text-lg font-black text-emerald-700">
                    {formatMoney(price)}
                  </span>
                  {p.isWeighed && (
                    <span className="text-xs text-slate-400 ml-0.5">/kg</span>
                  )}
                  {isAdminUnlocked && (
                    <div className="text-[11px] text-slate-500">
                      Costo: {formatMoney(cost)} (+{margin}%)
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditProductModal(p)}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintLabelProduct(p)}
                    className="p-2.5 rounded-xl bg-slate-100 text-slate-700"
                    title="Imprimir Etiqueta"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    className="p-2.5 rounded-xl bg-rose-50 text-rose-600"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Vista en tabla para PC / Tablet */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Producto</th>
                <th className="py-3.5 px-4">Categoría</th>
                {isAdminUnlocked && <th className="py-3.5 px-4">Costo</th>}
                <th className="py-3.5 px-4">Precio Venta</th>
                {isAdminUnlocked && <th className="py-3.5 px-4">Margen</th>}
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProducts.map((p) => {
                const cost = Number(p.cost || 0);
                const price = Number(p.price || 0);
                const margin =
                  cost > 0 ? Math.round(((price - cost) / cost) * 100) : 100;
                const isLow = Number(p.stock) <= Number(p.minStock || 0);
                const hasWholesale =
                  Number(p.wholesaleMinQty || 0) >= 2 &&
                  Number(p.wholesalePrice || 0) > 0;
                const hasPromo =
                  Number(p.promoQty || 0) >= 2 && Number(p.promoPrice || 0) > 0;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{String(p.name || '')}</div>
                      {p.code && (
                        <div className="text-[11px] font-mono text-slate-400">
                          {String(p.code)}
                        </div>
                      )}
                      {(hasWholesale || hasPromo) && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {hasWholesale && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-extrabold">
                              Pack x{p.wholesaleMinQty}: {formatMoney(p.wholesalePrice)} c/u
                            </span>
                          )}
                          {hasPromo && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold">
                              {p.promoLabel ||
                                `Oferta ${p.promoQty}x ${formatMoney(p.promoPrice)}`}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                        {String(p.category || 'Almacén')}
                      </span>
                    </td>
                    {isAdminUnlocked && (
                      <td className="py-3 px-4 font-semibold text-slate-600">
                        {formatMoney(cost)}
                      </td>
                    )}
                    <td className="py-3 px-4 font-extrabold text-emerald-700">
                      {formatMoney(price)}
                      {p.isWeighed && (
                        <span className="text-[11px] font-normal text-slate-400">
                          /kg
                        </span>
                      )}
                    </td>
                    {isAdminUnlocked && (
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-xs">
                          +{margin}%
                        </span>
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                          isLow
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.isWeighed ? `${Number(p.stock || 0).toFixed(2)} kg` : `${Number(p.stock || 0)} u`}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setPrintLabelProduct(p)}
                          className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Imprimir Etiqueta Góndola"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditProductModal(p)}
                          className="p-2 rounded-xl text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                          title="Editar"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
                          className="p-2 rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showFormModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-lg">
                {editingProduct ? 'Editar Producto' : 'Nuevo Producto'}
              </h3>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Nombre del Producto *
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState({ ...formState, name: e.target.value })
                  }
                  placeholder="Ej: Yerba Mate Taragüi 1kg"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Categoría
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const factor = 1 + getMarkupForCategory(nextCat) / 100;
                      const suggestedPrice =
                        !editingProduct && Number(formState.cost) > 0
                          ? String(
                              roundPrice(
                                Number(formState.cost) * factor,
                                roundStep,
                                roundThreshold
                              )
                            )
                          : formState.price;
                      setFormState({
                        ...formState,
                        category: nextCat,
                        price: suggestedPrice,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>
                        {c} ({getMarkupForCategory(c)}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Precio Venta Unitario ($) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.price}
                    onChange={(e) =>
                      setFormState({ ...formState, price: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-400 text-sm font-extrabold text-emerald-700"
                  />
                </div>
              </div>

              {/* Bloque opcional: Precio Mayorista / Por Pack */}
              {!formState.isWeighed && (
                <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-sky-600" />
                      Precio Mayorista / Por Pack (Opcional)
                    </span>
                    {Number(formState.wholesaleMinQty) >= 2 &&
                      Number(formState.wholesalePrice) > 0 && (
                        <span className="text-[11px] font-extrabold text-sky-700">
                          Pack ={' '}
                          {formatMoney(
                            Number(formState.wholesaleMinQty) *
                              Number(formState.wholesalePrice)
                          )}
                        </span>
                      )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Desde cuántas unid. (Pack):
                      </label>
                      <input
                        type="number"
                        min="2"
                        value={formState.wholesaleMinQty}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            wholesaleMinQty: e.target.value,
                          })
                        }
                        placeholder="Ej: 6 o 12"
                        className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Precio c/u en pack ($):
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={formState.wholesalePrice}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            wholesalePrice: e.target.value,
                          })
                        }
                        placeholder="Ej: 2800"
                        className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs font-extrabold text-sky-800"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bloque opcional: Promoción / Oferta */}
              {!formState.isWeighed && (
                <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-rose-900 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-rose-600" />
                      Promoción / Oferta Especial (Opcional)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Cant. Promo:
                      </label>
                      <input
                        type="number"
                        min="2"
                        value={formState.promoQty}
                        onChange={(e) =>
                          setFormState({ ...formState, promoQty: e.target.value })
                        }
                        placeholder="Ej: 2 o 3"
                        className="w-full px-2.5 py-2 rounded-xl border border-rose-300 bg-white text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Total Promo ($):
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={formState.promoPrice}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            promoPrice: e.target.value,
                          })
                        }
                        placeholder="Ej: 3000"
                        className="w-full px-2.5 py-2 rounded-xl border border-rose-300 bg-white text-xs font-extrabold text-rose-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Etiqueta:
                      </label>
                      <input
                        type="text"
                        value={formState.promoLabel}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            promoLabel: e.target.value,
                          })
                        }
                        placeholder="Ej: 2x1 / Oferta"
                        className="w-full px-2.5 py-2 rounded-xl border border-rose-300 bg-white text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Costo ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formState.cost}
                    onChange={(e) => {
                      const newCost = e.target.value;
                      const factor = 1 + getMarkupForCategory(formState.category) / 100;
                      const suggestedPrice =
                        !editingProduct && Number(newCost) > 0
                          ? String(
                              roundPrice(
                                Number(newCost) * factor,
                                roundStep,
                                roundThreshold
                              )
                            )
                          : formState.price;
                      setFormState({
                        ...formState,
                        cost: newCost,
                        price: suggestedPrice,
                      });
                    }}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Precio Venta ($) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.price}
                    onChange={(e) =>
                      setFormState({ ...formState, price: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-400 text-sm font-extrabold text-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Stock Actual
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formState.stock}
                    onChange={(e) =>
                      setFormState({ ...formState, stock: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Stock Mínimo (Alerta)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formState.minStock}
                    onChange={(e) =>
                      setFormState({ ...formState, minStock: e.target.value })
                    }
                    placeholder="5"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isWeighed}
                  onChange={(e) =>
                    setFormState({ ...formState, isWeighed: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
                <span className="text-xs font-bold text-slate-700">
                  Se vende por peso / balanza (Kg / gramos)
                </span>
              </label>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm"
              >
                Guardar Producto
              </button>
            </form>
          </div>
        </div>
      )}

      {showProductFormScanner && (
        <BarcodeScannerModal
          onRawDetected={(code) => {
            setFormState((prev) => ({ ...prev, code }));
            setShowProductFormScanner(false);
            showToast(`Código capturado: ${code}`);
          }}
          onManualCode={(code) => {
            setFormState((prev) => ({ ...prev, code }));
            setShowProductFormScanner(false);
            showToast(`Código capturado: ${code}`);
          }}
          onClose={() => setShowProductFormScanner(false)}
        />
      )}

      {showBulkModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Aumento Masivo %</h3>
              <button
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBulkPriceIncrease} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Rubro / Categoría:
                </label>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                >
                  <option value="Todos">Todos los productos</option>
                  {CATEGORIAS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Porcentaje de aumento (%):
                </label>
                <input
                  type="number"
                  step="any"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-lg font-extrabold"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-amber-500 text-slate-950 font-extrabold text-sm"
              >
                Aplicar Aumento y Redondear
              </button>
            </form>
          </div>
        </div>
      )}

      {showInvoiceImporter && (
        <InvoiceImporterModal
          roundStep={roundStep}
          roundThreshold={roundThreshold}
          defaultMarkup={defaultMarkup}
          markupMode={markupMode}
          categoryMarkups={categoryMarkups}
          onImport={handleBatchImport}
          onClose={() => setShowInvoiceImporter(false)}
        />
      )}

      {printLabelProduct && (
        <BarcodeLabelModal
          product={printLabelProduct}
          storeName={storeName}
          onClose={() => setPrintLabelProduct(null)}
        />
      )}
    </div>
  );
}

// ============================================================================
// MÓDULO 3: CAJA DIARIA Y FALTANTES DE STOCK
// ============================================================================
function CashModule({
  todaySales,
  todayExpenses,
  products,
  activeCashier,
  db,
  user,
  getStoreDocRef,
  showToast,
}) {
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');

  const totalSalesToday = useMemo(
    () => todaySales.reduce((acc, s) => acc + Number(s.total || 0), 0),
    [todaySales]
  );

  const totalExpensesToday = useMemo(
    () => todayExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0),
    [todayExpenses]
  );

  const salesByMethod = useMemo(() => {
    const map = {};
    todaySales.forEach((s) => {
      (s.payments || []).forEach((p) => {
        const key = String(p.method || 'Otro');
        map[key] = (map[key] || 0) + Number(p.amount || 0);
      });
    });
    return map;
  }, [todaySales]);

  const salesByCashier = useMemo(() => {
    const map = {};
    todaySales.forEach((s) => {
      const cName = String(s.cashierName || 'Mostrador');
      map[cName] = (map[cName] || 0) + Number(s.total || 0);
    });
    return map;
  }, [todaySales]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => Number(p.stock) <= Number(p.minStock || 0)),
    [products]
  );

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const amount = parseFloat(expenseAmount) || 0;
    if (!expenseDesc.trim() || amount <= 0) return;

    try {
      if (db && user) {
        await addDoc(collection(getStoreDocRef(), 'expenses'), {
          timestamp: Date.now(),
          description: expenseDesc.trim(),
          amount,
          cashierName: activeCashier ? activeCashier.name : 'Mostrador',
        });
      }
      setExpenseDesc('');
      setExpenseAmount('');
      showToast('Gasto / salida registrada');
    } catch (err) {
      showToast('Error al registrar salida', 'error');
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-none w-full space-y-6">
      <div>
        <h2 className="text-2xl font-black text-slate-900">Caja y Faltantes</h2>
        <p className="text-xs text-slate-500">
          Resumen diario por medio de pago, turno y alertas de reposición
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-400">Ventas de Hoy</div>
          <div className="text-3xl font-black text-emerald-600 mt-1">
            {formatMoney(totalSalesToday)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{todaySales.length} tickets</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-400">Salidas / Gastos</div>
          <div className="text-3xl font-black text-rose-600 mt-1">
            {formatMoney(totalExpensesToday)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{todayExpenses.length} movimientos</div>
        </div>

        <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-400">Balance Neto Hoy</div>
          <div className="text-3xl font-black text-white mt-1">
            {formatMoney(totalSalesToday - totalExpensesToday)}
          </div>
          <div className="text-xs text-emerald-400 mt-1">Ventas menos salidas</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900">
            Ingresos por Medio de Pago (Hoy)
          </h3>
          {Object.keys(salesByMethod).length === 0 ? (
            <p className="text-xs text-slate-400 py-4">Sin movimientos hoy.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(salesByMethod).map(([method, amount]) => (
                <div
                  key={method}
                  className="flex items-center justify-between p-3 rounded-2xl bg-slate-50"
                >
                  <span className="text-xs font-bold text-slate-700">{method}</span>
                  <span className="text-sm font-black text-slate-900">
                    {formatMoney(amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900">
            Ventas por Cajero / Turno (Hoy)
          </h3>
          {Object.keys(salesByCashier).length === 0 ? (
            <p className="text-xs text-slate-400 py-4">Sin ventas registradas hoy.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(salesByCashier).map(([cName, amount]) => (
                <div
                  key={cName}
                  className="flex items-center justify-between p-3 rounded-2xl bg-slate-50"
                >
                  <span className="text-xs font-bold text-slate-700">{cName}</span>
                  <span className="text-sm font-black text-emerald-700">
                    {formatMoney(amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900">
            Registrar Salida / Pago a Proveedor
          </h3>
          <form onSubmit={handleAddExpense} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={expenseDesc}
              onChange={(e) => setExpenseDesc(e.target.value)}
              placeholder="Motivo (Ej: Panadero, hielo, luz)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
            />
            <input
              type="number"
              required
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              placeholder="Monto $"
              className="sm:w-32 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs shrink-0"
            >
              Registrar
            </button>
          </form>

          <div className="space-y-2 max-h-48 overflow-y-auto pt-1">
            {todayExpenses.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/60 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-800">{ex.description}</span>
                  <span className="text-slate-400 ml-2">({ex.cashierName})</span>
                </div>
                <span className="font-extrabold text-rose-700">
                  -{formatMoney(ex.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">
              Faltantes y Stock Bajo ({lowStockProducts.length})
            </h3>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-2xl font-semibold">
              Todo el catálogo tiene stock por encima del mínimo.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Mínimo: {p.minStock} {p.isWeighed ? 'kg' : 'u'}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-extrabold">
                    Quedan {p.isWeighed ? `${Number(p.stock).toFixed(1)}kg` : `${p.stock}u`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MÓDULO 4: CLIENTES Y LIBRETA DE FIADOS
// ============================================================================
function CustomersModule({
  customers,
  storeName,
  activeCashier,
  db,
  user,
  getStoreDocRef,
  showToast,
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [payingCustomer, setPayingCustomer] = useState(null);
  const [payAmount, setPayAmount] = useState('');

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      if (db && user) {
        await addDoc(collection(getStoreDocRef(), 'customers'), {
          name: name.trim(),
          phone: phone.trim(),
          debt: 0,
        });
      }
      setName('');
      setPhone('');
      showToast('Cliente agregado a la libreta');
    } catch {
      showToast('Error al agregar cliente', 'error');
    }
  };

  const handleRegisterDebtPayment = async (e) => {
    e.preventDefault();
    if (!payingCustomer) return;
    const amount = parseFloat(payAmount) || 0;
    if (amount <= 0) return;

    try {
      if (db && user) {
        const storeRef = getStoreDocRef();
        await updateDoc(doc(storeRef, 'customers', payingCustomer.id), {
          debt: increment(-amount),
        });
        await addDoc(collection(storeRef, 'sales'), {
          timestamp: Date.now(),
          items: [
            {
              name: `Cobro Fiado - ${payingCustomer.name}`,
              qty: 1,
              price: amount,
              subtotal: amount,
            },
          ],
          total: amount,
          payments: [{ method: 'Efectivo (Cobro Fiado)', amount }],
          customerId: payingCustomer.id,
          customerName: payingCustomer.name,
          cashierName: activeCashier ? activeCashier.name : 'Mostrador',
        });
      }
      setPayingCustomer(null);
      setPayAmount('');
      showToast(`Entrega de ${formatMoney(amount)} registrada`);
    } catch {
      showToast('Error al registrar entrega', 'error');
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-none w-full space-y-6">
      <div>
        <h2 className="text-2xl font-black text-slate-900">Clientes y Fiados</h2>
        <p className="text-xs text-slate-500">
          Control de cuentas corrientes y recordatorios por WhatsApp
        </p>
      </div>

      <form
        onSubmit={handleAddCustomer}
        className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre del cliente (Ej: Marta Gómez)"
          className="flex-1 px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-semibold"
        />
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="WhatsApp (Ej: 5491122334455)"
          className="sm:w-64 px-4 py-2.5 rounded-2xl border border-slate-300 text-sm"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
        >
          + Agregar Cliente
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {customers.map((c) => {
          const debt = Number(c.debt || 0);
          const cleanPhone = (c.phone || '').replace(/\D/g, '');
          const waMsg = encodeURIComponent(
            `Hola ${c.name}, te saludamos de *${storeName}*. Te recordamos que tu saldo actual en la libreta es de *${formatMoney(debt)}*. ¡Muchas gracias!`
          );
          return (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="font-extrabold text-base text-slate-900">{c.name}</div>
                <div className="text-xs text-slate-400">{c.phone || 'Sin teléfono'}</div>
                <div className="mt-3 p-3 rounded-2xl bg-slate-50 flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-500">Saldo Fiado:</span>
                  <span
                    className={`text-xl font-black ${
                      debt > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {formatMoney(debt)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setPayingCustomer(c);
                    setPayAmount(debt > 0 ? String(debt) : '');
                  }}
                  className="py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
                >
                  Registrar Pago
                </button>
                <a
                  href={
                    cleanPhone
                      ? `https://wa.me/${cleanPhone}?text=${waMsg}`
                      : `https://wa.me/?text=${waMsg}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {payingCustomer && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                Pago de {payingCustomer.name}
              </h3>
              <button
                onClick={() => setPayingCustomer(null)}
                className="p-1.5 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRegisterDebtPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Monto que entrega ($):
                </label>
                <input
                  type="number"
                  required
                  autoFocus
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-xl font-black"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-extrabold text-sm"
              >
                Confirmar Entrega
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MÓDULO 5: MI NEGOCIO (AUMENTOS, MÁRGENES, REDONDEO Y RANKING DE VENTAS)
// ============================================================================
function BusinessModule({
  products,
  setProducts,
  sales,
  storeSettings,
  setStoreSettings,
  isAdminUnlocked,
  onRequestAdmin,
  db,
  user,
  firestorePermissionDenied,
  getStoreDocRef,
  showToast,
}) {
  const [period, setPeriod] = useState('30d');
  const [bulkCategory, setBulkCategory] = useState('Todos');
  const [bulkPercent, setBulkPercent] = useState('10');
  const [applyToCostAlso, setApplyToCostAlso] = useState(true);
  const [applyingBulk, setApplyingBulk] = useState(false);

  const [bizName, setBizName] = useState(storeSettings.name || 'Mi Almacén');
  const [defaultMarkup, setDefaultMarkup] = useState(
    String(storeSettings.defaultMarkup ?? 35)
  );
  const [markupMode, setMarkupMode] = useState(storeSettings.markupMode || 'general');
  const [categoryMarkups, setCategoryMarkups] = useState(() => {
    const base = {};
    CATEGORIAS.forEach((cat) => {
      base[cat] =
        storeSettings.categoryMarkups?.[cat] ?? (storeSettings.defaultMarkup ?? 35);
    });
    return base;
  });
  const [roundStep, setRoundStep] = useState(String(storeSettings.roundStep ?? 100));
  const [adminPin, setAdminPin] = useState(storeSettings.adminPin || '1234');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setBizName(storeSettings.name || 'Mi Almacén');
    setDefaultMarkup(String(storeSettings.defaultMarkup ?? 35));
    setMarkupMode(storeSettings.markupMode || 'general');
    const base = {};
    CATEGORIAS.forEach((cat) => {
      base[cat] =
        storeSettings.categoryMarkups?.[cat] ?? (storeSettings.defaultMarkup ?? 35);
    });
    setCategoryMarkups(base);
    setRoundStep(String(storeSettings.roundStep ?? 100));
    setAdminPin(storeSettings.adminPin || '1234');
  }, [storeSettings]);

  const filteredSales = useMemo(() => {
    const now = Date.now();
    return sales.filter((s) => {
      if (period === 'today') return isToday(s.timestamp);
      if (period === '7d') return now - (s.timestamp || 0) <= 7 * 24 * 60 * 60 * 1000;
      if (period === '30d') return now - (s.timestamp || 0) <= 30 * 24 * 60 * 60 * 1000;
      return true;
    });
  }, [sales, period]);

  const analytics = useMemo(() => {
    const productStats = {};
    const categoryStats = {};
    let totalRevenue = 0;

    filteredSales.forEach((sale) => {
      totalRevenue += Number(sale.total || 0);
      (sale.items || []).forEach((item) => {
        const key = item.id || item.name || 'Varios';
        const matchedProd = products.find(
          (p) => p.id === item.id || p.name === item.name
        );
        const cat = matchedProd?.category || 'Varios';
        const qty = Number(item.qty || 0);
        const sub = Number(item.subtotal || 0);

        if (!productStats[key]) {
          productStats[key] = {
            id: key,
            name: item.name || 'Producto',
            category: cat,
            isWeighed: !!item.isWeighed,
            qty: 0,
            revenue: 0,
          };
        }
        productStats[key].qty += qty;
        productStats[key].revenue += sub;

        categoryStats[cat] = (categoryStats[cat] || 0) + sub;
      });
    });

    const topProducts = Object.values(productStats)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const topCategories = Object.entries(categoryStats)
      .map(([category, revenue]) => ({ category, revenue }))
      .sort((a, b) => b.revenue - a.revenue);

    let stockCostTotal = 0;
    let stockSaleTotal = 0;
    products.forEach((p) => {
      const st = Math.max(0, Number(p.stock || 0));
      stockCostTotal += st * Number(p.cost || 0);
      stockSaleTotal += st * Number(p.price || 0);
    });

    const ticketAvg =
      filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

    return {
      totalRevenue,
      ticketCount: filteredSales.length,
      ticketAvg,
      topProducts,
      topCategories,
      stockCostTotal,
      stockSaleTotal,
      stockPotentialProfit: Math.max(0, stockSaleTotal - stockCostTotal),
    };
  }, [filteredSales, products]);

  const bulkPreviewList = useMemo(() => {
    const pct = parseFloat(bulkPercent) || 0;
    const factor = 1 + pct / 100;
    const step = Number(storeSettings.roundStep) || 100;
    const threshold = Number(storeSettings.roundThreshold) || 40;
    return products
      .filter((p) => bulkCategory === 'Todos' || p.category === bulkCategory)
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        name: p.name,
        oldPrice: Number(p.price || 0),
        newPrice: roundPrice(Number(p.price || 0) * factor, step, threshold),
      }));
  }, [products, bulkCategory, bulkPercent, storeSettings]);

  const handleApplyBulkUpdate = async (e) => {
    e.preventDefault();
    if (!isAdminUnlocked) {
      onRequestAdmin();
      return;
    }
    const pct = parseFloat(bulkPercent) || 0;
    if (pct === 0) {
      showToast('Ingresá un porcentaje distinto de 0%', 'error');
      return;
    }
    setApplyingBulk(true);
    const factor = 1 + pct / 100;
    const step = Number(storeSettings.roundStep) || 100;
    const threshold = Number(storeSettings.roundThreshold) || 40;

    try {
      let count = 0;
      const nextProducts = products.map((p) => {
        if (bulkCategory === 'Todos' || p.category === bulkCategory) {
          count++;
          return {
            ...p,
            cost: applyToCostAlso
              ? Math.round((Number(p.cost) || 0) * factor)
              : Number(p.cost) || 0,
            price: roundPrice((Number(p.price) || 0) * factor, step, threshold),
          };
        }
        return p;
      });

      if (!db || !user || firestorePermissionDenied) {
        setProducts(nextProducts);
        showToast(`Aumento del ${pct}% aplicado a ${count} productos (local)`);
        return;
      }

      const storeRef = getStoreDocRef();
      const batch = writeBatch(db);
      nextProducts.forEach((p) => {
        if (bulkCategory === 'Todos' || p.category === bulkCategory) {
          batch.update(doc(storeRef, 'products', p.id), {
            cost: p.cost,
            price: p.price,
          });
        }
      });
      await batch.commit();
      showToast(`Aumento del ${pct}% aplicado a ${count} productos`);
    } catch (err) {
      showToast(`Error al actualizar precios: ${err?.message || ''}`, 'error');
    } finally {
      setApplyingBulk(false);
    }
  };

  const handleSaveBusinessSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    const cleanedCategoryMarkups = {};
    CATEGORIAS.forEach((cat) => {
      cleanedCategoryMarkups[cat] = Math.max(0, Number(categoryMarkups[cat]) || 0);
    });
    const updatedSettings = {
      ...storeSettings,
      name: bizName.trim() || 'Mi Almacén',
      defaultMarkup: Math.max(0, Number(defaultMarkup) || 35),
      markupMode,
      categoryMarkups: cleanedCategoryMarkups,
      roundStep: Math.max(1, Number(roundStep) || 100),
      adminPin: adminPin.trim() || '1234',
    };

    try {
      setStoreSettings(updatedSettings);
      if (db && user && !firestorePermissionDenied) {
        await setDoc(
          doc(getStoreDocRef(), 'meta', 'settings'),
          { storeSettings: updatedSettings },
          { merge: true }
        );
      }
      showToast('Configuración del negocio guardada');
    } catch {
      showToast('Error al guardar configuración', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRecalculateCategoryMargins = async (targetCategory) => {
    if (!isAdminUnlocked) {
      onRequestAdmin();
      return;
    }
    const pct =
      markupMode === 'category'
        ? Number(categoryMarkups[targetCategory]) || 0
        : Number(defaultMarkup) || 35;
    const factor = 1 + pct / 100;
    const step = Number(roundStep) || 100;
    const threshold = Number(storeSettings.roundThreshold) || 40;

    let updatedCount = 0;
    const nextProducts = products.map((p) => {
      const matchCat =
        targetCategory === 'Todos' || p.category === targetCategory;
      if (matchCat && Number(p.cost) > 0) {
        updatedCount++;
        const itemPct =
          markupMode === 'category'
            ? Number(categoryMarkups[p.category]) || 0
            : Number(defaultMarkup) || 35;
        return {
          ...p,
          price: roundPrice(
            Number(p.cost) * (1 + itemPct / 100),
            step,
            threshold
          ),
        };
      }
      return p;
    });

    if (updatedCount === 0) {
      showToast('No hay productos con costo cargado en ese rubro', 'error');
      return;
    }

    try {
      if (!db || !user || firestorePermissionDenied) {
        setProducts(nextProducts);
        showToast(
          `Precios recalculados sobre el costo en ${updatedCount} producto(s) (local)`
        );
        return;
      }

      const storeRef = getStoreDocRef();
      const batch = writeBatch(db);
      nextProducts.forEach((p, i) => {
        if (p.price !== products[i].price) {
          batch.update(doc(storeRef, 'products', p.id), { price: p.price });
        }
      });
      await batch.commit();
      showToast(
        `Precios recalculados según margen en ${updatedCount} producto(s)`
      );
    } catch (err) {
      showToast(`Error al recalcular: ${err?.message || ''}`, 'error');
    }
  };

  const maxCatRevenue =
    analytics.topCategories.length > 0 ? analytics.topCategories[0].revenue : 1;

  return (
    <div className="p-4 md:p-6 max-w-none w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-900">Mi Negocio</h2>
          <p className="text-xs text-slate-500">
            Ajustes de precios, porcentajes de ganancia y ranking de productos más vendidos
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 self-start">
          {[
            { id: 'today', label: 'Hoy' },
            { id: '7d', label: '7 días' },
            { id: '30d', label: '30 días' },
            { id: 'all', label: 'Todo' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                period === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs principales del negocio */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">
            Facturación Período
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">
            {formatMoney(analytics.totalRevenue)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {analytics.ticketCount} ventas realizadas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">
            Ticket Promedio
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
            {formatMoney(analytics.ticketAvg)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Por cada cliente</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">
            Capital en Mercadería
          </div>
          <div className="text-2xl sm:text-3xl font-black text-sky-700 mt-1">
            {isAdminUnlocked ? formatMoney(analytics.stockCostTotal) : '••••••'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {isAdminUnlocked ? 'Valuado al costo' : 'Desbloqueá Admin para ver'}
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-3xl p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">
            Valor Venta Stock
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-400 mt-1">
            {formatMoney(analytics.stockSaleTotal)}
          </div>
          <div className="text-xs text-slate-300 mt-1">
            {isAdminUnlocked
              ? `Margen est.: +${formatMoney(analytics.stockPotentialProfit)}`
              : `${products.length} artículos activos`}
          </div>
        </div>
      </div>

      {/* Bloque 1: Aumento Masivo por Porcentaje + Reglas del Negocio */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Aumento / Ajuste de Precios (%)
                </h3>
                <p className="text-xs text-slate-500">
                  Subí o bajá precios por rubro o en todo el almacén
                </p>
              </div>
            </div>
            {!isAdminUnlocked && (
              <button
                type="button"
                onClick={onRequestAdmin}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" /> PIN Dueño
              </button>
            )}
          </div>

          <form onSubmit={handleApplyBulkUpdate} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Aplicar a categoría:
                </label>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                >
                  <option value="Todos">Todos los productos ({products.length})</option>
                  {CATEGORIAS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Porcentaje (%):
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    value={bulkPercent}
                    onChange={(e) => setBulkPercent(e.target.value)}
                    placeholder="10"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-black"
                  />
                  {[5, 10, 15, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBulkPercent(String(preset))}
                      className="px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700 shrink-0"
                    >
                      +{preset}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToCostAlso}
                onChange={(e) => setApplyToCostAlso(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="text-xs font-bold text-slate-700">
                Actualizar también el precio de costo en el mismo porcentaje
              </span>
            </label>

            {bulkPreviewList.length > 0 && (
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase text-amber-900">
                  Vista previa de cómo quedarán los precios:
                </div>
                {bulkPreviewList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between text-xs text-slate-700"
                  >
                    <span className="truncate pr-2">{item.name}</span>
                    <span className="font-mono shrink-0">
                      <span className="text-slate-400 line-through mr-1.5">
                        {formatMoney(item.oldPrice)}
                      </span>
                      <strong className="text-emerald-700">
                        {formatMoney(item.newPrice)}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={applyingBulk || products.length === 0}
              className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <Percent className="w-4 h-4" />
              {applyingBulk
                ? 'Actualizando precios...'
                : `Aplicar ${Number(bulkPercent) >= 0 ? '+' : ''}${bulkPercent || 0}% ahora`}
            </button>
          </form>
        </div>

        {/* Bloque 2: Configuración de Margen y Redondeo del Negocio */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Reglas de Ganancia y Redondeo
              </h3>
              <p className="text-xs text-slate-500">
                Configurá el margen automático al cargar productos o boletas con IA
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveBusinessSettings} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Nombre del Negocio (sale en tickets y etiquetas):
              </label>
              <input
                type="text"
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Modo de porcentaje de ganancia:
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMarkupMode('general')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition ${
                    markupMode === 'general'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  General (único %)
                </button>
                <button
                  type="button"
                  onClick={() => setMarkupMode('category')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition ${
                    markupMode === 'category'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Categoría (%)
                </button>
              </div>
            </div>

            {markupMode === 'general' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Ganancia general (%):
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={defaultMarkup}
                    onChange={(e) => setDefaultMarkup(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm font-black text-emerald-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Redondear a ($):
                  </label>
                  <select
                    value={roundStep}
                    onChange={(e) => setRoundStep(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  >
                    <option value="1">Sin redondeo ($1)</option>
                    <option value="10">Múltiplos de $10</option>
                    <option value="50">Múltiplos de $50</option>
                    <option value="100">Múltiplos de $100</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    PIN Administrador:
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase text-emerald-900">
                      Ganancia (%) por cada categoría:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRecalculateCategoryMargins('Todos')}
                      className="text-[11px] font-extrabold text-emerald-700 hover:underline"
                    >
                      Recalcular todo el catálogo
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CATEGORIAS.map((cat) => (
                      <div
                        key={cat}
                        className="bg-white p-2 rounded-xl border border-emerald-200/80 flex items-center justify-between gap-1.5"
                      >
                        <span className="text-xs font-bold text-slate-700 truncate">
                          {cat}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <input
                            type="number"
                            min="0"
                            max="500"
                            value={categoryMarkups[cat] ?? 35}
                            onChange={(e) =>
                              setCategoryMarkups({
                                ...categoryMarkups,
                                [cat]: e.target.value,
                              })
                            }
                            className="w-12 px-1.5 py-1 rounded-lg border border-slate-300 text-right text-xs font-black text-emerald-800"
                          />
                          <span className="text-[11px] font-bold text-slate-400">%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Redondear a ($):
                    </label>
                    <select
                      value={roundStep}
                      onChange={(e) => setRoundStep(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                    >
                      <option value="1">Sin redondeo ($1)</option>
                      <option value="10">Múltiplos de $10</option>
                      <option value="50">Múltiplos de $50</option>
                      <option value="100">Múltiplos de $100</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      PIN Administrador:
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                    />
                  </div>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-2xl">
              {markupMode === 'general' ? (
                <>
                  Con <strong>+{defaultMarkup || 35}%</strong> general y redondeo a{' '}
                  <strong>${roundStep}</strong>, un costo de <strong>$1.000</strong> se
                  sugiere a{' '}
                  <strong className="text-emerald-700">
                    {formatMoney(
                      roundPrice(
                        1000 * (1 + (Number(defaultMarkup) || 35) / 100),
                        Number(roundStep) || 100,
                        Number(storeSettings.roundThreshold) || 40
                      )
                    )}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Cada producto nuevo o importado desde una boleta con IA calculará su
                  precio de venta según el <strong>% de su categoría</strong> redondeado a{' '}
                  <strong>${roundStep}</strong>.
                </>
              )}
            </p>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm"
            >
              {savingSettings ? 'Guardando...' : 'Guardar Configuración del Negocio'}
            </button>
          </form>
        </div>
      </div>

      {/* Bloque 3: Ranking de Productos Más Vendidos y Ventas por Rubro */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Ranking: Lo Más Vendido
              </h3>
              <p className="text-xs text-slate-500">
                Top 10 artículos con mayor facturación en el período elegido
              </p>
            </div>
          </div>

          {analytics.topProducts.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              Todavía no hay ventas registradas en este período para armar el ranking.
            </div>
          ) : (
            <div className="space-y-2.5">
              {analytics.topProducts.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-950'
                          : idx === 1
                          ? 'bg-slate-300 text-slate-900'
                          : idx === 2
                          ? 'bg-amber-700/20 text-amber-900'
                          : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.category} • Vendidos:{' '}
                        <strong>
                          {item.isWeighed
                            ? `${item.qty.toFixed(2)} kg`
                            : `${Math.round(item.qty)} u`}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="font-black text-sm text-emerald-700 shrink-0">
                    {formatMoney(item.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Ventas por Rubro / Categoría
              </h3>
              <p className="text-xs text-slate-500">
                Qué sectores dejan más ingresos en tu almacén
              </p>
            </div>
          </div>

          {analytics.topCategories.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              Sin ventas por categoría en este período.
            </div>
          ) : (
            <div className="space-y-3">
              {analytics.topCategories.map((cat) => {
                const pctBar = Math.max(
                  8,
                  Math.round((cat.revenue / maxCatRevenue) * 100)
                );
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700">{cat.category}</span>
                      <span className="text-slate-900">{formatMoney(cat.revenue)}</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pctBar}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function BarcodeLabelModal({ product, storeName, onClose }) {
  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-xs w-full p-6 shadow-2xl space-y-4 text-center">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-slate-400">Etiqueta Góndola</span>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          id="printable-ticket-area"
          className="p-4 rounded-2xl border-2 border-slate-900 text-center space-y-1"
        >
          <div className="text-[10px] font-bold uppercase text-slate-500">{storeName}</div>
          <div className="font-extrabold text-sm text-slate-900">{product.name}</div>
          <div className="text-3xl font-black text-slate-900 py-1">
            {formatMoney(product.price)}
          </div>
          {product.code && (
            <div className="font-mono text-xs tracking-widest text-slate-600">
              *{product.code}*
            </div>
          )}
        </div>

        <button
          onClick={() => window.print()}
          className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-2"
        >
          <Printer className="w-4 h-4" /> Imprimir Etiqueta
        </button>
      </div>
    </div>
  );
}

function VoiceOrderModal({ products, customers, onApplyOrder, onClose }) {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef(null);

  const [customGeminiKey] = useState(() => {
    if (GEMINI_API_KEY) return GEMINI_API_KEY;
    try {
      return localStorage.getItem('almacen_gemini_api_key') || '';
    } catch {
      return '';
    }
  });

  const activeApiKey = (customGeminiKey || GEMINI_API_KEY || '').trim();

  const toggleMic = () => {
    setErrorMsg('');
    const SpeechRec =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRec) {
      setErrorMsg(
        'Tu navegador no soporta dictado directo; podés usar el micrófono del teclado del celular o escribir el pedido.'
      );
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'es-AR';
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (event) => {
      const text = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join('');
      setTranscript(text);
    };
    rec.onerror = () => {
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleInterpretOrder = async (e) => {
    e.preventDefault();
    if (!transcript.trim()) return;
    setLoadingAI(true);
    setErrorMsg('');

    try {
      if (activeApiKey) {
        const catalogSummary = products
          .map((p) => `${p.id}: ${p.name} (${p.isWeighed ? 'por Kg' : 'unidad'})`)
          .join('\n');
        const custSummary = customers.map((c) => `${c.id}: ${c.name}`).join('\n');

        const prompt = `Sos el asistente de un almacén argentino. Interpretá este pedido: "${transcript}".
Catálogo disponible:
${catalogSummary}

Clientes:
${custSummary}

Respondé ÚNICAMENTE un JSON válido con formato:
{"items":[{"productId":"id","qty":1}],"customerId":null}
Para productos por Kg convertí gramos o fracciones ("medio kilo"=0.5, "un cuarto"=0.25).`;

        const data = await callGeminiAPI(
          activeApiKey,
          [{ parts: [{ text: prompt }] }],
          { responseMimeType: 'application/json' }
        );

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(rawText);
        const matched = (parsed.items || [])
          .map((it) => {
            const p = products.find((prod) => prod.id === it.productId);
            return p ? { product: p, qty: Number(it.qty) || 1 } : null;
          })
          .filter(Boolean);

        if (matched.length > 0) {
          onApplyOrder(matched, parsed.customerId || null);
          return;
        }
      }

      const lower = transcript.toLowerCase();
      const matchedLocal = [];
      products.forEach((p) => {
        const keywords = p.name
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 3);
        if (keywords.some((kw) => lower.includes(kw))) {
          let qty = 1;
          if (p.isWeighed) {
            if (lower.includes('medio')) qty = 0.5;
            else if (lower.includes('cuarto')) qty = 0.25;
          } else {
            const numMatch = lower.match(new RegExp(`(\\d+)\\s+${keywords[0]}`));
            if (numMatch) qty = parseInt(numMatch[1], 10) || 1;
          }
          matchedLocal.push({ product: p, qty });
        }
      });

      const foundCust = customers.find((c) =>
        lower.includes(c.name.toLowerCase().split(' ')[0])
      );

      if (matchedLocal.length > 0) {
        onApplyOrder(matchedLocal, foundCust?.id || null);
      } else {
        setErrorMsg('No encontré productos coincidentes en tu catálogo. Probá con otro nombre.');
      }
    } catch (err) {
      setErrorMsg('No se pudo procesar el pedido.');
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet-600" />
            <h3 className="font-extrabold text-lg">Dictar Pedido con IA</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Tocá el micrófono o escribí natural: ej.{' '}
          <em>"2 yerbas playadito, medio kilo de cremoso y una coca"</em>
        </p>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={toggleMic}
            className={`w-16 h-16 rounded-full flex items-center justify-center text-white shadow-lg transition ${
              isListening
                ? 'bg-rose-600 animate-pulse'
                : 'bg-violet-600 hover:bg-violet-700'
            }`}
          >
            {isListening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
          </button>
        </div>

        <form onSubmit={handleInterpretOrder} className="space-y-3">
          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Escribí o dictá el pedido acá..."
            className="w-full p-3.5 rounded-2xl border border-slate-300 text-sm"
          />

          {errorMsg && (
            <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-xl">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loadingAI || !transcript.trim()}
            className="w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-extrabold text-sm"
          >
            {loadingAI ? 'Interpretando pedido...' : 'Armar Carrito'}
          </button>
        </form>
      </div>
    </div>
  );
}

function BarcodeScannerModal({ onRawDetected, onManualCode, onClose }) {
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    let active = true;
    let intervalId = null;

    async function startCamera() {
      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          setCameraError('Cámara no disponible en este navegador. Ingresá el código abajo.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e', 'qr_code'],
          });
          intervalId = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                clearInterval(intervalId);
                onRawDetected(String(barcodes[0].rawValue));
              }
            } catch {}
          }, 400);
        } else {
          setCameraError(
            'Tu navegador no soporta lectura óptica directa; escribí o usá lector USB abajo.'
          );
        }
      } catch {
        setCameraError('No se pudo acceder a la cámara. Ingresá el código manualmente.');
      }
    }

    startCamera();

    return () => {
      active = false;
      if (intervalId) clearInterval(intervalId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onRawDetected]);

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ScanBarcode className="w-5 h-5 text-slate-900" />
            <h3 className="font-extrabold text-lg">Escanear Código de Barras</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400 shadow-[0_0_12px_#34d399]" />
        </div>

        {cameraError && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
            {cameraError}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) onManualCode(manualCode.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            autoFocus
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="O escribí el código manual..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
          >
            Buscar
          </button>
        </form>
      </div>
    </div>
  );
}

function InvoiceImporterModal({
  roundStep,
  roundThreshold,
  defaultMarkup = 35,
  markupMode = 'general',
  categoryMarkups = {},
  onImport,
  onClose,
}) {
  const getCategoryFactor = (cat) => {
    const pct =
      markupMode === 'category' && categoryMarkups && categoryMarkups[cat] !== undefined
        ? Number(categoryMarkups[cat]) || 0
        : Number(defaultMarkup) || 35;
    return 1 + pct / 100;
  };

  const [rows, setRows] = useState([
    {
      name: 'Yerba Mate Playadito 1kg',
      category: 'Almacén',
      packs: 1,
      unitsPerPack: 10,
      qty: 10,
      packCost: 29500,
      cost: 2950,
      price: roundPrice(2950 * getCategoryFactor('Almacén'), roundStep, roundThreshold),
    },
  ]);
  const [loadingAI, setLoadingAI] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [customGeminiKey, setCustomGeminiKey] = useState(() => {
    if (GEMINI_API_KEY) return GEMINI_API_KEY;
    try {
      return localStorage.getItem('almacen_gemini_api_key') || '';
    } catch {
      return '';
    }
  });
  const [showKeyInput, setShowKeyInput] = useState(false);

  const activeApiKey = (customGeminiKey || GEMINI_API_KEY || '').trim();

  const handleSaveApiKey = (e) => {
    e.preventDefault();
    const trimmed = customGeminiKey.trim();
    try {
      localStorage.setItem('almacen_gemini_api_key', trimmed);
    } catch {}
    setShowKeyInput(false);
    setStatusMsg(
      trimmed
        ? 'Clave IA guardada. Tocá "Sacar Foto / Subir Boleta" para leer una factura.'
        : 'Clave IA quitada.'
    );
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    if (!activeApiKey) {
      setStatusMsg(
        'Foto cargada. Para lectura automática con IA agregá tu clave de Gemini o cargá/editá los renglones abajo.'
      );
      setShowKeyInput(true);
      return;
    }

    setLoadingAI(true);
    setStatusMsg('Analizando boleta y desglosando packs a unidades...');

    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const resultStr = String(reader.result || '');
          const parts = resultStr.split(',');
          resolve(parts[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const prompt = `Sos experto en facturas mayoristas y remitos de almacenes/kioscos de Argentina.
Extraé cada producto de esta boleta, asignale su categoría y DESGLOSÁ SIEMPRE por UNIDAD INDIVIDUAL (no por bulto/pack/caja).
Reglas clave:
1. Si la descripción indica un pack, caja, bulto, display o fardo (ej: "x12", "x 6", "pack 24", "caja x18", "10u", "x20 unid"), detectá cuántas unidades trae cada pack ("unitsPerPack"). Si se vende suelto por unidad, "unitsPerPack" es 1.
2. En "name" poné el nombre limpio del producto individual (ej: si dice "GASEOSA COCA COLA 2.25L X 6", poné "Gaseosa Coca Cola 2.25L").
3. En "category" elegí EXACTAMENTE una de estas opciones: ${CATEGORIAS.join(', ')}.
4. "packs" es la cantidad de bultos/renglones facturados.
5. "packCost" es el costo unitario de ESE renglón tal como figura en la boleta (antes de dividir por unidades del pack).
6. "unitCost" es el costo de UNA SOLA UNIDAD (packCost / unitsPerPack).

Respondé SOLO JSON válido:
{"items":[{"name":"Producto individual","category":"Almacén","packs":1,"unitsPerPack":1,"packCost":1000,"unitCost":1000}]}`;

      const data = await callGeminiAPI(
        activeApiKey,
        [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: file.type || 'image/jpeg', data: base64 } },
            ],
          },
        ],
        { responseMimeType: 'application/json' }
      );

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawText);
      const extracted = (parsed.items || []).map((it) => {
        const packs = Math.max(0.01, Number(it.packs) || 1);
        const unitsPerPack = Math.max(1, Number(it.unitsPerPack) || 1);
        const packCost = Number(it.packCost) || Number(it.unitCost) || 0;
        const unitCost =
          Number(it.unitCost) && unitsPerPack === 1
            ? Number(it.unitCost)
            : Math.round((packCost / unitsPerPack) * 100) / 100;
        const totalUnits = Math.round(packs * unitsPerPack * 100) / 100;
        const validCat = CATEGORIAS.includes(it.category) ? it.category : 'Almacén';

        return {
          name: it.name || 'Producto',
          category: validCat,
          packs,
          unitsPerPack,
          qty: totalUnits,
          packCost,
          cost: unitCost,
          price: roundPrice(
            unitCost * getCategoryFactor(validCat),
            roundStep,
            roundThreshold
          ),
        };
      });

      if (extracted.length > 0) {
        setRows(extracted);
        setStatusMsg(
          `Se detectaron ${extracted.length} producto(s) desglosados por unidad. Revisá y confirmá.`
        );
      } else {
        setStatusMsg('No se encontraron renglones en la imagen. Agregalos abajo.');
      }
    } catch (err) {
      setStatusMsg(
        `No se pudo leer con IA: ${err?.message || 'error desconocido'}. Podés cargar los renglones abajo.`
      );
    } finally {
      setLoadingAI(false);
    }
  };

  const updatePackOrUnits = (idx, nextPacks, nextUnitsPerPack) => {
    const copy = [...rows];
    const row = copy[idx];
    const safePacks = Math.max(0, Number(nextPacks) || 0);
    const safeUnits = Math.max(1, Number(nextUnitsPerPack) || 1);
    const basePackCost =
      Number(row.packCost) > 0
        ? Number(row.packCost)
        : (Number(row.cost) || 0) * (Number(row.unitsPerPack) || 1);
    const nextUnitCost = Math.round((basePackCost / safeUnits) * 100) / 100;
    const nextTotalUnits = Math.round(safePacks * safeUnits * 100) / 100;
    const cat = row.category || 'Almacén';

    copy[idx] = {
      ...row,
      packs: safePacks,
      unitsPerPack: safeUnits,
      packCost: basePackCost,
      qty: nextTotalUnits,
      cost: nextUnitCost,
      price: roundPrice(
        nextUnitCost * getCategoryFactor(cat),
        roundStep,
        roundThreshold
      ),
    };
    setRows(copy);
  };

  const handleConfirmClick = async () => {
    const valid = rows.filter((r) => (r.name || '').trim());
    if (valid.length === 0) {
      setStatusMsg('Escribí el nombre de al menos un producto para guardar.');
      return;
    }
    setSaving(true);
    try {
      await onImport(valid);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl max-h-[92vh] flex flex-col space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet-600" />
            <h3 className="font-extrabold text-lg">Importar Boleta / Factura</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="px-4 py-2.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer">
            <Camera className="w-4 h-4" />
            <span>{loadingAI ? 'Leyendo...' : 'Sacar Foto / Subir Boleta'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() =>
              setRows([
                ...rows,
                {
                  name: '',
                  category: 'Almacén',
                  packs: 1,
                  unitsPerPack: 1,
                  qty: 1,
                  packCost: 0,
                  cost: 0,
                  price: 0,
                },
              ])
            }
            className="px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
          >
            + Agregar Renglón
          </button>

          <button
            type="button"
            onClick={() => setShowKeyInput((prev) => !prev)}
            className="px-3 py-2.5 rounded-2xl bg-violet-50 hover:bg-violet-100 text-violet-800 font-bold text-xs"
          >
            {activeApiKey ? 'Clave IA Lista' : 'Configurar Clave IA'}
          </button>
        </div>

        {showKeyInput && (
          <form
            onSubmit={handleSaveApiKey}
            className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
          >
            <label className="block text-[11px] font-bold text-slate-600">
              API Key de Google Gemini (se guarda en este navegador):
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={customGeminiKey}
                onChange={(e) => setCustomGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-violet-600 text-white font-bold text-xs shrink-0"
              >
                Guardar
              </button>
            </div>
          </form>
        )}

        {previewUrl && (
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-200">
            <img
              src={previewUrl}
              alt="Boleta cargada"
              className="w-14 h-14 object-cover rounded-xl border border-slate-300 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-800">Imagen de boleta lista</div>
              <div className="text-[11px] text-slate-500">
                {loadingAI
                  ? 'Procesando con IA...'
                  : 'Podés ajustar "Unid. x Pack" si algún producto vino en caja o bulto.'}
              </div>
            </div>
          </div>
        )}

        {statusMsg && (
          <p className="text-xs text-violet-900 bg-violet-50 border border-violet-200 p-2.5 rounded-xl font-semibold">
            {statusMsg}
          </p>
        )}

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          {rows.map((r, idx) => (
            <div
              key={idx}
              className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
            >
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={r.name}
                  onChange={(e) => {
                    const copy = [...rows];
                    copy[idx] = { ...copy[idx], name: e.target.value };
                    setRows(copy);
                  }}
                  placeholder="Nombre del producto individual"
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                />
                <select
                  value={r.category || 'Almacén'}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    const copy = [...rows];
                    const unitCost = Number(copy[idx].cost) || 0;
                    copy[idx] = {
                      ...copy[idx],
                      category: nextCat,
                      price: roundPrice(
                        unitCost * getCategoryFactor(nextCat),
                        roundStep,
                        roundThreshold
                      ),
                    };
                    setRows(copy);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 shrink-0"
                >
                  {CATEGORIAS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl shrink-0"
                  title="Quitar renglón"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                    Bultos/Packs
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={r.packs ?? 1}
                    onChange={(e) =>
                      updatePackOrUnits(idx, e.target.value, r.unitsPerPack ?? 1)
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-bold text-violet-700 mb-0.5">
                    Unid. x Pack
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={r.unitsPerPack ?? 1}
                    onChange={(e) =>
                      updatePackOrUnits(idx, r.packs ?? 1, e.target.value)
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-violet-300 bg-violet-50/40 text-xs font-extrabold text-violet-900"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                    Total Unid.
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={r.qty}
                    onChange={(e) => {
                      const copy = [...rows];
                      copy[idx] = {
                        ...copy[idx],
                        qty: parseFloat(e.target.value) || 0,
                      };
                      setRows(copy);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-extrabold text-slate-900"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                    Costo Unid. $
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={r.cost}
                    onChange={(e) => {
                      const copy = [...rows];
                      const c = parseFloat(e.target.value) || 0;
                      const cat = copy[idx].category || 'Almacén';
                      copy[idx] = {
                        ...copy[idx],
                        cost: c,
                        packCost: c * (Number(copy[idx].unitsPerPack) || 1),
                        price: roundPrice(
                          c * getCategoryFactor(cat),
                          roundStep,
                          roundThreshold
                        ),
                      };
                      setRows(copy);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-bold text-emerald-700 mb-0.5">
                    Venta Unid. $
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={r.price}
                    onChange={(e) => {
                      const copy = [...rows];
                      copy[idx] = {
                        ...copy[idx],
                        price: parseFloat(e.target.value) || 0,
                      };
                      setRows(copy);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-xs font-extrabold text-emerald-700"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={loadingAI || saving || rows.length === 0}
          onClick={handleConfirmClick}
          className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm"
        >
          {saving ? 'Guardando en Stock...' : 'Confirmar e Ingresar al Stock'}
        </button>
      </div>
    </div>
  );
}
