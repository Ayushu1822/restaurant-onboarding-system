// FILE: src/components/TablesModule.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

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

function getLoggedInEmail() {
  return (
    localStorage.getItem('userEmail') ||
    localStorage.getItem('user_email') ||
    sessionStorage.getItem('userEmail') ||
    sessionStorage.getItem('user_email') ||
    ''
  ).trim();
}

function getAuthHeaders() {
  const token =
    localStorage.getItem('auth_token') ||
    sessionStorage.getItem('auth_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

function hasKitchenModuleAccess() {
  const raw =
    localStorage.getItem('allowed_modules') ||
    sessionStorage.getItem('allowed_modules');
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.includes('Kitchen') : true;
  } catch {
    return true;
  }
}

function getTableStorageKeys(email, tableId) {
  const scope = (email || 'default').toLowerCase();
  return {
    orderIdKey: `table_order_id_${scope}_${tableId}`,
    cartKey: `table_cart_${scope}_${tableId}`,
    lastSentKey: `table_last_sent_${scope}_${tableId}`,
    afterKotKey: `table_after_kot_${scope}_${tableId}`,
    afterKotHistoryKey: `table_after_kot_history_${scope}_${tableId}`,
    clearedOrderIdsKey: `table_cleared_orders_${scope}_${tableId}`,
    clearedAtKey: `table_cleared_at_${scope}_${tableId}`
  };
}

function normalizeKitchenStatus(rawStatus) {
  if (!rawStatus) return '';
  const cleaned = String(rawStatus).trim();
  const upper = cleaned.toUpperCase();
  if (upper === 'NEW' || upper === 'PENDING' || upper === 'RUNNING ADDITION') return 'New';
  if (
    upper === 'PREPARING' ||
    upper === 'IN_PROGRESS' ||
    upper === 'IN PROGRESS' ||
    upper === 'COOKING' ||
    upper === 'ACCEPTED' ||
    upper === 'READY'
  ) {
    return 'Preparing';
  }
  if (
    upper === 'COMPLETED' ||
    upper === 'DONE' ||
    upper === 'SERVED' ||
    upper === 'DELIVERED' ||
    upper === 'PICKED UP' ||
    upper === 'SETTLED' ||
    upper === 'PAID'
  ) {
    return 'Completed';
  }
  return cleaned;
}

function isOrderCompletedStatus(rawStatus) {
  const upper = String(rawStatus || '').trim().toUpperCase();
  return (
    upper === 'COMPLETED' ||
    upper === 'DONE' ||
    upper === 'SERVED' ||
    upper === 'DELIVERED' ||
    upper === 'PICKED UP' ||
    upper === 'SETTLED' ||
    upper === 'PAID'
  );
}

function getOrderTimestampMs(order) {
  const raw =
    order?.updatedAt ||
    order?.updated_at ||
    order?.completedAt ||
    order?.completed_at ||
    order?.createdAt ||
    order?.created_at ||
    order?.timestamp ||
    '';
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function matchTableFromOrder(order, tableName, tableId) {
  if (!order) return false;
  const channel = String(order.channel || '').trim().toUpperCase();
  const orderType = String(order.type || order.orderType || order.order_type || '').trim().toUpperCase();
  if (
    channel === 'ONLINE' ||
    channel === 'SWIGGY' ||
    channel === 'ZOMATO' ||
    channel === 'WEB' ||
    channel === 'APP' ||
    orderType === 'TAKEAWAY' ||
    orderType === 'DELIVERY' ||
    orderType === 'COUNTER POS'
  ) {
    return false;
  }

  const targetName = String(tableName || '').trim().toLowerCase();
  const targetId = String(tableId || '').trim().toLowerCase();

  const candidates = [
    order.tableId,
    order.tableName,
    order.table,
    order.tableNumber,
    order.displayId,
    order.display_id,
    order.customer,
    order.customerName,
    order.customer_name
  ]
    .filter(Boolean)
    .map(v => String(v).trim().toLowerCase());

  if (targetId && candidates.includes(targetId)) return true;
  if (!targetName) return false;

  return candidates.some(val => {
    if (val === targetName || val === `table ${targetName}` || val === `t ${targetName}`) {
      return true;
    }
    const regex = new RegExp(`(?:^|\\b|table\\s*)${targetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\b|\\s*\\(|$)`, 'i');
    return regex.test(val);
  });
}

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mergeCumulativeAddedItems(existingHistory, newDeltaItems) {
  const merged = Array.isArray(existingHistory)
    ? existingHistory.map(item => ({ ...item }))
    : [];

  (newDeltaItems || []).forEach(delta => {
    const matchIndex = merged.findIndex(
      entry => String(entry.id) === String(delta.id) || entry.name === delta.name
    );
    if (matchIndex >= 0) {
      merged[matchIndex] = {
        ...merged[matchIndex],
        qty: (Number(merged[matchIndex].qty) || 0) + (Number(delta.qty) || 0),
        isNewItem: merged[matchIndex].isNewItem || Boolean(delta.isNewItem)
      };
    } else {
      merged.push({
        ...delta,
        qty: Number(delta.qty) || 1,
        isNewItem: delta.isNewItem !== undefined ? Boolean(delta.isNewItem) : true
      });
    }
  });

  return merged;
}

export default function TablesModule() {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const hasKitchen = hasKitchenModuleAccess();

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [restaurantId, setRestaurantId] = useState('');
  const [fullProfile, setFullProfile] = useState({});

  const [captainsList, setCaptainsList] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [kitchenOrderStatuses, setKitchenOrderStatuses] = useState({});
  const [liveTableOrders, setLiveTableOrders] = useState({});
  const [menuSearchQuery, setMenuSearchQuery] = useState('');

  const [selectedTable, setSelectedTable] = useState(null);
  const [activeOrderTable, setActiveOrderTable] = useState(null);

  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches
  );
  const [showMobileCart, setShowMobileCart] = useState(false);

  // Table Reservation modal state
  const [showReserveForm, setShowReserveForm] = useState(false);
  const [reserveForm, setReserveForm] = useState({
    guestName: '',
    guestPhone: '',
    time: '',
    pax: '',
    note: ''
  });

  // Full-page views: billing page and receipt page
  const [showBillingPage, setShowBillingPage] = useState(false);
  const [showReceiptPage, setShowReceiptPage] = useState(false);
  const [completedOrderReceipt, setCompletedOrderReceipt] = useState(null);
  const [receiptConfig, setReceiptConfig] = useState({
    restaurantName: 'LINGA FOODS',
    branchName: 'Wonghikal',
    headerText: '',
    address: 'LINGA FOODS, No. 1540, Vellore Main Road, Wonghikal, Tiruvannamalai, Tamil Nadu 606604',
    phone: '91234400635',
    email: '',
    gstin: '37AAFP4128L1ZI',
    fssai: 'FSSAI: 22426260001195',
    footerText: 'Thank You For Visiting Us!\n*** TEST PRINT ***\n*** NOT A VALID BILL / INVOICE ***',
    paperSize: '80mm',
    density: 'Compact',
    logo: false,
    restaurantNameToggle: true,
    branchNameToggle: true,
    headerTextToggle: false,
    addressToggle: true,
    phoneToggle: true,
    emailToggle: false,
    gstinToggle: true,
    fssaiToggle: true,
    invoiceNo: true,
    dateAndTime: true,
    orderId: true,
    tokenNumber: true,
    orderType: true,
    customerName: false,
    customerMobile: false,
    itemNameQtyAmt: true,
    itemRate: true,
    variants: true,
    itemNotes: true,
    discount: true,
    totalTax: true,
    taxBreakdown: true,
    paymentMethod: true,
    paymentReference: false
  });

  const [cashAmount, setCashAmount] = useState('');
  const [onlineAmount, setOnlineAmount] = useState('');

  const [cartItems, setCartItems] = useState([]);
  const [sentSnapshotItems, setSentSnapshotItems] = useState([]);
  const [addedAfterKotItems, setAddedAfterKotItems] = useState([]);
  const [orderNote, setOrderNote] = useState('');

  const [areasAndTables, setAreasAndTables] = useState({
    autoOpenQrScan: true,
    areas: [
      {
        id: 'main-area',
        name: 'Main',
        tables: [
          { id: 't1', name: 'T1', pax: 2, qrEnabled: true, status: 'Available', captain: 'Unassigned', reservation: null },
          { id: 't2', name: 'T2', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned', reservation: null },
          { id: 't3', name: 'T3', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned', reservation: null },
          { id: 't3b', name: 'T3B', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned', reservation: null },
          { id: 't4', name: 'T4', pax: 2, qrEnabled: true, status: 'Available', captain: 'Unassigned', reservation: null }
        ]
      }
    ]
  });

  const areasRef = useRef(areasAndTables);
  useEffect(() => {
    areasRef.current = areasAndTables;
  }, [areasAndTables]);

  const clearedTablesRef = useRef({});
  const recentOrderUpdatesRef = useRef({});
  const fetchingKitchenRef = useRef(false);

  // Keyboard navigation & focus management refs
  const areaGridRefs = useRef({});
  const tableCardRefs = useRef({});
  const tableModalRef = useRef(null);
  const lastFocusedRef = useRef(null);
  const menuGridRef = useRef(null);
  const menuCardRefs = useRef([]);
  const menuSearchRef = useRef(null);
  const cartPanelRef = useRef(null);
  const receiptPrintBtnRef = useRef(null);

  const showMsg = useCallback((text, type = 'success') => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 4000);
  }, []);

  const openTableModal = useCallback((tableObj) => {
    lastFocusedRef.current = document.activeElement;
    setShowReserveForm(false);
    setReserveForm({
      guestName: tableObj?.reservation?.guestName || '',
      guestPhone: tableObj?.reservation?.guestPhone || '',
      time: tableObj?.reservation?.time || '',
      pax: String(tableObj?.reservation?.pax || tableObj?.pax || 2),
      note: tableObj?.reservation?.note || ''
    });
    setSelectedTable(tableObj);
  }, []);

  const closeTableModal = useCallback(() => {
    setShowReserveForm(false);
    setSelectedTable(null);
    const target = lastFocusedRef.current;
    if (target && typeof target.focus === 'function') {
      window.setTimeout(() => target.focus(), 0);
    }
  }, []);

  // Clears local table session storage & kitchen/live state WITHOUT deleting completed order records from DB
  const clearLocalTableSession = useCallback((tableId, extraClearedOrderIds = []) => {
    const email = getLoggedInEmail();
    const keys = getTableStorageKeys(email, tableId);
    const activeOrderId = localStorage.getItem(keys.orderIdKey);

    const nowMs = Date.now();
    clearedTablesRef.current[tableId] = nowMs;
    localStorage.setItem(keys.clearedAtKey, String(nowMs));

    const existingCleared = safeParseJson(localStorage.getItem(keys.clearedOrderIdsKey), []);
    const clearedSet = new Set(Array.isArray(existingCleared) ? existingCleared.map(String) : []);
    if (activeOrderId) clearedSet.add(String(activeOrderId));
    (extraClearedOrderIds || []).forEach(id => {
      if (id !== undefined && id !== null && String(id).trim() !== '') {
        clearedSet.add(String(id));
      }
    });

    // Remove account-scoped keys
    localStorage.removeItem(keys.orderIdKey);
    localStorage.removeItem(keys.cartKey);
    localStorage.removeItem(keys.lastSentKey);
    localStorage.removeItem(keys.afterKotKey);
    localStorage.removeItem(keys.afterKotHistoryKey);

    // Clean up any legacy unscoped keys from older builds
    localStorage.removeItem(`table_order_id_${tableId}`);
    localStorage.removeItem(`table_cart_${tableId}`);
    localStorage.removeItem(`table_last_sent_${tableId}`);
    localStorage.removeItem(`table_after_kot_${tableId}`);
    localStorage.removeItem(`table_after_kot_history_${tableId}`);

    localStorage.setItem(keys.clearedOrderIdsKey, JSON.stringify([...clearedSet]));
    localStorage.setItem('table_cleared_event', String(Date.now()));

    setKitchenOrderStatuses(prev => {
      if (!(tableId in prev)) return prev;
      const copy = { ...prev };
      delete copy[tableId];
      return copy;
    });

    setLiveTableOrders(prev => {
      if (!(tableId in prev)) return prev;
      const copy = { ...prev };
      delete copy[tableId];
      return copy;
    });

    window.dispatchEvent(
      new CustomEvent('kitchenOrderUpdated', {
        detail: {
          tableId,
          status: 'Cleared'
        }
      })
    );
  }, []);

  // Used when manually clicking "Clear Table" (cancels/removes unbilled active table orders)
  const markTableOrdersCleared = useCallback(async (tableId, tableName = '') => {
    const email = getLoggedInEmail();
    const deletedIds = [];

    try {
      const encodedEmail = encodeURIComponent(email);
      const res = await fetch(`${API_BASE_URL}/api/v1/orders?email=${encodedEmail}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const orders = Array.isArray(data)
          ? data
          : Array.isArray(data?.orders)
            ? data.orders
            : Array.isArray(data?.content)
              ? data.content
              : [];

        const activeTableOrders = orders.filter(ord => {
          if (!matchTableFromOrder(ord, tableName, tableId)) return false;
          const st = ord.kitchenStatus || ord.kotStatus || ord.status || ord.orderStatus || '';
          return !isOrderCompletedStatus(st);
        });

        const deletePromises = [];
        for (const ord of activeTableOrders) {
          const oid = ord?.id ?? ord?.orderId;
          if (oid !== undefined && oid !== null) {
            deletedIds.push(String(oid));
            deletePromises.push(
              fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(String(oid))}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
              }).catch(() => {})
            );
          }
        }

        if (deletePromises.length > 0) {
          await Promise.all(deletePromises);
        }
      }
    } catch {
      // Ignore network errors while clearing
    }

    clearLocalTableSession(tableId, deletedIds);
  }, [clearLocalTableSession]);

  const resolveTableIdFromEvent = useCallback((detail) => {
    if (!detail) return '';
    const areasList = areasRef.current?.areas || [];
    if (detail.tableId) {
      const directId = String(detail.tableId);
      for (const area of areasList) {
        for (const tbl of area.tables || []) {
          if (String(tbl.id) === directId) return String(tbl.id);
        }
      }
    }
    const targetName = String(detail.tableName || '').trim().toLowerCase();
    if (!targetName) return detail.tableId ? String(detail.tableId) : '';
    for (const area of areasList) {
      for (const tbl of area.tables || []) {
        if (String(tbl.name || '').trim().toLowerCase() === targetName) {
          return String(tbl.id);
        }
      }
    }
    return detail.tableId ? String(detail.tableId) : '';
  }, []);

  const fetchKitchenStatuses = useCallback(async (email, currentAreasState) => {
    const targetEmail = email || getLoggedInEmail();
    if (!targetEmail || fetchingKitchenRef.current) return;
    fetchingKitchenRef.current = true;
    try {
      const encodedEmail = encodeURIComponent(targetEmail);
      const res = await fetch(`${API_BASE_URL}/api/v1/orders?email=${encodedEmail}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) return;
      const data = await res.json();
      const orders = Array.isArray(data)
        ? data
        : Array.isArray(data?.orders)
          ? data.orders
          : Array.isArray(data?.content)
            ? data.content
            : [];

      const nextStatusMap = {};
      const nextLiveOrdersMap = {};
      const tablesToAutoOccupy = new Set();
      const areasList = (currentAreasState || areasRef.current)?.areas || [];
      const now = Date.now();

      areasList.forEach(area => {
        (area.tables || []).forEach(tbl => {
          const tableStatus = String(tbl.status || 'Available');
          const keys = getTableStorageKeys(targetEmail, tbl.id);
          const clearedList = safeParseJson(localStorage.getItem(keys.clearedOrderIdsKey), []);
          const clearedSet = new Set(Array.isArray(clearedList) ? clearedList.map(String) : []);
          const clearedAtStorage = Number(localStorage.getItem(keys.clearedAtKey) || 0);
          const clearedAtRef = Number(clearedTablesRef.current[tbl.id] || 0);
          const clearedAt = Math.max(clearedAtStorage, clearedAtRef);

          const matchingOrders = orders.filter(ord => {
            if (!matchTableFromOrder(ord, tbl.name, tbl.id)) return false;
            const oid = ord?.id ?? ord?.orderId;
            if (oid !== undefined && oid !== null && clearedSet.has(String(oid))) {
              return false;
            }
            const ordMs = getOrderTimestampMs(ord);
            if (clearedAt > 0 && ordMs > 0 && ordMs <= clearedAt) {
              return false;
            }
            return true;
          });

          if (matchingOrders.length > 0) {
            const latestOrder = matchingOrders[matchingOrders.length - 1];
            const oid = latestOrder?.id ?? latestOrder?.orderId;
            const recentUpdate = oid !== undefined && oid !== null
              ? recentOrderUpdatesRef.current[String(oid)]
              : null;

            const rawSt =
              recentUpdate && now - recentUpdate.timestamp < 8000
                ? recentUpdate.status
                : latestOrder.kitchenStatus ||
                  latestOrder.kotStatus ||
                  latestOrder.status ||
                  latestOrder.orderStatus ||
                  '';

            const isActiveOrder =
              !isOrderCompletedStatus(rawSt) &&
              String(rawSt || '').trim().toUpperCase() !== 'REJECTED';

            if (isActiveOrder) {
              nextLiveOrdersMap[tbl.id] = latestOrder;
              if (tableStatus !== 'Occupied') {
                tablesToAutoOccupy.add(tbl.id);
              }
            }

            if (hasKitchen && (tableStatus !== 'Available' || isActiveOrder)) {
              const normalized = normalizeKitchenStatus(rawSt);
              if (normalized) {
                nextStatusMap[tbl.id] = normalized;
              }
            }

            if (oid && isActiveOrder && !localStorage.getItem(keys.orderIdKey)) {
              localStorage.setItem(keys.orderIdKey, String(oid));
            }
          }
        });
      });

      setLiveTableOrders(nextLiveOrdersMap);

      if (tablesToAutoOccupy.size > 0 && areasRef.current?.areas) {
        const autoUpdated = {
          ...areasRef.current,
          areas: areasRef.current.areas.map(area => ({
            ...area,
            tables: (area.tables || []).map(tbl =>
              tablesToAutoOccupy.has(tbl.id)
                ? { ...tbl, status: 'Occupied', reservation: null }
                : tbl
            )
          }))
        };
        areasRef.current = autoUpdated;
        setAreasAndTables(autoUpdated);
      }

      setKitchenOrderStatuses(prev => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(nextStatusMap);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every(k => prev[k] === nextStatusMap[k])
        ) {
          return prev;
        }
        return nextStatusMap;
      });
    } catch (err) {
      console.error('Error fetching kitchen order statuses:', err);
    } finally {
      fetchingKitchenRef.current = false;
    }
  }, [hasKitchen]);

  const fetchProfile = useCallback(async (email, showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/restaurants/email/${encodeURIComponent(email)}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Failed to fetch restaurant profile');
      const data = await res.json();

      setFullProfile(data);
      setRestaurantId(data.restaurantId);

      if (data.receiptConfig) {
        const parsedCfg = safeParseJson(data.receiptConfig, {});
        setReceiptConfig(prev => ({ ...prev, ...parsedCfg }));
      }

      const parsedAreas = safeParseJson(data.areasAndTables, null);

      if (parsedAreas && parsedAreas.areas) {
        parsedAreas.areas = parsedAreas.areas.map(area => ({
          ...area,
          tables: (area.tables || []).map(tbl => ({
            ...tbl,
            status: tbl.status || 'Available',
            captain: tbl.captain || 'Unassigned',
            reservation: tbl.reservation || null
          }))
        }));
        areasRef.current = parsedAreas;
        setAreasAndTables(parsedAreas);
        fetchKitchenStatuses(email, parsedAreas);
      } else {
        fetchKitchenStatuses(email, areasRef.current);
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
      showMsg(t('tbLoadTablesError'), 'error');
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [fetchKitchenStatuses, showMsg, t]);

  const fetchCaptains = useCallback((email) => {
    fetch(`${API_BASE_URL}/api/v1/staff?email=${encodeURIComponent(email)}`, {
      headers: getAuthHeaders()
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setCaptainsList(data);
      })
      .catch(err => console.log('Captains fetch error:', err));
  }, []);

  const fetchLiveMenu = useCallback((email) => {
    fetch(`${API_BASE_URL}/api/v1/menu?email=${encodeURIComponent(email)}`, {
      headers: getAuthHeaders()
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const storedTaxMap = JSON.parse(localStorage.getItem(`itemTaxMap_${email}`) || '{}');
          const normalized = data.map((item, idx) => {
            const rawPrice = item.price ?? item.itemPrice ?? item.cost ?? item.rate ?? item.amount ?? item.unitPrice ?? 0;
            const parsedPrice = Number(rawPrice);
            const taxGroupName = item.taxGroup || storedTaxMap[item.id] || storedTaxMap[item.itemName] || 'Standard Restaurant (5%)';

            let taxRate = 5;
            const match = taxGroupName.match(/\((\d+)%\)/);
            if (match && match[1]) {
              taxRate = Number(match[1]);
            }

            const rawName = item.name || item.itemName || item.dishName || item.title || 'Unnamed Item';
            const localizedName = getLocalizedField(item, 'itemName') || getLocalizedField(item, 'name') || rawName;
            const rawCat = item.category || item.foodType || item.menuType || 'Main Course';
            const localizedCat = getLocalizedField(item, 'category') || rawCat;

            return {
              id: item.id || item.menuId || idx,
              name: localizedName,
              price: Number.isNaN(parsedPrice) ? 0 : parsedPrice,
              category: localizedCat,
              taxGroup: taxGroupName,
              taxRate: taxRate
            };
          });
          setMenuItems(normalized);
        } else {
          setMenuItems([]);
        }
      })
      .catch(err => {
        console.error('Failed to fetch menu:', err);
        setMenuItems([]);
      });
  }, [getLocalizedField]);

  const loadAllData = useCallback((email, showLoader = true) => {
    Promise.all([
      fetchProfile(email, showLoader),
      fetchCaptains(email),
      fetchLiveMenu(email)
    ]).catch(() => {});
  }, [fetchCaptains, fetchLiveMenu, fetchProfile]);

  useEffect(() => {
    const userEmail = getLoggedInEmail();
    if (!userEmail) {
      showMsg(t('tbNoLoggedInUserAlert'), 'error');
      setLoading(false);
      return;
    }

    loadAllData(userEmail, true);

    const handleSettingsUpdate = () => {
      loadAllData(userEmail, false);
    };

    const handleStorageUpdate = (event) => {
      const key = event?.key || '';
      if (!key || key === 'table_cleared_event' || key.startsWith('itemTaxMap_')) {
        loadAllData(userEmail, false);
      }
    };

    const handleKitchenStatusEvent = (event) => {
      const detail = event?.detail;
      if (detail?.orderId && detail?.status) {
        recentOrderUpdatesRef.current[String(detail.orderId)] = {
          status: detail.status,
          timestamp: Date.now()
        };
      }
      const mappedTableId = resolveTableIdFromEvent(detail);
      if (mappedTableId && detail?.status) {
        const nextSt = detail.status === 'Cleared' ? '' : normalizeKitchenStatus(detail.status);
        setKitchenOrderStatuses(prev => {
          const copy = { ...prev };
          if (nextSt) {
            copy[mappedTableId] = nextSt;
          } else {
            delete copy[mappedTableId];
          }
          return copy;
        });
      }
    };

    const pollInterval = window.setInterval(() => {
      fetchKitchenStatuses(userEmail, areasRef.current);
    }, 6000);

    window.addEventListener('settingsUpdated', handleSettingsUpdate);
    window.addEventListener('kitchenOrderUpdated', handleKitchenStatusEvent);
    window.addEventListener('storage', handleStorageUpdate);

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('settingsUpdated', handleSettingsUpdate);
      window.removeEventListener('kitchenOrderUpdated', handleKitchenStatusEvent);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, [fetchKitchenStatuses, loadAllData, resolveTableIdFromEvent, showMsg, t]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 680px)');
    const onChange = (e) => {
      setIsMobile(e.matches);
      if (!e.matches) setShowMobileCart(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const computeAfterKotDiff = (currentCart, sentItems) => {
    if (!Array.isArray(sentItems) || sentItems.length === 0) {
      return [];
    }
    const diffs = [];
    currentCart.forEach(current => {
      const previous = sentItems.find(p => String(p.id) === String(current.id) || p.name === current.name);
      if (!previous) {
        diffs.push({ ...current, isNewItem: true });
      } else if (current.qty > previous.qty) {
        diffs.push({ ...current, qty: current.qty - previous.qty, isNewItem: false });
      }
    });
    return diffs;
  };

  // ✅ Strictly account-scoped localStorage sync (no global unscoped keys)
  const syncCartState = (tableId, nextCart, nextSentSnapshot = sentSnapshotItems) => {
    const email = getLoggedInEmail();
    const keys = getTableStorageKeys(email, tableId);
    const hasInitialKotSent = Array.isArray(nextSentSnapshot) && nextSentSnapshot.length > 0;

    setCartItems(nextCart);
    localStorage.setItem(keys.cartKey, JSON.stringify(nextCart));

    if (hasInitialKotSent) {
      const savedHistory = safeParseJson(localStorage.getItem(keys.afterKotHistoryKey), []);
      const currentDelta = computeAfterKotDiff(nextCart, nextSentSnapshot);
      const cumulativeDisplay = mergeCumulativeAddedItems(savedHistory, currentDelta);

      setAddedAfterKotItems(cumulativeDisplay);
      localStorage.setItem(keys.afterKotKey, JSON.stringify(cumulativeDisplay));
    } else {
      setAddedAfterKotItems([]);
    }
  };

  const syncToDatabase = useCallback(async (updatedAreasAndTables) => {
    if (!restaurantId) return;
    try {
      const payload = {
        ...fullProfile,
        areasAndTables: JSON.stringify(updatedAreasAndTables),
        serviceHours: typeof fullProfile.serviceHours === 'object' ? JSON.stringify(fullProfile.serviceHours) : fullProfile.serviceHours
      };

      const res = await fetch(`${API_BASE_URL}/api/v1/restaurants/${restaurantId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Failed to save changes to database');
      const updated = await res.json();
      setFullProfile(updated);
      showMsg(t('tbSyncedToast'), 'success');
    } catch (err) {
      console.error('Error saving changes:', err);
      showMsg(t('tbSaveDbErrorToast'), 'error');
    }
  }, [fullProfile, restaurantId, showMsg, t]);

  // Reset a table back to Available & Captain Unassigned, and sync to DB
  const resetTableToAvailable = useCallback(async (targetAreaId, targetTableId) => {
    const baseAreas = areasRef.current;
    if (!baseAreas?.areas) return;

    const updated = {
      ...baseAreas,
      areas: baseAreas.areas.map(area => {
        if (targetAreaId && area.id !== targetAreaId) return area;
        return {
          ...area,
          tables: (area.tables || []).map(tbl => {
            if (tbl.id === targetTableId) {
              return {
                ...tbl,
                status: 'Available',
                captain: 'Unassigned',
                reservation: null
              };
            }
            return tbl;
          })
        };
      })
    };

    areasRef.current = updated;
    setAreasAndTables(updated);
    await syncToDatabase(updated);
  }, [syncToDatabase]);

  const handleUpdateTableStatusAndCaptain = (targetAreaId, targetTableId, newStatus, assignedCaptain, shouldOpenPOS = false) => {
    const updated = {
      ...areasRef.current,
      areas: (areasRef.current?.areas || []).map(area => {
        if (area.id === targetAreaId) {
          return {
            ...area,
            tables: area.tables.map(tbl => {
              if (tbl.id === targetTableId) {
                return {
                  ...tbl,
                  status: newStatus,
                  captain: newStatus === 'Available' ? 'Unassigned' : (assignedCaptain || 'Unassigned'),
                  reservation: newStatus === 'Reserved' ? (tbl.reservation || null) : null
                };
              }
              return tbl;
            })
          };
        }
        return area;
      })
    };

    areasRef.current = updated;
    setAreasAndTables(updated);
    syncToDatabase(updated);
    setShowReserveForm(false);
    setSelectedTable(null);

    if (shouldOpenPOS) {
      let foundTable = null;
      updated.areas.forEach(a => {
        a.tables.forEach(tbl => {
          if (tbl.id === targetTableId) {
            foundTable = { ...tbl, areaId: a.id, areaName: a.name };
          }
        });
      });

      if (foundTable) {
        const email = getLoggedInEmail();
        const keys = getTableStorageKeys(email, foundTable.id);

        setActiveOrderTable(foundTable);
        setShowBillingPage(false);
        setShowMobileCart(false);
        setMenuSearchQuery('');

        // ✅ Read strictly from email-scoped keys only
        const savedCart = safeParseJson(localStorage.getItem(keys.cartKey), []);
        const savedSent = safeParseJson(localStorage.getItem(keys.lastSentKey), []);
        const savedHistory = safeParseJson(localStorage.getItem(keys.afterKotHistoryKey), []);
        const savedAfterKot = safeParseJson(localStorage.getItem(keys.afterKotKey), []);

        let safeCart = Array.isArray(savedCart) ? savedCart : [];
        let safeSent = Array.isArray(savedSent) ? savedSent : [];

        // Hydrate cart from live QR table order when staff localStorage cart is empty
        const liveBackendOrder = liveTableOrders[foundTable.id];
        const liveItems = liveBackendOrder?.items || liveBackendOrder?.orderItems || [];
        if (safeCart.length === 0 && Array.isArray(liveItems) && liveItems.length > 0) {
          safeCart = liveItems.map((it, idx) => {
            const itemName = it.itemName || it.item_name || it.name || 'Item';
            const matchedMenu = menuItems.find(
              m => String(m.name || '').trim().toLowerCase() === String(itemName).trim().toLowerCase()
            );
            return {
              id: matchedMenu?.id || it.id || `qr-${idx}-${itemName}`,
              name: itemName,
              price: Number(it.unitPrice ?? it.unit_price ?? it.price ?? matchedMenu?.price ?? 0),
              qty: Number(it.quantity ?? it.qty ?? 1),
              taxGroup: it.taxGroup || matchedMenu?.taxGroup || 'Standard Restaurant (5%)',
              taxRate: Number(it.taxRate ?? matchedMenu?.taxRate ?? 5)
            };
          });
          safeSent = safeCart.map(item => ({ ...item }));
          localStorage.setItem(keys.cartKey, JSON.stringify(safeCart));
          localStorage.setItem(keys.lastSentKey, JSON.stringify(safeSent));
        }

        const hasInitialKotSent = safeSent.length > 0;

        if (!hasInitialKotSent) {
          setCartItems(safeCart);
          setSentSnapshotItems([]);
          setAddedAfterKotItems([]);
        } else {
          const baseHistory = Array.isArray(savedHistory) && savedHistory.length > 0
            ? savedHistory
            : Array.isArray(savedAfterKot)
              ? savedAfterKot
              : [];
          const liveDelta = computeAfterKotDiff(safeCart, safeSent);
          const displayList = mergeCumulativeAddedItems(baseHistory, liveDelta);

          setCartItems(safeCart);
          setSentSnapshotItems(safeSent);
          setAddedAfterKotItems(displayList);
        }
        setOrderNote(liveBackendOrder?.customerRequest || '');
      }
    }
  };

  // Clear Table action (lives inside Billing) — frees table & unassigns captain
  const handleClearActiveTable = async () => {
    if (!activeOrderTable) return;
    const { areaId, id, name } = activeOrderTable;

    await markTableOrdersCleared(id, name);
    await resetTableToAvailable(areaId, id);

    setShowBillingPage(false);
    setShowMobileCart(false);
    setActiveOrderTable(null);
    setCartItems([]);
    setSentSnapshotItems([]);
    setAddedAfterKotItems([]);
    setOrderNote('');
    setMenuSearchQuery('');
  };

  const handleSaveReservation = (e) => {
    e.preventDefault();
    if (!selectedTable || !reserveForm.guestName.trim() || !reserveForm.time.trim()) {
      showMsg('Please enter guest name and reservation time.', 'error');
      return;
    }

    const reservationObj = {
      guestName: reserveForm.guestName.trim(),
      guestPhone: reserveForm.guestPhone.trim(),
      time: reserveForm.time.trim(),
      pax: Number(reserveForm.pax) || selectedTable.pax || 2,
      note: reserveForm.note.trim()
    };

    const updated = {
      ...areasRef.current,
      areas: (areasRef.current?.areas || []).map(area => {
        if (area.id !== selectedTable.areaId) return area;
        return {
          ...area,
          tables: area.tables.map(tbl =>
            tbl.id === selectedTable.id
              ? { ...tbl, status: 'Reserved', reservation: reservationObj }
              : tbl
          )
        };
      })
    };

    areasRef.current = updated;
    setAreasAndTables(updated);
    syncToDatabase(updated);
    closeTableModal();
  };

  const handleCancelReservation = (areaId, tableId) => {
    const updated = {
      ...areasRef.current,
      areas: (areasRef.current?.areas || []).map(area => {
        if (area.id !== areaId) return area;
        return {
          ...area,
          tables: area.tables.map(tbl =>
            tbl.id === tableId
              ? { ...tbl, status: 'Available', captain: 'Unassigned', reservation: null }
              : tbl
          )
        };
      })
    };

    areasRef.current = updated;
    setAreasAndTables(updated);
    syncToDatabase(updated);
    closeTableModal();
  };

  // Finalizes Billing: marks order Completed + Paid, clears table session, sets table Available & Captain Unassigned
  const handleCompleteBilling = async (paymentModeLabel = 'Cash/Online', paymentMethodValue = 'ONLINE') => {
    if (!activeOrderTable || cartItems.length === 0) return;

    const userEmail = getLoggedInEmail();
    const { areaId, id: tableId, name: tableName, areaName, captain } = activeOrderTable;
    const keys = getTableStorageKeys(userEmail, tableId);
    const activeOrderId = localStorage.getItem(keys.orderIdKey);
    const lastSentItems = safeParseJson(localStorage.getItem(keys.lastSentKey), []);
    const existingHistory = safeParseJson(localStorage.getItem(keys.afterKotHistoryKey), []);

    const fullSubtotal = cartItems.reduce((acc, i) => acc + (i.price * i.qty), 0);
    const fullTax = cartItems.reduce((acc, i) => acc + ((i.price * i.qty * i.taxRate) / 100), 0);
    const fullTotal = Math.round(fullSubtotal + fullTax);

    try {
      let finalOrderId = activeOrderId;

      if (activeOrderId) {
        // Append any unsent cart additions before marking Completed
        const unsentDelta = Array.isArray(lastSentItems) && lastSentItems.length > 0
          ? computeAfterKotDiff(cartItems, lastSentItems)
          : [];

        if (unsentDelta.length > 0) {
          const appendPayload = {
            displayId: `Table ${tableName}`,
            tableId,
            tableName,
            isTableOrder: true,
            restaurantEmail: userEmail,
            customerName: `Table ${tableName} (${captain || 'Unassigned'})`,
            channel: 'COUNTER',
            orderType: 'Dine-In',
            items: unsentDelta.map(i => ({
              itemName: i.name,
              quantity: i.qty,
              unitPrice: i.price,
              itemDescription: orderNote || '',
              taxGroup: i.taxGroup
            }))
          };

          await fetch(
            `${API_BASE_URL}/api/v1/orders/table/${encodeURIComponent(tableName)}/append?email=${encodeURIComponent(userEmail)}`,
            {
              method: 'PUT',
              headers: getAuthHeaders(),
              body: JSON.stringify(appendPayload)
            }
          ).catch(() => {});
        }

        // Mark existing order as Completed
        const statusRes = await fetch(
          `${API_BASE_URL}/api/v1/orders/${encodeURIComponent(String(activeOrderId))}/status?status=Completed`,
          {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              status: 'Completed',
              paymentMethod: paymentMethodValue,
              paymentStatus: 'PAID'
            })
          }
        );

        if (statusRes.ok) {
          const updatedOrd = await statusRes.json().catch(() => null);
          finalOrderId = updatedOrd?.orderId || updatedOrd?.id || activeOrderId;
        }
      } else {
        // No prior KOT — create the order directly as Completed & Paid
        const orderPayload = {
          displayId: `Table ${tableName}`,
          tableId,
          tableName,
          isTableOrder: true,
          restaurantEmail: userEmail,
          customerName: `Table ${tableName} (${captain || 'Unassigned'})`,
          channel: 'COUNTER',
          orderType: 'Dine-In',
          status: 'Completed',
          kitchenStatus: 'Completed',
          paymentMethod: paymentMethodValue,
          paymentStatus: 'PAID',
          subtotal: fullSubtotal,
          totalAmount: fullTotal,
          items: cartItems.map(i => ({
            itemName: i.name,
            quantity: i.qty,
            unitPrice: i.price,
            itemDescription: orderNote || '',
            taxGroup: i.taxGroup
          }))
        };

        const createRes = await fetch(`${API_BASE_URL}/api/v1/orders`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(orderPayload)
        });

        if (!createRes.ok) throw new Error('Server responded with error');
        const createdData = await createRes.json();
        finalOrderId = createdData.orderId || createdData.id || `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
      }

      if (finalOrderId) {
        recentOrderUpdatesRef.current[String(finalOrderId)] = {
          status: 'Completed',
          timestamp: Date.now()
        };
      }

      // Clear local session & kitchen badges, then reset table to Available + Captain Unassigned
      clearLocalTableSession(tableId, finalOrderId ? [finalOrderId] : []);
      await resetTableToAvailable(areaId, tableId);

      const receiptData = {
        orderId: finalOrderId || `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
        tableName,
        areaName,
        captain: captain || 'Unassigned',
        orderType: 'Dine-In',
        items: [...cartItems],
        newlyAddedItems: existingHistory,
        previousSentItems: lastSentItems,
        subtotal: fullSubtotal,
        totalTax: fullTax,
        totalAmount: fullTotal,
        paymentMode: paymentModeLabel,
        timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      };

      setCompletedOrderReceipt(receiptData);
      setShowReceiptPage(true);
      setShowBillingPage(false);
      setShowMobileCart(false);
      setActiveOrderTable(null);
      setCartItems([]);
      setSentSnapshotItems([]);
      setAddedAfterKotItems([]);
      setOrderNote('');
      setMenuSearchQuery('');
    } catch (err) {
      console.error('Error completing billing:', err);
      showMsg(t('tbSendKitchenErrorAlert'), 'error');
    }
  };

  // Sends items to Kitchen (KOT) — keeps table Occupied when Kitchen is enabled; completes & frees table if Kitchen is disabled
  const handleSendKOT = (paymentMode = 'Cash/Online') => {
    if (!hasKitchen) {
      handleCompleteBilling(paymentMode, paymentMode);
      return;
    }

    const userEmail = getLoggedInEmail();
    const keys = getTableStorageKeys(userEmail, activeOrderTable.id);
    const activeOrderId = localStorage.getItem(keys.orderIdKey);
    const lastSentItems = safeParseJson(localStorage.getItem(keys.lastSentKey), []);
    const existingHistory = safeParseJson(localStorage.getItem(keys.afterKotHistoryKey), []);

    const isSubsequentOrder = Boolean(activeOrderId && Array.isArray(lastSentItems) && lastSentItems.length > 0);
    const itemsToSend = isSubsequentOrder
      ? computeAfterKotDiff(cartItems, lastSentItems)
      : [...cartItems];

    if (itemsToSend.length === 0) {
      showMsg(t('tbNoNewItemsKotAlert'), 'error');
      return;
    }

    const subtotal = itemsToSend.reduce((acc, i) => acc + (i.price * i.qty), 0);
    const totalTax = itemsToSend.reduce((acc, i) => acc + ((i.price * i.qty * i.taxRate) / 100), 0);
    const totalAmount = Math.round(subtotal + totalTax);

    const updatedCumulativeHistory = isSubsequentOrder
      ? mergeCumulativeAddedItems(existingHistory, itemsToSend)
      : [];

    const formattedItems = itemsToSend.map(i => ({
      itemName: i.name,
      quantity: i.qty,
      unitPrice: i.price,
      itemDescription: orderNote || '',
      taxGroup: i.taxGroup,
      addedAfterKot: isSubsequentOrder,
      isNewItem: isSubsequentOrder ? Boolean(i.isNewItem) : false
    }));

    const formattedCumulativeItems = updatedCumulativeHistory.map(i => ({
      itemName: i.name,
      quantity: i.qty,
      unitPrice: i.price,
      itemDescription: orderNote || '',
      taxGroup: i.taxGroup,
      addedAfterKot: true,
      isNewItem: Boolean(i.isNewItem)
    }));

    const targetStatus = 'New';

    const orderPayload = {
      displayId: `Table ${activeOrderTable.name}`,
      tableId: activeOrderTable.id,
      tableName: activeOrderTable.name,
      isTableOrder: true,
      restaurantEmail: userEmail,
      customerName: `Table ${activeOrderTable.name} (${activeOrderTable.captain || 'Unassigned'})`,
      channel: 'COUNTER',
      orderType: 'Dine-In',
      status: targetStatus,
      kitchenStatus: targetStatus,
      hasAddedItems: updatedCumulativeHistory.length > 0,
      subtotal: subtotal,
      totalAmount: totalAmount,
      items: formattedItems,
      newlyAddedItems: formattedCumulativeItems
    };

    const endpoint = isSubsequentOrder
      ? `${API_BASE_URL}/api/v1/orders/table/${encodeURIComponent(activeOrderTable.name)}/append?email=${encodeURIComponent(userEmail)}`
      : `${API_BASE_URL}/api/v1/orders`;

    const method = isSubsequentOrder ? 'PUT' : 'POST';

    fetch(endpoint, {
      method: method,
      headers: getAuthHeaders(),
      body: JSON.stringify(orderPayload)
    })
      .then(res => {
        if (!res.ok) throw new Error('Server responded with error');
        return res.json();
      })
      .then(data => {
        const orderId = data.orderId || data.id || activeOrderId || `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
        const updatedSentSnapshot = cartItems.map(item => ({ ...item }));

        delete clearedTablesRef.current[activeOrderTable.id];
        localStorage.removeItem(keys.clearedAtKey);

        // ✅ Write strictly to email-scoped keys only
        localStorage.setItem(keys.orderIdKey, String(orderId));
        localStorage.setItem(keys.lastSentKey, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(keys.cartKey, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(keys.afterKotHistoryKey, JSON.stringify(updatedCumulativeHistory));
        localStorage.setItem(keys.afterKotKey, JSON.stringify(updatedCumulativeHistory));

        setKitchenOrderStatuses(prev => ({
          ...prev,
          [activeOrderTable.id]: targetStatus
        }));

        window.dispatchEvent(
          new CustomEvent('kitchenOrderUpdated', {
            detail: {
              tableId: activeOrderTable.id,
              tableName: activeOrderTable.name,
              orderId,
              status: targetStatus,
              newlyAddedItems: updatedCumulativeHistory
            }
          })
        );

        const receiptData = {
          orderId: orderId,
          tableName: activeOrderTable.name,
          areaName: activeOrderTable.areaName,
          captain: activeOrderTable.captain || 'Unassigned',
          orderType: 'Dine-In',
          items: [...cartItems],
          newlyAddedItems: updatedCumulativeHistory,
          previousSentItems: isSubsequentOrder ? lastSentItems : [],
          subtotal: cartItems.reduce((acc, i) => acc + (i.price * i.qty), 0),
          totalTax: cartItems.reduce((acc, i) => acc + ((i.price * i.qty * i.taxRate) / 100), 0),
          totalAmount: Math.round(cartItems.reduce((acc, i) => acc + (i.price * i.qty) + ((i.price * i.qty * i.taxRate) / 100), 0)),
          paymentMode: paymentMode,
          timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        };

        setCompletedOrderReceipt(receiptData);
        setShowReceiptPage(true);
        setShowBillingPage(false);
        setShowMobileCart(false);
        setActiveOrderTable(null);
        setCartItems([]);
        setSentSnapshotItems([]);
        setAddedAfterKotItems([]);
        setOrderNote('');
      })
      .catch(err => {
        console.error(err);
        showMsg(t('tbSendKitchenErrorAlert'), 'error');
      });
  };

  const saveActiveCartSilently = () => {
    if (!activeOrderTable) return;
    const email = getLoggedInEmail();
    const keys = getTableStorageKeys(email, activeOrderTable.id);
    localStorage.setItem(keys.cartKey, JSON.stringify(cartItems));
    if (sentSnapshotItems.length > 0) {
      localStorage.setItem(keys.afterKotKey, JSON.stringify(addedAfterKotItems));
    }
  };

  const handleSaveActiveCart = () => {
    if (activeOrderTable) {
      saveActiveCartSilently();
      showMsg(t('tbCartSavedToast'), 'success');
    }
  };

  const handleBackToTables = () => {
    saveActiveCartSilently();
    setShowBillingPage(false);
    setShowMobileCart(false);
    setActiveOrderTable(null);
    setMenuSearchQuery('');
  };

  const isFieldOn = (key, defVal = true) => {
    return receiptConfig[key] !== undefined ? receiptConfig[key] : defVal;
  };

  const handlePrintReceipt = () => {
    if (!completedOrderReceipt) return;

    const printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      showMsg(t('popupBlockedToast'), 'error');
      return;
    }

    const itemsHtml = completedOrderReceipt.items.map(it => `
      <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
        <span>${it.qty}x ${it.name}</span>
        <span>₹${(it.price * it.qty).toFixed(2)}</span>
      </div>
    `).join('');

    const addedHtml = completedOrderReceipt.newlyAddedItems && completedOrderReceipt.newlyAddedItems.length > 0
      ? `
        <div class="line"></div>
        <div class="bold" style="margin-bottom: 4px;">Added Items:</div>
        ${completedOrderReceipt.newlyAddedItems.map(it => `
          <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
            <span>+${it.qty}x ${it.name}</span>
            <span>₹${(it.price * it.qty).toFixed(2)}</span>
          </div>
        `).join('')}
      `
      : '';

    printWindow.document.write(`
      <html>
        <head>
          <title>${t('receiptTitlePrefix')} - ${completedOrderReceipt.orderId}</title>
          <style>
            body { font-family: monospace; padding: 16px; color: #000; background: #fff; width: ${receiptConfig.paperSize === '58mm' ? '58mm' : '80mm'}; margin: 0 auto; font-size: ${receiptConfig.density === 'Compact' ? '10px' : '12px'}; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .line { border-top: 1px dashed #000; margin: 8px 0; }
            .flex { display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          ${isFieldOn('logo', false) && receiptConfig.logoUrl ? `<div class="center" style="margin-bottom: 6px;"><img src="${receiptConfig.logoUrl}" style="max-width: 60%; max-height: 50px; filter: grayscale(1);" /></div>` : ''}
          ${isFieldOn('headerText', false) && receiptConfig.headerText ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.headerText}</div>` : ''}
          ${isFieldOn('restaurantName', true) ? `<div class="center bold" style="font-size: 14px;">${(receiptConfig.restaurantName || 'RESTAURANT').toUpperCase()}</div>` : ''}
          ${isFieldOn('branchName', true) && receiptConfig.branchName ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.branchName}</div>` : ''}
          ${isFieldOn('address', true) && receiptConfig.address ? `<div class="center" style="font-size: 10px; color: #333; margin: 3px 0; white-space: pre-line;">${receiptConfig.address}</div>` : ''}
          ${isFieldOn('phone', true) && receiptConfig.phone ? `<div class="center" style="font-size: 10px; color: #333;">${t('receiptPhoneShort')}: ${receiptConfig.phone}</div>` : ''}
          ${isFieldOn('email', false) && receiptConfig.email ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.email}</div>` : ''}
          ${isFieldOn('gstin', true) && receiptConfig.gstin ? `<div class="center" style="font-size: 10px; color: #333;">GSTIN: ${receiptConfig.gstin}</div>` : ''}
          ${isFieldOn('fssai', true) && receiptConfig.fssai ? `<div class="center" style="font-size: 10px; color: #333; margin-bottom: 6px;">${receiptConfig.fssai}</div>` : ''}

          <div class="line"></div>
          ${isFieldOn('orderId', true) ? `<div><strong>${t('receiptOrderId')}:</strong> ${completedOrderReceipt.orderId}</div>` : ''}
          ${isFieldOn('invoiceNo', true) ? `<div><strong>${t('receiptNo')}:</strong> INV-${completedOrderReceipt.orderId}</div>` : ''}
          ${isFieldOn('dateAndTime', true) ? `<div><strong>${t('receiptDate')}:</strong> ${completedOrderReceipt.timestamp}</div>` : ''}
          <div><strong>${t('tbTableLabel')}:</strong> ${completedOrderReceipt.tableName} (${completedOrderReceipt.areaName})</div>
          <div><strong>${t('tbCaptainLabel')}:</strong> ${completedOrderReceipt.captain}</div>
          ${isFieldOn('orderType', true) ? `<div><strong>${t('receiptType')}:</strong> Dine-In</div>` : ''}
          ${isFieldOn('paymentMethod', true) ? `<div><strong>${t('receiptPayment')}:</strong> ${completedOrderReceipt.paymentMode}</div>` : ''}

          <div class="line"></div>
          <div class="bold" style="margin-bottom: 6px;">${t('receiptItemsHeading')}:</div>
          ${itemsHtml}
          ${addedHtml}

          <div class="line"></div>
          <div class="flex"><span>${t('subtotal')}:</span><span>₹${completedOrderReceipt.subtotal.toFixed(2)}</span></div>
          ${isFieldOn('totalTax', true) ? `<div class="flex"><span>${t('posTaxLabel')}:</span><span>₹${completedOrderReceipt.totalTax.toFixed(2)}</span></div>` : ''}
          <div class="flex bold" style="font-size: 13px; margin-top: 6px;"><span>${t('total')}:</span><span>₹${completedOrderReceipt.totalAmount}</span></div>

          <div class="line"></div>
          ${isFieldOn('footerText', true) && receiptConfig.footerText ? `<div class="center" style="font-size: 10px; white-space: pre-line; margin-top: 6px;">${receiptConfig.footerText}</div>` : ''}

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

  const shortcutsRef = useRef({});
  shortcutsRef.current = {
    handleBackToTables,
    handleSaveActiveCart,
    handlePrintReceipt,
    closeTableModal
  };

  // Focus trap & Arrow/Escape navigation inside Table Control Modal
  useEffect(() => {
    if (!selectedTable || !tableModalRef.current) return undefined;
    const modalNode = tableModalRef.current;
    const focusables = getVisibleFocusable(modalNode);
    if (focusables.length > 0) {
      window.setTimeout(() => focusables[0].focus(), 0);
    }

    const onModalKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        shortcutsRef.current.closeTableModal();
        return;
      }

      const items = getVisibleFocusable(modalNode);
      if (items.length === 0) return;

      if (e.key === 'Tab') {
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modalNode.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalNode.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (!isTextEntryElement(e.target)) {
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          items[(idx + 1 + items.length) % items.length]?.focus();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          items[(idx - 1 + items.length) % items.length]?.focus();
        }
      }
    };

    document.addEventListener('keydown', onModalKeyDown);
    return () => document.removeEventListener('keydown', onModalKeyDown);
  }, [selectedTable, showReserveForm]);

  useEffect(() => {
    if (showReceiptPage && completedOrderReceipt) {
      window.setTimeout(() => receiptPrintBtnRef.current?.focus(), 0);
    }
  }, [showReceiptPage, completedOrderReceipt]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (selectedTable) return;

      if (showReceiptPage && completedOrderReceipt) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowReceiptPage(false);
        } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'p') {
          e.preventDefault();
          shortcutsRef.current.handlePrintReceipt();
        }
        return;
      }

      if (activeOrderTable && showBillingPage) {
        if (e.key === 'Escape') {
          if (isTextEntryElement(e.target)) {
            e.target.blur();
          } else {
            e.preventDefault();
            setShowBillingPage(false);
          }
        }
        return;
      }

      if (activeOrderTable) {
        if (e.key === 'Escape') {
          if (document.activeElement === menuSearchRef.current && menuSearchQuery) {
            e.preventDefault();
            setMenuSearchQuery('');
          } else if (isTextEntryElement(e.target)) {
            e.target.blur();
          } else {
            e.preventDefault();
            shortcutsRef.current.handleBackToTables();
          }
          return;
        }

        if (e.altKey && !e.ctrlKey && !e.metaKey) {
          const key = e.key.toLowerCase();
          if (key === 'f') {
            e.preventDefault();
            menuSearchRef.current?.focus();
          } else if (key === 's') {
            e.preventDefault();
            shortcutsRef.current.handleSaveActiveCart();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTable, showReceiptPage, completedOrderReceipt, activeOrderTable, showBillingPage, menuSearchQuery]);

  const handleButtonGroupKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll('button:not([disabled])'));
    const idx = buttons.indexOf(document.activeElement);
    if (idx === -1 || buttons.length < 2) return;
    e.preventDefault();
    const nextIdx = e.key === 'ArrowRight'
      ? (idx + 1) % buttons.length
      : (idx - 1 + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  const nonEmptyAreas = (areasAndTables.areas || []).filter(a => (a.tables || []).length > 0);

  const handleTableCardKeyDown = (e, areaIdx, tableIdx, area, table) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openTableModal({ ...table, areaId: area.id, areaName: area.name });
      return;
    }

    const areaTables = area.tables || [];
    const gridEl = areaGridRefs.current[area.id];
    let cols = 1;
    if (gridEl) {
      const gridCols = window.getComputedStyle(gridEl).gridTemplateColumns;
      cols = Math.max(1, gridCols.split(' ').filter(Boolean).length);
    }

    const focusTable = (targetTable) => {
      if (!targetTable) return;
      const el = tableCardRefs.current[targetTable.id];
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'nearest' });
      }
    };

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (tableIdx + 1 < areaTables.length) {
        focusTable(areaTables[tableIdx + 1]);
      } else if (areaIdx + 1 < nonEmptyAreas.length) {
        focusTable(nonEmptyAreas[areaIdx + 1].tables[0]);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (tableIdx > 0) {
        focusTable(areaTables[tableIdx - 1]);
      } else if (areaIdx > 0) {
        const prevTables = nonEmptyAreas[areaIdx - 1].tables;
        focusTable(prevTables[prevTables.length - 1]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (tableIdx + cols < areaTables.length) {
        focusTable(areaTables[tableIdx + cols]);
      } else if (areaIdx + 1 < nonEmptyAreas.length) {
        const colOffset = tableIdx % cols;
        const nextTables = nonEmptyAreas[areaIdx + 1].tables;
        focusTable(nextTables[Math.min(colOffset, nextTables.length - 1)]);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (tableIdx - cols >= 0) {
        focusTable(areaTables[tableIdx - cols]);
      } else if (areaIdx > 0) {
        const colOffset = tableIdx % cols;
        const prevArea = nonEmptyAreas[areaIdx - 1];
        const prevTables = prevArea.tables;
        const prevGridEl = areaGridRefs.current[prevArea.id];
        let prevCols = 1;
        if (prevGridEl) {
          prevCols = Math.max(1, window.getComputedStyle(prevGridEl).gridTemplateColumns.split(' ').filter(Boolean).length);
        }
        const lastRowStart = Math.floor((prevTables.length - 1) / prevCols) * prevCols;
        focusTable(prevTables[Math.min(lastRowStart + colOffset, prevTables.length - 1)]);
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusTable(nonEmptyAreas[0]?.tables?.[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      const lastAreaTables = nonEmptyAreas[nonEmptyAreas.length - 1]?.tables || [];
      focusTable(lastAreaTables[lastAreaTables.length - 1]);
    }
  };

  const allTablesList = [];
  areasAndTables.areas.forEach(a => {
    (a.tables || []).forEach(tbl => allTablesList.push({ ...tbl, areaId: a.id, areaName: a.name }));
  });
  const availableCount = allTablesList.filter(tbl => (tbl.status || 'Available') === 'Available').length;
  const occupiedCount = allTablesList.filter(tbl => tbl.status === 'Occupied').length;
  const reservedCount = allTablesList.filter(tbl => tbl.status === 'Reserved').length;

  const normalizedSearch = menuSearchQuery.trim().toLowerCase();
  const filteredMenuItems = normalizedSearch
    ? menuItems.filter(
        item =>
          String(item.name || '').toLowerCase().includes(normalizedSearch) ||
          String(item.category || '').toLowerCase().includes(normalizedSearch)
      )
    : menuItems;

  const handleMenuFoodKeyDown = (e, idx, food) => {
    const total = filteredMenuItems.length;
    if (total === 0) return;

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const existingInCart = cartItems.find(i => i.id === food.id);
      const nextCart = existingInCart
        ? cartItems.map(i => (i.id === food.id ? { ...i, qty: i.qty + 1 } : i))
        : [...cartItems, { ...food, qty: 1 }];
      syncCartState(activeOrderTable.id, nextCart);
      return;
    }

    let cols = 1;
    if (menuGridRef.current) {
      cols = Math.max(
        1,
        window.getComputedStyle(menuGridRef.current).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (idx + 1 < total) {
        menuCardRefs.current[idx + 1]?.focus();
      } else {
        const cartFocusables = getVisibleFocusable(cartPanelRef.current);
        cartFocusables[0]?.focus();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (idx > 0) {
        menuCardRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = Math.min(total - 1, idx + cols);
      menuCardRefs.current[nextIdx]?.focus();
      menuCardRefs.current[nextIdx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (idx - cols >= 0) {
        menuCardRefs.current[idx - cols]?.focus();
        menuCardRefs.current[idx - cols]?.scrollIntoView({ block: 'nearest' });
      } else {
        menuSearchRef.current?.focus();
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      menuCardRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      menuCardRefs.current[total - 1]?.focus();
    }
  };

  const handleCartPanelKeyDown = (e) => {
    if (isTextEntryElement(e.target)) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft') return;

    const focusables = getVisibleFocusable(cartPanelRef.current);
    const idx = focusables.indexOf(document.activeElement);
    if (idx === -1) return;

    if (e.key === 'ArrowLeft' && idx === 0 && menuCardRefs.current[0]) {
      e.preventDefault();
      menuCardRefs.current[0].focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusables[(idx + 1) % focusables.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusables[(idx - 1 + focusables.length) % focusables.length]?.focus();
    }
  };

  const floatingToastNode = message.text
    ? createPortal(
        <div
          className="tb-portal-root"
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: isMobile ? 'calc(70px + env(safe-area-inset-bottom, 0px))' : '24px',
            right: isMobile ? '12px' : '24px',
            left: isMobile ? '12px' : 'auto',
            backgroundColor: message.type === 'error' ? '#fef2f2' : '#f0fdf4',
            color: message.type === 'error' ? '#991b1b' : '#166534',
            border: `2px solid ${message.type === 'error' ? '#f87171' : '#4ade80'}`,
            padding: '12px 20px',
            borderRadius: '14px',
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontWeight: 800,
            fontSize: '13.5px',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)',
            zIndex: 10000
          }}
        >
          {message.text}
        </div>,
        document.body
      )
    : null;

  // ===================== POS + BILLING =====================
  if (activeOrderTable) {
    const subtotal = cartItems.reduce((acc, item) => acc + (item.price * item.qty), 0);
    const totalTaxAmount = cartItems.reduce((acc, item) => acc + ((item.price * item.qty * item.taxRate) / 100), 0);
    const totalAmount = Math.round(subtotal + totalTaxAmount);
    const cartCount = cartItems.reduce((acc, item) => acc + item.qty, 0);
    const liveKitchenStatus = hasKitchen ? kitchenOrderStatuses[activeOrderTable.id] : '';
    const hasInitialKotSent = sentSnapshotItems.length > 0;
    const pendingNewDelta = hasInitialKotSent ? computeAfterKotDiff(cartItems, sentSnapshotItems) : [];

    const isAddedItem = (item) => {
      if (!hasInitialKotSent) return false;
      const historyMatch = addedAfterKotItems.find(
        a => String(a.id) === String(item.id) || a.name === item.name
      );
      return Boolean(historyMatch && (Number(historyMatch.qty) || 0) > 0);
    };

    // ---------- Full-page billing ----------
    if (showBillingPage) {
      const confirmSplit = async () => {
        const c = Number(cashAmount) || 0;
        const o = Number(onlineAmount) || 0;
        if (c + o !== totalAmount) {
          showMsg(
            t('tbSplitMismatchAlert')
              .replace('{cash}', c)
              .replace('{online}', o)
              .replace('{sum}', c + o)
              .replace('{total}', totalAmount),
            'error'
          );
          return;
        }
        const paymentMethodValue =
          c > 0 && o === 0 ? 'CASH' : o > 0 && c === 0 ? 'ONLINE' : 'Cash + Online';
        await handleCompleteBilling(`Cash: ₹${c} | Online: ₹${o}`, paymentMethodValue);
      };

      return (
        <div className="tb-pos">
          <style>{css}</style>

          <div className="tb-pos-header">
            <div className="tb-pos-header-left">
              <button type="button" onClick={() => setShowBillingPage(false)} className="tb-back-btn">← Back to Order</button>
              <h3 className="tb-pos-title">Billing · {t('tbTablePrefix')} {activeOrderTable.name} ({activeOrderTable.areaName})</h3>
              <span className="tb-pos-captain">🧑‍✈️ {activeOrderTable.captain || t('tbUnassignedLabel')}</span>
            </div>
            <div className="tb-pos-header-right tb-always-show">
              <button type="button" onClick={handleClearActiveTable} className="tb-clear-hdr-btn">
                🟢 {t('tbClearTableBtn')}
              </button>
            </div>
          </div>

          <div className="tb-bill-body">
            <div className="tb-bill-summary">
              <h4 className="tb-panel-title">{t('tbOrderReceiptTaxHeading')}</h4>

              <div className="tb-bill-list">
                {cartItems.map((item, idx) => {
                  const itemTotal = item.price * item.qty;
                  return (
                    <div key={item.id ?? idx} className="tb-bill-row">
                      <div className="tb-bill-row-main">
                        <div className="tb-cart-name">
                          {item.name}
                          {isAddedItem(item) && <span className="tb-after-tag">Added</span>}
                        </div>
                        <div className="tb-bill-row-sub">
                          ₹{item.price} x {item.qty}
                        </div>
                      </div>
                      <div className="tb-bill-row-amt">₹{itemTotal}</div>
                    </div>
                  );
                })}
              </div>

              {orderNote && (
                <div className="tb-bill-note">
                  <span className="tb-label">{t('tbKitchenInstructionUpper')}</span>
                  <div>{orderNote}</div>
                </div>
              )}

              <div className="tb-totals">
                <div className="tb-totals-row">
                  <span>{t('subtotal')}:</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="tb-totals-row is-faint">
                  <span>{t('tbTotalTaxIncluded')}:</span>
                  <span>₹{totalTaxAmount.toFixed(2)}</span>
                </div>
                <div className="tb-totals-grand">
                  <span><span className="tb-itemcount">{cartCount} {cartCount === 1 ? 'item' : 'items'} · </span>{t('posTotalAmount')}:</span>
                  <span className="tb-green">₹{totalAmount}</span>
                </div>
              </div>
            </div>

            <div className="tb-bill-pay">
              <h4 className="tb-panel-title">{t('tbSplitModalTitle')}</h4>
              <p className="tb-split-total">{t('tbTotalBillAmount')}: <strong className="tb-green">₹{totalAmount}</strong></p>

              <div className="tb-block">
                <label className="tb-label" htmlFor="tb-cash-input">{t('tbCashAmountLabel')} (₹):</label>
                <input
                  id="tb-cash-input"
                  type="number"
                  className="tb-input"
                  placeholder="0"
                  value={cashAmount}
                  onChange={e => {
                    const val = Number(e.target.value) || 0;
                    setCashAmount(e.target.value);
                    const remaining = Math.max(0, totalAmount - val);
                    setOnlineAmount(remaining.toString());
                  }}
                />
              </div>

              <div className="tb-block tb-block-lg">
                <label className="tb-label" htmlFor="tb-online-input">{t('tbOnlineAmountLabel')} (₹):</label>
                <input
                  id="tb-online-input"
                  type="number"
                  className="tb-input"
                  placeholder="0"
                  value={onlineAmount}
                  onChange={e => {
                    const val = Number(e.target.value) || 0;
                    setOnlineAmount(e.target.value);
                    const remaining = Math.max(0, totalAmount - val);
                    setCashAmount(remaining.toString());
                  }}
                />
              </div>

              <div className="tb-btn-row tb-btn-row-wrap tb-desk-actions" onKeyDown={handleButtonGroupKeyDown}>
                <button type="button" onClick={confirmSplit} className="tb-confirm-btn">{t('tbConfirmSplitBtn')}</button>
                <button type="button" onClick={() => setShowBillingPage(false)} className="tb-light-btn">{t('cancelBtn')}</button>
              </div>
            </div>
          </div>

          {isMobile && (
            <div className="tb-mobile-footer" onKeyDown={handleButtonGroupKeyDown}>
              <button type="button" onClick={() => setShowBillingPage(false)} className="tb-light-btn">{t('cancelBtn')}</button>
              <button type="button" onClick={confirmSplit} className="tb-confirm-btn">{t('tbConfirmSplitBtn')}</button>
            </div>
          )}

          {floatingToastNode}
        </div>
      );
    }

    // ---------- POS terminal ----------
    return (
      <div className="tb-pos">
        <style>{css}</style>

        <div className="tb-pos-header" onKeyDown={handleButtonGroupKeyDown}>
          <div className="tb-pos-header-left">
            <button type="button" onClick={handleBackToTables} className="tb-back-btn">← {isMobile && showMobileCart ? 'Menu' : 'Back to Tables'}</button>
            {isMobile && showMobileCart ? (
              <h3 className="tb-pos-title">{t('tbTablePrefix')} {activeOrderTable.name} · Order</h3>
            ) : (
              <h3 className="tb-pos-title">{t('tbTablePrefix')} {activeOrderTable.name} ({activeOrderTable.areaName}) · Billing</h3>
            )}
            <span className="tb-pos-captain">🧑‍✈️ {activeOrderTable.captain || t('tbUnassignedLabel')}</span>
            {liveKitchenStatus && (
              <span className={`tb-kitchen-badge is-${liveKitchenStatus.toLowerCase()}`}>
                🍳 Kitchen: {translateDbValue(liveKitchenStatus) || liveKitchenStatus}
              </span>
            )}
          </div>
          <div className="tb-pos-header-right tb-always-show">
            <button type="button" onClick={handleClearActiveTable} className="tb-clear-hdr-btn">
              🟢 {t('tbClearTableBtn')}
            </button>
            <button type="button" onClick={handleSaveActiveCart} className="tb-save-btn tb-hide-mobile-btn">
              💾 {t('tbSaveCartBtn')}
            </button>
          </div>
        </div>

        <div className="tb-pos-body">
          <div className={`tb-menu-panel${isMobile && showMobileCart ? ' tb-hide-mobile' : ''}`}>
            <div className="tb-menu-top">
              <h4 className="tb-panel-title tb-mb-0">{t('tbLiveMenuHeading')}</h4>
              <div className="tb-menu-search-wrap">
                <input
                  ref={menuSearchRef}
                  type="text"
                  value={menuSearchQuery}
                  onChange={e => setMenuSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && menuCardRefs.current[0]) {
                      e.preventDefault();
                      menuCardRefs.current[0].focus();
                    }
                  }}
                  placeholder="Search menu item..."
                  aria-label="Search menu items"
                  className="tb-menu-search-input"
                />
                {menuSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMenuSearchQuery('')}
                    aria-label="Clear menu search"
                    className="tb-search-clear-btn"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {filteredMenuItems.length === 0 ? (
              <div className="tb-empty">
                {menuSearchQuery
                  ? `No menu items match "${menuSearchQuery}".`
                  : t('tbNoMenuItemsHint')}
              </div>
            ) : (
              <div ref={menuGridRef} className="tb-food-grid">
                {filteredMenuItems.map((food, idx) => {
                  const existingInCart = cartItems.find(i => i.id === food.id);
                  return (
                    <div
                      key={food.id}
                      ref={(el) => { menuCardRefs.current[idx] = el; }}
                      tabIndex={0}
                      role="button"
                      aria-label={`${food.name}, ₹${food.price}${existingInCart ? `, ${existingInCart.qty} in cart` : ''}`}
                      onClick={() => {
                        const nextCart = existingInCart
                          ? cartItems.map(i => (i.id === food.id ? { ...i, qty: i.qty + 1 } : i))
                          : [...cartItems, { ...food, qty: 1 }];
                        syncCartState(activeOrderTable.id, nextCart);
                      }}
                      onKeyDown={(e) => handleMenuFoodKeyDown(e, idx, food)}
                      className="tb-food"
                    >
                      <div className="tb-food-name">
                        {food.name}
                        {existingInCart && (
                          <span className="tb-food-in-cart"> · {existingInCart.qty}x</span>
                        )}
                      </div>
                      <div className="tb-food-row">
                        <div className="tb-food-price">₹{food.price}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {isMobile && !showMobileCart && cartItems.length > 0 && (
            <button type="button" className="tb-cartbar" onClick={() => setShowMobileCart(true)}>
              <span>🧾 {cartCount} {cartCount === 1 ? 'item' : 'items'} · ₹{totalAmount}</span>
              <span>View order →</span>
            </button>
          )}

          <div
            ref={cartPanelRef}
            className={`tb-cart-panel${isMobile ? (showMobileCart ? ' tb-cart-open' : ' tb-hide-mobile') : ''}`}
            onKeyDown={handleCartPanelKeyDown}
          >
            <h4 className="tb-panel-title">{t('tbOrderReceiptTaxHeading')}</h4>

            <div className="tb-cart-list">
              {cartItems.length === 0 ? (
                <div className="tb-cart-empty">{t('tbCartEmptyHint')}</div>
              ) : (
                cartItems.map((item, idx) => {
                  const itemTotal = item.price * item.qty;

                  return (
                    <div key={item.id ?? idx} className="tb-cart-item">
                      <div className="tb-cart-top">
                        <div className="tb-cart-name">
                          {item.name}
                          {isAddedItem(item) && (
                            <span className="tb-after-tag">Added</span>
                          )}
                        </div>
                        <div className="tb-qty-wrap" onKeyDown={handleButtonGroupKeyDown}>
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() => {
                              const nextCart = cartItems
                                .map((i, iIdx) => (iIdx === idx ? { ...i, qty: i.qty - 1 } : i))
                                .filter(i => i.qty > 0);
                              syncCartState(activeOrderTable.id, nextCart);
                            }}
                            className="tb-qty-btn"
                          >
                            -
                          </button>
                          <span className="tb-qty-num">{item.qty}</span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.name}`}
                            onClick={() => {
                              const nextCart = cartItems.map((i, iIdx) =>
                                iIdx === idx ? { ...i, qty: i.qty + 1 } : i
                              );
                              syncCartState(activeOrderTable.id, nextCart);
                            }}
                            className="tb-qty-btn"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="tb-cart-bottom">
                        <span>
                          ₹{item.price} x {item.qty} = ₹{itemTotal}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="tb-cart-foot">
              <div className="tb-block">
                <label className="tb-label" htmlFor="tb-kitchen-note">{t('tbKitchenInstructionUpper')}</label>
                <input
                  id="tb-kitchen-note"
                  type="text"
                  placeholder={t('tbKitchenNotePlaceholder')}
                  value={orderNote}
                  onChange={e => setOrderNote(e.target.value)}
                  className="tb-input"
                />
              </div>

              {cartItems.length > 0 && (
                <div className="tb-totals">
                  <div className="tb-totals-row">
                    <span>{t('subtotal')}:</span>
                    <span>₹{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="tb-totals-row is-faint">
                    <span>{t('tbTotalTaxIncluded')}:</span>
                    <span>₹{totalTaxAmount.toFixed(2)}</span>
                  </div>
                  <div className="tb-totals-grand">
                    <span>{t('posTotalAmount')}:</span>
                    <span className="tb-green">₹{totalAmount}</span>
                  </div>
                </div>
              )}

              <div className="tb-pay-col" onKeyDown={handleButtonGroupKeyDown}>
                <button
                  type="button"
                  onClick={() => {
                    setCashAmount('');
                    setOnlineAmount(totalAmount.toString());
                    setShowBillingPage(true);
                  }}
                  disabled={cartItems.length === 0}
                  className="tb-split-btn"
                >
                  💳 {t('tbSplitCashOnlineBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSendKOT('Cash/Online')}
                  disabled={cartItems.length === 0}
                  className="tb-kot-btn"
                >
                  🖨️ {!hasKitchen
                    ? 'Complete & Print Receipt'
                    : pendingNewDelta.length > 0
                      ? `Send Added Items to KOT (+${pendingNewDelta.reduce((s, i) => s + i.qty, 0)})`
                      : t('tbSendKotReceiptBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {floatingToastNode}
      </div>
    );
  }

  // ===================== Full-page receipt =====================
  if (showReceiptPage && completedOrderReceipt) {
    return (
      <div className="tb-pos">
        <style>{css}</style>

        <div className="tb-pos-header">
          <div className="tb-pos-header-left">
            <button type="button" onClick={() => setShowReceiptPage(false)} className="tb-back-btn">← Back to Tables</button>
            <h3 className="tb-pos-title">🧾 {t('tbOrderReceiptKotTitle')}</h3>
          </div>
        </div>

        <div className="tb-receipt-page">
          <div className="tb-receipt tb-receipt-wide">
            <div className="tb-receipt-title">{receiptConfig.restaurantName}</div>
            <div className="tb-receipt-time">{completedOrderReceipt.timestamp}</div>
            <div><strong>{t('receiptOrderId')}:</strong> {completedOrderReceipt.orderId}</div>
            <div><strong>{t('tbTableLabel')}:</strong> {completedOrderReceipt.tableName} ({completedOrderReceipt.areaName})</div>
            <div><strong>{t('tbCaptainLabel')}:</strong> {completedOrderReceipt.captain}</div>
            <div><strong>{t('receiptType')}:</strong> Dine-In</div>
            <div><strong>{t('receiptPayment')}:</strong> {translateDbValue(completedOrderReceipt.paymentMode)}</div>
            <div className="tb-receipt-line"></div>
            <div className="tb-receipt-bold">{t('receiptItemsHeading')}:</div>
            {completedOrderReceipt.items.map((it, idx) => (
              <div key={idx} className="tb-receipt-row">
                <span>{it.qty}x {it.name}</span>
                <span>₹{it.price * it.qty}</span>
              </div>
            ))}
            {completedOrderReceipt.newlyAddedItems && completedOrderReceipt.newlyAddedItems.length > 0 && (
              <>
                <div className="tb-receipt-line"></div>
                <div className="tb-receipt-bold">Added Items:</div>
                {completedOrderReceipt.newlyAddedItems.map((it, idx) => (
                  <div key={`added-${idx}`} className="tb-receipt-row">
                    <span>+{it.qty}x {it.name}</span>
                    <span>₹{it.price * it.qty}</span>
                  </div>
                ))}
              </>
            )}
            <div className="tb-receipt-line"></div>
            <div className="tb-receipt-row">
              <span>{t('subtotal')}:</span>
              <span>₹{completedOrderReceipt.subtotal.toFixed(2)}</span>
            </div>
            <div className="tb-receipt-row">
              <span>{t('posTaxLabel')}:</span>
              <span>₹{completedOrderReceipt.totalTax.toFixed(2)}</span>
            </div>
            <div className="tb-receipt-row tb-receipt-total">
              <span>{t('total')}:</span>
              <span>₹{completedOrderReceipt.totalAmount}</span>
            </div>

            <div className="tb-btn-row tb-receipt-actions" onKeyDown={handleButtonGroupKeyDown}>
              <button
                ref={receiptPrintBtnRef}
                type="button"
                onClick={handlePrintReceipt}
                className="tb-print-btn"
              >
                🖨️ {t('tbPrintDownloadReceiptBtn')}
              </button>
              <button type="button" onClick={() => setShowReceiptPage(false)} className="tb-done-btn">
                {t('tbDoneBtn')}
              </button>
            </div>
          </div>
        </div>

        {floatingToastNode}
      </div>
    );
  }

  // Portaled Table Control Modal
  const selectedLiveOrder = selectedTable ? liveTableOrders[selectedTable.id] : null;
  const tableControlModalNode = selectedTable
    ? createPortal(
        <div
          className="tb-overlay tb-portal-root"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tb-control-modal-title"
          onClick={closeTableModal}
        >
          <div ref={tableModalRef} className="tb-modal" onClick={e => e.stopPropagation()}>
            {isMobile && <div className="tb-sheet-handle" aria-hidden="true" />}
            <div className="tb-modal-head">
              <h3 id="tb-control-modal-title" className="tb-modal-title">
                {t('tbTablePrefix')} {selectedTable.name} ({selectedTable.areaName}) {t('tbControlWord')}
              </h3>
              <button
                type="button"
                aria-label={t('closeBtn')}
                onClick={closeTableModal}
                className="tb-close-x"
              >
                ✕
              </button>
            </div>

            {selectedLiveOrder && String(selectedLiveOrder.channel || '').toUpperCase() === 'QR_TABLE' && (
              <div className="tb-qr-box">
                <div className="tb-qr-title">📱 Live QR Table Order</div>
                <div><strong>Guest:</strong> {selectedLiveOrder.customerName || 'QR Guest'}</div>
                {selectedLiveOrder.totalAmount !== undefined && (
                  <div><strong>Order Total:</strong> ₹{Number(selectedLiveOrder.totalAmount)}</div>
                )}
              </div>
            )}

            {hasKitchen && (selectedTable.status || 'Available') !== 'Available' && kitchenOrderStatuses[selectedTable.id] && (
              <div className="tb-block">
                <label className="tb-label">KITCHEN ORDER STATUS</label>
                <div className={`tb-kitchen-status-row is-${kitchenOrderStatuses[selectedTable.id].toLowerCase()}`}>
                  🍳 {translateDbValue(kitchenOrderStatuses[selectedTable.id]) || kitchenOrderStatuses[selectedTable.id]}
                </div>
              </div>
            )}

            {selectedTable.status === 'Reserved' && selectedTable.reservation && (
              <div className="tb-reserve-box">
                <div className="tb-reserve-title">📅 Reserved Table</div>
                <div><strong>Guest:</strong> {selectedTable.reservation.guestName} ({selectedTable.reservation.pax} pax)</div>
                {selectedTable.reservation.guestPhone && (
                  <div><strong>Phone:</strong> {selectedTable.reservation.guestPhone}</div>
                )}
                <div><strong>Time:</strong> {selectedTable.reservation.time}</div>
                {selectedTable.reservation.note && (
                  <div><strong>Note:</strong> {selectedTable.reservation.note}</div>
                )}
              </div>
            )}

            {!showReserveForm && (
              <div className="tb-block tb-block-lg">
                <label className="tb-label" htmlFor="tb-captain-select">{t('tbAssignCaptainUpper')}</label>
                <select
                  id="tb-captain-select"
                  className="tb-input tb-input-flush"
                  defaultValue={selectedTable.captain || 'Unassigned'}
                  onChange={(e) => handleUpdateTableStatusAndCaptain(selectedTable.areaId, selectedTable.id, selectedTable.status || 'Available', e.target.value, false)}
                >
                  <option value="Unassigned">-- {t('tbSelectCaptainOption')} --</option>
                  {captainsList.map(c => (
                    <option key={c.id || c._id || c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}

            {showReserveForm ? (
              <form onSubmit={handleSaveReservation} className="tb-reserve-form">
                <label className="tb-label">RESERVE TABLE {selectedTable.name}</label>
                <input
                  type="text"
                  className="tb-input"
                  placeholder="Guest Name *"
                  value={reserveForm.guestName}
                  onChange={e => setReserveForm(prev => ({ ...prev, guestName: e.target.value }))}
                  required
                />
                <input
                  type="tel"
                  className="tb-input"
                  placeholder="Phone Number (optional)"
                  value={reserveForm.guestPhone}
                  onChange={e => setReserveForm(prev => ({ ...prev, guestPhone: e.target.value }))}
                />
                <div className="tb-btn-row">
                  <input
                    type="time"
                    className="tb-input"
                    value={reserveForm.time}
                    onChange={e => setReserveForm(prev => ({ ...prev, time: e.target.value }))}
                    required
                  />
                  <input
                    type="number"
                    min="1"
                    className="tb-input"
                    placeholder="Guests"
                    value={reserveForm.pax}
                    onChange={e => setReserveForm(prev => ({ ...prev, pax: e.target.value }))}
                  />
                </div>
                <input
                  type="text"
                  className="tb-input"
                  placeholder="Note (e.g., Window seat, Birthday)"
                  value={reserveForm.note}
                  onChange={e => setReserveForm(prev => ({ ...prev, note: e.target.value }))}
                />
                <div className="tb-btn-row">
                  <button type="submit" className="tb-confirm-btn">Confirm Reservation</button>
                  <button type="button" onClick={() => setShowReserveForm(false)} className="tb-light-btn">Back</button>
                </div>
              </form>
            ) : (
              <>
                <label className="tb-label">{t('tbActionsUpper')}</label>
                <div className="tb-action-col">
                  {selectedTable.status === 'Reserved' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUpdateTableStatusAndCaptain(selectedTable.areaId, selectedTable.id, 'Occupied', selectedTable.captain, true)}
                        className="tb-action-open"
                      >
                        🧾 Seat Guest & Open Billing
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelReservation(selectedTable.areaId, selectedTable.id)}
                        className="tb-action-clear"
                      >
                        ❌ Cancel Reservation
                      </button>
                    </>
                  ) : (
                    <>
                      {(selectedTable.status || 'Available') === 'Available' && (
                        <button
                          type="button"
                          onClick={() => setShowReserveForm(true)}
                          className="tb-action-reserve"
                        >
                          📅 Reserve Table
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleUpdateTableStatusAndCaptain(selectedTable.areaId, selectedTable.id, 'Occupied', selectedTable.captain, true)}
                        className="tb-action-open"
                      >
                        🧾 Billing
                      </button>
                    </>
                  )}
                </div>
              </>
            )}

            <div className="tb-modal-foot">
              <button type="button" onClick={closeTableModal} className="tb-close-btn">{t('closeBtn')}</button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  // ===================== Compact Tables Floor =====================
  return (
    <div className="tb-root">
      <style>{css}</style>
      <div className="tb">
        <div className="tb-header">
          <div>
            <h2 className="tb-title">{t('tbFloorTitle')}</h2>
            <p className="tb-subtitle">{t('tbSyncedLiveSettings')}</p>
          </div>
          <div className="tb-summary-pills">
            <span className="tb-sum-pill is-avail">
              <span className="tb-dot is-avail" /> {availableCount} {t('tbTablesOpenCount')}
            </span>
            <span className="tb-sum-pill is-occ">
              <span className="tb-dot is-occ" /> {occupiedCount} Occupied
            </span>
            {reservedCount > 0 && (
              <span className="tb-sum-pill is-res">
                <span className="tb-dot is-res" /> {reservedCount} Reserved
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="tb-center">
            <span className="tb-spinner" aria-hidden="true" />
            {t('tbLoadingTables')}
          </div>
        ) : nonEmptyAreas.length === 0 ? (
          <div className="tb-empty">{t('tbNoAreasFound')}</div>
        ) : (
          nonEmptyAreas.map((area, areaIdx) => {
            const areaTables = area.tables || [];

            return (
              <div key={area.id} className="tb-area">
                <div className="tb-area-head">
                  <span className="tb-area-chip">🪑 {area.name.toUpperCase()} {t('tbSectionWord')}</span>
                  <span className="tb-area-count">{areaTables.length} tables</span>
                </div>
                <div
                  ref={(el) => { areaGridRefs.current[area.id] = el; }}
                  className="tb-grid"
                >
                  {areaTables.map((table, tableIdx) => {
                    const status = table.status || 'Available';
                    const captainName = table.captain || 'Unassigned';
                    const kitchenStatus = hasKitchen && status !== 'Available' ? kitchenOrderStatuses[table.id] : '';
                    const liveOrder = liveTableOrders[table.id];
                    const isQrLive = Boolean(liveOrder && String(liveOrder.channel || '').toUpperCase() === 'QR_TABLE');
                    const statusClass =
                      status === 'Available'
                        ? 'is-available'
                        : status === 'Reserved'
                          ? 'is-reserved'
                          : 'is-occupied';

                    return (
                      <div
                        key={table.id}
                        ref={(el) => { tableCardRefs.current[table.id] = el; }}
                        tabIndex={0}
                        role="button"
                        aria-label={`${t('tbTablePrefix')} ${table.name}, ${translateDbValue(status)}, ${table.pax} ${t('tbPaxShort')}`}
                        onClick={() => openTableModal({ ...table, areaId: area.id, areaName: area.name })}
                        onKeyDown={(e) => handleTableCardKeyDown(e, areaIdx, tableIdx, area, table)}
                        className={`tb-table ${statusClass}`}
                      >
                        <div className="tb-table-body">
                          <div className="tb-table-top">
                            <span className="tb-table-name">{table.name}</span>
                            <span className="tb-status">{translateDbValue(status)}</span>
                          </div>

                          <div className="tb-meta-row">
                            <span className="tb-meta-item" title={t('tbCapacityLabel')}>
                              👥 {table.pax} {t('tbPaxShort')}
                            </span>
                            <span
                              className={`tb-captain-chip ${captainName !== 'Unassigned' ? 'is-assigned' : ''}`}
                              title={`${t('tbCaptainLabel')}: ${captainName}`}
                            >
                              🧑‍✈️ {captainName === 'Unassigned' ? t('tbUnassignedLabel') : captainName}
                            </span>
                          </div>

                          {( (status === 'Reserved' && table.reservation) || isQrLive || kitchenStatus ) && (
                            <div className="tb-status-stack">
                              {status === 'Reserved' && table.reservation && (
                                <div className="tb-mini-badge is-reserve" title={`${table.reservation.guestName} · ${table.reservation.time}`}>
                                  <span>📅 {table.reservation.guestName}</span>
                                  <strong>{table.reservation.time}</strong>
                                </div>
                              )}

                              {isQrLive && (
                                <div className="tb-mini-badge is-qr">
                                  <span>📱 QR Order</span>
                                  <strong>₹{Number(liveOrder.totalAmount || 0)}</strong>
                                </div>
                              )}

                              {kitchenStatus && (
                                <div className={`tb-mini-badge is-k-${kitchenStatus.toLowerCase()}`}>
                                  <span>🍳 Kitchen</span>
                                  <strong>{translateDbValue(kitchenStatus) || kitchenStatus}</strong>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="tb-table-cta">{t('tbManageTableCta')} ›</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {tableControlModalNode}
      {floatingToastNode}
    </div>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.tb, .tb-pos, .tb-root, .tb-portal-root {
  --ink: #0f172a;
  --ink-soft: #334155;
  --ink-faint: #64748b;
  --line: #e2e8f0;
  --surface: #ffffff;
  --canvas: #f3f5f9;
  --green: #059669;
  --green-dark: #047857;
  --blue: #2563eb;
  --red: #dc2626;
  --amber: #d97706;

  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
  color: var(--ink);
  color-scheme: light;
  box-sizing: border-box;
}
.tb-root *, .tb-root *::before, .tb-root *::after,
.tb *, .tb *::before, .tb *::after,
.tb-pos *, .tb-pos *::before, .tb-pos *::after,
.tb-portal-root *, .tb-portal-root *::before, .tb-portal-root *::after { box-sizing: border-box; }
.tb-itemcount { display: none; }

/* Clear keyboard focus rings across all interactive elements */
.tb-root button:focus-visible,
.tb-root input:focus-visible,
.tb-root select:focus-visible,
.tb-root .tb-table:focus-visible,
.tb-pos button:focus-visible,
.tb-pos input:focus-visible,
.tb-pos select:focus-visible,
.tb-pos .tb-food:focus-visible,
.tb-portal-root button:focus-visible,
.tb-portal-root input:focus-visible,
.tb-portal-root select:focus-visible {
  outline: 3px solid #2563eb !important;
  outline-offset: 2px;
}

.tb-root {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.tb {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  min-height: 0;
  padding: clamp(14px, 2.2vw, 24px);
  padding-bottom: 64px;
  overflow-y: auto;
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(37, 99, 235, 0.06), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(5, 150, 105, 0.06), transparent 60%),
    var(--canvas);
}

.tb-green { color: var(--green); }
.tb-amber { color: var(--amber); }
.tb-mb { margin-bottom: 16px !important; }
.tb-mb-0 { margin-bottom: 0 !important; }

/* ---------- Compact Header & Summary Pills ---------- */
.tb-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}
.tb-title { margin: 0; font-size: clamp(20px, 2.4vw, 26px); font-weight: 800; letter-spacing: -0.025em; color: var(--ink); }
.tb-subtitle { margin: 3px 0 0 0; color: var(--ink-faint); font-size: 13px; font-weight: 600; }

.tb-summary-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.tb-sum-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  background: #fff;
  border: 1px solid var(--line);
  color: var(--ink-soft);
}
.tb-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.tb-dot.is-avail { background: #10b981; }
.tb-dot.is-occ { background: #ef4444; }
.tb-dot.is-res { background: #f59e0b; }

.tb-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
  padding: 48px 20px;
  color: var(--ink-faint);
  font-weight: 700;
  font-size: 14px;
}
.tb-spinner {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 3px solid var(--line);
  border-top-color: var(--blue);
  animation: tb-spin 0.8s linear infinite;
}
.tb-empty {
  text-align: center;
  padding: 40px 20px;
  color: var(--ink-faint);
  font-weight: 700;
  font-size: 14px;
  background: #fff;
  border-radius: 16px;
  border: 2px dashed #cbd5e1;
}

/* ---------- Compact Floor Areas & Table Cards ---------- */
.tb-area { margin-bottom: 22px; }
.tb-area-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.tb-area-chip {
  font-size: 11px;
  font-weight: 800;
  color: var(--green-dark);
  background: #ecfdf5;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid #10b981;
  letter-spacing: 0.04em;
}
.tb-area-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-faint);
}

.tb-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 195px), 1fr));
  gap: 12px;
}

.tb-table {
  --accent: #10b981;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 122px;
  background: var(--surface);
  border-radius: 14px;
  padding: 12px 12px 10px 16px;
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px -6px rgba(15, 23, 42, 0.1);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.tb-table.is-occupied { --accent: #ef4444; background: #fffdfd; }
.tb-table.is-reserved { --accent: #f59e0b; background: #fffdf7; }
.tb-table::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: var(--accent);
  transition: width 0.16s ease;
}
.tb-table:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
  box-shadow: 0 8px 18px -8px rgba(15, 23, 42, 0.18);
}
.tb-table:hover::before { width: 7px; }

.tb-table-body {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.tb-table-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.tb-table-name {
  font-size: 17px;
  font-weight: 800;
  color: var(--ink);
  letter-spacing: -0.02em;
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tb-status {
  background: #d1fae5;
  color: #065f46;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 800;
  border: 1px solid #34d399;
  white-space: nowrap;
  flex-shrink: 0;
}
.tb-table.is-occupied .tb-status { background: #fee2e2; color: #991b1b; border-color: #fca5a5; }
.tb-table.is-reserved .tb-status { background: #fef3c7; color: #92400e; border-color: #fcd34d; }

.tb-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-faint);
}
.tb-meta-item {
  white-space: nowrap;
  flex-shrink: 0;
}
.tb-captain-chip {
  max-width: 115px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  background: #f8fafc;
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid var(--line);
}
.tb-captain-chip.is-assigned {
  color: var(--green-dark);
  background: #ecfdf5;
  border-color: #a7f3d0;
}

.tb-status-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 2px;
}
.tb-mini-badge {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 7px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: var(--ink-soft);
}
.tb-mini-badge span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tb-mini-badge strong {
  font-weight: 800;
  white-space: nowrap;
  flex-shrink: 0;
}
.tb-mini-badge.is-reserve { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
.tb-mini-badge.is-qr { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
.tb-mini-badge.is-k-new { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
.tb-mini-badge.is-k-preparing { background: #fffbeb; border-color: #fcd34d; color: #b45309; }
.tb-mini-badge.is-k-completed { background: #ecfdf5; border-color: #6ee7b7; color: #047857; }

.tb-table-cta {
  width: 100%;
  text-align: center;
  padding: 5px 0;
  background: #f1f5f9;
  color: var(--ink-soft);
  border-radius: 8px;
  font-weight: 800;
  font-size: 11.5px;
  margin-top: 10px;
  transition: background 0.16s ease, color 0.16s ease;
}
.tb-table:hover .tb-table-cta { background: var(--accent); color: #fff; }

/* Kitchen row inside modal */
.tb-kitchen-status-row {
  margin-top: 4px;
  font-size: 13px;
  font-weight: 800;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1.5px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
}
.tb-kitchen-status-row.is-new { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
.tb-kitchen-status-row.is-preparing { background: #fffbeb; border-color: #fcd34d; color: #b45309; }
.tb-kitchen-status-row.is-completed { background: #ecfdf5; border-color: #6ee7b7; color: #047857; }

/* ---------- Modal ---------- */
.tb-overlay {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  background: rgba(15, 23, 42, 0.58);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  z-index: 9999;
}
.tb-modal {
  width: min(460px, 100%);
  max-height: 92vh;
  overflow-y: auto;
  background: #fff;
  padding: clamp(18px, 2.6vw, 26px);
  border-radius: 22px;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.24);
  border: 1px solid var(--line);
  text-align: left;
}

.tb-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.tb-modal-title { margin: 0; color: var(--ink); font-weight: 800; font-size: 19px; letter-spacing: -0.02em; line-height: 1.3; }

.tb-close-x {
  font-family: inherit;
  background: #f1f5f9;
  border: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 15px;
  font-weight: 800;
  color: var(--ink-faint);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.18s ease, color 0.18s ease;
}
.tb-close-x:hover { background: #fee2e2; color: var(--red); }

.tb-reserve-box {
  background: #fffbeb;
  border: 1.5px solid #fcd34d;
  border-radius: 12px;
  padding: 12px 14px;
  margin-bottom: 14px;
  font-size: 13px;
  color: #78350f;
  line-height: 1.55;
}
.tb-reserve-title {
  font-weight: 800;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #b45309;
  margin-bottom: 4px;
}
.tb-qr-box {
  background: #eff6ff;
  border: 1.5px solid #93c5fd;
  border-radius: 12px;
  padding: 12px 14px;
  margin-bottom: 14px;
  font-size: 13px;
  color: #1e3a8a;
  line-height: 1.55;
}
.tb-qr-title {
  font-weight: 800;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #1d4ed8;
  margin-bottom: 4px;
}
.tb-reserve-form {
  display: flex;
  flex-direction: column;
  margin-bottom: 14px;
}

.tb-label { font-size: 11.5px; font-weight: 800; color: var(--ink-faint); display: block; margin-bottom: 6px; letter-spacing: 0.03em; }
.tb-block { margin-bottom: 14px; }
.tb-block-lg { margin-bottom: 18px; }

.tb-input {
  width: 100%;
  font-family: inherit;
  padding: 11px 14px;
  border-radius: 10px;
  border: 2px solid #d5dde8;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
  background: #f8fafc;
  outline: none;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.tb-input-flush { margin-bottom: 0; }
.tb-block .tb-input { margin-bottom: 0; }
.tb-input::placeholder { color: #94a3b8; font-weight: 600; }
.tb-input:hover { border-color: #b6c3d4; }
.tb-input:focus { border-color: var(--green); background: #fff; }

.tb-action-col { display: flex; flex-direction: column; gap: 10px; margin-bottom: 18px; }
.tb-action-clear,
.tb-action-open,
.tb-action-reserve {
  font-family: inherit;
  padding: 13px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: transform 0.18s ease, filter 0.18s ease;
}
.tb-action-clear { background: #d1fae5; color: #065f46; border: 2px solid #10b981; }
.tb-action-open { background: #eff6ff; color: #1d4ed8; border: 2px solid #38bdf8; }
.tb-action-reserve { background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; }
.tb-action-clear:hover,
.tb-action-open:hover,
.tb-action-reserve:hover { transform: translateY(-2px); filter: brightness(0.98); }

.tb-modal-foot { display: flex; justify-content: flex-end; gap: 10px; border-top: 1.5px solid var(--line); padding-top: 14px; }
.tb-close-btn {
  font-family: inherit;
  padding: 10px 18px;
  border-radius: 10px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.18s ease;
  background: #f1f5f9;
  color: var(--ink-soft);
  border: 2px solid #cbd5e1;
}
.tb-close-btn:hover { background: #e2e8f0; }

.tb-btn-row { display: flex; gap: 10px; }
.tb-btn-row-wrap { flex-wrap: wrap; }
.tb-light-btn {
  font-family: inherit;
  padding: 12px 18px;
  background: #f1f5f9;
  color: var(--ink-soft);
  border: 2px solid #cbd5e1;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.18s ease;
}
.tb-light-btn:hover { background: #e2e8f0; }

.tb-receipt {
  background: #f8fafc;
  padding: 18px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  text-align: left;
  font-size: 13.5px;
  line-height: 1.55;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  margin-bottom: 22px;
}
.tb-receipt-title { text-align: center; font-weight: 800; font-size: 16px; margin-bottom: 4px; }
.tb-receipt-time { text-align: center; color: var(--ink-faint); margin-bottom: 10px; }
.tb-receipt-line { border-top: 1px dashed #94a3b8; margin: 12px 0; }
.tb-receipt-bold { font-weight: 800; margin-bottom: 6px; }
.tb-receipt-row { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 3px; }
.tb-receipt-total { font-weight: 800; font-size: 15px; margin-top: 8px; }

.tb-print-btn {
  flex: 1;
  font-family: inherit;
  padding: 13px;
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: filter 0.18s ease;
}
.tb-print-btn:hover { filter: brightness(1.06); }
.tb-done-btn {
  font-family: inherit;
  padding: 13px 22px;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: filter 0.18s ease;
}
.tb-done-btn:hover { filter: brightness(1.06); }

/* ======================== FULL-PAGE VIEWS (POS / BILLING / RECEIPT) ======================== */
.tb-pos {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--canvas);
}

.tb-pos-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 22px;
  background: linear-gradient(135deg, #0f172a, #1e293b);
  color: #fff;
  flex-shrink: 0;
}
.tb-pos-header-left { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; min-width: 0; }
.tb-pos-header-right { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.tb-pos-title { margin: 0; font-size: clamp(16px, 1.8vw, 19px); font-weight: 800; letter-spacing: -0.01em; }
.tb-pos-captain {
  background: var(--green);
  color: #fff;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
}
.tb-kitchen-badge {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  background: #334155;
  color: #fff;
}
.tb-kitchen-badge.is-new { background: #2563eb; color: #fff; }
.tb-kitchen-badge.is-preparing { background: #d97706; color: #fff; }
.tb-kitchen-badge.is-completed { background: #059669; color: #fff; }

.tb-back-btn,
.tb-save-btn,
.tb-clear-hdr-btn {
  font-family: inherit;
  color: #fff;
  padding: 8px 15px;
  border-radius: 10px;
  cursor: pointer;
  font-weight: 800;
  font-size: 13.5px;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.tb-back-btn { background: rgba(255, 255, 255, 0.14); border: 1.5px solid rgba(255, 255, 255, 0.3); }
.tb-back-btn:hover { background: rgba(255, 255, 255, 0.28); border-color: rgba(255, 255, 255, 0.6); }
.tb-save-btn { background: #059669; border: 1.5px solid #10b981; }
.tb-save-btn:hover { background: #047857; }
.tb-clear-hdr-btn { background: #d1fae5; color: #065f46; border: 1.5px solid #34d399; }
.tb-clear-hdr-btn:hover { background: #a7f3d0; }
.tb-back-btn:focus-visible, .tb-save-btn:focus-visible, .tb-clear-hdr-btn:focus-visible { outline: 3px solid #60a5fa !important; outline-offset: 2px; }

.tb-pos-body {
  display: flex;
  align-items: flex-start;
  flex: 1 0 auto;
  gap: 0;
  background: #f8fafc;
}

.tb-menu-panel { flex: 1.4; min-width: 0; padding: 20px; border-right: 2px solid var(--line); }
.tb-cart-panel {
  flex: 0 0 min(410px, 38%);
  min-width: 310px;
  position: sticky;
  top: 62px;
  align-self: flex-start;
  height: calc(100vh - 115px);
  min-height: 420px;
  overflow: hidden;
  background: #fff;
  display: flex;
  flex-direction: column;
  padding: 16px 18px;
}
.tb-cart-panel .tb-panel-title { margin-bottom: 8px; }
.tb-cart-foot { flex-shrink: 0; border-top: 2px solid var(--line); padding-top: 8px; }
.tb-cart-foot .tb-block { margin-bottom: 8px; }
.tb-cart-foot .tb-label { margin-bottom: 4px; font-size: 11px; }
.tb-cart-foot .tb-input { padding: 8px 12px; font-size: 13.5px; border-radius: 10px; }
.tb-cart-foot .tb-totals { border-top: none; padding-top: 0; margin-bottom: 8px; font-size: 13px; }
.tb-cart-foot .tb-totals-row { margin-bottom: 3px; }
.tb-cart-foot .tb-totals-row.is-faint { margin-bottom: 6px; }
.tb-cart-foot .tb-totals-grand { font-size: 17px; padding-top: 6px; }
.tb-cart-foot .tb-pay-col { flex-direction: row; gap: 8px; }
.tb-cart-foot .tb-pay-col button { flex: 1; padding: 11px 8px; font-size: 13.5px; border-radius: 12px; }
.tb-cart-panel .tb-cart-list { gap: 8px; margin-bottom: 8px; }
.tb-cart-panel .tb-cart-item { padding: 10px 12px; }

.tb-menu-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.tb-menu-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: min(250px, 100%);
}
.tb-menu-search-input {
  width: 100%;
  font-family: inherit;
  padding: 9px 32px 9px 13px;
  border-radius: 10px;
  border: 2px solid #cbd5e1;
  background: #fff;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ink);
  outline: none;
  transition: border-color 0.18s ease;
}
.tb-menu-search-input:focus { border-color: var(--green); }
.tb-search-clear-btn {
  position: absolute;
  right: 8px;
  background: #f1f5f9;
  border: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-faint);
  cursor: pointer;
}
.tb-search-clear-btn:hover { background: #fee2e2; color: var(--red); }

.tb-panel-title { margin: 0 0 14px 0; font-size: 12px; font-weight: 800; color: var(--ink-faint); letter-spacing: 0.06em; }

.tb-food-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 175px), 1fr)); gap: 12px; }
.tb-food {
  background: #fff;
  padding: 14px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.tb-food:hover { border-color: var(--green); background: #f0fdf9; transform: translateY(-2px); }
.tb-food-name { font-size: 14.5px; font-weight: 800; color: #1e293b; margin-bottom: 8px; }
.tb-food-in-cart { color: var(--green); font-size: 12.5px; }
.tb-food-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.tb-food-price { font-size: 16px; font-weight: 800; color: var(--green); }

.tb-after-tag {
  margin-left: 8px;
  background: #fef3c7;
  color: #b45309;
  border: 1px solid #fcd34d;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 800;
}

.tb-cart-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding-right: 4px; display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px; }
.tb-cart-empty {
  text-align: center;
  color: #94a3b8;
  font-size: 14px;
  padding: 36px 18px;
  background: #f8fafc;
  border-radius: 14px;
  border: 2px dashed #cbd5e1;
  font-weight: 700;
}
.tb-cart-item {
  padding: 12px 14px;
  background: #f8fafc;
  border-radius: 12px;
  border: 1.5px solid var(--line);
  transition: border-color 0.15s ease, background 0.15s ease;
}
.tb-cart-item:hover { border-color: #a7f3d0; background: #f0fdf9; }
.tb-cart-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px; }
.tb-cart-name { font-size: 14.5px; font-weight: 800; color: var(--ink); }
.tb-qty-wrap { display: flex; align-items: center; gap: 8px; }
.tb-qty-btn {
  width: 30px;
  height: 30px;
  font-family: inherit;
  font-size: 16px;
  background: #e2e8f0;
  border: 1.5px solid #cbd5e1;
  border-radius: 8px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease;
}
.tb-qty-btn:hover { background: var(--green); color: #fff; border-color: var(--green); }
.tb-qty-num { font-size: 14.5px; font-weight: 800; width: 24px; text-align: center; }
.tb-cart-bottom { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 12.5px; color: var(--ink-faint); font-weight: 700; }

.tb-totals { border-top: 2px solid var(--line); padding-top: 14px; margin-bottom: 16px; font-size: 14px; font-weight: 800; color: var(--ink-soft); }
.tb-totals-row { display: flex; justify-content: space-between; margin-bottom: 6px; }
.tb-totals-row.is-faint { color: var(--ink-faint); margin-bottom: 10px; }
.tb-totals-grand {
  display: flex;
  justify-content: space-between;
  font-size: 20px;
  font-weight: 800;
  color: var(--ink);
  border-top: 2px dashed #cbd5e1;
  padding-top: 10px;
}

.tb-pay-col { display: flex; flex-direction: column; gap: 10px; }
.tb-kot-btn,
.tb-split-btn {
  font-family: inherit;
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: filter 0.15s ease;
}
.tb-kot-btn { padding: 14px; font-size: 15px; background: linear-gradient(135deg, #10b981, #047857); }
.tb-split-btn { padding: 13px; font-size: 14px; background: linear-gradient(135deg, #3b82f6, #1d4ed8); }
.tb-kot-btn:hover:not(:disabled) { filter: brightness(1.05); }
.tb-split-btn:hover:not(:disabled) { filter: brightness(1.05); }
.tb-kot-btn:disabled { background: #cbd5e1; cursor: not-allowed; }
.tb-split-btn:disabled { background: #f1f5f9; color: #94a3b8; cursor: not-allowed; }

/* ---- Billing page ---- */
.tb-bill-body {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  padding: 20px;
  flex: 1 0 auto;
}
.tb-bill-summary,
.tb-bill-pay {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 20px;
  box-shadow: 0 10px 26px -14px rgba(15, 23, 42, 0.14);
}
.tb-bill-list { display: flex; flex-direction: column; margin-bottom: 16px; }
.tb-bill-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 12px 0;
  border-bottom: 1.5px solid var(--line);
}
.tb-bill-row:last-child { border-bottom: none; }
.tb-bill-row-main { min-width: 0; }
.tb-bill-row-sub { margin-top: 3px; font-size: 12.5px; font-weight: 700; color: var(--ink-faint); }
.tb-bill-row-amt { font-size: 15.5px; font-weight: 800; color: var(--ink); white-space: nowrap; }
.tb-bill-note {
  background: #f8fafc;
  border: 1.5px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
  margin-bottom: 16px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ink-soft);
}
.tb-split-total { font-size: 14px; color: var(--ink-faint); font-weight: 700; margin: 0 0 14px 0; }
.tb-split-total strong { font-size: 18px; }
.tb-confirm-btn {
  flex: 1;
  font-family: inherit;
  padding: 12px;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: filter 0.18s ease;
}
.tb-confirm-btn:hover { filter: brightness(1.05); }

/* ---- Receipt page ---- */
.tb-receipt-page {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 20px;
  flex: 1 0 auto;
}
.tb-receipt-wide {
  width: min(520px, 100%);
  background: #fff;
  margin-bottom: 0;
  padding: 24px;
  box-shadow: 0 10px 26px -14px rgba(15, 23, 42, 0.14);
}
.tb-receipt-actions { margin-top: 20px; }

@keyframes tb-spin { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .tb *, .tb-pos * { animation: none !important; transition: none !important; }
}

@media (max-width: 980px) {
  .tb-pos-body { flex-direction: column; align-items: stretch; }
  .tb-menu-panel { border-right: none; border-bottom: 2px solid var(--line); }
  .tb-cart-panel {
    position: static;
    flex: 1 1 auto;
    min-width: 0;
    height: auto;
    min-height: 0;
    overflow: visible;
  }
  .tb-cart-list { flex: none; max-height: 340px; }
  .tb-bill-body { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .tb-pos-header { padding: 12px 14px; }
  .tb-menu-panel, .tb-cart-panel, .tb-bill-body, .tb-receipt-page { padding: 14px; }
  .tb-bill-summary, .tb-bill-pay { padding: 16px; }
  .tb-btn-row { flex-direction: column; }
}

/* ======================== PHONES ONLY (<= 680px) ======================== */
@media (max-width: 680px) {
  .tb, .tb-pos, .tb-portal-root { font-size: 13px; }

  .tb { padding: 10px; padding-bottom: 70px; background: #f3f5f9; }
  .tb-header { margin-bottom: 12px; gap: 8px; }
  .tb-title { font-size: 18px; }
  .tb-subtitle { font-size: 11.5px; margin-top: 2px; }
  .tb-sum-pill { padding: 4px 9px; font-size: 11px; }
  .tb-area { margin-bottom: 16px; }
  .tb-area-head { margin-bottom: 8px; }
  .tb-area-chip { font-size: 10.5px; padding: 4px 9px; border-radius: 7px; }
  .tb-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .tb-table { min-height: 92px; border-radius: 12px; padding: 9px 9px 9px 13px; }
  .tb-table::before { width: 4px; }
  .tb-table:hover { transform: none; }
  .tb-table-name { font-size: 15px; }
  .tb-status { padding: 1px 7px; font-size: 10px; }
  .tb-meta-row { font-size: 10.5px; }
  .tb-captain-chip { font-size: 10px; padding: 1px 6px; max-width: 86px; }
  .tb-mini-badge { font-size: 10px; padding: 2px 6px; }
  .tb-table-cta { display: none; }
  .tb-empty { padding: 26px 14px; font-size: 13px; border-radius: 12px; }

  .tb-overlay { align-items: flex-end; padding: 0; background: rgba(15, 23, 42, 0.5); }
  .tb-modal { width: 100%; max-height: 88dvh; border-radius: 20px 20px 0 0; padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0px)); animation: tb-sheet-up .22s ease both; }
  .tb-sheet-handle { width: 36px; height: 4px; border-radius: 4px; background: #cbd5e1; margin: 2px auto 10px; }
  .tb-modal-title { font-size: 16px; }
  .tb-close-x { width: 32px; height: 32px; font-size: 13px; }
  .tb-reserve-box, .tb-qr-box { padding: 10px 12px; font-size: 12px; margin-bottom: 12px; }
  .tb-input { padding: 10px 12px; font-size: 13px; margin-bottom: 10px; border-radius: 10px; }
  .tb-action-clear, .tb-action-open, .tb-action-reserve { padding: 12px; font-size: 13px; border-radius: 11px; }

  .tb-pos-header { position: sticky; padding: 8px 10px; gap: 6px; flex-wrap: nowrap; }
  .tb-pos-header-left { gap: 8px; flex-wrap: nowrap; min-width: 0; }
  .tb-back-btn { padding: 5px 10px; font-size: 12px; border-radius: 9px; border-width: 1.5px; flex-shrink: 0; }
  .tb-clear-hdr-btn { padding: 5px 9px; font-size: 11.5px; border-radius: 9px; flex-shrink: 0; }
  .tb-pos-title { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tb-pos-captain, .tb-kitchen-badge { display: none; }
  .tb-pos-header-right:not(.tb-always-show) { display: none; }
  .tb-hide-mobile-btn { display: none; }

  .tb-pos-body { flex-direction: column; }
  .tb-menu-panel { padding: 8px; border-right: 0; border-bottom: 0; }
  .tb-hide-mobile { display: none !important; }
  .tb-menu-top { margin-bottom: 8px; gap: 8px; }
  .tb-menu-search-wrap { min-width: 0; width: 100%; }
  .tb-menu-search-input { padding: 9px 30px 9px 12px; font-size: 12px; border-radius: 10px; }
  .tb-food-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .tb-food { padding: 7px 9px; border-radius: 11px; border-width: 1.5px; min-height: 50px; }
  .tb-food:hover { transform: none; }
  .tb-food-name { font-size: 12px; margin-bottom: 4px; line-height: 1.2; }
  .tb-food-price { font-size: 12px; }

  .tb-cartbar { display: flex; justify-content: space-between; align-items: center; margin: 0 8px 8px; padding: 9px 12px; border: 0; border-radius: 12px; font-family: inherit; font-size: 13px; font-weight: 800; color: #fff; cursor: pointer; background: linear-gradient(135deg, #10b981, #047857); box-shadow: 0 8px 18px rgba(5,150,105,.3); flex-shrink: 0; }

  .tb-cart-panel { position: static; flex: 1 1 auto; min-width: 0; height: auto; min-height: 0; overflow: visible; padding: 8px; }
  .tb-cart-panel.tb-cart-open { display: flex; position: fixed; inset: 0; z-index: 1600; width: 100%; height: 100%; padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); background: var(--canvas); animation: tb-slide-in .2s ease both; }
  .tb-cart-panel .tb-panel-title { display: none; }
  .tb-cart-panel .tb-cart-list { gap: 6px; margin-bottom: 6px; }
  .tb-cart-panel .tb-cart-item { padding: 7px 10px; border-radius: 11px; border-width: 1.5px; }
  .tb-cart-name { font-size: 12px; }
  .tb-qty-btn { width: 26px; height: 26px; font-size: 14px; border-radius: 8px; }
  .tb-qty-num { font-size: 13px; }
  .tb-cart-bottom { font-size: 11px; }
  .tb-cart-foot .tb-input { padding: 7px 10px; font-size: 12px; }
  .tb-cart-foot .tb-totals { font-size: 11px; }
  .tb-cart-foot .tb-totals-grand { font-size: 15px; }
  .tb-cart-foot .tb-pay-col { gap: 6px; }
  .tb-cart-foot .tb-pay-col button { padding: 10px 6px; font-size: 12px; border-radius: 10px; }
  .tb-cart-empty { padding: 20px 12px; font-size: 12px; }

  .tb-bill-body { grid-template-columns: 1fr; gap: 8px; padding: 8px; }
  .tb-bill-summary, .tb-bill-pay { padding: 10px 12px; border-radius: 14px; }
  .tb-panel-title, .tb-bill-list, .tb-bill-row-sub { display: none; }
  .tb-totals-row, .tb-totals-row.is-faint { display: none; }
  .tb-totals-grand { font-size: 15px; padding-top: 6px; }
  .tb-split-total { font-size: 12px; margin-bottom: 10px; }
  .tb-split-total strong { font-size: 16px; }
  .tb-desk-actions { display: none; }
  .tb-mobile-footer { display: flex; gap: 8px; flex: 0 0 auto; padding: 8px; background: #fff; border-top: 2px solid var(--line); position: relative; z-index: 1; }
  .tb-mobile-footer .tb-confirm-btn, .tb-mobile-footer .tb-light-btn { padding: 11px; font-size: 13px; border-radius: 11px; }
  .tb-mobile-footer .tb-light-btn { flex: 0 0 auto; padding: 11px 16px; }

  .tb-receipt-page { padding: 8px; }
  .tb-receipt-wide { padding: 14px; font-size: 12px; }
  .tb-receipt-title { font-size: 14px; }
  .tb-receipt-actions .tb-print-btn, .tb-receipt-actions .tb-done-btn { padding: 11px; font-size: 13px; border-radius: 11px; }
}
@keyframes tb-sheet-up { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }
@keyframes tb-slide-in { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: translateX(0); } }
@supports (-webkit-touch-callout: none) {
  @media (max-width: 680px) {
    .tb-pos input, .tb-portal-root input, .tb-portal-root select { font-size: 16px !important; }
  }
}
`;
