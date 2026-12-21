import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CheckCircle2,
  Download,
  LayoutGrid,
  Package,
  Plus,
  RotateCcw,
  Search,
  TriangleAlert
} from 'lucide-react';
import productService, { generateProductCode, sortAndSequenceProducts } from '../../services/productService.js';
import { cropService } from '../../services/cropService.js';
import {
  buildCropLinkedProducts,
  cropNamesMatch,
  saveCatalogOverride,
  saveProductCropLink
} from './cropProductRequirements.js';
import { useInventoryContext } from '../../Inventory/InventoryContext.jsx';
import ComboInput from '../../Sales/ComboInput.jsx';
import { useLocalization } from '../../LocalizationContext.jsx';
import './products.css';

// ─── Main Products Master Component ──────────────────────────────────────────
export default function Products({ onNavigate }) {
  const { t } = useLocalization();
  const { refreshInventoryData } = useInventoryContext();
  // State: Data
  const [products, setProducts] = useState([]);
  const [crops, setCrops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // State: Search & Crop Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCrop, setSelectedCrop] = useState('All');

  // State: Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // State: Modals & Row Expansion
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | null
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [viewCropName, setViewCropName] = useState(null);
  const [modalItemSearch, setModalItemSearch] = useState('');
  const [deactivateProduct, setDeactivateProduct] = useState(null);
  const [expandedRows, setExpandedRows] = useState({});

  const toggleRowExpanded = (productId, e) => {
    e.stopPropagation();
    setExpandedRows((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  // State: Form State & Validation
  const initialFormState = {
    code: '',
    primaryCrop: '',
    name: '',
    categoryId: 1,
    unitId: 5,
    standardCost: '',
    reorderLevel: '',
    description: '',
    applicableCrops: [],
    status: 'Active'
  };
  const [formData, setFormData] = useState(initialFormState);
  const [formErrors, setFormErrors] = useState({});
  const [nextCodeLoading, setNextCodeLoading] = useState(false);
  const [nextCodeError, setNextCodeError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State: Feedback Toast
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // ─── Load Data ─────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [catList, unitList, prodList, cropList] = await Promise.all([
        productService.getCategories(),
        productService.getUnits(),
        productService.getProducts(),
        cropService.getCrops().catch(() => [])
      ]);
      const validCrops = Array.isArray(cropList) ? cropList : [];
      const mergedProducts = buildCropLinkedProducts({
        backendProducts: prodList,
        crops: validCrops,
        categories: catList,
        units: unitList
      });
      setCrops(validCrops);
      setCategories(catList);
      setUnits(unitList);
      setProducts(mergedProducts);
    } catch (err) {
      const msg = err?.message || 'Unable to load products from backend.';
      setProducts([]);
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ─── Unique Crop Options from Crops Module ─────────────────────────────────
  const cropOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const c of crops) {
      const name = String(c?.cropName || c?.name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(name);
      }
    }
    return list;
  }, [crops]);

  // ─── Always keep products in ascending code order (PRD-001, PRD-002...) ────
  const orderedProducts = useMemo(() => {
    return [...sortAndSequenceProducts(products)].sort((a, b) =>
      String(a?.code || '').localeCompare(String(b?.code || ''), undefined, { numeric: true })
    );
  }, [products]);

  // ─── Crop-Grouped Rows (Product ID | Crop Name | Products of That Crop) ──
  const cropTableRows = useMemo(() => {
    return cropOptions.map((cropName, idx) => {
      const items = orderedProducts.filter(
        (p) =>
          p.status !== 'Inactive' &&
          (p.applicableCrops || []).some((c) => cropNamesMatch(c, cropName))
      );
      return {
        productId: `PRD-${String(idx + 1).padStart(3, '0')}`,
        cropName,
        items
      };
    });
  }, [cropOptions, orderedProducts]);

  // ─── Filtered Crop Rows ────────────────────────────────────────────────────
  const filteredCropRows = useMemo(() => {
    let result = cropTableRows;

    if (selectedCrop !== 'All') {
      result = result.filter((row) => cropNamesMatch(row.cropName, selectedCrop));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (row) =>
          row.productId.toLowerCase().includes(q) ||
          row.cropName.toLowerCase().includes(q) ||
          row.items.some(
            (p) =>
              p.name?.toLowerCase().includes(q) ||
              p.code?.toLowerCase().includes(q)
          )
      );
    }

    return result;
  }, [cropTableRows, selectedCrop, searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCrop]);

  // ─── Pagination Calculations ───────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil(filteredCropRows.length / pageSize));
  const paginatedCropRows = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredCropRows.slice(startIndex, startIndex + pageSize);
  }, [filteredCropRows, currentPage, pageSize]);

  // ─── Summary Statistics ───────────────────────────────────────────────────
  const stats = useMemo(() => {
    const totalCrops = cropTableRows.length;
    const totalProducts = orderedProducts.filter((p) => p.status !== 'Inactive').length;
    const paddyRow = cropTableRows.find((r) => cropNamesMatch(r.cropName, 'Paddy (Rice)'));
    const paddyCount = paddyRow ? paddyRow.items.length : 0;
    const coveredCrops = cropTableRows.filter((r) => r.items.length > 0).length;
    return { totalCrops, totalProducts, paddyCount, coveredCrops };
  }, [cropTableRows, orderedProducts]);

  const activeViewCropRow = useMemo(() => {
    if (!viewCropName) return null;
    return cropTableRows.find((r) => cropNamesMatch(r.cropName, viewCropName)) || null;
  }, [cropTableRows, viewCropName]);

  // ─── Form Handlers ─────────────────────────────────────────────────────────
  const fetchNextProductCode = async () => {
    setNextCodeLoading(true);
    setNextCodeError('');
    try {
      const apiCode = await productService.generateNextCode(orderedProducts);
      const alreadyUsed = orderedProducts.some(
        (p) => p.code?.trim().toLowerCase() === String(apiCode || '').trim().toLowerCase()
      );
      const nextCode = apiCode && !alreadyUsed ? apiCode : generateProductCode(orderedProducts);
      setFormData((prev) => ({ ...prev, code: nextCode }));
      setFormErrors((prev) => {
        if (!prev.code) return prev;
        const next = { ...prev };
        delete next.code;
        return next;
      });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Unable to generate next product code from backend.';
      setNextCodeError(msg);
      setFormData((prev) => ({ ...prev, code: generateProductCode(orderedProducts) }));
    } finally {
      setNextCodeLoading(false);
    }
  };

  const openAddModal = async (preselectedCrop = null) => {
    const explicitCrop = typeof preselectedCrop === 'string' ? preselectedCrop : '';
    const defaultCrop = explicitCrop || (selectedCrop !== 'All' ? selectedCrop : (cropOptions[0] || ''));
    setFormData({
      code: '',
      primaryCrop: defaultCrop,
      name: '',
      categoryId: categories[0]?.id || 1,
      unitId: units[0]?.id || 5,
      standardCost: '',
      reorderLevel: '',
      description: '',
      applicableCrops: defaultCrop ? [defaultCrop] : [],
      status: 'Active'
    });
    setFormErrors({});
    setSelectedProduct(null);
    setModalMode('add');
    fetchNextProductCode();
  };

  const openEditModal = (product) => {
    setSelectedProduct(product);
    const linked = Array.isArray(product.applicableCrops) ? [...product.applicableCrops] : [];
    const activeCrop =
      selectedCrop !== 'All' && linked.some((c) => cropNamesMatch(c, selectedCrop))
        ? selectedCrop
        : linked[0] || cropOptions[0] || '';
    setFormData({
      code: product.code || '',
      primaryCrop: activeCrop,
      name: product.name || '',
      categoryId: product.categoryId || 1,
      unitId: product.unitId || 5,
      standardCost: product.standardCost != null ? String(product.standardCost) : '',
      reorderLevel: product.reorderLevel != null ? String(product.reorderLevel) : '',
      description: product.description || '',
      applicableCrops: linked,
      status: product.status || 'Active'
    });
    setFormErrors({});
    setModalMode('edit');
  };

  // Items needed options for the currently selected Crop Name in modal
  const modalCropItemSuggestions = useMemo(() => {
    const activeCrop = formData.primaryCrop;
    const pool = activeCrop
      ? orderedProducts.filter((p) =>
          (p.applicableCrops || []).some((c) => cropNamesMatch(c, activeCrop))
        )
      : orderedProducts;
    const seen = new Set();
    const list = [];
    for (const p of pool) {
      if (!p?.name || seen.has(p.name)) continue;
      seen.add(p.name);
      list.push({
        value: p.name,
        label: `${p.name} (${p.categoryName || 'Input'})`
      });
    }
    return list;
  }, [orderedProducts, formData.primaryCrop]);

  const handlePrimaryCropChange = (cropName) => {
    setFormData((prev) => {
      const existing = Array.isArray(prev.applicableCrops) ? prev.applicableCrops : [];
      const hasCrop = !cropName || existing.some((c) => cropNamesMatch(c, cropName));
      return {
        ...prev,
        primaryCrop: cropName,
        applicableCrops: hasCrop ? existing : [cropName, ...existing]
      };
    });
  };

  const handleItemNeededChange = (e) => {
    const nextName = e.target.value;
    const matched = orderedProducts.find(
      (p) => String(p.name || '').trim().toLowerCase() === String(nextName || '').trim().toLowerCase()
    );
    setFormData((prev) => {
      if (!matched || modalMode === 'edit') {
        return { ...prev, name: nextName };
      }
      return {
        ...prev,
        name: nextName,
        categoryId: matched.categoryId || prev.categoryId,
        unitId: matched.unitId || prev.unitId,
        standardCost: prev.standardCost || (matched.standardCost != null ? String(matched.standardCost) : ''),
        reorderLevel: prev.reorderLevel || (matched.reorderLevel != null ? String(matched.reorderLevel) : ''),
        description: prev.description || matched.description || ''
      };
    });
    if (formErrors.name) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next.name;
        return next;
      });
    }
  };

  const toggleFormCrop = (cropName) => {
    setFormData((prev) => {
      const existing = Array.isArray(prev.applicableCrops) ? prev.applicableCrops : [];
      const isSelected = existing.some((c) => cropNamesMatch(c, cropName));
      const nextCrops = isSelected
        ? existing.filter((c) => !cropNamesMatch(c, cropName))
        : [...existing, cropName];
      return { ...prev, applicableCrops: nextCrops };
    });
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear field-level error on change
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateForm = () => {
    const errors = {};

    // Product Code
    const trimmedCode = (formData.code || '').trim();
    if (modalMode === 'add' && nextCodeError) {
      errors.code = nextCodeError;
    } else if (modalMode === 'add' && nextCodeLoading) {
      errors.code = 'Generating product code from backend...';
    } else if (!trimmedCode) {
      errors.code = 'Product code is required.';
    } else {
      // Duplicate code check
      const isDuplicate = products.some((p) => {
        if (modalMode === 'edit' && selectedProduct && String(p.id) === String(selectedProduct.id)) {
          return false;
        }
        return p.code?.trim().toLowerCase() === trimmedCode.toLowerCase();
      });
      if (isDuplicate) {
        errors.code = `Product code "${trimmedCode}" is already used by another product.`;
      }
    }

    // Product Name
    const trimmedName = (formData.name || '').trim();
    if (!trimmedName) {
      errors.name = 'Product name is required.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Product name must be at least 2 characters.';
    }

    // Category & Unit
    if (!formData.categoryId) errors.categoryId = 'Please select a product category.';
    if (!formData.unitId) errors.unitId = 'Please select a unit of measurement.';

    // Numeric validations
    if (formData.standardCost !== '') {
      const cost = Number(formData.standardCost);
      if (isNaN(cost) || cost < 0) {
        errors.standardCost = 'Standard cost must be 0 or a positive number.';
      }
    }

    if (formData.reorderLevel !== '') {
      const level = Number(formData.reorderLevel);
      if (isNaN(level) || level < 0) {
        errors.reorderLevel = 'Reorder level must be 0 or a positive number.';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      if (modalMode === 'edit' && selectedProduct?.isCropCatalogItem) {
        const catObj = categories.find((c) => String(c.id) === String(formData.categoryId));
        const unitObj = units.find((u) => String(u.id) === String(formData.unitId));
        const targetKey = selectedProduct.catalogKey || selectedProduct.code;
        saveCatalogOverride(targetKey, {
          code: formData.code.trim(),
          name: formData.name.trim(),
          categoryId: Number(formData.categoryId) || selectedProduct.categoryId,
          categoryName: catObj?.name || selectedProduct.categoryName,
          unitId: Number(formData.unitId) || selectedProduct.unitId,
          unitName: unitObj?.name || selectedProduct.unitName,
          unitShortCode: unitObj?.shortCode || selectedProduct.unitShortCode,
          standardCost: Number(formData.standardCost) || 0,
          reorderLevel: Number(formData.reorderLevel) || 0,
          description: (formData.description || '').trim(),
          status: formData.status || 'Active'
        });
        saveProductCropLink(targetKey, formData.applicableCrops);
        saveProductCropLink(formData.code.trim(), formData.applicableCrops);
        showToast(`Product "${formData.name.trim()}" updated successfully.`);
        setModalMode(null);
        setSelectedProduct(null);
        await loadData();
      } else {
        if (modalMode === 'add') {
          const created = await productService.createProduct({ ...formData, autoAssignCode: true });
          saveProductCropLink(created.code, formData.applicableCrops);
          if (created.id) saveProductCropLink(`ID:${created.id}`, formData.applicableCrops);
          showToast(`Product "${created.name}" created successfully.`);
        } else if (modalMode === 'edit' && selectedProduct) {
          const updated = await productService.updateProduct(selectedProduct.id, formData);
          saveProductCropLink(updated.code || formData.code, formData.applicableCrops);
          if (selectedProduct.id) saveProductCropLink(`ID:${selectedProduct.id}`, formData.applicableCrops);
          showToast(`Product "${updated.name}" updated successfully.`);
        }
        setModalMode(null);
        setSelectedProduct(null);
        await Promise.all([loadData(), refreshInventoryData()]);
      }
    } catch (err) {
      setFormErrors((prev) => ({
        ...prev,
        submit: err.message || 'An error occurred while saving the product.'
      }));
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── Safe Deactivation / Delete Handler ────────────────────────────────────
  const confirmDeactivation = async () => {
    if (!deactivateProduct) return;
    setIsSubmitting(true);
    try {
      if (deactivateProduct.isCropCatalogItem) {
        const targetKey = deactivateProduct.catalogKey || deactivateProduct.code;
        if (deactivateProduct.status === 'Active') {
          saveCatalogOverride(targetKey, { status: 'Inactive' });
          showToast(`Product "${deactivateProduct.name}" deactivated safely.`);
        } else {
          saveCatalogOverride(targetKey, { deleted: true });
          showToast(`Product "${deactivateProduct.name}" deleted.`);
        }
        setDeactivateProduct(null);
        await loadData();
      } else {
        const res = await productService.deleteProduct(deactivateProduct.id, {
          forceDeactivate: deactivateProduct.status === 'Active'
        });
        showToast(res.message || 'Product updated successfully.');
        setDeactivateProduct(null);
        await Promise.all([loadData(), refreshInventoryData()]);
      }
    } catch (err) {
      showToast(err.message || 'Failed to update product status.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── CSV Export ────────────────────────────────────────────────────────────
  const exportToCSV = () => {
    if (filteredCropRows.length === 0) {
      showToast('No crop products to export in current filter view.', 'error');
      return;
    }
    const headers = ['Product ID', 'Crop Name', 'Products'];
    const rows = filteredCropRows.map((row) => [
      `"${row.productId}"`,
      `"${(row.cropName || '').replace(/"/g, '""')}"`,
      `"${row.items.map((p) => p.name).join('; ').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `agriman_crop_products_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${filteredCropRows.length} crop product lists to CSV.`);
  };

  const hasActiveFilters = searchQuery.trim() !== '' || selectedCrop !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCrop('All');
  };

  return (
    <div className="prd-page">
      {/* ── Page Header ───────────────────────────────────────────────────── */}
      <div className="prd-header">
        <div>
          <div className="prd-eyebrow">
            {t('WORKSPACE')} <span>/</span> {t('MASTERS')} <span>/</span> {t('INVENTORY INPUTS')}
          </div>
          <h1 className="prd-title">
            {t('Products Master')}
            <span
              style={{
                fontSize: '12px',
                fontWeight: '600',
                color: '#15803d',
                background: '#eaf5ec',
                padding: '2px 8px',
                borderRadius: '10px'
              }}
            >
              {cropTableRows.length} {t('Crops')}
            </span>
          </h1>
          <p className="prd-subtitle">
            {t('View each crop from the Crops module with its Product ID and required field products.')}
          </p>
        </div>

        <div className="prd-head-actions">
          <button type="button" className="prd-btn-secondary" onClick={exportToCSV} title={t('Export filtered crop products list as CSV')}>
            <Download size={14} strokeWidth={2} aria-hidden="true" />
            {t('Export CSV')}
          </button>
          <button type="button" className="prd-btn-primary" onClick={() => openAddModal()}>
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            {t('Add Product')}
          </button>
        </div>
      </div>

      {/* ── KPI Summary Cards ─────────────────────────────────────────────── */}
      <div className="prd-stats-grid">
        <div className="prd-stat-card">
          <div className="prd-stat-icon total">
            <LayoutGrid size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="prd-stat-info">
            <div className="prd-stat-label">{t('Total Crops')}</div>
            <div className="prd-stat-val">{stats.totalCrops}</div>
            <div className="prd-stat-hint">{t('From Crops Module')}</div>
          </div>
        </div>

        <div className="prd-stat-card">
          <div className="prd-stat-icon active">
            <Package size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="prd-stat-info">
            <div className="prd-stat-label">{t('Total Products')}</div>
            <div className="prd-stat-val">{stats.totalProducts}</div>
            <div className="prd-stat-hint">{t('Crop Input Requirements')}</div>
          </div>
        </div>

        <div className="prd-stat-card">
          <div className="prd-stat-icon categories">
            <CheckCircle2 size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="prd-stat-info">
            <div className="prd-stat-label">{t('Paddy Products')}</div>
            <div className="prd-stat-val">{stats.paddyCount}</div>
            <div className="prd-stat-hint">{t('Tractor, Seeds & Fertilizers')}</div>
          </div>
        </div>

        <div className="prd-stat-card">
          <div className="prd-stat-icon total">
            <CheckCircle2 size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="prd-stat-info">
            <div className="prd-stat-label">{t('Crops Mapped')}</div>
            <div className="prd-stat-val">{stats.coveredCrops} / {stats.totalCrops}</div>
            <div className="prd-stat-hint">{t('All Crops Covered')}</div>
          </div>
        </div>
      </div>

      {/* ── Main Data Panel & Toolbar ─────────────────────────────────────── */}
      <div className="prd-panel">
        <div className="prd-toolbar">
          {/* Search Box */}
          <div className="prd-search-box">
            <span className="prd-search-icon">
              <Search size={15} strokeWidth={2} aria-hidden="true" />
            </span>
            <input
              type="text"
              className="prd-search-input"
              placeholder={t('Search by product ID, crop name, or product...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button type="button" className="prd-search-clear" onClick={() => setSearchQuery('')} title={t('Clear search')}>
                ✕
              </button>
            )}
          </div>

          {/* Crop Filter Only */}
          <div className="prd-toolbar-filters">
            <div className="prd-select-wrap">
              <select
                className="prd-select-filter"
                value={selectedCrop}
                onChange={(e) => setSelectedCrop(e.target.value)}
                title={t('Filter by crop name')}
              >
                <option value="All">{t('All Crops')} ({cropOptions.length})</option>
                {cropOptions.map((cropName) => (
                  <option key={cropName} value={cropName}>
                    {cropName}
                  </option>
                ))}
              </select>
              <span className="prd-select-arrow">▾</span>
            </div>

            {hasActiveFilters && (
              <button type="button" className="prd-reset-btn" onClick={resetFilters} title={t('Reset search and crop filter')}>
                <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                {t('Reset')}
              </button>
            )}
          </div>
        </div>

        {/* ── Table Area (Product ID | Crop Name | Products) ───────────────── */}
        <div className="prd-table-wrap">
          <table className="prd-table prd-crop-table">
            <thead>
              <tr>
                <th style={{ width: '12%' }}>{t('Product ID')}</th>
                <th style={{ width: '18%' }}>{t('Crop Name')}</th>
                <th style={{ width: '70%' }}>{t('Products')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="3" style={{ textAlign: 'center', padding: '40px' }}>
                    <div style={{ color: '#64748b', fontSize: '13px' }}>{t('Loading crop products...')}</div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan="3">
                    <div className="prd-empty-state">
                      <div className="prd-empty-icon">
                        <TriangleAlert size={24} strokeWidth={2} aria-hidden="true" />
                      </div>
                      <strong>{t('Unable to load crop products')}</strong>
                      <p>{loadError}</p>
                      <button type="button" className="prd-btn-primary" onClick={loadData}>
                        {t('Retry')}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : paginatedCropRows.length === 0 ? (
                <tr>
                  <td colSpan="3">
                    <div className="prd-empty-state">
                      <div className="prd-empty-icon">📦</div>
                      <strong>{t('No crop products found')}</strong>
                      <p>
                        {hasActiveFilters
                          ? t('No crops or products match your current search or filter.')
                          : t('No crops found in the Crops module.')}
                      </p>
                      {hasActiveFilters ? (
                        <button type="button" className="prd-btn-secondary" onClick={resetFilters}>
                          {t('Clear Filters')}
                        </button>
                      ) : (
                        <button type="button" className="prd-btn-primary" onClick={() => openAddModal()}>
                          {t('Add First Product')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCropRows.map((row) => {
                  const q = searchQuery.trim().toLowerCase();
                  const isExpanded = Boolean(expandedRows[row.productId]);
                  const PREVIEW_LIMIT = 6;
                  const orderedItems = q
                    ? [...row.items].sort((a, b) => {
                        const aMatch =
                          a.name?.toLowerCase().includes(q) || a.code?.toLowerCase().includes(q);
                        const bMatch =
                          b.name?.toLowerCase().includes(q) || b.code?.toLowerCase().includes(q);
                        return Number(bMatch) - Number(aMatch);
                      })
                    : row.items;
                  const visibleItems = isExpanded
                    ? orderedItems
                    : orderedItems.slice(0, PREVIEW_LIMIT);
                  const hiddenCount = Math.max(0, orderedItems.length - PREVIEW_LIMIT);

                  return (
                    <tr
                      key={row.productId}
                      className="prd-crop-row-clickable"
                      onClick={() => setViewCropName(row.cropName)}
                      title={t(`Click to manage products for ${row.cropName}`)}
                    >
                      {/* 1. Product ID */}
                      <td>
                        <span className="prd-code-chip">{row.productId}</span>
                      </td>

                      {/* 2. Crop Name */}
                      <td>
                        <span className="prd-crop-name-main">{row.cropName}</span>
                        <span className="prd-crop-count-sub">
                          {row.items.length} {t('Products')} · {t('Click to manage')}
                        </span>
                      </td>

                      {/* 3. Products of That Crop */}
                      <td>
                        <div className="prd-crop-products-list">
                          {row.items.length > 0 ? (
                            <>
                              {visibleItems.map((item) => {
                                const isMatch =
                                  q &&
                                  (item.name?.toLowerCase().includes(q) || item.code?.toLowerCase().includes(q));
                                return (
                                  <span
                                    key={item.id || item.code}
                                    className={`prd-item-pill ${isMatch ? 'match' : ''}`}
                                    title={item.description || item.name}
                                  >
                                    {item.name}
                                  </span>
                                );
                              })}
                              {hiddenCount > 0 && (
                                <button
                                  type="button"
                                  className="prd-item-pill-more"
                                  onClick={(e) => toggleRowExpanded(row.productId, e)}
                                  title={
                                    isExpanded
                                      ? t('Collapse product list')
                                      : t(`Show all ${row.items.length} products`)
                                  }
                                >
                                  {isExpanded ? t('Show less') : `+${hiddenCount} ${t('more')}`}
                                </button>
                              )}
                            </>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                              {t('No products mapped yet — click to add')}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── Table Footer & Pagination ───────────────────────────────────── */}
        {!loading && filteredCropRows.length > 0 && (
          <div className="prd-table-footer">
            <div className="prd-pagination-info">
              {t('Showing')} <strong>{(currentPage - 1) * pageSize + 1}</strong> {t('to')}{' '}
              <strong>{Math.min(currentPage * pageSize, filteredCropRows.length)}</strong> {t('of')}{' '}
              <strong>{filteredCropRows.length}</strong> {t('crops')}
              {hasActiveFilters && ` (${t('filtered from')} ${cropTableRows.length} ${t('total')})`}
            </div>

            <div className="prd-pagination-btns">
              <button
                type="button"
                className="prd-page-btn"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              >
                {t('Previous')}
              </button>
              <span className="prd-page-indicator">
                {t('Page')} {currentPage} {t('of')} {totalPages}
              </span>
              <button
                type="button"
                className="prd-page-btn"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              >
                {t('Next')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Add / Edit Product Modal ───────────────────────────────────────── */}
      {modalMode && (
        <div className="prd-modal-backdrop" onClick={() => !isSubmitting && setModalMode(null)}>
          <div className="prd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="prd-modal-header">
              <h3>{modalMode === 'add' ? t('Add New Agricultural Product') : `${t('Edit Product')} — ${formData.code}`}</h3>
              <button
                type="button"
                className="prd-modal-close"
                onClick={() => !isSubmitting && setModalMode(null)}
                aria-label={t('Close')}
              >
                ✕
              </button>
            </div>

            <form className="prd-form" onSubmit={handleSubmit}>
              <div className="prd-modal-body">
                {/* Global error banner */}
                {formErrors.submit && (
                  <div
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: '500'
                    }}
                  >
                    ⚠️ {formErrors.submit}
                  </div>
                )}

                <div className="prd-form-grid">
                  {/* 1. First Box: Product ID */}
                  <div className="prd-field">
                    <label className="prd-label">
                      {t('Product ID')} <span className="prd-req">*</span>
                    </label>
                    <input
                      type="text"
                      className={`prd-input ${formErrors.code || nextCodeError ? 'prd-input-invalid' : ''}`}
                      placeholder={
                        modalMode === 'add'
                          ? (nextCodeLoading ? t('Generating...') : t('Backend error'))
                          : 'e.g. PRD-001'
                      }
                      value={modalMode === 'add' && nextCodeLoading ? t('Generating...') : formData.code}
                      readOnly={modalMode === 'add'}
                      onChange={modalMode === 'add' ? undefined : (e) => handleInputChange('code', e.target.value)}
                    />
                    {nextCodeError && modalMode === 'add' ? (
                      <div className="prd-field-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span>⚠️ {nextCodeError}</span>
                        <button
                          type="button"
                          onClick={fetchNextProductCode}
                          disabled={nextCodeLoading}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'inherit',
                            fontWeight: 700,
                            textDecoration: 'underline',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          {t('Retry')}
                        </button>
                      </div>
                    ) : formErrors.code ? (
                      <span className="prd-field-error">⚠️ {formErrors.code}</span>
                    ) : (
                      <span className="prd-field-hint">
                        {modalMode === 'add'
                          ? t('Auto-generated sequentially by backend.')
                          : t('Unique product ID for this input.')}
                      </span>
                    )}
                  </div>

                  {/* 2. Second Box: Crop Name */}
                  <div className="prd-field">
                    <label className="prd-label">
                      {t('Crop Name')} <span className="prd-req">*</span>
                    </label>
                    <div className="prd-select-wrap" style={{ width: '100%' }}>
                      <select
                        className="prd-select-filter"
                        style={{ width: '100%' }}
                        value={formData.primaryCrop || ''}
                        onChange={(e) => handlePrimaryCropChange(e.target.value)}
                      >
                        <option value="">{t('All Crops / General')}</option>
                        {cropOptions.map((cropName) => (
                          <option key={cropName} value={cropName}>
                            {cropName}
                          </option>
                        ))}
                      </select>
                      <span className="prd-select-arrow">▾</span>
                    </div>
                    <span className="prd-field-hint">{t('Select the crop (e.g. Paddy) to show items needed for it.')}</span>
                  </div>

                  {/* 3. Third Box: Items Needed for Selected Crop */}
                  <div className="prd-field full">
                    <label className="prd-label">
                      {formData.primaryCrop
                        ? `${t('Items Needed')} (${formData.primaryCrop})`
                        : t('Items Needed (Product Name)')}{' '}
                      <span className="prd-req">*</span>
                    </label>
                    <ComboInput
                      name="name"
                      value={formData.name}
                      onChange={handleItemNeededChange}
                      options={modalCropItemSuggestions}
                      placeholder={
                        formData.primaryCrop
                          ? t(`Select or enter item needed for ${formData.primaryCrop} (tractor, seeds, fertilizers...)`)
                          : t('e.g. Paddy Seeds (BPT 5204) or Urea 46% Nitrogen')
                      }
                      className={formErrors.name ? 'prd-input-invalid' : ''}
                    />
                    {formErrors.name ? (
                      <span className="prd-field-error">⚠️ {formErrors.name}</span>
                    ) : (
                      <span className="prd-field-hint">
                        {formData.primaryCrop
                          ? t(`Type or pick from required items for ${formData.primaryCrop} (tractor spares, seeds, fertilizers, sprays).`)
                          : t('Enter or select product name.')}
                      </span>
                    )}
                  </div>

                  {/* Category */}
                  <div className="prd-field">
                    <label className="prd-label">
                      {t('Category')} <span className="prd-req">*</span>
                    </label>
                    <div className="prd-select-wrap" style={{ width: '100%' }}>
                      <select
                        className={`prd-select-filter ${formErrors.categoryId ? 'prd-input-invalid' : ''}`}
                        style={{ width: '100%' }}
                        value={formData.categoryId}
                        onChange={(e) => handleInputChange('categoryId', e.target.value)}
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                      <span className="prd-select-arrow">▾</span>
                    </div>
                    {formErrors.categoryId && <span className="prd-field-error">⚠️ {formErrors.categoryId}</span>}
                  </div>

                  {/* Unit of Measurement */}
                  <div className="prd-field">
                    <label className="prd-label">
                      {t('Unit of Measurement')} <span className="prd-req">*</span>
                    </label>
                    <div className="prd-select-wrap" style={{ width: '100%' }}>
                      <select
                        className={`prd-select-filter ${formErrors.unitId ? 'prd-input-invalid' : ''}`}
                        style={{ width: '100%' }}
                        value={formData.unitId}
                        onChange={(e) => handleInputChange('unitId', e.target.value)}
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.shortCode})
                          </option>
                        ))}
                      </select>
                      <span className="prd-select-arrow">▾</span>
                    </div>
                    {formErrors.unitId && <span className="prd-field-error">⚠️ {formErrors.unitId}</span>}
                  </div>

                  {/* Standard Cost */}
                  <div className="prd-field">
                    <label className="prd-label">{t('Standard Cost (₹)')}</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className={`prd-input ${formErrors.standardCost ? 'prd-input-invalid' : ''}`}
                      placeholder="0.00"
                      value={formData.standardCost}
                      onChange={(e) => handleInputChange('standardCost', e.target.value)}
                    />
                    {formErrors.standardCost ? (
                      <span className="prd-field-error">⚠️ {formErrors.standardCost}</span>
                    ) : (
                      <span className="prd-field-hint">{t('Default procurement or reference cost per unit.')}</span>
                    )}
                  </div>

                  {/* Reorder Level */}
                  <div className="prd-field">
                    <label className="prd-label">{t('Reorder Level')}</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      className={`prd-input ${formErrors.reorderLevel ? 'prd-input-invalid' : ''}`}
                      placeholder="e.g. 15"
                      value={formData.reorderLevel}
                      onChange={(e) => handleInputChange('reorderLevel', e.target.value)}
                    />
                    {formErrors.reorderLevel ? (
                      <span className="prd-field-error">⚠️ {formErrors.reorderLevel}</span>
                    ) : (
                      <span className="prd-field-hint">{t('Minimum threshold quantity for reordering warnings.')}</span>
                    )}
                  </div>

                  {/* Operational Status */}
                  <div className="prd-field full">
                    <label className="prd-label">
                      {t('Operational Status')} <span className="prd-req">*</span>
                    </label>
                    <div className="prd-select-wrap" style={{ width: '100%' }}>
                      <select
                        className="prd-select-filter"
                        style={{ width: '100%' }}
                        value={formData.status}
                        onChange={(e) => handleInputChange('status', e.target.value)}
                      >
                        <option value="Active">{t('Active (Available for farm use)')}</option>
                        <option value="Inactive">{t('Inactive (Deactivated)')}</option>
                      </select>
                      <span className="prd-select-arrow">▾</span>
                    </div>
                  </div>

                  {/* Additional Applicable Crops */}
                  <div className="prd-field full">
                    <label className="prd-label">{t('Also Required For Other Crop(s)')}</label>
                    <div className="prd-crop-selector-wrap">
                      {cropOptions.map((cropName) => {
                        const isSelected = (formData.applicableCrops || []).some((c) =>
                          cropNamesMatch(c, cropName)
                        );
                        return (
                          <button
                            key={cropName}
                            type="button"
                            className={`prd-crop-chip-btn ${isSelected ? 'selected' : ''}`}
                            onClick={() => toggleFormCrop(cropName)}
                          >
                            {isSelected ? '✓ ' : '+ '}
                            {cropName}
                          </button>
                        );
                      })}
                    </div>
                    <span className="prd-field-hint">
                      {t('Select which crops from the Crops module require this input or implement.')}
                    </span>
                  </div>

                  {/* Description */}
                  <div className="prd-field full">
                    <label className="prd-label">{t('Description')}</label>
                    <textarea
                      className="prd-input"
                      rows={2}
                      placeholder={t('Optional specifications, grade, or usage notes...')}
                      value={formData.description || ''}
                      onChange={(e) => handleInputChange('description', e.target.value)}
                    />
                  </div>

                </div>
              </div>

              <div className="prd-modal-footer">
                <button
                  type="button"
                  className="prd-btn-secondary"
                  disabled={isSubmitting}
                  onClick={() => setModalMode(null)}
                >
                  {t('Cancel')}
                </button>
                <button type="submit" className="prd-btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? t('Saving...') : modalMode === 'add' ? t('Create Product') : t('Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Crop Products Detail Modal ─────────────────────────────────────── */}
      {activeViewCropRow && (
        <div
          className="prd-modal-backdrop"
          onClick={() => {
            setViewCropName(null);
            setModalItemSearch('');
          }}
        >
          <div className="prd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="prd-modal-header">
              <div>
                <span className="prd-code-chip" style={{ marginRight: '8px' }}>
                  {activeViewCropRow.productId}
                </span>
                <span style={{ fontSize: '16px', fontWeight: '700', color: '#1e3325' }}>
                  {activeViewCropRow.cropName} — {t('Products')} ({activeViewCropRow.items.length})
                </span>
              </div>
              <button
                type="button"
                className="prd-modal-close"
                onClick={() => {
                  setViewCropName(null);
                  setModalItemSearch('');
                }}
              >
                ✕
              </button>
            </div>

            <div className="prd-modal-body">
              {activeViewCropRow.items.length > 6 && (
                <div className="prd-search-box" style={{ marginBottom: '12px', maxWidth: '100%' }}>
                  <span className="prd-search-icon">
                    <Search size={14} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <input
                    type="text"
                    className="prd-search-input"
                    placeholder={t(`Filter ${activeViewCropRow.cropName} products...`)}
                    value={modalItemSearch}
                    onChange={(e) => setModalItemSearch(e.target.value)}
                  />
                  {modalItemSearch && (
                    <button
                      type="button"
                      className="prd-search-clear"
                      onClick={() => setModalItemSearch('')}
                      title={t('Clear search')}
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}

              <div className="prd-crop-modal-list">
                {(() => {
                  const mq = modalItemSearch.trim().toLowerCase();
                  const modalItems = mq
                    ? activeViewCropRow.items.filter(
                        (item) =>
                          item.name?.toLowerCase().includes(mq) ||
                          item.code?.toLowerCase().includes(mq) ||
                          item.categoryName?.toLowerCase().includes(mq)
                      )
                    : activeViewCropRow.items;

                  if (modalItems.length === 0) {
                    return (
                      <p style={{ color: '#64748b', fontSize: '13px', margin: '8px 0' }}>
                        {mq
                          ? t('No matching products found for this crop.')
                          : t('No products added for this crop yet.')}
                      </p>
                    );
                  }

                  return modalItems.map((item) => (
                    <div key={item.id || item.code} className="prd-crop-modal-row">
                      <div>
                        <div className="prd-crop-modal-row-title">{item.name}</div>
                        <div className="prd-crop-modal-row-meta">
                          {item.code ? <span>{item.code}</span> : null}
                          {item.categoryName ? <span>· {item.categoryName}</span> : null}
                          {item.unitShortCode ? <span>· {item.unitShortCode}</span> : null}
                        </div>
                      </div>
                      <div className="prd-crop-modal-row-actions">
                        <button
                          type="button"
                          className="prd-mini-btn"
                          onClick={() => openEditModal(item)}
                        >
                          {t('Edit')}
                        </button>
                        <button
                          type="button"
                          className="prd-mini-btn danger"
                          onClick={() => setDeactivateProduct(item)}
                        >
                          {t('Delete')}
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>

            <div className="prd-modal-footer">
              <button
                type="button"
                className="prd-btn-secondary"
                onClick={() => {
                  setViewCropName(null);
                  setModalItemSearch('');
                }}
              >
                {t('Close')}
              </button>
              <button
                type="button"
                className="prd-btn-primary"
                onClick={() => {
                  const cName = activeViewCropRow.cropName;
                  setViewCropName(null);
                  setModalItemSearch('');
                  openAddModal(cName);
                }}
              >
                <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
                {t('Add Product')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Safe Deactivation / Delete Confirmation Modal ─────────────────── */}
      {deactivateProduct && (
        <div className="prd-modal-backdrop" onClick={() => !isSubmitting && setDeactivateProduct(null)}>
          <div className="prd-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="prd-modal-header">
              <h3 style={{ color: deactivateProduct.status === 'Active' ? '#b45309' : '#dc2626' }}>
                {deactivateProduct.status === 'Active' ? t('Safe Deactivate Product') : t('Delete Product Record')}
              </h3>
              <button
                type="button"
                className="prd-modal-close"
                disabled={isSubmitting}
                onClick={() => setDeactivateProduct(null)}
              >
                ✕
              </button>
            </div>

            <div className="prd-modal-body">
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: deactivateProduct.status === 'Active' ? '#fef3c7' : '#fee2e2',
                    color: deactivateProduct.status === 'Active' ? '#b45309' : '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  ⚠️
                </div>
                <div>
                  <p style={{ margin: '0 0 10px', fontSize: '13.5px', color: '#1e293b', fontWeight: '500' }}>
                    {deactivateProduct.status === 'Active' ? (
                      <>
                        {t('Are you sure you want to deactivate')} <strong>{deactivateProduct.name}</strong> (
                        <code>{deactivateProduct.code}</code>)?
                      </>
                    ) : (
                      <>
                        {t('Permanently remove inactive product record')} <strong>{deactivateProduct.name}</strong> (
                        <code>{deactivateProduct.code}</code>)?
                      </>
                    )}
                  </p>
                  <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: '1.45' }}>
                    {deactivateProduct.status === 'Active'
                      ? t('Safe deactivation preserves all historical expense vouchers, crop activity logs, and receipts while preventing this product from appearing in new transaction selections.')
                      : t('This product has already been deactivated and will be permanently removed from your catalog list.')}
                  </p>
                </div>
              </div>
            </div>

            <div className="prd-modal-footer">
              <button
                type="button"
                className="prd-btn-secondary"
                disabled={isSubmitting}
                onClick={() => setDeactivateProduct(null)}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className={deactivateProduct.status === 'Active' ? 'prd-btn-primary' : 'prd-btn-danger'}
                style={deactivateProduct.status === 'Active' ? { background: '#d97706' } : {}}
                disabled={isSubmitting}
                onClick={confirmDeactivation}
              >
                {isSubmitting
                  ? t('Processing...')
                  : deactivateProduct.status === 'Active'
                  ? t('Deactivate Product')
                  : t('Delete Record')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast Notification Banner ─────────────────────────────────────── */}
      {toast && (
        <div className={`prd-toast ${toast.type === 'error' ? 'error' : ''}`}>
          <span>{toast.type === 'error' ? '⚠️' : '✓'}</span>
          <span>{toast.message}</span>
          <button type="button" className="prd-toast-close" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
