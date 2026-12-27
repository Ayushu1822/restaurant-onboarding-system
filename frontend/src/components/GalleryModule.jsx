import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from './LanguageContext';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const FALLBACK_RESTAURANT_ID = 'ae41c831-372b-4f56-8905-f67a93b8045b';

export default function GalleryModule({ restaurantId: propRestaurantId = '' }) {
  const { t, getLocalizedField } = useLanguage();
  const [activeRestaurantId, setActiveRestaurantId] = useState(propRestaurantId || '');
  const [images, setImages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedImageIds, setSelectedImageIds] = useState([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  // App-level confirm dialog & toast (replaces browser alert / window.confirm)
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [toast, setToast] = useState(null);

  // Upload modal state
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Menu mapping state
  const [menuItems, setMenuItems] = useState([]);
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedMenuItemIds, setSelectedMenuItemIds] = useState([]);

  // Keyboard navigation state
  const [focusedImageIndex, setFocusedImageIndex] = useState(-1);
  const [focusedMenuIndex, setFocusedMenuIndex] = useState(0);

  // Refs
  const searchInputRef = useRef(null);
  const menuSearchInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const gridRef = useRef(null);
  const cardRefs = useRef([]);
  const menuRowRefs = useRef([]);
  const toastTimerRef = useRef(null);

  // Local state to store mapped menu item names per image for instant UI reflection
  const [imageMenuMap, setImageMenuMap] = useState({});

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Resolve the logged-in restaurant's real restaurantId so gallery photos match PublicStorefront
  useEffect(() => {
    if (propRestaurantId) {
      setActiveRestaurantId(propRestaurantId);
      return;
    }

    const userEmail = localStorage.getItem('userEmail') || '';
    if (!userEmail) {
      setActiveRestaurantId(FALLBACK_RESTAURANT_ID);
      return;
    }

    fetch(`${API_BASE_URL}/api/v1/restaurants/email/${encodeURIComponent(userEmail)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setActiveRestaurantId(data?.restaurantId || FALLBACK_RESTAURANT_ID);
      })
      .catch(() => {
        setActiveRestaurantId(FALLBACK_RESTAURANT_ID);
      });
  }, [propRestaurantId]);

  useEffect(() => {
    if (!activeRestaurantId) return;
    try {
      const saved = JSON.parse(localStorage.getItem(`imageMenuMap_${activeRestaurantId}`) || '{}');
      setImageMenuMap(saved && typeof saved === 'object' ? saved : {});
    } catch {
      setImageMenuMap({});
    }
  }, [activeRestaurantId]);

  useEffect(() => {
    if (!activeRestaurantId) return;
    localStorage.setItem(`imageMenuMap_${activeRestaurantId}`, JSON.stringify(imageMenuMap));
  }, [imageMenuMap, activeRestaurantId]);

  // Lock background scrolling whenever a modal is open
  useEffect(() => {
    if (isUploadModalOpen || isMapModalOpen || confirmDialog) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isUploadModalOpen, isMapModalOpen, confirmDialog]);

  const fetchImages = useCallback(async () => {
    if (!activeRestaurantId) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/gallery?restaurantId=${encodeURIComponent(activeRestaurantId)}&search=${encodeURIComponent(searchQuery || '')}`
      );
      const data = await res.json();
      setImages(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch gallery images:', err);
      setImages([]);
    }
  }, [activeRestaurantId, searchQuery]);

  const fetchMenuItems = useCallback(async () => {
    try {
      const userEmail = localStorage.getItem('userEmail') || '';
      const res = await fetch(`${API_BASE_URL}/api/v1/menu?email=${encodeURIComponent(userEmail)}`);
      const data = await res.json();
      setMenuItems(Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []));
    } catch (err) {
      console.error('Failed to fetch menu items:', err);
      setMenuItems([]);
    }
  }, []);

  useEffect(() => {
    fetchImages();
    fetchMenuItems();
  }, [fetchImages, fetchMenuItems]);

  const safeImages = useMemo(() => (Array.isArray(images) ? images : []), [images]);
  const safeMenuItems = useMemo(() => (Array.isArray(menuItems) ? menuItems : []), [menuItems]);
  const safeSelectedIds = useMemo(() => (Array.isArray(selectedImageIds) ? selectedImageIds : []), [selectedImageIds]);
  const safeSelectedMenuIds = useMemo(() => (Array.isArray(selectedMenuItemIds) ? selectedMenuItemIds : []), [selectedMenuItemIds]);

  const filteredMenuItems = useMemo(() => {
    return safeMenuItems.filter((item) => {
      const itemName =
        getLocalizedField(item, 'itemName') ||
        getLocalizedField(item, 'name') ||
        item?.itemName ||
        item?.name ||
        item?.dishName ||
        item?.dish_name ||
        '';
      return itemName.toLowerCase().includes((menuSearch || '').toLowerCase());
    });
  }, [safeMenuItems, menuSearch, getLocalizedField]);

  // Reset menu highlight when filter changes or modal opens
  useEffect(() => {
    if (isMapModalOpen) {
      setFocusedMenuIndex(0);
      setTimeout(() => menuSearchInputRef.current?.focus(), 40);
    }
  }, [isMapModalOpen, menuSearch]);

  // Keep focused grid card scrolled into view
  useEffect(() => {
    if (focusedImageIndex >= 0 && cardRefs.current[focusedImageIndex]) {
      cardRefs.current[focusedImageIndex].scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'smooth'
      });
    }
  }, [focusedImageIndex]);

  // Keep focused menu item scrolled into view inside Map modal
  useEffect(() => {
    if (isMapModalOpen && focusedMenuIndex >= 0 && menuRowRefs.current[focusedMenuIndex]) {
      menuRowRefs.current[focusedMenuIndex].scrollIntoView({
        block: 'nearest',
        behavior: 'smooth'
      });
    }
  }, [focusedMenuIndex, isMapModalOpen]);

  const toggleSelectImage = useCallback((id) => {
    setSelectedImageIds((prev) =>
      Array.isArray(prev) && prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...(Array.isArray(prev) ? prev : []), id]
    );
  }, []);

  const toggleSelectMenuItem = useCallback((itemId) => {
    setSelectedMenuItemIds((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      return safePrev.includes(itemId)
        ? safePrev.filter((id) => id !== itemId)
        : [...safePrev, itemId];
    });
  }, []);

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedImageIds(safeImages.map((img) => img.id));
    } else {
      setSelectedImageIds([]);
    }
  };

  // App-level delete confirmation (replaces window.confirm)
  const handleDeleteSelected = useCallback(() => {
    if (safeSelectedIds.length === 0) return;
    const idsToDelete = [...safeSelectedIds];
    setConfirmDialog({
      title: t('tbDeleteBtn') || 'Delete',
      message: t('glDeleteSelectedConfirm').replace('{count}', String(idsToDelete.length)),
      confirmLabel: t('tbDeleteBtn') || 'Delete',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await Promise.all(
            idsToDelete.map((id) => fetch(`${API_BASE_URL}/api/v1/gallery/${id}`, { method: 'DELETE' }))
          );
          setSelectedImageIds([]);
          fetchImages();
        } catch (err) {
          console.error('Failed to delete images', err);
          showToast(t('glConnectServerFailAlert'), 'error');
        }
      }
    });
  }, [safeSelectedIds, t, fetchImages, showToast]);

  const handleUploadSubmit = useCallback(async (e) => {
    e?.preventDefault?.();
    const safeFiles = Array.isArray(uploadFiles) ? uploadFiles : [];
    if (safeFiles.length === 0 || !activeRestaurantId || uploading) return;
    setUploading(true);

    const formData = new FormData();
    for (let file of safeFiles) {
      formData.append('files', file);
    }
    formData.append('restaurantId', activeRestaurantId);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/gallery/upload`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        setIsUploadModalOpen(false);
        setUploadFiles([]);
        fetchImages();
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.error('Upload failed with server status:', res.status, errorData);
        showToast(errorData.message || t('glUploadServerFailAlert'), 'error');
      }
    } catch (err) {
      console.error('Upload network error:', err);
      showToast(t('glConnectServerFailAlert'), 'error');
    } finally {
      setUploading(false);
    }
  }, [uploadFiles, activeRestaurantId, uploading, fetchImages, t, showToast]);

  const openMapModal = useCallback(() => {
    const firstImg = safeImages.find((img) => img.id === safeSelectedIds[0]);

    if (firstImg) {
      const preselectedIds = [];
      if (Array.isArray(firstImg.menuItemIds)) {
        preselectedIds.push(...firstImg.menuItemIds);
      } else if (Array.isArray(firstImg.menuItems)) {
        firstImg.menuItems.forEach((m) => {
          if (typeof m === 'object' && m !== null && (m.id || m.menuItemId)) {
            preselectedIds.push(m.id || m.menuItemId);
          }
        });
      }
      setSelectedMenuItemIds(preselectedIds);
    } else {
      setSelectedMenuItemIds([]);
    }
    setMenuSearch('');
    setIsMapModalOpen(true);
  }, [safeImages, safeSelectedIds]);

  const handleMapSubmit = useCallback(async () => {
    if (safeSelectedIds.length === 0) return;
    try {
      for (const imageId of safeSelectedIds) {
        await fetch(`${API_BASE_URL}/api/v1/gallery/map-to-menu`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageId: imageId,
            menuItemIds: safeSelectedMenuIds
          })
        });
      }

      const selectedNames = safeMenuItems
        .filter((m) => safeSelectedMenuIds.includes(m.id || m.menuItemId))
        .map(
          (m) =>
            getLocalizedField(m, 'itemName') ||
            getLocalizedField(m, 'name') ||
            m.itemName ||
            m.name ||
            m.dishName ||
            m.dish_name
        )
        .filter(Boolean);

      setImageMenuMap((prev) => {
        const nextMap = { ...prev };
        for (const imageId of safeSelectedIds) {
          nextMap[imageId] = selectedNames;
        }
        return nextMap;
      });

      setIsMapModalOpen(false);
      setSelectedImageIds([]);
      setSelectedMenuItemIds([]);
      fetchImages();
      showToast(t('glMapSuccessAlert'), 'success');
    } catch (err) {
      console.error('Mapping failed', err);
      showToast(t('glMapErrorAlert'), 'error');
    }
  }, [safeSelectedIds, safeSelectedMenuIds, safeMenuItems, getLocalizedField, fetchImages, t, showToast]);

  // Estimate current grid column count for ArrowUp / ArrowDown navigation
  const getGridColumnCount = useCallback(() => {
    if (!gridRef.current) return 1;
    const style = window.getComputedStyle(gridRef.current);
    const cols = style.gridTemplateColumns?.split(' ').filter(Boolean).length;
    return cols && cols > 0 ? cols : 1;
  }, []);

  // Global keyboard shortcuts for Gallery Grid & Modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;

      // 0. App-level Confirm Dialog keyboard controls
      if (confirmDialog) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setConfirmDialog(null);
        }
        return;
      }

      // 1. Map to Menu Modal keyboard controls
      if (isMapModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsMapModalOpen(false);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          handleMapSubmit();
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setFocusedMenuIndex((prev) =>
            filteredMenuItems.length === 0 ? 0 : (prev + 1) % filteredMenuItems.length
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setFocusedMenuIndex((prev) =>
            filteredMenuItems.length === 0
              ? 0
              : (prev - 1 + filteredMenuItems.length) % filteredMenuItems.length
          );
          return;
        }
        if (e.key === 'Enter' || (e.key === ' ' && !isTyping)) {
          const item = filteredMenuItems[focusedMenuIndex];
          if (item) {
            e.preventDefault();
            toggleSelectMenuItem(item.id || item.menuItemId);
          }
          return;
        }
        return;
      }

      // 2. Upload Modal keyboard controls
      if (isUploadModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsUploadModalOpen(false);
          return;
        }
        if (e.key === 'Enter' && !isTyping) {
          e.preventDefault();
          if (uploadFiles.length > 0 && !uploading && activeRestaurantId) {
            handleUploadSubmit();
          } else {
            fileInputRef.current?.click();
          }
          return;
        }
        return;
      }

      // 3. Gallery Grid keyboard controls
      if (e.key === 'Escape') {
        if (isTyping) {
          e.target.blur();
        } else if (safeSelectedIds.length > 0) {
          e.preventDefault();
          setSelectedImageIds([]);
        }
        return;
      }

      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (safeSelectedIds.length === safeImages.length) {
          setSelectedImageIds([]);
        } else {
          setSelectedImageIds(safeImages.map((img) => img.id));
        }
        return;
      }

      if (e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setIsUploadModalOpen(true);
        return;
      }

      if (e.key.toLowerCase() === 'm' && safeSelectedIds.length > 0) {
        e.preventDefault();
        openMapModal();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && safeSelectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (safeImages.length === 0) return;

      const cols = getGridColumnCount();
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedImageIndex((prev) => (prev < 0 ? 0 : Math.min(prev + 1, safeImages.length - 1)));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedImageIndex((prev) => (prev <= 0 ? 0 : prev - 1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedImageIndex((prev) => (prev < 0 ? 0 : Math.min(prev + cols, safeImages.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedImageIndex((prev) => (prev < 0 ? 0 : Math.max(prev - cols, 0)));
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (focusedImageIndex >= 0 && safeImages[focusedImageIndex]) {
          e.preventDefault();
          toggleSelectImage(safeImages[focusedImageIndex].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    confirmDialog,
    isMapModalOpen,
    isUploadModalOpen,
    filteredMenuItems,
    focusedMenuIndex,
    focusedImageIndex,
    safeImages,
    safeSelectedIds,
    uploadFiles,
    uploading,
    activeRestaurantId,
    getGridColumnCount,
    toggleSelectImage,
    toggleSelectMenuItem,
    openMapModal,
    handleMapSubmit,
    handleUploadSubmit,
    handleDeleteSelected
  ]);

  const handleDropFiles = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer?.files || []).filter((f) =>
      ['image/png', 'image/jpeg', 'image/webp'].includes(f.type)
    );
    if (dropped.length > 0) {
      setUploadFiles((prev) => [...prev, ...dropped].slice(0, 10));
    }
  };

  const activeImage =
    safeImages.find((img) => img.id === safeSelectedIds[0]) ||
    safeImages[0] || { fileName: 'image.png', fileUrl: '' };

  // Portaled Upload Modal (Full-Page Screen on Mobile)
  const uploadModalPortal = isUploadModalOpen
    ? createPortal(
        <div
          className="gl-overlay gl-overlay-page"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsUploadModalOpen(false);
          }}
        >
          <div className="gl-modal">
            <div className="gl-modal-header">
              <div>
                <h3 className="gl-modal-title">{t('glUploadModalTitle')}</h3>
                <p className="gl-modal-sub">{t('glUploadModalSub')}</p>
              </div>
              <button type="button" className="gl-close-btn" onClick={() => setIsUploadModalOpen(false)}>✕</button>
            </div>

            <div className="gl-modal-body">
              <div
                className={`gl-dropzone ${isDragging ? 'is-dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDropFiles}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png, image/jpeg, image/webp"
                  onChange={(e) => setUploadFiles(Array.from(e.target.files || []).slice(0, 10))}
                  id="fileInputHidden"
                  className="gl-hidden-input"
                />
                <label htmlFor="fileInputHidden" className="gl-drop-label">
                  <div className="gl-drop-icon">⬆</div>
                  <strong>{t('glDropPrompt')}</strong>
                  <span className="gl-drop-count">{uploadFiles.length}/10 {t('glSelectedWord')}</span>
                </label>
              </div>

              {uploadFiles.length > 0 && (
                <div className="gl-file-chips">
                  {uploadFiles.map((file, idx) => (
                    <span key={`${file.name}-${idx}`} className="gl-file-chip">
                      <span className="gl-file-chip-name">{file.name}</span>
                      <button
                        type="button"
                        className="gl-file-chip-remove"
                        onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="gl-modal-footer">
              <span className="gl-kbd-hint">
                <kbd>Enter</kbd> {uploadFiles.length > 0 ? t('glUploadBtn') : 'Choose'} · <kbd>Esc</kbd> Close
              </span>
              <div className="gl-footer-btns">
                <button type="button" className="gl-secondary-btn" onClick={() => setIsUploadModalOpen(false)}>
                  {t('cancelBtn')}
                </button>
                <button
                  type="button"
                  className="gl-primary-btn"
                  onClick={handleUploadSubmit}
                  disabled={uploading || uploadFiles.length === 0 || !activeRestaurantId}
                >
                  {uploading ? t('glUploadingDots') : t('glUploadBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  // Portaled Map-to-Menu Modal (Full-Page Screen on Mobile)
  const mapModalPortal = isMapModalOpen
    ? createPortal(
        <div
          className="gl-overlay gl-overlay-page"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMapModalOpen(false);
          }}
        >
          <div className="gl-modal gl-modal-wide">
            <div className="gl-modal-header">
              <div>
                <h3 className="gl-modal-title">{t('glMapModalTitle')}</h3>
                <p className="gl-modal-sub">{t('glMapModalSub')}</p>
              </div>
              <button type="button" className="gl-close-btn" onClick={() => setIsMapModalOpen(false)}>✕</button>
            </div>

            <div className="gl-modal-body">
              <div className="gl-preview">
                {(() => {
                  const rawPrevUrl = activeImage.fileUrl || activeImage.file_url || '';
                  const prevUrl = rawPrevUrl.startsWith('http')
                    ? rawPrevUrl
                    : `${API_BASE_URL}${rawPrevUrl.startsWith('/') ? '' : '/'}${rawPrevUrl}`;
                  return (
                    <img
                      src={prevUrl}
                      alt={t('glPreviewAlt')}
                      className="gl-preview-img"
                      onError={(e) => {
                        e.target.src = 'https://placehold.co/50x50?text=Img';
                      }}
                    />
                  );
                })()}
                <div className="gl-preview-text">
                  <strong className="gl-preview-name">{activeImage.fileName || activeImage.file_name}</strong>
                  <span className="gl-preview-meta">
                    {safeSelectedMenuIds.length === 0
                      ? t('glNoMenuItemsSelected')
                      : t('glMenuItemsSelectedCount').replace('{count}', String(safeSelectedMenuIds.length))}
                  </span>
                </div>
              </div>

              <div className="gl-menu-search">
                <span>🔍</span>
                <input
                  ref={menuSearchInputRef}
                  type="text"
                  placeholder={t('glSearchMenuItemsPlaceholder')}
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="gl-search-input"
                />
              </div>

              <div className="gl-checklist">
                {filteredMenuItems.map((item, idx) => {
                  const itemId = item.id || item.menuItemId;
                  const itemName =
                    getLocalizedField(item, 'itemName') ||
                    getLocalizedField(item, 'name') ||
                    item.itemName ||
                    item.name ||
                    item.dishName ||
                    item.dish_name ||
                    t('glUnnamedDish');
                  const isChecked = safeSelectedMenuIds.includes(itemId);
                  const isKbdActive = idx === focusedMenuIndex;
                  return (
                    <label
                      key={itemId}
                      ref={(el) => {
                        menuRowRefs.current[idx] = el;
                      }}
                      className={`gl-check-row ${isChecked ? 'is-checked' : ''} ${isKbdActive ? 'is-kbd-active' : ''}`}
                      onMouseEnter={() => setFocusedMenuIndex(idx)}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectMenuItem(itemId)}
                        className="gl-check-box"
                      />
                      <span className="gl-check-name">{itemName}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="gl-modal-footer">
              <div className="gl-footer-left">
                <span className="gl-footer-note">
                  {safeSelectedMenuIds.length === 0
                    ? t('glNothingToMapYet')
                    : t('glMappedCountText').replace('{count}', String(safeSelectedMenuIds.length))}
                </span>
                <span className="gl-kbd-hint">
                  <kbd>↑</kbd><kbd>↓</kbd> Move · <kbd>Enter</kbd> Select · <kbd>Ctrl+Enter</kbd> Save · <kbd>Esc</kbd> Close
                </span>
              </div>
              <div className="gl-footer-btns">
                <button type="button" className="gl-secondary-btn" onClick={() => setIsMapModalOpen(false)}>
                  {t('cancelBtn')}
                </button>
                <button type="button" className="gl-primary-btn" onClick={handleMapSubmit}>
                  {t('glMapImagesBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  // Portaled App-Level Delete Confirmation Modal
  const confirmModalPortal = confirmDialog
    ? createPortal(
        <div
          className="gl-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDialog(null);
          }}
        >
          <div className="gl-modal gl-modal-confirm">
            <div className="gl-modal-header" style={{ marginBottom: '12px' }}>
              <h3 className="gl-modal-title">🗑️ {confirmDialog.title}</h3>
              <button type="button" className="gl-close-btn" onClick={() => setConfirmDialog(null)}>✕</button>
            </div>
            <p className="gl-confirm-msg">{confirmDialog.message}</p>
            <div className="gl-modal-footer" style={{ justifyContent: 'flex-end' }}>
              <div className="gl-footer-btns">
                <button type="button" className="gl-secondary-btn" onClick={() => setConfirmDialog(null)}>
                  {t('cancelBtn')}
                </button>
                <button type="button" className="gl-primary-btn" onClick={confirmDialog.onConfirm}>
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  // Portaled App-Level Toast Notification
  const toastPortal = toast
    ? createPortal(
        <div
          role="status"
          aria-live="polite"
          className={`gl-toast ${toast.type === 'error' ? 'gl-toast-error' : ''}`}
        >
          <span>{toast.text}</span>
          <button type="button" className="gl-toast-close" onClick={() => setToast(null)}>✕</button>
        </div>,
        document.body
      )
    : null;

  return (
    <div className="gl">
      <style>{css}</style>

      {/* Header */}
      <div className="gl-header">
        <div className="gl-title-area">
          <h2 className="gl-title">{t('navGallery')}</h2>
          <span className="gl-badge">{safeImages.length} {t('glImagesWord')}</span>
        </div>
        <button className="gl-upload-btn" onClick={() => setIsUploadModalOpen(true)}>
          ↑ {t('glUploadImagesBtn')}
        </button>
      </div>

      {/* Search & Toolbar */}
      <div className="gl-toolbar">
        <div className="gl-search-box">
          <span>🔍</span>
          <input
            ref={searchInputRef}
            type="text"
            placeholder={t('glSearchFilePlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="gl-search-input"
          />
          <kbd className="gl-search-kbd">/</kbd>
        </div>
        <div className="gl-toolbar-right">
          <span className="gl-library-info">{t('glInLibraryInfo').replace('{count}', String(safeImages.length))}</span>
          <label className="gl-select-all">
            <input
              type="checkbox"
              onChange={handleSelectAll}
              checked={safeSelectedIds.length === safeImages.length && safeImages.length > 0}
              className="gl-check-accent"
            />
            {t('glSelectAllLabel')}
          </label>
        </div>
      </div>

      {/* Subtle Keyboard Shortcuts Bar */}
      <div className="gl-kbd-bar">
        <span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> Navigate</span>
        <span><kbd>Space</kbd> / <kbd>Enter</kbd> Select</span>
        <span><kbd>Ctrl+A</kbd> All</span>
        <span><kbd>U</kbd> Upload</span>
        <span><kbd>M</kbd> Map</span>
        <span><kbd>Del</kbd> Delete</span>
        <span><kbd>Esc</kbd> Clear</span>
      </div>

      {/* Image Grid */}
      <div className="gl-grid" ref={gridRef}>
        {safeImages.map((img, index) => {
          const isSelected = safeSelectedIds.includes(img.id);
          const isFocused = index === focusedImageIndex;
          const rawUrl = img.fileUrl || img.file_url || '';
          const imageUrl = rawUrl.startsWith('http')
            ? rawUrl
            : `${API_BASE_URL}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;

          const mappedNames = img.menuItemNames || img.menuItems || imageMenuMap[img.id] || [];
          const displayNames = Array.isArray(mappedNames)
            ? mappedNames
                .map((m) =>
                  typeof m === 'object'
                    ? getLocalizedField(m, 'itemName') ||
                      getLocalizedField(m, 'name') ||
                      m.itemName ||
                      m.name ||
                      m.dishName
                    : m
                )
                .filter(Boolean)
            : [];

          return (
            <div
              key={img.id}
              ref={(el) => {
                cardRefs.current[index] = el;
              }}
              tabIndex={0}
              className={`gl-card ${isSelected ? 'is-selected' : ''} ${isFocused ? 'is-kbd-focused' : ''}`}
              onClick={() => {
                setFocusedImageIndex(index);
                toggleSelectImage(img.id);
              }}
              onFocus={() => setFocusedImageIndex(index)}
            >
              <div className="gl-card-img-wrap">
                <img
                  src={imageUrl}
                  alt={img.fileName || img.file_name || t('glGalleryImageAlt')}
                  className="gl-card-img"
                  onError={(e) => {
                    e.target.src = 'https://placehold.co/300x180?text=Image+Not+Found';
                  }}
                />
                <input
                  type="checkbox"
                  className="gl-card-checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelectImage(img.id)}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <div className="gl-card-footer">
                <strong className="gl-card-title">{img.fileName || img.file_name}</strong>
                <small className="gl-card-subtitle">
                  {img.fileType?.split('/')[1]?.toUpperCase() || 'JPEG'} · {img.fileSize || '45 KB'}
                </small>

                {displayNames.length > 0 && (
                  <div className="gl-mapped-wrap">
                    {displayNames.map((name, i) => (
                      <span key={i} className="gl-mapped-badge">🍽️ {name}</span>
                    ))}
                  </div>
                )}

                <span className="gl-card-date">
                  {img.uploadedAt ? new Date(img.uploadedAt).toLocaleDateString() : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Action Bar */}
      {safeSelectedIds.length > 0 && (
        <div className="gl-floating">
          <span className="gl-floating-text">
            {t('glImageSelectedText').replace('{count}', String(safeSelectedIds.length))}
          </span>
          <div className="gl-floating-buttons">
            <button className="gl-clear-btn" onClick={() => setSelectedImageIds([])}>
              ✕ {t('glClearBtn')}
            </button>
            <button className="gl-map-btn" onClick={openMapModal}>
              🔗 {t('glMapToMenuBtn')}
            </button>
            <button className="gl-delete-btn" onClick={handleDeleteSelected}>
              🗑️ {t('tbDeleteBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Full-screen Portaled Modals & App-Level Notifications */}
      {uploadModalPortal}
      {mapModalPortal}
      {confirmModalPortal}
      {toastPortal}
    </div>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap');

.gl,
.gl-overlay,
.gl-toast {
  --ink: #111827;
  --ink-soft: #374151;
  --ink-faint: #6b7280;
  --line: #e5e7eb;
  --surface: #ffffff;
  --canvas: #f3f6f5;
  --green: #05c98a;
  --green-dark: #047857;
  --coral: #ff5a5f;
  --coral-dark: #e8434a;
  font-family: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 15px;
  color: var(--ink);
}

.gl {
  padding: clamp(16px, 3vw, 32px);
  min-height: 100vh;
  box-sizing: border-box;
  background:
    radial-gradient(900px 420px at 100% -10%, rgba(5, 201, 138, 0.1), transparent 60%),
    radial-gradient(700px 380px at -10% 0%, rgba(255, 90, 95, 0.07), transparent 60%),
    var(--canvas);
}

.gl *, .gl *::before, .gl *::after,
.gl-overlay *, .gl-overlay *::before, .gl-overlay *::after {
  box-sizing: border-box;
}

/* Transparent wrapper on desktop so web layout stays 100% untouched */
.gl-modal-body { display: contents; }

/* ---------- Header ---------- */
.gl-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 24px;
  animation: gl-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gl-title-area { display: flex; align-items: center; gap: 14px; }
.gl-title { margin: 0; font-size: clamp(26px, 3.4vw, 34px); font-weight: 800; letter-spacing: -0.03em; color: var(--ink); }
.gl-badge {
  background: var(--green);
  color: #003d2b;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 800;
  box-shadow: 0 4px 12px rgba(5, 201, 138, 0.3);
}

.gl-upload-btn {
  font-family: inherit;
  background: linear-gradient(135deg, #ff6b6f, #f0434a);
  color: #fff;
  border: none;
  padding: 14px 24px;
  border-radius: 14px;
  font-weight: 800;
  font-size: 16px;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(255, 90, 95, 0.32);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.gl-upload-btn:hover { transform: translateY(-3px); filter: brightness(1.06); box-shadow: 0 14px 28px rgba(255, 90, 95, 0.4); }
.gl-upload-btn:active { transform: translateY(0) scale(0.97); }

/* ---------- Toolbar ---------- */
.gl-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  background: var(--surface);
  padding: 16px 22px;
  border: 1px solid var(--line);
  border-radius: 18px;
  margin-bottom: 12px;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04), 0 10px 26px -14px rgba(17, 24, 39, 0.12);
  animation: gl-rise 0.5s 0.08s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gl-search-box {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  max-width: 460px;
  min-width: 240px;
  border: 2px solid #d5dbe3;
  border-radius: 12px;
  padding: 11px 16px;
  background: #f9fafb;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.gl-search-box:hover { border-color: #b8c1cd; }
.gl-search-box:focus-within { border-color: var(--green); background: #fff; box-shadow: 0 0 0 4px rgba(5, 201, 138, 0.18); }
.gl-search-input {
  font-family: inherit;
  border: none;
  outline: none;
  width: 100%;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  background: transparent;
}
.gl-search-input::placeholder { color: #9ca3af; font-weight: 600; }
.gl-search-kbd {
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-faint);
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  padding: 2px 7px;
  box-shadow: 0 1px 0 #d1d5db;
}

.gl-toolbar-right { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; color: var(--ink-faint); font-size: 14px; font-weight: 700; }
.gl-select-all {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-weight: 800;
  color: var(--ink-soft);
  padding: 8px 14px;
  border-radius: 10px;
  transition: background 0.2s ease;
}
.gl-select-all:hover { background: #ecfdf5; }
.gl-check-accent { width: 18px; height: 18px; accent-color: var(--green); cursor: pointer; }

/* ---------- Keyboard shortcuts bar ---------- */
.gl-kbd-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  margin-bottom: 20px;
  padding: 0 4px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-faint);
}
.gl-kbd-bar kbd,
.gl-kbd-hint kbd {
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-soft);
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 5px;
  padding: 1px 6px;
  margin-right: 3px;
  box-shadow: 0 1px 0 #d1d5db;
}
.gl-kbd-hint {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-faint);
  margin-top: 4px;
}

/* ---------- Grid ---------- */
.gl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  gap: 24px;
  padding-bottom: 110px;
}

.gl-card {
  position: relative;
  background: var(--surface);
  border: 2px solid var(--line);
  border-radius: 18px;
  overflow: hidden;
  cursor: pointer;
  outline: none;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04), 0 10px 24px -14px rgba(17, 24, 39, 0.16);
  transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
  animation: gl-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gl-card:nth-child(2) { animation-delay: 0.04s; }
.gl-card:nth-child(3) { animation-delay: 0.08s; }
.gl-card:nth-child(4) { animation-delay: 0.12s; }
.gl-card:nth-child(5) { animation-delay: 0.16s; }
.gl-card:nth-child(6) { animation-delay: 0.2s; }
.gl-card:nth-child(n+7) { animation-delay: 0.24s; }

.gl-card:hover {
  transform: translateY(-6px);
  border-color: #c9d3de;
  box-shadow: 0 2px 4px rgba(17, 24, 39, 0.05), 0 22px 40px -16px rgba(17, 24, 39, 0.26);
}
.gl-card.is-kbd-focused {
  border-color: #111827;
  box-shadow: 0 0 0 4px rgba(17, 24, 39, 0.16), 0 16px 32px -14px rgba(17, 24, 39, 0.24);
  transform: translateY(-4px);
}
.gl-card.is-selected {
  border-color: var(--green);
  box-shadow: 0 0 0 4px rgba(5, 201, 138, 0.22), 0 18px 36px -16px rgba(5, 201, 138, 0.45);
}
.gl-card.is-selected.is-kbd-focused {
  box-shadow: 0 0 0 4px rgba(5, 201, 138, 0.4), 0 0 0 7px rgba(17, 24, 39, 0.18);
}

.gl-card-img-wrap { position: relative; height: 190px; background: #eef1f4; overflow: hidden; }
.gl-card-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.5s ease; }
.gl-card:hover .gl-card-img { transform: scale(1.08); }
.gl-card-img-wrap::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(17, 24, 39, 0.35), transparent 45%);
  opacity: 0;
  transition: opacity 0.25s ease;
  pointer-events: none;
}
.gl-card:hover .gl-card-img-wrap::after,
.gl-card.is-selected .gl-card-img-wrap::after { opacity: 1; }

.gl-card-checkbox {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 2;
  width: 22px;
  height: 22px;
  accent-color: var(--green);
  cursor: pointer;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
  transition: transform 0.2s ease;
}
.gl-card-checkbox:hover { transform: scale(1.15); }

.gl-card-footer { padding: 16px; }
.gl-card-title { display: block; font-size: 15px; font-weight: 800; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gl-card-subtitle { display: block; font-size: 13px; font-weight: 600; color: #8b95a3; margin-top: 4px; }
.gl-card-date { display: block; font-size: 13px; font-weight: 600; color: #8b95a3; margin-top: 4px; }
.gl-card-date:empty { display: none; }

.gl-mapped-wrap { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 6px; }
.gl-mapped-badge {
  background: #ecfdf5;
  color: var(--green-dark);
  border: 1.5px solid #10b981;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 800;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.gl-mapped-badge:hover { background: #10b981; color: #fff; transform: translateY(-1px); }

/* ---------- Floating action bar ---------- */
.gl-floating {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid var(--line);
  box-shadow: 0 18px 44px rgba(17, 24, 39, 0.22);
  padding: 14px 24px;
  border-radius: 18px;
  display: flex;
  align-items: center;
  gap: 28px;
  z-index: 100;
  max-width: calc(100vw - 24px);
  animation: gl-bar-in 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gl-bar-in {
  from { opacity: 0; transform: translate(-50%, 24px); }
  to   { opacity: 1; transform: translate(-50%, 0); }
}
.gl-floating-text { font-weight: 800; color: var(--ink); font-size: 16px; white-space: nowrap; }
.gl-floating-buttons { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }

.gl-clear-btn {
  font-family: inherit;
  background: none;
  border: none;
  color: var(--ink-soft);
  cursor: pointer;
  font-weight: 700;
  font-size: 15px;
  padding: 10px 12px;
  border-radius: 10px;
  transition: background 0.2s ease, color 0.2s ease;
}
.gl-clear-btn:hover { background: #f3f4f6; color: var(--ink); }

.gl-map-btn {
  font-family: inherit;
  background: #fff;
  border: 2px solid #d5dbe3;
  color: var(--ink);
  padding: 10px 16px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}
.gl-map-btn:hover { transform: translateY(-2px); border-color: var(--green); background: #ecfdf5; box-shadow: 0 8px 18px rgba(5, 201, 138, 0.22); }
.gl-map-btn:active { transform: translateY(0) scale(0.97); }

.gl-delete-btn {
  font-family: inherit;
  background: linear-gradient(135deg, #ff6b6f, #f0434a);
  border: none;
  color: #fff;
  padding: 11px 18px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 6px 14px rgba(255, 90, 95, 0.3);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
}
.gl-delete-btn:hover { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 12px 22px rgba(255, 90, 95, 0.4); }
.gl-delete-btn:active { transform: translateY(0) scale(0.97); }

/* ---------- Full-Screen Portaled Modals ---------- */
.gl-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100dvw;
  height: 100dvh;
  background: rgba(17, 24, 39, 0.58);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  display: grid;
  place-items: center;
  padding: 16px;
  z-index: 99999;
  animation: gl-fade 0.22s ease both;
}
.gl-modal {
  background: #fff;
  width: min(600px, 100%);
  max-height: 92dvh;
  overflow-y: auto;
  border-radius: 24px;
  padding: clamp(20px, 3vw, 32px);
  box-shadow: 0 30px 64px rgba(0, 0, 0, 0.32);
  animation: gl-pop 0.3s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gl-modal-wide { width: min(680px, 100%); }
.gl-modal-confirm { width: min(440px, 100%); }
.gl-confirm-msg { margin: 0 0 20px 0; font-size: 14px; font-weight: 600; color: var(--ink-soft); line-height: 1.5; }

.gl-modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 20px; }
.gl-modal-title { margin: 0 0 6px 0; font-size: 22px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
.gl-modal-sub { font-size: 14px; font-weight: 600; color: var(--ink-faint); margin: 0; line-height: 1.45; }

.gl-close-btn {
  font-family: inherit;
  background: #f3f4f6;
  border: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 17px;
  font-weight: 800;
  cursor: pointer;
  color: var(--ink-faint);
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease, transform 0.25s ease;
}
.gl-close-btn:hover { background: #fee2e2; color: #dc2626; transform: rotate(90deg); }

/* Upload dropzone */
.gl-dropzone {
  border: 2.5px dashed #c5cdd8;
  border-radius: 18px;
  background: #f9fafb;
  cursor: pointer;
  margin-bottom: 16px;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
}
.gl-dropzone:hover,
.gl-dropzone.is-dragging {
  border-color: var(--green);
  background: #f0fdf9;
  transform: scale(1.01);
}
.gl-hidden-input { display: none; }
.gl-drop-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  color: var(--ink-soft);
  font-size: 16px;
  padding: 44px 20px;
  text-align: center;
}
.gl-drop-icon {
  font-size: 30px;
  width: 64px;
  height: 64px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #d1fae5;
  color: var(--green-dark);
  animation: gl-float 2.4s ease-in-out infinite;
}
.gl-drop-count { font-size: 14px; color: var(--ink-faint); font-weight: 700; }

.gl-file-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 18px;
}
.gl-file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #f3f4f6;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 5px 10px 5px 12px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-soft);
  max-width: 100%;
}
.gl-file-chip-name {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gl-file-chip-remove {
  border: none;
  background: transparent;
  color: var(--ink-faint);
  cursor: pointer;
  font-weight: 800;
  padding: 0 2px;
}
.gl-file-chip-remove:hover { color: #dc2626; }

@keyframes gl-float {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-6px); }
}

.gl-modal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  border-top: 1px solid var(--line);
  padding-top: 18px;
}
.gl-footer-left { display: flex; flex-direction: column; }
.gl-footer-note { font-size: 14px; color: var(--ink-faint); font-weight: 700; }
.gl-footer-btns { display: flex; gap: 10px; }

.gl-secondary-btn {
  font-family: inherit;
  background: #fff;
  border: 2px solid #d5dbe3;
  padding: 11px 20px;
  border-radius: 12px;
  cursor: pointer;
  font-weight: 800;
  font-size: 15px;
  color: var(--ink-soft);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.gl-secondary-btn:hover { transform: translateY(-2px); border-color: #aab4c1; background: #f9fafb; }
.gl-secondary-btn:active { transform: translateY(0) scale(0.97); }

.gl-primary-btn {
  font-family: inherit;
  background: linear-gradient(135deg, #ff6b6f, #f0434a);
  color: #fff;
  border: none;
  padding: 12px 26px;
  border-radius: 12px;
  cursor: pointer;
  font-weight: 800;
  font-size: 15px;
  box-shadow: 0 6px 16px rgba(255, 90, 95, 0.3);
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease, opacity 0.2s ease;
}
.gl-primary-btn:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.07); box-shadow: 0 12px 24px rgba(255, 90, 95, 0.4); }
.gl-primary-btn:active:not(:disabled) { transform: translateY(0) scale(0.97); }
.gl-primary-btn:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; }

/* Map modal */
.gl-preview {
  display: flex;
  align-items: center;
  gap: 16px;
  border: 1.5px solid var(--line);
  padding: 14px;
  border-radius: 16px;
  margin-bottom: 18px;
  background: #f9fafb;
}
.gl-preview-img { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; box-shadow: 0 4px 12px rgba(17, 24, 39, 0.15); flex-shrink: 0; }
.gl-preview-text { min-width: 0; }
.gl-preview-name { display: block; font-size: 16px; font-weight: 800; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gl-preview-meta { font-size: 14px; font-weight: 600; color: var(--ink-faint); }

.gl-menu-search {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 2px solid var(--coral);
  border-radius: 12px;
  padding: 11px 16px;
  margin-bottom: 18px;
  transition: box-shadow 0.2s ease;
}
.gl-menu-search:focus-within { box-shadow: 0 0 0 4px rgba(255, 90, 95, 0.18); }

.gl-checklist {
  max-height: 280px;
  overflow-y: auto;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  margin-bottom: 20px;
}
.gl-check-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  border-bottom: 1px solid #f1f3f5;
  cursor: pointer;
  background: transparent;
  transition: background 0.18s ease, padding-left 0.18s ease;
}
.gl-check-row:last-child { border-bottom: none; }
.gl-check-row:hover,
.gl-check-row.is-kbd-active {
  background: #f3f4f6;
  padding-left: 24px;
}
.gl-check-row.is-checked {
  background: #fff1f1;
  box-shadow: inset 4px 0 0 var(--coral);
}
.gl-check-row.is-checked.is-kbd-active {
  background: #ffe4e6;
}
.gl-check-box { width: 18px; height: 18px; accent-color: var(--coral); cursor: pointer; flex-shrink: 0; }
.gl-check-name { font-size: 15px; font-weight: 700; color: #1f2937; }

/* ---------- App-Level Toast ---------- */
.gl-toast {
  position: fixed;
  bottom: 24px;
  right: 24px;
  background: #ecfdf5;
  color: #065f46;
  border: 2px solid #6ee7b7;
  padding: 12px 18px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 13px;
  box-shadow: 0 10px 25px rgba(17, 24, 39, 0.15);
  z-index: 100000;
  display: flex;
  align-items: center;
  gap: 10px;
  animation: gl-rise 0.2s ease both;
}
.gl-toast-error {
  background: #fef2f2;
  color: #991b1b;
  border-color: #fca5a5;
}
.gl-toast-close {
  background: none;
  border: none;
  color: inherit;
  font-weight: 900;
  cursor: pointer;
  padding: 0 2px;
  font-size: 13px;
}

/* ---------- Animations ---------- */
@keyframes gl-rise {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes gl-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes gl-pop {
  from { opacity: 0; transform: translateY(18px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes gl-page-in {
  from { transform: translateX(100%); }
  to   { transform: none; }
}

/* ---------- Keyboard focus ---------- */
.gl-upload-btn:focus-visible,
.gl-clear-btn:focus-visible,
.gl-map-btn:focus-visible,
.gl-delete-btn:focus-visible,
.gl-close-btn:focus-visible,
.gl-secondary-btn:focus-visible,
.gl-primary-btn:focus-visible {
  outline: 3px solid rgba(5, 201, 138, 0.55);
  outline-offset: 2px;
}

/* ---------- Responsive (tablet) ---------- */
@media (max-width: 720px) {
  .gl-upload-btn { width: 100%; }
  .gl-search-box { max-width: none; width: 100%; }
  .gl-toolbar-right { width: 100%; justify-content: space-between; }
  .gl-kbd-bar { display: none; }
  .gl-grid { gap: 16px; }
  .gl-card-img-wrap { height: 170px; }
  .gl-floating { flex-direction: column; gap: 10px; width: calc(100vw - 24px); padding: 14px 16px; }
  .gl-floating-buttons { width: 100%; justify-content: space-between; }
  .gl-modal-footer { flex-direction: column; align-items: stretch; }
  .gl-footer-btns { justify-content: flex-end; }
}

/* ---------- Ultra-Compact Mobile View Only (web/desktop untouched) ---------- */
@media (max-width: 640px) {
  .gl { padding: 6px; }

  /* Compact single-row header */
  .gl-header {
    flex-wrap: nowrap;
    gap: 6px;
    margin-bottom: 8px;
  }
  .gl-title-area { gap: 6px; min-width: 0; }
  .gl-title { font-size: 15px; white-space: nowrap; }
  .gl-badge { font-size: 9.5px; padding: 2px 7px; }
  .gl-upload-btn {
    width: auto;
    flex-shrink: 0;
    padding: 7px 10px;
    font-size: 10.5px;
    border-radius: 8px;
    white-space: nowrap;
  }

  /* Compact search & toolbar */
  .gl-toolbar {
    padding: 6px 8px;
    border-radius: 10px;
    gap: 6px;
    margin-bottom: 8px;
  }
  .gl-search-box {
    min-width: 0;
    padding: 5px 8px;
    border-radius: 8px;
    border-width: 1.5px;
    gap: 6px;
  }
  .gl-search-input { font-size: 11px; }
  .gl-search-kbd { display: none; }
  .gl-toolbar-right { font-size: 10px; gap: 8px; }
  .gl-select-all { padding: 2px 4px; gap: 5px; font-size: 10.5px; }
  .gl-check-accent { width: 14px; height: 14px; }

  /* Ultra-compact 2-column image cards */
  .gl-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    padding-bottom: 84px;
  }
  .gl-card {
    border-radius: 9px;
    border-width: 1px;
    box-shadow: 0 1px 4px rgba(17, 24, 39, 0.06);
  }
  .gl-card:hover { transform: none; box-shadow: 0 1px 4px rgba(17, 24, 39, 0.06); }
  .gl-card-img-wrap { height: 92px; }
  .gl-card-checkbox { top: 6px; left: 6px; width: 16px; height: 16px; }
  .gl-card-footer { padding: 6px 7px; }
  .gl-card-title { font-size: 10.5px; }
  .gl-card-subtitle { font-size: 9px; margin-top: 2px; }
  .gl-card-date { font-size: 8.5px; margin-top: 2px; }
  .gl-mapped-wrap { gap: 3px; margin: 4px 0 2px; }
  .gl-mapped-badge { font-size: 8.5px; padding: 1.5px 5px; border-radius: 5px; border-width: 1px; }

  /* Compact floating selection bar */
  .gl-floating {
    bottom: 8px;
    width: calc(100vw - 12px);
    padding: 8px 10px;
    border-radius: 10px;
    gap: 6px;
  }
  .gl-floating-text { font-size: 11px; }
  .gl-floating-buttons { gap: 6px; }
  .gl-clear-btn,
  .gl-map-btn,
  .gl-delete-btn {
    padding: 6px 8px;
    font-size: 10.5px;
    border-radius: 7px;
  }
  .gl-map-btn { border-width: 1.5px; }

  /* Full-page app screens for Upload & Map modals */
  .gl-overlay-page {
    padding: 0;
    background: #ffffff;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    display: flex;
    align-items: stretch;
    justify-content: stretch;
  }
  .gl-overlay-page .gl-modal {
    width: 100vw;
    max-width: none;
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
    box-shadow: none;
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    animation: gl-page-in 0.24s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .gl-overlay-page .gl-modal-header {
    flex-shrink: 0;
    margin-bottom: 0;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
    background: #ffffff;
    align-items: center;
  }
  .gl-overlay-page .gl-modal-title { font-size: 14px; margin-bottom: 2px; }
  .gl-overlay-page .gl-modal-sub { font-size: 10px; }
  .gl-overlay-page .gl-close-btn { width: 30px; height: 30px; font-size: 13px; }
  .gl-overlay-page .gl-modal-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 10px 12px 14px;
  }
  .gl-overlay-page .gl-dropzone { border-radius: 12px; margin-bottom: 10px; }
  .gl-overlay-page .gl-drop-label { padding: 24px 12px; font-size: 12px; gap: 6px; }
  .gl-overlay-page .gl-drop-icon { width: 42px; height: 42px; font-size: 20px; }
  .gl-overlay-page .gl-drop-count { font-size: 10.5px; }
  .gl-overlay-page .gl-file-chip { font-size: 10.5px; padding: 3px 8px; }
  .gl-overlay-page .gl-preview { padding: 8px 10px; border-radius: 10px; gap: 10px; margin-bottom: 10px; }
  .gl-overlay-page .gl-preview-img { width: 42px; height: 42px; border-radius: 8px; }
  .gl-overlay-page .gl-preview-name { font-size: 12px; }
  .gl-overlay-page .gl-preview-meta { font-size: 10.5px; }
  .gl-overlay-page .gl-menu-search { padding: 7px 10px; border-radius: 9px; margin-bottom: 10px; border-width: 1.5px; }
  .gl-overlay-page .gl-checklist { flex: 1 1 auto; max-height: none; border-radius: 10px; margin-bottom: 0; }
  .gl-overlay-page .gl-check-row { padding: 9px 10px; gap: 8px; }
  .gl-overlay-page .gl-check-box { width: 15px; height: 15px; }
  .gl-overlay-page .gl-check-name { font-size: 12px; }
  .gl-overlay-page .gl-modal-footer {
    flex-shrink: 0;
    padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px));
    gap: 6px;
    background: #ffffff;
  }
  .gl-overlay-page .gl-kbd-hint { display: none; }
  .gl-overlay-page .gl-footer-note { font-size: 10.5px; }
  .gl-overlay-page .gl-footer-btns { width: 100%; gap: 6px; }
  .gl-overlay-page .gl-footer-btns button {
    flex: 1;
    padding: 9px 10px;
    font-size: 11.5px;
    border-radius: 8px;
  }

  /* Compact in-app delete confirmation & toast on mobile */
  .gl-modal-confirm { padding: 14px; border-radius: 12px; }
  .gl-modal-confirm .gl-modal-title { font-size: 14px; }
  .gl-modal-confirm .gl-close-btn { width: 28px; height: 28px; font-size: 12px; }
  .gl-confirm-msg { font-size: 11.5px; margin-bottom: 14px; }
  .gl-modal-confirm .gl-modal-footer { padding-top: 10px; }
  .gl-modal-confirm .gl-footer-btns { width: 100%; gap: 6px; }
  .gl-modal-confirm .gl-footer-btns button {
    flex: 1;
    padding: 8px 10px;
    font-size: 11px;
    border-radius: 8px;
  }
  .gl-toast {
    left: 10px;
    right: 10px;
    bottom: 12px;
    font-size: 11px;
    padding: 8px 12px;
    justify-content: space-between;
  }
}

/* ---------- Reduced motion ---------- */
@media (prefers-reduced-motion: reduce) {
  .gl *, .gl *::before, .gl *::after,
  .gl-overlay *, .gl-overlay *::before, .gl-overlay *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
