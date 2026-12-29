import TableActionMenu from '../../TableActionMenu';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { labourService } from '../../services/labourService';
import { cropService } from '../../services/cropService';
import api from '../../services/api';
import ComboInput from '../../Sales/ComboInput.jsx';
import {
  formatDateDDMMYYYY,
  formatDateInputYYYYMMDD,
  compareCalendarDates,
  parseCalendarDate
} from '../../utils/cropSeasonTimeline';
import WorkDateInput from './WorkDateInput.jsx';
import { useLocalization } from '../../LocalizationContext.jsx';
import './labour.css';

const LABOUR_PAGE_SIZE = 5;

// Currency formatter for Indian Rupees
const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return '₹ ' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const currencyToPaise = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;

  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return 0;

  const sign = match[1] === '-' ? -1 : 1;
  const rupees = Number(match[2]);
  const paisa = Number((match[3] || '').padEnd(2, '0'));
  return sign * (rupees * 100 + paisa);
};

const getPaymentMaximum = (balance, editingPayment, labourId) => {
  const outstandingBalance = Math.max(0, currencyToPaise(balance?.outstandingBalance));
  const existingPayment = editingPayment && String(editingPayment.labourId) === String(labourId)
    ? Math.max(0, currencyToPaise(editingPayment.amountPaid))
    : 0;
  return (outstandingBalance + existingPayment) / 100;
};

const getTodayDate = () => new Date().toISOString().split('T')[0];

const shiftDateByDays = (date, days) => {
  const base = new Date(`${date || getTodayDate()}T12:00:00`);
  if (Number.isNaN(base.getTime())) return getTodayDate();
  base.setDate(base.getDate() + days);
  return base.toISOString().split('T')[0];
};

export default function Labour({ initialTab = 'labourers', onNavigate }) {
  const { t } = useLocalization();
  const [activeTab, setActiveTab] = useState(initialTab); // 'labourers' | 'attendance' | 'workTypes' | 'payments' | 'balances'

  // Data states
  const [laboursList, setLaboursList] = useState([]);
  const [workTypesList, setWorkTypesList] = useState([]);
  const [attendanceList, setAttendanceList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [cropsList, setCropsList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [labourFilter, setLabourFilter] = useState('All');
  const [attendanceDateFilter, setAttendanceDateFilter] = useState(() => getTodayDate());
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState('All');
  const [dateDetails, setDateDetails] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [modalType, setModalType] = useState(null); // 'labour' | 'attendance' | 'workType' | 'payment' | null
  const [editingItem, setEditingItem] = useState(null);
  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type, item }

  // Form Inline Validation Errors
  const [labourFormErrors, setLabourFormErrors] = useState({});
  const [attendanceFormErrors, setAttendanceFormErrors] = useState({});
  const [workTypeFormErrors, setWorkTypeFormErrors] = useState({});
  const [paymentFormErrors, setPaymentFormErrors] = useState({});

  // Forms
  const [labourForm, setLabourForm] = useState({
    labourCode: '',
    labourName: '',
    mobile: '',
    gender: 'Male',
    village: '',
    dailyRate: 400,
    status: 'Active',
    photo: '',
    notes: ''
  });

  const [attendanceForm, setAttendanceForm] = useState(() => ({
    attendanceCode: '',
    date: getTodayDate(),
    labourId: '',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Land Preparation',
    workBasis: 'Days',
    attendanceStatus: 'Present',
    unitsWorked: 1,
    rate: 450,
    amount: 450,
    notes: ''
  }));

  const [workTypeForm, setWorkTypeForm] = useState({
    code: '',
    workTypeName: '',
    defaultRate: 450,
    unit: 'Day',
    description: '',
    status: 'Active'
  });

  const [paymentForm, setPaymentForm] = useState(() => ({
    paymentCode: '',
    paymentDate: getTodayDate(),
    labourId: '',
    amountPaid: '',
    paymentMode: 'Cash',
    bankAccountId: '',
    cashAccountId: '',
    referenceNo: '',
    periodStart: '',
    periodEnd: '',
    notes: ''
  }));
  const [bankAccounts, setBankAccounts] = useState([]);
  const [cashAccounts, setCashAccounts] = useState([]);
  const [serverBalances, setServerBalances] = useState(null);
  const [saving, setSaving] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState(null);
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Camera & Photo Identity state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [cameraFacing, setCameraFacing] = useState('user'); // 'user' | 'environment'
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Stop camera stream tracks cleanly
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Close camera modal
  const handleCloseCamera = useCallback(() => {
    stopCameraStream();
    setIsCameraOpen(false);
    setCameraLoading(false);
    setCapturedPhoto(null);
    setCameraError(null);
  }, [stopCameraStream]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Request camera stream helper
  const startCameraStream = async (facing = 'user') => {
    setCameraLoading(true);
    setCameraError(null);
    setCapturedPhoto(null);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraLoading(false);
      const msg = 'Camera access is not supported by your browser. Please choose an image file from your device.';
      setCameraError(msg);
      showToast(msg, 'error');
      if (cameraInputRef.current) {
        cameraInputRef.current.click();
      } else {
        fileInputRef.current?.click();
      }
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch (constraintErr) {
        console.warn('Constrained camera request failed, attempting fallback to basic video:', constraintErr);
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false
        });
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (e) {
          console.warn('Video playback warning:', e);
        }
      }

      setCameraLoading(false);
    } catch (err) {
      console.warn('Camera stream error:', err);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      setCameraLoading(false);
      const isDenied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError';
      const errMsg = isDenied
        ? 'Camera permission was blocked. Please allow camera access in your browser address bar settings.'
        : 'Could not connect to device camera hardware. Please check your camera or select an existing photo.';
      setCameraError(errMsg);
      showToast(errMsg, 'error');
    }
  };

  // Start device camera
  const handleStartCamera = () => {
    setCameraError(null);
    setCapturedPhoto(null);
    setIsCameraOpen(true);
    startCameraStream(cameraFacing);
  };

  // Switch between front/selfie and back/environment camera
  const handleSwitchCamera = () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    startCameraStream(nextFacing);
  };

  // Retake photo and reopen camera stream
  const handleRetakePhoto = () => {
    setCapturedPhoto(null);
    startCameraStream(cameraFacing);
  };

  // Capture snapshot from video stream
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.90);
      setCapturedPhoto(dataUrl);
    }
  };

  // Confirm and attach captured photo to labourer form
  const handleAcceptCapturedPhoto = () => {
    if (!capturedPhoto) return;
    setLabourForm((prev) => ({ ...prev, photo: capturedPhoto }));
    showToast('Photo captured and attached successfully');
    handleCloseCamera();
  };

  // Ensure video element gets stream attached whenever modal or loading state updates
  useEffect(() => {
    if (isCameraOpen && streamRef.current && videoRef.current && !capturedPhoto) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraOpen, cameraLoading, capturedPhoto]);

  // Optimize and process uploaded photo file
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (JPG, PNG, WebP)', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size exceeds 5MB. Please choose a smaller photo.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawUrl = event.target?.result;
      if (!rawUrl) return;

      const img = new Image();
      img.onload = () => {
        const maxDim = 600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const optimized = canvas.toDataURL('image/jpeg', 0.82);
          setLabourForm((prev) => ({ ...prev, photo: optimized }));
        } else {
          setLabourForm((prev) => ({ ...prev, photo: rawUrl }));
        }
        showToast('Photo uploaded successfully');
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Remove photo
  const handleRemovePhoto = () => {
    setLabourForm((prev) => ({ ...prev, photo: '' }));
    showToast('Photo removed');
  };

  // Sync initial tab when changed from props
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // Reset pagination when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, statusFilter, labourFilter]);

  // Load all module data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [labours, workTypes, attendance, payments, crops, bankRes, cashRes, balancesRes] = await Promise.all([
        labourService.getLabours(),
        labourService.getWorkTypes(),
        labourService.getAttendance(),
        labourService.getPayments(),
        typeof cropService.getCrops === 'function' ? cropService.getCrops().catch(() => []) : Promise.resolve([]),
        api.get('/api/BankAccounts').then(r => Array.isArray(r.data) ? r.data : (r.data?.items || r.data?.data || [])).catch(() => []),
        api.get('/api/CashAccounts').then(r => Array.isArray(r.data) ? r.data : (r.data?.items || r.data?.data || [])).catch(() => []),
        labourService.getLabourBalances().catch(() => null)
      ]);
      setLaboursList(labours || []);
      setWorkTypesList(workTypes || []);
      const repairedAttendance = await labourService.reconcileAttendanceLabourNames(labours || []);
      setAttendanceList(repairedAttendance?.length ? repairedAttendance : (attendance || []));
      setPaymentsList(payments || []);
      setCropsList(Array.isArray(crops) ? crops : []);
      setBankAccounts(Array.isArray(bankRes) ? bankRes : []);
      setCashAccounts(Array.isArray(cashRes) ? cashRes : []);
      setServerBalances(Array.isArray(balancesRes) ? balancesRes : null);
    } catch (err) {
      console.error('[Labour] Error loading data:', err);
      showToast(err.friendlyMessage || err.message || 'Error loading labour data', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleExternalAttendanceUpdate = () => {
      loadData();
    };
    window.addEventListener('agriman:labour-attendance-updated', handleExternalAttendanceUpdate);
    return () => {
      window.removeEventListener('agriman:labour-attendance-updated', handleExternalAttendanceUpdate);
    };
  }, [loadData]);

  // Calculate Balances & Metrics (prefer authoritative backend balances when available)
  const labourBalances = useMemo(() => {
    const localComputed = labourService.calculateLabourBalances(laboursList, attendanceList, paymentsList);
    if (!Array.isArray(serverBalances) || serverBalances.length === 0) {
      return localComputed;
    }
    const serverById = new Map(serverBalances.map((b) => [String(b.labourId ?? b.id), b]));
    return localComputed.map((local) => {
      const srv = serverById.get(String(local.id));
      if (!srv) return local;
      const totalEarned = Number(srv.totalEarned ?? local.totalEarned) || 0;
      const totalPaid = Number(srv.totalPaid ?? local.totalPaid) || 0;
      const pendingBalance = Number(srv.pendingBalance ?? Math.max(0, totalEarned - totalPaid)) || 0;
      const advanceBalance = Number(srv.advanceBalance ?? Math.max(0, totalPaid - totalEarned)) || 0;
      return {
        ...local,
        totalDaysWorked: Number(srv.totalDaysWorked ?? local.totalDaysWorked) || 0,
        totalEarned,
        totalPaid,
        pendingBalance,
        advanceBalance,
        outstandingBalance: Math.round((totalEarned - totalPaid) * 100) / 100
      };
    });
  }, [laboursList, attendanceList, paymentsList, serverBalances]);

  const metrics = useMemo(() => {
    return labourService.getSummaryMetrics(laboursList, attendanceList, paymentsList);
  }, [laboursList, attendanceList, paymentsList]);

  const cropNameOptions = useMemo(() => {
    const seen = new Map();
    const add = (val) => {
      const trimmed = String(val || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) seen.set(key, trimmed);
    };
    (cropsList || []).forEach((c) => add(c.cropName || c.name));
    (attendanceList || []).forEach((a) => add(a.cropName));
    [
      'Paddy (Rice)',
      'Tomato',
      'Chilli',
      'Cotton',
      'Sugarcane',
      'Maize',
      'Groundnut',
      'General Farm Work'
    ].forEach(add);
    return Array.from(seen.values());
  }, [cropsList, attendanceList]);

  // Active labourers list for dropdowns
  const activeLabourers = useMemo(() => {
    return laboursList.filter((l) => l.status === 'Active');
  }, [laboursList]);

  const resolveAttendanceLabour = useCallback((attendance) => {
    if (!attendance) return null;
    let worker = laboursList.find((l) => String(l.id) === String(attendance.labourId));
    if (!worker && attendance.labourName && attendance.labourName !== 'Unknown Labourer') {
      worker = laboursList.find((l) =>
        String(l.labourName).trim().toLowerCase() === String(attendance.labourName).trim().toLowerCase()
      );
    }
    if (!worker && attendance.labourCode) {
      worker = laboursList.find((l) =>
        String(l.labourCode).trim().toLowerCase() === String(attendance.labourCode).trim().toLowerCase()
      );
    }
    return worker || null;
  }, [laboursList]);

  // Active work types list for dropdowns
  const activeWorkTypes = useMemo(() => {
    return workTypesList.filter((w) => w.status === 'Active');
  }, [workTypesList]);

  // Handle Attendance Form Auto-Calculation
  const handleAttendanceChange = (field, value) => {
    if (field === 'date' || field === 'labourId') {
      const nextDate = field === 'date' ? value : attendanceForm.date;
      const nextLabourId = field === 'labourId' ? value : attendanceForm.labourId;
      const existing = attendanceList.find((a) =>
        String(a.date) === String(formatDateInputYYYYMMDD(nextDate)) &&
        String(a.labourId) === String(nextLabourId)
      );
      if (existing) setEditingItem(existing);
    }

    setAttendanceForm((prev) => {
      const updated = { ...prev, [field]: value };

      // If labourer changes, auto-set default rate if not manually customized
      if (field === 'labourId') {
        const found = laboursList.find((l) => String(l.id) === String(value));
        if (found && found.dailyRate) {
          updated.rate = found.dailyRate;
        }
      }

      // Loading one date/labour combination must restore the saved record instead of
      // silently allowing it to become a duplicate or be overwritten.
      if (field === 'date' || field === 'labourId') {
        const existing = attendanceList.find((a) =>
          a.date === formatDateInputYYYYMMDD(updated.date) &&
          String(a.labourId) === String(updated.labourId)
        );
        if (existing) {
          updated.attendanceCode = existing.attendanceCode;
          updated.farmName = existing.farmName;
          updated.cropName = existing.cropName;
          updated.workType = existing.workType;
          updated.workBasis = existing.workBasis || 'Days';
          updated.attendanceStatus = existing.attendanceStatus || 'Present';
          updated.unitsWorked = existing.unitsWorked;
          updated.rate = existing.rate;
          updated.amount = existing.amount;
          updated.notes = existing.notes || '';
        }
      }

      if (field === 'attendanceStatus') {
        if (value === 'Absent') {
          updated.unitsWorked = 0;
          updated.amount = 0;
        } else if (value === 'Half Day') {
          updated.unitsWorked = 0.5;
          updated.amount = Math.round((Number(updated.rate) || 0) * 0.5 * 100) / 100;
        } else if (value === 'Present') {
          updated.unitsWorked = 1;
          updated.amount = Math.round((Number(updated.rate) || 0) * 100) / 100;
        }
      }

      // If work type changes and worker has no special rate, can update rate
      if (field === 'workType') {
        const foundWT = workTypesList.find((w) => w.workTypeName === value);
        if (foundWT && foundWT.defaultRate && !prev.labourId) {
          updated.rate = foundWT.defaultRate;
        }
      }

      // Recalculate amount if unitsWorked or rate changed
      if (field === 'unitsWorked' || field === 'rate' || field === 'labourId') {
        const units = Math.max(0, Number(updated.unitsWorked) || 0);
        const rate = Math.max(0, Number(updated.rate) || 0);
        updated.amount = Math.round(units * rate * 100) / 100;
      }

      return updated;
    });

    setAttendanceFormErrors((prev) => {
      if (!prev[field] && !(field === 'labourId' || field === 'rate' || field === 'unitsWorked')) return prev;
      const next = { ...prev };
      delete next[field];
      if (field === 'labourId' || field === 'rate' || field === 'unitsWorked') {
        delete next.amount;
      }
      return next;
    });
  };

  // ── Open Modals ─────────────────────────────────────────────────────────────
  const openLabourModal = () => {
    const nextId = laboursList.reduce((max, l) => Math.max(max, Number(l.id) || 0), 0) + 1;
    setEditingItem(null);
    setCameraError(null);
    setLabourFormErrors({});
    setLabourForm({
      labourCode: `LBR-${String(nextId).padStart(3, '0')}`,
      labourName: '',
      mobile: '',
      gender: 'Male',
      village: '',
      dailyRate: 400,
      status: 'Active',
      photo: '',
      notes: ''
    });
    setModalType('labour');
  };

  const openAttendanceModal = (preselectedLabour = null) => {
    const nextId = attendanceList.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0) + 1;
    const defaultLabour = preselectedLabour || activeLabourers[0] || laboursList[0];
    const defaultRate = defaultLabour?.dailyRate || 450;
    setEditingItem(null);
    setAttendanceFormErrors({});
    setAttendanceForm({
      attendanceCode: `ATT-${String(nextId).padStart(3, '0')}`,
      date: getTodayDate(),
      labourId: defaultLabour ? String(defaultLabour.id) : '',
      farmName: 'Farm 1 (South Block)',
      cropName: 'Paddy (Rice)',
      workType: activeWorkTypes[0]?.workTypeName || 'Land Preparation',
      workBasis: 'Days',
      attendanceStatus: 'Present',
      unitsWorked: 1,
      rate: defaultRate,
      amount: defaultRate,
      notes: ''
    });
    setModalType('attendance');
  };

  const openAddModal = () => {
    if (activeTab === 'labourers') {
      openLabourModal();
    } else if (activeTab === 'attendance') {
      openAttendanceModal();
    } else if (activeTab === 'workTypes') {
      const nextId = workTypesList.reduce((max, w) => Math.max(max, Number(w.id) || 0), 0) + 1;
      setEditingItem(null);
      setWorkTypeFormErrors({});
      setWorkTypeForm({
        code: `LWT-${String(nextId).padStart(3, '0')}`,
        workTypeName: '',
        defaultRate: 450,
        unit: 'Day',
        description: '',
        status: 'Active'
      });
      setModalType('workType');
    } else if (activeTab === 'payments' || activeTab === 'balances') {
      const nextId = paymentsList.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
      const defaultLabour = activeLabourers[0] || laboursList[0];
      const balanceObj = labourBalances.find((b) => String(b.id) === String(defaultLabour?.id));
      const suggestedAmount = balanceObj && balanceObj.outstandingBalance > 0 ? balanceObj.outstandingBalance : '';

      setEditingItem(null);
      setPaymentFormErrors({});
      setPaymentForm({
        paymentCode: `LPY-${String(nextId).padStart(3, '0')}`,
        paymentDate: getTodayDate(),
        labourId: defaultLabour ? String(defaultLabour.id) : '',
        amountPaid: suggestedAmount,
        paymentMode: 'Cash',
        bankAccountId: '',
        cashAccountId: '',
        referenceNo: '',
        periodStart: '',
        periodEnd: '',
        notes: ''
      });
      setModalType('payment');
    }
  };

  const openPayForLabour = (labour) => {
    const nextId = paymentsList.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const balanceObj = labourBalances.find((b) => String(b.id) === String(labour.id));
    const suggestedAmount = balanceObj && balanceObj.outstandingBalance > 0 ? balanceObj.outstandingBalance : labour.dailyRate;

    setEditingItem(null);
    setPaymentFormErrors({});
    setPaymentForm({
      paymentCode: `LPY-${String(nextId).padStart(3, '0')}`,
      paymentDate: getTodayDate(),
      labourId: String(labour.id),
      amountPaid: suggestedAmount,
      paymentMode: 'Cash',
      bankAccountId: '',
      cashAccountId: '',
      referenceNo: '',
      periodStart: '',
      periodEnd: '',
      notes: `Wage payment for ${labour.labourName}`
    });
    setModalType('payment');
  };

  const openEdit = (type, item) => {
    setEditingItem(item);
    setCameraError(null);
    if (type === 'labour') {
      setLabourFormErrors({});
      setLabourForm({
        labourCode: item.labourCode,
        labourName: item.labourName,
        mobile: item.mobile,
        gender: item.gender || 'Male',
        village: item.village,
        dailyRate: item.dailyRate,
        status: item.status,
        photo: item.photo || '',
        notes: item.notes || ''
      });
      setModalType('labour');
    } else if (type === 'attendance') {
      setAttendanceFormErrors({});
      setAttendanceForm({
        attendanceCode: item.attendanceCode,
        date: formatDateInputYYYYMMDD(item.date) || getTodayDate(),
        labourId: String(item.labourId),
        farmName: item.farmName,
        cropName: item.cropName,
        workType: item.workType,
        workBasis: item.workBasis || 'Days',
        attendanceStatus: item.attendanceStatus || 'Present',
        unitsWorked: item.unitsWorked,
        rate: item.rate,
        amount: item.amount,
        notes: item.notes || ''
      });
      setModalType('attendance');
    } else if (type === 'workType') {
      setWorkTypeFormErrors({});
      setWorkTypeForm({
        code: item.code,
        workTypeName: item.workTypeName,
        defaultRate: item.defaultRate,
        unit: item.unit,
        description: item.description || '',
        status: item.status
      });
      setModalType('workType');
    } else if (type === 'payment') {
      setPaymentFormErrors({});
      setPaymentForm({
        paymentCode: item.paymentCode,
        paymentDate: formatDateInputYYYYMMDD(item.paymentDate) || getTodayDate(),
        labourId: String(item.labourId),
        amountPaid: item.amountPaid,
        paymentMode: item.paymentMode,
        bankAccountId: item.bankAccountId ? String(item.bankAccountId) : '',
        cashAccountId: item.cashAccountId ? String(item.cashAccountId) : '',
        referenceNo: item.referenceNo || '',
        periodStart: formatDateInputYYYYMMDD(item.periodStart),
        periodEnd: formatDateInputYYYYMMDD(item.periodEnd),
        notes: item.notes || ''
      });
      setModalType('payment');
    }
  };

  // ── Save Form Handlers ──────────────────────────────────────────────────────
  const handleSaveLabour = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!labourForm.labourName.trim() || labourForm.labourName.trim().length < 2) {
      errors.labourName = 'Labourer name is required (min 2 characters).';
    }
    if (!labourForm.mobile.trim() || !/^\d{10}$/.test(labourForm.mobile.trim())) {
      errors.mobile = 'Enter a valid 10-digit mobile number.';
    }
    if (!labourForm.village.trim() || labourForm.village.trim().length < 2) {
      errors.village = 'Village / native place is required.';
    }
    const rateNum = Number(labourForm.dailyRate);
    if (labourForm.dailyRate === '' || !Number.isFinite(rateNum) || rateNum <= 0) {
      errors.dailyRate = 'Daily wage rate must be greater than zero.';
    }

    if (Object.keys(errors).length > 0) {
      setLabourFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setLabourFormErrors({});

    if (saving) return;
    setSaving(true);
    try {
      if (editingItem) {
        await labourService.updateLabour(editingItem.id, labourForm);
        showToast(`Labourer "${labourForm.labourName}" updated successfully.`);
      } else {
        await labourService.createLabour(labourForm);
        showToast(`Labourer "${labourForm.labourName}" registered successfully.`);
      }
      setModalType(null);
      await loadData();
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Error saving labourer', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAttendanceStatus = async (attendance, status) => {
    const unitsWorked = status === 'Absent' ? 0 : status === 'Half Day' ? 0.5 : 1;
    const rate = Math.max(0, Number(attendance.rate) || 0);
    const calculatedAmount = Math.round(unitsWorked * rate * 100) / 100;
    const worker = resolveAttendanceLabour(attendance);

    try {
      await labourService.updateAttendance(attendance.id, {
        ...attendance,
        labourName: worker?.labourName || attendance.labourName,
        attendanceStatus: status,
        unitsWorked,
        calculatedAmount,
        amount: calculatedAmount
      });
      showToast(`Attendance marked ${status.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      showToast(err.message || 'Could not update attendance status', 'error');
    }
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!attendanceForm.date) {
      errors.date = 'Work date is required.';
    } else if (!parseCalendarDate(attendanceForm.date)) {
      errors.date = 'Please enter a valid work date in DD-MM-YYYY format.';
    }
    if (!attendanceForm.labourId) {
      errors.labourId = 'Please select a labourer.';
    }
    if (!attendanceForm.workType) {
      errors.workType = 'Please select a work type.';
    }
    if (attendanceForm.attendanceStatus !== 'Absent') {
      const unitsNum = Number(attendanceForm.unitsWorked);
      if (attendanceForm.unitsWorked === '' || !Number.isFinite(unitsNum) || unitsNum <= 0) {
        errors.unitsWorked = `${attendanceForm.workBasis === 'Days' ? 'Days' : 'Hours'} worked must be greater than zero.`;
      }
      const rateNum = Number(attendanceForm.rate);
      if (attendanceForm.rate === '' || !Number.isFinite(rateNum) || rateNum <= 0) {
        errors.rate = 'Applicable rate must be greater than zero.';
      }
      const amtNum = Number(attendanceForm.amount);
      if (attendanceForm.amount === '' || !Number.isFinite(amtNum) || amtNum < 0) {
        errors.amount = 'Payable amount cannot be negative.';
      }
    }

    if (Object.keys(errors).length > 0) {
      setAttendanceFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setAttendanceFormErrors({});

    const worker = laboursList.find((l) => String(l.id) === String(attendanceForm.labourId));
    const payload = {
      ...attendanceForm,
      labourName: worker ? (worker.labourName || worker.name || 'Unknown Labourer') : 'Unknown Labourer'
    };

    if (saving) return;
    setSaving(true);
    try {
      if (editingItem) {
        await labourService.updateAttendance(editingItem.id, payload);
        showToast('Attendance updated successfully.');
      } else {
        await labourService.createAttendance(payload);
        showToast('Attendance recorded successfully.');
      }
      setSearchQuery('');
      setLabourFilter('All');
      setAttendanceStatusFilter('All');
      setAttendanceDateFilter(formatDateInputYYYYMMDD(attendanceForm.date) || attendanceForm.date);
      setActiveTab('attendance');
      setModalType(null);
      setCurrentPage(1);
      await loadData();
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Error saving attendance', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkType = async (e) => {
    e.preventDefault();
    const errors = {};
    const trimmedName = workTypeForm.workTypeName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      errors.workTypeName = 'Work type name is required (min 2 characters).';
    } else {
      const dupWT = workTypesList.find(
        (w) =>
          String(w.id) !== String(editingItem?.id) &&
          String(w.workTypeName || '').trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (dupWT) {
        errors.workTypeName = `Work type "${trimmedName}" already exists.`;
      }
    }
    const defaultRateNum = Number(workTypeForm.defaultRate);
    if (workTypeForm.defaultRate === '' || !Number.isFinite(defaultRateNum) || defaultRateNum <= 0) {
      errors.defaultRate = 'Default rate must be greater than zero.';
    }

    if (Object.keys(errors).length > 0) {
      setWorkTypeFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setWorkTypeFormErrors({});

    if (saving) return;
    setSaving(true);
    try {
      if (editingItem) {
        await labourService.updateWorkType(editingItem.id, workTypeForm);
        showToast(`Work type "${workTypeForm.workTypeName}" updated successfully.`);
      } else {
        await labourService.createWorkType(workTypeForm);
        showToast(`Work type "${workTypeForm.workTypeName}" added successfully.`);
      }
      setModalType(null);
      await loadData();
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Error saving work type', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!paymentForm.paymentDate) {
      errors.paymentDate = 'Payment date is required.';
    }
    if (!paymentForm.labourId) {
      errors.labourId = 'Please select a labourer.';
    }
    const paidNum = Number(paymentForm.amountPaid);
    const balanceForPayment = labourBalances.find((b) => String(b.id) === String(paymentForm.labourId));
    const paymentMaximum = getPaymentMaximum(balanceForPayment, editingItem, paymentForm.labourId);
    if (paymentForm.amountPaid === '' || !Number.isFinite(paidNum) || paidNum <= 0) {
      errors.amountPaid = 'Payment amount must be greater than zero.';
    } else if (currencyToPaise(paymentForm.amountPaid) > currencyToPaise(paymentMaximum)) {
      errors.amountPaid = `Payment amount cannot exceed the pending balance of ${formatCurrency(paymentMaximum)}.`;
    }
    if (paymentForm.paymentMode !== 'Cash' && !String(paymentForm.referenceNo || '').trim()) {
      errors.referenceNo = 'Reference / UTR / Cheque number is required for non-cash payments.';
    }
    if (paymentForm.periodStart && paymentForm.periodEnd) {
      const cmp = compareCalendarDates(paymentForm.periodEnd, paymentForm.periodStart);
      if (cmp === null) {
        errors.period = 'Please enter valid settlement period dates.';
      } else if (cmp < 0) {
        errors.period = 'Settlement end date cannot be earlier than start date.';
      }
    }

    if (Object.keys(errors).length > 0) {
      setPaymentFormErrors(errors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    setPaymentFormErrors({});

    const worker = laboursList.find((l) => String(l.id) === String(paymentForm.labourId));
    const isCashMode = paymentForm.paymentMode === 'Cash';
    const payload = {
      ...paymentForm,
      bankAccountId: isCashMode ? null : (paymentForm.bankAccountId || null),
      cashAccountId: isCashMode ? (paymentForm.cashAccountId || null) : null,
      labourName: worker ? (worker.labourName || worker.name || 'Unknown Labourer') : 'Unknown Labourer'
    };

    if (saving) return;
    setSaving(true);
    try {
      if (editingItem) {
        await labourService.updatePayment(editingItem.id, payload);
        showToast('Payment updated successfully.');
      } else {
        await labourService.createPayment(payload);
        showToast('Payment recorded successfully.');
      }
      setModalType(null);
      await loadData();
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Error recording payment', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Toggle Status Handlers ──────────────────────────────────────────────────
  const toggleLabourStatus = async (labour) => {
    try {
      await labourService.toggleLabourStatus(labour.id);
      const newStatus = labour.status === 'Active' ? 'Inactive' : 'Active';
      showToast(`${labour.labourName} marked as ${newStatus}`);
      loadData();
    } catch {
      showToast('Failed to toggle status', 'error');
    }
  };

  const toggleWorkTypeStatus = async (wt) => {
    try {
      await labourService.toggleWorkTypeStatus(wt.id);
      const newStatus = wt.status === 'Active' ? 'Inactive' : 'Active';
      showToast(`${wt.workTypeName} set to ${newStatus}`);
      loadData();
    } catch {
      showToast('Failed to toggle status', 'error');
    }
  };

  // ── Delete Confirmation ────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { type, item } = deleteTarget;
    try {
      if (type === 'labour') {
        await labourService.deleteLabour(item.id);
        showToast(`Labourer ${item.labourName} removed`);
      } else if (type === 'attendance') {
        await labourService.deleteAttendance(item.id);
        showToast('Attendance entry deleted');
      } else if (type === 'workType') {
        await labourService.deleteWorkType(item.id);
        showToast('Work type deleted');
      } else if (type === 'payment') {
        await labourService.deletePayment(item.id);
        showToast('Payment voucher deleted');
      }
      setDeleteTarget(null);
      loadData();
    } catch {
      showToast('Delete operation failed', 'error');
    }
  };

  // ── Filtered Lists ──────────────────────────────────────────────────────────
  const filteredLabours = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return laboursList.filter((l) => {
      const matchSearch =
        !q ||
        l.labourName.toLowerCase().includes(q) ||
        l.labourCode.toLowerCase().includes(q) ||
        l.mobile.toLowerCase().includes(q) ||
        l.village.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || l.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [laboursList, searchQuery, statusFilter]);

  const filteredAttendance = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = attendanceList.filter((a) => {
      const worker = laboursList.find((l) => String(l.id) === String(a.labourId));
      const resolvedName = worker?.labourName ||
        (a.labourName && a.labourName !== 'Unknown Labourer' ? a.labourName : '');
      const matchSearch =
        !q ||
        a.attendanceCode.toLowerCase().includes(q) ||
        resolvedName.toLowerCase().includes(q) ||
        a.farmName.toLowerCase().includes(q) ||
        a.cropName.toLowerCase().includes(q) ||
        a.workType.toLowerCase().includes(q);
      const matchWorker = labourFilter === 'All' || String(a.labourId) === labourFilter;
      const matchStatus = attendanceStatusFilter === 'All' ||
        (a.attendanceStatus || 'Present') === attendanceStatusFilter;
      return matchSearch && matchWorker && matchStatus;
    });
    return filtered.slice().sort((a, b) => {
      const dateDiff = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateDiff !== 0) return dateDiff;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [attendanceList, searchQuery, labourFilter, attendanceStatusFilter, laboursList]);

  const missingAttendanceDates = useMemo(
    () => attendanceList.filter((a) => !a.date).length,
    [attendanceList]
  );

  const filteredWorkTypes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return workTypesList.filter((w) => {
      const matchSearch =
        !q ||
        w.workTypeName.toLowerCase().includes(q) ||
        w.code.toLowerCase().includes(q) ||
        (w.description && w.description.toLowerCase().includes(q));
      const matchStatus = statusFilter === 'All' || w.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [workTypesList, searchQuery, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return paymentsList.filter((p) => {
      const matchSearch =
        !q ||
        p.paymentCode.toLowerCase().includes(q) ||
        p.labourName.toLowerCase().includes(q) ||
        (p.referenceNo && p.referenceNo.toLowerCase().includes(q)) ||
        (p.paymentMode && p.paymentMode.toLowerCase().includes(q));
      const matchWorker = labourFilter === 'All' || String(p.labourId) === labourFilter;
      return matchSearch && matchWorker;
    });
  }, [paymentsList, searchQuery, labourFilter]);

  const filteredBalances = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return labourBalances.filter((b) => {
      const matchSearch =
        !q ||
        b.labourName.toLowerCase().includes(q) ||
        b.labourCode.toLowerCase().includes(q) ||
        b.village.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || b.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [labourBalances, searchQuery, statusFilter]);

  // Selected worker details in payment modal
  const selectedPaymentWorker = useMemo(() => {
    if (!paymentForm.labourId) return null;
    return labourBalances.find((b) => String(b.id) === String(paymentForm.labourId));
  }, [paymentForm.labourId, labourBalances]);

  const paymentMaximum = useMemo(
    () => getPaymentMaximum(selectedPaymentWorker, editingItem, paymentForm.labourId),
    [selectedPaymentWorker, editingItem, paymentForm.labourId]
  );

  const activeListLength =
    activeTab === 'labourers' ? filteredLabours.length :
    activeTab === 'attendance' ? filteredAttendance.length :
    activeTab === 'workTypes' ? filteredWorkTypes.length :
    activeTab === 'payments' ? filteredPayments.length :
    filteredBalances.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / LABOUR_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * LABOUR_PAGE_SIZE;

  const pagedLabours = filteredLabours.slice(pageStart, pageStart + LABOUR_PAGE_SIZE);
  const pagedAttendance = filteredAttendance.slice(pageStart, pageStart + LABOUR_PAGE_SIZE);
  const pagedWorkTypes = filteredWorkTypes.slice(pageStart, pageStart + LABOUR_PAGE_SIZE);
  const pagedPayments = filteredPayments.slice(pageStart, pageStart + LABOUR_PAGE_SIZE);
  const pagedBalances = filteredBalances.slice(pageStart, pageStart + LABOUR_PAGE_SIZE);

  const renderPagination = (totalCount) => {
    if (totalCount === 0 || totalPages <= 1) return null;
    return (
      <div className="lb-pagination">
        <button
          type="button"
          className="lb-page-nav"
          disabled={safePage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
        >
          {t('Previous')}
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
          <button
            key={page}
            type="button"
            className={`lb-page-num ${page === safePage ? 'active' : ''}`}
            onClick={() => setCurrentPage(page)}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          className="lb-page-nav"
          disabled={safePage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
        >
          {t('Next')}
        </button>
      </div>
    );
  };

  return (
    <div className={`lb-page${activeTab === 'attendance' ? ' lb-page--attendance' : ''}`}>
      {/* Toast Feedback */}
      {toast && (
        <div className={`lb-toast lb-toast-${toast.type}`} role="status">
          {toast.type === 'success' ? '✓' : '✕'} {toast.msg}
        </div>
      )}

      {/* Page Header */}
      <div className="lb-page-head">
        <div>
          <div className="lb-eyebrow">{t('AGRICULTURE & OPERATIONS')}</div>
          <h1 className="lb-title">{activeTab === 'attendance' ? t('Labour Attendance') : t('Labour Management')}</h1>
          <p className="lb-subtitle">
            {activeTab === 'attendance'
              ? t('Track daily workforce attendance, work assignments, and labour costs across your farm')
              : t('Manage agricultural workers, daily attendance, work types, and wage settlements')}
          </p>
        </div>
        <div className="lb-head-actions">
          <button className="lb-btn-primary" type="button" onClick={openAddModal}>
            <span>+</span>
            {activeTab === 'labourers'
              ? t('Add Labourer')
              : activeTab === 'attendance'
              ? t('Record Attendance')
              : activeTab === 'workTypes'
              ? t('Add Work Type')
              : t('Record Payment')}
          </button>
        </div>
      </div>

      {/* Top KPI Stats Row */}
      <div className="lb-stats-grid">
        <div className="lb-stat-card">
          <div className="lb-stat-icon lb-stat-icon-blue">👥</div>
          <div className="lb-stat-info">
            <span className="lb-stat-label">{t('Total Labourers')}</span>
            <span className="lb-stat-value">{metrics.totalLabourers}</span>
            <span className="lb-stat-sub">{metrics.activeLabourers} {t('Active in Farm')}</span>
          </div>
        </div>

        <div className="lb-stat-card">
          <div className="lb-stat-icon lb-stat-icon-green">📋</div>
          <div className="lb-stat-info">
            <span className="lb-stat-label">{t('Days Worked')}</span>
            <span className="lb-stat-value">{metrics.totalDaysWorked.toFixed(1)}</span>
            <span className="lb-stat-sub">{metrics.totalAttendanceEntries} {t('Attendance Entries')}</span>
          </div>
        </div>

        <div className="lb-stat-card">
          <div className="lb-stat-icon lb-stat-icon-amber">₹</div>
          <div className="lb-stat-info">
            <span className="lb-stat-label">{t('Total Labour Cost')}</span>
            <span className="lb-stat-value">{formatCurrency(metrics.totalLabourCost)}</span>
            <span className="lb-stat-sub">{t('Cumulative Wage Earned')}</span>
          </div>
        </div>

        <div className="lb-stat-card">
          <div className="lb-stat-icon lb-stat-icon-green">💳</div>
          <div className="lb-stat-info">
            <span className="lb-stat-label">{t('Total Wages Paid')}</span>
            <span className="lb-stat-value">{formatCurrency(metrics.totalPaidAmount)}</span>
            <span className="lb-stat-sub">{paymentsList.length} {t('Disbursed Vouchers')}</span>
          </div>
        </div>

        <div className="lb-stat-card">
          <div className="lb-stat-icon lb-stat-icon-red">⏳</div>
          <div className="lb-stat-info">
            <span className="lb-stat-label">{t('Outstanding Balance')}</span>
            <span className="lb-stat-value" style={{ color: metrics.totalOutstandingBalance > 0 ? '#dc2626' : '#15803d' }}>
              {formatCurrency(metrics.totalOutstandingBalance)}
            </span>
            <span className="lb-stat-sub">{metrics.totalOutstandingBalance > 0 ? t('Pending Wages') : t('All Settled')}</span>
          </div>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="lb-tabs-bar">
        <button
          type="button"
          className={`lb-tab-btn ${activeTab === 'labourers' ? 'active' : ''}`}
          onClick={() => { setActiveTab('labourers'); setSearchQuery(''); setStatusFilter('All'); }}
        >
          <span>👥</span> {t('Labour Master')}
          <span className="lb-tab-badge">{laboursList.length}</span>
        </button>

        <button
          type="button"
          className={`lb-tab-btn ${activeTab === 'attendance' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('attendance');
            setSearchQuery('');
            setLabourFilter('All');
            setAttendanceDateFilter(getTodayDate());
            setAttendanceStatusFilter('All');
          }}
        >
          <span>📋</span> {t('Labour Attendance')}
          <span className="lb-tab-badge">{attendanceList.length}</span>
        </button>

        <button
          type="button"
          className={`lb-tab-btn ${activeTab === 'workTypes' ? 'active' : ''}`}
          onClick={() => { setActiveTab('workTypes'); setSearchQuery(''); setStatusFilter('All'); }}
        >
          <span>💼</span> {t('Work Types')}
          <span className="lb-tab-badge">{workTypesList.length}</span>
        </button>

        <button
          type="button"
          className={`lb-tab-btn ${activeTab === 'payments' ? 'active' : ''}`}
          onClick={() => { setActiveTab('payments'); setSearchQuery(''); setLabourFilter('All'); }}
        >
          <span>💳</span> {t('Labour Payments')}
          <span className="lb-tab-badge">{paymentsList.length}</span>
        </button>

        <button
          type="button"
          className={`lb-tab-btn ${activeTab === 'balances' ? 'active' : ''}`}
          onClick={() => { setActiveTab('balances'); setSearchQuery(''); setStatusFilter('All'); }}
        >
          <span>📊</span> {t('Balances & Statements')}
          <span className="lb-tab-badge">{labourBalances.length}</span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="lb-toolbar">
        <div className="lb-search-wrap">
          <span className="lb-search-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            className="lb-search"
            placeholder={
              activeTab === 'labourers'
                ? t('Search by name, code, mobile, village...')
                : activeTab === 'attendance'
                ? t('Search by attendance code, worker, farm, crop, work...')
                : activeTab === 'workTypes'
                ? t('Search work types, description...')
                : activeTab === 'payments'
                ? t('Search by voucher code, worker, payment mode...')
                : t('Search worker statement by name, village...')
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="lb-clear-search" type="button" onClick={() => setSearchQuery('')}>✕</button>
          )}
        </div>

        {activeTab !== 'attendance' && (
        <div className="lb-filter-group">
          {(activeTab === 'labourers' || activeTab === 'workTypes' || activeTab === 'balances') && (
            ['All', 'Active', 'Inactive'].map((s) => (
              <button
                key={s}
                type="button"
                className={`lb-filter-btn ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {t(s)}
              </button>
            ))
          )}

          {(activeTab === 'attendance' || activeTab === 'payments') && (
            <select
              className="lb-search"
              style={{ width: 'auto', padding: '7px 12px' }}
              value={labourFilter}
              onChange={(e) => setLabourFilter(e.target.value)}
            >
              <option value="All">{t('All Labourers')}</option>
              {laboursList.map((l) => (
                <option key={l.id} value={String(l.id)}>
                  {l.labourName} ({l.labourCode})
                </option>
              ))}
            </select>
          )}

          {activeTab === 'attendance' && (
            <>
              <select
                className="lb-search"
                style={{ width: 'auto', padding: '7px 12px' }}
                value={attendanceStatusFilter}
                onChange={(e) => setAttendanceStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Absent">Absent</option>
                <option value="Half Day">Half Day</option>
              </select>
            </>
          )}
        </div>
        )}
      </div>

      {/* ── Tab Content: 1. Labour Master ────────────────────────────────────── */}
      {activeTab === 'labourers' && (
        <div className="lb-table-wrap">
          <div className="lb-table-scroll">
          <table className="lb-table lb-table-labourers">
            <thead>
              <tr>
                <th>{t('Labour Code')}</th>
                <th>{t('Labourer Name')}</th>
                <th>{t('Mobile')}</th>
                <th>{t('Gender')}</th>
                <th>{t('Village')}</th>
                <th>{t('Daily Rate')}</th>
                <th>{t('Status')}</th>
                <th style={{ textAlign: 'center' }}>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="lb-state-cell">
                    <div className="lb-loading-state">
                      <div className="lb-spinner"></div>
                      <span>{t('Loading labourers directory...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredLabours.length === 0 ? (
                <tr>
                  <td colSpan={8} className="lb-state-cell">
                    <div className="lb-empty-state">
                      <div className="lb-empty-icon">👥</div>
                      <p>{t('No labour records found')}</p>
                      <span>{t('Try adjusting your search query or status filter')}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedLabours.map((l) => (
                  <tr key={l.id}>
                    <td data-label={t('Labour Code')}><span className="lb-code-badge">{l.labourCode}</span></td>
                    <td data-label={t('Labourer Name')}>
                      <div className="lb-item-cell">
                        {l.photo ? (
                          <img src={l.photo} alt={l.labourName} className="lb-avatar-img" />
                        ) : (
                          <div className="lb-avatar">{l.labourName.charAt(0)}</div>
                        )}
                        <div className="lb-item-info">
                          <strong>{l.labourName}</strong>
                          {l.notes && <span>{l.notes}</span>}
                        </div>
                      </div>
                    </td>
                    <td data-label={t('Mobile')}>{l.mobile}</td>
                    <td data-label={t('Gender')}>{l.gender}</td>
                    <td data-label={t('Village')}>{l.village}</td>
                    <td data-label={t('Daily Rate')}><strong>{formatCurrency(l.dailyRate)}</strong> / {t('day')}</td>
                    <td data-label={t('Status')}>
                      <button
                        type="button"
                        className={`lb-status-pill lb-status-${l.status.toLowerCase()}`}
                        onClick={() => toggleLabourStatus(l)}
                        title={l.status === 'Active' ? t('Click to set Inactive') : t('Click to set Active')}
                      >
                        <span className="lb-status-dot"></span>
                        {t(l.status)}
                      </button>
                    </td>
                    <td data-label={t('Actions')}>
                      <div className="lb-actions" style={{ justifyContent: 'center' }}>
                        <TableActionMenu
                          items={[
                            { label: t('View Details'), icon: 'view', onClick: () => setViewItem({ type: 'labour', data: l }) },
                            {
                              label: t('Record Attendance'),
                              icon: (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                  <line x1="16" y1="2" x2="16" y2="6" />
                                  <line x1="8" y1="2" x2="8" y2="6" />
                                  <line x1="3" y1="10" x2="21" y2="10" />
                                </svg>
                              ),
                              onClick: () => openAttendanceModal(l)
                            },
                            { label: t('Pay Wage'), icon: 'pay', onClick: () => openPayForLabour(l) },
                            { label: t('Edit Labour'), icon: 'edit', onClick: () => openEdit('labour', l) },
                            { label: t('Delete Labour'), icon: 'delete', danger: true, onClick: () => setDeleteTarget({ type: 'labour', item: l }) },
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
          <div className="lb-table-footer">
            <span>
              {t('Showing')} <strong>{filteredLabours.length === 0 ? 0 : pageStart + 1}</strong> {t('to')} <strong>{Math.min(pageStart + LABOUR_PAGE_SIZE, filteredLabours.length)}</strong> {t('of')} <strong>{filteredLabours.length}</strong> {t('labourers')}
            </span>
            {renderPagination(filteredLabours.length)}
          </div>
          </div>
      )}

      {/* ── Tab Content: 2. Labour Attendance ────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <>
          {missingAttendanceDates > 0 && (
            <div className="lb-attendance-warning">
              <strong>{missingAttendanceDates} attendance record(s) have missing or invalid dates.</strong>
              {' '}Open and edit those records to assign a valid date. They are excluded from monthly totals and the calendar.
            </div>
          )}
          <div className="lb-daily-sheet">
            <div className="lb-daily-sheet-head">
              <div>
                <span className="lb-daily-sheet-eyebrow">DAILY WORK UPDATE</span>
                <h2>{formatDateDDMMYYYY(attendanceDateFilter || getTodayDate())}</h2>
              </div>
              <div className="lb-daily-sheet-actions">
                <button type="button" className="lb-daily-nav" onClick={() => setAttendanceDateFilter((d) => shiftDateByDays(d || getTodayDate(), -1))}>‹</button>
                <WorkDateInput
                  wrapClassName="lb-daily-date-wrap"
                  className="lb-daily-date"
                  ariaLabel={t('Filter attendance by work date (DD-MM-YYYY)')}
                  value={attendanceDateFilter || getTodayDate()}
                  onChange={(next) => {
                    if (!next || parseCalendarDate(next)) {
                      setAttendanceDateFilter(next);
                    }
                  }}
                />
                <button type="button" className="lb-daily-nav" onClick={() => setAttendanceDateFilter((d) => shiftDateByDays(d || getTodayDate(), 1))}>›</button>
                <button type="button" className="lb-daily-today" onClick={() => setAttendanceDateFilter(getTodayDate())}>Today</button>
                <button type="button" className="lb-btn-primary lb-daily-add" onClick={() => openAttendanceModal()}>
                  <span>+</span> Add Worker
                </button>
              </div>
            </div>
            <div className="lb-daily-summary">
              <div><span>Recorded</span><strong>{filteredAttendance.length}</strong></div>
              <div><span>Present</span><strong>{filteredAttendance.filter((a) => (a.attendanceStatus || 'Present') === 'Present').length}</strong></div>
              <div><span>Half Day</span><strong>{filteredAttendance.filter((a) => a.attendanceStatus === 'Half Day').length}</strong></div>
              <div><span>Absent</span><strong>{filteredAttendance.filter((a) => a.attendanceStatus === 'Absent').length}</strong></div>
            </div>
          </div>

        <div className="lb-table-wrap">
          <div className="lb-table-scroll">
          <table className="lb-table lb-table-attendance">
            <thead>
              <tr>
                <th>{t('Code & Date')}</th>
                <th>{t('Labourer')}</th>
                <th>{t('Farm & Crop')}</th>
                <th>{t('Work Type')}</th>
                <th>{t('Units')}</th>
                <th>{t('Rate')}</th>
                <th>{t('Status')}</th>
                <th>{t('Payable Amount')}</th>
                <th style={{ textAlign: 'center' }}>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="lb-state-cell">
                    <div className="lb-loading-state">
                      <div className="lb-spinner"></div>
                      <span>{t('Loading attendance records...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredAttendance.length === 0 ? (
                <tr>
                  <td colSpan={9} className="lb-state-cell">
                    <div className="lb-empty-state">
                      <div className="lb-empty-icon">📋</div>
                      <p>{t('No attendance entries found')}</p>
                      <span>{t('Click "+ Record Attendance" to record daily labour work')}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedAttendance.map((a) => {
                  const worker = resolveAttendanceLabour(a);
                  const displayLabourName = worker?.labourName
                    || (a.labourName && a.labourName !== 'Unknown Labourer' ? a.labourName : 'Select Labourer');
                  return (
                  <tr key={a.id}>
                    <td data-label={t('Code & Date')}>
                      <div className="lb-stack-cell">
                        <span className="lb-code-badge">{a.attendanceCode}</span>
                        <span className="lb-sub-date">{formatDateDDMMYYYY(a.date)}</span>
                      </div>
                    </td>
                    <td data-label={t('Labourer')}>
                      <div className="lb-item-cell">
                        {worker?.photo ? (
                          <img src={worker.photo} alt={displayLabourName} className="lb-avatar-img" />
                        ) : (
                          <div className="lb-avatar">{displayLabourName.charAt(0).toUpperCase()}</div>
                        )}
                        <div className="lb-item-info">
                          <strong>{displayLabourName}</strong>
                          {a.notes && <span>{a.notes}</span>}
                        </div>
                      </div>
                    </td>
                    <td data-label={t('Farm & Crop')}>
                      <div className="lb-stack-cell">
                        <strong>{a.farmName}</strong>
                        <span className="lb-sub-meta">{a.cropName}</span>
                      </div>
                    </td>
                    <td data-label={t('Work Type')}>
                      <div className="lb-stack-cell">
                        <strong>{a.workType}</strong>
                        <span className="lb-sub-meta">{a.workBasis}</span>
                      </div>
                    </td>
                    <td data-label={t('Units')}>{a.unitsWorked} {a.workBasis?.toLowerCase()}</td>
                    <td data-label={t('Rate')}>{formatCurrency(a.rate)}</td>
                    <td data-label={t('Status')}>
                      <select
                        className={`lb-daily-status lb-attendance-status-${String(a.attendanceStatus || 'Present').toLowerCase().replace(' ', '-')}`}
                        value={a.attendanceStatus || 'Present'}
                        onChange={(e) => handleQuickAttendanceStatus(a, e.target.value)}
                        title="Update daily attendance status"
                      >
                        <option value="Present">Present</option>
                        <option value="Half Day">Half Day</option>
                        <option value="Absent">Absent</option>
                      </select>
                    </td>
                    <td data-label={t('Payable Amount')}>
                      <strong className="lb-amount-earned">{formatCurrency(a.amount)}</strong>
                      {a.amount !== a.calculatedAmount && (
                        <span style={{ fontSize: '10.5px', color: '#64748b', display: 'block' }}>
                          {t('adj. from')} {formatCurrency(a.calculatedAmount)}
                        </span>
                      )}
                    </td>
                    <td data-label={t('Actions')}>
                      <div className="lb-actions" style={{ justifyContent: 'center' }}>
                        <TableActionMenu
                          items={[
                            { label: t('View Attendance'), icon: 'view', onClick: () => setViewItem({ type: 'attendance', data: a }) },
                            { label: t('Edit Attendance'), icon: 'edit', onClick: () => openEdit('attendance', a) },
                            { label: t('Delete Record'), icon: 'delete', danger: true, onClick: () => setDeleteTarget({ type: 'attendance', item: a }) },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          <div className="lb-table-footer">
            <span>
              {t('Showing')} <strong>{filteredAttendance.length === 0 ? 0 : pageStart + 1}</strong> {t('to')} <strong>{Math.min(pageStart + LABOUR_PAGE_SIZE, filteredAttendance.length)}</strong> {t('of')} <strong>{filteredAttendance.length}</strong> {t('entries')}
            </span>
            {renderPagination(filteredAttendance.length)}
          </div>
        </div>
        </>
      )}

      {/* ── Tab Content: 3. Work Types ───────────────────────────────────────── */}
      {activeTab === 'workTypes' && (
        <div className="lb-table-wrap">
          <div className="lb-table-scroll">
          <table className="lb-table lb-table-worktypes">
            <thead>
              <tr>
                <th>{t('Code')}</th>
                <th>{t('Work Type Name')}</th>
                <th>{t('Default Rate')}</th>
                <th>{t('Unit')}</th>
                <th>{t('Description')}</th>
                <th>{t('Status')}</th>
                <th style={{ textAlign: 'center' }}>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="lb-state-cell">
                    <div className="lb-loading-state">
                      <div className="lb-spinner"></div>
                      <span>{t('Loading work types...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredWorkTypes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="lb-state-cell">
                    <div className="lb-empty-state">
                      <div className="lb-empty-icon">💼</div>
                      <p>{t('No work types found')}</p>
                      <span>{t('Click "+ Add Work Type" to configure new agricultural operations')}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedWorkTypes.map((w) => (
                  <tr key={w.id}>
                    <td data-label={t('Code')}><span className="lb-code-badge">{w.code}</span></td>
                    <td data-label={t('Work Type Name')}><strong>{w.workTypeName}</strong></td>
                    <td data-label={t('Default Rate')}><strong>{formatCurrency(w.defaultRate)}</strong></td>
                    <td data-label={t('Unit')}>{t('per')} {w.unit}</td>
                    <td data-label={t('Description')} style={{ color: '#64748b' }}>{w.description || '—'}</td>
                    <td data-label={t('Status')}>
                      <button
                        type="button"
                        className={`lb-status-pill lb-status-${w.status.toLowerCase()}`}
                        onClick={() => toggleWorkTypeStatus(w)}
                        title={w.status === 'Active' ? t('Click to set Inactive') : t('Click to set Active')}
                      >
                        <span className="lb-status-dot"></span>
                        {t(w.status)}
                      </button>
                    </td>
                    <td data-label={t('Actions')}>
                      <div className="lb-actions" style={{ justifyContent: 'center' }}>
                        <TableActionMenu
                          items={[
                            { label: t('Edit Work Type'), icon: 'edit', onClick: () => openEdit('workType', w) },
                            { label: t('Delete Work Type'), icon: 'delete', danger: true, onClick: () => setDeleteTarget({ type: 'workType', item: w }) },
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
          <div className="lb-table-footer">
            <span>
              {t('Showing')} <strong>{filteredWorkTypes.length === 0 ? 0 : pageStart + 1}</strong> {t('to')} <strong>{Math.min(pageStart + LABOUR_PAGE_SIZE, filteredWorkTypes.length)}</strong> {t('of')} <strong>{filteredWorkTypes.length}</strong> {t('work types')}
            </span>
            {renderPagination(filteredWorkTypes.length)}
          </div>
        </div>
      )}

      {/* ── Tab Content: 4. Labour Payments ──────────────────────────────────── */}
      {activeTab === 'payments' && (
        <div className="lb-table-wrap">
          <div className="lb-table-scroll">
          <table className="lb-table lb-table-payments">
            <thead>
              <tr>
                <th>{t('Voucher & Date')}</th>
                <th>{t('Labourer')}</th>
                <th>{t('Amount Paid')}</th>
                <th>{t('Mode & Ref')}</th>
                <th>{t('Period Settlement')}</th>
                <th>{t('Remarks')}</th>
                <th style={{ textAlign: 'center' }}>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="lb-state-cell">
                    <div className="lb-loading-state">
                      <div className="lb-spinner"></div>
                      <span>{t('Loading payment records...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="lb-state-cell">
                    <div className="lb-empty-state">
                      <div className="lb-empty-icon">💳</div>
                      <p>{t('No payment records found')}</p>
                      <span>{t('Click "+ Record Payment" to disburse wages to farm labourers')}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedPayments.map((p) => {
                  const worker = laboursList.find((l) => String(l.id) === String(p.labourId));
                  const displayLabourName = p.labourName || worker?.labourName || worker?.name || 'Unknown Labourer';
                  return (
                  <tr key={p.id}>
                    <td data-label={t('Voucher & Date')}>
                      <div className="lb-stack-cell">
                        <span className="lb-code-badge">{p.paymentCode}</span>
                        <span className="lb-sub-date">{formatDateDDMMYYYY(p.paymentDate)}</span>
                      </div>
                    </td>
                    <td data-label={t('Labourer')}>
                      <div className="lb-item-cell">
                        {worker?.photo ? (
                          <img src={worker.photo} alt={displayLabourName} className="lb-avatar-img" />
                        ) : (
                          <div className="lb-avatar">{displayLabourName.charAt(0).toUpperCase()}</div>
                        )}
                        <div className="lb-item-info">
                          <strong>{displayLabourName}</strong>
                        </div>
                      </div>
                    </td>
                    <td data-label={t('Amount Paid')}><strong className="lb-amount-paid">{formatCurrency(p.amountPaid)}</strong></td>
                    <td data-label={t('Mode & Ref')}>
                      <div className="lb-stack-cell">
                        <span className="lb-filter-count" style={{ padding: '2px 8px', fontSize: '11px', width: 'fit-content' }}>
                          {p.paymentMode}
                        </span>
                        <span className="lb-sub-meta">{p.referenceNo || '—'}</span>
                      </div>
                    </td>
                    <td data-label={t('Period Settlement')}>
                      {p.periodStart ? `${formatDateDDMMYYYY(p.periodStart)} ${t('to')} ${formatDateDDMMYYYY(p.periodEnd || p.periodStart)}` : t('Wage Settlement')}
                    </td>
                    <td data-label={t('Remarks')} style={{ color: '#64748b' }}>{p.notes || '—'}</td>
                    <td data-label={t('Actions')}>
                      <div className="lb-actions" style={{ justifyContent: 'center' }}>
                        <TableActionMenu
                          items={[
                            { label: t('View Receipt'), icon: 'view', onClick: () => setViewItem({ type: 'payment', data: p }) },
                            { label: t('Edit Payment'), icon: 'edit', onClick: () => openEdit('payment', p) },
                            { label: t('Delete Payment'), icon: 'delete', danger: true, onClick: () => setDeleteTarget({ type: 'payment', item: p }) },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          <div className="lb-table-footer">
            <span>
              {t('Showing')} <strong>{filteredPayments.length === 0 ? 0 : pageStart + 1}</strong> {t('to')} <strong>{Math.min(pageStart + LABOUR_PAGE_SIZE, filteredPayments.length)}</strong> {t('of')} <strong>{filteredPayments.length}</strong> {t('payments')} · {t('Disbursed')}: <strong>{formatCurrency(filteredPayments.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0))}</strong>
            </span>
            {renderPagination(filteredPayments.length)}
          </div>
        </div>
      )}

      {/* ── Tab Content: 5. Labour Balances & Statement ──────────────────────── */}
      {activeTab === 'balances' && (
        <div className="lb-table-wrap">
          <div className="lb-table-scroll">
          <table className="lb-table lb-table-balances">
            <thead>
              <tr>
                <th>{t('Code')}</th>
                <th>{t('Labourer')}</th>
                <th>{t('Village')}</th>
                <th>{t('Days Worked')}</th>
                <th>{t('Total Earned')}</th>
                <th>{t('Total Paid')}</th>
                <th>{t('Balance & Last Worked')}</th>
                <th style={{ textAlign: 'center' }}>{t('Quick Action')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="lb-state-cell">
                    <div className="lb-loading-state">
                      <div className="lb-spinner"></div>
                      <span>{t('Computing financial statement...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredBalances.length === 0 ? (
                <tr>
                  <td colSpan={8} className="lb-state-cell">
                    <div className="lb-empty-state">
                      <div className="lb-empty-icon">📊</div>
                      <p>{t('No worker balances found')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedBalances.map((b) => (
                  <tr key={b.id}>
                    <td data-label={t('Code')}><span className="lb-code-badge">{b.labourCode}</span></td>
                    <td data-label={t('Labourer')}>
                      <div className="lb-item-cell">
                        <div className="lb-avatar">{b.labourName.charAt(0)}</div>
                        <div className="lb-item-info">
                          <strong>{b.labourName}</strong>
                          <span>{b.mobile}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label={t('Village')}>{b.village}</td>
                    <td data-label={t('Days Worked')}>
                      <div className="lb-stack-cell">
                        <strong>{b.totalDaysWorked.toFixed(1)} {t('days')}</strong>
                        <span className="lb-sub-meta">{b.attendanceCount} {t('records')}</span>
                      </div>
                    </td>
                    <td data-label={t('Total Earned')}><strong className="lb-amount-earned">{formatCurrency(b.totalEarned)}</strong></td>
                    <td data-label={t('Total Paid')}><strong className="lb-amount-paid">{formatCurrency(b.totalPaid)}</strong></td>
                    <td data-label={t('Balance')}>
                      <div className="lb-stack-cell">
                        {b.outstandingBalance > 0 ? (
                          <span className="lb-amount-due">{formatCurrency(b.outstandingBalance)} {t('Due')}</span>
                        ) : b.outstandingBalance < 0 ? (
                          <span style={{ color: '#2563eb', fontWeight: 600 }}>{formatCurrency(Math.abs(b.outstandingBalance))} {t('Advance')}</span>
                        ) : (
                          <span className="lb-amount-cleared">{t('✓ Fully Settled')}</span>
                        )}
                        <span className="lb-sub-meta">{t('Last')}: {formatDateDDMMYYYY(b.lastWorkedDate)}</span>
                      </div>
                    </td>
                    <td data-label={t('Quick Action')} style={{ textAlign: 'center' }}>
                      <button
                        className="lb-btn-primary"
                        style={{ padding: '5px 10px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                        type="button"
                        onClick={() => openPayForLabour(b)}
                      >
                        {b.outstandingBalance > 0 ? `${t('Pay')} ${formatCurrency(b.outstandingBalance)}` : t('Pay Wage')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <div className="lb-table-footer">
            <span>
              {t('Earned')}: <strong>{formatCurrency(metrics.totalLabourCost)}</strong> · {t('Paid')}: <strong>{formatCurrency(metrics.totalPaidAmount)}</strong> · {t('Outstanding')}: <strong style={{ color: metrics.totalOutstandingBalance > 0 ? '#dc2626' : '#15803d' }}>{formatCurrency(metrics.totalOutstandingBalance)}</strong>
            </span>
            {renderPagination(filteredBalances.length)}
          </div>
        </div>
      )}

      {/* ── MODALS ───────────────────────────────────────────────────────────── */}

      {/* Modal 1: Add / Edit Labourer */}
      {modalType === 'labour' && (
        <div className="lb-overlay lb-overlay-labour" onClick={() => setModalType(null)}>
          <div className="lb-modal lb-modal-labour" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{editingItem ? t('Edit Labourer') : t('Register New Labourer')}</h2>
                <p>{t('Enter labour directory details, contact, and base wage rate')}</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setModalType(null)}>✕</button>
            </div>
            <form onSubmit={handleSaveLabour} noValidate>
              <div className="lb-form-body">
                {/* Labourer Photo Identity & Proof Section */}
                <div className="lb-photo-card">
                  <div className="lb-photo-left">
                    <div className="lb-photo-preview-wrap">
                      {labourForm.photo ? (
                        <img
                          src={labourForm.photo}
                          alt={t('Labourer Identity Preview')}
                          className="lb-photo-preview"
                        />
                      ) : (
                        <div className="lb-photo-placeholder">
                          <span className="lb-photo-placeholder-icon">👤</span>
                          <span className="lb-photo-placeholder-text">{t('No Photo')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lb-photo-right">
                    <div className="lb-photo-title-wrap">
                      <label className="lb-photo-title">{t('Labourer Photo / Identity Proof')}</label>
                      <span className="lb-photo-desc">
                        {t('Take a photo using device camera or choose an image file from device')}
                      </span>
                    </div>

                    <div className="lb-photo-actions-row">
                      <button
                        type="button"
                        className="lb-btn-photo-action lb-btn-camera"
                        onClick={handleStartCamera}
                      >
                        {t('📷 Take Photo')}
                      </button>
                      <button
                        type="button"
                        className="lb-btn-photo-action lb-btn-upload"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {t('📁 Choose File')}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={handleFileSelect}
                      />
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="user"
                        style={{ display: 'none' }}
                        onChange={handleFileSelect}
                      />
                      {labourForm.photo && (
                        <button
                          type="button"
                          className="lb-btn-photo-action lb-btn-remove-photo"
                          onClick={handleRemovePhoto}
                        >
                          {t('✕ Remove Photo')}
                        </button>
                      )}
                    </div>

                    {cameraError && (
                      <div className="lb-camera-inline-error">
                        ⚠️ {cameraError}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lb-labour-top-row">
                  <div className="lb-field">
                    <label>{t('Labour Code')}</label>
                    <input value={labourForm.labourCode} disabled />
                  </div>
                  <div className="lb-field">
                    <label>{t('Status')}</label>
                    <select
                      value={labourForm.status}
                      onChange={(e) => setLabourForm({ ...labourForm, status: e.target.value })}
                    >
                      <option value="Active">{t('Active')}</option>
                      <option value="Inactive">{t('Inactive')}</option>
                    </select>
                  </div>
                  <div className="lb-field">
                    <label>{t('Labourer Name')} <span className="lb-req">*</span></label>
                    <input
                      className={labourFormErrors.labourName ? 'lb-input-invalid' : ''}
                      placeholder={t('e.g. Mallaiah Goud')}
                      value={labourForm.labourName}
                      onChange={(e) => {
                        setLabourForm({ ...labourForm, labourName: e.target.value });
                        if (labourFormErrors.labourName) setLabourFormErrors((p) => ({ ...p, labourName: null }));
                      }}
                    />
                    {labourFormErrors.labourName && <span className="lb-field-error">{labourFormErrors.labourName}</span>}
                  </div>
                </div>

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Mobile Number')} <span className="lb-req">*</span></label>
                    <input
                      className={labourFormErrors.mobile ? 'lb-input-invalid' : ''}
                      placeholder={t('10-digit mobile')}
                      maxLength={10}
                      value={labourForm.mobile}
                      onChange={(e) => {
                        setLabourForm({ ...labourForm, mobile: e.target.value.replace(/\D/g, '') });
                        if (labourFormErrors.mobile) setLabourFormErrors((p) => ({ ...p, mobile: null }));
                      }}
                    />
                    {labourFormErrors.mobile && <span className="lb-field-error">{labourFormErrors.mobile}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Gender')}</label>
                    <select
                      value={labourForm.gender}
                      onChange={(e) => setLabourForm({ ...labourForm, gender: e.target.value })}
                    >
                      <option value="Male">{t('Male')}</option>
                      <option value="Female">{t('Female')}</option>
                      <option value="Other">{t('Other')}</option>
                    </select>
                  </div>
                </div>

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Village / Native Place')} <span className="lb-req">*</span></label>
                    <input
                      className={labourFormErrors.village ? 'lb-input-invalid' : ''}
                      placeholder={t('e.g. Kankipadu')}
                      value={labourForm.village}
                      onChange={(e) => {
                        setLabourForm({ ...labourForm, village: e.target.value });
                        if (labourFormErrors.village) setLabourFormErrors((p) => ({ ...p, village: null }));
                      }}
                    />
                    {labourFormErrors.village && <span className="lb-field-error">{labourFormErrors.village}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Daily Wage Rate (₹)')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      min="1"
                      step="10"
                      className={labourFormErrors.dailyRate ? 'lb-input-invalid' : ''}
                      value={labourForm.dailyRate}
                      onChange={(e) => {
                        setLabourForm({ ...labourForm, dailyRate: e.target.value });
                        if (labourFormErrors.dailyRate) setLabourFormErrors((p) => ({ ...p, dailyRate: null }));
                      }}
                    />
                    {labourFormErrors.dailyRate && <span className="lb-field-error">{labourFormErrors.dailyRate}</span>}
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Skills / Operational Remarks')}</label>
                  <textarea
                    rows={2}
                    placeholder={t('e.g. Expert in spraying, nursery seedling transplanting...')}
                    value={labourForm.notes}
                    onChange={(e) => setLabourForm({ ...labourForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="lb-modal-foot">
                <button className="lb-btn-secondary" type="button" onClick={() => setModalType(null)}>
                  {t('Cancel')}
                </button>
                <button className="lb-btn-primary" type="submit">
                  {t('Save Labourer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Calendar Date Details */}
      {modalType === 'dateDetails' && dateDetails && (
        <div className="lb-overlay" onClick={() => setModalType(null)}>
          <div className="lb-modal lb-date-details-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{formatDateDDMMYYYY(dateDetails.date)} — Attendance Details</h2>
                <p>Review or edit attendance recorded for this date</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setModalType(null)}>✕</button>
            </div>
            <div className="lb-form-body">
              {dateDetails.records.length === 0 ? (
                <div className="lb-empty-state">
                  <div className="lb-empty-icon">📋</div>
                  <p>No attendance recorded.</p>
                </div>
              ) : (
                <div className="lb-date-details-list">
                  {dateDetails.records.map((record) => (
                    <div key={record.id} className="lb-date-details-card">
                      <div>
                        <strong>{record.labourName || 'Select Labourer'}</strong>
                        <span>{record.attendanceStatus}</span>
                      </div>
                      <div>
                        <span>{record.farmName}</span>
                        <span>{record.workType}</span>
                      </div>
                      <div>
                        <span>Rate: {formatCurrency(record.rate)}</span>
                        <strong>Earned: {formatCurrency(record.amount)}</strong>
                      </div>
                      <button
                        type="button"
                        className="lb-btn-secondary"
                        onClick={() => openEdit('attendance', record)}
                      >
                        Edit
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="lb-modal-foot">
              <button className="lb-btn-secondary" type="button" onClick={() => setModalType(null)}>Close</button>
              <button
                type="button"
                className="lb-btn-primary"
                onClick={() => {
                  const worker = labourFilter !== 'All'
                    ? laboursList.find((l) => String(l.id) === labourFilter)
                    : activeLabourers[0] || laboursList[0];
                  openAttendanceModal(worker || null);
                  setAttendanceForm((prev) => ({ ...prev, date: dateDetails.date }));
                }}
              >
                Add Attendance
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Record / Edit Attendance */}
      {modalType === 'attendance' && (
        <div className="lb-overlay" onClick={() => setModalType(null)}>
          <div className="lb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{editingItem ? t('Edit Labour Attendance') : t('Record Labour Attendance')}</h2>
                <p>{t('Record daily hours/days worked, farm plot, crop, and payable wage amount')}</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setModalType(null)}>✕</button>
            </div>
            <form onSubmit={handleSaveAttendance} noValidate>
              <div className="lb-form-body">
                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Attendance Code')}</label>
                    <input value={attendanceForm.attendanceCode} disabled />
                  </div>
                  <div className="lb-field">
                    <label>{t('Work Date')} <span className="lb-req">*</span></label>
                    <WorkDateInput
                      className={attendanceFormErrors.date ? 'lb-input-invalid' : ''}
                      ariaLabel={t('Work Date')}
                      value={attendanceForm.date}
                      onChange={(val) => handleAttendanceChange('date', val)}
                    />
                    <span className="lb-field-hint">
                      {parseCalendarDate(attendanceForm.date)
                        ? `Selected date: ${formatDateDDMMYYYY(attendanceForm.date)}`
                        : 'Format: DD-MM-YYYY (e.g. 01-12-2026)'}
                    </span>
                    {attendanceFormErrors.date && <span className="lb-field-error">{attendanceFormErrors.date}</span>}
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Labourer')} <span className="lb-req">*</span></label>
                  <select
                    className={attendanceFormErrors.labourId ? 'lb-input-invalid' : ''}
                    value={attendanceForm.labourId}
                    onChange={(e) => handleAttendanceChange('labourId', e.target.value)}
                  >
                    <option value="">{t('-- Select Labourer --')}</option>
                    {laboursList
                      .filter((l) => l.status === 'Active' || String(l.id) === String(attendanceForm.labourId))
                      .map((l) => (
                        <option key={l.id} value={String(l.id)}>
                          {l.labourName} ({l.labourCode}) — {t('Daily Rate')}: ₹{l.dailyRate} ({l.village})
                        </option>
                      ))}
                  </select>
                  {attendanceFormErrors.labourId && <span className="lb-field-error">{attendanceFormErrors.labourId}</span>}
                </div>

                <div className="lb-field">
                  <label>{t('Attendance Status')} <span className="lb-req">*</span></label>
                  <div className="lb-status-options">
                    {['Present', 'Absent', 'Half Day'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={`lb-status-option lb-status-option-${status.toLowerCase().replace(' ', '-')} ${attendanceForm.attendanceStatus === status ? 'active' : ''}`}
                        onClick={() => handleAttendanceChange('attendanceStatus', status)}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Farm Block / Plot')}</label>
                    <select
                      value={attendanceForm.farmName}
                      onChange={(e) => handleAttendanceChange('farmName', e.target.value)}
                    >
                      <option value="Farm 1 (South Block)">Farm 1 (South Block)</option>
                      <option value="Farm 2 (East Canal Plot)">Farm 2 (East Canal Plot)</option>
                      <option value="Main Field">Main Field</option>
                      <option value="Hillside Plot">Hillside Plot</option>
                      <option value="Greenhouse / Nursery">Greenhouse / Nursery</option>
                    </select>
                  </div>
                  <div className="lb-field">
                    <label>{t('Crop')}</label>
                    <ComboInput
                      name="cropName"
                      value={attendanceForm.cropName || ''}
                      onChange={(e) => handleAttendanceChange('cropName', e.target.value)}
                      options={cropNameOptions}
                      placeholder={t('Select or enter Crop')}
                    />
                  </div>
                </div>

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Labour Work Type')} <span className="lb-req">*</span></label>
                    <select
                      className={attendanceFormErrors.workType ? 'lb-input-invalid' : ''}
                      value={attendanceForm.workType}
                      onChange={(e) => handleAttendanceChange('workType', e.target.value)}
                    >
                      {workTypesList.map((w) => (
                        <option key={w.id} value={w.workTypeName}>
                          {w.workTypeName} ({t('Default')}: ₹{w.defaultRate}/{w.unit})
                        </option>
                      ))}
                    </select>
                    {attendanceFormErrors.workType && <span className="lb-field-error">{attendanceFormErrors.workType}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Work Basis')}</label>
                    <select
                      value={attendanceForm.workBasis}
                      onChange={(e) => handleAttendanceChange('workBasis', e.target.value)}
                    >
                      <option value="Days">{t('Days (e.g. 1.0 = Full day, 0.5 = Half day)')}</option>
                      <option value="Hours">{t('Hours (e.g. 8 hrs)')}</option>
                    </select>
                  </div>
                </div>

                <div className="lb-row-3">
                  <div className="lb-field">
                    <label>{attendanceForm.workBasis === 'Days' ? t('Days Worked') : t('Hours Worked')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      className={attendanceFormErrors.unitsWorked ? 'lb-input-invalid' : ''}
                      value={attendanceForm.unitsWorked}
                      onChange={(e) => handleAttendanceChange('unitsWorked', e.target.value)}
                    />
                    {attendanceFormErrors.unitsWorked && <span className="lb-field-error">{attendanceFormErrors.unitsWorked}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Applicable Rate (₹)')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      min="1"
                      step="10"
                      className={attendanceFormErrors.rate ? 'lb-input-invalid' : ''}
                      value={attendanceForm.rate}
                      onChange={(e) => handleAttendanceChange('rate', e.target.value)}
                    />
                    {attendanceFormErrors.rate && <span className="lb-field-error">{attendanceFormErrors.rate}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Payable Amount (₹)')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      className={attendanceFormErrors.amount ? 'lb-input-invalid' : ''}
                      value={attendanceForm.amount}
                      onChange={(e) => handleAttendanceChange('amount', e.target.value)}
                    />
                    {attendanceFormErrors.amount ? (
                      <span className="lb-field-error">{attendanceFormErrors.amount}</span>
                    ) : (
                      <span className="lb-field-hint">{t('Auto-calculated; editable if required')}</span>
                    )}
                  </div>
                </div>

                <div className="lb-highlight-box">
                  <div>
                    <label>{t('Calculated Payable Amount')}</label>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {attendanceForm.unitsWorked} {attendanceForm.workBasis} × ₹{attendanceForm.rate} = ₹{Math.round(attendanceForm.unitsWorked * attendanceForm.rate)}
                    </div>
                  </div>
                  <div className="lb-highlight-val">
                    {formatCurrency(attendanceForm.amount)}
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Field Notes / Task Completed')}</label>
                  <textarea
                    placeholder={t('e.g. Weeded ridge lines along 2 acres...')}
                    value={attendanceForm.notes}
                    onChange={(e) => handleAttendanceChange('notes', e.target.value)}
                  />
                </div>
              </div>

              <div className="lb-modal-foot">
                <button className="lb-btn-secondary" type="button" onClick={() => setModalType(null)}>
                  {t('Cancel')}
                </button>
                <button className="lb-btn-primary" type="submit">
                  {editingItem ? t('Update Attendance') : t('Save Attendance')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Add / Edit Work Type */}
      {modalType === 'workType' && (
        <div className="lb-overlay" onClick={() => setModalType(null)}>
          <div className="lb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{editingItem ? t('Edit Labour Work Type') : t('Add Labour Work Type')}</h2>
                <p>{t('Configure agricultural work activities and standard wage benchmarks')}</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setModalType(null)}>✕</button>
            </div>
            <form onSubmit={handleSaveWorkType} noValidate>
              <div className="lb-form-body">
                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Work Type Code')}</label>
                    <input value={workTypeForm.code} disabled />
                  </div>
                  <div className="lb-field">
                    <label>{t('Status')}</label>
                    <select
                      value={workTypeForm.status}
                      onChange={(e) => setWorkTypeForm({ ...workTypeForm, status: e.target.value })}
                    >
                      <option value="Active">{t('Active')}</option>
                      <option value="Inactive">{t('Inactive')}</option>
                    </select>
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Work Type Name')} <span className="lb-req">*</span></label>
                  <input
                    className={workTypeFormErrors.workTypeName ? 'lb-input-invalid' : ''}
                    placeholder={t('e.g. Land Preparation, Harvesting, Weeding...')}
                    value={workTypeForm.workTypeName}
                    onChange={(e) => {
                      setWorkTypeForm({ ...workTypeForm, workTypeName: e.target.value });
                      if (workTypeFormErrors.workTypeName) setWorkTypeFormErrors((p) => ({ ...p, workTypeName: null }));
                    }}
                  />
                  {workTypeFormErrors.workTypeName && <span className="lb-field-error">{workTypeFormErrors.workTypeName}</span>}
                </div>

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Default Wage Rate (₹)')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      min="1"
                      step="10"
                      className={workTypeFormErrors.defaultRate ? 'lb-input-invalid' : ''}
                      value={workTypeForm.defaultRate}
                      onChange={(e) => {
                        setWorkTypeForm({ ...workTypeForm, defaultRate: e.target.value });
                        if (workTypeFormErrors.defaultRate) setWorkTypeFormErrors((p) => ({ ...p, defaultRate: null }));
                      }}
                    />
                    {workTypeFormErrors.defaultRate && <span className="lb-field-error">{workTypeFormErrors.defaultRate}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Unit of Work')}</label>
                    <select
                      value={workTypeForm.unit}
                      onChange={(e) => setWorkTypeForm({ ...workTypeForm, unit: e.target.value })}
                    >
                      <option value="Day">{t('Day')}</option>
                      <option value="Hour">{t('Hour')}</option>
                      <option value="Acre">{t('Acre')}</option>
                      <option value="Bag">{t('Bag / Quintal')}</option>
                    </select>
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Operation Description')}</label>
                  <textarea
                    placeholder={t('Describe specific field activities, equipment used, or benchmarks...')}
                    value={workTypeForm.description}
                    onChange={(e) => setWorkTypeForm({ ...workTypeForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="lb-modal-foot">
                <button className="lb-btn-secondary" type="button" onClick={() => setModalType(null)}>
                  {t('Cancel')}
                </button>
                <button className="lb-btn-primary" type="submit">
                  {editingItem ? t('Update Work Type') : t('Save Work Type')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Record / Edit Payment */}
      {modalType === 'payment' && (
        <div className="lb-overlay" onClick={() => setModalType(null)}>
          <div className="lb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{editingItem ? t('Edit Labour Payment Voucher') : t('Record Labour Wage Payment')}</h2>
                <p>{t('Disburse wage settlements, record payment mode, and clear outstanding balances')}</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setModalType(null)}>✕</button>
            </div>
            <form onSubmit={handleSavePayment} noValidate>
              <div className="lb-form-body">
                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Voucher Code')}</label>
                    <input value={paymentForm.paymentCode} disabled />
                  </div>
                  <div className="lb-field">
                    <label>{t('Payment Date')} <span className="lb-req">*</span></label>
                    <input
                      type="date"
                      className={paymentFormErrors.paymentDate ? 'lb-input-invalid' : ''}
                      value={paymentForm.paymentDate}
                      onChange={(e) => {
                        setPaymentForm({ ...paymentForm, paymentDate: e.target.value });
                        if (paymentFormErrors.paymentDate) setPaymentFormErrors((p) => ({ ...p, paymentDate: null }));
                      }}
                    />
                    {paymentFormErrors.paymentDate && <span className="lb-field-error">{paymentFormErrors.paymentDate}</span>}
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Labourer')} <span className="lb-req">*</span></label>
                  <select
                    className={paymentFormErrors.labourId ? 'lb-input-invalid' : ''}
                    value={paymentForm.labourId}
                    onChange={(e) => {
                      const lId = e.target.value;
                      const balObj = labourBalances.find((b) => String(b.id) === String(lId));
                      setPaymentForm({
                        ...paymentForm,
                        labourId: lId,
                        amountPaid: balObj && balObj.outstandingBalance > 0 ? balObj.outstandingBalance : paymentForm.amountPaid
                      });
                      setPaymentFormErrors((p) => ({ ...p, labourId: null, amountPaid: null }));
                    }}
                  >
                    <option value="">{t('-- Select Labourer --')}</option>
                    {laboursList.map((l) => {
                      const bal = labourBalances.find((b) => String(b.id) === String(l.id));
                      return (
                        <option key={l.id} value={String(l.id)}>
                          {l.labourName} ({l.labourCode}) — {t('Balance Due')}: ₹{bal?.outstandingBalance || 0}
                        </option>
                      );
                    })}
                  </select>
                  {paymentFormErrors.labourId && <span className="lb-field-error">{paymentFormErrors.labourId}</span>}
                </div>

                {selectedPaymentWorker && (
                  <div className="lb-highlight-box" style={{ background: '#f8fafc', borderColor: '#e2e8f0' }}>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: 650 }}>
                        {t('Worker Statement')}
                      </span>
                      <div style={{ fontSize: '12px', color: '#1e293b', marginTop: '2px' }}>
                        {t('Total Earned:')} <strong>{formatCurrency(selectedPaymentWorker.totalEarned)}</strong> ({selectedPaymentWorker.totalDaysWorked} {t('days')})
                        &nbsp;·&nbsp; {t('Already Paid:')} <strong>{formatCurrency(selectedPaymentWorker.totalPaid)}</strong>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: 650 }}>
                        {t('Pending Balance')}
                      </span>
                      <div style={{ fontSize: '16px', fontWeight: 750, color: selectedPaymentWorker.outstandingBalance > 0 ? '#dc2626' : '#15803d' }}>
                        {formatCurrency(selectedPaymentWorker.outstandingBalance)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="lb-row">
                  <div className="lb-field">
                    <label>{t('Amount Paid (₹)')} <span className="lb-req">*</span></label>
                    <input
                      type="number"
                      min="1"
                      max={paymentMaximum > 0 ? paymentMaximum : undefined}
                      step="0.01"
                      placeholder={t('e.g. 500')}
                      className={paymentFormErrors.amountPaid ? 'lb-input-invalid' : ''}
                      value={paymentForm.amountPaid}
                      onChange={(e) => {
                        const enteredAmount = e.target.value;
                        const enteredPaise = currencyToPaise(enteredAmount);
                        const maximumPaise = currencyToPaise(paymentMaximum);
                        const amountPaid = enteredAmount !== '' && enteredPaise > maximumPaise
                          ? paymentMaximum
                          : enteredAmount;
                        setPaymentForm({ ...paymentForm, amountPaid });
                        if (paymentFormErrors.amountPaid) setPaymentFormErrors((p) => ({ ...p, amountPaid: null }));
                      }}
                    />
                    {paymentFormErrors.amountPaid && <span className="lb-field-error">{paymentFormErrors.amountPaid}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Payment Mode')}</label>
                    <select
                      value={paymentForm.paymentMode}
                      onChange={(e) => {
                        const mode = e.target.value;
                        setPaymentForm({
                          ...paymentForm,
                          paymentMode: mode,
                          bankAccountId: mode === 'Cash' ? '' : paymentForm.bankAccountId,
                          cashAccountId: mode === 'Cash' ? paymentForm.cashAccountId : ''
                        });
                        if (paymentFormErrors.referenceNo) setPaymentFormErrors((p) => ({ ...p, referenceNo: null }));
                      }}
                    >
                      <option value="Cash">{t('Cash')}</option>
                      <option value="UPI">{t('UPI (PhonePe / GPay / Paytm)')}</option>
                      <option value="Bank Transfer">{t('Bank Transfer (NEFT / IMPS)')}</option>
                      <option value="Cheque">{t('Cheque')}</option>
                    </select>
                  </div>
                </div>

                {paymentForm.paymentMode === 'Cash' ? (
                  <div className="lb-field">
                    <label>{t('Cash Account')}</label>
                    <select
                      value={paymentForm.cashAccountId || ''}
                      onChange={(e) => setPaymentForm({ ...paymentForm, cashAccountId: e.target.value })}
                    >
                      <option value="">{t('-- Optional: Select Cash Account --')}</option>
                      {cashAccounts.map((acc) => (
                        <option key={acc.id} value={String(acc.id)}>
                          {acc.accountName || acc.name || `Cash #${acc.id}`} (Bal: ₹{Number(acc.currentBalance ?? acc.balance ?? 0).toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="lb-field">
                    <label>{t('Bank Account')}</label>
                    <select
                      value={paymentForm.bankAccountId || ''}
                      onChange={(e) => setPaymentForm({ ...paymentForm, bankAccountId: e.target.value })}
                    >
                      <option value="">{t('-- Optional: Select Bank Account --')}</option>
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={String(acc.id)}>
                          {acc.bankName || acc.accountName || `Bank #${acc.id}`} — {acc.accountNumber ? `****${String(acc.accountNumber).slice(-4)}` : ''} (Bal: ₹{Number(acc.currentBalance ?? acc.balance ?? 0).toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="lb-row">
                  <div className="lb-field">
                    <label>
                      {t('Reference / Cheque / UTR No.')}
                      {paymentForm.paymentMode !== 'Cash' && <span className="lb-req"> *</span>}
                    </label>
                    <input
                      className={paymentFormErrors.referenceNo ? 'lb-input-invalid' : ''}
                      placeholder={t('e.g. UPI Ref / Cash Voucher #102')}
                      value={paymentForm.referenceNo}
                      onChange={(e) => {
                        setPaymentForm({ ...paymentForm, referenceNo: e.target.value });
                        if (paymentFormErrors.referenceNo) setPaymentFormErrors((p) => ({ ...p, referenceNo: null }));
                      }}
                    />
                    {paymentFormErrors.referenceNo && <span className="lb-field-error">{paymentFormErrors.referenceNo}</span>}
                  </div>
                  <div className="lb-field">
                    <label>{t('Settlement Date')}</label>
                    <input
                      type="date"
                      title={t('Settlement Date')}
                      className={paymentFormErrors.period ? 'lb-input-invalid' : ''}
                      value={paymentForm.periodStart}
                      onChange={(e) => {
                        setPaymentForm({ ...paymentForm, periodStart: e.target.value, periodEnd: '' });
                        if (paymentFormErrors.period) setPaymentFormErrors((p) => ({ ...p, period: null }));
                      }}
                    />
                    {paymentFormErrors.period && <span className="lb-field-error">{paymentFormErrors.period}</span>}
                  </div>
                </div>

                <div className="lb-field">
                  <label>{t('Remarks / Supervisor Note')}</label>
                  <textarea
                    placeholder={t('e.g. Weekly settlement cleared in presence of supervisor...')}
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="lb-modal-foot">
                <button className="lb-btn-secondary" type="button" onClick={() => setModalType(null)}>
                  {t('Cancel')}
                </button>
                <button className="lb-btn-primary" type="submit" disabled={saving}>
                  {saving ? t('Saving...') : (editingItem ? t('Update Payment') : t('Confirm & Save Payment'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 5: View Details Modal */}
      {viewItem && (
        <div className="lb-overlay" onClick={() => setViewItem(null)}>
          <div className="lb-modal" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>
                  {viewItem.type === 'labour'
                    ? `${t('Labourer')}: ${viewItem.data.labourName}`
                    : viewItem.type === 'attendance'
                    ? `${t('Attendance')}: ${viewItem.data.attendanceCode}`
                    : `${t('Payment')}: ${viewItem.data.paymentCode}`}
                </h2>
                <p>{t('Detailed farm record information')}</p>
              </div>
              <button className="lb-close" type="button" onClick={() => setViewItem(null)}>✕</button>
            </div>
            <div className="lb-form-body">
              <div className="lb-view-grid">
                {viewItem.type === 'labour' && (
                  <>
                    <div className="lb-view-header-card">
                      <div className="lb-view-photo-container">
                        {viewItem.data.photo ? (
                          <img
                            src={viewItem.data.photo}
                            alt={viewItem.data.labourName}
                            className="lb-view-photo"
                          />
                        ) : (
                          <div className="lb-view-avatar-fallback">
                            {viewItem.data.labourName.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="lb-view-header-details">
                        <h3>{viewItem.data.labourName}</h3>
                        <div className="lb-view-header-pills">
                          <span className="lb-code-badge">{viewItem.data.labourCode}</span>
                          <span className={`lb-status-pill lb-status-${(viewItem.data.status || 'Active').toLowerCase()}`}>
                            <span className="lb-status-dot"></span>
                            {t(viewItem.data.status || 'Active')}
                          </span>
                          {viewItem.data.photo ? (
                            <span className="lb-verified-badge">{t('✓ Photo Verified')}</span>
                          ) : (
                            <span className="lb-unverified-badge">{t('No Photo Uploaded')}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Labour Code')}</span>
                      <span className="lb-view-value">{viewItem.data.labourCode}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Full Name')}</span>
                      <span className="lb-view-value">{viewItem.data.labourName}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Mobile')}</span>
                      <span className="lb-view-value">{viewItem.data.mobile}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Gender')}</span>
                      <span className="lb-view-value">{t(viewItem.data.gender)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Village / Native Place')}</span>
                      <span className="lb-view-value">{viewItem.data.village}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Standard Daily Rate')}</span>
                      <span className="lb-view-value">{formatCurrency(viewItem.data.dailyRate)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Status')}</span>
                      <span className="lb-view-value">{t(viewItem.data.status)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Identity Photo')}</span>
                      <span className="lb-view-value">{viewItem.data.photo ? t('Available (Stored on record)') : t('Not Uploaded')}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Notes')}</span>
                      <span className="lb-view-value">{viewItem.data.notes || '—'}</span>
                    </div>
                  </>
                )}

                {viewItem.type === 'attendance' && (
                  <>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Attendance Code')}</span>
                      <span className="lb-view-value">{viewItem.data.attendanceCode}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Date')}</span>
                      <span className="lb-view-value">{formatDateDDMMYYYY(viewItem.data.date)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Labourer Name')}</span>
                      <span className="lb-view-value">{viewItem.data.labourName}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Farm Plot')}</span>
                      <span className="lb-view-value">{viewItem.data.farmName}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Crop')}</span>
                      <span className="lb-view-value">{viewItem.data.cropName}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Work Type')}</span>
                      <span className="lb-view-value">{viewItem.data.workType}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Work Basis')}</span>
                      <span className="lb-view-value">{viewItem.data.workBasis}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Units Worked')}</span>
                      <span className="lb-view-value">{viewItem.data.unitsWorked} {viewItem.data.workBasis}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Rate')}</span>
                      <span className="lb-view-value">{formatCurrency(viewItem.data.rate)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Payable Amount')}</span>
                      <span className="lb-view-value" style={{ color: '#15803d', fontWeight: 700 }}>
                        {formatCurrency(viewItem.data.amount)}
                      </span>
                    </div>
                    <div className="lb-view-row" style={{ gridColumn: '1 / -1' }}>
                      <span className="lb-view-label">{t('Field Notes')}</span>
                      <span className="lb-view-value">{viewItem.data.notes || '—'}</span>
                    </div>
                  </>
                )}

                {viewItem.type === 'payment' && (
                  <>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Voucher Code')}</span>
                      <span className="lb-view-value">{viewItem.data.paymentCode}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Payment Date')}</span>
                      <span className="lb-view-value">{formatDateDDMMYYYY(viewItem.data.paymentDate)}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Labourer')}</span>
                      <span className="lb-view-value">{viewItem.data.labourName}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Amount Paid')}</span>
                      <span className="lb-view-value" style={{ color: '#15803d', fontWeight: 700 }}>
                        {formatCurrency(viewItem.data.amountPaid)}
                      </span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Payment Mode')}</span>
                      <span className="lb-view-value">{viewItem.data.paymentMode}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Reference No')}</span>
                      <span className="lb-view-value">{viewItem.data.referenceNo || '—'}</span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Settlement Period')}</span>
                      <span className="lb-view-value">
                        {viewItem.data.periodStart ? `${formatDateDDMMYYYY(viewItem.data.periodStart)} ${t('to')} ${formatDateDDMMYYYY(viewItem.data.periodEnd || viewItem.data.periodStart)}` : t('Wage Settlement')}
                      </span>
                    </div>
                    <div className="lb-view-row">
                      <span className="lb-view-label">{t('Remarks')}</span>
                      <span className="lb-view-value">{viewItem.data.notes || '—'}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="lb-modal-foot">
              <button className="lb-btn-secondary" type="button" onClick={() => setViewItem(null)}>
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 6: Delete Confirmation */}
      {deleteTarget && (
        <div className="lb-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="lb-confirm" onClick={(e) => e.stopPropagation()}>
            <div className="lb-confirm-icon">⚠</div>
            <h3>{t('Delete Record?')}</h3>
            <p>
              {t('Are you sure you want to delete this record? This action cannot be undone.')}
            </p>
            <div className="lb-confirm-btns">
              <button className="lb-btn-secondary" type="button" onClick={() => setDeleteTarget(null)}>
                {t('Cancel')}
              </button>
              <button className="lb-btn-danger" type="button" onClick={confirmDelete}>
                {t('Yes, Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 7: Live Camera Viewfinder Modal */}
      {isCameraOpen && (
        <div className="lb-overlay lb-camera-overlay" onClick={handleCloseCamera}>
          <div className="lb-camera-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal-head">
              <div>
                <h2>{t('Take Labourer Photo')}</h2>
                <p>
                  {capturedPhoto
                    ? t('Review photo. Click "Save Photo" to confirm or "Retake" to capture again')
                    : t('Align face inside the guide frame and press capture')}
                </p>
              </div>
              <button className="lb-close" type="button" onClick={handleCloseCamera}>✕</button>
            </div>
            <div className="lb-camera-body">
              {cameraError ? (
                <div className="lb-camera-error-box">
                  <div style={{ fontSize: '30px', marginBottom: '8px' }}>⚠️</div>
                  <h4 style={{ margin: '0 0 8px', color: '#dc2626' }}>{t('Camera Access Required')}</h4>
                  <p style={{ margin: '0 0 16px', fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
                    {cameraError}
                  </p>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="lb-btn-primary"
                      onClick={() => {
                        handleCloseCamera();
                        fileInputRef.current?.click();
                      }}
                    >
                      {t('📁 Choose from Device Files')}
                    </button>
                    <button
                      type="button"
                      className="lb-btn-secondary"
                      onClick={handleCloseCamera}
                    >
                      {t('Cancel')}
                    </button>
                  </div>
                </div>
              ) : capturedPhoto ? (
                <div className="lb-captured-preview-wrap">
                  <img
                    src={capturedPhoto}
                    alt={t('Captured Labourer Snapshot')}
                    className="lb-captured-preview-img"
                  />
                  <div className="lb-captured-preview-badge">{t('Captured Preview')}</div>
                </div>
              ) : (
                <div className="lb-video-wrapper">
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                      if (el && streamRef.current && el.srcObject !== streamRef.current) {
                        el.srcObject = streamRef.current;
                        el.play().catch(() => {});
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      e.target.play().catch(() => {});
                    }}
                    className="lb-camera-video"
                  />
                  <div className="lb-camera-guide-oval"></div>
                  {cameraLoading && (
                    <div className="lb-camera-loading-overlay">
                      <div className="lb-spinner"></div>
                      <span>{t('Connecting to camera...')}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="lb-modal-foot">
              {capturedPhoto ? (
                <>
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={handleRetakePhoto}
                  >
                    {t('🔄 Retake Photo')}
                  </button>
                  <button
                    type="button"
                    className="lb-btn-primary lb-btn-capture"
                    onClick={handleAcceptCapturedPhoto}
                  >
                    {t('✓ Save Photo')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={handleCloseCamera}
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={handleSwitchCamera}
                    title={t('Switch front and back camera')}
                    disabled={cameraLoading}
                  >
                    {t('🔄 Switch Camera')}
                  </button>
                  <button
                    type="button"
                    className="lb-btn-primary lb-btn-capture"
                    onClick={handleCaptureSnapshot}
                    disabled={cameraLoading || !!cameraError}
                  >
                    {t('📸 Capture Photo')}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      </div>
  );
}
