import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const DEFAULT_CATEGORIES = ['Combos', 'Starters', 'Biryanis', 'Sandwiches', 'Burgers', 'Main Course'];
const AVAILABLE_ICONS = ['🍽️', '🌐', '☕', '🍕', '🥪', '🍦', '🍷', '🍺', '🍲', '🎂', '🥗', '☀️', '🌙', '✨', '⭐', '🍴'];
const SUB_TAB_IDS = ['items', 'categories', 'variants', 'addon-groups', 'addons'];

const EMPTY_ITEM_FORM = { itemName: '', description: '', unitPrice: '', category: 'Main Course', taxGroup: 'Standard Restaurant (5%)' };

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const isTextEntryElement = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

const getVisibleFocusable = (container) => {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    el => el.offsetParent !== null && !el.hasAttribute('disabled')
  );
};

export default function MenuModule() {
  const { t, getLocalizedField } = useLanguage();
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ text: '', type: '' });

  // Two-tier navigation: null = menu list view, object = inside specific menu view
  const [activeMenu, setActiveMenu] = useState(null);
  const [activeTab, setActiveTab] = useState('items'); // 'items' | 'categories' | 'variants' | 'addon-groups' | 'addons'

  // Tax groups fetched from Settings / Restaurant Profile
  const [taxGroups, setTaxGroups] = useState([
    { name: 'Standard Restaurant (5%)', rate: 5, cgst: 2.5, sgst: 2.5 }
  ]);

  // Menus list state with localStorage persistence
  const userEmail = localStorage.getItem('userEmail') || 'default_user';
  const storedCustomMenus = localStorage.getItem(`customMenus_${userEmail}`);

  const [menus, setMenus] = useState(storedCustomMenus ? JSON.parse(storedCustomMenus) : [
    { id: 'm-online', name: 'Default Online Menu', description: 'Menu served on your website and WhatsApp ordering.', icon: '🌐', channel: 'Online' },
    { id: 'm-inhouse', name: 'Default In-House Menu', description: 'Served at tables and takeaway counter.', icon: '🍽️', channel: 'In-house' }
  ]);

  // Sub-tab states
  const [categories, setCategories] = useState([
    { id: 'c-1', name: 'Chicken Meal', displayName: 'Chicken Specials' },
    { id: 'c-2', name: 'Main Course', displayName: 'Main Course' }
  ]);
  const [variants, setVariants] = useState([
    { id: 'v-1', name: 'online_store_no_show_variant' },
    { id: 'v-2', name: 'Full / Half' }
  ]);
  const [addonGroups, setAddonGroups] = useState([
    { id: 'ag-1', name: 'Spices', displayName: 'Spices' }
  ]);
  const [addons, setAddons] = useState([
    { id: 'ad-1', name: 'Krishna', group: 'Spices', price: 1.00, available: true, tag: '', description: '' }
  ]);

  // Modals visibility state
  const [showNewMenuModal, setShowNewMenuModal] = useState(false);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [showAddVariantModal, setShowAddVariantModal] = useState(false);
  const [showAddGroupModal, setShowAddGroupModal] = useState(false);
  const [showAddAddonModal, setShowAddAddonModal] = useState(false);
  const [showPausedModal, setShowPausedModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { id, name }

  // The item currently being edited (null = adding a new item)
  const [editingItem, setEditingItem] = useState(null);

  // Form states
  const [newMenuForm, setNewMenuForm] = useState({ name: '', description: '', icon: '🍽️', channel: 'In-house' });
  const [newItemForm, setNewItemForm] = useState(EMPTY_ITEM_FORM);
  const [newCatForm, setNewCatForm] = useState({ name: '', displayName: '' });
  const [newVarName, setNewVarName] = useState('');
  const [newGroupForm, setNewGroupForm] = useState({ name: '', displayName: '' });
  const [newAddonForm, setNewAddonForm] = useState({ name: '', price: '', tag: '', group: 'Spices', description: '', available: true });

  // Keyboard navigation & focus management refs
  const catalogGridRef = useRef(null);
  const catalogCardRefs = useRef([]);
  const subTabRefs = useRef([]);
  const catGridRefs = useRef({});
  const itemCardRefs = useRef({});
  const activePanelRef = useRef(null);
  const activeModalRef = useRef(null);
  const iconGridRef = useRef(null);
  const iconBtnRefs = useRef([]);
  const lastFocusedRef = useRef(null);

  const rememberFocus = () => {
    lastFocusedRef.current = document.activeElement;
  };

  const restoreFocus = () => {
    const target = lastFocusedRef.current;
    if (target && typeof target.focus === 'function') {
      window.setTimeout(() => target.focus(), 0);
    }
  };

  const showMsg = useCallback((text, type = 'success') => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 4000);
  }, []);

  const fetchData = useCallback(async (email) => {
    try {
      // Fetch Restaurant Profile for Tax Groups
      const profileRes = await fetch(`${API_BASE_URL}/api/v1/restaurants/email/${email}`);
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData.billingConfig) {
          try {
            const billing = typeof profileData.billingConfig === 'string' ? JSON.parse(profileData.billingConfig) : profileData.billingConfig;
            if (billing && billing.taxGroups) {
              setTaxGroups(billing.taxGroups);
              if (billing.defaultTaxGroup && billing.defaultTaxGroup !== 'No default') {
                setNewItemForm(prev => ({ ...prev, taxGroup: billing.defaultTaxGroup }));
              }
            }
          } catch (e) {}
        }
      }

      // Fetch Menu Items and enrich with stored tax group map
      const menuRes = await fetch(`${API_BASE_URL}/api/v1/menu?email=${email}`);
      if (menuRes.ok) {
        const data = await menuRes.json();
        if (Array.isArray(data)) {
          const storedTaxMap = JSON.parse(localStorage.getItem(`itemTaxMap_${email}`) || '{}');
          const enriched = data.map(item => ({
            ...item,
            taxGroup: item.taxGroup || storedTaxMap[item.id] || storedTaxMap[item.itemName] || 'Standard Restaurant (5%)'
          }));
          setMenuItems(enriched);
        }
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userEmail) {
      showMsg(t('mnLoginFirstAlert'), 'error');
      setLoading(false);
      return;
    }
    fetchData(userEmail);
    window.openPausedItemsModal = () => {
      rememberFocus();
      setShowPausedModal(true);
    };
    return () => { delete window.openPausedItemsModal; };
  }, [fetchData, showMsg, t, userEmail]);

  useEffect(() => {
    if (userEmail) {
      localStorage.setItem(`customMenus_${userEmail}`, JSON.stringify(menus));
    }
  }, [menus, userEmail]);

  const handleToggleStatus = (id, currentStatus) => {
    const newStatus = currentStatus === 'LIVE' ? 'PAUSED' : 'LIVE';
    fetch(`${API_BASE_URL}/api/v1/menu/${id}/status?status=${newStatus}`, { method: 'PUT' })
      .then(res => {
        if (res.ok) {
          setMenuItems(prev => prev.map(item => item.id === id ? { ...item, status: newStatus } : item));
        }
      })
      .catch(err => console.error('Status error:', err));
  };

  const requestDeleteItem = (id, name) => {
    rememberFocus();
    setDeleteConfirm({ id, name });
  };

  const confirmDeleteItem = () => {
    if (!deleteConfirm) return;
    const { id } = deleteConfirm;
    setDeleteConfirm(null);
    restoreFocus();

    fetch(`${API_BASE_URL}/api/v1/menu/${id}`, { method: 'DELETE' })
      .then(res => {
        if (res.ok) {
          setMenuItems(prev => prev.filter(item => item.id !== id));
          showMsg('Item deleted.', 'success');
        } else {
          showMsg('Could not delete item.', 'error');
        }
      })
      .catch(err => {
        console.error('Delete error:', err);
        showMsg('Error deleting item.', 'error');
      });
  };

  const getDefaultTaxGroup = useCallback(() => taxGroups[0]?.name || 'Standard Restaurant (5%)', [taxGroups]);

  const handleOpenAddItemModal = useCallback(() => {
    rememberFocus();
    setEditingItem(null);
    setNewItemForm({ ...EMPTY_ITEM_FORM, taxGroup: getDefaultTaxGroup() });
    setShowAddItemModal(true);
  }, [getDefaultTaxGroup]);

  const handleOpenEditItem = (item) => {
    rememberFocus();
    setEditingItem(item);
    setNewItemForm({
      itemName: item.itemName || '',
      description: item.description || '',
      unitPrice: item.unitPrice ?? '',
      category: item.category || 'Main Course',
      taxGroup: item.taxGroup || getDefaultTaxGroup()
    });
    setShowAddItemModal(true);
  };

  const closeAllModals = useCallback(() => {
    setShowNewMenuModal(false);
    setShowAddItemModal(false);
    setShowAddCategoryModal(false);
    setShowAddVariantModal(false);
    setShowAddGroupModal(false);
    setShowAddAddonModal(false);
    setShowPausedModal(false);
    setDeleteConfirm(null);
    setEditingItem(null);
    setNewItemForm({ ...EMPTY_ITEM_FORM, taxGroup: getDefaultTaxGroup() });
    restoreFocus();
  }, [getDefaultTaxGroup]);

  const handleCloseItemModal = () => {
    setShowAddItemModal(false);
    setEditingItem(null);
    setNewItemForm({ ...EMPTY_ITEM_FORM, taxGroup: getDefaultTaxGroup() });
    restoreFocus();
  };

  const handleSaveItem = (e) => {
    e.preventDefault();
    if (!newItemForm.itemName || newItemForm.unitPrice === '' || newItemForm.unitPrice === null) {
      showMsg(t('mnEnterItemNamePriceAlert'), 'error');
      return;
    }

    const isEdit = Boolean(editingItem);

    const payload = {
      itemName: newItemForm.itemName,
      description: newItemForm.description,
      category: newItemForm.category,
      unitPrice: Number(newItemForm.unitPrice),
      taxGroup: newItemForm.taxGroup,
      catalogName: isEdit
        ? (editingItem.catalogName || (activeMenu ? activeMenu.name : 'Default In-House Menu'))
        : (activeMenu ? activeMenu.name : 'Default In-House Menu'),
      status: isEdit ? (editingItem.status || 'LIVE') : 'LIVE',
      restaurantEmail: userEmail
    };

    const url = isEdit ? `${API_BASE_URL}/api/v1/menu/${editingItem.id}` : `${API_BASE_URL}/api/v1/menu`;
    const method = isEdit ? 'PUT' : 'POST';

    fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (res.ok) {
          const savedItem = await res.json().catch(() => ({}));
          const storedTaxMap = JSON.parse(localStorage.getItem(`itemTaxMap_${userEmail}`) || '{}');
          const itemId = isEdit ? editingItem.id : savedItem.id;
          if (itemId) storedTaxMap[itemId] = newItemForm.taxGroup;
          storedTaxMap[newItemForm.itemName] = newItemForm.taxGroup;
          localStorage.setItem(`itemTaxMap_${userEmail}`, JSON.stringify(storedTaxMap));

          handleCloseItemModal();
          fetchData(userEmail);
          showMsg(isEdit ? 'Item updated successfully' : t('mnItemAddedToast'), 'success');
        } else {
          showMsg(isEdit ? 'Could not update the item. Please try again.' : t('mnSaveItemFailAlert'), 'error');
        }
      })
      .catch(err => showMsg('Error: ' + err.message, 'error'));
  };

  const handleCreateMenu = (e) => {
    e.preventDefault();
    if (!newMenuForm.name.trim()) {
      showMsg(t('mnEnterMenuNameAlert'), 'error');
      return;
    }

    const created = {
      id: 'menu-' + Date.now(),
      name: newMenuForm.name.trim(),
      description: newMenuForm.description.trim(),
      icon: newMenuForm.icon,
      channel: newMenuForm.channel
    };
    setMenus(prev => [...prev, created]);
    setShowNewMenuModal(false);
    setNewMenuForm({ name: '', description: '', icon: '🍽️', channel: 'In-house' });
    restoreFocus();
    showMsg(t('mnNewMenuCreatedToast'), 'success');
  };

  const handleSaveCategory = (e) => {
    e.preventDefault();
    if (!newCatForm.name.trim()) {
      showMsg(t('mnEnterCategoryNameAlert'), 'error');
      return;
    }
    setCategories(prev => [...prev, {
      id: 'cat-' + Date.now(),
      name: newCatForm.name.trim(),
      displayName: newCatForm.displayName.trim() || newCatForm.name.trim()
    }]);
    setShowAddCategoryModal(false);
    setNewCatForm({ name: '', displayName: '' });
    restoreFocus();
  };

  const handleSaveVariant = (e) => {
    e.preventDefault();
    if (!newVarName.trim()) {
      showMsg(t('mnEnterVariantNameAlert'), 'error');
      return;
    }
    setVariants(prev => [...prev, { id: 'var-' + Date.now(), name: newVarName.trim() }]);
    setShowAddVariantModal(false);
    setNewVarName('');
    restoreFocus();
  };

  const handleSaveGroup = (e) => {
    e.preventDefault();
    if (!newGroupForm.name.trim()) {
      showMsg(t('mnEnterGroupNameAlert'), 'error');
      return;
    }
    setAddonGroups(prev => [...prev, {
      id: 'ag-' + Date.now(),
      name: newGroupForm.name.trim(),
      displayName: newGroupForm.displayName.trim() || newGroupForm.name.trim()
    }]);
    setShowAddGroupModal(false);
    setNewGroupForm({ name: '', displayName: '' });
    restoreFocus();
  };

  const handleSaveAddon = (e) => {
    e.preventDefault();
    if (!newAddonForm.name.trim() || !newAddonForm.price) {
      showMsg(t('mnEnterNamePriceAlert'), 'error');
      return;
    }
    setAddons(prev => [...prev, {
      id: 'ad-' + Date.now(),
      name: newAddonForm.name.trim(),
      price: parseFloat(newAddonForm.price) || 0,
      group: newAddonForm.group,
      tag: newAddonForm.tag,
      description: newAddonForm.description,
      available: newAddonForm.available
    }]);
    setShowAddAddonModal(false);
    setNewAddonForm({ name: '', price: '', tag: '', group: addonGroups[0]?.name || 'Spices', description: '', available: true });
    restoreFocus();
  };

  const anyModalOpen =
    showNewMenuModal ||
    showAddItemModal ||
    showAddCategoryModal ||
    showAddVariantModal ||
    showAddGroupModal ||
    showAddAddonModal ||
    showPausedModal ||
    Boolean(deleteConfirm);

  // Modal Tab focus trap & Escape handling
  useEffect(() => {
    if (!anyModalOpen || !activeModalRef.current) return undefined;
    const modalNode = activeModalRef.current;

    const focusables = getVisibleFocusable(modalNode);
    if (focusables.length > 0 && !modalNode.contains(document.activeElement)) {
      window.setTimeout(() => {
        const autoTarget = modalNode.querySelector('input:not([disabled]), textarea:not([disabled])') || focusables[0];
        autoTarget?.focus();
      }, 0);
    }

    const onModalKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAllModals();
        return;
      }

      if (e.key === 'Tab') {
        const items = getVisibleFocusable(modalNode);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modalNode.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalNode.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onModalKeyDown);
    return () => document.removeEventListener('keydown', onModalKeyDown);
  }, [anyModalOpen, closeAllModals]);

  // Global keyboard shortcuts (Escape back to menus, Alt+1..5 tabs, Alt+N add, Alt+P paused)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (anyModalOpen) return;

      if (e.key === 'Escape' && activeMenu && !isTextEntryElement(e.target)) {
        e.preventDefault();
        setActiveMenu(null);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (!activeMenu) {
          if (key === 'n') {
            e.preventDefault();
            rememberFocus();
            setShowNewMenuModal(true);
          } else if (key === 'p') {
            e.preventDefault();
            rememberFocus();
            setShowPausedModal(true);
          }
        } else {
          if (['1', '2', '3', '4', '5'].includes(key)) {
            e.preventDefault();
            const idx = Number(key) - 1;
            setActiveTab(SUB_TAB_IDS[idx]);
            subTabRefs.current[idx]?.focus();
          } else if (key === 'n') {
            e.preventDefault();
            if (activeTab === 'items') handleOpenAddItemModal();
            else if (activeTab === 'categories') { rememberFocus(); setShowAddCategoryModal(true); }
            else if (activeTab === 'variants') { rememberFocus(); setShowAddVariantModal(true); }
            else if (activeTab === 'addon-groups') { rememberFocus(); setShowAddGroupModal(true); }
            else if (activeTab === 'addons') { rememberFocus(); setShowAddAddonModal(true); }
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, activeMenu, activeTab, handleOpenAddItemModal]);

  // Horizontal ArrowLeft/ArrowRight helper for button rows
  const handleButtonGroupKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll('button:not([disabled])'));
    const idx = buttons.indexOf(document.activeElement);
    if (idx === -1 || buttons.length < 2) return;
    e.preventDefault();
    const nextIdx = e.key === 'ArrowRight'
      ? (idx + 1) % buttons.length
      : (idx - 1 + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  // 2D Arrow navigation across Catalog Cards (View 1)
  const handleCatalogCardKeyDown = (e, idx, menu) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveMenu(menu);
      return;
    }

    const total = menus.length;
    if (total === 0) return;

    let cols = 1;
    if (catalogGridRef.current) {
      cols = Math.max(
        1,
        window.getComputedStyle(catalogGridRef.current).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      catalogCardRefs.current[(idx + 1) % total]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      catalogCardRefs.current[(idx - 1 + total) % total]?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      catalogCardRefs.current[Math.min(total - 1, idx + cols)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      catalogCardRefs.current[Math.max(0, idx - cols)]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      catalogCardRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      catalogCardRefs.current[total - 1]?.focus();
    }
  };

  // 2D Arrow navigation inside the Emoji Icon Picker
  const handleIconGridKeyDown = (e, idx) => {
    const total = AVAILABLE_ICONS.length;
    let cols = 8;
    if (iconGridRef.current) {
      cols = Math.max(
        1,
        window.getComputedStyle(iconGridRef.current).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      iconBtnRefs.current[(idx + 1) % total]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      iconBtnRefs.current[(idx - 1 + total) % total]?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      iconBtnRefs.current[Math.min(total - 1, idx + cols)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      iconBtnRefs.current[Math.max(0, idx - cols)]?.focus();
    }
  };

  const activeCatalogName = activeMenu ? activeMenu.name : 'Default In-House Menu';
  const catalogFilteredItems = menuItems.filter(i => (i.catalogName || 'Default In-House Menu') === activeCatalogName);
  const totalAvailable = catalogFilteredItems.filter(i => i.status === 'LIVE').length;
  const totalPaused = catalogFilteredItems.filter(i => i.status === 'PAUSED').length;
  const allPausedItems = menuItems.filter(i => i.status === 'PAUSED');

  const dynamicCategories = Array.from(new Set([...DEFAULT_CATEGORIES, ...categories.map(c => c.name), ...menuItems.map(i => i.category).filter(Boolean)]));
  const nonEmptyCategories = dynamicCategories
    .map(cat => ({ cat, items: catalogFilteredItems.filter(i => i.category === cat) }))
    .filter(group => group.items.length > 0);

  const selectedTaxGroup = taxGroups.find(tg => tg.name === newItemForm.taxGroup);

  // 2D Arrow navigation across Item Cards (including across category blocks) + card internal buttons
  const handleItemCardKeyDown = (e, catIdx, itemIdx, catGroup) => {
    // When focus is on a button inside the card (Edit / Delete / Live-Paused)
    if (e.target !== e.currentTarget) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.focus();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const innerBtns = Array.from(e.currentTarget.querySelectorAll('button:not([disabled])'));
        const bIdx = innerBtns.indexOf(e.target);
        if (bIdx !== -1 && innerBtns.length > 1) {
          e.preventDefault();
          const next = e.key === 'ArrowRight'
            ? innerBtns[(bIdx + 1) % innerBtns.length]
            : innerBtns[(bIdx - 1 + innerBtns.length) % innerBtns.length];
          next?.focus();
        }
      }
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const firstAction = e.currentTarget.querySelector('button.mn-toggle, button.mn-edit-btn');
      firstAction?.focus();
      return;
    }

    const catItems = catGroup.items;
    const gridEl = catGridRefs.current[catGroup.cat];
    let cols = 1;
    if (gridEl) {
      cols = Math.max(1, window.getComputedStyle(gridEl).gridTemplateColumns.split(' ').filter(Boolean).length);
    }

    const focusItem = (targetItem) => {
      if (!targetItem) return;
      const el = itemCardRefs.current[targetItem.id];
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'nearest' });
      }
    };

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (itemIdx + 1 < catItems.length) {
        focusItem(catItems[itemIdx + 1]);
      } else if (catIdx + 1 < nonEmptyCategories.length) {
        focusItem(nonEmptyCategories[catIdx + 1].items[0]);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (itemIdx > 0) {
        focusItem(catItems[itemIdx - 1]);
      } else if (catIdx > 0) {
        const prevItems = nonEmptyCategories[catIdx - 1].items;
        focusItem(prevItems[prevItems.length - 1]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (itemIdx + cols < catItems.length) {
        focusItem(catItems[itemIdx + cols]);
      } else if (catIdx + 1 < nonEmptyCategories.length) {
        const colOffset = itemIdx % cols;
        const nextItems = nonEmptyCategories[catIdx + 1].items;
        focusItem(nextItems[Math.min(colOffset, nextItems.length - 1)]);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (itemIdx - cols >= 0) {
        focusItem(catItems[itemIdx - cols]);
      } else if (catIdx > 0) {
        const colOffset = itemIdx % cols;
        const prevGroup = nonEmptyCategories[catIdx - 1];
        const prevItems = prevGroup.items;
        const prevGrid = catGridRefs.current[prevGroup.cat];
        let prevCols = 1;
        if (prevGrid) {
          prevCols = Math.max(1, window.getComputedStyle(prevGrid).gridTemplateColumns.split(' ').filter(Boolean).length);
        }
        const lastRowStart = Math.floor((prevItems.length - 1) / prevCols) * prevCols;
        focusItem(prevItems[Math.min(lastRowStart + colOffset, prevItems.length - 1)]);
      } else {
        subTabRefs.current[0]?.focus();
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusItem(nonEmptyCategories[0]?.items?.[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      const lastItems = nonEmptyCategories[nonEmptyCategories.length - 1]?.items || [];
      focusItem(lastItems[lastItems.length - 1]);
    }
  };

  // Sub-tab Arrow navigation (View 2)
  const handleSubTabKeyDown = (e, idx) => {
    const count = SUB_TAB_IDS.length;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % count;
      setActiveTab(SUB_TAB_IDS[next]);
      subTabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + count) % count;
      setActiveTab(SUB_TAB_IDS[prev]);
      subTabRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(SUB_TAB_IDS[0]);
      subTabRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveTab(SUB_TAB_IDS[count - 1]);
      subTabRefs.current[count - 1]?.focus();
    } else if (e.key === 'ArrowDown') {
      const panelFocusables = getVisibleFocusable(activePanelRef.current);
      if (panelFocusables.length > 0) {
        e.preventDefault();
        panelFocusables[0].focus();
      }
    }
  };

  // ==========================================
  // VIEW 2: INSIDE A SPECIFIC MENU (5 TABS)
  // ==========================================
  if (activeMenu) {
    return (
      <div className="mn-root">
        <style>{css}</style>

        <div className="mn">
          <div className="mn-header">
            <div className="mn-header-left">
              <button type="button" onClick={() => setActiveMenu(null)} className="mn-back-btn">← {t('mnBackToMenusBtn')}</button>
              <div>
                <h2 className="mn-title">
                  {activeMenu.icon} {getLocalizedField(activeMenu, 'name') || activeMenu.name}
                </h2>
                <p className="mn-subtitle">
                  {getLocalizedField(activeMenu, 'description') || activeMenu.description || t('mnMenuSubDefault')} · {t('mnChannelWord')}: {activeMenu.channel === 'Online' ? t('mnChannelOnline') : t('mnChannelInHouse')}
                </p>
              </div>
            </div>

            <div className="mn-header-actions">
              {activeTab === 'items' && (
                <button type="button" onClick={handleOpenAddItemModal} className="mn-primary-btn">+ {t('mnAddItemBtn')}</button>
              )}
              {activeTab === 'categories' && (
                <button type="button" onClick={() => { rememberFocus(); setShowAddCategoryModal(true); }} className="mn-primary-btn">+ {t('mnAddCategoryBtn')}</button>
              )}
              {activeTab === 'variants' && (
                <button type="button" onClick={() => { rememberFocus(); setShowAddVariantModal(true); }} className="mn-primary-btn">+ {t('mnAddVariantBtn')}</button>
              )}
              {activeTab === 'addons' && (
                <button type="button" onClick={() => { rememberFocus(); setShowAddAddonModal(true); }} className="mn-primary-btn">+ {t('mnAddAddonBtn')}</button>
              )}
              {activeTab === 'addon-groups' && (
                <button type="button" onClick={() => { rememberFocus(); setShowAddGroupModal(true); }} className="mn-primary-btn">+ {t('mnAddGroupBtn')}</button>
              )}
            </div>
          </div>

          {message.text && (
            <div role="status" aria-live="polite" className={`mn-alert ${message.type === 'error' ? 'is-error' : 'is-success'}`}>
              {message.text}
            </div>
          )}

          {/* 5 Sub Navigation Tabs */}
          <div className="mn-tabs" role="tablist" aria-label="Menu sections">
            {[
              { id: 'items', label: t('mnTabItems') },
              { id: 'categories', label: t('mnTabCategories') },
              { id: 'variants', label: t('mnTabVariants') },
              { id: 'addon-groups', label: t('mnTabAddonGroups') },
              { id: 'addons', label: t('mnTabAddons') }
            ].map((tab, idx) => (
              <button
                key={tab.id}
                ref={(el) => { subTabRefs.current[idx] = el; }}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleSubTabKeyDown(e, idx)}
                className={`mn-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: ITEMS */}
          {activeTab === 'items' && (
            <div ref={activePanelRef} className="mn-panel">
              <div className="mn-summary">
                <span>{activeCatalogName.toUpperCase()} · <strong>{totalAvailable} {t('mnAvailableUpper')}</strong> · <strong className="mn-red">{totalPaused} {t('mnPausedUpper')}</strong></span>
              </div>

              {loading ? (
                <div className="mn-center">
                  <span className="mn-spinner" aria-hidden="true" />
                  {t('mnLoadingItems')}
                </div>
              ) : nonEmptyCategories.length === 0 ? (
                <div className="mn-empty">{t('mnNoItemsInMenu')}</div>
              ) : (
                nonEmptyCategories.map((catGroup, catIdx) => (
                  <div key={catGroup.cat} className="mn-cat-block">
                    <div className="mn-cat-header">{catGroup.cat}</div>
                    <div
                      ref={(el) => { catGridRefs.current[catGroup.cat] = el; }}
                      className="mn-item-grid"
                    >
                      {catGroup.items.map((item, itemIdx) => {
                        const isLive = item.status === 'LIVE';
                        const itemTitle = getLocalizedField(item, 'itemName') || item.itemName;
                        const itemDesc = getLocalizedField(item, 'description') || item.description;

                        return (
                          <div
                            key={item.id}
                            ref={(el) => { itemCardRefs.current[item.id] = el; }}
                            tabIndex={0}
                            aria-label={`${itemTitle}, ₹${Number(item.unitPrice || 0).toFixed(2)}, ${isLive ? 'Live' : 'Paused'}`}
                            onKeyDown={(e) => handleItemCardKeyDown(e, catIdx, itemIdx, catGroup)}
                            className={`mn-item-card ${isLive ? '' : 'is-paused'}`}
                          >
                            <div className="mn-item-card-top">
                              <div className="mn-item-card-title">
                                <span className={`mn-dot ${isLive ? 'is-live' : 'is-paused'}`}></span>
                                <span className="mn-item-name">{itemTitle}</span>
                              </div>
                              <div className="mn-item-card-actions">
                                <button type="button" onClick={() => handleOpenEditItem(item)} title="Edit item" aria-label={`Edit ${itemTitle}`} className="mn-edit-btn">✏️</button>
                                <button type="button" onClick={() => requestDeleteItem(item.id, itemTitle)} title={t('tbDeleteBtn')} aria-label={`Delete ${itemTitle}`} className="mn-delete-btn">🗑️</button>
                              </div>
                            </div>

                            {itemDesc && <div className="mn-item-desc">{itemDesc}</div>}

                            <div className="mn-item-card-bottom">
                              <span className="mn-price">₹{Number(item.unitPrice || 0).toFixed(2)}</span>
                              <span className="mn-tax-chip">🏷️ {item.taxGroup}</span>
                            </div>

                            <button type="button" onClick={() => handleToggleStatus(item.id, item.status)} className={`mn-toggle ${isLive ? 'is-live' : 'is-paused'}`}>
                              {isLive ? `🟢 ${t('mnStatusLive')}` : `🔴 ${t('mnStatusPaused')}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: CATEGORIES */}
          {activeTab === 'categories' && (
            <div ref={activePanelRef} className="mn-panel mn-card-box">
              <div className="mn-box-head">
                <div>
                  <h3 className="mn-box-title">{t('mnTabCategories')}</h3>
                  <p className="mn-box-desc">{t('mnCategoriesDesc')}</p>
                </div>
                <button type="button" onClick={() => { rememberFocus(); setShowAddCategoryModal(true); }} className="mn-primary-btn">+ {t('mnAddCategoryBtn')}</button>
              </div>
              <div className="mn-simple-grid">
                {categories.map(c => (
                  <div key={c.id} tabIndex={0} className="mn-simple-card">
                    <div className="mn-simple-name">{getLocalizedField(c, 'name') || c.name}</div>
                    <div className="mn-simple-sub">{t('mnDisplayNamePrefix')}: {getLocalizedField(c, 'displayName') || c.displayName}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: VARIANTS */}
          {activeTab === 'variants' && (
            <div ref={activePanelRef} className="mn-panel mn-card-box">
              <div className="mn-box-head">
                <div>
                  <h3 className="mn-box-title">{t('mnTabVariants')}</h3>
                  <p className="mn-box-desc">{t('mnVariantsDesc')}</p>
                </div>
                <button type="button" onClick={() => { rememberFocus(); setShowAddVariantModal(true); }} className="mn-primary-btn">+ {t('mnAddVariantBtn')}</button>
              </div>
              <div className="mn-simple-col">
                {variants.map(v => (
                  <div key={v.id} tabIndex={0} className="mn-simple-row">
                    <span className="mn-simple-name">{getLocalizedField(v, 'name') || v.name}</span>
                    <span className="mn-active-chip">{t('mnActiveStatus')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: ADDON GROUPS */}
          {activeTab === 'addon-groups' && (
            <div ref={activePanelRef} className="mn-panel mn-card-box">
              <div className="mn-box-head">
                <div>
                  <h3 className="mn-box-title">{t('mnAddonGroupsHeading')}</h3>
                  <p className="mn-box-desc">{t('mnAddonGroupsDesc')}</p>
                </div>
                <button type="button" onClick={() => { rememberFocus(); setShowAddGroupModal(true); }} className="mn-primary-btn">+ {t('mnAddGroupBtn')}</button>
              </div>
              <div className="mn-simple-col">
                {addonGroups.map(ag => (
                  <div key={ag.id} tabIndex={0} className="mn-simple-row">
                    <div>
                      <div className="mn-simple-name">{getLocalizedField(ag, 'name') || ag.name}</div>
                      <div className="mn-simple-sub">{t('mnDisplayShort')}: {getLocalizedField(ag, 'displayName') || ag.displayName}</div>
                    </div>
                    <span className="mn-count-chip">1 {t('mnOneAddonWord')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: ADDONS */}
          {activeTab === 'addons' && (
            <div ref={activePanelRef} className="mn-panel mn-card-box">
              <div className="mn-box-head">
                <div>
                  <h3 className="mn-box-title">{t('mnTabAddons')}</h3>
                  <p className="mn-box-desc">{t('mnAddonsDesc')}</p>
                </div>
                <button type="button" onClick={() => { rememberFocus(); setShowAddAddonModal(true); }} className="mn-primary-btn">+ {t('mnAddAddonBtn')}</button>
              </div>
              <div className="mn-table-wrap">
                <table className="mn-table">
                  <thead>
                    <tr>
                      <th>{t('mnNameCol')}</th>
                      <th>{t('mnGroupCol')}</th>
                      <th>{t('mnPriceCol')}</th>
                      <th>{t('mnAvailableCol')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {addons.map(ad => (
                      <tr key={ad.id}>
                        <td><strong className="mn-strong">{getLocalizedField(ad, 'name') || ad.name}</strong></td>
                        <td>{ad.group}</td>
                        <td><strong className="mn-green">₹{ad.price.toFixed(2)}</strong></td>
                        <td>
                          <input type="checkbox" checked={ad.available} readOnly className="mn-checkbox" aria-label={`${ad.name} available`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ================= MODALS (blur covers only the main content area) ================= */}

        {/* Modal: Add / Edit Item */}
        {showAddItemModal && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={handleCloseItemModal}>
            <form ref={activeModalRef} onSubmit={handleSaveItem} className="mn-modal" onClick={e => e.stopPropagation()}>
              <div className="mn-modal-head">
                <div>
                  <h3 className="mn-modal-title">{editingItem ? 'Edit Item' : t('mnAddItemModalTitle')}</h3>
                  <p className="mn-modal-sub">{editingItem ? 'Update the details of this menu item.' : t('mnAddItemModalSub')}</p>
                </div>
                <button type="button" aria-label="Close" onClick={handleCloseItemModal} className="mn-close-x">✕</button>
              </div>

              <label className="mn-label">{t('mnItemNameRequired')}</label>
              <input type="text" placeholder={t('mnItemNamePlaceholder')} value={newItemForm.itemName} onChange={e => setNewItemForm({ ...newItemForm, itemName: e.target.value })} className="mn-input" required autoFocus />

              <label className="mn-label">{t('mnDescriptionLabel')}</label>
              <textarea placeholder={t('mnItemDescPlaceholder')} value={newItemForm.description} onChange={e => setNewItemForm({ ...newItemForm, description: e.target.value })} className="mn-input mn-textarea" />

              <div className="mn-two-col">
                <div className="mn-col">
                  <label className="mn-label">{t('mnPriceRequired')}</label>
                  <input type="number" step="0.01" placeholder="299" value={newItemForm.unitPrice} onChange={e => setNewItemForm({ ...newItemForm, unitPrice: e.target.value })} className="mn-input" required />
                </div>
                <div className="mn-col">
                  <label className="mn-label">{t('mnCategoryLabel')}</label>
                  <select value={newItemForm.category} onChange={e => setNewItemForm({ ...newItemForm, category: e.target.value })} className="mn-input">
                    {dynamicCategories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <label className="mn-label">{t('mnTaxGroupRequired')}</label>
              <select value={newItemForm.taxGroup} onChange={e => setNewItemForm({ ...newItemForm, taxGroup: e.target.value })} className="mn-input">
                {taxGroups.map(tg => (
                  <option key={tg.name} value={tg.name}>{tg.name} ({tg.rate}%)</option>
                ))}
              </select>
              <div className="mn-hint">
                CGST {selectedTaxGroup?.cgst || 2.5}% + SGST {selectedTaxGroup?.sgst || 2.5}%
              </div>

              <div className="mn-btn-row" onKeyDown={handleButtonGroupKeyDown}>
                <button type="submit" className="mn-save-btn">{editingItem ? 'Update' : t('mnSaveBtn')}</button>
                <button type="button" onClick={handleCloseItemModal} className="mn-cancel-btn">{t('cancelBtn')}</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Add Category */}
        {showAddCategoryModal && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
            <form ref={activeModalRef} onSubmit={handleSaveCategory} className="mn-modal" onClick={e => e.stopPropagation()}>
              <h3 className="mn-modal-title mn-mb">{t('mnAddCategoryTitle')}</h3>
              <label className="mn-label">{t('mnCategoryNameRequired')}</label>
              <input type="text" placeholder={t('mnCategoryNamePlaceholder')} value={newCatForm.name} onChange={e => setNewCatForm({ ...newCatForm, name: e.target.value })} className="mn-input" required autoFocus />
              <label className="mn-label">{t('mnDisplayNameOptional')}</label>
              <input type="text" placeholder={t('mnShownCustomersPlaceholder')} value={newCatForm.displayName} onChange={e => setNewCatForm({ ...newCatForm, displayName: e.target.value })} className="mn-input" />
              <div className="mn-btn-row mn-mt" onKeyDown={handleButtonGroupKeyDown}>
                <button type="submit" className="mn-save-btn">{t('mnSaveBtn')}</button>
                <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Add Variant */}
        {showAddVariantModal && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
            <form ref={activeModalRef} onSubmit={handleSaveVariant} className="mn-modal" onClick={e => e.stopPropagation()}>
              <h3 className="mn-modal-title mn-mb">{t('mnAddVariantTitle')}</h3>
              <label className="mn-label">{t('mnVariantNameRequired')}</label>
              <input type="text" placeholder={t('mnVariantNamePlaceholder')} value={newVarName} onChange={e => setNewVarName(e.target.value)} className="mn-input" required autoFocus />
              <div className="mn-btn-row mn-mt" onKeyDown={handleButtonGroupKeyDown}>
                <button type="submit" className="mn-save-btn">{t('mnSaveBtn')}</button>
                <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Add Add-on Group */}
        {showAddGroupModal && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
            <form ref={activeModalRef} onSubmit={handleSaveGroup} className="mn-modal" onClick={e => e.stopPropagation()}>
              <h3 className="mn-modal-title mn-mb">{t('mnAddAddonGroupTitle')}</h3>
              <label className="mn-label">{t('mnGroupNameRequired')}</label>
              <input type="text" placeholder={t('mnGroupNamePlaceholder')} value={newGroupForm.name} onChange={e => setNewGroupForm({ ...newGroupForm, name: e.target.value })} className="mn-input" required autoFocus />
              <label className="mn-label">{t('mnDisplayNameLabel')}</label>
              <input type="text" placeholder={t('mnDefaultsGroupPlaceholder')} value={newGroupForm.displayName} onChange={e => setNewGroupForm({ ...newGroupForm, displayName: e.target.value })} className="mn-input" />
              <div className="mn-btn-row mn-mt" onKeyDown={handleButtonGroupKeyDown}>
                <button type="submit" className="mn-save-btn">{t('mnSaveBtn')}</button>
                <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Add Add-on */}
        {showAddAddonModal && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
            <form ref={activeModalRef} onSubmit={handleSaveAddon} className="mn-modal" onClick={e => e.stopPropagation()}>
              <h3 className="mn-modal-title mn-mb">{t('mnAddAddonTitle')}</h3>
              <label className="mn-label">{t('mnNameRequired')}</label>
              <input type="text" placeholder={t('mnAddonNamePlaceholder')} value={newAddonForm.name} onChange={e => setNewAddonForm({ ...newAddonForm, name: e.target.value })} className="mn-input" required autoFocus />

              <div className="mn-two-col">
                <div className="mn-col">
                  <label className="mn-label">{t('mnPriceRequired')}</label>
                  <input type="number" step="0.01" placeholder="30" value={newAddonForm.price} onChange={e => setNewAddonForm({ ...newAddonForm, price: e.target.value })} className="mn-input" required />
                </div>
                <div className="mn-col">
                  <label className="mn-label">{t('mnTagLabel')}</label>
                  <input type="text" placeholder={t('mnOptionalPlaceholder')} value={newAddonForm.tag} onChange={e => setNewAddonForm({ ...newAddonForm, tag: e.target.value })} className="mn-input" />
                </div>
              </div>

              <label className="mn-label">{t('mnGroupRequired')}</label>
              <select value={newAddonForm.group} onChange={e => setNewAddonForm({ ...newAddonForm, group: e.target.value })} className="mn-input">
                {addonGroups.map(ag => <option key={ag.name} value={ag.name}>{ag.name}</option>)}
              </select>

              <label className="mn-label">{t('mnDescriptionLabel')}</label>
              <input type="text" placeholder={t('mnOptionalPlaceholder')} value={newAddonForm.description} onChange={e => setNewAddonForm({ ...newAddonForm, description: e.target.value })} className="mn-input" />

              <label className="mn-avail-row">
                <input type="checkbox" checked={newAddonForm.available} onChange={e => setNewAddonForm({ ...newAddonForm, available: e.target.checked })} className="mn-checkbox" />
                <span className="mn-avail-label">{t('mnAvailableCol')}</span>
              </label>

              <div className="mn-btn-row mn-mt" onKeyDown={handleButtonGroupKeyDown}>
                <button type="submit" className="mn-save-btn">{t('mnSaveBtn')}</button>
                <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: In-App Delete Confirmation */}
        {deleteConfirm && (
          <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
            <div ref={activeModalRef} className="mn-modal" onClick={e => e.stopPropagation()}>
              <div className="mn-modal-head">
                <h3 className="mn-modal-title">🗑️ {t('tbDeleteBtn')}</h3>
                <button type="button" aria-label="Close" onClick={closeAllModals} className="mn-close-x">✕</button>
              </div>
              <p className="mn-modal-sub mn-mb">
                {t('mnDeleteItemConfirm').replace('{name}', deleteConfirm.name || '')}
              </p>
              <div className="mn-btn-row mn-end" onKeyDown={handleButtonGroupKeyDown}>
                <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
                <button type="button" onClick={confirmDeleteItem} className="mn-red-btn">{t('tbDeleteBtn')}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 1: MAIN MENU LIST (Two Options + Catalog Cards)
  // ==========================================
  return (
    <div className="mn-root">
      <style>{css}</style>

      <div className="mn">
        <div className="mn-header">
          <div>
            <h2 className="mn-title mn-title-lg">{t('mnMenusHeading')}</h2>
            <p className="mn-subtitle">{t('mnMenusSubtitle')}</p>
          </div>

          <div className="mn-header-actions" onKeyDown={handleButtonGroupKeyDown}>
            <button
              type="button"
              onClick={() => { rememberFocus(); setShowPausedModal(true); }}
              className={`mn-paused-btn ${allPausedItems.length > 0 ? 'has-paused' : ''}`}
            >
              🔴 {t('managePausedItems')} <span className="mn-paused-pill">{allPausedItems.length}</span>
            </button>

            <button
              type="button"
              onClick={() => { rememberFocus(); setShowNewMenuModal(true); }}
              className="mn-primary-btn"
            >
              + {t('mnAddMenuBtn')}
            </button>
          </div>
        </div>

        {message.text && (
          <div role="status" aria-live="polite" className={`mn-alert ${message.type === 'error' ? 'is-error' : 'is-success'}`}>
            {message.text}
          </div>
        )}

        {/* Menu Catalog Cards */}
        <div ref={catalogGridRef} className="mn-catalogs">
          {menus.map((menu, idx) => {
            const menuTitle = getLocalizedField(menu, 'name') || menu.name;
            const menuDesc = getLocalizedField(menu, 'description') || menu.description;

            return (
              <div
                key={menu.id}
                ref={(el) => { catalogCardRefs.current[idx] = el; }}
                tabIndex={0}
                role="button"
                aria-label={`${menuTitle} (${menu.channel})`}
                onClick={() => setActiveMenu(menu)}
                onKeyDown={(e) => handleCatalogCardKeyDown(e, idx, menu)}
                className={`mn-catalog ${menu.channel === 'Online' ? 'is-online' : 'is-inhouse'}`}
              >
                <div className="mn-catalog-top">
                  <span className={menu.channel === 'Online' ? 'mn-badge-online' : 'mn-badge-inhouse'}>
                    {menu.channel === 'Online' ? `🟢 ${t('mnOnlineChannelBadge')}` : `🍴 ${t('mnInHouseMenuBadge')}`}
                  </span>
                  <span className="mn-manage-link">{t('mnClickToManage')} →</span>
                </div>
                <h3 className="mn-catalog-name">
                  <span className="mn-catalog-icon">{menu.icon}</span> {menuTitle}
                </h3>
                <p className="mn-catalog-desc">{menuDesc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal: Add Menu */}
      {showNewMenuModal && (
        <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
          <form ref={activeModalRef} onSubmit={handleCreateMenu} className="mn-modal" onClick={e => e.stopPropagation()}>
            <div className="mn-modal-head">
              <div>
                <h3 className="mn-modal-title">{t('mnNewMenuTitle')}</h3>
                <p className="mn-modal-sub">{t('mnNewMenuSub')}</p>
              </div>
              <button type="button" aria-label="Close" onClick={closeAllModals} className="mn-close-x">✕</button>
            </div>

            <label className="mn-label">{t('mnMenuNameRequired')}</label>
            <input
              type="text"
              placeholder={t('mnMenuNamePlaceholder')}
              value={newMenuForm.name}
              onChange={e => setNewMenuForm({ ...newMenuForm, name: e.target.value })}
              className="mn-input"
              required
              autoFocus
            />

            <label className="mn-label">{t('mnDescriptionOptional')}</label>
            <textarea
              placeholder={t('mnMenuDescPlaceholder')}
              value={newMenuForm.description}
              onChange={e => setNewMenuForm({ ...newMenuForm, description: e.target.value })}
              className="mn-input mn-textarea"
            />

            <label className="mn-label">{t('mnIconLabel')}</label>
            <div ref={iconGridRef} className="mn-icon-grid">
              {AVAILABLE_ICONS.map((ic, idx) => (
                <button
                  key={ic}
                  ref={(el) => { iconBtnRefs.current[idx] = el; }}
                  type="button"
                  onClick={() => setNewMenuForm({ ...newMenuForm, icon: ic })}
                  onKeyDown={(e) => handleIconGridKeyDown(e, idx)}
                  className={`mn-icon-btn ${newMenuForm.icon === ic ? 'is-selected' : ''}`}
                >
                  {ic}
                </button>
              ))}
            </div>

            <label className="mn-label">{t('mnPrimaryChannelLabel')}</label>
            <select
              value={newMenuForm.channel}
              onChange={e => setNewMenuForm({ ...newMenuForm, channel: e.target.value })}
              className="mn-input"
            >
              <option value="In-house">{t('mnChannelInHouse')}</option>
              <option value="Online">{t('mnChannelOnline')}</option>
            </select>
            <div className="mn-hint mn-hint-lg">
              {t('mnChannelHint')}
            </div>

            <div className="mn-btn-row mn-end" onKeyDown={handleButtonGroupKeyDown}>
              <button type="button" onClick={closeAllModals} className="mn-cancel-btn">{t('cancelBtn')}</button>
              <button type="submit" className="mn-red-btn">{t('mnCreateMenuBtn')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Manage Paused Items */}
      {showPausedModal && (
        <div className="mn-overlay" role="dialog" aria-modal="true" onClick={closeAllModals}>
          <div ref={activeModalRef} className="mn-modal" onClick={e => e.stopPropagation()}>
            <div className="mn-modal-head">
              <h3 className="mn-modal-title">🔴 {t('managePausedItems')} ({allPausedItems.length})</h3>
              <button type="button" aria-label="Close" onClick={closeAllModals} className="mn-close-x">✕</button>
            </div>

            {allPausedItems.length === 0 ? (
              <div className="mn-paused-empty">{t('mnNoPausedItems')}</div>
            ) : (
              <div className="mn-paused-list">
                {allPausedItems.map(item => (
                  <div key={item.id} className="mn-paused-row">
                    <div>
                      <div className="mn-paused-name">{getLocalizedField(item, 'itemName') || item.itemName}</div>
                      <div className="mn-paused-meta">{item.category} · {item.catalogName || 'Default In-House Menu'}</div>
                    </div>
                    <button type="button" onClick={() => handleToggleStatus(item.id, 'PAUSED')} className="mn-make-live">
                      {t('mnMakeLiveBtn')} 🟢
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" onClick={closeAllModals} className="mn-save-btn">{t('mnCloseModalBtn')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Styles (frontend only) ---------- */
const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.mn-root, .mn {
  --ink: #0f172a;
  --ink-soft: #334155;
  --ink-faint: #64748b;
  --line: #e2e8f0;
  --surface: #ffffff;
  --canvas: #f3f5f9;
  --green: #059669;
  --green-dark: #047857;
  --red: #ef4444;
  --red-dark: #dc2626;

  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 15px;
  color: var(--ink);
  color-scheme: light;
  text-align: left;
}
.mn-root *, .mn-root *::before, .mn-root *::after { box-sizing: border-box; }

/* Root fills only the main content area; the overlay is scoped to it */
.mn-root {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.mn {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  padding: clamp(12px, 2vw, 22px);
  padding-bottom: 60px;
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(5, 150, 105, 0.09), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(239, 68, 68, 0.06), transparent 60%),
    var(--canvas);
}
.mn-red { color: var(--red-dark); }
.mn-green { color: var(--green); }
.mn-strong { color: var(--ink); }
.mn-mb { margin-bottom: 14px !important; }
.mn-mt { margin-top: 14px; }

/* ---------- Header ---------- */
.mn-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
  animation: mn-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mn-header-left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.mn-header-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.mn-title { margin: 0; font-size: clamp(19px, 2.3vw, 24px); font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.mn-title-lg { font-size: clamp(24px, 3vw, 30px); letter-spacing: -0.03em; }
.mn-subtitle { margin: 4px 0 0 0; font-size: 13px; color: var(--ink-faint); font-weight: 600; }

/* ---------- Buttons ---------- */
.mn-primary-btn {
  position: relative;
  overflow: hidden;
  font-family: inherit;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  padding: 10px 18px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(5, 150, 105, 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.mn-primary-btn::after {
  content: '';
  position: absolute;
  top: 0;
  left: -80%;
  width: 50%;
  height: 100%;
  background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.4), transparent);
  transform: skewX(-20deg);
  transition: left 0.6s ease;
}
.mn-primary-btn:hover { transform: translateY(-2px); filter: brightness(1.05); box-shadow: 0 12px 24px rgba(5, 150, 105, 0.4); }
.mn-primary-btn:hover::after { left: 130%; }
.mn-primary-btn:active { transform: translateY(0) scale(0.97); }

.mn-back-btn {
  font-family: inherit;
  background: #fff;
  border: 2px solid #d5dde8;
  padding: 8px 14px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
  color: var(--ink-soft);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.mn-back-btn:hover { transform: translateX(-4px); border-color: var(--green); background: #f0fdf9; box-shadow: 0 8px 18px rgba(5, 150, 105, 0.14); }
.mn-back-btn:active { transform: translateX(-2px) scale(0.97); }

.mn-paused-btn {
  font-family: inherit;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fff;
  border: 2px solid #d5dde8;
  color: var(--ink-soft);
  padding: 9px 16px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}
.mn-paused-btn.has-paused { border-color: var(--red-dark); color: var(--red-dark); }
.mn-paused-btn:hover { background: #fef2f2; transform: translateY(-2px); box-shadow: 0 12px 24px rgba(239, 68, 68, 0.2); }
.mn-paused-btn:active { transform: translateY(0) scale(0.97); }
.mn-paused-pill { background: var(--red-dark); color: #fff; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 800; }
.mn-paused-btn.has-paused .mn-paused-pill { animation: mn-pulse 2s infinite; }

.mn-save-btn {
  width: 100%;
  font-family: inherit;
  background: linear-gradient(135deg, #10b981, #047857);
  color: #fff;
  border: none;
  padding: 12px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(5, 150, 105, 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.mn-save-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 14px 26px rgba(5, 150, 105, 0.38); }
.mn-save-btn:active { transform: translateY(0) scale(0.97); }

.mn-red-btn {
  font-family: inherit;
  background: linear-gradient(135deg, #f87171, #dc2626);
  color: #fff;
  border: none;
  padding: 12px 22px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(239, 68, 68, 0.3);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.mn-red-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 14px 26px rgba(239, 68, 68, 0.4); }
.mn-red-btn:active { transform: translateY(0) scale(0.97); }

.mn-cancel-btn {
  flex: 1;
  font-family: inherit;
  background: #f1f5f9;
  color: var(--ink-soft);
  border: 2px solid #cbd5e1;
  padding: 11px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.mn-cancel-btn:hover { background: #e2e8f0; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(15, 23, 42, 0.1); }
.mn-cancel-btn:active { transform: translateY(0) scale(0.97); }

/* ---------- Alerts ---------- */
.mn-alert {
  padding: 10px 16px;
  border-radius: 12px;
  margin-bottom: 14px;
  font-size: 14px;
  font-weight: 800;
  border: 2px solid;
  animation: mn-slide 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mn-alert.is-success { background: #f0fdf4; color: #166534; border-color: #4ade80; }
.mn-alert.is-error { background: #fef2f2; color: #991b1b; border-color: #f87171; }

/* ---------- Catalog cards (original size, outer page) ---------- */
.mn-catalogs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 24px;
  margin-bottom: 24px;
}
.mn-catalog {
  --accent: var(--green);
  position: relative;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 26px 26px 24px;
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 28px -14px rgba(15, 23, 42, 0.16);
  transition: transform 0.28s ease, box-shadow 0.28s ease, border-color 0.28s ease;
  animation: mn-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mn-catalog:nth-child(2) { animation-delay: 0.08s; }
.mn-catalog:nth-child(3) { animation-delay: 0.16s; }
.mn-catalog:nth-child(n+4) { animation-delay: 0.24s; }
.mn-catalog.is-inhouse { --accent: #3b82f6; }
.mn-catalog::before {
  content: '';
  position: absolute;
  inset: 0 0 auto 0;
  height: 6px;
  background: var(--accent);
  transition: height 0.28s ease;
}
.mn-catalog::after {
  content: '';
  position: absolute;
  right: -40px;
  bottom: -40px;
  width: 140px;
  height: 140px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.07;
  transition: transform 0.4s ease, opacity 0.3s ease;
}
.mn-catalog:hover {
  transform: translateY(-7px);
  border-color: var(--accent);
  box-shadow: 0 2px 4px rgba(15, 23, 42, 0.05), 0 26px 46px -16px rgba(15, 23, 42, 0.28);
}
.mn-catalog:hover::before { height: 9px; }
.mn-catalog:hover::after { transform: scale(2.4); opacity: 0.1; }

.mn-catalog-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
.mn-badge-online,
.mn-badge-inhouse { padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; }
.mn-badge-online { background: #ecfdf5; color: var(--green-dark); border: 1.5px solid #6ee7b7; }
.mn-badge-inhouse { background: #eff6ff; color: #1d4ed8; border: 1.5px solid #93c5fd; }
.mn-manage-link { font-size: 13px; color: var(--accent); font-weight: 800; transition: transform 0.25s ease; display: inline-block; }
.mn-catalog:hover .mn-manage-link { transform: translateX(6px); }

.mn-catalog-name { position: relative; z-index: 1; margin: 0 0 8px 0; font-size: 22px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.mn-catalog-icon { display: inline-block; transition: transform 0.3s ease; }
.mn-catalog:hover .mn-catalog-icon { transform: scale(1.25) rotate(-8deg); }
.mn-catalog-desc { position: relative; z-index: 1; margin: 0; font-size: 15px; color: var(--ink-faint); font-weight: 600; line-height: 1.5; }

/* ---------- Tabs ---------- */
.mn-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 2px solid var(--line);
  padding-bottom: 10px;
  margin-bottom: 14px;
  overflow-x: auto;
  animation: mn-rise 0.5s 0.06s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mn-tab {
  font-family: inherit;
  background: none;
  border: none;
  padding: 8px 15px;
  border-radius: 10px;
  font-weight: 800;
  font-size: 14px;
  color: var(--ink-faint);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}
.mn-tab:hover { background: #e8edf3; color: var(--ink); transform: translateY(-2px); }
.mn-tab.is-active { background: var(--ink); color: #fff; box-shadow: 0 8px 18px rgba(15, 23, 42, 0.28); }
.mn-tab.is-active:hover { background: #1e293b; }

.mn-panel { animation: mn-rise 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }

/* ---------- Items tab (compact) ---------- */
.mn-summary {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-soft);
  margin-bottom: 14px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 6px 16px -14px rgba(15, 23, 42, 0.12);
}

.mn-cat-block { margin-bottom: 16px; }
.mn-cat-header {
  font-size: 12px;
  font-weight: 800;
  color: var(--green-dark);
  background: #ecfdf5;
  padding: 5px 12px;
  border-radius: 8px;
  display: inline-block;
  border: 1.5px solid #10b981;
  margin-bottom: 8px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.mn-cat-card {
  background: var(--surface);
  border-radius: 14px;
  border: 1px solid var(--line);
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 20px -14px rgba(15, 23, 42, 0.12);
}

.mn-item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 16px;
  background: var(--surface);
  border-bottom: 1px solid #eef2f7;
  transition: background 0.2s ease, padding-left 0.2s ease, box-shadow 0.2s ease;
  animation: mn-fade 0.4s ease both;
}
.mn-item-row:last-child { border-bottom: none; }
.mn-item-row:nth-child(2) { animation-delay: 0.04s; }
.mn-item-row:nth-child(3) { animation-delay: 0.08s; }
.mn-item-row:nth-child(4) { animation-delay: 0.12s; }
.mn-item-row:nth-child(n+5) { animation-delay: 0.16s; }
.mn-item-row:hover { background: #f0fdf9; padding-left: 22px; box-shadow: inset 4px 0 0 var(--green); }

.mn-item-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 200px; }
.mn-item-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.mn-item-name { font-size: 15px; font-weight: 800; color: var(--ink); }
.mn-item-desc { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 1px; }
.mn-price { font-size: 15px; font-weight: 800; color: var(--ink); min-width: 70px; text-align: right; }
.mn-tax-chip { font-size: 11px; font-weight: 800; color: var(--green); background: #ecfdf5; padding: 3px 9px; border-radius: 7px; }

.mn-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
.mn-dot.is-live { background: #10b981; animation: mn-dot-pulse 2s infinite; }
.mn-dot.is-paused { background: #ef4444; }

.mn-toggle {
  font-family: inherit;
  padding: 5px 12px;
  border-radius: 999px;
  font-weight: 800;
  font-size: 12px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease, color 0.2s ease;
}
.mn-toggle.is-live { background: #ecfdf5; color: var(--green-dark); border: 2px solid #10b981; }
.mn-toggle.is-paused { background: #fef2f2; color: var(--red-dark); border: 2px solid #fca5a5; }
.mn-toggle.is-live:hover { background: #10b981; color: #fff; transform: translateY(-2px); box-shadow: 0 8px 16px rgba(16, 185, 129, 0.32); }
.mn-toggle.is-paused:hover { background: #ef4444; color: #fff; transform: translateY(-2px); box-shadow: 0 8px 16px rgba(239, 68, 68, 0.32); }
.mn-toggle:active { transform: translateY(0) scale(0.95); }

.mn-edit-btn,
.mn-delete-btn {
  font-family: inherit;
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 16px;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  transition: background 0.2s ease, transform 0.2s ease;
}
.mn-edit-btn:hover { background: #dbeafe; transform: scale(1.15) rotate(8deg); }
.mn-delete-btn:hover { background: #fee2e2; transform: scale(1.15) rotate(-8deg); }
.mn-edit-btn:active, .mn-delete-btn:active { transform: scale(0.92); }

/* Rectangular item cards (same style as Tables / Counter POS) */
.mn-item-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 12px; }
.mn-item-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--surface);
  border: 2px solid var(--line);
  border-radius: 16px;
  padding: 12px 14px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease;
  animation: mn-fade 0.4s ease both;
}
.mn-item-card:hover { border-color: var(--green); background: #f0fdf9; transform: translateY(-4px); box-shadow: 0 16px 28px -12px rgba(5, 150, 105, 0.3); }
.mn-item-card.is-paused { border-color: #fecaca; background: #fffafa; }
.mn-item-card.is-paused:hover { border-color: #f87171; background: #fff5f5; box-shadow: 0 16px 28px -12px rgba(239, 68, 68, 0.25); }
.mn-item-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.mn-item-card-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.mn-item-card-actions { display: flex; gap: 2px; flex-shrink: 0; margin: -4px -6px 0 0; }
.mn-item-card-bottom { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
.mn-item-card .mn-price { min-width: 0; text-align: left; font-size: 17px; color: var(--green); }
.mn-item-card .mn-toggle { align-self: flex-start; }

/* ---------- Other tabs ---------- */
.mn-card-box {
  background: var(--surface);
  border-radius: 18px;
  border: 1px solid var(--line);
  padding: clamp(14px, 2vw, 22px);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 26px -16px rgba(15, 23, 42, 0.14);
}
.mn-box-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
.mn-box-title { margin: 0; font-size: 18px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.mn-box-desc { margin: 3px 0 0 0; font-size: 13px; color: var(--ink-faint); font-weight: 600; }

.mn-simple-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
.mn-simple-col { display: flex; flex-direction: column; gap: 8px; }
.mn-simple-card,
.mn-simple-row {
  background: #f8fafc;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  transition: transform 0.22s ease, border-color 0.22s ease, background 0.22s ease, box-shadow 0.22s ease;
  animation: mn-fade 0.4s ease both;
}
.mn-simple-card { padding: 12px 14px; }
.mn-simple-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 16px; }
.mn-simple-card:hover { border-color: var(--green); background: #f0fdf4; transform: translateY(-3px); box-shadow: 0 12px 24px rgba(5, 150, 105, 0.14); }
.mn-simple-row:hover { border-color: var(--green); background: #f0fdf4; transform: translateX(4px); box-shadow: 0 10px 22px rgba(5, 150, 105, 0.12); }
.mn-simple-name { font-weight: 800; color: var(--ink); font-size: 15px; }
.mn-simple-sub { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 2px; }
.mn-active-chip { font-size: 12px; color: var(--green-dark); font-weight: 800; background: #d1fae5; padding: 4px 12px; border-radius: 999px; }
.mn-count-chip { font-size: 13px; font-weight: 800; color: var(--green); }

/* Table */
.mn-table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
.mn-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 14px; min-width: 460px; }
.mn-table thead tr { background: #f1f5f9; }
.mn-table th { padding: 10px 16px; font-weight: 800; color: #475569; font-size: 13px; border-bottom: 2px solid var(--line); }
.mn-table td { padding: 10px 16px; font-weight: 700; color: var(--ink-soft); border-bottom: 1px solid #eef2f7; }
.mn-table tbody tr { transition: background 0.18s ease, box-shadow 0.18s ease; animation: mn-fade 0.4s ease both; }
.mn-table tbody tr:hover { background: #f0fdf9; box-shadow: inset 4px 0 0 var(--green); }
.mn-table tbody tr:last-child td { border-bottom: none; }

/* Loading / empty */
.mn-center { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; padding: 40px 20px; color: var(--ink-faint); font-weight: 700; }
.mn-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--line); border-top-color: var(--green); animation: mn-spin 0.8s linear infinite; }
.mn-empty {
  text-align: center;
  padding: 40px 20px;
  background: #fff;
  border-radius: 16px;
  border: 2px dashed #cbd5e1;
  color: var(--ink-faint);
  font-weight: 700;
  font-size: 15px;
}

/* ---------- Modals (blur covers only the main content area) ---------- */
.mn-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 14px;
  z-index: 50;
  animation: mn-fade 0.25s ease both;
}
.mn-modal {
  width: min(500px, 100%);
  background: #fff;
  padding: clamp(16px, 2.6vw, 24px);
  border-radius: 22px;
  text-align: left;
  box-shadow: 0 30px 64px rgba(0, 0, 0, 0.3);
  border: 1px solid var(--line);
  max-height: 100%;
  overflow-y: auto;
  animation: mn-pop 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mn-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
.mn-modal-title { margin: 0 0 3px 0; color: var(--ink); font-weight: 800; font-size: 19px; letter-spacing: -0.02em; }
.mn-modal-sub { margin: 0; font-size: 13px; color: var(--ink-faint); font-weight: 600; line-height: 1.4; }

.mn-close-x {
  font-family: inherit;
  background: #f1f5f9;
  border: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 15px;
  font-weight: 800;
  color: var(--ink-faint);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease, transform 0.25s ease;
}
.mn-close-x:hover { background: #fee2e2; color: var(--red-dark); transform: rotate(90deg); }

.mn-label { font-size: 12px; font-weight: 800; display: block; margin-bottom: 5px; color: var(--ink-soft); }
.mn-input {
  width: 100%;
  font-family: inherit;
  padding: 10px 14px;
  border-radius: 10px;
  border: 2px solid #d5dde8;
  font-size: 14px;
  margin-bottom: 12px;
  background: #f8fafc;
  outline: none;
  font-weight: 700;
  color: var(--ink);
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.mn-input::placeholder { color: #94a3b8; font-weight: 600; }
.mn-input:hover { border-color: #b6c3d4; }
.mn-input:focus { border-color: var(--green); background: #fff; box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.18); }
.mn-textarea { height: 64px; resize: none; line-height: 1.45; }

.mn-two-col { display: flex; gap: 12px; }
.mn-col { flex: 1; min-width: 0; }
.mn-hint { font-size: 12px; color: var(--ink-faint); font-weight: 700; margin-top: -6px; margin-bottom: 14px; }
.mn-hint-lg { margin-bottom: 14px; }
.mn-btn-row { display: flex; gap: 10px; }
.mn-btn-row .mn-save-btn { flex: 1; width: auto; }
.mn-end { justify-content: flex-end; }

.mn-avail-row { display: flex; align-items: center; gap: 10px; margin: 8px 0; cursor: pointer; }
.mn-avail-label { font-size: 14px; font-weight: 800; color: var(--ink); cursor: pointer; }
.mn-checkbox { width: 18px; height: 18px; accent-color: var(--green); cursor: pointer; }

/* Icon picker */
.mn-icon-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px; margin-bottom: 14px; }
.mn-icon-btn {
  font-family: inherit;
  padding: 7px 0;
  font-size: 19px;
  border: 2px solid #d5dde8;
  border-radius: 10px;
  cursor: pointer;
  background: #fff;
  transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
}
.mn-icon-btn:hover { transform: translateY(-3px) scale(1.1); border-color: #94a3b8; box-shadow: 0 8px 16px rgba(15, 23, 42, 0.12); }
.mn-icon-btn.is-selected { border-color: var(--red); background: #fef2f2; box-shadow: 0 6px 14px rgba(239, 68, 68, 0.25); transform: scale(1.08); }

/* Paused modal */
.mn-paused-empty { text-align: center; padding: 28px 16px; color: var(--ink-faint); font-size: 14px; font-weight: 700; background: #f8fafc; border-radius: 14px; border: 2px dashed #cbd5e1; margin-bottom: 14px; line-height: 1.5; }
.mn-paused-list { max-height: 300px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px; padding-right: 4px; }
.mn-paused-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: #f8fafc;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1.5px solid var(--line);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.mn-paused-row:hover { border-color: #fca5a5; background: #fff7f7; transform: translateX(4px); box-shadow: 0 8px 18px rgba(239, 68, 68, 0.1); }
.mn-paused-name { font-size: 15px; font-weight: 800; color: var(--ink); }
.mn-paused-meta { font-size: 12px; color: var(--ink-faint); font-weight: 600; margin-top: 2px; }
.mn-make-live {
  font-family: inherit;
  background: #ecfdf5;
  color: var(--green-dark);
  border: 2px solid #10b981;
  padding: 6px 14px;
  border-radius: 999px;
  font-weight: 800;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}
.mn-make-live:hover { background: #10b981; color: #fff; transform: translateY(-2px); box-shadow: 0 8px 16px rgba(16, 185, 129, 0.3); }

/* ---------- Animations ---------- */
@keyframes mn-rise {
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes mn-slide {
  from { opacity: 0; transform: translateY(-12px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes mn-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes mn-pop {
  from { opacity: 0; transform: translateY(18px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes mn-spin { to { transform: rotate(360deg); } }
@keyframes mn-dot-pulse {
  0%   { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.5); }
  70%  { box-shadow: 0 0 0 7px rgba(16, 185, 129, 0); }
  100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
}
@keyframes mn-pulse {
  0%   { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.5); }
  70%  { box-shadow: 0 0 0 8px rgba(220, 38, 38, 0); }
  100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0); }
}

/* ---------- Keyboard focus ---------- */
.mn-root button:focus-visible,
.mn-root input:focus-visible,
.mn-root select:focus-visible,
.mn-root textarea:focus-visible,
.mn-root .mn-catalog:focus-visible,
.mn-root .mn-item-card:focus-visible,
.mn-root .mn-simple-card:focus-visible,
.mn-root .mn-simple-row:focus-visible {
  outline: 3px solid #2563eb !important;
  outline-offset: 2px;
}

/* ---------- Responsive (Mobile only — Desktop > 720px untouched) ---------- */
@media (max-width: 720px) {
  .mn-root, .mn { font-size: 12px; }
  .mn { padding: 10px 10px 72px; }

  /* Header & top buttons */
  .mn-header { gap: 8px; margin-bottom: 10px; }
  .mn-header-left { gap: 8px; }
  .mn-header-actions { width: 100%; gap: 6px; }
  .mn-header-actions .mn-primary-btn,
  .mn-header-actions .mn-paused-btn { flex: 1; justify-content: center; }
  .mn-title { font-size: 16px; }
  .mn-title-lg { font-size: 18px; }
  .mn-subtitle { font-size: 11px; margin-top: 2px; line-height: 1.3; }
  .mn-back-btn { padding: 5px 10px; font-size: 11px; border-radius: 8px; border-width: 1.5px; }
  .mn-primary-btn { padding: 7px 10px; font-size: 11.5px; border-radius: 9px; }
  .mn-paused-btn { padding: 6px 10px; font-size: 11.5px; border-radius: 9px; gap: 5px; border-width: 1.5px; }
  .mn-paused-pill { font-size: 10px; padding: 1px 6px; }
  .mn-alert { padding: 7px 10px; font-size: 11.5px; margin-bottom: 10px; border-radius: 9px; }

  /* View 1: Compact menu catalog cards */
  .mn-catalogs { grid-template-columns: 1fr; gap: 10px; margin-bottom: 14px; }
  .mn-catalog { padding: 12px 14px; border-radius: 14px; }
  .mn-catalog::before { height: 4px; }
  .mn-catalog::after { width: 70px; height: 70px; right: -20px; bottom: -20px; }
  .mn-catalog:hover { transform: none; }
  .mn-catalog-top { margin-bottom: 8px; gap: 6px; align-items: center; }
  .mn-badge-online,
  .mn-badge-inhouse { padding: 3px 8px; font-size: 10px; border-width: 1px; }
  .mn-manage-link { font-size: 11px; }
  .mn-catalog-name { font-size: 15px; margin-bottom: 4px; }
  .mn-catalog-desc { font-size: 11.5px; line-height: 1.35; }

  /* View 2: Sub-tabs & summary */
  .mn-tabs { gap: 4px; padding-bottom: 6px; margin-bottom: 10px; scrollbar-width: none; }
  .mn-tabs::-webkit-scrollbar { display: none; }
  .mn-tab { padding: 5px 10px; font-size: 11.5px; border-radius: 8px; }
  .mn-summary { padding: 7px 10px; font-size: 11px; margin-bottom: 10px; border-radius: 9px; }

  /* View 2: Ultra-compact 2-column item cards */
  .mn-cat-block { margin-bottom: 12px; }
  .mn-cat-header { font-size: 10px; padding: 3px 8px; margin-bottom: 6px; border-radius: 6px; border-width: 1px; }
  .mn-item-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .mn-item-card { padding: 8px 9px; gap: 5px; border-radius: 11px; border-width: 1.5px; }
  .mn-item-card:hover { transform: none; }
  .mn-item-card-top { gap: 4px; }
  .mn-item-card-title { gap: 5px; }
  .mn-dot { width: 7px; height: 7px; }
  .mn-item-name { font-size: 12px; line-height: 1.25; word-break: break-word; }
  .mn-item-desc {
    font-size: 10px;
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .mn-item-card-actions { gap: 0; margin: -3px -4px 0 0; }
  .mn-edit-btn,
  .mn-delete-btn { width: 24px; height: 24px; font-size: 12px; border-radius: 6px; }
  .mn-item-card-bottom { gap: 4px; }
  .mn-item-card .mn-price { font-size: 13px; }
  .mn-tax-chip {
    font-size: 9.5px;
    padding: 2px 5px;
    border-radius: 5px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mn-toggle { padding: 3px 8px; font-size: 10px; border-width: 1.5px; }

  /* Other tabs (Categories, Variants, Add-ons) */
  .mn-card-box { padding: 10px 12px; border-radius: 12px; }
  .mn-box-head { gap: 8px; margin-bottom: 10px; }
  .mn-box-title { font-size: 14px; }
  .mn-box-desc { font-size: 11px; }
  .mn-simple-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .mn-simple-card { padding: 8px 10px; border-radius: 9px; }
  .mn-simple-row { padding: 8px 10px; border-radius: 9px; gap: 8px; }
  .mn-simple-name { font-size: 12.5px; }
  .mn-simple-sub { font-size: 10.5px; }
  .mn-active-chip { font-size: 10px; padding: 2px 8px; }
  .mn-count-chip { font-size: 11px; }
  .mn-table { font-size: 11.5px; min-width: 300px; }
  .mn-table th,
  .mn-table td { padding: 7px 8px; font-size: 11px; }
  .mn-empty, .mn-center { padding: 24px 12px; font-size: 12px; }

  /* Compact modals */
  .mn-overlay { position: fixed; padding: 10px; z-index: 2500; }
  .mn-modal { width: min(360px, 100%); padding: 14px; border-radius: 14px; max-height: 90dvh; }
  .mn-modal-head { margin-bottom: 10px; gap: 8px; }
  .mn-modal-title { font-size: 15px; }
  .mn-modal-sub { font-size: 11px; }
  .mn-close-x { width: 28px; height: 28px; font-size: 12px; }
  .mn-label { font-size: 11px; margin-bottom: 3px; }
  .mn-input { padding: 7px 10px; font-size: 12.5px; margin-bottom: 8px; border-radius: 8px; border-width: 1.5px; }
  .mn-textarea { height: 50px; }
  .mn-two-col { flex-direction: column; gap: 0; }
  .mn-hint { font-size: 10.5px; margin-top: -4px; margin-bottom: 10px; }
  .mn-btn-row { gap: 7px; }
  .mn-save-btn,
  .mn-cancel-btn,
  .mn-red-btn { padding: 8px 12px; font-size: 12.5px; border-radius: 9px; }
  .mn-icon-grid { grid-template-columns: repeat(8, 1fr); gap: 4px; margin-bottom: 10px; }
  .mn-icon-btn { padding: 4px 0; font-size: 15px; border-radius: 7px; border-width: 1.5px; }
  .mn-paused-list { max-height: 240px; gap: 6px; margin-bottom: 10px; }
  .mn-paused-row { padding: 8px 10px; border-radius: 9px; gap: 8px; }
  .mn-paused-name { font-size: 12.5px; }
  .mn-paused-meta { font-size: 10.5px; }
  .mn-make-live { padding: 4px 9px; font-size: 10.5px; }
}

@media (max-width: 340px) {
  .mn-item-grid,
  .mn-simple-grid { grid-template-columns: 1fr; }
}

/* ---------- Reduced motion ---------- */
@media (prefers-reduced-motion: reduce) {
  .mn-root *, .mn-root *::before, .mn-root *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
