// FILE: src/components/TablesModule.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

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
    upper === 'PICKED UP'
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
    upper === 'PICKED UP'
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
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [restaurantId, setRestaurantId] = useState('');
  const [fullProfile, setFullProfile] = useState({});

  const [captainsList, setCaptainsList] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [kitchenOrderStatuses, setKitchenOrderStatuses] = useState({});
  const [menuSearchQuery, setMenuSearchQuery] = useState('');

  const [selectedTable, setSelectedTable] = useState(null);
  const [activeOrderTable, setActiveOrderTable] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCaptainManageModal, setShowCaptainManageModal] = useState(false);
  const [editingCaptain, setEditingCaptain] = useState(null);

  const [showReceiptModal, setShowReceiptModal] = useState(false);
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

  const [showSplitModal, setShowSplitModal] = useState(false);
  const [cashAmount, setCashAmount] = useState('');
  const [onlineAmount, setOnlineAmount] = useState('');

  const [newTableForm, setNewTableForm] = useState({ tableName: '', areaName: 'Main', pax: 4 });
  const [newCaptainForm, setNewCaptainForm] = useState({ name: '', phone: '' });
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
          { id: 't1', name: 'T1', pax: 2, qrEnabled: true, status: 'Available', captain: 'Unassigned' },
          { id: 't2', name: 'T2', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned' },
          { id: 't3', name: 'T3', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned' },
          { id: 't3b', name: 'T3B', pax: 4, qrEnabled: true, status: 'Available', captain: 'Unassigned' },
          { id: 't4', name: 'T4', pax: 2, qrEnabled: true, status: 'Available', captain: 'Unassigned' }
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

  const showMsg = useCallback((text, type) => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 4000);
  }, []);

  const markTableOrdersCleared = useCallback(async (tableId, tableName = '') => {
    const email = getLoggedInEmail();
    const keys = getTableStorageKeys(email, tableId);
    const activeOrderId =
      localStorage.getItem(keys.orderIdKey) ||
      localStorage.getItem(`table_order_id_${tableId}`);

    const nowMs = Date.now();
    clearedTablesRef.current[tableId] = nowMs;
    localStorage.setItem(keys.clearedAtKey, String(nowMs));

    const existingCleared = safeParseJson(localStorage.getItem(keys.clearedOrderIdsKey), []);
    const clearedSet = new Set(Array.isArray(existingCleared) ? existingCleared.map(String) : []);
    if (activeOrderId) clearedSet.add(String(activeOrderId));

    localStorage.removeItem(keys.orderIdKey);
    localStorage.removeItem(keys.cartKey);
    localStorage.removeItem(keys.lastSentKey);
    localStorage.removeItem(keys.afterKotKey);
    localStorage.removeItem(keys.afterKotHistoryKey);

    localStorage.removeItem(`table_order_id_${tableId}`);
    localStorage.removeItem(`table_cart_${tableId}`);
    localStorage.removeItem(`table_last_sent_${tableId}`);
    localStorage.removeItem(`table_after_kot_${tableId}`);
    localStorage.removeItem(`table_after_kot_history_${tableId}`);

    setKitchenOrderStatuses(prev => {
      const copy = { ...prev };
      delete copy[tableId];
      return copy;
    });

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

        const tableOrders = orders.filter(ord => matchTableFromOrder(ord, tableName, tableId));
        for (const ord of tableOrders) {
          const oid = ord?.id ?? ord?.orderId;
          if (oid !== undefined && oid !== null) {
            clearedSet.add(String(oid));
            await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(String(oid))}`, {
              method: 'DELETE',
              headers: getAuthHeaders()
            }).catch(() => {});
          }
        }
      }
    } catch {
      // Ignore network errors while clearing
    }

    localStorage.setItem(keys.clearedOrderIdsKey, JSON.stringify([...clearedSet]));
    localStorage.setItem('table_cleared_event', String(Date.now()));
  }, []);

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
    if (!targetEmail) return;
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
      const areasList = (currentAreasState || areasRef.current)?.areas || [];
      const now = Date.now();

      areasList.forEach(area => {
        (area.tables || []).forEach(tbl => {
          const tableStatus = String(tbl.status || 'Available');
          if (tableStatus === 'Available') {
            return;
          }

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

            const normalized = normalizeKitchenStatus(rawSt);
            if (normalized) {
              nextStatusMap[tbl.id] = normalized;
            }

            if (oid && !isOrderCompletedStatus(rawSt) && !localStorage.getItem(keys.orderIdKey)) {
              localStorage.setItem(keys.orderIdKey, String(oid));
            }
          }
        });
      });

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
    }
  }, []);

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
            captain: tbl.captain || 'Unassigned'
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
    fetchProfile(email, showLoader);
    fetchCaptains(email);
    fetchLiveMenu(email);
  }, [fetchCaptains, fetchLiveMenu, fetchProfile]);

  useEffect(() => {
    const userEmail = getLoggedInEmail();
    if (!userEmail) {
      alert(t('tbNoLoggedInUserAlert'));
      setLoading(false);
      return;
    }

    loadAllData(userEmail, true);

    const handleSettingsUpdate = () => {
      loadAllData(userEmail, false);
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
    }, 10000);

    window.addEventListener('settingsUpdated', handleSettingsUpdate);
    window.addEventListener('kitchenOrderUpdated', handleKitchenStatusEvent);
    window.addEventListener('storage', handleSettingsUpdate);

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('settingsUpdated', handleSettingsUpdate);
      window.removeEventListener('kitchenOrderUpdated', handleKitchenStatusEvent);
      window.removeEventListener('storage', handleSettingsUpdate);
    };
  }, [fetchKitchenStatuses, loadAllData, resolveTableIdFromEvent, t]);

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

  const syncCartState = (tableId, nextCart, nextSentSnapshot = sentSnapshotItems) => {
    const email = getLoggedInEmail();
    const keys = getTableStorageKeys(email, tableId);
    const hasInitialKotSent = Array.isArray(nextSentSnapshot) && nextSentSnapshot.length > 0;

    setCartItems(nextCart);
    localStorage.setItem(keys.cartKey, JSON.stringify(nextCart));
    localStorage.setItem(`table_cart_${tableId}`, JSON.stringify(nextCart));

    if (hasInitialKotSent) {
      const savedHistory = safeParseJson(
        localStorage.getItem(keys.afterKotHistoryKey) || localStorage.getItem(`table_after_kot_history_${tableId}`),
        []
      );
      const currentDelta = computeAfterKotDiff(nextCart, nextSentSnapshot);
      const cumulativeDisplay = mergeCumulativeAddedItems(savedHistory, currentDelta);

      setAddedAfterKotItems(cumulativeDisplay);
      localStorage.setItem(keys.afterKotKey, JSON.stringify(cumulativeDisplay));
      localStorage.setItem(`table_after_kot_${tableId}`, JSON.stringify(cumulativeDisplay));
    } else {
      setAddedAfterKotItems([]);
    }
  };

  const syncToDatabase = async (updatedAreasAndTables) => {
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
  };

  const handleUpdateTableStatusAndCaptain = (targetAreaId, targetTableId, newStatus, assignedCaptain, shouldOpenPOS = false) => {
    const updated = {
      ...areasAndTables,
      areas: areasAndTables.areas.map(area => {
        if (area.id === targetAreaId) {
          return {
            ...area,
            tables: area.tables.map(tbl => {
              if (tbl.id === targetTableId) {
                return {
                  ...tbl,
                  status: newStatus,
                  captain: assignedCaptain || 'Unassigned'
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
    setSelectedTable(null);

    if (shouldOpenPOS) {
      let foundTable = null;
      updated.areas.forEach(a => {
        a.tables.forEach(tbl => {
          if (tbl.id === targetTableId) foundTable = { ...tbl, areaName: a.name };
        });
      });

      if (foundTable) {
        const email = getLoggedInEmail();
        const keys = getTableStorageKeys(email, foundTable.id);

        setActiveOrderTable(foundTable);
        setMenuSearchQuery('');

        const savedCart = safeParseJson(
          localStorage.getItem(keys.cartKey) || localStorage.getItem(`table_cart_${foundTable.id}`),
          []
        );
        const savedSent = safeParseJson(
          localStorage.getItem(keys.lastSentKey) || localStorage.getItem(`table_last_sent_${foundTable.id}`),
          []
        );
        const savedHistory = safeParseJson(
          localStorage.getItem(keys.afterKotHistoryKey) || localStorage.getItem(`table_after_kot_history_${foundTable.id}`),
          []
        );
        const savedAfterKot = safeParseJson(
          localStorage.getItem(keys.afterKotKey) || localStorage.getItem(`table_after_kot_${foundTable.id}`),
          []
        );

        const safeCart = Array.isArray(savedCart) ? savedCart : [];
        const safeSent = Array.isArray(savedSent) ? savedSent : [];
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
        setOrderNote('');
      }
    }
  };

  const handleAddTable = (e) => {
    e.preventDefault();
    if (!newTableForm.tableName) return alert(t('tbEnterTableNameAlert'));

    const newTable = {
      id: 'table-' + Date.now(),
      name: newTableForm.tableName.toUpperCase(),
      pax: Number(newTableForm.pax) || 4,
      qrEnabled: true,
      status: 'Available',
      captain: 'Unassigned'
    };

    let areaExists = false;
    const updatedAreas = areasAndTables.areas.map(area => {
      if (area.name.toLowerCase() === newTableForm.areaName.toLowerCase()) {
        areaExists = true;
        return { ...area, tables: [...area.tables, newTable] };
      }
      return area;
    });

    if (!areaExists) {
      updatedAreas.push({
        id: 'area-' + Date.now(),
        name: newTableForm.areaName,
        tables: [newTable]
      });
    }

    const updated = { ...areasAndTables, areas: updatedAreas };
    areasRef.current = updated;
    setAreasAndTables(updated);
    syncToDatabase(updated);
    setShowAddModal(false);
    setNewTableForm({ tableName: '', areaName: 'Main', pax: 4 });
  };

  const handleDeleteTable = (targetAreaId, targetTableId) => {
    if (!window.confirm(t('tbDeleteTableConfirm'))) return;

    const updated = {
      ...areasAndTables,
      areas: areasAndTables.areas.map(area => {
        if (area.id === targetAreaId) {
          return {
            ...area,
            tables: area.tables.filter(tbl => tbl.id !== targetTableId)
          };
        }
        return area;
      })
    };

    areasRef.current = updated;
    setAreasAndTables(updated);
    syncToDatabase(updated);
    setSelectedTable(null);
  };

  const handleAddCaptain = (e) => {
    e.preventDefault();
    if (!newCaptainForm.name) return alert(t('tbEnterCaptainNameAlert'));

    const userEmail = getLoggedInEmail();
    if (editingCaptain) {
      fetch(`${API_BASE_URL}/api/v1/staff/${editingCaptain.id || editingCaptain._id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: newCaptainForm.name,
          role: 'CAPTAIN',
          phone: newCaptainForm.phone,
          restaurantEmail: userEmail
        })
      })
        .then(res => {
          if (res.ok) {
            setEditingCaptain(null);
            setNewCaptainForm({ name: '', phone: '' });
            fetchCaptains(userEmail);
            alert(t('tbCaptainUpdatedAlert'));
          } else {
            alert(t('tbCaptainUpdateFailAlert'));
          }
        })
        .catch(err => alert('Error: ' + err.message));
    } else {
      fetch(`${API_BASE_URL}/api/v1/staff`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: newCaptainForm.name,
          role: 'CAPTAIN',
          phone: newCaptainForm.phone,
          restaurantEmail: userEmail
        })
      })
        .then(res => {
          if (res.ok) {
            setNewCaptainForm({ name: '', phone: '' });
            fetchCaptains(userEmail);
            alert(t('tbCaptainAddedAlert'));
          } else {
            alert(t('tbCaptainAddFailAlert'));
          }
        })
        .catch(err => alert('Error: ' + err.message));
    }
  };

  const handleDeleteCaptain = (captainId) => {
    if (!window.confirm(t('tbDeleteCaptainConfirm'))) return;
    const userEmail = getLoggedInEmail();
    fetch(`${API_BASE_URL}/api/v1/staff/${captainId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    })
      .then(res => {
        if (res.ok) {
          fetchCaptains(userEmail);
        } else {
          alert(t('tbCaptainDeleteFailAlert'));
        }
      })
      .catch(err => alert('Error: ' + err.message));
  };

  const handleSendKOT = (paymentMode = 'Cash/Online') => {
    const userEmail = getLoggedInEmail();
    const keys = getTableStorageKeys(userEmail, activeOrderTable.id);
    const activeOrderId =
      localStorage.getItem(keys.orderIdKey) ||
      localStorage.getItem(`table_order_id_${activeOrderTable.id}`);

    const lastSentItems = safeParseJson(
      localStorage.getItem(keys.lastSentKey) || localStorage.getItem(`table_last_sent_${activeOrderTable.id}`),
      []
    );

    const existingHistory = safeParseJson(
      localStorage.getItem(keys.afterKotHistoryKey) || localStorage.getItem(`table_after_kot_history_${activeOrderTable.id}`),
      []
    );

    const isSubsequentOrder = Boolean(activeOrderId && Array.isArray(lastSentItems) && lastSentItems.length > 0);
    const itemsToSend = isSubsequentOrder
      ? computeAfterKotDiff(cartItems, lastSentItems)
      : [...cartItems];

    if (itemsToSend.length === 0) {
      alert(t('tbNoNewItemsKotAlert'));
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

    const orderPayload = {
      displayId: `Table ${activeOrderTable.name}`,
      tableId: activeOrderTable.id,
      tableName: activeOrderTable.name,
      isTableOrder: true,
      restaurantEmail: userEmail,
      customerName: `Table ${activeOrderTable.name} (${activeOrderTable.captain || 'Unassigned'})`,
      channel: 'COUNTER',
      orderType: 'Dine-In',
      status: 'New',
      kitchenStatus: 'New',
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

        localStorage.setItem(keys.orderIdKey, String(orderId));
        localStorage.setItem(keys.lastSentKey, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(keys.cartKey, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(keys.afterKotHistoryKey, JSON.stringify(updatedCumulativeHistory));
        localStorage.setItem(keys.afterKotKey, JSON.stringify(updatedCumulativeHistory));

        localStorage.setItem(`table_order_id_${activeOrderTable.id}`, String(orderId));
        localStorage.setItem(`table_last_sent_${activeOrderTable.id}`, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(`table_cart_${activeOrderTable.id}`, JSON.stringify(updatedSentSnapshot));
        localStorage.setItem(`table_after_kot_history_${activeOrderTable.id}`, JSON.stringify(updatedCumulativeHistory));
        localStorage.setItem(`table_after_kot_${activeOrderTable.id}`, JSON.stringify(updatedCumulativeHistory));

        setKitchenOrderStatuses(prev => ({
          ...prev,
          [activeOrderTable.id]: 'New'
        }));

        window.dispatchEvent(
          new CustomEvent('kitchenOrderUpdated', {
            detail: {
              tableId: activeOrderTable.id,
              tableName: activeOrderTable.name,
              orderId,
              status: 'New',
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
        setShowReceiptModal(true);
        setActiveOrderTable(null);
        setCartItems([]);
        setSentSnapshotItems([]);
        setAddedAfterKotItems([]);
        setOrderNote('');
      })
      .catch(err => {
        console.error(err);
        alert(t('tbSendKitchenErrorAlert'));
      });
  };

  const handleSaveActiveCart = () => {
    if (activeOrderTable) {
      const email = getLoggedInEmail();
      const keys = getTableStorageKeys(email, activeOrderTable.id);
      localStorage.setItem(keys.cartKey, JSON.stringify(cartItems));
      if (sentSnapshotItems.length > 0) {
        localStorage.setItem(keys.afterKotKey, JSON.stringify(addedAfterKotItems));
      }
      showMsg(t('tbCartSavedToast'), 'success');
    }
  };

  const isFieldOn = (key, defVal = true) => {
    return receiptConfig[key] !== undefined ? receiptConfig[key] : defVal;
  };

  const handlePrintReceipt = () => {
    if (!completedOrderReceipt) return;

    const printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      alert(t('popupBlockedToast'));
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

  const allTablesList = [];
  areasAndTables.areas.forEach(a => {
    (a.tables || []).forEach(tbl => allTablesList.push({ ...tbl, areaId: a.id, areaName: a.name }));
  });
  const availableCount = allTablesList.filter(tbl => (tbl.status || 'Available') === 'Available').length;

  const normalizedSearch = menuSearchQuery.trim().toLowerCase();
  const filteredMenuItems = normalizedSearch
    ? menuItems.filter(
        item =>
          String(item.name || '').toLowerCase().includes(normalizedSearch) ||
          String(item.category || '').toLowerCase().includes(normalizedSearch)
      )
    : menuItems;

  const categories = [...new Set(filteredMenuItems.map(item => item.category))];

  if (activeOrderTable) {
    const subtotal = cartItems.reduce((acc, item) => acc + (item.price * item.qty), 0);
    const totalTaxAmount = cartItems.reduce((acc, item) => acc + ((item.price * item.qty * item.taxRate) / 100), 0);
    const totalAmount = Math.round(subtotal + totalTaxAmount);
    const liveKitchenStatus = kitchenOrderStatuses[activeOrderTable.id];
    const hasInitialKotSent = sentSnapshotItems.length > 0;
    const pendingNewDelta = hasInitialKotSent ? computeAfterKotDiff(cartItems, sentSnapshotItems) : [];

    return (
      <div className="tb-pos">
        <style>{css}</style>

        <div className="tb-pos-header">
          <div className="tb-pos-header-left">
            <h3 className="tb-pos-title">{t('tbTablePrefix')} {activeOrderTable.name} ({activeOrderTable.areaName}) {t('tbPosTerminalTitle')}</h3>
            <span className="tb-pos-captain">🧑‍✈️ {activeOrderTable.captain || t('tbUnassignedLabel')}</span>
            {liveKitchenStatus && (
              <span className={`tb-kitchen-badge is-${liveKitchenStatus.toLowerCase()}`}>
                🍳 Kitchen: {translateDbValue(liveKitchenStatus) || liveKitchenStatus}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={handleSaveActiveCart} className="tb-exit-btn" style={{ background: '#059669', borderColor: '#10b981' }}>💾 {t('tbSaveCartBtn')}</button>
            <button onClick={() => setActiveOrderTable(null)} className="tb-exit-btn">✕ {t('tbExitPosBtn')}</button>
          </div>
        </div>

        <div className="tb-pos-body">
          <div className="tb-menu-panel">
            <div className="tb-menu-top">
              <h4 className="tb-panel-title tb-mb-0">{t('tbLiveMenuHeading')}</h4>
              <div className="tb-menu-search-wrap">
                <input
                  type="text"
                  value={menuSearchQuery}
                  onChange={e => setMenuSearchQuery(e.target.value)}
                  placeholder="Search menu item or category..."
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
              categories.map(category => {
                const catItems = filteredMenuItems.filter(item => item.category === category);
                if (catItems.length === 0) return null;

                return (
                  <div key={category} className="tb-cat-block">
                    <div className="tb-cat">📁 {category.toUpperCase()}</div>
                    <div className="tb-food-grid">
                      {catItems.map(food => {
                        const existingInCart = cartItems.find(i => i.id === food.id);
                        return (
                          <div
                            key={food.id}
                            onClick={() => {
                              const nextCart = existingInCart
                                ? cartItems.map(i => (i.id === food.id ? { ...i, qty: i.qty + 1 } : i))
                                : [...cartItems, { ...food, qty: 1 }];
                              syncCartState(activeOrderTable.id, nextCart);
                            }}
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
                              <span className="tb-food-tax">🏷️ {food.taxGroup}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="tb-cart-panel">
            <h4 className="tb-panel-title">{t('tbOrderReceiptTaxHeading')}</h4>

            <div className="tb-cart-list">
              {cartItems.length === 0 ? (
                <div className="tb-cart-empty">{t('tbCartEmptyHint')}</div>
              ) : (
                cartItems.map((item, idx) => {
                  const itemTotal = item.price * item.qty;
                  const itemTax = (itemTotal * item.taxRate) / 100;
                  const historyMatch = hasInitialKotSent
                    ? addedAfterKotItems.find(
                        a => String(a.id) === String(item.id) || a.name === item.name
                      )
                    : null;
                  const isAddedInLaterOrder = Boolean(historyMatch && (Number(historyMatch.qty) || 0) > 0);

                  return (
                    <div key={item.id ?? idx} className="tb-cart-item">
                      <div className="tb-cart-top">
                        <div className="tb-cart-name">
                          {item.name}
                          {isAddedInLaterOrder && (
                            <span className="tb-after-tag">Added</span>
                          )}
                        </div>
                        <div className="tb-qty-wrap">
                          <button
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
                        <span className="tb-cart-tax">{t('posTaxLabel')}: +₹{itemTax.toFixed(2)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="tb-block">
              <label className="tb-label">{t('tbKitchenInstructionUpper')}</label>
              <input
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

            <div className="tb-pay-col">
              <button
                onClick={() => {
                  setCashAmount('');
                  setOnlineAmount(totalAmount.toString());
                  setShowSplitModal(true);
                }}
                disabled={cartItems.length === 0}
                className="tb-split-btn"
              >
                💳 {t('tbSplitCashOnlineBtn')}
              </button>
              <button
                onClick={() => handleSendKOT('Cash/Online')}
                disabled={cartItems.length === 0}
                className="tb-kot-btn"
              >
                🖨️ {pendingNewDelta.length > 0 ? `Send Added Items to KOT (+${pendingNewDelta.reduce((s, i) => s + i.qty, 0)})` : t('tbSendKotReceiptBtn')}
              </button>
            </div>
          </div>
        </div>

        {showSplitModal && (
          <div className="tb-overlay" onClick={() => setShowSplitModal(false)}>
            <div className="tb-modal" onClick={e => e.stopPropagation()}>
              <h3 className="tb-modal-title tb-mb">{t('tbSplitModalTitle')}</h3>
              <p className="tb-split-total">{t('tbTotalBillAmount')}: <strong className="tb-green">₹{totalAmount}</strong></p>

              <div className="tb-block">
                <label className="tb-label">{t('tbCashAmountLabel')} (₹):</label>
                <input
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
                <label className="tb-label">{t('tbOnlineAmountLabel')} (₹):</label>
                <input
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

              <div className="tb-btn-row">
                <button
                  onClick={() => {
                    const c = Number(cashAmount) || 0;
                    const o = Number(onlineAmount) || 0;
                    if (c + o !== totalAmount) {
                      return alert(
                        t('tbSplitMismatchAlert')
                          .replace('{cash}', c)
                          .replace('{online}', o)
                          .replace('{sum}', c + o)
                          .replace('{total}', totalAmount)
                      );
                    }
                    markTableOrdersCleared(activeOrderTable.id, activeOrderTable.name);
                    handleSendKOT(`Cash: ₹${c} | Online: ₹${o}`);
                    setShowSplitModal(false);
                  }}
                  className="tb-confirm-btn"
                >
                  {t('tbConfirmSplitBtn')}
                </button>
                <button onClick={() => setShowSplitModal(false)} className="tb-light-btn">{t('cancelBtn')}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="tb">
      <style>{css}</style>

      <div className="tb-header">
        <div>
          <h2 className="tb-title">{t('tbFloorTitle')}</h2>
          <p className="tb-subtitle">
            <strong className="tb-green">{availableCount}/{allTablesList.length} {t('tbTablesOpenCount')}</strong> · {t('tbSyncedLiveSettings')}
          </p>
        </div>
        <div className="tb-header-btns">
          <button onClick={() => { setEditingCaptain(null); setNewCaptainForm({ name: '', phone: '' }); setShowCaptainManageModal(true); }} className="tb-captain-btn">🧑‍✈️ {t('tbManageCaptainsBtn')} ({captainsList.length})</button>
          <button onClick={() => setShowAddModal(true)} className="tb-add-btn">+ {t('tbAddTableBtn')}</button>
        </div>
      </div>

      {message.text && (
        <div className={`tb-alert ${message.type === 'error' ? 'is-error' : 'is-success'}`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="tb-center">
          <span className="tb-spinner" aria-hidden="true" />
          {t('tbLoadingTables')}
        </div>
      ) : areasAndTables.areas.length === 0 ? (
        <div className="tb-empty">{t('tbNoAreasFound')}</div>
      ) : (
        areasAndTables.areas.map(area => {
          const areaTables = area.tables || [];
          if (areaTables.length === 0) return null;

          return (
            <div key={area.id} className="tb-area">
              <div className="tb-area-head">
                <span className="tb-area-chip">🪑 {area.name.toUpperCase()} {t('tbSectionWord')}</span>
              </div>
              <div className="tb-grid">
                {areaTables.map(table => {
                  const status = table.status || 'Available';
                  const captainName = table.captain || 'Unassigned';
                  const kitchenStatus = status !== 'Available' ? kitchenOrderStatuses[table.id] : '';

                  return (
                    <div
                      key={table.id}
                      onClick={() => setSelectedTable({ ...table, areaId: area.id, areaName: area.name })}
                      className={`tb-table ${status === 'Available' ? 'is-available' : 'is-occupied'}`}
                    >
                      <div>
                        <div className="tb-table-top">
                          <span className="tb-table-name">{table.name}</span>
                          <span className="tb-status">{translateDbValue(status)}</span>
                        </div>
                        <div className="tb-capacity">👥 {t('tbCapacityLabel')}: {table.pax} {t('tbPaxShort')}</div>
                        <div className={`tb-captain-pill ${captainName !== 'Unassigned' ? 'is-assigned' : ''}`}>
                          🧑‍✈️ {t('tbCaptainLabel')}: {captainName === 'Unassigned' ? t('tbUnassignedLabel') : captainName}
                        </div>
                        {kitchenStatus && (
                          <div className={`tb-kitchen-status-row is-${kitchenStatus.toLowerCase()}`}>
                            🍳 Kitchen: <strong>{translateDbValue(kitchenStatus) || kitchenStatus}</strong>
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

      {selectedTable && (
        <div className="tb-overlay" onClick={() => setSelectedTable(null)}>
          <div className="tb-modal" onClick={e => e.stopPropagation()}>
            <div className="tb-modal-head">
              <h3 className="tb-modal-title">{t('tbTablePrefix')} {selectedTable.name} ({selectedTable.areaName}) {t('tbControlWord')}</h3>
              <button onClick={() => setSelectedTable(null)} className="tb-close-x">✕</button>
            </div>

            {(selectedTable.status || 'Available') !== 'Available' && kitchenOrderStatuses[selectedTable.id] && (
              <div className="tb-block">
                <label className="tb-label">KITCHEN ORDER STATUS</label>
                <div className={`tb-kitchen-status-row is-${kitchenOrderStatuses[selectedTable.id].toLowerCase()}`}>
                  🍳 {translateDbValue(kitchenOrderStatuses[selectedTable.id]) || kitchenOrderStatuses[selectedTable.id]}
                </div>
              </div>
            )}

            <div className="tb-block tb-block-lg">
              <label className="tb-label">{t('tbAssignCaptainUpper')}</label>
              <select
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

            <label className="tb-label">{t('tbActionsUpper')}</label>
            <div className="tb-action-col">
              <button
                onClick={async () => {
                  await markTableOrdersCleared(selectedTable.id, selectedTable.name);
                  handleUpdateTableStatusAndCaptain(selectedTable.areaId, selectedTable.id, 'Available', selectedTable.captain, false);
                }}
                className="tb-action-clear"
              >
                🟢 {t('tbClearTableBtn')}
              </button>
              <button
                onClick={() => handleUpdateTableStatusAndCaptain(selectedTable.areaId, selectedTable.id, 'Occupied', selectedTable.captain, true)}
                className="tb-action-open"
              >
                🚀 {t('tbOpenPosTerminalBtn')}
              </button>
            </div>

            <div className="tb-modal-foot">
              <button onClick={() => handleDeleteTable(selectedTable.areaId, selectedTable.id)} className="tb-delete-btn">{t('tbDeleteTableBtn')}</button>
              <button onClick={() => setSelectedTable(null)} className="tb-close-btn">{t('closeBtn')}</button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="tb-overlay" onClick={() => setShowAddModal(false)}>
          <form onSubmit={handleAddTable} className="tb-modal" onClick={e => e.stopPropagation()}>
            <h3 className="tb-modal-title tb-mb">{t('tbAddNewTableTitle')}</h3>
            <label className="tb-label">{t('tbTableNameUpper')}:</label>
            <input className="tb-input" placeholder={t('tbTableNamePlaceholder')} value={newTableForm.tableName} onChange={e => setNewTableForm({ ...newTableForm, tableName: e.target.value })} required />
            <label className="tb-label">{t('tbSectionAreaUpper')}:</label>
            <input className="tb-input" placeholder={t('tbSectionAreaPlaceholder')} value={newTableForm.areaName} onChange={e => setNewTableForm({ ...newTableForm, areaName: e.target.value })} required />
            <label className="tb-label">{t('tbSeatsPaxUpper')}:</label>
            <input type="number" className="tb-input" value={newTableForm.pax} onChange={e => setNewTableForm({ ...newTableForm, pax: e.target.value })} required />
            <button type="submit" className="tb-add-btn tb-add-btn-full">{t('tbCreateTableBtn')}</button>
          </form>
        </div>
      )}

      {showCaptainManageModal && (
        <div className="tb-overlay" onClick={() => setShowCaptainManageModal(false)}>
          <div className="tb-modal tb-modal-md" onClick={e => e.stopPropagation()}>
            <div className="tb-modal-head">
              <h3 className="tb-modal-title">🧑‍✈️ {t('tbManageCaptainsTitle')}</h3>
              <button onClick={() => setShowCaptainManageModal(false)} className="tb-close-x">✕</button>
            </div>

            <div className="tb-cap-list">
              {captainsList.length === 0 ? (
                <div className="tb-cap-empty">{t('tbNoCaptainsYet')}</div>
              ) : (
                captainsList.map(c => {
                  const cId = c.id || c._id;
                  return (
                    <div key={cId || c.name} className="tb-cap-row">
                      <div>
                        <div className="tb-cap-name">{c.name}</div>
                        <div className="tb-cap-phone">📞 {c.phone || t('tbNoPhoneLabel')}</div>
                      </div>
                      <div className="tb-cap-btns">
                        <button
                          onClick={() => {
                            setEditingCaptain(c);
                            setNewCaptainForm({ name: c.name || '', phone: c.phone || '' });
                          }}
                          className="tb-edit-btn"
                        >
                          {t('tbEditBtn')}
                        </button>
                        <button
                          onClick={() => handleDeleteCaptain(cId)}
                          className="tb-del-btn"
                        >
                          {t('tbDeleteBtn')}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleAddCaptain} className="tb-cap-form">
              <h4 className="tb-cap-form-title">
                {editingCaptain ? `✏️ ${t('tbEditCaptainPrefix')}: ${editingCaptain.name}` : `+ ${t('tbAddNewCaptainTitle')}`}
              </h4>
              <label className="tb-label">{t('tbCaptainNameUpper')}:</label>
              <input className="tb-input" placeholder={t('tbCaptainNamePlaceholder')} value={newCaptainForm.name} onChange={e => setNewCaptainForm({ ...newCaptainForm, name: e.target.value })} required />

              <label className="tb-label">{t('tbPhoneUpper')}:</label>
              <input className="tb-input" placeholder={t('posTenDigitMobile')} value={newCaptainForm.phone} onChange={e => setNewCaptainForm({ ...newCaptainForm, phone: e.target.value })} />

              <div className="tb-btn-row">
                <button type="submit" className="tb-captain-btn tb-captain-save">
                  {editingCaptain ? t('tbUpdateCaptainBtn') : t('tbSaveCaptainBtn')}
                </button>
                {editingCaptain && (
                  <button
                    type="button"
                    onClick={() => { setEditingCaptain(null); setNewCaptainForm({ name: '', phone: '' }); }}
                    className="tb-light-btn"
                  >
                    {t('cancelBtn')}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {showReceiptModal && completedOrderReceipt && (
        <div className="tb-overlay" onClick={() => setShowReceiptModal(false)}>
          <div className="tb-modal tb-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="tb-modal-head">
              <h3 className="tb-modal-title">🧾 {t('tbOrderReceiptKotTitle')}</h3>
              <button onClick={() => setShowReceiptModal(false)} className="tb-close-x">✕</button>
            </div>

            <div className="tb-receipt">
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
            </div>

            <div className="tb-btn-row">
              <button
                onClick={handlePrintReceipt}
                className="tb-print-btn"
              >
                🖨️ {t('tbPrintDownloadReceiptBtn')}
              </button>
              <button
                onClick={() => setShowReceiptModal(false)}
                className="tb-done-btn"
              >
                {t('tbDoneBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.tb, .tb-pos {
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

  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 16px;
  color: var(--ink);
  box-sizing: border-box;
}
.tb *, .tb *::before, .tb *::after,
.tb-pos *, .tb-pos *::before, .tb-pos *::after { box-sizing: border-box; }

.tb {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  padding: clamp(16px, 3vw, 32px);
  padding-bottom: 80px;
  overflow-y: auto;
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(37, 99, 235, 0.08), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(5, 150, 105, 0.08), transparent 60%),
    var(--canvas);
}

.tb-green { color: var(--green); }
.tb-mb { margin-bottom: 16px !important; }
.tb-mb-0 { margin-bottom: 0 !important; }

.tb-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 26px;
  animation: tb-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.tb-title { margin: 0; font-size: clamp(26px, 3.4vw, 34px); font-weight: 800; letter-spacing: -0.03em; color: var(--ink); }
.tb-subtitle { margin: 6px 0 0 0; color: var(--ink-faint); font-size: 15px; font-weight: 600; }
.tb-header-btns { display: flex; gap: 12px; flex-wrap: wrap; }

.tb-add-btn,
.tb-captain-btn {
  font-family: inherit;
  color: #fff;
  border: none;
  padding: 14px 24px;
  border-radius: 14px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.tb-add-btn { background: linear-gradient(135deg, #10b981, #047857); box-shadow: 0 8px 20px rgba(5, 150, 105, 0.28); }
.tb-captain-btn { background: linear-gradient(135deg, #3b82f6, #1d4ed8); box-shadow: 0 8px 20px rgba(37, 99, 235, 0.28); }
.tb-add-btn:hover { transform: translateY(-3px); filter: brightness(1.06); box-shadow: 0 14px 28px rgba(5, 150, 105, 0.38); }
.tb-captain-btn:hover { transform: translateY(-3px); filter: brightness(1.06); box-shadow: 0 14px 28px rgba(37, 99, 235, 0.38); }
.tb-add-btn:active, .tb-captain-btn:active { transform: translateY(0) scale(0.97); }
.tb-add-btn-full { width: 100%; padding: 15px; margin-top: 10px; font-size: 16px; }
.tb-captain-save { flex: 1; padding: 14px; text-align: center; }

.tb-alert {
  padding: 14px 18px;
  border-radius: 14px;
  margin-bottom: 20px;
  font-size: 15px;
  font-weight: 800;
  border: 2px solid;
  animation: tb-slide 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.tb-alert.is-success { background: #f0fdf4; color: #166534; border-color: #4ade80; }
.tb-alert.is-error { background: #fef2f2; color: #991b1b; border-color: #f87171; }

.tb-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  padding: 60px 20px;
  color: var(--ink-faint);
  font-weight: 700;
  font-size: 16px;
}
.tb-spinner {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 3px solid var(--line);
  border-top-color: var(--blue);
  animation: tb-spin 0.8s linear infinite;
}
.tb-empty {
  text-align: center;
  padding: 56px 24px;
  color: var(--ink-faint);
  font-weight: 700;
  font-size: 16px;
  background: #fff;
  border-radius: 20px;
  border: 2px dashed #cbd5e1;
}

.tb-area { margin-bottom: 32px; animation: tb-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
.tb-area-head { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
.tb-area-chip {
  font-size: 13px;
  font-weight: 800;
  color: var(--green-dark);
  background: #ecfdf5;
  padding: 8px 16px;
  border-radius: 10px;
  border: 1.5px solid #10b981;
  letter-spacing: 0.03em;
}

.tb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr)); gap: 22px; }

.tb-table {
  --accent: #10b981;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 190px;
  background: var(--surface);
  border-radius: 22px;
  padding: 24px 24px 22px 30px;
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 26px -14px rgba(15, 23, 42, 0.14);
  transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
  animation: tb-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.tb-table.is-occupied { --accent: #ef4444; }
.tb-table::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 7px;
  background: var(--accent);
  transition: width 0.25s ease;
}
.tb-table:hover {
  transform: translateY(-6px);
  border-color: var(--green);
  box-shadow: 0 2px 4px rgba(15, 23, 42, 0.05), 0 24px 44px -16px rgba(5, 150, 105, 0.35);
}
.tb-table:hover::before { width: 11px; }

.tb-table-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; }
.tb-table-name { font-size: 28px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.tb-status {
  background: #d1fae5;
  color: #065f46;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  border: 1.5px solid #34d399;
}
.tb-table.is-occupied .tb-status { background: #fee2e2; color: #991b1b; border-color: #fca5a5; }

.tb-capacity { font-size: 15px; color: var(--ink-faint); font-weight: 700; margin-bottom: 12px; }
.tb-captain-pill {
  font-size: 14px;
  color: #94a3b8;
  font-weight: 800;
  background: #f8fafc;
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
}
.tb-captain-pill.is-assigned { color: var(--green); background: #ecfdf5; border-color: #a7f3d0; }

.tb-kitchen-status-row {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 800;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1.5px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
}
.tb-kitchen-status-row.is-new {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #1d4ed8;
}
.tb-kitchen-status-row.is-preparing {
  background: #fffbeb;
  border-color: #fcd34d;
  color: #b45309;
}
.tb-kitchen-status-row.is-completed {
  background: #ecfdf5;
  border-color: #6ee7b7;
  color: #047857;
}

.tb-table-cta {
  width: 100%;
  text-align: center;
  padding: 12px 0;
  background: #f1f5f9;
  color: var(--ink-soft);
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  margin-top: 18px;
  transition: background 0.2s ease, color 0.2s ease, letter-spacing 0.2s ease;
}
.tb-table:hover .tb-table-cta { background: var(--green); color: #fff; letter-spacing: 0.02em; }

.tb-overlay {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(15, 23, 42, 0.6);
  backdrop-filter: blur(8px);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  z-index: 1000;
  animation: tb-fade 0.25s ease both;
}
.tb-modal {
  width: min(480px, 100%);
  max-height: 92vh;
  overflow-y: auto;
  background: #fff;
  padding: clamp(20px, 3vw, 32px);
  border-radius: 26px;
  box-shadow: 0 30px 64px rgba(0, 0, 0, 0.3);
  border: 1px solid var(--line);
  text-align: left;
  animation: tb-pop 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.tb-modal-md { width: min(540px, 100%); }
.tb-modal-sm { width: min(440px, 100%); }

.tb-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}
.tb-modal-title { margin: 0; color: var(--ink); font-weight: 800; font-size: 21px; letter-spacing: -0.02em; line-height: 1.3; }

.tb-close-x {
  font-family: inherit;
  background: #f1f5f9;
  border: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 17px;
  font-weight: 800;
  color: var(--ink-faint);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease, transform 0.25s ease;
}
.tb-close-x:hover { background: #fee2e2; color: var(--red); transform: rotate(90deg); }

.tb-label { font-size: 12px; font-weight: 800; color: var(--ink-faint); display: block; margin-bottom: 7px; letter-spacing: 0.02em; }
.tb-block { margin-bottom: 16px; }
.tb-block-lg { margin-bottom: 22px; }

.tb-input {
  width: 100%;
  font-family: inherit;
  padding: 13px 16px;
  border-radius: 12px;
  border: 2px solid #d5dde8;
  margin-bottom: 16px;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  background: #f8fafc;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.tb-input-flush { margin-bottom: 0; }
.tb-block .tb-input { margin-bottom: 0; }
.tb-input::placeholder { color: #94a3b8; font-weight: 600; }
.tb-input:hover { border-color: #b6c3d4; }
.tb-input:focus { border-color: var(--green); background: #fff; box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.18); }

.tb-action-col { display: flex; flex-direction: column; gap: 12px; margin-bottom: 22px; }
.tb-action-clear,
.tb-action-open {
  font-family: inherit;
  padding: 15px;
  border-radius: 14px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.tb-action-clear { background: #d1fae5; color: #065f46; border: 2px solid #10b981; }
.tb-action-open { background: #eff6ff; color: #1d4ed8; border: 2px solid #38bdf8; }
.tb-action-clear:hover { transform: translateY(-2px); box-shadow: 0 10px 20px rgba(16, 185, 129, 0.25); filter: brightness(0.98); }
.tb-action-open:hover { transform: translateY(-2px); box-shadow: 0 10px 20px rgba(56, 189, 248, 0.3); filter: brightness(0.98); }

.tb-modal-foot { display: flex; justify-content: space-between; gap: 10px; border-top: 1.5px solid var(--line); padding-top: 16px; }
.tb-delete-btn,
.tb-close-btn {
  font-family: inherit;
  padding: 12px 20px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.tb-delete-btn { background: #fee2e2; color: #991b1b; border: 2px solid #fca5a5; }
.tb-delete-btn:hover { background: #ef4444; color: #fff; border-color: #ef4444; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(239, 68, 68, 0.3); }
.tb-close-btn { background: #f1f5f9; color: var(--ink-soft); border: 2px solid #cbd5e1; }
.tb-close-btn:hover { background: #e2e8f0; transform: translateY(-2px); }

.tb-btn-row { display: flex; gap: 12px; }
.tb-light-btn {
  font-family: inherit;
  padding: 13px 20px;
  background: #f1f5f9;
  color: var(--ink-soft);
  border: 2px solid #cbd5e1;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease;
}
.tb-light-btn:hover { background: #e2e8f0; transform: translateY(-2px); }

.tb-cap-list { max-height: 230px; overflow-y: auto; margin-bottom: 18px; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; }
.tb-cap-empty { text-align: center; color: #94a3b8; font-size: 14px; font-weight: 700; padding: 24px; background: #f8fafc; border-radius: 14px; border: 2px dashed #cbd5e1; }
.tb-cap-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: #f8fafc;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.tb-cap-row:hover { border-color: var(--green); background: #f0fdf4; transform: translateX(4px); box-shadow: 0 8px 18px rgba(5, 150, 105, 0.12); }
.tb-cap-name { font-size: 16px; font-weight: 800; color: var(--ink); }
.tb-cap-phone { font-size: 13px; color: var(--ink-faint); font-weight: 700; margin-top: 2px; }
.tb-cap-btns { display: flex; gap: 8px; }
.tb-edit-btn,
.tb-del-btn {
  font-family: inherit;
  padding: 8px 14px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease, color 0.2s ease;
}
.tb-edit-btn { background: #eff6ff; color: #1d4ed8; border: 1.5px solid #93c5fd; }
.tb-edit-btn:hover { background: #2563eb; color: #fff; border-color: #2563eb; transform: translateY(-2px); }
.tb-del-btn { background: #fee2e2; color: #991b1b; border: 1.5px solid #fca5a5; }
.tb-del-btn:hover { background: #ef4444; color: #fff; border-color: #ef4444; transform: translateY(-2px); }

.tb-cap-form { border-top: 2px solid var(--line); padding-top: 18px; }
.tb-cap-form-title { margin: 0 0 14px 0; font-size: 16px; font-weight: 800; color: var(--ink-soft); }

.tb-receipt {
  background: #f8fafc;
  padding: 18px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  text-align: left;
  font-size: 14px;
  line-height: 1.55;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  margin-bottom: 22px;
}
.tb-receipt-title { text-align: center; font-weight: 800; font-size: 16px; margin-bottom: 4px; }
.tb-receipt-time { text-align: center; color: var(--ink-faint); margin-bottom: 10px; }
.tb-receipt-line { border-top: 1px dashed #94a3b8; margin: 12px 0; }
.tb-receipt-bold { font-weight: 800; margin-bottom: 6px; }
.tb-receipt-row { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 3px; }
.tb-receipt-total { font-weight: 800; font-size: 16px; margin-top: 8px; }

.tb-print-btn {
  flex: 1;
  font-family: inherit;
  padding: 14px;
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(37, 99, 235, 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.tb-print-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 12px 24px rgba(37, 99, 235, 0.38); }
.tb-done-btn {
  font-family: inherit;
  padding: 14px 24px;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(5, 150, 105, 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.tb-done-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 12px 24px rgba(5, 150, 105, 0.38); }

/* ======================== POS TERMINAL ======================== */
.tb-pos {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  background: #fff;
  border-radius: 22px;
  border: 1px solid #cbd5e1;
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.1);
  overflow: hidden;
  animation: tb-fade 0.3s ease both;
}

.tb-pos-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 18px 26px;
  background: linear-gradient(135deg, #0f172a, #1e293b);
  color: #fff;
}
.tb-pos-header-left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.tb-pos-title { margin: 0; font-size: clamp(18px, 2.2vw, 22px); font-weight: 800; letter-spacing: -0.01em; }
.tb-pos-captain {
  background: var(--green);
  color: #fff;
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 800;
  box-shadow: 0 4px 12px rgba(5, 150, 105, 0.4);
}
.tb-kitchen-badge {
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  background: #334155;
  color: #fff;
}
.tb-kitchen-badge.is-new { background: #2563eb; color: #fff; }
.tb-kitchen-badge.is-preparing { background: #d97706; color: #fff; }
.tb-kitchen-badge.is-completed { background: #059669; color: #fff; }

.tb-exit-btn {
  font-family: inherit;
  background: rgba(255, 255, 255, 0.14);
  border: 2px solid rgba(255, 255, 255, 0.3);
  color: #fff;
  padding: 10px 18px;
  border-radius: 12px;
  cursor: pointer;
  font-weight: 800;
  font-size: 15px;
  transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.tb-exit-btn:hover { background: #ef4444; border-color: #ef4444; transform: translateY(-2px); }

.tb-pos-body { display: flex; flex: 1; min-height: 0; overflow: hidden; background: #f8fafc; }

.tb-menu-panel { flex: 1.4; min-width: 0; padding: 26px; overflow-y: auto; border-right: 2px solid var(--line); }
.tb-cart-panel { flex: 0 0 min(430px, 100%); background: #fff; display: flex; flex-direction: column; padding: 26px; overflow-y: auto; }

.tb-menu-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
}
.tb-menu-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: min(260px, 100%);
}
.tb-menu-search-input {
  width: 100%;
  font-family: inherit;
  padding: 10px 34px 10px 14px;
  border-radius: 12px;
  border: 2px solid #cbd5e1;
  background: #fff;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.tb-menu-search-input:focus {
  border-color: var(--green);
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.16);
}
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

.tb-panel-title { margin: 0 0 16px 0; font-size: 13px; font-weight: 800; color: var(--ink-faint); letter-spacing: 0.06em; }

.tb-cat-block { margin-bottom: 26px; }
.tb-cat {
  font-size: 14px;
  font-weight: 800;
  color: var(--green-dark);
  margin-bottom: 14px;
  background: #ecfdf5;
  padding: 8px 14px;
  border-radius: 10px;
  display: inline-block;
  border: 1.5px solid #10b981;
}

.tb-food-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr)); gap: 16px; }
.tb-food {
  background: #fff;
  padding: 18px;
  border-radius: 18px;
  border: 2px solid var(--line);
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.tb-food:hover { border-color: var(--green); background: #f0fdf9; transform: translateY(-4px); box-shadow: 0 16px 28px -10px rgba(5, 150, 105, 0.28); }
.tb-food-name { font-size: 16px; font-weight: 800; color: #1e293b; margin-bottom: 10px; }
.tb-food-in-cart { color: var(--green); font-size: 13px; }
.tb-food-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.tb-food-price { font-size: 18px; font-weight: 800; color: var(--green); }
.tb-food-tax { font-size: 11px; font-weight: 800; background: #f1f5f9; color: #475569; padding: 4px 8px; border-radius: 8px; }

.tb-after-tag {
  margin-left: 8px;
  background: #fef3c7;
  color: #b45309;
  border: 1px solid #fcd34d;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
}

.tb-cart-list { flex: 1; min-height: 120px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; padding-right: 2px; }
.tb-cart-empty {
  text-align: center;
  color: #94a3b8;
  font-size: 15px;
  padding: 44px 20px;
  background: #f8fafc;
  border-radius: 18px;
  border: 2px dashed #cbd5e1;
  font-weight: 700;
}
.tb-cart-item {
  padding: 14px 16px;
  background: #f8fafc;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.tb-cart-item:hover { border-color: #a7f3d0; background: #f0fdf9; box-shadow: 0 8px 18px rgba(5, 150, 105, 0.1); }
.tb-cart-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
.tb-cart-name { font-size: 16px; font-weight: 800; color: var(--ink); }
.tb-qty-wrap { display: flex; align-items: center; gap: 10px; }
.tb-qty-btn {
  width: 34px;
  height: 34px;
  font-family: inherit;
  font-size: 17px;
  background: #e2e8f0;
  border: 1.5px solid #cbd5e1;
  border-radius: 10px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease, color 0.2s ease, transform 0.15s ease;
}
.tb-qty-btn:hover { background: var(--green); color: #fff; border-color: var(--green); transform: scale(1.1); }
.tb-qty-num { font-size: 16px; font-weight: 800; width: 26px; text-align: center; }
.tb-cart-bottom { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--ink-faint); font-weight: 700; }
.tb-cart-tax { color: var(--green); font-weight: 800; }

.tb-totals { border-top: 2px solid var(--line); padding-top: 16px; margin-bottom: 18px; font-size: 15px; font-weight: 800; color: var(--ink-soft); }
.tb-totals-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
.tb-totals-row.is-faint { color: var(--ink-faint); margin-bottom: 12px; }
.tb-totals-grand {
  display: flex;
  justify-content: space-between;
  font-size: 22px;
  font-weight: 800;
  color: var(--ink);
  border-top: 2px dashed #cbd5e1;
  padding-top: 12px;
}

.tb-pay-col { display: flex; flex-direction: column; gap: 12px; }
.tb-kot-btn,
.tb-split-btn {
  font-family: inherit;
  color: #fff;
  border: none;
  border-radius: 14px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease, background 0.2s ease;
}
.tb-kot-btn { padding: 16px; font-size: 16px; background: linear-gradient(135deg, #10b981, #047857); box-shadow: 0 8px 20px rgba(5, 150, 105, 0.3); }
.tb-split-btn { padding: 15px; font-size: 15px; background: linear-gradient(135deg, #3b82f6, #1d4ed8); box-shadow: 0 8px 20px rgba(37, 99, 235, 0.28); }
.tb-kot-btn:hover:not(:disabled) { transform: translateY(-3px); filter: brightness(1.06); box-shadow: 0 14px 28px rgba(5, 150, 105, 0.4); }
.tb-split-btn:hover:not(:disabled) { transform: translateY(-3px); filter: brightness(1.06); box-shadow: 0 14px 28px rgba(37, 99, 235, 0.4); }
.tb-kot-btn:disabled { background: #cbd5e1; box-shadow: none; cursor: not-allowed; }
.tb-split-btn:disabled { background: #f1f5f9; color: #94a3b8; box-shadow: none; cursor: not-allowed; }

.tb-split-total { font-size: 15px; color: var(--ink-faint); font-weight: 700; margin: 0 0 16px 0; }
.tb-split-total strong { font-size: 20px; }
.tb-confirm-btn {
  flex: 1;
  font-family: inherit;
  padding: 14px;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(5, 150, 105, 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.tb-confirm-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 12px 24px rgba(5, 150, 105, 0.38); }

@keyframes tb-rise {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes tb-slide {
  from { opacity: 0; transform: translateY(-12px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes tb-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tb-pop {
  from { opacity: 0; transform: translateY(14px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes tb-spin { to { transform: rotate(360deg); } }

@media (max-width: 980px) {
  .tb-pos { height: auto; min-height: 100%; overflow-y: auto; }
  .tb-pos-body { flex-direction: column; overflow: visible; }
  .tb-menu-panel { border-right: none; border-bottom: 2px solid var(--line); overflow: visible; }
  .tb-cart-panel { flex: 1 1 auto; overflow: visible; }
}
@media (max-width: 640px) {
  .tb-header-btns { width: 100%; }
  .tb-header-btns .tb-add-btn, .tb-header-btns .tb-captain-btn { flex: 1; }
  .tb-pos-header { padding: 14px 16px; }
  .tb-menu-panel, .tb-cart-panel { padding: 18px; }
  .tb-btn-row { flex-direction: column; }
  .tb-cap-row { flex-wrap: wrap; }
}
`;