import React, { useState, useEffect } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const AGE_GROUPS = [
  '0-6', '6-12', '12-18', '18-24', '25-34',
  '35-44', '45-54', '55-64', '65-74', '75-84', '85-100+'
];

export default function CounterPOS() {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const [orderType, setOrderType] = useState(null); // 'Dine-In' or 'Takeaway'

  const [menuItems, setMenuItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [specialNote, setSpecialNote] = useState('');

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

  // Identical Customer Form State matching CustomersModule
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [gender, setGender] = useState('Male');
  const [ageGroup, setAgeGroup] = useState('25-34');
  const [preferredFood, setPreferredFood] = useState('Veg');
  const [customerPhone, setCustomerPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [address, setAddress] = useState('');

  const [savedCustomers, setSavedCustomers] = useState([]);
  const [recentSearchQuery, setRecentSearchQuery] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('UPI');

  // Split Payment State (lives on the billing page)
  const [splitPayment, setSplitPayment] = useState(false);
  const [pay1Method, setPay1Method] = useState('Cash');
  const [pay1Amount, setPay1Amount] = useState('');
  const [pay2Method, setPay2Method] = useState('UPI');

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
      .catch(err => console.log("Profile fetch error:", err));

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
      .catch(err => console.log("Menu fetch error:", err));

    // Fetch Customers strictly isolated by account email
    fetch(`${API_BASE_URL}/api/v1/customers?email=${userEmail}`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setSavedCustomers(data); })
      .catch(err => console.log("Customers fetch error:", err));
  }, [getLocalizedField, t]);

  const handlePhoneLookup = (phone) => {
    setCustomerPhone(phone);
    setWhatsappNumber(phone);
    const found = savedCustomers.find(c => c.customerPhone === phone);
    if (found) {
      setCustomerName(found.customerName || '');
      setGender(found.gender || 'Male');
      setAgeGroup(found.ageGroup || '25-34');
      setPreferredFood(found.preferredFood || 'Veg');
      setCustomerEmail(found.customerEmail || '');
      setAddress(found.address || '');
    }
  };

  const handleSelectExistingCustomer = (c) => {
    setCustomerPhone(c.customerPhone);
    setWhatsappNumber(c.whatsappNumber || c.customerPhone);
    setCustomerName(c.customerName || '');
    setGender(c.gender || 'Male');
    setAgeGroup(c.ageGroup || '25-34');
    setPreferredFood(c.preferredFood || 'Veg');
    setCustomerEmail(c.customerEmail || '');
    setAddress(c.address || '');
    setShowCustomerModal(false);
  };

  const handleDeleteCustomer = (e, phoneToRemove) => {
    e.stopPropagation();
    setSavedCustomers(savedCustomers.filter(c => c.customerPhone !== phoneToRemove));
  };

  const handleSaveCustomerProfile = (e) => {
    e.preventDefault();
    if (!customerPhone || !customerName) return alert(t('posEnterNamePhoneAlert'));

    const userEmail = localStorage.getItem('userEmail') || '';
    const custObj = {
      customerName,
      gender,
      ageGroup,
      preferredFood,
      customerPhone,
      whatsappNumber: whatsappNumber || customerPhone,
      customerEmail,
      address,
      restaurantEmail: userEmail
    };

    fetch(`${API_BASE_URL}/api/v1/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(custObj)
    }).catch(err => console.log("Customer save error:", err));

    if (!savedCustomers.some(c => c.customerPhone === customerPhone)) {
      setSavedCustomers([custObj, ...savedCustomers]);
    }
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
      setCart([...cart, { id: itemId, name: itemName, price: itemPrice, taxRate, taxGroup, qty: 1 }]);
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

  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);
  const tax = cart.reduce((acc, item) => acc + ((item.price * item.qty * item.taxRate) / 100), 0);
  const totalAmount = Math.round(subtotal + tax);

  // POS -> Billing page
  const handleProceedToBilling = () => {
    if (cart.length === 0) return alert(t('posCartEmptyAlert'));
    if (!customerPhone || !customerName) return alert(t('posAddCustomerAlert'));
    setShowBilling(true);
  };

  const handleCheckout = () => {
    if (cart.length === 0) return alert(t('posCartEmptyAlert'));
    if (!customerPhone || !customerName) return alert(t('posAddCustomerAlert'));

    setIsSubmitting(true);
    const userEmail = localStorage.getItem('userEmail') || '';
    const istTimestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    const pay1Val = pay1Amount || (totalAmount / 2).toFixed(2);
    const pay2Val = (totalAmount - (Number(pay1Amount) || totalAmount / 2)).toFixed(2);
    const finalPaymentDescription = splitPayment
      ? `${t('posSplitPrefix')}: ${translateDbValue(pay1Method)} (₹${pay1Val}) + ${translateDbValue(pay2Method)} (₹${pay2Val})`
      : translateDbValue(paymentMethod);

    const addressLabel = orderType === 'Dine-In' ? t('posDineInCounterService') : t('posTakeawayCounter');

    const orderPayload = {
      displayId: `#POS-${Math.floor(1000 + Math.random() * 9000)}`,
      tokenNumber: Math.floor(100 + Math.random() * 900),
      restaurantEmail: userEmail,
      customerName,
      customerPhone,
      customerEmail,
      orderType: orderType,
      channel: 'COUNTER',
      deliveryAddress: addressLabel,
      customerRequest: specialNote || '',
      paymentMethod: finalPaymentDescription,
      paymentStatus: 'PAID',
      status: 'Preparing',
      subtotal: subtotal,
      totalTax: tax,
      totalAmount: totalAmount,
      timestamp: istTimestamp,
      items: cart.map(item => ({
        itemName: item.name,
        quantity: item.qty,
        unitPrice: item.price,
        taxRate: item.taxRate,
        taxGroup: item.taxGroup,
        itemDescription: specialNote || ''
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
        console.error("Order save error:", err);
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
    setSpecialNote('');
    setOrderType(null);
    setSplitPayment(false);
    setPay1Amount('');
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
        ${isFieldOn('itemRate', true) ? `<div style="font-size: 9px; color: #555;">${t('receiptRate')}: ₹${it.unitPrice} ${t('posEach')} (${it.taxRate}% ${t('receiptTaxShort')})</div>` : ''}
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

          <div class="flex bold" style="font-size: 13px; margin-top: 6px;"><span>${t('totalUpper')}:</span><span>₹${Number(lastCompletedOrder.totalAmount).toFixed(2)}</span></div>

          <div class="line"></div>
          ${isFieldOn('paymentMethod', true) ? `<div><strong>${t('receiptPayment')}:</strong> ${splitPayment ? `${t('posSplitPrefix')} (${translateDbValue(pay1Method)} + ${translateDbValue(pay2Method)})` : lastCompletedOrder.paymentMethod}</div>` : ''}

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

  const filteredRecentCustomers = savedCustomers.filter(c => {
    const q = recentSearchQuery.toLowerCase();
    return (c.customerName || '').toLowerCase().includes(q) || (c.customerPhone || '').toLowerCase().includes(q);
  });

  // Customer popup (blur covers only the main content area)
  const customerModal = showCustomerModal && (
    <div className="cp-overlay" onClick={() => setShowCustomerModal(false)}>
      <div className="cp-modal" onClick={e => e.stopPropagation()}>
        <div className="cp-modal-head">
          <button onClick={() => setShowCustomerModal(false)} className="cp-back-btn cp-back-light">← Back</button>
          <h3 className="cp-modal-title">{t('posAddCustomerProfileTitle')}</h3>
          <button onClick={() => setShowCustomerModal(false)} className="cp-close-x">✕</button>
        </div>

        <form onSubmit={handleSaveCustomerProfile} className="cp-form">
          <label className="cp-label">{t('posCustomerNameRequired')}</label>
          <input
            className="cp-input"
            placeholder={t('posFullNamePlaceholder')}
            value={customerName}
            onChange={e => setCustomerName(e.target.value)}
            required
          />

          <div className="cp-two-col">
            <div className="cp-col">
              <label className="cp-label">{t('posGenderLabel')}</label>
              <select className="cp-input" value={gender} onChange={e => setGender(e.target.value)}>
                <option value="Male">{t('posGenderMale')}</option>
                <option value="Female">{t('posGenderFemale')}</option>
                <option value="Other">{t('posGenderOther')}</option>
              </select>
            </div>

            <div className="cp-col">
              <label className="cp-label">{t('posAgeGroupLabel')}</label>
              <select className="cp-input" value={ageGroup} onChange={e => setAgeGroup(e.target.value)}>
                {AGE_GROUPS.map(ag => <option key={ag} value={ag}>{ag} {t('posYrsShort')}</option>)}
              </select>
            </div>
          </div>

          <div className="cp-two-col">
            <div className="cp-col">
              <label className="cp-label">{t('posPreferredFoodLabel')}</label>
              <select className="cp-input" value={preferredFood} onChange={e => setPreferredFood(e.target.value)}>
                <option value="Veg">{t('posFoodVeg')}</option>
                <option value="Non-Veg">{t('posFoodNonVeg')}</option>
                <option value="Vegan">{t('posFoodVegan')}</option>
                <option value="Eggetarian">{t('posFoodEggetarian')}</option>
              </select>
            </div>

            <div className="cp-col">
              <label className="cp-label">{t('posPhoneNumberRequired')}</label>
              <input
                className="cp-input"
                placeholder={t('posTenDigitMobile')}
                value={customerPhone}
                onChange={e => handlePhoneLookup(e.target.value)}
                required
              />
            </div>
          </div>

          <label className="cp-label">{t('posEmailAddressLabel')}</label>
          <input
            className="cp-input"
            placeholder="customer@email.com"
            value={customerEmail}
            onChange={e => setCustomerEmail(e.target.value)}
          />

          <label className="cp-label">{t('receiptDeliveryAddress')}</label>
          <textarea
            className="cp-input cp-textarea"
            placeholder={t('posAddressPlaceholder')}
            value={address}
            onChange={e => setAddress(e.target.value)}
          />

          <button type="submit" className="cp-save-btn">{t('posSaveApplyProfileBtn')}</button>
        </form>

        {savedCustomers.length > 0 && (
          <div className="cp-recent">
            <div className="cp-recent-head">
              <span className="cp-recent-title">{t('posRecentCustomers')}</span>
              <input
                className="cp-recent-search"
                placeholder={t('posFilterListPlaceholder')}
                value={recentSearchQuery}
                onChange={e => setRecentSearchQuery(e.target.value)}
              />
            </div>

            <div className="cp-recent-list">
              {filteredRecentCustomers.length === 0 ? (
                <div className="cp-recent-empty">{t('posNoMatchingGuests')}</div>
              ) : (
                filteredRecentCustomers.map((c, idx) => (
                  <div key={idx} onClick={() => handleSelectExistingCustomer(c)} className="cp-recent-row">
                    <div className="cp-recent-info">
                      <div className="cp-recent-name">{c.customerName}</div>
                      <div className="cp-recent-phone">{c.customerPhone} {c.ageGroup ? `• ${c.ageGroup}` : ''}</div>
                    </div>
                    <button
                      onClick={(e) => handleDeleteCustomer(e, c.customerPhone)}
                      title={t('posRemoveRecentTitle')}
                      className="cp-recent-del"
                    >
                      🗑️
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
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
              <div><strong>{t('receiptCustomer')}:</strong> {lastCompletedOrder.customerName} ({lastCompletedOrder.customerPhone})</div>
              <div><strong>{t('posFulfillmentLabel')}:</strong> {translateDbValue(lastCompletedOrder.orderType)} ({lastCompletedOrder.deliveryAddress})</div>
              <div><strong>{t('receiptPayment')}:</strong> {lastCompletedOrder.paymentMethod}</div>
              {lastCompletedOrder.customerRequest && (
                <div><strong>{t('receiptNote')}:</strong> <span className="cp-receipt-note">{lastCompletedOrder.customerRequest}</span></div>
              )}
            </div>

            <div className="cp-receipt-items">
              {lastCompletedOrder.items.map((it, idx) => (
                <div key={idx} className="cp-receipt-item">
                  <span>{it.quantity}x {it.itemName}</span>
                  <span>₹{it.unitPrice * it.quantity}</span>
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
            <div className="cp-receipt-total">
              <span>{t('posTotalAmount')}:</span>
              <span className="cp-green">₹{Number(lastCompletedOrder.totalAmount).toFixed(2)}</span>
            </div>

            <div className="cp-btn-row">
              <button onClick={handlePrintReceipt} className="cp-print-btn">
                🖨️ {t('posPrintDownloadBillBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===================== BILLING (full page) =====================
  if (showBilling) {
    const pay2Remaining = (totalAmount - (Number(pay1Amount) || 0)).toFixed(2);

    return (
      <div className="cp cp-page">
        <style>{css}</style>

        <div className="cp-page-head">
          <div className="cp-page-head-left">
            <button onClick={() => setShowBilling(false)} className="cp-back-btn">← Back to Order</button>
            <h2 className="cp-title">Billing ({translateDbValue(orderType)})</h2>
          </div>
          <button onClick={() => setShowCustomerModal(true)} className="cp-customer-btn has-customer">
            👤 {customerName}
          </button>
        </div>

        <div className="cp-page-body">
          <div className="cp-bill-grid">
            <div className="cp-panel">
              <h3 className="cp-panel-title">{t('posCurrentBill')}</h3>

              <div className="cp-bill-list">
                {cart.map(item => (
                  <div key={item.id} className="cp-bill-row">
                    <div className="cp-bill-main">
                      <div className="cp-cart-name">{item.name} <span className="cp-bill-qty">x {item.qty}</span></div>
                      <div className="cp-cart-meta">₹{item.price} {t('posEach')} · <span className="cp-cart-tax">{item.taxRate}% {t('posTaxLabel')}</span></div>
                    </div>
                    <div className="cp-cart-line">₹{item.price * item.qty}</div>
                  </div>
                ))}
              </div>

              {specialNote && (
                <div className="cp-bill-note">
                  <span className="cp-note-label">{t('posSpecialNoteUpper')}</span>
                  <div>{specialNote}</div>
                </div>
              )}

              <div className="cp-sum-row">
                <span>{t('subtotal')}</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="cp-sum-row cp-sum-tax">
                <span>{t('totalTax')} ({t('posMappedWord')})</span>
                <span>₹{tax.toFixed(2)}</span>
              </div>
              <div className="cp-sum-total">
                <span>{t('posTotalAmount')}</span>
                <span className="cp-green">₹{totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="cp-panel">
              <h3 className="cp-panel-title">Payment</h3>

              <div className="cp-pay-row">
                {['UPI', 'CASH', 'CARD'].map(m => (
                  <button
                    key={m}
                    onClick={() => setPaymentMethod(m)}
                    disabled={splitPayment}
                    className={`cp-pay-btn ${!splitPayment && paymentMethod === m ? 'is-active' : ''}`}
                  >
                    {translateDbValue(m)}
                  </button>
                ))}
              </div>

              <div className="cp-split-box">
                <div className="cp-split-head">
                  <div>
                    <div className="cp-split-title">⚡ {t('posSplitPaymentTitle')}</div>
                    <div className="cp-split-sub">{t('posSplitPaymentSub')}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={splitPayment}
                    onChange={(e) => setSplitPayment(e.target.checked)}
                    className="cp-split-check"
                  />
                </div>

                {splitPayment && (
                  <div className="cp-split-body">
                    <div className="cp-split-row">
                      <span className="cp-split-label">{t('posPay1Label')}:</span>
                      <select value={pay1Method} onChange={e => setPay1Method(e.target.value)} className="cp-split-select">
                        <option value="Cash">{t('posPayCash')} 💵</option>
                        <option value="UPI">{t('posPayUpi')} 📱</option>
                        <option value="Card">{t('posPayCard')} 💳</option>
                      </select>
                      <input
                        type="number"
                        placeholder={t('posAmountPlaceholder')}
                        value={pay1Amount}
                        onChange={e => setPay1Amount(e.target.value)}
                        className="cp-split-input"
                      />
                    </div>
                    <div className="cp-split-row">
                      <span className="cp-split-label">{t('posPay2Label')}:</span>
                      <select value={pay2Method} onChange={e => setPay2Method(e.target.value)} className="cp-split-select">
                        <option value="Cash">{t('posPayCash')} 💵</option>
                        <option value="UPI">{t('posPayUpi')} 📱</option>
                        <option value="Card">{t('posPayCard')} 💳</option>
                      </select>
                      <span className="cp-split-remain">₹{pay2Remaining}</span>
                    </div>
                  </div>
                )}
              </div>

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

        {/* Compact card grid (same cards as Tables, no category tags) */}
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
                      <span className="cp-tax-chip">🏷️ {item.taxGroup}</span>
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
            onClick={() => setShowCustomerModal(true)}
            className={`cp-customer-btn ${customerPhone ? 'has-customer' : ''}`}
          >
            {customerPhone ? `👤 ${customerName}` : `+ ${t('posAddCustomerBtn')}`}
          </button>
        </div>

        <div className="cp-cart-list">
          {cart.length === 0 ? (
            <div className="cp-cart-empty"><span className="cp-empty-icon">🛒</span>{t('posCartEmptyHint')}</div>
          ) : (
            cart.map(item => (
              <div key={item.id} className="cp-cart-row">
                <div className="cp-cart-info">
                  <div className="cp-cart-name">{item.name}</div>
                  <div className="cp-cart-meta">₹{item.price} {t('posEach')} · <span className="cp-cart-tax">{item.taxRate}% {t('posTaxLabel')}</span></div>
                </div>
                <div className="cp-qty-wrap">
                  <button onClick={() => handleUpdateQty(item.id, -1)} className="cp-qty-btn">-</button>
                  <span className="cp-qty-num">{item.qty}</span>
                  <button onClick={() => handleUpdateQty(item.id, 1)} className="cp-qty-btn">+</button>
                </div>
                <div className="cp-cart-line">₹{item.price * item.qty}</div>
              </div>
            ))
          )}
        </div>

        <div className="cp-cart-footer">
          <div className="cp-note-block">
            <label className="cp-note-label">{t('posSpecialNoteUpper')}</label>
            <input
              className="cp-note-input"
              placeholder={t('posSpecialNotePlaceholder')}
              value={specialNote}
              onChange={e => setSpecialNote(e.target.value)}
            />
          </div>

          <div className="cp-sum-row">
            <span>{t('subtotal')}</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
          <div className="cp-sum-row cp-sum-tax">
            <span>{t('totalTax')} ({t('posMappedWord')})</span>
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

/* ======================== POS LAYOUT (fits the screen) ======================== */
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

/* Compact menu cards (same structure as Tables) */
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
.cp-card-bottom { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
.cp-card-price { font-size: 17px; font-weight: 800; color: var(--gold-d); }
.cp-tax-chip { background: #fff; border: 1.5px solid var(--bd-soft); padding: 2px 8px; border-radius: 8px; font-weight: 800; color: var(--ink-soft); font-size: 11px; }

/* ======================== CART (scrolling list, pinned compact footer) ======================== */
.cp-cart { width: 380px; flex-shrink: 0; display: flex; flex-direction: column; min-height: 0; padding: 14px 16px; border-left: 2px solid var(--teal-bd); background: linear-gradient(180deg, rgba(255, 255, 255, .94), rgba(240, 253, 250, .94)); box-shadow: -14px 0 34px -20px rgba(13, 148, 136, .4); animation: cp-slide-left .5s var(--ease) both; }
.cp-cart-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; }
.cp-cart-title { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
.cp-customer-btn { font-family: inherit; background: var(--teal-fill); color: var(--teal-d); border: 2px solid var(--teal-l); padding: 8px 14px; border-radius: 12px; font-weight: 800; font-size: 13px; cursor: pointer; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: transform .2s, background .2s, color .2s, box-shadow .2s; }
.cp-customer-btn.has-customer { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; border-color: var(--teal); box-shadow: 0 0 14px rgba(20, 184, 166, .4); }
.cp-customer-btn:hover { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(13, 148, 136, .35); }
.cp-customer-btn:active { transform: scale(.97); }

.cp-cart-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; border-top: 2px solid var(--bd-soft); padding: 10px 4px 8px 0; display: flex; flex-direction: column; gap: 8px; text-align: left; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-cart-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #f1f7f8; border: 2px solid var(--bd-soft); padding: 8px 12px; border-radius: 14px; transition: border-color .2s, background .2s, transform .2s, box-shadow .2s; animation: cp-pop .3s var(--ease) both; }
.cp-cart-row:hover { border-color: var(--teal-l); background: var(--teal-fill); box-shadow: 0 6px 14px rgba(20, 184, 166, .18); }
.cp-cart-info { flex: 1; min-width: 0; }
.cp-cart-name { font-size: 14px; font-weight: 800; }
.cp-cart-meta { font-size: 12px; color: var(--ink-faint); font-weight: 700; margin-top: 2px; }
.cp-cart-tax { color: var(--teal-d); font-weight: 800; }
.cp-qty-wrap { display: flex; align-items: center; gap: 6px; }
.cp-qty-btn { width: 28px; height: 28px; font-family: inherit; font-size: 16px; font-weight: 800; background: #fff; color: var(--ink-soft); border: 2px solid var(--bd); border-radius: 9px; cursor: pointer; transition: background .18s, color .18s, border-color .18s, transform .15s; }
.cp-qty-btn:hover { background: var(--teal); color: #fff; border-color: var(--teal); transform: scale(1.1); }
.cp-qty-btn:active { transform: scale(.92); }
.cp-qty-num { font-size: 15px; font-weight: 800; min-width: 20px; text-align: center; }
.cp-cart-line { font-size: 14px; font-weight: 800; min-width: 56px; text-align: right; color: var(--gold-d); }

.cp-cart-footer { flex-shrink: 0; border-top: 2px solid var(--bd-soft); padding-top: 8px; }
.cp-note-block { margin: 0 0 8px; }
.cp-note-label { font-size: 11px; font-weight: 800; color: var(--ink-faint); display: block; margin-bottom: 4px; letter-spacing: .03em; }
.cp-note-input { width: 100%; font-family: inherit; padding: 8px 12px; border-radius: 10px; border: 2px solid var(--bd); font-size: 13px; font-weight: 700; color: var(--ink); background: #fffdf5; outline: none; transition: border-color .2s, box-shadow .2s, background .2s; }
.cp-note-input::placeholder { color: #a8a29e; font-weight: 600; }
.cp-note-input:focus { border-color: var(--gold-l); background: #fff; box-shadow: 0 0 0 3px rgba(251, 191, 36, .25); }

.cp-sum-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; margin-bottom: 3px; color: var(--ink-faint); }
.cp-sum-tax { margin-bottom: 6px; }
.cp-sum-total { display: flex; justify-content: space-between; align-items: center; font-size: 18px; font-weight: 800; border-radius: 14px; padding: 8px 14px; margin-bottom: 8px; border: 2px solid transparent;
  background: linear-gradient(120deg, #f0fdfa, #fef3c7, #ccfbf1, #f0fdfa) padding-box, linear-gradient(120deg, var(--teal-l), var(--gold-l), var(--teal)) border-box;
  background-size: 300% 300%, 300% 300%; animation: cp-gradient 7s ease infinite; }
.cp-sum-total .cp-green { color: var(--gold-d); }

.cp-pay-row { display: flex; gap: 10px; margin-bottom: 14px; }
.cp-pay-btn { flex: 1; font-family: inherit; padding: 12px 8px; border-radius: 12px; border: 2px solid var(--bd); background: #fff; color: var(--ink-soft); font-weight: 800; font-size: 14px; cursor: pointer; transition: transform .2s, background .2s, color .2s, border-color .2s, box-shadow .2s; }
.cp-pay-btn:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--teal-l); background: var(--teal-fill); box-shadow: 0 0 16px rgba(20, 184, 166, .3); }
.cp-pay-btn.is-active { background: linear-gradient(135deg, var(--teal), var(--teal-l)); color: #fff; border-color: var(--teal); box-shadow: 0 10px 20px rgba(13, 148, 136, .35); transform: translateY(-2px); }
.cp-pay-btn:disabled { opacity: .5; cursor: not-allowed; }

.cp-checkout-btn, .cp-print-btn, .cp-save-btn { position: relative; overflow: hidden; font-family: inherit; color: #fff; border: none; font-weight: 800; cursor: pointer; background: linear-gradient(110deg, var(--teal-d), var(--teal-l), var(--gold-d), var(--teal-d)); background-size: 300% 100%; animation: cp-gradient 6s linear infinite; box-shadow: 0 10px 24px rgba(13, 148, 136, .38); transition: transform .2s, box-shadow .2s, filter .2s; }
.cp-checkout-btn { width: 100%; padding: 12px; border-radius: 14px; font-size: 15px; flex: 1; }
.cp-save-btn { width: 100%; padding: 14px; border-radius: 14px; font-size: 16px; margin-top: 4px; }
.cp-print-btn { flex: 1; padding: 14px; border-radius: 14px; font-size: 15px; }
.cp-checkout-btn::after, .cp-print-btn::after, .cp-save-btn::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 35%; background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .45), transparent); animation: cp-shine 3.2s ease-in-out infinite; pointer-events: none; }
.cp-checkout-btn:hover:not(:disabled), .cp-print-btn:hover, .cp-save-btn:hover { transform: translateY(-3px); filter: brightness(1.07); box-shadow: 0 16px 32px rgba(13, 148, 136, .5); }
.cp-checkout-btn:active:not(:disabled), .cp-print-btn:active, .cp-save-btn:active { transform: scale(.98); }
.cp-checkout-btn:disabled { opacity: .55; cursor: not-allowed; }

/* ======================== FULL PAGES (billing / receipt) ========================
   Fill only the main content area; the page scrolls inside it. */
.cp-page { flex-direction: column; overflow: hidden; }
.cp-page-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 22px; background: rgba(255, 255, 255, .92); border-bottom: 2px solid var(--teal-bd); flex-shrink: 0; }
.cp-page-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; flex-wrap: wrap; }
.cp-page-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 20px 22px; scrollbar-width: thin; scrollbar-color: #5eead4 transparent; }
.cp-panel { background: rgba(255, 255, 255, .96); border: 2px solid var(--bd-soft); border-radius: 22px; padding: 22px; box-shadow: 0 10px 26px -14px rgba(15, 23, 42, .18); animation: cp-rise .4s var(--ease) both; }
.cp-panel-title { margin: 0 0 14px; font-size: 18px; font-weight: 800; letter-spacing: -.01em; }

.cp-bill-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.cp-bill-list { display: flex; flex-direction: column; margin-bottom: 14px; }
.cp-bill-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 11px 0; border-bottom: 1.5px solid var(--bd-soft); }
.cp-bill-row:last-child { border-bottom: none; }
.cp-bill-main { min-width: 0; }
.cp-bill-qty { color: var(--teal-d); font-size: 13px; }
.cp-bill-note { background: #fffdf5; border: 1.5px solid #fde68a; border-radius: 12px; padding: 10px 14px; margin-bottom: 14px; font-size: 14px; font-weight: 700; color: var(--ink-soft); }
.cp-bill-grid .cp-sum-row { font-size: 15px; margin-bottom: 6px; }
.cp-bill-grid .cp-sum-total { font-size: 22px; padding: 12px 16px; margin-bottom: 0; }

.cp-btn-row { display: flex; gap: 12px; }
.cp-btn-row-wrap { flex-wrap: wrap; }
.cp-new-btn { font-family: inherit; background: #f1f5f9; color: var(--ink-soft); border: 2px solid var(--bd); padding: 12px 20px; border-radius: 14px; font-weight: 800; font-size: 15px; cursor: pointer; transition: transform .2s, background .2s, box-shadow .2s; }
.cp-new-btn:hover { background: #e2e8f0; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(15, 23, 42, .1); }

.cp-split-box { background: linear-gradient(160deg, #f0fdfa, #e6faf6); border: 2px solid var(--teal-bd); border-radius: 16px; padding: 13px 15px; margin-bottom: 18px; }
.cp-split-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.cp-split-title { font-weight: 800; font-size: 15px; }
.cp-split-sub { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 2px; }
.cp-split-check { width: 22px; height: 22px; cursor: pointer; accent-color: var(--teal); }
.cp-split-body { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; border-top: 2px solid var(--teal-bd); padding-top: 12px; animation: cp-drop .25s ease both; }
.cp-split-row { display: flex; gap: 8px; align-items: center; }
.cp-split-label { font-size: 13px; font-weight: 800; width: 52px; flex-shrink: 0; }
.cp-split-select, .cp-split-input { font-family: inherit; padding: 9px 11px; border-radius: 10px; border: 2px solid var(--bd); font-size: 14px; background: #fff; outline: none; font-weight: 700; transition: border-color .2s, box-shadow .2s; }
.cp-split-select { flex: 1; cursor: pointer; }
.cp-split-input { width: 110px; }
.cp-split-select:focus, .cp-split-input:focus { border-color: var(--teal-l); box-shadow: 0 0 0 3px rgba(20, 184, 166, .22); }
.cp-split-remain { width: 110px; text-align: right; font-size: 14px; font-weight: 800; color: var(--teal-d); }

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
.cp-receipt-item { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin-bottom: 6px; gap: 10px; }
.cp-receipt-sum { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin-bottom: 6px; color: var(--ink-faint); }
.cp-receipt-sum-tax { margin-bottom: 10px; }
.cp-receipt-total { display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 19px; border-radius: 14px; padding: 11px 14px; margin-bottom: 16px; border: 2px solid var(--teal-bd); background: linear-gradient(120deg, #f0fdfa, #fef3c7, #ccfbf1, #f0fdfa); background-size: 300% 300%; animation: cp-gradient 7s ease infinite; }
.cp-receipt-total .cp-green { color: var(--gold-d); }

/* ======================== CUSTOMER POPUP (blur covers only the main area) ======================== */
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
.cp-textarea { height: 72px; resize: none; line-height: 1.45; }
.cp-two-col { display: flex; gap: 14px; }
.cp-col { flex: 1; min-width: 0; }

.cp-recent { margin-top: 16px; border-top: 2px solid var(--bd-soft); padding-top: 12px; text-align: left; }
.cp-recent-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; }
.cp-recent-title { font-size: 13px; font-weight: 800; color: var(--ink-faint); text-transform: uppercase; letter-spacing: .04em; }
.cp-recent-search { width: 130px; font-family: inherit; padding: 7px 11px; border-radius: 10px; border: 2px solid var(--bd); font-size: 13px; font-weight: 700; outline: none; background: #f6fafa; transition: border-color .2s, box-shadow .2s; }
.cp-recent-search:focus { border-color: var(--teal-l); background: #fff; box-shadow: 0 0 0 3px rgba(20, 184, 166, .22); }
.cp-recent-list { max-height: 140px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; }
.cp-recent-empty { font-size: 14px; color: #94a3b8; font-weight: 700; text-align: center; padding: 14px 0; }
.cp-recent-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 14px; cursor: pointer; border: 2px solid var(--bd-soft); background: #f3f8f9; transition: background .18s, border-color .18s, transform .18s, box-shadow .18s; }
.cp-recent-row:hover { background: var(--teal-fill); border-color: var(--teal-l); transform: translateX(4px); box-shadow: 0 8px 16px rgba(20, 184, 166, .2); }
.cp-recent-info { flex: 1; overflow: hidden; }
.cp-recent-name { font-weight: 800; font-size: 15px; }
.cp-recent-phone { font-size: 13px; color: var(--ink-faint); font-weight: 600; }
.cp-recent-del { font-family: inherit; background: transparent; border: none; cursor: pointer; font-size: 16px; padding: 6px 8px; border-radius: 10px; transition: background .2s, transform .2s; }
.cp-recent-del:hover { background: #fee2e2; transform: scale(1.18) rotate(-8deg); }

/* ======================== ANIMATIONS ======================== */
@keyframes cp-rise { from { opacity: 0; transform: translateY(22px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cp-slide-left { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: translateX(0); } }
@keyframes cp-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes cp-pop { from { opacity: 0; transform: translateY(14px) scale(.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes cp-drop { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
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
  .cp-two-col { flex-direction: column; gap: 0; }
  .cp-btn-row { flex-direction: column; }
  .cp-split-row { flex-wrap: wrap; }
  .cp-split-input, .cp-split-remain { width: 100%; text-align: left; }
  .cp-page-head, .cp-page-body { padding-left: 14px; padding-right: 14px; }
}

/* ======================== REDUCED MOTION ======================== */
@media (prefers-reduced-motion: reduce) {
  .cp *, .cp *::before, .cp *::after, .cp-select *, .cp-select *::before, .cp-select *::after,
  .cp::before, .cp::after, .cp-select::before, .cp-select::after { animation: none !important; transition: none !important; }
}
`;