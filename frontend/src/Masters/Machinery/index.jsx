import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Tractor,
  CircleCheck,
  Wrench,
  IndianRupee,
  Receipt,
  Fuel,
  Settings,
  X,
  ChevronDown,
  Search,
  Calendar,
  CalendarDays,
  AlertTriangle,
  Plus,
  Download,
  Eye,
  Pencil,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Layers,
  CheckCircle2,
  HelpCircle,
  SprayCan,
  Cog,
  BatteryCharging,
  Wheat,
  EllipsisVertical
} from 'lucide-react';
import {
  machineryService,
  normalizeMachine,
  normalizeRental,
  normalizeExpense,
  SEED_MACHINERY,
  SEED_RENTALS,
  SEED_EXPENSES,
  SEED_LOOKUPS,
  compareMachineCodes,
  SAMPLE_PHOTOS,
  USAGE_BASES,
  EXPENSE_TYPES,
  MACHINE_STATUSES,
  isDroneType,
  getDefaultPhotoForType
} from '../../services/machineryService.js';
import { farmerService } from '../../services/farmerService.js';
import { supplierService } from '../../services/supplierService.js';
import api from '../../services/api.js';
import TableActionMenu from '../../TableActionMenu.jsx';
import { useLocalization } from '../../LocalizationContext.jsx';
import {
  formatDateDDMMYYYY,
  compareCalendarDates
} from '../../utils/cropSeasonTimeline.js';
import './machinery.css';

// ─── Formatters ─────────────────────────────────────────────────────────────
const formatINR = (val) => {
  const num = Number(val) || 0;
  return '₹\u00A0' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const formatDate = (dateStr) => formatDateDDMMYYYY(dateStr);

const formatDateTime = (dateTimeStr) => {
  if (!dateTimeStr) return '—';
  const datePart = formatDateDDMMYYYY(dateTimeStr);
  try {
    const d = new Date(dateTimeStr);
    if (isNaN(d.getTime())) return datePart !== '—' ? datePart : String(dateTimeStr);
    const timePart = d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
    return datePart !== '—' ? `${datePart}, ${timePart}` : String(dateTimeStr);
  } catch {
    return datePart !== '—' ? datePart : String(dateTimeStr);
  }
};

// ─── Machinery & Fuel Lucide Icon Mappings ──────────────────────────────────
const getMachineryIcon = (type = '') => {
  const t = String(type).toLowerCase();
  if (t.includes('drone')) return BatteryCharging;
  if (t.includes('rotavator') || t.includes('implement')) return Cog;
  if (t.includes('sprayer')) return SprayCan;
  if (t.includes('weeder')) return Cog;
  if (t.includes('harvester')) return Wheat;
  if (t.includes('tiller') || t.includes('tractor')) return Tractor;
  return Wrench;
};

const getFuelIcon = (fuelType = '') => {
  const f = String(fuelType).toLowerCase();
  if (f.includes('electric') || f.includes('battery')) return BatteryCharging;
  if (f.includes('pto')) return Settings;
  return Fuel;
};

const getNowISO = () => new Date().toISOString().slice(0, 16);
const getFutureISO = (hours = 8) => new Date(Date.now() + hours * 3600000).toISOString().slice(0, 16);

// ─── Empty Forms Initial State ──────────────────────────────────────────────
const EMPTY_MACHINE_FORM = {
  machineCode: '',
  machineName: '',
  machineType: 'Tractor',
  registrationNo: '',
  purchaseDate: new Date().toISOString().split('T')[0],
  purchaseCost: '',
  currentValue: '',
  fuelType: 'Diesel',
  status: 'Available',
  photos: [],
  modelNumber: '',
  manufacturer: '',
  serialNumber: '',
  tankCapacityLitres: '',
  batteryCapacity: '',
  numberOfBatteries: '',
  warrantyExpiryDate: '',
  equipmentPhoto: '',
  notes: ''
};

const EMPTY_RENTAL_FORM = {
  rentalCode: '',
  farmerId: '',
  farmerName: '',
  farmerContact: '',
  landArea: '',
  landUnit: 'Acres',
  machineryId: '',
  startDateTime: getNowISO(),
  endDateTime: getFutureISO(8),
  usageBasis: 'Hourly',
  hourlyDuration: 8,
  rate: 850,
  totalCharge: 6800,
  purpose: 'Field Ploughing & Land Preparation',
  photos: [],
  notes: '',
  status: 'Active',
  paymentStatus: 'Pending',
  bankAccountId: '',
  cashAccountId: ''
};

const EMPTY_EXPENSE_FORM = {
  machineryId: '',
  expenseType: 'Fuel',
  date: new Date().toISOString().split('T')[0],
  amount: '',
  quantity: '',
  unit: 'Litres',
  supplier: '',
  description: '',
  receiptPhoto: '',
  additionalPhotos: [],
  operator: '',
  paymentMode: 'Cash',
  paymentStatus: 'Paid',
  bankAccountId: '',
  cashAccountId: '',
  notes: ''
};

export default function Machinery({ initialTab = 'hub', onNavigate: _onNavigate }) {
  const { t } = useLocalization();
  // Navigation screen: 'hub' (First screen with 3 options) | 'rentals' | 'expenses' | 'details'
  const [currentScreen, setCurrentScreen] = useState(initialTab);

  // Lookups & Data State
  const [machineTypes, setMachineTypes] = useState(SEED_LOOKUPS.machineTypes);
  const [newCustomType, setNewCustomType] = useState('');
  const [showAddTypeInput, setShowAddTypeInput] = useState(false);

  // Machinery fleet state
  const [machineryList, setMachineryList] = useState([]);
  const [loadingMachinery, setLoadingMachinery] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [machineryPage, setMachineryPage] = useState(1);
  const machineryPageSize = 4;
  const [sortColumn, setSortColumn] = useState('code');
  const [sortDirection, setSortDirection] = useState('asc');

  // Rentals state
  const [rentalsList, setRentalsList] = useState([]);
  const [loadingRentals, setLoadingRentals] = useState(true);
  const [rentalSearchQuery, setRentalSearchQuery] = useState('');
  const [rentalStatusFilter, setRentalStatusFilter] = useState('All');
  const [rentalMachineFilter, setRentalMachineFilter] = useState('All');
  const [rentalPage, setRentalPage] = useState(1);
  const rentalPageSize = 4;

  // Expenses state
  const [expensesList, setExpensesList] = useState([]);
  const [loadingExpenses, setLoadingExpenses] = useState(true);
  const [expenseSearchQuery, setExpenseSearchQuery] = useState('');
  const [expenseTypeFilter, setExpenseTypeFilter] = useState('All');
  const [expenseMachineFilter, setExpenseMachineFilter] = useState('All');
  const [expensePage, setExpensePage] = useState(1);
  const expensePageSize = 4;

  // Registered Farmers & Suppliers for quick picking
  const [registeredFarmers, setRegisteredFarmers] = useState([]);
  const [registeredSuppliers, setRegisteredSuppliers] = useState([]);

  // Modals state
  const [isMachineFormOpen, setIsMachineFormOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [machineFormData, setMachineFormData] = useState(EMPTY_MACHINE_FORM);
  const [machineFormErrors, setMachineFormErrors] = useState({});
  const [viewingMachine, setViewingMachine] = useState(null);

  const [isRentalModalOpen, setIsRentalModalOpen] = useState(false);
  const [editingRental, setEditingRental] = useState(null);
  const [rentalFormData, setRentalFormData] = useState(EMPTY_RENTAL_FORM);
  const [rentalFormErrors, setRentalFormErrors] = useState({});
  const [rentalConflictObj, setRentalConflictObj] = useState(null); // { available: false, conflictingRental, message }
  const [viewingRental, setViewingRental] = useState(null);

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseFormData, setExpenseFormData] = useState(EMPTY_EXPENSE_FORM);
  const [expenseFormErrors, setExpenseFormErrors] = useState({});
  const [viewingExpense, setViewingExpense] = useState(null);

  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'machine' | 'rental' | 'expense', item }
  const [summaryData, setSummaryData] = useState(null);
  const [roiList, setRoiList] = useState([]);
  const [loadingRoi, setLoadingRoi] = useState(false);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [cashAccounts, setCashAccounts] = useState([]);
  const [saving, setSaving] = useState(false);

  // Full-screen Image Lightbox
  const [lightboxImage, setLightboxImage] = useState(null);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // ─── Data Fetching ────────────────────────────────────────────────────────
  const fetchMachinery = useCallback(async () => {
    setLoadingMachinery(true);
    try {
      const data = await machineryService.getMachinery();
      const sorted = (Array.isArray(data) ? data : []).slice().sort((a, b) => compareMachineCodes(a, b, 'asc'));
      setMachineryList(sorted);
    } catch {
      setMachineryList(SEED_MACHINERY.map(normalizeMachine));
    } finally {
      setLoadingMachinery(false);
    }
  }, []);

  const fetchRentals = useCallback(async () => {
    setLoadingRentals(true);
    try {
      const data = await machineryService.getRentals();
      setRentalsList(Array.isArray(data) ? data : []);
    } catch {
      setRentalsList(SEED_RENTALS.map(normalizeRental));
    } finally {
      setLoadingRentals(false);
    }
  }, []);

  const fetchExpenses = useCallback(async () => {
    setLoadingExpenses(true);
    try {
      const res = await machineryService.getAllExpenses();
      setExpensesList(Array.isArray(res.items) ? res.items : []);
    } catch {
      setExpensesList(SEED_EXPENSES.map(normalizeExpense));
    } finally {
      setLoadingExpenses(false);
    }
  }, []);

  const fetchSummaryAndRoi = useCallback(async () => {
    setLoadingRoi(true);
    try {
      const [summary, roi] = await Promise.all([
        machineryService.getMachinerySummary().catch(() => null),
        machineryService.getFleetRoi().catch(() => [])
      ]);
      if (summary) setSummaryData(summary);
      setRoiList(Array.isArray(roi) ? roi : []);
    } finally {
      setLoadingRoi(false);
    }
  }, []);

  const fetchAccounts = useCallback(async () => {
    try {
      const [bRes, cRes] = await Promise.all([
        api.get('/api/BankAccounts').then(r => Array.isArray(r.data) ? r.data : (r.data?.items || r.data?.data || [])).catch(() => []),
        api.get('/api/CashAccounts').then(r => Array.isArray(r.data) ? r.data : (r.data?.items || r.data?.data || [])).catch(() => [])
      ]);
      setBankAccounts(Array.isArray(bRes) ? bRes : []);
      setCashAccounts(Array.isArray(cRes) ? cRes : []);
    } catch {
      // ignore
    }
  }, []);

  const fetchLookups = useCallback(async () => {
    try {
      const types = machineryService.getMachineTypes();
      setMachineTypes(types);
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const fetchFarmersAndSuppliers = useCallback(async () => {
    try {
      const fList = await farmerService.getFarmers();
      if (Array.isArray(fList)) setRegisteredFarmers(fList);
    } catch {
      // ignore
    }
    try {
      const sList = await supplierService.getSuppliers();
      if (Array.isArray(sList)) setRegisteredSuppliers(sList);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchMachinery();
    fetchRentals();
    fetchExpenses();
    fetchLookups();
    fetchFarmersAndSuppliers();
    fetchSummaryAndRoi();
    fetchAccounts();
  }, [fetchMachinery, fetchRentals, fetchExpenses, fetchLookups, fetchFarmersAndSuppliers, fetchSummaryAndRoi, fetchAccounts]);

  // ─── Navigation Switch ────────────────────────────────────────────────────
  const navigateTo = (screenKey) => {
    setCurrentScreen(screenKey);
  };

  // ─── Machine Sort Handler ─────────────────────────────────────────────────
  const handleSort = (col) => {
    if (sortColumn === col) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
    setMachineryPage(1);
  };

  // ─── Machinery Directory Filtering ────────────────────────────────────────
  const filteredMachinery = useMemo(() => {
    const list = machineryList.filter((m) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (m.machineName || '').toLowerCase().includes(q);
        const regMatch = (m.registrationNo || '').toLowerCase().includes(q);
        const codeMatch = (m.machineCode || '').toLowerCase().includes(q);
        const typeMatch = (m.machineType || '').toLowerCase().includes(q);
        const modelMatch = (m.modelNumber || '').toLowerCase().includes(q);
        const manufacturerMatch = (m.manufacturer || '').toLowerCase().includes(q);
        const serialMatch = (m.serialNumber || '').toLowerCase().includes(q);
        if (!nameMatch && !regMatch && !codeMatch && !typeMatch && !modelMatch && !manufacturerMatch && !serialMatch) return false;
      }
      if (typeFilter !== 'All' && m.machineType !== typeFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      return true;
    });

    return list.slice().sort((a, b) => {
      if (sortColumn === 'code') return compareMachineCodes(a, b, sortDirection);
      if (sortColumn === 'name') {
        const diff = (a.machineName || '').localeCompare(b.machineName || '');
        return sortDirection === 'desc' ? -diff : diff;
      }
      if (sortColumn === 'cost') {
        const diff = (a.purchaseCost || 0) - (b.purchaseCost || 0);
        return sortDirection === 'desc' ? -diff : diff;
      }
      return compareMachineCodes(a, b, 'asc');
    });
  }, [machineryList, searchQuery, typeFilter, statusFilter, sortColumn, sortDirection]);

  const totalMachineryPages = Math.max(1, Math.ceil(filteredMachinery.length / machineryPageSize));
  const currentMachineryItems = useMemo(() => {
    const start = (machineryPage - 1) * machineryPageSize;
    return filteredMachinery.slice(start, start + machineryPageSize);
  }, [filteredMachinery, machineryPage, machineryPageSize]);

  // ─── Rentals Filtering ────────────────────────────────────────────────────
  const filteredRentals = useMemo(() => {
    return rentalsList.filter((r) => {
      if (rentalSearchQuery.trim()) {
        const q = rentalSearchQuery.toLowerCase().trim();
        const farmerMatch = (r.farmerName || '').toLowerCase().includes(q);
        const phoneMatch = (r.farmerContact || '').toLowerCase().includes(q);
        const machineMatch = (r.machineName || '').toLowerCase().includes(q);
        const codeMatch = (r.rentalCode || '').toLowerCase().includes(q);
        const purposeMatch = (r.purpose || '').toLowerCase().includes(q);
        if (!farmerMatch && !phoneMatch && !machineMatch && !codeMatch && !purposeMatch) return false;
      }
      if (rentalStatusFilter !== 'All' && r.status !== rentalStatusFilter) return false;
      if (rentalMachineFilter !== 'All' && String(r.machineryId) !== String(rentalMachineFilter)) return false;
      return true;
    });
  }, [rentalsList, rentalSearchQuery, rentalStatusFilter, rentalMachineFilter]);

  const totalRentalPages = Math.max(1, Math.ceil(filteredRentals.length / rentalPageSize));
  const currentRentalItems = useMemo(() => {
    const start = (rentalPage - 1) * rentalPageSize;
    return filteredRentals.slice(start, start + rentalPageSize);
  }, [filteredRentals, rentalPage, rentalPageSize]);

  // ─── Expenses Filtering ───────────────────────────────────────────────────
  const filteredExpenses = useMemo(() => {
    return expensesList.filter((e) => {
      if (expenseSearchQuery.trim()) {
        const q = expenseSearchQuery.toLowerCase().trim();
        const machineMatch = (e.machineName || '').toLowerCase().includes(q);
        const typeMatch = (e.expenseType || '').toLowerCase().includes(q);
        const supplierMatch = (e.supplier || '').toLowerCase().includes(q);
        const descMatch = (e.description || '').toLowerCase().includes(q);
        const codeMatch = (e.expenseCode || '').toLowerCase().includes(q);
        if (!machineMatch && !typeMatch && !supplierMatch && !descMatch && !codeMatch) return false;
      }
      if (expenseTypeFilter !== 'All' && e.expenseType !== expenseTypeFilter) return false;
      if (expenseMachineFilter !== 'All' && String(e.machineryId) !== String(expenseMachineFilter)) return false;
      return true;
    });
  }, [expensesList, expenseSearchQuery, expenseTypeFilter, expenseMachineFilter]);

  const totalExpensePages = Math.max(1, Math.ceil(filteredExpenses.length / expensePageSize));
  const currentExpenseItems = useMemo(() => {
    const start = (expensePage - 1) * expensePageSize;
    return filteredExpenses.slice(start, start + expensePageSize);
  }, [filteredExpenses, expensePage, expensePageSize]);

  // ─── Metrics Summary ──────────────────────────────────────────────────────
  const metrics = useMemo(() => {
    const totalMachines = machineryList.length;
    const activeRentals = rentalsList.filter((r) => r.status === 'Active');
    const activeRentalMachineIds = new Set(
      activeRentals
        .map((r) => String(r.machineryId || r.machineCode || ''))
        .filter(Boolean)
    );
    const rentedFromActiveRentals = machineryList.filter(
      (m) => activeRentalMachineIds.has(String(m.id)) || activeRentalMachineIds.has(String(m.machineCode))
    ).length;
    const currentlyRented = activeRentals.length > 0
      ? (rentedFromActiveRentals > 0 ? rentedFromActiveRentals : activeRentalMachineIds.size)
      : 0;
    const underRepair = machineryList.filter((m) => m.status === 'Under Repair').length;
    const retired = machineryList.filter((m) => m.status === 'Retired').length;
    const available = Math.max(0, totalMachines - currentlyRented - underRepair - retired);
    const rented = currentlyRented;
    const totalAssetVal = machineryList.reduce((s, m) => s + (Number(m.currentValue) || 0), 0);

    const activeRentalsCount = activeRentals.length;
    const scheduledRentalsCount = rentalsList.filter((r) => r.status === 'Scheduled').length;
    const totalRentalRevenue = rentalsList
      .filter((r) => r.status !== 'Cancelled')
      .reduce((s, r) => s + (Number(r.totalCharge) || 0), 0);

    const totalExpenseAmount = expensesList.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const fuelExpenseAmount = expensesList.filter((e) => e.expenseType === 'Fuel').reduce((s, e) => s + (Number(e.amount) || 0), 0);

    return {
      totalMachines,
      available,
      rented,
      currentlyRented,
      underRepair,
      retired,
      totalAssetVal,
      activeRentalsCount,
      scheduledRentalsCount,
      totalRentalRevenue,
      totalExpenseAmount,
      fuelExpenseAmount,
      totalExpensesCount: expensesList.length
    };
  }, [machineryList, rentalsList, expensesList]);

  // ─── Availability Map for current Rental Form dates ───────────────────────
  const machineAvailabilityMap = useMemo(() => {
    if (!isRentalModalOpen || !rentalFormData.startDateTime || !rentalFormData.endDateTime) {
      return {};
    }
    return machineryService.getMachineAvailabilityMap(
      rentalFormData.startDateTime,
      rentalFormData.endDateTime,
      editingRental?.id
    );
  }, [isRentalModalOpen, rentalFormData.startDateTime, rentalFormData.endDateTime, editingRental]);

  // ─── Photo Upload Helper ──────────────────────────────────────────────────
  const handlePhotoUpload = (e, targetFormType) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const base64Data = uploadEvent.target.result;
        if (targetFormType === 'machine') {
          setMachineFormData((prev) => ({
            ...prev,
            photos: [...(prev.photos || []), base64Data]
          }));
        } else if (targetFormType === 'rental') {
          setRentalFormData((prev) => ({
            ...prev,
            photos: [...(prev.photos || []), base64Data]
          }));
        } else if (targetFormType === 'expense-receipt') {
          setExpenseFormData((prev) => ({
            ...prev,
            receiptPhoto: base64Data
          }));
        } else if (targetFormType === 'expense-additional') {
          setExpenseFormData((prev) => ({
            ...prev,
            additionalPhotos: [...(prev.additionalPhotos || []), base64Data]
          }));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removePhoto = (index, targetFormType) => {
    if (targetFormType === 'machine') {
      setMachineFormData((prev) => ({
        ...prev,
        photos: (prev.photos || []).filter((_, i) => i !== index)
      }));
    } else if (targetFormType === 'rental') {
      setRentalFormData((prev) => ({
        ...prev,
        photos: (prev.photos || []).filter((_, i) => i !== index)
      }));
    } else if (targetFormType === 'expense-receipt') {
      setExpenseFormData((prev) => ({ ...prev, receiptPhoto: '' }));
    } else if (targetFormType === 'expense-additional') {
      setExpenseFormData((prev) => ({
        ...prev,
        additionalPhotos: (prev.additionalPhotos || []).filter((_, i) => i !== index)
      }));
    }
  };

  // ─── Machine Form Open & Submit ───────────────────────────────────────────
  const handleOpenAddMachine = () => {
    const nextCode = machineryService.generateMachineCode(machineryList);
    setMachineFormData({
      ...EMPTY_MACHINE_FORM,
      machineCode: nextCode,
      photos: [SAMPLE_PHOTOS.tractor]
    });
    setEditingMachine(null);
    setMachineFormErrors({});
    setIsMachineFormOpen(true);
  };

  const handleOpenEditMachine = (m) => {
    setEditingMachine(m);
    setMachineFormData({
      machineCode: m.machineCode || '',
      machineName: m.machineName || '',
      machineType: m.machineType || 'Tractor',
      registrationNo: m.registrationNo || '',
      purchaseDate: m.purchaseDate || '',
      purchaseCost: m.purchaseCost ?? '',
      currentValue: m.currentValue ?? '',
      fuelType: m.fuelType || 'Diesel',
      status: m.status || 'Available',
      photos: Array.isArray(m.photos) ? m.photos : [],
      modelNumber: m.modelNumber || '',
      manufacturer: m.manufacturer || '',
      serialNumber: m.serialNumber || '',
      tankCapacityLitres: m.tankCapacityLitres ?? '',
      batteryCapacity: m.batteryCapacity || '',
      numberOfBatteries: m.numberOfBatteries ?? '',
      warrantyExpiryDate: m.warrantyExpiryDate || '',
      equipmentPhoto: m.equipmentPhoto || '',
      notes: m.notes || ''
    });
    setMachineFormErrors({});
    setIsMachineFormOpen(true);
  };

  const handleAddCustomType = () => {
    if (!newCustomType.trim()) return;
    machineryService.addCustomMachineType(newCustomType);
    const updated = machineryService.getMachineTypes();
    setMachineTypes(updated);
    setMachineFormData((prev) => ({ ...prev, machineType: newCustomType.trim() }));
    setNewCustomType('');
    setShowAddTypeInput(false);
    showToast(`Added custom machine type "${newCustomType.trim()}"`);
  };

  const handleSaveMachine = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!machineFormData.machineName?.trim() || machineFormData.machineName.trim().length < 2) {
      errors.machineName = 'Machine name is required (min 2 characters)';
    }
    if (!machineFormData.machineType?.trim()) errors.machineType = 'Machine type is required';
    if (!machineFormData.purchaseDate) {
      errors.purchaseDate = 'Purchase date is required';
    } else {
      const cmp = compareCalendarDates(machineFormData.purchaseDate, new Date());
      if (cmp === null) {
        errors.purchaseDate = 'Please enter a valid purchase date';
      } else if (cmp > 0) {
        errors.purchaseDate = 'Purchase date cannot be in the future';
      }
    }
    if (machineFormData.purchaseCost === '' || isNaN(Number(machineFormData.purchaseCost)) || Number(machineFormData.purchaseCost) < 0) {
      errors.purchaseCost = 'Valid purchase cost (≥ 0) is required';
    }
    if (machineFormData.currentValue !== '' && (isNaN(Number(machineFormData.currentValue)) || Number(machineFormData.currentValue) < 0)) {
      errors.currentValue = 'Current value cannot be negative';
    }
    if (isDroneType(machineFormData.machineType)) {
      if (machineFormData.tankCapacityLitres !== '' && (isNaN(Number(machineFormData.tankCapacityLitres)) || Number(machineFormData.tankCapacityLitres) <= 0)) {
        errors.tankCapacityLitres = 'Tank capacity must be greater than 0 litres';
      }
      if (machineFormData.numberOfBatteries !== '' && (!Number.isInteger(Number(machineFormData.numberOfBatteries)) || Number(machineFormData.numberOfBatteries) < 1)) {
        errors.numberOfBatteries = 'Number of batteries must be at least 1';
      }
    }

    if (Object.keys(errors).length > 0) {
      setMachineFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setMachineFormErrors({});

    if (saving) return;
    setSaving(true);
    try {
      if (editingMachine) {
        await machineryService.updateMachine(editingMachine.id, machineFormData);
        showToast(`Machine ${machineFormData.machineName} updated successfully`);
      } else {
        await machineryService.createMachine(machineFormData);
        showToast(`Machine ${machineFormData.machineName} added to directory`);
      }
      setIsMachineFormOpen(false);
      await Promise.all([fetchMachinery(), fetchSummaryAndRoi()]);
      fetchLookups();
    } catch (err) {
      showToast(err.message || 'Error saving machine', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ─── Rental Form Open & Calculations ──────────────────────────────────────
  const getMachineRentalDefaults = (machineId) => {
    const machine = machineryList.find((m) => String(m.id) === String(machineId));
    const hasSavedRate = Boolean(machine?.rentalRate && Number(machine.rentalRate) > 0);
    return {
      machine,
      hasSavedRate,
      usageBasis: machine?.rentalBasis || (isDroneType(machine?.machineType) ? 'Acreage-based' : 'Hourly'),
      rate: hasSavedRate ? Number(machine.rentalRate) : ''
    };
  };

  const handleOpenAddRental = (preselectedMachineId = null) => {
    const startDT = getNowISO();
    const endDT = getFutureISO(8);

    let selectedMachId = preselectedMachineId;
    if (!selectedMachId && machineryList.length > 0) {
      // Find first machine that is Available and not currently in conflict for the initial slot
      const freeMachine = machineryList.find((m) => {
        if (m.status === 'Under Repair' || m.status === 'Retired') return false;
        const chk = machineryService.checkMachineAvailability(m.id, startDT, endDT, null);
        return chk.available;
      });
      selectedMachId = freeMachine ? freeMachine.id : (machineryList[0]?.id || '');
    }

    const defaults = getMachineRentalDefaults(selectedMachId);
    const calc = machineryService.calculateRentalCharge({
      usageBasis: defaults.usageBasis,
      startDateTime: startDT,
      endDateTime: endDT,
      landArea: EMPTY_RENTAL_FORM.landArea,
      rate: defaults.rate || 0
    });

    const init = {
      ...EMPTY_RENTAL_FORM,
      machineryId: selectedMachId || '',
      startDateTime: startDT,
      endDateTime: endDT,
      usageBasis: defaults.usageBasis,
      hourlyDuration: calc.hourlyDuration,
      rate: defaults.rate,
      totalCharge: defaults.hasSavedRate ? calc.totalCharge : 0,
      photos: [SAMPLE_PHOTOS.rentalHandover]
    };

    setRentalFormData(init);
    setEditingRental(null);
    setRentalFormErrors(
      selectedMachId && !defaults.hasSavedRate
        ? { rate: 'Selected machine has no saved rental rate. Please enter a rate for this machine.' }
        : {}
    );
    setIsRentalModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Live conflict check
    if (selectedMachId) {
      checkRentalConflict(selectedMachId, init.startDateTime, init.endDateTime, null);
    } else {
      setRentalConflictObj(null);
    }
  };

  const handleOpenEditRental = (rental) => {
    setEditingRental(rental);
    const defaults = getMachineRentalDefaults(rental.machineryId);
    const effectiveUsageBasis = rental.usageBasis || defaults.usageBasis;
    const effectiveRate = defaults.hasSavedRate ? defaults.rate : (Number(rental.rate) > 0 ? Number(rental.rate) : '');
    const calc = machineryService.calculateRentalCharge({
      usageBasis: effectiveUsageBasis,
      startDateTime: rental.startDateTime || getNowISO(),
      endDateTime: rental.endDateTime || getFutureISO(6),
      hourlyDuration: rental.hourlyDuration,
      landArea: rental.landArea,
      rate: effectiveRate || 0
    });

    setRentalFormData({
      rentalCode: rental.rentalCode || '',
      farmerId: rental.farmerId || '',
      farmerName: rental.farmerName || '',
      farmerContact: rental.farmerContact || '',
      landArea: rental.landArea || '',
      landUnit: rental.landUnit || 'Acres',
      machineryId: rental.machineryId || '',
      startDateTime: rental.startDateTime || getNowISO(),
      endDateTime: rental.endDateTime || getFutureISO(6),
      usageBasis: effectiveUsageBasis,
      hourlyDuration: rental.hourlyDuration || calc.hourlyDuration || 0,
      rate: effectiveRate,
      totalCharge: effectiveRate ? calc.totalCharge : 0,
      purpose: rental.purpose || '',
      photos: Array.isArray(rental.photos) ? rental.photos : [],
      notes: rental.notes || '',
      status: rental.status || 'Active',
      paymentStatus: rental.paymentStatus || 'Pending',
      bankAccountId: rental.bankAccountId ? String(rental.bankAccountId) : '',
      cashAccountId: rental.cashAccountId ? String(rental.cashAccountId) : ''
    });
    setRentalFormErrors(
      rental.machineryId && !effectiveRate
        ? { rate: 'Selected machine has no saved rental rate. Please enter a rate for this machine.' }
        : {}
    );
    setIsRentalModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    checkRentalConflict(rental.machineryId, rental.startDateTime, rental.endDateTime, rental.id);
  };

  const checkRentalConflict = (mId, start, end, excludeId) => {
    if (!mId || !start || !end) {
      setRentalConflictObj(null);
      return;
    }
    const res = machineryService.checkMachineAvailability(mId, start, end, excludeId);
    if (!res.available) {
      setRentalConflictObj(res);
    } else {
      setRentalConflictObj(null);
    }
  };

  // Dynamic Rental Calculation on field changes
  const handleRentalFieldChange = (field, value) => {
    let missingRateError = null;
    if (field === 'machineryId' && value) {
      const defaults = getMachineRentalDefaults(value);
      if (!defaults.hasSavedRate) {
        missingRateError = 'Selected machine has no saved rental rate. Please enter a rate for this machine.';
      }
    }

    setRentalFormData((prev) => {
      const updated = { ...prev, [field]: value };

      // If machine selected, load its saved rental rate & pricing basis
      if (field === 'machineryId') {
        if (value) {
          const defaults = getMachineRentalDefaults(value);
          updated.usageBasis = defaults.usageBasis;
          updated.rate = defaults.rate;
        } else {
          updated.rate = '';
          updated.totalCharge = 0;
        }
      }

      // If farmer selected from registered farmers list
      if (field === 'farmerId' && value) {
        const foundFarmer = registeredFarmers.find((f) => String(f.id || f.farmerCode) === String(value));
        if (foundFarmer) {
          updated.farmerName = foundFarmer.farmerName || foundFarmer.name || '';
          updated.farmerContact = foundFarmer.mobile || foundFarmer.contactNumber || '';
          if (foundFarmer.totalLand) updated.landArea = foundFarmer.totalLand;
        }
      }

      // Check date / machine conflict
      const machineToCheck = field === 'machineryId' ? value : updated.machineryId;
      const startToCheck = field === 'startDateTime' ? value : updated.startDateTime;
      const endToCheck = field === 'endDateTime' ? value : updated.endDateTime;

      if (['machineryId', 'startDateTime', 'endDateTime'].includes(field)) {
        if (updated.status !== 'Completed' && updated.status !== 'Cancelled') {
          checkRentalConflict(machineToCheck, startToCheck, endToCheck, editingRental?.id);
        } else {
          setRentalConflictObj(null);
        }
      }

      if (field === 'status') {
        if (value === 'Completed' || value === 'Cancelled') {
          setRentalConflictObj(null);
        } else {
          checkRentalConflict(machineToCheck, startToCheck, endToCheck, editingRental?.id);
        }
      }

      // Recalculate duration & charges
      if (['machineryId', 'startDateTime', 'endDateTime', 'usageBasis', 'rate', 'landArea', 'hourlyDuration'].includes(field)) {
        const shouldRecomputeHours = ['machineryId', 'startDateTime', 'endDateTime', 'usageBasis'].includes(field);
        const calc = machineryService.calculateRentalCharge({
          usageBasis: updated.usageBasis,
          startDateTime: updated.startDateTime,
          endDateTime: updated.endDateTime,
          hourlyDuration: field === 'hourlyDuration' ? value : (shouldRecomputeHours ? undefined : updated.hourlyDuration),
          landArea: updated.landArea,
          rate: updated.rate || 0
        });

        if (shouldRecomputeHours && updated.usageBasis === 'Hourly') {
          updated.hourlyDuration = calc.hourlyDuration;
        }
        updated.totalCharge = updated.rate ? calc.totalCharge : 0;
      }

      return updated;
    });

    // Clear field-specific error as user types / corrects
    setRentalFormErrors((prev) => {
      const nextErrors = { ...prev };
      delete nextErrors[field];

      if (field === 'machineryId') {
        if (missingRateError) {
          nextErrors.rate = missingRateError;
        } else {
          delete nextErrors.rate;
        }
        delete nextErrors.totalCharge;
      }

      // If startDateTime or endDateTime changed, re-check cross-date validity
      if (field === 'startDateTime' || field === 'endDateTime') {
        delete nextErrors.startDateTime;
        delete nextErrors.endDateTime;
      }
      return nextErrors;
    });
  };

  const handleSaveRental = async (e) => {
    e.preventDefault();
    const errors = {};

    const isTerminalStatus = rentalFormData.status === 'Completed' || rentalFormData.status === 'Cancelled';

    // 1. Machine selection & operational status check
    if (!rentalFormData.machineryId) {
      errors.machineryId = 'Please select an agricultural machine from Machinery Details';
    } else if (!isTerminalStatus) {
      const selectedMachine = machineryList.find((m) => String(m.id) === String(rentalFormData.machineryId));
      if (selectedMachine?.status === 'Under Repair') {
        errors.machineryId = 'Selected machine is Under Repair and cannot be booked for rentals';
      } else if (selectedMachine?.status === 'Retired') {
        errors.machineryId = 'Selected machine is Retired and cannot be rented';
      }
    }

    // 2. Farmer Name
    if (!rentalFormData.farmerName?.trim() || rentalFormData.farmerName.trim().length < 2) {
      errors.farmerName = 'Farmer name is required (min 2 characters)';
    } else if (!/^[a-zA-Z\s.-]+$/.test(rentalFormData.farmerName.trim())) {
      errors.farmerName = 'Farmer name should only contain letters, spaces, and hyphens';
    }

    // 3. Farmer Contact Number (10 digits)
    if (!rentalFormData.farmerContact?.trim()) {
      errors.farmerContact = 'Farmer contact number is required';
    } else {
      const cleanPhone = rentalFormData.farmerContact.replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        errors.farmerContact = 'Please enter a valid 10-digit mobile number';
      }
    }

    // 4. Start & End Date Times
    if (!rentalFormData.startDateTime) {
      errors.startDateTime = 'Start date and time is required';
    }
    if (!rentalFormData.endDateTime) {
      errors.endDateTime = 'End date and time is required';
    }
    if (rentalFormData.startDateTime && rentalFormData.endDateTime) {
      const startMs = new Date(rentalFormData.startDateTime).getTime();
      const endMs = new Date(rentalFormData.endDateTime).getTime();
      if (isNaN(startMs)) {
        errors.startDateTime = 'Please enter a valid start date and time';
      }
      if (isNaN(endMs)) {
        errors.endDateTime = 'Please enter a valid end date and time';
      }
      if (!isNaN(startMs) && !isNaN(endMs)) {
        if (endMs <= startMs) {
          errors.endDateTime = 'End date and time must be later than start date and time';
        } else if (endMs - startMs < 15 * 60 * 1000) {
          errors.endDateTime = 'Rental duration must be at least 15 minutes';
        }
      }
    }

    // 5. Land Area & Usage Basis
    if (rentalFormData.usageBasis === 'Acreage-based') {
      if (rentalFormData.landArea === '' || rentalFormData.landArea === null || isNaN(Number(rentalFormData.landArea)) || Number(rentalFormData.landArea) <= 0) {
        errors.landArea = 'Land area is required for acreage-based rentals (e.g. 2.5)';
      }
    } else if (rentalFormData.landArea !== '' && rentalFormData.landArea !== null && (isNaN(Number(rentalFormData.landArea)) || Number(rentalFormData.landArea) <= 0)) {
      errors.landArea = 'Land area must be a positive number';
    }

    // 6. Hourly Duration
    if (rentalFormData.usageBasis === 'Hourly') {
      if (rentalFormData.hourlyDuration === '' || isNaN(Number(rentalFormData.hourlyDuration)) || Number(rentalFormData.hourlyDuration) <= 0) {
        errors.hourlyDuration = 'Hourly duration must be greater than 0';
      }
    }

    // 7. Rate & Total Charge
    if (rentalFormData.rate === '' || rentalFormData.rate === null || isNaN(Number(rentalFormData.rate)) || Number(rentalFormData.rate) <= 0) {
      errors.rate = 'Rental rate is required and must be greater than ₹0';
    }
    if (rentalFormData.totalCharge !== '' && rentalFormData.totalCharge !== null && (isNaN(Number(rentalFormData.totalCharge)) || Number(rentalFormData.totalCharge) < 0)) {
      errors.totalCharge = 'Total charge cannot be negative';
    }

    // 8. Purpose / Reason
    if (!rentalFormData.purpose?.trim() || rentalFormData.purpose.trim().length < 3) {
      errors.purpose = 'Reason / purpose for rental is required (min 3 characters)';
    }

    if (Object.keys(errors).length > 0) {
      setRentalFormErrors(errors);
      showToast('Please correct the highlighted form errors before saving', 'error');
      return;
    }

    // Overlap conflict check: DO NOT ALLOW overlapping dates for active/scheduled rentals!
    if (!isTerminalStatus) {
      const conflictCheck = machineryService.checkMachineAvailability(
        rentalFormData.machineryId,
        rentalFormData.startDateTime,
        rentalFormData.endDateTime,
        editingRental?.id
      );

      if (!conflictCheck.available) {
        setRentalConflictObj(conflictCheck);
        showToast(conflictCheck.message, 'error');
        return;
      }
    }

    // Attach machine details
    const targetMachine = machineryList.find((m) => String(m.id) === String(rentalFormData.machineryId));
    const payload = {
      ...rentalFormData,
      machineCode: targetMachine?.machineCode || `MCH-${rentalFormData.machineryId}`,
      machineName: targetMachine?.machineName || 'Machine',
      machineType: targetMachine?.machineType || 'Tractor'
    };

    if (saving) return;
    setSaving(true);
    try {
      if (editingRental) {
        await machineryService.updateRental(editingRental.id, payload);
        showToast(`Rental ${payload.rentalCode} updated successfully`);
      } else {
        await machineryService.createRental(payload);
        showToast(`Rental ${payload.rentalCode || ''} booked successfully`);
      }
      setIsRentalModalOpen(false);
      await Promise.all([fetchRentals(), fetchMachinery(), fetchSummaryAndRoi()]);
    } catch (err) {
      showToast(err.message || 'Error booking rental', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ─── Expense Form Open & Submit ───────────────────────────────────────────
  const handleOpenAddExpense = (preselectedMachineId = null) => {
    const selectedMachId = preselectedMachineId || (machineryList[0]?.id || '');
    setExpenseFormData({
      ...EMPTY_EXPENSE_FORM,
      machineryId: selectedMachId,
      receiptPhoto: SAMPLE_PHOTOS.receipt
    });
    setEditingExpense(null);
    setExpenseFormErrors({});
    setIsExpenseModalOpen(true);
  };

  const handleOpenEditExpense = (expense) => {
    setEditingExpense(expense);
    setExpenseFormData({
      machineryId: expense.machineryId || '',
      expenseType: expense.expenseType || 'Fuel',
      date: expense.date || new Date().toISOString().split('T')[0],
      amount: expense.amount ?? '',
      quantity: expense.quantity ?? '',
      unit: expense.unit || '',
      supplier: expense.supplier || '',
      description: expense.description || '',
      receiptPhoto: expense.receiptPhoto || '',
      additionalPhotos: Array.isArray(expense.additionalPhotos) ? expense.additionalPhotos : [],
      operator: expense.operator || '',
      paymentMode: expense.paymentMode || 'Cash',
      paymentStatus: expense.paymentStatus || 'Paid',
      bankAccountId: expense.bankAccountId ? String(expense.bankAccountId) : '',
      cashAccountId: expense.cashAccountId ? String(expense.cashAccountId) : '',
      notes: expense.notes || ''
    });
    setExpenseFormErrors({});
    setIsExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!expenseFormData.machineryId) errors.machineryId = 'Please select a machine';
    if (!expenseFormData.expenseType) errors.expenseType = 'Expense type is required';
    if (!expenseFormData.date) errors.date = 'Expense date is required';
    if (expenseFormData.amount === '' || isNaN(Number(expenseFormData.amount)) || Number(expenseFormData.amount) <= 0) {
      errors.amount = 'Valid positive expense amount is required';
    }
    if (expenseFormData.quantity !== '' && (isNaN(Number(expenseFormData.quantity)) || Number(expenseFormData.quantity) <= 0)) {
      errors.quantity = 'Quantity must be positive';
    }
    if (!expenseFormData.description?.trim() || expenseFormData.description.trim().length < 3) {
      errors.description = 'Description / reason is required (min 3 characters)';
    }

    if (Object.keys(errors).length > 0) {
      setExpenseFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setExpenseFormErrors({});

    const targetMachine = machineryList.find((m) => String(m.id) === String(expenseFormData.machineryId));
    const payload = {
      ...expenseFormData,
      machineCode: targetMachine?.machineCode || `MCH-${expenseFormData.machineryId}`,
      machineName: targetMachine?.machineName || 'Machine'
    };

    if (saving) return;
    setSaving(true);
    try {
      if (editingExpense) {
        await machineryService.updateExpense(editingExpense.id, payload);
        showToast('Machinery expense voucher updated');
      } else {
        await machineryService.createExpense(payload);
        showToast('Machinery operating expense recorded');
      }
      setIsExpenseModalOpen(false);
      await Promise.all([fetchExpenses(), fetchMachinery(), fetchSummaryAndRoi()]);
    } catch (err) {
      showToast(err.message || 'Error recording expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ─── Delete Actions ───────────────────────────────────────────────────────
  const handleDeleteItem = async () => {
    if (!deleteConfirm) return;
    try {
      if (deleteConfirm.type === 'machine') {
        await machineryService.deleteMachine(deleteConfirm.item.id);
        showToast(`Machine ${deleteConfirm.item.machineName} deleted`);
        await Promise.all([fetchMachinery(), fetchSummaryAndRoi()]);
      } else if (deleteConfirm.type === 'rental') {
        await machineryService.deleteRental(deleteConfirm.item.id);
        showToast(`Rental ${deleteConfirm.item.rentalCode} deleted`);
        await Promise.all([fetchRentals(), fetchMachinery(), fetchSummaryAndRoi()]);
      } else if (deleteConfirm.type === 'expense') {
        await machineryService.deleteExpense(deleteConfirm.item.id);
        showToast('Expense record deleted');
        await Promise.all([fetchExpenses(), fetchMachinery(), fetchSummaryAndRoi()]);
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete record', 'error');
    } finally {
      setDeleteConfirm(null);
    }
  };

  // ─── CSV Export Handlers ──────────────────────────────────────────────────
  const handleExportMachineryCSV = () => {
    const headers = ['Machine Code', 'Machine Name', 'Type', 'Registration / Serial No', 'Manufacturer', 'Model', 'Tank Capacity (Litres)', 'Battery Capacity', 'Number of Batteries', 'Purchase Date', 'Warranty Expiry', 'Purchase Cost', 'Current Value', 'Fuel Type', 'Status', 'Remarks'];
    const rows = filteredMachinery.map((m) => [
      m.machineCode,
      `"${m.machineName}"`,
      m.machineType,
      m.serialNumber || m.registrationNo || '',
      `"${m.manufacturer || ''}"`,
      `"${m.modelNumber || ''}"`,
      m.tankCapacityLitres ?? '',
      `"${m.batteryCapacity || ''}"`,
      m.numberOfBatteries ?? '',
      m.purchaseDate,
      m.warrantyExpiryDate || '',
      m.purchaseCost,
      m.currentValue,
      m.fuelType,
      m.status,
      `"${m.notes || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encoded = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encoded);
    link.setAttribute('download', `Agriculture_Machinery_Fleet_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportRentalsCSV = () => {
    const headers = ['Rental Code', 'Farmer Name', 'Contact', 'Machine', 'Start Time', 'End Time', 'Usage Basis', 'Rate', 'Total Charge', 'Status'];
    const rows = filteredRentals.map((r) => [
      r.rentalCode,
      `"${r.farmerName}"`,
      r.farmerContact,
      `"${r.machineName}"`,
      r.startDateTime,
      r.endDateTime,
      r.usageBasis,
      r.rate,
      r.totalCharge,
      r.status
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Farmer_Machinery_Rentals_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportExpensesCSV = () => {
    const headers = ['Voucher Code', 'Date', 'Machine', 'Expense Type', 'Supplier', 'Quantity', 'Unit', 'Amount', 'Description'];
    const rows = filteredExpenses.map((e) => [
      e.expenseCode,
      e.date,
      `"${e.machineName}"`,
      e.expenseType,
      `"${e.supplier || ''}"`,
      e.quantity ?? '',
      e.unit || '',
      e.amount,
      `"${e.description || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Machinery_Expenses_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="mch-page">
      {/* ── Toast Notifications ────────────────────────────────────────────── */}
      {toast && (
        <div className={`mch-toast ${toast.type}`}>
          <span>{toast.message}</span>
          <button type="button" className="mch-toast-close" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}

      {isRentalModalOpen ? (
        <>
          {/* ── Farmer Machinery Rental Assignment (Full-Page Layout) ────────── */}
          <div className="mch-page-head">
            <div>
              <button
                type="button"
                className="mch-back-btn"
                onClick={() => {
                  setIsRentalModalOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <ArrowLeft size={14} /> {t('Back to')} {currentScreen === 'details' ? t('Machinery Details') : currentScreen === 'hub' ? t('Machinery Options') : t('Farmer Machinery Rental')}
              </button>
              <div className="mch-eyebrow">
                {t('WORKSPACE')} <span>/</span> {t('AGRICULTURE')} <span>/</span> {t('MACHINERY MODULE')} <span>/</span> {t('RENTAL ASSIGNMENT')}
              </div>
              <h1 className="mch-title">
                {editingRental ? t('Edit Rental Assignment') : t('Farmer Machinery Rental Assignment')}
              </h1>
              <p className="mch-subtitle">
                {editingRental
                  ? `${t('Update rental booking schedule, operator details, and billing rates for')} ${rentalFormData.rentalCode || t('this assignment')}.`
                  : t('Assign agricultural machinery to registered farmers, verify equipment availability, and calculate rental charges.')}
              </p>
            </div>

            <div className="mch-head-actions">
              <button
                type="button"
                className="mch-btn-secondary"
                onClick={() => {
                  setIsRentalModalOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="mch-btn-primary"
                onClick={handleSaveRental}
                disabled={Boolean(rentalConflictObj)}
                style={{ opacity: rentalConflictObj ? 0.5 : 1, cursor: rentalConflictObj ? 'not-allowed' : 'pointer' }}
              >
                {rentalConflictObj ? t('Cannot Save: Schedule Conflict') : (editingRental ? t('Update Rental') : t('Confirm & Save Rental'))}
              </button>
            </div>
          </div>

          <div className="mch-rental-assignment-page">
            <div className="mch-rental-page-card">
              <form id="mch-rental-assignment-form" className="mch-rental-page-form" onSubmit={handleSaveRental} noValidate>
                <div className="mch-rental-page-body">
                  {/* ── Visual Conflict Card if an Overlap exists ──────────── */}
                {rentalConflictObj && (
                  <div className="mch-conflict-card">
                    <div className="mch-conflict-head">
                      <AlertTriangle size={18} />
                      <span>{t('Schedule Conflict Detected: Equipment Already Booked')}</span>
                    </div>

                    <div className="mch-conflict-details-grid">
                      <div className="mch-conflict-box">
                        <span className="mch-conflict-box-title">{t('Existing Conflicting Booking')}</span>
                        {rentalConflictObj.conflictingRental ? (
                          <>
                            <span className="mch-conflict-box-val">
                              {t('Farmer')}: <strong>{rentalConflictObj.conflictingRental.farmerName}</strong>
                            </span>
                            <span style={{ fontSize: '11px', color: '#64748b' }}>
                              {t('Booking ID')}: {rentalConflictObj.conflictingRental.rentalCode} • {t('Contact')}: {rentalConflictObj.conflictingRental.farmerContact || '—'}
                            </span>
                            <span className="mch-conflict-box-time" style={{ marginTop: '4px' }}>
                              {t('Period')}: {formatDateTime(rentalConflictObj.conflictingRental.startDateTime)} → {formatDateTime(rentalConflictObj.conflictingRental.endDateTime)}
                            </span>
                          </>
                        ) : (
                          <span className="mch-conflict-box-val">{rentalConflictObj.message}</span>
                        )}
                      </div>

                      <div className="mch-conflict-box">
                        <span className="mch-conflict-box-title">{t('Your Requested Slot')}</span>
                        <span className="mch-conflict-box-val">
                          {t('Farmer')}: {rentalFormData.farmerName || t('Current Booking')}
                        </span>
                        <span className="mch-conflict-box-time" style={{ marginTop: '4px' }}>
                          {t('Period')}: {formatDateTime(rentalFormData.startDateTime)} → {formatDateTime(rentalFormData.endDateTime)}
                        </span>
                        <span style={{ fontSize: '11px', color: '#b91c1c', marginTop: '4px' }}>
                          ⚠️ {t('Overlapping rental dates are strictly prevented to protect farm operations.')}
                        </span>
                      </div>
                    </div>

                    <p className="mch-conflict-footer-msg">
                      <strong>{t('Resolution')}:</strong> {t('Please select a different available machine from the dropdown or change your rental start/end dates to an unbooked timeslot.')}
                    </p>
                  </div>
                )}

                {/* ── Success Availability Confirmation Banner ───────────── */}
                {!rentalConflictObj && rentalFormData.machineryId && rentalFormData.startDateTime && rentalFormData.endDateTime && (
                  <div className="mch-avail-banner">
                    <CheckCircle2 size={16} />
                    <span>
                      {t('Machine is 100% available and ready for assignment from')} {formatDateTime(rentalFormData.startDateTime)} {t('to')} {formatDateTime(rentalFormData.endDateTime)}.
                    </span>
                  </div>
                )}

                <div className="mch-form-grid">
                  {/* Start Date & Time */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Start Date and Time')} <span className="mch-req">*</span></label>
                    <input
                      type="datetime-local"
                      value={rentalFormData.startDateTime}
                      onChange={(e) => handleRentalFieldChange('startDateTime', e.target.value)}
                      className={`mch-input ${rentalFormErrors.startDateTime ? 'mch-input-invalid' : ''}`}
                    />
                    {rentalFormErrors.startDateTime && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.startDateTime}</span>
                    )}
                  </div>

                  {/* End Date & Time */}
                  <div className="mch-field">
                    <label className="mch-label">{t('End Date and Time')} <span className="mch-req">*</span></label>
                    <input
                      type="datetime-local"
                      value={rentalFormData.endDateTime}
                      onChange={(e) => handleRentalFieldChange('endDateTime', e.target.value)}
                      className={`mch-input ${rentalFormErrors.endDateTime ? 'mch-input-invalid' : ''}`}
                    />
                    {rentalFormErrors.endDateTime && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.endDateTime}</span>
                    )}
                  </div>

                  {/* Select Machine from Machinery Details */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Machine Selected from Machinery Details')} <span className="mch-req">*</span></label>
                    <div className="mch-select-wrap">
                      <select
                        className={`mch-select ${rentalFormErrors.machineryId ? 'mch-input-invalid' : ''}`}
                        value={rentalFormData.machineryId}
                        onChange={(e) => handleRentalFieldChange('machineryId', e.target.value)}
                      >
                        <option value="">-- {t('Choose Agricultural Machine')} --</option>
                        {machineryList.map((m) => {
                          const avail = machineAvailabilityMap[m.id];
                          let tag = `✓ ${t('Available')}`;
                          if (avail && !avail.available) {
                            tag = avail.isMaintenance
                              ? `⛔ ${t('UNDER REPAIR')}`
                              : avail.isRetired
                              ? `⛔ ${t('RETIRED')}`
                              : `⚠️ ${t('BOOKED (CONFLICT)')}`;
                          }
                          return (
                            <option key={m.id} value={m.id}>
                              [{m.machineCode}] {m.machineName} ({m.machineType}) — {tag}
                            </option>
                          );
                        })}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                    {rentalFormErrors.machineryId ? (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.machineryId}</span>
                    ) : (
                      <span className="mch-field-hint">
                        <HelpCircle size={11} /> {t('Only non-conflicting available equipment can be booked for this timeframe.')}
                      </span>
                    )}
                  </div>

                  {/* Quick Select Farmer */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Select Registered Farmer (Optional)')}</label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={rentalFormData.farmerId}
                        onChange={(e) => handleRentalFieldChange('farmerId', e.target.value)}
                      >
                        <option value="">-- {t('Select or enter manually below')} --</option>
                        {registeredFarmers.map((f) => (
                          <option key={f.id || f.farmerCode} value={f.id || f.farmerCode}>
                            {f.farmerCode ? `[${f.farmerCode}] ` : ''}{f.farmerName || f.name} • {f.mobile || f.contactNumber}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                    <span className="mch-field-hint">{t('Auto-fills Farmer ID, Name & Contact')}</span>
                  </div>

                  {/* Farmer ID */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Farmer ID')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder="e.g. FMR-001"
                      value={rentalFormData.farmerId}
                      onChange={(e) => handleRentalFieldChange('farmerId', e.target.value)}
                    />
                    <span className="mch-field-hint">{t('Farmer master identifier')}</span>
                  </div>

                  {/* Farmer Name */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Farmer Name')} <span className="mch-req">*</span></label>
                    <input
                      type="text"
                      className={`mch-input ${rentalFormErrors.farmerName ? 'mch-input-invalid' : ''}`}
                      placeholder={t('Full name of farmer')}
                      value={rentalFormData.farmerName}
                      onChange={(e) => handleRentalFieldChange('farmerName', e.target.value)}
                    />
                    {rentalFormErrors.farmerName && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.farmerName}</span>
                    )}
                  </div>

                  {/* Farmer Contact Number */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Farmer Contact Number')} <span className="mch-req">*</span></label>
                    <input
                      type="text"
                      className={`mch-input ${rentalFormErrors.farmerContact ? 'mch-input-invalid' : ''}`}
                      placeholder="e.g. 9848022338"
                      value={rentalFormData.farmerContact}
                      onChange={(e) => handleRentalFieldChange('farmerContact', e.target.value)}
                    />
                    {rentalFormErrors.farmerContact ? (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.farmerContact}</span>
                    ) : (
                      <span className="mch-field-hint">{t('10-digit mobile number')}</span>
                    )}
                  </div>

                  {/* Land Area */}
                  <div className="mch-field">
                    <label className="mch-label">
                      {t('Land Area')} {rentalFormData.usageBasis === 'Acreage-based' && <span className="mch-req">*</span>}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      className={`mch-input ${rentalFormErrors.landArea ? 'mch-input-invalid' : ''}`}
                      placeholder="e.g. 4.5"
                      value={rentalFormData.landArea}
                      onChange={(e) => handleRentalFieldChange('landArea', e.target.value)}
                    />
                    {rentalFormErrors.landArea && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.landArea}</span>
                    )}
                  </div>

                  {/* Land Unit */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Land Area Unit')}</label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={rentalFormData.landUnit}
                        onChange={(e) => handleRentalFieldChange('landUnit', e.target.value)}
                      >
                        <option value="Acres">{t('Acres')}</option>
                        <option value="Hectares">{t('Hectares')}</option>
                        <option value="Bighas">{t('Bighas')}</option>
                        <option value="Gunthas">{t('Gunthas')}</option>
                        <option value="Cents">{t('Cents')}</option>
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                  </div>

                  {/* Usage Basis */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Usage Basis')} <span className="mch-req">*</span></label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={rentalFormData.usageBasis}
                        onChange={(e) => handleRentalFieldChange('usageBasis', e.target.value)}
                      >
                        {USAGE_BASES.map((b) => (
                          <option key={b.value} value={b.value}>
                            {t(b.label)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                  </div>

                  {/* Hourly Duration (when hourly basis selected) */}
                  {rentalFormData.usageBasis === 'Hourly' && (
                    <div className="mch-field">
                      <label className="mch-label">{t('Hourly Usage Duration (Hours)')} <span className="mch-req">*</span></label>
                      <input
                        type="number"
                        step="0.5"
                        className={`mch-input ${rentalFormErrors.hourlyDuration ? 'mch-input-invalid' : ''}`}
                        placeholder="e.g. 8.0"
                        value={rentalFormData.hourlyDuration}
                        onChange={(e) => handleRentalFieldChange('hourlyDuration', e.target.value)}
                      />
                      {rentalFormErrors.hourlyDuration ? (
                        <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.hourlyDuration}</span>
                      ) : (
                        <span className="mch-field-hint">{t('Auto-calculated from start & end (editable)')}</span>
                      )}
                    </div>
                  )}

                  {/* Rate */}
                  <div className="mch-field">
                    <label className="mch-label">
                      {t('Rate (₹)')} <span className="mch-req">*</span>
                      {rentalFormData.usageBasis === 'Hourly' && ` ${t('per hour')}`}
                      {rentalFormData.usageBasis === 'Daily' && ` ${t('per day')}`}
                      {rentalFormData.usageBasis === 'Acreage-based' && ` ${t('per acre')}`}
                      {rentalFormData.usageBasis === 'Fixed charge' && ` ${t('flat rate')}`}
                    </label>
                    <input
                      type="number"
                      placeholder="0.00"
                      value={rentalFormData.rate}
                      onChange={(e) => handleRentalFieldChange('rate', e.target.value)}
                      className={`mch-input ${rentalFormErrors.rate ? 'mch-input-invalid' : ''}`}
                    />
                    {rentalFormErrors.rate && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.rate}</span>
                    )}
                  </div>

                  {/* Total Charge */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Total Charge (₹)')}</label>
                    <input
                      type="number"
                      className={`mch-input ${rentalFormErrors.totalCharge ? 'mch-input-invalid' : ''}`}
                      value={rentalFormData.totalCharge}
                      onChange={(e) => {
                        setRentalFormData({ ...rentalFormData, totalCharge: e.target.value });
                        if (rentalFormErrors.totalCharge) setRentalFormErrors((p) => ({ ...p, totalCharge: null }));
                      }}
                    />
                    {rentalFormErrors.totalCharge ? (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.totalCharge}</span>
                    ) : (
                      <span className="mch-field-hint">{t('Calculated automatically (override if needed)')}</span>
                    )}
                  </div>

                  {/* Live Calculation Display Box */}
                  <div className="mch-calc-summary-box full">
                    <div className="mch-calc-item">
                      <span className="mch-calc-label">{t('Pricing Basis')}</span>
                      <span className="mch-calc-val">{t(rentalFormData.usageBasis)}</span>
                    </div>
                    {rentalFormData.usageBasis === 'Hourly' && (
                      <div className="mch-calc-item">
                        <span className="mch-calc-label">{t('Duration')}</span>
                        <span className="mch-calc-val">{rentalFormData.hourlyDuration || 0} {t('Hours')}</span>
                      </div>
                    )}
                    {rentalFormData.usageBasis === 'Acreage-based' && (
                      <div className="mch-calc-item">
                        <span className="mch-calc-label">{t('Area')}</span>
                        <span className="mch-calc-val">{rentalFormData.landArea || 0} {rentalFormData.landUnit}</span>
                      </div>
                    )}
                    <div className="mch-calc-item">
                      <span className="mch-calc-label">{t('Rate Applied')}</span>
                      <span className="mch-calc-val">{formatINR(rentalFormData.rate)}</span>
                    </div>
                    <div className="mch-calc-item">
                      <span className="mch-calc-label">{t('Total Calculated Charge')}</span>
                      <span className="mch-calc-val" style={{ color: '#15803d', fontSize: '18px' }}>
                        {formatINR(rentalFormData.totalCharge)}
                      </span>
                    </div>
                  </div>

                  {/* Purpose / Reason */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Reason or Purpose for the Rental')} <span className="mch-req">*</span></label>
                    <input
                      type="text"
                      placeholder={t('e.g. Deep ploughing, rotavating, paddy harvesting, or spraying')}
                      value={rentalFormData.purpose}
                      onChange={(e) => handleRentalFieldChange('purpose', e.target.value)}
                      className={`mch-input ${rentalFormErrors.purpose ? 'mch-input-invalid' : ''}`}
                    />
                    {rentalFormErrors.purpose && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {rentalFormErrors.purpose}</span>
                    )}
                  </div>

                  {/* Rental Photos */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Rental & Handover Condition Photos')}</label>
                    <div className="mch-photo-upload-container">
                      <div className="mch-photo-upload-btn-wrap">
                        <label className="mch-photo-upload-label">
                          <Plus size={14} /> {t('Upload Condition Photos')}
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="mch-photo-file-input"
                            onChange={(e) => handlePhotoUpload(e, 'rental')}
                          />
                        </label>
                        <span className="mch-field-hint">
                          {t('Upload hour meter reading, machine dispatch, or field handover photos')}
                        </span>
                      </div>

                      {rentalFormData.photos?.length > 0 && (
                        <div className="mch-photo-grid">
                          {rentalFormData.photos.map((src, idx) => (
                            <div key={idx} className="mch-photo-item">
                              <img src={src} alt="" onClick={() => setLightboxImage(src)} />
                              <button
                                type="button"
                                className="mch-photo-remove"
                                onClick={() => removePhoto(idx, 'rental')}
                                title={t('Remove photo')}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Rental Status')}</label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={rentalFormData.status}
                        onChange={(e) => handleRentalFieldChange('status', e.target.value)}
                      >
                        <option value="Active">{t('Active (Currently deployed in field)')}</option>
                        <option value="Scheduled">{t('Scheduled (Upcoming reservation)')}</option>
                        <option value="Completed">{t('Completed (Returned & Settled)')}</option>
                        <option value="Cancelled">{t('Cancelled')}</option>
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                  </div>

                  {/* Payment Status */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Payment Status')}</label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={rentalFormData.paymentStatus || 'Pending'}
                        onChange={(e) => setRentalFormData({ ...rentalFormData, paymentStatus: e.target.value })}
                      >
                        <option value="Pending">{t('Pending')}</option>
                        <option value="Partial">{t('Partial')}</option>
                        <option value="Paid">{t('Paid')}</option>
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                  </div>

                  {rentalFormData.paymentStatus === 'Paid' && (
                    <>
                      <div className="mch-field">
                        <label className="mch-label">{t('Deposit to Bank Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={rentalFormData.bankAccountId || ''}
                            onChange={(e) => setRentalFormData({ ...rentalFormData, bankAccountId: e.target.value, cashAccountId: '' })}
                          >
                            <option value="">{t('-- Optional: Select Bank Account --')}</option>
                            {bankAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.bankName || acc.accountName || `Bank #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                      <div className="mch-field">
                        <label className="mch-label">{t('Or Deposit to Cash Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={rentalFormData.cashAccountId || ''}
                            onChange={(e) => setRentalFormData({ ...rentalFormData, cashAccountId: e.target.value, bankAccountId: '' })}
                          >
                            <option value="">{t('-- Optional: Select Cash Account --')}</option>
                            {cashAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.accountName || acc.name || `Cash #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Operator & Payment Info */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Operator / Driver')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={t('e.g. Ramesh')}
                      value={expenseFormData.operator || ''}
                      onChange={(e) => setExpenseFormData({ ...expenseFormData, operator: e.target.value })}
                    />
                  </div>

                  <div className="mch-field">
                    <label className="mch-label">{t('Payment Mode & Status')}</label>
                    <div className="mch-input-group">
                      <select
                        value={expenseFormData.paymentMode || 'Cash'}
                        onChange={(e) => {
                          const mode = e.target.value;
                          setExpenseFormData({
                            ...expenseFormData,
                            paymentMode: mode,
                            bankAccountId: mode === 'Cash' ? '' : expenseFormData.bankAccountId,
                            cashAccountId: mode === 'Cash' ? expenseFormData.cashAccountId : ''
                          });
                        }}
                      >
                        <option value="Cash">{t('Cash')}</option>
                        <option value="UPI">{t('UPI')}</option>
                        <option value="Bank Transfer">{t('Bank Transfer')}</option>
                        <option value="Card">{t('Card')}</option>
                      </select>
                      <div className="mch-input-group-divider" />
                      <select
                        value={expenseFormData.paymentStatus || 'Paid'}
                        onChange={(e) => setExpenseFormData({ ...expenseFormData, paymentStatus: e.target.value })}
                      >
                        <option value="Paid">{t('Paid')}</option>
                        <option value="Pending">{t('Pending')}</option>
                      </select>
                    </div>
                  </div>

                  {expenseFormData.paymentStatus !== 'Pending' && (
                    expenseFormData.paymentMode === 'Cash' ? (
                      <div className="mch-field">
                        <label className="mch-label">{t('Cash Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.cashAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, cashAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Cash Account --')}</option>
                            {cashAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.accountName || acc.name || `Cash #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    ) : (
                      <div className="mch-field">
                        <label className="mch-label">{t('Bank Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.bankAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, bankAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Bank Account --')}</option>
                            {bankAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.bankName || acc.accountName || `Bank #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    )
                  )}

                  {/* Notes */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Notes & Handover Terms')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={t('Operator details, diesel policy, advance received...')}
                      value={rentalFormData.notes}
                      onChange={(e) => setRentalFormData({ ...rentalFormData, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

                <div className="mch-rental-page-footer">
                  <button
                    type="button"
                    className="mch-btn-secondary"
                    onClick={() => {
                      setIsRentalModalOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="mch-btn-primary"
                    disabled={Boolean(rentalConflictObj)}
                    style={{ opacity: rentalConflictObj ? 0.5 : 1, cursor: rentalConflictObj ? 'not-allowed' : 'pointer' }}
                  >
                    {rentalConflictObj ? t('Cannot Save: Schedule Conflict') : (editingRental ? t('Update Rental') : t('Confirm & Save Rental'))}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      ) : (
        <>
      {/* ── Page Header ────────────────────────────────────────────────────── */}
      <div className="mch-page-head">
        <div>
          {currentScreen !== 'hub' && (
            <button
              type="button"
              className="mch-back-btn"
              onClick={() => navigateTo('hub')}
            >
              <ArrowLeft size={14} /> {t('Back to Machinery Options')}
            </button>
          )}
          <div className="mch-eyebrow">
            {t('WORKSPACE')} <span>/</span> {t('AGRICULTURE')} <span>/</span> {t('MACHINERY MODULE')}
          </div>
          <h1 className="mch-title">
            {currentScreen === 'hub' && t('Machinery & Equipment')}
            {currentScreen === 'rentals' && t('Farmer Machinery Rental')}
            {currentScreen === 'expenses' && t('Machinery Expenses')}
            {currentScreen === 'details' && t('Machinery Details')}
            {currentScreen === 'roi' && t('Fleet ROI & Profitability')}
          </h1>
          <p className="mch-subtitle">
            {currentScreen === 'hub' && t('Manage farm machinery records, rental bookings, maintenance, and operating expenses in one place.')}
            {currentScreen === 'rentals' && t('Schedule, book, and audit farmer equipment assignments, land acreage, rates, and conflict checks.')}
            {currentScreen === 'expenses' && t('Track fuel refills, servicing, breakdown repairs, workshop bills, and machinery maintenance.')}
            {currentScreen === 'details' && t('Add, view, audit, and maintain farm equipment specifications, valuation, photos, and operational status.')}
            {currentScreen === 'roi' && t('Review asset purchase costs, current valuation, rental revenue, operating expenses, and net ROI.')}
          </p>
        </div>

        <div className="mch-head-actions">
          {currentScreen === 'hub' && (
            <>
              <button className="mch-btn-secondary" type="button" onClick={() => navigateTo('details')}>
                <Tractor size={15} style={{ marginRight: 6 }} /> {t('View Fleet')} ({metrics.totalMachines})
              </button>
              <button className="mch-btn-primary" type="button" onClick={() => handleOpenAddRental()}>
                <Plus size={15} /> {t('Book Rental')}
              </button>
            </>
          )}

          {currentScreen === 'rentals' && (
            <>
              <button className="mch-btn-secondary" type="button" onClick={handleExportRentalsCSV}>
                <Download size={14} /> {t('Export Rentals')}
              </button>
              <button className="mch-btn-primary" type="button" onClick={() => handleOpenAddRental()}>
                <Plus size={15} /> {t('Book New Rental')}
              </button>
            </>
          )}

          {currentScreen === 'expenses' && (
            <>
              <button className="mch-btn-secondary" type="button" onClick={handleExportExpensesCSV}>
                <Download size={14} /> {t('Export Expenses')}
              </button>
              <button className="mch-btn-primary" type="button" onClick={() => handleOpenAddExpense()}>
                <Plus size={15} /> {t('Record Expense')}
              </button>
            </>
          )}

          {currentScreen === 'details' && (
            <>
              <button className="mch-btn-secondary" type="button" onClick={handleExportMachineryCSV}>
                <Download size={14} /> {t('Export Fleet')}
              </button>
              <button className="mch-btn-primary" type="button" onClick={handleOpenAddMachine}>
                <Plus size={15} /> {t('Add Machinery')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Navigation Tabs ────────────────────────────────────────────────── */}
      <div className="mch-tabs-nav" role="tablist">
        <button
          className={`mch-tab-btn ${currentScreen === 'hub' ? 'active' : ''}`}
          type="button"
          onClick={() => navigateTo('hub')}
        >
          <Layers size={15} style={{ marginRight: 6 }} />
          <span>{t('Machinery Options')}</span>
          <span className="mch-tab-badge">{t('Hub')}</span>
        </button>

        <button
          className={`mch-tab-btn ${currentScreen === 'details' ? 'active' : ''}`}
          type="button"
          onClick={() => navigateTo('details')}
        >
          <Tractor size={15} style={{ marginRight: 6 }} />
          <span>{t('Machinery Details')}</span>
          <span className="mch-tab-badge">{machineryList.length}</span>
        </button>

        <button
          className={`mch-tab-btn ${currentScreen === 'rentals' ? 'active' : ''}`}
          type="button"
          onClick={() => navigateTo('rentals')}
        >
          <CalendarDays size={15} style={{ marginRight: 6 }} />
          <span>{t('Farmer Machinery Rental')}</span>
          <span className="mch-tab-badge">{rentalsList.length}</span>
        </button>

        <button
          className={`mch-tab-btn ${currentScreen === 'expenses' ? 'active' : ''}`}
          type="button"
          onClick={() => navigateTo('expenses')}
        >
          <Receipt size={15} style={{ marginRight: 6 }} />
          <span>{t('Machinery Expenses')}</span>
          <span className="mch-tab-badge">{expensesList.length}</span>
        </button>

        <button
          className={`mch-tab-btn ${currentScreen === 'roi' ? 'active' : ''}`}
          type="button"
          onClick={() => navigateTo('roi')}
        >
          <IndianRupee size={15} style={{ marginRight: 6 }} />
          <span>{t('Fleet ROI')}</span>
          <span className="mch-tab-badge">{roiList.length}</span>
        </button>
      </div>

      {/* ── Summary KPI Cards ──────────────────────────────────────────────── */}
      <div className="mch-stats-grid">
        <div className="mch-stat-card" onClick={() => navigateTo('details')} style={{ cursor: 'pointer' }}>
          <div className="mch-stat-icon total">
            <Tractor size={22} strokeWidth={1.8} />
          </div>
          <div className="mch-stat-info">
            <span className="mch-stat-label">{t('Total Machinery')}</span>
            <span className="mch-stat-val">{metrics.totalMachines}</span>
            <span className="mch-stat-hint">{metrics.available} {t('Available')} • {metrics.currentlyRented} {t('Rented')}</span>
          </div>
        </div>

        <div className="mch-stat-card" onClick={() => navigateTo('rentals')} style={{ cursor: 'pointer' }}>
          <div className="mch-stat-icon warning">
            <CalendarDays size={22} strokeWidth={1.8} />
          </div>
          <div className="mch-stat-info">
            <span className="mch-stat-label">{t('Currently Rented')}</span>
            <span className="mch-stat-val">{metrics.currentlyRented}</span>
            <span className="mch-stat-hint">{metrics.scheduledRentalsCount} {t('Upcoming Scheduled')}</span>
          </div>
        </div>

        <div className="mch-stat-card" onClick={() => navigateTo('details')} style={{ cursor: 'pointer' }}>
          <div className="mch-stat-icon active">
            <CircleCheck size={22} strokeWidth={1.8} />
          </div>
          <div className="mch-stat-info">
            <span className="mch-stat-label">{t('Available Machines')}</span>
            <span className="mch-stat-val">{metrics.available}</span>
            <span className="mch-stat-hint">{metrics.underRepair} {t('Under Repair')} • {metrics.retired} {t('Retired')}</span>
          </div>
        </div>

        <div className="mch-stat-card" onClick={() => navigateTo('rentals')} style={{ cursor: 'pointer' }}>
          <div className="mch-stat-icon info">
            <IndianRupee size={22} strokeWidth={1.8} />
          </div>
          <div className="mch-stat-info">
            <span className="mch-stat-label">{t('Rental Revenue')}</span>
            <span className="mch-stat-val">{formatINR(metrics.totalRentalRevenue)}</span>
            <span className="mch-stat-hint">{rentalsList.length} {t('total rental bookings')}</span>
          </div>
        </div>

        <div className="mch-stat-card" onClick={() => navigateTo('expenses')} style={{ cursor: 'pointer' }}>
          <div className="mch-stat-icon expense">
            <Receipt size={22} strokeWidth={1.8} />
          </div>
          <div className="mch-stat-info">
            <span className="mch-stat-label">{t('Machinery Expenses')}</span>
            <span className="mch-stat-val">{formatINR(metrics.totalExpenseAmount)}</span>
            <span className="mch-stat-hint">{metrics.totalExpensesCount} {t('vouchers recorded')}</span>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── FIRST SCREEN: MACHINERY AND EQUIPMENTS HUB (3 OPTIONS) ───────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {currentScreen === 'hub' && (
        <div className="mch-hub-container">
          <div className="mch-hub-intro">
            <div className="mch-hub-intro-text">
              <h2>{t('Select a Machinery & Equipment Option')}</h2>
              <p>
                {t('Choose one of the three core workflows below to manage machinery master records, farmer equipment rentals, and operating or maintenance expenses.')}
              </p>
            </div>
          </div>

          <div className="mch-hub-grid">
            {/* OPTION 1: Machinery Details */}
            <div className="mch-hub-card" onClick={() => navigateTo('details')}>
              <div className="mch-hub-card-header">
                <div className="mch-hub-icon-wrap details">
                  <Tractor size={22} />
                </div>
                <span className="mch-hub-badge">{t('Option 1')}</span>
              </div>
              <h3 className="mch-hub-card-title">{t('Machinery Details')}</h3>
              <p className="mch-hub-card-desc">
                {t('Register, view, edit, and maintain machinery master records.')}
              </p>
              <ul className="mch-hub-features">
                <li><CheckCircle2 size={13} /> {t('Complete machinery master directory & specs')}</li>
                <li><CheckCircle2 size={13} /> {t('Status tracking: Available, Rented, Under Repair')}</li>
                <li><CheckCircle2 size={13} /> {t('Purchase cost & book valuation tracking')}</li>
                <li><CheckCircle2 size={13} /> {t('Multi-photo galleries and service history')}</li>
              </ul>
              <div className="mch-hub-stats-row">
                <div className="mch-hub-stat-item">
                  <strong>{metrics.totalMachines}</strong>
                  <span>{t('Total Fleet')}</span>
                </div>
                <div className="mch-hub-stat-item">
                  <strong>{formatINR(metrics.totalAssetVal)}</strong>
                  <span>{t('Book Value')}</span>
                </div>
              </div>
              <div className="mch-hub-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="mch-hub-btn-open"
                  onClick={() => navigateTo('details')}
                >
                  {t('Open Details')} <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  className="mch-hub-btn-quick"
                  onClick={handleOpenAddMachine}
                  title={t('Add new machine immediately')}
                >
                  <Plus size={13} /> {t('Add')}
                </button>
              </div>
            </div>

            {/* OPTION 2: Farmer Machinery Rental */}
            <div className="mch-hub-card" onClick={() => navigateTo('rentals')}>
              <div className="mch-hub-card-header">
                <div className="mch-hub-icon-wrap rentals">
                  <CalendarDays size={22} />
                </div>
                <span className="mch-hub-badge">{t('Option 2')}</span>
              </div>
              <h3 className="mch-hub-card-title">{t('Farmer Machinery Rental')}</h3>
              <p className="mch-hub-card-desc">
                {t('Manage machinery rental bookings, schedules, assignments, and rental charges.')}
              </p>
              <ul className="mch-hub-features">
                <li><CheckCircle2 size={13} /> {t('Farmer ID, Name & Contact linkage')}</li>
                <li><CheckCircle2 size={13} /> {t('Hourly, daily, acreage & fixed pricing')}</li>
                <li><CheckCircle2 size={13} /> {t('Automated duration & total charge calculation')}</li>
                <li><CheckCircle2 size={13} /> {t('Overlapping date conflict validation')}</li>
              </ul>
              <div className="mch-hub-stats-row">
                <div className="mch-hub-stat-item">
                  <strong>{metrics.activeRentalsCount}</strong>
                  <span>{t('Active Rentals')}</span>
                </div>
                <div className="mch-hub-stat-item">
                  <strong>{formatINR(metrics.totalRentalRevenue)}</strong>
                  <span>{t('Total Revenue')}</span>
                </div>
              </div>
              <div className="mch-hub-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="mch-hub-btn-open"
                  onClick={() => navigateTo('rentals')}
                >
                  {t('Open Rentals')} <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  className="mch-hub-btn-quick"
                  onClick={() => handleOpenAddRental()}
                  title={t('Book new rental immediately')}
                >
                  <Plus size={13} /> {t('Book')}
                </button>
              </div>
            </div>

            {/* OPTION 3: Machinery Expenses */}
            <div className="mch-hub-card" onClick={() => navigateTo('expenses')}>
              <div className="mch-hub-card-header">
                <div className="mch-hub-icon-wrap expenses">
                  <Receipt size={22} />
                </div>
                <span className="mch-hub-badge">{t('Option 3')}</span>
              </div>
              <h3 className="mch-hub-card-title">{t('Machinery Expenses')}</h3>
              <p className="mch-hub-card-desc">
                {t('Record fuel, repair, service, maintenance, operator, and rental-related expenses.')}
              </p>
              <ul className="mch-hub-features">
                <li><CheckCircle2 size={13} /> {t('Fuel, Repair, Service, Maintenance & Other')}</li>
                <li><CheckCircle2 size={13} /> {t('Quantity & unit tracking (e.g. litres, sets)')}</li>
                <li><CheckCircle2 size={13} /> {t('Supplier & service provider logs')}</li>
                <li><CheckCircle2 size={13} /> {t('Bill / receipt photo uploads & audit trail')}</li>
              </ul>
              <div className="mch-hub-stats-row">
                <div className="mch-hub-stat-item">
                  <strong>{metrics.totalExpensesCount}</strong>
                  <span>{t('Vouchers Logged')}</span>
                </div>
                <div className="mch-hub-stat-item">
                  <strong>{formatINR(metrics.totalExpenseAmount)}</strong>
                  <span>{t('Total Expense')}</span>
                </div>
              </div>
              <div className="mch-hub-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="mch-hub-btn-open"
                  onClick={() => navigateTo('expenses')}
                >
                  {t('Open Expenses')} <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  className="mch-hub-btn-quick"
                  onClick={() => handleOpenAddExpense()}
                  title={t('Record expense immediately')}
                >
                  <Plus size={13} /> {t('Record')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── SCREEN 1: FARMER MACHINERY RENTAL ─────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {currentScreen === 'rentals' && (
        <section className="mch-panel">
          <div className="mch-toolbar">
            <div className="mch-search-box">
              <Search size={16} className="mch-search-icon" />
              <input
                type="text"
                className="mch-search-input"
                placeholder={t('Search rentals by farmer name, contact, machine, code, purpose...')}
                value={rentalSearchQuery}
                onChange={(e) => {
                  setRentalSearchQuery(e.target.value);
                  setRentalPage(1);
                }}
              />
              {rentalSearchQuery && (
                <button type="button" className="mch-search-clear" onClick={() => setRentalSearchQuery('')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="mch-filters-wrap">
              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={rentalStatusFilter}
                  onChange={(e) => {
                    setRentalStatusFilter(e.target.value);
                    setRentalPage(1);
                  }}
                >
                  <option value="All">{t('All Statuses')}</option>
                  <option value="Active">{t('Active')}</option>
                  <option value="Scheduled">{t('Scheduled')}</option>
                  <option value="Completed">{t('Completed')}</option>
                  <option value="Cancelled">{t('Cancelled')}</option>
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>

              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={rentalMachineFilter}
                  onChange={(e) => {
                    setRentalMachineFilter(e.target.value);
                    setRentalPage(1);
                  }}
                >
                  <option value="All">{t('All Machinery')}</option>
                  {machineryList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.machineCode} - {m.machineName}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>

              {(rentalSearchQuery || rentalStatusFilter !== 'All' || rentalMachineFilter !== 'All') && (
                <button
                  type="button"
                  className="mch-btn-reset-filters"
                  onClick={() => {
                    setRentalSearchQuery('');
                    setRentalStatusFilter('All');
                    setRentalMachineFilter('All');
                    setRentalPage(1);
                  }}
                  title={t('Reset search and filters')}
                >
                  <X size={14} /> {t('Reset Filters')}
                </button>
              )}
            </div>
          </div>

          <div className="mch-table-responsive">
            <table className="mch-table mch-rentals-table">
              <thead>
                <tr>
                  <th>{t('Rental ID')}</th>
                  <th>{t('Farmer')}</th>
                  <th>{t('Machine')}</th>
                  <th>{t('Rental Schedule')}</th>
                  <th>{t('Area & Usage')}</th>
                  <th>{t('Total Charge')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingRentals ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '36px' }}>
                      {t('Loading farmer machinery rentals...')}
                    </td>
                  </tr>
                ) : currentRentalItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <div className="mch-empty-icon">
                        <Calendar size={36} />
                      </div>
                      <h3>{t('No rental records found')}</h3>
                      <p>{t('No machinery rental assignments match your search or filter criteria.')}</p>
                      <button className="mch-btn-primary" type="button" onClick={() => handleOpenAddRental()}>
                        <Plus size={14} /> {t('Book Farmer Rental')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  currentRentalItems.map((r) => (
                    <tr key={r.id}>
                      {/* 1. Rental Code */}
                      <td data-label="Rental ID">
                        <span className="mch-rental-id-badge">{r.rentalCode}</span>
                      </td>

                      {/* 2. Farmer */}
                      <td data-label="Farmer">
                        <div className="mch-farmer-cell">
                          <span className="mch-farmer-name">{r.farmerName}</span>
                          <span className="mch-farmer-sub">
                            ID: {r.farmerId} • {r.farmerContact || 'No contact'}
                          </span>
                        </div>
                      </td>

                      {/* 3. Machine */}
                      <td data-label="Machine">
                        <div className="mch-machine-cell">
                          {r.photos?.[0] && (
                            <img
                              src={r.photos[0]}
                              alt=""
                              className="mch-machine-thumb"
                              onClick={() => setLightboxImage(r.photos[0])}
                              title="Click to view full photo"
                            />
                          )}
                          <div className="mch-machine-info">
                            <span className="mch-machine-name" title={r.machineName}>{r.machineName}</span>
                            <span className="mch-machine-sub">
                              {r.machineCode} • {r.machineType}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 4. Schedule */}
                      <td data-label="Rental Schedule">
                        <div className="mch-schedule-cell">
                          <div className="mch-schedule-row">
                            <span className="mch-schedule-tag from">From</span>
                            <span>{formatDateTime(r.startDateTime)}</span>
                          </div>
                          <div className="mch-schedule-row">
                            <span className="mch-schedule-tag to">To</span>
                            <span>{formatDateTime(r.endDateTime)}</span>
                          </div>
                        </div>
                      </td>

                      {/* 5. Area & Usage */}
                      <td data-label="Area & Usage">
                        <div className="mch-basis-cell">
                          <div className="mch-basis-top">
                            <span className="mch-land-pill">
                              {r.landArea || '—'} {r.landUnit}
                            </span>
                            <span className="mch-basis-tag">{r.usageBasis}</span>
                          </div>
                          <span className="mch-rate-sub">
                            {formatINR(r.rate)}
                            {r.usageBasis === 'Hourly' && ` / hr (${r.hourlyDuration || 0} hrs)`}
                            {r.usageBasis === 'Daily' && ' / day'}
                            {r.usageBasis === 'Acreage-based' && ' / acre'}
                          </span>
                        </div>
                      </td>

                      {/* 6. Total Charge */}
                      <td data-label="Total Charge">
                        <span className="mch-total-charge-cell">
                          {formatINR(r.totalCharge)}
                        </span>
                      </td>

                      {/* 7. Status */}
                      <td data-label="Status">
                        <span className={`mch-status-pill ${r.status.toLowerCase().replace(/[^a-z]/g, '-')}`}>
                          {t(r.status)}
                        </span>
                      </td>

                      {/* 8. Actions */}
                      <td data-label="Actions" className="mch-td-actions-cell">
                        <div style={{ display: 'inline-flex', justifyContent: 'center' }}>
                          <TableActionMenu
                            items={[
                              {
                                label: t('View Agreement'),
                                icon: 'view',
                                onClick: () => setViewingRental(r)
                              },
                              {
                                label: t('Edit Rental'),
                                icon: 'edit',
                                onClick: () => handleOpenEditRental(r)
                              },
                              {
                                label: t('Delete Rental'),
                                icon: 'delete',
                                danger: true,
                                onClick: () => setDeleteConfirm({ type: 'rental', item: r })
                              }
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Rental Pagination */}
          <div className="mch-table-footer">
            <span className="mch-pagination-info">
              {t('Showing')} <strong>{filteredRentals.length === 0 ? 0 : (rentalPage - 1) * rentalPageSize + 1}</strong> {t('to')}{' '}
              <strong>{Math.min(rentalPage * rentalPageSize, filteredRentals.length)}</strong> {t('of')}{' '}
              <strong>{filteredRentals.length}</strong> {t('rentals')}
            </span>
            <div className="mch-pagination-btns">
              <button
                type="button"
                className="mch-page-btn"
                disabled={rentalPage <= 1}
                onClick={() => setRentalPage((p) => Math.max(1, p - 1))}
              >
                {t('Previous')}
              </button>
              <span className="mch-page-indicator">
                {t('Page')} {rentalPage} {t('of')} {totalRentalPages}
              </span>
              <button
                type="button"
                className="mch-page-btn"
                disabled={rentalPage >= totalRentalPages}
                onClick={() => setRentalPage((p) => Math.min(totalRentalPages, p + 1))}
              >
                {t('Next')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── SCREEN 2: MACHINERY EXPENSES ──────────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {currentScreen === 'expenses' && (
        <section className="mch-panel">
          <div className="mch-toolbar">
            <div className="mch-search-box">
              <Search size={16} className="mch-search-icon" />
              <input
                type="text"
                className="mch-search-input"
                placeholder={t('Search expenses by machine, supplier, expense type, description, voucher...')}
                value={expenseSearchQuery}
                onChange={(e) => {
                  setExpenseSearchQuery(e.target.value);
                  setExpensePage(1);
                }}
              />
              {expenseSearchQuery && (
                <button type="button" className="mch-search-clear" onClick={() => setExpenseSearchQuery('')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="mch-filters-wrap">
              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={expenseTypeFilter}
                  onChange={(e) => {
                    setExpenseTypeFilter(e.target.value);
                    setExpensePage(1);
                  }}
                >
                  <option value="All">{t('All Expense Types')}</option>
                  {EXPENSE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(type)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>

              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={expenseMachineFilter}
                  onChange={(e) => {
                    setExpenseMachineFilter(e.target.value);
                    setExpensePage(1);
                  }}
                >
                  <option value="All">{t('All Machinery')}</option>
                  {machineryList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.machineCode} - {m.machineName}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>
            </div>
          </div>

          <div className="mch-table-responsive">
            <table className="mch-table mch-expenses-table">
              <thead>
                <tr>
                  <th>{t('Voucher & Date')}</th>
                  <th>{t('Machine')}</th>
                  <th>{t('Expense Type')}</th>
                  <th>{t('Supplier / Provider')}</th>
                  <th>{t('Quantity & Unit')}</th>
                  <th>{t('Amount')}</th>
                  <th>{t('Receipt')}</th>
                  <th>{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingExpenses ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '36px' }}>
                      {t('Loading machinery operating expenses...')}
                    </td>
                  </tr>
                ) : currentExpenseItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <div className="mch-empty-icon">
                        <Receipt size={36} />
                      </div>
                      <h3>{t('No expense vouchers found')}</h3>
                      <p>{t('No machinery expense records match your search query or filter options.')}</p>
                      <button className="mch-btn-primary" type="button" onClick={() => handleOpenAddExpense()}>
                        <Plus size={14} /> {t('Record Operating Expense')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  currentExpenseItems.map((e) => (
                    <tr key={e.id}>
                      {/* 1. Voucher & Date */}
                      <td data-label="Voucher & Date">
                        <div className="mch-stack-cell">
                          <span className="mch-code-pill">{e.expenseCode}</span>
                          <span className="mch-item-meta">{formatDate(e.date)}</span>
                        </div>
                      </td>

                      {/* 2. Machine */}
                      <td data-label="Machine">
                        <div className="mch-stack-cell">
                          <span className="mch-cell-strong">{e.machineName}</span>
                          <span className="mch-item-meta">{e.machineCode}</span>
                        </div>
                      </td>

                      {/* 3. Expense Type */}
                      <td data-label="Expense Type">
                        <span className="mch-fuel-badge">
                          {e.expenseType === 'Fuel' && <Fuel size={12} />}
                          {e.expenseType === 'Repair' && <Wrench size={12} />}
                          {e.expenseType === 'Service' && <Settings size={12} />}
                          {e.expenseType === 'Maintenance' && <Wrench size={12} />}
                          {e.expenseType}
                        </span>
                      </td>

                      {/* 4. Supplier */}
                      <td data-label="Supplier / Provider">
                        <span className="mch-supplier-text">
                          {e.supplier || e.operator || 'General Farm Supplier'}
                        </span>
                      </td>

                      {/* 5. Quantity & Unit */}
                      <td data-label="Quantity & Unit">
                        {e.quantity ? `${e.quantity} ${e.unit || ''}` : '—'}
                      </td>

                      {/* 6. Amount */}
                      <td data-label="Amount">
                        <span className="mch-expense-amount">{formatINR(e.amount)}</span>
                      </td>

                      {/* 7. Receipt */}
                      <td data-label="Receipt">
                        {e.receiptPhoto ? (
                          <img
                            src={e.receiptPhoto}
                            alt="Receipt"
                            className="mch-thumb-preview"
                            onClick={() => setLightboxImage(e.receiptPhoto)}
                            title="Click to view receipt bill"
                          />
                        ) : (
                          <span className="mch-item-meta">None</span>
                        )}
                      </td>

                      {/* 8. Actions */}
                      <td data-label="Actions" className="mch-td-actions-cell">
                        <div style={{ display: 'inline-flex', justifyContent: 'center' }}>
                          <TableActionMenu
                            items={[
                              {
                                label: t('View Voucher'),
                                icon: 'view',
                                onClick: () => setViewingExpense(e)
                              },
                              {
                                label: t('Edit Expense'),
                                icon: 'edit',
                                onClick: () => handleOpenEditExpense(e)
                              },
                              {
                                label: t('Delete Expense'),
                                icon: 'delete',
                                danger: true,
                                onClick: () => setDeleteConfirm({ type: 'expense', item: e })
                              }
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Expense Pagination */}
          <div className="mch-table-footer">
            <span className="mch-pagination-info">
              {t('Showing')} <strong>{filteredExpenses.length === 0 ? 0 : (expensePage - 1) * expensePageSize + 1}</strong> {t('to')}{' '}
              <strong>{Math.min(expensePage * expensePageSize, filteredExpenses.length)}</strong> {t('of')}{' '}
              <strong>{filteredExpenses.length}</strong> {t('vouchers')}
            </span>
            <div className="mch-pagination-btns">
              <button
                type="button"
                className="mch-page-btn"
                disabled={expensePage <= 1}
                onClick={() => setExpensePage((p) => Math.max(1, p - 1))}
              >
                {t('Previous')}
              </button>
              <span className="mch-page-indicator">
                {t('Page')} {expensePage} {t('of')} {totalExpensePages}
              </span>
              <button
                type="button"
                className="mch-page-btn"
                disabled={expensePage >= totalExpensePages}
                onClick={() => setExpensePage((p) => Math.min(totalExpensePages, p + 1))}
              >
                {t('Next')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── SCREEN 4: MACHINERY DETAILS (FLEET DIRECTORY) ─────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {currentScreen === 'details' && (
        <section className="mch-panel">
          <div className="mch-toolbar">
            <div className="mch-search-box">
              <Search size={16} className="mch-search-icon" />
              <input
                type="text"
                className="mch-search-input"
                placeholder={t('Search Machinery by name, registration number, code...')}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setMachineryPage(1);
                }}
              />
              {searchQuery && (
                <button type="button" className="mch-search-clear" onClick={() => setSearchQuery('')} aria-label={t('Clear search')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="mch-filters-wrap">
              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setMachineryPage(1);
                  }}
                >
                  <option value="All">{t('All Machine Types')}</option>
                  {machineTypes.map((type) => (
                    <option key={type} value={type}>
                      {t(type)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>

              <div className="mch-select-wrap">
                <select
                  className="mch-select mch-select-filter"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setMachineryPage(1);
                  }}
                >
                  <option value="All">{t('All Statuses')}</option>
                  {MACHINE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(s)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="mch-select-arrow" />
              </div>
            </div>
          </div>

          <div className="mch-table-wrap">
            <table className="mch-table mch-fleet-table">
              <thead>
                <tr>
                  <th
                    className="mch-th-code"
                    onClick={() => handleSort('code')}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                    title={t('Sort by Machine Code')}
                  >
                    {t('CODE')} {sortColumn === 'code' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    className="mch-th-name"
                    onClick={() => handleSort('name')}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                    title={t('Sort by Machine Name')}
                  >
                    {t('MACHINE NAME')} {sortColumn === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th className="mch-th-type">{t('TYPE & REG NO')}</th>
                  <th className="mch-th-date">{t('PURCHASE DATE')}</th>
                  <th
                    className="mch-th-cost"
                    onClick={() => handleSort('cost')}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                    title={t('Sort by Purchase Cost')}
                  >
                    {t('PURCHASE COST')} {sortColumn === 'cost' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th className="mch-th-val">{t('CURRENT VALUE')}</th>
                  <th className="mch-th-status">{t('FUEL & STATUS')}</th>
                  <th className="mch-th-actions">{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingMachinery ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <div className="mch-empty-icon"><Tractor size={32} /></div>
                      <strong>{t('Loading machinery directory...')}</strong>
                      <p>{t('Fetching equipment fleet records...')}</p>
                    </td>
                  </tr>
                ) : currentMachineryItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <div className="mch-empty-icon">
                        <Tractor size={36} />
                      </div>
                      <h3>{t('No machinery records found')}</h3>
                      <p>{t('No agricultural machinery matches your search criteria.')}</p>
                      <button className="mch-btn-primary" type="button" onClick={handleOpenAddMachine}>
                        <Plus size={14} /> {t('Add Machinery Record')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  currentMachineryItems.map((m) => {
                    const MachineryIcon = getMachineryIcon(m.machineType);
                    const FuelIcon = getFuelIcon(m.fuelType);

                    return (
                      <tr key={m.id}>
                        {/* 1. CODE */}
                        <td className="mch-td-code" data-label="Code">
                          <span className="mch-code-badge">{m.machineCode}</span>
                        </td>

                        {/* 2. MACHINE NAME */}
                        <td className="mch-td-name" data-label="Machine Name">
                          <div className="mch-name-cell">
                            <div className="mch-avatar">
                              <MachineryIcon size={20} strokeWidth={1.8} />
                            </div>
                            <div className="mch-name-info">
                              <strong title={m.machineName}>{m.machineName}</strong>
                              {m.modelNumber && m.modelNumber !== m.machineName ? (
                                <span className="mch-name-sub">{m.modelNumber}</span>
                              ) : null}
                            </div>
                          </div>
                        </td>

                        {/* 3. TYPE & REG NO */}
                        <td className="mch-td-type" data-label="Type & Reg No">
                          <div className="mch-stack-cell">
                            <span className="mch-type-tag">{m.machineType || 'Tractor'}</span>
                            <span className={m.registrationNo || m.serialNumber ? 'mch-reg-text' : 'mch-unregistered'}>
                              {m.registrationNo || m.serialNumber || '—'}
                            </span>
                          </div>
                        </td>

                        {/* 4. PURCHASE DATE */}
                        <td className="mch-td-date" data-label="Purchase Date">
                          <span>{formatDate(m.purchaseDate)}</span>
                        </td>

                        {/* 5. PURCHASE COST */}
                        <td className="mch-td-cost" data-label="Purchase Cost">
                          <span className="mch-amount">{formatINR(m.purchaseCost)}</span>
                        </td>

                        {/* 6. CURRENT VALUE */}
                        <td className="mch-td-val" data-label="Current Value">
                          <span className="mch-amount val-amount">{formatINR(m.currentValue)}</span>
                        </td>

                        {/* 7. FUEL & STATUS */}
                        <td className="mch-td-status" data-label="Fuel & Status">
                          <div className="mch-stack-cell">
                            <span className={`mch-status-pill ${String(m.status || 'available').toLowerCase().replace(/[^a-z]/g, '-')}`}>
                              <span className="mch-status-dot" />
                              {t(m.status)}
                            </span>
                            <span className="mch-fuel-mini">
                              <FuelIcon size={12} strokeWidth={1.8} className="mch-fuel-lucide" />
                              <span>{t(m.fuelType || 'Diesel')}</span>
                            </span>
                          </div>
                        </td>

                        {/* 8. ACTIONS */}
                        <td className="mch-td-actions mch-td-actions-cell" data-label="Actions">
                          <div className="mch-actions">
                            <TableActionMenu
                              items={[
                                {
                                  label: t('View Details'),
                                  icon: 'view',
                                  onClick: () => setViewingMachine(m)
                                },
                                {
                                  label: t('Edit Record'),
                                  icon: 'edit',
                                  onClick: () => handleOpenEditMachine(m)
                                },
                                {
                                  label: t('Delete Machinery'),
                                  icon: 'delete',
                                  danger: true,
                                  onClick: () => setDeleteConfirm({ type: 'machine', item: m })
                                }
                              ]}
                            >
                              <EllipsisVertical size={16} strokeWidth={1.8} />
                            </TableActionMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Machinery Pagination */}
          <div className="mch-table-footer">
            <span className="mch-pagination-info">
              {t('Showing')} <strong>{filteredMachinery.length === 0 ? 0 : (machineryPage - 1) * machineryPageSize + 1}</strong> {t('to')}{' '}
              <strong>{Math.min(machineryPage * machineryPageSize, filteredMachinery.length)}</strong> {t('of')}{' '}
              <strong>{filteredMachinery.length}</strong> {t('machines')}
            </span>
            <div className="mch-pagination-btns">
              <button
                type="button"
                className="mch-page-btn"
                disabled={machineryPage <= 1}
                onClick={() => setMachineryPage((p) => Math.max(1, p - 1))}
              >
                {t('Previous')}
              </button>
              <span className="mch-page-indicator">
                {t('Page')} {machineryPage} {t('of')} {totalMachineryPages}
              </span>
              <button
                type="button"
                className="mch-page-btn"
                disabled={machineryPage >= totalMachineryPages}
                onClick={() => setMachineryPage((p) => Math.min(totalMachineryPages, p + 1))}
              >
                {t('Next')}
              </button>
            </div>
          </div>
        </section>
      )}
        </>
      )}

      {/* ── SCREEN: FLEET ROI & PROFITABILITY ────────────────────────────── */}
      {currentScreen === 'roi' && (
        <section className="mch-table-card">
          <div className="mch-table-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ margin: 0 }}>{t('Fleet ROI & Maintenance Analysis')}</h3>
              {summaryData && (
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#64748b' }}>
                  {t('Purchase Cost')}: <strong>{formatINR(summaryData.totalPurchaseCost)}</strong> •{' '}
                  {t('Current Value')}: <strong>{formatINR(summaryData.totalCurrentValue)}</strong> •{' '}
                  {t('Rental Revenue')}: <strong>{formatINR(summaryData.totalRentalRevenue)}</strong> •{' '}
                  {t('Operating Expenses')}: <strong>{formatINR(summaryData.totalExpenseAmount)}</strong>
                </p>
              )}
            </div>
            <button type="button" className="mch-btn-secondary" onClick={fetchSummaryAndRoi} disabled={loadingRoi}>
              {loadingRoi ? t('Refreshing...') : t('Refresh ROI')}
            </button>
          </div>
          <div className="mch-table-wrap">
            <table className="mch-table">
              <thead>
                <tr>
                  <th>{t('CODE')}</th>
                  <th>{t('MACHINE')}</th>
                  <th>{t('PURCHASE COST')}</th>
                  <th>{t('CURRENT VALUE')}</th>
                  <th>{t('RENTAL REVENUE')}</th>
                  <th>{t('MAINTENANCE / EXPENSES')}</th>
                  <th>{t('MAINT. TO COST %')}</th>
                  <th>{t('ESTIMATED NET VALUE')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingRoi ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <strong>{t('Loading Fleet ROI metrics...')}</strong>
                    </td>
                  </tr>
                ) : roiList.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="mch-empty-state">
                      <strong>{t('No machinery ROI records available')}</strong>
                    </td>
                  </tr>
                ) : (
                  roiList.map((row) => (
                    <tr key={row.id}>
                      <td><span className="mch-code-badge">{row.machineCode}</span></td>
                      <td>
                        <strong>{row.machineName}</strong>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{t(row.machineType)} • {t(row.status)}</div>
                      </td>
                      <td><span className="mch-amount">{formatINR(row.purchaseCost)}</span></td>
                      <td><span className="mch-amount">{formatINR(row.currentValue)}</span></td>
                      <td><span className="mch-amount" style={{ color: '#15803d', fontWeight: 600 }}>{formatINR(row.totalRentalRevenue || 0)}</span></td>
                      <td>
                        <span className="mch-amount" style={{ color: '#b45309' }}>{formatINR(row.totalMaintenanceCost || 0)}</span>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{row.expenseCount || 0} {t('entries')}</div>
                      </td>
                      <td>{Number(row.maintenanceToCostRatio || 0).toFixed(2)}%</td>
                      <td><span className="mch-amount val-amount">{formatINR(row.estimatedNetValue || 0)}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 1: ADD / EDIT MACHINERY RECORD ──────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {isMachineFormOpen && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '740px' }}>
            <div className="mch-modal-header">
              <h3>{editingMachine ? t('Edit Machinery Record') : t('Add New Agricultural Machinery')}</h3>
              <button type="button" className="mch-modal-close" onClick={() => setIsMachineFormOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form className="mch-form" onSubmit={handleSaveMachine} noValidate>
              <div className="mch-modal-body">
                {(() => {
                  const isDroneForm = isDroneType(machineFormData.machineType);
                  const samplePhotoValues = new Set(Object.values(SAMPLE_PHOTOS));
                  return (
                    <div className="mch-form-grid">
                      {/* Machine Name */}
                      <div className="mch-field">
                        <label className="mch-label">{isDroneForm ? t('Drone Name / Model') : t('Machine Name')} <span className="mch-req">*</span></label>
                        <input
                          type="text"
                          placeholder={isDroneForm ? 'e.g. DJI Agras T40 Drone' : 'e.g. Mahindra 575 DI Tractor'}
                          value={machineFormData.machineName}
                          onChange={(e) => {
                            setMachineFormData({ ...machineFormData, machineName: e.target.value });
                            if (machineFormErrors.machineName) setMachineFormErrors((p) => ({ ...p, machineName: null }));
                          }}
                          className={`mch-input ${machineFormErrors.machineName ? 'mch-input-invalid' : ''}`}
                        />
                        {machineFormErrors.machineName ? (
                          <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.machineName}</span>
                        ) : (
                          <span className="mch-field-hint">{isDroneForm ? t('Drone name or model identifier') : t('Unique farm asset name or model')}</span>
                        )}
                      </div>

                      {/* Machine Type */}
                      <div className="mch-field">
                        <div className="mch-label-row">
                          <label className="mch-label">{t('Machine Type')} <span className="mch-req">*</span></label>
                          <button
                            type="button"
                            className="mch-link-btn"
                            onClick={() => setShowAddTypeInput(!showAddTypeInput)}
                          >
                            {showAddTypeInput ? t('Cancel') : `+ ${t('Add Custom Type')}`}
                          </button>
                        </div>

                        {!showAddTypeInput ? (
                          <div className="mch-select-wrap">
                            <select
                              className={`mch-select ${machineFormErrors.machineType ? 'mch-input-invalid' : ''}`}
                              value={machineFormData.machineType}
                              onChange={(e) => {
                                const nextType = e.target.value;
                                const nextIsDrone = isDroneType(nextType);
                                setMachineFormData((prev) => {
                                  const hasOnlySamplePhoto =
                                    !prev.photos?.length ||
                                    (prev.photos.length === 1 && samplePhotoValues.has(prev.photos[0]));
                                  return {
                                    ...prev,
                                    machineType: nextType,
                                    fuelType:
                                      nextIsDrone && (prev.fuelType === 'Diesel' || prev.fuelType === 'PTO Driven')
                                        ? 'Battery / Electric'
                                        : prev.fuelType,
                                    photos: hasOnlySamplePhoto ? [getDefaultPhotoForType(nextType)] : prev.photos
                                  };
                                });
                                if (machineFormErrors.machineType) setMachineFormErrors((p) => ({ ...p, machineType: null }));
                              }}
                            >
                              {machineTypes.map((type) => (
                                <option key={type} value={type}>
                                  {t(type)}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={14} className="mch-select-arrow" />
                          </div>
                        ) : (
                          <div className="mch-custom-type-row">
                            <input
                              type="text"
                              className="mch-input"
                              placeholder="e.g. Laser Land Leveler"
                              value={newCustomType}
                              onChange={(e) => setNewCustomType(e.target.value)}
                              autoFocus
                            />
                            <button type="button" className="mch-btn-primary" onClick={handleAddCustomType} style={{ padding: '0 14px', height: '42px', whiteSpace: 'nowrap' }}>
                              {t('Add')}
                            </button>
                          </div>
                        )}
                        {machineFormErrors.machineType ? (
                          <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.machineType}</span>
                        ) : (
                          <span className="mch-field-hint">{t('Select agriculture machinery category')}</span>
                        )}
                      </div>

                      {/* Registration Number (hidden for drones; drones use Drone Identifier / Serial No) */}
                      {!isDroneForm && (
                        <div className="mch-field">
                          <label className="mch-label">{t('Registration Number')}</label>
                          <input
                            type="text"
                            className="mch-input"
                            placeholder="e.g. AP 16 CZ 4521"
                            value={machineFormData.registrationNo}
                            onChange={(e) => setMachineFormData({ ...machineFormData, registrationNo: e.target.value.toUpperCase() })}
                          />
                          <span className="mch-field-hint">{t('RTO registration or internal code')}</span>
                        </div>
                      )}

                  {/* Status */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Operational Status')} <span className="mch-req">*</span></label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={machineFormData.status}
                        onChange={(e) => setMachineFormData({ ...machineFormData, status: e.target.value })}
                      >
                        {MACHINE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {t(s)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                    <span className="mch-field-hint">{t('Current equipment operational availability')}</span>
                  </div>

                  {/* Purchase Date */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Purchase Date')} <span className="mch-req">*</span></label>
                    <input
                      type="date"
                      value={machineFormData.purchaseDate}
                      onChange={(e) => {
                        setMachineFormData({ ...machineFormData, purchaseDate: e.target.value });
                        if (machineFormErrors.purchaseDate) setMachineFormErrors((p) => ({ ...p, purchaseDate: null }));
                      }}
                      className={`mch-input ${machineFormErrors.purchaseDate ? 'mch-input-invalid' : ''}`}
                    />
                    {machineFormErrors.purchaseDate && <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.purchaseDate}</span>}
                  </div>

                  {/* Fuel Type */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Fuel / Power Source')}</label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={machineFormData.fuelType}
                        onChange={(e) => setMachineFormData({ ...machineFormData, fuelType: e.target.value })}
                      >
                        {SEED_LOOKUPS.fuelTypes.map((f) => (
                          <option key={f} value={f}>
                            {t(f)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                    <span className="mch-field-hint">{isDroneForm ? t('Battery / Electric, Hybrid, Solar') : t('Diesel, Petrol, Electric, PTO, Manual')}</span>
                  </div>

                  {/* Purchase Cost */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Purchase Cost (₹)')} <span className="mch-req">*</span></label>
                    <input
                      type="number"
                      placeholder="0.00"
                      value={machineFormData.purchaseCost}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMachineFormData({
                          ...machineFormData,
                          purchaseCost: val,
                          currentValue: machineFormData.currentValue === '' ? val : machineFormData.currentValue
                        });
                        if (machineFormErrors.purchaseCost) setMachineFormErrors((p) => ({ ...p, purchaseCost: null }));
                      }}
                      className={`mch-input ${machineFormErrors.purchaseCost ? 'mch-input-invalid' : ''}`}
                    />
                    {machineFormErrors.purchaseCost && <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.purchaseCost}</span>}
                  </div>

                  {/* Current Value */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Current Book Value (₹)')}</label>
                    <input
                      type="number"
                      placeholder="0.00"
                      value={machineFormData.currentValue}
                      onChange={(e) => {
                        setMachineFormData({ ...machineFormData, currentValue: e.target.value });
                        if (machineFormErrors.currentValue) setMachineFormErrors((p) => ({ ...p, currentValue: null }));
                      }}
                      className={`mch-input ${machineFormErrors.currentValue ? 'mch-input-invalid' : ''}`}
                    />
                    {machineFormErrors.currentValue && <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.currentValue}</span>}
                  </div>

                  {/* Model Number */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Model Number / Spec')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={isDroneForm ? 'e.g. Agras T40 (40L)' : 'e.g. 575 DI (45 HP)'}
                      value={machineFormData.modelNumber}
                      onChange={(e) => setMachineFormData({ ...machineFormData, modelNumber: e.target.value })}
                    />
                    <span className="mch-field-hint">{isDroneForm ? t('Drone model or payload specification') : t('Engine horsepower or implement model')}</span>
                  </div>

                  {/* Manufacturer */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Manufacturer / Brand')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={isDroneForm ? 'e.g. DJI Agriculture' : 'e.g. Mahindra & Mahindra'}
                      value={machineFormData.manufacturer}
                      onChange={(e) => setMachineFormData({ ...machineFormData, manufacturer: e.target.value })}
                    />
                    <span className="mch-field-hint">{t('OEM manufacturer or brand')}</span>
                  </div>

                  {isDroneForm && (
                    <>
                      <div className="mch-field">
                        <label className="mch-label">{t('Drone Identifier / Serial No')}</label>
                        <input
                          type="text"
                          className="mch-input"
                          placeholder="e.g. AGT40-2025-008"
                          value={machineFormData.serialNumber}
                          onChange={(e) => setMachineFormData({ ...machineFormData, serialNumber: e.target.value })}
                        />
                        <span className="mch-field-hint">{t('UIN, registration ID, or serial number')}</span>
                      </div>
                      <div className="mch-field">
                        <label className="mch-label">{t('Tank Capacity (Litres)')}</label>
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          className={`mch-input ${machineFormErrors.tankCapacityLitres ? 'mch-input-invalid' : ''}`}
                          placeholder="e.g. 40"
                          value={machineFormData.tankCapacityLitres}
                          onChange={(e) => setMachineFormData({ ...machineFormData, tankCapacityLitres: e.target.value })}
                        />
                        {machineFormErrors.tankCapacityLitres && <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.tankCapacityLitres}</span>}
                      </div>
                      <div className="mch-field">
                        <label className="mch-label">{t('Battery Capacity')}</label>
                        <input
                          type="text"
                          className="mch-input"
                          placeholder="e.g. 30000 mAh"
                          value={machineFormData.batteryCapacity}
                          onChange={(e) => setMachineFormData({ ...machineFormData, batteryCapacity: e.target.value })}
                        />
                      </div>
                      <div className="mch-field">
                        <label className="mch-label">{t('Number of Batteries')}</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className={`mch-input ${machineFormErrors.numberOfBatteries ? 'mch-input-invalid' : ''}`}
                          placeholder="e.g. 2"
                          value={machineFormData.numberOfBatteries}
                          onChange={(e) => setMachineFormData({ ...machineFormData, numberOfBatteries: e.target.value })}
                        />
                        {machineFormErrors.numberOfBatteries && <span className="mch-field-error"><AlertTriangle size={12} /> {machineFormErrors.numberOfBatteries}</span>}
                      </div>
                      <div className="mch-field">
                        <label className="mch-label">{t('Warranty Expiry Date')}</label>
                        <input
                          type="date"
                          className="mch-input"
                          value={machineFormData.warrantyExpiryDate}
                          onChange={(e) => setMachineFormData({ ...machineFormData, warrantyExpiryDate: e.target.value })}
                        />
                      </div>
                    </>
                  )}

                  {/* Machine Photos */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Machine Photos')}</label>
                    <div className="mch-photo-upload-container">
                      <div className="mch-photo-upload-btn-wrap">
                        <label className="mch-photo-upload-label">
                          <Plus size={14} /> {t('Upload Photos')}
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="mch-photo-file-input"
                            onChange={(e) => handlePhotoUpload(e, 'machine')}
                          />
                        </label>
                        <span className="mch-field-hint">
                          {t('Upload front, side, or implement photos (JPEG, PNG, WebP)')}
                        </span>
                      </div>

                      {machineFormData.photos?.length > 0 && (
                        <div className="mch-photo-grid">
                          {machineFormData.photos.map((src, idx) => (
                            <div key={idx} className="mch-photo-item">
                              <img src={src} alt="" onClick={() => setLightboxImage(src)} />
                              <button
                                type="button"
                                className="mch-photo-remove"
                                onClick={() => removePhoto(idx, 'machine')}
                                title={t('Remove photo')}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Operator & Payment Info */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Operator / Driver')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={t('e.g. Ramesh')}
                      value={expenseFormData.operator || ''}
                      onChange={(e) => setExpenseFormData({ ...expenseFormData, operator: e.target.value })}
                    />
                  </div>

                  <div className="mch-field">
                    <label className="mch-label">{t('Payment Mode & Status')}</label>
                    <div className="mch-input-group">
                      <select
                        value={expenseFormData.paymentMode || 'Cash'}
                        onChange={(e) => {
                          const mode = e.target.value;
                          setExpenseFormData({
                            ...expenseFormData,
                            paymentMode: mode,
                            bankAccountId: mode === 'Cash' ? '' : expenseFormData.bankAccountId,
                            cashAccountId: mode === 'Cash' ? expenseFormData.cashAccountId : ''
                          });
                        }}
                      >
                        <option value="Cash">{t('Cash')}</option>
                        <option value="UPI">{t('UPI')}</option>
                        <option value="Bank Transfer">{t('Bank Transfer')}</option>
                        <option value="Card">{t('Card')}</option>
                      </select>
                      <div className="mch-input-group-divider" />
                      <select
                        value={expenseFormData.paymentStatus || 'Paid'}
                        onChange={(e) => setExpenseFormData({ ...expenseFormData, paymentStatus: e.target.value })}
                      >
                        <option value="Paid">{t('Paid')}</option>
                        <option value="Pending">{t('Pending')}</option>
                      </select>
                    </div>
                  </div>

                  {expenseFormData.paymentStatus !== 'Pending' && (
                    expenseFormData.paymentMode === 'Cash' ? (
                      <div className="mch-field">
                        <label className="mch-label">{t('Cash Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.cashAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, cashAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Cash Account --')}</option>
                            {cashAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.accountName || acc.name || `Cash #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    ) : (
                      <div className="mch-field">
                        <label className="mch-label">{t('Bank Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.bankAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, bankAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Bank Account --')}</option>
                            {bankAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.bankName || acc.accountName || `Bank #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    )
                  )}

                  {/* Notes */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Notes & Maintenance Guidelines')}</label>
                    <textarea
                      rows="3"
                      className="mch-textarea"
                      placeholder={t('Operational instructions, implement compatibility, service schedule...')}
                      value={machineFormData.notes}
                      onChange={(e) => setMachineFormData({ ...machineFormData, notes: e.target.value })}
                    />
                  </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mch-modal-footer">
                <button type="button" className="mch-btn-secondary" onClick={() => setIsMachineFormOpen(false)}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="mch-btn-primary" disabled={saving}>
                  {saving ? t('Saving...') : (editingMachine ? t('Save Changes') : t('Create Machinery Record'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 3: ADD / EDIT MACHINERY EXPENSES ────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {isExpenseModalOpen && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '740px' }}>
            <div className="mch-modal-header">
              <h3>{editingExpense ? t('Edit Machinery Expense Voucher') : t('Record Machinery Operating Expense')}</h3>
              <button type="button" className="mch-modal-close" onClick={() => setIsExpenseModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form className="mch-form" onSubmit={handleSaveExpense} noValidate>
              <div className="mch-modal-body">
                <div className="mch-form-grid">
                  {/* Machine */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Machine Linked')} <span className="mch-req">*</span></label>
                    <div className="mch-select-wrap">
                      <select
                        className={`mch-select ${expenseFormErrors.machineryId ? 'mch-input-invalid' : ''}`}
                        value={expenseFormData.machineryId}
                        onChange={(e) => {
                          setExpenseFormData({ ...expenseFormData, machineryId: e.target.value });
                          if (expenseFormErrors.machineryId) setExpenseFormErrors((p) => ({ ...p, machineryId: null }));
                        }}
                      >
                        <option value="">-- {t('Choose Machine')} --</option>
                        {machineryList.map((m) => (
                          <option key={m.id} value={m.id}>
                            [{m.machineCode}] {m.machineName} ({m.machineType})
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                    {expenseFormErrors.machineryId && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {expenseFormErrors.machineryId}</span>
                    )}
                  </div>

                  {/* Expense Type */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Expense Type')} <span className="mch-req">*</span></label>
                    <div className="mch-select-wrap">
                      <select
                        className="mch-select"
                        value={expenseFormData.expenseType}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpenseFormData({
                            ...expenseFormData,
                            expenseType: val,
                            unit: val === 'Fuel' ? 'Litres' : expenseFormData.unit
                          });
                        }}
                      >
                        {EXPENSE_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {t(type)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="mch-select-arrow" />
                    </div>
                  </div>

                  {/* Expense Date */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Expense Date')} <span className="mch-req">*</span></label>
                    <input
                      type="date"
                      value={expenseFormData.date}
                      onChange={(e) => {
                        setExpenseFormData({ ...expenseFormData, date: e.target.value });
                        if (expenseFormErrors.date) setExpenseFormErrors((p) => ({ ...p, date: null }));
                      }}
                      className={`mch-input ${expenseFormErrors.date ? 'mch-input-invalid' : ''}`}
                    />
                    {expenseFormErrors.date && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {expenseFormErrors.date}</span>
                    )}
                  </div>

                  {/* Amount */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Amount (₹)')} <span className="mch-req">*</span></label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={expenseFormData.amount}
                      onChange={(e) => {
                        setExpenseFormData({ ...expenseFormData, amount: e.target.value });
                        if (expenseFormErrors.amount) setExpenseFormErrors((p) => ({ ...p, amount: null }));
                      }}
                      className={`mch-input ${expenseFormErrors.amount ? 'mch-input-invalid' : ''}`}
                    />
                    {expenseFormErrors.amount && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {expenseFormErrors.amount}</span>
                    )}
                  </div>

                  {/* Quantity & Unit in clean grouped control */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Quantity & Unit (When relevant)')}</label>
                    <div className="mch-input-group">
                      <input
                        type="number"
                        step="0.1"
                        placeholder={t('Quantity')}
                        className={expenseFormErrors.quantity ? 'mch-input-invalid' : ''}
                        value={expenseFormData.quantity}
                        onChange={(e) => {
                          setExpenseFormData({ ...expenseFormData, quantity: e.target.value });
                          if (expenseFormErrors.quantity) setExpenseFormErrors((p) => ({ ...p, quantity: null }));
                        }}
                      />
                      <div className="mch-input-group-divider" />
                      <input
                        type="text"
                        placeholder={t('Unit (Litres, Sets, Pcs)')}
                        value={expenseFormData.unit}
                        onChange={(e) => setExpenseFormData({ ...expenseFormData, unit: e.target.value })}
                      />
                    </div>
                    {expenseFormErrors.quantity && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {expenseFormErrors.quantity}</span>
                    )}
                  </div>

                  {/* Supplier or Service Provider */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Supplier or Service Provider')}</label>
                    <input
                      type="text"
                      list="supplier-options"
                      className="mch-input"
                      placeholder="e.g. HPCL Petrol Pump, Srinivas Workshop"
                      value={expenseFormData.supplier}
                      onChange={(e) => setExpenseFormData({ ...expenseFormData, supplier: e.target.value })}
                    />
                    <datalist id="supplier-options">
                      {registeredSuppliers.map((s) => (
                        <option key={s.id || s.supplierCode} value={s.supplierName || s.name} />
                      ))}
                    </datalist>
                    <span className="mch-field-hint">{t('Service center, workshop, or fuel station')}</span>
                  </div>

                  {/* Description or Reason */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Description or Reason')} <span className="mch-req">*</span></label>
                    <input
                      type="text"
                      placeholder={t('e.g. 40L Diesel refill for paddy field ploughing')}
                      value={expenseFormData.description}
                      onChange={(e) => {
                        setExpenseFormData({ ...expenseFormData, description: e.target.value });
                        if (expenseFormErrors.description) setExpenseFormErrors((p) => ({ ...p, description: null }));
                      }}
                      className={`mch-input ${expenseFormErrors.description ? 'mch-input-invalid' : ''}`}
                    />
                    {expenseFormErrors.description && (
                      <span className="mch-field-error"><AlertTriangle size={12} /> {expenseFormErrors.description}</span>
                    )}
                  </div>

                  {/* Receipt or Bill Photo */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Receipt or Bill Photo')}</label>
                    <div className="mch-photo-upload-container">
                      <label className="mch-photo-upload-label">
                        <Plus size={14} /> {t('Upload Receipt Bill')}
                        <input
                          type="file"
                          accept="image/*"
                          className="mch-photo-file-input"
                          onChange={(e) => handlePhotoUpload(e, 'expense-receipt')}
                        />
                      </label>
                      {expenseFormData.receiptPhoto && (
                        <div className="mch-photo-item">
                          <img
                            src={expenseFormData.receiptPhoto}
                            alt="Receipt"
                            onClick={() => setLightboxImage(expenseFormData.receiptPhoto)}
                          />
                          <button
                            type="button"
                            className="mch-photo-remove"
                            onClick={() => removePhoto(0, 'expense-receipt')}
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Additional Photos */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Additional Photos (Replaced parts, etc.)')}</label>
                    <div className="mch-photo-upload-container">
                      <label className="mch-photo-upload-label">
                        <Plus size={14} /> {t('Add Part Photos')}
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="mch-photo-file-input"
                          onChange={(e) => handlePhotoUpload(e, 'expense-additional')}
                        />
                      </label>
                      {expenseFormData.additionalPhotos?.length > 0 && (
                        <div className="mch-photo-grid">
                          {expenseFormData.additionalPhotos.map((src, idx) => (
                            <div key={idx} className="mch-photo-item">
                              <img src={src} alt="" onClick={() => setLightboxImage(src)} />
                              <button
                                type="button"
                                className="mch-photo-remove"
                                onClick={() => removePhoto(idx, 'expense-additional')}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Operator & Payment Info */}
                  <div className="mch-field">
                    <label className="mch-label">{t('Operator / Driver')}</label>
                    <input
                      type="text"
                      className="mch-input"
                      placeholder={t('e.g. Ramesh')}
                      value={expenseFormData.operator || ''}
                      onChange={(e) => setExpenseFormData({ ...expenseFormData, operator: e.target.value })}
                    />
                  </div>

                  <div className="mch-field">
                    <label className="mch-label">{t('Payment Mode & Status')}</label>
                    <div className="mch-input-group">
                      <select
                        value={expenseFormData.paymentMode || 'Cash'}
                        onChange={(e) => {
                          const mode = e.target.value;
                          setExpenseFormData({
                            ...expenseFormData,
                            paymentMode: mode,
                            bankAccountId: mode === 'Cash' ? '' : expenseFormData.bankAccountId,
                            cashAccountId: mode === 'Cash' ? expenseFormData.cashAccountId : ''
                          });
                        }}
                      >
                        <option value="Cash">{t('Cash')}</option>
                        <option value="UPI">{t('UPI')}</option>
                        <option value="Bank Transfer">{t('Bank Transfer')}</option>
                        <option value="Card">{t('Card')}</option>
                      </select>
                      <div className="mch-input-group-divider" />
                      <select
                        value={expenseFormData.paymentStatus || 'Paid'}
                        onChange={(e) => setExpenseFormData({ ...expenseFormData, paymentStatus: e.target.value })}
                      >
                        <option value="Paid">{t('Paid')}</option>
                        <option value="Pending">{t('Pending')}</option>
                      </select>
                    </div>
                  </div>

                  {expenseFormData.paymentStatus !== 'Pending' && (
                    expenseFormData.paymentMode === 'Cash' ? (
                      <div className="mch-field">
                        <label className="mch-label">{t('Cash Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.cashAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, cashAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Cash Account --')}</option>
                            {cashAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.accountName || acc.name || `Cash #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    ) : (
                      <div className="mch-field">
                        <label className="mch-label">{t('Bank Account')}</label>
                        <div className="mch-select-wrap">
                          <select
                            className="mch-select"
                            value={expenseFormData.bankAccountId || ''}
                            onChange={(e) => setExpenseFormData({ ...expenseFormData, bankAccountId: e.target.value })}
                          >
                            <option value="">{t('-- Optional: Select Bank Account --')}</option>
                            {bankAccounts.map((acc) => (
                              <option key={acc.id} value={String(acc.id)}>
                                {acc.bankName || acc.accountName || `Bank #${acc.id}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} className="mch-select-arrow" />
                        </div>
                      </div>
                    )
                  )}

                  {/* Notes */}
                  <div className="mch-field full">
                    <label className="mch-label">{t('Notes & Invoice Reference')}</label>
                    <textarea
                      rows="3"
                      className="mch-textarea"
                      placeholder={t('Invoice #, warranty terms, technician contact number...')}
                      value={expenseFormData.notes}
                      onChange={(e) => setExpenseFormData({ ...expenseFormData, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="mch-modal-footer">
                <button type="button" className="mch-btn-secondary" onClick={() => setIsExpenseModalOpen(false)}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="mch-btn-primary" disabled={saving}>
                  {saving ? t('Saving...') : (editingExpense ? t('Save Voucher') : t('Record Operating Expense'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 4: VIEW MACHINE DETAILS & HISTORY ───────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {viewingMachine && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '780px' }}>
            <div className="mch-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="mch-code-pill">{viewingMachine.machineCode}</span>
                <h3 style={{ margin: 0 }}>{viewingMachine.machineName}</h3>
                <span className={`mch-status-pill ${viewingMachine.status.toLowerCase().replace(/[^a-z]/g, '-')}`}>
                  {t(viewingMachine.status)}
                </span>
              </div>
              <button type="button" className="mch-modal-close" onClick={() => setViewingMachine(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="mch-modal-body">
              {/* Photo Showcase */}
              {viewingMachine.photos?.length > 0 && (
                <div style={{ marginBottom: '18px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    {t('Machine Photos')}
                  </label>
                  <div className="mch-photo-grid" style={{ marginTop: '6px' }}>
                    {viewingMachine.photos.map((p, idx) => (
                      <div key={idx} className="mch-photo-item" style={{ width: '84px', height: '84px' }}>
                        <img src={p} alt="" onClick={() => setLightboxImage(p)} title={t('Click to enlarge')} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Spec Grid */}
              <div className="mch-detail-grid">
                <div>
                  <span className="mch-detail-label">{t('Machine Type')}</span>
                  <span className="mch-detail-val">{t(viewingMachine.machineType)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{isDroneType(viewingMachine.machineType) ? t('Drone Identifier / Serial No') : t('Registration Number')}</span>
                  <span className="mch-detail-val">
                    {isDroneType(viewingMachine.machineType)
                      ? (viewingMachine.serialNumber || viewingMachine.registrationNo || '—')
                      : (viewingMachine.registrationNo || t('Unregistered'))}
                  </span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Fuel / Power')}</span>
                  <span className="mch-detail-val">{t(viewingMachine.fuelType)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Purchase Date')}</span>
                  <span className="mch-detail-val">{formatDate(viewingMachine.purchaseDate)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Purchase Cost')}</span>
                  <span className="mch-detail-val">{formatINR(viewingMachine.purchaseCost)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Current Book Value')}</span>
                  <span className="mch-detail-val" style={{ color: '#166534', fontWeight: 700 }}>
                    {formatINR(viewingMachine.currentValue)}
                  </span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Model Number')}</span>
                  <span className="mch-detail-val">{viewingMachine.modelNumber || t('Standard')}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Manufacturer')}</span>
                  <span className="mch-detail-val">{viewingMachine.manufacturer || 'OEM'}</span>
                </div>
                {isDroneType(viewingMachine.machineType) && (
                  <>
                    <div>
                      <span className="mch-detail-label">{t('Tank Capacity')}</span>
                      <span className="mch-detail-val">{viewingMachine.tankCapacityLitres != null ? `${viewingMachine.tankCapacityLitres} litres` : '—'}</span>
                    </div>
                    <div>
                      <span className="mch-detail-label">{t('Battery Capacity')}</span>
                      <span className="mch-detail-val">{viewingMachine.batteryCapacity || '—'}</span>
                    </div>
                    <div>
                      <span className="mch-detail-label">{t('Number of Batteries')}</span>
                      <span className="mch-detail-val">{viewingMachine.numberOfBatteries ?? '—'}</span>
                    </div>
                    <div>
                      <span className="mch-detail-label">{t('Warranty Expiry Date')}</span>
                      <span className="mch-detail-val">{formatDate(viewingMachine.warrantyExpiryDate)}</span>
                    </div>
                  </>
                )}
              </div>

              {viewingMachine.notes && (
                <div style={{ marginTop: '16px', background: '#f8fafc', padding: '12px 14px', borderRadius: '8px', fontSize: '12.5px' }}>
                  <strong>{t('Notes & Specifications')}:</strong>
                  <p style={{ margin: '4px 0 0', color: '#475569' }}>{viewingMachine.notes}</p>
                </div>
              )}

              {/* Quick Actions inside View Modal */}
              <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="mch-btn-secondary"
                  onClick={() => {
                    setViewingMachine(null);
                    handleOpenAddRental(viewingMachine.id);
                  }}
                >
                  <Calendar size={14} /> {t('Book Rental For This Machine')}
                </button>
                <button
                  type="button"
                  className="mch-btn-secondary"
                  onClick={() => {
                    setViewingMachine(null);
                    handleOpenAddExpense(viewingMachine.id);
                  }}
                >
                  <Receipt size={14} /> {t('Log Operating Expense')}
                </button>
              </div>
            </div>

            <div className="mch-modal-footer">
              <button
                type="button"
                className="mch-btn-secondary"
                onClick={() => {
                  setViewingMachine(null);
                  handleOpenEditMachine(viewingMachine);
                }}
              >
                <Pencil size={14} /> {t('Edit Machine')}
              </button>
              <button type="button" className="mch-btn-primary" onClick={() => setViewingMachine(null)}>
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 5: VIEW RENTAL DETAILS & AGREEMENT ──────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {viewingRental && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '720px' }}>
            <div className="mch-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="mch-code-pill">{viewingRental.rentalCode}</span>
                <h3 style={{ margin: 0 }}>{t('Rental Details & Agreement')}</h3>
                <span className={`mch-status-pill ${viewingRental.status.toLowerCase().replace(/[^a-z]/g, '-')}`}>
                  {t(viewingRental.status)}
                </span>
              </div>
              <button type="button" className="mch-modal-close" onClick={() => setViewingRental(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="mch-modal-body">
              <div className="mch-detail-grid">
                <div>
                  <span className="mch-detail-label">{t('Farmer Name')}</span>
                  <span className="mch-detail-val">{viewingRental.farmerName}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Farmer Contact')}</span>
                  <span className="mch-detail-val">{viewingRental.farmerContact || '—'}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Machine Assigned')}</span>
                  <span className="mch-detail-val">
                    {viewingRental.machineName} ({viewingRental.machineCode})
                  </span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Land Area')}</span>
                  <span className="mch-detail-val">{viewingRental.landArea || '—'} {viewingRental.landUnit}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Start Date & Time')}</span>
                  <span className="mch-detail-val">{formatDateTime(viewingRental.startDateTime)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('End Date & Time')}</span>
                  <span className="mch-detail-val">{formatDateTime(viewingRental.endDateTime)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Usage Basis')}</span>
                  <span className="mch-detail-val">{t(viewingRental.usageBasis)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Rate Applied')}</span>
                  <span className="mch-detail-val">{formatINR(viewingRental.rate)}</span>
                </div>
              </div>

              {/* Billing Summary */}
              <div className="mch-calc-summary-box" style={{ marginTop: '16px' }}>
                <div className="mch-calc-item">
                  <span className="mch-calc-label">{t('Usage Duration')}</span>
                  <span className="mch-calc-val">
                    {viewingRental.usageBasis === 'Hourly' ? `${viewingRental.hourlyDuration || 0} ${t('Hours')}` : t(viewingRental.usageBasis)}
                  </span>
                </div>
                <div className="mch-calc-item">
                  <span className="mch-calc-label">{t('Total Rental Charge')}</span>
                  <span className="mch-calc-val" style={{ color: '#15803d', fontSize: '19px' }}>
                    {formatINR(viewingRental.totalCharge)}
                  </span>
                </div>
              </div>

              {viewingRental.purpose && (
                <div style={{ marginTop: '12px', fontSize: '12.5px' }}>
                  <strong>{t('Rental Purpose')}:</strong> {viewingRental.purpose}
                </div>
              )}

              {viewingRental.notes && (
                <div style={{ marginTop: '8px', fontSize: '12.5px', color: '#475569' }}>
                  <strong>{t('Notes & Terms')}:</strong> {viewingRental.notes}
                </div>
              )}

              {/* Handover photos */}
              {viewingRental.photos?.length > 0 && (
                <div style={{ marginTop: '16px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    {t('Condition & Handover Photos')}
                  </label>
                  <div className="mch-photo-grid" style={{ marginTop: '6px' }}>
                    {viewingRental.photos.map((p, idx) => (
                      <div key={idx} className="mch-photo-item" style={{ width: '80px', height: '80px' }}>
                        <img src={p} alt="" onClick={() => setLightboxImage(p)} title={t('Click to view full photo')} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mch-modal-footer">
              <button
                type="button"
                className="mch-btn-secondary"
                onClick={() => {
                  setViewingRental(null);
                  handleOpenEditRental(viewingRental);
                }}
              >
                <Pencil size={14} /> {t('Edit Rental')}
              </button>
              <button type="button" className="mch-btn-primary" onClick={() => setViewingRental(null)}>
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 6: VIEW EXPENSE VOUCHER ─────────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {viewingExpense && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '640px' }}>
            <div className="mch-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="mch-code-pill">{viewingExpense.expenseCode}</span>
                <h3 style={{ margin: 0 }}>{t('Machinery Expense Voucher')}</h3>
              </div>
              <button type="button" className="mch-modal-close" onClick={() => setViewingExpense(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="mch-modal-body">
              <div className="mch-detail-grid">
                <div>
                  <span className="mch-detail-label">{t('Machine')}</span>
                  <span className="mch-detail-val">{viewingExpense.machineName} ({viewingExpense.machineCode})</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Expense Type')}</span>
                  <span className="mch-detail-val">{t(viewingExpense.expenseType)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Date')}</span>
                  <span className="mch-detail-val">{formatDate(viewingExpense.date)}</span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Amount')}</span>
                  <span className="mch-detail-val" style={{ color: '#b91c1c', fontWeight: 700, fontSize: '16px' }}>
                    {formatINR(viewingExpense.amount)}
                  </span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Quantity & Unit')}</span>
                  <span className="mch-detail-val">
                    {viewingExpense.quantity ? `${viewingExpense.quantity} ${viewingExpense.unit || ''}` : '—'}
                  </span>
                </div>
                <div>
                  <span className="mch-detail-label">{t('Supplier / Provider')}</span>
                  <span className="mch-detail-val">{viewingExpense.supplier || '—'}</span>
                </div>
              </div>

              <div style={{ marginTop: '14px', fontSize: '13px' }}>
                <strong>{t('Description / Reason')}:</strong>
                <p style={{ margin: '4px 0 0', color: '#334155' }}>{viewingExpense.description || '—'}</p>
              </div>

              {viewingExpense.notes && (
                <div style={{ marginTop: '10px', fontSize: '12.5px', color: '#64748b' }}>
                  <strong>{t('Notes')}:</strong> {viewingExpense.notes}
                </div>
              )}

              {/* Receipt Preview */}
              {viewingExpense.receiptPhoto && (
                <div style={{ marginTop: '16px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    {t('Receipt / Bill Photo')}
                  </label>
                  <div style={{ marginTop: '6px' }}>
                    <img
                      src={viewingExpense.receiptPhoto}
                      alt="Bill"
                      style={{ maxHeight: '180px', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
                      onClick={() => setLightboxImage(viewingExpense.receiptPhoto)}
                      title={t('Click to zoom in')}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="mch-modal-footer">
              <button
                type="button"
                className="mch-btn-secondary"
                onClick={() => {
                  setViewingExpense(null);
                  handleOpenEditExpense(viewingExpense);
                }}
              >
                <Pencil size={14} /> {t('Edit Voucher')}
              </button>
              <button type="button" className="mch-btn-primary" onClick={() => setViewingExpense(null)}>
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── MODAL 7: DELETE CONFIRMATION ──────────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {deleteConfirm && (
        <div className="mch-modal-backdrop">
          <div className="mch-modal" style={{ maxWidth: '440px' }}>
            <div className="mch-modal-header">
              <h2>{t('Confirm Deletion')}</h2>
              <button type="button" className="mch-modal-close" onClick={() => setDeleteConfirm(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="mch-modal-body">
              <p style={{ margin: 0, fontSize: '13.5px', color: '#334155', lineHeight: 1.5 }}>
                {t('Are you sure you want to delete this record? This action cannot be undone.')}
              </p>
            </div>
            <div className="mch-modal-footer">
              <button type="button" className="mch-btn-secondary" onClick={() => setDeleteConfirm(null)}>
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="mch-btn-primary"
                style={{ background: '#dc2626' }}
                onClick={handleDeleteItem}
              >
                {t('Delete Record')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* ── FULL-SCREEN IMAGE LIGHTBOX ────────────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {lightboxImage && (
        <div className="mch-lightbox-backdrop" onClick={() => setLightboxImage(null)}>
          <div className="mch-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="mch-lightbox-close"
              onClick={() => setLightboxImage(null)}
              title="Close image preview"
            >
              <X size={18} />
            </button>
            <img src={lightboxImage} alt="Preview" />
          </div>
        </div>
      )}
    </div>
  );
}
