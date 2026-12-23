// FILE: src/components/KitchenModule.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const LOCALE_MAP = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Marathi: 'mr-IN',
  Telugu: 'te-IN',
  Tamil: 'ta-IN',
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

function getOrderKey(order, fallbackIdx = 0) {
  return String(order?.id ?? order?.orderId ?? order?.displayId ?? `order-${fallbackIdx}`);
}

function getBackendOrderId(order) {
  const raw = order?.id ?? order?.orderId;
  if (raw === undefined || raw === null || raw === '') return '';
  return String(raw);
}

function normalizeWorkflowStatus(rawStatus) {
  const cleaned = String(rawStatus || '').trim();
  const upper = cleaned.toUpperCase();
  if (!upper || upper === 'NEW' || upper === 'PENDING' || upper === 'RUNNING ADDITION') {
    return 'New';
  }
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
  return 'New';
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

function isTableOrder(order) {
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

  if (order.isTableOrder === true || order.tableId || order.tableName || order.table || order.tableNumber) {
    return true;
  }

  const displayId = String(order.displayId || order.display_id || '').trim();
  const customerName = String(order.customer || order.customerName || order.customer_name || '').trim();
  return /^table\s+/i.test(displayId) || /^table\s+/i.test(customerName);
}

function extractTableNameFromOrder(order) {
  const candidates = [
    order?.tableName,
    order?.table,
    order?.tableNumber,
    order?.displayId,
    order?.display_id,
    order?.customer,
    order?.customerName,
    order?.customer_name
  ].filter(Boolean);

  for (const candidate of candidates) {
    const str = String(candidate).trim();
    const match = str.match(/table\s+([a-z0-9_-]+)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
    if (/^[a-z0-9_-]{1,8}$/i.test(str)) {
      return str;
    }
  }
  return '';
}

function getPersistedAfterKotItemsForTable(email, order) {
  if (!isTableOrder(order)) return [];

  const tableName = extractTableNameFromOrder(order).toLowerCase();
  const tableId = String(order?.tableId || '').trim().toLowerCase();
  const scope = (email || 'default').toLowerCase();
  const collected = [];

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;

      const isScopedAfterKey =
        key.startsWith(`table_after_kot_${scope}_`) ||
        key.startsWith(`table_after_kot_history_${scope}_`);

      if (!isScopedAfterKey) continue;

      const matchesTable =
        (tableId && key.endsWith(`_${tableId}`)) ||
        (tableName && (key.endsWith(`_${tableName}`) || key.includes(`_${tableName}_`)));

      if (!matchesTable) continue;

      const parsed = safeParseJson(localStorage.getItem(key), []);
      if (Array.isArray(parsed)) {
        parsed.forEach(entry => {
          if (entry && (entry.name || entry.itemName)) {
            collected.push(entry);
          }
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return collected;
}

export default function KitchenModule() {
  const { t, translateDbValue, getLocalizedField, language } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Track recent manual updates so background polls don't overwrite them before backend settles
  const recentUpdatesRef = useRef({});
  const deletedKeysRef = useRef(new Set());

  const fetchKitchenOrders = useCallback(() => {
    const userEmail = getLoggedInEmail();

    fetch(`${API_BASE_URL}/api/v1/orders?email=${encodeURIComponent(userEmail)}`, {
      headers: getAuthHeaders()
    })
      .then(res => {
        if (!res.ok) throw new Error('Server error');
        return res.json();
      })
      .then(data => {
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.orders)
            ? data.orders
            : Array.isArray(data?.content)
              ? data.content
              : [];

        const now = Date.now();
        const filteredAndMerged = list
          .filter((ord, idx) => !deletedKeysRef.current.has(getOrderKey(ord, idx)))
          .map((ord, idx) => {
            const key = getOrderKey(ord, idx);
            const recent = recentUpdatesRef.current[key];
            if (recent && now - recent.timestamp < 8000) {
              return {
                ...ord,
                status: recent.status,
                kitchenStatus: recent.status,
                kotStatus: recent.status
              };
            }
            return ord;
          });

        setOrders(filteredAndMerged);
        setLoading(false);
      })
      .catch(err => {
        console.warn('Backend fetch failed:', err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchKitchenOrders();
    const interval = window.setInterval(fetchKitchenOrders, 10000);

    const handleStorageUpdate = (event) => {
      if (event?.key === 'table_cleared_event') {
        fetchKitchenOrders();
      }
    };

    window.addEventListener('storage', handleStorageUpdate);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, [fetchKitchenOrders]);

  const handleUpdateStatus = (order, newStatus, idx = 0) => {
    const key = getOrderKey(order, idx);
    const backendId = getBackendOrderId(order);
    const normalizedStatus = normalizeWorkflowStatus(newStatus);
    const tableName = extractTableNameFromOrder(order);

    recentUpdatesRef.current[key] = {
      status: normalizedStatus,
      timestamp: Date.now()
    };

    setOrders(prev =>
      prev.map((o, oIdx) => {
        if (getOrderKey(o, oIdx) === key) {
          return {
            ...o,
            status: normalizedStatus,
            kitchenStatus: normalizedStatus,
            kotStatus: normalizedStatus
          };
        }
        return o;
      })
    );

    window.dispatchEvent(
      new CustomEvent('kitchenOrderUpdated', {
        detail: {
          orderId: backendId || key,
          tableId: order?.tableId || '',
          tableName: order?.tableName || tableName || '',
          status: normalizedStatus
        }
      })
    );

    if (backendId) {
      fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(backendId)}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          status: normalizedStatus,
          kitchenStatus: normalizedStatus,
          kotStatus: normalizedStatus
        })
      })
        .then(res => (res.ok ? res.json() : null))
        .then(updated => {
          if (updated) {
            setOrders(prev =>
              prev.map((o, oIdx) =>
                getOrderKey(o, oIdx) === key
                  ? {
                      ...o,
                      ...updated,
                      status: normalizedStatus,
                      kitchenStatus: normalizedStatus,
                      kotStatus: normalizedStatus
                    }
                  : o
              )
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleDeleteOrder = (order, idx = 0) => {
    const key = getOrderKey(order, idx);
    const backendId = getBackendOrderId(order);
    const tableName = extractTableNameFromOrder(order);

    deletedKeysRef.current.add(key);

    setOrders(prev => prev.filter((o, oIdx) => getOrderKey(o, oIdx) !== key));

    window.dispatchEvent(
      new CustomEvent('kitchenOrderUpdated', {
        detail: {
          orderId: backendId || key,
          tableId: order?.tableId || '',
          tableName: order?.tableName || tableName || '',
          status: 'Cleared'
        }
      })
    );

    if (backendId) {
      fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(backendId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      }).catch(() => {});
    }
  };

  const getAddedItemsForOrder = (order) => {
    if (!isTableOrder(order)) return [];

    const email = getLoggedInEmail();
    const persistedEntries = getPersistedAfterKotItemsForTable(email, order);
    const persistedNames = new Set(
      persistedEntries.map(entry => String(entry?.name || entry?.itemName || '').trim().toLowerCase())
    );

    const rawNewlyAdded = Array.isArray(order?.newlyAddedItems)
      ? order.newlyAddedItems
      : Array.isArray(order?.addedItems)
        ? order.addedItems
        : [];

    const items = order?.items || order?.orderItems || order?.order_items || [];

    const addedFromItems = items.filter(it => {
      const itemName = String(it?.itemName || it?.item_name || it?.name || '').trim().toLowerCase();
      return Boolean(
        it?.addedAfterKot ||
        it?.isNewItem ||
        it?.addedAfterInitialKot ||
        (itemName && persistedNames.has(itemName))
      );
    });

    if (addedFromItems.length > 0) return addedFromItems;
    if (rawNewlyAdded.length > 0) return rawNewlyAdded;
    if (persistedEntries.length > 0) return persistedEntries;
    return [];
  };

  const handlePrintKOT = async (order) => {
    const userEmail = getLoggedInEmail();

    let activeConfig = {
      restaurantName: 'RESTAURANT',
      branchName: '',
      paperSize: '80mm',
      density: 'Compact'
    };

    try {
      const storedCfg = localStorage.getItem('receiptConfig');
      if (storedCfg) {
        activeConfig = { ...activeConfig, ...JSON.parse(storedCfg) };
      }

      if (userEmail) {
        const res = await fetch(`${API_BASE_URL}/api/v1/restaurants/email/${encodeURIComponent(userEmail)}`, {
          headers: getAuthHeaders()
        });
        if (res.ok) {
          const profileData = await res.json();
          if (profileData && profileData.receiptConfig) {
            const backendCfg = safeParseJson(profileData.receiptConfig, {});
            activeConfig = { ...activeConfig, ...backendCfg };
            localStorage.setItem('receiptConfig', JSON.stringify(activeConfig));
          }
        }
      }
    } catch (e) {
      console.error('Error fetching live receipt config:', e);
    }

    const printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      alert(t('kdsPopupBlocked'));
      return;
    }

    const items = order.items || order.orderItems || order.order_items || [];
    const showAddedMarkers = isTableOrder(order);
    const addedAfterKot = showAddedMarkers ? getAddedItemsForOrder(order) : [];
    const addedNamesSet = new Set(
      addedAfterKot.map(it => String(it?.itemName || it?.item_name || it?.name || '').trim().toLowerCase())
    );

    const itemsHtml = items.map(it => {
      const rawName = it.itemName || it.item_name || it.name || t('kdsFoodItem');
      const localizedName =
        getLocalizedField(it, 'itemName') ||
        getLocalizedField(it, 'name') ||
        rawName;
      const isAddedAfter =
        showAddedMarkers &&
        (Boolean(it?.addedAfterKot || it?.isNewItem) ||
          addedNamesSet.has(String(rawName).trim().toLowerCase()));
      const localizedDesc =
        getLocalizedField(it, 'itemDescription') ||
        getLocalizedField(it, 'description') ||
        it.itemDescription ||
        it.item_description ||
        '';
      return `
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>${it.quantity || it.qty || 1}x ${localizedName}${isAddedAfter ? ' [Added]' : ''}</span>
          <span>${localizedDesc}</span>
        </div>
      `;
    }).join('');

    const orderTypeLabel = translateDbValue(order.type || order.orderType || 'Dine-In');
    const channelLabel = translateDbValue(order.channel || 'COUNTER');
    const formattedTime = new Date().toLocaleTimeString(LOCALE_MAP[language] || 'en-IN');

    printWindow.document.write(`
      <html>
        <head>
          <title>KOT - ${order.displayId || 'Order'}</title>
          <style>
            body { font-family: monospace; padding: 16px; color: #000; background: #fff; width: ${activeConfig.paperSize === '58mm' ? '58mm' : '80mm'}; margin: 0 auto; font-size: ${activeConfig.density === 'Compact' ? '10px' : '12px'}; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .line { border-top: 1px dashed #000; margin: 8px 0; }
          </style>
        </head>
        <body>
          <div class="center bold" style="font-size: 14px;">${t('kdsKotHeader')}</div>
          <div class="center bold" style="font-size: 13px; margin-top: 2px;">${(activeConfig.restaurantName || 'RESTAURANT').toUpperCase()}</div>
          ${activeConfig.branchName ? `<div class="center" style="font-size: 10px; color: #333;">${t('kdsBranch')} ${activeConfig.branchName}</div>` : ''}
          <div class="line"></div>
          <div><strong>${t('kdsOrderId')}</strong> ${order.displayId || order.id || 'N/A'}</div>
          <div><strong>${t('kdsCustomerTable')}</strong> ${order.customer || order.customerName || t('kdsWalkIn')}</div>
          <div><strong>${t('kdsType')}</strong> ${orderTypeLabel}</div>
          <div><strong>${t('kdsChannel')}</strong> ${channelLabel}</div>
          <div><strong>${t('kdsTime')}</strong> ${formattedTime}</div>
          ${order.customerRequest || order.specialNote ? `<div style="margin-top: 6px;"><strong>${t('kdsNote')}</strong> ${order.customerRequest || order.specialNote}</div>` : ''}
          <div class="line"></div>
          <div class="bold" style="margin-bottom: 6px;">${t('kdsItems')}</div>
          ${itemsHtml}
          <div class="line"></div>
          <div class="center" style="font-size: 10px;">${t('kdsPrepareFresh')}</div>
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

  const activeOrders = orders.filter(o => {
    const rawStatus = o.kitchenStatus || o.kotStatus || o.status || 'New';
    return normalizeWorkflowStatus(rawStatus) !== 'Completed';
  });

  return (
    <div className="kds">
      <style>{css}</style>

      <div className="kds-header">
        <div className="kds-heading">
          <h2 className="kds-title">
            {t('kdsTitle')}
            <span className="kds-live" aria-hidden="true" />
          </h2>
          <span className="kds-subtitle">{t('kdsSubtitle')}</span>
        </div>
        <button type="button" onClick={fetchKitchenOrders} className="kds-refresh">
          <span className="kds-refresh-icon">🔄</span> {t('kdsRefresh')}
        </button>
      </div>

      {loading ? (
        <div className="kds-center">
          <span className="kds-spinner" aria-hidden="true" />
          {t('kdsLoading')}
        </div>
      ) : activeOrders.length === 0 ? (
        <div className="kds-center kds-empty">{t('kdsEmpty')}</div>
      ) : (
        <div className="kds-grid">
          {activeOrders.map((o, idx) => {
            const key = getOrderKey(o, idx);
            const displayId = o.displayId || o.display_id || `#ORD-${idx + 1}`;
            const customerName = o.customer || o.customerName || o.customer_name || t('kdsWalkInGuest');
            const orderType = o.type || o.orderType || o.order_type || 'Dine-In';
            const channel = o.channel || 'COUNTER';
            const rawStatus = o.kitchenStatus || o.kotStatus || o.status || 'New';
            const workflowStatus = normalizeWorkflowStatus(rawStatus);
            const showAddedMarkers = isTableOrder(o);

            const specialNote = o.customerRequest || o.customer_request || o.notes || o.specialNote || o.instruction || '';
            const items = o.items || o.orderItems || o.order_items || [];
            const addedAfterKot = showAddedMarkers ? getAddedItemsForOrder(o) : [];
            const addedNamesSet = new Set(
              addedAfterKot.map(it => String(it?.itemName || it?.item_name || it?.name || '').trim().toLowerCase())
            );

            return (
              <div
                key={key}
                className={`kds-card ${workflowStatus === 'Preparing' ? 'is-ready' : 'is-cooking'}`}
              >
                <div className="kds-card-header">
                  <div className="kds-badges">
                    <span className="kds-id">{displayId}</span>
                    <span className="kds-channel">{translateDbValue(channel)}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handlePrintKOT(o)}
                      className="kds-print-pill"
                      title={t('kdsPrintKot')}
                    >
                      🖨️ {t('kdsPrintKot')}
                    </button>
                    <span className="kds-type">{translateDbValue(orderType)}</span>
                  </div>
                </div>

                <div className="kds-customer">
                  <div className="kds-customer-name">{customerName}</div>
                  <div className="kds-customer-phone">{o.phone || o.customerPhone || o.customer_phone || ''}</div>
                </div>

                {specialNote && (
                  <div className="kds-note">
                    <span className="kds-note-label">📝 {t('kdsSpecialNote')}</span> {specialNote}
                  </div>
                )}

                <div className="kds-items">
                  {items.map((it, iIdx) => {
                    const rawName = it.itemName || it.item_name || it.name || t('kdsFoodItem');
                    const itemName =
                      getLocalizedField(it, 'itemName') ||
                      getLocalizedField(it, 'name') ||
                      rawName;
                    const itemQty = it.quantity || it.qty || 1;
                    const isAddedItem =
                      showAddedMarkers &&
                      (Boolean(it?.addedAfterKot || it?.isNewItem) ||
                        addedNamesSet.has(String(rawName).trim().toLowerCase()));
                    const itemDesc =
                      getLocalizedField(it, 'itemDescription') ||
                      getLocalizedField(it, 'description') ||
                      it.itemDescription ||
                      it.item_description ||
                      it.description ||
                      '';
                    return (
                      <div key={iIdx} className={`kds-item ${isAddedItem ? 'is-added-after' : ''}`}>
                        <span className="kds-item-qty">{itemQty}x</span>
                        <span className="kds-item-name">
                          {itemName}
                          {isAddedItem && (
                            <span className="kds-item-added-tag">Added</span>
                          )}
                        </span>
                        {itemDesc && (
                          <span className="kds-item-desc">({itemDesc})</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="kds-footer">
                  <div className="kds-status-bar">
                    <span className={`kds-status is-${workflowStatus.toLowerCase()}`}>
                      {t('kdsStatusLabel')} {translateDbValue(workflowStatus) || workflowStatus}
                    </span>
                    <div className="kds-stage-group" role="group" aria-label="Order stage">
                      {['New', 'Preparing', 'Completed'].map(stage => (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => handleUpdateStatus(o, stage, idx)}
                          className={`kds-stage-btn ${workflowStatus === stage ? 'is-active' : ''}`}
                        >
                          {translateDbValue(stage) || stage}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="kds-actions">
                    {workflowStatus === 'New' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(o, 'Preparing', idx)}
                        className="kds-btn kds-btn-ready"
                      >
                        🍳 Start Preparing
                      </button>
                    )}

                    {workflowStatus === 'Preparing' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(o, 'Completed', idx)}
                        className="kds-btn kds-btn-complete"
                      >
                        🚀 {t('kdsComplete')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(o, idx)}
                      className="kds-btn-clear"
                      title={t('kdsClearTitle')}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.kds {
  --ink: #111827;
  --ink-soft: #4b5563;
  --ink-faint: #6b7280;
  --line: #e5e7eb;
  --surface: #ffffff;
  --canvas: #f3f5f9;
  --cooking: #d97706;
  --cooking-bg: #fef3c7;
  --ready: #2563eb;
  --ready-bg: #dbeafe;
  --go: #059669;
  --go-dark: #047857;

  display: flex;
  flex-direction: column;
  flex: 1;
  padding: clamp(16px, 3vw, 32px);
  box-sizing: border-box;
  overflow-y: auto;
  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  color: var(--ink);
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(37, 99, 235, 0.07), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(5, 150, 105, 0.06), transparent 60%),
    var(--canvas);
}
.kds *, .kds *::before, .kds *::after { box-sizing: border-box; }

.kds-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 28px;
}
.kds-title {
  margin: 0 0 4px 0;
  font-size: clamp(20px, 2.6vw, 26px);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--ink);
  display: flex;
  align-items: center;
  gap: 10px;
}
.kds-subtitle { font-size: 13px; color: var(--ink-faint); font-weight: 600; }

.kds-live {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--go);
  box-shadow: 0 0 0 0 rgba(5, 150, 105, 0.5);
  animation: kds-pulse 2s infinite;
  flex-shrink: 0;
}
@keyframes kds-pulse {
  0%   { box-shadow: 0 0 0 0 rgba(5, 150, 105, 0.5); }
  70%  { box-shadow: 0 0 0 9px rgba(5, 150, 105, 0); }
  100% { box-shadow: 0 0 0 0 rgba(5, 150, 105, 0); }
}

.kds-refresh {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: inherit;
  background: var(--surface);
  border: 1px solid var(--line);
  padding: 10px 18px;
  border-radius: 12px;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  color: var(--ink);
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.05);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}
.kds-refresh:hover {
  transform: translateY(-1px);
  border-color: #c7d2fe;
  background: #f8faff;
  box-shadow: 0 6px 16px rgba(37, 99, 235, 0.12);
}
.kds-refresh:hover .kds-refresh-icon { transform: rotate(180deg); }
.kds-refresh:active { transform: translateY(0) scale(0.98); }
.kds-refresh-icon { display: inline-block; transition: transform 0.4s ease; }

.kds-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  text-align: center;
  margin: 24px auto;
  padding: 56px 24px;
  width: 100%;
  max-width: 520px;
  color: var(--ink-soft);
  font-size: 15px;
  font-weight: 700;
  background: var(--surface);
  border: 1px dashed #cbd5e1;
  border-radius: 20px;
}
.kds-spinner {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 3px solid var(--line);
  border-top-color: var(--ready);
  animation: kds-spin 0.8s linear infinite;
}
@keyframes kds-spin { to { transform: rotate(360deg); } }

.kds-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 22px;
}

.kds-card {
  position: relative;
  display: flex;
  flex-direction: column;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 20px 20px 18px 24px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04), 0 8px 24px -12px rgba(17, 24, 39, 0.12);
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}
.kds-card::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 6px;
  background: var(--cooking);
  transition: background 0.3s ease;
}
.kds-card.is-ready::before { background: var(--ready); }
.kds-card:hover {
  transform: translateY(-4px);
  border-color: #d1d9e6;
  box-shadow: 0 2px 4px rgba(17, 24, 39, 0.05), 0 18px 36px -14px rgba(17, 24, 39, 0.22);
}

.kds-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.kds-badges { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.kds-id {
  background: var(--ink);
  color: #fff;
  padding: 5px 11px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.kds-channel {
  background: #e0f2fe;
  color: #0369a1;
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 800;
}
.kds-type {
  background: #dcfce7;
  color: #15803d;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
}
.kds-print-pill {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #93c5fd;
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}
.kds-print-pill:hover { background: #2563eb; color: #fff; transform: translateY(-1px); }

.kds-customer {
  background: #f8fafc;
  padding: 11px 14px;
  border-radius: 12px;
  margin-bottom: 12px;
  border: 1px solid #eef2f7;
}
.kds-customer-name { font-weight: 800; color: var(--ink); font-size: 15px; }
.kds-customer-phone { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 2px; }
.kds-customer-phone:empty { display: none; }

.kds-note {
  background: #fffbeb;
  border: 1px solid #fde68a;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.45;
  margin-bottom: 12px;
  color: #92400e;
  font-weight: 600;
}
.kds-note-label { font-weight: 800; color: #b45309; }

.kds-items {
  flex: 1;
  margin-bottom: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
.kds-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  padding: 7px 8px;
  margin: 0 -8px;
  border-radius: 10px;
  transition: background 0.15s ease;
}
.kds-item.is-added-after {
  background: #fffbeb;
  border: 1px solid #fde68a;
}
.kds-item:hover { background: #f1f5f9; }
.kds-item-qty {
  font-weight: 800;
  color: var(--go-dark);
  background: #d1fae5;
  min-width: 34px;
  text-align: center;
  padding: 3px 6px;
  border-radius: 7px;
  font-size: 13px;
}
.kds-item-name { font-weight: 700; color: var(--ink); flex: 1; }
.kds-item-added-tag {
  margin-left: 8px;
  background: #fef3c7;
  color: #b45309;
  border: 1px solid #fcd34d;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
}
.kds-item-desc { font-size: 12px; color: var(--cooking); font-style: italic; font-weight: 600; }

.kds-footer { border-top: 1px solid var(--line); padding-top: 14px; display: flex; flex-direction: column; gap: 10px; }
.kds-status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.kds-status {
  font-size: 12px;
  font-weight: 800;
  color: var(--cooking);
  background: var(--cooking-bg);
  padding: 6px 10px;
  border-radius: 8px;
  white-space: nowrap;
  transition: background 0.3s ease, color 0.3s ease;
}
.kds-status.is-preparing { color: var(--ready); background: var(--ready-bg); }
.kds-status.is-completed { color: var(--go-dark); background: #d1fae5; }

.kds-stage-group {
  display: flex;
  gap: 4px;
  background: #f1f5f9;
  padding: 3px;
  border-radius: 9px;
}
.kds-stage-btn {
  font-family: inherit;
  border: none;
  background: transparent;
  color: var(--ink-soft);
  font-size: 11px;
  font-weight: 800;
  padding: 5px 8px;
  border-radius: 7px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.kds-stage-btn.is-active {
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.kds-actions { display: flex; gap: 8px; width: 100%; align-items: center; flex-wrap: wrap; }

.kds-btn {
  flex: 1;
  min-width: 110px;
  font-family: inherit;
  color: #fff;
  border: none;
  padding: 11px 14px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
}
.kds-btn:hover { transform: translateY(-2px); filter: brightness(1.06); }
.kds-btn:active { transform: translateY(0) scale(0.97); }

.kds-btn-ready {
  background: linear-gradient(135deg, #10b981, #047857);
  box-shadow: 0 4px 12px rgba(4, 120, 87, 0.28);
}
.kds-btn-ready:hover { box-shadow: 0 10px 20px rgba(4, 120, 87, 0.35); }

.kds-btn-complete {
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
  box-shadow: 0 4px 12px rgba(37, 99, 235, 0.28);
}
.kds-btn-complete:hover { box-shadow: 0 10px 20px rgba(37, 99, 235, 0.35); }

.kds-btn-clear {
  font-family: inherit;
  background: #f1f5f9;
  border: 1px solid var(--line);
  padding: 10px 14px;
  border-radius: 12px;
  cursor: pointer;
  font-size: 14px;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}
.kds-btn-clear:hover { background: #fee2e2; border-color: #fca5a5; transform: translateY(-2px); }
.kds-btn-clear:active { transform: translateY(0) scale(0.95); }

@media (max-width: 640px) {
  .kds-header { margin-bottom: 20px; }
  .kds-refresh { width: 100%; justify-content: center; }
  .kds-grid { gap: 16px; }
  .kds-card { padding: 16px 16px 16px 20px; }
  .kds-btn { min-width: 0; }
}

/* ======================== PHONES ONLY (<= 680px): compact cards, larger gap between them ======================== */
@media (max-width: 680px) {
  .kds { padding: 10px; padding-bottom: 70px; font-size: 14px; }
  .kds-header { margin-bottom: 14px; gap: 8px; }
  .kds-title { font-size: 16px; gap: 7px; }
  .kds-live { width: 7px; height: 7px; }
  .kds-subtitle { font-size: 11px; }
  .kds-refresh { padding: 7px 12px; font-size: 11px; border-radius: 9px; }

  .kds-grid { grid-template-columns: 1fr; gap: 16px; }

  .kds-card { border-radius: 12px; border-left-width: 4px; padding: 8px 9px; gap: 5px; }
  .kds-card:hover { transform: none; }
  .kds-card-header { gap: 4px; margin-bottom: 0; }
  .kds-badges { gap: 4px; }
  .kds-id { font-size: 10px; padding: 2px 7px; border-radius: 6px; }
  .kds-channel { font-size: 10px; padding: 2px 6px; border-radius: 6px; }
  .kds-type { font-size: 10px; padding: 2px 7px; }
  .kds-print-pill { font-size: 10px; padding: 2px 6px; border-radius: 6px; }

  .kds-customer { padding: 5px 8px; border-radius: 9px; margin-bottom: 0; }
  .kds-customer-name { font-size: 12px; }
  .kds-customer-phone { font-size: 10px; }

  .kds-note { padding: 6px 9px; border-radius: 9px; font-size: 11px; margin-bottom: 0; }

  .kds-items { gap: 0; margin-bottom: 0; padding-top: 5px; }
  .kds-item { font-size: 11px; padding: 3px 0; margin: 0; gap: 6px; border-radius: 0; }
  .kds-item:hover { background: transparent; }
  .kds-item-qty { min-width: 24px; padding: 1px 4px; border-radius: 5px; font-size: 10px; }
  .kds-item-added-tag { font-size: 9px; padding: 1px 5px; margin-left: 4px; }
  .kds-item-desc { font-size: 10px; }

  .kds-footer { padding-top: 6px; gap: 6px; }
  .kds-status-bar { gap: 6px; }
  .kds-status { font-size: 10px; padding: 4px 7px; border-radius: 7px; }
  .kds-stage-group { gap: 3px; padding: 2px; border-radius: 8px; }
  .kds-stage-btn { font-size: 9px; padding: 4px 6px; border-radius: 6px; }

  .kds-actions { gap: 6px; }
  .kds-btn { min-width: 0; padding: 8px 4px; border-radius: 9px; font-size: 11px; }
  .kds-btn:hover { transform: none; }
  .kds-btn-clear { padding: 8px 11px; border-radius: 9px; font-size: 13px; }
  .kds-btn-clear:hover { transform: none; }
}
`;