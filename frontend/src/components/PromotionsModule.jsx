import React, { useState, useEffect, useCallback } from 'react';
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

  const [editingGroup, setEditingGroup] = useState(null);
  const [editingPromo, setEditingPromo] = useState(null);

  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState('Festival');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupTypeOpen, setGroupTypeOpen] = useState(false);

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

  const [startDate, setStartDate] = useState('2026-10-28');
  const [expiryDate, setExpiryDate] = useState('2026-11-27');

  const [totalRedemptions, setTotalRedemptions] = useState('Unlimited');
  const [redemptionsPerCust, setRedemptionsPerCust] = useState('Unlimited');

  const [toast, setToast] = useState(null);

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

  const handleOpenCreateGroup = () => {
    setEditingGroup(null);
    setGroupName('');
    setGroupType('Festival');
    setGroupDesc('');
    setShowGroupModal(true);
  };

  const handleOpenEditGroup = (g) => {
    setEditingGroup(g);
    setGroupName(g.name || '');
    setGroupType(g.type || 'Festival');
    setGroupDesc(g.description || '');
    setShowGroupModal(true);
  };

  const handleDeleteGroup = async (id, name) => {
    if (!window.confirm(t('pmDeleteGroupConfirm').replace('{name}', name || ''))) return;

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/promotion-groups/${id}?email=${encodeURIComponent(userEmail)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders()
        }
      );
      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to delete promotion group'));
      }
      setGroups(prev => prev.filter(g => g.id !== id));
      showToast(t('pmGroupDeletedToast'), 'error');
    } catch (err) {
      console.error('Delete promotion group error:', err);
      showToast(err.message || 'Failed to delete promotion group on server.', 'error');
    }
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!userEmail) {
      alert('No logged-in user found! Please sign in first.');
      return;
    }
    if (groupName.trim().length < 2) {
      alert(t('pmMinTwoCharsAlert'));
      return;
    }

    const payload = {
      name: groupName.trim(),
      type: groupType,
      description: groupDesc || '',
      restaurantEmail: userEmail,
      email: userEmail
    };

    try {
      const endpoint = editingGroup
        ? `${API_BASE_URL}/api/v1/promotion-groups/${editingGroup.id}`
        : `${API_BASE_URL}/api/v1/promotion-groups`;
      const method = editingGroup ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to save promotion group'));
      }

      const saved = await res.json().catch(() => ({
        id: editingGroup?.id || `group_${Date.now()}`,
        ...payload,
        promotionsCount: 0,
        activeCount: 0,
        inactiveCount: 0
      }));

      if (editingGroup) {
        setGroups(prev => prev.map(g => (g.id === editingGroup.id ? { ...g, ...saved } : g)));
        showToast(t('pmGroupUpdatedToast'));
      } else {
        setGroups(prev => [saved, ...prev]);
        showToast(t('pmGroupCreatedToast'));
      }

      setShowGroupModal(false);
      setGroupName('');
      setGroupDesc('');
      setEditingGroup(null);
    } catch (err) {
      console.error('Save promotion group error:', err);
      showToast(err.message || 'Failed to save promotion group to database.', 'error');
    }
  };

  const handleOpenCreatePromo = () => {
    setEditingPromo(null);
    setSelectedGroup(groups[0] ? groups[0].name : '');
    setPromoCode('');
    setOfferIcon('Percent');
    setDisplayName('');
    setDisplayDesc('');
    setTerms('');
    setInternalName('');
    setInternalDesc('');
    setOfferType('% Off Order');
    setDiscountVal('10');
    setMinOrder('0');
    setMaxDiscount('');
    setStartDate('2026-10-28');
    setExpiryDate('2026-11-27');
    setShowPromoModal(true);
  };

  const handleOpenEditPromo = (p) => {
    setEditingPromo(p);
    setSelectedGroup(p.groupName || '');
    setPromoCode(p.code || '');
    setOfferIcon(p.icon || 'Percent');
    setDisplayName(p.displayName || '');
    setDisplayDesc(p.displayDesc || '');
    setTerms(p.terms || '');
    setInternalName(p.internalName || '');
    setInternalDesc(p.internalDesc || '');
    setOfferType(p.offerType || '% Off Order');
    setDiscountVal(p.discountVal || '10');
    setMinOrder(p.minOrder || '0');
    setMaxDiscount(p.maxDiscount || '');
    setStartDate(p.startDate || '2026-10-28');
    setExpiryDate(p.expiryDate || '2026-11-27');
    setTotalRedemptions(p.totalRedemptions || 'Unlimited');
    setRedemptionsPerCust(p.redemptionsPerCust || 'Unlimited');
    setShowPromoModal(true);
  };

  const handleSavePromo = async (e) => {
    e.preventDefault();
    if (!userEmail) {
      alert('No logged-in user found! Please sign in first.');
      return;
    }
    if (!promoCode || !displayName) {
      alert(t('pmRequiredPromoAlert'));
      return;
    }

    const targetGroup = selectedGroup || (groups[0] ? groups[0].name : 'Default');

    const payload = {
      groupName: targetGroup,
      code: promoCode.toUpperCase().trim(),
      icon: offerIcon,
      displayName,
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
      const endpoint = editingPromo
        ? `${API_BASE_URL}/api/v1/promotions/${editingPromo.id}`
        : `${API_BASE_URL}/api/v1/promotions`;
      const method = editingPromo ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to save promotion'));
      }

      const saved = await res.json().catch(() => ({
        id: editingPromo?.id || `promo_${Date.now()}`,
        ...payload
      }));

      if (editingPromo) {
        setPromotions(prev => prev.map(p => (p.id === editingPromo.id ? { ...p, ...saved } : p)));
        showToast(t('pmPromoUpdatedToast'));
      } else {
        setPromotions(prev => [saved, ...prev]);
        showToast(t('pmPromoCreatedToast'));
      }

      setShowPromoModal(false);
      setEditingPromo(null);
    } catch (err) {
      console.error('Save promotion error:', err);
      showToast(err.message || 'Failed to save promotion to database.', 'error');
    }
  };

  const handleToggleStatus = async (promo) => {
    const nextStatus = promo.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/promotions/${promo.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ...promo, status: nextStatus, restaurantEmail: userEmail, email: userEmail })
      });
      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to update status'));
      }
      setPromotions(prev => prev.map(p => (p.id === promo.id ? { ...p, status: nextStatus } : p)));
      showToast(t('pmStatusUpdatedToast'));
    } catch (err) {
      console.error('Toggle promotion status error:', err);
      showToast(err.message || 'Failed to update promotion status.', 'error');
    }
  };

  const handleDeletePromo = async (id) => {
    if (!window.confirm(t('pmDeletePromoConfirm'))) return;

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/promotions/${id}?email=${encodeURIComponent(userEmail)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders()
        }
      );
      if (!res.ok) {
        throw new Error(await parseErrorResponse(res, 'Failed to delete promotion'));
      }
      setPromotions(prev => prev.filter(p => p.id !== id));
      showToast(t('pmPromoDeletedToast'), 'error');
    } catch (err) {
      console.error('Delete promotion error:', err);
      showToast(err.message || 'Failed to delete promotion on server.', 'error');
    }
  };

  const handleViewPromotionsForGroup = (groupName) => {
    setSelectedGroupFilter(groupName);
    setViewMode('offers');
  };

  const q = (searchQuery || '').toLowerCase();

  const filteredGroups = groups.filter(g =>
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

        <div className="pm-top-actions">
          <button className="pm-btn-outline" onClick={handleOpenCreatePromo}>
            + {t('pmCreatePromotionBtn')}
          </button>
          <button className="pm-btn-primary" onClick={handleOpenCreateGroup}>
            + {t('pmCreateGroupBtn')}
          </button>
        </div>
      </div>

      <div className="pm-toolbar">
        <div className="pm-tabs">
          <button
            className={`pm-tab ${viewMode === 'groups' ? 'is-active' : ''}`}
            onClick={() => { setViewMode('groups'); setSelectedGroupFilter(null); }}
          >
            👥 {t('pmGroupsViewTab')}
          </button>
          <button
            className={`pm-tab ${viewMode === 'offers' ? 'is-active' : ''}`}
            onClick={() => setViewMode('offers')}
          >
            🏷️ {t('pmOffersViewTab')} {selectedGroupFilter ? `(${selectedGroupFilter})` : ''}
          </button>
        </div>

        <div className="pm-search-box">
          <span className="pm-search-icon">🔍</span>
          <input
            placeholder={t('pmSearchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {viewMode === 'offers' && selectedGroupFilter && (
        <div className="pm-filter-banner">
          <span>{t('pmShowingOffersFor')}: <b>{selectedGroupFilter}</b></span>
          <button onClick={() => setSelectedGroupFilter(null)}>{t('pmShowAllOffersBtn')} ✕</button>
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
              filteredGroups.map(g => {
                const gName = getLocalizedField(g, 'name') || g.name;
                const gDesc = getLocalizedField(g, 'description') || g.description || t('pmDefaultGroupDesc');
                const groupPromos = promotions.filter(p => p.groupName === g.name);
                const activePromos = groupPromos.filter(p => p.status === 'ACTIVE').length;
                const inactivePromos = groupPromos.filter(p => p.status !== 'ACTIVE').length;

                return (
                  <div key={g.id} className="pm-card pm-animate-card">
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
                          className="pm-edit-btn"
                          title={t('pmEditGroupTitle')}
                          onClick={() => handleOpenEditGroup(g)}
                        >
                          ✏️
                        </button>
                        <button
                          className="pm-delete-btn"
                          title={t('pmDeleteGroupTitle')}
                          onClick={() => handleDeleteGroup(g.id, gName)}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <p className="pm-card-desc">{gDesc}</p>

                    <div className="pm-card-stats">
                      <div className="pm-stat-item">🏷️ {groupPromos.length} {t('pmPromotionsWord')}</div>
                      <div className="pm-stat-row">
                        <span className="pm-green-dot">🟢 {activePromos} {t('pmActiveWord')}</span>
                        <span className="pm-gray-dot">❌ {inactivePromos} {t('pmInactiveWord')}</span>
                      </div>
                    </div>

                    <div className="pm-card-bottom">
                      <button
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
              filteredPromotions.map(p => {
                const pTitle = getLocalizedField(p, 'displayName') || p.displayName || p.name || '';
                const pDesc =
                  getLocalizedField(p, 'displayDesc') || p.displayDesc || p.terms || t('pmDefaultOfferDesc');

                return (
                  <div key={p.id} className="pm-card pm-animate-card">
                    <div className="pm-card-top">
                      <div className="pm-card-icon-title">
                        <div className="pm-mini-icon">{ICON_MAP[p.icon] || '🏷️'}</div>
                        <div>
                          <h3 className="pm-card-name">{pTitle}</h3>
                          <span className="pm-code-badge">{t('pmCodePrefix')}: {p.code}</span>
                        </div>
                      </div>
                      <div className="pm-group-actions-top">
                        <button
                          className="pm-edit-btn"
                          title={t('pmEditOfferTitle')}
                          onClick={() => handleOpenEditPromo(p)}
                        >
                          ✏️
                        </button>
                        <button
                          className={`pm-status-pill ${p.status === 'INACTIVE' ? 'pm-pill-inactive' : ''}`}
                        >
                          {translateDbValue(p.status || 'ACTIVE')}
                        </button>
                      </div>
                    </div>
                    <p className="pm-card-desc">{pDesc}</p>
                    <div className="pm-card-stats">
                      <div className="pm-stat-item">
                        {t('pmFormulaLabel')}: <b>{translateDbValue(p.offerType)} ({p.discountVal}%)</b>
                      </div>
                      <div className="pm-stat-item">
                        {t('pmValidLabel')}: {p.startDate} {t('pmToWord')} {p.expiryDate}
                      </div>
                      <div className="pm-stat-item" style={{ color: '#047857' }}>
                        {t('pmGroupLabel')}: <b>{p.groupName}</b>
                      </div>
                    </div>
                    <div className="pm-card-bottom-actions">
                      <button className="pm-action-toggle" onClick={() => handleToggleStatus(p)}>
                        {p.status === 'INACTIVE' ? `${t('pmActivateBtn')} 🟢` : `${t('pmPauseBtn')} ⏸️`}
                      </button>
                      <button className="pm-action-delete" onClick={() => handleDeletePromo(p.id)}>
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

      {showGroupModal && (
        <div className="pm-overlay" onClick={() => setShowGroupModal(false)}>
          <div className="pm-modal pm-animate-modal" onClick={e => e.stopPropagation()}>
            <div className="pm-modal-head">
              <div>
                <h3 className="pm-modal-title">
                  {editingGroup ? t('pmEditGroupModalTitle') : t('pmCreateGroupModalTitle')}
                </h3>
                <p className="pm-modal-sub">{t('pmGroupModalSub')}</p>
              </div>
              <button className="pm-close-x" onClick={() => setShowGroupModal(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveGroup} className="pm-form">
              <label className="pm-label">{t('pmGroupNameLabel')}</label>
              <input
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

              <label className="pm-label" style={{ marginTop: '16px' }}>{t('pmTypeLabel')}</label>
              <div className="pm-dropdown-wrap">
                <div className="pm-select-box" onClick={() => setGroupTypeOpen(!groupTypeOpen)}>
                  <span>{translateDbValue(groupType)}</span>
                  <span>▼</span>
                </div>
                {groupTypeOpen && (
                  <div className="pm-dropdown-menu">
                    {['Festival', 'Daily', 'Special', 'Custom'].map(tp => (
                      <div
                        key={tp}
                        className="pm-dropdown-item"
                        onClick={() => { setGroupType(tp); setGroupTypeOpen(false); }}
                      >
                        {translateDbValue(tp)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <span className="pm-hint">{t('pmGroupTypeHint')}</span>

              <label className="pm-label" style={{ marginTop: '16px' }}>{t('pmDescOptionalLabel')}</label>
              <textarea
                className="pm-textarea"
                placeholder={t('pmGroupDescPlaceholder')}
                value={groupDesc}
                onChange={e => setGroupDesc(e.target.value)}
                maxLength={500}
              />
              <div className="pm-counter">{groupDesc.length}/500</div>
              <span className="pm-hint">{t('pmGroupDescHint')}</span>

              <div className="pm-modal-foot">
                <button type="button" className="pm-btn-cancel" onClick={() => setShowGroupModal(false)}>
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

      {showPromoModal && (
        <div className="pm-overlay" onClick={() => setShowPromoModal(false)}>
          <div className="pm-modal pm-modal-large pm-animate-modal" onClick={e => e.stopPropagation()}>
            <div className="pm-modal-head">
              <div>
                <h3 className="pm-modal-title">
                  {editingPromo ? t('pmEditPromoModalTitle') : t('pmCreatePromoModalTitle')}
                </h3>
                <p className="pm-modal-sub">{t('pmPromoModalSub')}</p>
              </div>
              <button className="pm-close-x" onClick={() => setShowPromoModal(false)}>✕</button>
            </div>

            <form onSubmit={handleSavePromo} className="pm-form">
              <div className="pm-section-title">{t('pmSectionPromoGroup')}</div>

              <label className="pm-label">{t('pmSelectGroupRequired')}</label>
              <select
                className="pm-input"
                value={selectedGroup}
                onChange={e => setSelectedGroup(e.target.value)}
              >
                {groups.map(g => <option key={g.id} value={g.name}>{g.name}</option>)}
              </select>

              <div className="pm-section-title" style={{ marginTop: '16px' }}>{t('pmSectionCustomerFacing')}</div>

              <div className="pm-row-2">
                <div>
                  <label className="pm-label">{t('pmPromoCodeRequired')}</label>
                  <input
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
                    <div className="pm-select-box" onClick={() => setOfferIconOpen(!offerIconOpen)}>
                      <span>{ICON_MAP[offerIcon]} {offerIcon}</span>
                      <span>▼</span>
                    </div>
                    {offerIconOpen && (
                      <div className="pm-dropdown-menu">
                        {Object.keys(ICON_MAP).map(ic => (
                          <div
                            key={ic}
                            className="pm-dropdown-item"
                            onClick={() => { setOfferIcon(ic); setOfferIconOpen(false); }}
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

              <label className="pm-label" style={{ marginTop: '12px' }}>{t('pmDisplayNameRequired')}</label>
              <input
                className="pm-input"
                placeholder={t('pmDisplayNamePlaceholder')}
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                required
              />

              <label className="pm-label" style={{ marginTop: '12px' }}>{t('pmDisplayDescRequired')}</label>
              <textarea
                className="pm-textarea"
                placeholder={t('pmDisplayDescPlaceholder')}
                value={displayDesc}
                onChange={e => setDisplayDesc(e.target.value)}
                rows={2}
              />

              <label className="pm-label" style={{ marginTop: '12px' }}>{t('pmTermsLabel')}</label>
              <textarea
                className="pm-textarea"
                placeholder={t('pmTermsPlaceholder')}
                value={terms}
                onChange={e => setTerms(e.target.value)}
                rows={2}
              />

              <div className="pm-section-title" style={{ marginTop: '16px' }}>{t('pmSectionInternal')}</div>
              <div className="pm-row-2">
                <div>
                  <label className="pm-label">{t('pmInternalNameRequired')}</label>
                  <input
                    className="pm-input"
                    placeholder={t('pmInternalNamePlaceholder')}
                    value={internalName}
                    onChange={e => setInternalName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="pm-label">{t('pmInternalDescLabel')}</label>
                  <input
                    className="pm-input"
                    placeholder={t('pmOptionalNotesPlaceholder')}
                    value={internalDesc}
                    onChange={e => setInternalDesc(e.target.value)}
                  />
                </div>
              </div>

              <div className="pm-section-title" style={{ marginTop: '16px' }}>{t('pmSectionRedemptionFormula')}</div>
              <div className="pm-row-2">
                <div>
                  <label className="pm-label">{t('pmOfferTypeRequired')}</label>
                  <div className="pm-dropdown-wrap">
                    <div className="pm-select-box" onClick={() => setOfferTypeOpen(!offerTypeOpen)}>
                      <span>{translateDbValue(offerType)}</span>
                      <span>▼</span>
                    </div>
                    {offerTypeOpen && (
                      <div className="pm-dropdown-menu">
                        {['% Off Order', 'Flat Off Order', '% Off Delivery', 'Flat Off Delivery', 'Free Delivery'].map(ot => (
                          <div
                            key={ot}
                            className="pm-dropdown-item"
                            onClick={() => { setOfferType(ot); setOfferTypeOpen(false); }}
                          >
                            {translateDbValue(ot)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="pm-label">{t('pmDiscountPctRequired')}</label>
                  <input
                    className="pm-input"
                    value={discountVal}
                    onChange={e => setDiscountVal(e.target.value)}
                  />
                </div>
              </div>

              <div className="pm-row-2" style={{ marginTop: '12px' }}>
                <div>
                  <label className="pm-label">{t('pmMinOrderValueLabel')}</label>
                  <input
                    className="pm-input"
                    value={minOrder}
                    onChange={e => setMinOrder(e.target.value)}
                  />
                </div>
                <div>
                  <label className="pm-label">{t('pmMaxDiscountCapRequired')}</label>
                  <input
                    className="pm-input"
                    placeholder={t('pmMaxDiscountPlaceholder')}
                    value={maxDiscount}
                    onChange={e => setMaxDiscount(e.target.value)}
                  />
                  <span className="pm-hint">{t('pmMaxDiscountHint')}</span>
                </div>
              </div>

              <div className="pm-section-title" style={{ marginTop: '16px' }}>{t('pmSectionValidityPeriod')}</div>
              <div className="pm-row-2">
                <div>
                  <label className="pm-label">{t('pmStartDateRequired')}</label>
                  <input
                    type="date"
                    className="pm-input pm-calendar-input"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="pm-label">{t('pmExpiryDateRequired')}</label>
                  <input
                    type="date"
                    className="pm-input pm-calendar-input"
                    value={expiryDate}
                    onChange={e => setExpiryDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="pm-section-title" style={{ marginTop: '16px' }}>{t('pmSectionRedemptionLimits')}</div>
              <div className="pm-row-2">
                <div>
                  <label className="pm-label">{t('pmTotalRedemptionsLabel')}</label>
                  <input
                    className="pm-input"
                    value={totalRedemptions}
                    onChange={e => setTotalRedemptions(e.target.value)}
                  />
                </div>
                <div>
                  <label className="pm-label">{t('pmRedemptionsPerCustLabel')}</label>
                  <input
                    className="pm-input"
                    value={redemptionsPerCust}
                    onChange={e => setRedemptionsPerCust(e.target.value)}
                  />
                </div>
              </div>

              <div className="pm-modal-foot" style={{ marginTop: '24px' }}>
                <button type="button" className="pm-btn-cancel" onClick={() => setShowPromoModal(false)}>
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

      {toast && (
        <div className={`pm-toast pm-animate-toast ${toast.type === 'error' ? 'pm-toast-error' : ''}`}>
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
        .pm-animate-card { animation: pmFadeIn 0.3s ease forwards; }
        .pm-animate-modal { animation: pmScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .pm-animate-toast { animation: pmFadeIn 0.2s ease forwards; }

        .pm-container {
          font-family: 'Manrope', system-ui, sans-serif;
          padding: 24px;
          background: #f8fafc;
          min-height: 100vh;
          box-sizing: border-box;
          color: #0f172a;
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
        .pm-top-actions { display: flex; gap: 12px; }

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

        .pm-search-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #fff;
          border: 2px solid #cbd5e1;
          padding: 8px 14px;
          border-radius: 12px;
          width: 280px;
        }
        .pm-search-box input { border: none; outline: none; font-family: inherit; font-weight: 700; font-size: 13px; width: 100%; color: #0f172a; }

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

        .pm-status-pill { background: #ecfdf5; color: #047857; border: 1.5px solid #6ee7b7; padding: 3px 8px; border-radius: 8px; font-size: 11px; font-weight: 900; }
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
        }
        .pm-modal-large { width: min(640px, 100%); }
        .pm-modal-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
        .pm-modal-title { margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; }
        .pm-modal-sub { margin: 4px 0 0 0; font-size: 12px; color: #64748b; font-weight: 600; }
        .pm-close-x { background: #f1f5f9; border: 1.5px solid #cbd5e1; width: 34px; height: 34px; border-radius: 50%; font-weight: 900; cursor: pointer; }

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
          outline: none;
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
        .pm-dropdown-item:hover { background: #ecfdf5; color: #047857; }

        .pm-section-title { font-size: 11px; font-weight: 900; color: #64748b; letter-spacing: 0.05em; text-transform: uppercase; margin-top: 12px; margin-bottom: 8px; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 4px; }
        .pm-row-2 { display: flex; gap: 12px; }
        .pm-row-2 > div { flex: 1; }

        .pm-modal-foot { display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end; }
        .pm-btn-cancel { font-family: inherit; background: #f1f5f9; border: 2px solid #cbd5e1; padding: 10px 16px; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .pm-btn-submit { font-family: inherit; background: #059669; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .pm-btn-activate { font-family: inherit; background: #059669; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; box-shadow: 0 4px 12px rgba(5,150,105,0.25); }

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
      `}</style>
    </div>
  );
}