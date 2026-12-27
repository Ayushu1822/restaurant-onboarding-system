import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const ICON_MAP = {
  Percent: '%',
  Gift: '🎁',
  Truck: '🚚',
  Tag: '🏷️',
  Star: '⭐',
  Zap: '⚡',
  Heart: '❤️',
  Crown: '👑',
  Sparkles: '✨',
  Badge: '🛡️'
};

const GROUP_TYPES = ['Festival', 'Daily', 'Special', 'Custom'];
const OFFER_TYPES = [
  '% Off Order',
  'Flat Off Order',
  '% Off Delivery',
  'Flat Off Delivery',
  'Free Delivery'
];
const ICON_KEYS = Object.keys(ICON_MAP);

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

function getGroupId(g) {
  return g?.id ?? g?.groupId ?? g?.promotionGroupId ?? null;
}

function getPromoId(p) {
  return p?.id ?? p?.promoId ?? p?.promotionId ?? p?.offerId ?? null;
}

async function parseErrorResponse(res, fallbackPrefix) {
  const rawText = await res.text().catch(() => '');
  let detail = '';
  if (rawText) {
    try {
      const json = JSON.parse(rawText);
      detail = json.message || json.error || json.detail || rawText;
    } catch {
      detail = rawText;
    }
  }
  return detail ? `${fallbackPrefix} (${res.status}): ${detail}` : `${fallbackPrefix} (${res.status}).`;
}

export default function PromotionsModule() {
  const { t, translateDbValue, getLocalizedField } = useLanguage();
  const userEmail = getLoggedInEmail();

  const [viewMode, setViewMode] = useState('groups');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [groups, setGroups] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(false);

  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const [editingGroup, setEditingGroup] = useState(null);
  const [editingPromo, setEditingPromo] = useState(null);

  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState('Festival');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupTypeOpen, setGroupTypeOpen] = useState(false);
  const [groupFormError, setGroupFormError] = useState('');

  const [selectedGroup, setSelectedGroup] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [offerIcon, setOfferIcon] = useState('Percent');
  const [offerIconOpen, setOfferIconOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [displayDesc, setDisplayDesc] = useState('');
  const [terms, setTerms] = useState('');
  const [internalName, setInternalName] = useState('');
  const [internalDesc, setInternalDesc] = useState('');
  const [offerType, setOfferType] = useState('% Off Order');
  const [offerTypeOpen, setOfferTypeOpen] = useState(false);
  const [discountVal, setDiscountVal] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [promoFormError, setPromoFormError] = useState('');

  const [startDate, setStartDate] = useState('2026-10-28');
  const [expiryDate, setExpiryDate] = useState('2026-11-27');

  const [totalRedemptions, setTotalRedemptions] = useState('Unlimited');
  const [redemptionsPerCust, setRedemptionsPerCust] = useState('Unlimited');

  const [toast, setToast] = useState(null);

  // Refs for keyboard focus management
  const groupsTabRef = useRef(null);
  const offersTabRef = useRef(null);
  const groupModalRef = useRef(null);
  const promoModalRef = useRef(null);
  const confirmModalRef = useRef(null);
  const lastFocusedRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchData = useCallback(() => {
    if (!userEmail) {
      setGroups([]);
      setPromotions([]);
      return;
    }

    setLoading(true);
    const encodedEmail = encodeURIComponent(userEmail);
    const headers = getAuthHeaders();

    Promise.all([
      fetch(`${API_BASE_URL}/api/v1/promotion-groups?email=${encodedEmail}`, { headers })
        .then(res => (res.ok ? res.json() : []))
        .catch(() => []),
      fetch(`${API_BASE_URL}/api/v1/promotions?email=${encodedEmail}`, { headers })
        .then(res => (res.ok ? res.json() : []))
        .catch(() => [])
    ]).then(([groupData, promoData]) => {
      setGroups(Array.isArray(groupData) ? groupData : []);
      setPromotions(Array.isArray(promoData) ? promoData : []);
      setLoading(false);
    });
  }, [userEmail]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rememberFocus = () => {
    lastFocusedRef.current = document.activeElement;
  };

  const restoreFocus = () => {
    if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
      const target = lastFocusedRef.current;
      window.setTimeout(() => target.focus(), 0);
    }
  };

  const closeGroupModal = useCallback(() => {
    setShowGroupModal(false);
    setGroupTypeOpen(false);
    setGroupFormError('');
    restoreFocus();
  }, []);

  const closePromoModal = useCallback(() => {
    setShowPromoModal(false);
    setOfferIconOpen(false);
    setOfferTypeOpen(false);
    setPromoFormError('');
    restoreFocus();
  }, []);

  const closeConfirmDialog = useCallback(() => {
    setConfirmDialog(null);
    restoreFocus();
  }, []);

  // Trap keyboard Tab inside whichever modal is open
  useEffect(() => {
    const activeModalNode = confirmDialog
      ? confirmModalRef.current
      : showPromoModal
        ? promoModalRef.current
        : showGroupModal
          ? groupModalRef.current
          : null;

    if (activeModalNode) {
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
    }
  }, [showGroupModal, showPromoModal, confirmDialog]);

  const handleOpenCreateGroup = useCallback(() => {
    rememberFocus();
    setEditingGroup(null);
    setGroupName('');
    setGroupType('Festival');
    setGroupDesc('');
    setGroupTypeOpen(false);
    setGroupFormError('');
    setShowGroupModal(true);
  }, []);

  const handleOpenEditGroup = (g) => {
    rememberFocus();
    setEditingGroup(g);
    setGroupName(g.name || '');
    setGroupType(g.type || 'Festival');
    setGroupDesc(g.description || '');
    setGroupTypeOpen(false);
    setGroupFormError('');
    setShowGroupModal(true);
  };

  const handleOpenCreatePromo = useCallback(() => {
    rememberFocus();
    setEditingPromo(null);
    setSelectedGroup(groups[0] ? groups[0].name : '');
    setPromoCode('');
    setOfferIcon('Percent');
    setOfferIconOpen(false);
    setDisplayName('');
    setDisplayDesc('');
    setTerms('');
    setInternalName('');
    setInternalDesc('');
    setOfferType('% Off Order');
    setOfferTypeOpen(false);
    setDiscountVal('10');
    setMinOrder('0');
    setMaxDiscount('');
    setStartDate('2026-10-28');
    setExpiryDate('2026-11-27');
    setPromoFormError('');
    setShowPromoModal(true);
  }, [groups]);

  const handleOpenEditPromo = (p) => {
    rememberFocus();
    setEditingPromo(p);
    setSelectedGroup(p.groupName || '');
    setPromoCode(p.code || '');
    setOfferIcon(p.icon || 'Percent');
    setOfferIconOpen(false);
    setDisplayName(p.displayName || '');
    setDisplayDesc(p.displayDesc || '');
    setTerms(p.terms || '');
    setInternalName(p.internalName || '');
    setInternalDesc(p.internalDesc || '');
    setOfferType(p.offerType || '% Off Order');
    setOfferTypeOpen(false);
    setDiscountVal(p.discountVal || '10');
    setMinOrder(p.minOrder || '0');
    setMaxDiscount(p.maxDiscount || '');
    setStartDate(p.startDate || '2026-10-28');
    setExpiryDate(p.expiryDate || '2026-11-27');
    setTotalRedemptions(p.totalRedemptions || 'Unlimited');
    setRedemptionsPerCust(p.redemptionsPerCust || 'Unlimited');
    setPromoFormError('');
    setShowPromoModal(true);
  };

  // Global keyboard shortcuts (Escape + Alt+1/2/N/G)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (groupTypeOpen || offerIconOpen || offerTypeOpen) {
          e.preventDefault();
          setGroupTypeOpen(false);
          setOfferIconOpen(false);
          setOfferTypeOpen(false);
          return;
        }
        if (confirmDialog) {
          e.preventDefault();
          closeConfirmDialog();
          return;
        }
        if (showPromoModal) {
          e.preventDefault();
          closePromoModal();
          return;
        }
        if (showGroupModal) {
          e.preventDefault();
          closeGroupModal();
          return;
        }
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !showGroupModal && !showPromoModal && !confirmDialog) {
        const key = e.key.toLowerCase();
        if (key === '1') {
          e.preventDefault();
          setViewMode('groups');
          setSelectedGroupFilter(null);
          groupsTabRef.current?.focus();
        } else if (key === '2') {
          e.preventDefault();
          setViewMode('offers');
          offersTabRef.current?.focus();
        } else if (key === 'n') {
          e.preventDefault();
          handleOpenCreatePromo();
        } else if (key === 'g') {
          e.preventDefault();
          handleOpenCreateGroup();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    groupTypeOpen,
    offerIconOpen,
    offerTypeOpen,
    confirmDialog,
    showPromoModal,
    showGroupModal,
    closeConfirmDialog,
    closePromoModal,
    closeGroupModal,
    handleOpenCreatePromo,
    handleOpenCreateGroup
  ]);

  // Keyboard helper for custom dropdown triggers
  const handleCustomSelectKeyDown = (e, isOpen, setOpen, options, currentValue, onSelect) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOpen(!isOpen);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setOpen(true);
      } else {
        const idx = options.indexOf(currentValue);
        const next = options[(idx + 1) % options.length];
        onSelect(next);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setOpen(true);
      } else {
        const idx = options.indexOf(currentValue);
        const prev = options[(idx - 1 + options.length) % options.length];
        onSelect(prev);
      }
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  // In-app confirmation for Group deletion
  const requestDeleteGroup = (groupObj, localizedName) => {
    const gId = getGroupId(groupObj);
    rememberFocus();
    setConfirmDialog({
      title: t('pmDeleteGroupTitle') || 'Delete Promotion Group',
      message: t('pmDeleteGroupConfirm').replace('{name}', localizedName || ''),
      confirmLabel: t('tbDeleteBtn') || 'Delete',
      onConfirm: async () => {
        closeConfirmDialog();
        if (!gId || String(gId).startsWith('group_')) {
          setGroups(prev => prev.filter(g => getGroupId(g) !== gId));
          showToast(t('pmGroupDeletedToast'), 'error');
          return;
        }
        try {
          const res = await fetch(
            `${API_BASE_URL}/api/v1/promotion-groups/${encodeURIComponent(gId)}?email=${encodeURIComponent(userEmail)}`,
            {
              method: 'DELETE',
              headers: getAuthHeaders()
            }
          );
          if (!res.ok && res.status !== 404) {
            throw new Error(await parseErrorResponse(res, 'Failed to delete promotion group'));
          }
          setGroups(prev => prev.filter(g => getGroupId(g) !== gId));
          showToast(t('pmGroupDeletedToast'), 'error');
        } catch (err) {
          console.error('Delete promotion group error:', err);
          showToast(err.message || 'Failed to delete promotion group on server.', 'error');
        }
      }
    });
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!userEmail) {
      setGroupFormError('No logged-in user found! Please sign in first.');
      showToast('No logged-in user found! Please sign in first.', 'error');
      return;
    }
    if (groupName.trim().length < 2) {
      setGroupFormError(t('pmMinTwoCharsAlert'));
      return;
    }
    setGroupFormError('');

    const existingGroupId = getGroupId(editingGroup);
    const payload = {
      name: groupName.trim(),
      type: groupType,
      description: groupDesc || '',
      restaurantEmail: userEmail,
      email: userEmail
    };

    try {
      const endpoint = existingGroupId
        ? `${API_BASE_URL}/api/v1/promotion-groups/${encodeURIComponent(existingGroupId)}`
        : `${API_BASE_URL}/api/v1/promotion-groups`;
      const method = existingGroupId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to save promotion group'));
      }

      const saved = await res.json().catch(() => null);

      if (existingGroupId) {
        setGroups(prev =>
          prev.map(g => (getGroupId(g) === existingGroupId ? { ...g, ...(saved || payload) } : g))
        );
        showToast(t('pmGroupUpdatedToast'));
      } else if (saved && getGroupId(saved)) {
        setGroups(prev => [saved, ...prev]);
        showToast(t('pmGroupCreatedToast'));
      } else {
        fetchData();
        showToast(t('pmGroupCreatedToast'));
      }

      closeGroupModal();
      setGroupName('');
      setGroupDesc('');
      setEditingGroup(null);
    } catch (err) {
      console.error('Save promotion group error:', err);
      setGroupFormError(err.message || 'Failed to save promotion group to database.');
      showToast(err.message || 'Failed to save promotion group to database.', 'error');
    }
  };

  const handleSavePromo = async (e) => {
    e.preventDefault();
    if (!userEmail) {
      setPromoFormError('No logged-in user found! Please sign in first.');
      showToast('No logged-in user found! Please sign in first.', 'error');
      return;
    }
    if (!promoCode.trim() || !displayName.trim()) {
      setPromoFormError(t('pmRequiredPromoAlert'));
      return;
    }
    setPromoFormError('');

    const targetGroup = selectedGroup || (groups[0] ? groups[0].name : 'Default');
    const existingPromoId = getPromoId(editingPromo);

    const payload = {
      groupName: targetGroup,
      code: promoCode.toUpperCase().trim(),
      icon: offerIcon,
      displayName: displayName.trim(),
      displayDesc,
      terms,
      internalName,
      internalDesc,
      offerType,
      discountVal,
      minOrder,
      maxDiscount,
      startDate,
      expiryDate,
      totalRedemptions,
      redemptionsPerCust,
      status: editingPromo ? editingPromo.status || 'ACTIVE' : 'ACTIVE',
      restaurantEmail: userEmail,
      email: userEmail
    };

    try {
      const endpoint = existingPromoId
        ? `${API_BASE_URL}/api/v1/promotions/${encodeURIComponent(existingPromoId)}`
        : `${API_BASE_URL}/api/v1/promotions`;
      const method = existingPromoId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to save promotion'));
      }

      const saved = await res.json().catch(() => null);

      if (existingPromoId) {
        setPromotions(prev =>
          prev.map(p => (getPromoId(p) === existingPromoId ? { ...p, ...(saved || payload) } : p))
        );
        showToast(t('pmPromoUpdatedToast'));
      } else if (saved && getPromoId(saved)) {
        setPromotions(prev => [saved, ...prev]);
        showToast(t('pmPromoCreatedToast'));
      } else {
        fetchData();
        showToast(t('pmPromoCreatedToast'));
      }

      closePromoModal();
      setEditingPromo(null);
    } catch (err) {
      console.error('Save promotion error:', err);
      setPromoFormError(err.message || 'Failed to save promotion to database.');
      showToast(err.message || 'Failed to save promotion to database.', 'error');
    }
  };

  const handleToggleStatus = async (promo) => {
    const promoId = getPromoId(promo);
    const nextStatus = promo.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/promotions/${encodeURIComponent(promoId)}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          ...promo,
          status: nextStatus,
          restaurantEmail: userEmail,
          email: userEmail
        })
      });
      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to update status'));
      }
      setPromotions(prev =>
        prev.map(p => (getPromoId(p) === promoId ? { ...p, status: nextStatus } : p))
      );
      showToast(t('pmStatusUpdatedToast'));
    } catch (err) {
      console.error('Toggle promotion status error:', err);
      showToast(err.message || 'Failed to update promotion status.', 'error');
    }
  };

  // In-app confirmation & 404-safe Offer deletion
  const requestDeletePromo = (promoObj) => {
    const promoId = getPromoId(promoObj);
    rememberFocus();
    setConfirmDialog({
      title: t('pmEditOfferTitle') ? 'Delete Offer' : 'Delete Promotion',
      message: t('pmDeletePromoConfirm'),
      confirmLabel: t('tbDeleteBtn') || 'Delete',
      onConfirm: async () => {
        closeConfirmDialog();

        if (!promoId || String(promoId).startsWith('promo_')) {
          setPromotions(prev => prev.filter(p => getPromoId(p) !== promoId));
          showToast(t('pmPromoDeletedToast'), 'error');
          return;
        }

        try {
          const encodedId = encodeURIComponent(promoId);
          const encodedEmail = encodeURIComponent(userEmail);
          let res = await fetch(
            `${API_BASE_URL}/api/v1/promotions/${encodedId}?email=${encodedEmail}`,
            {
              method: 'DELETE',
              headers: getAuthHeaders()
            }
          );

          if (res.status === 404) {
            res = await fetch(`${API_BASE_URL}/api/v1/promotions/${encodedId}`, {
              method: 'DELETE',
              headers: getAuthHeaders()
            });
          }

          if (!res.ok && res.status !== 404) {
            throw new Error(await parseErrorResponse(res, 'Failed to delete promotion'));
          }

          setPromotions(prev => prev.filter(p => getPromoId(p) !== promoId));
          showToast(t('pmPromoDeletedToast'), 'error');
        } catch (err) {
          console.error('Delete promotion error:', err);
          showToast(err.message || 'Failed to delete promotion on server.', 'error');
        }
      }
    });
  };

  const handleViewPromotionsForGroup = (groupName) => {
    setSelectedGroupFilter(groupName);
    setViewMode('offers');
  };

  const q = (searchQuery || '').toLowerCase();

  const filteredGroups = groups.filter(
    g =>
      (g.name || '').toLowerCase().includes(q) ||
      (g.type && g.type.toLowerCase().includes(q))
  );

  const filteredPromotions = promotions.filter(p => {
    const pName = (p.displayName || p.name || '').toLowerCase();
    const pCode = (p.code || p.promoCode || '').toLowerCase();
    const matchesSearch = pName.includes(q) || pCode.includes(q);
    const matchesGroup = selectedGroupFilter ? p.groupName === selectedGroupFilter : true;
    return matchesSearch && matchesGroup;
  });

  return (
    <div className="pm-container">
      <div className="pm-header">
        <div>
          <div className="pm-title-row">
            <span className="pm-folder-icon">📁</span>
            <h1 className="pm-title">{t('navPromotions')}</h1>
          </div>
          <p className="pm-sub">{t('pmSubtitle')}</p>
        </div>

        <div className="pm-header-right">
          <div className="pm-kbd-hint" aria-label="Keyboard navigation shortcuts">
            <span>
              ⌨️ <kbd>Tab</kbd> Navigate
            </span>
            <span>
              <kbd>Enter</kbd> Select
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>1–2</kbd> Switch View
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>N</kbd>/<kbd>G</kbd> New
            </span>
            <span>
              <kbd>Esc</kbd> Close Modal
            </span>
          </div>

          <div className="pm-top-actions">
            <button type="button" className="pm-btn-outline" onClick={handleOpenCreatePromo}>
              + {t('pmCreatePromotionBtn')}
            </button>
            <button type="button" className="pm-btn-primary" onClick={handleOpenCreateGroup}>
              + {t('pmCreateGroupBtn')}
            </button>
          </div>
        </div>
      </div>

      <div className="pm-toolbar">
        <div className="pm-tabs" role="tablist" aria-label="Promotions views">
          <button
            ref={groupsTabRef}
            type="button"
            role="tab"
            aria-selected={viewMode === 'groups'}
            className={`pm-tab ${viewMode === 'groups' ? 'is-active' : ''}`}
            onClick={() => {
              setViewMode('groups');
              setSelectedGroupFilter(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setViewMode('offers');
                offersTabRef.current?.focus();
              }
            }}
          >
            👥 {t('pmGroupsViewTab')}
          </button>
          <button
            ref={offersTabRef}
            type="button"
            role="tab"
            aria-selected={viewMode === 'offers'}
            className={`pm-tab ${viewMode === 'offers' ? 'is-active' : ''}`}
            onClick={() => setViewMode('offers')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setViewMode('groups');
                setSelectedGroupFilter(null);
                groupsTabRef.current?.focus();
              }
            }}
          >
            🏷️ {t('pmOffersViewTab')} {selectedGroupFilter ? `(${selectedGroupFilter})` : ''}
          </button>
        </div>

        <div className="pm-search-box">
          <span className="pm-search-icon" aria-hidden="true">🔍</span>
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-label={t('pmSearchPlaceholder')}
            placeholder={t('pmSearchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="pm-search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {viewMode === 'offers' && selectedGroupFilter && (
        <div className="pm-filter-banner">
          <span>
            {t('pmShowingOffersFor')}: <b>{selectedGroupFilter}</b>
          </span>
          <button type="button" onClick={() => setSelectedGroupFilter(null)}>
            {t('pmShowAllOffersBtn')} ✕
          </button>
        </div>
      )}

      <div className="pm-content">
        {loading ? (
          <div className="pm-empty">{t('pmLoadingText')}</div>
        ) : viewMode === 'groups' ? (
          <div className="pm-grid">
            {filteredGroups.length === 0 ? (
              <div className="pm-empty">
                No promotion groups found for this account. Click "+ {t('pmCreateGroupBtn')}" above to create one.
              </div>
            ) : (
              filteredGroups.map((g, idx) => {
                const gId = getGroupId(g) || idx;
                const gName = getLocalizedField(g, 'name') || g.name;
                const gDesc =
                  getLocalizedField(g, 'description') || g.description || t('pmDefaultGroupDesc');
                const groupPromos = promotions.filter(p => p.groupName === g.name);
                const activePromos = groupPromos.filter(p => p.status === 'ACTIVE').length;
                const inactivePromos = groupPromos.filter(p => p.status !== 'ACTIVE').length;

                return (
                  <div key={gId} className="pm-card pm-animate-card">
                    <div className="pm-card-top">
                      <div className="pm-card-icon-title">
                        <div className="pm-mini-icon">☀️</div>
                        <div>
                          <h3 className="pm-card-name">{gName}</h3>
                          <span className="pm-card-type">{translateDbValue(g.type)}</span>
                        </div>
                      </div>
                      <div className="pm-group-actions-top">
                        <button
                          type="button"
                          className="pm-edit-btn"
                          title={t('pmEditGroupTitle')}
                          aria-label={`${t('pmEditGroupTitle')} ${gName}`}
                          onClick={() => handleOpenEditGroup(g)}
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          className="pm-delete-btn"
                          title={t('pmDeleteGroupTitle')}
                          aria-label={`${t('pmDeleteGroupTitle')} ${gName}`}
                          onClick={() => requestDeleteGroup(g, gName)}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <p className="pm-card-desc">{gDesc}</p>

                    <div className="pm-card-stats">
                      <div className="pm-stat-item">
                        🏷️ {groupPromos.length} {t('pmPromotionsWord')}
                      </div>
                      <div className="pm-stat-row">
                        <span className="pm-green-dot">
                          🟢 {activePromos} {t('pmActiveWord')}
                        </span>
                        <span className="pm-gray-dot">
                          ❌ {inactivePromos} {t('pmInactiveWord')}
                        </span>
                      </div>
                    </div>

                    <div className="pm-card-bottom">
                      <button
                        type="button"
                        className="pm-view-promo-btn"
                        onClick={() => handleViewPromotionsForGroup(g.name)}
                      >
                        {t('pmViewPromotionsBtn')} {'>'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="pm-grid">
            {filteredPromotions.length === 0 ? (
              <div className="pm-empty">
                {t('pmNoOffersFound')}{' '}
                {selectedGroupFilter ? `${t('pmInGroupWord')} "${selectedGroupFilter}"` : ''}.{' '}
                {t('pmClickCreatePromoHint')}
              </div>
            ) : (
              filteredPromotions.map((p, idx) => {
                const pId = getPromoId(p) || idx;
                const pTitle =
                  getLocalizedField(p, 'displayName') || p.displayName || p.name || '';
                const pDesc =
                  getLocalizedField(p, 'displayDesc') ||
                  p.displayDesc ||
                  p.terms ||
                  t('pmDefaultOfferDesc');

                return (
                  <div key={pId} className="pm-card pm-animate-card">
                    <div className="pm-card-top">
                      <div className="pm-card-icon-title">
                        <div className="pm-mini-icon">{ICON_MAP[p.icon] || '🏷️'}</div>
                        <div>
                          <h3 className="pm-card-name">{pTitle}</h3>
                          <span className="pm-code-badge">
                            {t('pmCodePrefix')}: {p.code}
                          </span>
                        </div>
                      </div>
                      <div className="pm-group-actions-top">
                        <button
                          type="button"
                          className="pm-edit-btn"
                          title={t('pmEditOfferTitle')}
                          aria-label={`${t('pmEditOfferTitle')} ${pTitle}`}
                          onClick={() => handleOpenEditPromo(p)}
                        >
                          ✏️
                        </button>
                        <span
                          className={`pm-status-pill ${p.status === 'INACTIVE' ? 'pm-pill-inactive' : ''}`}
                        >
                          {translateDbValue(p.status || 'ACTIVE')}
                        </span>
                      </div>
                    </div>
                    <p className="pm-card-desc">{pDesc}</p>
                    <div className="pm-card-stats">
                      <div className="pm-stat-item">
                        {t('pmFormulaLabel')}:{' '}
                        <b>
                          {translateDbValue(p.offerType)} ({p.discountVal}%)
                        </b>
                      </div>
                      <div className="pm-stat-item">
                        {t('pmValidLabel')}: {p.startDate} {t('pmToWord')} {p.expiryDate}
                      </div>
                      <div className="pm-stat-item" style={{ color: '#047857' }}>
                        {t('pmGroupLabel')}: <b>{p.groupName}</b>
                      </div>
                    </div>
                    <div className="pm-card-bottom-actions">
                      <button
                        type="button"
                        className="pm-action-toggle"
                        onClick={() => handleToggleStatus(p)}
                      >
                        {p.status === 'INACTIVE'
                          ? `${t('pmActivateBtn')} 🟢`
                          : `${t('pmPauseBtn')} ⏸️`}
                      </button>
                      <button
                        type="button"
                        className="pm-action-delete"
                        onClick={() => requestDeletePromo(p)}
                      >
                        {t('tbDeleteBtn')} 🗑️
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* CREATE / EDIT GROUP MODAL (Full-Page Screen on Mobile) */}
      {showGroupModal && (
        <div
          className="pm-overlay pm-overlay-page"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pm-group-modal-title"
          onClick={closeGroupModal}
        >
          <div
            ref={groupModalRef}
            className="pm-modal pm-animate-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="pm-modal-head">
              <div>
                <h3 id="pm-group-modal-title" className="pm-modal-title">
                  {editingGroup ? t('pmEditGroupModalTitle') : t('pmCreateGroupModalTitle')}
                </h3>
                <p className="pm-modal-sub">{t('pmGroupModalSub')}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                className="pm-close-x"
                onClick={closeGroupModal}
              >
                ✕
              </button>
            </div>

            {groupFormError && (
              <div className="pm-inline-alert" role="alert">
                {groupFormError}
              </div>
            )}

            <form onSubmit={handleSaveGroup} className="pm-form" noValidate>
              <div className="pm-modal-body">
                <label className="pm-label" htmlFor="pm-group-name-input">
                  {t('pmGroupNameLabel')}
                </label>
                <input
                  id="pm-group-name-input"
                  type="text"
                  className="pm-input"
                  placeholder={t('pmGroupNamePlaceholder')}
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  required
                />
                {groupName.length > 0 && groupName.length < 2 && (
                  <div className="pm-error-txt">{t('pmMinTwoCharsAlert')}</div>
                )}
                <span className="pm-hint">{t('pmGroupNameHint')}</span>

                <label className="pm-label" style={{ marginTop: '16px' }}>
                  {t('pmTypeLabel')}
                </label>
                <div className="pm-dropdown-wrap">
                  <div
                    tabIndex={0}
                    role="combobox"
                    aria-expanded={groupTypeOpen}
                    aria-haspopup="listbox"
                    aria-label={t('pmTypeLabel')}
                    className="pm-select-box"
                    onClick={() => setGroupTypeOpen(!groupTypeOpen)}
                    onKeyDown={(e) =>
                      handleCustomSelectKeyDown(
                        e,
                        groupTypeOpen,
                        setGroupTypeOpen,
                        GROUP_TYPES,
                        groupType,
                        setGroupType
                      )
                    }
                  >
                    <span>{translateDbValue(groupType)}</span>
                    <span>▼</span>
                  </div>
                  {groupTypeOpen && (
                    <div className="pm-dropdown-menu" role="listbox">
                      {GROUP_TYPES.map(tp => (
                        <div
                          key={tp}
                          tabIndex={0}
                          role="option"
                          aria-selected={groupType === tp}
                          className={`pm-dropdown-item ${groupType === tp ? 'is-selected' : ''}`}
                          onClick={() => {
                            setGroupType(tp);
                            setGroupTypeOpen(false);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setGroupType(tp);
                              setGroupTypeOpen(false);
                            }
                          }}
                        >
                          {translateDbValue(tp)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <span className="pm-hint">{t('pmGroupTypeHint')}</span>

                <label
                  className="pm-label"
                  htmlFor="pm-group-desc-input"
                  style={{ marginTop: '16px' }}
                >
                  {t('pmDescOptionalLabel')}
                </label>
                <textarea
                  id="pm-group-desc-input"
                  className="pm-textarea"
                  placeholder={t('pmGroupDescPlaceholder')}
                  value={groupDesc}
                  onChange={e => setGroupDesc(e.target.value)}
                  maxLength={500}
                />
                <div className="pm-counter">{groupDesc.length}/500</div>
                <span className="pm-hint">{t('pmGroupDescHint')}</span>
              </div>

              <div className="pm-modal-foot">
                <button type="button" className="pm-btn-cancel" onClick={closeGroupModal}>
                  {t('cancelBtn')}
                </button>
                <button type="submit" className="pm-btn-submit">
                  {editingGroup ? t('pmUpdateGroupBtn') : t('pmCreateGroupBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT PROMOTION MODAL (Full-Page Screen on Mobile) */}
      {showPromoModal && (
        <div
          className="pm-overlay pm-overlay-page"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pm-promo-modal-title"
          onClick={closePromoModal}
        >
          <div
            ref={promoModalRef}
            className="pm-modal pm-modal-large pm-animate-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="pm-modal-head">
              <div>
                <h3 id="pm-promo-modal-title" className="pm-modal-title">
                  {editingPromo ? t('pmEditPromoModalTitle') : t('pmCreatePromoModalTitle')}
                </h3>
                <p className="pm-modal-sub">{t('pmPromoModalSub')}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                className="pm-close-x"
                onClick={closePromoModal}
              >
                ✕
              </button>
            </div>

            {promoFormError && (
              <div className="pm-inline-alert" role="alert">
                {promoFormError}
              </div>
            )}

            <form onSubmit={handleSavePromo} className="pm-form" noValidate>
              <div className="pm-modal-body">
                <div className="pm-section-title">{t('pmSectionPromoGroup')}</div>

                <label className="pm-label" htmlFor="pm-select-group">
                  {t('pmSelectGroupRequired')}
                </label>
                <select
                  id="pm-select-group"
                  className="pm-input"
                  value={selectedGroup}
                  onChange={e => setSelectedGroup(e.target.value)}
                >
                  {groups.map((g, idx) => (
                    <option key={getGroupId(g) || idx} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>

                <div className="pm-section-title" style={{ marginTop: '16px' }}>
                  {t('pmSectionCustomerFacing')}
                </div>

                <div className="pm-row-2">
                  <div>
                    <label className="pm-label" htmlFor="pm-promo-code">
                      {t('pmPromoCodeRequired')}
                    </label>
                    <input
                      id="pm-promo-code"
                      type="text"
                      className="pm-input"
                      placeholder={t('pmPromoCodePlaceholder')}
                      value={promoCode}
                      onChange={e => setPromoCode(e.target.value)}
                      required
                    />
                    <span className="pm-hint">{t('pmPromoCodeHint')}</span>
                  </div>

                  <div>
                    <label className="pm-label">{t('pmOfferIconLabel')}</label>
                    <div className="pm-dropdown-wrap">
                      <div
                        tabIndex={0}
                        role="combobox"
                        aria-expanded={offerIconOpen}
                        aria-haspopup="listbox"
                        aria-label={t('pmOfferIconLabel')}
                        className="pm-select-box"
                        onClick={() => setOfferIconOpen(!offerIconOpen)}
                        onKeyDown={(e) =>
                          handleCustomSelectKeyDown(
                            e,
                            offerIconOpen,
                            setOfferIconOpen,
                            ICON_KEYS,
                            offerIcon,
                            setOfferIcon
                          )
                        }
                      >
                        <span>
                          {ICON_MAP[offerIcon]} {offerIcon}
                        </span>
                        <span>▼</span>
                      </div>
                      {offerIconOpen && (
                        <div className="pm-dropdown-menu" role="listbox">
                          {ICON_KEYS.map(ic => (
                            <div
                              key={ic}
                              tabIndex={0}
                              role="option"
                              aria-selected={offerIcon === ic}
                              className={`pm-dropdown-item ${offerIcon === ic ? 'is-selected' : ''}`}
                              onClick={() => {
                                setOfferIcon(ic);
                                setOfferIconOpen(false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setOfferIcon(ic);
                                  setOfferIconOpen(false);
                                }
                              }}
                            >
                              {ICON_MAP[ic]} {ic}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="pm-hint">{t('pmOfferIconHint')}</span>
                  </div>
                </div>

                <label
                  className="pm-label"
                  htmlFor="pm-display-name"
                  style={{ marginTop: '12px' }}
                >
                  {t('pmDisplayNameRequired')}
                </label>
                <input
                  id="pm-display-name"
                  type="text"
                  className="pm-input"
                  placeholder={t('pmDisplayNamePlaceholder')}
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  required
                />

                <label
                  className="pm-label"
                  htmlFor="pm-display-desc"
                  style={{ marginTop: '12px' }}
                >
                  {t('pmDisplayDescRequired')}
                </label>
                <textarea
                  id="pm-display-desc"
                  className="pm-textarea"
                  placeholder={t('pmDisplayDescPlaceholder')}
                  value={displayDesc}
                  onChange={e => setDisplayDesc(e.target.value)}
                  rows={2}
                />

                <label className="pm-label" htmlFor="pm-terms" style={{ marginTop: '12px' }}>
                  {t('pmTermsLabel')}
                </label>
                <textarea
                  id="pm-terms"
                  className="pm-textarea"
                  placeholder={t('pmTermsPlaceholder')}
                  value={terms}
                  onChange={e => setTerms(e.target.value)}
                  rows={2}
                />

                <div className="pm-section-title" style={{ marginTop: '16px' }}>
                  {t('pmSectionInternal')}
                </div>
                <div className="pm-row-2">
                  <div>
                    <label className="pm-label" htmlFor="pm-internal-name">
                      {t('pmInternalNameRequired')}
                    </label>
                    <input
                      id="pm-internal-name"
                      type="text"
                      className="pm-input"
                      placeholder={t('pmInternalNamePlaceholder')}
                      value={internalName}
                      onChange={e => setInternalName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="pm-label" htmlFor="pm-internal-desc">
                      {t('pmInternalDescLabel')}
                    </label>
                    <input
                      id="pm-internal-desc"
                      type="text"
                      className="pm-input"
                      placeholder={t('pmOptionalNotesPlaceholder')}
                      value={internalDesc}
                      onChange={e => setInternalDesc(e.target.value)}
                    />
                  </div>
                </div>

                <div className="pm-section-title" style={{ marginTop: '16px' }}>
                  {t('pmSectionRedemptionFormula')}
                </div>
                <div className="pm-row-2">
                  <div>
                    <label className="pm-label">{t('pmOfferTypeRequired')}</label>
                    <div className="pm-dropdown-wrap">
                      <div
                        tabIndex={0}
                        role="combobox"
                        aria-expanded={offerTypeOpen}
                        aria-haspopup="listbox"
                        aria-label={t('pmOfferTypeRequired')}
                        className="pm-select-box"
                        onClick={() => setOfferTypeOpen(!offerTypeOpen)}
                        onKeyDown={(e) =>
                          handleCustomSelectKeyDown(
                            e,
                            offerTypeOpen,
                            setOfferTypeOpen,
                            OFFER_TYPES,
                            offerType,
                            setOfferType
                          )
                        }
                      >
                        <span>{translateDbValue(offerType)}</span>
                        <span>▼</span>
                      </div>
                      {offerTypeOpen && (
                        <div className="pm-dropdown-menu" role="listbox">
                          {OFFER_TYPES.map(ot => (
                            <div
                              key={ot}
                              tabIndex={0}
                              role="option"
                              aria-selected={offerType === ot}
                              className={`pm-dropdown-item ${offerType === ot ? 'is-selected' : ''}`}
                              onClick={() => {
                                setOfferType(ot);
                                setOfferTypeOpen(false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setOfferType(ot);
                                  setOfferTypeOpen(false);
                                }
                              }}
                            >
                              {translateDbValue(ot)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="pm-label" htmlFor="pm-discount-val">
                      {t('pmDiscountPctRequired')}
                    </label>
                    <input
                      id="pm-discount-val"
                      type="text"
                      className="pm-input"
                      value={discountVal}
                      onChange={e => setDiscountVal(e.target.value)}
                    />
                  </div>
                </div>

                <div className="pm-row-2" style={{ marginTop: '12px' }}>
                  <div>
                    <label className="pm-label" htmlFor="pm-min-order">
                      {t('pmMinOrderValueLabel')}
                    </label>
                    <input
                      id="pm-min-order"
                      type="text"
                      className="pm-input"
                      value={minOrder}
                      onChange={e => setMinOrder(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="pm-label" htmlFor="pm-max-discount">
                      {t('pmMaxDiscountCapRequired')}
                    </label>
                    <input
                      id="pm-max-discount"
                      type="text"
                      className="pm-input"
                      placeholder={t('pmMaxDiscountPlaceholder')}
                      value={maxDiscount}
                      onChange={e => setMaxDiscount(e.target.value)}
                    />
                    <span className="pm-hint">{t('pmMaxDiscountHint')}</span>
                  </div>
                </div>

                <div className="pm-section-title" style={{ marginTop: '16px' }}>
                  {t('pmSectionValidityPeriod')}
                </div>
                <div className="pm-row-2">
                  <div>
                    <label className="pm-label" htmlFor="pm-start-date">
                      {t('pmStartDateRequired')}
                    </label>
                    <input
                      id="pm-start-date"
                      type="date"
                      className="pm-input pm-calendar-input"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="pm-label" htmlFor="pm-expiry-date">
                      {t('pmExpiryDateRequired')}
                    </label>
                    <input
                      id="pm-expiry-date"
                      type="date"
                      className="pm-input pm-calendar-input"
                      value={expiryDate}
                      onChange={e => setExpiryDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="pm-section-title" style={{ marginTop: '16px' }}>
                  {t('pmSectionRedemptionLimits')}
                </div>
                <div className="pm-row-2">
                  <div>
                    <label className="pm-label" htmlFor="pm-total-redemptions">
                      {t('pmTotalRedemptionsLabel')}
                    </label>
                    <input
                      id="pm-total-redemptions"
                      type="text"
                      className="pm-input"
                      value={totalRedemptions}
                      onChange={e => setTotalRedemptions(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="pm-label" htmlFor="pm-per-cust-redemptions">
                      {t('pmRedemptionsPerCustLabel')}
                    </label>
                    <input
                      id="pm-per-cust-redemptions"
                      type="text"
                      className="pm-input"
                      value={redemptionsPerCust}
                      onChange={e => setRedemptionsPerCust(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="pm-modal-foot" style={{ marginTop: '24px' }}>
                <button type="button" className="pm-btn-cancel" onClick={closePromoModal}>
                  {t('cancelBtn')}
                </button>
                <button type="submit" className="pm-btn-activate">
                  {editingPromo ? t('pmUpdateOfferBtn') : t('pmCreateActivateBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-APP DELETE CONFIRMATION MODAL */}
      {confirmDialog && (
        <div
          className="pm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pm-confirm-title"
          onClick={closeConfirmDialog}
        >
          <div
            ref={confirmModalRef}
            className="pm-modal pm-modal-confirm pm-animate-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="pm-modal-head" style={{ marginBottom: '12px' }}>
              <h3 id="pm-confirm-title" className="pm-modal-title">
                🗑️ {confirmDialog.title}
              </h3>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                className="pm-close-x"
                onClick={closeConfirmDialog}
              >
                ✕
              </button>
            </div>
            <p className="pm-confirm-msg">{confirmDialog.message}</p>
            <div className="pm-modal-foot" style={{ marginTop: '20px' }}>
              <button type="button" className="pm-btn-cancel" onClick={closeConfirmDialog}>
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                className="pm-btn-danger"
                onClick={confirmDialog.onConfirm}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`pm-toast pm-animate-toast ${toast.type === 'error' ? 'pm-toast-error' : ''}`}
        >
          {toast.text}
        </div>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');
        
        @keyframes pmFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pmScaleIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes pmPageIn {
          from { transform: translateX(100%); }
          to { transform: none; }
        }
        .pm-animate-card { animation: pmFadeIn 0.3s ease forwards; }
        .pm-animate-modal { animation: pmScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .pm-animate-toast { animation: pmFadeIn 0.2s ease forwards; }

        /* Transparent wrapper on desktop so web layout stays 100% untouched */
        .pm-modal-body { display: contents; }

        .pm-container {
          font-family: 'Manrope', system-ui, sans-serif;
          padding: 24px;
          background: #f8fafc;
          min-height: 100vh;
          box-sizing: border-box;
          color: #0f172a;
          color-scheme: light;
        }

        /* Keyboard focus rings across all interactive controls */
        .pm-container button:focus-visible,
        .pm-container input:focus-visible,
        .pm-container select:focus-visible,
        .pm-container textarea:focus-visible,
        .pm-container [tabindex]:focus-visible {
          outline: 3px solid #2563eb;
          outline-offset: 2px;
        }

        .pm-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
        }
        .pm-title-row { display: flex; align-items: center; gap: 10px; }
        .pm-folder-icon { font-size: 26px; }
        .pm-title { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
        .pm-sub { margin: 4px 0 0 0; font-size: 13px; color: #64748b; font-weight: 600; }

        .pm-header-right {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .pm-kbd-hint {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
          font-size: 12px;
          font-weight: 700;
          color: #64748b;
          background: #ffffff;
          padding: 8px 14px;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
        }
        .pm-kbd-hint kbd {
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          padding: 1px 6px;
          font-family: inherit;
          font-size: 11px;
          font-weight: 800;
          color: #0f172a;
        }

        .pm-top-actions { display: flex; gap: 12px; flex-wrap: wrap; }

        .pm-btn-outline {
          font-family: inherit;
          background: #fff;
          border: 2px solid #cbd5e1;
          color: #334155;
          padding: 10px 18px;
          border-radius: 12px;
          font-weight: 800;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .pm-btn-outline:hover { border-color: #059669; color: #059669; transform: translateY(-1px); }

        .pm-btn-primary {
          font-family: inherit;
          background: #059669;
          border: none;
          color: #fff;
          padding: 10px 20px;
          border-radius: 12px;
          font-weight: 800;
          font-size: 14px;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(5,150,105,0.25);
          transition: all 0.2s;
        }
        .pm-btn-primary:hover { background: #047857; transform: translateY(-1px); }

        .pm-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 16px;
        }
        .pm-tabs { display: flex; gap: 8px; background: #e2e8f0; padding: 4px; border-radius: 12px; }
        .pm-tab {
          font-family: inherit;
          background: transparent;
          border: none;
          padding: 8px 16px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 800;
          color: #475569;
          cursor: pointer;
          transition: all 0.2s;
        }
        .pm-tab.is-active { background: #fff; color: #0f172a; box-shadow: 0 2px 6px rgba(0,0,0,0.06); }

        .pm-filter-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #ecfdf5;
          border: 2px solid #6ee7b7;
          padding: 10px 16px;
          border-radius: 12px;
          margin-bottom: 20px;
          font-size: 13px;
          color: #065f46;
          font-weight: 700;
        }
        .pm-filter-banner button {
          background: #fff;
          border: 1.5px solid #059669;
          color: #059669;
          padding: 4px 10px;
          border-radius: 8px;
          font-weight: 800;
          cursor: pointer;
        }

        /* Clean transparent search input */
        .pm-search-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #ffffff;
          border: 2px solid #cbd5e1;
          padding: 8px 14px;
          border-radius: 12px;
          width: 280px;
        }
        .pm-search-box:focus-within {
          border-color: #059669;
        }
        .pm-search-box input {
          border: none !important;
          outline: none;
          background: transparent !important;
          background-color: transparent !important;
          box-shadow: none !important;
          color-scheme: light;
          font-family: inherit;
          font-weight: 700;
          font-size: 13px;
          width: 100%;
          padding: 0;
          margin: 0;
          color: #0f172a !important;
        }
        .pm-search-box input::placeholder {
          color: #94a3b8;
          opacity: 1;
        }
        .pm-search-clear {
          background: transparent;
          border: none;
          color: #64748b;
          font-weight: 800;
          font-size: 12px;
          cursor: pointer;
          padding: 2px 4px;
        }

        .pm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 20px; }

        .pm-card {
          background: #fff;
          border: 2px solid #e2e8f0;
          border-radius: 20px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          box-shadow: 0 4px 12px rgba(15,23,42,0.03);
          transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
        }
        .pm-card:hover { transform: translateY(-4px); border-color: #059669; box-shadow: 0 12px 24px rgba(5,150,105,0.12); }
        .pm-card-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
        .pm-card-icon-title { display: flex; gap: 12px; align-items: center; }
        .pm-mini-icon {
          width: 42px;
          height: 42px;
          background: #ecfdf5;
          border: 2px solid #6ee7b7;
          border-radius: 12px;
          display: grid;
          place-items: center;
          font-size: 20px;
        }
        .pm-card-name { margin: 0; font-size: 16px; font-weight: 800; color: #0f172a; }
        .pm-card-type { font-size: 12px; color: #64748b; font-weight: 700; }
        .pm-code-badge { font-size: 11px; color: #047857; background: #ecfdf5; padding: 2px 6px; border-radius: 6px; font-weight: 800; display: inline-block; margin-top: 3px; }

        .pm-group-actions-top { display: flex; gap: 6px; align-items: center; }
        .pm-edit-btn { background: #f1f5f9; border: 1.5px solid #cbd5e1; padding: 6px; border-radius: 8px; cursor: pointer; }
        .pm-edit-btn:hover { background: #e2e8f0; }
        .pm-delete-btn { background: #fef2f2; border: 1.5px solid #fca5a5; padding: 6px; border-radius: 8px; cursor: pointer; }
        .pm-delete-btn:hover { background: #fee2e2; }

        .pm-card-desc { font-size: 13px; color: #475569; font-weight: 600; margin: 0 0 16px 0; line-height: 1.4; }
        .pm-card-stats { border-top: 1.5px solid #f1f5f9; padding-top: 12px; margin-bottom: 16px; display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 700; color: #64748b; }
        .pm-stat-row { display: flex; gap: 12px; }
        .pm-green-dot { color: #059669; font-weight: 800; }
        .pm-gray-dot { color: #64748b; font-weight: 800; }

        .pm-card-bottom { border-top: 1.5px solid #f1f5f9; padding-top: 12px; }
        .pm-view-promo-btn {
          width: 100%;
          font-family: inherit;
          background: #059669;
          color: #fff;
          border: none;
          padding: 10px;
          border-radius: 10px;
          font-weight: 800;
          font-size: 13px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .pm-view-promo-btn:hover { background: #047857; }

        .pm-card-bottom-actions { display: flex; gap: 8px; border-top: 1.5px solid #f1f5f9; padding-top: 12px; }
        .pm-action-toggle {
          flex: 1;
          background: #f1f5f9;
          border: 1.5px solid #cbd5e1;
          color: #334155;
          font-weight: 800;
          padding: 8px;
          border-radius: 8px;
          font-size: 12px;
          cursor: pointer;
        }
        .pm-action-toggle:hover { background: #e2e8f0; }

        .pm-action-delete {
          background: #fef2f2;
          border: 1.5px solid #fca5a5;
          color: #991b1b;
          font-weight: 800;
          padding: 8px 12px;
          border-radius: 8px;
          font-size: 12px;
          cursor: pointer;
        }
        .pm-action-delete:hover { background: #fee2e2; }

        .pm-status-pill { display: inline-block; background: #ecfdf5; color: #047857; border: 1.5px solid #6ee7b7; padding: 3px 8px; border-radius: 8px; font-size: 11px; font-weight: 900; }
        .pm-pill-inactive { background: #fef2f2; color: #991b1b; border-color: #fca5a5; }

        .pm-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15,23,42,0.6);
          backdrop-filter: blur(4px);
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 16px;
          z-index: 3000;
        }
        .pm-modal {
          background: #fff;
          width: min(520px, 100%);
          max-height: 90vh;
          overflow-y: auto;
          padding: 28px;
          border-radius: 24px;
          border: 2px solid #cbd5e1;
          box-shadow: 0 25px 50px rgba(0,0,0,0.25);
          text-align: left;
          color-scheme: light;
        }
        .pm-modal-large { width: min(640px, 100%); }
        .pm-modal-confirm { width: min(440px, 100%); }
        .pm-confirm-msg { margin: 0; font-size: 14px; font-weight: 600; color: #334155; line-height: 1.5; }
        .pm-modal-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
        .pm-modal-title { margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; }
        .pm-modal-sub { margin: 4px 0 0 0; font-size: 12px; color: #64748b; font-weight: 600; }
        .pm-close-x { background: #f1f5f9; border: 1.5px solid #cbd5e1; width: 34px; height: 34px; border-radius: 50%; font-weight: 900; cursor: pointer; }

        .pm-inline-alert {
          background: #fef2f2;
          color: #991b1b;
          border: 1.5px solid #fca5a5;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 800;
          margin-bottom: 14px;
        }

        .pm-form { display: flex; flex-direction: column; gap: 4px; }
        .pm-label { font-size: 12px; font-weight: 800; color: #334155; margin-bottom: 4px; display: block; }
        .pm-input, .pm-textarea, select.pm-input {
          width: 100%;
          font-family: inherit;
          padding: 11px 14px;
          border-radius: 12px;
          border: 2px solid #cbd5e1;
          font-size: 14px;
          font-weight: 700;
          color: #0f172a;
          background: #f8fafc;
          color-scheme: light;
          box-sizing: border-box;
          transition: border-color 0.2s;
        }
        .pm-calendar-input { cursor: pointer; }
        .pm-input:focus, .pm-textarea:focus { border-color: #059669; background: #fff; }
        .pm-textarea { resize: none; height: 75px; }
        .pm-hint { font-size: 11px; color: #64748b; font-weight: 600; margin-top: 3px; display: block; }
        .pm-error-txt { font-size: 11px; color: #dc2626; font-weight: 800; margin-top: 3px; }
        .pm-counter { font-size: 11px; color: #64748b; text-align: right; margin-top: 2px; font-weight: 700; }

        .pm-dropdown-wrap { position: relative; }
        .pm-select-box {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 11px 14px;
          border-radius: 12px;
          border: 2px solid #cbd5e1;
          background: #f8fafc;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }
        .pm-dropdown-menu {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: #fff;
          border: 2px solid #cbd5e1;
          border-radius: 12px;
          margin-top: 4px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
          z-index: 40;
          max-height: 180px;
          overflow-y: auto;
        }
        .pm-dropdown-item { padding: 10px 14px; font-size: 13px; font-weight: 700; cursor: pointer; }
        .pm-dropdown-item:hover,
        .pm-dropdown-item.is-selected { background: #ecfdf5; color: #047857; }

        .pm-section-title { font-size: 11px; font-weight: 900; color: #64748b; letter-spacing: 0.05em; text-transform: uppercase; margin-top: 12px; margin-bottom: 8px; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 4px; }
        .pm-row-2 { display: flex; gap: 12px; }
        .pm-row-2 > div { flex: 1; }

        .pm-modal-foot { display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end; }
        .pm-btn-cancel { font-family: inherit; background: #f1f5f9; border: 2px solid #cbd5e1; padding: 10px 16px; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .pm-btn-submit { font-family: inherit; background: #059669; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .pm-btn-activate { font-family: inherit; background: #059669; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; box-shadow: 0 4px 12px rgba(5,150,105,0.25); }
        .pm-btn-danger { font-family: inherit; background: #dc2626; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .pm-btn-danger:hover { background: #b91c1c; }

        .pm-toast {
          position: fixed;
          bottom: 24px;
          right: 24px;
          background: #ecfdf5;
          color: #065f46;
          border: 2px solid #6ee7b7;
          padding: 12px 20px;
          border-radius: 12px;
          font-weight: 900;
          font-size: 13px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
          z-index: 5000;
        }
        .pm-toast-error { background: #fef2f2; color: #991b1b; border-color: #fca5a5; }
        .pm-empty { padding: 40px; text-align: center; color: #64748b; font-weight: 700; grid-column: 1 / -1; background: #fff; border: 2px dashed #cbd5e1; border-radius: 20px; }

        /* ---------- ultra-compact mobile view only (web/desktop untouched) ---------- */
        @media (max-width: 640px) {
          .pm-container { padding: 6px; }

          /* Ultra-compact header & actions */
          .pm-header { gap: 6px; margin-bottom: 8px; }
          .pm-title-row { gap: 6px; }
          .pm-folder-icon { font-size: 16px; }
          .pm-title { font-size: 15px; }
          .pm-sub { font-size: 10px; margin-top: 2px; }
          .pm-kbd-hint { display: none; }
          .pm-header-right { width: 100%; }
          .pm-top-actions {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 6px;
          }
          .pm-btn-outline,
          .pm-btn-primary {
            padding: 7px 6px;
            font-size: 10.5px;
            border-radius: 8px;
            border-width: 1.5px;
            text-align: center;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          /* Ultra-compact tabs & search */
          .pm-toolbar {
            flex-direction: column;
            align-items: stretch;
            gap: 6px;
            margin-bottom: 8px;
          }
          .pm-tabs {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 4px;
            padding: 3px;
            border-radius: 8px;
            box-sizing: border-box;
          }
          .pm-tab {
            padding: 6px 6px;
            font-size: 10.5px;
            border-radius: 6px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .pm-search-box {
            width: 100%;
            padding: 6px 10px;
            border-radius: 8px;
            border-width: 1.5px;
            box-sizing: border-box;
          }
          .pm-search-box input { font-size: 11px; }

          .pm-filter-banner {
            padding: 6px 10px;
            border-radius: 8px;
            border-width: 1.5px;
            margin-bottom: 8px;
            font-size: 10.5px;
          }
          .pm-filter-banner button {
            padding: 3px 7px;
            font-size: 10px;
            border-radius: 6px;
          }

          /* Ultra-compact group & offer cards */
          .pm-grid { grid-template-columns: 1fr; gap: 6px; }
          .pm-card {
            padding: 8px 10px;
            border-radius: 10px;
            border-width: 1px;
            box-shadow: 0 1px 4px rgba(15,23,42,0.04);
          }
          .pm-card:hover { transform: none; box-shadow: 0 1px 4px rgba(15,23,42,0.04); }
          .pm-card-top { margin-bottom: 5px; gap: 6px; align-items: center; }
          .pm-card-icon-title { gap: 7px; min-width: 0; }
          .pm-mini-icon {
            width: 26px;
            height: 26px;
            font-size: 13px;
            border-radius: 7px;
            border-width: 1.5px;
            flex-shrink: 0;
          }
          .pm-card-name { font-size: 12px; line-height: 1.2; word-break: break-word; }
          .pm-card-type { font-size: 9.5px; }
          .pm-code-badge { font-size: 9px; padding: 1px 5px; border-radius: 4px; margin-top: 2px; }
          .pm-group-actions-top { gap: 4px; flex-shrink: 0; }
          .pm-edit-btn,
          .pm-delete-btn {
            padding: 3px 5px;
            font-size: 10px;
            border-radius: 6px;
            border-width: 1px;
          }
          .pm-status-pill {
            font-size: 9px;
            padding: 2px 5px;
            border-radius: 5px;
            border-width: 1px;
          }
          .pm-card-desc {
            font-size: 10px;
            margin: 0 0 6px 0;
            line-height: 1.3;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }
          .pm-card-stats {
            padding-top: 5px;
            margin-bottom: 6px;
            gap: 2px;
            font-size: 10px;
            border-top-width: 1px;
          }
          .pm-stat-row { gap: 8px; flex-wrap: wrap; }
          .pm-card-bottom { padding-top: 6px; border-top-width: 1px; }
          .pm-view-promo-btn { padding: 6px 8px; font-size: 10.5px; border-radius: 7px; }
          .pm-card-bottom-actions { gap: 6px; padding-top: 6px; border-top-width: 1px; }
          .pm-action-toggle,
          .pm-action-delete {
            padding: 5px 8px;
            font-size: 10px;
            border-radius: 6px;
            border-width: 1px;
          }
          .pm-empty { padding: 24px 12px; font-size: 11px; border-radius: 10px; }

          /* Full-page app screens for Create/Edit Group & Promotion modals */
          .pm-overlay-page {
            padding: 0;
            background: #ffffff;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
            align-items: stretch;
            justify-content: stretch;
          }
          .pm-overlay-page .pm-modal {
            width: 100vw;
            max-width: none;
            height: 100dvh;
            max-height: 100dvh;
            border-radius: 0;
            border: none;
            box-shadow: none;
            padding: 0;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            animation: pmPageIn 0.24s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
          }
          .pm-overlay-page .pm-modal-head {
            flex-shrink: 0;
            margin-bottom: 0;
            padding: 10px 12px;
            border-bottom: 1px solid #e2e8f0;
            background: #ffffff;
            align-items: center;
          }
          .pm-overlay-page .pm-modal-title { font-size: 14px; }
          .pm-overlay-page .pm-modal-sub { font-size: 10px; margin-top: 2px; }
          .pm-overlay-page .pm-close-x { width: 28px; height: 28px; font-size: 12px; }
          .pm-overlay-page .pm-inline-alert {
            margin: 8px 12px 0;
            padding: 8px 10px;
            font-size: 11px;
            border-radius: 8px;
          }
          .pm-overlay-page .pm-form {
            flex: 1 1 auto;
            min-height: 0;
            gap: 0;
          }
          .pm-overlay-page .pm-modal-body {
            display: flex;
            flex-direction: column;
            gap: 3px;
            flex: 1 1 auto;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            padding: 10px 12px 16px;
          }
          .pm-overlay-page .pm-label { font-size: 10.5px; margin-bottom: 3px; }
          .pm-overlay-page .pm-input,
          .pm-overlay-page .pm-textarea,
          .pm-overlay-page select.pm-input,
          .pm-overlay-page .pm-select-box {
            padding: 8px 10px;
            font-size: 11.5px;
            border-radius: 8px;
            border-width: 1.5px;
          }
          .pm-overlay-page .pm-textarea { height: 60px; }
          .pm-overlay-page .pm-hint,
          .pm-overlay-page .pm-counter,
          .pm-overlay-page .pm-error-txt { font-size: 9.5px; }
          .pm-overlay-page .pm-section-title {
            font-size: 10px;
            margin-top: 10px !important;
            margin-bottom: 6px;
          }
          .pm-overlay-page .pm-row-2 { gap: 8px; }
          .pm-overlay-page .pm-row-2 > div { min-width: 0; }
          .pm-overlay-page .pm-dropdown-item { padding: 8px 10px; font-size: 11px; }
          .pm-overlay-page .pm-modal-foot {
            flex-shrink: 0;
            margin-top: 0 !important;
            padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px));
            border-top: 1px solid #e2e8f0;
            background: #ffffff;
            gap: 6px;
          }
          .pm-overlay-page .pm-modal-foot button {
            flex: 1;
            padding: 9px 10px;
            font-size: 11.5px;
            border-radius: 8px;
          }

          /* Compact in-app delete confirm dialog & toast on mobile */
          .pm-modal-confirm { padding: 14px; border-radius: 12px; }
          .pm-modal-confirm .pm-modal-title { font-size: 14px; }
          .pm-confirm-msg { font-size: 11.5px; }
          .pm-modal-confirm .pm-modal-foot { margin-top: 14px !important; gap: 6px; }
          .pm-modal-confirm .pm-modal-foot button {
            flex: 1;
            padding: 8px 10px;
            font-size: 11px;
            border-radius: 8px;
          }
          .pm-toast {
            left: 10px;
            right: 10px;
            bottom: 12px;
            font-size: 11px;
            padding: 8px 12px;
            text-align: center;
          }
        }
      `}</style>
    </div>
  );
}
