import React, { useState, useEffect } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const PAYMENT_METHODS = [
  { id: 'Cash', label: 'Cash', icon: '💵' },
  { id: 'UPI', label: 'UPI', icon: '📱' },
  { id: 'Card', label: 'Card', icon: '💳' }
];

export default function CounterPOS() {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const [orderType, setOrderType] = useState(null); // 'Dine-In' or 'Takeaway'

  const [menuItems, setMenuItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState([]);

  // Full-page billing view
  const [showBilling, setShowBilling] = useState(false);

  // Receipt Configuration state synced with Settings Module
  const [receiptConfig, setReceiptConfig] = useState({
    restaurantName: 'LINGA FOODS',
    branchName: 'Wonghikal',
    headerText: 'Linga Foods - Wonghikal',
    address: 'LINGA FOODS, No. 1540, Vellore Main Road, Wonghikal, Tiruvannamalai, Tamil Nadu 606604',
    phone: '91234400635',
    email: '',
    gstin: '37AAFP4128L1ZI',
    fssai: 'FSSAI: 22426260001195',
    footerText: 'Thank You For Visiting Us!',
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

  // Customer Modal State
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [savedCustomers, setSavedCustomers] = useState([]);
  const [recentSearchQuery, setRecentSearchQuery] = useState('');

  // Payment & Split Payment State (lives on the billing page)
  const [tipAmount, setTipAmount] = useState(0);
  const [splitPayment, setSplitPayment] = useState(false);

  const [pay1Method, setPay1Method] = useState('Cash');
  const [pay1Amount, setPay1Amount] = useState('');
  const [pay1CashReceived, setPay1CashReceived] = useState('');
  const [pay1Ref, setPay1Ref] = useState('');
  const [pay1Note, setPay1Note] = useState('');

  const [pay2Method, setPay2Method] = useState('Card');
  const [pay2CashReceived, setPay2CashReceived] = useState('');
  const [pay2Ref, setPay2Ref] = useState('');
  const [pay2Note, setPay2Note] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCompletedOrder, setLastCompletedOrder] = useState(null);

  useEffect(() => {
    const userEmail = localStorage.getItem('userEmail') || '';

    // Fetch Restaurant Profile to load receiptConfig & tax rules
    fetch(`${API_BASE_URL}/api/v1/restaurants/email/${userEmail}`)
      .then(res => res.json())
      .then(data => {
        if (data && data.receiptConfig) {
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
      })
      .catch(err => console.log('Profile fetch error:', err));

    // Fetch Menu synced with account & tax mapping
    fetch(`${API_BASE_URL}/api/v1/menu?email=${userEmail}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const storedTaxMap = JSON.parse(localStorage.getItem(`itemTaxMap_${userEmail}`) || '{}');
          const normalized = data.map((item, idx) => {
            const rawPrice = item.price ?? item.itemPrice ?? item.cost ?? item.rate ?? item.amount ?? item.unitPrice ?? 0;
            const parsedPrice = Number(rawPrice);
            const taxGroupName = item.taxGroup || storedTaxMap[item.id] || storedTaxMap[item.itemName] || 'Standard Restaurant (5%)';

            let taxRate = 5;
            const match = taxGroupName.match(/\((\d+)%\)/);
            if (match && match[1]) {
              taxRate = Number(match[1]);
            }

            const rawName = item.name || item.itemName || item.dishName || item.title || t('posUnnamedItem');
            const localizedName = getLocalizedField(item, 'itemName') || getLocalizedField(item, 'name') || rawName;
            const rawCat = item.category || item.foodType || item.menuType || 'Dishes';
            const localizedCat = getLocalizedField(item, 'category') || rawCat;

            return {
              ...item,
              id: item.id || item.menuId || idx,
              name: localizedName,
              rawName,
              price: isNaN(parsedPrice) ? 0 : parsedPrice,
              category: localizedCat,
              rawCategory: rawCat,
              taxGroup: taxGroupName,
              taxRate: taxRate
            };
          });
          setMenuItems(normalized);
        }
      })
      .catch(err => console.log('Menu fetch error:', err));

    // Fetch Customers strictly isolated by account email
    fetch(`${API_BASE_URL}/api/v1/customers?email=${userEmail}`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setSavedCustomers(data); })
      .catch(err => console.log('Customers fetch error:', err));
  }, [getLocalizedField, t]);

  const openCustomerModal = () => {
    setRecentSearchQuery('');
    setShowAddForm(false);
    setShowCustomerModal(true);
  };

  const handleSelectExistingCustomer = (c) => {
    setCustomerPhone(c.customerPhone || '');
    setCustomerName(c.customerName || '');
    setShowCustomerModal(false);
  };

  const handleClearCustomer = () => {
    setCustomerPhone('');
    setCustomerName('');
    setShowCustomerModal(false);
  };

  const handleStartAddCustomer = () => {
    const q = recentSearchQuery.trim();
    const looksLikePhone = q && /^[0-9+\-\s]+$/.test(q);
    setNewCustPhone(looksLikePhone ? q : '');
    setNewCustName(q && !looksLikePhone ? q : '');
    setShowAddForm(true);
  };

  // Both name and phone are optional
  const handleSaveCustomerProfile = (e) => {
    e.preventDefault();
    const name = newCustName.trim();
    const phone = newCustPhone.trim();

    if (!name && !phone) {
      setShowAddForm(false);
      setShowCustomerModal(false);
      return;
    }

    const userEmail = localStorage.getItem('userEmail') || '';
    const custObj = {
      customerName: name,
      customerPhone: phone,
      whatsappNumber: phone,
      restaurantEmail: userEmail
    };

    fetch(`${API_BASE_URL}/api/v1/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(custObj)
    }).catch(err => console.log('Customer save error:', err));

    if (!phone || !savedCustomers.some(c => c.customerPhone === phone)) {
      setSavedCustomers([custObj, ...savedCustomers]);
    }
    setCustomerName(name);
    setCustomerPhone(phone);
    setNewCustName('');
    setNewCustPhone('');
    setShowAddForm(false);
    setShowCustomerModal(false);
  };

  const handleAddToCart = (item) => {
    const itemId = item.id || item.menuId;
    const itemName = item.name || item.itemName;
    const itemPrice = item.unitPrice || item.price;
    const taxRate = item.taxRate ?? 5;
    const taxGroup = item.taxGroup || 'Standard Restaurant (5%)';

    const existing = cart.find(i => i.id === itemId);
    if (existing) {
      setCart(cart.map(i => i.id === itemId ? { ...i, qty: i.qty + 1 } : i));
    } else {
      setCart([...cart, { id: itemId, name: itemName, price: itemPrice, taxRate, taxGroup, qty: 1, note: '' }]);
    }
  };

  const handleUpdateQty = (id, delta) => {
    setCart(cart.map(i => {
      if (i.id === id) {
        const newQty = i.qty + delta;
        return newQty > 0 ? { ...i, qty: newQty } : null;
      }
      return i;
    }).filter(Boolean));
  };

  const handleUpdateItemNote = (id, note) => {
    setCart(cart.map(i => (i.id === id ? { ...i, note } : i)));
  };

  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);
  const tax = cart.reduce((acc, item) => acc + ((item.price * item.qty * item.taxRate) / 100), 0);
  const totalAmount = Math.round(subtotal + tax);
  const numericTip = Math.max(0, Number(tipAmount) || 0);
  const grandTotal = Number((totalAmount + numericTip).toFixed(2));

  const pay1Collect = splitPayment
    ? Math.min(grandTotal, Math.max(0, Number(pay1Amount) || 0))
    : grandTotal;
  const pay2Collect = splitPayment
    ? Math.max(0, Number((grandTotal - pay1Collect).toFixed(2)))
    : 0;

  // POS -> Billing page
  const handleProceedToBilling = () => {
    if (cart.length === 0) return alert(t('posCartEmptyAlert'));
    setShowBilling(true);
  };

  const handleCheckout = () => {
    if (cart.length === 0) return alert(t('posCartEmptyAlert'));

    setIsSubmitting(true);
    const userEmail = localStorage.getItem('userEmail') || '';
    const istTimestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    const p1Details = [
      `${translateDbValue(pay1Method)} (₹${pay1Collect.toFixed(2)})`,
      pay1Ref.trim() ? `Ref: ${pay1Ref.trim()}` : ''
    ].filter(Boolean).join(' ');

    const p2Details = [
      `${translateDbValue(pay2Method)} (₹${pay2Collect.toFixed(2)})`,
      pay2Ref.trim() ? `Ref: ${pay2Ref.trim()}` : ''
    ].filter(Boolean).join(' ');

    const finalPaymentDescription = splitPayment
      ? `${t('posSplitPrefix')}: ${p1Details} + ${p2Details}`
      : p1Details;

    const addressLabel = orderType === 'Dine-In' ? t('posDineInCounterService') : t('posTakeawayCounter');

    const orderPayload = {
      displayId: `#POS-${Math.floor(1000 + Math.random() * 9000)}`,
      tokenNumber: Math.floor(100 + Math.random() * 900),
      restaurantEmail: userEmail,
      customerName: customerName || '',
      customerPhone: customerPhone || '',
      customerEmail: '',
      orderType: orderType,
      channel: 'COUNTER',
      deliveryAddress: addressLabel,
      customerRequest: [pay1Note.trim(), pay2Note.trim()].filter(Boolean).join(' | '),
      paymentMethod: finalPaymentDescription,
      paymentStatus: 'PAID',
      status: 'Preparing',
      subtotal: subtotal,
      totalTax: tax,
      tipAmount: numericTip,
      totalAmount: grandTotal,
      timestamp: istTimestamp,
      items: cart.map(item => ({
        itemName: item.name,
        quantity: item.qty,
        unitPrice: item.price,
        taxRate: item.taxRate,
        taxGroup: item.taxGroup,
        itemDescription: (item.note || '').trim()
      }))
    };

    fetch(`${API_BASE_URL}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderPayload)
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to save order');
        return res.json();
      })
      .then(data => {
        setIsSubmitting(false);
        setShowBilling(false);
        setLastCompletedOrder({ ...orderPayload, id: data.displayId || orderPayload.displayId });
      })
      .catch(err => {
        console.error('Order save error:', err);
        setIsSubmitting(false);
        setShowBilling(false);
        setLastCompletedOrder({ ...orderPayload, id: orderPayload.displayId });
      });
  };

  // Leaves the receipt page and resets everything back to the mode selector
  const handleExitReceipt = () => {
    setLastCompletedOrder(null);
    setShowBilling(false);
    setCart([]);
    setCustomerPhone('');
    setCustomerName('');
    setOrderType(null);
    setTipAmount(0);
    setSplitPayment(false);
    setPay1Method('Cash');
    setPay1Amount('');
    setPay1CashReceived('');
    setPay1Ref('');
    setPay1Note('');
    setPay2Method('Card');
    setPay2CashReceived('');
    setPay2Ref('');
    setPay2Note('');
  };

  const isFieldOn = (key, defVal = true) => {
    if (receiptConfig.toggles && receiptConfig.toggles[key] !== undefined) {
      return receiptConfig.toggles[key];
    }
    return receiptConfig[key] !== undefined ? receiptConfig[key] : defVal;
  };

  const receiptFooter = receiptConfig.footerText || receiptConfig.footerNote || '';

  const handlePrintReceipt = () => {
    if (!lastCompletedOrder) return;

    const printWindow = window.open('', '_blank', 'width=450,height=600');
    if (!printWindow) {
      alert(t('popupBlockedToast'));
      return;
    }

    const itemsHtml = lastCompletedOrder.items.map(it => `
      <div style="margin-bottom: 6px;">
        <div style="display: flex; justify-content: space-between; font-weight: bold;">
          <span>${it.quantity}x ${it.itemName}</span>
          <span>₹${(it.unitPrice * it.quantity).toFixed(2)}</span>
        </div>
        ${isFieldOn('itemRate', true) ? `<div style="font-size: 9px; color: #555;">${t('receiptRate')}: ₹${it.unitPrice} ${t('posEach')}</div>` : ''}
        ${isFieldOn('itemNotes', true) && it.itemDescription ? `<div style="font-size: 9px; color: #b45309; font-style: italic;"> • ${it.itemDescription}</div>` : ''}
      </div>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>${t('receiptTitlePrefix')} - ${lastCompletedOrder.id}</title>
          <style>
            body { font-family: monospace; padding: 16px; color: #000; background: #fff; width: ${receiptConfig.paperSize === '58mm' ? '58mm' : '80mm'}; margin: 0 auto; font-size: ${receiptConfig.density === 'Compact' ? '10px' : '12px'}; line-height: 1.4; }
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
          ${isFieldOn('tokenNumber', true) && lastCompletedOrder.tokenNumber ? `<div class="center" style="font-size: 12px; font-weight: bold; margin-bottom: 4px;">${t('posTokenLabel')}: #${lastCompletedOrder.tokenNumber}</div>` : ''}
          ${isFieldOn('invoiceNo', true) ? `<div><strong>${t('receiptNo')}:</strong> ${lastCompletedOrder.id}</div>` : ''}
          ${isFieldOn('orderId', true) ? `<div><strong>${t('receiptOrderId')}:</strong> ${lastCompletedOrder.id}</div>` : ''}
          ${isFieldOn('orderType', true) ? `<div><strong>${t('receiptType')}:</strong> ${translateDbValue(lastCompletedOrder.orderType)} (${lastCompletedOrder.deliveryAddress || ''})</div>` : ''}
          ${isFieldOn('dateAndTime', true) ? `<div><strong>${t('receiptDate')}:</strong> ${lastCompletedOrder.timestamp}</div>` : ''}
          ${isFieldOn('customerName', true) && lastCompletedOrder.customerName ? `<div><strong>${t('receiptCustomer')}:</strong> ${lastCompletedOrder.customerName}</div>` : ''}
          ${isFieldOn('customerMobile', true) && lastCompletedOrder.customerPhone ? `<div><strong>${t('receiptMobile')}:</strong> ${lastCompletedOrder.customerPhone}</div>` : ''}

          <div class="line"></div>
          <div class="bold" style="margin-bottom: 6px;">${t('receiptItemsHeading')}:</div>
          ${itemsHtml}

          <div class="line"></div>
          <div class="flex"><span>${t('subtotal')}:</span><span>₹${lastCompletedOrder.subtotal.toFixed(2)}</span></div>
          ${isFieldOn('discount', true) && lastCompletedOrder.discount ? `<div class="flex"><span>${t('discount')}:</span><span>-₹${Number(lastCompletedOrder.discount).toFixed(2)}</span></div>` : ''}

          ${isFieldOn('totalTax', true) && !isFieldOn('taxBreakdown', true) ? `<div class="flex"><span>${t('totalTax')}:</span><span>₹${lastCompletedOrder.totalTax.toFixed(2)}</span></div>` : ''}
          ${isFieldOn('totalTax', true) && isFieldOn('taxBreakdown', true) ? `
            <div class="flex"><span>CGST (2.5%):</span><span>₹${(lastCompletedOrder.totalTax / 2).toFixed(2)}</span></div>
            <div class="flex"><span>SGST (2.5%):</span><span>₹${(lastCompletedOrder.totalTax / 2).toFixed(2)}</span></div>
          ` : ''}
          ${lastCompletedOrder.tipAmount > 0 ? `<div class="flex"><span>Tip:</span><span>₹${Number(lastCompletedOrder.tipAmount).toFixed(2)}</span></div>` : ''}

          <div class="flex bold" style="font-size: 13px; margin-top: 6px;"><span>${t('totalUpper')}:</span><span>₹${Number(lastCompletedOrder.totalAmount).toFixed(2)}</span></div>

          <div class="line"></div>
          ${isFieldOn('paymentMethod', true) ? `<div><strong>${t('receiptPayment')}:</strong> ${lastCompletedOrder.paymentMethod}</div>` : ''}

          <div class="line"></div>
          ${isFieldOn('footerText', true) && receiptFooter ? `<div class="center" style="font-size: 10px; white-space: pre-line; margin-top: 6px;">${receiptFooter}</div>` : ''}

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

  const filteredMenu = menuItems.filter(item => {
    const isLive = (item.status || 'LIVE') === 'LIVE';
    const name = item.name || item.itemName || '';
    const rawName = item.rawName || '';
    const cat = item.category || '';
    const rawCat = item.rawCategory || '';
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      name.toLowerCase().includes(q) ||
      rawName.toLowerCase().includes(q) ||
      cat.toLowerCase().includes(q) ||
      rawCat.toLowerCase().includes(q);
    return isLive && matchesSearch;
  });

  // Customer popup: search + always-visible "+ Add New Customer"
  const customerLabel = customerName || customerPhone;
  const searchQ = recentSearchQuery.trim().toLowerCase();
  const customerResults = savedCustomers.filter(c =>
    !searchQ ||
    (c.customerName || '').toLowerCase().includes(searchQ) ||
    (c.customerPhone || '').toLowerCase().includes(searchQ)
  );

  const customerModal = showCustomerModal && (
    <div className="cp-overlay" onClick={() => setShowCustomerModal(false)}>
      <div className="cp-modal" onClick={e => e.stopPropagation()}>
        <div className="cp-modal-head">
          <button
            onClick={() => (showAddForm ? setShowAddForm(false) : setShowCustomerModal(false))}
            className="cp-back-btn cp-back-light"
          >
            ← Back
          </button>
          <h3 className="cp-modal-title">{showAddForm ? 'Add New Customer' : 'Select Customer'}</h3>
          <button onClick={() => setShowCustomerModal(false)} className="cp-close-x">✕</button>
        </div>

        {!showAddForm ? (
          <>
            <input
              className="cp-input"
              placeholder="🔍 Search by name or phone"
              value={recentSearchQuery}
              onChange={e => setRecentSearchQuery(e.target.value)}
              autoFocus
            />

            <button onClick={handleStartAddCustomer} className="cp-save-btn cp-add-cust-top">
              + Add New Customer
            </button>

            {customerResults.length > 0 ? (
              <div className="cp-recent-list cp-result-list">
                {customerResults.slice(0, 50).map((c, idx) => (
                  <div key={c.customerPhone || idx} onClick={() => handleSelectExistingCustomer(c)} className="cp-recent-row">
                    <div className="cp-recent-info">
                      <div className="cp-recent-name">{c.customerName || c.customerPhone}</div>
                      <div className="cp-recent-phone">{c.customerPhone}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="cp-notfound">
                <div className="cp-notfound-text">No customer found</div>
              </div>
            )}

            {(customerPhone || customerName) && (
              <button onClick={handleClearCustomer} className="cp-new-btn cp-remove-cust">
                Remove selected customer
              </button>
            )}
          </>
        ) : (
          <form onSubmit={handleSaveCustomerProfile} className="cp-form">
            <label className="cp-label">Customer Name (optional)</label>
            <input
              className="cp-input"
              placeholder={t('posFullNamePlaceholder')}
              value={newCustName}
              onChange={e => setNewCustName(e.target.value)}
              autoFocus
            />

            <label className="cp-label">Phone Number (optional)</label>
            <input
              className="cp-input"
              placeholder={t('posTenDigitMobile')}
              value={newCustPhone}
              onChange={e => setNewCustPhone(e.target.value)}
            />

            <button type="submit" className="cp-save-btn">{t('posSaveApplyProfileBtn')}</button>
          </form>
        )}
      </div>
    </div>
  );

  // ===================== MODE SELECTOR =====================
  if (!orderType) {
    return (
      <div className="cp-select">
        <style>{css}</style>
        <div className="cp-select-card">
          <div className="cp-select-icon">🍽️</div>
          <h2 className="cp-select-title">{t('posWorkstationTitle')}</h2>
          <p className="cp-select-sub">{t('posSelectChannelSub')}</p>

          <div className="cp-mode-row">
            <div onClick={() => setOrderType('Dine-In')} className="cp-mode">
              <span className="cp-mode-icon">🪑</span>
              <div className="cp-mode-name">{t('posDineInMode')}</div>
              <div className="cp-mode-sub">{t('posTableServiceCounter')}</div>
            </div>

            <div onClick={() => setOrderType('Takeaway')} className="cp-mode is-takeaway">
              <span className="cp-mode-icon">🛍️</span>
              <div className="cp-mode-name">{t('posTakeawayMode')}</div>
              <div className="cp-mode-sub">{t('posCounterParcelPickup')}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===================== RECEIPT (full page) =====================
  if (lastCompletedOrder) {
    return (
      <div className="cp cp-page">
        <style>{css}</style>

        <div className="cp-page-head">
          <div className="cp-page-head-left">
            <button onClick={handleExitReceipt} className="cp-back-btn">← Back</button>
            <h2 className="cp-title">🧾 {t('receiptOrderId')}: {lastCompletedOrder.id}</h2>
          </div>
        </div>

        <div className="cp-page-body">
          <div className="cp-panel cp-receipt-panel">
            <div className="cp-receipt-head">
              <h3 className="cp-receipt-name">{receiptConfig.restaurantName}</h3>
              <div className="cp-receipt-header-text">{receiptConfig.headerText}</div>
              <div className="cp-receipt-address">{receiptConfig.address}</div>
              <div className="cp-receipt-id">
                {t('receiptOrderId')}: {lastCompletedOrder.id} · {lastCompletedOrder.timestamp}
              </div>
            </div>

            <div className="cp-receipt-info">
              {(lastCompletedOrder.customerName || lastCompletedOrder.customerPhone) && (
                <div><strong>{t('receiptCustomer')}:</strong> {lastCompletedOrder.customerName}{lastCompletedOrder.customerPhone ? ` (${lastCompletedOrder.customerPhone})` : ''}</div>
              )}
              <div><strong>{t('posFulfillmentLabel')}:</strong> {translateDbValue(lastCompletedOrder.orderType)} ({lastCompletedOrder.deliveryAddress})</div>
              <div><strong>{t('receiptPayment')}:</strong> {lastCompletedOrder.paymentMethod}</div>
              {lastCompletedOrder.customerRequest && (
                <div><strong>{t('receiptNote')}:</strong> <span className="cp-receipt-note">{lastCompletedOrder.customerRequest}</span></div>
              )}
            </div>

            <div className="cp-receipt-items">
              {lastCompletedOrder.items.map((it, idx) => (
                <div key={idx} className="cp-receipt-item-wrap">
                  <div className="cp-receipt-item">
                    <span>{it.quantity}x {it.itemName}</span>
                    <span>₹{it.unitPrice * it.quantity}</span>
                  </div>
                  {it.itemDescription && (
                    <div className="cp-receipt-item-note">• {it.itemDescription}</div>
                  )}
                </div>
              ))}
            </div>

            <div className="cp-receipt-sum">
              <span>{t('subtotal')}:</span>
              <span>₹{lastCompletedOrder.subtotal.toFixed(2)}</span>
            </div>
            <div className="cp-receipt-sum cp-receipt-sum-tax">
              <span>{t('totalTax')}:</span>
              <span>₹{lastCompletedOrder.totalTax.toFixed(2)}</span>
            </div>
            {lastCompletedOrder.tipAmount > 0 && (
              <div className="cp-receipt-sum">
                <span>Tip:</span>
                <span>₹{Number(lastCompletedOrder.tipAmount).toFixed(2)}</span>
              </div>
            )}
            <div className="cp-receipt-total">
              <span>{t('posTotalAmount')}:</span>
              <span className="cp-green">₹{Number(lastCompletedOrder.totalAmount).toFixed(2)}</span>
            </div>

            <div className="cp-btn-row">
              <button onClick={handlePrintReceipt} className="cp-print-btn">
                🖨️ {t('posPrintDownloadBillBtn')}
              </button>
              <button onClick={handleExitReceipt} className="cp-done-btn">
                {t('tbDoneBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===================== BILLING (full page) =====================
  if (showBilling) {
    const pay1CashNum = Number(pay1CashReceived) || 0;
    const pay1Change = pay1CashNum > pay1Collect ? pay1CashNum - pay1Collect : 0;

    const pay2CashNum = Number(pay2CashReceived) || 0;
    const pay2Change = pay2CashNum > pay2Collect ? pay2CashNum - pay2Collect : 0;

    return (
      <div className="cp cp-page">
        <style>{css}</style>

        <div className="cp-page-head">
          <div className="cp-page-head-left">
            <button onClick={() => setShowBilling(false)} className="cp-back-btn">← Back to Order</button>
            <h2 className="cp-title">Billing ({translateDbValue(orderType)})</h2>
          </div>
          <button onClick={openCustomerModal} className={`cp-customer-btn ${customerLabel ? 'has-customer' : ''}`}>
            {customerLabel ? `👤 ${customerLabel}` : `+ ${t('posAddCustomerBtn')}`}
          </button>
        </div>

        <div className="cp-page-body">
          <div className="cp-bill-grid">
            {/* Left: Current Bill */}
            <div className="cp-panel">
              <h3 className="cp-panel-title">{t('posCurrentBill')}</h3>

              <div className="cp-bill-list">
                {cart.map(item => (
                  <div key={item.id} className="cp-bill-row">
                    <div className="cp-bill-main">
                      <div className="cp-cart-name">{item.name} <span className="cp-bill-qty">x {item.qty}</span></div>
                      <div className="cp-cart-meta">₹{item.price} {t('posEach')}</div>
                      {item.note && <div className="cp-bill-item-note">📝 {item.note}</div>}
                    </div>
                    <div className="cp-cart-line">₹{item.price * item.qty}</div>
                  </div>
                ))}
              </div>

              <div className="cp-sum-row">
                <span>{t('subtotal')}</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="cp-sum-row cp-sum-tax">
                <span>{t('totalTax')}</span>
                <span>₹{tax.toFixed(2)}</span>
              </div>
              {numericTip > 0 && (
                <div className="cp-sum-row">
                  <span>Tip</span>
                  <span>₹{numericTip.toFixed(2)}</span>
                </div>
              )}
              <div className="cp-sum-total">
                <span>{t('posTotalAmount')}</span>
                <span className="cp-green">₹{grandTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Right: Payment Slip */}
            <div className="cp-pay-stack">
              {/* Tip Card */}
              <div className="cp-slip-card">
                <div className="cp-slip-label">TIP (OPTIONAL)</div>
                <div className="cp-tip-row">
                  {[0, 20, 50, 100].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTipAmount(val)}
                      className={`cp-tip-btn ${numericTip === val ? 'is-active' : ''}`}
                    >
                      {val === 0 ? 'No tip' : `₹${val}`}
                    </button>
                  ))}
                  <div className="cp-tip-custom">
                    <span>₹</span>
                    <input
                      type="number"
                      min="0"
                      value={tipAmount}
                      onChange={e => setTipAmount(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
              </div>

              {/* Split Payment Toggle Card */}
              <div className="cp-slip-card cp-split-toggle-card">
                <div>
                  <div className="cp-split-title">{t('posSplitPaymentTitle')}</div>
                  <div className="cp-split-sub">{t('posSplitPaymentSub')}</div>
                </div>
                <label className="cp-switch">
                  <input
                    type="checkbox"
                    checked={splitPayment}
                    onChange={e => {
                      const checked = e.target.checked;
                      setSplitPayment(checked);
                      if (checked && !pay1Amount) {
                        setPay1Amount('');
                      }
                    }}
                  />
                  <span className="cp-slider" />
                </label>
              </div>

              {/* Payment 1 Card */}
              <div className="cp-slip-card">
                <div className="cp-slip-head">
                  <span className="cp-slip-label">{splitPayment ? 'PAYMENT 1' : 'PAYMENT METHOD'}</span>
                </div>

                <div className="cp-method-grid">
                  {PAYMENT_METHODS.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPay1Method(m.id)}
                      className={`cp-method-tile ${pay1Method === m.id ? 'is-active' : ''}`}
                    >
                      <span className="cp-method-icon">{m.icon}</span>
                      <span>{translateDbValue(m.label)}</span>
                    </button>
                  ))}
                </div>

                {pay1Method === 'Cash' && (
                  <div className="cp-cash-section">
                    <div className="cp-field-sub">Cash received</div>
                    <div className="cp-cash-chips">
                      {[100, 500, 1000].map(amt => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setPay1CashReceived(String(amt))}
                          className={`cp-cash-chip ${Number(pay1CashReceived) === amt ? 'is-active' : ''}`}
                        >
                          ₹{amt}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPay1CashReceived(String(pay1Collect))}
                        className={`cp-cash-chip is-exact ${Number(pay1CashReceived) === pay1Collect && pay1Collect > 0 ? 'is-active' : ''}`}
                      >
                        Exact
                      </button>
                    </div>
                    <div className="cp-inline-input">
                      <span className="cp-prefix">₹</span>
                      <input
                        type="number"
                        min="0"
                        placeholder={`Amount received (due ₹${pay1Collect.toFixed(0)})`}
                        value={pay1CashReceived}
                        onChange={e => setPay1CashReceived(e.target.value)}
                      />
                    </div>
                    {pay1Change > 0 && (
                      <div className="cp-change-note">Change to return: <strong>₹{pay1Change.toFixed(2)}</strong></div>
                    )}
                  </div>
                )}

                {splitPayment && (
                  <div className="cp-form-row">
                    <span className="cp-form-row-label">Payment amount</span>
                    <div className="cp-inline-input">
                      <span className="cp-prefix">₹</span>
                      <input
                        type="number"
                        min="0"
                        max={grandTotal}
                        placeholder="Enter amount"
                        value={pay1Amount}
                        onChange={e => setPay1Amount(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {pay1Method !== 'Cash' && (
                  <>
                    <div className="cp-form-row">
                      <span className="cp-form-row-label">Txn / Auth #</span>
                      <input
                        className="cp-plain-input"
                        placeholder="Optional"
                        value={pay1Ref}
                        onChange={e => setPay1Ref(e.target.value)}
                      />
                    </div>
                    <div className="cp-form-row">
                      <span className="cp-form-row-label">Notes</span>
                      <input
                        className="cp-plain-input"
                        placeholder="Optional"
                        value={pay1Note}
                        onChange={e => setPay1Note(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="cp-collect-line">
                  Collecting <strong>₹{pay1Collect.toFixed(2)}</strong> via <strong>{pay1Method.toUpperCase()}</strong>
                </div>
              </div>

              {/* Payment 2 Card (only when Split is ON) */}
              {splitPayment && (
                <div className="cp-slip-card">
                  <div className="cp-slip-head">
                    <span className="cp-slip-label">PAYMENT 2</span>
                    <span className="cp-balance-badge">Balance · auto</span>
                  </div>

                  <div className="cp-method-grid">
                    {PAYMENT_METHODS.map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPay2Method(m.id)}
                        className={`cp-method-tile ${pay2Method === m.id ? 'is-active' : ''}`}
                      >
                        <span className="cp-method-icon">{m.icon}</span>
                        <span>{translateDbValue(m.label)}</span>
                      </button>
                    ))}
                  </div>

                  <div className="cp-form-row">
                    <span className="cp-form-row-label">Payment amount</span>
                    <input
                      className="cp-plain-input cp-readonly-input"
                      value={`₹${pay2Collect.toFixed(2)}`}
                      readOnly
                    />
                  </div>

                  {pay2Method === 'Cash' ? (
                    <div className="cp-cash-section">
                      <div className="cp-field-sub">Cash received</div>
                      <div className="cp-cash-chips">
                        {[100, 500, 1000].map(amt => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setPay2CashReceived(String(amt))}
                            className={`cp-cash-chip ${Number(pay2CashReceived) === amt ? 'is-active' : ''}`}
                          >
                            ₹{amt}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setPay2CashReceived(String(pay2Collect))}
                          className={`cp-cash-chip is-exact ${Number(pay2CashReceived) === pay2Collect && pay2Collect > 0 ? 'is-active' : ''}`}
                        >
                          Exact
                        </button>
                      </div>
                      <div className="cp-inline-input">
                        <span className="cp-prefix">₹</span>
                        <input
                          type="number"
                          min="0"
                          placeholder={`Amount received (due ₹${pay2Collect.toFixed(0)})`}
                          value={pay2CashReceived}
                          onChange={e => setPay2CashReceived(e.target.value)}
                        />
                      </div>
                      {pay2Change > 0 && (
                        <div className="cp-change-note">Change to return: <strong>₹{pay2Change.toFixed(2)}</strong></div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="cp-form-row">
                        <span className="cp-form-row-label">Txn / Auth #</span>
                        <input
                          className="cp-plain-input"
                          placeholder="Optional"
                          value={pay2Ref}
                          onChange={e => setPay2Ref(e.target.value)}
                        />
                      </div>
                      <div className="cp-form-row">
                        <span className="cp-form-row-label">Notes</span>
                        <input
                          className="cp-plain-input"
                          placeholder="Optional"
                          value={pay2Note}
                          onChange={e => setPay2Note(e.target.value)}
                        />
                      </div>
                    </>
                  )}

                  <div className="cp-collect-line">
                    Collecting <strong>₹{pay2Collect.toFixed(2)}</strong> via <strong>{pay2Method.toUpperCase()}</strong>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="cp-btn-row cp-btn-row-wrap">
                <button onClick={handleCheckout} disabled={isSubmitting} className="cp-checkout-btn">
                  {isSubmitting ? t('posProcessingDots') : t('posCompleteOrderPrintBtn')}
                </button>
                <button onClick={() => setShowBilling(false)} className="cp-new-btn">{t('cancelBtn')}</button>
              </div>
            </div>
          </div>
        </div>

        {customerModal}
      </div>
    );
  }

  // ===================== POS =====================
  return (
    <div className="cp">
      <style>{css}</style>

      {/* Main Counter POS Workspace */}
      <div className="cp-menu">
        <div className="cp-head">
          <div className="cp-head-left">
            <button onClick={() => setOrderType(null)} className="cp-back-btn">← Back</button>
            <div>
              <h2 className="cp-title">{t('navCounterPos')} ({translateDbValue(orderType)})</h2>
              <span className="cp-subtitle"><i className="cp-live" />{t('posLiveMenuTaxSynced')}</span>
            </div>
          </div>
          <div className="cp-head-tools">
            <input
              className="cp-search"
              placeholder={`🔍 ${t('posSearchDishesPlaceholder')}`}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Clean card grid (no tax chip on item boxes) */}
        <div className="cp-menu-scroll">
          {filteredMenu.length === 0 ? (
            <div className="cp-empty">
              <span className="cp-empty-icon">🍽️</span>
              {t('posNoLiveMenuItems')}
            </div>
          ) : (
            <div className="cp-grid">
              {filteredMenu.map(item => {
                const itemId = item.id || item.menuId;
                const itemName = item.name || item.itemName;
                const itemPrice = item.unitPrice || item.price;
                const cartItem = cart.find(i => i.id === itemId);

                return (
                  <div
                    key={itemId}
                    onClick={() => handleAddToCart(item)}
                    className={`cp-card ${cartItem ? 'is-in-cart' : ''}`}
                  >
                    <div className="cp-card-name">
                      {itemName}
                      {cartItem && <span className="cp-card-qty"> · {cartItem.qty}x</span>}
                    </div>
                    <div className="cp-card-bottom">
                      <span className="cp-card-price">₹{itemPrice}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Cart Sidebar */}
      <div className="cp-cart">
        <div className="cp-cart-head">
          <h3 className="cp-cart-title">{t('posCurrentBill')}</h3>
          <button
            onClick={openCustomerModal}
            className={`cp-customer-btn ${customerLabel ? 'has-customer' : ''}`}
          >
            {customerLabel ? `👤 ${customerLabel}` : `+ ${t('posAddCustomerBtn')}`}
          </button>
        </div>

        <div className="cp-cart-list">
          {cart.length === 0 ? (
            <div className="cp-cart-empty"><span className="cp-empty-icon">🛒</span>{t('posCartEmptyHint')}</div>
          ) : (
            cart.map(item => (
              <div key={item.id} className="cp-cart-row-wrap">
                <div className="cp-cart-row-top">
                  <div className="cp-cart-info">
                    <div className="cp-cart-name">{item.name}</div>
                    <div className="cp-cart-meta">₹{item.price} {t('posEach')}</div>
                  </div>
                  <div className="cp-qty-wrap">
                    <button onClick={() => handleUpdateQty(item.id, -1)} className="cp-qty-btn">-</button>
                    <span className="cp-qty-num">{item.qty}</span>
                    <button onClick={() => handleUpdateQty(item.id, 1)} className="cp-qty-btn">+</button>
                  </div>
                  <div className="cp-cart-line">₹{item.price * item.qty}</div>
                </div>
                <input
                  className="cp-item-note-input"
                  placeholder="Add note for this item (optional)..."
                  value={item.note || ''}
                  onChange={e => handleUpdateItemNote(item.id, e.target.value)}
                />
              </div>
            ))
          )}
        </div>

        <div className="cp-cart-footer">
          <div className="cp-sum-row">
            <span>{t('subtotal')}</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
          <div className="cp-sum-row cp-sum-tax">
            <span>{t('totalTax')}</span>
            <span>₹{tax.toFixed(2)}</span>
          </div>
          <div className="cp-sum-total">
            <span>{t('posTotalAmount')}</span>
            <span className="cp-green">₹{totalAmount.toFixed(2)}</span>
          </div>

          <button onClick={handleProceedToBilling} disabled={cart.length === 0} className="cp-checkout-btn">
            Proceed to Billing →
          </button>
        </div>
      </div>

      {customerModal}
    </div>
  );
}

/* ---------- Styles (frontend only): teal + gold, animated colour-shifting theme ---------- */
const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.cp, .cp-select {
  --ink: #0f172a; --ink-soft: #334155; --ink-faint: #64748b;
  --bd: #c3cedc; --bd-soft: #dbe3ed; --canvas: #eef5f5;
  --teal: #0d9488; --teal-d: #0f766e; --teal-l: #14b8a6; --teal-fill: #f0fdfa; --teal-bd: #99f6e4;
  --gold: #d97706; --gold-d: #b45309; --gold-l: #fbbf24; --red: #dc2626;
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 16px;
  color: var(--ink);
  box-sizing: border-box;
}
.cp *, .cp *::before, .cp *::after, .cp-select *, .cp-select *::before, .cp-select *::after { box-sizing: border-box; }
.cp-green { color: var(--teal-d); }

/* ---------- Animated colour-shifting background orbs ---------- */
.cp, .cp-select { background: var(--canvas); overflow: hidden; }
.cp::before, .cp-select::before, .cp::after, .cp-select::after { content: ""; position: absolute; border-radius: 50%; pointer-events: none; z-index: 0; opacity: .5; }
.cp::before, .cp-select::before { width: 440px; height: 440px; top: -140px; right: -90px; background: radial-gradient(circle, var(--teal-l), transparent 70%); animation: cp-drift 14s ease-in-out infinite, cp-hue 10s linear infinite; }
.cp::after, .cp-select::after { width: 400px; height: 400px; bottom: -150px; left: -110px; background: radial-gradient(circle, var(--gold-l), transparent 70%); animation: cp-drift 18s ease-in-out infinite reverse, cp-hue 14s linear infinite reverse; }
.cp-menu, .cp-cart, .cp-select-card, .cp-page-head, .cp-page-body { position: relative; z-index: 1; }

/* Shared moving-gradient text for titles */
.cp-title, .cp-select-title, .cp-cart-title, .cp-modal-title, .cp-panel-title {
  background: linear-gradient(90deg, var(--teal-d), var(--gold), var(--teal-l), var(--teal-d));
  background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: cp-gradient 7s linear infinite;
}

/* ======================== MODE SELECTOR ======================== */
.cp-select { display: flex; flex: 1; width: 100%; min-height: 0; height: 100%; padding: 24px; justify-content: center; align-items: center; }
.cp-select-card {
  width: min(600px, 100%); text-align: center; padding: clamp(26px, 5vw, 50px); border-radius: 30px;
  border: 3px solid transparent;
  background: linear-gradient(#fff, #fff) padding-box, linear-gradient(120deg, var(--teal-l), var(--gold-l), var(--teal), var(--gold-l), var(--teal-l)) border-box;
  background-size: 100% 100%, 300% 300%;
  box-shadow: 0 30px 60px -20px rgba(15, 23, 42, .3), 0 0 50px rgba(20, 184, 166, .22);
  animation: cp-rise .6s var(--ease) both, cp-border 6s linear infinite;
}
.cp-select-icon {
  width: 84px; height: 84px; margin: 0 auto 16px; display: grid; place-items: center; font-size: 42px; border-radius: 26px;
  background: linear-gradient(135deg, #ccfbf1, #fef3c7); border: 2px solid var(--teal-bd);
  box-shadow: 0 0 28px rgba(20, 184, 166, .45);
  animation: cp-float 3s ease-in-out infinite, cp-hue-sharp 8s linear infinite;
}
.cp-select-title { margin: 0 0 8px; font-size: clamp(26px, 4vw, 32px); font-weight: 800; letter-spacing: -.03em; }
.cp-select-sub { font-size: 16px; color: var(--ink-faint); font-weight: 600; margin: 0 0 30px; }
.cp-mode-row { display: flex; gap: 20px; }
.cp-mode {
  flex: 1; padding: 32px 18px; border-radius: 22px; cursor: pointer; text-align: center; border: 2px solid var(--teal-bd);
  background: linear-gradient(135deg, #f0fdfa, #ccfbf1, #e6fffb, #f0fdfa); background-size: 300% 300%;
  transition: transform .28s ease, box-shadow .28s ease, border-color .28s ease;
  animation: cp-rise .6s .12s var(--ease) both, cp-gradient 9s ease infinite;
}
.cp-mode.is-takeaway { border-color: #fcd34d; background: linear-gradient(135deg, #fffbeb, #fef3c7, #fff7e0, #fffbeb); background-size: 300% 300%; animation-delay: .22s, 0s; }
.cp-mode:hover { transform: translateY(-8px); border-color: var(--teal); box-shadow: 0 24px 40px -14px rgba(13, 148, 136, .45), 0 0 30px rgba(20, 184, 166, .35); }
.cp-mode.is-takeaway:hover { border-color: var(--gold); box-shadow: 0 24px 40px -14px rgba(217, 119, 6, .45), 0 0 30px rgba(251, 191, 36, .4); }
.cp-mode:active { transform: translateY(-3px) scale(.98); }
.cp-mode-icon { display: inline-block; font-size: 46px; margin-bottom: 12px; transition: transform .3s ease; }
.cp-mode:hover .cp-mode-icon { transform: scale(1.2) rotate(-8deg); }
.cp-mode-name { font-size: 20px; font-weight: 800; letter-spacing: .02em; }
.cp-mode-sub { font-size: 14px; color: var(--ink-faint); font-weight: 600; margin-top: 6px; }

/* ======================== SHARED BUTTONS ======================== */
.cp-back-btn {
  font-family: inherit; background: #fff; color: var(--teal-d); border: 2px solid var(--teal-l);
  padding: 10px 16px; border-radius: 12px; font-size: 14px; font-weight: 800; cursor: pointer; flex-shrink: 0;
  transition: transform .2s, background .2s, color .2s, box-shadow .2s;
}
.cp-back-btn:hover { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; transform: translateX(-3px); box-shadow: 0 8px 18px rgba(13, 148, 136, .35); }
.cp-back-btn:active { transform: scale(.97); }
.cp-back-light { padding: 8px 14px; }

/* ======================== POS LAYOUT ======================== */
.cp { display: flex; flex: 1; width: 100%; height: 100%; min-height: 0; }
.cp-menu { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: clamp(12px, 1.6vw, 20px); overflow: hidden; }
.cp-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; animation: cp-rise .5s var(--ease) both; }
.cp-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
.cp-title { margin: 0; font-size: clamp(20px, 2.3vw, 26px); font-weight: 800; letter-spacing: -.02em; }
.cp-subtitle { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--ink-faint); font-weight: 700; }
.cp-live { width: 9px; height: 9px; border-radius: 50%; background: #10b981; animation: cp-blink 1.2s ease-in-out infinite, cp-ring 1.8s infinite; }
.cp-head-tools { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.cp-search { width: 280px; max-width: 100%; font-family: inherit; padding: 11px 16px; border-radius: 14px; border: 2px solid var(--bd); background: #fff; font-size: 14px; font-weight: 700; color: var(--ink); outline: none; box-shadow: 0 2px 8px rgba(15, 23, 42, .05); transition: border-color .2s, box-shadow .2s; }
.cp-search::placeholder { color: #94a3b8; font-weight: 600; }
.cp-search:focus { border-color: var(--teal-l); box-shadow: 0 0 0 4px rgba(20, 184, 166, .22), 0 0 22px rgba(20, 184, 166, .25); }

.cp-menu-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 6px 16px 2px; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-empty, .cp-cart-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; color: var(--ink-faint); font-weight: 700; background: linear-gradient(180deg, var(--teal-fill), #fff); border: 2px dashed var(--teal-bd); border-radius: 22px; }
.cp-empty { padding: 56px 24px; font-size: 16px; }
.cp-cart-empty { padding: 26px 16px; font-size: 14px; border-radius: 16px; }
.cp-empty-icon { font-size: 36px; animation: cp-float 3s ease-in-out infinite; }

/* Menu cards */
.cp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr)); gap: 12px; }
.cp-card { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; text-align: left; border-radius: 16px; padding: 12px 14px; cursor: pointer; border: 2px solid var(--bd-soft);
  background: linear-gradient(170deg, #fff, #f3f8f9);
  box-shadow: 0 2px 6px rgba(15, 23, 42, .05);
  transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease; }
.cp-card::after { content: ""; position: absolute; top: 0; bottom: 0; left: -70%; width: 40%; background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .7), transparent); transform: skewX(-20deg); transition: left .6s ease; pointer-events: none; }
.cp-card:hover { transform: translateY(-4px); border-color: var(--teal-l); background: linear-gradient(170deg, #f6fffd, #e3faf5); box-shadow: 0 16px 28px -12px rgba(13, 148, 136, .4), 0 0 20px rgba(20, 184, 166, .25); }
.cp-card:hover::after { left: 130%; }
.cp-card:active { transform: scale(.98); }
.cp-card.is-in-cart { border-color: var(--teal); background: linear-gradient(135deg, #ecfdf5, #fef3c7); box-shadow: 0 8px 18px -10px rgba(13, 148, 136, .5); }
.cp-card-name { font-size: 15px; font-weight: 800; color: #1e293b; line-height: 1.25; }
.cp-card-qty { color: var(--teal-d); font-size: 13px; }
.cp-card-bottom { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.cp-card-price { font-size: 17px; font-weight: 800; color: var(--gold-d); }

/* ======================== CART ======================== */
.cp-cart { width: 380px; flex-shrink: 0; display: flex; flex-direction: column; min-height: 0; padding: 14px 16px; border-left: 2px solid var(--teal-bd); background: linear-gradient(180deg, rgba(255, 255, 255, .94), rgba(240, 253, 250, .94)); box-shadow: -14px 0 34px -20px rgba(13, 148, 136, .4); animation: cp-slide-left .5s var(--ease) both; }
.cp-cart-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; }
.cp-cart-title { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
.cp-customer-btn { font-family: inherit; background: var(--teal-fill); color: var(--teal-d); border: 2px solid var(--teal-l); padding: 8px 14px; border-radius: 12px; font-weight: 800; font-size: 13px; cursor: pointer; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: transform .2s, background .2s, color .2s, box-shadow .2s; }
.cp-customer-btn.has-customer { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; border-color: var(--teal); box-shadow: 0 0 14px rgba(20, 184, 166, .4); }
.cp-customer-btn:hover { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(13, 148, 136, .35); }
.cp-customer-btn:active { transform: scale(.97); }

.cp-cart-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; border-top: 2px solid var(--bd-soft); padding: 10px 4px 8px 0; display: flex; flex-direction: column; gap: 8px; text-align: left; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-cart-row-wrap { display: flex; flex-direction: column; gap: 6px; background: #f1f7f8; border: 2px solid var(--bd-soft); padding: 8px 12px; border-radius: 14px; transition: border-color .2s, background .2s, box-shadow .2s; animation: cp-pop .3s var(--ease) both; }
.cp-cart-row-wrap:hover { border-color: var(--teal-l); background: var(--teal-fill); box-shadow: 0 6px 14px rgba(20, 184, 166, .18); }
.cp-cart-row-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.cp-cart-info { flex: 1; min-width: 0; }
.cp-cart-name { font-size: 14px; font-weight: 800; }
.cp-cart-meta { font-size: 12px; color: var(--ink-faint); font-weight: 700; margin-top: 2px; }
.cp-qty-wrap { display: flex; align-items: center; gap: 6px; }
.cp-qty-btn { width: 28px; height: 28px; font-family: inherit; font-size: 16px; font-weight: 800; background: #fff; color: var(--ink-soft); border: 2px solid var(--bd); border-radius: 9px; cursor: pointer; transition: background .18s, color .18s, border-color .18s, transform .15s; }
.cp-qty-btn:hover { background: var(--teal); color: #fff; border-color: var(--teal); transform: scale(1.1); }
.cp-qty-btn:active { transform: scale(.92); }
.cp-qty-num { font-size: 15px; font-weight: 800; min-width: 20px; text-align: center; }
.cp-cart-line { font-size: 14px; font-weight: 800; min-width: 56px; text-align: right; color: var(--gold-d); }
.cp-item-note-input { width: 100%; font-family: inherit; padding: 6px 10px; border-radius: 9px; border: 1.5px solid var(--bd); font-size: 12px; font-weight: 600; color: var(--ink); background: #fffdf5; outline: none; transition: border-color .2s, background .2s; }
.cp-item-note-input::placeholder { color: #94a3b8; }
.cp-item-note-input:focus { border-color: var(--gold-l); background: #fff; }

.cp-cart-footer { flex-shrink: 0; border-top: 2px solid var(--bd-soft); padding-top: 8px; }
.cp-sum-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; margin-bottom: 3px; color: var(--ink-faint); }
.cp-sum-tax { margin-bottom: 6px; }
.cp-sum-total { display: flex; justify-content: space-between; align-items: center; font-size: 18px; font-weight: 800; border-radius: 14px; padding: 8px 14px; margin-bottom: 8px; border: 2px solid transparent;
  background: linear-gradient(120deg, #f0fdfa, #fef3c7, #ccfbf1, #f0fdfa) padding-box, linear-gradient(120deg, var(--teal-l), var(--gold-l), var(--teal)) border-box;
  background-size: 300% 300%, 300% 300%; animation: cp-gradient 7s ease infinite; }
.cp-sum-total .cp-green { color: var(--gold-d); }

.cp-checkout-btn, .cp-print-btn, .cp-save-btn { position: relative; overflow: hidden; font-family: inherit; color: #fff; border: none; font-weight: 800; cursor: pointer; background: linear-gradient(110deg, var(--teal-d), var(--teal-l), var(--gold-d), var(--teal-d)); background-size: 300% 100%; animation: cp-gradient 6s linear infinite; box-shadow: 0 10px 24px rgba(13, 148, 136, .38); transition: transform .2s, box-shadow .2s, filter .2s; }
.cp-checkout-btn { width: 100%; padding: 12px; border-radius: 14px; font-size: 15px; flex: 1; }
.cp-save-btn { width: 100%; padding: 14px; border-radius: 14px; font-size: 16px; margin-top: 4px; }
.cp-add-cust-top { margin: 0 0 12px; padding: 11px 14px; font-size: 14px; }
.cp-print-btn { flex: 1; padding: 14px; border-radius: 14px; font-size: 15px; }
.cp-checkout-btn::after, .cp-print-btn::after, .cp-save-btn::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 35%; background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .45), transparent); animation: cp-shine 3.2s ease-in-out infinite; pointer-events: none; }
.cp-checkout-btn:hover:not(:disabled), .cp-print-btn:hover, .cp-save-btn:hover { transform: translateY(-3px); filter: brightness(1.07); box-shadow: 0 16px 32px rgba(13, 148, 136, .5); }
.cp-checkout-btn:active:not(:disabled), .cp-print-btn:active, .cp-save-btn:active { transform: scale(.98); }
.cp-checkout-btn:disabled { opacity: .55; cursor: not-allowed; }

/* ======================== FULL PAGES (billing / receipt) ======================== */
.cp-page { flex-direction: column; overflow: hidden; }
.cp-page-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 22px; background: rgba(255, 255, 255, .92); border-bottom: 2px solid var(--teal-bd); flex-shrink: 0; }
.cp-page-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; flex-wrap: wrap; }
.cp-page-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 20px 22px; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-panel { background: rgba(255, 255, 255, .96); border: 2px solid var(--bd-soft); border-radius: 22px; padding: 22px; box-shadow: 0 10px 26px -14px rgba(15, 23, 42, .18); animation: cp-rise .4s var(--ease) both; }
.cp-panel-title { margin: 0 0 14px; font-size: 18px; font-weight: 800; letter-spacing: -.01em; }

.cp-bill-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.cp-bill-list { display: flex; flex-direction: column; margin-bottom: 14px; }
.cp-bill-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 11px 0; border-bottom: 1.5px solid var(--bd-soft); }
.cp-bill-row:last-child { border-bottom: none; }
.cp-bill-main { min-width: 0; }
.cp-bill-qty { color: var(--teal-d); font-size: 13px; }
.cp-bill-item-note { font-size: 12px; color: var(--gold-d); font-weight: 700; margin-top: 3px; }
.cp-bill-grid .cp-sum-row { font-size: 15px; margin-bottom: 6px; }
.cp-bill-grid .cp-sum-total { font-size: 22px; padding: 12px 16px; margin-bottom: 0; }

/* ======================== PAYMENT SLIP UI ======================== */
.cp-pay-stack { display: flex; flex-direction: column; gap: 14px; }
.cp-slip-card { background: rgba(255, 255, 255, .96); border: 2px solid var(--bd-soft); border-radius: 18px; padding: 16px 18px; box-shadow: 0 8px 22px -14px rgba(15, 23, 42, .16); }
.cp-slip-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.cp-slip-label { font-size: 11px; font-weight: 800; color: var(--ink-faint); letter-spacing: .06em; text-transform: uppercase; margin-bottom: 8px; display: block; }
.cp-slip-head .cp-slip-label { margin-bottom: 0; }
.cp-balance-badge { font-size: 12px; font-weight: 700; color: var(--ink-faint); }

/* Tip */
.cp-tip-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cp-tip-btn { font-family: inherit; padding: 8px 13px; border-radius: 10px; border: 1.5px solid var(--bd); background: #fff; color: var(--ink-soft); font-size: 13px; font-weight: 800; cursor: pointer; transition: all .18s; }
.cp-tip-btn:hover { border-color: var(--teal-l); background: var(--teal-fill); }
.cp-tip-btn.is-active { background: #ef4444; color: #fff; border-color: #ef4444; box-shadow: 0 6px 14px rgba(239, 68, 68, .28); }
.cp-tip-custom { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 90px; border: 1.5px solid var(--bd); border-radius: 10px; padding: 6px 10px; background: #fff; }
.cp-tip-custom span { font-size: 13px; font-weight: 800; color: var(--ink-faint); }
.cp-tip-custom input { width: 100%; border: none; outline: none; font-family: inherit; font-size: 14px; font-weight: 700; color: var(--ink); background: transparent; }

/* Split Toggle */
.cp-split-toggle-card { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.cp-split-title { font-weight: 800; font-size: 15px; color: var(--ink); }
.cp-split-sub { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 2px; }
.cp-switch { position: relative; display: inline-block; width: 46px; height: 26px; flex-shrink: 0; }
.cp-switch input { opacity: 0; width: 0; height: 0; }
.cp-slider { position: absolute; cursor: pointer; inset: 0; background-color: #cbd5e1; transition: .25s; border-radius: 26px; }
.cp-slider::before { position: absolute; content: ""; height: 20px; width: 20px; left: 3px; bottom: 3px; background-color: #fff; transition: .25s; border-radius: 50%; box-shadow: 0 2px 5px rgba(0, 0, 0, .2); }
.cp-switch input:checked + .cp-slider { background-color: #ef4444; }
.cp-switch input:checked + .cp-slider::before { transform: translateX(20px); }

/* Method Tiles */
.cp-method-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }
.cp-method-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 12px 8px; border-radius: 12px; border: 1.5px solid var(--bd-soft); background: #fff; color: var(--ink-soft); font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: all .18s; }
.cp-method-tile:hover { border-color: var(--teal-l); background: var(--teal-fill); }
.cp-method-tile.is-active { border: 2px solid #ef4444; background: #fef2f2; color: #dc2626; box-shadow: 0 6px 14px rgba(239, 68, 68, .15); }
.cp-method-icon { font-size: 18px; }

/* Cash Section */
.cp-cash-section { margin-bottom: 12px; }
.cp-field-sub { font-size: 12px; font-weight: 700; color: var(--ink-faint); margin-bottom: 8px; }
.cp-cash-chips { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
.cp-cash-chip { font-family: inherit; padding: 8px 6px; border-radius: 10px; border: 1.5px solid var(--bd); background: #fff; color: var(--ink); font-size: 13px; font-weight: 800; cursor: pointer; transition: all .18s; }
.cp-cash-chip:hover { border-color: var(--teal-l); background: var(--teal-fill); }
.cp-cash-chip.is-exact, .cp-cash-chip.is-active { background: #ef4444; color: #fff; border-color: #ef4444; }
.cp-change-note { margin-top: 6px; font-size: 12px; color: var(--teal-d); font-weight: 700; }

/* Payment Inputs */
.cp-form-row { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.cp-form-row-label { width: 112px; flex-shrink: 0; font-size: 13px; font-weight: 700; color: var(--ink-soft); }
.cp-inline-input { display: flex; align-items: center; gap: 6px; flex: 1; border: 1.5px solid var(--bd); border-radius: 10px; padding: 9px 12px; background: #fff; }
.cp-inline-input:focus-within { border-color: var(--teal-l); box-shadow: 0 0 0 3px rgba(20, 184, 166, .18); }
.cp-prefix { font-size: 14px; font-weight: 800; color: var(--ink-faint); }
.cp-inline-input input { width: 100%; border: none; outline: none; font-family: inherit; font-size: 14px; font-weight: 700; color: var(--ink); background: transparent; }
.cp-plain-input { flex: 1; font-family: inherit; padding: 9px 12px; border-radius: 10px; border: 1.5px solid var(--bd); font-size: 14px; font-weight: 700; color: var(--ink); background: #fff; outline: none; }
.cp-plain-input:focus { border-color: var(--teal-l); box-shadow: 0 0 0 3px rgba(20, 184, 166, .18); }
.cp-readonly-input { background: #f8fafc; color: var(--ink); }
.cp-collect-line { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 4px; }
.cp-collect-line strong { color: var(--ink); font-weight: 800; }

.cp-btn-row { display: flex; gap: 12px; }
.cp-btn-row-wrap { flex-wrap: wrap; }
.cp-new-btn { font-family: inherit; background: #f1f5f9; color: var(--ink-soft); border: 2px solid var(--bd); padding: 12px 20px; border-radius: 14px; font-weight: 800; font-size: 15px; cursor: pointer; transition: transform .2s, background .2s, box-shadow .2s; }
.cp-new-btn:hover { background: #e2e8f0; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(15, 23, 42, .1); }

/* ======================== RECEIPT PAGE ======================== */
.cp-receipt-panel { width: min(520px, 100%); margin: 0 auto; }
.cp-receipt-head { text-align: center; margin-bottom: 14px; }
.cp-receipt-name { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -.01em; }
.cp-receipt-header-text { font-size: 13px; color: var(--ink-faint); font-weight: 700; margin-top: 2px; }
.cp-receipt-address { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 3px; line-height: 1.4; }
.cp-receipt-id { font-size: 13px; font-weight: 700; color: var(--ink-soft); border-bottom: 2px dashed var(--bd); padding-bottom: 10px; margin-top: 10px; }
.cp-receipt-info { font-size: 14px; font-weight: 600; margin-bottom: 12px; line-height: 1.55; color: var(--ink-soft); }
.cp-receipt-note { color: var(--gold-d); font-weight: 800; }
.cp-receipt-items { border-top: 2px dashed var(--bd); border-bottom: 2px dashed var(--bd); padding: 12px 0; margin-bottom: 12px; }
.cp-receipt-item-wrap { margin-bottom: 8px; }
.cp-receipt-item { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; gap: 10px; }
.cp-receipt-item-note { font-size: 12px; color: var(--gold-d); font-style: italic; font-weight: 700; margin-top: 2px; }
.cp-receipt-sum { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin-bottom: 6px; color: var(--ink-faint); }
.cp-receipt-sum-tax { margin-bottom: 10px; }
.cp-receipt-total { display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 19px; border-radius: 14px; padding: 11px 14px; margin-bottom: 16px; border: 2px solid var(--teal-bd); background: linear-gradient(120deg, #f0fdfa, #fef3c7, #ccfbf1, #f0fdfa); background-size: 300% 300%; animation: cp-gradient 7s ease infinite; }
.cp-receipt-total .cp-green { color: var(--gold-d); }

/* ======================== CUSTOMER POPUP ======================== */
.cp-overlay { position: absolute; inset: 0; width: 100%; height: 100%; background: rgba(15, 23, 42, .55); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; justify-content: center; align-items: center; padding: 16px; z-index: 50; animation: cp-fade .25s ease both; }
.cp-modal { width: min(520px, 100%); max-height: 100%; overflow-y: auto; padding: clamp(18px, 3vw, 28px); border-radius: 26px; text-align: left; border: 3px solid transparent;
  background: linear-gradient(#fff, #fff) padding-box, linear-gradient(120deg, var(--teal-l), var(--gold-l), var(--teal), var(--gold-l), var(--teal-l)) border-box; background-size: 100% 100%, 300% 300%;
  box-shadow: 0 30px 64px rgba(0, 0, 0, .35), 0 0 50px rgba(20, 184, 166, .28);
  animation: cp-pop .32s var(--ease) both, cp-border 6s linear infinite; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-modal-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
.cp-modal-title { margin: 0; flex: 1; font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
.cp-close-x { font-family: inherit; background: #f1f5f9; border: 2px solid var(--bd-soft); width: 38px; height: 38px; border-radius: 50%; font-size: 15px; font-weight: 800; color: var(--ink-faint); cursor: pointer; flex-shrink: 0; transition: background .2s, color .2s, transform .25s, border-color .2s; }
.cp-close-x:hover { background: #fee2e2; color: var(--red); border-color: #fca5a5; transform: rotate(90deg); }

.cp-form { text-align: left; }
.cp-label { font-size: 13px; font-weight: 800; display: block; margin-bottom: 6px; color: var(--ink-soft); }
.cp-input { width: 100%; font-family: inherit; padding: 11px 14px; border-radius: 12px; border: 2px solid var(--bd); font-size: 15px; font-weight: 700; color: var(--ink); margin-bottom: 12px; background: #f6fafa; outline: none; transition: border-color .2s, box-shadow .2s, background .2s; }
.cp-input::placeholder { color: #94a3b8; font-weight: 600; }
.cp-input:focus { border-color: var(--teal-l); background: #fff; box-shadow: 0 0 0 4px rgba(20, 184, 166, .22); }

.cp-recent-list { max-height: 140px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; }
.cp-recent-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 14px; cursor: pointer; border: 2px solid var(--bd-soft); background: #f3f8f9; transition: background .18s, border-color .18s, transform .18s, box-shadow .18s; }
.cp-recent-row:hover { background: var(--teal-fill); border-color: var(--teal-l); transform: translateX(4px); box-shadow: 0 8px 16px rgba(20, 184, 166, .2); }
.cp-recent-info { flex: 1; overflow: hidden; }
.cp-recent-name { font-weight: 800; font-size: 15px; }
.cp-recent-phone { font-size: 13px; color: var(--ink-faint); font-weight: 600; }

.cp-done-btn { flex: 1; font-family: inherit; padding: 14px; border-radius: 14px; font-size: 15px; font-weight: 800; color: var(--teal-d); background: #fff; border: 2px solid var(--teal-l); cursor: pointer; transition: transform .2s, background .2s, color .2s, box-shadow .2s; }
.cp-done-btn:hover { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; transform: translateY(-2px); box-shadow: 0 10px 22px rgba(13, 148, 136, .35); }
.cp-done-btn:active { transform: scale(.98); }

.cp-result-list { max-height: 260px; margin-bottom: 8px; }
.cp-notfound { text-align: center; padding: 12px 8px 6px; }
.cp-notfound-text { font-size: 15px; font-weight: 800; color: var(--ink-faint); }
.cp-remove-cust { width: 100%; margin-top: 10px; padding: 10px; font-size: 14px; }

/* ======================== ANIMATIONS ======================== */
@keyframes cp-rise { from { opacity: 0; transform: translateY(22px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cp-slide-left { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: translateX(0); } }
@keyframes cp-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes cp-pop { from { opacity: 0; transform: translateY(14px) scale(.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes cp-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
@keyframes cp-gradient { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
@keyframes cp-border { 0% { background-position: 0 0, 0% 50%; } 50% { background-position: 0 0, 100% 50%; } 100% { background-position: 0 0, 0% 50%; } }
@keyframes cp-drift { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(-60px, 40px) scale(1.15); } }
@keyframes cp-hue { 0% { filter: blur(70px) hue-rotate(0deg); } 50% { filter: blur(70px) hue-rotate(45deg); } 100% { filter: blur(70px) hue-rotate(0deg); } }
@keyframes cp-hue-sharp { 0%, 100% { filter: hue-rotate(0deg); } 50% { filter: hue-rotate(40deg); } }
@keyframes cp-shine { 0% { transform: translateX(-130%); } 60%, 100% { transform: translateX(330%); } }
@keyframes cp-blink { 0%, 100% { opacity: 1; } 50% { opacity: .2; } }
@keyframes cp-ring { 0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, .7); } 70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); } 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); } }

.cp button:focus-visible, .cp-select .cp-mode:focus-visible { outline: 3px solid rgba(13, 148, 136, .6); outline-offset: 2px; }

/* ======================== RESPONSIVE ======================== */
@media (max-width: 1024px) { .cp-cart { width: 340px; } }
@media (max-width: 900px) {
  .cp:not(.cp-page) { flex-direction: column; height: auto; min-height: 100%; overflow: visible; }
  .cp-menu, .cp-menu-scroll { overflow: visible; }
  .cp-cart { width: 100%; border-left: none; border-top: 2px solid var(--teal-bd); box-shadow: 0 -14px 34px -22px rgba(13, 148, 136, .4); }
  .cp-cart-list { flex: none; max-height: 300px; }
  .cp-search { width: 100%; }
  .cp-head-tools { width: 100%; }
  .cp-bill-grid { grid-template-columns: 1fr; }
  .cp-overlay { align-items: flex-start; }
}
@media (max-width: 560px) {
  .cp-mode-row { flex-direction: column; }
  .cp-btn-row { flex-direction: column; }
  .cp-form-row { flex-direction: column; align-items: stretch; gap: 6px; }
  .cp-form-row-label { width: auto; }
  .cp-page-head, .cp-page-body { padding-left: 14px; padding-right: 14px; }
}

/* ======================== REDUCED MOTION ======================== */
@media (prefers-reduced-motion: reduce) {
  .cp *, .cp *::before, .cp *::after, .cp-select *, .cp-select *::before, .cp-select *::after,
  .cp::before, .cp::after, .cp-select::before, .cp-select::after { animation: none !important; transition: none !important; }
}
`;
