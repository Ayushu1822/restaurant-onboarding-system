import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

// Guaranteed 1-to-1 channel mapping so no order is ever missed or double-counted
function getOrderBucket(o) {
  const channel = String(o?.channel || '').trim().toUpperCase();
  const disp = String(o?.displayId || o?.display_id || '').trim().toUpperCase();

  if (
    channel === 'WEB' ||
    channel === 'ONLINE' ||
    channel === 'WHATSAPP' ||
    channel === 'ZOMATO' ||
    channel === 'SWIGGY' ||
    channel === 'OWNLY' ||
    disp.startsWith('WEB')
  ) {
    return 'WEB';
  }

  if (
    disp.includes('TABLE') ||
    o?.isTableOrder === true ||
    Boolean(o?.tableId || o?.tableName)
  ) {
    return 'TABLE';
  }

  return 'COUNTER';
}

// Guaranteed 1-to-1 status lifecycle mapping
function getOrderLifecycle(o) {
  const st = String(o?.status || 'New').trim().toLowerCase();
  if (st === 'rejected' || st === 'cancelled' || st === 'canceled') {
    return 'REJECTED';
  }
  if (
    st === 'completed' ||
    st === 'delivered' ||
    st === 'picked up' ||
    st === 'settled' ||
    st === 'paid' ||
    st === 'done' ||
    st === 'served'
  ) {
    return 'COMPLETED';
  }
  return 'ACTIVE';
}

// Normalized Payment Mode helper (matches Order.java -> paymentMethod)
function getPaymentMode(o) {
  const raw = String(o?.paymentMethod || o?.paymentMode || o?.payment_method || '')
    .trim()
    .toUpperCase();
  if (!raw) return 'UNKNOWN';
  if (raw.includes('UPI') || raw.includes('GPAY') || raw.includes('PHONEPE') || raw.includes('PAYTM') || raw.includes('QR')) {
    return 'UPI';
  }
  if (raw.includes('CASH') || raw === 'COD' || raw.includes('DELIVERY')) {
    return 'CASH';
  }
  if (raw.includes('CARD') || raw.includes('CREDIT') || raw.includes('DEBIT')) {
    return 'CARD';
  }
  if (raw.includes('ONLINE') || raw.includes('RAZORPAY') || raw.includes('STRIPE') || raw.includes('NET') || raw.includes('WALLET')) {
    return 'ONLINE';
  }
  return raw;
}

function formatPaymentMode(o) {
  const raw = String(o?.paymentMethod || o?.paymentMode || o?.payment_method || '').trim();
  if (!raw) return 'Not Set';
  const mode = getPaymentMode(o);
  if (mode === 'UPI') return 'UPI';
  if (mode === 'CASH') return 'Cash';
  if (mode === 'CARD') return 'Card';
  if (mode === 'ONLINE') return 'Online';
  return raw;
}

// Normalized Payment Status helper (matches Order.java -> paymentStatus)
function getPaymentStatus(o) {
  const raw = String(o?.paymentStatus || o?.payment_status || '')
    .trim()
    .toUpperCase();
  if (!raw) return 'PENDING';
  if (raw.includes('PAID') || raw.includes('SETTLED') || raw.includes('SUCCESS') || raw.includes('CAPTURED') || raw === 'COMPLETED') {
    return 'PAID';
  }
  if (raw.includes('REFUND')) {
    return 'REFUNDED';
  }
  if (raw.includes('FAIL') || raw.includes('DECLIN') || raw.includes('CANCEL')) {
    return 'FAILED';
  }
  return 'PENDING';
}

function formatPaymentStatus(o) {
  const st = getPaymentStatus(o);
  if (st === 'PAID') return 'Paid';
  if (st === 'REFUNDED') return 'Refunded';
  if (st === 'FAILED') return 'Failed';
  return 'Pending';
}

// Accurate multi-field timestamp parser (returns null if no valid timestamp exists)
function parseOrderTimestamp(order) {
  const raw =
    order?.timestamp ||
    order?.createdAt ||
    order?.created_at ||
    order?.orderDate ||
    order?.order_date ||
    order?.updatedAt;

  if (!raw) return null;

  if (typeof raw === 'number') {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }

  let ts = String(raw).trim();
  const m = ts.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)$/i
  );
  if (m) {
    let h = Number(m[4]) % 12;
    if (m[7].toLowerCase() === 'pm') h += 12;
    const parsed = new Date(
      Number(m[3]),
      Number(m[2]) - 1,
      Number(m[1]),
      h,
      Number(m[5]),
      Number(m[6] || 0)
    );
    if (!isNaN(parsed.getTime())) return parsed;
  }

  ts = ts.replace(/\.(\d{3})\d+/, '.$1');
  const d = new Date(ts);
  return isNaN(d.getTime()) ? null : d;
}

// Consistent IST timestamp formatter for display, print & export
function formatOrderTimestamp(order) {
  const d = parseOrderTimestamp(order);
  if (d) {
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }
  return order?.timestamp ? String(order.timestamp) : '—';
}

// Reusable multi-criteria sorter for Active & Past Orders
function sortOrdersList(list, sortBy) {
  const paymentStatusRank = { PENDING: 1, FAILED: 2, PAID: 3, REFUNDED: 4 };
  const arr = [...list];

  arr.sort((a, b) => {
    const ta = parseOrderTimestamp(a)?.getTime() || 0;
    const tb = parseOrderTimestamp(b)?.getTime() || 0;

    switch (sortBy) {
      case 'TIME_ASC':
        return ta - tb;
      case 'STATUS_ASC': {
        const sa = String(a?.status || '').toLowerCase();
        const sb = String(b?.status || '').toLowerCase();
        return sa.localeCompare(sb) || tb - ta;
      }
      case 'PAYMENT_MODE_ASC': {
        const ma = formatPaymentMode(a).toLowerCase();
        const mb = formatPaymentMode(b).toLowerCase();
        return ma.localeCompare(mb) || tb - ta;
      }
      case 'PAYMENT_STATUS_PENDING': {
        const ra = paymentStatusRank[getPaymentStatus(a)] || 99;
        const rb = paymentStatusRank[getPaymentStatus(b)] || 99;
        return ra - rb || tb - ta;
      }
      case 'PAYMENT_STATUS_PAID': {
        const ra = paymentStatusRank[getPaymentStatus(a)] || 99;
        const rb = paymentStatusRank[getPaymentStatus(b)] || 99;
        return rb - ra || tb - ta;
      }
      case 'AMOUNT_DESC':
        return (Number(b?.totalAmount) || 0) - (Number(a?.totalAmount) || 0);
      case 'AMOUNT_ASC':
        return (Number(a?.totalAmount) || 0) - (Number(b?.totalAmount) || 0);
      case 'TIME_DESC':
      default:
        return tb - ta;
    }
  });

  return arr;
}

// Build time-series buckets for the Area & Bar Graphs based on the selected date range
function buildRevenueSeries(filteredOrders, range) {
  const now = new Date();
  const buckets = [];

  if (range === 'today' || range === 'yesterday') {
    const labels = ['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'];
    for (let i = 0; i < 8; i++) {
      buckets.push({ key: i, label: labels[i], revenue: 0, count: 0 });
    }
    filteredOrders.forEach((o) => {
      const d = parseOrderTimestamp(o);
      if (!d) return;
      const idx = Math.min(7, Math.floor(d.getHours() / 3));
      buckets[idx].revenue += Number(o.totalAmount) || 0;
      buckets[idx].count += 1;
    });
    return buckets;
  }

  if (range === 'week') {
    const map = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const b = { key, label, revenue: 0, count: 0 };
      buckets.push(b);
      map[key] = b;
    }
    filteredOrders.forEach((o) => {
      const d = parseOrderTimestamp(o);
      if (!d) return;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (map[key]) {
        map[key].revenue += Number(o.totalAmount) || 0;
        map[key].count += 1;
      }
    });
    return buckets;
  }

  if (range === 'month') {
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      buckets.push({ key: day, label: `${day}`, revenue: 0, count: 0 });
    }
    filteredOrders.forEach((o) => {
      const d = parseOrderTimestamp(o);
      if (!d) return;
      const idx = d.getDate() - 1;
      if (buckets[idx]) {
        buckets[idx].revenue += Number(o.totalAmount) || 0;
        buckets[idx].count += 1;
      }
    });
    return buckets;
  }

  if (range === 'year') {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    months.forEach((m, i) => buckets.push({ key: i, label: m, revenue: 0, count: 0 }));
    filteredOrders.forEach((o) => {
      const d = parseOrderTimestamp(o);
      if (!d) return;
      const idx = d.getMonth();
      buckets[idx].revenue += Number(o.totalAmount) || 0;
      buckets[idx].count += 1;
    });
    return buckets;
  }

  // 'all' — group dynamically by day (if <= 31 days span) or by month
  const dated = filteredOrders
    .map((o) => ({ o, d: parseOrderTimestamp(o) }))
    .filter((x) => x.d !== null)
    .sort((a, b) => a.d - b.d);

  if (dated.length === 0) return [];

  const spanDays = (dated[dated.length - 1].d - dated[0].d) / (1000 * 60 * 60 * 24);
  const byMonth = spanDays > 31;
  const map = new Map();

  dated.forEach(({ o, d }) => {
    const key = byMonth
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = byMonth
      ? d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
      : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    if (!map.has(key)) {
      map.set(key, { key, label, revenue: 0, count: 0 });
    }
    const entry = map.get(key);
    entry.revenue += Number(o.totalAmount) || 0;
    entry.count += 1;
  });

  return Array.from(map.values());
}

export default function ReportsModule({ orders: parentOrders }) {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const [orders, setOrders] = useState(parentOrders || []);
  const [closedComplaints, setClosedComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  // Receipt Configuration state synced with Settings Module
  const [receiptConfig, setReceiptConfig] = useState({
    restaurantName: 'LINGA FOODS',
    headerText: 'Linga Foods - Wonghikal',
    address: 'LINGA FOODS, No. 1540, Vellore Main Road, Wonghikal, Tiruvannamalai, Tamil Nadu 606604',
    phone: '91234400635',
    gstin: '37AAFP4128L1ZI',
    fssai: 'FSSAI: 22426260001195',
    footerNote: 'Thank You For Visiting Us!\nHave a wonderful dining experience with us.',
    paperSize: '80mm',
    density: 'Compact',
    toggles: {
      restaurantName: true,
      address: true,
      phone: true,
      gstin: true,
      fssai: true,
      invoiceNo: true,
      dateAndTime: true,
      itemNameQtyAmt: true,
      totalTax: true
    }
  });

  // Section 1: Active Orders Filters & Sort
  const [orderChannelFilter, setOrderChannelFilter] = useState('ALL');
  const [activeDateRange, setActiveDateRange] = useState('all');
  const [activeStatusFilter, setActiveStatusFilter] = useState('ALL');
  const [activePaymentModeFilter, setActivePaymentModeFilter] = useState('ALL');
  const [activePaymentStatusFilter, setActivePaymentStatusFilter] = useState('ALL');
  const [activeSortBy, setActiveSortBy] = useState('TIME_DESC');

  // Section 2: Past Orders Filters & Sort
  const [historyDateRange, setHistoryDateRange] = useState('all');
  const [historyChannelFilter, setHistoryChannelFilter] = useState('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [historyPaymentModeFilter, setHistoryPaymentModeFilter] = useState('ALL');
  const [historyPaymentStatusFilter, setHistoryPaymentStatusFilter] = useState('ALL');
  const [historySortBy, setHistorySortBy] = useState('TIME_DESC');

  // Section 4: Analytics Filters
  const [analyticsDateRange, setAnalyticsDateRange] = useState('today');
  const [analyticsCategoryFilter, setAnalyticsCategoryFilter] = useState('ALL');
  const [analyticsStatusFilter, setAnalyticsStatusFilter] = useState('ALL');
  const [analyticsPaymentModeFilter, setAnalyticsPaymentModeFilter] = useState('ALL');
  const [analyticsPaymentStatusFilter, setAnalyticsPaymentStatusFilter] = useState('ALL');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerHistory, setSelectedCustomerHistory] = useState(null);
  const [activeAreaIndex, setActiveAreaIndex] = useState(null);
  const [activeBarIndex, setActiveBarIndex] = useState(null);
  const [activeTopItemIndex, setActiveTopItemIndex] = useState(null);

  // Refs for keyboard navigation & modal focus management
  const activeSectionRef = useRef(null);
  const historySectionRef = useRef(null);
  const complaintsSectionRef = useRef(null);
  const analyticsSectionRef = useRef(null);
  const modalRef = useRef(null);
  const lastFocusedRef = useRef(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  // Global keyboard shortcuts: Escape closes modal, Alt+1..4 jumps between sections
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && selectedCustomerHistory) {
        e.preventDefault();
        closeCustomerModal();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const targetMap = {
          '1': activeSectionRef,
          '2': historySectionRef,
          '3': complaintsSectionRef,
          '4': analyticsSectionRef
        };
        const ref = targetMap[e.key];
        if (ref?.current) {
          e.preventDefault();
          ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
          ref.current.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCustomerHistory]);

  // Trap focus inside Customer History Modal when open
  useEffect(() => {
    if (!selectedCustomerHistory || !modalRef.current) return;

    const focusable = modalRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstEl = focusable[0];
    const lastEl = focusable[focusable.length - 1];
    if (firstEl) firstEl.focus();

    const trapFocus = (e) => {
      if (e.key !== 'Tab') return;
      if (focusable.length === 0) return;

      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };

    const node = modalRef.current;
    node.addEventListener('keydown', trapFocus);
    return () => node.removeEventListener('keydown', trapFocus);
  }, [selectedCustomerHistory]);

  const openCustomerModal = (customerKey, displayLabel) => {
    lastFocusedRef.current = document.activeElement;
    setSelectedCustomerHistory({ key: customerKey, label: displayLabel });
  };

  const closeCustomerModal = () => {
    setSelectedCustomerHistory(null);
    if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
      setTimeout(() => lastFocusedRef.current?.focus(), 0);
    }
  };

  const fetchData = () => {
    const loggedInEmail = localStorage.getItem('userEmail') || 'novio@gmail.com';

    fetch(`${API_BASE_URL}/api/v1/restaurants/email/${loggedInEmail}`)
      .then((res) => res.json())
      .then((data) => {
        if (data && data.receiptConfig) {
          const parsedCfg =
            typeof data.receiptConfig === 'string'
              ? JSON.parse(data.receiptConfig)
              : data.receiptConfig;
          setReceiptConfig((prev) => ({ ...prev, ...parsedCfg }));
        }
      })
      .catch((err) => console.log('Profile fetch error:', err));

    fetch(`${API_BASE_URL}/api/v1/orders?email=${loggedInEmail}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setOrders(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching reports orders:', err);
        setLoading(false);
      });

    fetch(`${API_BASE_URL}/api/v1/complaints?email=${loggedInEmail}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setClosedComplaints(
            data.filter((c) => c.status && c.status.toLowerCase() === 'closed')
          );
        }
      })
      .catch((err) => console.error('Error fetching complaints for reports:', err));
  };

  const checkDateMatch = (orderDate, range) => {
    if (range === 'all') return true;
    if (!orderDate) return false;

    const now = new Date();
    if (range === 'today') {
      return orderDate.toDateString() === now.toDateString();
    } else if (range === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      return orderDate.toDateString() === yesterday.toDateString();
    } else if (range === 'week') {
      const oneWeekAgo = new Date(now);
      oneWeekAgo.setDate(now.getDate() - 7);
      oneWeekAgo.setHours(0, 0, 0, 0);
      return orderDate >= oneWeekAgo && orderDate <= now;
    } else if (range === 'month') {
      return (
        orderDate.getMonth() === now.getMonth() &&
        orderDate.getFullYear() === now.getFullYear()
      );
    } else if (range === 'year') {
      return orderDate.getFullYear() === now.getFullYear();
    }
    return true;
  };

  // Accurate customer grouping key (uses phone when present, avoids lumping anonymous Walk-ins)
  const getCustomerHistoryKey = (o) => {
    const phone = String(o?.customerPhone || o?.phone || '').replace(/\D/g, '');
    if (phone.length >= 7) return `phone:${phone}`;
    const cleanName = String(o?.customerName || '').trim();
    const lower = cleanName.toLowerCase();
    if (!cleanName || lower === 'walk-in' || lower === 'walk-in guest' || lower === 'guest') {
      return `order:${o.displayId || o.orderId || 'single'}`;
    }
    return `name:${lower}`;
  };

  // Dynamic status options so any custom backend status is selectable
  const activeStatusOptions = Array.from(
    new Set([
      'New',
      'Accepted',
      'Preparing',
      'Ready',
      ...orders
        .filter((o) => getOrderLifecycle(o) === 'ACTIVE')
        .map((o) => String(o.status || 'New').trim())
    ])
  );

  const historyStatusOptions = Array.from(
    new Set([
      'Completed',
      'Delivered',
      'Picked Up',
      'Settled',
      'Served',
      ...orders
        .filter((o) => getOrderLifecycle(o) === 'COMPLETED')
        .map((o) => String(o.status || 'Completed').trim())
    ])
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    orderChannelFilter !== 'ALL' ||
    activeDateRange !== 'all' ||
    activeStatusFilter !== 'ALL' ||
    activePaymentModeFilter !== 'ALL' ||
    activePaymentStatusFilter !== 'ALL' ||
    activeSortBy !== 'TIME_DESC';

  const resetActiveFilters = () => {
    setSearchQuery('');
    setOrderChannelFilter('ALL');
    setActiveDateRange('all');
    setActiveStatusFilter('ALL');
    setActivePaymentModeFilter('ALL');
    setActivePaymentStatusFilter('ALL');
    setActiveSortBy('TIME_DESC');
  };

  const hasHistoryFilters =
    historyChannelFilter !== 'ALL' ||
    historyDateRange !== 'all' ||
    historyStatusFilter !== 'ALL' ||
    historyPaymentModeFilter !== 'ALL' ||
    historyPaymentStatusFilter !== 'ALL' ||
    historySortBy !== 'TIME_DESC';

  const resetHistoryFilters = () => {
    setHistoryChannelFilter('ALL');
    setHistoryDateRange('all');
    setHistoryStatusFilter('ALL');
    setHistoryPaymentModeFilter('ALL');
    setHistoryPaymentStatusFilter('ALL');
    setHistorySortBy('TIME_DESC');
  };

  // SECTION 1: Active Orders (excludes Completed & Rejected) + Filters + Sort
  const activeBreakdownOrders = sortOrdersList(
    orders.filter((o) => {
      if (getOrderLifecycle(o) !== 'ACTIVE') return false;

      const orderDate = parseOrderTimestamp(o);
      if (!checkDateMatch(orderDate, activeDateRange)) return false;

      const bucket = getOrderBucket(o);
      if (orderChannelFilter !== 'ALL' && bucket !== orderChannelFilter) return false;

      const st = String(o.status || 'New').trim().toLowerCase();
      if (activeStatusFilter !== 'ALL' && st !== activeStatusFilter.toLowerCase()) return false;

      if (
        activePaymentModeFilter !== 'ALL' &&
        getPaymentMode(o) !== activePaymentModeFilter
      ) {
        return false;
      }

      if (
        activePaymentStatusFilter !== 'ALL' &&
        getPaymentStatus(o) !== activePaymentStatusFilter
      ) {
        return false;
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const cName = (o.customerName || '').toLowerCase();
        const oId = (o.displayId || o.orderId || '').toLowerCase();
        const phone = String(o.customerPhone || o.phone || '').toLowerCase();
        const payMode = formatPaymentMode(o).toLowerCase();
        const payStatus = formatPaymentStatus(o).toLowerCase();
        if (
          !cName.includes(q) &&
          !oId.includes(q) &&
          !phone.includes(q) &&
          !payMode.includes(q) &&
          !payStatus.includes(q)
        ) {
          return false;
        }
      }

      return true;
    }),
    activeSortBy
  );

  // SECTION 2: Past Completed Orders + Filters + Sort
  const completedHistoryOrders = sortOrdersList(
    orders.filter((o) => {
      if (getOrderLifecycle(o) !== 'COMPLETED') return false;

      const orderDate = parseOrderTimestamp(o);
      if (!checkDateMatch(orderDate, historyDateRange)) return false;

      const bucket = getOrderBucket(o);
      if (historyChannelFilter !== 'ALL' && bucket !== historyChannelFilter) return false;

      const st = String(o.status || 'Completed').trim().toLowerCase();
      if (historyStatusFilter !== 'ALL' && st !== historyStatusFilter.toLowerCase()) return false;

      if (
        historyPaymentModeFilter !== 'ALL' &&
        getPaymentMode(o) !== historyPaymentModeFilter
      ) {
        return false;
      }

      if (
        historyPaymentStatusFilter !== 'ALL' &&
        getPaymentStatus(o) !== historyPaymentStatusFilter
      ) {
        return false;
      }

      return true;
    }),
    historySortBy
  );

  // SECTION 4: Revenue Distribution & Analytics (excludes Rejected)
  const analyticsOrders = orders.filter((o) => {
    const lifecycle = getOrderLifecycle(o);
    if (lifecycle === 'REJECTED') return false;
    if (analyticsStatusFilter === 'COMPLETED' && lifecycle !== 'COMPLETED') return false;
    if (analyticsStatusFilter === 'ACTIVE' && lifecycle !== 'ACTIVE') return false;

    const orderDate = parseOrderTimestamp(o);
    if (!checkDateMatch(orderDate, analyticsDateRange)) return false;

    const bucket = getOrderBucket(o);
    if (analyticsCategoryFilter !== 'ALL' && bucket !== analyticsCategoryFilter) return false;

    if (
      analyticsPaymentModeFilter !== 'ALL' &&
      getPaymentMode(o) !== analyticsPaymentModeFilter
    ) {
      return false;
    }

    if (
      analyticsPaymentStatusFilter !== 'ALL' &&
      getPaymentStatus(o) !== analyticsPaymentStatusFilter
    ) {
      return false;
    }

    return true;
  });

  const totalRevenue = analyticsOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);
  const totalOrdersCount = analyticsOrders.length;

  let tableRev = 0, counterRev = 0, webRev = 0;
  let tableCount = 0, counterCount = 0, webCount = 0;

  analyticsOrders.forEach((o) => {
    const rev = Number(o.totalAmount) || 0;
    const bucket = getOrderBucket(o);
    if (bucket === 'TABLE') {
      tableRev += rev;
      tableCount += 1;
    } else if (bucket === 'WEB') {
      webRev += rev;
      webCount += 1;
    } else {
      counterRev += rev;
      counterCount += 1;
    }
  });

  const tablePct = totalRevenue > 0 ? (tableRev / totalRevenue) * 100 : 0;
  const counterPct = totalRevenue > 0 ? (counterRev / totalRevenue) * 100 : 0;
  const webPct = totalRevenue > 0 ? (webRev / totalRevenue) * 100 : 0;

  const p1 = tablePct;
  const p2 = tablePct + counterPct;
  const dynamicPieBackground =
    totalRevenue > 0
      ? `conic-gradient(#059669 0% ${p1}%, #2563eb ${p1}% ${p2}%, #d97706 ${p2}% 100%)`
      : '#e2e8f0';

  // Time-series data shared by Area Graph (Revenue) & Bar Graph (Order Volume)
  const timeSeries = buildRevenueSeries(analyticsOrders, analyticsDateRange);
  const maxAreaRev = Math.max(...timeSeries.map((pt) => pt.revenue), 1);
  const maxBarCount = Math.max(...timeSeries.map((pt) => pt.count), 1);

  const svgW = 420;
  const svgH = 195;
  const pad = { top: 18, right: 16, bottom: 32, left: 48 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;

  const areaPoints = timeSeries.map((pt, i) => {
    const ratio = timeSeries.length > 1 ? i / (timeSeries.length - 1) : 0.5;
    const x = pad.left + ratio * plotW;
    const y = pad.top + plotH - (pt.revenue / maxAreaRev) * plotH;
    return { ...pt, x, y };
  });

  const linePath =
    areaPoints.length > 0
      ? areaPoints
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ')
      : '';

  const areaPath =
    areaPoints.length > 1
      ? `${linePath} L ${areaPoints[areaPoints.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${areaPoints[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const labelStep = timeSeries.length > 10 ? Math.ceil(timeSeries.length / 7) : 1;

  // Bar Chart Geometry (Order Volume per bucket)
  const barSlotW = timeSeries.length > 0 ? plotW / timeSeries.length : plotW;
  const barW = Math.min(28, Math.max(6, barSlotW * 0.62));
  const barPoints = timeSeries.map((pt, i) => {
    const cx = pad.left + (i + 0.5) * barSlotW;
    const x = cx - barW / 2;
    const h = (pt.count / maxBarCount) * plotH;
    const y = pad.top + plotH - h;
    return { ...pt, cx, x, y, w: barW, h };
  });

  // Top Selling Items Horizontal Bar Chart Aggregation
  const itemAggMap = new Map();
  analyticsOrders.forEach((o) => {
    const items = o.items || o.orderItems || [];
    items.forEach((it) => {
      const rawName = it.itemName || it.name || t('defaultFoodItem');
      const label =
        getLocalizedField(it, 'itemName') || getLocalizedField(it, 'name') || rawName;
      const key = String(rawName).trim().toLowerCase();
      const qty = Number(it.quantity || it.qty) || 1;
      const unit = Number(it.unitPrice || it.price) || 0;
      const rev = Number(it.totalPrice || it.subtotal) || unit * qty;

      if (!itemAggMap.has(key)) {
        itemAggMap.set(key, { key, name: label, qty: 0, revenue: 0 });
      }
      const entry = itemAggMap.get(key);
      entry.qty += qty;
      entry.revenue += rev;
    });
  });

  const topSellingItems = Array.from(itemAggMap.values())
    .sort((a, b) => (b.revenue !== a.revenue ? b.revenue - a.revenue : b.qty - a.qty))
    .slice(0, 5);
  const maxTopItemVal = Math.max(
    ...topSellingItems.map((it) => (it.revenue > 0 ? it.revenue : it.qty)),
    1
  );

  // Customer History Lookup Map (sorted newest first)
  const customerHistoryMap = {};
  sortOrdersList(orders, 'TIME_DESC').forEach((o) => {
    const key = getCustomerHistoryKey(o);
    if (!customerHistoryMap[key]) customerHistoryMap[key] = [];
    customerHistoryMap[key].push(o);
  });

  // Thermal Receipt Printer Utility
  const printSingleReceipt = (o) => {
    const dateStr = formatOrderTimestamp(o);
    const items = o.items || o.orderItems || [];
    const toggles = receiptConfig.toggles || {};

    let printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      alert(t('popupBlockedToast'));
      return;
    }

    const itemsHtml = items
      .map((it) => {
        const rawName = it.itemName || it.name || t('defaultFoodItem');
        const itemLabel =
          getLocalizedField(it, 'itemName') || getLocalizedField(it, 'name') || rawName;
        return `
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>${it.quantity || it.qty || 1}x ${itemLabel}</span>
          <span>₹${((Number(it.unitPrice || it.price) || 0) * (Number(it.quantity || it.qty) || 1)).toFixed(2)}</span>
        </div>
      `;
      })
      .join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>${t('receiptTitlePrefix')} - ${o.displayId || o.orderId || t('orderWord')}</title>
          <style>
            body { font-family: monospace; padding: 16px; color: #000; background: #fff; width: ${receiptConfig.paperSize === '58mm' ? '58mm' : '80mm'}; margin: 0 auto; font-size: ${receiptConfig.density === 'Compact' ? '10px' : '12px'}; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .line { border-top: 1px dashed #000; margin: 8px 0; }
            .flex { display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          ${toggles.restaurantName ? `<div class="center bold" style="font-size: 14px;">${receiptConfig.restaurantName}</div>` : ''}
          ${receiptConfig.headerText ? `<div class="center" style="font-size: 10px; color: #333;">${receiptConfig.headerText}</div>` : ''}
          ${toggles.address && receiptConfig.address ? `<div class="center" style="font-size: 10px; color: #333; margin: 3px 0;">${receiptConfig.address}</div>` : ''}
          ${toggles.phone && receiptConfig.phone ? `<div class="center" style="font-size: 10px; color: #333;">${t('receiptPhoneShort')}: ${receiptConfig.phone}</div>` : ''}
          ${toggles.gstin && receiptConfig.gstin ? `<div class="center" style="font-size: 10px; color: #333;">GSTIN: ${receiptConfig.gstin}</div>` : ''}
          ${receiptConfig.fssai ? `<div class="center" style="font-size: 10px; color: #333; margin-bottom: 6px;">${receiptConfig.fssai}</div>` : ''}
          <div class="line"></div>
          ${toggles.invoiceNo ? `<div><strong>${t('receiptOrderId')}:</strong> ${o.displayId || o.orderId || 'N/A'}</div>` : ''}
          ${toggles.dateAndTime ? `<div><strong>${t('receiptDate')}:</strong> ${dateStr}</div>` : ''}
          <div><strong>${t('receiptCustomer')}:</strong> ${o.customerName || t('kdsWalkIn')}</div>
          <div><strong>${t('rpChannelCol')}:</strong> ${translateDbValue(o.channel || 'COUNTER')}</div>
          <div><strong>${t('rpStatusCol')}:</strong> ${translateDbValue(o.status || 'Completed')}</div>
          <div><strong>Payment:</strong> ${formatPaymentMode(o)} (${formatPaymentStatus(o)})</div>
          <div class="line"></div>
          <div class="bold" style="margin-bottom: 6px;">${t('receiptItemsHeading')}:</div>
          ${itemsHtml}
          <div class="line"></div>
          <div class="flex"><span>${t('subtotal')}:</span><span>₹${(Number(o.subtotal || o.totalAmount) || 0).toFixed(2)}</span></div>
          ${toggles.totalTax ? `<div class="flex"><span>${t('posTaxLabel')}:</span><span>₹${(Number(o.totalTax) || 0).toFixed(2)}</span></div>` : ''}
          <div class="flex bold" style="font-size: 13px; margin-top: 6px;"><span>${t('total')}:</span><span>₹${o.totalAmount || 0}</span></div>
          <div class="line"></div>
          <div class="center" style="font-size: 10px; white-space: pre-line; margin-top: 6px;">${receiptConfig.footerNote}</div>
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

  // Excel (.xls) Export Utility for Orders
  const exportToExcelXLS = (dataList, filename) => {
    if (!dataList || dataList.length === 0) {
      alert(t('rpNoExportDataAlert'));
      return;
    }

    const rowsHtml = dataList
      .map((o) => {
        const tsDisplay = formatOrderTimestamp(o);
        return `
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 8px; mso-number-format:'\\@';">${o.displayId || o.orderId || ''}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${tsDisplay}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${o.customerName || t('kdsWalkIn')}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${translateDbValue(o.channel || 'COUNTER')}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${translateDbValue(o.status || '')}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${formatPaymentMode(o)}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${formatPaymentStatus(o)}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px; mso-number-format:'Currency';">₹${o.totalAmount || 0}</td>
      </tr>
    `;
      })
      .join('');

    downloadExcelHtml(
      rowsHtml,
      `
        <th>${t('receiptOrderId')}</th>
        <th>${t('rpTimestampCol')}</th>
        <th>${t('rpCustomerNameCol')}</th>
        <th>${t('rpChannelCol')}</th>
        <th>${t('rpStatusCol')}</th>
        <th>Payment Mode</th>
        <th>Payment Status</th>
        <th>${t('rpTotalAmountCol')}</th>
      `,
      filename
    );
  };

  // Dedicated Excel (.xls) Export Utility for Closed Complaints
  const exportComplaintsToExcelXLS = (dataList, filename) => {
    if (!dataList || dataList.length === 0) {
      alert(t('rpNoExportDataAlert'));
      return;
    }

    const rowsHtml = dataList
      .map(
        (c) => `
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 8px; mso-number-format:'\\@';">${c.complaintId || ''}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px; mso-number-format:'\\@';">${c.orderId || ''}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${c.customerName || t('rpGuestWord')}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${c.complaintType || ''}</td>
        <td style="border: 1px solid #cbd5e1; padding: 8px;">${t('rpClosedLabel')}</td>
      </tr>
    `
      )
      .join('');

    downloadExcelHtml(
      rowsHtml,
      `
        <th>${t('rpComplaintIdCol')}</th>
        <th>${t('receiptOrderId')}</th>
        <th>${t('receiptCustomer')}</th>
        <th>${t('rpTypeCol')}</th>
        <th>${t('rpStatusCol')}</th>
      `,
      filename
    );
  };

  const downloadExcelHtml = (rowsHtml, headerColsHtml, filename) => {
    const htmlTemplate = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8" />
          <style>
            table { border-collapse: collapse; width: 100%; font-family: Calibri, sans-serif; font-size: 11pt; }
            th { background-color: #059669; color: #ffffff; font-weight: bold; border: 1px solid #047857; padding: 10px; text-align: left; }
            td { vertical-align: middle; }
          </style>
        </head>
        <body>
          <h2>${receiptConfig.restaurantName} - ${t('rpReportExportSuffix')}</h2>
          <p>${t('rpGeneratedOnLabel')}: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
          <table>
            <thead><tr>${headerColsHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `;

    const blob = new Blob([htmlTemplate], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Simple Print for Active Orders
  const printSimpleActiveOrders = () => {
    let printWin = window.open('', '_blank', 'width=900,height=650');
    if (!printWin) return;

    const rowsHtml = activeBreakdownOrders
      .map(
        (o) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${o.displayId || o.orderId}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${formatOrderTimestamp(o)}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${o.customerName || t('kdsWalkIn')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${translateDbValue(o.channel || 'COUNTER')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${translateDbValue(o.status || 'New')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${formatPaymentMode(o)} (${formatPaymentStatus(o)})</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; font-weight: bold;">₹${o.totalAmount || 0}</td>
      </tr>
    `
      )
      .join('');

    printWin.document.write(`
      <html>
        <head><title>${t('rpActiveOrdersPrintTitle')}</title></head>
        <body style="font-family: 'Inter', sans-serif; padding: 30px; color: #1e293b;">
          <h2 style="margin-bottom: 5px;">${receiptConfig.restaurantName} - ${t('rpActiveOrdersPrintTitle')}</h2>
          <p style="color: #64748b; font-size: 13px; margin-bottom: 20px;">${t('rpGeneratedOnLabel')}: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (IST)</p>
          <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
            <thead>
              <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                <th style="padding: 10px;">${t('receiptOrderId')}</th>
                <th style="padding: 10px;">${t('rpTimestampCol')}</th>
                <th style="padding: 10px;">${t('receiptCustomer')}</th>
                <th style="padding: 10px;">${t('rpChannelCol')}</th>
                <th style="padding: 10px;">${t('rpStatusCol')}</th>
                <th style="padding: 10px;">Payment</th>
                <th style="padding: 10px;">${t('total')}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const printBulkHistory = () => {
    let printWin = window.open('', '_blank', 'width=900,height=650');
    if (!printWin) return;

    const rowsHtml = completedHistoryOrders
      .map(
        (o) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${o.displayId || o.orderId}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${formatOrderTimestamp(o)}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${o.customerName || t('kdsWalkIn')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${translateDbValue(o.channel || 'COUNTER')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${translateDbValue(o.status || 'Completed')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${formatPaymentMode(o)} (${formatPaymentStatus(o)})</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; font-weight: bold;">₹${o.totalAmount || 0}</td>
      </tr>
    `
      )
      .join('');

    printWin.document.write(`
      <html>
        <head><title>${t('rpCompletedHistoryPrintTitle')}</title></head>
        <body style="font-family: 'Inter', sans-serif; padding: 30px; color: #1e293b;">
          <h2 style="margin-bottom: 5px;">${receiptConfig.restaurantName} - ${t('rpCompletedHistoryPrintTitle')}</h2>
          <p style="color: #64748b; font-size: 13px; margin-bottom: 20px;">${t('rpGeneratedOnLabel')}: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (IST)</p>
          <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
            <thead>
              <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                <th style="padding: 10px;">${t('receiptOrderId')}</th>
                <th style="padding: 10px;">${t('rpTimestampCol')}</th>
                <th style="padding: 10px;">${t('receiptCustomer')}</th>
                <th style="padding: 10px;">${t('rpChannelCol')}</th>
                <th style="padding: 10px;">${t('rpStatusCol')}</th>
                <th style="padding: 10px;">Payment</th>
                <th style="padding: 10px;">${t('total')}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  // Complaints Print
  const printComplaintsReport = () => {
    let printWin = window.open('', '_blank', 'width=800,height=600');
    if (!printWin) return;
    const rowsHtml = closedComplaints
      .map(
        (c) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${c.complaintId}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${c.orderId}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${c.customerName || t('rpGuestWord')}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">${c.complaintType}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; color: #10b981; font-weight: bold;">${t('rpClosedLabel')}</td>
      </tr>
    `
      )
      .join('');

    printWin.document.write(`
      <html>
        <head><title>${t('rpResolvedComplaintsPrintTitle')}</title></head>
        <body style="font-family: 'Inter', sans-serif; padding: 30px; color: #1e293b;">
          <h2>${t('rpResolvedComplaintsPrintTitle')}</h2>
          <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 14px; margin-top: 15px;">
            <thead>
              <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                <th style="padding: 10px;">${t('rpComplaintIdCol')}</th>
                <th style="padding: 10px;">${t('receiptOrderId')}</th>
                <th style="padding: 10px;">${t('receiptCustomer')}</th>
                <th style="padding: 10px;">${t('rpTypeCol')}</th>
                <th style="padding: 10px;">${t('rpStatusCol')}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  // Revenue Report Print
  const printRevenueReport = () => {
    let printWin = window.open('', '_blank', 'width=800,height=600');
    if (!printWin) return;
    const statusLabel =
      analyticsStatusFilter === 'COMPLETED'
        ? 'Completed Orders'
        : analyticsStatusFilter === 'ACTIVE'
          ? 'Active Orders'
          : 'All Orders';

    printWin.document.write(`
      <html>
        <head><title>${t('rpRevenueAnalyticsPrintTitle')}</title></head>
        <body style="font-family: 'Inter', sans-serif; padding: 30px; color: #1e293b;">
          <h2>${t('rpRevenueAnalyticsPrintTitle')} (${statusLabel})</h2>
          <p><strong>${t('rpTotalRevenueMetric')}:</strong> ₹${totalRevenue.toFixed(2)}</p>
          <p><strong>${t('rpTotalOrdersMetric')}:</strong> ${totalOrdersCount}</p>
          <p><strong>${t('rpDineInTableRevLabel')}:</strong> ₹${tableRev.toFixed(2)} (${tableCount} orders · ${tablePct.toFixed(1)}%)</p>
          <p><strong>${t('rpCounterRevLabel')}:</strong> ₹${counterRev.toFixed(2)} (${counterCount} orders · ${counterPct.toFixed(1)}%)</p>
          <p><strong>Web Orders Revenue:</strong> ₹${webRev.toFixed(2)} (${webCount} orders · ${webPct.toFixed(1)}%)</p>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const renderPaymentStatusPill = (order) => {
    const st = getPaymentStatus(order);
    const cls =
      st === 'PAID'
        ? 'is-paid'
        : st === 'FAILED'
          ? 'is-failed'
          : st === 'REFUNDED'
            ? 'is-refunded'
            : 'is-pending';
    return <span className={`rp-pay-status ${cls}`}>{formatPaymentStatus(order)}</span>;
  };

  return (
    <div className="rp">
      <style>{css}</style>

      {/* Top Header */}
      <div className="rp-header">
        <div>
          <h2 className="rp-title">{t('rpHubTitle')}</h2>
          <p className="rp-subtitle">{t('rpHubSubtitle')}</p>
        </div>
        <div className="rp-kbd-hint" aria-label="Keyboard navigation shortcuts">
          <span>
            ⌨️ <kbd>Tab</kbd> Navigate
          </span>
          <span>
            <kbd>Enter</kbd> Select
          </span>
          <span>
            <kbd>Alt</kbd>+<kbd>1–4</kbd> Jump Section
          </span>
          <span>
            <kbd>Esc</kbd> Close Modal
          </span>
        </div>
      </div>

      <div className="printable-report-area rp-stack">
        {/* SECTION 1: ACTIVE ORDERS REPORT */}
        <section
          ref={activeSectionRef}
          tabIndex={-1}
          aria-labelledby="rp-sec-active"
          className="rp-section"
        >
          <div className="rp-section-head">
            <div>
              <h3 id="rp-sec-active" className="rp-section-title">
                📋 {t('rpActiveOrdersTitle')}
              </h3>
              <p className="rp-section-desc">{t('rpActiveOrdersDesc')}</p>
            </div>
            <div className="rp-tools">
              <button
                type="button"
                onClick={() => exportToExcelXLS(activeBreakdownOrders, 'Active_Orders')}
                className="rp-pill-btn rp-pill-green"
              >
                📊 {t('rpExportExcelBtn')}
              </button>
              <button
                type="button"
                onClick={printSimpleActiveOrders}
                className="rp-pill-btn"
              >
                🖨️ {t('rpSimplePrintBtn')}
              </button>
            </div>
          </div>

          <div className="rp-filters">
            <input
              type="text"
              aria-label={t('rpSearchCustomerOrderPlaceholder')}
              placeholder={`🔍 ${t('rpSearchCustomerOrderPlaceholder')}`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rp-search"
            />
            <select
              aria-label="Filter active orders by channel"
              value={orderChannelFilter}
              onChange={(e) => setOrderChannelFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">{t('rpAllChannelsOpt')}</option>
              <option value="TABLE">{t('rpTableOrdersOpt')}</option>
              <option value="COUNTER">{t('rpCounterPosOpt')}</option>
              <option value="WEB">Web Orders</option>
            </select>
            <select
              aria-label="Filter active orders by status"
              value={activeStatusFilter}
              onChange={(e) => setActiveStatusFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Statuses</option>
              {activeStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {translateDbValue(st)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter active orders by payment mode"
              value={activePaymentModeFilter}
              onChange={(e) => setActivePaymentModeFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Payment Modes</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="ONLINE">Online</option>
              <option value="UNKNOWN">Not Set</option>
            </select>
            <select
              aria-label="Filter active orders by payment status"
              value={activePaymentStatusFilter}
              onChange={(e) => setActivePaymentStatusFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Payment Status</option>
              <option value="PAID">Paid</option>
              <option value="PENDING">Pending / Unpaid</option>
              <option value="FAILED">Failed</option>
              <option value="REFUNDED">Refunded</option>
            </select>
            <select
              aria-label="Filter active orders by date"
              value={activeDateRange}
              onChange={(e) => setActiveDateRange(e.target.value)}
              className="rp-select"
            >
              <option value="all">{t('rpAllTimeDefaultOpt')}</option>
              <option value="today">{t('rpRangeToday')}</option>
              <option value="yesterday">{t('rpRangeYesterday')}</option>
              <option value="week">{t('rpRangeWeek')}</option>
              <option value="month">{t('rpRangeMonth')}</option>
              <option value="year">{t('rpRangeYear')}</option>
            </select>
            <select
              aria-label="Sort active orders"
              value={activeSortBy}
              onChange={(e) => setActiveSortBy(e.target.value)}
              className="rp-select rp-select-sort"
            >
              <option value="TIME_DESC">Sort: Newest First</option>
              <option value="TIME_ASC">Sort: Oldest First</option>
              <option value="STATUS_ASC">Sort: Order Status</option>
              <option value="PAYMENT_MODE_ASC">Sort: Payment Mode</option>
              <option value="PAYMENT_STATUS_PENDING">Sort: Payment (Pending First)</option>
              <option value="PAYMENT_STATUS_PAID">Sort: Payment (Paid First)</option>
              <option value="AMOUNT_DESC">Sort: Amount (High → Low)</option>
              <option value="AMOUNT_ASC">Sort: Amount (Low → High)</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetActiveFilters}
                className="rp-reset-btn"
              >
                ↺ Reset
              </button>
            )}
          </div>

          {loading ? (
            <div className="rp-empty">Loading orders...</div>
          ) : activeBreakdownOrders.length === 0 ? (
            <div className="rp-empty">{t('rpNoActiveOrdersFilter')}</div>
          ) : (
            <div className="rp-table-wrap">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th>{t('receiptOrderId')}</th>
                    <th>{t('rpTimestampCol')}</th>
                    <th>{t('receiptCustomer')}</th>
                    <th>{t('rpChannelTypeCol')}</th>
                    <th>{t('rpStatusCol')}</th>
                    <th>Payment</th>
                    <th>{t('rpTotalAmountCol')}</th>
                    <th>{t('rpActionsCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeBreakdownOrders.map((o, idx) => {
                    const custKey = getCustomerHistoryKey(o);
                    const custLabel = o.customerName || t('kdsWalkInGuest');
                    return (
                      <tr key={o.orderId || o.displayId || idx}>
                        <td>
                          <strong className="rp-strong">{o.displayId || o.orderId}</strong>
                        </td>
                        <td className="rp-ts">🕒 {formatOrderTimestamp(o)}</td>
                        <td>{o.customerName || t('kdsWalkIn')}</td>
                        <td>
                          <span className="rp-badge">
                            {translateDbValue(o.channel || 'COUNTER')}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`rp-status ${(o.status || 'New').toLowerCase() === 'ready' ? 'is-ready' : ''}`}
                          >
                            {translateDbValue(o.status || 'New')}
                          </span>
                        </td>
                        <td>
                          <div className="rp-pay-cell">
                            <span className="rp-pay-mode">{formatPaymentMode(o)}</span>
                            {renderPaymentStatusPill(o)}
                          </div>
                        </td>
                        <td className="rp-amount">₹{o.totalAmount || 0}</td>
                        <td>
                          <div className="rp-actions-cell">
                            <button
                              type="button"
                              onClick={() => printSingleReceipt(o)}
                              className="rp-receipt-btn"
                              title={t('rpPrintReceiptTitle')}
                            >
                              🖨️ {t('rpReceiptShortBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => openCustomerModal(custKey, custLabel)}
                              className="rp-history-btn"
                            >
                              🔍 {t('rpHistoryBtn')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* SECTION 2: PAST ORDERS HISTORY & RECEIPTS */}
        <section
          ref={historySectionRef}
          tabIndex={-1}
          aria-labelledby="rp-sec-history"
          className="rp-section"
        >
          <div className="rp-section-head">
            <div>
              <h3 id="rp-sec-history" className="rp-section-title">
                📦 {t('rpPastOrdersTitle')}
              </h3>
              <p className="rp-section-desc">{t('rpPastOrdersDesc')}</p>
            </div>
            <div className="rp-tools">
              <button
                type="button"
                onClick={() =>
                  exportToExcelXLS(completedHistoryOrders, 'Completed_Orders_History')
                }
                className="rp-pill-btn rp-pill-green"
              >
                📊 {t('rpExportExcelBtn')}
              </button>
              <button type="button" onClick={printBulkHistory} className="rp-pill-btn">
                🖨️ {t('rpPrintWholeLedgerBtn')}
              </button>
            </div>
          </div>

          <div className="rp-filters">
            <select
              aria-label="Filter past orders by channel"
              value={historyChannelFilter}
              onChange={(e) => setHistoryChannelFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">{t('rpAllChannelsOpt')}</option>
              <option value="TABLE">{t('rpTableOrdersOpt')}</option>
              <option value="COUNTER">{t('rpCounterPosOpt')}</option>
              <option value="WEB">Web Orders</option>
            </select>
            <select
              aria-label="Filter past orders by status"
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Statuses</option>
              {historyStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {translateDbValue(st)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter past orders by payment mode"
              value={historyPaymentModeFilter}
              onChange={(e) => setHistoryPaymentModeFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Payment Modes</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="ONLINE">Online</option>
              <option value="UNKNOWN">Not Set</option>
            </select>
            <select
              aria-label="Filter past orders by payment status"
              value={historyPaymentStatusFilter}
              onChange={(e) => setHistoryPaymentStatusFilter(e.target.value)}
              className="rp-select"
            >
              <option value="ALL">All Payment Status</option>
              <option value="PAID">Paid</option>
              <option value="PENDING">Pending / Unpaid</option>
              <option value="FAILED">Failed</option>
              <option value="REFUNDED">Refunded</option>
            </select>
            <select
              aria-label="Filter past orders by date"
              value={historyDateRange}
              onChange={(e) => setHistoryDateRange(e.target.value)}
              className="rp-select"
            >
              <option value="all">{t('rpAllTimeDefaultOpt')}</option>
              <option value="today">{t('rpRangeToday')}</option>
              <option value="yesterday">{t('rpRangeYesterday')}</option>
              <option value="week">{t('rpRangeWeek')}</option>
              <option value="month">{t('rpRangeMonth')}</option>
              <option value="year">{t('rpRangeYear')}</option>
            </select>
            <select
              aria-label="Sort past orders"
              value={historySortBy}
              onChange={(e) => setHistorySortBy(e.target.value)}
              className="rp-select rp-select-sort"
            >
              <option value="TIME_DESC">Sort: Newest First</option>
              <option value="TIME_ASC">Sort: Oldest First</option>
              <option value="STATUS_ASC">Sort: Order Status</option>
              <option value="PAYMENT_MODE_ASC">Sort: Payment Mode</option>
              <option value="PAYMENT_STATUS_PENDING">Sort: Payment (Pending First)</option>
              <option value="PAYMENT_STATUS_PAID">Sort: Payment (Paid First)</option>
              <option value="AMOUNT_DESC">Sort: Amount (High → Low)</option>
              <option value="AMOUNT_ASC">Sort: Amount (Low → High)</option>
            </select>
            {hasHistoryFilters && (
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="rp-reset-btn"
              >
                ↺ Reset
              </button>
            )}
          </div>

          {completedHistoryOrders.length === 0 ? (
            <div className="rp-empty">{t('rpNoPastCompletedOrders')}</div>
          ) : (
            <div className="rp-list rp-list-400">
              {completedHistoryOrders.map((o, idx) => (
                <div key={o.orderId || o.displayId || idx} className="rp-hist-row">
                  <div className="rp-row-left">
                    <span className="rp-hist-id">{o.displayId || o.orderId}</span>
                    <span className="rp-ts">🕒 {formatOrderTimestamp(o)}</span>
                    <span className="rp-badge">{translateDbValue(o.channel || 'COUNTER')}</span>
                    <span className="rp-hist-customer">
                      👤 {o.customerName || t('kdsWalkIn')}
                    </span>
                    <span className="rp-hist-status">
                      {t('kdsStatusLabel')} {translateDbValue(o.status)}
                    </span>
                    <span className="rp-pay-mode">{formatPaymentMode(o)}</span>
                    {renderPaymentStatusPill(o)}
                  </div>
                  <div className="rp-row-right">
                    <span className="rp-hist-amount">₹{o.totalAmount || 0}</span>
                    <button
                      type="button"
                      onClick={() => printSingleReceipt(o)}
                      className="rp-receipt-btn"
                    >
                      🖨️ {t('rpReceiptShortBtn')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 3: PAST COMPLAINTS ARCHIVE */}
        <section
          ref={complaintsSectionRef}
          tabIndex={-1}
          aria-labelledby="rp-sec-complaints"
          className="rp-section"
        >
          <div className="rp-section-head">
            <div>
              <h3 id="rp-sec-complaints" className="rp-section-title">
                ✅ {t('rpClosedComplaintsTitle')}
              </h3>
              <p className="rp-section-desc">{t('rpClosedComplaintsDesc')}</p>
            </div>
            <div className="rp-tools">
              <button
                type="button"
                onClick={() =>
                  exportComplaintsToExcelXLS(closedComplaints, 'Resolved_Complaints')
                }
                className="rp-pill-btn rp-pill-green"
              >
                📊 {t('rpExportExcelBtn')}
              </button>
              <button type="button" onClick={printComplaintsReport} className="rp-pill-btn">
                🖨️ {t('rpPrintComplaintsBtn')}
              </button>
            </div>
          </div>

          {closedComplaints.length === 0 ? (
            <div className="rp-empty">{t('rpNoClosedComplaints')}</div>
          ) : (
            <div className="rp-list rp-list-350">
              {closedComplaints.map((c, idx) => (
                <div key={c.complaintId || idx} className="rp-complaint-row">
                  <div className="rp-row-left">
                    <span className="rp-hist-id">{c.complaintId}</span>
                    <span className="rp-badge">{c.orderId}</span>
                    <span className="rp-hist-customer">
                      👤 {c.customerName || t('rpGuestWord')}
                    </span>
                    <span className="rp-complaint-type">{c.complaintType}</span>
                  </div>
                  <span className="rp-closed">● {t('rpClosedLabel')}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 4: REVENUE DISTRIBUTION & ANALYTICS */}
        <section
          ref={analyticsSectionRef}
          tabIndex={-1}
          aria-labelledby="rp-sec-analytics"
          className="rp-section"
        >
          <div className="rp-section-head">
            <div>
              <h3 id="rp-sec-analytics" className="rp-section-title">
                📊 {t('rpRevenueAnalyticsTitle')}
              </h3>
              <p className="rp-section-desc">{t('rpRevenueAnalyticsDesc')}</p>
            </div>
            <div className="rp-tools">
              <select
                aria-label="Filter analytics by status"
                value={analyticsStatusFilter}
                onChange={(e) => setAnalyticsStatusFilter(e.target.value)}
                className="rp-select"
              >
                <option value="ALL">All Orders</option>
                <option value="COMPLETED">Completed Orders</option>
                <option value="ACTIVE">Active Orders</option>
              </select>
              <select
                aria-label="Filter analytics by category"
                value={analyticsCategoryFilter}
                onChange={(e) => setAnalyticsCategoryFilter(e.target.value)}
                className="rp-select"
              >
                <option value="ALL">{t('rpAllCategoriesOpt')}</option>
                <option value="TABLE">{t('rpTableOrdersOpt')}</option>
                <option value="COUNTER">{t('rpCounterPosOpt')}</option>
                <option value="WEB">Web Orders</option>
              </select>
              <select
                aria-label="Filter analytics by payment mode"
                value={analyticsPaymentModeFilter}
                onChange={(e) => setAnalyticsPaymentModeFilter(e.target.value)}
                className="rp-select"
              >
                <option value="ALL">All Payment Modes</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="ONLINE">Online</option>
              </select>
              <select
                aria-label="Filter analytics by payment status"
                value={analyticsPaymentStatusFilter}
                onChange={(e) => setAnalyticsPaymentStatusFilter(e.target.value)}
                className="rp-select"
              >
                <option value="ALL">All Payment Status</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending / Unpaid</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>
              <select
                aria-label="Filter analytics by date range"
                value={analyticsDateRange}
                onChange={(e) => {
                  setAnalyticsDateRange(e.target.value);
                  setActiveAreaIndex(null);
                  setActiveBarIndex(null);
                  setActiveTopItemIndex(null);
                }}
                className="rp-select"
              >
                <option value="today">{t('rpRangeToday')}</option>
                <option value="yesterday">{t('rpRangeYesterday')}</option>
                <option value="week">{t('rpRangeWeek')}</option>
                <option value="month">{t('rpRangeMonth')}</option>
                <option value="year">{t('rpRangeYear')}</option>
                <option value="all">{t('rpRangeAllTime')}</option>
              </select>
              <button
                type="button"
                onClick={() => exportToExcelXLS(analyticsOrders, 'Revenue_Analytics')}
                className="rp-pill-btn rp-pill-green"
              >
                📊 {t('rpExportExcelBtn')}
              </button>
              <button type="button" onClick={printRevenueReport} className="rp-pill-btn">
                🖨️ {t('rpPrintAnalyticsBtn')}
              </button>
            </div>
          </div>

          <div className="rp-metrics">
            <div className="rp-metric">
              <div className="rp-metric-title">{t('rpTotalRevenueMetric')}</div>
              <div className="rp-metric-value">₹{totalRevenue.toFixed(2)}</div>
            </div>
            <div className="rp-metric">
              <div className="rp-metric-title">{t('rpTotalOrdersMetric')}</div>
              <div className="rp-metric-value is-blue">{totalOrdersCount}</div>
            </div>
            <div className="rp-metric">
              <div className="rp-metric-title">{t('rpAvgOrderValueMetric')}</div>
              <div className="rp-metric-value is-amber">
                ₹{totalOrdersCount > 0 ? (totalRevenue / totalOrdersCount).toFixed(2) : '0.00'}
              </div>
            </div>
          </div>

          {/* 2x2 Grid of 4 Distinct Analytics Graphs */}
          {analyticsOrders.length === 0 ? (
            <div className="rp-empty">{t('rpNoRevenueData')}</div>
          ) : (
            <div className="rp-charts-grid">
              {/* GRAPH 1: Pie Chart (Channel Split) */}
              <div className="rp-chart">
                <div className="rp-area-head" style={{ width: '100%' }}>
                  <h4 className="rp-area-title">🥧 Channel Split</h4>
                </div>
                <div className="rp-pie" style={{ background: dynamicPieBackground }}>
                  <div className="rp-pie-center">₹{totalRevenue.toFixed(0)}</div>
                </div>
                <div className="rp-legend">
                  <span className="rp-legend-item is-dine">
                    ■ {t('rpLegendDineIn')} ({tableCount} · {tablePct.toFixed(1)}%)
                  </span>
                  <span className="rp-legend-item is-counter">
                    ■ {t('rpLegendCounter')} ({counterCount} · {counterPct.toFixed(1)}%)
                  </span>
                  <span className="rp-legend-item is-online">
                    ■ Web Orders ({webCount} · {webPct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              {/* GRAPH 2: Revenue Trend Area Graph */}
              <div className="rp-area-card">
                <div className="rp-area-head">
                  <h4 className="rp-area-title">📈 Revenue Trend</h4>
                  {activeAreaIndex !== null && areaPoints[activeAreaIndex] && (
                    <div className="rp-area-pill" role="status" aria-live="polite">
                      <strong>{areaPoints[activeAreaIndex].label}:</strong> ₹
                      {areaPoints[activeAreaIndex].revenue.toFixed(0)} (
                      {areaPoints[activeAreaIndex].count})
                    </div>
                  )}
                </div>

                {areaPoints.length === 0 ? (
                  <div className="rp-empty" style={{ padding: '24px' }}>
                    No timestamp data available
                  </div>
                ) : (
                  <div className="rp-area-svg-wrap">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="rp-area-svg"
                      role="img"
                      aria-label="Revenue trend area graph"
                    >
                      <defs>
                        <linearGradient id="rpAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#059669" stopOpacity="0.38" />
                          <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                        const y = pad.top + plotH - frac * plotH;
                        const val = Math.round(maxAreaRev * frac);
                        return (
                          <g key={idx}>
                            <line
                              x1={pad.left}
                              x2={svgW - pad.right}
                              y1={y}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeDasharray="4 4"
                            />
                            <text
                              x={pad.left - 8}
                              y={y + 4}
                              textAnchor="end"
                              fontSize="10"
                              fontWeight="700"
                              fill="#64748b"
                            >
                              ₹{val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                            </text>
                          </g>
                        );
                      })}

                      {areaPath && <path d={areaPath} fill="url(#rpAreaGrad)" />}

                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2.5"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      )}

                      {areaPoints.map((pt, idx) => {
                        const isActive = activeAreaIndex === idx;
                        const showXLabel =
                          idx % labelStep === 0 || idx === areaPoints.length - 1;
                        return (
                          <g key={pt.key}>
                            {showXLabel && (
                              <text
                                x={pt.x}
                                y={svgH - 10}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="700"
                                fill="#475569"
                              >
                                {pt.label}
                              </text>
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isActive ? 6 : 4}
                              fill={isActive ? '#047857' : '#ffffff'}
                              stroke="#059669"
                              strokeWidth="2"
                              tabIndex={0}
                              role="button"
                              aria-label={`${pt.label}: ₹${pt.revenue.toFixed(2)}, ${pt.count} orders`}
                              className="rp-area-dot"
                              onMouseEnter={() => setActiveAreaIndex(idx)}
                              onMouseLeave={() => setActiveAreaIndex(null)}
                              onFocus={() => setActiveAreaIndex(idx)}
                              onBlur={() => setActiveAreaIndex(null)}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </div>

              {/* GRAPH 3: Order Volume Vertical Bar Graph */}
              <div className="rp-area-card">
                <div className="rp-area-head">
                  <h4 className="rp-area-title">📊 Order Volume</h4>
                  {activeBarIndex !== null && barPoints[activeBarIndex] && (
                    <div className="rp-area-pill is-blue-pill" role="status" aria-live="polite">
                      <strong>{barPoints[activeBarIndex].label}:</strong>{' '}
                      {barPoints[activeBarIndex].count} orders (₹
                      {barPoints[activeBarIndex].revenue.toFixed(0)})
                    </div>
                  )}
                </div>

                {barPoints.length === 0 ? (
                  <div className="rp-empty" style={{ padding: '24px' }}>
                    No timestamp data available
                  </div>
                ) : (
                  <div className="rp-area-svg-wrap">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="rp-area-svg"
                      role="img"
                      aria-label="Order volume bar graph"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                        const y = pad.top + plotH - frac * plotH;
                        const val = Math.round(maxBarCount * frac);
                        return (
                          <g key={idx}>
                            <line
                              x1={pad.left}
                              x2={svgW - pad.right}
                              y1={y}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeDasharray="4 4"
                            />
                            <text
                              x={pad.left - 8}
                              y={y + 4}
                              textAnchor="end"
                              fontSize="10"
                              fontWeight="700"
                              fill="#64748b"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {barPoints.map((pt, idx) => {
                        const isActive = activeBarIndex === idx;
                        const showXLabel =
                          idx % labelStep === 0 || idx === barPoints.length - 1;
                        return (
                          <g key={pt.key}>
                            {showXLabel && (
                              <text
                                x={pt.cx}
                                y={svgH - 10}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="700"
                                fill="#475569"
                              >
                                {pt.label}
                              </text>
                            )}
                            <rect
                              x={pt.x}
                              y={pt.y}
                              width={pt.w}
                              height={Math.max(pt.h, pt.count > 0 ? 3 : 0)}
                              rx="4"
                              fill={isActive ? '#1d4ed8' : '#3b82f6'}
                              tabIndex={0}
                              role="button"
                              aria-label={`${pt.label}: ${pt.count} orders, ₹${pt.revenue.toFixed(2)}`}
                              className="rp-bar-rect"
                              onMouseEnter={() => setActiveBarIndex(idx)}
                              onMouseLeave={() => setActiveBarIndex(null)}
                              onFocus={() => setActiveBarIndex(idx)}
                              onBlur={() => setActiveBarIndex(null)}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </div>

              {/* GRAPH 4: Top Selling Items Horizontal Bar Graph */}
              <div className="rp-area-card">
                <div className="rp-area-head">
                  <h4 className="rp-area-title">🏆 Top Selling Items</h4>
                  {activeTopItemIndex !== null && topSellingItems[activeTopItemIndex] && (
                    <div className="rp-area-pill is-amber-pill" role="status" aria-live="polite">
                      <strong>{topSellingItems[activeTopItemIndex].name}:</strong>{' '}
                      {topSellingItems[activeTopItemIndex].qty} sold (₹
                      {topSellingItems[activeTopItemIndex].revenue.toFixed(0)})
                    </div>
                  )}
                </div>

                {topSellingItems.length === 0 ? (
                  <div className="rp-empty" style={{ padding: '24px' }}>
                    No item breakdown available
                  </div>
                ) : (
                  <div className="rp-hbar-list">
                    {topSellingItems.map((it, idx) => {
                      const val = it.revenue > 0 ? it.revenue : it.qty;
                      const pct = Math.max(6, Math.round((val / maxTopItemVal) * 100));
                      const isActive = activeTopItemIndex === idx;
                      return (
                        <div
                          key={it.key}
                          tabIndex={0}
                          role="button"
                          aria-label={`${it.name}: ${it.qty} sold, ₹${it.revenue.toFixed(2)}`}
                          className={`rp-hbar-row ${isActive ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveTopItemIndex(idx)}
                          onMouseLeave={() => setActiveTopItemIndex(null)}
                          onFocus={() => setActiveTopItemIndex(idx)}
                          onBlur={() => setActiveTopItemIndex(null)}
                        >
                          <div className="rp-hbar-top">
                            <span className="rp-hbar-name">
                              {idx + 1}. {it.name}
                            </span>
                            <span className="rp-hbar-meta">
                              {it.qty}x · ₹{it.revenue.toFixed(0)}
                            </span>
                          </div>
                          <div className="rp-hbar-track">
                            <div
                              className="rp-hbar-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* CUSTOMER HISTORY MODAL */}
      {selectedCustomerHistory && (
        <div
          className="rp-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rp-customer-modal-title"
          onClick={closeCustomerModal}
        >
          <div
            ref={modalRef}
            className="rp-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rp-modal-head">
              <h3 id="rp-customer-modal-title" className="rp-modal-title">
                👤 {t('rpCustomerHistoryPrefix')}: {selectedCustomerHistory.label}
              </h3>
              <button
                type="button"
                aria-label="Close customer history modal"
                onClick={closeCustomerModal}
                className="rp-close-x"
              >
                ✕
              </button>
            </div>
            <div className="rp-modal-list rp-modal-list-300">
              {(customerHistoryMap[selectedCustomerHistory.key] || []).map(
                (pastOrder, pIdx) => (
                  <div key={pastOrder.orderId || pIdx} className="rp-modal-row">
                    <div>
                      <div className="rp-mr-id">
                        {pastOrder.displayId || pastOrder.orderId || t('orderWord')}
                      </div>
                      <div className="rp-mr-ts">🕒 {formatOrderTimestamp(pastOrder)}</div>
                      <div className="rp-mr-status">
                        {translateDbValue(pastOrder.status)} · {formatPaymentMode(pastOrder)} ({formatPaymentStatus(pastOrder)})
                      </div>
                    </div>
                    <div className="rp-mr-right">
                      <div className="rp-mr-amount is-small">
                        ₹{pastOrder.totalAmount}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
            <button
              type="button"
              onClick={closeCustomerModal}
              className="rp-modal-close"
            >
              {t('closeBtn')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Styles (frontend only) ---------- */
const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.rp {
  --ink: #0f172a;
  --ink-soft: #334155;
  --ink-faint: #64748b;
  --line: #e2e8f0;
  --surface: #ffffff;
  --canvas: #f3f5f9;
  --green: #059669;
  --green-dark: #047857;
  --blue: #2563eb;
  --amber: #d97706;

  display: flex;
  flex-direction: column;
  flex: 1;
  padding: clamp(16px, 3vw, 36px);
  padding-bottom: 100px;
  box-sizing: border-box;
  overflow-y: auto;
  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 16px;
  color: var(--ink);
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(37, 99, 235, 0.08), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(5, 150, 105, 0.07), transparent 60%),
    var(--canvas);
}
.rp *, .rp *::before, .rp *::after { box-sizing: border-box; }

/* Clear keyboard focus rings across every interactive element */
.rp button:focus-visible,
.rp select:focus-visible,
.rp input:focus-visible,
.rp section:focus-visible,
.rp .rp-area-dot:focus-visible,
.rp .rp-bar-rect:focus-visible,
.rp .rp-hbar-row:focus-visible {
  outline: 3px solid var(--blue);
  outline-offset: 2px;
}

.rp-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 20px;
  margin-bottom: 30px;
}
.rp-title {
  margin: 0;
  font-size: clamp(26px, 3.4vw, 34px);
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--ink);
}
.rp-subtitle { margin: 8px 0 0 0; color: var(--ink-faint); font-size: 15px; font-weight: 600; }

.rp-kbd-hint {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-faint);
  background: #ffffff;
  padding: 8px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
}
.rp-kbd-hint kbd {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  padding: 1px 6px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  color: var(--ink);
}

.rp-stack { display: flex; flex-direction: column; gap: 30px; }

.rp-section {
  background: var(--surface);
  padding: clamp(18px, 2.4vw, 32px);
  border-radius: 24px;
  border: 1px solid var(--line);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 14px 34px -16px rgba(15, 23, 42, 0.14);
  transition: box-shadow 0.25s ease, border-color 0.25s ease;
}
.rp-section:hover { border-color: #d3dcea; box-shadow: 0 2px 4px rgba(15, 23, 42, 0.05), 0 22px 44px -18px rgba(15, 23, 42, 0.2); }

.rp-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 22px;
}
.rp-section-title { margin: 0; font-size: clamp(19px, 2.2vw, 23px); font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.rp-section-desc { margin: 5px 0 0 0; font-size: 14px; color: var(--ink-faint); font-weight: 600; }
.rp-tools { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }

.rp-pill-btn {
  font-family: inherit;
  background: var(--ink);
  color: #fff;
  border: none;
  padding: 11px 18px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.18);
  transition: transform 0.2s ease, filter 0.2s ease;
}
.rp-pill-green { background: #059669; }
.rp-pill-btn:hover { transform: translateY(-2px); filter: brightness(1.1); }

.rp-receipt-btn {
  font-family: inherit;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  padding: 9px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(5, 150, 105, 0.25);
  transition: transform 0.2s ease, filter 0.2s ease;
}
.rp-receipt-btn:hover { transform: translateY(-2px); filter: brightness(1.07); }

.rp-history-btn {
  font-family: inherit;
  background: #ecfdf5;
  color: var(--green-dark);
  border: 1.5px solid #10b981;
  padding: 8px 14px;
  border-radius: 10px;
  font-weight: 800;
  cursor: pointer;
  font-size: 13px;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.rp-history-btn:hover { background: #10b981; color: #fff; transform: translateY(-2px); }

.rp-filters { display: flex; gap: 10px; margin-bottom: 22px; flex-wrap: wrap; align-items: center; }
.rp-search {
  flex: 1;
  min-width: 220px;
  font-family: inherit;
  padding: 12px 16px;
  border-radius: 12px;
  border: 2px solid #d5dde8;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
  background: #f8fafc;
}
.rp-search:focus { border-color: var(--blue); background: #fff; box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.15); }

.rp-select {
  font-family: inherit;
  padding: 11px 14px;
  border-radius: 12px;
  border: 2px solid #d5dde8;
  font-size: 13px;
  font-weight: 700;
  background: #f8fafc;
  cursor: pointer;
  color: var(--ink-soft);
}
.rp-select:hover { border-color: #b6c3d4; background: #fff; }
.rp-select-sort { border-color: #bfdbfe; background: #eff6ff; color: #1e3a8a; }

.rp-reset-btn {
  font-family: inherit;
  padding: 11px 14px;
  border-radius: 12px;
  border: 1.5px solid #fecaca;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}
.rp-reset-btn:hover { background: #dc2626; color: #fff; }

.rp-table-wrap { overflow-x: auto; border-radius: 16px; border: 1px solid var(--line); }
.rp-table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 880px; }
.rp-table thead tr { background: #f1f5f9; }
.rp-table th { padding: 15px 16px; font-weight: 800; font-size: 13px; color: #475569; text-align: left; border-bottom: 2px solid var(--line); white-space: nowrap; }
.rp-table td { padding: 15px 16px; color: var(--ink-soft); font-weight: 700; border-bottom: 1px solid #eef2f7; }
.rp-table tbody tr:hover { background: #eff6ff; }
.rp-actions-cell { display: flex; gap: 8px; align-items: center; }

.rp-strong { color: var(--ink); font-weight: 800; }
.rp-ts { font-size: 13px; font-weight: 700; color: var(--ink-faint); white-space: nowrap; }
.rp-amount { color: var(--green) !important; font-weight: 800 !important; font-size: 16px; white-space: nowrap; }

.rp-status { display: inline-block; padding: 5px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; color: #b45309; background: #fef3c7; white-space: nowrap; }
.rp-status.is-ready { color: var(--blue); background: #dbeafe; }

.rp-badge { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 5px 10px; border-radius: 8px; font-size: 12px; font-weight: 800; border: 1.5px solid #bae6fd; white-space: nowrap; }

.rp-pay-cell { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.rp-pay-mode {
  display: inline-block;
  background: #eef2ff;
  color: #3730a3;
  border: 1px solid #c7d2fe;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
}
.rp-pay-status {
  display: inline-block;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
}
.rp-pay-status.is-paid { background: #d1fae5; color: #065f46; }
.rp-pay-status.is-pending { background: #fef3c7; color: #92400e; }
.rp-pay-status.is-failed { background: #fee2e2; color: #991b1b; }
.rp-pay-status.is-refunded { background: #e2e8f0; color: #334155; }

.rp-list { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; padding: 4px; }
.rp-list-400 { max-height: 440px; }
.rp-list-350 { max-height: 390px; }

.rp-hist-row, .rp-complaint-row {
  background: #f8fafc;
  border: 1.5px solid var(--line);
  border-radius: 16px;
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.rp-hist-row:hover { border-color: var(--green); background: #f0fdf4; transform: translateY(-2px); }
.rp-complaint-row:hover { border-color: #a7f3d0; background: #f0fdf9; }

.rp-row-left { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.rp-row-right { display: flex; align-items: center; gap: 16px; }
.rp-hist-id { font-weight: 800; color: var(--ink); font-size: 16px; }
.rp-hist-customer { font-size: 14px; color: var(--ink-soft); font-weight: 700; }
.rp-hist-status { font-size: 13px; color: var(--green); font-weight: 800; }
.rp-hist-amount { font-weight: 800; color: var(--green); font-size: 18px; }

.rp-complaint-type { background: #d1fae5; color: #065f46; padding: 5px 10px; border-radius: 8px; font-size: 13px; font-weight: 800; }
.rp-closed { font-size: 13px; color: #10b981; font-weight: 800; }

.rp-metrics { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 20px; margin-bottom: 26px; }
.rp-metric {
  background: linear-gradient(145deg, #f8fafc, #eef2f7);
  padding: 24px;
  border-radius: 20px;
  border: 1.5px solid var(--line);
}
.rp-metric-title { font-size: 14px; font-weight: 800; color: var(--ink-faint); margin-bottom: 8px; }
.rp-metric-value { font-size: clamp(28px, 3.2vw, 38px); font-weight: 800; color: var(--green); }
.rp-metric-value.is-blue { color: var(--blue); }
.rp-metric-value.is-amber { color: var(--amber); }

/* 2x2 Equal-Area Charts Grid */
.rp-charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: stretch;
}
@media (max-width: 900px) {
  .rp-charts-grid {
    grid-template-columns: 1fr;
  }
}

.rp-chart {
  background: #f8fafc;
  padding: 22px;
  border-radius: 22px;
  border: 1.5px solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  min-height: 310px;
}
.rp-pie {
  width: 170px;
  height: 170px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 8px 0 16px;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.1);
}
.rp-pie-center {
  width: 94px;
  height: 94px;
  background: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 16px;
}
.rp-legend { display: flex; gap: 8px 12px; font-size: 12px; font-weight: 800; flex-wrap: wrap; justify-content: center; }
.rp-legend-item { padding: 5px 10px; border-radius: 999px; background: #fff; border: 1px solid var(--line); }
.rp-legend-item.is-dine { color: #059669; }
.rp-legend-item.is-counter { color: #2563eb; }
.rp-legend-item.is-online { color: #d97706; }

/* Compact Graph Cards matching Pie Chart height */
.rp-area-card {
  background: #f8fafc;
  padding: 22px;
  border-radius: 22px;
  border: 1.5px solid var(--line);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 310px;
}
.rp-area-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
  min-height: 28px;
}
.rp-area-title { margin: 0; font-size: 16px; font-weight: 800; color: var(--ink); }
.rp-area-pill {
  background: #ecfdf5;
  color: #065f46;
  border: 1.5px solid #10b981;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
}
.rp-area-pill.is-blue-pill {
  background: #eff6ff;
  color: #1e40af;
  border-color: #3b82f6;
}
.rp-area-pill.is-amber-pill {
  background: #fffbeb;
  color: #92400e;
  border-color: #f59e0b;
}
.rp-area-svg-wrap { width: 100%; flex: 1; display: flex; align-items: center; }
.rp-area-svg { width: 100%; max-height: 215px; height: auto; display: block; }
.rp-area-dot { cursor: pointer; transition: r 0.15s ease, fill 0.15s ease; }
.rp-bar-rect { cursor: pointer; transition: fill 0.15s ease; }

/* Horizontal Bar Graph (Top Selling Items) */
.rp-hbar-list {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  flex: 1;
}
.rp-hbar-row {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 9px 12px;
  cursor: pointer;
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.rp-hbar-row:hover,
.rp-hbar-row.is-active {
  border-color: var(--amber);
  transform: translateX(2px);
}
.rp-hbar-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 13px;
}
.rp-hbar-name {
  font-weight: 800;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rp-hbar-meta {
  font-weight: 800;
  color: var(--amber);
  white-space: nowrap;
  font-size: 12px;
}
.rp-hbar-track {
  width: 100%;
  height: 8px;
  background: #fef3c7;
  border-radius: 999px;
  overflow: hidden;
}
.rp-hbar-fill {
  height: 100%;
  background: linear-gradient(90deg, #f59e0b, #d97706);
  border-radius: 999px;
  transition: width 0.3s ease;
}

.rp-empty { text-align: center; padding: 40px; color: #64748b; font-size: 15px; font-weight: 700; background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 16px; }

.rp-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(6px);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  z-index: 1000;
}
.rp-modal {
  width: min(500px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  background: #fff;
  padding: 26px;
  border-radius: 24px;
  border: 1px solid var(--line);
  box-shadow: 0 25px 50px rgba(0, 0, 0, 0.25);
}
.rp-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 2px solid var(--line); }
.rp-modal-title { margin: 0; color: var(--ink); font-weight: 800; font-size: 19px; }
.rp-close-x { background: #f1f5f9; border: none; width: 34px; height: 34px; border-radius: 50%; font-size: 16px; font-weight: 800; color: #64748b; cursor: pointer; }
.rp-modal-list { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; margin-bottom: 18px; }
.rp-modal-list-300 { max-height: 300px; }
.rp-modal-row { background: #f8fafc; padding: 14px 18px; border-radius: 14px; border: 1.5px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.rp-mr-id { font-weight: 800; color: var(--ink); font-size: 16px; }
.rp-mr-ts { font-size: 12px; color: var(--ink-faint); font-weight: 700; margin-top: 2px; }
.rp-mr-status { font-size: 13px; color: var(--ink-soft); font-weight: 700; margin-top: 3px; }
.rp-mr-right { text-align: right; }
.rp-mr-amount { font-weight: 800; color: var(--green); font-size: 18px; }
.rp-modal-close { width: 100%; font-family: inherit; padding: 14px; background: var(--ink); color: #fff; border: none; border-radius: 12px; font-weight: 800; cursor: pointer; font-size: 15px; }

@media print {
  body * { visibility: hidden !important; }
  .printable-report-area, .printable-report-area * { visibility: visible !important; }
  .printable-report-area { position: absolute; left: 0; top: 0; width: 100%; background: #fff !important; }
}
`;
