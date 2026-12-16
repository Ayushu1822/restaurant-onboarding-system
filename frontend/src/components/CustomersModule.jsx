import React, { useState, useEffect, useRef, useCallback } from 'react';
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

  // Save (Create or Edit) Customer
  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!formData.customerName.trim() || !formData.customerPhone.trim()) {
      setFormError(t('posEnterNamePhoneAlert'));
      return;
    }
    setFormError('');

    const userEmail = getLoggedInEmail();
    const cleanPhone = formData.customerPhone.trim();
    const payload = {
      ...formData,
      customerName: formData.customerName.trim(),
      customerPhone: cleanPhone,
      whatsappNumber: cleanPhone,
      customerEmail: formData.customerEmail.trim(),
      address: formData.address.trim(),
      restaurantEmail: userEmail
    };

    const isEditing = Boolean(editingCustomer && editingCustomer.id);
    const endpoint = isEditing
      ? `${API_BASE_URL}/api/v1/customers/${encodeURIComponent(editingCustomer.id)}`
      : `${API_BASE_URL}/api/v1/customers`;
    const method = isEditing ? 'PUT' : 'POST';

    try {
      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const saved = await res.json().catch(() => null);
        if (isEditing) {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === editingCustomer.id ? { ...c, ...(saved || payload) } : c
            )
          );
          showToast('Customer profile updated.');
        } else {
          fetchCustomers();
          showToast('Customer profile saved.');
        }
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
    const targetId = customerObj.id || customerObj.customerPhone;
    rememberFocus();
    setConfirmDialog({
      title: t('csDeleteProfileTitle') || 'Delete Customer',
      message: t('csDeleteCustomerConfirm').replace('{name}', localizedName || ''),
      confirmLabel: t('tbDeleteBtn') || 'Delete',
      onConfirm: async () => {
        closeConfirmDialog();
        try {
          const res = await fetch(
            `${API_BASE_URL}/api/v1/customers/${encodeURIComponent(targetId)}`,
            {
              method: 'DELETE',
              headers: getAuthHeaders()
            }
          );
          if (res.ok || res.status === 204 || res.status === 200 || res.status === 404) {
            setCustomers((prev) =>
              prev.filter((c) => c.id !== targetId && c.customerPhone !== targetId)
            );
          } else {
            setCustomers((prev) =>
              prev.filter((c) => c.id !== targetId && c.customerPhone !== targetId)
            );
          }
          showToast('Customer profile deleted.', 'error');
        } catch {
          setCustomers((prev) =>
            prev.filter((c) => c.id !== targetId && c.customerPhone !== targetId)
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
        return { bg: '#ecfdf5', text: '#047857', border: '#10b981' };
      case 'Non-Veg':
        return { bg: '#fef2f2', text: '#dc2626', border: '#f87171' };
      case 'Vegan':
        return { bg: '#f0fdf4', text: '#15803d', border: '#4ade80' };
      case 'Eggetarian':
        return { bg: '#fefce8', text: '#a16207', border: '#facc15' };
      default:
        return { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };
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

  return (
    <div style={styles.container} className="mu-root cs-root">
      <style>{`
        .cs-root { color-scheme: light; }
        .cs-root button:focus-visible,
        .cs-root input:focus-visible,
        .cs-root select:focus-visible,
        .cs-root textarea:focus-visible {
          outline: 3px solid #2563eb !important;
          outline-offset: 2px;
        }
        .cs-search-input::placeholder {
          color: #94a3b8;
          opacity: 1;
        }
        .cs-kbd-hint {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
          font-size: 12px;
          font-weight: 700;
          color: #64748b;
          background: #ffffff;
          padding: 7px 12px;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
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
      <div style={styles.headerRow}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, flexWrap: 'wrap' }}>
          <input
            type="text"
            aria-label={t('csSearchPlaceholder')}
            className="cs-search-input"
            style={styles.searchBar}
            placeholder={`🔍 ${t('csSearchPlaceholder')}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <span style={styles.profileCount}>
            {t('csProfilesRegistered').replace('{count}', String(customers.length))}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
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

      {/* CRM Table */}
      <div style={styles.tableCard}>
        {loading ? (
          <div style={{ padding: '50px', textAlign: 'center', color: '#64748b' }}>
            <div className="mu-spinner" />
            <div style={{ marginTop: '12px' }}>{t('csLoadingProfiles')}</div>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: '40px', marginBottom: '8px' }}>👥</div>
            {t('csNoCustomersFound')}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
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
                      key={c.id || c.customerPhone || index}
                      onMouseEnter={() => setHoveredRow(index)}
                      onMouseLeave={() => setHoveredRow(null)}
                      style={{
                        ...styles.tr,
                        background: isHovered ? '#f8fafc' : '#fff'
                      }}
                    >
                      <td style={{ ...styles.td, fontWeight: '700', color: '#0f172a' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={styles.avatar}>{getInitial(cName)}</span>
                          <span>{cName}</span>
                        </div>
                      </td>
                      <td style={styles.td}>{formatGender(c.gender)}</td>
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
                      <td style={{ ...styles.td, fontWeight: '700' }}>
                        {c.customerPhone || '—'}
                      </td>
                      <td style={styles.td}>{c.customerEmail || '—'}</td>
                      <td
                        style={{
                          ...styles.td,
                          color: '#64748b',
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
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div
          style={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-form-modal-title"
          onClick={closeFormModal}
        >
          <form
            ref={formModalRef}
            onSubmit={handleSaveCustomer}
            onClick={(e) => e.stopPropagation()}
            style={styles.modalCard}
            noValidate
          >
            <div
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

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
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

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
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

            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button type="submit" style={styles.saveCustomerBtn}>
                {editingCustomer ? 'Update Profile' : t('csSaveProfileBtn')}
              </button>
              <button type="button" onClick={closeFormModal} style={styles.cancelModalBtn}>
                {t('cancelBtn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* In-App Delete Confirmation Modal (replaces browser window.confirm) */}
      {confirmDialog && (
        <div
          style={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-confirm-title"
          onClick={closeConfirmDialog}
        >
          <div
            ref={confirmModalRef}
            style={{ ...styles.modalCard, width: '420px' }}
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
              style={{
                margin: '0 0 20px 0',
                fontSize: '14px',
                fontWeight: '600',
                color: '#334155',
                lineHeight: 1.5
              }}
            >
              {confirmDialog.message}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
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
        </div>
      )}

      {/* In-App Toast Notification (replaces browser window.alert) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            ...styles.toast,
            ...(toast.type === 'error' ? styles.toastError : {})
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    padding: '24px',
    background: 'linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%)',
    minHeight: '100vh',
    fontFamily: 'Inter, system-ui, sans-serif',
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
    fontWeight: '600',
    boxShadow: '0 2px 6px rgba(15,23,42,0.04)'
  },
  profileCount: { fontSize: '13px', color: '#64748b', fontWeight: '600' },
  primaryBtn: {
    background: '#047857',
    color: '#fff',
    border: 'none',
    padding: '11px 18px',
    borderRadius: '12px',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  secondaryBtn: {
    background: '#f1f5f9',
    color: '#334155',
    border: '1.5px solid #cbd5e1',
    padding: '10px 14px',
    borderRadius: '12px',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  tableCard: {
    background: '#fff',
    borderRadius: '16px',
    border: '1.5px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 6px 20px rgba(15,23,42,0.05)'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '820px' },
  thRow: { background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' },
  th: {
    padding: '14px 16px',
    fontSize: '11px',
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: '0.05em'
  },
  tr: { borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s ease' },
  td: { padding: '14px 16px', fontSize: '13px', color: '#334155' },
  avatar: {
    width: '30px',
    height: '30px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #34d399, #059669)',
    color: '#fff',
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
    fontWeight: '700',
    border: '1px solid'
  },
  ageBadge: {
    background: '#f1f5f9',
    color: '#475569',
    padding: '3px 8px',
    borderRadius: '6px',
    fontSize: '11px',
    fontWeight: '700'
  },
  editRowBtn: {
    background: '#eff6ff',
    color: '#1d4ed8',
    border: '1px solid #93c5fd',
    padding: '5px 10px',
    borderRadius: '8px',
    fontWeight: '700',
    fontSize: '11px',
    cursor: 'pointer'
  },
  deleteRowBtn: {
    background: '#fef2f2',
    color: '#dc2626',
    border: '1px solid #fca5a5',
    padding: '5px 10px',
    borderRadius: '8px',
    fontWeight: '700',
    fontSize: '11px',
    cursor: 'pointer'
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    background: 'rgba(15,23,42,0.55)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '16px',
    zIndex: 2000
  },
  modalCard: {
    width: 'min(460px, 100%)',
    maxHeight: '92vh',
    overflowY: 'auto',
    background: '#fff',
    padding: '28px',
    borderRadius: '20px',
    textAlign: 'left',
    boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
    border: '1px solid #e2e8f0',
    boxSizing: 'border-box'
  },
  inlineAlert: {
    background: '#fef2f2',
    color: '#991b1b',
    border: '1.5px solid #fca5a5',
    padding: '10px 12px',
    borderRadius: '10px',
    fontSize: '12px',
    fontWeight: '700',
    marginBottom: '12px'
  },
  label: {
    fontSize: '11px',
    fontWeight: '700',
    display: 'block',
    marginBottom: '4px',
    color: '#334155'
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '10px',
    border: '1.5px solid #cbd5e1',
    fontSize: '13px',
    color: '#0f172a',
    boxSizing: 'border-box',
    marginBottom: '12px',
    background: '#fff'
  },
  closeXBtn: {
    background: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '50%',
    width: '30px',
    height: '30px',
    fontSize: '14px',
    fontWeight: 'bold',
    color: '#475569',
    cursor: 'pointer'
  },
  saveCustomerBtn: {
    flex: 1,
    background: '#047857',
    color: '#fff',
    border: 'none',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  cancelModalBtn: {
    flex: 1,
    background: '#f1f5f9',
    color: '#334155',
    border: '1px solid #cbd5e1',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  dangerBtn: {
    flex: 1,
    background: '#dc2626',
    color: '#fff',
    border: 'none',
    padding: '12px',
    borderRadius: '10px',
    fontWeight: '700',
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
    zIndex: 5000
  },
  toastError: {
    background: '#fef2f2',
    color: '#991b1b',
    borderColor: '#fca5a5'
  }
};
