/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  ShoppingCart, 
  Package, 
  ClipboardList, 
  Trash2, 
  Plus, 
  Minus, 
  ChevronRight, 
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  Building2,
  Phone,
  Mail,
  User,
  ShieldCheck,
  Calculator,
  Zap,
  Maximize,
  Settings,
  Edit,
  PlusCircle,
  Save,
  XCircle,
  Image as ImageIcon,
  Layers,
  LogIn,
  LogOut,
  X,
  CircleCheck,
  ShieldAlert
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import emailjs from '@emailjs/browser';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  setDoc,
  writeBatch,
  getDoc,
  serverTimestamp,
  getDocFromServer
} from 'firebase/firestore';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  User as FirebaseUser 
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

// --- Firebase Initialization ---
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// --- Firestore Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: (auth.currentUser as any)?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  alert(`Error en Firestore: ${errInfo.error}`);
  throw new Error(JSON.stringify(errInfo));
}

// --- Constants & Types ---

type Tab = 'catalogo' | 'pedido' | 'solicitud' | 'admin';

interface Category {
  id: string;
  name: string;
  orderIndex?: number;
}

interface Product {
  id: string;
  name: string;
  brand?: string;
  description: string;
  price: number;
  image: string;
  categoryId: string;
  inStock: boolean;
  orderIndex?: number;
  isSystem?: boolean;
}

interface Brand {
  id: string;
  name: string;
  logo?: string;
}

// --- Helper Components ---
const ExpandableText = ({ text, className = "", maxLines = 2 }: { text: string, className?: string, maxLines?: number }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isClampable, setIsClampable] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const checkClamp = () => {
      const el = textRef.current;
      if (el) {
        // We use a temporary clone or check scrollHeight vs clientHeight
        // To be sure, we temporarily unset the clamp to see full height
        const originalStyle = el.style.webkitLineClamp;
        const originalDisplay = el.style.display;
        const originalWebkitBox = el.style.webkitBoxOrient;

        // If currently expanded, we need to know if it *would* clamp
        if (isExpanded) {
          el.style.display = '-webkit-box';
          el.style.webkitLineClamp = `${maxLines}`;
          el.style.webkitBoxOrient = 'vertical';
          setIsClampable(el.scrollHeight > el.clientHeight);
          // Restore original
          el.style.webkitLineClamp = originalStyle;
          el.style.display = originalDisplay;
          el.style.webkitBoxOrient = originalWebkitBox;
        } else {
          setIsClampable(el.scrollHeight > el.clientHeight);
        }
      }
    };

    // Use ResizeObserver for more reliable detection
    const resizeObserver = new ResizeObserver(() => checkClamp());
    if (textRef.current) resizeObserver.observe(textRef.current);

    setTimeout(checkClamp, 50);

    return () => resizeObserver.disconnect();
  }, [text, maxLines, isExpanded]);

  return (
    <div className="relative group/text">
      <p 
        ref={textRef}
        className={`${className} transition-all duration-300 ease-in-out overflow-hidden`}
        style={{
          display: isExpanded ? 'block' : '-webkit-box',
          WebkitLineClamp: isExpanded ? 'none' : maxLines,
          WebkitBoxOrient: 'vertical',
          wordBreak: 'break-word'
        }}
      >
        {text}
      </p>
      {(isClampable || isExpanded) && (
        <button 
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsExpanded(!isExpanded);
          }}
          className="mt-1.5 flex items-center gap-1.5 text-[9px] font-black text-[#F27D26] hover:text-[#F27D26]/80 transition-all uppercase tracking-widest bg-[#F27D26]/5 hover:bg-[#F27D26]/10 px-2.5 py-1 rounded-full border border-[#F27D26]/20 hover:border-[#F27D26]/40"
          title={isExpanded ? "Ver menos" : "Ver más"}
        >
          {isExpanded ? (
            <><Minus className="w-3 h-3" /> MENOS</>
          ) : (
            <><Plus className="w-3 h-3" /> MÁS</>
          )}
        </button>
      )}
    </div>
  );
};

interface SystemBreakdown {
  item: string;
  units: number;
  sellUnit: string;
}

interface CartItem {
  id: string;
  name: string;
  type: 'system' | 'single';
  m2?: number;
  units?: number;
  pricePerUnit?: number;
  totalPrice: number;
  breakdown?: SystemBreakdown[];
}

const SATE_COEFFICIENTS = {
  aislante: 1.05,        // 1.00 m² + 5% desperdicio
  mortero: 8.00,          // Kilos total (pegar + capa base)
  malla: 1.10,            // 1.00 m² + solapes
  tacos: 6.00,            // Unidades por m²
  acabado: 2.50           // Kilos por m²
};

const SATE_UNITS = {
  aislante: 1,            // Se vende por m² individual
  mortero: 25.0,          // Saco estándar
  malla: 50.0,            // Rollo estándar
  tacos: 100.0,           // Caja estándar
  acabado: 25.0           // Bote estándar
};

const INITIAL_CATEGORIES: Category[] = [
  { id: 'cat-sistemas', name: 'CALCULADORA SATE' },
  { id: 'cat-morteros', name: 'Morteros' },
  { id: 'cat-complementos', name: 'Complementos' }
];

const MASTER_ADMINS = ['proyectos@satenova.com', 'ventasatenova@gmail.com'];
const isMasterAdmin = (email: string | null) => {
  if (!email) return false;
  return MASTER_ADMINS.some(admin => admin.toLowerCase() === email.toLowerCase());
};

const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'eps-60-satenova',
    name: 'Panel EPS Satenova 60mm',
    brand: 'Satenova',
    description: 'Sistema completo (Aislante, Mortero, Malla, Tacos, Acabado).',
    price: 8.50,
    image: 'https://images.unsplash.com/photo-1620626011761-996317b1d128?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-sistemas',
    inStock: true
  },
  {
    id: 'eps-60-kerakoll',
    name: 'Panel EPS Kerakoll 60mm',
    brand: 'Kerakoll',
    description: 'Sistema completo Kerakoll de alta calidad.',
    price: 9.50,
    image: 'https://images.unsplash.com/photo-1620626011761-996317b1d128?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-sistemas',
    inStock: true
  },
  {
    id: 'eps-60-rodacal',
    name: 'Panel EPS Rodacal 60mm',
    brand: 'Rodacal',
    description: 'Sistema completo Rodacal eficiente y duradero.',
    price: 7.90,
    image: 'https://images.unsplash.com/photo-1620626011761-996317b1d128?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-sistemas',
    inStock: true
  },
  {
    id: 'eps-60-weber',
    name: 'Panel EPS Weber 60mm',
    brand: 'Weber',
    description: 'Sistema completo Weber profesional.',
    price: 9.20,
    image: 'https://images.unsplash.com/photo-1620626011761-996317b1d128?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-sistemas',
    inStock: true
  },
  {
    id: 'satefix',
    name: 'Adhesivo SateFix (Saco)',
    brand: 'Satenova',
    description: 'Mortero cementoso para fijación de paneles SATE.',
    price: 12.50,
    image: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-morteros',
    inStock: true
  },
  {
    id: 'malla-sate',
    name: 'Malla de Fibra de Vidrio',
    brand: 'Satenova',
    description: 'Malla reforzada para capa base de sistemas SATE.',
    price: 45.00,
    image: 'https://images.unsplash.com/photo-1589939705384-5185137a7f0f?q=80&w=600&auto=format&fit=crop',
    categoryId: 'cat-complementos',
    inStock: true
  }
];

// --- Components ---

const SatenovaLogo = ({ className = "w-full h-full" }: { className?: string }) => (
  <svg viewBox="0 0 100 100" className={className} xmlns="http://www.w3.org/2000/svg">
    {/* Left building part */}
    <path 
      d="M38,8 L12,24 L12,87 L38,103 L38,8 Z" 
      fill="#E53E3E" 
    />
    <g fill="white" transform="skewY(-15) translate(0, 10)">
      <rect x="18" y="25" width="6" height="14" />
      <rect x="28" y="25" width="6" height="14" />
      <rect x="18" y="45" width="6" height="14" />
      <rect x="28" y="45" width="6" height="14" />
    </g>
    {/* Right swoosh */}
    <path 
      d="M60,15 L60,30 C75,35 85,50 85,65 C85,85 70,95 45,103 C75,98 95,85 95,65 C95,40 80,20 60,15 Z" 
      fill="#1A202C" 
    />
  </svg>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('catalogo');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | 'all'>('all');
  const [selectedBrand, setSelectedBrand] = useState<string | 'all'>('all');
  const [categories, setCategories] = useState<Category[]>([]);
  const [dbBrands, setDbBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [m2Input, setM2Input] = useState<string>('');
  const [selectedThickness, setSelectedThickness] = useState<string>('60');
  const [selectedCalcBrand, setSelectedCalcBrand] = useState<string>('satenova');
  const [singleQty, setSingleQty] = useState<Record<string, number>>({ 'satefix': 1, 'malla-sate': 1 });
  const [formData, setFormData] = useState({ 
    nombre: '', 
    email: '', 
    telefono: '', 
    tipo: 'VALORACION' as 'VALORACION' | 'PEDIDO' 
  });
  const [adminEmail, setAdminEmail] = useState('');
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Auth & Admin States
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [loading, setLoading] = useState(true);
  const [customerRequests, setCustomerRequests] = useState<any[]>([]);

  // Admin States
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isAddingBrand, setIsAddingBrand] = useState(false);
  const [isTestEmailLoading, setIsTestEmailLoading] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    collectionName: string;
    id: string;
    name: string;
  } | null>(null);

  const brands = useMemo(() => {
    return dbBrands.map(b => b.name).sort();
  }, [dbBrands]);

  // Sync previewImage when editing or adding product
  useEffect(() => {
    if (editingProduct) {
      setPreviewImage(editingProduct.image);
    } else if (isAddingProduct) {
      setPreviewImage('');
    } else {
      setPreviewImage(null);
    }
  }, [editingProduct, isAddingProduct]);

  // Fetch Admin Email Settings
  useEffect(() => {
    if (isAdminUser) {
      const unsub = onSnapshot(doc(db, 'settings', 'general'), (docSnap) => {
        if (docSnap.exists()) {
          setAdminEmail(docSnap.data().adminEmail || '');
        }
      });
      return () => unsub();
    }
  }, [isAdminUser]);

  // Firebase Auth Listener
  useEffect(() => {
    console.log("Setting up Auth listener...");
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("Auth state changed:", user ? `User: ${user.email} (${user.uid})` : "No user");
      setCurrentUser(user);
      if (user) {
        // Immediate check for Master Admins to avoid delay
        if (user.email && isMasterAdmin(user.email)) {
          console.log("Master admin detected immediately:", user.email);
          setIsAdminUser(true);
        }

        try {
          const adminDocRef = doc(db, 'admins', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          
          if (adminDoc.exists()) {
            console.log("Admin doc found in Firestore");
            setIsAdminUser(true);
          } else if (user.email && isMasterAdmin(user.email)) {
            console.log("No admin doc, but email matches master admin. Bootstrapping...");
            // Bootstrap admin if not exists
            try {
              await setDoc(adminDocRef, { 
                email: user.email,
                name: user.displayName || 'Admin',
                createdAt: serverTimestamp() 
              });
              setIsAdminUser(true);
              console.log("Admin bootstrapped successfully");
            } catch (err) {
              console.error("Error bootstrapping admin", err);
              // Fallback: rule allows it by email anyway for operations
              setIsAdminUser(true); 
            }
          } else {
            console.log("User is not an admin");
            // Only set to false if it wasn't already set to true by immediate check
            setIsAdminUser(prev => prev || false); 
          }
        } catch (error) {
          console.error("Error checking admin status", error);
          if (user.email && isMasterAdmin(user.email)) {
            setIsAdminUser(true);
          }
        }
      } else {
        setIsAdminUser(false);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Real-time Listeners
  useEffect(() => {
    const qCategories = collection(db, 'categories');
    const unsubscribeCats = onSnapshot(qCategories, (snapshot) => {
      const cats = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      // Sort in-memory to handle missing orderIndex
      cats.sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999));
      setCategories(cats);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'categories'));
    
    const qBrands = collection(db, 'brands');
    const unsubscribeBrands = onSnapshot(qBrands, (snapshot) => {
      const bnds = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Brand));
      setDbBrands(bnds.sort((a, b) => a.name.localeCompare(b.name)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'brands'));

    const qProducts = collection(db, 'products');
    const unsubscribeProds = onSnapshot(qProducts, (snapshot) => {
      const prods = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      // Sort in-memory to handle missing orderIndex
      prods.sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999));
      setProducts(prods);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'products'));

    let unsubscribeRequests = () => {};
    if (isAdminUser) {
      const qRequests = query(collection(db, 'requests'), orderBy('createdAt', 'desc'));
      unsubscribeRequests = onSnapshot(qRequests, (snapshot) => {
        setCustomerRequests(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (error) => handleFirestoreError(error, OperationType.LIST, 'requests'));
    }

    // Check link to Firestore
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    return () => {
      unsubscribeCats();
      unsubscribeBrands();
      unsubscribeProds();
      unsubscribeRequests();
    };
  }, [isAdminUser]);

  // Global Delete Handler
  const handleDeleteItem = (collectionName: string, id: string, name: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    console.log(`[UI_DELETE] Solicitando borrado: ${collectionName}/${id} (${name})`);
    setDeleteConfirm({ collectionName, id, name });
  };

  const executeDelete = async () => {
    if (!deleteConfirm) return;
    const { collectionName, id, name } = deleteConfirm;
    
    if (!isAdminUser) {
      alert(`Error: Tu usuario (${currentUser?.email}) no tiene permisos de administrador detectados localmente.`);
      setDeleteConfirm(null);
      return;
    }

    setIsDeleting(true);
    console.log(`[FIREBASE_DELETE] Iniciando borrado de ${collectionName}/${id} por usuario ${currentUser?.email}...`);

    try {
      await deleteDoc(doc(db, collectionName, id));
      console.log(`[FIREBASE_DELETE] ¡Borrado exitoso de ${collectionName}/${id}!`);
      setDeleteConfirm(null);
    } catch (error: any) {
      console.error(`[FIREBASE_DELETE] ERROR DURANTE BORRADO:`, error);
      const errorMsg = error?.message || String(error);
      
      if (errorMsg.includes("permission-denied") || errorMsg.includes("Missing or insufficient permissions")) {
        alert(`ERROR DE PERMISOS FIRESTORE: Tu usuario (${currentUser?.email}) tiene el acceso denegado en el servidor.\n\nUID del usuario: ${currentUser?.uid}`);
      } else {
        alert(`Error al eliminar: ${errorMsg}`);
      }
      
      handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Initialization Helper (Bootstrap data)
  const initializeCollections = async () => {
    if (!isAdminUser) return;
    
    const batch = writeBatch(db);
    
    // Add Initial Categories
    INITIAL_CATEGORIES.forEach((cat, index) => {
      const catRef = doc(db, 'categories', cat.id);
      batch.set(catRef, { ...cat, orderIndex: index });
    });

    // Add Initial Brands
    const brandData = ['Satenova', 'Kerakoll', 'Rodacal', 'Weber'];
    brandData.forEach((name) => {
      const brandId = `brand-${name.toLowerCase()}`;
      batch.set(doc(db, 'brands', brandId), { id: brandId, name });
    });

    // Add Initial Products
    INITIAL_PRODUCTS.forEach((prod, index) => {
      const prodRef = doc(db, 'products', prod.id);
      // Ensure we don't overwrite user changes if they exist, but for bootstrap just set
      batch.set(prodRef, { ...prod, orderIndex: index, isSystem: prod.categoryId === 'cat-sistemas' });
    });

    // Add Initial Settings
    batch.set(doc(db, 'settings', 'general'), {
      adminEmail: MASTER_ADMINS[1], // Use ventasatenova@gmail.com as primary for notifications
      updatedAt: serverTimestamp()
    });

    try {
      await batch.commit();
      alert("Colecciones inicializadas correctamente.");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'initialization');
    }
  };

  const login = async () => {
    try {
      console.log("Starting login...");
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      console.error("Login failed", error);
      if (error.code === 'auth/popup-blocked') {
        alert("El navegador bloqueó la ventana de inicio de sesión. Por favor, permite las ventanas emergentes para este sitio.");
      } else if (error.code === 'auth/cancelled-popup-request') {
        // Ignore user cancellation
      } else {
        alert(`Error al iniciar sesión: ${error.message}`);
      }
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      switchTab('catalogo');
    } catch (error: any) {
      console.error("Logout failed", error);
      alert(`Error al cerrar sesión: ${error.message}`);
    }
  };

  const cartCount = useMemo(() => cart.length, [cart]);
  const totalPrice = useMemo(() => cart.reduce((acc, item) => acc + item.totalPrice, 0), [cart]);

  const switchTab = (tab: Tab) => setActiveTab(tab);

  const calculateSystem = () => {
    const m2 = parseFloat(m2Input);
    if (isNaN(m2) || m2 <= 0) return null;

    const baseThickness = 60;
    const currentThickness = parseInt(selectedThickness);
    const thicknessAdjustment = ((currentThickness - baseThickness) / 10) * 0.80;

    // Find the right base product for the calculation
    // Robust search: check products, if no systems found, check INITIAL_PRODUCTS
    const systemsInDb = products.filter(p => p.categoryId === 'cat-sistemas');
    const prodsToSearch = systemsInDb.length > 0 ? products : INITIAL_PRODUCTS;
    
    let baseProduct: Product | undefined;

    if (selectedCalcBrand === 'cheapest' || !selectedCalcBrand) {
      baseProduct = prodsToSearch
        .filter(p => p.categoryId === 'cat-sistemas')
        .sort((a, b) => a.price - b.price)[0];
    } else if (selectedCalcBrand === 'satenova') {
      baseProduct = prodsToSearch.find(p => p.categoryId === 'cat-sistemas' && (p.brand?.toLowerCase() === 'satenova' || p.brand?.toUpperCase() === 'SATENOVA'));
    } else {
      baseProduct = prodsToSearch.find(p => p.categoryId === 'cat-sistemas' && p.brand === selectedCalcBrand);
    }

    // Secondary fallback
    if (!baseProduct) {
      baseProduct = prodsToSearch.find(p => p.categoryId === 'cat-sistemas');
    }
    
    // Final fallback to INITIAL_PRODUCTS if still not found
    if (!baseProduct && prodsToSearch !== INITIAL_PRODUCTS) {
      baseProduct = INITIAL_PRODUCTS.find(p => p.categoryId === 'cat-sistemas');
    }

    if (!baseProduct) return null;

    const adjustedPrice = Math.max(baseProduct.price + thicknessAdjustment, baseProduct.price * 0.5);
    const total = m2 * adjustedPrice;

    const neededRaw = {
      aislante: m2 * SATE_COEFFICIENTS.aislante,
      mortero: m2 * SATE_COEFFICIENTS.mortero,
      malla: m2 * SATE_COEFFICIENTS.malla,
      tacos: m2 * SATE_COEFFICIENTS.tacos,
      acabado: m2 * SATE_COEFFICIENTS.acabado
    };

    const finalUnits = {
      aislante: Math.ceil(neededRaw.aislante),
      mortero: Math.ceil(neededRaw.mortero / SATE_UNITS.mortero),
      malla: Math.ceil(neededRaw.malla / SATE_UNITS.malla),
      tacos: Math.ceil(neededRaw.tacos / SATE_UNITS.tacos),
      acabado: Math.ceil(neededRaw.acabado / SATE_UNITS.acabado)
    };

    return {
      product: baseProduct,
      brand: baseProduct.brand || 'Estándar',
      m2,
      total,
      perM2: adjustedPrice,
      breakdown: [
        { item: `Paneles EPS ${selectedThickness}mm`, units: finalUnits.aislante, sellUnit: 'm²' },
        { item: 'Sacos Mortero (25kg)', units: finalUnits.mortero, sellUnit: 'sacos' },
        { item: 'Rollos Malla (50m²)', units: finalUnits.malla, sellUnit: 'rollos' },
        { item: 'Cajas Tacos (100u)', units: finalUnits.tacos, sellUnit: 'cajas' },
        { item: 'Botes Acabado (25kg)', units: finalUnits.acabado, sellUnit: 'botes' }
      ]
    };
  };

  const calculatedSystemPreview = useMemo(() => {
    return calculateSystem();
  }, [m2Input, selectedThickness, selectedCalcBrand, products]);

  const addSystemToCart = () => {
    const result = calculateSystem();
    if (!result) {
      alert("Por favor, introduce los M2 para calcular el sistema.");
      return;
    }
    
    const newItem: CartItem = {
      id: `system-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: `SATE EPS ${selectedThickness}mm ${result.brand ? `- ${result.brand}` : ''} (para ${result.m2}m²)`,
      type: 'system',
      m2: result.m2,
      totalPrice: result.total,
      breakdown: result.breakdown
    };

    setCart(prev => [...prev, newItem]);
    setM2Input('');
    switchTab('pedido');
  };

  const addSingleToCart = (product: Product) => {
    const qty = singleQty[product.id] === undefined ? 1 : singleQty[product.id];
    if (qty <= 0) return;
    
    const newItem: CartItem = {
      id: `single-${Date.now()}`,
      name: product.name,
      type: 'single',
      units: qty,
      pricePerUnit: product.price,
      totalPrice: qty * product.price
    };
    setCart(prev => [...prev, newItem]);
    // Optional: could switch to tab or show toast. Leaving without alert for now as requested for smoother flow.
  };

  const removeFromCart = (id: string) => {
    setCart(cart.filter(item => item.id !== id));
  };

  const updateSingleQty = (id: string, delta: number) => {
    setSingleQty(prev => ({
      ...prev,
      [id]: Math.max(1, (prev[id] || 1) + delta)
    }));
  };

  const setSingleQtyDirect = (id: string, value: string) => {
    if (value === "") {
      setSingleQty(prev => ({ ...prev, [id]: 0 }));
      return;
    }
    const parsed = parseInt(value);
    if (!isNaN(parsed)) {
      setSingleQty(prev => ({ ...prev, [id]: Math.max(0, parsed) }));
    }
  };

  const updateCartItemQty = (id: string, newQty: number | string) => {
    let units: number;
    if (typeof newQty === 'string') {
      if (newQty === "") units = 0;
      else units = parseInt(newQty);
    } else {
      units = newQty;
    }

    if (isNaN(units)) return;

    setCart(prev => prev.map(item => {
      if (item.id === id) {
        if (item.type === 'single') {
          const finalUnits = Math.max(0, units);
          return {
            ...item,
            units: finalUnits,
            totalPrice: (item.pricePerUnit || 0) * finalUnits
          };
        }
      }
      return item;
    }));
  };

  const sendTestEmail = async () => {
    if (!currentUser) return;
    setIsTestEmailLoading(true);
    setTestEmailStatus(null);

    const testData = {
      tipo: 'TEST',
      cliente: {
        nombre: 'TEST ADMIN: ' + currentUser.displayName,
        email: currentUser.email,
        telefono: '000000000'
      },
      resumen_pedido: [
        { name: 'Producto de Prueba', units: 1, sellUnit: 'unidades', totalPrice: 100 }
      ],
      total_estimado: 100,
      timestamp: Date.now()
    };

    try {
      const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
      const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
      const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

      if (!serviceId || !templateId || !publicKey) {
        throw new Error('Faltan variables de configuración de EmailJS en Settings (Service ID, Template ID o Public Key).');
      }

      const emailParams = {
        tipo: 'TEST',
        cliente_nombre: 'TEST ADMIN: ' + (currentUser.displayName || currentUser.email),
        cliente_email: currentUser.email,
        cliente_telefono: '000000000',
        resumen: 'Producto de Prueba (1 unidades)',
        total: '100 €',
        to_email: adminEmail || currentUser.email
      };

      await emailjs.send(serviceId, templateId, emailParams, publicKey);

      setTestEmailStatus({ type: 'success', message: '¡Correo de prueba enviado con éxito! Revisa tu bandeja de entrada.' });
    } catch (err: any) {
      console.error("Error EmailJS:", err);
      setTestEmailStatus({ 
        type: 'error', 
        message: err.message.includes('public key') 
          ? 'Error: La Public Key de EmailJS es inválida o no se ha configurado en Settings.' 
          : err.message || 'Error al enviar el correo con EmailJS.' 
      });
    } finally {
      setIsTestEmailLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      alert("Tu cesta está vacía.");
      return;
    }

    const finalRequest = {
      tipo: formData.tipo,
      cliente: {
        nombre: formData.nombre,
        email: formData.email,
        telefono: formData.telefono
      },
      timestamp: new Date().toISOString(),
      resumen_pedido: cart,
      total_estimado: totalPrice,
      createdAt: serverTimestamp()
    };

    try {
      setIsSubmitted(true);
      
      // Enviamos los datos a Firestore
      await addDoc(collection(db, 'requests'), finalRequest);

      // Enviamos notificación por email vía EmailJS
      try {
        const resumenPedido = cart.map(item => 
          `${item.name} (${item.type === 'system' ? `${item.m2}m²` : `${item.units} unidades`})`
        ).join(', ');

        const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
        const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
        const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

        const emailParams = {
          tipo: formData.tipo,
          cliente_nombre: formData.nombre,
          cliente_email: formData.email,
          cliente_telefono: formData.telefono,
          resumen: resumenPedido,
          total: `${totalPrice.toFixed(2)} €`,
          to_email: adminEmail || 'ventasatenova@gmail.com'
        };

        if (serviceId && templateId && publicKey) {
          await emailjs.send(serviceId, templateId, emailParams, publicKey);
          console.log("Notificación por email enviada con éxito.");
        } else {
          console.warn("EmailJS no enviado: faltan variables de entorno (Service, Template o Public Key).");
        }
      } catch (emailError) {
        console.warn("Error al intentar enviar email con EmailJS:", emailError);
      }

      console.log("--- SOLICITUD ENVIADA A FIRESTORE ---");
      
      setTimeout(() => {
        setCart([]);
        setIsSubmitted(false);
        setFormData({ nombre: '', email: '', telefono: '', tipo: 'VALORACION' });
        setActiveTab('catalogo');
      }, 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'requests');
      setIsSubmitted(false);
    }
  };

  const compressImage = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        // Usamos JPEG para mejor compresión que PNG
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        // Si es una imagen pesada, la comprimimos
        if (base64.length > 500000) { // aprox > 500KB
          const compressed = await compressImage(base64);
          setPreviewImage(compressed);
        } else {
          setPreviewImage(base64);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const moveCategory = async (index: number, direction: 'up' | 'down') => {
    if (!isAdminUser) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    
    const batch = writeBatch(db);
    const cat1 = categories[index];
    const cat2 = categories[targetIndex];
    
    batch.update(doc(db, 'categories', cat1.id), { orderIndex: targetIndex });
    batch.update(doc(db, 'categories', cat2.id), { orderIndex: index });
    
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'categories/order');
    }
  };

  const moveProduct = async (index: number, direction: 'up' | 'down') => {
    if (!isAdminUser) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= products.length) return;
    
    const batch = writeBatch(db);
    const prod1 = products[index];
    const prod2 = products[targetIndex];
    
    batch.update(doc(db, 'products', prod1.id), { orderIndex: targetIndex });
    batch.update(doc(db, 'products', prod2.id), { orderIndex: index });
    
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'products/order');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center gap-4">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-t-2 border-b-2 border-[#F27D26] rounded-full"
        />
        <p className="text-white/40 text-xs font-bold uppercase tracking-widest animate-pulse">Verificando Credenciales...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121212] text-white font-sans selection:bg-[#F27D26] selection:text-[#121212]">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-[#121212]/95 backdrop-blur-md border-b border-white/5 py-1.5 px-4 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-white overflow-hidden shadow-[0_0_15px_rgba(242,125,38,0.2)] border border-[#F27D26]/10 p-1.5 flex items-center justify-center">
              <SatenovaLogo className="w-full h-full" />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tighter leading-none text-white">SATENOVA</h1>
              <p className="text-[8px] text-[#F27D26] font-bold tracking-[0.2em] mt-0.5 uppercase">Sistemas SATE</p>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="hidden md:block text-right">
              <p className="text-[10px] text-white/40 uppercase tracking-widest">Estado</p>
              <p className="text-xs font-medium text-[#F27D26]">Online</p>
            </div>
            <button 
              onClick={() => switchTab('pedido')}
              className="relative p-2 hover:bg-white/5 rounded-full transition-colors"
            >
              <ShoppingCart className="w-6 h-6 text-white/80" />
              {cartCount > 0 && (
                <motion.span 
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 bg-[#F27D26] text-[#121212] text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center"
                >
                  {cartCount}
                </motion.span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-2 md:p-4 pb-20">
        <AnimatePresence mode="wait">
          {activeTab === 'catalogo' && (
            <motion.div 
              key="catalogo"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-4"
            >
              <div className="flex flex-col lg:flex-row gap-6">
                {/* Categorías Sidebar (Desktop) / Horizontal (Mobile) */}
                <aside className="lg:w-56 flex-shrink-0 lg:sticky lg:top-24 h-fit">
                  <div className="hidden lg:block space-y-4">
                    <div>
                      <h2 className="text-xl font-black tracking-tighter uppercase leading-tight">Catálogo</h2>
                      <p className="text-[9px] font-bold text-[#F27D26] opacity-60 tracking-widest uppercase mt-0.5">Tarifa 2026</p>
                    </div>
                    
                    <nav className="flex flex-col gap-1.5">
                      <button 
                        onClick={() => setSelectedCategoryId('cat-sistemas')}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === 'cat-sistemas' ? 'bg-[#F27D26] text-[#121212]' : 'bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/20'}`}
                      >
                        <div className="flex items-center gap-2">
                          <Calculator className="w-3.5 h-3.5" />
                          Calculadora SATE
                        </div>
                        {selectedCategoryId === 'cat-sistemas' && <ChevronRight className="w-3.5 h-3.5" />}
                      </button>

                      <button 
                        onClick={() => setSelectedCategoryId('all')}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === 'all' ? 'bg-[#F27D26] text-[#121212]' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
                      >
                        Ver todo el Catálogo
                        {selectedCategoryId === 'all' && <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                      
                      {categories.filter(cat => cat.id !== 'cat-sistemas').map(cat => (
                        <button 
                          key={cat.id}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === cat.id ? 'bg-[#F27D26] text-[#121212]' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
                        >
                          {cat.name}
                          {selectedCategoryId === cat.id && <ChevronRight className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </nav>

                    {/* Desktop Brands Filter */}
                    {brands.length > 0 && (
                      <div className="space-y-4 pt-4 mt-6 border-t border-white/5">
                        <div className="flex items-center gap-2 px-1 mb-2">
                          <CheckCircle2 className="w-3 h-3 text-[#F27D26]" />
                          <span className="text-[10px] font-bold text-white/30 uppercase tracking-[0.2em]">Marcas</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <button 
                            onClick={() => setSelectedBrand('all')}
                            className={`flex items-center justify-between px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all ${selectedBrand === 'all' ? 'bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/20' : 'bg-transparent text-white/40 hover:bg-white/5 border border-transparent'}`}
                          >
                            Todas las Marcas
                          </button>
                          {brands.map(brand => (
                            <button 
                              key={brand}
                              onClick={() => setSelectedBrand(brand)}
                              className={`flex items-center justify-between px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all ${selectedBrand === brand ? 'bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/20' : 'bg-transparent text-white/40 hover:bg-white/5 border border-transparent'}`}
                            >
                              {brand}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mobile Categories Wrap */}
                  <div className="lg:hidden space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-black tracking-tighter uppercase">Catálogo</h2>
                      <span className="text-[9px] font-bold text-[#F27D26] opacity-60 tracking-widest uppercase">Tarifa 2026</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pb-2">
                       <button 
                        onClick={() => setSelectedCategoryId('cat-sistemas')}
                        className={`px-5 py-2 rounded-full text-[9px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === 'cat-sistemas' ? 'bg-[#F27D26] text-[#121212]' : 'bg-[#F27D26]/20 text-[#F27D26] border border-[#F27D26]/30'}`}
                      >
                        Calculadora
                      </button>
                      <button 
                        onClick={() => setSelectedCategoryId('all')}
                        className={`px-5 py-2 rounded-full text-[9px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === 'all' ? 'bg-[#F27D26] text-[#121212]' : 'bg-white/5 text-white/40'}`}
                      >
                        Ver Todo
                      </button>
                      {categories.filter(cat => cat.id !== 'cat-sistemas').map(cat => (
                        <button 
                          key={cat.id}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className={`px-5 py-2 rounded-full text-[9px] font-bold uppercase tracking-widest transition-all ${selectedCategoryId === cat.id ? 'bg-[#F27D26] text-[#121212]' : 'bg-white/5 text-white/40'}`}
                        >
                          {cat.name}
                        </button>
                      ))}
                    </div>

                    {/* Mobile Brands Filter */}
                    {brands.length > 0 && (
                      <div className="pt-3 border-t border-white/15 flex overflow-x-auto no-scrollbar gap-2 pb-2">
                        <button 
                          onClick={() => setSelectedBrand('all')}
                          className={`px-4 py-1.5 rounded-full text-[8px] font-bold uppercase tracking-widest transition-all ${selectedBrand === 'all' ? 'bg-[#F27D26]/20 text-[#F27D26] border border-[#F27D26]/30' : 'bg-white/5 text-white/30 border border-transparent'}`}
                        >
                          Marcas: Todas
                        </button>
                        {brands.map(brand => (
                          <button 
                            key={brand}
                            onClick={() => setSelectedBrand(brand)}
                            className={`px-4 py-1.5 rounded-full text-[8px] font-bold uppercase tracking-widest transition-all ${selectedBrand === brand ? 'bg-[#F27D26]/20 text-[#F27D26] border border-[#F27D26]/30' : 'bg-white/5 text-white/30 border border-transparent'}`}
                          >
                            {brand}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>

                {/* Products Area */}
                <div className="flex-1 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {/* Calculadora (Card Style) */}
                    {(selectedCategoryId === 'all' || selectedCategoryId === 'cat-sistemas') && (
                      <div className="md:col-span-2 bg-gradient-to-br from-[#1E1E1E] to-[#121212] rounded-[2.5rem] border-[3px] border-[#F27D26] p-4 md:p-6 shadow-[0_0_40px_rgba(242,125,38,0.3)] space-y-3 relative overflow-hidden group transition-all duration-700">
                        {/* Decorative highlights */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-[#F27D26]/10 blur-[80px] -mr-32 -mt-32 group-hover:bg-[#F27D26]/20 transition-all duration-700" />
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-[#F27D26]/5 blur-[40px] -ml-16 -mb-16 group-hover:bg-[#F27D26]/10 transition-all duration-700" />
                        
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F27D26] to-[#E16D19] flex items-center justify-center text-[#121212] shadow-lg shadow-[#F27D26]/20 ring-4 ring-[#F27D26]/10">
                              <Calculator className="w-6 h-6" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 mb-0.5">
                                <h3 className="text-lg font-black tracking-tight text-white">Calculadora Inteligente SATE</h3>
                                <div className="px-2 py-0.5 rounded-full bg-[#F27D26]/20 border border-[#F27D26]/30">
                                  <span className="text-[7px] font-black text-[#F27D26] uppercase tracking-widest">Premium</span>
                                </div>
                              </div>
                              <p className="text-[9px] text-white/40 uppercase tracking-[0.2em] font-bold">Optimización precisa de materiales por M²</p>
                            </div>
                          </div>
                          
                          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5 text-[9px] font-bold text-white/60 uppercase tracking-widest">
                            <Zap className="w-3 h-3 text-[#F27D26] animate-pulse" />
                            Resultados en tiempo real
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 relative z-10">
                          <div className="space-y-1.5">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest ml-1">Superficie Total (M²)</label>
                            <div className="flex items-center gap-2 bg-[#0A0A0A] p-1 rounded-2xl border-2 border-white/5 focus-within:border-[#F27D26]/50 transition-all shadow-inner group/input">
                              <input 
                                type="number" 
                                value={m2Input}
                                onChange={(e) => setM2Input(e.target.value)}
                                placeholder="Ejem: 150" 
                                className="flex-grow bg-transparent text-white px-3 py-2 text-sm font-bold focus:outline-none"
                              />
                              <div className="pr-3 text-[10px] font-bold text-white/20 group-focus-within/input:text-[#F27D26]/50 transition-colors">M2</div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest ml-1">Sistema Referente</label>
                            <div className="flex items-center gap-1.5 bg-[#0A0A0A] p-1 rounded-2xl border-2 border-white/5 focus-within:border-[#F27D26]/50 transition-all shadow-inner">
                              <select 
                                value={selectedCalcBrand}
                                onChange={(e) => setSelectedCalcBrand(e.target.value)}
                                className="w-full bg-transparent text-[#F27D26] px-3 py-2 text-[11px] font-black uppercase tracking-[0.1em] focus:outline-none appearance-none cursor-pointer"
                              >
                                <option value="satenova" className="bg-[#1E1E1E]">Opción SATENOVA 🏆</option>
                                <option value="cheapest" className="bg-[#1E1E1E]">Opción más económica ✨</option>
                                {dbBrands.filter(b => b.name.toUpperCase() !== 'SATENOVA').map(brand => (
                                  <option key={brand.id} value={brand.name} className="bg-[#1E1E1E]">
                                    Marca {brand.name}
                                  </option>
                                ))}
                              </select>
                              <div className="pr-3 pointer-events-none">
                                <ChevronDown className="w-3 h-3 text-[#F27D26]" />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest ml-1">Espesor Aislante</label>
                            <div className="flex items-center gap-1.5 bg-[#0A0A0A] p-1 rounded-2xl border-2 border-white/5 focus-within:border-[#F27D26]/50 transition-all shadow-inner">
                              <select 
                                value={selectedThickness}
                                onChange={(e) => setSelectedThickness(e.target.value)}
                                className="w-full bg-transparent text-white px-3 py-2 text-[11px] font-black focus:outline-none appearance-none cursor-pointer"
                              >
                                {[40, 50, 60, 80, 100, 120, 140, 160].map(thickness => (
                                  <option key={thickness} value={thickness} className="bg-[#1E1E1E]">
                                    {thickness} mm de espesor
                                  </option>
                                ))}
                              </select>
                              <div className="pr-3 pointer-events-none">
                                <ChevronDown className="w-3 h-3 text-white/30" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Estimated Summary Result Section */}
                        <AnimatePresence>
                          {calculatedSystemPreview ? (
                            <motion.div 
                              initial={{ opacity: 0, scale: 0.95, y: 10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: 10 }}
                              className="relative z-10"
                            >
                              <div className="p-6 bg-[#0F0F0F] rounded-[2.5rem] border-2 border-[#F27D26]/30 space-y-6 shadow-2xl overflow-hidden relative">
                                {/* Success background pattern */}
                                <div className="absolute top-0 right-0 p-8 opacity-[0.03]">
                                  <Calculator className="w-32 h-32 rotate-12" />
                                </div>

                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-white/10 pb-6 relative z-10">
                                  <div className="flex flex-col">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="text-[9px] font-black text-[#F27D26] uppercase tracking-[0.3em]">Presupuesto Optimizado</span>
                                      <div className="h-px flex-grow bg-gradient-to-r from-[#F27D26]/50 to-transparent" />
                                    </div>
                                    <div className="flex items-baseline gap-2">
                                      <span className="text-4xl font-black text-white tracking-tighter drop-shadow-lg">
                                        {calculatedSystemPreview.total.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}€
                                      </span>
                                      <span className="text-[11px] font-bold text-white/30 uppercase tracking-widest">Base Imponible</span>
                                    </div>
                                  </div>
                                  
                                  <div className="flex items-center gap-6">
                                    <div className="text-right">
                                      <span className="text-[8px] font-bold text-white/30 uppercase tracking-[0.3em] block mb-1">Rentabilidad</span>
                                      <span className="text-lg font-black text-[#F27D26]">{calculatedSystemPreview.perM2.toFixed(2)}€<span className="text-[10px] text-white/40 ml-1">/m²</span></span>
                                    </div>
                                    <div className="h-10 w-px bg-white/10" />
                                    <div className="text-right">
                                      <span className="text-[8px] font-bold text-white/30 uppercase tracking-[0.3em] block mb-1">Superficie</span>
                                      <span className="text-lg font-black text-white">{calculatedSystemPreview.m2}<span className="text-[10px] text-white/40 ml-1">m²</span></span>
                                    </div>
                                  </div>
                                </div>
 
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 relative z-10">
                                  {calculatedSystemPreview.breakdown.map((item, idx) => (
                                    <div key={idx} className="flex justify-between items-center group/item">
                                      <div className="flex items-center gap-2">
                                        <div className="w-1 h-1 rounded-full bg-[#F27D26]/50" />
                                        <span className="text-[10px] text-white/50 font-bold uppercase tracking-wider group-hover/item:text-white/80 transition-colors uppercase">{item.item}</span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-black text-white">{item.units}</span>
                                        <span className="text-[9px] font-bold text-white/30 uppercase">{item.sellUnit}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <button 
                                  onClick={addSystemToCart}
                                  className="w-full bg-[#F27D26] text-[#121212] py-5 rounded-2xl font-black text-xs uppercase tracking-[0.25em] shadow-[0_10px_30px_rgba(242,125,38,0.3)] hover:shadow-[0_15px_40px_rgba(242,125,38,0.5)] hover:-translate-y-1 transition-all flex items-center justify-center gap-3 mt-4 active:scale-95 group/btn"
                                >
                                  <div className="w-6 h-6 rounded-full bg-[#121212]/10 flex items-center justify-center group-hover/btn:scale-110 transition-transform">
                                    <Plus className="w-4 h-4" />
                                  </div>
                                  AÑADIR SISTEMA COMPLETO AL PEDIDO
                                </button>
                              </div>
                            </motion.div>
                          ) : (
                            <div className="py-12 text-center bg-[#0A0A0A] rounded-[2.5rem] border-2 border-dashed border-white/5 group-hover:border-[#F27D26]/20 transition-colors">
                              <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                                <Maximize className="w-5 h-5 text-white/20" />
                              </div>
                              <p className="text-[11px] font-black text-white/20 uppercase tracking-[0.3em]">Introduce M² para generar presupuesto instantáneo</p>
                            </div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    {/* Products Grid Items */}
                    {products
                      .filter(p => (selectedCategoryId === 'all' || p.categoryId === selectedCategoryId))
                      .filter(p => (selectedBrand === 'all' || p.brand === selectedBrand))
                      .filter(p => p.inStock) // Ensuring we only show in stock in catalog
                      .map((product) => (
                      <motion.div 
                        layout
                        key={product.id} 
                        className={`group bg-[#1E1E1E] rounded-[2rem] border border-[#F27D26]/40 overflow-hidden transition-all duration-500 shadow-2xl flex flex-col h-full hover:border-[#F27D26]/80 hover:shadow-[0_10_40px_rgba(242,125,38,0.15)]`}
                      >
                        <div className="relative h-40 overflow-hidden">
                          {product.image ? (
                            <img 
                              src={product.image} 
                              alt={product.name} 
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000 origin-center"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full bg-white/5 flex items-center justify-center">
                              <ImageIcon className="w-8 h-8 text-white/10" />
                            </div>
                          )}
                          
                          {/* Premium Overlay Badges */}
                          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1E1E] via-transparent to-transparent opacity-60" />
                          
                          <div className="absolute top-4 left-4 flex flex-col gap-2">
                             <div className="flex gap-2">
                              <span className="px-3 py-1 rounded-full bg-[#121212]/90 backdrop-blur-md text-[8px] font-black text-[#F27D26] border border-[#F27D26]/20 uppercase tracking-[0.2em] shadow-lg">
                                {categories.find(c => c.id === product.categoryId)?.name || 'General'}
                              </span>
                              {product.isSystem && (
                                <span className="px-3 py-1 rounded-full bg-[#F27D26] text-[#121212] text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-[0_0_15px_rgba(242,125,38,0.4)]">
                                  <Layers className="w-3 h-3" />
                                  SISTEMA COMPLETO
                                </span>
                              )}
                             </div>
                             {product.brand && (
                               <div className="bg-white/90 backdrop-blur-sm self-start px-3 py-1 rounded-full shadow-lg">
                                 <span className="text-[8px] font-black text-[#121212] uppercase tracking-[0.1em]">{product.brand}</span>
                               </div>
                             )}
                          </div>
                        </div>
                        
                        <div className="p-5 flex-1 flex flex-col justify-between">
                          <div className="space-y-2">
                            <h3 className="text-base font-bold group-hover:text-[#F27D26] transition-colors leading-tight line-clamp-1">{product.name}</h3>
                            <ExpandableText text={product.description} className="text-[11px] text-white/40 leading-relaxed" />
                          </div>

                          <div className="mt-4 pt-4 border-t border-white/5 space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="flex flex-col">
                                <span className="text-[8px] font-bold text-white/20 uppercase tracking-widest">Precio Tarifa</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-[#F27D26]">{product.price.toFixed(2)}€</span>
                                  <span className="text-[8px] text-white/30 uppercase font-black">{product.categoryId === 'cat-sistemas' ? '/m²' : '/ud'}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 bg-[#121212] p-1.5 rounded-2xl border border-white/5 shadow-inner">
                                <button 
                                  onClick={() => updateSingleQty(product.id, -1)}
                                  className="w-7 h-7 rounded-xl bg-white/5 flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all text-white/50 hover:text-[#F27D26]"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input 
                                  type="number"
                                  value={singleQty[product.id] === undefined ? 1 : (singleQty[product.id] === 0 ? "" : singleQty[product.id])}
                                  onChange={(e) => setSingleQtyDirect(product.id, e.target.value)}
                                  className="w-12 bg-transparent text-center text-sm font-black text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  placeholder="0"
                                />
                                <button 
                                  onClick={() => updateSingleQty(product.id, 1)}
                                  className="w-7 h-7 rounded-xl bg-white/5 flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all text-white/50 hover:text-[#F27D26]"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <button 
                              onClick={() => addSingleToCart(product)}
                              disabled={(singleQty[product.id] !== undefined && singleQty[product.id] <= 0)}
                              className="w-full bg-[#121212] hover:bg-[#F27D26] text-white/80 hover:text-[#121212] py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all duration-300 border border-[#F27D26]/60 hover:border-transparent active:scale-95 disabled:opacity-20 disabled:grayscale disabled:hover:bg-[#121212] disabled:hover:text-white/80 shadow-[0_4px_15px_rgba(242,125,38,0.15)]"
                            >
                              Añadir al Pedido
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'pedido' && (
            <motion.div 
              key="pedido"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-3xl font-bold">Tu Pedido</h2>
                <button 
                  onClick={() => { if (window.confirm('¿Estás seguro de que deseas vaciar toda la cesta?')) setCart([]); }}
                  className="text-xs text-white/30 hover:text-[#FF4D4D] transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  VACIAR CESTA
                </button>
              </div>

              {cart.length === 0 ? (
                <div className="bg-[#1E1E1E] rounded-3xl border border-dashed border-white/10 p-16 text-center space-y-4">
                  <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto">
                    <ShoppingCart className="w-8 h-8 text-white/20" />
                  </div>
                  <div>
                    <p className="text-xl font-medium text-white/60">Tu cesta está vacía</p>
                    <p className="text-sm text-white/30 mt-1">Explora nuestro catálogo para añadir productos.</p>
                  </div>
                  <button 
                    onClick={() => switchTab('catalogo')}
                    className="px-8 py-3 bg-white/5 rounded-xl text-sm font-bold hover:bg-white/10 transition-colors"
                  >
                    VOLVER AL CATÁLOGO
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-4">
                    {cart.map((item) => (
                      <div key={item.id} className="bg-[#1E1E1E] p-4 rounded-2xl border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2.5">
                            <div className={`p-1.5 rounded-lg ${item.type === 'system' ? 'bg-[#F27D26]/10 text-[#F27D26]' : 'bg-white/5 text-white/60'}`}>
                              {item.type === 'system' ? <Package className="w-4 h-4" /> : <ClipboardList className="w-4 h-4" />}
                            </div>
                            <h4 className="font-bold text-base">{item.name}</h4>
                          </div>
                          
                          {item.type === 'system' && item.breakdown && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5 pl-9">
                              {item.breakdown.map((sub, idx) => (
                                <div key={idx} className="text-[10px] text-white/40 flex justify-between border-b border-white/5 py-0.5">
                                  <span>{sub.item}</span>
                                  <span className="font-mono text-[#F27D26]">{sub.units} {sub.sellUnit}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {item.type === 'single' && (
                            <div className="pl-9 flex items-center gap-3">
                              <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-xl border border-white/5 shadow-inner">
                                <button 
                                  onClick={() => updateCartItemQty(item.id, (item.units || 1) - 1)}
                                  className="w-6 h-6 rounded-lg bg-white/5 flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all text-white/40 hover:text-[#F27D26]"
                                >
                                  <Minus className="w-2.5 h-2.5" />
                                </button>
                                <input 
                                  type="number"
                                  value={item.units === 0 ? "" : item.units}
                                  onChange={(e) => updateCartItemQty(item.id, e.target.value)}
                                  className="w-10 bg-transparent text-center text-xs font-black text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  placeholder="0"
                                />
                                <button 
                                  onClick={() => updateCartItemQty(item.id, (item.units || 1) + 1)}
                                  className="w-6 h-6 rounded-lg bg-white/5 flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all text-white/40 hover:text-[#F27D26]"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                              </div>
                              <span className="text-[10px] text-white/30 uppercase font-black">
                                x {item.pricePerUnit?.toFixed(2)}€
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between md:flex-col md:items-end gap-2">
                          <p className="text-lg font-bold text-[#F27D26]">{item.totalPrice.toFixed(2)} €</p>
                          <button 
                            onClick={() => { if (window.confirm(`¿Eliminar "${item.name}" del pedido?`)) removeFromCart(item.id); }}
                            className="p-1.5 hover:bg-[#FF4D4D]/10 text-white/20 hover:text-[#FF4D4D] rounded-xl transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-6">
                    <div className="bg-[#1E1E1E] p-6 rounded-2xl border border-white/5 space-y-4 sticky top-28">
                      <h3 className="text-lg font-bold border-b border-white/5 pb-3">Resumen Estimado</h3>
                      
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs text-white/40">
                          <span>Subtotal</span>
                          <span>{totalPrice.toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between text-xs text-white/40">
                          <span>Impuestos (21%)</span>
                          <span>{(totalPrice * 0.21).toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between text-lg font-bold pt-3 border-t border-white/5">
                          <span>Total</span>
                          <span className="text-[#F27D26]">{(totalPrice * 1.21).toFixed(2)} €</span>
                        </div>
                      </div>

                      <div className="bg-[#121212] p-3 rounded-xl border border-white/5 space-y-1.5">
                        <div className="flex items-center gap-2 text-[#F27D26]">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span className="text-[8px] font-bold uppercase tracking-wider">Presupuesto Informativo</span>
                        </div>
                        <p className="text-[9px] text-white/30 leading-relaxed">
                          Estimación basada en rendimientos estándar. Revisado por asesor comercial.
                        </p>
                      </div>

                      <button 
                        onClick={() => switchTab('solicitud')}
                        className="w-full bg-[#F27D26] text-[#121212] py-4 rounded-xl font-bold text-sm hover:shadow-[0_0_25px_rgba(242,125,38,0.3)] active:scale-[0.98] transition-all flex items-center justify-center gap-2.5"
                      >
                        SOLICITAR VALORACIÓN
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'solicitud' && (
            <motion.div 
              key="solicitud"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl mx-auto"
            >
              {isSubmitted ? (
                <div className="bg-[#1E1E1E] p-12 rounded-[2.5rem] border border-white/5 text-center space-y-6 shadow-2xl">
                  <div className="w-24 h-24 bg-[#F27D26]/10 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-12 h-12 text-[#F27D26]" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-3xl font-bold">¡Solicitud Enviada!</h2>
                    <p className="text-white/50">Tu pedido ha sido registrado correctamente. Un asesor de Satenova te contactará en menos de 24h.</p>
                  </div>
                  <div className="pt-4">
                    <div className="inline-block px-4 py-2 bg-white/5 rounded-full text-[10px] font-bold text-white/30 uppercase tracking-widest">
                      Redirigiendo al catálogo...
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-[#1E1E1E] p-6 md:p-8 rounded-3xl border border-white/5 space-y-6 shadow-2xl">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5 text-[#F27D26]">
                      <ClipboardList className="w-6 h-6" />
                      <h2 className="text-2xl font-bold text-white">Finalizar Solicitud</h2>
                    </div>
                    <p className="text-white/40 text-xs">Datos profesionales para valoración final personalizada.</p>
                  </div>

                  <form onSubmit={handleFormSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                       <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Tipo de Solicitud</label>
                       <div className="grid grid-cols-2 gap-3">
                         <button
                           type="button"
                           onClick={() => setFormData({...formData, tipo: 'VALORACION'})}
                           className={`py-3 rounded-xl border font-bold text-[10px] transition-all flex items-center justify-center gap-2 ${formData.tipo === 'VALORACION' ? 'bg-[#F27D26]/20 border-[#F27D26] text-[#F27D26]' : 'bg-[#121212] border-white/5 text-white/40 hover:border-white/10'}`}
                         >
                           <Calculator className="w-3.5 h-3.5" />
                           VALORACIÓN
                         </button>
                         <button
                           type="button"
                           onClick={() => setFormData({...formData, tipo: 'PEDIDO'})}
                           className={`py-3 rounded-xl border font-bold text-[10px] transition-all flex items-center justify-center gap-2 ${formData.tipo === 'PEDIDO' ? 'bg-[#F27D26]/20 border-[#F27D26] text-[#F27D26]' : 'bg-[#121212] border-white/5 text-white/40 hover:border-white/10'}`}
                         >
                           <ShoppingCart className="w-3.5 h-3.5" />
                           PEDIDO FINAL
                         </button>
                       </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Nombre Completo / Empresa</label>
                      <div className="relative group">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-[#F27D26] transition-colors" />
                        <input 
                          type="text" 
                          required 
                          value={formData.nombre}
                          onChange={(e) => setFormData({...formData, nombre: e.target.value})}
                          placeholder="Ej: Construcciones S.A." 
                          className="w-full bg-[#121212] pl-11 pr-5 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none text-sm transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Email de Contacto</label>
                        <div className="relative group">
                          <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-[#F27D26] transition-colors" />
                          <input 
                            type="email" 
                            required 
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                            placeholder="tu@empresa.com" 
                            className="w-full bg-[#121212] pl-11 pr-5 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none text-sm transition-all"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Teléfono</label>
                        <div className="relative group">
                          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-[#F27D26] transition-colors" />
                          <input 
                            type="tel" 
                            required 
                            value={formData.telefono}
                            onChange={(e) => setFormData({...formData, telefono: e.target.value})}
                            placeholder="600 000 000" 
                            className="w-full bg-[#121212] pl-11 pr-5 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none text-sm transition-all"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button 
                        type="submit" 
                        className="w-full bg-[#F27D26] text-[#121212] py-4 rounded-xl font-bold text-base hover:shadow-[0_0_30px_rgba(242,125,38,0.3)] active:scale-[0.98] transition-all"
                      >
                        ENVIAR SOLICITUD
                      </button>
                    </div>

                    <div className="flex flex-col items-center gap-4 pt-4">
                      <div className="w-8 h-8 opacity-20 grayscale hover:grayscale-0 hover:opacity-100 transition-all flex items-center justify-center p-1 bg-white rounded-full">
                        <SatenovaLogo />
                      </div>
                      <p className="text-[10px] text-center text-white/20 uppercase tracking-widest">
                        Satenova Sistemas © 2026 • Protección de Datos Garantizada
                      </p>
                    </div>
                  </form>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'admin' && (
            <motion.div 
              key="admin"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-3xl font-bold">Panel de Control</h2>
                  <p className="text-white/40">Gestión de inventario y categorías.</p>
                </div>
                {testEmailStatus && (
                  <div className={`px-4 py-3 rounded-xl border text-xs font-medium animate-in fade-in slide-in-from-top-2 duration-300 ${testEmailStatus.type === 'success' ? 'bg-green-500/10 border-green-500/50 text-green-400' : 'bg-red-500/10 border-red-500/50 text-red-400'}`}>
                    <div className="flex items-center gap-2">
                      {testEmailStatus.type === 'success' ? <CircleCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                      <span className="max-w-md">{testEmailStatus.message}</span>
                      <button onClick={() => setTestEmailStatus(null)} className="ml-2 hover:opacity-100 opacity-50"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  {!currentUser ? (
                    <button 
                      onClick={login}
                      className="bg-[#F27D26] text-[#121212] px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:shadow-[0_0_20px_rgba(242,125,38,0.3)] transition-all"
                    >
                      <LogIn className="w-5 h-5" />
                      ACCESO ADMIN
                    </button>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      <button 
                        onClick={sendTestEmail}
                        disabled={isTestEmailLoading}
                        className={`bg-white/5 hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${isTestEmailLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <Mail className={`w-4 h-4 ${isTestEmailLoading ? 'animate-pulse' : ''}`} />
                        {isTestEmailLoading ? 'PROBANDO...' : 'PROBAR EMAIL'}
                      </button>
                      <div className="flex items-center gap-3 bg-white/5 px-4 py-2 rounded-2xl border border-white/5">
                        {currentUser.photoURL && <img src={currentUser.photoURL} alt="" className="w-8 h-8 rounded-full border border-white/10" />}
                        <div className="text-left">
                          <p className="text-xs font-bold text-white/80">{currentUser.displayName}</p>
                          <p className={`text-[10px] font-bold ${isAdminUser ? 'text-green-500' : 'text-white/30'}`}>
                            {isAdminUser ? 'MODO ADMINISTRADOR ACTIVO' : 'MODO USUARIO'}
                          </p>
                          {!isAdminUser && isMasterAdmin(currentUser.email) && (
                            <button 
                              onClick={() => {
                                setIsAdminUser(true);
                                alert("Modo administrador forzado para master admin.");
                              }}
                              className="text-[9px] text-[#F27D26] hover:underline block mt-1"
                            >
                              FORZAR MODO ADMIN
                            </button>
                          )}
                        </div>
                        <button onClick={logout} className="ml-2 p-1.5 hover:bg-[#FF4D4D]/10 rounded-lg text-white/20 hover:text-[#FF4D4D] transition-colors" title="Cerrar Sesión">
                          <LogOut className="w-4 h-4" />
                        </button>
                      </div>

                      {isAdminUser && (
                        <>
                          {(categories.length === 0 && products.length === 0) && (
                            <button 
                              onClick={() => { if (window.confirm('¿Deseas inicializar la aplicación con los datos base? Esto creará las categorías y productos iniciales.')) initializeCollections(); }}
                              className="bg-purple-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all hover:shadow-[0_0_15px_rgba(147,51,234,0.3)]"
                            >
                              <PlusCircle className="w-4 h-4" />
                              INICIALIZAR APP
                            </button>
                          )}
                          <button 
                            onClick={() => { setIsAddingCategory(true); setEditingCategory(null); }}
                            className="bg-white/5 hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors"
                          >
                            <PlusCircle className="w-4 h-4" />
                            NUEVA CATEGORÍA
                          </button>
                          <button 
                            onClick={() => { setIsAddingProduct(true); setEditingProduct(null); }}
                            className="bg-[#F27D26] text-[#121212] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all hover:shadow-[0_0_15px_rgba(242,125,38,0.3)]"
                          >
                            <PlusCircle className="w-4 h-4" />
                            NUEVO PRODUCTO
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!currentUser ? (
                <div className="bg-[#1E1E1E] p-12 rounded-[2.5rem] border border-white/5 text-center space-y-6">
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto p-4 shadow-xl">
                    <SatenovaLogo className="w-full h-full" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-2xl font-bold">Área Restringida</h3>
                    <p className="text-white/40 max-w-sm mx-auto">Inicia sesión con tu cuenta de Google para acceder a las herramientas de administración de Satenova.</p>
                  </div>
                  <button 
                    onClick={login}
                    className="bg-[#F27D26] text-[#121212] px-8 py-4 rounded-2xl font-bold hover:shadow-[0_0_30px_rgba(242,125,38,0.4)] transition-all"
                  >
                    INICIAR SESIÓN CON GOOGLE
                  </button>
                </div>
              ) : !isAdminUser ? (
                <div className="bg-[#1E1E1E] p-12 rounded-[2.5rem] border border-white/5 text-center space-y-6">
                  <div className="w-20 h-20 bg-[#FF4D4D]/10 rounded-full flex items-center justify-center mx-auto">
                    <XCircle className="w-10 h-10 text-[#FF4D4D]" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-2xl font-bold">Acceso Denegado</h3>
                    <p className="text-white/40 max-w-sm mx-auto">Tu cuenta ({currentUser.email}) no tiene permisos de administrador. Contacta con el equipo técnico.</p>
                  </div>
                  <button 
                    onClick={logout}
                    className="text-white/30 hover:text-white underline text-sm"
                  >
                    Cerrar Sesión
                  </button>
                </div>
              ) : (
                <>
                  {/* Configuraciones Administrativas */}
                  <div className="bg-[#1E1E1E] p-8 rounded-[2.5rem] border border-[#F27D26]/20 space-y-6">
                    <div className="flex items-center gap-3">
                      <Settings className="w-6 h-6 text-[#F27D26]" />
                      <h3 className="text-xl font-bold">Configuración de Notificaciones</h3>
                    </div>
                    <p className="text-sm text-white/40">Email donde se recibirán las solicitudes de valoración y nuevos pedidos.</p>
                    
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="flex-1 relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20 group-focus-within:text-[#F27D26] transition-colors" />
                        <input 
                          type="email" 
                          placeholder="admin@satenova.com" 
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          className="w-full bg-[#121212] pl-12 pr-6 py-4 rounded-2xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none transition-all"
                        />
                      </div>
                      <button 
                        onClick={async () => {
                          if (!isAdminUser) return;
                          setIsUpdatingEmail(true);
                          try {
                            await setDoc(doc(db, 'settings', 'general'), {
                              adminEmail: adminEmail,
                              updatedAt: serverTimestamp()
                            });
                            alert("Configuración guardada correctamente");
                          } catch (error) {
                            handleFirestoreError(error, OperationType.WRITE, 'settings/general');
                          } finally {
                            setIsUpdatingEmail(false);
                          }
                        }}
                        disabled={isUpdatingEmail}
                        className="bg-[#F27D26] text-[#121212] px-8 py-4 rounded-2xl font-bold hover:shadow-[0_0_20px_rgba(242,125,38,0.3)] transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-w-[200px]"
                      >
                        {isUpdatingEmail ? 'GUARDANDO...' : (
                          <>
                            <Save className="w-5 h-5" />
                            GUARDAR EMAIL
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Solicitudes de Clientes */}
                  <div className="space-y-6">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                      <ClipboardList className="w-5 h-5 text-[#F27D26]" />
                      Solicitudes Recibidas ({customerRequests.length})
                    </h3>
                    
                    {customerRequests.length === 0 ? (
                      <div className="bg-[#1E1E1E] p-12 rounded-[2.5rem] border border-white/5 text-center">
                        <p className="text-white/20">No hay solicitudes todavía.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {customerRequests.map((req) => (
                          <div key={req.id} className="bg-[#1E1E1E] p-6 rounded-[2.5rem] border border-white/5 space-y-4">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${req.tipo === 'PEDIDO' ? 'bg-[#F27D26]/10 text-[#F27D26]' : 'bg-blue-500/10 text-blue-500'}`}>
                                  {req.tipo === 'PEDIDO' ? <ShoppingCart className="w-6 h-6" /> : <Calculator className="w-6 h-6" />}
                                </div>
                                <div>
                                  <p className="font-bold">{req.cliente?.nombre}</p>
                                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                                    <span className="text-[10px] text-white/30 flex items-center gap-1">
                                      <Mail className="w-3 h-3" /> {req.cliente?.email}
                                    </span>
                                    <span className="text-[10px] text-white/30 flex items-center gap-1">
                                      <Phone className="w-3 h-3" /> {req.cliente?.telefono}
                                    </span>
                                    <span className="text-[10px] text-white/30 flex items-center gap-1 uppercase tracking-widest">
                                      {new Date(req.timestamp).toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-4">
                                <div className="text-right">
                                  <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest">Total Estimado</p>
                                  <p className="text-xl font-bold text-[#F27D26]">{(req.total_estimado * 1.21).toFixed(2)} €</p>
                                </div>
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    console.log("CLIC: Boton eliminar solicitud");
                                    handleDeleteItem('requests', req.id, `Solicitud de ${req.cliente?.nombre || 'Pedido'}`, e);
                                  }}
                                  className="p-3 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-[#FF4D4D] rounded-2xl transition-all"
                                  title="Eliminar solicitud"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            </div>

                            <div className="bg-[#121212] p-4 rounded-2xl border border-white/5">
                              <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest mb-3">Detalle del Pedido</p>
                              <div className="space-y-2">
                                {req.resumen_pedido?.map((item: any) => (
                                  <div key={item.id} className="flex justify-between items-center text-sm border-b border-white/5 pb-2 last:border-0 last:pb-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-white/60">{item.name}</span>
                                      {item.m2 && <span className="text-[10px] bg-white/5 px-2 py-0.5 rounded text-white/30">{item.m2}m²</span>}
                                    </div>
                                    <span className="font-mono text-[#F27D26]">{item.totalPrice.toFixed(2)} €</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Marcas */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/5 pb-4">
                      <h3 className="text-xl font-bold flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-[#F27D26]" />
                        Marcas
                      </h3>
                      <button 
                        onClick={() => { setIsAddingBrand(true); setEditingBrand(null); }}
                        className="bg-[#F27D26]/10 text-[#F27D26] px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-[#F27D26]/20 transition-all flex items-center gap-2"
                      >
                        <PlusCircle className="w-4 h-4" />
                        Añadir Marca
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                       {dbBrands.map((brand) => (
                        <div key={brand.id} className="bg-[#1E1E1E] p-4 rounded-2xl border border-white/5 flex items-center justify-between group hover:border-[#F27D26]/30 transition-all">
                          <span className="font-medium text-sm truncate pr-2">{brand.name}</span>
                          <div className="flex gap-1 shrink-0">
                            <button 
                              onClick={() => { setEditingBrand(brand); setIsAddingBrand(false); }}
                              className="p-1.5 hover:bg-white/5 rounded-lg text-white/40 hover:text-[#F27D26] transition-colors"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button 
                              type="button"
                              onClick={(e) => {
                                console.log("CLIC: Boton eliminar marca");
                                handleDeleteItem('brands', brand.id, brand.name, e);
                              }}
                              className="p-1.5 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-white/40 hover:text-[#FF4D4D] rounded-lg transition-colors"
                              title="Eliminar marca"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Categorías */}
                  <div className="space-y-4">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#F27D26]" />
                  Categorías
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categories.map((cat, index) => (
                    <div key={cat.id} className="bg-[#1E1E1E] p-4 rounded-2xl border border-white/5 flex items-center justify-between group">
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col gap-1">
                          <button 
                            disabled={index === 0}
                            onClick={() => moveCategory(index, 'up')}
                            className="p-1 hover:bg-white/5 rounded text-white/20 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button 
                            disabled={index === categories.length - 1}
                            onClick={() => moveCategory(index, 'down')}
                            className="p-1 hover:bg-white/5 rounded text-white/20 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-medium">{cat.name}</span>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => { setEditingCategory(cat); setIsAddingCategory(false); }}
                          className="p-1.5 hover:bg-white/5 rounded-lg text-white/40 hover:text-[#F27D26] transition-colors"
                          title="Editar categoría"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button 
                          type="button"
                          onClick={(e) => {
                            console.log("CLIC: Boton eliminar categoria");
                            const hasProducts = products.some(p => p.categoryId === cat.id);
                            const name = hasProducts 
                              ? `${cat.name} (AVISO: tiene productos asociados)`
                              : cat.name;
                            handleDeleteItem('categories', cat.id, name, e);
                          }}
                          className="p-1.5 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-white/40 hover:text-[#FF4D4D] rounded-lg transition-colors"
                          title="Eliminar categoría"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Productos */}
              <div className="space-y-4">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Package className="w-5 h-5 text-[#F27D26]" />
                  Productos
                </h3>
                
                {/* Desktop Table View */}
                <div className="hidden lg:block bg-[#1E1E1E] rounded-3xl border border-white/5 overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white/5 text-[10px] font-bold uppercase tracking-widest text-white/40">
                        <th className="px-6 py-4 w-16">Orden</th>
                        <th className="px-6 py-4">Producto</th>
                        <th className="px-6 py-4">Categoría</th>
                        <th className="px-6 py-4">Precio</th>
                        <th className="px-6 py-4">Stock</th>
                        <th className="px-6 py-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {products.map((prod, index) => (
                        <tr key={prod.id} className={`hover:bg-white/[0.02] transition-colors ${!prod.inStock ? 'opacity-50' : ''}`}>
                          <td className="px-6 py-4">
                            <div className="flex flex-col items-center gap-1">
                              <button 
                                disabled={index === 0}
                                onClick={() => moveProduct(index, 'up')}
                                className="p-1 hover:bg-white/5 rounded text-white/20 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button 
                                disabled={index === products.length - 1}
                                onClick={() => moveProduct(index, 'down')}
                                className="p-1 hover:bg-white/5 rounded text-white/20 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              {prod.image ? (
                                <img src={prod.image} className="w-10 h-10 rounded-lg object-cover" alt="" />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center">
                                  <ImageIcon className="w-5 h-5 text-white/10" />
                                </div>
                              )}
                              <div>
                                <p className="font-bold text-sm">{prod.name}</p>
                                <p className="text-[10px] text-white/30 truncate max-w-[200px]">{prod.description}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-xs text-white/60">
                              {categories.find(c => c.id === prod.categoryId)?.name || 'Sin categoría'}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-mono text-[#F27D26] text-sm">{prod.price.toFixed(2)} €</td>
                          <td className="px-6 py-4">
                            <button 
                              onClick={() => {
                                if (!isAdminUser) return;
                                updateDoc(doc(db, 'products', prod.id), { inStock: !prod.inStock })
                                  .catch(err => handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`));
                              }}
                              className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all ${prod.inStock ? 'bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/20' : 'bg-white/5 text-white/30 border border-white/10'}`}
                            >
                              {prod.inStock ? 'En Stock' : 'Sin Stock'}
                            </button>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button 
                                onClick={() => { setEditingProduct(prod); setIsAddingProduct(false); }}
                                className="p-2 hover:bg-white/5 rounded-xl text-white/40 hover:text-[#F27D26] transition-all"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  console.log("CLIC: Boton eliminar producto (Desktop)");
                                  handleDeleteItem('products', prod.id, prod.name, e);
                                }}
                                className="p-2 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-white/40 hover:text-[#FF4D4D] rounded-xl transition-all"
                                title="Eliminar producto"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card View */}
                <div className="lg:hidden space-y-4">
                  {products.map((prod, index) => (
                    <div key={prod.id} className={`bg-[#1E1E1E] p-5 rounded-3xl border border-white/5 space-y-4 ${!prod.inStock ? 'opacity-50' : ''}`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          {prod.image ? (
                            <img src={prod.image} className="w-12 h-12 rounded-xl object-cover" alt="" />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                              <ImageIcon className="w-6 h-6 text-white/10" />
                            </div>
                          )}
                          <div>
                            <p className="font-bold">{prod.name}</p>
                            <p className="text-xs text-white/40">
                              {categories.find(c => c.id === prod.categoryId)?.name || 'Sin categoría'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <button 
                            disabled={index === 0}
                            onClick={() => moveProduct(index, 'up')}
                            className="p-2 bg-white/5 rounded-xl text-white/40 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button 
                            disabled={index === products.length - 1}
                            onClick={() => moveProduct(index, 'down')}
                            className="p-2 bg-white/5 rounded-xl text-white/40 hover:text-[#F27D26] disabled:opacity-0 transition-all"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/5">
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest">Precio</p>
                          <p className="font-mono text-[#F27D26]">{prod.price.toFixed(2)} €</p>
                        </div>
                        <button 
                          onClick={() => {
                            if (!isAdminUser) return;
                            updateDoc(doc(db, 'products', prod.id), { inStock: !prod.inStock })
                              .catch(err => handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`));
                          }}
                          className={`px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${prod.inStock ? 'bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/20' : 'bg-white/5 text-white/30 border border-white/10'}`}
                        >
                          {prod.inStock ? 'En Stock' : 'Sin Stock'}
                        </button>
                      </div>

                      <div className="flex gap-3 pt-2">
                        <button 
                          onClick={() => { setEditingProduct(prod); setIsAddingProduct(false); }}
                          className="flex-1 bg-white/5 hover:bg-white/10 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all"
                        >
                          <Edit className="w-4 h-4" />
                          EDITAR
                        </button>
                        <button 
                          type="button"
                          onClick={(e) => {
                            console.log("CLIC: Boton eliminar producto (Mobile)");
                            handleDeleteItem('products', prod.id, prod.name, e);
                          }}
                          className="flex-1 bg-[#FF4D4D]/20 hover:bg-[#FF4D4D]/30 py-3 rounded-xl text-xs font-bold text-[#FF4D4D] flex items-center justify-center gap-2 transition-all border border-[#FF4D4D]/20"
                        >
                          <Trash2 className="w-4 h-4" />
                          BORRAR
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>)}
              <AnimatePresence>
                {(editingProduct || isAddingProduct) && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] bg-[#121212]/90 backdrop-blur-sm flex items-center justify-center p-4"
                  >
                    <motion.div 
                      initial={{ scale: 0.9, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      className="bg-[#1E1E1E] w-full max-w-2xl rounded-[2.5rem] border border-white/10 p-8 md:p-10 shadow-2xl space-y-8 max-h-[90vh] overflow-y-auto no-scrollbar"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-2xl font-bold">{isAddingProduct ? 'Nuevo Producto' : 'Editar Producto'}</h3>
                        <button onClick={() => { setEditingProduct(null); setIsAddingProduct(false); setPreviewImage(null); }} className="text-white/20 hover:text-white">
                          <XCircle className="w-6 h-6" />
                        </button>
                      </div>

                      <form className="space-y-6" onSubmit={async (e) => {
                        e.preventDefault();
                        if (!isAdminUser) return;
                        const formData = new FormData(e.currentTarget);
                        const id = editingProduct?.id || `prod-${Date.now()}`;
                        const data: Product = {
                          id: id,
                          name: formData.get('name') as string,
                          brand: formData.get('brand') as string,
                          description: formData.get('description') as string,
                          price: parseFloat(formData.get('price') as string),
                          image: previewImage || (formData.get('image') as string) || '',
                          categoryId: formData.get('categoryId') as string,
                          inStock: formData.get('inStock') === 'on',
                          isSystem: formData.get('isSystem') === 'on',
                          orderIndex: editingProduct?.orderIndex ?? products.length
                        };

                        try {
                          if (isAddingProduct) {
                            await setDoc(doc(db, 'products', id), data);
                          } else {
                            await updateDoc(doc(db, 'products', id), data as any);
                          }
                          setEditingProduct(null);
                          setIsAddingProduct(false);
                          setPreviewImage(null);
                        } catch (error) {
                          handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
                        }
                      }}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Nombre</label>
                            <input name="name" defaultValue={editingProduct?.name} required className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none" />
                          </div>
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Marca</label>
                            <select name="brand" defaultValue={editingProduct?.brand} className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none appearance-none">
                              <option value="">Sin Marca</option>
                              {dbBrands.map(b => (
                                <option key={b.id} value={b.name}>{b.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Precio (€)</label>
                            <input name="price" type="number" step="0.01" defaultValue={editingProduct?.price} required className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none" />
                          </div>
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Categoría</label>
                            <select name="categoryId" defaultValue={editingProduct?.categoryId} className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none appearance-none">
                              {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                            </select>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Descripción</label>
                          <textarea name="description" defaultValue={editingProduct?.description} rows={3} className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none resize-none" />
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Imagen del Producto</label>
                          <div className="space-y-4">
                            {/* Preview & Upload */}
                            <div className="flex flex-col md:flex-row gap-4 items-start">
                              <div className="w-32 h-32 rounded-2xl bg-[#121212] border border-white/5 overflow-hidden flex items-center justify-center relative group">
                                {(previewImage || editingProduct?.image) ? (
                                  <img 
                                    src={(previewImage || editingProduct?.image) || undefined} 
                                    className="w-full h-full object-cover" 
                                    alt="Preview" 
                                  />
                                ) : (
                                  <ImageIcon className="w-8 h-8 text-white/10" />
                                )}
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <p className="text-[10px] font-bold text-white uppercase tracking-widest">Vista previa</p>
                                </div>
                              </div>
                              
                              <div className="flex-grow space-y-3 w-full">
                                <div className="relative">
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    onChange={handleImageUpload}
                                    id="file-upload"
                                    className="hidden" 
                                  />
                                  <label 
                                    htmlFor="file-upload"
                                    className="w-full bg-white/5 hover:bg-white/10 border border-white/5 px-4 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all"
                                  >
                                    <PlusCircle className="w-4 h-4 text-[#F27D26]" />
                                    SUBIR DESDE DISPOSITIVO
                                  </label>
                                </div>
                                <div className="relative">
                                  <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                                  <input 
                                    name="image" 
                                    value={previewImage || ''}
                                    onChange={async (e) => {
                                      const val = e.target.value;
                                      if (val.startsWith('data:image') && val.length > 500000) {
                                        const compressed = await compressImage(val);
                                        setPreviewImage(compressed);
                                      } else {
                                        setPreviewImage(val);
                                      }
                                    }}
                                    placeholder="O pega una URL de imagen..." 
                                    className="w-full bg-[#121212] pl-11 pr-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none text-sm" 
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="flex items-center gap-3 p-4 bg-[#121212] rounded-2xl border border-white/5">
                            <input 
                              type="checkbox" 
                              name="inStock" 
                              id="inStock"
                              defaultChecked={editingProduct ? editingProduct.inStock : true}
                              className="w-5 h-5 rounded border-white/10 text-[#F27D26] focus:ring-[#F27D26] bg-[#1E1E1E]" 
                            />
                            <label htmlFor="inStock" className="text-sm font-bold text-white/60 cursor-pointer">En Stock</label>
                          </div>
                          <div className="flex items-center gap-3 p-4 bg-[#121212] rounded-2xl border border-white/5">
                            <input 
                              type="checkbox" 
                              name="isSystem" 
                              id="isSystem"
                              defaultChecked={editingProduct?.isSystem}
                              className="w-5 h-5 rounded border-white/10 text-[#F27D26] focus:ring-[#F27D26] bg-[#1E1E1E]" 
                            />
                            <label htmlFor="isSystem" className="text-sm font-bold text-white/60 cursor-pointer">Es Sistema Completo</label>
                          </div>
                        </div>

                        <button type="submit" className="w-full bg-[#F27D26] text-[#121212] py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(242,125,38,0.3)] transition-all">
                          <Save className="w-5 h-5" />
                          GUARDAR CAMBIOS
                        </button>
                      </form>
                    </motion.div>
                  </motion.div>
                )}

                {(editingCategory || isAddingCategory) && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] bg-[#121212]/90 backdrop-blur-sm flex items-center justify-center p-4"
                  >
                    <motion.div 
                      initial={{ scale: 0.9, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      className="bg-[#1E1E1E] w-full max-w-md rounded-[2.5rem] border border-white/10 p-8 md:p-10 shadow-2xl space-y-8"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-2xl font-bold">{isAddingCategory ? 'Nueva Categoría' : 'Editar Categoría'}</h3>
                        <button onClick={() => { setEditingCategory(null); setIsAddingCategory(false); }} className="text-white/20 hover:text-white">
                          <XCircle className="w-6 h-6" />
                        </button>
                      </div>

                      <form className="space-y-6" onSubmit={async (e) => {
                        e.preventDefault();
                        if (!isAdminUser) return;
                        const formData = new FormData(e.currentTarget);
                        const id = editingCategory?.id || `cat-${Date.now()}`;
                        const data = {
                          id: id,
                          name: formData.get('name') as string,
                          orderIndex: editingCategory?.orderIndex ?? categories.length
                        };
                        
                        try {
                          if (isAddingCategory) {
                            await setDoc(doc(db, 'categories', id), data);
                          } else {
                            await updateDoc(doc(db, 'categories', id), data);
                          }
                          setEditingCategory(null);
                          setIsAddingCategory(false);
                        } catch (error) {
                          handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
                        }
                      }}>
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Nombre de la Categoría</label>
                          <input name="name" defaultValue={editingCategory?.name} required className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none" />
                        </div>

                        <button type="submit" className="w-full bg-[#F27D26] text-[#121212] py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(242,125,38,0.3)] transition-all">
                          <Save className="w-5 h-5" />
                          GUARDAR CATEGORÍA
                        </button>
                      </form>
                    </motion.div>
                  </motion.div>
                )}

                {(editingBrand || isAddingBrand) && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] bg-[#121212]/90 backdrop-blur-sm flex items-center justify-center p-4"
                  >
                    <motion.div 
                      initial={{ scale: 0.9, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      className="bg-[#1E1E1E] w-full max-w-md rounded-[2.5rem] border border-white/10 p-8 md:p-10 shadow-2xl space-y-8"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-2xl font-bold">{isAddingBrand ? 'Nueva Marca' : 'Editar Marca'}</h3>
                        <button onClick={() => { setEditingBrand(null); setIsAddingBrand(false); }} className="text-white/20 hover:text-white">
                          <XCircle className="w-6 h-6" />
                        </button>
                      </div>

                      <form className="space-y-6" onSubmit={async (e) => {
                        e.preventDefault();
                        if (!isAdminUser) return;
                        const formData = new FormData(e.currentTarget);
                        const id = editingBrand?.id || `brand-${Date.now()}`;
                        const data = {
                          id: id,
                          name: formData.get('name') as string
                        };
                        
                        try {
                          if (isAddingBrand) {
                            await setDoc(doc(db, 'brands', id), data);
                          } else {
                            await updateDoc(doc(db, 'brands', id), data);
                          }
                          setEditingBrand(null);
                          setIsAddingBrand(false);
                        } catch (error) {
                          handleFirestoreError(error, OperationType.WRITE, `brands/${id}`);
                        }
                      }}>
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-white/40 uppercase tracking-widest ml-1">Nombre de la Marca</label>
                          <input name="name" defaultValue={editingBrand?.name} required className="w-full bg-[#121212] px-4 py-3 rounded-xl border border-white/5 focus:border-[#F27D26]/50 focus:outline-none" />
                        </div>

                        <button type="submit" className="w-full bg-[#F27D26] text-[#121212] py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(242,125,38,0.3)] transition-all">
                          <Save className="w-5 h-5" />
                          GUARDAR MARCA
                        </button>
                      </form>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Navigation */}
      <footer className="fixed bottom-0 left-0 right-0 bg-[#121212]/95 backdrop-blur-xl border-t border-white/5 p-2 z-50">
        <nav className="flex justify-around items-center max-w-2xl mx-auto">
          <button 
            onClick={() => switchTab('catalogo')} 
            className={`flex flex-col items-center p-3 gap-1 transition-all ${activeTab === 'catalogo' ? 'text-[#F27D26]' : 'text-white/30 hover:text-white/60'}`}
          >
            <Package className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Catálogo</span>
          </button>
          <button 
            onClick={() => switchTab('pedido')} 
            className={`flex flex-col items-center p-3 gap-1 transition-all ${activeTab === 'pedido' ? 'text-[#F27D26]' : 'text-white/30 hover:text-white/60'}`}
          >
            <div className="relative">
              <ShoppingCart className="w-6 h-6" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#F27D26] text-[#121212] text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-tighter">Pedido</span>
          </button>
          <button 
            onClick={() => switchTab('solicitud')} 
            className={`flex flex-col items-center p-3 gap-1 transition-all ${activeTab === 'solicitud' ? 'text-[#F27D26]' : 'text-white/30 hover:text-white/60'}`}
          >
            <ClipboardList className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Solicitud</span>
          </button>
          <button 
            onClick={() => switchTab('admin')} 
            className={`flex flex-col items-center p-3 gap-1 transition-all ${activeTab === 'admin' ? 'text-[#F27D26]' : 'text-white/30 hover:text-white/60'}`}
          >
            <Settings className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Admin</span>
          </button>
        </nav>
      </footer>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#1E1E1E] w-full max-w-sm rounded-[2.5rem] border border-white/10 p-8 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-[#FF4D4D]/10 rounded-full flex items-center justify-center mx-auto">
                <Trash2 className="w-8 h-8 text-[#FF4D4D]" />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-white">¿Eliminar elemento?</h3>
                <p className="text-white/60 text-sm leading-relaxed">
                  Estás a punto de eliminar <span className="text-white font-bold">"{deleteConfirm.name}"</span>. 
                  Esta acción es irreversible y afectará a la base de datos de producción.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <button 
                  onClick={executeDelete}
                  disabled={isDeleting}
                  className="w-full bg-[#FF4D4D] text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-[#FF4D4D]/90 transition-all disabled:opacity-50"
                  id="confirm-delete-btn"
                >
                  {isDeleting ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                  {isDeleting ? 'ELIMINANDO...' : 'SÍ, ELIMINAR AHORA'}
                </button>
                
                <button 
                  onClick={() => setDeleteConfirm(null)}
                  disabled={isDeleting}
                  className="w-full bg-white/5 text-white/60 py-4 rounded-2xl font-bold hover:bg-white/10 transition-all"
                  id="cancel-delete-btn"
                >
                  CANCELAR
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
