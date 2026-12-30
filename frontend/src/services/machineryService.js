import api from './api.js';

// ─── Default Sample Photos (SVG Data URIs) ──────────────────────────────────
export const SAMPLE_PHOTOS = {
  tractor: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%232e7d32"><circle cx="50" cy="50" r="48" fill="%23e8f5e9"/><path d="M25 65a12 12 0 1 0 24 0 12 12 0 1 0-24 0zm45 4a8 8 0 1 0 16 0 8 8 0 1 0-16 0zM35 55l15-25h20v25H35z" fill="%232e7d32"/></svg>',
  harvester: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%23c2410c"><circle cx="50" cy="50" r="48" fill="%23fff7ed"/><rect x="25" y="35" width="40" height="30" rx="4" fill="%23ea580c"/><circle cx="35" cy="70" r="10" fill="%239a3412"/><circle cx="70" cy="70" r="8" fill="%239a3412"/></svg>',
  powerTiller: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%230284c7"><circle cx="50" cy="50" r="48" fill="%23f0f9ff"/><circle cx="40" cy="65" r="12" fill="%230284c7"/><path d="M40 65l30-30h10" stroke="%230369a1" stroke-width="6" stroke-linecap="round"/></svg>',
  sprayer: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%230d9488"><circle cx="50" cy="50" r="48" fill="%23f0fdfa"/><rect x="30" y="30" width="30" height="40" rx="6" fill="%230d9488"/><circle cx="65" cy="68" r="8" fill="%23115e59"/><path d="M60 40h20v15" stroke="%23115e59" stroke-width="4"/></svg>',
  drone: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%23effaf2"/><circle cx="50" cy="50" r="12" fill="%232e7d32"/><circle cx="22" cy="28" r="10" fill="%23166534"/><circle cx="78" cy="28" r="10" fill="%23166534"/><circle cx="22" cy="72" r="10" fill="%23166534"/><circle cx="78" cy="72" r="10" fill="%23166534"/><path d="M31 35l12 8M69 35l-12 8M31 65l12-8M69 65l-12-8M22 28h56M22 72h56" stroke="%23166534" stroke-width="4"/></svg>',
  receipt: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%23475569"><circle cx="50" cy="50" r="48" fill="%23f8fafc"/><rect x="30" y="20" width="40" height="60" rx="3" fill="%23ffffff" stroke="%23cbd5e1" stroke-width="3"/><path d="M38 35h24M38 45h24M38 55h16" stroke="%2364748b" stroke-width="3" stroke-linecap="round"/></svg>',
  rentalHandover: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="%2316a34a"><circle cx="50" cy="50" r="48" fill="%23f0fdf4"/><path d="M30 45l15 15 25-25" stroke="%2316a34a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'
};

// ─── Machine Types ──────────────────────────────────────────────────────────
export const DEFAULT_MACHINE_TYPES = [
  // Tractors
  'Tractor',
  'Mini Tractor',
  'Standard Tractor',
  'Heavy-Duty Tractor',
  'Power Tiller',
  // Land preparation
  'Plough',
  'Cultivator',
  'Rotavator',
  'Harrow',
  'Leveler',
  // Sowing and planting
  'Seed Drill',
  'Planter',
  'Transplanter',
  // Crop care
  'Sprayer',
  'Weeder',
  'Fertilizer Spreader',
  // Harvesting
  'Harvester',
  'Thresher',
  'Reaper',
  'Combine Harvester',
  // Post-harvest
  'Sheller',
  'Cleaner',
  'Dryer',
  'Grain Dryer',
  'Chaff Cutter',
  // Transport and lifting
  'Trailer',
  'Trolley',
  'Water Pump',
  'Irrigation Pump',
  // Aerial spraying
  'Drone',
  'Drone Spraying Machine',
  // Other farm equipment
  'Baler',
  'Brush Cutter',
  'Milking Machine',
  'Other'
];

export const FUEL_TYPES = [
  'Diesel',
  'Petrol',
  'Electric',
  'Battery / Electric',
  'PTO Driven',
  'CNG',
  'Solar',
  'Manual / None',
  'Other'
];

export const MACHINE_STATUSES = [
  'Available',
  'Rented/In Use',
  'Under Repair',
  'Retired'
];

export const USAGE_BASES = [
  { value: 'Hourly', label: 'Hourly basis' },
  { value: 'Daily', label: 'Daily basis' },
  { value: 'Acreage-based', label: 'Acreage-based' },
  { value: 'Fixed charge', label: 'Fixed charge' }
];

export const EXPENSE_TYPES = [
  'Fuel',
  'Repair',
  'Service',
  'Maintenance',
  'Other'
];

// Helper to check if a machine type represents an agricultural drone
export function isDroneType(machineType = '') {
  return String(machineType || '').trim().toLowerCase().includes('drone');
}

// Helper to resolve the default sample photo for a machine type
export function getDefaultPhotoForType(machineType = '') {
  const t = String(machineType || '').toLowerCase();
  if (t.includes('drone')) return SAMPLE_PHOTOS.drone;
  if (t.includes('harvester')) return SAMPLE_PHOTOS.harvester;
  if (t.includes('tiller')) return SAMPLE_PHOTOS.powerTiller;
  if (t.includes('sprayer')) return SAMPLE_PHOTOS.sprayer;
  return SAMPLE_PHOTOS.tractor;
}

// Helper to normalize legacy machine status values
export function normalizeStatus(rawStatus) {
  if (!rawStatus) return 'Available';
  const s = String(rawStatus).trim().toLowerCase();
  if (s === 'available') return 'Available';
  if (s === 'rented' || s === 'in use' || s === 'rented/in use') return 'Rented/In Use';
  if (s === 'active') return 'Available';
  if (s === 'under maintenance' || s === 'under repair' || s === 'maintenance' || s === 'repair') return 'Under Repair';
  if (s === 'retired' || s === 'inactive' || s === 'sold' || s === 'out of service') return 'Retired';
  return 'Available';
}

// ─── Normalization Helpers ───────────────────────────────────────────────────
export function normalizeMachine(raw, index = 0) {
  if (!raw || typeof raw !== 'object') {
    const id = index + 1;
    return {
      id,
      machineCode: `MCH-${String(id).padStart(3, '0')}`,
      machineName: `Machine ${id}`,
      machineType: 'Tractor',
      registrationNo: '',
      purchaseDate: new Date().toISOString().split('T')[0],
      purchaseCost: 0,
      currentValue: 0,
      fuelType: 'Diesel',
      status: 'Available',
      photos: [SAMPLE_PHOTOS.tractor],
      notes: '',
      modelNumber: '',
      manufacturer: '',
      serialNumber: '',
      tankCapacityLitres: null,
      batteryCapacity: '',
      numberOfBatteries: null,
      warrantyExpiryDate: '',
      equipmentPhoto: '',
      rentalRate: null,
      rentalBasis: 'Hourly',
      expenseCount: 0,
      totalExpenses: 0
    };
  }

  const id = raw.id ?? raw.Id ?? index + 1;

  const machineName =
    raw.machineName ||
    raw.machine_name ||
    raw.MachineName ||
    raw.name ||
    raw.Name ||
    `Machine ${id}`;

  const machineCode =
    raw.machineCode ||
    raw.machine_code ||
    raw.MachineCode ||
    raw.code ||
    raw.Code ||
    `MCH-${String(id).padStart(3, '0')}`;

  const machineType =
    raw.machineType ||
    raw.machine_type ||
    raw.MachineType ||
    raw.type ||
    raw.Type ||
    'Tractor';

  const registrationNo = String(
    raw.registrationNo ||
    raw.registration_no ||
    raw.RegistrationNo ||
    raw.regNo ||
    raw.reg_no ||
    ''
  ).toUpperCase();

  const purchaseDate =
    raw.purchaseDate ||
    raw.purchase_date ||
    raw.PurchaseDate ||
    raw.date ||
    new Date().toISOString().split('T')[0];

  const purchaseCost = Number(
    raw.purchaseCost !== undefined
      ? raw.purchaseCost
      : raw.purchase_cost !== undefined
      ? raw.purchase_cost
      : raw.PurchaseCost !== undefined
      ? raw.PurchaseCost
      : 0
  ) || 0;

  const currentValue = Number(
    raw.currentValue !== undefined
      ? raw.currentValue
      : raw.current_value !== undefined
      ? raw.current_value
      : raw.CurrentValue !== undefined
      ? raw.CurrentValue
      : purchaseCost
  ) || 0;

  const fuelType =
    raw.fuelType ||
    raw.fuel_type ||
    raw.FuelType ||
    'Diesel';

  const rawStatus = raw.status || raw.Status || 'Available';
  const status = normalizeStatus(rawStatus);

  const modelNumber = String(raw.modelNumber || raw.model_number || raw.ModelNumber || raw.model || '');
  const manufacturer = String(raw.manufacturer || raw.Manufacturer || raw.brand || '');
  const notes = String(raw.notes || raw.Notes || raw.description || '');
  const serialNumber = String(raw.serialNumber || raw.serial_number || raw.SerialNumber || '');
  const tankCapacityLitres = raw.tankCapacityLitres ?? raw.tank_capacity_litres ?? raw.TankCapacityLitres;
  const batteryCapacity = String(raw.batteryCapacity || raw.battery_capacity || raw.BatteryCapacity || '');
  const numberOfBatteries = raw.numberOfBatteries ?? raw.number_of_batteries ?? raw.NumberOfBatteries;
  const warrantyExpiryDate = String(raw.warrantyExpiryDate || raw.warranty_expiry_date || raw.WarrantyExpiryDate || '');
  const equipmentPhoto = String(raw.equipmentPhoto || raw.equipment_photo || raw.EquipmentPhoto || '');

  // Photos array
  let photos = [];
  if (Array.isArray(raw.photos) && raw.photos.length > 0) {
    photos = raw.photos;
  } else if (raw.photosJson || raw.PhotosJson) {
    try {
      const parsed = JSON.parse(raw.photosJson || raw.PhotosJson);
      if (Array.isArray(parsed) && parsed.length > 0) photos = parsed;
    } catch {
      // ignore invalid json
    }
  }
  if (photos.length === 0) {
    if (raw.photo) {
      photos = [raw.photo];
    } else if (raw.image) {
      photos = [raw.image];
    } else {
      photos = [getDefaultPhotoForType(machineType)];
    }
  }

  const seedMatch = SEED_MACHINERY.find(
    (s) => String(s.id) === String(id) || (machineCode && String(s.machineCode).toLowerCase() === String(machineCode).toLowerCase())
  );
  const rawRentalRate =
    raw.rentalRate ?? raw.rental_rate ?? raw.RentalRate ?? raw.hourlyRate ?? raw.dailyRate ?? raw.rate;
  const parsedRentalRate =
    rawRentalRate !== undefined && rawRentalRate !== null && rawRentalRate !== ''
      ? Number(rawRentalRate)
      : seedMatch?.rentalRate ?? null;
  const rentalRate = parsedRentalRate !== null && !isNaN(parsedRentalRate) && parsedRentalRate > 0
    ? parsedRentalRate
    : null;
  const rentalBasis =
    raw.rentalBasis ||
    raw.rental_basis ||
    raw.RentalBasis ||
    raw.usageBasis ||
    seedMatch?.rentalBasis ||
    'Hourly';

  const expenseCount = Number(raw.expenseCount ?? raw.ExpenseCount ?? 0) || 0;
  const totalExpenses = Number(raw.totalExpenses ?? raw.TotalExpenses ?? 0) || 0;

  return {
    ...raw,
    id,
    machineCode,
    machineName,
    machineType,
    registrationNo,
    purchaseDate: typeof purchaseDate === 'string' ? purchaseDate.split('T')[0] : purchaseDate,
    purchaseCost,
    currentValue,
    fuelType,
    status,
    modelNumber,
    manufacturer,
    notes,
    serialNumber,
    tankCapacityLitres: tankCapacityLitres === undefined || tankCapacityLitres === null || tankCapacityLitres === ''
      ? null
      : Number(tankCapacityLitres) || 0,
    batteryCapacity,
    numberOfBatteries: numberOfBatteries === undefined || numberOfBatteries === null || numberOfBatteries === ''
      ? null
      : Number(numberOfBatteries) || 0,
    warrantyExpiryDate: typeof warrantyExpiryDate === 'string' ? warrantyExpiryDate.split('T')[0] : warrantyExpiryDate,
    equipmentPhoto,
    photos,
    rentalRate,
    rentalBasis,
    expenseCount,
    totalExpenses
  };
}

// ─── Normalization: Farmer Machinery Rental ─────────────────────────────────
export function normalizeRental(raw, index = 0) {
  if (!raw || typeof raw !== 'object') {
    const id = index + 1;
    return {
      id,
      rentalCode: `RNT-${String(id).padStart(3, '0')}`,
      farmerId: 'FMR-001',
      farmerName: 'Farmer',
      farmerContact: '',
      landArea: 1,
      landUnit: 'Acres',
      machineryId: 1,
      machineCode: 'MCH-001',
      machineName: 'Mahindra 575 DI Tractor',
      machineType: 'Tractor',
      startDateTime: new Date().toISOString().slice(0, 16),
      endDateTime: new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16),
      usageBasis: 'Hourly',
      hourlyDuration: 6,
      rate: 800,
      totalCharge: 4800,
      purpose: 'Ploughing',
      photos: [SAMPLE_PHOTOS.rentalHandover],
      notes: '',
      status: 'Active'
    };
  }

  const id = raw.id ?? raw.Id ?? index + 1;
  const rentalCode = raw.rentalCode || raw.RentalCode || `RNT-${String(id).padStart(3, '0')}`;
  const rawFarmerId = raw.farmerId ?? raw.FarmerId ?? raw.farmerCode ?? '';
  const farmerId = rawFarmerId !== '' && rawFarmerId !== null && rawFarmerId !== undefined ? String(rawFarmerId) : '';
  const farmerName = String(raw.farmerName || raw.FarmerName || 'Farmer');
  const farmerContact = String(raw.farmerContact || raw.FarmerContact || raw.contactNumber || raw.mobile || '');
  const landArea = Number(raw.landArea ?? raw.LandArea ?? 1) || 0;
  const landUnit = String(raw.landUnit || raw.LandUnit || 'Acres');

  const machineryId = Number(raw.machineryId ?? raw.MachineryId ?? 1) || 1;
  const machineCode = String(raw.machineCode || raw.MachineCode || `MCH-${String(machineryId).padStart(3, '0')}`);
  const machineName = String(raw.machineName || raw.MachineName || 'Machine');
  const machineType = String(raw.machineType || raw.MachineType || 'Tractor');

  const startDateTime = raw.startDateTime || raw.StartDateTime || new Date().toISOString().slice(0, 16);
  const endDateTime = raw.endDateTime || raw.EndDateTime || new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16);

  const usageBasis = raw.usageBasis || raw.UsageBasis || 'Hourly';
  const hourlyDuration = Number(raw.hourlyDuration ?? raw.HourlyDuration ?? 0) || 0;
  const rate = Number(raw.rate ?? raw.Rate ?? 0) || 0;
  const totalCharge = Number(raw.totalCharge ?? raw.TotalCharge ?? (hourlyDuration * rate)) || 0;

  const purpose = String(raw.purpose || raw.Purpose || raw.reason || 'Field work');
  const notes = String(raw.notes || raw.Notes || raw.remarks || '');
  const status = raw.status || raw.Status || 'Active';

  let photos = [];
  if (Array.isArray(raw.photos) && raw.photos.length > 0) {
    photos = raw.photos;
  } else if (raw.photosJson || raw.PhotosJson) {
    try {
      const parsed = JSON.parse(raw.photosJson || raw.PhotosJson);
      if (Array.isArray(parsed) && parsed.length > 0) photos = parsed;
    } catch {
      // ignore invalid json
    }
  }
  if (photos.length === 0) {
    if (raw.photo) {
      photos = [raw.photo];
    } else {
      photos = [SAMPLE_PHOTOS.rentalHandover];
    }
  }

  return {
    ...raw,
    id,
    rentalCode,
    farmerId,
    farmerName,
    farmerContact,
    landArea,
    landUnit,
    machineryId,
    machineCode,
    machineName,
    machineType,
    startDateTime,
    endDateTime,
    usageBasis,
    hourlyDuration,
    rate,
    totalCharge,
    purpose,
    photos,
    notes,
    status
  };
}

// ─── Normalization: Machinery Expenses ──────────────────────────────────────
export function normalizeExpense(raw, index = 0) {
  if (!raw || typeof raw !== 'object') {
    const id = index + 1;
    return {
      id,
      expenseCode: `EXP-${String(id).padStart(3, '0')}`,
      machineryId: 1,
      machineCode: 'MCH-001',
      machineName: 'Mahindra 575 DI Tractor',
      expenseType: 'Fuel',
      date: new Date().toISOString().split('T')[0],
      amount: 0,
      quantity: null,
      unit: '',
      supplier: '',
      description: '',
      receiptPhoto: SAMPLE_PHOTOS.receipt,
      additionalPhotos: [],
      operator: '',
      remarks: '',
      notes: ''
    };
  }

  const id = raw.id ?? raw.Id ?? index + 1;
  const expenseCode = raw.expenseCode || raw.ExpenseCode || `EXP-${String(id).padStart(3, '0')}`;
  const machineryId = raw.machineryId ?? raw.MachineryId ?? 1;
  const machineCode = raw.machineCode || raw.MachineCode || (machineryId ? `MCH-${String(machineryId).padStart(3, '0')}` : '');
  const machineName = raw.machineName || raw.MachineName || raw.machine_name || 'Machine';
  
  // Standardize expense type: Fuel, Repair, Service, Maintenance, or Other
  let expenseType = raw.expenseType || raw.ExpenseType || raw.expense_type || 'Fuel';
  if (expenseType === 'Repair & Spare Parts') expenseType = 'Repair';
  if (expenseType === 'Operator Wages') expenseType = 'Other';
  if (expenseType === 'Insurance & Registration') expenseType = 'Other';

  const rawDate = raw.date || raw.Date || raw.expenseDate || new Date().toISOString().split('T')[0];
  const date = typeof rawDate === 'string' ? rawDate.split('T')[0] : rawDate;
  const amount = Number(raw.amount ?? raw.Amount ?? 0) || 0;

  const quantity = raw.quantity !== undefined && raw.quantity !== null && raw.quantity !== ''
    ? Number(raw.quantity)
    : null;
  const unit = String(raw.unit || raw.Unit || (expenseType === 'Fuel' ? 'Litres' : ''));

  const supplier = String(raw.supplier || raw.Supplier || raw.provider || raw.operator || '');
  const description = String(raw.description || raw.Description || raw.remarks || raw.Remarks || '');
  const notes = String(raw.notes || raw.Notes || '');
  const operator = String(raw.operator || raw.Operator || '');
  const remarks = String(raw.remarks || raw.Remarks || description);

  const receiptPhoto =
    raw.receiptPhoto ||
    raw.receiptAttachmentUrl ||
    raw.ReceiptAttachmentUrl ||
    raw.receipt ||
    raw.billPhoto ||
    SAMPLE_PHOTOS.receipt;
  const additionalPhotos = Array.isArray(raw.additionalPhotos) ? raw.additionalPhotos : [];

  return {
    ...raw,
    id,
    expenseCode,
    machineryId,
    machineCode,
    machineName,
    expenseType,
    date,
    amount,
    quantity,
    unit,
    supplier,
    description,
    receiptPhoto,
    additionalPhotos,
    operator,
    remarks,
    notes
  };
}

// ─── Machine Code Natural Sorting Helpers ────────────────────────────────────
export function extractMachineCodeNumber(code, fallbackId = 0) {
  if (typeof code === 'number') return code;
  if (!code && fallbackId) return Number(fallbackId) || 0;
  const str = String(code || '').trim();
  const match = str.match(/\d+/g);
  if (match && match.length > 0) {
    const num = parseInt(match[match.length - 1], 10);
    if (!isNaN(num)) return num;
  }
  return Number(fallbackId) || 0;
}

export function compareMachineCodes(a, b, direction = 'asc') {
  const codeA = a?.machineCode || (a?.id ? `MCH-${String(a.id).padStart(3, '0')}` : '');
  const codeB = b?.machineCode || (b?.id ? `MCH-${String(b.id).padStart(3, '0')}` : '');

  const numA = extractMachineCodeNumber(codeA, a?.id);
  const numB = extractMachineCodeNumber(codeB, b?.id);

  let diff = 0;
  if (numA !== numB) {
    diff = numA - numB;
  } else {
    diff = codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
  }

  if (diff === 0) {
    diff = (Number(a?.id) || 0) - (Number(b?.id) || 0);
  }

  return direction === 'desc' ? -diff : diff;
}

// ─── Default Realistic Seed Data ─────────────────────────────────────────────
export const SEED_MACHINERY = [
  {
    id: 1,
    machineCode: 'MCH-001',
    machineName: 'Mahindra 575 DI Tractor',
    machineType: 'Tractor',
    registrationNo: 'AP 16 CZ 4521',
    purchaseDate: '2022-04-15',
    purchaseCost: 750000,
    currentValue: 610000,
    fuelType: 'Diesel',
    status: 'Rented/In Use',
    rentalBasis: 'Hourly',
    rentalRate: 850,
    photos: [SAMPLE_PHOTOS.tractor],
    modelNumber: '575 DI (45 HP)',
    manufacturer: 'Mahindra & Mahindra',
    notes: 'Primary heavy farm tractor for ploughing, rotavating, and trailer haulage',
    expenseCount: 2,
    totalExpenses: 5400
  },
  {
    id: 2,
    machineCode: 'MCH-002',
    machineName: 'VST Shakti 130 DI Power Tiller',
    machineType: 'Power Tiller',
    registrationNo: 'AP 16 TL 8812',
    purchaseDate: '2023-01-20',
    purchaseCost: 225000,
    currentValue: 195000,
    fuelType: 'Diesel',
    status: 'Available',
    rentalBasis: 'Daily',
    rentalRate: 1600,
    photos: [SAMPLE_PHOTOS.powerTiller],
    modelNumber: '130 DI (13 HP)',
    manufacturer: 'VST Tillers Tractors Ltd',
    notes: 'Used for wet paddy puddle preparation and secondary tilling',
    expenseCount: 1,
    totalExpenses: 1800
  },
  {
    id: 3,
    machineCode: 'MCH-003',
    machineName: 'Honda F300 Power Weeder',
    machineType: 'Weeder',
    registrationNo: 'AP 16 PW 1042',
    purchaseDate: '2023-06-10',
    purchaseCost: 58000,
    currentValue: 48000,
    fuelType: 'Petrol',
    status: 'Available',
    rentalBasis: 'Fixed charge',
    rentalRate: 1200,
    photos: [SAMPLE_PHOTOS.powerTiller],
    modelNumber: 'F300 4-Stroke OHV',
    manufacturer: 'Honda India Power Products',
    notes: 'Inter-row de-weeding in Chilli, Cotton and vegetable parcels',
    expenseCount: 1,
    totalExpenses: 650
  },
  {
    id: 4,
    machineCode: 'MCH-004',
    machineName: 'Aspee HTP Tractor Mounted Sprayer',
    machineType: 'Sprayer',
    registrationNo: 'AP 16 SP 3390',
    purchaseDate: '2021-11-05',
    purchaseCost: 115000,
    currentValue: 85000,
    fuelType: 'PTO Driven',
    status: 'Under Repair',
    rentalBasis: 'Hourly',
    rentalRate: 450,
    photos: [SAMPLE_PHOTOS.sprayer],
    modelNumber: 'HTP 50 Bar Triple Piston',
    manufacturer: 'Aspee Group',
    notes: 'Scheduled for pressure regulator valve replacement and filter renewal',
    expenseCount: 1,
    totalExpenses: 3200
  },
  {
    id: 5,
    machineCode: 'MCH-005',
    machineName: 'Preet 987 Multi-Crop Combine Harvester',
    machineType: 'Combine Harvester',
    registrationNo: 'AP 07 HV 9901',
    purchaseDate: '2020-10-18',
    purchaseCost: 2450000,
    currentValue: 1780000,
    fuelType: 'Diesel',
    status: 'Available',
    rentalBasis: 'Acreage-based',
    rentalRate: 2200,
    photos: [SAMPLE_PHOTOS.harvester],
    modelNumber: 'Preet 987 Deluxe (101 HP)',
    manufacturer: 'Preet Agro Industries',
    notes: 'Paddy and wheat harvesting with 14-foot cutter bar',
    expenseCount: 2,
    totalExpenses: 14500
  },
  {
    id: 6,
    machineCode: 'MCH-006',
    machineName: 'Shaktiman Semi Champion Rotavator',
    machineType: 'Rotavator',
    registrationNo: 'AP 16 RT 2245',
    purchaseDate: '2022-08-25',
    purchaseCost: 135000,
    currentValue: 110000,
    fuelType: 'PTO Driven',
    status: 'Available',
    rentalBasis: 'Hourly',
    rentalRate: 600,
    photos: [SAMPLE_PHOTOS.tractor],
    modelNumber: 'Semi Champion 48-Blade (6ft)',
    manufacturer: 'Shaktiman (Tirth Agro)',
    notes: 'Secondary tillage implement with multi-speed gearbox',
    expenseCount: 1,
    totalExpenses: 1200
  },
  {
    id: 7,
    machineCode: 'MCH-007',
    machineName: 'KisanKraft KK-BPS-500 Battery Sprayer',
    machineType: 'Sprayer',
    registrationNo: 'AP 16 BS 7712',
    purchaseDate: '2024-02-14',
    purchaseCost: 6500,
    currentValue: 5800,
    fuelType: 'Battery / Electric',
    status: 'Retired',
    rentalBasis: 'Daily',
    rentalRate: 300,
    photos: [SAMPLE_PHOTOS.sprayer],
    modelNumber: '12V 12Ah Knapsack 16L',
    manufacturer: 'KisanKraft Machine Tools',
    notes: 'Auxiliary knapsack unit kept on standby in store room',
    expenseCount: 0,
    totalExpenses: 0
  },
  {
    id: 8,
    machineCode: 'MCH-008',
    machineName: 'AGRIMAN DJI Agras Drone',
    machineType: 'Drone Spraying Machine',
    registrationNo: '',
    purchaseDate: '2025-09-12',
    purchaseCost: 485000,
    currentValue: 440000,
    fuelType: 'Battery / Electric',
    status: 'Available',
    rentalBasis: 'Acreage-based',
    rentalRate: 350,
    photos: [SAMPLE_PHOTOS.drone],
    modelNumber: 'Agras T40',
    manufacturer: 'DJI Agriculture',
    serialNumber: 'AGT40-2025-008',
    tankCapacityLitres: 40,
    batteryCapacity: '30000 mAh',
    numberOfBatteries: 2,
    warrantyExpiryDate: '2027-09-12',
    equipmentPhoto: SAMPLE_PHOTOS.drone,
    notes: 'High-capacity agricultural spraying drone with dual battery operations',
    expenseCount: 0,
    totalExpenses: 0
  }
];

export const SEED_RENTALS = [
  {
    id: 1,
    rentalCode: 'RNT-001',
    farmerId: 'FMR-001',
    farmerName: 'Ramesh Reddy',
    farmerContact: '9848022338',
    landArea: 4.5,
    landUnit: 'Acres',
    machineryId: 1,
    machineCode: 'MCH-001',
    machineName: 'Mahindra 575 DI Tractor',
    machineType: 'Tractor',
    startDateTime: '2026-11-23T08:00',
    endDateTime: '2026-11-23T17:00',
    usageBasis: 'Hourly',
    hourlyDuration: 9,
    rate: 850,
    totalCharge: 7650,
    purpose: 'Deep ploughing & rotavating for upcoming Rabi paddy parcel',
    photos: [SAMPLE_PHOTOS.rentalHandover],
    notes: 'Delivered with full tank diesel. Operator Venkat provided.',
    status: 'Active'
  },
  {
    id: 2,
    rentalCode: 'RNT-002',
    farmerId: 'FMR-002',
    farmerName: 'Suresh Patel',
    farmerContact: '9440188231',
    landArea: 6.0,
    landUnit: 'Acres',
    machineryId: 5,
    machineCode: 'MCH-005',
    machineName: 'Preet 987 Multi-Crop Combine Harvester',
    machineType: 'Combine Harvester',
    startDateTime: '2026-11-25T07:00',
    endDateTime: '2026-11-25T19:00',
    usageBasis: 'Acreage-based',
    hourlyDuration: 12,
    rate: 2200,
    totalCharge: 13200,
    purpose: 'Paddy grain harvesting and field straw chopping',
    photos: [SAMPLE_PHOTOS.rentalHandover],
    notes: 'Advance booking confirmed. Advance token ₹5,000 received.',
    status: 'Scheduled'
  },
  {
    id: 3,
    rentalCode: 'RNT-003',
    farmerId: 'FMR-003',
    farmerName: 'K. Venkat Rao',
    farmerContact: '9885544120',
    landArea: 2.5,
    landUnit: 'Acres',
    machineryId: 2,
    machineCode: 'MCH-002',
    machineName: 'VST Shakti 130 DI Power Tiller',
    machineType: 'Power Tiller',
    startDateTime: '2026-11-18T08:00',
    endDateTime: '2026-11-19T18:00',
    usageBasis: 'Daily',
    hourlyDuration: 20,
    rate: 1600,
    totalCharge: 3200,
    purpose: 'Wet field puddling and nursery plot tilling',
    photos: [SAMPLE_PHOTOS.rentalHandover],
    notes: '2-day rental completed. Machine returned clean and inspected.',
    status: 'Completed'
  },
  {
    id: 4,
    rentalCode: 'RNT-004',
    farmerId: 'FMR-004',
    farmerName: 'Anand Sharma',
    farmerContact: '9701234567',
    landArea: 1.5,
    landUnit: 'Acres',
    machineryId: 3,
    machineCode: 'MCH-003',
    machineName: 'Honda F300 Power Weeder',
    machineType: 'Weeder',
    startDateTime: '2026-11-15T09:00',
    endDateTime: '2026-11-15T15:00',
    usageBasis: 'Fixed charge',
    hourlyDuration: 6,
    rate: 1200,
    totalCharge: 1200,
    purpose: 'Chilli row weeding and soil aerating',
    photos: [SAMPLE_PHOTOS.rentalHandover],
    notes: 'Full payment settled via UPI on return.',
    status: 'Completed'
  }
];

export const SEED_EXPENSES = [
  {
    id: 1,
    expenseCode: 'EXP-001',
    machineryId: 1,
    machineCode: 'MCH-001',
    machineName: 'Mahindra 575 DI Tractor',
    expenseType: 'Fuel',
    date: '2026-11-12',
    amount: 3200,
    quantity: 35,
    unit: 'Litres',
    supplier: 'HPCL Fuel Station Vijayawada',
    description: '35L Diesel batch for field ploughing operation',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Ramesh Reddy',
    remarks: 'Invoice #HP-9921',
    notes: 'Paid via Farm Fuel Card'
  },
  {
    id: 2,
    expenseCode: 'EXP-002',
    machineryId: 1,
    machineCode: 'MCH-001',
    machineName: 'Mahindra 575 DI Tractor',
    expenseType: 'Service',
    date: '2026-11-05',
    amount: 2200,
    quantity: 1,
    unit: 'Kit',
    supplier: 'Srinivas Service Workshop',
    description: '150-hour scheduled service: Engine oil 15W40 and oil filter renewal',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Workshop Vijayawada',
    remarks: 'Next scheduled check at 300 hrs',
    notes: 'Replaced genuine Mahindra lube filter'
  },
  {
    id: 3,
    expenseCode: 'EXP-003',
    machineryId: 2,
    machineCode: 'MCH-002',
    machineName: 'VST Shakti 130 DI Power Tiller',
    expenseType: 'Fuel',
    date: '2026-11-10',
    amount: 1800,
    quantity: 20,
    unit: 'Litres',
    supplier: 'Indian Oil Petrol Pump',
    description: 'Diesel batch for puddling preparation',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Venkataiah',
    remarks: 'Cash bill #IOC-4412',
    notes: ''
  },
  {
    id: 4,
    expenseCode: 'EXP-004',
    machineryId: 3,
    machineCode: 'MCH-003',
    machineName: 'Honda F300 Power Weeder',
    expenseType: 'Fuel',
    date: '2026-11-15',
    amount: 650,
    quantity: 6,
    unit: 'Litres',
    supplier: 'Bharat Petroleum',
    description: '6L Petrol refill for chilli inter-row weed clearance',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Anji',
    remarks: 'Receipt attached',
    notes: ''
  },
  {
    id: 5,
    expenseCode: 'EXP-005',
    machineryId: 4,
    machineCode: 'MCH-004',
    machineName: 'Aspee HTP Tractor Mounted Sprayer',
    expenseType: 'Repair',
    date: '2026-11-14',
    amount: 3200,
    quantity: 1,
    unit: 'Valve Set',
    supplier: 'Sri Lakshmi Agri Spares',
    description: 'HTP triple-piston valve kit replacement and 50m hose overhaul',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Sri Lakshmi Spares',
    remarks: 'Warranty 6 months on replacement valves',
    notes: 'Machine currently in workshop testing'
  },
  {
    id: 6,
    expenseCode: 'EXP-006',
    machineryId: 5,
    machineCode: 'MCH-005',
    machineName: 'Preet 987 Multi-Crop Combine Harvester',
    expenseType: 'Fuel',
    date: '2026-11-02',
    amount: 8500,
    quantity: 92,
    unit: 'Litres',
    supplier: 'HPCL Highway Station',
    description: '92L High-speed diesel bulk refill for parcel harvesting',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Gurpreet Singh',
    remarks: 'Refuel voucher #8831',
    notes: ''
  },
  {
    id: 7,
    expenseCode: 'EXP-007',
    machineryId: 5,
    machineCode: 'MCH-005',
    machineName: 'Preet 987 Multi-Crop Combine Harvester',
    expenseType: 'Maintenance',
    date: '2026-11-03',
    amount: 6000,
    quantity: 1,
    unit: 'Service',
    supplier: 'Preet Authorized Service Hub',
    description: 'Cutter bar blade sharpening, elevator belt tensioning and hydraulic check',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Preet Service Eng.',
    remarks: 'Pre-season full checkup',
    notes: ''
  },
  {
    id: 8,
    expenseCode: 'EXP-008',
    machineryId: 6,
    machineCode: 'MCH-006',
    machineName: 'Shaktiman Semi Champion Rotavator',
    expenseType: 'Maintenance',
    date: '2026-10-28',
    amount: 1200,
    quantity: 3,
    unit: 'Litres',
    supplier: 'Workshop Vijayawada',
    description: 'Rotavator gearbox gear oil 90EP replacement and side gear check',
    receiptPhoto: SAMPLE_PHOTOS.receipt,
    additionalPhotos: [],
    operator: 'Mechanic Ramesh',
    remarks: 'Routine 6-month gear lube replacement',
    notes: ''
  }
];

export const SEED_LOOKUPS = {
  machineTypes: DEFAULT_MACHINE_TYPES,
  fuelTypes: FUEL_TYPES,
  statuses: MACHINE_STATUSES,
  usageBases: USAGE_BASES,
  expenseTypes: EXPENSE_TYPES
};

// ─── Storage Keys & Helpers ──────────────────────────────────────────────────
const STORAGE_KEY_MACHINERY = 'agriman_machinery_data';
const STORAGE_KEY_RENTALS = 'agriman_machinery_rentals';
const STORAGE_KEY_EXPENSES = 'agriman_machinery_expenses';
const STORAGE_KEY_CUSTOM_TYPES = 'agriman_machinery_custom_types';

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.warn(`[machineryService] Error reading ${key}:`, e);
  }
  return fallback;
}

function syncMachineStatusesWithRentals(machines, rentals) {
  const activeMachineIds = new Set(
    (rentals || [])
      .filter((r) => r.status === 'Active')
      .map((r) => String(r.machineryId))
  );
  return (machines || []).map((m) => {
    if (m.status === 'Under Repair' || m.status === 'Retired') return m;
    const nextStatus = activeMachineIds.has(String(m.id)) ? 'Rented/In Use' : 'Available';
    return m.status === nextStatus ? m : { ...m, status: nextStatus };
  });
}

function writeStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`[machineryService] Error writing ${key}:`, e);
  }
}

function isHttpResponseError(err) {
  return Boolean(err && err.response);
}

function rethrowHttpError(err) {
  const msg =
    err?.response?.data?.message ||
    err?.response?.data?.title ||
    err?.message ||
    'Request failed';
  const wrapped = new Error(msg);
  wrapped.response = err.response;
  throw wrapped;
}

function parseOptionalInt(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isInteger(val) && val > 0 ? val : null;
  const trimmed = String(val).trim();
  if (/^\d+$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return n > 0 ? n : null;
  }
  return null;
}

// ─── Machinery & Equipment Service ──────────────────────────────────────────
export const machineryService = {
  // ─────────────────────────────────────────────────────────────────────────
  // 1. MACHINE TYPES & LOOKUPS
  // ─────────────────────────────────────────────────────────────────────────
  getMachineTypes: () => {
    const custom = readStorage(STORAGE_KEY_CUSTOM_TYPES, []);
    const merged = [...DEFAULT_MACHINE_TYPES];
    custom.forEach((t) => {
      if (t && !merged.includes(t)) {
        // Insert custom types before 'Other'
        const otherIdx = merged.indexOf('Other');
        if (otherIdx !== -1) merged.splice(otherIdx, 0, t);
        else merged.push(t);
      }
    });
    return merged;
  },

  addCustomMachineType: (newType) => {
    if (!newType || typeof newType !== 'string') return;
    const trimmed = newType.trim();
    if (!trimmed) return;
    const custom = readStorage(STORAGE_KEY_CUSTOM_TYPES, []);
    if (!custom.includes(trimmed) && !DEFAULT_MACHINE_TYPES.includes(trimmed)) {
      custom.push(trimmed);
      writeStorage(STORAGE_KEY_CUSTOM_TYPES, custom);
    }
  },

  getMachineryLookups: async () => {
    try {
      const res = await api.get('/api/Machinery/lookups');
      if (res.data) {
        return {
          machineTypes: machineryService.getMachineTypes(),
          fuelTypes: FUEL_TYPES,
          statuses: MACHINE_STATUSES,
          usageBases: USAGE_BASES,
          expenseTypes: EXPENSE_TYPES
        };
      }
    } catch {
      // offline fallback
    }
    return {
      machineTypes: machineryService.getMachineTypes(),
      fuelTypes: FUEL_TYPES,
      statuses: MACHINE_STATUSES,
      usageBases: USAGE_BASES,
      expenseTypes: EXPENSE_TYPES
    };
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 2. MACHINERY FLEET CRUD
  // ─────────────────────────────────────────────────────────────────────────
  getMachinery: async (params = {}) => {
    try {
      const queryParams = {};
      if (params.search) queryParams.search = params.search;
      if (params.machineType && params.machineType !== 'All') queryParams.machineType = params.machineType;
      if (params.fuelType && params.fuelType !== 'All') queryParams.fuelType = params.fuelType;
      if (params.status && params.status !== 'All') queryParams.status = params.status;

      const res = await api.get('/api/Machinery', { params: queryParams });
      const rawData =
        Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.items)
          ? res.data.items
          : Array.isArray(res.data?.Items)
          ? res.data.Items
          : Array.isArray(res.data?.data)
          ? res.data.data
          : null;

      if (Array.isArray(rawData)) {
        const localMachines = readStorage(STORAGE_KEY_MACHINERY, []).map(normalizeMachine);
        const localById = new Map(localMachines.map((m) => [String(m.id), m]));
        const currentRentals = readStorage(STORAGE_KEY_RENTALS, []).map(normalizeRental);
        const normalized = syncMachineStatusesWithRentals(
          rawData.map((item, idx) => {
            const norm = normalizeMachine(item, idx);
            const localMatch = localById.get(String(norm.id));
            return {
              ...norm,
              rentalRate: norm.rentalRate ?? localMatch?.rentalRate ?? null,
              rentalBasis: norm.rentalBasis || localMatch?.rentalBasis || 'Hourly'
            };
          }),
          currentRentals
        );
        normalized.sort((a, b) => compareMachineCodes(a, b, 'asc'));
        if (!params.search && !params.machineType && !params.fuelType && !params.status) {
          writeStorage(STORAGE_KEY_MACHINERY, normalized);
        }
        return normalized;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    let list = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map((item, idx) => normalizeMachine(item, idx));
    list.sort((a, b) => compareMachineCodes(a, b, 'asc'));

    if (params.search) {
      const term = params.search.toLowerCase();
      list = list.filter((m) =>
        (m.machineName || '').toLowerCase().includes(term) ||
        (m.registrationNo || '').toLowerCase().includes(term) ||
        (m.serialNumber || '').toLowerCase().includes(term) ||
        (m.modelNumber || '').toLowerCase().includes(term) ||
        (m.manufacturer || '').toLowerCase().includes(term) ||
        (m.machineCode || '').toLowerCase().includes(term) ||
        (m.machineType || '').toLowerCase().includes(term)
      );
    }
    if (params.machineType && params.machineType !== 'All') {
      list = list.filter((m) => m.machineType === params.machineType);
    }
    if (params.fuelType && params.fuelType !== 'All') {
      list = list.filter((m) => m.fuelType === params.fuelType);
    }
    if (params.status && params.status !== 'All') {
      list = list.filter((m) => m.status === params.status);
    }
    return list;
  },

  getMachineById: async (id) => {
    try {
      const res = await api.get(`/api/Machinery/${id}`);
      const data = res.data?.data || res.data;
      if (data && (data.id || data.Id)) return normalizeMachine(data);
    } catch {
      // offline fallback
    }
    const list = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    return list.find((m) => String(m.id) === String(id)) || null;
  },

  createMachine: async (machineData) => {
    const list = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const nextId = list.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0) + 1;
    const nextCode = machineryService.generateMachineCode(list);

    const payload = {
      machineName: (machineData.machineName || `Machine ${nextId}`).trim(),
      machineCode: (machineData.machineCode || nextCode).trim(),
      machineType: (machineData.machineType || 'Tractor').trim(),
      registrationNo: machineData.registrationNo ? machineData.registrationNo.trim().toUpperCase() : '',
      purchaseDate: machineData.purchaseDate || new Date().toISOString().split('T')[0],
      purchaseCost: Number(machineData.purchaseCost) || 0,
      currentValue: machineData.currentValue !== '' && machineData.currentValue !== undefined
        ? Number(machineData.currentValue)
        : Number(machineData.purchaseCost) || 0,
      fuelType: machineData.fuelType || (isDroneType(machineData.machineType) ? 'Battery / Electric' : 'Diesel'),
      status: normalizeStatus(machineData.status || 'Available'),
      photos: Array.isArray(machineData.photos) && machineData.photos.length > 0
        ? machineData.photos
        : [getDefaultPhotoForType(machineData.machineType)],
      modelNumber: machineData.modelNumber ? machineData.modelNumber.trim() : '',
      manufacturer: machineData.manufacturer ? machineData.manufacturer.trim() : '',
      notes: machineData.notes ? machineData.notes.trim() : '',
      serialNumber: machineData.serialNumber ? machineData.serialNumber.trim() : '',
      tankCapacityLitres: machineData.tankCapacityLitres !== '' && machineData.tankCapacityLitres !== undefined && machineData.tankCapacityLitres !== null
        ? Number(machineData.tankCapacityLitres)
        : null,
      batteryCapacity: machineData.batteryCapacity ? machineData.batteryCapacity.trim() : '',
      numberOfBatteries: machineData.numberOfBatteries !== '' && machineData.numberOfBatteries !== undefined && machineData.numberOfBatteries !== null
        ? Number(machineData.numberOfBatteries)
        : null,
      warrantyExpiryDate: machineData.warrantyExpiryDate || null,
      equipmentPhoto: machineData.equipmentPhoto || '',
      rentalRate: machineData.rentalRate !== undefined && machineData.rentalRate !== null && machineData.rentalRate !== ''
        ? Number(machineData.rentalRate)
        : null,
      rentalBasis: machineData.rentalBasis || (isDroneType(machineData.machineType) ? 'Acreage-based' : 'Hourly')
    };

    const apiPayload = {
      ...payload,
      photosJson: JSON.stringify(payload.photos || [])
    };

    let createdRecord = null;
    try {
      const res = await api.post('/api/Machinery', apiPayload);
      if (res.data) createdRecord = normalizeMachine(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!createdRecord) {
      createdRecord = normalizeMachine({ ...payload, id: nextId }, nextId - 1);
    }

    const updated = [createdRecord, ...list.filter((m) => String(m.id) !== String(createdRecord.id))];
    writeStorage(STORAGE_KEY_MACHINERY, updated);

    // Save custom type if not exists
    machineryService.addCustomMachineType(payload.machineType);

    return createdRecord;
  },

  updateMachine: async (id, machineData) => {
    const list = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const existing = list.find((m) => String(m.id) === String(id));
    if (!existing) throw new Error('Machinery record not found');

    const payload = {
      machineName: (machineData.machineName ?? existing.machineName).trim(),
      machineCode: machineData.machineCode || existing.machineCode,
      machineType: (machineData.machineType ?? existing.machineType).trim(),
      registrationNo: machineData.registrationNo !== undefined
        ? (machineData.registrationNo ? machineData.registrationNo.trim().toUpperCase() : '')
        : existing.registrationNo,
      purchaseDate: machineData.purchaseDate || existing.purchaseDate,
      purchaseCost: machineData.purchaseCost !== undefined ? Number(machineData.purchaseCost) : existing.purchaseCost,
      currentValue: machineData.currentValue !== undefined ? Number(machineData.currentValue) : existing.currentValue,
      fuelType: machineData.fuelType ?? existing.fuelType,
      status: normalizeStatus(machineData.status ?? existing.status),
      photos: Array.isArray(machineData.photos) ? machineData.photos : existing.photos,
      modelNumber: machineData.modelNumber !== undefined ? machineData.modelNumber : existing.modelNumber,
      manufacturer: machineData.manufacturer !== undefined ? machineData.manufacturer : existing.manufacturer,
      notes: machineData.notes !== undefined ? machineData.notes : existing.notes,
      serialNumber: machineData.serialNumber !== undefined ? machineData.serialNumber : existing.serialNumber,
      tankCapacityLitres: machineData.tankCapacityLitres !== undefined
        ? (machineData.tankCapacityLitres === '' || machineData.tankCapacityLitres === null ? null : Number(machineData.tankCapacityLitres))
        : existing.tankCapacityLitres,
      batteryCapacity: machineData.batteryCapacity !== undefined ? machineData.batteryCapacity : existing.batteryCapacity,
      numberOfBatteries: machineData.numberOfBatteries !== undefined
        ? (machineData.numberOfBatteries === '' || machineData.numberOfBatteries === null ? null : Number(machineData.numberOfBatteries))
        : existing.numberOfBatteries,
      warrantyExpiryDate: machineData.warrantyExpiryDate !== undefined
        ? (machineData.warrantyExpiryDate || null)
        : (existing.warrantyExpiryDate || null),
      equipmentPhoto: machineData.equipmentPhoto !== undefined ? machineData.equipmentPhoto : existing.equipmentPhoto,
      rentalRate: machineData.rentalRate !== undefined ? machineData.rentalRate : existing.rentalRate,
      rentalBasis: machineData.rentalBasis !== undefined ? machineData.rentalBasis : existing.rentalBasis
    };

    const apiPayload = {
      ...payload,
      photosJson: JSON.stringify(payload.photos || [])
    };

    let updatedRecord = null;
    try {
      const res = await api.put(`/api/Machinery/${id}`, apiPayload);
      if (res.data) updatedRecord = normalizeMachine(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!updatedRecord) {
      updatedRecord = normalizeMachine({ ...existing, ...payload, id: existing.id });
    }

    const updatedList = list.map((m) => (String(m.id) === String(id) ? updatedRecord : m));
    writeStorage(STORAGE_KEY_MACHINERY, updatedList);

    machineryService.addCustomMachineType(payload.machineType);
    return updatedRecord;
  },

  deleteMachine: async (id) => {
    try {
      await api.delete(`/api/Machinery/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const list = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const filtered = list.filter((m) => String(m.id) !== String(id));
    writeStorage(STORAGE_KEY_MACHINERY, filtered);
    return true;
  },

  generateMachineCode: (existingList = []) => {
    let maxNum = 0;
    existingList.forEach((m) => {
      const match = (m?.machineCode || '').match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `MCH-${String(maxNum + 1).padStart(3, '0')}`;
  },

  getMachinerySummary: async () => {
    try {
      const res = await api.get('/api/Machinery/summary');
      if (res.data) {
        return {
          totalMachines: Number(res.data.totalMachines ?? res.data.TotalMachines ?? 0),
          availableMachines: Number(res.data.availableMachines ?? res.data.AvailableMachines ?? 0),
          rentedMachines: Number(res.data.rentedMachines ?? res.data.RentedMachines ?? 0),
          underRepairMachines: Number(res.data.underMaintenanceMachines ?? res.data.UnderMaintenanceMachines ?? 0),
          retiredMachines: Number(res.data.inactiveMachines ?? res.data.InactiveMachines ?? 0),
          totalPurchaseCost: Number(res.data.totalPurchaseCost ?? res.data.TotalPurchaseCost ?? 0),
          totalCurrentValue: Number(res.data.totalCurrentValue ?? res.data.TotalCurrentValue ?? 0),
          totalExpenseRecords: Number(res.data.totalExpenseRecords ?? res.data.TotalExpenseRecords ?? 0),
          totalExpenseAmount: Number(res.data.totalExpenseAmount ?? res.data.TotalExpenseAmount ?? 0),
          totalRentalRevenue: Number(res.data.totalRentalRevenue ?? res.data.TotalRentalRevenue ?? 0)
        };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    const machines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const expenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    const rentals = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);

    return {
      totalMachines: machines.length,
      availableMachines: machines.filter((m) => m.status === 'Available').length,
      rentedMachines: machines.filter((m) => m.status === 'Rented/In Use').length,
      underRepairMachines: machines.filter((m) => m.status === 'Under Repair').length,
      retiredMachines: machines.filter((m) => m.status === 'Retired').length,
      totalPurchaseCost: machines.reduce((sum, m) => sum + (Number(m.purchaseCost) || 0), 0),
      totalCurrentValue: machines.reduce((sum, m) => sum + (Number(m.currentValue) || 0), 0),
      totalExpenseRecords: expenses.length,
      totalExpenseAmount: expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
      totalRentalRecords: rentals.length,
      activeRentals: rentals.filter((r) => r.status === 'Active').length,
      totalRentalRevenue: rentals.filter((r) => r.status !== 'Cancelled').reduce((sum, r) => sum + (Number(r.totalCharge) || 0), 0)
    };
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 3. FARMER MACHINERY RENTALS CRUD & OVERLAP LOGIC
  // ─────────────────────────────────────────────────────────────────────────
  getRentals: async (params = {}) => {
    try {
      const queryParams = {};
      if (params.search) queryParams.search = params.search;
      if (params.status && params.status !== 'All') queryParams.status = params.status;
      if (params.machineryId && params.machineryId !== 'All') queryParams.machineryId = params.machineryId;
      if (params.farmerId) queryParams.farmerId = params.farmerId;

      const res = await api.get('/api/machinery-rentals', { params: queryParams });
      const rawData =
        Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.items)
          ? res.data.items
          : Array.isArray(res.data?.Items)
          ? res.data.Items
          : null;

      if (Array.isArray(rawData)) {
        const normalized = rawData.map(normalizeRental);
        normalized.sort((a, b) => new Date(b.startDateTime) - new Date(a.startDateTime));
        if (!params.search && !params.status && !params.machineryId && !params.farmerId) {
          writeStorage(STORAGE_KEY_RENTALS, normalized);
        }
        return normalized;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    let list = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);
    list.sort((a, b) => new Date(b.startDateTime) - new Date(a.startDateTime));

    if (params.search) {
      const q = params.search.toLowerCase().trim();
      list = list.filter((r) =>
        (r.farmerName || '').toLowerCase().includes(q) ||
        (r.farmerContact || '').toLowerCase().includes(q) ||
        (r.machineName || '').toLowerCase().includes(q) ||
        (r.rentalCode || '').toLowerCase().includes(q) ||
        (r.purpose || '').toLowerCase().includes(q)
      );
    }
    if (params.status && params.status !== 'All') {
      list = list.filter((r) => r.status === params.status);
    }
    if (params.machineryId && params.machineryId !== 'All') {
      list = list.filter((r) => String(r.machineryId) === String(params.machineryId));
    }
    return list;
  },

  getRentalById: async (id) => {
    try {
      const res = await api.get(`/api/machinery-rentals/${id}`);
      if (res.data && (res.data.id || res.data.Id)) return normalizeRental(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const list = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);
    return list.find((r) => String(r.id) === String(id)) || null;
  },

  /**
   * CRITICAL REQUIREMENT:
   * Do not allow the same machine to be shown as available for overlapping rental dates.
   */
  checkMachineAvailability: (machineryId, startDateTime, endDateTime, excludeRentalId = null) => {
    if (!machineryId) {
      return { available: true };
    }

    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const targetMachine = allMachines.find((m) => String(m.id) === String(machineryId));
    if (targetMachine) {
      if (targetMachine.status === 'Under Repair') {
        return {
          available: false,
          isMaintenance: true,
          message: `Machine [${targetMachine.machineCode}] is currently Under Repair and unavailable for rentals.`
        };
      }
      if (targetMachine.status === 'Retired') {
        return {
          available: false,
          isRetired: true,
          message: `Machine [${targetMachine.machineCode}] is Retired / Decommissioned and cannot be rented.`
        };
      }
    }

    if (!startDateTime || !endDateTime) {
      return { available: true };
    }

    const reqStart = new Date(startDateTime).getTime();
    const reqEnd = new Date(endDateTime).getTime();

    if (isNaN(reqStart) || isNaN(reqEnd)) return { available: true };
    if (reqEnd <= reqStart) {
      return {
        available: false,
        message: 'End date and time must be later than start date and time.'
      };
    }

    const allRentals = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);

    // Filter active or scheduled rentals for this machine
    const conflicting = allRentals.find((r) => {
      if (excludeRentalId && String(r.id) === String(excludeRentalId)) return false;
      if (r.status === 'Cancelled' || r.status === 'Completed') return false;
      if (String(r.machineryId) !== String(machineryId)) return false;

      const rStart = new Date(r.startDateTime).getTime();
      const rEnd = new Date(r.endDateTime).getTime();
      if (isNaN(rStart) || isNaN(rEnd)) return false;

      // Overlap math: [reqStart, reqEnd] overlaps with [rStart, rEnd] if reqStart < rEnd && reqEnd > rStart
      return reqStart < rEnd && reqEnd > rStart;
    });

    if (conflicting) {
      const formatDT = (str) => {
        try {
          return new Date(str).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
          });
        } catch {
          return str;
        }
      };
      return {
        available: false,
        conflictingRental: conflicting,
        message: `Machine is already booked for ${conflicting.farmerName} (${conflicting.rentalCode}) from ${formatDT(conflicting.startDateTime)} to ${formatDT(conflicting.endDateTime)}.`
      };
    }

    return { available: true };
  },

  getMachineAvailabilityMap: (startDateTime, endDateTime, excludeRentalId = null) => {
    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const map = {};
    allMachines.forEach((m) => {
      map[m.id] = machineryService.checkMachineAvailability(m.id, startDateTime, endDateTime, excludeRentalId);
    });
    return map;
  },

  /**
   * Dynamic duration and charge calculation based on usage basis
   */
  calculateRentalCharge: ({ usageBasis, startDateTime, endDateTime, hourlyDuration, landArea, rate }) => {
    const r = Number(rate) || 0;
    let durationHours = Number(hourlyDuration) || 0;

    if (startDateTime && endDateTime) {
      const startMs = new Date(startDateTime).getTime();
      const endMs = new Date(endDateTime).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
        const diffHours = (endMs - startMs) / (1000 * 60 * 60);
        if (hourlyDuration === undefined || hourlyDuration === null || hourlyDuration === '') {
          durationHours = Math.round(diffHours * 10) / 10;
        }
      }
    }

    let calculatedTotal = 0;
    if (usageBasis === 'Hourly') {
      calculatedTotal = durationHours * r;
    } else if (usageBasis === 'Daily') {
      let days = 1;
      if (startDateTime && endDateTime) {
        const startMs = new Date(startDateTime).getTime();
        const endMs = new Date(endDateTime).getTime();
        if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
          days = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)));
        }
      }
      calculatedTotal = days * r;
    } else if (usageBasis === 'Acreage-based') {
      const area = Number(landArea) || 0;
      calculatedTotal = area * r;
    } else if (usageBasis === 'Fixed charge') {
      calculatedTotal = r;
    }

    return {
      hourlyDuration: durationHours,
      totalCharge: Math.round(calculatedTotal * 100) / 100
    };
  },

  createRental: async (rentalData) => {
    // 1. Check overlap validation before creating
    const isTerminalStatus = rentalData.status === 'Completed' || rentalData.status === 'Cancelled';
    if (!isTerminalStatus) {
      const check = machineryService.checkMachineAvailability(
        rentalData.machineryId,
        rentalData.startDateTime,
        rentalData.endDateTime
      );
      if (!check.available) {
        throw new Error(check.message);
      }
    }

    const list = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);
    const nextId = list.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
    const nextCode = `RNT-${String(nextId).padStart(3, '0')}`;

    const apiPayload = {
      rentalCode: rentalData.rentalCode || '',
      machineryId: Number(rentalData.machineryId),
      machineName: rentalData.machineName || '',
      farmerId: parseOptionalInt(rentalData.farmerId),
      farmerName: (rentalData.farmerName || '').trim(),
      farmerContact: rentalData.farmerContact ? String(rentalData.farmerContact).trim() : null,
      landArea: rentalData.landArea !== '' && rentalData.landArea !== null && rentalData.landArea !== undefined ? Number(rentalData.landArea) : null,
      landUnit: rentalData.landUnit || 'Acres',
      startDateTime: rentalData.startDateTime,
      endDateTime: rentalData.endDateTime,
      usageBasis: rentalData.usageBasis || 'Hourly',
      hourlyDuration: Number(rentalData.hourlyDuration) || 0,
      rate: Number(rentalData.rate) || 0,
      totalCharge: Number(rentalData.totalCharge) || 0,
      purpose: rentalData.purpose ? String(rentalData.purpose).trim() : null,
      photosJson: Array.isArray(rentalData.photos) ? JSON.stringify(rentalData.photos) : null,
      notes: rentalData.notes ? String(rentalData.notes).trim() : null,
      status: rentalData.status || 'Active',
      paymentStatus: rentalData.paymentStatus || 'Pending',
      bankAccountId: parseOptionalInt(rentalData.bankAccountId),
      cashAccountId: parseOptionalInt(rentalData.cashAccountId)
    };

    let created = null;
    try {
      const res = await api.post('/api/machinery-rentals', apiPayload);
      if (res.data) created = normalizeRental(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!created) {
      created = normalizeRental({
        ...rentalData,
        id: nextId,
        rentalCode: rentalData.rentalCode || nextCode
      });
    }

    const updatedList = [created, ...list.filter((r) => String(r.id) !== String(created.id))];
    writeStorage(STORAGE_KEY_RENTALS, updatedList);

    // Sync machine status and persist initial rental rate if machine had none
    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine).map((m) => {
      if (String(m.id) === String(created.machineryId) && (!m.rentalRate || Number(m.rentalRate) <= 0) && Number(created.rate) > 0) {
        return { ...m, rentalRate: Number(created.rate), rentalBasis: created.usageBasis || m.rentalBasis || 'Hourly' };
      }
      return m;
    });
    writeStorage(STORAGE_KEY_MACHINERY, syncMachineStatusesWithRentals(allMachines, updatedList));

    return created;
  },

  updateRental: async (id, rentalData) => {
    const isTerminalStatus = rentalData.status === 'Completed' || rentalData.status === 'Cancelled';
    if (!isTerminalStatus) {
      // Check overlap validation excluding self
      const check = machineryService.checkMachineAvailability(
        rentalData.machineryId,
        rentalData.startDateTime,
        rentalData.endDateTime,
        id
      );
      if (!check.available) {
        throw new Error(check.message);
      }
    }

    const list = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);
    const existing = list.find((r) => String(r.id) === String(id));
    if (!existing) throw new Error('Rental record not found');

    const merged = { ...existing, ...rentalData, id: existing.id };
    const apiPayload = {
      id: Number(existing.id) || 0,
      rentalCode: merged.rentalCode || '',
      machineryId: Number(merged.machineryId),
      machineName: merged.machineName || '',
      farmerId: parseOptionalInt(merged.farmerId),
      farmerName: (merged.farmerName || '').trim(),
      farmerContact: merged.farmerContact ? String(merged.farmerContact).trim() : null,
      landArea: merged.landArea !== '' && merged.landArea !== null && merged.landArea !== undefined ? Number(merged.landArea) : null,
      landUnit: merged.landUnit || 'Acres',
      startDateTime: merged.startDateTime,
      endDateTime: merged.endDateTime,
      usageBasis: merged.usageBasis || 'Hourly',
      hourlyDuration: Number(merged.hourlyDuration) || 0,
      rate: Number(merged.rate) || 0,
      totalCharge: Number(merged.totalCharge) || 0,
      purpose: merged.purpose ? String(merged.purpose).trim() : null,
      photosJson: Array.isArray(merged.photos) ? JSON.stringify(merged.photos) : null,
      notes: merged.notes ? String(merged.notes).trim() : null,
      status: merged.status || 'Active',
      paymentStatus: merged.paymentStatus || 'Pending',
      bankAccountId: parseOptionalInt(merged.bankAccountId),
      cashAccountId: parseOptionalInt(merged.cashAccountId)
    };

    let updated = null;
    try {
      const res = await api.put(`/api/machinery-rentals/${id}`, apiPayload);
      if (res.data) updated = normalizeRental(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!updated) {
      updated = normalizeRental(merged);
    }

    const updatedList = list.map((r) => (String(r.id) === String(id) ? updated : r));
    writeStorage(STORAGE_KEY_RENTALS, updatedList);

    // Sync machine statuses and persist rental rate if machine had none
    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine).map((m) => {
      if (String(m.id) === String(updated.machineryId) && (!m.rentalRate || Number(m.rentalRate) <= 0) && Number(updated.rate) > 0) {
        return { ...m, rentalRate: Number(updated.rate), rentalBasis: updated.usageBasis || m.rentalBasis || 'Hourly' };
      }
      return m;
    });
    writeStorage(STORAGE_KEY_MACHINERY, syncMachineStatusesWithRentals(allMachines, updatedList));

    return updated;
  },

  deleteRental: async (id) => {
    try {
      await api.delete(`/api/machinery-rentals/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const list = readStorage(STORAGE_KEY_RENTALS, SEED_RENTALS).map(normalizeRental);
    const filtered = list.filter((r) => String(r.id) !== String(id));
    writeStorage(STORAGE_KEY_RENTALS, filtered);

    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    writeStorage(STORAGE_KEY_MACHINERY, syncMachineStatusesWithRentals(allMachines, filtered));
    return true;
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 4. MACHINERY EXPENSES CRUD
  // ─────────────────────────────────────────────────────────────────────────
  getAllExpenses: async (params = {}) => {
    try {
      const res = await api.get('/api/machinery-expenses', { params });
      const items = res.data?.items ?? res.data?.Items ?? (Array.isArray(res.data) ? res.data : null);
      if (Array.isArray(items)) {
        const normalized = items.map(normalizeExpense);
        if (!params.search && !params.expenseType && !params.machineryId && !params.fromDate && !params.toDate) {
          writeStorage(STORAGE_KEY_EXPENSES, normalized);
        }
        return {
          totalExpenseRecords: Number(res.data?.totalExpenseRecords ?? normalized.length),
          totalAmount: Number(res.data?.totalAmount ?? normalized.reduce((s, x) => s + (Number(x.amount) || 0), 0)),
          items: normalized
        };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    let list = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    list.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (params.search) {
      const term = params.search.toLowerCase();
      list = list.filter((e) =>
        (e.machineName || '').toLowerCase().includes(term) ||
        (e.expenseType || '').toLowerCase().includes(term) ||
        (e.supplier || '').toLowerCase().includes(term) ||
        (e.description || '').toLowerCase().includes(term) ||
        (e.remarks || '').toLowerCase().includes(term) ||
        (e.expenseCode || '').toLowerCase().includes(term)
      );
    }
    if (params.expenseType && params.expenseType !== 'All') {
      list = list.filter((e) => e.expenseType === params.expenseType);
    }
    if (params.machineryId && params.machineryId !== 'All') {
      list = list.filter((e) => String(e.machineryId) === String(params.machineryId));
    }
    if (params.fromDate) {
      list = list.filter((e) => e.date >= params.fromDate);
    }
    if (params.toDate) {
      list = list.filter((e) => e.date <= params.toDate);
    }

    return {
      totalExpenseRecords: list.length,
      totalAmount: list.reduce((s, x) => s + (Number(x.amount) || 0), 0),
      items: list
    };
  },

  getExpenseById: async (id) => {
    try {
      const res = await api.get(`/api/machinery-expenses/${id}`);
      if (res.data && (res.data.id || res.data.Id)) return normalizeExpense(res.data);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const list = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    return list.find((e) => String(e.id) === String(id)) || null;
  },

  createExpense: async (expenseData) => {
    const allExpenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    const nextId = allExpenses.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
    const nextCode = `EXP-${String(nextId).padStart(3, '0')}`;

    const receiptUrl =
      typeof expenseData.receiptPhoto === 'string' &&
      !expenseData.receiptPhoto.startsWith('data:') &&
      expenseData.receiptPhoto.length <= 300
        ? expenseData.receiptPhoto
        : (typeof expenseData.receiptAttachmentUrl === 'string' && expenseData.receiptAttachmentUrl.length <= 300
            ? expenseData.receiptAttachmentUrl
            : null);

    const apiPayload = {
      expenseCode: expenseData.expenseCode || null,
      machineryId: parseOptionalInt(expenseData.machineryId),
      machineName: expenseData.machineName || null,
      expenseType: (expenseData.expenseType || 'Fuel').trim(),
      date: expenseData.date,
      amount: Number(expenseData.amount) || 0,
      quantity: expenseData.quantity !== '' && expenseData.quantity !== null && expenseData.quantity !== undefined ? Number(expenseData.quantity) : null,
      unit: expenseData.unit ? String(expenseData.unit).trim() : null,
      supplier: expenseData.supplier ? String(expenseData.supplier).trim() : null,
      description: expenseData.description ? String(expenseData.description).trim() : null,
      notes: expenseData.notes ? String(expenseData.notes).trim() : null,
      receiptAttachmentUrl: receiptUrl,
      paymentMode: expenseData.paymentMode || null,
      bankAccountId: parseOptionalInt(expenseData.bankAccountId),
      cashAccountId: parseOptionalInt(expenseData.cashAccountId),
      paymentStatus: expenseData.paymentStatus || 'Paid',
      referenceNo: expenseData.referenceNo || null,
      operator: expenseData.operator ? String(expenseData.operator).trim() : null,
      farmerId: parseOptionalInt(expenseData.farmerId),
      farmId: parseOptionalInt(expenseData.farmId),
      farmName: expenseData.farmName || null,
      cropId: parseOptionalInt(expenseData.cropId),
      cropName: expenseData.cropName || null,
      remarks: expenseData.remarks ? String(expenseData.remarks).trim() : (expenseData.description ? String(expenseData.description).trim() : null)
    };

    let created = null;
    try {
      const res = await api.post('/api/machinery-expenses', apiPayload);
      if (res.data) created = normalizeExpense({ ...expenseData, ...res.data });
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!created) {
      created = normalizeExpense({
        ...expenseData,
        id: nextId,
        expenseCode: expenseData.expenseCode || nextCode
      });
    }

    const updatedList = [created, ...allExpenses.filter((e) => String(e.id) !== String(created.id))];
    writeStorage(STORAGE_KEY_EXPENSES, updatedList);

    // Sync machine expense counter
    const allMachines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const mIdx = allMachines.findIndex((m) => String(m.id) === String(created.machineryId));
    if (mIdx !== -1) {
      allMachines[mIdx].expenseCount = (allMachines[mIdx].expenseCount || 0) + 1;
      allMachines[mIdx].totalExpenses = (allMachines[mIdx].totalExpenses || 0) + created.amount;
      writeStorage(STORAGE_KEY_MACHINERY, allMachines);
    }

    return created;
  },

  updateExpense: async (id, expenseData) => {
    const allExpenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    const existing = allExpenses.find((e) => String(e.id) === String(id));
    if (!existing) throw new Error('Machinery expense record not found');

    const merged = { ...existing, ...expenseData, id: existing.id };
    const receiptUrl =
      typeof merged.receiptPhoto === 'string' &&
      !merged.receiptPhoto.startsWith('data:') &&
      merged.receiptPhoto.length <= 300
        ? merged.receiptPhoto
        : (typeof merged.receiptAttachmentUrl === 'string' && merged.receiptAttachmentUrl.length <= 300
            ? merged.receiptAttachmentUrl
            : null);

    const apiPayload = {
      expenseCode: merged.expenseCode || null,
      machineryId: parseOptionalInt(merged.machineryId),
      machineName: merged.machineName || null,
      expenseType: (merged.expenseType || 'Fuel').trim(),
      date: merged.date,
      amount: Number(merged.amount) || 0,
      quantity: merged.quantity !== '' && merged.quantity !== null && merged.quantity !== undefined ? Number(merged.quantity) : null,
      unit: merged.unit ? String(merged.unit).trim() : null,
      supplier: merged.supplier ? String(merged.supplier).trim() : null,
      description: merged.description ? String(merged.description).trim() : null,
      notes: merged.notes ? String(merged.notes).trim() : null,
      receiptAttachmentUrl: receiptUrl,
      paymentMode: merged.paymentMode || null,
      bankAccountId: parseOptionalInt(merged.bankAccountId),
      cashAccountId: parseOptionalInt(merged.cashAccountId),
      paymentStatus: merged.paymentStatus || 'Paid',
      referenceNo: merged.referenceNo || null,
      operator: merged.operator ? String(merged.operator).trim() : null,
      farmerId: parseOptionalInt(merged.farmerId),
      farmId: parseOptionalInt(merged.farmId),
      farmName: merged.farmName || null,
      cropId: parseOptionalInt(merged.cropId),
      cropName: merged.cropName || null,
      remarks: merged.remarks ? String(merged.remarks).trim() : (merged.description ? String(merged.description).trim() : null)
    };

    let updated = null;
    try {
      const res = await api.put(`/api/machinery-expenses/${id}`, apiPayload);
      if (res.data) updated = normalizeExpense({ ...merged, ...res.data });
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    if (!updated) {
      updated = normalizeExpense(merged);
    }

    const updatedList = allExpenses.map((e) => (String(e.id) === String(id) ? updated : e));
    writeStorage(STORAGE_KEY_EXPENSES, updatedList);
    return updated;
  },

  deleteExpense: async (id) => {
    try {
      await api.delete(`/api/machinery-expenses/${id}`);
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const allExpenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    const filtered = allExpenses.filter((e) => String(e.id) !== String(id));
    writeStorage(STORAGE_KEY_EXPENSES, filtered);
    return true;
  },

  getExpensesForMachine: async (machineryId) => {
    try {
      const res = await api.get(`/api/Machinery/${machineryId}/expenses`);
      const items = res.data?.items ?? res.data?.Items ?? (Array.isArray(res.data) ? res.data : null);
      if (Array.isArray(items)) {
        const normalized = items.map(normalizeExpense);
        return {
          totalExpenseRecords: Number(res.data?.totalExpenseRecords ?? normalized.length),
          totalAmount: Number(res.data?.totalAmount ?? normalized.reduce((s, x) => s + (Number(x.amount) || 0), 0)),
          items: normalized
        };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    const allExpenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);
    const filtered = allExpenses.filter((e) => String(e.machineryId) === String(machineryId));
    return {
      totalExpenseRecords: filtered.length,
      totalAmount: filtered.reduce((s, x) => s + (Number(x.amount) || 0), 0),
      items: filtered
    };
  },

  getExpenseTypes: async () => {
    try {
      const res = await api.get('/api/machinery-expenses/types');
      if (Array.isArray(res.data) && res.data.length > 0) {
        return res.data;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }
    return EXPENSE_TYPES;
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 5. FLEET ROI ANALYTICS
  // ─────────────────────────────────────────────────────────────────────────
  getFleetRoi: async () => {
    try {
      const res = await api.get('/api/Machinery/roi');
      const items = res.data?.data ?? (Array.isArray(res.data) ? res.data : null);
      if (Array.isArray(items)) {
        return items;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      // offline fallback
    }

    const machines = readStorage(STORAGE_KEY_MACHINERY, SEED_MACHINERY).map(normalizeMachine);
    const expenses = readStorage(STORAGE_KEY_EXPENSES, SEED_EXPENSES).map(normalizeExpense);

    return machines.map((m) => {
      const machineExpenses = expenses.filter((e) => String(e.machineryId) === String(m.id));
      const totalMaint = machineExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const ratio = m.purchaseCost > 0 ? Math.round((totalMaint / m.purchaseCost) * 10000) / 100 : 0;
      const netVal = Math.max(0, m.currentValue - totalMaint);
      return {
        id: m.id,
        machineCode: m.machineCode,
        machineName: m.machineName,
        machineType: m.machineType,
        purchaseCost: m.purchaseCost,
        currentValue: m.currentValue,
        status: m.status,
        totalMaintenanceCost: totalMaint,
        expenseCount: machineExpenses.length,
        maintenanceToCostRatio: ratio,
        estimatedNetValue: netVal
      };
    });
  }
};

export default machineryService;
