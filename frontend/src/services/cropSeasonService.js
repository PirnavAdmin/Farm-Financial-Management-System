import api from './api';

const SEED_SEASONS = [
  {
    id: 'CS-2025-01',
    seasonCode: 'CS-2025-01',
    farm: 'Farm 1 (South Block)',
    farmName: 'Farm 1 (South Block)',
    crop: 'Cotton',
    cropName: 'Cotton',
    variety: 'BT Cotton-2',
    varietyName: 'BT Cotton-2',
    season: 'Kharif 2025-26',
    sowingDate: '2025-06-15',
    expectedHarvestDate: '2025-11-20',
    actualHarvestDate: '2025-11-18',
    area: '10 Acres',
    expectedYield: '120 Quintals',
    actualYield: '118 Quintals',
    expectedRevenue: '₹ 8,50,000',
    actualRevenue: '₹ 8,35,000',
    status: 'Harvested'
  },
  {
    id: 'CS-2025-02',
    seasonCode: 'CS-2025-02',
    farm: 'Farm 2 (Canal Belt)',
    farmName: 'Farm 2 (Canal Belt)',
    crop: 'Paddy (Rice)',
    cropName: 'Paddy (Rice)',
    variety: 'BPT 5204 (Samba)',
    varietyName: 'BPT 5204 (Samba)',
    season: 'Kharif 2025-26',
    sowingDate: '2025-07-02',
    expectedHarvestDate: '2025-11-28',
    actualHarvestDate: '',
    area: '12 Acres',
    expectedYield: '360 Bags',
    expectedRevenue: '₹ 2,20,000',
    status: 'In Progress'
  },
  {
    id: 'CS-2025-03',
    seasonCode: 'CS-2025-03',
    farm: 'Sunrise Farms (East Block)',
    farmName: 'Sunrise Farms (East Block)',
    crop: 'Chilli',
    cropName: 'Chilli',
    variety: 'Teja Red',
    varietyName: 'Teja Red',
    season: 'Annual 2025',
    sowingDate: '2025-08-10',
    expectedHarvestDate: '2026-01-15',
    actualHarvestDate: '',
    area: '8 Acres',
    expectedYield: '90 Quintals',
    expectedRevenue: '₹ 1,80,000',
    status: 'In Progress'
  },
  {
    id: 'CS-2025-04',
    seasonCode: 'CS-2025-04',
    farm: 'Farm 2 (Canal Belt)',
    farmName: 'Farm 2 (Canal Belt)',
    crop: 'Maize',
    cropName: 'Maize',
    variety: 'Pioneer 3396',
    varietyName: 'Pioneer 3396',
    season: 'Kharif 2025',
    sowingDate: '2025-06-25',
    expectedHarvestDate: '2025-10-15',
    actualHarvestDate: '2025-10-14',
    area: '3 Acres',
    expectedYield: '65 Quintals',
    actualYield: '68 Quintals',
    expectedRevenue: '₹ 90,000',
    actualRevenue: '₹ 92,500',
    status: 'Harvested'
  },
  {
    id: 'CS-2025-05',
    seasonCode: 'CS-2025-05',
    farm: 'Krishna Delta Parcel',
    farmName: 'Krishna Delta Parcel',
    crop: 'Tomato',
    cropName: 'Tomato',
    variety: 'US 440',
    varietyName: 'US 440',
    season: 'Rabi 2025',
    sowingDate: '2025-09-05',
    expectedHarvestDate: '2025-12-10',
    actualHarvestDate: '',
    area: '5 Acres',
    expectedYield: '1200 Boxes',
    expectedRevenue: '₹ 1,40,000',
    status: 'In Progress'
  },
  {
    id: 'CS-2025-06',
    seasonCode: 'CS-2025-06',
    farm: 'Farm 1 (South Block)',
    farmName: 'Farm 1 (South Block)',
    crop: 'Groundnut',
    cropName: 'Groundnut',
    variety: 'TAG-24',
    varietyName: 'TAG-24',
    season: 'Rabi 2025',
    sowingDate: '2025-09-20',
    expectedHarvestDate: '2026-01-05',
    actualHarvestDate: '',
    area: '6 Acres',
    expectedYield: '140 Bags',
    expectedRevenue: '₹ 1,10,000',
    status: 'In Progress'
  },
  {
    id: 'CS-2025-07',
    seasonCode: 'CS-2025-07',
    farm: 'Krishna Delta Parcel',
    farmName: 'Krishna Delta Parcel',
    crop: 'Sugarcane',
    cropName: 'Sugarcane',
    variety: 'Co 86032',
    varietyName: 'Co 86032',
    season: 'Annual 2025-26',
    sowingDate: '2025-03-12',
    expectedHarvestDate: '2026-02-15',
    actualHarvestDate: '',
    area: '5 Acres',
    expectedYield: '250 Tonnes',
    expectedRevenue: '₹ 3,10,000',
    status: 'In Progress'
  }
];

function getStorage(key, defaultData) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(item => item && typeof item === 'object');
      }
    }
  } catch (e) {
    console.warn(`[cropSeasonService] Error reading ${key} from storage:`, e);
  }
  return Array.isArray(defaultData) ? defaultData : [];
}

function setStorage(key, data) {
  try {
    if (Array.isArray(data)) {
      localStorage.setItem(key, JSON.stringify(data));
    }
  } catch (e) {
    console.warn(`[cropSeasonService] Error saving ${key} to storage:`, e);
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

function parseDecimal(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeSeason(s, idx = 0) {
  if (!s || typeof s !== 'object') return s;
  const idVal = s.id ?? s.Id ?? idx + 1;
  const seasonCode = s.seasonCode || s.SeasonCode || s.code || (typeof idVal === 'string' && idVal.startsWith('CS-') ? idVal : `CS-${new Date().getFullYear()}-${String(idVal).padStart(2, '0')}`);
  const farm = s.farm?.farmName || s.farm?.name || (typeof s.farm === 'string' ? s.farm : '') || s.farmName || s.FarmName || s.parcel || '';
  const crop = s.crop?.cropName || s.crop?.name || (typeof s.crop === 'string' ? s.crop : '') || s.cropName || s.CropName || '';
  const variety = s.variety?.varietyName || (typeof s.variety === 'string' ? s.variety : '') || s.varietyName || s.VarietyName || '';
  const areaAcres = parseDecimal(s.areaAcres ?? s.AreaAcres ?? s.area);
  const expectedYield = parseDecimal(s.expectedYield ?? s.ExpectedYield);
  const actualYield = parseDecimal(s.actualYield ?? s.ActualYield);
  const expectedRevenue = parseDecimal(s.expectedRevenue ?? s.ExpectedRevenue);
  const actualRevenue = parseDecimal(s.actualRevenue ?? s.ActualRevenue);

  return {
    ...s,
    id: idVal,
    seasonCode,
    farmId: s.farmId ?? s.FarmId ?? s.farm?.id ?? null,
    farm,
    farmName: farm,
    cropId: s.cropId ?? s.CropId ?? s.crop?.id ?? null,
    crop,
    cropName: crop,
    varietyId: s.varietyId ?? s.VarietyId ?? null,
    variety,
    varietyName: variety,
    season: s.seasonName || s.SeasonName || s.season || '',
    seasonName: s.seasonName || s.SeasonName || s.season || '',
    sowingDate: typeof (s.sowingDate ?? s.SowingDate) === 'string' ? (s.sowingDate ?? s.SowingDate).split('T')[0] : (s.sowingDate || ''),
    expectedHarvestDate: typeof (s.expectedHarvestDate ?? s.ExpectedHarvestDate) === 'string' ? (s.expectedHarvestDate ?? s.ExpectedHarvestDate).split('T')[0] : (s.expectedHarvestDate || ''),
    actualHarvestDate: typeof (s.actualHarvestDate ?? s.ActualHarvestDate) === 'string' ? (s.actualHarvestDate ?? s.ActualHarvestDate).split('T')[0] : (s.actualHarvestDate || ''),
    area: areaAcres !== null ? areaAcres : (s.area || ''),
    areaAcres: areaAcres ?? 0,
    yieldUnit: s.yieldUnit || s.YieldUnit || 'Quintals',
    expectedYield: expectedYield !== null ? expectedYield : (s.expectedYield ?? ''),
    actualYield: actualYield !== null ? actualYield : (s.actualYield ?? ''),
    expectedRevenue: expectedRevenue !== null ? expectedRevenue : (s.expectedRevenue ?? ''),
    actualRevenue: actualRevenue !== null ? actualRevenue : (s.actualRevenue ?? ''),
    status: s.status || s.Status || 'In Progress'
  };
}

function toSeasonApiPayload(season) {
  const areaAcres = parseDecimal(season.areaAcres ?? season.area) ?? 0;
  return {
    ...(Number.isInteger(Number(season.id)) && Number(season.id) > 0 ? { id: Number(season.id) } : {}),
    seasonCode: season.seasonCode ? String(season.seasonCode).trim() : '',
    farmId: Number(season.farmId) || 0,
    cropId: Number(season.cropId) || 0,
    varietyId: season.varietyId ? Number(season.varietyId) : null,
    varietyName: (season.varietyName || season.variety || '').trim() || null,
    seasonName: (season.seasonName || season.season || '').trim(),
    sowingDate: season.sowingDate,
    expectedHarvestDate: season.expectedHarvestDate || null,
    actualHarvestDate: season.actualHarvestDate || null,
    areaAcres,
    expectedYield: parseDecimal(season.expectedYield),
    expectedRevenue: parseDecimal(season.expectedRevenue),
    actualYield: parseDecimal(season.actualYield),
    actualRevenue: parseDecimal(season.actualRevenue),
    yieldUnit: (season.yieldUnit || 'Quintals').trim(),
    status: (season.status || 'In Progress').trim()
  };
}

export const cropSeasonService = {
  getSeasons: async () => {
    const localRaw = getStorage('agriman_crop_seasons', SEED_SEASONS);
    const pendingLocal = localRaw.filter((s) => s && s.pendingSync);

    try {
      const res = await api.get('/api/CropSeason');
      const data = Array.isArray(res.data) ? res.data : res.data?.data;
      if (Array.isArray(data)) {
        const normalizedServer = data.map((s, idx) => normalizeSeason(s, idx));
        const serverCodes = new Set(
          normalizedServer.map((s) => String(s.seasonCode || s.id || '').trim().toLowerCase())
        );
        const unsynced = pendingLocal
          .map((s, idx) => normalizeSeason(s, idx))
          .filter((p) => !serverCodes.has(String(p.seasonCode || p.id || '').trim().toLowerCase()));
        const merged = [...unsynced, ...normalizedServer];
        setStorage('agriman_crop_seasons', merged);
        return merged;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      console.warn('[cropSeasonService] API getSeasons failed, using storage:', err);
    }
    return localRaw.map((s, idx) => normalizeSeason(s, idx));
  },

  getSeasonById: async (id) => {
    try {
      if (Number.isInteger(Number(id)) && Number(id) > 0) {
        const res = await api.get(`/api/CropSeason/${id}`);
        const live = res.data?.data || res.data;
        if (live) return normalizeSeason(live);
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
    }
    const list = getStorage('agriman_crop_seasons', SEED_SEASONS);
    const found = list.find(s => String(s.id) === String(id) || s.seasonCode === id);
    return found ? normalizeSeason(found) : null;
  },

  createSeason: async (newSeason) => {
    const trimmedCode = String(newSeason.seasonCode || '').trim();
    const apiPayload = toSeasonApiPayload({ ...newSeason, seasonCode: trimmedCode });
    try {
      const res = await api.post('/api/CropSeason', apiPayload);
      const created = res.data?.data || res.data;
      if (created) {
        const normalized = normalizeSeason({ ...newSeason, ...created, pendingSync: false, _savedLocally: false });
        const list = getStorage('agriman_crop_seasons', []);
        setStorage('agriman_crop_seasons', [normalized, ...list.filter(s => String(s.id) !== String(normalized.id))]);
        return normalized;
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      console.warn('[cropSeasonService] API createSeason offline fallback:', err);
    }

    const list = getStorage('agriman_crop_seasons', SEED_SEASONS);
    if (trimmedCode) {
      const dup = list.find(
        (s) => String(s.seasonCode || s.id || '').trim().toLowerCase() === trimmedCode.toLowerCase()
      );
      if (dup) {
        throw new Error(`Season Record ID "${trimmedCode}" already exists.`);
      }
    }
    const seqNums = list.map(s => {
      const parts = String(s.seasonCode || s.id || '').split('-');
      const lastPart = parts[parts.length - 1];
      return Number(lastPart) || 0;
    });
    const nextSeq = seqNums.length ? Math.max(...seqNums) + 1 : 1;
    const seasonCode = trimmedCode || `CS-${new Date().getFullYear()}-${String(nextSeq).padStart(2, '0')}`;
    const record = normalizeSeason({
      ...newSeason,
      id: seasonCode,
      seasonCode,
      pendingSync: true,
      _savedLocally: true
    });
    setStorage('agriman_crop_seasons', [...list, record]);
    return record;
  },

  updateSeason: async (id, updatedSeason) => {
    const trimmedCode = String(updatedSeason.seasonCode || '').trim();
    const apiPayload = toSeasonApiPayload({ ...updatedSeason, seasonCode: trimmedCode, id });
    try {
      if (Number.isInteger(Number(id)) && Number(id) > 0) {
        const res = await api.put(`/api/CropSeason/${id}`, apiPayload);
        const saved = res.data?.data || res.data;
        if (saved) {
          const normalized = normalizeSeason({ ...updatedSeason, ...saved, pendingSync: false, _savedLocally: false });
          const list = getStorage('agriman_crop_seasons', []);
          setStorage('agriman_crop_seasons', list.map(s => (String(s.id) === String(id) ? normalized : s)));
          return normalized;
        }
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      console.warn('[cropSeasonService] API updateSeason offline fallback:', err);
    }

    const list = getStorage('agriman_crop_seasons', SEED_SEASONS);
    if (trimmedCode) {
      const dup = list.find(
        (s) =>
          String(s.id) !== String(id) &&
          String(s.seasonCode || '').trim().toLowerCase() === trimmedCode.toLowerCase()
      );
      if (dup) {
        throw new Error(`Season Record ID "${trimmedCode}" already exists.`);
      }
    }
    let updatedRecord = null;
    const updated = list.map(s => {
      if (String(s.id) === String(id) || s.seasonCode === id) {
        updatedRecord = normalizeSeason({ ...s, ...updatedSeason, seasonCode: trimmedCode || s.seasonCode, pendingSync: true, _savedLocally: true });
        return updatedRecord;
      }
      return s;
    });
    setStorage('agriman_crop_seasons', updated);
    return updatedRecord || normalizeSeason({ ...updatedSeason, pendingSync: true, _savedLocally: true });
  },

  deleteSeason: async (id) => {
    try {
      if (Number.isInteger(Number(id)) && Number(id) > 0) {
        await api.delete(`/api/CropSeason/${id}`);
        const list = getStorage('agriman_crop_seasons', []);
        setStorage('agriman_crop_seasons', list.filter(s => String(s.id) !== String(id) && s.seasonCode !== id));
        return { deleted: true, _savedLocally: false };
      }
    } catch (err) {
      if (isHttpResponseError(err)) rethrowHttpError(err);
      console.warn('[cropSeasonService] API deleteSeason offline fallback:', err);
    }
    const list = getStorage('agriman_crop_seasons', SEED_SEASONS);
    setStorage('agriman_crop_seasons', list.filter(s => String(s.id) !== String(id) && s.seasonCode !== id));
    return { deleted: true, _savedLocally: true };
  }
};

export default cropSeasonService;
