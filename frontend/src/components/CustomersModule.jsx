import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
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

function getCustomerId(c) {
  return c?.id ?? c?.customerId ?? null;
}

// RFC-4180 compliant single-line CSV splitter (supports commas inside quotes)
function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeaderKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeGender(val) {
  const v = String(val || '').trim().toLowerCase();
  if (v === 'female' || v === 'f') return 'Female';
  if (v === 'other' || v === 'o') return 'Other';
  return 'Male';
}

function normalizeFood(val) {
  const v = String(val || '').trim().toLowerCase();
  if (v === 'non-veg' || v === 'nonveg' || v === 'non veg') return 'Non-Veg';
  if (v === 'vegan') return 'Vegan';
  if (v === 'eggetarian' || v === 'egg') return 'Eggetarian';
  return 'Veg';
}

function normalizeAgeGroup(val) {
  const v = String(val || '').trim().replace(/\s*years?$/i, '');
  return AGE_GROUPS.includes(v) ? v : '25-34';
}

export default function CustomersModule() {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [importingCsv, setImportingCsv] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [hoveredBtn, setHoveredBtn] = useState(null);
  const [hoveredRow, setHoveredRow] = useState(null);

  // Add / Edit Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    customerName: '',
    gender: 'Male',
    ageGroup: '25-34',
    preferredFood: 'Veg',
    customerPhone: '',
    customerEmail: '',
    address: ''
  });

  // In-app Delete Confirmation Modal & Toast state (no browser pop-ups)
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [toast, setToast] = useState(null);

  // Refs for file upload & keyboard focus management
  const csvInputRef = useRef(null);
  const formModalRef = useRef(null);
  const confirmModalRef = useRef(null);
  const lastFocusedRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchCustomers = useCallback(() => {
    const userEmail = getLoggedInEmail();
    fetch(`${API_BASE_URL}/api/v1/customers?email=${encodeURIComponent(userEmail)}`, {
      headers: getAuthHeaders()
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCustomers(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching customers:', err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const rememberFocus = () => {
    lastFocusedRef.current = document.activeElement;
  };

  const restoreFocus = () => {
    if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
      const target = lastFocusedRef.current;
      window.setTimeout(() => target.focus(), 0);
    }
  };

  const openAddModal = useCallback(() => {
    rememberFocus();
    setEditingCustomer(null);
    setFormError('');
    setFormData({
      customerName: '',
      gender: 'Male',
      ageGroup: '25-34',
      preferredFood: 'Veg',
      customerPhone: '',
      customerEmail: '',
      address: ''
    });
    setShowModal(true);
  }, []);

  const openEditModal = (customer) => {
    rememberFocus();
    setEditingCustomer(customer);
    setFormError('');
    setFormData({
      customerName: customer.customerName || '',
      gender: customer.gender || 'Male',
      ageGroup: customer.ageGroup || '25-34',
      preferredFood: customer.preferredFood || 'Veg',
      customerPhone: customer.customerPhone || '',
      customerEmail: customer.customerEmail || '',
      address: customer.address || ''
    });
    setShowModal(true);
  };

  const closeFormModal = useCallback(() => {
    setShowModal(false);
    setEditingCustomer(null);
    setFormError('');
    restoreFocus();
  }, []);

  const closeConfirmDialog = useCallback(() => {
    setConfirmDialog(null);
    restoreFocus();
  }, []);

  // Download Sample CSV template
  const handleDownloadSampleCsv = useCallback(() => {
    const csvRows = [
      'customerName,gender,ageGroup,preferredFood,customerPhone,customerEmail,address',
      '"Aarav Sharma",Male,25-34,Veg,9876543210,aarav@example.com,"12 MG Road, Sector 14"',
      '"Priya Verma",Female,35-44,Non-Veg,9123456780,priya@example.com,"45 Park Street, Block B"'
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'customers_sample.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Sample CSV downloaded (customers_sample.csv).');
  }, [showToast]);

  // Trigger hidden file input
  const handleTriggerCsvUpload = useCallback(() => {
    if (csvInputRef.current) {
      csvInputRef.current.click();
    }
  }, []);

  // Parse and upload selected CSV file
  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const userEmail = getLoggedInEmail();
    if (!userEmail) {
      showToast('No logged-in user found. Please sign in first.', 'error');
      return;
    }

    setImportingCsv(true);
    try {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        showToast('CSV file is empty or missing customer rows.', 'error');
        setImportingCsv(false);
        return;
      }

      const rawHeaders = parseCsvLine(lines[0]).map(normalizeHeaderKey);
      const colIndex = {
        name: rawHeaders.findIndex((h) =>
          ['customername', 'name', 'fullname'].includes(h)
        ),
        gender: rawHeaders.findIndex((h) => h === 'gender'),
        ageGroup: rawHeaders.findIndex((h) => ['agegroup', 'age'].includes(h)),
        preferredFood: rawHeaders.findIndex((h) =>
          ['preferredfood', 'food', 'diet', 'preference'].includes(h)
        ),
        phone: rawHeaders.findIndex((h) =>
          ['customerphone', 'phone', 'phonenumber', 'mobile', 'mobilenumber'].includes(h)
        ),
        email: rawHeaders.findIndex((h) =>
          ['customeremail', 'email', 'emailaddress'].includes(h)
        ),
        address: rawHeaders.findIndex((h) =>
          ['address', 'deliveryaddress', 'area'].includes(h)
        )
      };

      if (colIndex.name === -1 || colIndex.phone === -1) {
        showToast(
          'Invalid CSV headers. Download Sample CSV for the required columns.',
          'error'
        );
        setImportingCsv(false);
        return;
      }

      let importedCount = 0;
      let skippedCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const nameVal = (cols[colIndex.name] || '').trim();
        const phoneVal = (cols[colIndex.phone] || '').trim();

        if (!nameVal || !phoneVal) {
          skippedCount++;
          continue;
        }

        const payload = {
          customerName: nameVal,
          gender: colIndex.gender !== -1 ? normalizeGender(cols[colIndex.gender]) : 'Male',
          ageGroup:
            colIndex.ageGroup !== -1 ? normalizeAgeGroup(cols[colIndex.ageGroup]) : '25-34',
          preferredFood:
            colIndex.preferredFood !== -1
              ? normalizeFood(cols[colIndex.preferredFood])
              : 'Veg',
          customerPhone: phoneVal,
          whatsappNumber: phoneVal,
          customerEmail: colIndex.email !== -1 ? (cols[colIndex.email] || '').trim() : '',
          address: colIndex.address !== -1 ? (cols[colIndex.address] || '').trim() : '',
          restaurantEmail: userEmail
        };

        try {
          const res = await fetch(`${API_BASE_URL}/api/v1/customers`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
          if (res.ok) {
            importedCount++;
          } else {
            skippedCount++;
          }
        } catch {
          skippedCount++;
        }
      }

      fetchCustomers();
      if (importedCount > 0) {
        showToast(
          `Imported ${importedCount} customer${importedCount === 1 ? '' : 's'}${
            skippedCount > 0 ? ` (${skippedCount} skipped)` : ''
          }.`
        );
      } else {
        showToast('No valid customer rows could be imported from CSV.', 'error');
      }
    } catch (err) {
      console.error('CSV import error:', err);
      showToast('Failed to read CSV file.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  // Trap Tab inside active modal
  useEffect(() => {
    const activeModalNode = confirmDialog
      ? confirmModalRef.current
      : showModal
        ? formModalRef.current
        : null;

    if (!activeModalNode) return;

    const focusable = activeModalNode.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length > 0) {
      window.setTimeout(() => focusable[0].focus(), 0);
    }

    const handleModalTab = (e) => {
      if (e.key !== 'Tab' || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    activeModalNode.addEventListener('keydown', handleModalTab);
    return () => activeModalNode.removeEventListener('keydown', handleModalTab);
  }, [showModal, confirmDialog]);

  // Global keyboard shortcuts (Escape, Alt+N, Alt+U, Alt+S)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (confirmDialog) {
          e.preventDefault();
          closeConfirmDialog();
          return;
        }
        if (showModal) {
          e.preventDefault();
          closeFormModal();
          return;
        }
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !showModal && !confirmDialog) {
        const key = e.key.toLowerCase();
        if (key === 'n') {
          e.preventDefault();
          openAddModal();
        } else if (key === 'u') {
          e.preventDefault();
          handleTriggerCsvUpload();
        } else if (key === 's') {
          e.preventDefault();
          handleDownloadSampleCsv();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    confirmDialog,
    showModal,
    closeConfirmDialog,
    closeFormModal,
    openAddModal,
    handleTriggerCsvUpload,
    handleDownloadSampleCsv
  ]);

  // Save (Create or Edit) Customer with 404-safe fallback to POST upsert
  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!formData.customerName.trim() || !formData.customerPhone.trim()) {
      setFormError(t('posEnterNamePhoneAlert'));
      return;
    }
    setFormError('');

    const userEmail = getLoggedInEmail();
    const cleanPhone = formData.customerPhone.trim();
    const existingId = getCustomerId(editingCustomer);
    const isEditing = Boolean(editingCustomer);

    const basePayload = {
      ...editingCustomer,
      ...formData,
      customerName: formData.customerName.trim(),
      customerPhone: cleanPhone,
      whatsappNumber: cleanPhone,
      customerEmail: formData.customerEmail.trim(),
      address: formData.address.trim(),
      restaurantEmail: userEmail
    };

    try {
      let res = null;

      if (isEditing && existingId !== null) {
        const encodedId = encodeURIComponent(existingId);
        const encodedEmail = encodeURIComponent(userEmail);

        res = await fetch(
          `${API_BASE_URL}/api/v1/customers/${encodedId}?email=${encodedEmail}`,
          {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(basePayload)
          }
        );

        if (res.status === 404 || res.status === 405) {
          res = await fetch(`${API_BASE_URL}/api/v1/customers/${encodedId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(basePayload)
          });
        }

        if (res.status === 404 || res.status === 405) {
          res = await fetch(`${API_BASE_URL}/api/v1/customers`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              ...basePayload,
              id: existingId,
              customerId: existingId
            })
          });

          if (res.ok) {
            const created = await res.clone().json().catch(() => null);
            const returnedId = getCustomerId(created);
            if (returnedId !== null && String(returnedId) !== String(existingId)) {
              await fetch(`${API_BASE_URL}/api/v1/customers/${encodedId}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
              }).catch(() => {});
            }
          }
        }
      } else {
        res = await fetch(`${API_BASE_URL}/api/v1/customers`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(basePayload)
        });
      }

      if (res && res.ok) {
        fetchCustomers();
        showToast(isEditing ? 'Customer profile updated.' : 'Customer profile saved.');
        closeFormModal();
      } else {
        setFormError(t('csSaveCustomerFailAlert'));
      }
    } catch (err) {
      setFormError(`${t('smErrorPrefix')}: ${err.message}`);
    }
  };

  // In-app Delete Confirmation (replaces window.confirm)
  const requestDeleteCustomer = (customerObj, localizedName) => {
    const targetId = getCustomerId(customerObj) ?? customerObj.customerPhone;
    rememberFocus();
    setConfirmDialog({
      title: t('csDeleteProfileTitle') || 'Delete Customer',
      message: t('csDeleteCustomerConfirm').replace('{name}', localizedName || ''),
      confirmLabel: t('tbDeleteBtn') || 'Delete',
      onConfirm: async () => {
        closeConfirmDialog();
        try {
          const encodedId = encodeURIComponent(targetId);
          const encodedEmail = encodeURIComponent(getLoggedInEmail());
          let res = await fetch(
            `${API_BASE_URL}/api/v1/customers/${encodedId}?email=${encodedEmail}`,
            {
              method: 'DELETE',
              headers: getAuthHeaders()
            }
          );
          if (res.status === 404) {
            res = await fetch(`${API_BASE_URL}/api/v1/customers/${encodedId}`, {
              method: 'DELETE',
              headers: getAuthHeaders()
            });
          }
          setCustomers((prev) =>
            prev.filter(
              (c) =>
                String(getCustomerId(c)) !== String(targetId) &&
                String(c.customerPhone) !== String(targetId)
            )
          );
          showToast('Customer profile deleted.', 'error');
        } catch {
          setCustomers((prev) =>
            prev.filter(
              (c) =>
                String(getCustomerId(c)) !== String(targetId) &&
                String(c.customerPhone) !== String(targetId)
            )
          );
          showToast('Customer profile deleted.', 'error');
        }
      }
    });
  };

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      (c.customerName || '').toLowerCase().includes(q) ||
      (c.customerPhone || '').toLowerCase().includes(q) ||
      (c.customerEmail || '').toLowerCase().includes(q)
    );
  });

  const getFoodBadgeStyle = (food) => {
    switch (food) {
      case 'Veg':
        return { bg: '#ecfdf5', text: '#065f46', border: '#10b981' };
      case 'Non-Veg':
        return { bg: '#fef2f2', text: '#b91c1c', border: '#f87171' };
      case 'Vegan':
        return { bg: '#f0fdf4', text: '#166534', border: '#4ade80' };
      case 'Eggetarian':
        return { bg: '#fefce8', text: '#854d0e', border: '#facc15' };
      default:
        return { bg: '#f1f5f9', text: '#1e293b', border: '#cbd5e1' };
    }
  };

  const formatGender = (g) => {
    if (!g) return '—';
    if (g === 'Male') return t('posGenderMale');
    if (g === 'Female') return t('posGenderFemale');
    if (g === 'Other') return t('posGenderOther');
    return translateDbValue(g);
  };

  const formatFood = (f) => {
    if (!f) return '';
    if (f === 'Veg') return t('posFoodVeg');
    if (f === 'Non-Veg') return t('posFoodNonVeg');
    if (f === 'Vegan') return t('posFoodVegan');
    if (f === 'Eggetarian') return t('posFoodEggetarian');
    return translateDbValue(f);
  };

  const getInitial = (name) => (name || '?').trim().charAt(0).toUpperCase();

  // Portaled Add/Edit Modal (Full-Page Screen on Mobile)
  const formModalNode = showModal
    ? createPortal(
        <div
          className="cs-portal-root cs-form-overlay"
          style={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-form-modal-title"
          onClick={closeFormModal}
        >
          <form
            ref={formModalRef}
            className="cs-form-modal"
            onSubmit={handleSaveCustomer}
            onClick={(e) => e.stopPropagation()}
            style={styles.modalCard}
            noValidate
          >
            <div
              className="cs-modal-head"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px'
              }}
            >
              <h3
                id="cs-form-modal-title"
                style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}
              >
                {editingCustomer ? '✏️ Edit Customer Profile' : t('csAddNewProfileTitle')}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={closeFormModal}
                style={styles.closeXBtn}
              >
                ✕
              </button>
            </div>

            <div className="cs-modal-body">
              {formError && (
                <div style={styles.inlineAlert} role="alert">
                  {formError}
                </div>
              )}

              <label style={styles.label} htmlFor="cs-cust-name">
                {t('posCustomerNameRequired')}
              </label>
              <input
                id="cs-cust-name"
                type="text"
                style={styles.input}
                placeholder={t('posFullNamePlaceholder')}
                value={formData.customerName}
                onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                required
              />

              <div className="cs-field-pair" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={styles.label} htmlFor="cs-cust-gender">
                    {t('posGenderLabel')}
                  </label>
                  <select
                    id="cs-cust-gender"
                    style={styles.input}
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                  >
                    <option value="Male">{t('posGenderMale')}</option>
                    <option value="Female">{t('posGenderFemale')}</option>
                    <option value="Other">{t('posGenderOther')}</option>
                  </select>
                </div>

                <div style={{ flex: '1 1 140px' }}>
                  <label style={styles.label} htmlFor="cs-cust-age">
                    {t('posAgeGroupLabel')}
                  </label>
                  <select
                    id="cs-cust-age"
                    style={styles.input}
                    value={formData.ageGroup}
                    onChange={(e) => setFormData({ ...formData, ageGroup: e.target.value })}
                  >
                    {AGE_GROUPS.map((ag) => (
                      <option key={ag} value={ag}>
                        {ag} {t('csYearsWord')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cs-field-pair" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={styles.label} htmlFor="cs-cust-food">
                    {t('posPreferredFoodLabel')}
                  </label>
                  <select
                    id="cs-cust-food"
                    style={styles.input}
                    value={formData.preferredFood}
                    onChange={(e) => setFormData({ ...formData, preferredFood: e.target.value })}
                  >
                    <option value="Veg">{t('posFoodVeg')}</option>
                    <option value="Non-Veg">{t('posFoodNonVeg')}</option>
                    <option value="Vegan">{t('posFoodVegan')}</option>
                    <option value="Eggetarian">{t('posFoodEggetarian')}</option>
                  </select>
                </div>

                <div style={{ flex: '1 1 140px' }}>
                  <label style={styles.label} htmlFor="cs-cust-phone">
                    {t('posPhoneNumberRequired')}
                  </label>
                  <input
                    id="cs-cust-phone"
                    type="tel"
                    style={styles.input}
                    placeholder={t('posTenDigitMobile')}
                    value={formData.customerPhone}
                    onChange={(e) =>
                      setFormData({ ...formData, customerPhone: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <label style={styles.label} htmlFor="cs-cust-email">
                {t('posEmailAddressLabel')}
              </label>
              <input
                id="cs-cust-email"
                type="email"
                style={styles.input}
                placeholder="customer@email.com"
                value={formData.customerEmail}
                onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
              />

              <label style={styles.label} htmlFor="cs-cust-addr">
                {t('receiptDeliveryAddress')}
              </label>
              <textarea
                id="cs-cust-addr"
                style={{ ...styles.input, height: '65px', resize: 'none' }}
                placeholder={t('posAddressPlaceholder')}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              />
            </div>

            <div className="cs-modal-actions" style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button type="submit" style={styles.saveCustomerBtn}>
                {editingCustomer ? 'Update Profile' : t('csSaveProfileBtn')}
              </button>
              <button type="button" onClick={closeFormModal} style={styles.cancelModalBtn}>
                {t('cancelBtn')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )
    : null;

  // Portaled Delete Confirmation Modal (App-Level Dialog)
  const confirmModalNode = confirmDialog
    ? createPortal(
        <div
          className="cs-portal-root cs-confirm-overlay"
          style={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-confirm-title"
          onClick={closeConfirmDialog}
        >
          <div
            ref={confirmModalRef}
            className="cs-confirm-card"
            style={{ ...styles.modalCard, width: 'min(420px, 100%)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px'
              }}
            >
              <h3
                id="cs-confirm-title"
                style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}
              >
                🗑️ {confirmDialog.title}
              </h3>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                onClick={closeConfirmDialog}
                style={styles.closeXBtn}
              >
                ✕
              </button>
            </div>
            <p
              className="cs-confirm-msg"
              style={{
                margin: '0 0 20px 0',
                fontSize: '14px',
                fontWeight: '600',
                color: '#1e293b',
                lineHeight: 1.5
              }}
            >
              {confirmDialog.message}
            </p>
            <div className="cs-confirm-actions" style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={closeConfirmDialog} style={styles.cancelModalBtn}>
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                style={styles.dangerBtn}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <div style={styles.container} className="mu-root cs-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

        @keyframes cs-page-in {
          from { transform: translateX(100%); }
          to { transform: none; }
        }

        .cs-root, .cs-portal-root {
          color-scheme: light;
          color: #0f172a;
          font-family: 'Manrope', 'Inter', system-ui, -apple-system, sans-serif;
        }
        .cs-root input,
        .cs-root select,
        .cs-root textarea,
        .cs-portal-root input,
        .cs-portal-root select,
        .cs-portal-root textarea {
          color: #0f172a !important;
          background-color: #ffffff !important;
        }
        .cs-root select option,
        .cs-portal-root select option {
          color: #0f172a !important;
          background-color: #ffffff !important;
        }
        .cs-root input::placeholder,
        .cs-root textarea::placeholder,
        .cs-portal-root input::placeholder,
        .cs-portal-root textarea::placeholder {
          color: #64748b !important;
          opacity: 1 !important;
        }
        .cs-root button:focus-visible,
        .cs-root input:focus-visible,
        .cs-root select:focus-visible,
        .cs-root textarea:focus-visible,
        .cs-portal-root button:focus-visible,
        .cs-portal-root input:focus-visible,
        .cs-portal-root select:focus-visible,
        .cs-portal-root textarea:focus-visible {
          outline: 3px solid #2563eb !important;
          outline-offset: 2px;
        }
        .cs-kbd-hint {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
          font-size: 12px;
          font-weight: 700;
          color: #334155;
          background: #ffffff;
          padding: 7px 12px;
          border-radius: 12px;
          border: 1px solid #cbd5e1;
        }
        .cs-kbd-hint kbd {
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          padding: 1px 6px;
          font-family: inherit;
          font-size: 11px;
          font-weight: 800;
          color: #0f172a;
        }

        /* Mobile card list is completely hidden on web/desktop */
        .cs-mobile-list {
          display: none;
        }

        /* ---------- ultra-compact mobile view only (web/desktop untouched) ---------- */
        @media (max-width: 640px) {
          .cs-root {
            padding: 6px !important;
          }

          /* Ultra-compact header & actions */
          .cs-header-row {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 5px !important;
            margin-bottom: 8px !important;
          }
          .cs-search-group {
            width: 100% !important;
            gap: 3px !important;
            flex-direction: column !important;
            align-items: stretch !important;
          }
          .cs-search-input {
            width: 100% !important;
            padding: 7px 10px !important;
            font-size: 11px !important;
            border-radius: 8px !important;
            box-sizing: border-box !important;
          }
          .cs-profile-count {
            font-size: 10px !important;
            color: #475569 !important;
          }
          .cs-kbd-hint {
            display: none !important;
          }
          .cs-actions-group {
            width: 100% !important;
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 5px !important;
          }
          .cs-secondary-btn,
          .cs-primary-btn {
            padding: 6px 4px !important;
            font-size: 10px !important;
            border-radius: 7px !important;
            text-align: center !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }

          /* Swap wide table for ultra-compact mobile cards */
          .cs-table-card {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            overflow: visible !important;
          }
          .cs-desktop-table {
            display: none !important;
          }
          .cs-mobile-list {
            display: flex !important;
            flex-direction: column;
            gap: 5px;
          }
          .cs-mobile-card {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 6px 8px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
            display: flex;
            flex-direction: column;
            gap: 4px;
          }
          .cs-mc-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
          }
          .cs-mc-user {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
          }
          .cs-mc-avatar {
            width: 20px !important;
            height: 20px !important;
            font-size: 9.5px !important;
          }
          .cs-mc-name-row {
            display: flex;
            align-items: baseline;
            gap: 5px;
            min-width: 0;
            flex-wrap: nowrap;
          }
          .cs-mc-name {
            font-size: 11.5px;
            font-weight: 800;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .cs-mc-phone {
            font-size: 10px;
            font-weight: 700;
            color: #475569;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .cs-mc-badge {
            padding: 1px 5px !important;
            font-size: 8.5px !important;
            line-height: 1.3 !important;
          }
          .cs-mc-details {
            font-size: 9.5px;
            font-weight: 600;
            color: #64748b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .cs-mc-foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            padding-top: 4px;
            border-top: 1px solid #f1f5f9;
          }
          .cs-mc-meta {
            display: flex;
            align-items: center;
            gap: 4px;
            min-width: 0;
          }
          .cs-mc-chip {
            background: #f1f5f9;
            color: #334155;
            border: 1px solid #e2e8f0;
            border-radius: 4px;
            padding: 1px 4px;
            font-size: 9px;
            font-weight: 700;
            white-space: nowrap;
          }
          .cs-mc-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
          }
          .cs-mc-btn {
            padding: 2px 6px !important;
            font-size: 9.5px !important;
            border-radius: 5px !important;
            line-height: 1.3 !important;
          }
          .cs-state-box {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 24px 12px !important;
            font-size: 11px !important;
          }

          /* Full-page app screen for Add/Edit modal on mobile */
          .cs-form-overlay {
            align-items: stretch !important;
            justify-content: stretch !important;
            padding: 0 !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
          .cs-form-modal {
            width: 100vw !important;
            max-width: none !important;
            height: 100dvh !important;
            max-height: 100dvh !important;
            border-radius: 0 !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
            animation: cs-page-in 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
          }
          .cs-modal-head {
            flex-shrink: 0;
            margin-bottom: 0 !important;
            padding: 10px 12px !important;
            border-bottom: 1px solid #e2e8f0;
            background: #ffffff;
          }
          .cs-modal-head h3 {
            font-size: 14px !important;
          }
          .cs-modal-body {
            flex: 1 1 auto;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            padding: 10px 12px 14px !important;
          }
          .cs-modal-body label {
            font-size: 10px !important;
            margin-bottom: 3px !important;
          }
          .cs-modal-body input,
          .cs-modal-body select,
          .cs-modal-body textarea {
            padding: 8px 9px !important;
            font-size: 11.5px !important;
            border-radius: 8px !important;
            margin-bottom: 8px !important;
          }
          .cs-field-pair {
            gap: 6px !important;
          }
          .cs-field-pair > div {
            flex: 1 1 calc(50% - 3px) !important;
            min-width: 0 !important;
          }
          .cs-modal-actions {
            flex-shrink: 0;
            margin-top: 0 !important;
            gap: 6px !important;
            padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px)) !important;
            border-top: 1px solid #e2e8f0;
            background: #ffffff;
          }
          .cs-modal-actions button {
            padding: 9px !important;
            font-size: 11.5px !important;
            border-radius: 8px !important;
          }

          /* Compact in-app confirm dialog & toast on mobile */
          .cs-confirm-card {
            padding: 14px !important;
            border-radius: 12px !important;
          }
          .cs-confirm-card h3 {
            font-size: 14px !important;
          }
          .cs-confirm-msg {
            font-size: 11.5px !important;
            margin-bottom: 12px !important;
          }
          .cs-confirm-actions button {
            padding: 8px 10px !important;
            font-size: 11px !important;
          }
          .cs-toast {
            left: 10px !important;
            right: 10px !important;
            bottom: 12px !important;
            font-size: 11px !important;
            padding: 8px 12px !important;
            text-align: center !important;
          }
        }
      `}</style>

      {/* Hidden CSV File Input */}
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        style={{ display: 'none' }}
        onChange={handleCsvFileChange}
      />

      {/* Header Bar */}
      <div className="cs-header-row" style={styles.headerRow}>
        <div className="cs-search-group" style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, flexWrap: 'wrap' }}>
          <input
            type="text"
            aria-label={t('csSearchPlaceholder')}
            className="cs-search-input"
            style={styles.searchBar}
            placeholder={`🔍 ${t('csSearchPlaceholder')}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <span className="cs-profile-count" style={styles.profileCount}>
            {t('csProfilesRegistered').replace('{count}', String(customers.length))}
          </span>
        </div>

        <div className="cs-actions-group" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="cs-kbd-hint" aria-label="Keyboard navigation shortcuts">
            <span>
              ⌨️ <kbd>Tab</kbd> Navigate
            </span>
            <span>
              <kbd>Enter</kbd> Select
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>N</kbd> Add
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>U</kbd> CSV
            </span>
            <span>
              <kbd>Esc</kbd> Close Modal
            </span>
          </div>

          <button
            type="button"
            className="cs-secondary-btn"
            onClick={handleDownloadSampleCsv}
            onMouseEnter={() => setHoveredBtn('sample')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{
              ...styles.secondaryBtn,
              background: hoveredBtn === 'sample' ? '#e2e8f0' : '#f1f5f9'
            }}
          >
            📄 Sample CSV
          </button>

          <button
            type="button"
            className="cs-secondary-btn"
            disabled={importingCsv}
            onClick={handleTriggerCsvUpload}
            onMouseEnter={() => setHoveredBtn('upload')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{
              ...styles.secondaryBtn,
              background: hoveredBtn === 'upload' ? '#e2e8f0' : '#f1f5f9',
              opacity: importingCsv ? 0.7 : 1
            }}
          >
            📤 {importingCsv ? 'Importing...' : t('csUploadCsvBtn')}
          </button>

          <button
            type="button"
            className="cs-primary-btn"
            onClick={openAddModal}
            onMouseEnter={() => setHoveredBtn('add')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{
              ...styles.primaryBtn,
              background: hoveredBtn === 'add' ? '#065f46' : '#047857',
              boxShadow:
                hoveredBtn === 'add'
                  ? '0 6px 16px rgba(4,120,87,0.35)'
                  : '0 2px 6px rgba(4,120,87,0.2)'
            }}
          >
            + {t('posAddCustomerBtn')}
          </button>
        </div>
      </div>

      {/* CRM Table (Desktop) & Ultra-Compact Cards (Mobile) */}
      <div className="cs-table-card" style={styles.tableCard}>
        {loading ? (
          <div className="cs-state-box" style={{ padding: '50px', textAlign: 'center', color: '#1e293b', fontWeight: '700' }}>
            <div className="mu-spinner" />
            <div style={{ marginTop: '12px' }}>{t('csLoadingProfiles')}</div>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="cs-state-box" style={{ padding: '60px', textAlign: 'center', color: '#334155', fontWeight: '700' }}>
            <div style={{ fontSize: '40px', marginBottom: '8px' }}>👥</div>
            {t('csNoCustomersFound')}
          </div>
        ) : (
          <>
            {/* Desktop Table View (untouched) */}
            <div className="cs-desktop-table" style={{ overflowX: 'auto' }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>{t('mnNameCol').toUpperCase()}</th>
                    <th style={styles.th}>{t('posGenderLabel').toUpperCase()}</th>
                    <th style={styles.th}>{t('posAgeGroupLabel').toUpperCase()}</th>
                    <th style={styles.th}>{t('posPreferredFoodLabel').toUpperCase()}</th>
                    <th style={styles.th}>{t('tbPhoneUpper')}</th>
                    <th style={styles.th}>{t('emailLoginId').split(' ')[0].toUpperCase()}</th>
                    <th style={styles.th}>
                      {t('smAreaLabel').toUpperCase()} / {t('csAddressColUpper')}
                    </th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>
                      {t('rpActionsCol').toUpperCase()}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCustomers.map((c, index) => {
                    const foodStyle = getFoodBadgeStyle(c.preferredFood);
                    const isHovered = hoveredRow === index;
                    const cName = getLocalizedField(c, 'customerName') || c.customerName;
                    const cAddr = getLocalizedField(c, 'address') || c.address;

                    return (
                      <tr
                        key={getCustomerId(c) || c.customerPhone || index}
                        onMouseEnter={() => setHoveredRow(index)}
                        onMouseLeave={() => setHoveredRow(null)}
                        style={{
                          ...styles.tr,
                          background: isHovered ? '#f1f5f9' : '#ffffff'
                        }}
                      >
                        <td style={{ ...styles.td, fontWeight: '800', color: '#0f172a' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={styles.avatar}>{getInitial(cName)}</span>
                            <span>{cName}</span>
                          </div>
                        </td>
                        <td style={{ ...styles.td, color: '#1e293b', fontWeight: '700' }}>
                          {formatGender(c.gender)}
                        </td>
                        <td style={styles.td}>
                          <span style={styles.ageBadge}>{c.ageGroup || '—'}</span>
                        </td>
                        <td style={styles.td}>
                          {c.preferredFood && (
                            <span
                              style={{
                                ...styles.badge,
                                background: foodStyle.bg,
                                color: foodStyle.text,
                                borderColor: foodStyle.border
                              }}
                            >
                              {formatFood(c.preferredFood)}
                            </span>
                          )}
                        </td>
                        <td style={{ ...styles.td, color: '#0f172a', fontWeight: '800' }}>
                          {c.customerPhone || '—'}
                        </td>
                        <td style={{ ...styles.td, color: '#1e293b', fontWeight: '600' }}>
                          {c.customerEmail || '—'}
                        </td>
                        <td
                          style={{
                            ...styles.td,
                            color: '#334155',
                            fontWeight: '600',
                            maxWidth: '200px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {cAddr || '—'}
                        </td>
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div
                            style={{
                              display: 'inline-flex',
                              gap: '8px',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              title={`Edit ${cName || 'customer'}`}
                              aria-label={`Edit ${cName || 'customer'}`}
                              style={styles.editRowBtn}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteCustomer(c, cName)}
                              title={t('csDeleteProfileTitle')}
                              aria-label={`Delete ${cName || 'customer'}`}
                              style={styles.deleteRowBtn}
                            >
                              🗑️ {t('tbDeleteBtn')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Ultra-Compact Mobile Cards View (<= 640px only) */}
            <div className="cs-mobile-list">
              {filteredCustomers.map((c, index) => {
                const foodStyle = getFoodBadgeStyle(c.preferredFood);
                const cName = getLocalizedField(c, 'customerName') || c.customerName;
                const cAddr = getLocalizedField(c, 'address') || c.address;

                return (
                  <div
                    key={getCustomerId(c) || c.customerPhone || index}
                    className="cs-mobile-card"
                  >
                    <div className="cs-mc-top">
                      <div className="cs-mc-user">
                        <span className="cs-mc-avatar" style={styles.avatar}>
                          {getInitial(cName)}
                        </span>
                        <div className="cs-mc-name-row">
                          <span className="cs-mc-name">{cName}</span>
                          <span className="cs-mc-phone">· {c.customerPhone || '—'}</span>
                        </div>
                      </div>
                      {c.preferredFood && (
                        <span
                          className="cs-mc-badge"
                          style={{
                            ...styles.badge,
                            background: foodStyle.bg,
                            color: foodStyle.text,
                            borderColor: foodStyle.border,
                            flexShrink: 0
                          }}
                        >
                          {formatFood(c.preferredFood)}
                        </span>
                      )}
                    </div>

                    {(c.customerEmail || cAddr) && (
                      <div className="cs-mc-details">
                        {[c.customerEmail, cAddr].filter(Boolean).join(' · ')}
                      </div>
                    )}

                    <div className="cs-mc-foot">
                      <div className="cs-mc-meta">
                        <span className="cs-mc-chip">{formatGender(c.gender)}</span>
                        {c.ageGroup && <span className="cs-mc-chip">{c.ageGroup}</span>}
                      </div>

                      <div className="cs-mc-actions">
                        <button
                          type="button"
                          className="cs-mc-btn"
                          onClick={() => openEditModal(c)}
                          aria-label={`Edit ${cName || 'customer'}`}
                          style={styles.editRowBtn}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          className="cs-mc-btn"
                          onClick={() => requestDeleteCustomer(c, cName)}
                          aria-label={`Delete ${cName || 'customer'}`}
                          style={styles.deleteRowBtn}
                        >
                          🗑️ {t('tbDeleteBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {formModalNode}
      {confirmModalNode}

      {/* In-App Toast Notification */}
      {toast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="cs-toast"
            style={{
              ...styles.toast,
              ...(toast.type === 'error' ? styles.toastError : {})
            }}
          >
            {toast.text}
          </div>,
          document.body
        )}
    </div>
  );
}

const styles = {
  container: {
    padding: '24px',
    background: 'linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%)',
    minHeight: '100vh',
    color: '#0f172a',
    fontFamily: "'Manrope', 'Inter', system-ui, -apple-system, sans-serif",
    boxSizing: 'border-box',
    overflowY: 'auto'
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '22px',
    gap: '15px',
    flexWrap: 'wrap'
  },
  searchBar: {
    width: '300px',
    maxWidth: '100%',
    padding: '11px 16px',
    borderRadius: '12px',
    border: '1.5px solid #cbd5e1',
    background: '#ffffff',
    color: '#0f172a',
    fontSize: '13px',
    fontWeight: '700',
    boxShadow: '0 2px 6px rgba(15,23,42,0.04)'
  },
  profileCount: {
    fontSize: '13px',
    color: '#1e293b',
    fontWeight: '700'
  },
  primaryBtn: {
    background: '#047857',
    color: '#ffffff',
    border: 'none',
    padding: '11px 18px',
    borderRadius: '12px',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer'
  },
  secondaryBtn: {
    background: '#f1f5f9',
    color: '#0f172a',
    border: '1.5px solid #cbd5e1',
    padding: '10px 14px',
    borderRadius: '12px',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer'
  },
  tableCard: {
    background: '#ffffff',
    borderRadius: '16px',
    border: '1.5px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 6px 20px rgba(15,23,42,0.05)'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '820px' },
  thRow: { background: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' },
  th: {
    padding: '14px 16px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#1e293b',
    letterSpacing: '0.04em'
  },
  tr: { borderBottom: '1px solid #e2e8f0', transition: 'background 0.15s ease' },
  td: { padding: '14px 16px', fontSize: '13px', color: '#1e293b', fontWeight: '600' },
  avatar: {
    width: '30px',
    height: '30px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #10b981, #047857)',
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    fontWeight: '800',
    flexShrink: 0
  },
  badge: {
    padding: '3px 10px',
    borderRadius: '999px',
    fontSize: '11px',
    fontWeight: '800',
    border: '1px solid'
  },
  ageBadge: {
    background: '#f1f5f9',
    color: '#0f172a',
    border: '1px solid #cbd5e1',
    padding: '3px 8px',
    borderRadius: '6px',
    fontSize: '11px',
    fontWeight: '800'
  },
  editRowBtn: {
    background: '#eff6ff',
    color: '#1e40af',
    border: '1px solid #93c5fd',
    padding: '5px 10px',
    borderRadius: '8px',
    fontWeight: '800',
    fontSize: '11px',
    cursor: 'pointer'
  },
  deleteRowBtn: {
    background: '#fef2f2',
    color: '#b91c1c',
    border: '1px solid #fca5a5',
    padding: '5px 10px',
    borderRadius: '8px',
    fontWeight: '800',
    fontSize: '11px',
    cursor: 'pointer'
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    width: '100%',
    height: '100%',
    background: 'rgba(15, 23, 42, 0.6)',
    backdropFilter: 'blur(5px)',
    WebkitBackdropFilter: 'blur(5px)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '16px',
    boxSizing: 'border-box',
    zIndex: 9999
  },
  modalCard: {
    width: 'min(460px, 100%)',
    maxHeight: '90vh',
    overflowY: 'auto',
    background: '#ffffff',
    color: '#0f172a',
    padding: '28px',
    borderRadius: '20px',
    textAlign: 'left',
    boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
    border: '1px solid #cbd5e1',
    boxSizing: 'border-box'
  },
  inlineAlert: {
    background: '#fef2f2',
    color: '#991b1b',
    border: '1.5px solid #fca5a5',
    padding: '10px 12px',
    borderRadius: '10px',
    fontSize: '12px',
    fontWeight: '800',
    marginBottom: '12px'
  },
  label: {
    fontSize: '12px',
    fontWeight: '800',
    display: 'block',
    marginBottom: '4px',
    color: '#0f172a'
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '10px',
    border: '1.5px solid #cbd5e1',
    fontSize: '13px',
    fontWeight: '700',
    color: '#0f172a',
    boxSizing: 'border-box',
    marginBottom: '12px',
    background: '#ffffff'
  },
  closeXBtn: {
    background: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '50%',
    width: '30px',
    height: '30px',
    fontSize: '14px',
    fontWeight: '800',
    color: '#0f172a',
    cursor: 'pointer'
  },
  saveCustomerBtn: {
    flex: 1,
    background: '#047857',
    color: '#ffffff',
    border: 'none',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer'
  },
  cancelModalBtn: {
    flex: 1,
    background: '#f1f5f9',
    color: '#0f172a',
    border: '1px solid #cbd5e1',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer'
  },
  dangerBtn: {
    flex: 1,
    background: '#dc2626',
    color: '#ffffff',
    border: 'none',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer'
  },
  toast: {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    background: '#ecfdf5',
    color: '#065f46',
    border: '2px solid #6ee7b7',
    padding: '12px 20px',
    borderRadius: '12px',
    fontWeight: '800',
    fontSize: '13px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
    zIndex: 10000
  },
  toastError: {
    background: '#fef2f2',
    color: '#991b1b',
    borderColor: '#fca5a5'
  }
};
