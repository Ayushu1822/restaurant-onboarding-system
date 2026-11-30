// FILE: src/components/KitchenModule.jsx
import React, { useState, useEffect, useCallback } from 'react';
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
  if (upper === 'COMPLETED' || upper === 'DONE' || upper === 'SERVED' || upper === 'DELIVERED' || upper === 'PICKED UP') {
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

function extractTableRefFromOrder(order) {
  const rawCandidates = [
    order?.tableName,
    order?.table,
    order?.tableNumber,
    order?.displayId,
    order?.customerName
  ].filter(Boolean);

  for (const candidate of rawCandidates) {
    const str = String(candidate).trim();
    const match = str.match(/table\s+([a-z0-9_-]+)/i);
    if (match && match[1]) {
      return match[1].toLowerCase();
    }
  }
  return '';
}

function getPersistedAfterKotItems(email, order) {
  const collected = [];
  const scope = (email || 'default').toLowerCase();
  const tableRef = extractTableRefFromOrder(order);

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const isAfterKotKey =
        key.startsWith(`table_after_kot_${scope}_`) ||
        key.startsWith(`table_after_kot_history_${scope}_`) ||
        key.startsWith('table_after_kot_') ||
        key.startsWith('table_after_kot_history_') ||
        (tableRef && (key.includes(`_${tableRef}`) || key.endsWith(`_${tableRef}`)));

      if (isAfterKotKey) {
        const parsed = safeParseJson(localStorage.getItem(key), []);
        if (Array.isArray(parsed)) {
          parsed.forEach(entry => {
            if (entry && (entry.name || entry.itemName)) {
              collected.push(entry);
            }
          });
        }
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
        setOrders(list);
        setLoading(false);
      })
      .catch(err => {
        console.warn('Backend fetch failed:', err);
        setOrders([]);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchKitchenOrders();
    const interval = window.setInterval(fetchKitchenOrders, 10000);
    const handleExternalUpdate = () => fetchKitchenOrders();

    window.addEventListener('kitchenOrderUpdated', handleExternalUpdate);
    window.addEventListener('storage', handleExternalUpdate);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('kitchenOrderUpdated', handleExternalUpdate);
      window.removeEventListener('storage', handleExternalUpdate);
    };
  }, [fetchKitchenOrders]);

  const handleUpdateStatus = (order, newStatus) => {
    const orderId = order?.id || order?.orderId || order?.displayId;
    const normalizedStatus = normalizeWorkflowStatus(newStatus);
    const tableRef = extractTableRefFromOrder(order);

    setOrders(prev =>
      prev.map(o => {
        const oid = o.id || o.orderId || o.displayId;
        if (oid === orderId || o.displayId === orderId) {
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
          orderId,
          tableId: order?.tableId || (tableRef ? `t${tableRef.replace(/^t/, '')}` : ''),
          tableName: order?.tableName || tableRef || '',
          status: normalizedStatus
        }
      })
    );

    if (orderId) {
      fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          status: normalizedStatus,
          kitchenStatus: normalizedStatus,
          kotStatus: normalizedStatus
        })
      }).catch(() => {});
    }
  };

  const handleDeleteOrder = (order) => {
    const orderId = order?.id || order?.orderId || order?.displayId;
    const tableRef = extractTableRefFromOrder(order);

    setOrders(prev =>
      prev.filter(o => {
        const oid = o.id || o.orderId || o.displayId;
        return oid !== orderId && o.displayId !== orderId;
      })
    );

    window.dispatchEvent(
      new CustomEvent('kitchenOrderUpdated', {
        detail: {
          orderId,
          tableId: order?.tableId || (tableRef ? `t${tableRef.replace(/^t/, '')}` : ''),
          tableName: order?.tableName || tableRef || '',
          status: 'Completed'
        }
      })
    );

    if (orderId) {
      fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      }).catch(() => {});
    }
  };

  const getAddedItemsForOrder = (order) => {
    const email = getLoggedInEmail();
    const persistedEntries = getPersistedAfterKotItems(email, order);
    const persistedNames = new Set(
      persistedEntries.map(entry => String(entry?.name || entry?.itemName || '').trim().toLowerCase())
    );
    const rawNewlyAdded = Array.isArray(order?.newlyAddedItems)
      ? order.newlyAddedItems
      : Array.isArray(order?.addedItems)
        ? order.addedItems
        : [];
    const items = order?.items || order?.orderItems || order?.order_items || [];
    const wasRunningAddition = String(order?.status || '').trim().toLowerCase() === 'running addition';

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
    if (wasRunningAddition && items.length > 0) return items;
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
    const addedAfterKot = getAddedItemsForOrder(order);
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
        Boolean(it?.addedAfterKot || it?.isNewItem) ||
        addedNamesSet.has(String(rawName).trim().toLowerCase());
      const localizedDesc =
        getLocalizedField(it, 'itemDescription') ||
        getLocalizedField(it, 'description') ||
        it.itemDescription ||
        it.item_description ||
        '';
      return `
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>${it.quantity || it.qty || 1}x ${localizedName}${isAddedAfter ? ' [ADDED AFTER KOT]' : ''}</span>
          <span>${localizedDesc}</span>
        </div>
      `;
    }).join('');

    const addedSectionHtml = addedAfterKot.length > 0
      ? `
        <div class="line"></div>
        <div class="bold" style="margin-bottom: 4px;">ADDED AFTER KOT:</div>
        ${addedAfterKot.map(it => {
          const localizedName =
            getLocalizedField(it, 'itemName') ||
            getLocalizedField(it, 'name') ||
            it.itemName ||
            it.item_name ||
            it.name ||
            t('kdsFoodItem');
          return `
            <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
              <span>+${it.quantity || it.qty || 1}x ${localizedName}</span>
              <span>NEW</span>
            </div>
          `;
        }).join('')}
      `
      : '';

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
          ${addedSectionHtml}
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
        <button onClick={fetchKitchenOrders} className="kds-refresh">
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
            const orderId = o.id || o.orderId || o.displayId;
            const displayId = o.displayId || o.display_id || `#ORD-${idx + 1}`;
            const customerName = o.customer || o.customerName || o.customer_name || t('kdsWalkInGuest');
            const orderType = o.type || o.orderType || o.order_type || 'Dine-In';
            const channel = o.channel || 'COUNTER';
            const rawStatus = o.kitchenStatus || o.kotStatus || o.status || 'New';
            const workflowStatus = normalizeWorkflowStatus(rawStatus);
            const isRunningAddition = String(o.status || '').trim().toLowerCase() === 'running addition';

            const specialNote = o.customerRequest || o.customer_request || o.notes || o.specialNote || o.instruction || '';
            const items = o.items || o.orderItems || o.order_items || [];
            const addedAfterKot = getAddedItemsForOrder(o);
            const addedNamesSet = new Set(
              addedAfterKot.map(it => String(it?.itemName || it?.item_name || it?.name || '').trim().toLowerCase())
            );

            return (
              <div
                key={orderId || idx}
                className={`kds-card ${workflowStatus === 'Preparing' ? 'is-ready' : 'is-cooking'}`}
              >
                <div className="kds-card-header">
                  <div className="kds-badges">
                    <span className="kds-id">{displayId}</span>
                    <span className="kds-channel">{translateDbValue(channel)}</span>
                    {addedAfterKot.length > 0 && (
                      <span className="kds-added-pill">
                        +{addedAfterKot.reduce((sum, it) => sum + (Number(it.quantity || it.qty) || 1), 0)} Added After KOT
                      </span>
                    )}
                    {isRunningAddition && (
                      <span className="kds-addition-tag">Add-on KOT</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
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

                {addedAfterKot.length > 0 && (
                  <div className="kds-added-box">
                    <div className="kds-added-title">✨ Added After Initial KOT</div>
                    <div className="kds-added-list">
                      {addedAfterKot.map((addIt, aIdx) => {
                        const addName =
                          getLocalizedField(addIt, 'itemName') ||
                          getLocalizedField(addIt, 'name') ||
                          addIt.itemName ||
                          addIt.item_name ||
                          addIt.name ||
                          t('kdsFoodItem');
                        const addQty = addIt.quantity || addIt.qty || 1;
                        return (
                          <div key={`add-${aIdx}`} className="kds-added-row">
                            <span><strong>+{addQty}x</strong> {addName}</span>
                            <span className="kds-added-badge">ADDED AFTER KOT</span>
                          </div>
                        );
                      })}
                    </div>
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
                    const isAddedAfter =
                      Boolean(it?.addedAfterKot || it?.isNewItem) ||
                      addedNamesSet.has(String(rawName).trim().toLowerCase());
                    const itemDesc =
                      getLocalizedField(it, 'itemDescription') ||
                      getLocalizedField(it, 'description') ||
                      it.itemDescription ||
                      it.item_description ||
                      it.description ||
                      '';
                    return (
                      <div key={iIdx} className={`kds-item ${isAddedAfter ? 'is-added-after' : ''}`}>
                        <span className="kds-item-qty">{itemQty}x</span>
                        <span className="kds-item-name">
                          {itemName}
                          {isAddedAfter && (
                            <span className="kds-item-added-tag">Added After KOT</span>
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
                          onClick={() => handleUpdateStatus(o, stage)}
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
                        onClick={() => handleUpdateStatus(o, 'Preparing')}
                        className="kds-btn kds-btn-ready"
                      >
                        🍳 Start Preparing
                      </button>
                    )}

                    {workflowStatus === 'Preparing' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(o, 'Completed')}
                        className="kds-btn kds-btn-complete"
                      >
                        🚀 {t('kdsComplete')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(o)}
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
.kds-added-pill {
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #f59e0b;
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 800;
}
.kds-addition-tag {
  background: #ede9fe;
  color: #5b21b6;
  padding: 5px 9px;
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

.kds-added-box {
  background: #fffbeb;
  border: 1.5px solid #f59e0b;
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.kds-added-title {
  font-size: 12px;
  font-weight: 800;
  color: #92400e;
  margin-bottom: 6px;
}
.kds-added-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.kds-added-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #78350f;
}
.kds-added-badge {
  background: #fef3c7;
  color: #b45309;
  border: 1px solid #fcd34d;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  white-space: nowrap;
}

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
`;