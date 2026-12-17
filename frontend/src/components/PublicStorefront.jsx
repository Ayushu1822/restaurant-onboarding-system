// FILE: src/components/PublicStorefront.jsx
import React, { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const STATUS_STEPS = ['New', 'Accepted', 'Preparing', 'Ready', 'Picked Up'];

export default function PublicStorefront({ slug, tableName = '' }) {
  const [store, setStore] = useState(null);
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState({}); // { [itemId]: qty }

  const [showCheckout, setShowCheckout] = useState(false);
  const [orderType, setOrderType] = useState(tableName ? 'Dine-In' : 'Takeaway');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerRequest, setCustomerRequest] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    if (!slug) {
      setError('Invalid QR link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    fetch(`${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Menu not found for this QR code.');
        return data;
      })
      .then((data) => {
        setStore(data.restaurant || null);
        setMenu(Array.isArray(data.menu) ? data.menu : []);
      })
      .catch((err) => setError(err.message || 'Unable to load menu.'))
      .finally(() => setLoading(false));
  }, [slug]);

  // Live order status polling after placing an order
  useEffect(() => {
    if (!confirmation?.orderId || !slug) return undefined;
    if (['Picked Up', 'Completed', 'Rejected'].includes(confirmation.status)) return undefined;

    const timer = window.setInterval(() => {
      fetch(`${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}/orders/${confirmation.orderId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.status) {
            setConfirmation((prev) => (prev ? { ...prev, status: data.status } : prev));
          }
        })
        .catch(() => {});
    }, 6000);

    return () => window.clearInterval(timer);
  }, [confirmation?.orderId, confirmation?.status, slug]);

  const categories = useMemo(() => {
    const set = new Set(menu.map((m) => m.category || 'Main Course'));
    return ['All', ...Array.from(set)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      const cat = item.category || 'Main Course';
      const matchesCat = selectedCategory === 'All' || cat === selectedCategory;
      const matchesSearch =
        !q ||
        (item.itemName || '').toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [menu, search, selectedCategory]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const found = menu.find((m) => String(m.id) === String(id));
        return found ? { ...found, qty } : null;
      })
      .filter(Boolean);
  }, [cart, menu]);

  const taxRate = Number(store?.defaultTaxRate ?? 5);
  const subtotal = cartItems.reduce((sum, i) => sum + Number(i.unitPrice || 0) * i.qty, 0);
  const estimatedTax = (subtotal * taxRate) / 100;
  const estimatedTotal = Math.round(subtotal + estimatedTax);
  const totalCount = cartItems.reduce((sum, i) => sum + i.qty, 0);

  const changeQty = (id, delta) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (cartItems.length === 0 || submitting) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deliveryAddress: orderType === 'Delivery' ? deliveryAddress.trim() : '',
          customerRequest: customerRequest.trim(),
          orderType,
          tableName,
          items: cartItems.map((i) => ({
            itemId: i.id,
            quantity: i.qty
          }))
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      setConfirmation(data);
      setCart({});
      setCustomerRequest('');
      setShowCheckout(false);
    } catch (err) {
      setError(err.message || 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div style={s.center}>Loading live menu...</div>;
  }

  if (error && !store) {
    return (
      <div style={s.center}>
        <div style={s.errorCard}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🍽️</div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{error}</div>
        </div>
      </div>
    );
  }

  if (confirmation) {
    const activeStepIdx = STATUS_STEPS.findIndex(
      (st) => st.toLowerCase() === String(confirmation.status || 'New').toLowerCase()
    );
    const isRejected = String(confirmation.status || '').toLowerCase() === 'rejected';

    return (
      <div style={s.page}>
        <div style={s.confirmCard}>
          <div style={{ fontSize: 44 }}>{isRejected ? '❌' : '✅'}</div>
          <h2 style={{ margin: '10px 0 4px', fontSize: 22, fontWeight: 800 }}>
            {isRejected ? 'Order Rejected' : 'Order Placed!'}
          </h2>
          <p style={{ color: '#475569', margin: '0 0 18px', fontSize: 14, fontWeight: 600 }}>
            {store?.name}{tableName ? ` · Table ${tableName}` : ''}
          </p>

          <div style={s.orderBadge}>
            <div><strong>Order ID:</strong> {confirmation.displayId}</div>
            <div><strong>Status:</strong> <span style={{ color: isRejected ? '#dc2626' : '#059669', fontWeight: 800 }}>{confirmation.status}</span></div>
            <div><strong>Total:</strong> ₹{Number(confirmation.totalAmount || 0).toFixed(2)}</div>
          </div>

          {!isRejected && (
            <div style={s.stepRow}>
              {STATUS_STEPS.map((step, idx) => {
                const reached = activeStepIdx >= idx;
                return (
                  <div key={step} style={s.stepItem}>
                    <div style={{ ...s.stepDot, background: reached ? '#059669' : '#cbd5e1' }} />
                    <span style={{ fontSize: 10.5, fontWeight: reached ? 800 : 600, color: reached ? '#065f46' : '#64748b' }}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <button type="button" style={s.primaryBtn} onClick={() => setConfirmation(null)}>
            Order More Items
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={s.page}>
      <header style={s.header}>
        <div style={s.headerInner}>
          <h1 style={s.title}>{store?.name}</h1>
          {store?.branchName && <div style={s.branch}>{store.branchName}</div>}
          {store?.address && <p style={s.sub}>📍 {store.address}</p>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {tableName && <span style={s.tableBadge}>🪑 Table {tableName}</span>}
            {store?.phone && (
              <a href={`tel:${store.phone}`} style={s.phoneBadge}>
                📞 {store.phone}
              </a>
            )}
          </div>
        </div>
      </header>

      <div style={s.container}>
        <div style={s.controls}>
          <input
            style={s.search}
            placeholder="🔍 Search dishes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div style={s.cats}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  ...s.catBtn,
                  ...(selectedCategory === cat ? s.catBtnActive : {})
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {error && <div style={s.errBox}>{error}</div>}

        <div style={s.list}>
          {filteredMenu.length === 0 ? (
            <div style={s.empty}>No dishes available right now.</div>
          ) : (
            filteredMenu.map((item) => {
              const qty = cart[item.id] || 0;
              return (
                <div key={item.id} style={s.itemCard}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={s.itemCat}>{item.category || 'Main Course'}</div>
                    <div style={s.itemName}>{item.itemName}</div>
                    <div style={s.itemPrice}>₹{Number(item.unitPrice || 0).toFixed(2)}</div>
                  </div>
                  {qty === 0 ? (
                    <button type="button" style={s.addBtn} onClick={() => changeQty(item.id, 1)}>
                      ADD
                    </button>
                  ) : (
                    <div style={s.qtyBox}>
                      <button type="button" style={s.qtyBtn} onClick={() => changeQty(item.id, -1)}>−</button>
                      <span style={{ fontWeight: 800, minWidth: 22, textAlign: 'center', fontSize: 14 }}>{qty}</span>
                      <button type="button" style={s.qtyBtn} onClick={() => changeQty(item.id, 1)}>+</button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {totalCount > 0 && !showCheckout && (
        <div style={s.stickyBar}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{totalCount} item{totalCount > 1 ? 's' : ''}</div>
            <div style={{ fontSize: 12.5, opacity: 0.9 }}>
              ₹{estimatedTotal.toFixed(2)} {taxRate > 0 ? `(incl. ${taxRate}% tax)` : ''}
            </div>
          </div>
          <button type="button" style={s.checkoutBtn} onClick={() => setShowCheckout(true)}>
            View Cart & Order →
          </button>
        </div>
      )}

      {showCheckout && (
        <div style={s.overlay} onClick={() => setShowCheckout(false)}>
          <form style={s.sheet} onSubmit={handlePlaceOrder} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                Confirm Order ({totalCount} item{totalCount > 1 ? 's' : ''})
              </h3>
              <button type="button" style={s.closeBtn} onClick={() => setShowCheckout(false)}>✕</button>
            </div>

            <div style={s.cartSummaryBox}>
              {cartItems.map((it) => (
                <div key={it.id} style={s.summaryRow}>
                  <span>{it.qty}x {it.itemName}</span>
                  <strong>₹{(Number(it.unitPrice) * it.qty).toFixed(2)}</strong>
                </div>
              ))}
              <div style={{ borderTop: '1px dashed #cbd5e1', marginTop: 8, paddingTop: 8, fontSize: 13 }}>
                <div style={s.summaryRow}><span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
                {taxRate > 0 && (
                  <div style={s.summaryRow}><span>Tax ({taxRate}%)</span><span>₹{estimatedTax.toFixed(2)}</span></div>
                )}
                <div style={{ ...s.summaryRow, fontSize: 15, fontWeight: 800, color: '#047857', marginTop: 4 }}>
                  <span>Total</span>
                  <span>₹{estimatedTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {!tableName && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                {['Takeaway', 'Delivery'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrderType(type)}
                    style={{ ...s.typeBtn, ...(orderType === type ? s.catBtnActive : {}) }}
                  >
                    {type}
                  </button>
                ))}
              </div>
            )}

            <input
              style={s.input}
              placeholder="Your Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
            />
            <input
              style={s.input}
              type="tel"
              placeholder="Phone Number *"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              required
            />
            {orderType === 'Delivery' && !tableName && (
              <textarea
                style={{ ...s.input, height: 60, resize: 'none' }}
                placeholder="Delivery Address *"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                required
              />
            )}
            <input
              style={s.input}
              placeholder="Cooking instructions (optional)"
              value={customerRequest}
              onChange={(e) => setCustomerRequest(e.target.value)}
            />

            <button type="submit" disabled={submitting} style={s.primaryBtn}>
              {submitting ? 'Placing Order...' : `Place Order · ₹${estimatedTotal.toFixed(2)}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

const s = {
  page: { minHeight: '100vh', background: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#0f172a', paddingBottom: 100 },
  center: { minHeight: '100vh', display: 'grid', placeItems: 'center', fontWeight: 700, color: '#475569', padding: 20, background: '#f8fafc' },
  errorCard: { background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 18, padding: 28, textAlign: 'center', maxWidth: 360 },
  header: { background: 'linear-gradient(135deg, #047857, #059669)', color: '#fff', padding: '20px 16px' },
  headerInner: { maxWidth: 680, margin: '0 auto' },
  title: { margin: 0, fontSize: 22, fontWeight: 800 },
  branch: { fontSize: 13, fontWeight: 700, opacity: 0.92, marginTop: 2 },
  sub: { margin: '6px 0 0', fontSize: 12.5, opacity: 0.9, lineHeight: 1.4 },
  tableBadge: { display: 'inline-block', background: '#fff', color: '#065f46', padding: '4px 11px', borderRadius: 999, fontSize: 12, fontWeight: 800 },
  phoneBadge: { display: 'inline-block', background: 'rgba(255,255,255,0.18)', color: '#fff', textDecoration: 'none', padding: '4px 11px', borderRadius: 999, fontSize: 12, fontWeight: 700 },
  container: { maxWidth: 680, margin: '0 auto' },
  controls: { padding: '14px 16px 4px' },
  search: { width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: '1.5px solid #cbd5e1', fontSize: 14, background: '#fff', color: '#0f172a', marginBottom: 10 },
  cats: { display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8 },
  catBtn: { border: '1.5px solid #cbd5e1', background: '#fff', color: '#334155', padding: '7px 14px', borderRadius: 999, fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', cursor: 'pointer' },
  catBtnActive: { background: '#059669', color: '#fff', borderColor: '#059669' },
  errBox: { margin: '8px 16px', padding: 10, background: '#fef2f2', color: '#991b1b', border: '1.5px solid #fca5a5', borderRadius: 10, fontSize: 13, fontWeight: 700 },
  list: { padding: '8px 16px', display: 'flex', flexDirection: 'column', gap: 10 },
  empty: { padding: 40, textAlign: 'center', color: '#64748b', fontWeight: 700 },
  itemCard: { background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 14, padding: 14, display: 'flex', alignItems: 'center', gap: 12 },
  itemCat: { fontSize: 10.5, fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.04em' },
  itemName: { fontSize: 15.5, fontWeight: 800, marginTop: 2 },
  itemPrice: { fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 6 },
  addBtn: { background: '#ecfdf5', color: '#047857', border: '1.5px solid #10b981', borderRadius: 10, padding: '8px 18px', fontWeight: 800, cursor: 'pointer' },
  qtyBox: { display: 'flex', alignItems: 'center', gap: 6, background: '#ecfdf5', border: '1.5px solid #10b981', borderRadius: 10, padding: '4px 6px' },
  qtyBtn: { border: 'none', background: '#059669', color: '#fff', width: 28, height: 28, borderRadius: 8, fontWeight: 800, cursor: 'pointer', fontSize: 16 },
  stickyBar: { position: 'fixed', bottom: 12, left: 12, right: 12, maxWidth: 648, margin: '0 auto', background: '#0f172a', color: '#fff', borderRadius: 16, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.25)', zIndex: 50 },
  checkoutBtn: { background: '#10b981', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 16px', fontWeight: 800, cursor: 'pointer', fontSize: 13.5 },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 },
  sheet: { width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto', background: '#fff', borderRadius: '20px 20px 0 0', padding: 20, boxSizing: 'border-box' },
  closeBtn: { border: 'none', background: '#f1f5f9', width: 32, height: 32, borderRadius: '50%', fontWeight: 800, cursor: 'pointer' },
  cartSummaryBox: { background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 12, padding: 12, marginBottom: 12 },
  summaryRow: { display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4, fontSize: 13.5 },
  typeBtn: { flex: 1, border: '1.5px solid #cbd5e1', background: '#fff', color: '#334155', padding: 9, borderRadius: 10, fontWeight: 800, cursor: 'pointer' },
  input: { width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 10, border: '1.5px solid #cbd5e1', marginBottom: 10, fontSize: 14, color: '#0f172a', background: '#fff' },
  primaryBtn: { width: '100%', background: '#059669', color: '#fff', border: 'none', borderRadius: 12, padding: 13, fontWeight: 800, fontSize: 15, cursor: 'pointer' },
  confirmCard: { maxWidth: 420, margin: '48px auto', background: '#fff', borderRadius: 20, padding: 26, textAlign: 'center', border: '1.5px solid #e2e8f0', boxShadow: '0 10px 30px rgba(15,23,42,0.08)' },
  orderBadge: { background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 18, lineHeight: 1.9, fontSize: 14 },
  stepRow: { display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 20, padding: '8px 4px' },
  stepItem: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flex: 1 },
  stepDot: { width: 12, height: 12, borderRadius: '50%' }
};
