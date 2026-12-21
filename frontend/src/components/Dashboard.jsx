import React, { useState, useEffect, useRef, useCallback } from 'react';
import './LoginScreen.css';
import { useLanguage } from './LanguageContext';

// Import all modular sub-components
import KitchenModule from './KitchenModule';
import MenuModule from './MenuModule';
import ReportsModule from './ReportsModule';
import CustomersModule from './CustomersModule';
import ComplaintsModule from './ComplaintsModule';
import TablesModule from './TablesModule';
import CounterPOS from './CounterPOS';
import PromotionsModule from './PromotionsModule';
import GalleryModule from './GalleryModule';
import SettingsModule from "./SettingsModule";
import { playNotificationChime, unlockNotificationAudio } from './AdvancedSettingsTab';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const ALL_NAV_TABS = [
  'Online Orders',
  'Counter POS',
  'Tables',
  'Kitchen',
  'Menu',
  'Reports',
  'Promotions',
  'Customers',
  'Complaints',
  'Gallery',
  'Settings'
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const isTextEntryElement = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

const getVisibleFocusable = (container) => {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    el => el.offsetParent !== null && !el.hasAttribute('disabled')
  );
};

const getOrderNote = (order) => {
  if (!order) return '';
  return order.customerRequest || order.customer_request || order.notes || '';
};

const FALLBACK_RESTAURANT_PROFILE = {
  businessName: 'NewWorld Restaurant',
  ownerName: 'Ayush',
  phone: '8218579235',
  whatsappNumber: '8218579235'
};

const NAVIGATION_ICONS = {
  'Online Orders': { paths: ['M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 8H6', 'M10 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z', 'M18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'] },
  'Counter POS': { paths: ['M4 5h16v14H4z', 'M8 9h8', 'M8 13h2', 'M14 13h2', 'M8 16h2', 'M14 16h2'] },
  Tables: { paths: ['M4 8h16v4H4z', 'M6 12v8', 'M18 12v8', 'M8 8V5h8v3'] },
  Kitchen: { paths: ['M6 12h12a3 3 0 0 1 3 3v4H3v-4a3 3 0 0 1 3-3Z', 'M8 9c-1-1 1-2 0-3', 'M12 9c-1-1 1-2 0-3', 'M16 9c-1-1 1-2 0-3'] },
  Menu: { paths: ['M6 3h12a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'M8 8h8', 'M8 12h8', 'M8 16h5'] },
  Reports: { paths: ['M4 19V5', 'M4 19h17', 'M8 16v-5', 'M13 16V7', 'M18 16V9'] },
  Promotions: { paths: ['M20.6 13.4 13 21l-10-10V3h8l9.6 9.6a.6.6 0 0 1 0 .8Z', 'M7 7h.01'] },
  Customers: { paths: ['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M20 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'] },
  Complaints: { paths: ['M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z', 'M12 8v4', 'M12 16h.01'] },
  Gallery: { paths: ['M4 4h16v16H4z', 'M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z', 'm20 15-5-5L5 20'] },
  Settings: { paths: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.5 2.6-.2-.1a1.7 1.7 0 0 0-1.8.4l-.1.1h-3l-.1-.2a1.7 1.7 0 0 0-1.4-1.2h-.2l-2.6-1.5.1-.2a1.7 1.7 0 0 0-.4-1.8l-.1-.1v-3l.2-.1a1.7 1.7 0 0 0 1.2-1.4v-.2l1.5-2.6.2.1a1.7 1.7 0 0 0 1.8-.4l.1-.1h3l.1.2a1.7 1.7 0 0 0 1.4 1.2h.2l2.6 1.5-.1.2a1.7 1.7 0 0 0 .4 1.8l.1.1v3l-.2.1a1.7 1.7 0 0 0-1.2 1.4Z'] }
};

const PROFILE_ICONS = {
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  settings: NAVIGATION_ICONS.Settings.paths,
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  chevron: ['m6 9 6 6 6-6']
};

const STATUS_COLORS = {
  New: '#0284c7',
  Accepted: '#d97706',
  Preparing: '#ea580c',
  Ready: '#7c3aed',
  'Picked Up': '#16a34a',
  Completed: '#16a34a',
  Rejected: '#dc2626'
};

const DETAIL_PILL = {
  New: { background: '#bae6fd', color: '#075985' },
  Accepted: { background: '#fbbf24', color: '#78350f' },
  Preparing: { background: '#fdba74', color: '#7c2d12' },
  Ready: { background: '#ddd6fe', color: '#4c1d95' },
  'Picked Up': { background: '#86efac', color: '#14532d' },
  Completed: { background: '#86efac', color: '#14532d' },
  Rejected: { background: '#fecaca', color: '#991b1b' }
};

const AVATAR_COLORS = ['#10593c', '#e8890c', '#7c3aed', '#0284c7', '#db2777', '#16a34a'];
const avatarColor = (name) => {
  const s = String(name || '');
  let sum = 0;
  for (let i = 0; i < s.length; i += 1) sum += s.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
};
const getInitials = (name) =>
  String(name || '?').split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';

const typeClass = (value) => {
  const s = String(value || '').toLowerCase();
  if (s.includes('take') || s.includes('pick')) return 'tTake';
  if (s.includes('dine')) return 'tDine';
  return 'tDel';
};

const parseOrderDate = (value) => {
  if (!value) return null;
  const m = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?)?/i);
  if (m) {
    let h = Number(m[4] || 0);
    const ap = (m[7] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h, Number(m[5] || 0), Number(m[6] || 0));
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t);
};
const istDay = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const isTodayOrder = (value) => {
  const d = parseOrderDate(value);
  return !!d && istDay(d) === istDay(new Date());
};

function NavigationIcon({ tab }) {
  const icon = NAVIGATION_ICONS[tab] || NAVIGATION_ICONS['Online Orders'];
  return (
    <svg aria-hidden="true" className="navGlyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {icon.paths.map(path => <path d={path} key={path} />)}
    </svg>
  );
}

function ProfileIcon({ name, className }) {
  return (
    <svg aria-hidden="true" className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      {PROFILE_ICONS[name].map(path => <path d={path} key={path} />)}
    </svg>
  );
}

function OrdersLogo({ size = 38 }) {
  return (
    <svg aria-hidden="true" className="brandLogo" width={size} height={size} viewBox="0 0 48 48" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M39.41 16.82A17 17 0 1 1 28.4 7.58" stroke="#1f2937" strokeWidth="5" />
      <path d="M15.5 25.5L22.5 32.5L36 13.5" stroke="#e8590c" strokeWidth="5" />
    </svg>
  );
}

export default function Dashboard({ user, onLogout }) {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const loggedInEmail = user?.email || localStorage.getItem('userEmail') || sessionStorage.getItem('userEmail') || 'novio@gmail.com';

  const [liveAllowedModules, setLiveAllowedModules] = useState(() => {
    if (Array.isArray(user?.allowedModules)) return user.allowedModules;
    const raw =
      localStorage.getItem('allowed_modules') ||
      sessionStorage.getItem('allowed_modules');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!loggedInEmail) return;
    let cancelled = false;

    const syncAllowedModules = async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/auth/me?email=${encodeURIComponent(loggedInEmail)}`
        );
        if (!res.ok) return;
        const me = await res.json();
        if (!cancelled && Array.isArray(me.allowedModules)) {
          setLiveAllowedModules(me.allowedModules);
          if (localStorage.getItem('auth_token')) {
            localStorage.setItem('allowed_modules', JSON.stringify(me.allowedModules));
          }
          if (sessionStorage.getItem('auth_token')) {
            sessionStorage.setItem('allowed_modules', JSON.stringify(me.allowedModules));
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };

    syncAllowedModules();
    const intervalId = setInterval(syncAllowedModules, 10000);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [loggedInEmail]);

  const visibleNavTabs = Array.isArray(liveAllowedModules)
    ? ALL_NAV_TABS.filter(tab => liveAllowedModules.includes(tab))
    : ALL_NAV_TABS;

  const tr = (key, fallback) => {
    const value = t(key);
    return value && value !== key ? value : fallback;
  };

  const [activeTab, setActiveTab] = useState(() =>
    visibleNavTabs.includes('Online Orders') ? 'Online Orders' : (visibleNavTabs[0] || 'Online Orders')
  );

  useEffect(() => {
    if (visibleNavTabs.length > 0 && !visibleNavTabs.includes(activeTab)) {
      setActiveTab(visibleNavTabs[0]);
    }
  }, [visibleNavTabs, activeTab]);

  const [isNavExpanded, setIsNavExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState('Accepted');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [hoveredTab, setHoveredTab] = useState(null);
  const [prepMinutes, setPrepMinutes] = useState(20);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

  // Mobile view: phones (<= 680px) get a bottom tab bar and a full-page order detail
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState(null);
  const [newOrderPopup, setNewOrderPopup] = useState(null);

  const [isProfileFallback, setIsProfileFallback] = useState(false);
  const [isOrdersFallback, setIsOrdersFallback] = useState(false);

  const [tableStats, setTableStats] = useState({ open: 5, total: 10, occupied: 3, billing: 1 });
  const [pausedCount, setPausedCount] = useState(0);

  const [restaurantId, setRestaurantId] = useState('ae41c831-372b-4f56-8905-f67a93b8045b');
  const [profileData, setProfileData] = useState({
    businessName: FALLBACK_RESTAURANT_PROFILE.businessName,
    ownerName: FALLBACK_RESTAURANT_PROFILE.ownerName,
    email: loggedInEmail,
    phone: FALLBACK_RESTAURANT_PROFILE.phone,
    whatsappNumber: FALLBACK_RESTAURANT_PROFILE.whatsappNumber
  });

  const [receiptConfig, setReceiptConfig] = useState({
    restaurantName: 'LINGA FOODS',
    branchName: 'Wonghikal',
    headerText: 'Linga Foods - Wonghikal',
    address: 'LINGA FOODS, No. 1540, Vellore Main Road, Wonghikal, Tiruvannamalai, Tamil Nadu 606604',
    phone: '91234400635',
    email: '',
    gstin: '37AAFP4128L1ZI',
    fssai: 'FSSAI: 22426260001195',
    footerNote: 'Thank You For Visiting Us!',
    paperSize: '80mm',
    density: 'Compact',
    toggles: {
      logo: false,
      restaurantName: true,
      branchName: true,
      headerText: false,
      address: true,
      phone: true,
      email: false,
      gstin: true,
      fssai: true,
      invoiceNo: true,
      dateAndTime: true,
      orderId: true,
      tokenNumber: true,
      orderType: true,
      customerName: true,
      customerMobile: true,
      itemNameQtyAmt: true,
      itemRate: true,
      variants: true,
      itemNotes: true,
      discount: true,
      totalTax: true,
      taxBreakdown: true,
      paymentMethod: true,
      paymentReference: false,
      footerText: true
    }
  });

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editForm, setEditForm] = useState(profileData);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [orderNote, setOrderNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [savingOrderNotes, setSavingOrderNotes] = useState(false);

  const knownOrderIdsRef = useRef(new Set());
  const hasLoadedOrdersRef = useRef(false);

  // Keyboard navigation & focus management refs
  const profileMenuRef = useRef(null);
  const profileButtonRef = useRef(null);
  const profileMenuItemRefs = useRef([]);
  const navItemRefs = useRef([]);
  const statusTabRefs = useRef([]);
  const orderCardRefs = useRef([]);
  const mainContentRef = useRef(null);
  const detailPanelRef = useRef(null);
  const headerActionsRef = useRef(null);
  const profileModalRef = useRef(null);
  const newOrderPopupRef = useRef(null);
  const lastFocusedBeforeModalRef = useRef(null);

  const openProfileModal = useCallback(() => {
    lastFocusedBeforeModalRef.current = document.activeElement;
    setShowProfileMenu(false);
    setIsEditingProfile(false);
    setShowProfileModal(true);
  }, []);

  const closeProfileModal = useCallback(() => {
    setShowProfileModal(false);
    setIsEditingProfile(false);
    const target = lastFocusedBeforeModalRef.current;
    if (target && typeof target.focus === 'function') {
      window.setTimeout(() => target.focus(), 0);
    }
  }, []);

  const closeNewOrderPopup = useCallback(() => {
    setNewOrderPopup(null);
    const target = lastFocusedBeforeModalRef.current;
    if (target && typeof target.focus === 'function') {
      window.setTimeout(() => target.focus(), 0);
    }
  }, []);

  const timeAgo = (value, now) => {
    const d = parseOrderDate(value);
    if (!d) return { text: String(value || ''), mins: null };
    const mins = Math.floor((now - d.getTime()) / 60000);
    if (mins < 0 || mins > 60 * 24 * 7) return { text: String(value || ''), mins: null };
    if (mins < 1) return { text: t('justNow'), mins };
    if (mins < 60) return { text: `${mins} ${t('minAgo')}`, mins };
    if (mins < 1440) return { text: `${Math.floor(mins / 60)} ${t('hrAgo')}`, mins };
    return { text: `${Math.floor(mins / 1440)} ${t('daysAgo')}`, mins };
  };

  useEffect(() => {
    setOrderNote(getOrderNote(selectedOrder));
    setNoteOpen(false);
  }, [selectedOrder?.orderId]);

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const fetchHeaderData = () => {
    fetch(`${API_BASE_URL}/api/v1/restaurants/email/${loggedInEmail}`)
      .then(res => res.json())
      .then(data => {
        if (data) {
          if (data.receiptConfig) {
            let parsedCfg = data.receiptConfig;
            if (typeof parsedCfg === 'string') {
              try { parsedCfg = JSON.parse(parsedCfg); } catch (e) { parsedCfg = {}; }
            }
            setReceiptConfig(prev => ({
              ...prev,
              ...parsedCfg,
              toggles: {
                ...(prev.toggles || {}),
                ...(parsedCfg.toggles || {})
              }
            }));
          }

          if (data.areasAndTables) {
            let parsedAreas = data.areasAndTables;
            if (typeof parsedAreas === 'string') {
              try { parsedAreas = JSON.parse(parsedAreas); } catch (e) {}
            }

            if (parsedAreas && parsedAreas.areas) {
              let allTables = [];
              parsedAreas.areas.forEach(area => {
                if (area.tables) {
                  allTables = allTables.concat(area.tables);
                }
              });

              if (allTables.length > 0) {
                const open = allTables.filter(t => (t.status || 'Available') === 'Available').length;
                const occupied = allTables.filter(t => (t.status || 'Available') === 'Occupied').length;
                const billing = allTables.filter(t => t.status === 'Billing' || t.status === 'Ready to Pay').length;
                setTableStats({ open, total: allTables.length, occupied, billing });
              }
            }
          }
        }
      })
      .catch(err => console.log("Table stats sync note:", err));

    fetch(`${API_BASE_URL}/api/v1/menu?email=${loggedInEmail}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const paused = data.filter(i => i.status === 'PAUSED').length;
          setPausedCount(paused);
        }
      })
      .catch(err => console.log("Paused items sync note:", err));
  };

  useEffect(() => {
    fetchHeaderData();
    const interval = setInterval(fetchHeaderData, 4000);
    return () => clearInterval(interval);
  }, [loggedInEmail]);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/v1/restaurants/email/${loggedInEmail}`)
      .then(res => {
        if (!res.ok) throw new Error('Profile not found');
        return res.json();
      })
      .then(data => {
        if (data) {
          setIsProfileFallback(false);
          const fetchedId = data.restaurantId || data.restaurant_id || data.id;
          if (fetchedId) setRestaurantId(fetchedId);
          if (data.receiptConfig) {
            let parsedCfg = data.receiptConfig;
            if (typeof parsedCfg === 'string') {
              try { parsedCfg = JSON.parse(parsedCfg); } catch (e) { parsedCfg = {}; }
            }
            setReceiptConfig(prev => ({
              ...prev,
              ...parsedCfg,
              toggles: {
                ...(prev.toggles || {}),
                ...(parsedCfg.toggles || {})
              }
            }));
          }
          const fetched = {
            businessName: data.businessName || data.business_name || FALLBACK_RESTAURANT_PROFILE.businessName,
            ownerName: data.ownerName || data.owner_name || FALLBACK_RESTAURANT_PROFILE.ownerName,
            email: loggedInEmail,
            phone: data.phoneNumber || data.phone_number || FALLBACK_RESTAURANT_PROFILE.phone,
            whatsappNumber: data.whatsappNumber || data.whatsapp_number || FALLBACK_RESTAURANT_PROFILE.whatsappNumber
          };
          setProfileData(fetched);
          setEditForm(fetched);
        }
      })
      .catch(err => {
        console.log("Profile offline/fallback active:", err);
        setIsProfileFallback(true);
      });
  }, [loggedInEmail]);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/v1/orders?email=${loggedInEmail}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    })
      .then(async res => {
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Server status ${res.status}: ${errText}`);
        }
        const text = await res.text();
        return text ? JSON.parse(text) : [];
      })
      .then(data => {
        let orderList = Array.isArray(data) ? data : [];
        setIsOrdersFallback(false);

               const onlineOnlyList = orderList.filter(o => {
          const ch = String(o.channel || '').toUpperCase();
          const type = String(o.orderType || o.order_type || '').toUpperCase();
          if (
            ch.includes('COUNTER') ||
            ch.includes('POS') ||
            ch.includes('WALK-IN') ||
            ch === 'QR_TABLE' ||
            type === 'DINE-IN' ||
            type === 'DINE_IN'
          ) {
            return false;
          }
          return true;
        });

        const formattedOrders = onlineOnlyList.map((o, index) => {
          const rawItems = o.items || o.orderItems || [];
          const mappedItems = rawItems.map(i => {
            const rawPrice = i.unitPrice ?? i.unit_price ?? i.price ?? 150.00;
            const taxRate = i.taxRate ?? 5;
            const localizedName = getLocalizedField(i, 'itemName') || getLocalizedField(i, 'name') || i.itemName || i.item_name || i.name || t('defaultFoodItem');
            const localizedDesc = getLocalizedField(i, 'itemDescription') || getLocalizedField(i, 'description') || i.itemDescription || i.item_description || '';
            return {
              name: localizedName,
              qty: i.quantity || i.qty || 1,
              price: Number(rawPrice),
              taxRate: Number(taxRate),
              desc: localizedDesc
            };
          });

          const resolvedOrderId = o.orderId || o.order_id || o.id;
          const resolvedDisplayId = o.displayId || o.display_id || resolvedOrderId || `#KO01/00000${index + 1}`;
          const istTimestamp = o.timestamp || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

          const subtotalCalc = mappedItems.length > 0
            ? mappedItems.reduce((acc, it) => acc + (it.price * it.qty), 0)
            : (o.subtotal || 500.00);

          const taxCalc = mappedItems.length > 0
            ? mappedItems.reduce((acc, it) => acc + ((it.price * it.qty * it.taxRate) / 100), 0)
            : (subtotalCalc * 0.05);

          const totalCalc = Math.round(subtotalCalc + taxCalc);

          return {
            id: resolvedDisplayId,
            orderId: resolvedOrderId,
            customer: o.customerName || o.customer_name || t('valuedCustomer'),
            time: istTimestamp,
            timestamp: istTimestamp,
            status: o.status || 'New',
            type: o.orderType || o.order_type || 'Delivery',
            channel: o.channel || 'WhatsApp',
            items: mappedItems.length > 0 ? mappedItems : [{ name: t('orderMeal'), qty: 1, price: 200.00, taxRate: 5, desc: '' }],
            address: o.deliveryAddress || o.delivery_address || 'MG Road, Bengaluru',
            phone: o.customerPhone || o.customer_phone || '9876543210',
            customerRequest: getOrderNote(o),
            subtotal: subtotalCalc,
            totalTax: taxCalc,
            total: totalCalc
          };
        });

        if (hasLoadedOrdersRef.current) {
          const freshOrders = formattedOrders.filter(
            o => !knownOrderIdsRef.current.has(o.orderId) && ['New', 'Accepted'].includes(o.status)
          );
          if (freshOrders.length > 0) {
            playNotificationChime();
            lastFocusedBeforeModalRef.current = document.activeElement;
            setNewOrderPopup(freshOrders[0]);
          }
        }
        hasLoadedOrdersRef.current = true;
        knownOrderIdsRef.current = new Set(formattedOrders.map(o => o.orderId));

        setOrders(formattedOrders);
        if (formattedOrders.length > 0) {
          setSelectedOrder(current =>
            current ? (formattedOrders.find(o => o.orderId === current.orderId) || current) : formattedOrders[0]
          );
        }
        setLoadingOrders(false);
      })
      .catch(err => {
        console.error("❌ FETCH FAILED:", err);
        setIsOrdersFallback(true);
        setLoadingOrders(false);
      });
  }, [loggedInEmail, refreshTick, getLocalizedField, t]);

  useEffect(() => {
    const id = setInterval(() => setRefreshTick(t => t + 1), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const unlock = () => {
      unlockNotificationAudio();
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Profile dropdown focus, Escape & outside-click handling
  useEffect(() => {
    if (!showProfileMenu) return undefined;
    window.setTimeout(() => {
      profileMenuItemRefs.current[0]?.focus();
    }, 0);

    const onPointerDown = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) setShowProfileMenu(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowProfileMenu(false);
        profileButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showProfileMenu]);

  // Modal Tab focus trap, Arrow navigation & Escape handling
  useEffect(() => {
    const activeModal = showProfileModal
      ? profileModalRef.current
      : newOrderPopup
        ? newOrderPopupRef.current
        : null;

    if (!activeModal) return undefined;

    const focusables = getVisibleFocusable(activeModal);
    if (focusables.length > 0) {
      window.setTimeout(() => focusables[0].focus(), 0);
    }

    const handleModalKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showProfileModal) closeProfileModal();
        else if (newOrderPopup) closeNewOrderPopup();
        return;
      }

      const items = getVisibleFocusable(activeModal);
      if (items.length === 0) return;

      if (e.key === 'Tab') {
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !activeModal.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !activeModal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (!isTextEntryElement(e.target)) {
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          items[(idx + 1 + items.length) % items.length]?.focus();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[(idx - 1 + items.length) % items.length]?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleModalKeyDown);
    return () => document.removeEventListener('keydown', handleModalKeyDown);
  }, [showProfileModal, isEditingProfile, newOrderPopup, closeProfileModal, closeNewOrderPopup]);

  // Global Escape for expanded mobile sidebar
  useEffect(() => {
    if (!isNavExpanded) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !showProfileModal && !newOrderPopup && !showProfileMenu) {
        setIsNavExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isNavExpanded, showProfileModal, newOrderPopup, showProfileMenu]);

  // Track phone-size screens (<= 680px)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 680px)');
    const onChange = (e) => {
      setIsMobile(e.matches);
      if (e.matches) setIsNavExpanded(false);
      else setMobileDetailOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Phone back button closes the full-page order detail instead of leaving the app
  useEffect(() => {
    if (!isMobile || !mobileDetailOpen) return undefined;
    window.history.pushState({ orderDetail: true }, '');
    const onPop = () => setMobileDetailOpen(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isMobile, mobileDetailOpen]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    fetch(`${API_BASE_URL}/api/v1/restaurants/${restaurantId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessName: editForm.businessName,
        ownerName: editForm.ownerName,
        phoneNumber: editForm.phone,
        whatsappNumber: editForm.whatsappNumber,
        email: loggedInEmail
      })
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to update profile on server');
        return res.json();
      })
      .then(updated => {
        setIsProfileFallback(false);
        const savedProfile = {
          ...profileData,
          businessName: updated.businessName || editForm.businessName,
          ownerName: updated.ownerName || editForm.ownerName,
          phone: updated.phoneNumber || updated.phone_number || editForm.phone,
          whatsappNumber: updated.whatsappNumber || updated.whatsapp_number || editForm.whatsappNumber
        };
        setProfileData(savedProfile);
        setEditForm(savedProfile);
        closeProfileModal();
        showToast(t('profileSavedToast'));
      })
      .catch(err => {
        showToast(`${t('profileErrorToast')}: ${err.message}`, 'error');
      });
  };

  const updateOrderStatus = (targetId, currentStatus) => {
    let nextStatus = 'Accepted';
    if (currentStatus === 'New') nextStatus = 'Accepted';
    else if (currentStatus === 'Accepted') nextStatus = 'Preparing';
    else if (currentStatus === 'Preparing') nextStatus = 'Ready';
    else if (currentStatus === 'Ready') nextStatus = 'Picked Up';
    else return;

    const updatedList = orders.map(o => (o.orderId === targetId || o.id === targetId) ? { ...o, status: nextStatus } : o);
    setOrders(updatedList);
    const found = updatedList.find(o => o.orderId === targetId || o.id === targetId);
    if (found) setSelectedOrder(found);

    fetch(`${API_BASE_URL}/api/v1/orders/${targetId}/status?status=${encodeURIComponent(nextStatus)}`, {
      method: 'PUT'
    }).catch(err => console.log("Status sync warning:", err));
  };

  const rejectOrder = (targetId) => {
    const nextStatus = 'Rejected';
    const updatedList = orders.map(o =>
      (o.orderId === targetId || o.id === targetId) ? { ...o, status: nextStatus } : o
    );
    setOrders(updatedList);
    const found = updatedList.find(o => o.orderId === targetId || o.id === targetId);
    if (found) setSelectedOrder(found);

    fetch(`${API_BASE_URL}/api/v1/orders/${targetId}/status?status=${encodeURIComponent(nextStatus)}`, {
      method: 'PUT'
    })
      .then(() => showToast(tr('orderRejectedToast', 'Order rejected'), 'error'))
      .catch(err => console.log("Reject sync warning:", err));
  };

  const getNextActionLabel = (status) => {
    switch (status) {
      case 'New': return t('actionAcceptOrder');
      case 'Accepted': return t('actionStartPreparing');
      case 'Preparing': return t('actionMarkReady');
      case 'Ready': return t('actionCompleteHandOver');
      default: return t('statusCompleted');
    }
  };

  const getNavTabLabel = (tab) => {
    const map = {
      'Online Orders': t('navOnlineOrders'),
      'Counter POS': t('navCounterPos'),
      'Tables': t('navTables'),
      'Kitchen': t('navKitchen'),
      'Menu': t('navMenu'),
      'Reports': t('navReports'),
      'Promotions': t('navPromotions'),
      'Customers': t('navCustomers'),
      'Complaints': t('navComplaints'),
      'Gallery': t('navGallery'),
      'Settings': t('navSettings')
    };
    return map[tab] || tab;
  };

  const orderStatusTabs = ['New', 'Accepted', 'Preparing', 'Ready', 'Picked Up', 'Rejected'];

  // On phones the status tabs are one swipeable row: keep the selected tab in view
  useEffect(() => {
    if (!isMobile) return;
    const idx = orderStatusTabs.indexOf(statusFilter);
    statusTabRefs.current[idx]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [isMobile, statusFilter]);

  const filteredOrders = orders.filter(order => {
    const matchesStatus = statusFilter === 'All' || order.status.toLowerCase() === statusFilter.toLowerCase();
    const query = orderSearch.trim().toLowerCase();
    const matchesSearch = !query || [order.customer, order.id, order.phone]
      .some(value => String(value || '').toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });

  const handleEnableAlerts = async () => {
    if (!('Notification' in window)) {
      setAlertsEnabled(false);
      showToast(t('alertsNotSupported'), 'error');
      return;
    }
    const permission = Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission;
    setAlertsEnabled(permission === 'granted');
    if (permission === 'granted') {
      showToast(t('alertsEnabledToast'));
    }
  };

  const isFieldOn = (key, defVal = true) => {
    if (receiptConfig.toggles && receiptConfig.toggles[key] !== undefined) {
      return receiptConfig.toggles[key];
    }
    return receiptConfig[key] !== undefined ? receiptConfig[key] : defVal;
  };

  const handlePrintReceipt = () => {
    if (!selectedOrder) return;

    const printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      showToast(t('popupBlockedToast'), 'error');
      return;
    }

    const density = receiptConfig.density || 'Compact';
    const paperSize = receiptConfig.paperSize || '80mm';

    const itemsHtml = selectedOrder.items.map(it => `
      <div style="margin-bottom: 6px;">
        <div style="display: flex; justify-content: space-between; font-weight: bold;">
          <span>${it.qty}x ${it.name}</span>
          <span>₹${(it.price * it.qty).toFixed(2)}</span>
        </div>
        ${isFieldOn('itemRate', true) ? `<div style="font-size: 9px; color: #555;">${t('receiptRate')}: ₹${it.price} (${it.taxRate || 5}% ${t('receiptTaxShort')})</div>` : ''}
        ${isFieldOn('itemNotes', true) && it.desc ? `<div style="font-size: 9px; color: #b45309; font-style: italic;"> • ${it.desc}</div>` : ''}
      </div>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>${t('receiptTitlePrefix')} - ${selectedOrder.id}</title>
          <style>
            body { font-family: monospace; padding: 16px; color: #000; background: #fff; width: ${paperSize === '58mm' ? '58mm' : '80mm'}; margin: 0 auto; font-size: ${density === 'Compact' ? '10px' : '12px'}; line-height: 1.4; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .line { border-top: 1px dashed #000; margin: 8px 0; }
            .flex { display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          ${isFieldOn('logo', false) && receiptConfig.logoUrl ? `<div class="center" style="margin-bottom: 6px;"><img src="${receiptConfig.logoUrl}" style="max-width: 50%; max-height: 45px; filter: grayscale(1);" /></div>` : ''}
          ${isFieldOn('headerText', false) && receiptConfig.headerText ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.headerText}</div>` : ''}
          ${isFieldOn('restaurantName', true) ? `<div class="center bold" style="font-size: 14px;">${(receiptConfig.restaurantName || 'RESTAURANT').toUpperCase()}</div>` : ''}
          ${isFieldOn('branchName', true) && receiptConfig.branchName ? `<div class="center" style="font-size: 11px;">${receiptConfig.branchName}</div>` : ''}
          ${isFieldOn('address', true) && receiptConfig.address ? `<div class="center" style="font-size: 10px; color: #333; margin: 3px 0; white-space: pre-line;">${receiptConfig.address}</div>` : ''}
          ${isFieldOn('phone', true) && receiptConfig.phone ? `<div class="center" style="font-size: 10px; color: #333;">${t('receiptPhoneShort')}: ${receiptConfig.phone}</div>` : ''}
          ${isFieldOn('email', false) && receiptConfig.email ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.email}</div>` : ''}
          ${isFieldOn('gstin', true) && receiptConfig.gstin ? `<div class="center" style="font-size: 10px; color: #333;">GSTIN: ${receiptConfig.gstin}</div>` : ''}
          ${isFieldOn('fssai', true) && receiptConfig.fssai ? `<div class="center" style="font-size: 10px; color: #333; margin-bottom: 6px;">${receiptConfig.fssai}</div>` : ''}

          <div class="line"></div>
          ${isFieldOn('invoiceNo', true) ? `<div><strong>${t('receiptNo')}:</strong> ${selectedOrder.id}</div>` : ''}
          ${isFieldOn('orderId', true) ? `<div><strong>${t('receiptOrderId')}:</strong> ${selectedOrder.orderId || selectedOrder.id}</div>` : ''}
          ${isFieldOn('orderType', true) ? `<div><strong>${t('receiptType')}:</strong> ${translateDbValue(selectedOrder.type)} (${translateDbValue(selectedOrder.channel)})</div>` : ''}
          ${isFieldOn('dateAndTime', true) ? `<div><strong>${t('receiptDate')}:</strong> ${selectedOrder.time}</div>` : ''}
          ${isFieldOn('customerName', true) && selectedOrder.customer ? `<div><strong>${t('receiptCustomer')}:</strong> ${selectedOrder.customer}</div>` : ''}
          ${isFieldOn('customerMobile', true) && selectedOrder.phone ? `<div><strong>${t('receiptMobile')}:</strong> ${selectedOrder.phone}</div>` : ''}
          ${isFieldOn('address', true) && selectedOrder.address ? `<div><strong>${t('receiptDeliveryAddress')}:</strong> ${selectedOrder.address}</div>` : ''}
          ${selectedOrder.customerRequest ? `<div><strong>${t('receiptNote')}:</strong> <span style="color: #b45309; font-weight: bold;">${selectedOrder.customerRequest}</span></div>` : ''}

          <div class="line"></div>
          <div class="bold" style="margin-bottom: 6px;">${t('receiptItemsHeading')}:</div>
          ${itemsHtml}

          <div class="line"></div>
          <div class="flex"><span>${t('subtotal')}:</span><span>₹${selectedOrder.subtotal.toFixed(2)}</span></div>
          ${isFieldOn('discount', true) && selectedOrder.discount ? `<div class="flex"><span>${t('discount')}:</span><span>-₹${Number(selectedOrder.discount).toFixed(2)}</span></div>` : ''}

          ${isFieldOn('totalTax', true) && !isFieldOn('taxBreakdown', true) ? `<div class="flex"><span>${t('totalTax')}:</span><span>₹${(selectedOrder.totalTax || (selectedOrder.subtotal * 0.05)).toFixed(2)}</span></div>` : ''}
          ${isFieldOn('totalTax', true) && isFieldOn('taxBreakdown', true) ? `
            <div class="flex"><span>CGST (2.5%):</span><span>₹${((selectedOrder.totalTax || (selectedOrder.subtotal * 0.05)) / 2).toFixed(2)}</span></div>
            <div class="flex"><span>SGST (2.5%):</span><span>₹${((selectedOrder.totalTax || (selectedOrder.subtotal * 0.05)) / 2).toFixed(2)}</span></div>
          ` : ''}

          <div class="flex bold" style="font-size: 13px; margin-top: 6px;"><span>${t('totalUpper')}:</span><span>₹${Number(selectedOrder.total).toFixed(2)}</span></div>

          <div class="line"></div>
          ${isFieldOn('paymentMethod', true) ? `<div><strong>${t('receiptPayment')}:</strong> ${t('paidOnline')} / ${translateDbValue(selectedOrder.channel)}</div>` : ''}

          <div class="line"></div>
          ${isFieldOn('footerText', true) && receiptConfig.footerNote ? `<div class="center" style="font-size: 10px; white-space: pre-line; margin-top: 6px;">${receiptConfig.footerNote}</div>` : ''}

          <script>
            window.onload = function() {
              window.print();
              window.close();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const saveOrderNotes = async () => {
    if (!selectedOrder?.orderId) return;
    setSavingOrderNotes(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/orders/${selectedOrder.orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerRequest: orderNote.trim() })
      });
      if (!response.ok) throw new Error(`Server status ${response.status}`);

      const updatedOrder = {
        ...selectedOrder,
        customerRequest: orderNote.trim()
      };
      setOrders(current => current.map(order =>
        order.orderId === selectedOrder.orderId ? { ...order, ...updatedOrder } : order
      ));
      setSelectedOrder(updatedOrder);
      showToast(t('notesSavedToast'));
    } catch (error) {
      console.error('Failed to save order notes:', error);
      showToast(`${t('notesErrorToast')}: ${error.message}`, 'error');
    } finally {
      setSavingOrderNotes(false);
    }
  };

  // Keyboard handlers for regions
  const handleSidebarKeyDown = (e, idx, tab) => {
    const count = visibleNavTabs.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (idx + 1) % count;
      navItemRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (idx - 1 + count) % count;
      navItemRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      navItemRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      navItemRefs.current[count - 1]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveTab(tab);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const mainFocusable = getVisibleFocusable(mainContentRef.current);
      mainFocusable[0]?.focus();
    }
  };

  const handleHeaderActionsKeyDown = (e) => {
    if (showProfileMenu || isTextEntryElement(e.target)) return;
    const buttons = getVisibleFocusable(headerActionsRef.current).filter(
      el => !profileMenuRef.current?.querySelector('.profileMenu')?.contains(el)
    );
    const idx = buttons.indexOf(document.activeElement);
    if (idx === -1) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      buttons[(idx + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'ArrowDown' && document.activeElement === profileButtonRef.current) {
      e.preventDefault();
      setShowProfileMenu(true);
    }
  };

  const handleProfileMenuKeyDown = (e, idx) => {
    const items = profileMenuItemRefs.current.filter(Boolean);
    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const selectStatusTab = (status) => {
    setStatusFilter(status);
    const matchingOrders = orders.filter(order => order.status.toLowerCase() === status.toLowerCase());
    if (matchingOrders.length > 0) setSelectedOrder(matchingOrders[0]);
  };

  const handleStatusTabKeyDown = (e, idx) => {
    const count = orderStatusTabs.length;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % count;
      selectStatusTab(orderStatusTabs[next]);
      statusTabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + count) % count;
      selectStatusTab(orderStatusTabs[prev]);
      statusTabRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectStatusTab(orderStatusTabs[0]);
      statusTabRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      selectStatusTab(orderStatusTabs[count - 1]);
      statusTabRefs.current[count - 1]?.focus();
    } else if (e.key === 'ArrowDown') {
      if (orderCardRefs.current[0]) {
        e.preventDefault();
        orderCardRefs.current[0].focus();
        if (filteredOrders[0]) setSelectedOrder(filteredOrders[0]);
      }
    }
  };

  const handleOrderCardKeyDown = (e, idx, order) => {
    if (e.target !== e.currentTarget) {
      // Allow ArrowLeft/ArrowRight between buttons inside the card footer
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !isTextEntryElement(e.target)) {
        const cardButtons = Array.from(e.currentTarget.querySelectorAll('button:not([disabled])'));
        const bIdx = cardButtons.indexOf(e.target);
        if (bIdx !== -1 && cardButtons.length > 1) {
          e.preventDefault();
          const nextBtn =
            e.key === 'ArrowRight'
              ? cardButtons[(bIdx + 1) % cardButtons.length]
              : cardButtons[(bIdx - 1 + cardButtons.length) % cardButtons.length];
          nextBtn?.focus();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.focus();
      }
      return;
    }

    const totalCards = filteredOrders.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (idx + 1) % totalCards;
      setSelectedOrder(filteredOrders[nextIdx]);
      orderCardRefs.current[nextIdx]?.focus();
      orderCardRefs.current[nextIdx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (idx - 1 + totalCards) % totalCards;
      setSelectedOrder(filteredOrders[prevIdx]);
      orderCardRefs.current[prevIdx]?.focus();
      orderCardRefs.current[prevIdx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedOrder(filteredOrders[0]);
      orderCardRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const lastIdx = totalCards - 1;
      setSelectedOrder(filteredOrders[lastIdx]);
      orderCardRefs.current[lastIdx]?.focus();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedOrder(order);
      const detailFocusables = getVisibleFocusable(detailPanelRef.current);
      if (detailFocusables.length > 0) {
        detailFocusables[0].focus();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const activeNavIdx = Math.max(0, visibleNavTabs.indexOf(activeTab));
      navItemRefs.current[activeNavIdx]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedOrder(order);
      const cardBtn = e.currentTarget.querySelector('button.cardAction, button.cardReject');
      if (selectedOrder?.orderId === order.orderId && cardBtn) {
        cardBtn.focus();
      }
    }
  };

  const handleDetailPanelKeyDown = (e) => {
    if (isTextEntryElement(e.target)) return;
    const focusables = getVisibleFocusable(detailPanelRef.current);
    const idx = focusables.indexOf(document.activeElement);
    if (idx === -1) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      focusables[(idx + 1) % focusables.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusables[(idx - 1 + focusables.length) % focusables.length]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (idx === 0) {
        const selectedIdx = filteredOrders.findIndex(o => o.orderId === selectedOrder?.orderId);
        const cardEl = orderCardRefs.current[selectedIdx >= 0 ? selectedIdx : 0];
        if (cardEl) {
          cardEl.focus();
          return;
        }
      }
      focusables[(idx - 1 + focusables.length) % focusables.length]?.focus();
    }
  };

  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const tmr = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(tmr);
  }, []);
  const countByStatus = (s) => orders.filter(o => o.status.toLowerCase() === s.toLowerCase()).length;
  const tablePct = tableStats.total ? Math.round((tableStats.occupied / tableStats.total) * 100) : 0;

  const ownerInitials = String(profileData.ownerName || 'A')
    .split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'A';

  return (
    <div className="dashRoot" style={styles.container}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

        .dashRoot {
          --brand: #1b7652;
          --brand-d: #10593c;
          --brand-l: #2f9468;
          --brand-tint: #d5f0e3;
          --brand-wash: #eefaf3;
          --brand-line: #a7e0c4;
          --deep: #0b4a30;
          --deep-2: #083d28;
          --gold: #d97706; --gold-l: #fbbf24; --ink: #0f172a;
          --line: #e2e8f0; --muted: #64748b; --icon: #64748b;
          --page: #eef3f8;
          --ui-scale: .9;
          --sp-1: 8px; --sp-2: 12px; --sp-3: 16px; --sp-4: 24px;
          --ease: cubic-bezier(.22, .8, .3, 1);
          --shadow-sm: 0 1px 3px rgba(15,23,42,.06);
          --shadow-md: 0 8px 22px rgba(15,23,42,.10);
          font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
          -webkit-tap-highlight-color: transparent;
        }
        .dashRoot button, .dashRoot input, .dashRoot textarea { font-family: inherit; }

        @keyframes dFadeUp   { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes dFadeIn   { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dSlideLeft{ from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }
        @keyframes dSlideRight{from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: none; } }
        @keyframes dPop      { 0% { opacity: 0; transform: scale(.86) translateY(10px); } 70% { transform: scale(1.03); } 100% { opacity: 1; transform: none; } }
        @keyframes dMenu     { from { opacity: 0; transform: translateY(-8px) scale(.98); } to { opacity: 1; transform: none; } }
        @keyframes dToast    { from { opacity: 0; transform: translateY(24px) scale(.96); } to { opacity: 1; transform: none; } }
        @keyframes dPulse    { 0% { box-shadow: 0 0 0 0 rgba(27,118,82,.45); } 70% { box-shadow: 0 0 0 9px rgba(27,118,82,0); } 100% { box-shadow: 0 0 0 0 rgba(27,118,82,0); } }
        @keyframes dRing     { 0%,100% { transform: rotate(0); } 15% { transform: rotate(16deg); } 30% { transform: rotate(-14deg); } 45% { transform: rotate(10deg); } 60% { transform: rotate(-6deg); } }
        @keyframes dShimmer  { from { background-position: 200% 0; } to { background-position: -200% 0; } }
        @keyframes dFloat    { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes dLive     { 0% { box-shadow: 0 0 0 0 rgba(74,222,128,.7); } 70% { box-shadow: 0 0 0 7px rgba(74,222,128,0); } 100% { box-shadow: 0 0 0 0 rgba(74,222,128,0); } }
        @keyframes dLate     { 0%, 100% { box-shadow: 0 2px 12px rgba(15,23,42,.05); } 50% { box-shadow: 0 0 14px 2px rgba(245,158,11,.4); } }
        @keyframes dBadge    { 0%, 100% { box-shadow: 0 0 0 0 rgba(251,191,36,.7); } 50% { box-shadow: 0 0 10px 2px rgba(251,191,36,.7); } }
        @keyframes dBlink    { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }

        .dashRoot .dashboardSidebar { animation: dSlideLeft .5s var(--ease) both; }
        .dashRoot .header           { animation: dFadeUp .5s var(--ease) .05s both; }
        .dashRoot .ordersHero       { animation: dFadeUp .5s var(--ease) .12s both; }
        .dashRoot .moduleFade       { animation: dFadeIn .35s var(--ease) both; }

        .dashRoot button, .dashRoot li, .dashRoot a, .dashRoot input, .dashRoot textarea,
        .dashRoot .orderSummary, .dashRoot .statusTab {
          transition: transform .2s var(--ease), box-shadow .2s var(--ease), background-color .2s var(--ease),
                      border-color .2s var(--ease), color .2s var(--ease), opacity .2s var(--ease);
        }
        .dashRoot button:active { transform: scale(.97) !important; }
        .dashRoot :focus-visible { outline: 3px solid #2563eb !important; outline-offset: 2px; }

        .dashboardSidebar { position: relative; overflow: hidden; height: 100% !important; transition: width .3s var(--ease); background-color: #fff !important; border-right: 1px solid #e8eef3; box-shadow: 2px 0 14px rgba(15,23,42,.04); }
        .sidebarToggle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 36px; height: 36px; margin: 10px 0 8px 10px; padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--brand-wash); cursor: pointer; flex: 0 0 auto; }
        .dashboardSidebar > .sidebarToggle { align-self: flex-start; margin-left: 10px; margin-right: auto; }
        .sidebarToggle:hover { background: var(--brand-tint); border-color: var(--brand); transform: scale(1.06); }
        .sidebarToggle span { display: block; width: 16px; height: 2px; border-radius: 2px; background: #334155; transition: background .2s; }
        .sidebarToggle:hover span { background: var(--brand); }
        .sidebarNavLinks { display: flex; flex-direction: column; align-items: stretch; flex: 1 1 0 !important; min-height: 0; overflow: hidden !important; justify-content: space-evenly !important; padding: 4px 0 !important; gap: 0 !important; }
        .dashboardSidebarExpanded .brandBox { display: flex !important; }
        .navItem { position: relative; display: flex; align-items: center; justify-content: center !important; flex: 1 1 0; min-height: 0 !important; max-height: 50px; height: auto !important; margin: 2px 6px !important; padding: 0 !important; cursor: pointer; border: 1.5px solid transparent; border-radius: 12px; color: #334155; background: transparent; }
        .dashboardSidebarExpanded .navItem { justify-content: flex-start !important; padding: 0 14px !important; }
        .dashboardSidebarExpanded .navItem > span:first-child { width: auto !important; flex: 1; justify-content: flex-start; }
        .dashboardSidebarExpanded .navItem > span:last-child { position: static; margin: 0 0 0 auto; font-size: 11px; }
        .navIcon { display: flex; width: 100%; align-items: center; justify-content: center; gap: 0; }
        .dashboardSidebarExpanded .navIcon { width: auto !important; justify-content: flex-start !important; gap: 12px !important; }
        .navGlyph { display: block; flex: 0 0 24px; width: 24px; height: 24px; color: var(--icon); transition: transform .2s var(--ease), color .2s; }
        .navLabel { display: none; white-space: nowrap; line-height: 22px; font-size: 13px; font-weight: 700; color: #334155; }
        .dashboardSidebarExpanded .navLabel { display: inline; animation: dFadeIn .3s ease both; }
        .navItem:hover { background: var(--brand-wash) !important; }
        .navItem:hover .navGlyph { color: var(--brand); transform: scale(1.12); }
        .navItem:hover .navLabel { color: var(--brand-d); }
        .navItem.navItemActive { background: var(--brand-tint) !important; border-color: #7fcfa6; }
        .navItem.navItemActive .navGlyph { color: var(--brand-d); }
        .navItem.navItemActive .navLabel { color: var(--brand-d); }
        .navBadge { position: absolute; top: 2px; right: 2px; margin: 0 !important; min-width: 18px; text-align: center; background: var(--gold-l) !important; color: #422006 !important; animation: dBadge 1.8s ease-in-out infinite; }
        .dashboardSidebarExpanded .navBadge { position: static; margin-left: auto !important; }
        @media (max-height: 760px) {
          .navGlyph { width: 20px; height: 20px; flex-basis: 20px; }
          .navLabel { font-size: 12px; }
          .sidebarToggle { margin: 6px 0 4px 10px; width: 32px; height: 32px; }
        }

        .header { gap: 20px; box-shadow: 0 1px 0 rgba(15,23,42,.02); }
        .topBrand { display: flex; align-items: center; gap: 10px; min-width: 150px; text-align: left; color: var(--ink); }
        .brandLogo { flex: 0 0 auto; display: block; }
        .topBrand strong { display: block; font-size: 18px; line-height: 1.2; font-weight: 800; letter-spacing: -.01em; color: var(--ink); }
        .topBrand small { display: block; color: var(--muted); font-size: 12px; line-height: 1.4; font-weight: 500; }
        .headerSearch { display: flex; align-items: center; gap: 10px; flex: 1 1 auto; max-width: 560px; min-width: 0; height: 44px; padding: 0 16px; box-sizing: border-box; border: 1px solid #e3eaf0; border-radius: 12px; background: #f6f9fb; color: var(--muted); }
        .headerSearch span { font-size: 17px; line-height: 1; }
        .headerSearch input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 14px; font-weight: 500; }
        .headerSearch input::placeholder { color: #94a3b8; }
        .dashRoot .headerSearch:focus-within { border-color: var(--brand); background: #fff; box-shadow: 0 0 0 3px rgba(27,118,82,.14); }
        .headerSpacer { flex: 1 1 auto; }
        .headerActions { display: flex; align-items: center; gap: var(--sp-2); margin-left: auto; }
        .alertButton { height: 42px; padding: 0 18px; border: 1px solid #e3eaf0; border-radius: 12px; background: #fff; color: #1e293b; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap; }
        .alertButton:hover { background: var(--brand-wash); border-color: var(--brand); color: var(--brand-d); }

        .profileWrap { position: relative; }
        .profileButton { display: flex; align-items: center; gap: 10px; height: 46px; padding: 4px 10px 4px 5px; border: 1px solid transparent; border-radius: 12px; background: #fff; color: #334155; cursor: pointer; }
        .profileButton:hover, .profileButton[aria-expanded="true"] { background: var(--brand-wash); border-color: var(--brand-line); }
        .profileInitials { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 12px; background: linear-gradient(135deg, var(--brand-l), var(--brand-d)); color: #fff; font-size: 14px; font-weight: 800; }
        .profileName { min-width: 68px; text-align: left; }
        .profileName strong { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 700; color: var(--ink); line-height: 1.25; }
        .profileName small { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12px; font-weight: 500; line-height: 1.3; }
        .profileChevron { flex: 0 0 auto; color: var(--icon); transition: transform .25s var(--ease); }
        .profileChevron.open { transform: rotate(180deg); }
        .activeDot { position: absolute; right: -3px; bottom: -3px; width: 11px; height: 11px; border-radius: 50%; background: #22c55e; border: 2px solid #fff; animation: dBlink 1.4s ease-in-out infinite, dLive 2s infinite; }

        .profileMenu { position: absolute; top: calc(100% + 10px); right: 0; z-index: 2000; width: min(280px, calc(100vw - 24px)); padding: 20px 12px 8px; border: 1px solid var(--line); border-radius: 16px; background: #fff; box-shadow: 0 18px 44px rgba(15,23,42,.18); transform-origin: top right; animation: dMenu .22s var(--ease) both; }
        .pmHead { display: flex; flex-direction: column; align-items: center; padding: 0 8px 16px; border-bottom: 1px solid #eef0f6; text-align: center; }
        .pmAvatar { display: grid; place-items: center; width: 64px; height: 64px; margin-bottom: 12px; border-radius: 16px; background: linear-gradient(135deg, var(--brand-l), var(--brand-d)); color: #fff; font-size: 22px; font-weight: 800; box-shadow: 0 8px 18px rgba(27,118,82,.32); }
        .pmName { font-size: 15px; font-weight: 800; color: var(--ink); }
        .pmEmail { max-width: 100%; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--muted); }
        .pmRole { margin-top: 10px; padding: 3px 14px; border-radius: 999px; background: #d5f0e3; color: var(--brand-d); font-size: 11px; font-weight: 700; }
        .pmList { padding-top: 8px; }
        .pmItem { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 12px; border: 0; border-radius: 10px; background: transparent; color: #334155; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; }
        .pmItem svg { flex: 0 0 auto; color: var(--icon); }
        .pmItem:hover { background: var(--brand-wash); }
        .pmItem.active { background: var(--brand-tint); color: var(--brand-d); }
        .pmItem.active svg { color: var(--brand); }
        .pmItem.danger { color: #dc2626; }
        .pmItem.danger svg { color: #dc2626; }
        .pmItem.danger:hover { background: #fef2f2; }
        .pmDivider { height: 1px; margin: 6px 4px; background: #eef0f6; }

        .ordersHero { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 18px 28px; flex-shrink: 0; margin: 18px 18px 16px; padding: 24px 28px; border-radius: 24px; color: #fff; background: linear-gradient(120deg, #10593c 0%, #0d4d33 52%, #083d28 100%); box-shadow: 0 14px 32px rgba(16,89,60,.22); }
        .heroLeft { min-width: 0; }
        .ordersHero h1 { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin: 0; font-size: 30px; line-height: 1.15; font-weight: 800; letter-spacing: -.02em; color: #fff; }
        .liveTag { display: inline-flex; align-items: center; gap: 7px; padding: 4px 12px; border-radius: 999px; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.18); color: #d1fae5; font-size: 12px; font-weight: 600; letter-spacing: 0; }
        .liveDot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #4ade80; animation: dLive 1.8s infinite; }
        .heroSub { margin: 8px 0 0; font-size: 14px; font-weight: 500; color: rgba(255,255,255,.78); }
        .heroStats { display: flex; align-items: stretch; flex-wrap: wrap; gap: 12px; }
        .heroTile { min-width: 128px; padding: 16px 20px; box-sizing: border-box; border-radius: 16px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.12); backdrop-filter: blur(4px); }
        .heroTile b { display: block; font-size: 28px; line-height: 1.1; font-weight: 700; color: #fff; }
        .heroTile small { display: block; margin-top: 6px; font-size: 13px; font-weight: 500; color: rgba(255,255,255,.72); }
        .heroTile.tablesTile { min-width: 210px; display: flex; flex-direction: column; justify-content: center; gap: 10px; cursor: pointer; }
        .heroTile.tablesTile:hover { background: rgba(255,255,255,.16); }
        .heroTile.tablesTile span { font-size: 13px; font-weight: 500; color: rgba(255,255,255,.85); }
        .dashRoot .tblProg { width: 100%; height: 7px; border-radius: 5px; background: rgba(255,255,255,.22); overflow: hidden; }
        .dashRoot .tblProg i { display: block; height: 100%; border-radius: 5px; background: linear-gradient(90deg, #f5b301, #fbbf24); transition: width .6s var(--ease); }

        .tabsRow { display: flex; align-items: center; gap: 10px; flex-shrink: 0; margin-bottom: 12px; }
        .statusTabs { display: flex; align-items: center; gap: 6px; flex: 1 1 auto; min-width: 0; overflow-x: auto; padding: 4px 2px; scrollbar-width: none; }
        .statusTabs::-webkit-scrollbar { display: none; }
        .statusTab { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; padding: 10px 14px; background: transparent; border: 0; border-radius: 14px; font-size: 13px; font-weight: 600; color: #475569; cursor: pointer; }
        .tabDot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
        .statusTab:hover { background: rgba(255,255,255,.7); }
        .statusTab.selected { color: var(--ink); background: #fff; font-weight: 700; box-shadow: 0 4px 14px rgba(15,23,42,.08); }
        .dashRoot .statusTab .cnt { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 11px; background: rgba(15,23,42,.06); color: #334155; font-size: 12px; font-weight: 700; }
        .dashRoot .statusTab.selected .cnt { background: #eef2f7; }
        .listTools { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
        .listTools > button { height: 38px; border: 1px solid #e3eaf0; border-radius: 12px; background: #fff; color: var(--ink); font-weight: 700; cursor: pointer; }
        .listTools .refreshBtn { width: 38px; font-size: 18px; display: grid; place-items: center; }
        .listTools .refreshBtn:hover { border-color: var(--brand); color: var(--brand); transform: rotate(40deg); }
        .listTools .managePaused { display: flex; align-items: center; gap: 8px; padding: 0 12px; border-color: #fecaca; color: #dc2626; font-size: 12px; font-weight: 700; white-space: nowrap; }
        .listTools .managePaused b { background: #fef2f2; color: #dc2626; border-radius: 6px; padding: 1px 6px; border: 1px solid #fca5a5; font-weight: 800; }

        .dashRoot .scrollCards { padding: 4px 8px 18px 2px !important; gap: 16px !important; scrollbar-width: thin; scrollbar-color: #a7e0c4 transparent; }
        .orderSummary { position: relative; overflow: hidden; padding: 0 0 18px !important; border: 1.5px solid #e6edf2 !important; border-radius: 20px !important; background: #fff !important; box-shadow: 0 2px 12px rgba(15,23,42,.05); animation: dFadeUp .45s var(--ease) both; }
        .orderSummary:hover { transform: translateY(-2px); border-color: var(--brand-line) !important; box-shadow: 0 12px 28px rgba(27,118,82,.14); }
        .orderSummary.isSelected { border: 2px solid var(--brand) !important; box-shadow: 0 0 0 4px rgba(47,148,104,.12), 0 14px 30px rgba(27,118,82,.18); }
        .orderSummary.isLate { animation: dFadeUp .45s var(--ease) both, dLate 2.2s ease-in-out .5s infinite; }
        .stMark { position: absolute; top: 12px; left: 16px; width: 7px; height: 7px; border-radius: 2px; background: var(--st, #cbd5e1); }
        .ocHead { display: flex; align-items: center; gap: 14px; margin: 24px 14px 0; padding: 16px 18px; border-radius: 14px; background: linear-gradient(90deg, color-mix(in srgb, var(--st) 12%, #fff), #fff 85%); }
        .avatar { display: grid; place-items: center; flex: 0 0 auto; width: 42px; height: 42px; border-radius: 50%; color: #fff; font-weight: 800; font-size: 14px; background: var(--av, var(--brand-d)); }
        .ocWho { flex: 1 1 auto; min-width: 0; }
        .ocWho strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; font-weight: 800; color: var(--ink); line-height: 1.3; }
        .ocMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
        .ocId { margin-right: 4px; font-size: 13px; font-weight: 500; color: var(--muted); }
        .orderTypeTag, .channelTag { display: inline-flex; align-items: center; padding: 3px 11px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 0; margin: 0; }
        .orderTypeTag.tDel { color: #10593c; background: #d5f0e3; }
        .orderTypeTag.tTake { color: #6d28d9; background: #ede9fe; }
        .orderTypeTag.tDine { color: #10593c; background: #d5f0e3; }
        .channelTag { color: #10593c; background: #d1fae5; }
        .ocStatus { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: 0 0 auto; }
        .agoPill { padding: 3px 11px; border-radius: 999px; background: #fef3c7; border: 1px solid #fcd34d; color: #92400e; font-size: 12px; font-weight: 600; white-space: nowrap; }
        .dashRoot .orderStatus.isNew { animation: dPulse 1.8s infinite; }
        .orderSummaryItems { display: flex; flex-direction: column; gap: 6px; margin: 14px 18px 0; padding: 0; border: 0; }
        .oiRow { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-radius: 12px; background: #eef8f2; border: 1px solid #cfe9da; font-size: 14px; font-weight: 600; color: var(--ink); }
        .oiQty { display: inline-grid; place-items: center; min-width: 30px; height: 24px; padding: 0 7px; box-sizing: border-box; border-radius: 8px; background: var(--brand-d); color: #fff; font-size: 12px; font-weight: 700; }
        .oiName { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .oiPrice { margin-left: auto; color: var(--muted); font-size: 13px; font-weight: 600; }
        .orderSummaryItems small { padding-left: 4px; color: var(--muted); font-size: 12px; font-weight: 600; }
        .orderSummaryFooter { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 14px 18px 0; padding-top: 14px; border-top: 1px solid #edf2f6; }
        .ocTotal small { display: block; font-size: 13px; font-weight: 500; color: var(--muted); }
        .ocTotal strong { display: block; font-size: 24px; line-height: 1.2; font-weight: 800; color: var(--ink); }
        .cardAction { padding: 13px 22px; border: 0; border-radius: 12px; background: var(--brand-wash); color: var(--brand-d); font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .cardAction:hover { background: var(--brand-tint); }
        .orderSummary.isSelected .cardAction { background: linear-gradient(135deg, #2f9468, #10593c); color: #fff; box-shadow: 0 8px 18px rgba(27,118,82,.3); }
        .cardDone { padding: 8px 14px; border-radius: 999px; background: #dcfce7; color: #15803d; font-size: 12px; font-weight: 700; }

        .emptyOrders, .emptyDetail { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 200px; padding: 30px; color: var(--muted); font-size: 14px; font-weight: 700; text-align: center; background: linear-gradient(180deg, var(--brand-wash), #fff); border: 2px dashed var(--brand-line); border-radius: 20px; animation: dFadeIn .4s ease both; }
        .dashRoot .emptyIcon { font-size: 44px; animation: dFloat 3s ease-in-out infinite; }
        .dashRoot .skeleton { height: 160px; border-radius: 20px; margin-bottom: var(--sp-2); background: linear-gradient(90deg, #e6edf3 25%, #f6f9fb 37%, #e6edf3 63%); background-size: 400% 100%; animation: dShimmer 1.4s linear infinite; }

        .detailPanelColumn { display: flex; flex-direction: column; overflow: hidden !important; padding: 0 6px 8px 4px; }
        .orderDetailCard { display: flex; flex: 0 1 auto; flex-direction: column; min-height: 0; max-height: 100%; position: relative; overflow: hidden; padding: 0 !important; text-align: left; background: #fff; border: 0 !important; border-radius: 24px !important; box-shadow: 0 14px 34px rgba(15,23,42,.10) !important; animation: dSlideRight .4s var(--ease) both; }
        .orderDetailCard > * { flex-shrink: 0; }
        .billHead { display: flex; align-items: center; gap: 16px; padding: 22px 26px; background: linear-gradient(120deg, #10593c 0%, #083d28 100%); color: #fff; }
        .billHead .avatar { width: 58px; height: 58px; font-size: 18px; background: var(--brand-d); box-shadow: 0 0 0 4px rgba(255,255,255,.9); }
        .bhWho { flex: 1 1 auto; min-width: 0; }
        .billHead h2 { margin: 0 !important; font-size: 21px !important; line-height: 1.25; font-weight: 800; color: #fff; }
        .billHead .sub { margin-top: 3px; font-size: 13px; font-weight: 500; color: rgba(255,255,255,.82); }
        .bhStatus { flex: 0 0 auto; padding: 5px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; }
        .orderDetailCard > .billBody { display: flex; flex-direction: column; gap: 14px; flex: 1 1 auto; min-height: 0; flex-shrink: 1; overflow-y: auto; overscroll-behavior: contain; padding: 20px 24px 8px; scrollbar-width: thin; scrollbar-color: #4fb586 var(--brand-wash); }
        .billBody::-webkit-scrollbar { width: 8px; }
        .billBody::-webkit-scrollbar-thumb { background: #4fb586; border-radius: 8px; }
        .billBody::-webkit-scrollbar-track { background: var(--brand-wash); }
        .infoGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; padding: 0; }
        .infoTile { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 14px 16px; border-radius: 16px; color: var(--ink); text-decoration: none; }
        .infoTile.phone { background: #d5f0e3; }
        .infoTile.addr { background: #dbeee3; }
        a.infoTile:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(15,23,42,.08); }
        .infoTile i { font-style: normal; display: grid; place-items: center; flex: 0 0 auto; width: 38px; height: 38px; border-radius: 12px; background: #fff; font-size: 17px; }
        .infoTile > div { min-width: 0; }
        .infoTile small { display: block; font-size: 12px; font-weight: 500; color: #475569; }
        .infoTile b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 700; }
        .customerRequest { display: flex; flex-direction: column; gap: 6px; margin: 0 !important; padding: 12px 16px !important; border: 1.5px solid var(--gold-l) !important; border-radius: 14px; background: #fffbeb; color: #92400e; font-size: 13px; font-weight: 600; }
        .customerRequest strong { color: #b45309; font-size: 12px; font-weight: 800; }
        .noteAdd { display: block; width: 100%; padding: 15px; box-sizing: border-box; border: 1.5px dashed #7fcfa6; border-radius: 14px; background: #f0faf4; color: var(--brand-d); font-size: 14px; font-weight: 700; text-align: center; cursor: pointer; }
        .noteAdd:hover { background: var(--brand-tint); }
        .orderNotesEditor { display: flex; flex-direction: row !important; align-items: flex-end; gap: 10px !important; margin: 0 !important; padding: 12px !important; border: 1.5px dashed #7fcfa6; border-radius: 14px; background: #f0faf4; }
        .orderNotesEditor label { flex: 1; display: flex; flex-direction: column; gap: 4px !important; color: #1e293b; font-size: 12px !important; font-weight: 700; }
        .orderNotesEditor textarea { width: 100%; box-sizing: border-box; height: 38px; padding: 8px 12px !important; border: 1.5px solid #94a3b8; border-radius: 10px; background: #fff; color: var(--ink); font: inherit; font-size: 13px; font-weight: 600; resize: none !important; outline: none; }
        .saveOrderNotesButton { align-self: flex-end !important; white-space: nowrap; padding: 10px 16px; border: 0; border-radius: 10px; background: #059669; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; }
        .saveOrderNotesButton:hover { background: #047857; }
        .saveOrderNotesButton:disabled { cursor: wait; opacity: .65; }
        .prepTimeControl { display: flex; justify-content: space-between; align-items: center; min-height: 0 !important; margin: 0 !important; padding: 8px 10px 8px 22px !important; border: 0 !important; border-radius: 999px !important; background: linear-gradient(90deg, #fef3c7, #fffbeb) !important; color: #b45309; font-size: 14px; font-weight: 700; }
        .prepTimeControl > div { display: flex; align-items: center; gap: 14px; color: var(--ink); }
        .prepTimeControl button { width: 40px !important; height: 40px !important; border: 1.5px solid #fde68a; border-radius: 50% !important; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.06); font-size: 18px; font-weight: 700; cursor: pointer; display: grid; place-items: center; color: #334155; }
        .prepTimeControl button:hover { border-color: var(--brand); color: var(--brand); transform: scale(1.08); }
        .prepTimeControl strong { font-size: 17px; font-weight: 700; }
        .prepTimeControl small { font-size: 15px; font-weight: 600; color: var(--ink); }
        .itemsHeading { padding: 2px 0 0; margin: 0 !important; font-size: 13px !important; color: var(--muted) !important; font-weight: 600; }
        .detailItems { display: flex; flex-direction: column; gap: 8px; padding: 0; margin-top: -4px; }
        .detailItem { flex-shrink: 0; padding: 13px 16px !important; border: 0 !important; border-radius: 12px; background: #eef8f2; box-shadow: none; color: var(--ink); font-size: 14px; font-weight: 600; animation: dFadeUp .4s var(--ease) both; }
        .detailItem:hover { background: #e0f1e8; }
        .detailItemLine { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
        .detailItemLine > span { display: flex; align-items: center; gap: 10px; }
        .detailItemLine strong { white-space: nowrap; font-weight: 700; color: var(--ink); }
        .detailItemDescription { padding: 4px 0 0 40px; color: #475569; font-size: 12px; font-weight: 500; }
        .qtyBadge { display: inline-grid; place-items: center; min-width: 32px; height: 24px; padding: 0 7px; box-sizing: border-box; border-radius: 8px; background: var(--brand-d); color: #fff; font-size: 12px; font-weight: 700; }
        .billFoot { flex: 0 0 auto; background: #fff; }
        .orderTotals { margin: 8px 24px 0 !important; padding: 16px 20px !important; border: 0; border-radius: 16px; background: linear-gradient(135deg, #fef3c7, #fffbeb); }
        .orderTotals > div { display: flex; justify-content: space-between; align-items: center; padding: 3px 0 !important; color: #475569; font-size: 14px !important; font-weight: 500; }
        .orderTotals > div strong:last-child { color: var(--ink); font-weight: 600; }
        .orderTotals .totalLine { margin-top: 10px !important; padding-top: 12px !important; border-top: 1px dashed #e8cf8c !important; color: var(--ink); font-size: 14px !important; font-weight: 700; }
        .orderTotals .totalLine strong:first-child { font-size: 14px; font-weight: 700; }
        .orderTotals .totalLine strong:last-child { color: #c2410c !important; font-size: clamp(26px, 4vh, 34px) !important; font-weight: 800 !important; line-height: 1.1; }
        .detailActionBar { display: flex; align-items: stretch; gap: 12px; position: static !important; margin: 0 !important; padding: 18px 24px 24px !important; border-top: 0 !important; background: transparent !important; }
        .prepareButton { position: relative; flex: 1 1 auto; min-height: 54px !important; border: 0 !important; border-radius: 14px !important; color: #fff; font-size: 16px; font-weight: 700; cursor: pointer; background: linear-gradient(135deg, #2f9468, #10593c) !important; box-shadow: 0 10px 22px rgba(27,118,82,.3) !important; }
        .prepareButton:hover { transform: translateY(-2px); box-shadow: 0 14px 28px rgba(27,118,82,.38) !important; }
        .printBtn { flex: 0 0 auto; min-width: 84px; padding: 0 22px; border: 1px solid #e3eaf0; border-radius: 14px; background: #fff; color: #1e293b; font-size: 15px; font-weight: 600; cursor: pointer; }
        .printBtn:hover { border-color: var(--brand); color: var(--brand-d); background: var(--brand-wash); }
        .completedMessage { flex: 1 1 auto; display: grid; place-items: center; padding: 12px; color: #059669; text-align: center; font-size: 14px; font-weight: 700; background: #ecfdf5; border: 1.5px solid #a7f3d0; border-radius: 14px; }

        .dashRoot .modalOverlay { animation: dFadeIn .25s ease both; padding: var(--sp-3); box-sizing: border-box; }
        .dashRoot .popupCard, .dashRoot .profileCard { width: min(92vw, 460px) !important; max-height: 90dvh; overflow-y: auto; box-sizing: border-box; animation: dPop .45s var(--ease) both; box-shadow: 0 30px 70px rgba(0,0,0,.3), 0 0 40px rgba(27,118,82,.2) !important; }
        .dashRoot .popupCard .bell { display: inline-block; font-size: 38px; margin-bottom: 8px; transform-origin: top center; animation: dRing 1.2s ease .3s 2; filter: drop-shadow(0 0 10px rgba(250,204,21,.8)); }
        .dashRoot .toast { animation: dToast .4s var(--ease) both; max-width: calc(100vw - 32px); }
        .dashRoot .profileRow:hover { background: var(--brand-wash) !important; transform: translateX(3px); }
        .dashRoot .primaryModalBtn { position: relative; overflow: hidden; background: linear-gradient(135deg, var(--brand), var(--brand-l)) !important; box-shadow: 0 6px 16px rgba(27,118,82,.4); }
        .dashRoot .primaryModalBtn:hover { box-shadow: 0 0 22px rgba(47,148,104,.8); transform: translateY(-2px); }
        .dashRoot input:focus, .dashRoot textarea:focus { border-color: var(--brand) !important; box-shadow: 0 0 0 3px rgba(47,148,104,.25) !important; }
        .dashRoot .navOverlay { display: none; }

        .dashRoot { --mint: #e8f7ef; --mint-b: #8fd0b0; --card-line: #9fd3b8; --halo: #cfeadc; --grey-row: #f4f6f5; --grey-line: #cdd5d1; --btn-line: #b9c4be; }
        .ordersHero { margin: 18px 16px 18px; padding: 24px 28px; border-radius: 28px; background: var(--brand-d); box-shadow: none; }
        .liveTag { padding: 5px 16px; background: rgba(255,255,255,.16); border: 0; color: #fff; }
        .liveDot { display: none; }
        .heroTile { background: rgba(255,255,255,.12); border: 0; border-radius: 18px; backdrop-filter: none; }
        .dashRoot .tblProg { background: rgba(255,255,255,.2); }
        .dashRoot .tblProg i { background: #8fd6b4; }

        .statusTab { padding: 10px 16px; border: 1.5px solid transparent; border-radius: 16px; color: #64748b; font-weight: 500; }
        .statusTab:hover { background: rgba(255,255,255,.7); }
        .statusTab.selected { background: #fff; border-color: var(--brand-line); box-shadow: none; color: var(--ink); font-weight: 700; }
        .dashRoot .tabDot { background: var(--brand-l) !important; }
        .dashRoot .statusTab .cnt, .dashRoot .statusTab.selected .cnt { min-width: 0; height: auto; padding: 0; border-radius: 0; background: transparent; color: inherit; font-size: 13px; font-weight: inherit; }

        .dashRoot .scrollCards { padding: 10px 14px 20px 10px !important; }
        .orderSummary { padding: 0 0 22px !important; border: 2px solid var(--card-line) !important; border-radius: 26px !important; box-shadow: 0 2px 10px rgba(16,89,60,.08); }
        .orderSummary:hover { border-color: var(--brand) !important; box-shadow: 0 10px 24px rgba(27,118,82,.14); }
        .orderSummary.isSelected { border: 2px solid var(--brand) !important; box-shadow: 0 0 0 8px var(--halo); }
        .stMark { display: none; }
        .ocHead { margin: 0; padding: 20px 24px; gap: 16px; border-radius: 0; background: #e3f5ec; border-bottom: 2px solid var(--card-line); }
        .dashRoot .orderSummary .avatar { width: 54px; height: 54px; font-size: 16px; background: var(--brand) !important; }
        .ocWho strong { font-size: 18px; }
        .ocId { font-size: 14px; }
        .dashRoot .orderTypeTag, .dashRoot .channelTag { padding: 4px 14px; background: #fff !important; color: var(--brand-d) !important; border: 1.5px solid #7fcfa6; font-size: 13px; font-weight: 500; }
        .dashRoot .orderStatus { padding: 6px 18px !important; background: var(--brand) !important; color: #fff !important; border: 0 !important; font-size: 13px !important; font-weight: 600 !important; }
        .agoPill { padding: 0; background: transparent; border: 0; color: #64748b; font-size: 14px; font-weight: 500; }
        .orderSummaryItems { margin: 16px 20px 0; }
        .oiRow { padding: 13px 16px; background: var(--grey-row); border: 1.5px solid var(--grey-line); border-radius: 14px; }
        .oiQty { background: var(--brand); border-radius: 8px; }
        .oiPrice { color: #6b7280; }
        .orderSummaryFooter { margin: 16px 22px 0; padding-top: 0; border-top: 0; }
        .ocTotal strong { font-size: 26px; }
        .cardAction, .orderSummary.isSelected .cardAction { min-width: 180px; padding: 16px 24px; border: 1.5px solid var(--btn-line); border-radius: 16px; background: #fff; color: #1e293b; box-shadow: none; font-size: 16px; font-weight: 500; }
        .cardAction:hover { background: var(--brand-wash); border-color: var(--brand-line); }

        .detailPanelColumn { padding: 10px 12px 12px 10px; box-sizing: border-box; }
        .orderDetailCard { border: 2px solid var(--brand) !important; border-radius: 28px !important; box-shadow: 0 0 0 8px var(--halo) !important; }
        .billHead { background: var(--brand-d); padding: 22px 26px; }
        .billHead .avatar { width: 60px; height: 60px; background: var(--deep) !important; border: 2px solid #fff; box-shadow: none; }
        .dashRoot .bhStatus { padding: 8px 20px; background: #fff !important; color: var(--brand-d) !important; font-size: 14px; }
        .orderDetailCard > .billBody { padding: 22px 24px 8px; }
        .orderDetailCard > .billBody > * { flex-shrink: 0; }
        .infoTile { border: 1.5px solid var(--mint-b); border-radius: 20px; }
        .infoTile.phone, .infoTile.addr { background: var(--mint); }
        .infoTile i { background: transparent; }
        .prepTimeControl { background: var(--mint) !important; border: 1.5px solid var(--mint-b) !important; color: var(--brand-d); }
        .prepTimeControl button { border: 1.5px solid var(--mint-b); }
        .detailItem { background: var(--grey-row); border: 1.5px solid var(--grey-line) !important; }
        .detailItem:hover { background: #ececec; }
        .qtyBadge { background: var(--brand); }
        .noteAdd, .orderNotesEditor { border: 1.5px dashed var(--brand); background: var(--mint); }
        .noteAdd:hover { background: var(--brand-tint); }
        .orderTotals { margin: 10px 24px 0 !important; padding: 18px 22px !important; background: var(--mint) !important; border: 1.5px solid var(--mint-b); border-radius: 22px; }
        .orderTotals .totalLine { border-top: 1.5px dashed var(--brand) !important; }
        .orderTotals .totalLine strong:last-child { color: var(--brand-d) !important; }
        .prepareButton { min-height: 60px !important; border: 1.5px solid var(--btn-line) !important; border-radius: 18px !important; background: #fff !important; color: #1e293b; box-shadow: none !important; font-weight: 500; }
        .prepareButton:hover { transform: none; background: var(--brand-wash) !important; border-color: var(--brand-line) !important; box-shadow: none !important; }
        .printBtn { min-height: 60px; border: 1.5px solid var(--btn-line); border-radius: 18px; font-weight: 500; }

        @media (min-width: 681px) { .dashRoot { zoom: var(--ui-scale); } }

        @media (max-width: 1100px) {
          .ordersHero { padding: 20px; }
          .ordersHero h1 { font-size: 26px; }
          .heroTile { min-width: 110px; padding: 14px 16px; }
        }
        @media (max-width: 950px) {
          .splitViewWrapper { padding-left: 12px !important; padding-right: 12px !important; }
          .tabsRow { flex-wrap: wrap; }
          .listTools { width: 100%; }
          .listTools .managePaused { margin-left: auto; }
          .ordersHero { margin: 12px 12px 14px; }
        }
        @media (max-width: 680px) {
          .dashboardSidebar:not(.dashboardSidebarExpanded) { width: 50px !important; }
          .dashboardSidebarExpanded { width: 230px !important; position: absolute; inset: 0 auto 0 0; z-index: 1000; box-shadow: 10px 0 30px rgba(15,23,42,0.18); animation: dSlideLeft .3s var(--ease) both; }
          .dashRoot .navOverlay { display: block; position: fixed; inset: 0; z-index: 900; background: rgba(2,12,9,.55); backdrop-filter: blur(3px); animation: dFadeIn .25s ease both; }
          .header { padding: 0 12px !important; height: 58px !important; gap: 8px; }
          .topBrand { min-width: 0; }
          .topBrand small, .alertButton, .profileName { display: none; }
          .topBrand strong { font-size: 15px; }
          .headerSearch { height: 38px; padding: 0 12px; }
          .headerActions { gap: 6px; }
          .profileButton { padding: 4px 8px 4px 4px; }
          .ordersHero { flex-direction: column; align-items: stretch; margin: 10px 10px 12px; padding: 18px; border-radius: 20px; }
          .ordersHero h1 { font-size: 22px; }
          .heroStats { display: grid; grid-template-columns: 1fr 1fr; }
          .heroTile.tablesTile { grid-column: 1 / -1; }
          .splitViewWrapper { flex-direction: column; overflow-y: auto !important; padding: 0 var(--sp-2) var(--sp-3) !important; gap: var(--sp-3) !important; }
          .masterListColumn { flex: 0 0 auto !important; min-height: 220px; max-height: 60dvh; }
          .detailPanelColumn { flex: 1 0 55%; min-height: 80dvh !important; padding: var(--sp-3) 0 0 !important; }
          .orderDetailCard { min-height: 0; }
          .dashRoot .detailItems { overflow: visible; }
          .infoGrid { grid-template-columns: 1fr; }
          .dashRoot .statusTab, .dashRoot .listTools > button { min-height: 42px; }
          .dashRoot .toast { left: 16px; right: 16px; bottom: 16px !important; }
          .dashRoot .profileRow { flex-direction: column; align-items: flex-start !important; gap: 4px; }
          .ocHead { flex-wrap: wrap; }
        }
        @media (min-width: 681px) and (max-width: 900px) {
          .splitViewWrapper { flex-direction: column; overflow-y: auto !important; gap: 16px !important; }
          .masterListColumn { flex: 0 0 auto !important; min-height: 260px; max-height: 62vh; }
          .detailPanelColumn { flex: 0 0 auto !important; overflow: visible !important; }
          .orderDetailCard { max-height: none; }
        }
        @media (max-width: 680px) {
          .dashRoot .scrollCards { padding: 8px 10px 16px 8px !important; }
          .orderSummary.isSelected { box-shadow: 0 0 0 5px var(--halo); }
          .orderDetailCard { box-shadow: 0 0 0 5px var(--halo) !important; }
          .ocHead { padding: 14px 14px; gap: 10px; flex-wrap: nowrap !important; }
          .dashRoot .orderSummary .avatar { width: 44px; height: 44px; font-size: 14px; }
          .ocWho strong { font-size: 16px; }
          .dashRoot .orderStatus { padding: 5px 12px !important; }
          .orderSummaryFooter { flex-wrap: wrap; }
          .cardAction, .orderSummary.isSelected .cardAction { flex: 1 1 100%; }
          .billHead { padding: 16px 16px; gap: 12px; flex-wrap: nowrap; }
          .billHead .avatar { width: 48px; height: 48px; font-size: 16px; }
          .billHead h2 { font-size: 18px !important; }
          .dashRoot .bhStatus { padding: 6px 12px; font-size: 12px; }
          .orderDetailCard > .billBody { padding: 18px 16px 8px; }
          .orderTotals { margin: 10px 16px 0 !important; }
          .detailActionBar { padding: 16px 16px 20px !important; }
        }
        @media (hover: none) {
          .dashRoot .orderSummary:hover, .dashRoot .navItem:hover, .dashRoot .statusTab:hover { transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .dashRoot *, .dashRoot *::before, .dashRoot *::after { animation: none !important; transition: none !important; }
        }

        /* ===== COMPACT LAYOUT (smaller cards, slim banner, search on the right) ===== */
        .dashRoot .header { height: 48px !important; padding: 0 16px !important; }
        .dashRoot .topBrand strong { font-size: 15px; }
        .dashRoot .topBrand small { font-size: 10px; }
        .dashRoot .alertButton { height: 32px; padding: 0 12px; font-size: 12px; border-radius: 8px; }
        .dashRoot .profileButton { height: 38px; }
        .dashRoot .profileInitials { width: 30px; height: 30px; font-size: 12px; border-radius: 9px; }

        .dashRoot .ordersHero { margin: 8px 12px; padding: 8px 16px; gap: 8px 16px; border-radius: 14px; }
        .dashRoot .ordersHero h1 { font-size: 17px; gap: 8px; }
        .dashRoot .liveTag { padding: 2px 10px; font-size: 10px; }
        .dashRoot .heroTile.tablesTile { min-width: 180px; padding: 6px 12px; border-radius: 10px; gap: 5px; }
        .dashRoot .heroTile.tablesTile span { font-size: 11px; }
        .dashRoot .tblProg { height: 5px; }

        .dashRoot .splitViewWrapper { gap: 12px !important; padding: 0 12px 12px !important; }

        .dashRoot .tabsRow { margin-bottom: 6px; }
        .dashRoot .statusTab { padding: 5px 10px; font-size: 12px; border-radius: 10px; gap: 6px; }
        .dashRoot .statusTab .cnt { font-size: 12px; }
        .dashRoot .listTools > button { height: 30px; }
        .dashRoot .listTools .refreshBtn { width: 30px; font-size: 15px; }

        .dashRoot .scrollCards { gap: 8px !important; padding: 2px 8px 12px 2px !important; }
        .dashRoot .orderSummary { padding: 0 0 8px !important; border-width: 1.5px !important; border-radius: 12px !important; }
        .dashRoot .orderSummary.isSelected { box-shadow: 0 0 0 3px var(--halo); }
        .dashRoot .ocHead { padding: 7px 10px; gap: 8px; }
        .dashRoot .orderSummary .avatar { width: 28px; height: 28px; font-size: 11px; }
        .dashRoot .ocWho strong { font-size: 12px; }
        .dashRoot .ocMeta { gap: 4px; margin-top: 1px; }
        .dashRoot .ocId { font-size: 10px; margin-right: 2px; }
        .dashRoot .orderTypeTag, .dashRoot .channelTag { padding: 1px 8px; font-size: 10px; }
        .dashRoot .orderStatus { padding: 2px 9px !important; font-size: 10px !important; }
        .dashRoot .ocStatus { gap: 2px; }
        .dashRoot .agoPill { font-size: 10px; }
        .dashRoot .orderSummaryItems { margin: 6px 10px 0; gap: 3px; }
        .dashRoot .oiRow { padding: 4px 8px; gap: 8px; font-size: 11px; border-radius: 8px; }
        .dashRoot .oiQty { min-width: 24px; height: 18px; font-size: 10px; }
        .dashRoot .oiPrice, .dashRoot .orderSummaryItems small { font-size: 10px; }
        .dashRoot .orderSummaryFooter { margin: 6px 10px 0; }
        .dashRoot .ocTotal small { font-size: 10px; }
        .dashRoot .ocTotal strong { font-size: 15px; }
        .dashRoot .cardAction, .dashRoot .orderSummary.isSelected .cardAction { min-width: 0; padding: 6px 12px; font-size: 11px; border-radius: 8px; }
        .dashRoot .cardDone { padding: 4px 10px; font-size: 10px; }

        .dashRoot .cardActionsGroup { display: flex; align-items: center; gap: 6px; }
        .dashRoot .cardReject { padding: 6px 12px; border: 1.5px solid #fca5a5; border-radius: 8px; background: #fef2f2; color: #dc2626; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .dashRoot .cardReject:hover { background: #fee2e2; border-color: #dc2626; }
        .dashRoot .cardRejected { padding: 4px 10px; border-radius: 999px; background: #fee2e2; color: #dc2626; font-size: 10px; font-weight: 700; }

        .dashRoot .detailPanelColumn { gap: 8px; padding: 0 4px 6px 2px; }
        .dashRoot .rightTopRow { display: flex; align-items: center; gap: 8px; flex-shrink: 0; padding: 0 4px; }
        .dashRoot .rightTopRow .headerSearch { max-width: none; height: 34px; padding: 0 12px; border-radius: 10px; }
        .dashRoot .rightTopRow .headerSearch input { font-size: 12px; }
        .dashRoot .rightTopRow .managePaused { display: flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 1px solid #fecaca; border-radius: 10px; background: #fff; color: #dc2626; font-size: 11px; font-weight: 700; white-space: nowrap; cursor: pointer; }
        .dashRoot .rightTopRow .managePaused b { background: #fef2f2; border: 1px solid #fca5a5; border-radius: 6px; padding: 0 6px; }

        .dashRoot .orderDetailCard { border-radius: 16px !important; box-shadow: 0 0 0 4px var(--halo) !important; }
        .dashRoot .billHead { padding: 10px 14px; gap: 10px; }
        .dashRoot .billHead .avatar { width: 34px; height: 34px; font-size: 12px; }
        .dashRoot .billHead h2 { font-size: 14px !important; }
        .dashRoot .billHead .sub { font-size: 10px; margin-top: 1px; }
        .dashRoot .bhStatus { padding: 3px 12px; font-size: 11px; }
        .dashRoot .orderDetailCard > .billBody { padding: 10px 14px 12px; gap: 8px; }
        .dashRoot .infoGrid { grid-template-columns: 1fr 1fr; gap: 8px; }
        .dashRoot .infoTile { padding: 6px 10px; gap: 8px; border-radius: 10px; }
        .dashRoot .infoTile i { width: 24px; height: 24px; font-size: 13px; border-radius: 8px; }
        .dashRoot .infoTile small { font-size: 10px; }
        .dashRoot .infoTile b { font-size: 12px; }
        .dashRoot .prepTimeControl { padding: 3px 6px 3px 14px !important; font-size: 11px; }
        .dashRoot .prepTimeControl > div { gap: 8px; }
        .dashRoot .prepTimeControl button { width: 26px !important; height: 26px !important; font-size: 14px; }
        .dashRoot .prepTimeControl strong { font-size: 13px; }
        .dashRoot .prepTimeControl small { font-size: 11px; }
        .dashRoot .itemsHeading { font-size: 11px !important; }
        .dashRoot .detailItems { gap: 5px; margin-top: 0; }
        .dashRoot .detailItem { padding: 6px 10px !important; border-radius: 8px; font-size: 12px; }
        .dashRoot .detailItemLine { gap: 8px; }
        .dashRoot .qtyBadge { min-width: 24px; height: 18px; font-size: 10px; }
        .dashRoot .detailItemDescription { padding: 2px 0 0 32px; font-size: 10px; }
        .dashRoot .customerRequest { padding: 6px 10px !important; font-size: 11px; }
        .dashRoot .noteAdd { padding: 8px; font-size: 11px; border-radius: 10px; }
        .dashRoot .orderNotesEditor { padding: 8px !important; }
        .dashRoot .orderNotesEditor textarea { height: 30px; padding: 5px 10px !important; font-size: 12px; }
        .dashRoot .saveOrderNotesButton { padding: 7px 12px; font-size: 11px; }
        .dashRoot .orderTotals { margin: 0 !important; padding: 8px 12px !important; border-radius: 12px; }
        .dashRoot .orderTotals > div { padding: 1px 0 !important; font-size: 11px !important; }
        .dashRoot .orderTotals .totalLine { margin-top: 5px !important; padding-top: 6px !important; }
        .dashRoot .orderTotals .totalLine strong:first-child { font-size: 12px; }
        .dashRoot .orderTotals .totalLine strong:last-child { font-size: 18px !important; }
        .dashRoot .detailActionBar { padding: 8px 0 0 !important; gap: 8px; }
        .dashRoot .prepareButton { min-height: 38px !important; font-size: 12px; border-radius: 10px !important; }
        .dashRoot .rejectButton { flex: 0 0 auto; min-height: 38px; padding: 0 16px; border: 1.5px solid #fca5a5; border-radius: 10px; background: #fef2f2; color: #dc2626; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .dashRoot .rejectButton:hover { background: #fee2e2; border-color: #dc2626; }
        .dashRoot .printBtn { min-height: 38px; min-width: 0; padding: 0 16px; font-size: 12px; border-radius: 10px; }
        .dashRoot .completedMessage { padding: 8px; font-size: 12px; }
        .dashRoot .rejectedMessage { flex: 1 1 auto; display: grid; place-items: center; padding: 8px; color: #dc2626; text-align: center; font-size: 12px; font-weight: 700; background: #fef2f2; border: 1.5px solid #fca5a5; border-radius: 14px; }

        /* ===== MOBILE (phones only): Zomato/Swiggy-style compact view ===== */
        .dashRoot .oiLine { display: none; }
        @media (max-width: 680px) {
          .dashRoot { bottom: auto !important; height: 100dvh !important; }
          .dashRoot .mainContent { padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px)); box-sizing: border-box; }

          /* bottom tab bar replaces the sidebar */
          .dashRoot .dashboardSidebar, .dashRoot .dashboardSidebar:not(.dashboardSidebarExpanded) {
            position: fixed !important; inset: auto 0 0 0 !important; width: 100% !important;
            height: calc(56px + env(safe-area-inset-bottom, 0px)) !important;
            flex-direction: row !important; z-index: 1000; animation: none;
            border-right: 0; border-top: 1px solid #e8eef3; box-shadow: 0 -4px 14px rgba(15,23,42,.06);
            padding-bottom: env(safe-area-inset-bottom, 0px); box-sizing: border-box;
          }
          .dashRoot .sidebarToggle { display: none !important; }
          .dashRoot .sidebarNavLinks { flex-direction: row !important; justify-content: flex-start !important; align-items: stretch; overflow-x: auto !important; overflow-y: hidden !important; padding: 0 !important; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
          .dashRoot .sidebarNavLinks::-webkit-scrollbar { display: none; }
          .dashRoot .navItem { flex: 0 0 62px !important; width: 62px; max-height: none; height: auto !important; margin: 3px 2px !important; padding: 0 !important; border-radius: 10px; }
          .dashRoot .navIcon { flex-direction: column; justify-content: center !important; gap: 1px !important; width: 100% !important; }
          .dashRoot .navLabel { display: block; max-width: 58px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; line-height: 14px; font-weight: 600; text-align: center; }
          .dashRoot .navGlyph { width: 20px; height: 20px; flex-basis: 20px; }
          .dashRoot .navBadge { position: absolute; top: 1px; right: 6px; margin: 0 !important; font-size: 10px; padding: 0 5px; }

          /* slim top header and banner */
          .dashRoot .header { height: 40px !important; padding: 0 10px !important; gap: 6px; }
          .dashRoot .topBrand strong { font-size: 14px; }
          .dashRoot .brandLogo { width: 22px; height: 22px; }
          .dashRoot .profileButton { height: 34px; padding: 3px 6px 3px 3px; }
          .dashRoot .profileInitials { width: 26px; height: 26px; font-size: 11px; border-radius: 8px; }
          .dashRoot .profileChevron { display: none; }
          .dashRoot .ordersHero { flex-direction: row; flex-wrap: nowrap; align-items: center; justify-content: space-between; margin: 6px 8px 0; padding: 5px 10px; gap: 8px; border-radius: 10px; }
          .dashRoot .ordersHero h1 { font-size: 13px; gap: 6px; flex-wrap: nowrap; white-space: nowrap; }
          .dashRoot .liveTag { padding: 0 7px; font-size: 11px; }
          .dashRoot .heroStats { display: flex; }
          .dashRoot .heroTile.tablesTile { min-width: 0; padding: 0; background: transparent; border: 0; flex-direction: row; gap: 0; }
          .dashRoot .heroTile.tablesTile span { font-size: 11px; white-space: nowrap; }
          .dashRoot .tblProg { display: none; }

          /* one scrolling list: search + swipeable status tabs + compact cards */
          .dashRoot .splitViewWrapper { flex-direction: column; overflow: hidden !important; gap: 0 !important; padding: 0 8px 6px !important; }
          .dashRoot .masterListColumn { flex: 1 1 auto !important; min-height: 0 !important; max-height: none !important; }
          .dashRoot .mobileSearch { display: flex; flex: 0 0 auto; max-width: none; height: 34px; margin: 6px 0 0; padding: 0 10px; border-radius: 9px; gap: 6px; }
          .dashRoot .mobileSearch input { font-size: 12px; }
          .dashRoot .tabsRow { flex-wrap: nowrap; margin-bottom: 2px; }
          .dashRoot .statusTabs { flex: 1 1 auto; padding: 5px 0 3px; gap: 4px; -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; }
          .dashRoot .statusTab { min-height: 0; padding: 4px 9px; font-size: 11px; border-radius: 9px; gap: 5px; flex: 0 0 auto; }
          .dashRoot .statusTab .cnt { font-size: 11px; }
          .dashRoot .listTools { display: none; }

          .dashRoot .scrollCards { padding: 2px 0 10px !important; gap: 6px !important; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
          .dashRoot .orderSummary { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 6px; row-gap: 5px; padding: 6px 8px !important; border-width: 1.5px !important; border-radius: 10px !important; }
          .dashRoot .orderSummary:hover { transform: none; }
          .dashRoot .orderSummary.isSelected { box-shadow: 0 0 0 2px var(--halo); }
          .dashRoot .ocHead { grid-column: 1 / -1; margin: -6px -8px 0; padding: 6px 8px; gap: 7px; border-radius: 8px 8px 0 0; flex-wrap: nowrap !important; }
          .dashRoot .orderSummary .avatar { width: 28px; height: 28px; font-size: 11px; }
          .dashRoot .ocWho strong { font-size: 12px; line-height: 1.2; }
          .dashRoot .ocMeta { gap: 4px; margin-top: 1px; flex-wrap: nowrap; overflow: hidden; }
          .dashRoot .ocId { font-size: 11px; margin-right: 0; white-space: nowrap; }
          .dashRoot .orderTypeTag { padding: 0 7px; font-size: 11px; white-space: nowrap; }
          .dashRoot .channelTag { display: none; }
          .dashRoot .orderStatus { padding: 1px 8px !important; font-size: 11px !important; }
          .dashRoot .agoPill { font-size: 11px; white-space: nowrap; }

          .dashRoot .orderSummaryItems { grid-column: 1; margin: 0; min-width: 0; display: block; }
          .dashRoot .oiRow, .dashRoot .orderSummaryItems small { display: none; }
          .dashRoot .oiLine { display: block; padding: 5px 7px; border-radius: 7px; background: var(--grey-row); border: 1px solid var(--grey-line); font-size: 11px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .dashRoot .orderSummaryFooter { grid-column: 2; margin: 0; padding: 0; flex-wrap: nowrap; gap: 6px; justify-content: flex-end; }
          .dashRoot .ocTotal small { display: none; }
          .dashRoot .ocTotal strong { font-size: 13px; }
          .dashRoot .cardActionsGroup { gap: 4px; }
          .dashRoot .cardAction, .dashRoot .orderSummary.isSelected .cardAction { flex: 0 0 auto; min-width: 0; padding: 7px 9px; font-size: 11px; border-radius: 8px; }
          .dashRoot .cardReject { padding: 7px 8px; font-size: 11px; border-radius: 8px; }
          .dashRoot .cardDone, .dashRoot .cardRejected { font-size: 11px; padding: 3px 8px; }

          /* tapping an order opens a full page with a back bar */
          .dashRoot .detailPanelColumn { display: none !important; }
          .dashRoot .detailPanelColumn.mobileDetailOpen { display: flex !important; position: fixed; inset: 0; z-index: 1500; min-height: 0 !important; padding: 0 !important; gap: 0; background: #efefed; animation: dSlideRight .25s var(--ease) both; }
          .dashRoot .rightTopRow { display: none; }
          .dashRoot .mobileBackBar { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; height: 42px; padding: 0 10px; background: var(--brand-d); color: #fff; font-size: 14px; font-weight: 700; }
          .dashRoot .mobileBackBtn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 9px; background: rgba(255,255,255,.14); color: #fff; font-size: 18px; cursor: pointer; }
          .dashRoot .orderDetailCard { flex: 1 1 auto; min-height: 0; max-height: none; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
          .dashRoot .orderDetailCard > .billBody { padding: 8px 10px 0; gap: 6px; -webkit-overflow-scrolling: touch; }
          .dashRoot .infoGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .dashRoot .billFoot { display: contents; }
          .dashRoot .detailActionBar { position: sticky !important; bottom: 0; z-index: 3; margin: 0 -10px !important; padding: 7px 10px calc(7px + env(safe-area-inset-bottom, 0px)) !important; background: #fff !important; border-top: 1px solid var(--line) !important; box-sizing: border-box; }
          .dashRoot .prepareButton { min-height: 36px !important; font-size: 12px; border-radius: 9px !important; }
          .dashRoot .rejectButton { min-height: 36px; padding: 0 10px; font-size: 11px; border-radius: 9px; }
          .dashRoot .printBtn { min-height: 36px; padding: 0 10px; font-size: 11px; border-radius: 9px; }

          .dashRoot .emptyOrders, .dashRoot .emptyDetail { min-height: 120px; padding: 16px; font-size: 12px; }
          .dashRoot .skeleton { height: 84px; border-radius: 10px; }
          .dashRoot .toast { left: 12px; right: 12px; bottom: calc(68px + env(safe-area-inset-bottom, 0px)) !important; }
        }
        /* iPhones zoom into inputs under 16px, so keep them at 16px there only */
        @supports (-webkit-touch-callout: none) {
          @media (max-width: 680px) {
            .dashRoot input, .dashRoot textarea { font-size: 16px !important; }
          }
        }

        @media print {
          body * { visibility: hidden !important; }
          #printable-thermal-receipt, #printable-thermal-receipt * { visibility: visible !important; }
          #printable-thermal-receipt { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; box-shadow: none !important; border: none !important; background: #fff !important; margin: 0 !important; padding: 24px !important; z-index: 999999 !important; }
          #printable-thermal-receipt .orderNotesEditor, #printable-thermal-receipt .detailActionBar, #printable-thermal-receipt .noteAdd { display: none !important; }
        }
      `}</style>

      {isNavExpanded && <div className="navOverlay" onClick={() => setIsNavExpanded(false)} />}

      <nav className={`dashboardSidebar${isNavExpanded ? ' dashboardSidebarExpanded' : ''}`} style={{ ...styles.sidebar, width: isNavExpanded ? '230px' : '56px' }}>
        <button
          type="button"
          className="sidebarToggle"
          aria-label={isNavExpanded ? t('collapseNav') : t('expandNav')}
          aria-expanded={isNavExpanded}
          onClick={() => setIsNavExpanded(expanded => !expanded)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              navItemRefs.current[0]?.focus();
            }
          }}
        >
          <span></span><span></span><span></span>
        </button>
        <ul className="sidebarNavLinks" role="tablist" aria-orientation="vertical" style={styles.navLinks}>
          {visibleNavTabs.map((tab, idx) => {
            const isActive = activeTab === tab;
            const isHovered = hoveredTab === tab;
            return (
              <li
                key={tab}
                ref={(el) => { navItemRefs.current[idx] = el; }}
                tabIndex={0}
                role="tab"
                aria-selected={isActive}
                aria-label={getNavTabLabel(tab)}
                className={`navItem${isActive ? ' navItemActive' : ''}`}
                style={{ ...styles.navItem, ...(isActive ? styles.navItemActive : {}), ...(isHovered && !isActive ? styles.navItemHover : {}) }}
                onClick={() => setActiveTab(tab)}
                onKeyDown={(e) => handleSidebarKeyDown(e, idx, tab)}
                onMouseEnter={() => setHoveredTab(tab)}
                onMouseLeave={() => setHoveredTab(null)}
                title={getNavTabLabel(tab)}
              >
                <span className="navIcon">
                  <NavigationIcon tab={tab} />
                  <span className="navLabel">{getNavTabLabel(tab)}</span>
                </span>
                {tab === 'Online Orders' && <span className="navBadge" style={styles.badgeCount}>{orders.filter(o => o.status === 'New').length}</span>}
              </li>
            );
          })}
        </ul>
      </nav>

      <div ref={mainContentRef} className="mainContent" style={styles.mainContent}>
        <div className="header" style={styles.header}>
          <div className="topBrand">
            <OrdersLogo />
            <div><strong>Orders24</strong><small>By Aadvik</small></div>
          </div>

          <div className="headerSpacer" />

          <div ref={headerActionsRef} className="headerActions" onKeyDown={handleHeaderActionsKeyDown}>
            <button type="button" className="alertButton" onClick={handleEnableAlerts}>
              {alertsEnabled ? t('alertsEnabled') : t('enableAlerts')}
            </button>
            <button type="button" onClick={() => setActiveTab('Menu')} style={styles.pausedItemsBtn}>
              🔴 {t('managePausedItems')} <span style={styles.pausedCountBadge}>{pausedCount}</span>
            </button>

            <div className="profileWrap" ref={profileMenuRef}>
              <button
                ref={profileButtonRef}
                type="button"
                className="profileButton"
                aria-haspopup="menu"
                aria-expanded={showProfileMenu}
                onClick={() => setShowProfileMenu(open => !open)}
              >
                <span className="profileInitials">{ownerInitials}<i className="activeDot" title={t('profileActive')} /></span>
                <span className="profileName">
                  <strong>{profileData.ownerName || t('adminRole')}</strong>
                  <small>{profileData.businessName || t('adminRole')}</small>
                </span>
                <ProfileIcon name="chevron" className={`profileChevron${showProfileMenu ? ' open' : ''}`} />
              </button>

              {showProfileMenu && (
                <div className="profileMenu" role="menu">
                  <div className="pmHead">
                    <div className="pmAvatar">{ownerInitials}</div>
                    <div className="pmName">{profileData.ownerName || t('adminRole')}</div>
                    <div className="pmEmail" title={profileData.email}>{profileData.email}</div>
                    <span className="pmRole">{t('adminRole')}</span>
                  </div>
                  <div className="pmList">
                    <button
                      ref={(el) => { profileMenuItemRefs.current[0] = el; }}
                      type="button"
                      role="menuitem"
                      className="pmItem"
                      onClick={openProfileModal}
                      onKeyDown={(e) => handleProfileMenuKeyDown(e, 0)}
                    >
                      <ProfileIcon name="user" /> {tr('profileMenuProfile', 'Profile')}
                    </button>
                    <button
                      ref={(el) => { profileMenuItemRefs.current[1] = el; }}
                      type="button"
                      role="menuitem"
                      className="pmItem"
                      onClick={() => { setShowProfileMenu(false); showToast(tr('changePasswordSoon', 'Change Password is coming soon')); }}
                      onKeyDown={(e) => handleProfileMenuKeyDown(e, 1)}
                    >
                      <ProfileIcon name="lock" /> {tr('changePasswordLabel', 'Change Password')}
                    </button>
                    <button
                      ref={(el) => { profileMenuItemRefs.current[2] = el; }}
                      type="button"
                      role="menuitem"
                      className={`pmItem${activeTab === 'Settings' ? ' active' : ''}`}
                      onClick={() => { setShowProfileMenu(false); setActiveTab('Settings'); }}
                      onKeyDown={(e) => handleProfileMenuKeyDown(e, 2)}
                    >
                      <ProfileIcon name="settings" /> {t('navSettings')}
                    </button>
                    <div className="pmDivider" />
                    <button
                      ref={(el) => { profileMenuItemRefs.current[3] = el; }}
                      type="button"
                      role="menuitem"
                      className="pmItem danger"
                      onClick={() => { setShowProfileMenu(false); onLogout(); }}
                      onKeyDown={(e) => handleProfileMenuKeyDown(e, 3)}
                    >
                      <ProfileIcon name="logout" /> {tr('logoutLabel', 'Logout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {isOrdersFallback && activeTab === 'Online Orders' && (
          <div style={styles.fallbackNoticeBar}>
            <span style={{color: '#dc2626', fontWeight: '900'}}>⚠️ {t('connectionNotice')}:</span> {t('ordersEndpointError')}
          </div>
        )}

        {activeTab === 'Online Orders' && (
          <div className="moduleFade" style={styles.onlineOrdersContainer}>
            <div className="ordersHero">
              <div className="heroLeft">
                <h1>
                  {t('onlineOrdersTitle')}
                  <span className="liveTag"><i className="liveDot" />{t('liveTag')}</span>
                </h1>
              </div>
              <div className="heroStats">
                <div
                  tabIndex={0}
                  role="button"
                  className="heroTile tablesTile"
                  onClick={() => setActiveTab('Tables')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveTab('Tables');
                    }
                  }}
                  title={`${tableStats.open}/${tableStats.total} ${t('tablesOpen')} · ${tableStats.billing} ${t('tablesBilling')}`}
                >
                  <span>{t('navTables')} · {tableStats.occupied} {tr('ofWord', 'of')} {tableStats.total} {t('tablesOccupied')}</span>
                  <div className="tblProg" title={`${tablePct}% ${t('tablesOccupied')}`}><i style={{width: `${tablePct}%`}} /></div>
                </div>
              </div>
            </div>

            <div className="splitViewWrapper" style={styles.splitViewWrapper}>
              <div className="masterListColumn" style={styles.masterListColumn}>
                {isMobile && (
                  <label className="headerSearch mobileSearch">
                    <span>⌕</span>
                    <input
                      value={orderSearch}
                      onChange={event => setOrderSearch(event.target.value)}
                      placeholder={tr('headerSearchPlaceholder', 'Search by name, order ID or phone')}
                    />
                  </label>
                )}
                <div className="tabsRow">
                  <div className="statusTabs" role="tablist">
                    {orderStatusTabs.map((status, idx) => (
                      <button
                        key={status}
                        ref={(el) => { statusTabRefs.current[idx] = el; }}
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === status}
                        className={`statusTab${statusFilter === status ? ' selected' : ''}`}
                        onClick={() => selectStatusTab(status)}
                        onKeyDown={(e) => handleStatusTabKeyDown(e, idx)}
                      >
                        <i className="tabDot" style={{ background: STATUS_COLORS[status] }} />
                        {translateDbValue(status)}
                        <span className="cnt">{countByStatus(status)}</span>
                      </button>
                    ))}
                  </div>
                  <div className="listTools">
                    <button
                      type="button"
                      className="refreshBtn"
                      title={t('refreshOrders')}
                      aria-label={t('refreshOrders')}
                      onClick={() => { setLoadingOrders(true); setRefreshTick(tick => tick + 1); }}
                    >
                      ↻
                    </button>
                  </div>
                </div>

                <div className="scrollCards" role="listbox" aria-label={t('onlineOrdersTitle')} style={styles.scrollableCards}>
                  {loadingOrders ? (
                    <>{[0, 1, 2].map(i => <div key={i} className="skeleton" />)}</>
                  ) : filteredOrders.length === 0 ? (
                    <div className="emptyOrders"><span className="emptyIcon">{orders.length === 0 ? '🍽️' : '🔍'}</span><span>{orders.length === 0 ? t('noOrdersYet') : t('noMatchingOrders')}</span></div>
                  ) : (
                    filteredOrders.map((order, idx) => {
                      const isSelected = selectedOrder?.orderId === order.orderId;
                      const ago = timeAgo(order.timestamp, nowTick);
                      const late = ago.mins !== null && ago.mins >= 15 && ['New', 'Accepted'].includes(order.status);
                      const cardDone = ['Picked Up', 'Completed', 'Rejected'].includes(order.status);
                      return (
                        <div
                          key={order.orderId || order.id}
                          ref={(el) => { orderCardRefs.current[idx] = el; }}
                          tabIndex={0}
                          role="option"
                          aria-selected={isSelected}
                          className={`orderSummary${isSelected ? ' isSelected' : ''}${late ? ' isLate' : ''}`}
                          style={{ ...styles.orderSummaryCard, '--st': STATUS_COLORS[order.status] || '#16a34a', animationDelay: `${Math.min(idx, 8) * 50}ms` }}
                          onClick={() => { setSelectedOrder(order); if (isMobile) setMobileDetailOpen(true); }}
                          onKeyDown={(e) => handleOrderCardKeyDown(e, idx, order)}
                        >
                          <i className="stMark" />
                          <div className="ocHead">
                            <span className="avatar" style={{ '--av': avatarColor(order.customer) }}>{getInitials(order.customer)}</span>
                            <div className="ocWho">
                              <strong>{order.customer}</strong>
                              <div className="ocMeta">
                                <span className="ocId">{order.id}</span>
                                <span className={`orderTypeTag ${typeClass(order.type)}`}>{translateDbValue(order.type)}</span>
                                <span className="channelTag">{translateDbValue(order.channel)}</span>
                              </div>
                            </div>
                            <div className="ocStatus">
                              <span className={`orderStatus${order.status === 'New' ? ' isNew' : ''}`} style={styles.statusBadgeSmall(order.status)}>{translateDbValue(order.status)}</span>
                              <span className="agoPill">{ago.text}</span>
                            </div>
                          </div>

                          <div className="orderSummaryItems">
                            <span className="oiLine">{order.items.map(it => `${it.qty}× ${it.name}`).join(', ')}</span>
                            {order.items.slice(0, 2).map((it, i2) => (
                              <div className="oiRow" key={i2}>
                                <b className="oiQty">×{it.qty}</b>
                                <span className="oiName">{it.name}</span>
                                <span className="oiPrice">₹{Math.round(it.price * it.qty).toLocaleString('en-IN')}</span>
                              </div>
                            ))}
                            {order.items.length > 2 && <small>+ {order.items.length - 2} {t('moreItems')}</small>}
                          </div>

                          <div className="orderSummaryFooter">
                            <div className="ocTotal"><small>{t('total')}</small><strong>₹{Math.round(order.total).toLocaleString('en-IN')}</strong></div>
                            {!cardDone ? (
                              <div className="cardActionsGroup">
                                {order.status === 'New' && (
                                  <button
                                    type="button"
                                    className="cardReject"
                                    onClick={(e) => { e.stopPropagation(); rejectOrder(order.orderId); }}
                                  >
                                    {tr('actionRejectOrder', 'Reject Order')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="cardAction"
                                  onClick={(e) => { e.stopPropagation(); updateOrderStatus(order.orderId, order.status); }}
                                >
                                  {getNextActionLabel(order.status)}
                                </button>
                              </div>
                            ) : order.status === 'Rejected' ? (
                              <span className="cardRejected">{tr('statusRejected', 'Rejected')} ✕</span>
                            ) : (
                              <span className="cardDone">{t('statusCompleted')} ✓</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div
                ref={detailPanelRef}
                className={`detailPanelColumn${isMobile && mobileDetailOpen ? ' mobileDetailOpen' : ''}`}
                style={styles.detailPanelColumn}
                onKeyDown={handleDetailPanelKeyDown}
              >
                {isMobile && mobileDetailOpen && (
                  <div className="mobileBackBar">
                    <button type="button" className="mobileBackBtn" aria-label="Back" onClick={() => window.history.back()}>←</button>
                    <span>{selectedOrder ? selectedOrder.id : t('onlineOrdersTitle')}</span>
                  </div>
                )}
                <div className="rightTopRow">
                  <label className="headerSearch">
                    <span>⌕</span>
                    <input
                      value={orderSearch}
                      onChange={event => setOrderSearch(event.target.value)}
                      placeholder={tr('headerSearchPlaceholder', 'Search by name, order ID or phone')}
                    />
                  </label>
                  <button type="button" className="managePaused" onClick={() => setActiveTab('Menu')}>
                    {t('managePausedItems')} <b>{pausedCount}</b>
                  </button>
                </div>
                {selectedOrder ? (
                  (() => {
                    const doneStatus = ['Picked Up', 'Completed', 'Rejected'].includes(selectedOrder.status);
                    const isDelivery = typeClass(selectedOrder.type) === 'tDel';
                    const itemCount = selectedOrder.items.length;
                    return (
                      <div className="orderDetailCard" key={selectedOrder.orderId} id="printable-thermal-receipt">
                        <div className="billHead">
                          <span className="avatar" style={{ '--av': '#10593c' }}>{getInitials(selectedOrder.customer)}</span>
                          <div className="bhWho">
                            <h2>{selectedOrder.customer}</h2>
                            <div className="sub">{selectedOrder.id} · {translateDbValue(selectedOrder.type)} · {translateDbValue(selectedOrder.channel)}</div>
                          </div>
                          <span className="bhStatus" style={DETAIL_PILL[selectedOrder.status] || DETAIL_PILL.Completed}>{translateDbValue(selectedOrder.status)}</span>
                        </div>

                        <div className="billBody">
                          <div className="infoGrid">
                            <a className="infoTile phone" href={`tel:${selectedOrder.phone}`}>
                              <i>📞</i>
                              <div><small>{tr('phoneShort', 'Phone')}</small><b>{selectedOrder.phone}</b></div>
                            </a>
                            <a className="infoTile addr" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedOrder.address || '')}`} target="_blank" rel="noopener noreferrer">
                              <i>📍</i>
                              <div><small>{isDelivery ? tr('deliverTo', 'Deliver to') : tr('addressLabel', 'Address')}</small><b>{selectedOrder.address}</b></div>
                            </a>
                          </div>

                          <div className="prepTimeControl">
                            <span>{t('prepLabel')}</span>
                            <div>
                              <button type="button" aria-label={t('decreasePrepTime')} onClick={() => setPrepMinutes(minutes => Math.max(5, minutes - 5))}>−</button>
                              <strong>{prepMinutes}<small> {t('minShort')}</small></strong>
                              <button type="button" aria-label={t('increasePrepTime')} onClick={() => setPrepMinutes(minutes => minutes + 5)}>+</button>
                            </div>
                          </div>

                          <div className="itemsHeading">
                            {tr('itemsLabel', 'Items')} · {itemCount} {itemCount === 1 ? tr('lineLabel', 'line') : tr('linesLabel', 'lines')}
                          </div>
                          <div className="detailItems">
                            {selectedOrder.items.map((item, index) => (
                              <div className="detailItem" key={`${item.name}-${index}`} style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}>
                                <div className="detailItemLine">
                                  <span><b className="qtyBadge">×{item.qty}</b>{item.name}</span>
                                  <strong>₹{(item.price * item.qty).toFixed(2)}</strong>
                                </div>
                                {item.desc && <div className="detailItemDescription">{item.desc}</div>}
                              </div>
                            ))}
                          </div>

                          {getOrderNote(selectedOrder) && (
                            <div className="customerRequest">
                              <strong>⚠ {t('orderNoteSharedBanner')}</strong>
                              <span style={{whiteSpace: 'pre-wrap'}}>{getOrderNote(selectedOrder)}</span>
                            </div>
                          )}

                          {(orderNote || noteOpen) ? (
                            <div className="orderNotesEditor">
                              <label>
                                {t('orderNoteLabel')}
                                <textarea
                                  value={orderNote}
                                  onChange={event => setOrderNote(event.target.value)}
                                  rows={1}
                                  autoFocus={noteOpen && !orderNote}
                                  placeholder={t('orderNotePlaceholder')}
                                />
                              </label>
                              <button type="button" className="saveOrderNotesButton" onClick={saveOrderNotes} disabled={savingOrderNotes}>
                                {savingOrderNotes ? t('savingDots') : t('saveNotesBtn')}
                              </button>
                            </div>
                          ) : (
                            <button type="button" className="noteAdd" onClick={() => setNoteOpen(true)}>
                              {tr('addNotePrompt', 'Add a note for kitchen or customer')}
                            </button>
                          )}

                          <div className="billFoot">
                            <div className="orderTotals">
                              <div><span>{t('subtotal')}</span><strong>₹{selectedOrder.subtotal.toFixed(2)}</strong></div>
                              <div><span>{t('taxMapped')}</span><strong>₹{(selectedOrder.totalTax || (selectedOrder.subtotal * 0.05)).toFixed(2)}</strong></div>
                              <div className="totalLine"><strong>{t('total')}</strong><strong>₹{selectedOrder.total.toFixed(2)}</strong></div>
                            </div>

                            <div className="detailActionBar">
                              {!doneStatus ? (
                                <>
                                  {selectedOrder.status === 'New' && (
                                    <button
                                      type="button"
                                      onClick={() => rejectOrder(selectedOrder.orderId)}
                                      className="rejectButton"
                                    >
                                      {tr('actionRejectOrder', 'Reject Order')}
                                    </button>
                                  )}
                                  <button type="button" onClick={() => updateOrderStatus(selectedOrder.orderId, selectedOrder.status)} className="prepareButton">
                                    {getNextActionLabel(selectedOrder.status)}
                                  </button>
                                </>
                              ) : selectedOrder.status === 'Rejected' ? (
                                <span className="rejectedMessage">{tr('orderRejectedMsg', 'Order Rejected')} ✕</span>
                              ) : (
                                <span className="completedMessage">{t('orderCompletedMsg')} ✓</span>
                              )}
                              <button type="button" onClick={handlePrintReceipt} className="printBtn" title={t('printOrderTitle')}>
                                {tr('printBtn', 'Print')}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="emptyDetail"><span className="emptyIcon">🧾</span><span>{t('selectOrderPrompt')}</span></div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab !== 'Online Orders' && (
          <div className="moduleFade" key={activeTab} style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, overflow: 'auto' }}>
            {activeTab === 'Counter POS' && <CounterPOS />}
            {activeTab === 'Tables' && <TablesModule />}
            {activeTab === 'Kitchen' && <KitchenModule />}
            {activeTab === 'Menu' && <MenuModule />}
            {activeTab === 'Reports' && <ReportsModule orders={orders} />}
            {activeTab === 'Customers' && <CustomersModule />}
            {activeTab === 'Complaints' && <ComplaintsModule />}
            {activeTab === 'Promotions' && <PromotionsModule />}
            {activeTab === 'Gallery' && <GalleryModule restaurantId={restaurantId} />}
            {activeTab === 'Settings' && <SettingsModule />}
          </div>
        )}
      </div>

      {newOrderPopup && (
        <div className="modalOverlay" role="dialog" aria-modal="true" style={styles.modalOverlay} onClick={closeNewOrderPopup}>
          <div ref={newOrderPopupRef} className="popupCard" style={styles.popupCard} onClick={(e) => e.stopPropagation()}>
            <div className="bell">🔔</div>
            <h3 style={{margin: '0 0 6px 0', fontSize: '20px', fontWeight: '950', color: '#0f172a'}}>{t('newOrderPopupTitle')}</h3>
            <p style={{margin: '0 0 16px 0', fontSize: '13px', color: '#64748b', fontWeight: '800'}}>
              {t('orderWord')} <b>{newOrderPopup.id}</b> {t('fromWord')} <b>{newOrderPopup.customer}</b> (₹{newOrderPopup.total})
            </p>
            <div style={{display: 'flex', gap: '10px', width: '100%'}}>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrder(newOrderPopup);
                  setActiveTab('Online Orders');
                  if (isMobile) setMobileDetailOpen(true);
                  closeNewOrderPopup();
                }}
                className="primaryModalBtn"
                style={styles.primaryModalBtn}
              >
                {t('viewOrderBtn')}
              </button>
              <button
                type="button"
                onClick={closeNewOrderPopup}
                style={styles.secondaryModalBtn}
              >
                {t('dismissBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="toast" role="status" aria-live="polite" style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 4000,
          backgroundColor: toastMessage.type === 'error' ? '#fee2e2' : '#ecfdf5',
          color: toastMessage.type === 'error' ? '#991b1b' : '#065f46',
          border: `2px solid ${toastMessage.type === 'error' ? '#fca5a5' : '#6ee7b7'}`,
          padding: '14px 20px', borderRadius: '12px', fontWeight: '900', fontSize: '13px',
          boxShadow: '0 10px 25px rgba(0,0,0,0.1)'
        }}>
          {toastMessage.text}
        </div>
      )}

      {showProfileModal && (
        <div className="modalOverlay" role="dialog" aria-modal="true" style={styles.modalOverlay} onClick={closeProfileModal}>
          <div ref={profileModalRef} className="profileCard" style={styles.modernProfileCard} onClick={(e) => e.stopPropagation()}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1.5px solid #f1f5f9', paddingBottom: '14px'}}>
              <div>
                <h3 style={{margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '950'}}>{t('adminProfileTitle')}</h3>
                <span style={{fontSize: '12px', color: '#64748b', fontWeight: '700'}}>{t('adminProfileSubtitle')}</span>
              </div>
              <button type="button" aria-label={t('closeBtn')} onClick={closeProfileModal} style={styles.closeXBtn}>✕</button>
            </div>

            {isProfileFallback && (
              <div style={{fontSize: '11px', color: '#dc2626', marginBottom: '12px', fontWeight: 'bold', background: '#fef2f2', padding: '8px 12px', borderRadius: '8px'}}>
                ⚠️ {t('profileFallbackNotice')}
              </div>
            )}

            {!isEditingProfile ? (
              <div style={{display: 'flex', flexDirection: 'column', gap: '14px'}}>
                <div className="profileRow" style={styles.profileRow}><span>{t('businessNameLabel')}</span> <strong>{profileData.businessName}</strong></div>
                <div className="profileRow" style={styles.profileRow}><span>{t('ownerAdminNameLabel')}</span> <strong style={{color: '#059669'}}>{profileData.ownerName}</strong></div>
                <div className="profileRow" style={styles.profileRow}><span>{t('loginEmailLabel')}</span> <strong>{profileData.email}</strong></div>
                <div className="profileRow" style={styles.profileRow}><span>{t('phoneNumberLabel')}</span> <strong>{profileData.phone}</strong></div>
                <div className="profileRow" style={styles.profileRow}><span>{t('whatsappNumberLabel')}</span> <strong>{profileData.whatsappNumber}</strong></div>

                <div style={{display: 'flex', gap: '12px', marginTop: '16px'}}>
                  <button type="button" onClick={() => setIsEditingProfile(true)} className="primaryModalBtn" style={styles.primaryModalBtn}>{t('editProfileBtn')}</button>
                  <button type="button" onClick={closeProfileModal} style={styles.secondaryModalBtn}>{t('closeBtn')}</button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                <label style={styles.modalLabel}>{t('businessNameRequired')}</label>
                <input
                  style={styles.modalInput}
                  value={editForm.businessName}
                  onChange={e => setEditForm({...editForm, businessName: e.target.value})}
                  required
                />

                <label style={styles.modalLabel}>{t('ownerAdminNameRequired')}</label>
                <input
                  style={styles.modalInput}
                  value={editForm.ownerName}
                  onChange={e => setEditForm({...editForm, ownerName: e.target.value})}
                  required
                />

                <label style={styles.modalLabel}>{t('phoneNumberVerified')}</label>
                <input
                  style={{...styles.modalInput, backgroundColor: '#f1f5f9', color: '#64748b', cursor: 'not-allowed'}}
                  value={editForm.phone}
                  disabled
                />

                <label style={styles.modalLabel}>{t('whatsappNumberRequired')}</label>
                <input
                  style={styles.modalInput}
                  value={editForm.whatsappNumber}
                  onChange={e => setEditForm({...editForm, whatsappNumber: e.target.value})}
                  required
                />

                <div style={{display: 'flex', gap: '10px', marginTop: '16px'}}>
                  <button type="submit" className="primaryModalBtn" style={styles.primaryModalBtn}>{t('saveToDatabaseBtn')}</button>
                  <button type="button" onClick={() => setIsEditingProfile(false)} style={styles.secondaryModalBtn}>{t('cancelBtn')}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: { display: 'flex', position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#efefed', overflow: 'hidden', fontFamily: "'Plus Jakarta Sans', Inter, system-ui, sans-serif", boxSizing: 'border-box', margin: 0, padding: 0 },
  sidebar: { width: '56px', backgroundColor: '#fff', display: 'flex', flexDirection: 'column', color: '#334155', height: '100%', flexShrink: 0 },
  brandBox: { display: 'none', alignItems: 'center', gap: '12px', padding: '22px 20px', borderBottom: '1px solid #e2e8f0' },
  logoIcon: { fontSize: '26px' },
  brandName: { fontSize: '19px', fontWeight: '900', letterSpacing: '0.02em' },
  brandSub: { fontSize: '11px', color: '#1b7652', fontWeight: '800', letterSpacing: '0.05em' },
  navLinks: { listStyle: 'none', padding: '10px 0', margin: 0, flex: 1, overflowY: 'auto' },
  navItem: { padding: '10px 0', margin: '3px 6px', height: '44px', fontSize: '14px', color: '#64748b', cursor: 'pointer', display: 'flex', justifyContent: 'center', textAlign: 'center', fontWeight: '700', transition: 'all 0.2s', borderRadius: '12px' },
  navItemHover: { backgroundColor: '#eefaf3', color: '#10593c' },
  navItemActive: { padding: '10px 0', margin: '3px 6px', height: '44px', fontSize: '14px', color: '#10593c', backgroundColor: '#d5f0e3', cursor: 'pointer', display: 'flex', justifyContent: 'center', fontWeight: '900', textAlign: 'center', borderRadius: '12px' },
  badgeCount: { backgroundColor: '#fbbf24', color: '#422006', fontSize: '12px', padding: '2px 9px', borderRadius: '12px', fontWeight: '900' },
  mainContent: { flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', minWidth: 0, backgroundColor: '#efefed' },
  header: { height: '72px', backgroundColor: '#fff', borderBottom: '1px solid #e8eef3', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', flexShrink: 0, position: 'relative', zIndex: 20 },
  fallbackNoticeBar: { backgroundColor: '#fffbe8', border: '2px solid #fcd34d', margin: '8px 18px', padding: '10px 14px', fontSize: '13px', color: '#92400e', textAlign: 'left', flexShrink: 0, borderRadius: '10px', fontWeight: '700' },
  pausedItemsBtn: { backgroundColor: '#fff', border: '2px solid #dc2626', padding: '8px 16px', borderRadius: '10px', fontSize: '12px', fontWeight: '800', color: '#dc2626', cursor: 'pointer', display: 'none', alignItems: 'center', gap: '8px', transition: 'all 0.2s' },
  pausedCountBadge: { backgroundColor: '#dc2626', color: '#fff', fontSize: '11px', padding: '2px 7px', borderRadius: '10px', fontWeight: '900' },
  onlineOrdersContainer: { display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', backgroundColor: 'transparent', minWidth: 0 },
  splitViewWrapper: { display: 'flex', flex: 1, padding: '0 16px 16px', gap: '22px', overflow: 'hidden', minHeight: 0, minWidth: 0 },
  masterListColumn: { flex: '1 1 50%', display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0, minWidth: 0 },
  detailPanelColumn: { flex: '1 1 50%', display: 'flex', flexDirection: 'column', overflowY: 'hidden', minHeight: 0, minWidth: 0 },
  scrollableCards: { display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', flex: 1, padding: '0 6px 10px 0' },
  orderSummaryCard: { cursor: 'pointer', textAlign: 'left', flexShrink: 0 },
  statusBadgeSmall: (status) => ({
    backgroundColor: status === 'New' ? '#e0f2fe' : status === 'Accepted' ? '#fef9c3' : status === 'Preparing' ? '#ffedd5' : status === 'Ready' ? '#ede9fe' : status === 'Rejected' ? '#fee2e2' : '#dcfce7',
    color: status === 'New' ? '#0369a1' : status === 'Accepted' ? '#854d0e' : status === 'Preparing' ? '#c2410c' : status === 'Ready' ? '#6d28d9' : status === 'Rejected' ? '#dc2626' : '#15803d',
    fontSize: '12px', fontWeight: '700', padding: '4px 12px', borderRadius: '999px', border: '1px solid currentColor'
  }),
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3000 },
  popupCard: { width: '420px', backgroundColor: '#fff', padding: '28px', borderRadius: '20px', boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1.5px solid #e2e8f0', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' },
  modernProfileCard: { width: '460px', backgroundColor: '#fff', padding: '28px', borderRadius: '20px', boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1.5px solid #e2e8f0', textAlign: 'left' },
  profileRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #f1f5f9', fontSize: '13px', fontWeight: '800', color: '#334155' },
  modalLabel: { fontSize: '12px', fontWeight: '900', color: '#334155', display: 'block', marginBottom: '4px' },
  modalInput: { width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13px', fontWeight: '800', outline: 'none', background: '#fff', boxSizing: 'border-box' },
  primaryModalBtn: { flex: 1, backgroundColor: '#059669', color: '#fff', border: 'none', padding: '11px', borderRadius: '10px', fontWeight: '950', fontSize: '13px', cursor: 'pointer' },
  secondaryModalBtn: { flex: 1, backgroundColor: '#f1f5f9', color: '#334155', border: '1.5px solid #cbd5e1', padding: '11px', borderRadius: '10px', fontWeight: '950', fontSize: '13px', cursor: 'pointer' },
  closeXBtn: { background: 'none', border: 'none', fontSize: '16px', fontWeight: '950', color: '#64748b', cursor: 'pointer' }
};