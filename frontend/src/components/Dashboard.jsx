import React, { useState, useEffect, useRef } from 'react';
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

// Icons used by the profile button + dropdown
const PROFILE_ICONS = {
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  settings: NAVIGATION_ICONS.Settings.paths,
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  chevron: ['m6 9 6 6 6-6']
};

const STATUS_COLORS = { New: '#0284c7', Accepted: '#d97706', Preparing: '#ea580c', Ready: '#7c3aed', 'Picked Up': '#16a34a', Completed: '#16a34a' };
const STATUS_ICONS = { New: '🆕', Accepted: '👍', Preparing: '🍳', Ready: '📦', 'Picked Up': '✅' };
const NEXT_STATUS = { New: 'Accepted', Accepted: 'Preparing', Preparing: 'Ready', Ready: 'Picked Up' };

// Reads "dd/mm/yyyy, hh:mm:ss am" (en-IN) as well as ISO timestamps.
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

export default function Dashboard({ user, onLogout }) {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const loggedInEmail = user?.email || localStorage.getItem('userEmail') || 'novio@gmail.com';

  // Use a translation if it exists, otherwise a plain fallback label
  const tr = (key, fallback) => {
    const value = t(key);
    return value && value !== key ? value : fallback;
  };

  const [activeTab, setActiveTab] = useState('Online Orders');
  // UI: sidebar is closed (icons only) by default on every screen size
  const [isNavExpanded, setIsNavExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState('Accepted');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [hoveredTab, setHoveredTab] = useState(null);
  const [hoveredCardId, setHoveredCardId] = useState(null);
  const [prepMinutes, setPrepMinutes] = useState(20);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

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
  const [savingOrderNotes, setSavingOrderNotes] = useState(false);

  const knownOrderIdsRef = useRef(new Set());
  const hasLoadedOrdersRef = useRef(false);
  const profileMenuRef = useRef(null);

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
          const ch = (o.channel || o.orderType || '').toUpperCase();
          if (ch.includes('COUNTER') || ch.includes('POS') || ch.includes('WALK-IN')) {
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

        // 🔔 Chime once for orders we haven't seen before (skips the very first load)
        if (hasLoadedOrdersRef.current) {
          const freshOrders = formattedOrders.filter(
            o => !knownOrderIdsRef.current.has(o.orderId) && ['New', 'Accepted'].includes(o.status)
          );
          if (freshOrders.length > 0) {
            playNotificationChime();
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

  // 🔄 Poll orders every 5 seconds so new orders and auto-approvals appear without pressing refresh
  useEffect(() => {
    const id = setInterval(() => setRefreshTick(t => t + 1), 5000);
    return () => clearInterval(id);
  }, []);

  // 🔊 Browsers block sound until the first click; unlock audio on first interaction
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

  // 👤 Close the profile dropdown on outside click or Esc
  useEffect(() => {
    if (!showProfileMenu) return undefined;
    const onPointerDown = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) setShowProfileMenu(false);
    };
    const onKeyDown = (e) => { if (e.key === 'Escape') setShowProfileMenu(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showProfileMenu]);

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
        setIsEditingProfile(false);
        setShowProfileModal(false);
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

  const getNextActionLabel = (status) => {
    switch (status) {
      case 'New': return t('actionAcceptOrder');
      case 'Accepted': return `🍳 ${t('actionStartPreparing')}`;
      case 'Preparing': return `📦 ${t('actionMarkReady')}`;
      case 'Ready': return `${t('actionCompleteHandOver')} ✓`;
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

  const orderStatusTabs = ['New', 'Accepted', 'Preparing', 'Ready', 'Picked Up'];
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

  // UI-only helpers (no backend calls)
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const tmr = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(tmr);
  }, []);
  const countByStatus = (s) => orders.filter(o => o.status.toLowerCase() === s.toLowerCase()).length;
  const todayOrders = orders.filter(o => isTodayOrder(o.timestamp));
  const todayCount = todayOrders.length;
  const todayItems = todayOrders.reduce((sum, o) => sum + o.items.reduce((s, it) => s + (Number(it.qty) || 0), 0), 0);
  const todayRevenue = todayOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const tablePct = tableStats.total ? Math.round((tableStats.occupied / tableStats.total) * 100) : 0;

  const ownerInitials = String(profileData.ownerName || 'A')
    .split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'A';

  return (
    <div className="dashRoot" style={styles.container}>
      <style>{`
        /* ================= LIGHT THEME + PURPLE =================
           Brand colours live here. Change these 6 values to re-theme. */
        .dashRoot {
          --brand: #0d9488;
          --brand-d: #0f766e;
          --brand-l: #14b8a6;
          --brand-tint: #ccfbf1;
          --brand-wash: #f0fdfa;
          --brand-line: #99f6e4;
          --gold: #d97706; --gold-l: #fbbf24; --ink: #0f172a;
          --line: #e2e8f0; --muted: #64748b; --icon: #64748b;
          --ui-scale: .9; /* change to .85 / .95 to resize the whole dashboard */
          --sp-1: 8px; --sp-2: 12px; --sp-3: 16px; --sp-4: 24px;
          --ease: cubic-bezier(.22, .8, .3, 1);
          --shadow-sm: 0 1px 3px rgba(15,23,42,.06);
          --shadow-md: 0 8px 22px rgba(15,23,42,.10);
          -webkit-tap-highlight-color: transparent;
        }

        /* ---------- Keyframes ---------- */
        @keyframes dFadeUp   { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @keyframes dFadeIn   { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dSlideLeft{ from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }
        @keyframes dSlideRight{from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: none; } }
        @keyframes dPop      { 0% { opacity: 0; transform: scale(.86) translateY(10px); } 70% { transform: scale(1.03); } 100% { opacity: 1; transform: none; } }
        @keyframes dMenu     { from { opacity: 0; transform: translateY(-8px) scale(.98); } to { opacity: 1; transform: none; } }
        @keyframes dToast    { from { opacity: 0; transform: translateY(24px) scale(.96); } to { opacity: 1; transform: none; } }
        @keyframes dPulse    { 0% { box-shadow: 0 0 0 0 rgba(3,105,161,.45); } 70% { box-shadow: 0 0 0 9px rgba(3,105,161,0); } 100% { box-shadow: 0 0 0 0 rgba(3,105,161,0); } }
        @keyframes dRing     { 0%,100% { transform: rotate(0); } 15% { transform: rotate(16deg); } 30% { transform: rotate(-14deg); } 45% { transform: rotate(10deg); } 60% { transform: rotate(-6deg); } }
        @keyframes dShimmer  { from { background-position: 200% 0; } to { background-position: -200% 0; } }
        @keyframes dShine    { 0% { transform: translateX(-130%); } 60%, 100% { transform: translateX(330%); } }
        @keyframes dFloat    { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes dLive     { 0% { box-shadow: 0 0 0 0 rgba(16,185,129,.7); } 70% { box-shadow: 0 0 0 8px rgba(16,185,129,0); } 100% { box-shadow: 0 0 0 0 rgba(16,185,129,0); } }
        @keyframes dLate     { 0%, 100% { box-shadow: 0 0 0 0 rgba(245,158,11,0); } 50% { box-shadow: 0 0 16px 2px rgba(245,158,11,.5); } }
        @keyframes dBump     { 0% { transform: scale(1); } 40% { transform: scale(1.3); } 100% { transform: scale(1); } }
        @keyframes dBadge    { 0%, 100% { box-shadow: 0 0 0 0 rgba(251,191,36,.7); } 50% { box-shadow: 0 0 12px 3px rgba(251,191,36,.7); } }
        @keyframes dBlink    { 0%, 100% { opacity: 1; } 50% { opacity: .15; } }
        @keyframes dLogo     { 0%, 100% { text-shadow: 0 0 6px rgba(240,79,80,.4); } 50% { text-shadow: 0 0 14px rgba(240,79,80,.8); } }

        /* ---------- Page load ---------- */
        .dashRoot .dashboardSidebar { animation: dSlideLeft .5s var(--ease) both; }
        .dashRoot .header           { animation: dFadeUp .5s var(--ease) .05s both; }
        .dashRoot .ordersHeading    { animation: dFadeUp .5s var(--ease) .12s both; }
        .dashRoot .orderToolbar     { animation: dFadeUp .5s var(--ease) .18s both; }
        .dashRoot .tablesBar        { animation: dFadeUp .5s var(--ease) .15s both; }
        .dashRoot .moduleFade       { animation: dFadeIn .35s var(--ease) both; }

        /* ---------- Global smoothness ---------- */
        .dashRoot button, .dashRoot li, .dashRoot a, .dashRoot input, .dashRoot textarea,
        .dashRoot .orderSummary, .dashRoot .statusTab, .dashRoot .tablesBar {
          transition: transform .2s var(--ease), box-shadow .2s var(--ease), background-color .2s var(--ease),
                      border-color .2s var(--ease), color .2s var(--ease), opacity .2s var(--ease);
        }
        .dashRoot button:active { transform: scale(.96) !important; }
        .dashRoot :focus-visible { outline: 3px solid rgba(13,148,136,.45); outline-offset: 2px; }

        /* ---------- Sidebar (white) ---------- */
        .dashboardSidebar { position: relative; overflow: hidden; height: 100% !important; transition: width .3s var(--ease); background-color: #fff !important; border-right: 1px solid var(--line); box-shadow: 2px 0 14px rgba(15,23,42,.06); }
        .sidebarToggle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 36px; height: 36px; margin: 10px 0 8px 10px; padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--brand-wash); cursor: pointer; flex: 0 0 auto; }
        .dashboardSidebar > .sidebarToggle { align-self: flex-start; margin-left: 10px; margin-right: auto; }
        .sidebarToggle:hover { background: var(--brand-tint); border-color: var(--brand); transform: scale(1.06); }
        .sidebarToggle span { display: block; width: 16px; height: 2px; border-radius: 2px; background: #334155; transition: background .2s; }
        .sidebarToggle:hover span { background: var(--brand); }
        .sidebarNavLinks { display: flex; flex-direction: column; align-items: stretch; flex: 1 1 0 !important; min-height: 0; overflow: hidden !important; justify-content: space-evenly !important; padding: 4px 0 !important; gap: 0 !important; }
        .dashboardSidebarExpanded .brandBox { display: flex !important; }
        .navItem { position: relative; display: flex; align-items: center; justify-content: center !important; flex: 1 1 0; min-height: 0 !important; max-height: 50px; height: auto !important; margin: 2px 6px !important; padding: 0 !important; cursor: pointer; border: 2px solid transparent; border-radius: 10px; color: #334155; background: transparent; }
        .dashboardSidebarExpanded .navItem { justify-content: flex-start !important; padding: 0 14px !important; }
        .dashboardSidebarExpanded .navItem > span:first-child { width: auto !important; flex: 1; justify-content: flex-start; }
        .dashboardSidebarExpanded .navItem > span:last-child { position: static; margin: 0 0 0 auto; font-size: 11px; }
        .navIcon { display: flex; width: 100%; align-items: center; justify-content: center; gap: 0; }
        .dashboardSidebarExpanded .navIcon { width: auto !important; justify-content: flex-start !important; gap: 12px !important; }
        .navGlyph { display: block; flex: 0 0 24px; width: 24px; height: 24px; color: var(--icon); transition: transform .2s var(--ease), color .2s; }
        .navLabel { display: none; white-space: nowrap; line-height: 22px; font-size: 13px; font-weight: 700; color: #334155; }
        .dashboardSidebarExpanded .navLabel { display: inline; animation: dFadeIn .3s ease both; }
        .navItem:hover { background: var(--brand-wash) !important; transform: translateX(3px); }
        .navItem:hover .navGlyph { color: var(--brand); transform: scale(1.15); }
        .navItem:hover .navLabel { color: var(--brand-d); }
        .navItem.navItemActive { background: var(--brand-tint) !important; }
        .navItem.navItemActive::before { content: ""; position: absolute; left: -8px; top: 20%; bottom: 20%; width: 4px; border-radius: 0 4px 4px 0; background: var(--brand); }
        .navItem.navItemActive .navGlyph { color: var(--brand); }
        .navItem.navItemActive .navLabel { color: var(--brand-d); }
        .navBadge { position: absolute; top: 2px; right: 2px; margin: 0 !important; min-width: 18px; text-align: center; background: var(--gold-l) !important; color: #422006 !important; animation: dBadge 1.8s ease-in-out infinite; }
        .dashboardSidebarExpanded .navBadge { position: static; margin-left: auto !important; }
        @media (max-height: 760px) {
          .navGlyph { width: 20px; height: 20px; flex-basis: 20px; }
          .navLabel { font-size: 12px; }
          .sidebarToggle { margin: 6px 0 4px 10px; width: 32px; height: 32px; }
        }

        /* ---------- Header (white) ---------- */
        .header { box-shadow: 0 2px 14px rgba(15,23,42,.06); border-bottom: 2px solid transparent !important; border-image: linear-gradient(90deg, transparent, var(--brand-l), var(--gold-l), transparent) 1; }
        .topBrand { display: flex; align-items: center; gap: 10px; min-width: 200px; text-align: left; color: var(--ink); }
        .topBrandMark { color: #f04f50; font-size: 26px; display: inline-block; animation: dLogo 2.6s ease-in-out infinite; }
        .topBrand strong { display: block; font-size: 16px; line-height: 1.2; letter-spacing: .01em; color: var(--ink); }
        .topBrand small { display: block; color: var(--muted); font-size: 11px; line-height: 1.4; font-weight: 600; }
        .headerActions { display: flex; align-items: center; gap: var(--sp-2); }
        .alertButton { height: 38px; padding: 0 13px; border: 1px solid var(--line); border-radius: 10px; background: #fff; color: #334155; font-size: 12px; font-weight: 700; cursor: pointer; }
        .alertButton span { margin-right: 6px; }
        .alertButton:hover { background: var(--brand-wash); border-color: var(--brand); color: var(--brand-d); transform: translateY(-1px); }

        /* ---------- Profile button + dropdown ---------- */
        .profileWrap { position: relative; }
        .profileButton { display: flex; align-items: center; gap: 10px; height: 46px; padding: 4px 10px 4px 5px; border: 1px solid var(--line); border-radius: 12px; background: #fff; color: #334155; cursor: pointer; }
        .profileButton:hover, .profileButton[aria-expanded="true"] { background: var(--brand-wash); border-color: var(--brand-line); }
        .profileInitials { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(135deg, var(--brand-l), var(--brand-d)); color: #fff; font-size: 13px; font-weight: 800; }
        .profileName { min-width: 68px; text-align: left; }
        .profileName strong { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 800; color: var(--ink); line-height: 1.25; }
        .profileName small { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 11px; font-weight: 600; line-height: 1.3; }
        .profileChevron { flex: 0 0 auto; color: var(--icon); transition: transform .25s var(--ease); }
        .profileChevron.open { transform: rotate(180deg); }
        .activeDot { position: absolute; right: -3px; bottom: -3px; width: 11px; height: 11px; border-radius: 50%; background: #22c55e; border: 2px solid #fff; animation: dBlink 1.4s ease-in-out infinite, dLive 2s infinite; }

        .profileMenu { position: absolute; top: calc(100% + 10px); right: 0; z-index: 2000; width: min(280px, calc(100vw - 24px)); padding: 20px 12px 8px; border: 1px solid var(--line); border-radius: 16px; background: #fff; box-shadow: 0 18px 44px rgba(15,23,42,.18); transform-origin: top right; animation: dMenu .22s var(--ease) both; }
        .pmHead { display: flex; flex-direction: column; align-items: center; padding: 0 8px 16px; border-bottom: 1px solid #eef0f6; text-align: center; }
        .pmAvatar { display: grid; place-items: center; width: 64px; height: 64px; margin-bottom: 12px; border-radius: 16px; background: linear-gradient(135deg, var(--brand-l), var(--brand-d)); color: #fff; font-size: 22px; font-weight: 800; box-shadow: 0 8px 18px rgba(13,148,136,.32); }
        .pmName { font-size: 15px; font-weight: 800; color: var(--ink); }
        .pmEmail { max-width: 100%; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--muted); }
        .pmRole { margin-top: 10px; padding: 3px 14px; border-radius: 999px; background: #ccfbf1; color: var(--brand-d); font-size: 11px; font-weight: 700; }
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

        /* ---------- Tables bar ---------- */
        .dashRoot .tablesBar { box-shadow: 0 2px 10px rgba(15,23,42,.06); }
        .dashRoot .tablesBar:hover { background: var(--brand-tint) !important; transform: translateY(-1px); box-shadow: 0 2px 14px rgba(13,148,136,.18); }
        .dashRoot .tblProg { width: 90px; height: 6px; border-radius: 4px; background: #e2e8f0; overflow: hidden; }
        .dashRoot .tblProg i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--brand-l), var(--gold-l)); transition: width .6s var(--ease); }

        /* ---------- Orders heading bar (2 rows) ---------- */
        .ordersHeading { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px 12px; border-bottom: 2px solid #cbd5e1; background: #fff; box-shadow: 0 4px 14px rgba(15,23,42,.05); }
        .ordersHeading h1 { margin: 0; font-size: 20px; line-height: 1.3; font-weight: 900; letter-spacing: -.02em; color: var(--ink); }
        .dashRoot .ordersBar { flex-direction: column !important; align-items: stretch !important; flex-wrap: nowrap; gap: 10px; padding: 12px 18px !important; border-bottom: 2px solid var(--brand-line); background: linear-gradient(180deg, #fff, #f0fdfa); }
        .dashRoot .ordersBar h1 { display: flex; align-items: center; white-space: nowrap; }
        .dashRoot .barRow { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; }
        .dashRoot .liveDot { display: inline-block; width: 9px; height: 9px; margin-right: 10px; border-radius: 50%; background: #10b981; animation: dBlink 1.1s ease-in-out infinite, dLive 1.8s infinite; }
        .dashRoot .liveTag { font-style: normal; margin-left: 10px; padding: 2px 8px; border-radius: 6px; font-size: 10px; font-weight: 900; letter-spacing: .08em; color: #047857; background: #d1fae5; border: 1px solid #6ee7b7; }
        .dashRoot .todayStats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
        .dashRoot .todayTag { font-size: 10px; font-weight: 900; letter-spacing: .1em; color: #92400e; background: #fef3c7; border: 1px solid #fcd34d; padding: 3px 8px; border-radius: 6px; }
        .dashRoot .todayStat { display: flex; align-items: baseline; gap: 6px; padding: 5px 12px; border-radius: 10px; background: #fff; border: 1px solid var(--brand-line); box-shadow: 0 2px 8px rgba(13,148,136,.10); }
        .dashRoot .todayStat b { font-size: 15px; font-weight: 900; color: var(--ink); }
        .dashRoot .todayStat small { font-size: 11px; font-weight: 800; color: var(--muted); }
        .dashRoot .todayStat.rev b { color: var(--gold); }

        /* ---------- Status tabs / tools ---------- */
        .orderToolbar { min-height: 60px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; padding: 4px 0; }
        .statusTabs, .orderTools { display: flex; align-items: center; gap: 8px; }
        .statusTabs { min-width: 0; overflow-x: auto; padding: 4px 0; scrollbar-width: none; }
        .statusTabs::-webkit-scrollbar { display: none; }
        .dashRoot .ordersBar .statusTabs { flex: 1 1 auto; flex-wrap: wrap; overflow: visible !important; width: auto !important; padding: 0; justify-content: flex-start; }
        .orderTools { flex-shrink: 0; }
        .dashRoot .ordersBar .orderTools { width: auto !important; margin-left: auto; }
        .statusTab { white-space: nowrap; padding: 8px 14px; background: #fff; border: 2px solid #cbd5e1; border-radius: 24px; font-size: 12px; font-weight: 800; color: #334155; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
        .statusTab span { margin-left: 4px; color: var(--muted); font-weight: 900; }
        .statusTab i { font-style: normal; margin-right: 4px; }
        .statusTab:hover { transform: translateY(-2px); border-color: var(--brand); box-shadow: 0 4px 12px rgba(13,148,136,.2); }
        .statusTab.selected { color: #fff; background: var(--brand); border-color: var(--brand-d); box-shadow: 0 4px 14px rgba(13,148,136,.4); transform: translateY(-1px); }
        .statusTab.selected span { color: #fff; }
        .dashRoot .statusTab .cnt { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: #f1f5f9; animation: dBump .4s ease; }
        .dashRoot .statusTab.selected .cnt { background: rgba(255,255,255,.25); }
        .orderTools > button, .searchOrders { height: 38px; border: 2px solid #cbd5e1; border-radius: 10px; background: #fff; color: var(--ink); font-weight: 700; }
        .orderTools > button { width: 38px; font-size: 18px; cursor: pointer; display: grid; place-items: center; }
        .orderTools > button:hover, .detailPrintButton:hover { transform: translateY(-2px) rotate(8deg); border-color: var(--brand); color: var(--brand); box-shadow: 0 2px 12px rgba(13,148,136,.25); }
        .searchOrders { display: flex; align-items: center; gap: 8px; padding: 0 12px; box-sizing: border-box; }
        .searchOrders span { font-size: 18px; color: var(--muted); }
        .searchOrders input { width: 110px; border: 0; outline: 0; color: var(--ink); font-size: 12px; font-weight: 700; background: transparent; transition: width .3s var(--ease); }
        .searchOrders input:focus { width: 160px; }
        .dashRoot .searchOrders:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(13,148,136,.15); }
        .orderTools .managePaused { width: auto; height: 36px; flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 0 12px; border: 2px solid #fecaca; border-radius: 8px; background: #fff; color: #dc2626; font-size: 12px; font-weight: 800; white-space: nowrap; cursor: pointer; }
        .orderTools .managePaused b { background: #fef2f2; color: #dc2626; border-radius: 6px; padding: 2px 6px; border: 1.5px solid #f87171; font-weight: 900; }

        /* ---------- Order cards ---------- */
        .dashRoot .scrollCards { padding: var(--sp-1) 6px var(--sp-3) var(--sp-1) !important; gap: var(--sp-2) !important; scrollbar-width: thin; scrollbar-color: #99f6e4 transparent; }
        .orderSummary { border-radius: 12px !important; padding: 16px !important; border: 2px solid #cbd5e1 !important; border-left: 5px solid var(--st, #cbd5e1) !important; box-shadow: 0 2px 10px rgba(15,23,42,.06); animation: dFadeUp .45s var(--ease) both; }
        .orderSummary:hover { transform: translateY(-4px) scale(1.01); border-color: var(--brand) !important; box-shadow: 0 0 0 1px var(--brand), 0 8px 24px rgba(13,148,136,.24) !important; }
        .orderSummary.isSelected { background: var(--brand-wash) !important; box-shadow: 0 0 0 1px var(--brand), 0 8px 24px rgba(13,148,136,.24) !important; }
        .orderSummary.isLate { animation: dFadeUp .45s var(--ease) both, dLate 2.2s ease-in-out .5s infinite; }
        .orderSummary .orderStatus { padding: 4px 10px !important; font-size: 11px !important; border-radius: 8px !important; font-weight: 900 !important; border: 1.5px solid currentColor !important; }
        .dashRoot .orderStatus.isNew { animation: dPulse 1.8s infinite; box-shadow: 0 0 10px rgba(3,105,161,.4); }
        .orderTypeTag, .channelTag { display: inline-flex; align-items: center; margin-right: 6px; padding: 4px 10px; border-radius: 14px; font-size: 12px; font-weight: 800; border: 2px solid; }
        .orderTypeTag { color: var(--brand-d); background: var(--brand-wash); border-color: var(--brand-line); }
        .channelTag { color: #059669; background: #ecfdf5; border-color: #a7f3d0; }
        .orderSummaryItems { border-top: 2px solid #e2e8f0; padding-top: 10px; margin-top: 10px; color: #1e293b; font-size: 13px; font-weight: 800; }
        .orderSummaryItems div { margin: 4px 0; display: flex; justify-content: space-between; }
        .orderSummaryItems div span { color: #475569; font-weight: 700; }
        .orderSummaryItems small { color: var(--muted); font-size: 12px; font-weight: 800; }
        .orderSummaryFooter { display: flex; justify-content: space-between; align-items: center; border-top: 2px solid #e2e8f0; margin-top: 10px; padding-top: 10px; color: var(--muted); font-size: 12px; font-weight: 800; }
        .orderSummaryFooter strong { color: var(--gold); font-size: 15px; font-weight: 900; }
        .dashRoot .agoTag { display: inline-flex; align-items: center; gap: 4px; }

        /* ---------- Empty states + skeleton ---------- */
        .emptyOrders, .emptyDetail { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 200px; padding: 30px; color: var(--muted); font-size: 14px; font-weight: 800; text-align: center; background: linear-gradient(180deg, var(--brand-wash), #fff); border: 2px dashed var(--brand-line); border-radius: 12px; animation: dFadeIn .4s ease both; }
        .dashRoot .emptyIcon { font-size: 44px; animation: dFloat 3s ease-in-out infinite; }
        .dashRoot .skeleton { height: 128px; border-radius: 12px; margin-bottom: var(--sp-2); background: linear-gradient(90deg, #eef2f7 25%, #f8fafc 37%, #eef2f7 63%); background-size: 400% 100%; animation: dShimmer 1.4s linear infinite; }

        /* ---------- Selected order panel (no status tracker) ---------- */
        .detailPanelColumn { overflow: hidden !important; }
        .detailPanelHeading { min-height: 56px; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0; padding-top: 4px; }
        .detailPrintButton { width: 38px; height: 38px; border: 2px solid #cbd5e1; border-radius: 10px; background: #fff; font-size: 18px; cursor: pointer; display: grid; place-items: center; color: #334155; }
        .orderDetailCard { --p: clamp(10px, 1.6vh, 18px); display: flex; flex: 1; flex-direction: column; min-height: 0; position: relative; overflow: hidden; padding: 0 !important; gap: 0; text-align: left; background: #fff; border: 2px solid #5eead4 !important; border-top: 4px solid var(--st) !important; border-radius: 16px !important; box-shadow: 0 14px 34px rgba(15,23,42,.12), 0 0 0 4px rgba(20,184,166,.10), 0 0 22px rgba(20,184,166,.18) !important; animation: dSlideRight .4s var(--ease) both; }
        .orderDetailCard > * { flex-shrink: 0; }
        .billHead { display: flex; align-items: center; gap: 12px; padding: var(--p) calc(var(--p) + 4px); background: linear-gradient(120deg, color-mix(in srgb, var(--st) 18%, #fff), #fff 70%); border-bottom: 3px solid var(--st); }
        .avatar { display: grid; place-items: center; flex: 0 0 auto; width: clamp(34px, 5vh, 46px); height: clamp(34px, 5vh, 46px); border-radius: 50%; color: #fff; font-weight: 900; font-size: 15px; background: linear-gradient(135deg, var(--st), color-mix(in srgb, var(--st) 55%, #000)); box-shadow: 0 0 0 3px #fff, 0 0 16px var(--st); }
        .billHead h2 { margin: 0 !important; font-size: clamp(15px, 2.3vh, 19px) !important; line-height: 1.2; font-weight: 900; color: var(--ink); }
        .billHead .sub { font-family: ui-monospace, Menlo, monospace; font-size: 12px; font-weight: 800; color: var(--muted); }
        .orderDetailCard > .billBody { flex: 1 1 0; min-height: 0; flex-shrink: 1; overflow-y: auto; overscroll-behavior: contain; padding-bottom: var(--p); scrollbar-width: thin; scrollbar-color: #2dd4bf var(--brand-wash); }
        .billBody::-webkit-scrollbar { width: 8px; }
        .billBody::-webkit-scrollbar-thumb { background: #2dd4bf; border-radius: 8px; }
        .billBody::-webkit-scrollbar-track { background: var(--brand-wash); }
        .infoGrid { display: grid; gap: 6px; padding: calc(var(--p) * .8) calc(var(--p) + 4px) 0; }
        .infoRow { display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-radius: 10px; background: #f8fafc; border: 1px solid #eef2f7; font-size: 12.5px; font-weight: 800; color: #334155; text-decoration: none; }
        a.infoRow:hover { background: var(--brand-wash); border-color: var(--brand-line); transform: translateX(3px); }
        .infoRow i { font-style: normal; display: grid; place-items: center; flex: 0 0 auto; width: 24px; height: 24px; border-radius: 8px; background: var(--brand-tint); font-size: 13px; }
        .infoRow span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .customerRequest { display: flex; flex-direction: column; gap: 6px; margin: calc(var(--p) * .7) calc(var(--p) + 4px) 0 !important; padding: 8px 12px !important; border: 2px solid var(--gold-l) !important; border-radius: 10px; background: #fffbeb; color: #92400e; font-size: 13px; font-weight: 800; animation: dLate 2.4s ease-in-out infinite; }
        .customerRequest strong { color: #b45309; font-size: 12px; font-weight: 900; letter-spacing: 0.5px; }
        .orderNotesEditor { display: flex; flex-direction: row !important; align-items: flex-end; gap: 8px !important; margin: calc(var(--p) * .7) calc(var(--p) + 4px) 0 !important; padding: 8px !important; border: 2px solid #cbd5e1; border-radius: 10px; background: #f8fafc; }
        .orderNotesEditor label { flex: 1; display: flex; flex-direction: column; gap: 3px !important; color: #1e293b; font-size: 11px !important; font-weight: 900; }
        .orderNotesEditor textarea { width: 100%; box-sizing: border-box; height: 34px; padding: 6px 10px !important; border: 2px solid #94a3b8; border-radius: 8px; background: #fff; color: var(--ink); font: inherit; font-size: 13px; font-weight: 700; resize: none !important; outline: none; }
        .saveOrderNotesButton { align-self: flex-end !important; white-space: nowrap; padding: 8px 14px; border: 2px solid #047857; border-radius: 8px; background: #059669; color: #fff; font-size: 12px; font-weight: 900; cursor: pointer; box-shadow: 0 2px 5px rgba(5,150,105,.2); }
        .saveOrderNotesButton:hover { background: #047857; transform: translateY(-2px); box-shadow: 0 0 16px rgba(5,150,105,.6); }
        .saveOrderNotesButton:disabled { cursor: wait; opacity: .65; }
        .prepTimeControl { display: flex; justify-content: space-between; align-items: center; min-height: 0 !important; margin: calc(var(--p) * .7) calc(var(--p) + 4px) 0 !important; padding: 5px 10px !important; border: 2px solid var(--brand-line) !important; border-radius: 999px !important; background: var(--brand-wash) !important; color: #1e293b; font-size: 12px; font-weight: 900; }
        .prepTimeControl > div { display: flex; align-items: center; gap: 10px; color: var(--ink); }
        .prepTimeControl button { width: 26px !important; height: 26px !important; border: 2px solid #94a3b8; border-radius: 50% !important; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.08); font-size: 16px; font-weight: 900; cursor: pointer; display: grid; place-items: center; }
        .prepTimeControl button:hover { border-color: var(--brand); color: var(--brand); transform: scale(1.12); }
        .prepTimeControl small { font-size: 12px; font-weight: 800; color: #475569; }
        .itemsHeading { padding: calc(var(--p) * .8) calc(var(--p) + 4px) 4px; margin: 0 !important; font-size: 11px !important; color: var(--muted) !important; font-weight: 900; letter-spacing: 0.5px; }
        .detailItems { display: flex; flex-direction: column; gap: 6px; padding: 0 calc(var(--p) + 4px); }
        .detailItem { flex-shrink: 0; padding: 7px 10px !important; border: 1px solid #e2e8f0 !important; border-radius: 10px; background: #fff; box-shadow: 0 1px 4px rgba(15,23,42,.05); color: var(--ink); font-size: 14px; font-weight: 800; animation: dFadeUp .4s var(--ease) both; }
        .detailItem:hover { border-color: var(--brand) !important; transform: translateX(3px); }
        .detailItemLine { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
        .detailItemLine > span { display: flex; align-items: center; gap: 8px; }
        .detailItemLine strong { white-space: nowrap; font-weight: 900; color: var(--ink); }
        .detailItemDescription { padding: 4px 0 0 10px; color: #475569; font-size: 12px; font-weight: 700; }
        .qtyBadge { display: inline-grid; place-items: center; min-width: 26px; height: 22px; padding: 0 6px; border-radius: 7px; background: linear-gradient(135deg, var(--brand), var(--brand-l)); color: #fff; font-size: 11px; font-weight: 900; }
        .billFoot { flex: 0 0 auto; border-top: 1px solid #e2e8f0; background: #fff; box-shadow: 0 -8px 16px rgba(15,23,42,.06); }
        .orderTotals { margin: calc(var(--p) * .6) 0 0 !important; padding: calc(var(--p) * .6) calc(var(--p) + 4px) 0 !important; border-top: 2px dashed #cbd5e1; }
        .billFoot .orderTotals { margin-top: 0 !important; border-top: 0; }
        .orderTotals > div { display: flex; justify-content: space-between; padding: 2px 0 !important; color: #475569; font-size: 12.5px !important; font-weight: 800; }
        .orderTotals > div strong:last-child { color: var(--ink); font-weight: 900; }
        .orderTotals .totalLine { margin-top: 2px !important; padding-top: 4px !important; border-top: 0 !important; color: var(--ink); font-size: 16px; font-weight: 900; }
        .orderTotals .totalLine strong:last-child { color: var(--gold) !important; font-size: clamp(18px, 3vh, 24px) !important; text-shadow: 0 0 14px rgba(251,191,36,.55); }
        .detailActionBar { position: static !important; margin: 0 !important; padding: calc(var(--p) * .7) calc(var(--p) + 4px) calc(var(--p) + 2px) !important; border-top: 0 !important; background: transparent !important; }
        .prepareButton { position: relative; overflow: hidden; width: 100%; min-height: clamp(38px, 6vh, 48px) !important; border: 0 !important; border-radius: 12px !important; color: #fff; font-size: 14px; font-weight: 900; letter-spacing: .02em; cursor: pointer; background: linear-gradient(135deg, var(--st), color-mix(in srgb, var(--st) 60%, #000)) !important; box-shadow: 0 6px 18px color-mix(in srgb, var(--st) 45%, transparent), inset 0 0 0 1px rgba(255,255,255,.15) !important; }
        .prepareButton::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 35%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.45), transparent); animation: dShine 3.2s ease-in-out infinite; }
        .prepareButton:hover { transform: translateY(-2px); box-shadow: 0 0 26px var(--st) !important; }
        .completedMessage { display: block; padding: 12px; color: #059669; text-align: center; font-size: 13px; font-weight: 900; background: #ecfdf5; border: 2px solid #a7f3d0; border-radius: 10px; box-shadow: 0 0 12px rgba(5,150,105,.25); }

        /* ---------- Modals / popup / toast ---------- */
        .dashRoot .modalOverlay { animation: dFadeIn .25s ease both; padding: var(--sp-3); box-sizing: border-box; }
        .dashRoot .popupCard, .dashRoot .profileCard { width: min(92vw, 460px) !important; max-height: 90dvh; overflow-y: auto; box-sizing: border-box; animation: dPop .45s var(--ease) both; box-shadow: 0 30px 70px rgba(0,0,0,.3), 0 0 40px rgba(13,148,136,.2) !important; }
        .dashRoot .popupCard .bell { display: inline-block; font-size: 38px; margin-bottom: 8px; transform-origin: top center; animation: dRing 1.2s ease .3s 2; filter: drop-shadow(0 0 10px rgba(250,204,21,.8)); }
        .dashRoot .toast { animation: dToast .4s var(--ease) both; max-width: calc(100vw - 32px); }
        .dashRoot .profileRow:hover { background: var(--brand-wash) !important; transform: translateX(3px); }
        .dashRoot .primaryModalBtn { position: relative; overflow: hidden; background: linear-gradient(135deg, var(--brand), var(--brand-l)) !important; box-shadow: 0 6px 16px rgba(13,148,136,.4); }
        .dashRoot .primaryModalBtn:hover { box-shadow: 0 0 22px rgba(20,184,166,.8); transform: translateY(-2px); }
        .dashRoot input:focus, .dashRoot textarea:focus { border-color: var(--brand) !important; box-shadow: 0 0 0 3px rgba(20,184,166,.25) !important; }
        .dashRoot .navOverlay { display: none; }

        /* ---------- Overall size: scaled like browser zoom, skipped on phones ---------- */
        @media (min-width: 681px) { .dashRoot { zoom: var(--ui-scale); } }

        /* ---------- Responsive ---------- */
        @media (max-height: 780px) {
          .infoGrid { grid-template-columns: 1fr 1fr; }
          .infoRow.addr { grid-column: 1 / -1; }
        }
        @media (max-height: 700px) {
          .dashRoot .bar { display: none; }
        }
        @media (max-width: 950px) {
          .orderToolbar { align-items: flex-start; flex-direction: column; padding: 8px 0; height: auto; }
          .statusTabs { width: 100%; overflow-x: auto; padding-bottom: 4px; }
          .orderTools { width: 100%; flex-wrap: wrap; }
          .searchOrders { flex: 1; }
          .searchOrders input { width: 100%; }
          .splitViewWrapper { padding-left: 12px !important; padding-right: 12px !important; }
          .detailPanelColumn { padding-left: 10px !important; }
          .dashRoot .ordersHeading { padding: var(--sp-3) var(--sp-3) var(--sp-2); }
          .dashRoot .ordersBar .statusTabs { flex: 1 1 100%; order: 0; }
          .dashRoot .ordersBar .orderTools { margin-left: 0; width: 100% !important; }
          .dashRoot .orderTools .managePaused { flex: 1 1 100%; justify-content: center; }
        }
        @media (max-width: 680px) {
          .dashboardSidebar:not(.dashboardSidebarExpanded) { width: 50px !important; }
          .dashboardSidebarExpanded { width: 230px !important; position: absolute; inset: 0 auto 0 0; z-index: 1000; box-shadow: 10px 0 30px rgba(15,23,42,0.18); animation: dSlideLeft .3s var(--ease) both; }
          .dashRoot .navOverlay { display: block; position: fixed; inset: 0; z-index: 900; background: rgba(2,12,9,.55); backdrop-filter: blur(3px); animation: dFadeIn .25s ease both; }
          .header { padding: 0 12px !important; height: 58px !important; }
          .topBrand { min-width: 0; }
          .topBrand small, .alertButton, .profileName { display: none; }
          .headerActions { gap: 6px; }
          .profileButton { padding: 4px 8px 4px 4px; }
          .ordersHeading { padding: 12px; }
          .ordersHeading h1 { font-size: 18px; }
          .dashRoot .ordersBar { flex-direction: column !important; align-items: stretch !important; }
          .dashRoot .todayStats { justify-content: flex-start; }
          .splitViewWrapper { flex-direction: column; overflow-y: auto !important; padding: 0 var(--sp-2) var(--sp-3) !important; gap: var(--sp-3) !important; }
          .masterListColumn { flex: 0 0 auto !important; min-height: 220px; max-height: 60dvh; }
          .detailPanelColumn { flex: 1 0 55%; min-height: 80dvh !important; border-left: 0 !important; border-top: 2px solid #cbd5e1 !important; padding: var(--sp-3) 0 0 !important; }
          .orderDetailCard { min-height: 0; }
          .dashRoot .detailItems { overflow: visible; }
          .dashRoot .statusTab, .dashRoot .orderTools > button, .dashRoot .searchOrders { min-height: 42px; }
          .dashRoot .toast { left: 16px; right: 16px; bottom: 16px !important; }
          .dashRoot .profileRow { flex-direction: column; align-items: flex-start !important; gap: 4px; }
        }
        @media (hover: none) {
          .dashRoot .orderSummary:hover, .dashRoot .navItem:hover, .dashRoot .statusTab:hover { transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .dashRoot *, .dashRoot *::before, .dashRoot *::after { animation: none !important; transition: none !important; }
        }
        @media print {
          body * { visibility: hidden !important; }
          #printable-thermal-receipt, #printable-thermal-receipt * { visibility: visible !important; }
          #printable-thermal-receipt { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; box-shadow: none !important; border: none !important; background: #fff !important; margin: 0 !important; padding: 24px !important; z-index: 999999 !important; }
          #printable-thermal-receipt .orderNotesEditor { display: none !important; }
        }
      `}</style>

      {/* Mobile drawer overlay */}
      {isNavExpanded && <div className="navOverlay" onClick={() => setIsNavExpanded(false)} />}

      {/* Sidebar */}
      <div className={`dashboardSidebar${isNavExpanded ? ' dashboardSidebarExpanded' : ''}`} style={{ ...styles.sidebar, width: isNavExpanded ? '230px' : '56px' }}>
        <button type="button" className="sidebarToggle" aria-label={isNavExpanded ? t('collapseNav') : t('expandNav')} aria-expanded={isNavExpanded} onClick={() => setIsNavExpanded(expanded => !expanded)}>
          <span></span><span></span><span></span>
        </button>
        <ul className="sidebarNavLinks" style={styles.navLinks}>
          {['Online Orders', 'Counter POS', 'Tables', 'Kitchen', 'Menu', 'Reports', 'Promotions', 'Customers', 'Complaints', 'Gallery', 'Settings'].map((tab) => {
            const isActive = activeTab === tab;
            const isHovered = hoveredTab === tab;
            return (
              <li
                key={tab}
                className={`navItem${isActive ? ' navItemActive' : ''}`}
                style={{ ...styles.navItem, ...(isActive ? styles.navItemActive : {}), ...(isHovered && !isActive ? styles.navItemHover : {}) }}
                onClick={() => setActiveTab(tab)}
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
      </div>

      {/* Main Content */}
      <div style={styles.mainContent}>
        <div className="header" style={styles.header}>
          <div className="topBrand">
            <span className="topBrandMark">🍽</span>
            <div><strong>Orders24</strong><small>By Aadvik</small></div>
          </div>
          <div className="headerActions">
            <button className="alertButton" onClick={handleEnableAlerts}>
              <span>♧</span> {alertsEnabled ? t('alertsEnabled') : t('enableAlerts')}
            </button>
            <button onClick={() => setActiveTab('Menu')} style={styles.pausedItemsBtn}>
              🔴 {t('managePausedItems')} <span style={styles.pausedCountBadge}>{pausedCount}</span>
            </button>

            {/* Single profile control + dropdown (Sign Out lives inside as Logout) */}
            <div className="profileWrap" ref={profileMenuRef}>
              <button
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
                    <button type="button" role="menuitem" className="pmItem" onClick={() => { setShowProfileMenu(false); setShowProfileModal(true); setIsEditingProfile(false); }}>
                      <ProfileIcon name="user" /> {tr('profileMenuProfile', 'Profile')}
                    </button>
                    <button type="button" role="menuitem" className="pmItem" onClick={() => { setShowProfileMenu(false); showToast(tr('changePasswordSoon', 'Change Password is coming soon')); }}>
                      <ProfileIcon name="lock" /> {tr('changePasswordLabel', 'Change Password')}
                    </button>
                    <button type="button" role="menuitem" className={`pmItem${activeTab === 'Settings' ? ' active' : ''}`} onClick={() => { setShowProfileMenu(false); setActiveTab('Settings'); }}>
                      <ProfileIcon name="settings" /> {t('navSettings')}
                    </button>
                    <div className="pmDivider" />
                    <button type="button" role="menuitem" className="pmItem danger" onClick={() => { setShowProfileMenu(false); onLogout(); }}>
                      <ProfileIcon name="logout" /> {tr('logoutLabel', 'Logout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tables Status Bar */}
        <div className="tablesBar" style={styles.tablesStatusBar} onClick={() => setActiveTab('Tables')}>
          <div style={{display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#1e293b', fontSize: '12px'}}>
            <span>♜</span>
            <span>{t('navTables')}</span>
            <span style={{color: '#cbd5e1'}}>·</span>
            <span style={{color: '#16a34a'}}>{tableStats.open}/{tableStats.total} {t('tablesOpen')}</span>
            <span style={{color: '#cbd5e1'}}>·</span>
            <span>{tableStats.occupied} {t('tablesOccupied')}</span>
            <span style={{backgroundColor: '#0d9488', color: '#fff', padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '900'}}>{tableStats.billing} {t('tablesBilling')}</span>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}><div className="tblProg" title={`${tablePct}% ${t('tablesOccupied')}`}><i style={{width: `${tablePct}%`}} /></div><span style={{color: '#64748b', fontSize: '16px', fontWeight: '900'}}>›</span></div>
        </div>

        {isOrdersFallback && activeTab === 'Online Orders' && (
          <div style={styles.fallbackNoticeBar}>
            <span style={{color: '#dc2626', fontWeight: '900'}}>⚠️ {t('connectionNotice')}:</span> {t('ordersEndpointError')}
          </div>
        )}

        {/* Dynamic Module Router */}
        {activeTab === 'Online Orders' && (
          <div className="moduleFade" style={styles.onlineOrdersContainer}>
            <div className="ordersHeading ordersBar">
              <div className="barRow">
                <h1><span className="liveDot" />{t('onlineOrdersTitle')}<em className="liveTag">{t('liveTag')}</em></h1>
                <div className="todayStats">
                  <span className="todayTag">{t('todayTag')}</span>
                  <div className="todayStat"><b>{todayCount}</b><small>{t('statOrders')}</small></div>
                  <div className="todayStat"><b>{todayItems}</b><small>{t('statItemsSold')}</small></div>
                  <div className="todayStat rev"><b>₹{Math.round(todayRevenue).toLocaleString('en-IN')}</b><small>{t('statRevenue')}</small></div>
                </div>
              </div>
              <div className="barRow">
                <div className="statusTabs" role="tablist">
                  {orderStatusTabs.map(status => (
                    <button
                      key={status}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === status}
                      className={`statusTab${statusFilter === status ? ' selected' : ''}`}
                      onClick={() => {
                        setStatusFilter(status);
                        const matchingOrders = orders.filter(order => order.status.toLowerCase() === status.toLowerCase());
                        if (matchingOrders.length > 0) setSelectedOrder(matchingOrders[0]);
                      }}
                    >
                      <i>{STATUS_ICONS[status]}</i>{translateDbValue(status)} <span className="cnt" key={countByStatus(status)}>{countByStatus(status)}</span>
                    </button>
                  ))}
                </div>
                <div className="orderTools">
                  <button title={t('refreshOrders')} onClick={() => { setLoadingOrders(true); setRefreshTick(tick => tick + 1); }}>↻</button>
                  <label className="searchOrders"><span>⌕</span><input value={orderSearch} onChange={event => setOrderSearch(event.target.value)} placeholder={t('searchOrdersPlaceholder')} /></label>
                  <button className="managePaused" onClick={() => setActiveTab('Menu')}>{t('managePausedShort')} <b>{pausedCount}</b></button>
                </div>
              </div>
            </div>

            <div className="splitViewWrapper" style={styles.splitViewWrapper}>
              <div className="masterListColumn" style={styles.masterListColumn}>
                <div className="scrollCards" style={styles.scrollableCards}>
                  {loadingOrders ? (
                    <>{[0, 1, 2].map(i => <div key={i} className="skeleton" />)}</>
                  ) : filteredOrders.length === 0 ? (
                    <div className="emptyOrders"><span className="emptyIcon">{orders.length === 0 ? '🍽️' : '🔍'}</span><span>{orders.length === 0 ? t('noOrdersYet') : t('noMatchingOrders')}</span></div>
                  ) : (
                    filteredOrders.map((order, idx) => {
                      const isSelected = selectedOrder?.orderId === order.orderId;
                      const isHovered = hoveredCardId === order.orderId;
                      const ago = timeAgo(order.timestamp, nowTick);
                      const late = ago.mins !== null && ago.mins >= 15 && ['New', 'Accepted'].includes(order.status);
                      return (
                        <div
                          key={order.orderId || order.id}
                          className={`orderSummary${isSelected ? ' isSelected' : ''}${late ? ' isLate' : ''}`}
                          style={{ ...styles.orderSummaryCard, '--st': STATUS_COLORS[order.status] || '#16a34a', animationDelay: `${Math.min(idx, 8) * 50}ms`, borderColor: isSelected || isHovered ? '#0d9488' : '#cbd5e1', backgroundColor: '#fff' }}
                          onClick={() => setSelectedOrder(order)}
                          onMouseEnter={() => setHoveredCardId(order.orderId)}
                          onMouseLeave={() => setHoveredCardId(null)}
                        >
                          <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: '8px'}}>
                            <div>
                              <strong style={{fontSize: '16px', color: '#0f172a', fontWeight: '900'}}>{order.customer}</strong>
                              <div style={{fontSize: '12px', color: '#64748b', fontWeight: '800'}}>{order.id}</div>
                            </div>
                            <span className={`orderStatus${order.status === 'New' ? ' isNew' : ''}`} style={styles.statusBadgeSmall(order.status)}>{translateDbValue(order.status)}</span>
                          </div>

                          <div style={{fontSize: '12px', color: '#64748b', marginBottom: '10px', fontWeight: '700'}}>
                            <span className="orderTypeTag">♧ {translateDbValue(order.type)}</span> <span className="channelTag">◉ {translateDbValue(order.channel)}</span>
                          </div>

                          <div className="orderSummaryItems">
                            {order.items.slice(0, 2).map((it, i2) => (
                              <div key={i2}><span>{it.name}</span> <strong>×{it.qty}</strong></div>
                            ))}
                            {order.items.length > 2 && <small>+ {order.items.length - 2} {t('moreItems')}</small>}
                          </div>

                          <div className="orderSummaryFooter">
                            <span className="agoTag">🕒 {ago.text}</span><strong>₹{order.total.toFixed(2)}</strong>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="detailPanelColumn" style={styles.detailPanelColumn}>
                <div className="detailPanelHeading">
                  <div style={styles.listHeaderTitle}>{t('selectedOrderHeading')}</div>
                  {selectedOrder && (
                    <button onClick={handlePrintReceipt} className="detailPrintButton" title={t('printOrderTitle')}>⎙</button>
                  )}
                </div>

                {selectedOrder ? (
                  (() => {
                    const stc = STATUS_COLORS[selectedOrder.status] || '#16a34a';
                    const doneStatus = ['Picked Up', 'Completed'].includes(selectedOrder.status);
                    const nextColor = STATUS_COLORS[NEXT_STATUS[selectedOrder.status]] || stc;
                    const initials = String(selectedOrder.customer || '?').split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
                    return (
                      <div className="orderDetailCard" key={selectedOrder.orderId} id="printable-thermal-receipt" style={{ '--st': stc }}>
                        <div className="billHead">
                          <span className="avatar">{initials}</span>
                          <div style={{ minWidth: 0 }}>
                            <h2>{selectedOrder.customer}</h2>
                            <div className="sub">{selectedOrder.id}</div>
                          </div>
                        </div>

                        <div className="billBody">
                        <div className="infoGrid">
                          <a className="infoRow" href={`tel:${selectedOrder.phone}`}><i>📞</i><span>{selectedOrder.phone}</span></a>
                          <div className="infoRow"><i>🕒</i><span>{timeAgo(selectedOrder.timestamp, nowTick).text} · {translateDbValue(selectedOrder.type)} · {translateDbValue(selectedOrder.channel)}</span></div>
                          <a className="infoRow addr" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedOrder.address || '')}`} target="_blank" rel="noopener noreferrer"><i>📍</i><span>{selectedOrder.address}</span></a>
                        </div>

                        {getOrderNote(selectedOrder) && (
                          <div className="customerRequest">
                            <strong>⚠ {t('orderNoteSharedBanner')}</strong>
                            <span style={{whiteSpace: 'pre-wrap'}}>{getOrderNote(selectedOrder)}</span>
                          </div>
                        )}
                        <div className="orderNotesEditor">
                          <label>
                            {t('orderNoteLabel')}
                            <textarea value={orderNote} onChange={event => setOrderNote(event.target.value)} rows={1} placeholder={t('orderNotePlaceholder')} />
                          </label>
                          <button type="button" className="saveOrderNotesButton" onClick={saveOrderNotes} disabled={savingOrderNotes}>
                            {savingOrderNotes ? t('savingDots') : t('saveNotesBtn')}
                          </button>
                        </div>

                        <div className="prepTimeControl">
                          <span>◷   {t('prepLabel')}</span>
                          <div>
                            <button aria-label={t('decreasePrepTime')} onClick={() => setPrepMinutes(minutes => Math.max(5, minutes - 5))}>−</button>
                            <strong>{prepMinutes}<small> {t('minShort')}</small></strong>
                            <button aria-label={t('increasePrepTime')} onClick={() => setPrepMinutes(minutes => minutes + 5)}>+</button>
                          </div>
                        </div>

                        <div className="itemsHeading">
                          {t('itemsUpper')} ({selectedOrder.items.length} {t('linesUpper')} · {selectedOrder.items.reduce((sum, item) => sum + item.qty, 0)} {t('qtyUpper')})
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

                        </div>

                        <div className="billFoot">
                        <div className="orderTotals">
                          <div><span>{t('subtotal')}</span><strong>₹{selectedOrder.subtotal.toFixed(2)}</strong></div>
                          <div><span>{t('taxMapped')}</span><strong>₹{(selectedOrder.totalTax || (selectedOrder.subtotal * 0.05)).toFixed(2)}</strong></div>
                          <div className="totalLine"><strong>{t('total')}</strong><strong>₹{selectedOrder.total.toFixed(2)}</strong></div>
                        </div>

                        <div className="detailActionBar">
                          {!doneStatus ? (
                            <button onClick={() => updateOrderStatus(selectedOrder.orderId, selectedOrder.status)} className="prepareButton" style={{ '--st': nextColor }}>
                              ♧  {getNextActionLabel(selectedOrder.status)}
                            </button>
                          ) : (
                            <span className="completedMessage">{t('orderCompletedMsg')} ✓</span>
                          )}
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

      {/* 🔔 Custom Professional New Order Popup Modal */}
      {newOrderPopup && (
        <div className="modalOverlay" style={styles.modalOverlay}>
          <div className="popupCard" style={styles.popupCard}>
            <div className="bell">🔔</div>
            <h3 style={{margin: '0 0 6px 0', fontSize: '20px', fontWeight: '950', color: '#0f172a'}}>{t('newOrderPopupTitle')}</h3>
            <p style={{margin: '0 0 16px 0', fontSize: '13px', color: '#64748b', fontWeight: '800'}}>
              {t('orderWord')} <b>{newOrderPopup.id}</b> {t('fromWord')} <b>{newOrderPopup.customer}</b> (₹{newOrderPopup.total})
            </p>
            <div style={{display: 'flex', gap: '10px', width: '100%'}}>
              <button
                onClick={() => {
                  setSelectedOrder(newOrderPopup);
                  setActiveTab('Online Orders');
                  setNewOrderPopup(null);
                }}
                className="primaryModalBtn"
                style={styles.primaryModalBtn}
              >
                {t('viewOrderBtn')}
              </button>
              <button
                onClick={() => setNewOrderPopup(null)}
                style={styles.secondaryModalBtn}
              >
                {t('dismissBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 Custom Toast Banner */}
      {toastMessage && (
        <div className="toast" style={{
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

      {/* Modern Styled Profile Modal */}
      {showProfileModal && (
        <div className="modalOverlay" style={styles.modalOverlay} onClick={() => setShowProfileModal(false)}>
          <div className="profileCard" style={styles.modernProfileCard} onClick={(e) => e.stopPropagation()}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1.5px solid #f1f5f9', paddingBottom: '14px'}}>
              <div>
                <h3 style={{margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '950'}}>{t('adminProfileTitle')}</h3>
                <span style={{fontSize: '12px', color: '#64748b', fontWeight: '700'}}>{t('adminProfileSubtitle')}</span>
              </div>
              <button onClick={() => setShowProfileModal(false)} style={styles.closeXBtn}>✕</button>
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
                  <button onClick={() => setIsEditingProfile(true)} className="primaryModalBtn" style={styles.primaryModalBtn}>{t('editProfileBtn')}</button>
                  <button onClick={() => setShowProfileModal(false)} style={styles.secondaryModalBtn}>{t('closeBtn')}</button>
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
  container: { display: 'flex', position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#f8fafc', overflow: 'hidden', fontFamily: 'Inter, sans-serif', boxSizing: 'border-box', margin: 0, padding: 0 },
  sidebar: { width: '56px', backgroundColor: '#fff', display: 'flex', flexDirection: 'column', color: '#334155', height: '100%', flexShrink: 0 },
  brandBox: { display: 'none', alignItems: 'center', gap: '12px', padding: '22px 20px', borderBottom: '1px solid #e2e8f0' },
  logoIcon: { fontSize: '26px' },
  brandName: { fontSize: '19px', fontWeight: '900', letterSpacing: '0.02em' },
  brandSub: { fontSize: '11px', color: '#0d9488', fontWeight: '800', letterSpacing: '0.05em' },
  navLinks: { listStyle: 'none', padding: '10px 0', margin: 0, flex: 1, overflowY: 'auto' },
  navItem: { padding: '10px 0', margin: '3px 6px', height: '44px', fontSize: '14px', color: '#64748b', cursor: 'pointer', display: 'flex', justifyContent: 'center', textAlign: 'center', fontWeight: '700', transition: 'all 0.2s', borderRadius: '10px' },
  navItemHover: { backgroundColor: '#f0fdfa', color: '#0f766e' },
  navItemActive: { padding: '10px 0', margin: '3px 6px', height: '44px', fontSize: '14px', color: '#0f766e', backgroundColor: '#ccfbf1', cursor: 'pointer', display: 'flex', justifyContent: 'center', fontWeight: '900', textAlign: 'center', borderRadius: '10px' },
  badgeCount: { backgroundColor: '#fbbf24', color: '#422006', fontSize: '12px', padding: '2px 9px', borderRadius: '12px', fontWeight: '900' },
  mainContent: { flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', minWidth: 0, backgroundColor: '#fff' },
  header: { height: '65px', backgroundColor: '#fff', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', flexShrink: 0, position: 'relative', zIndex: 20 },
  tablesStatusBar: { backgroundColor: '#f0fdfa', border: '2px solid #99f6e4', margin: '8px 18px', padding: '8px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', flexShrink: 0, fontSize: '12px', transition: 'background 0.2s', borderRadius: '10px' },
  fallbackNoticeBar: { backgroundColor: '#fffbe8', border: '2px solid #fcd34d', margin: '8px 18px', padding: '10px 14px', fontSize: '13px', color: '#92400e', textAlign: 'left', flexShrink: 0, borderRadius: '10px', fontWeight: '700' },
  pausedItemsBtn: { backgroundColor: '#fff', border: '2px solid #dc2626', padding: '8px 16px', borderRadius: '10px', fontSize: '12px', fontWeight: '800', color: '#dc2626', cursor: 'pointer', display: 'none', alignItems: 'center', gap: '8px', transition: 'all 0.2s' },
  pausedCountBadge: { backgroundColor: '#dc2626', color: '#fff', fontSize: '11px', padding: '2px 7px', borderRadius: '10px', fontWeight: '900' },
  onlineOrdersContainer: { display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', backgroundColor: '#fff', minWidth: 0 },
  splitViewWrapper: { display: 'flex', flex: 1, padding: '0 18px 14px', gap: '16px', overflow: 'hidden', minHeight: 0, minWidth: 0 },
  masterListColumn: { flex: '1 1 52%', display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0, minWidth: 0 },
  detailPanelColumn: { flex: '1 1 48%', display: 'flex', flexDirection: 'column', overflowY: 'hidden', minHeight: 0, minWidth: 0, padding: '0 0 0 14px', borderLeft: '2px solid #cbd5e1' },
  scrollableCards: { display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', flex: 1, padding: '0 6px 10px 0' },
  orderSummaryCard: { border: '2px solid #cbd5e1', borderRadius: '12px', padding: '16px', cursor: 'pointer', backgroundColor: '#fff', textAlign: 'left', flexShrink: 0, transition: 'all 0.2s ease' },
  statusBadgeSmall: (status) => ({
    backgroundColor: status === 'New' ? '#e0f2fe' : status === 'Accepted' ? '#fef9c3' : status === 'Preparing' ? '#ffedd5' : status === 'Ready' ? '#ede9fe' : '#dcfce7',
    color: status === 'New' ? '#0369a1' : status === 'Accepted' ? '#854d0e' : status === 'Preparing' ? '#c2410c' : status === 'Ready' ? '#6d28d9' : '#15803d',
    fontSize: '12px', fontWeight: '900', padding: '5px 12px', borderRadius: '8px', textTransform: 'uppercase', border: '1.5px solid currentColor'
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