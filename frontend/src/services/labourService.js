import api from './api';

// ─── Default Reference Seed Data ─────────────────────────────────────────────
const SEED_WORK_TYPES = [
  {
    id: 1,
    code: 'LWT-001',
    workTypeName: 'Land Preparation',
    defaultRate: 500,
    unit: 'Day',
    description: 'Ploughing, rotavator tilling, levelling, and bed preparation.',
    status: 'Active'
  },
  {
    id: 2,
    code: 'LWT-002',
    workTypeName: 'Planting',
    defaultRate: 450,
    unit: 'Day',
    description: 'Seed sowing, manual nursery transplanting, and row dibbling.',
    status: 'Active'
  },
  {
    id: 3,
    code: 'LWT-003',
    workTypeName: 'Weeding',
    defaultRate: 400,
    unit: 'Day',
    description: 'Manual inter-cultivation, root loosening, and unwanted weed clearing.',
    status: 'Active'
  },
  {
    id: 4,
    code: 'LWT-004',
    workTypeName: 'Spraying',
    defaultRate: 550,
    unit: 'Day',
    description: 'Foliar nutrition, organic biopesticide spray, and protective applications.',
    status: 'Active'
  },
  {
    id: 5,
    code: 'LWT-005',
    workTypeName: 'Harvesting',
    defaultRate: 500,
    unit: 'Day',
    description: 'Crop picking, manual harvesting, grading, and field bundle stacking.',
    status: 'Active'
  },
  {
    id: 6,
    code: 'LWT-006',
    workTypeName: 'Loading',
    defaultRate: 450,
    unit: 'Day',
    description: 'Loading harvested bags, crates, and bundles onto transport vehicles.',
    status: 'Active'
  },
  {
    id: 7,
    code: 'LWT-007',
    workTypeName: 'Unloading',
    defaultRate: 450,
    unit: 'Day',
    description: 'Unloading seeds, manure bags, chemical fertilizers, and farm supplies.',
    status: 'Active'
  }
];

const SEED_LABOURS = [
  {
    id: 1,
    labourCode: 'LBR-001',
    labourName: 'Mallaiah Goud',
    mobile: '9849123401',
    gender: 'Male',
    village: 'Kankipadu',
    dailyRate: 450,
    status: 'Active',
    photo: '',
    notes: 'Skilled in tractor rotavator operations and heavy land preparation'
  },
  {
    id: 2,
    labourCode: 'LBR-002',
    labourName: 'Lakshmi Devi',
    mobile: '9849123402',
    gender: 'Female',
    village: 'Penamaluru',
    dailyRate: 400,
    status: 'Active',
    photo: '',
    notes: 'Transplantation lead worker with high speed and nursery handling'
  },
  {
    id: 3,
    labourCode: 'LBR-003',
    labourName: 'Venkatesh Naidu',
    mobile: '9849123403',
    gender: 'Male',
    village: 'Tadikonda',
    dailyRate: 500,
    status: 'Active',
    photo: '',
    notes: 'Knapsack sprayer specialist with safety PPE compliance'
  },
  {
    id: 4,
    labourCode: 'LBR-004',
    labourName: 'Parvathamma B.',
    mobile: '9849123404',
    gender: 'Female',
    village: 'Kankipadu',
    dailyRate: 400,
    status: 'Active',
    photo: '',
    notes: 'Precision harvester for export-grade chilli and tomatoes'
  },
  {
    id: 5,
    labourCode: 'LBR-005',
    labourName: 'Ravi Shankar',
    mobile: '9849123405',
    gender: 'Male',
    village: 'Atmakur',
    dailyRate: 480,
    status: 'Active',
    photo: '',
    notes: 'Produce loading and transport logistics helper'
  },
  {
    id: 6,
    labourCode: 'LBR-006',
    labourName: 'Subba Rao',
    mobile: '9849123406',
    gender: 'Male',
    village: 'Parkal',
    dailyRate: 450,
    status: 'Inactive',
    photo: '',
    notes: 'Currently on seasonal family leave'
  },
  {
    id: 7,
    labourCode: 'LBR-007',
    labourName: 'Ramesh',
    mobile: '9849123407',
    gender: 'Male',
    village: 'Kankipadu',
    dailyRate: 450,
    status: 'Active',
    photo: '',
    notes: 'Daily wage labourer'
  }
];

const SEED_ATTENDANCE = [
  {
    id: 1,
    attendanceCode: 'ATT-001',
    date: '2026-10-25',
    labourId: 1,
    labourName: 'Mallaiah Goud',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Land Preparation',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 500,
    calculatedAmount: 500,
    amount: 500,
    notes: 'Rotavator ploughing across 2.5 acres'
  },
  {
    id: 2,
    attendanceCode: 'ATT-002',
    date: '2026-10-25',
    labourId: 2,
    labourName: 'Lakshmi Devi',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Planting',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 400,
    calculatedAmount: 400,
    amount: 400,
    notes: 'Wetland nursery transplanting'
  },
  {
    id: 3,
    attendanceCode: 'ATT-003',
    date: '2026-10-26',
    labourId: 3,
    labourName: 'Venkatesh Naidu',
    farmName: 'Farm 2 (East Canal Plot)',
    cropName: 'Cotton',
    workType: 'Spraying',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 550,
    calculatedAmount: 550,
    amount: 550,
    notes: 'Neem-based foliar spray on Cotton plot'
  },
  {
    id: 4,
    attendanceCode: 'ATT-004',
    date: '2026-10-26',
    labourId: 4,
    labourName: 'Parvathamma B.',
    farmName: 'Main Field',
    cropName: 'Chilli',
    workType: 'Weeding',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 400,
    calculatedAmount: 400,
    amount: 400,
    notes: 'Drip line weeding and ridge cleanup'
  },
  {
    id: 5,
    attendanceCode: 'ATT-005',
    date: '2026-10-27',
    labourId: 1,
    labourName: 'Mallaiah Goud',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Tomato',
    workType: 'Loading',
    workBasis: 'Days',
    unitsWorked: 0.5,
    rate: 450,
    calculatedAmount: 225,
    amount: 225,
    notes: 'Half-day morning tomato crates loading'
  },
  {
    id: 6,
    attendanceCode: 'ATT-006',
    date: '2026-10-28',
    labourId: 5,
    labourName: 'Ravi Shankar',
    farmName: 'Hillside Plot',
    cropName: 'Sugarcane',
    workType: 'Harvesting',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 500,
    calculatedAmount: 500,
    amount: 500,
    notes: 'Cane harvesting & cart bundling'
  },
  {
    id: 7,
    attendanceCode: 'ATT-007',
    date: '2026-10-29',
    labourId: 2,
    labourName: 'Lakshmi Devi',
    farmName: 'Main Field',
    cropName: 'Chilli',
    workType: 'Weeding',
    workBasis: 'Days',
    unitsWorked: 1.0,
    rate: 400,
    calculatedAmount: 400,
    amount: 400,
    notes: 'Second weeding cycle'
  },
  {
    id: 8,
    attendanceCode: 'ATT-008',
    date: '2026-12-21',
    labourId: 7,
    labourName: 'Ramesh',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Land Preparation',
    workBasis: 'Days',
    attendanceStatus: 'Present',
    unitsWorked: 1,
    rate: 450,
    calculatedAmount: 450,
    amount: 450,
    notes: 'Present'
  },
  {
    id: 9,
    attendanceCode: 'ATT-009',
    date: '2026-12-24',
    labourId: 7,
    labourName: 'Ramesh',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Land Preparation',
    workBasis: 'Days',
    attendanceStatus: 'Absent',
    unitsWorked: 0,
    rate: 450,
    calculatedAmount: 0,
    amount: 0,
    notes: 'Absent'
  },
  {
    id: 10,
    attendanceCode: 'ATT-010',
    date: '2026-12-27',
    labourId: 7,
    labourName: 'Ramesh',
    farmName: 'Farm 1 (South Block)',
    cropName: 'Paddy (Rice)',
    workType: 'Land Preparation',
    workBasis: 'Days',
    attendanceStatus: 'Present',
    unitsWorked: 1,
    rate: 450,
    calculatedAmount: 450,
    amount: 450,
    notes: 'Present'
  }
];

const SEED_PAYMENTS = [
  {
    id: 1,
    paymentCode: 'LPY-001',
    paymentDate: '2026-10-27',
    labourId: 1,
    labourName: 'Mallaiah Goud',
    amountPaid: 500,
    paymentMode: 'Cash',
    referenceNo: 'VOUCH-101',
    periodStart: '2026-10-25',
    periodEnd: '2026-10-25',
    notes: 'Settled land prep attendance'
  },
  {
    id: 2,
    paymentCode: 'LPY-002',
    paymentDate: '2026-10-27',
    labourId: 2,
    labourName: 'Lakshmi Devi',
    amountPaid: 400,
    paymentMode: 'UPI',
    referenceNo: 'UPI-984912-881',
    periodStart: '2026-10-25',
    periodEnd: '2026-10-25',
    notes: 'PhonePe direct transfer'
  },
  {
    id: 3,
    paymentCode: 'LPY-003',
    paymentDate: '2026-10-28',
    labourId: 3,
    labourName: 'Venkatesh Naidu',
    amountPaid: 350,
    paymentMode: 'Cash',
    referenceNo: 'VOUCH-102',
    periodStart: '2026-10-26',
    periodEnd: '2026-10-26',
    notes: 'Advance wage payment for spraying'
  }
];

// ─── Storage Helpers ──────────────────────────────────────────────────────────
const STORAGE_KEYS = {
  LABOURS: 'agriman_labours_data',
  WORK_TYPES: 'agriman_labour_work_types',
  ATTENDANCE: 'agriman_labour_attendance',
  PAYMENTS: 'agriman_labour_payments'
};

const currencyToPaise = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return 0n;

  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return 0n;

  const sign = match[1] === '-' ? -1n : 1n;
  const rupees = BigInt(match[2]);
  const paisa = BigInt((match[3] || '').padEnd(2, '0'));
  return sign * (rupees * 100n + paisa);
};

const paiseToCurrency = (paise) => Number(paise) / 100;

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.warn(`[labourService] Error reading ${key}:`, e);
  }
  return fallback;
}

function writeStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`[labourService] Error writing ${key}:`, e);
  }
}

function isHttpResponseError(err) {
  return Boolean(err && err.response);
}

function rethrowHttpError(err) {
  const msg =
    err?.response?.data?.message ||
    err?.response?.data?.title ||
    err?.friendlyMessage ||
    err?.message ||
    'Request failed';
  const wrapped = new Error(msg);
  wrapped.response = err.response;
  wrapped.friendlyMessage = msg;
  throw wrapped;
}

function parseOptionalInt(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function normalizeLabourRecord(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return raw;
  const id = raw.id ?? raw.Id ?? raw.labourId ?? raw.labour_id ?? raw.LabourId ?? index + 1;
  return {
    ...raw,
    id: Number(id) || id,
    labourCode: raw.labourCode || raw.labour_code || raw.LabourCode || `LBR-${String(index + 1).padStart(3, '0')}`,
    labourName: raw.labourName || raw.labour_name || raw.LabourName || raw.name || raw.Name || '',
    mobile: raw.mobile || raw.Mobile || raw.phone || '',
    gender: raw.gender || raw.Gender || 'Male',
    village: raw.village || raw.Village || '',
    dailyRate: Math.max(0, Number(raw.dailyRate ?? raw.daily_rate ?? raw.DailyRate ?? 400) || 400),
    status: raw.status || raw.Status || 'Active',
    photo: raw.photo || raw.Photo || '',
    notes: raw.notes || raw.Notes || ''
  };
}

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Not Marked'];

export function normalizeAttendanceDate(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s].*)?$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateAttendancePay({ attendanceStatus = 'Present', workBasis = 'Days', unitsWorked, rate }) {
  const safeRate = Math.max(0, Number(rate) || 0);
  if (attendanceStatus === 'Absent' || attendanceStatus === 'Not Marked') {
    return { unitsWorked: 0, calculatedAmount: 0, amount: 0 };
  }

  let units = Number(unitsWorked);
  if (workBasis === 'Hours') {
    units = Number.isFinite(units) && units > 0 ? units : (attendanceStatus === 'Half Day' ? 4 : 8);
  } else if (attendanceStatus === 'Half Day') {
    units = 0.5;
  } else {
    units = 1;
  }

  const calculatedAmount = Math.round(units * safeRate * 100) / 100;
  return {
    unitsWorked: units,
    calculatedAmount,
    amount: calculatedAmount
  };
}

export function normalizeAttendanceRecord(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return raw;
  const id = raw.id ?? raw.Id ?? index + 1;
  const attendanceCode = raw.attendanceCode || raw.attendance_code || raw.AttendanceCode || `ATT-${String(id).padStart(3, '0')}`;
  const date = normalizeAttendanceDate(
    raw.date || raw.attendanceDate || raw.attendance_date || raw.workDate || raw.work_date || ''
  );
  const labourId = Number(raw.labourId ?? raw.labour_id ?? raw.LabourId ?? raw.LabourID ?? raw.labourID ?? raw.workerId ?? raw.worker_id ?? 0);
  const labourName = raw.labourName || raw.labour_name || raw.LabourName || 'Unknown Labourer';
  const farmName = raw.farmName || raw.farm_name || raw.FarmName || 'Farm 1 (South Block)';
  const cropName = raw.cropName || raw.crop_name || raw.CropName || 'General Farm Work';
  const workType = raw.workType || raw.work_type || raw.WorkType || 'Field Operations';
  const workBasis = raw.workBasis || raw.work_basis || raw.WorkBasis || 'Days';
  const rawUnits = Number(raw.unitsWorked ?? raw.units_worked ?? raw.UnitsWorked ?? 1);
  const unitsWorked = Number.isFinite(rawUnits) ? Math.max(0, rawUnits) : 1;
  const rate = Math.max(0, Number(raw.rate ?? raw.Rate ?? 0) || 0);

  let attendanceStatus = raw.attendanceStatus || raw.attendance_status || raw.AttendanceStatus || raw.status || raw.Status;
  if (typeof attendanceStatus === 'string') {
    const normalizedStatus = attendanceStatus.trim().toLowerCase().replace(/[_-]+/g, ' ');
    if (normalizedStatus === 'present') attendanceStatus = 'Present';
    else if (normalizedStatus === 'absent') attendanceStatus = 'Absent';
    else if (normalizedStatus === 'half day' || normalizedStatus === 'halfday') attendanceStatus = 'Half Day';
    else if (normalizedStatus === 'not marked' || normalizedStatus === 'notmarked') attendanceStatus = 'Not Marked';
  }
  if (!ATTENDANCE_STATUSES.includes(attendanceStatus)) {
    if (unitsWorked === 0) attendanceStatus = 'Absent';
    else if (workBasis === 'Days' && unitsWorked === 0.5) attendanceStatus = 'Half Day';
    else attendanceStatus = 'Present';
  }

  const calculatedAmount = raw.calculatedAmount !== undefined || raw.calculated_amount !== undefined
    ? Math.max(0, Number(raw.calculatedAmount ?? raw.calculated_amount) || 0)
    : Math.round(unitsWorked * rate * 100) / 100;
  const amount = raw.amount !== undefined && raw.amount !== ''
    ? Math.max(0, Number(raw.amount) || 0)
    : calculatedAmount;

  return {
    ...raw,
    id,
    attendanceCode,
    date,
    labourId,
    labourName,
    farmName,
    cropName,
    workType,
    workBasis,
    attendanceStatus,
    unitsWorked,
    rate,
    calculatedAmount,
    amount,
    notes: String(raw.notes || raw.Notes || '')
  };
}

export function summarizeAttendanceRecords(records = []) {
  const byDayWorker = new Map();
  let earnedPaise = 0n;

  for (const raw of records) {
    const rec = normalizeAttendanceRecord(raw);
    if (!rec || !rec.date) continue;
    if (rec.attendanceStatus === 'Not Marked') continue;

    const key = `${rec.date || 'no-date'}::${rec.labourId}`;
    const existing = byDayWorker.get(key);
    // Priority if multiple work entries exist on same day: Present > Half Day > Absent
    const rank = { Present: 3, 'Half Day': 2, Absent: 1 };
    if (!existing || (rank[rec.attendanceStatus] || 0) > (rank[existing] || 0)) {
      byDayWorker.set(key, rec.attendanceStatus);
    }
  }

  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  const winners = new Map();
  for (const raw of records) {
    const rec = normalizeAttendanceRecord(raw);
    if (!rec || !rec.date || rec.attendanceStatus === 'Not Marked') continue;
    const key = `${rec.date}::${rec.labourId}`;
    const rank = { Present: 3, 'Half Day': 2, Absent: 1 };
    const existing = winners.get(key);
    if (!existing || (rank[rec.attendanceStatus] || 0) > (rank[existing.attendanceStatus] || 0)) {
      winners.set(key, rec);
    }
  }

  for (const [key, rec] of winners.entries()) {
    const status = rec.attendanceStatus;
    if (status === 'Present') presentDays += 1;
    else if (status === 'Half Day') halfDays += 1;
    else if (status === 'Absent') absentDays += 1;
    if (status !== 'Absent') {
      earnedPaise += currencyToPaise(rec.amount);
    }
    void key;
  }

  return {
    presentDays,
    halfDays,
    absentDays,
    totalEarned: paiseToCurrency(earnedPaise),
    uniqueDaysCount: winners.size
  };
}

// ─── Service Definition ───────────────────────────────────────────────────────
export const labourService = {
  // ── 1. Labour Master CRUD ────────────────────────
  getLabours: async () => {
    const localList = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS).map((item, idx) => normalizeLabourRecord(item, idx));
    const pendingLocal = localList.filter((item) => item && item.pendingSync);

    try {
      const res = await api.get('/api/Labours');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) {
        const normalizedServer = data.map((item, idx) => normalizeLabourRecord(item, idx));
        const serverKeys = new Set(
          normalizedServer.map((s) => `${String(s.labourName || '').trim().toLowerCase()}|${String(s.mobile || '').trim()}`)
        );
        const unsynced = pendingLocal.filter(
          (p) => !serverKeys.has(`${String(p.labourName || '').trim().toLowerCase()}|${String(p.mobile || '').trim()}`)
        );
        const merged = [...unsynced, ...normalizedServer];
        writeStorage(STORAGE_KEYS.LABOURS, merged);
        return merged;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // Backend offline, use persistent store
    }
    return localList;
  },

  getLabourById: async (id) => {
    try {
      const res = await api.get(`/api/Labours/${id}`);
      const live = res.data?.data || res.data;
      return live ? normalizeLabourRecord(live) : null;
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      const list = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS);
      return list.find((item) => String(item.id) === String(id)) || null;
    }
  },

  createLabour: async (labourData) => {
    const list = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS).map((item, idx) => normalizeLabourRecord(item, idx));
    const nextId = list.reduce((max, l) => Math.max(max, Number(l.id) || 0), 0) + 1;
    const maxCodeNum = list.reduce((max, l) => {
      const m = String(l.labourCode || '').match(/(\d+)$/);
      return Math.max(max, m ? Number(m[1]) : 0);
    }, 0);
    const nextCode = `LBR-${String(Math.max(nextId, maxCodeNum + 1)).padStart(3, '0')}`;

    let newLabour = {
      id: nextId,
      labourCode: labourData.labourCode || nextCode,
      labourName: labourData.labourName?.trim(),
      mobile: labourData.mobile?.trim(),
      gender: labourData.gender || 'Male',
      village: labourData.village?.trim(),
      dailyRate: Number(labourData.dailyRate) || 400,
      status: labourData.status || 'Active',
      photo: labourData.photo || '',
      notes: labourData.notes?.trim() || ''
    };

    try {
      // Do not send client-computed id to MySQL auto-increment endpoint
      const { id: _localId, ...apiPayload } = newLabour;
      const res = await api.post('/api/Labours', apiPayload);
      const created = res?.data?.data || res?.data;
      if (created && (created.id ?? created.Id)) {
        newLabour = { ...normalizeLabourRecord({ ...newLabour, ...created }), pendingSync: false };
      }
    } catch (err) {
      const status = err?.response?.status ?? err?.statusCode ?? 0;
      // Surface real validation/auth/server rejections instead of silently dropping the worker
      if (status >= 400 && status < 500 && status !== 404) {
        throw new Error(err?.friendlyMessage || err?.response?.data?.message || 'Unable to save worker on server.');
      }
      // Keep locally and mark pendingSync so getLabours() preserves it while offline/unsynced
      newLabour = { ...newLabour, pendingSync: true };
    }

    const updated = [newLabour, ...list];
    writeStorage(STORAGE_KEYS.LABOURS, updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('agriman:labours-updated', { detail: newLabour }));
    }
    return newLabour;
  },

  updateLabour: async (id, labourData) => {
    const list = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS);
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index === -1) throw new Error('Labour record not found');

    let updatedLabour = {
      ...list[index],
      ...labourData,
      id: list[index].id,
      labourCode: list[index].labourCode,
      dailyRate: Number(labourData.dailyRate) || list[index].dailyRate,
      photo: labourData.photo !== undefined ? labourData.photo : (list[index].photo || '')
    };

    try {
      const res = await api.put(`/api/Labours/${id}`, updatedLabour);
      const saved = res?.data?.data || res?.data;
      if (saved) updatedLabour = { ...normalizeLabourRecord({ ...updatedLabour, ...saved }), pendingSync: false };
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      updatedLabour = { ...updatedLabour, pendingSync: true };
    }

    list[index] = updatedLabour;
    writeStorage(STORAGE_KEYS.LABOURS, list);
    return updatedLabour;
  },

  deleteLabour: async (id) => {
    try {
      await api.delete(`/api/Labours/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // Offline fallback
    }
    const list = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS);
    const updated = list.filter((item) => String(item.id) !== String(id));
    writeStorage(STORAGE_KEYS.LABOURS, updated);
    return { success: true };
  },

  toggleLabourStatus: async (id) => {
    const list = readStorage(STORAGE_KEYS.LABOURS, SEED_LABOURS);
    const item = list.find((l) => String(l.id) === String(id));
    if (!item) throw new Error('Labour record not found');
    const newStatus = item.status === 'Active' ? 'Inactive' : 'Active';
    return await labourService.updateLabour(id, { ...item, status: newStatus });
  },

  // ── 2. Work Types CRUD ───────────────────────────
  getWorkTypes: async () => {
    try {
      const res = await api.get('/api/LabourWorkTypes');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) {
        writeStorage(STORAGE_KEYS.WORK_TYPES, data);
        return data;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // fallback
    }
    return readStorage(STORAGE_KEYS.WORK_TYPES, SEED_WORK_TYPES);
  },

  createWorkType: async (workTypeData) => {
    const list = readStorage(STORAGE_KEYS.WORK_TYPES, SEED_WORK_TYPES);
    const nextId = list.reduce((max, w) => Math.max(max, Number(w.id) || 0), 0) + 1;
    const nextCode = `LWT-${String(nextId).padStart(3, '0')}`;

    let newWorkType = {
      id: nextId,
      code: workTypeData.code || nextCode,
      workTypeName: workTypeData.workTypeName?.trim(),
      defaultRate: Number(workTypeData.defaultRate) || 450,
      unit: workTypeData.unit || 'Day',
      description: workTypeData.description?.trim() || '',
      status: workTypeData.status || 'Active'
    };

    try {
      const { id: _localId, ...apiPayload } = newWorkType;
      const res = await api.post('/api/LabourWorkTypes', apiPayload);
      const created = res?.data?.data || res?.data;
      if (created && (created.id ?? created.Id)) {
        newWorkType = { ...newWorkType, ...created, pendingSync: false };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      newWorkType = { ...newWorkType, pendingSync: true };
    }

    const updated = [...list, newWorkType];
    writeStorage(STORAGE_KEYS.WORK_TYPES, updated);
    return newWorkType;
  },

  updateWorkType: async (id, workTypeData) => {
    const list = readStorage(STORAGE_KEYS.WORK_TYPES, SEED_WORK_TYPES);
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index === -1) throw new Error('Work type not found');

    let updated = {
      ...list[index],
      ...workTypeData,
      id: list[index].id,
      code: list[index].code,
      defaultRate: Number(workTypeData.defaultRate) || list[index].defaultRate
    };

    try {
      const res = await api.put(`/api/LabourWorkTypes/${id}`, updated);
      const saved = res?.data?.data || res?.data;
      if (saved) updated = { ...updated, ...saved, pendingSync: false };
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      updated = { ...updated, pendingSync: true };
    }

    list[index] = updated;
    writeStorage(STORAGE_KEYS.WORK_TYPES, list);
    return updated;
  },

  deleteWorkType: async (id) => {
    try {
      await api.delete(`/api/LabourWorkTypes/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // Local fallback
    }
    const list = readStorage(STORAGE_KEYS.WORK_TYPES, SEED_WORK_TYPES);
    const updated = list.filter((item) => String(item.id) !== String(id));
    writeStorage(STORAGE_KEYS.WORK_TYPES, updated);
    return { success: true };
  },

  toggleWorkTypeStatus: async (id) => {
    const list = readStorage(STORAGE_KEYS.WORK_TYPES, SEED_WORK_TYPES);
    const item = list.find((w) => String(w.id) === String(id));
    if (!item) throw new Error('Work type not found');
    const newStatus = item.status === 'Active' ? 'Inactive' : 'Active';
    return await labourService.updateWorkType(id, { ...item, status: newStatus });
  },

  // ── 3. Labour Attendance CRUD ────────────────────
  getAttendance: async () => {
    const localList = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE);
    const pendingLocal = Array.isArray(localList)
      ? localList.filter((item) => item && item.pendingSync)
      : [];

    try {
      const res = await api.get('/api/LabourAttendance');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) {
        const normalizedServer = data.map((item, idx) => normalizeAttendanceRecord(item, idx));
        const serverKeys = new Set(
          normalizedServer.map((s) => `${s.date}|${s.labourId}|${s.workType}|${s.unitsWorked}|${s.amount}`)
        );
        const unsynced = pendingLocal.filter(
          (p) => !serverKeys.has(`${p.date}|${p.labourId}|${p.workType}|${p.unitsWorked}|${p.amount}`)
        );
        const merged = [...unsynced, ...normalizedServer].sort(
          (a, b) => (b.date || '').localeCompare(a.date || '') || (Number(b.id) || 0) - (Number(a.id) || 0)
        );
        writeStorage(STORAGE_KEYS.ATTENDANCE, merged);
        return merged;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // fallback
    }
    return readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE).map((item, idx) => normalizeAttendanceRecord(item, idx));
  },

  createAttendance: async (attendanceData) => {
    const list = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE).map((item, idx) => normalizeAttendanceRecord(item, idx));
    const date = normalizeAttendanceDate(attendanceData.date) || normalizeAttendanceDate(new Date());
    const labourId = Number(attendanceData.labourId);

    const duplicate = list.find((a) => a.date === date && Number(a.labourId) === labourId);
    if (duplicate && !attendanceData.allowDuplicate) {
      throw new Error(`Attendance for ${duplicate.labourName} on ${date} is already recorded (${duplicate.attendanceCode}). Please edit the existing record.`);
    }

    const nextId = list.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0) + 1;
    const nextCode = `ATT-${String(nextId).padStart(3, '0')}`;

    const attendanceStatus = ATTENDANCE_STATUSES.includes(attendanceData.attendanceStatus)
      ? attendanceData.attendanceStatus
      : 'Present';
    const workBasis = attendanceData.workBasis || 'Days';
    const rate = Math.max(0, Number(attendanceData.rate) || 0);
    const pay = calculateAttendancePay({
      attendanceStatus,
      workBasis,
      unitsWorked: attendanceData.unitsWorked,
      rate
    });
    const amount = attendanceStatus === 'Absent' || attendanceStatus === 'Not Marked'
      ? 0
      : (attendanceData.amount !== undefined && attendanceData.amount !== ''
          ? Math.max(0, Number(attendanceData.amount))
          : pay.amount);

    let newRecord = normalizeAttendanceRecord({
      id: nextId,
      attendanceCode: attendanceData.attendanceCode || nextCode,
      date,
      labourId,
      labourName: attendanceData.labourName || 'Unknown Labourer',
      farmName: attendanceData.farmName || 'Farm 1 (South Block)',
      cropName: attendanceData.cropName || 'General Farm Work',
      workType: attendanceData.workType || 'Field Operations',
      workBasis,
      attendanceStatus,
      unitsWorked: pay.unitsWorked,
      rate,
      calculatedAmount: pay.calculatedAmount,
      amount,
      notes: attendanceData.notes?.trim() || ''
    });

    try {
      const { id: _localId, ...rest } = newRecord;
      const apiPayload = { ...rest, attendanceDate: newRecord.date };
      const res = await api.post('/api/LabourAttendance', apiPayload);
      const created = res?.data?.data || res?.data;
      if (created && created.id) {
        newRecord = { ...normalizeAttendanceRecord({ ...newRecord, ...created }), pendingSync: false };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      newRecord = { ...newRecord, pendingSync: true };
    }

    const updated = [newRecord, ...list];
    writeStorage(STORAGE_KEYS.ATTENDANCE, updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('agriman:labour-attendance-updated', { detail: newRecord }));
    }
    return newRecord;
  },

  updateAttendance: async (id, attendanceData) => {
    const list = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE).map((item, idx) => normalizeAttendanceRecord(item, idx));
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index === -1) throw new Error('Attendance entry not found');

    const date = normalizeAttendanceDate(attendanceData.date || list[index].date);
    const labourId = Number(attendanceData.labourId ?? list[index].labourId);

    const duplicate = list.find((a) => String(a.id) !== String(id) && a.date === date && Number(a.labourId) === labourId);
    if (duplicate && !attendanceData.allowDuplicate) {
      throw new Error(`Attendance for ${duplicate.labourName} on ${date} already exists (${duplicate.attendanceCode}).`);
    }

    const attendanceStatus = ATTENDANCE_STATUSES.includes(attendanceData.attendanceStatus)
      ? attendanceData.attendanceStatus
      : list[index].attendanceStatus || 'Present';
    const workBasis = attendanceData.workBasis || list[index].workBasis || 'Days';
    const rate = Math.max(0, Number(attendanceData.rate ?? list[index].rate) || 0);
    const pay = calculateAttendancePay({
      attendanceStatus,
      workBasis,
      unitsWorked: attendanceData.unitsWorked ?? list[index].unitsWorked,
      rate
    });
    const amount = attendanceStatus === 'Absent' || attendanceStatus === 'Not Marked'
      ? 0
      : (attendanceData.amount !== undefined && attendanceData.amount !== ''
          ? Math.max(0, Number(attendanceData.amount))
          : pay.amount);

    const updated = normalizeAttendanceRecord({
      ...list[index],
      ...attendanceData,
      id: list[index].id,
      attendanceCode: list[index].attendanceCode,
      date,
      labourId,
      workBasis,
      attendanceStatus,
      unitsWorked: pay.unitsWorked,
      rate,
      calculatedAmount: pay.calculatedAmount,
      amount
    });

    let savedUpdated = updated;
    try {
      const res = await api.put(`/api/LabourAttendance/${id}`, { ...updated, attendanceDate: updated.date });
      const serverData = res?.data?.data || res?.data;
      if (serverData) savedUpdated = { ...normalizeAttendanceRecord({ ...updated, ...serverData }), pendingSync: false };
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      savedUpdated = { ...updated, pendingSync: true };
    }

    const nextList = [savedUpdated, ...list.filter((_, idx) => idx !== index)];
    writeStorage(STORAGE_KEYS.ATTENDANCE, nextList);
    return updated;
  },

  saveDailyAttendanceBatch: async (targetDate, entries = []) => {
    const date = normalizeAttendanceDate(targetDate);
    if (!date) throw new Error('Valid attendance date is required.');

    let list = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE).map((item, idx) => normalizeAttendanceRecord(item, idx));
    let maxId = list.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0);

    for (const entry of entries) {
      const labourId = Number(entry.labourId);
      if (!labourId) continue;

      const status = ATTENDANCE_STATUSES.includes(entry.attendanceStatus) ? entry.attendanceStatus : 'Not Marked';
      const existingIndices = [];
      list.forEach((item, idx) => {
        if (item.date === date && Number(item.labourId) === labourId) {
          existingIndices.push(idx);
        }
      });

      if (status === 'Not Marked') {
        // Remove any previously saved record if user explicitly reset to Not Marked
        if (existingIndices.length > 0) {
          const toDelete = existingIndices.map((idx) => list[idx]);
          list = list.filter((item) => !(item.date === date && Number(item.labourId) === labourId));
          for (const rec of toDelete) {
            try { await api.delete(`/api/LabourAttendance/${rec.id}`); } catch { /* local */ }
          }
        }
        continue;
      }

      const workBasis = entry.workBasis || 'Days';
      const rate = Math.max(0, Number(entry.rate) || 0);
      const pay = calculateAttendancePay({
        attendanceStatus: status,
        workBasis,
        unitsWorked: entry.unitsWorked,
        rate
      });
      const amount = status === 'Absent'
        ? 0
        : (entry.amount !== undefined && entry.amount !== '' ? Math.max(0, Number(entry.amount)) : pay.amount);

      if (existingIndices.length > 0) {
        const primaryIdx = existingIndices[0];
        const updatedRec = normalizeAttendanceRecord({
          ...list[primaryIdx],
          labourName: entry.labourName || list[primaryIdx].labourName,
          farmName: entry.farmName || list[primaryIdx].farmName,
          cropName: entry.cropName || list[primaryIdx].cropName,
          workType: entry.workType || list[primaryIdx].workType,
          workBasis,
          attendanceStatus: status,
          unitsWorked: pay.unitsWorked,
          rate,
          calculatedAmount: pay.calculatedAmount,
          amount,
          notes: entry.notes !== undefined ? String(entry.notes).trim() : list[primaryIdx].notes
        });
        list[primaryIdx] = updatedRec;
        try { await api.put(`/api/LabourAttendance/${updatedRec.id}`, updatedRec); } catch { /* local */ }
      } else {
        maxId += 1;
        const createdRec = normalizeAttendanceRecord({
          id: maxId,
          attendanceCode: `ATT-${String(maxId).padStart(3, '0')}`,
          date,
          labourId,
          labourName: entry.labourName || 'Unknown Labourer',
          farmName: entry.farmName || 'Farm 1 (South Block)',
          cropName: entry.cropName || 'General Farm Work',
          workType: entry.workType || 'Land Preparation',
          workBasis,
          attendanceStatus: status,
          unitsWorked: pay.unitsWorked,
          rate,
          calculatedAmount: pay.calculatedAmount,
          amount,
          notes: entry.notes?.trim() || ''
        });
        list = [createdRec, ...list];
        try { await api.post('/api/LabourAttendance', createdRec); } catch { /* local */ }
      }
    }

    list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (Number(b.id) || 0) - (Number(a.id) || 0));
    writeStorage(STORAGE_KEYS.ATTENDANCE, list);
    return list;
  },

  reconcileAttendanceLabourNames: async (labours = []) => {
    const list = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE)
      .map((item, idx) => normalizeAttendanceRecord(item, idx));
    let changed = false;

    const repaired = list.map((record) => {
      let worker = labours.find((l) => String(l.id) === String(record.labourId));
      if (!worker && record.labourName && record.labourName !== 'Unknown Labourer') {
        worker = labours.find((l) =>
          String(l.labourName).trim().toLowerCase() === String(record.labourName).trim().toLowerCase()
        );
      }
      if (!worker && record.labourCode) {
        worker = labours.find((l) =>
          String(l.labourCode).trim().toLowerCase() === String(record.labourCode).trim().toLowerCase()
        );
      }
      if (!worker) return record;

      if (Number(record.labourId) !== Number(worker.id) ||
          !record.labourName ||
          record.labourName === 'Unknown Labourer') {
        changed = true;
        return normalizeAttendanceRecord({
          ...record,
          labourId: Number(worker.id),
          labourName: worker.labourName
        });
      }
      return record;
    });

    if (changed) writeStorage(STORAGE_KEYS.ATTENDANCE, repaired);
    return repaired;
  },

  deleteAttendance: async (id) => {
    try {
      await api.delete(`/api/LabourAttendance/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // Local fallback
    }
    const list = readStorage(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE);
    const updated = list.filter((item) => String(item.id) !== String(id));
    writeStorage(STORAGE_KEYS.ATTENDANCE, updated);
    return { success: true };
  },

  // ── 4. Labour Payments CRUD ──────────────────────
  getPayments: async () => {
    try {
      const res = await api.get('/api/LabourPayments');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) {
        writeStorage(STORAGE_KEYS.PAYMENTS, data);
        return data;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // fallback
    }
    return readStorage(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
  },

  createPayment: async (paymentData) => {
    const list = readStorage(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
    const nextId = list.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const nextCode = `LPY-${String(nextId).padStart(3, '0')}`;

    const amountPaid = Math.max(0, Number(paymentData.amountPaid) || 0);

    let newPayment = {
      id: nextId,
      paymentCode: paymentData.paymentCode || nextCode,
      paymentDate: paymentData.paymentDate || new Date().toISOString().split('T')[0],
      labourId: Number(paymentData.labourId),
      labourName: paymentData.labourName || 'Unknown Labourer',
      amountPaid,
      paymentMode: paymentData.paymentMode || 'Cash',
      bankAccountId: parseOptionalInt(paymentData.bankAccountId),
      cashAccountId: parseOptionalInt(paymentData.cashAccountId),
      referenceNo: paymentData.referenceNo?.trim() || '',
      periodStart: paymentData.periodStart || null,
      periodEnd: paymentData.periodEnd || null,
      notes: paymentData.notes?.trim() || ''
    };

    try {
      const { id: _localId, ...apiPayload } = newPayment;
      const res = await api.post('/api/LabourPayments', apiPayload);
      const created = res?.data?.data || res?.data;
      if (created && (created.id ?? created.Id)) {
        newPayment = { ...newPayment, ...created, pendingSync: false };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      newPayment = { ...newPayment, pendingSync: true };
    }

    const updated = [newPayment, ...list];
    writeStorage(STORAGE_KEYS.PAYMENTS, updated);
    return newPayment;
  },

  updatePayment: async (id, paymentData) => {
    const list = readStorage(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index === -1) throw new Error('Payment record not found');

    let updated = {
      ...list[index],
      ...paymentData,
      id: list[index].id,
      paymentCode: list[index].paymentCode,
      labourId: Number(paymentData.labourId ?? list[index].labourId),
      amountPaid: Math.max(0, Number(paymentData.amountPaid) || list[index].amountPaid),
      bankAccountId: parseOptionalInt(paymentData.bankAccountId ?? list[index].bankAccountId),
      cashAccountId: parseOptionalInt(paymentData.cashAccountId ?? list[index].cashAccountId),
      periodStart: paymentData.periodStart || null,
      periodEnd: paymentData.periodEnd || null
    };

    try {
      const res = await api.put(`/api/LabourPayments/${id}`, updated);
      const saved = res?.data?.data || res?.data;
      if (saved) updated = { ...updated, ...saved, pendingSync: false };
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      updated = { ...updated, pendingSync: true };
    }

    list[index] = updated;
    writeStorage(STORAGE_KEYS.PAYMENTS, list);
    return updated;
  },

  deletePayment: async (id) => {
    try {
      await api.delete(`/api/LabourPayments/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // Local fallback
    }
    const list = readStorage(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
    const updated = list.filter((item) => String(item.id) !== String(id));
    writeStorage(STORAGE_KEYS.PAYMENTS, updated);
    return { success: true };
  },

  getLabourBalances: async () => {
    try {
      const res = await api.get('/api/Labours/balances');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) return data;
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
    }
    return null;
  },

  getLabourSummary: async () => {
    try {
      const res = await api.get('/api/Labours/summary');
      if (res.data) return res.data;
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
    }
    return null;
  },

  // ── 5. Balances & Financial Calculations ─────────
  summarizeAttendanceRecords: summarizeAttendanceRecords,
  calculateLabourBalances: (labours = [], attendance = [], payments = []) => {
    return labours.map((labour) => {
      const labourId = String(labour.id);
      const workerAttendance = attendance.filter((a) => String(a.labourId) === labourId);
      const workerPayments = payments.filter((p) => String(p.labourId) === labourId);

      const totalDaysWorked = workerAttendance.reduce((sum, a) => sum + (Number(a.unitsWorked) || 0), 0);
      const totalEarnedPaise = workerAttendance.reduce((sum, a) => sum + currencyToPaise(a.amount), 0n);
      const totalPaidPaise = workerPayments.reduce((sum, p) => sum + currencyToPaise(p.amountPaid), 0n);
      const totalEarned = paiseToCurrency(totalEarnedPaise);
      const totalPaid = paiseToCurrency(totalPaidPaise);
      const outstandingBalance = paiseToCurrency(totalEarnedPaise - totalPaidPaise);

      return {
        ...labour,
        attendanceCount: workerAttendance.length,
        totalDaysWorked,
        totalEarned,
        totalPaid,
        outstandingBalance,
        lastWorkedDate: workerAttendance.length > 0 ? workerAttendance[0].date : '—',
        lastPaidDate: workerPayments.length > 0 ? workerPayments[0].paymentDate : '—'
      };
    });
  },

  getSummaryMetrics: (labours = [], attendance = [], payments = []) => {
    const totalLabourers = labours.length;
    const activeLabourers = labours.filter((l) => l.status === 'Active').length;
    const totalDaysWorked = attendance.reduce((sum, a) => sum + (Number(a.unitsWorked) || 0), 0);
    const totalLabourCostPaise = attendance.reduce((sum, a) => sum + currencyToPaise(a.amount), 0n);
    const totalPaidAmountPaise = payments.reduce((sum, p) => sum + currencyToPaise(p.amountPaid), 0n);
    const totalLabourCost = paiseToCurrency(totalLabourCostPaise);
    const totalPaidAmount = paiseToCurrency(totalPaidAmountPaise);
    const totalOutstandingBalance = paiseToCurrency(totalLabourCostPaise - totalPaidAmountPaise);

    return {
      totalLabourers,
      activeLabourers,
      totalAttendanceEntries: attendance.length,
      totalDaysWorked,
      totalLabourCost,
      totalPaidAmount,
      totalOutstandingBalance
    };
  }
};

export default labourService;
