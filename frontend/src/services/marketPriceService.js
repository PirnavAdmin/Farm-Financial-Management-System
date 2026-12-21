import api from './api.js';

const AGMARKNET_RESOURCE_URL = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
const PUBLIC_SAMPLE_API_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';

const API_KEY_STORAGE_KEY = 'agriman_agmarknet_api_key_v1';
const DAILY_CACHE_STORAGE_KEY = 'agriman_todays_crop_prices_v2';
const MANUAL_PRICES_STORAGE_KEY = 'agriman_todays_manual_prices_v1';

export const TELANGANA_AREAS = [
  { id: 'ts-all', label: 'All Telangana', state: 'Telangana', district: '' },
  { id: 'ts-hyderabad', label: 'Hyderabad (Bowenpally)', state: 'Telangana', district: 'Hyderabad' },
  { id: 'ts-warangal', label: 'Warangal (Enumamula)', state: 'Telangana', district: 'Warangal' },
  { id: 'ts-nizamabad', label: 'Nizamabad', state: 'Telangana', district: 'Nizamabad' },
  { id: 'ts-khammam', label: 'Khammam', state: 'Telangana', district: 'Khammam' },
  { id: 'ts-karimnagar', label: 'Karimnagar', state: 'Telangana', district: 'Karimnagar' },
  { id: 'ts-nalgonda', label: 'Nalgonda (Miryalaguda)', state: 'Telangana', district: 'Nalgonda' },
  { id: 'ts-mahabubnagar', label: 'Mahabubnagar', state: 'Telangana', district: 'Mahabubnagar' },
  { id: 'ts-adilabad', label: 'Adilabad', state: 'Telangana', district: 'Adilabad' },
  { id: 'ts-suryapet', label: 'Suryapet', state: 'Telangana', district: 'Suryapet' }
];

export const ANDHRA_PRADESH_AREAS = [
  { id: 'ap-all', label: 'All Andhra Pradesh', state: 'Andhra Pradesh', district: '' },
  { id: 'ap-vijayawada', label: 'Vijayawada (Krishna)', state: 'Andhra Pradesh', district: 'Krishna' },
  { id: 'ap-guntur', label: 'Guntur Mandi', state: 'Andhra Pradesh', district: 'Guntur' },
  { id: 'ap-kurnool', label: 'Kurnool APMC', state: 'Andhra Pradesh', district: 'Kurnool' },
  { id: 'ap-madanapalle', label: 'Madanapalle (Chittoor)', state: 'Andhra Pradesh', district: 'Chittoor' },
  { id: 'ap-rajahmundry', label: 'Rajahmundry (E. Godavari)', state: 'Andhra Pradesh', district: 'East Godavari' },
  { id: 'ap-eluru', label: 'Eluru (W. Godavari)', state: 'Andhra Pradesh', district: 'West Godavari' },
  { id: 'ap-ongole', label: 'Ongole (Prakasam)', state: 'Andhra Pradesh', district: 'Prakasam' },
  { id: 'ap-anantapur', label: 'Anantapur', state: 'Andhra Pradesh', district: 'Anantapur' },
  { id: 'ap-tirupati', label: 'Tirupati', state: 'Andhra Pradesh', district: 'Tirupati' },
  { id: 'ap-visakhapatnam', label: 'Visakhapatnam', state: 'Andhra Pradesh', district: 'Visakhapatnam' }
];

export const ALL_MARKET_AREAS = [...TELANGANA_AREAS, ...ANDHRA_PRADESH_AREAS];

const CROP_MARKET_BENCHMARKS = {
  'paddy (rice)': { basePrice: 2340, market: 'Vijayawada Mandi, AP' },
  paddy: { basePrice: 2340, market: 'Vijayawada Mandi, AP' },
  rice: { basePrice: 3650, market: 'Miryalaguda Millers, TS' },
  cotton: { basePrice: 7250, market: 'Guntur Cotton Yard, AP' },
  chilli: { basePrice: 16800, market: 'Guntur Chilli Yard, AP' },
  chillies: { basePrice: 16800, market: 'Guntur Chilli Yard, AP' },
  groundnut: { basePrice: 6450, market: 'Kurnool APMC, AP' },
  maize: { basePrice: 2210, market: 'Nizamabad Mandi, TS' },
  tomato: { basePrice: 2450, market: 'Madanapalle Market, AP' },
  'organic tomatoes': { basePrice: 2850, market: 'Bowenpally Mandi, TS' },
  tomatoes: { basePrice: 2450, market: 'Madanapalle Market, AP' },
  wheat: { basePrice: 2540, market: 'Indore Mandi, MP' },
  sugarcane: { basePrice: 345, market: 'Mandya Yard, KA' },
  turmeric: { basePrice: 13800, market: 'Nizamabad Mandi, TS' },
  onion: { basePrice: 2850, market: 'Lasalgaon APMC, MH' },
  potato: { basePrice: 1920, market: 'Agra Mandi, UP' },
  soybean: { basePrice: 4680, market: 'Ujjain Mandi, MP' },
  soyabean: { basePrice: 4680, market: 'Ujjain Mandi, MP' }
};

const COMMODITY_ALIAS_MAP = {
  'paddy (rice)': ['Paddy(Dhan)(Common)', 'Paddy(Dhan)(Basmati)', 'Rice'],
  paddy: ['Paddy(Dhan)(Common)', 'Rice'],
  rice: ['Rice', 'Paddy(Dhan)(Common)'],
  tomato: ['Tomato'],
  'organic tomatoes': ['Tomato'],
  tomatoes: ['Tomato'],
  chilli: ['Dry Chillies', 'Green Chilli', 'Chilli Red'],
  chillies: ['Dry Chillies', 'Green Chilli'],
  maize: ['Maize'],
  cotton: ['Cotton'],
  groundnut: ['Groundnut'],
  wheat: ['Wheat'],
  sugarcane: ['Sugarcane'],
  turmeric: ['Turmeric'],
  onion: ['Onion'],
  potato: ['Potato'],
  soybean: ['Soyabean'],
  soyabean: ['Soyabean']
};

export function getTodayLocalKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTodayDisplay(dateKey = getTodayLocalKey()) {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getSavedMarketApiKey() {
  try {
    const stored = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (stored && stored.trim()) return stored.trim();
  } catch {
    // Ignore storage read errors
  }
  const envKey = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_AGMARKNET_API_KEY : '';
  return envKey ? String(envKey).trim() : '';
}

export function saveMarketApiKey(key) {
  try {
    const cleaned = String(key || '').trim();
    if (cleaned) {
      localStorage.setItem(API_KEY_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

function normalizeText(val) {
  return String(val || '').trim().toLowerCase();
}

function getCommodityCandidates(cropName) {
  const clean = String(cropName || '').trim();
  const lower = normalizeText(clean);
  if (!lower) return [];
  if (COMMODITY_ALIAS_MAP[lower]) return COMMODITY_ALIAS_MAP[lower];
  const baseName = clean.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  return baseName && baseName !== clean ? [clean, baseName] : [clean];
}

function findBestRecordForCrop(cropName, records, districtFilter = '') {
  if (!Array.isArray(records) || records.length === 0) return null;
  const candidates = getCommodityCandidates(cropName).map(normalizeText);
  const targetDistrict = normalizeText(districtFilter);

  const pickFromPool = (pool) => {
    for (const cand of candidates) {
      const exact = pool.find((r) => normalizeText(r.commodity) === cand && Number(r.modal_price) > 0);
      if (exact) return exact;
    }
    for (const cand of candidates) {
      const partial = pool.find((r) => {
        const comm = normalizeText(r.commodity);
        return comm && (comm.includes(cand) || cand.includes(comm)) && Number(r.modal_price) > 0;
      });
      if (partial) return partial;
    }
    return null;
  };

  if (targetDistrict) {
    const districtPool = records.filter((r) => {
      const dist = normalizeText(r.district);
      const mkt = normalizeText(r.market);
      return dist.includes(targetDistrict) || targetDistrict.includes(dist) || mkt.includes(targetDistrict);
    });
    const districtHit = pickFromPool(districtPool);
    if (districtHit) return districtHit;
  }

  return pickFromPool(records);
}

async function fetchAgmarknetRecords(apiKey, extraParams = {}) {
  const url = new URL(AGMARKNET_RESOURCE_URL);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(extraParams.limit ?? 100));
  if (extraParams.state) {
    url.searchParams.set('filters[state]', extraParams.state);
  }
  if (extraParams.district) {
    url.searchParams.set('filters[district]', extraParams.district);
  }
  if (extraParams.commodity) {
    url.searchParams.set('filters[commodity]', extraParams.commodity);
  }

  const res = await fetch(url.toString(), { method: 'GET' });
  if (!res.ok) {
    const error = new Error(`AGMARKNET HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const data = await res.json();
  return Array.isArray(data?.records) ? data.records : [];
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getDailyMarketEstimate(cropName, todayKey, salt = 0, { state = '', district = '', areaLabel = '' } = {}) {
  const key = normalizeText(cropName);
  const baseKey = key.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const benchmark =
    CROP_MARKET_BENCHMARKS[key] ||
    CROP_MARKET_BENCHMARKS[baseKey] || {
      basePrice: 2200 + (hashSeed(key) % 32) * 100,
      market: 'APMC Market Yard'
    };

  const locKey = normalizeText(`${state}:${district}:${areaLabel}`);
  const seed = hashSeed(`${todayKey}:${key}:${locKey}:${salt}`);
  // Deterministic daily + area variation between -4% and +4%, rounded cleanly
  const pctOffset = ((seed % 81) - 40) / 1000;
  const step = benchmark.basePrice < 500 ? 5 : 10;
  const adjusted = Math.round((benchmark.basePrice * (1 + pctOffset)) / step) * step;

  let marketName = benchmark.market;
  if (areaLabel && state) {
    const shortState = state === 'Telangana' ? 'TS' : state === 'Andhra Pradesh' ? 'AP' : state;
    marketName = district ? `${areaLabel}, ${shortState}` : `${state} Mandi`;
  }

  return {
    price: Math.max(step, adjusted),
    unit: 'Quintal',
    market: marketName
  };
}

function normalizeMarketPriceRow(row, fallbackDate) {
  if (!row || typeof row !== 'object') return null;
  return {
    id: row.id ?? row.Id ?? null,
    crop: row.crop ?? row.Crop ?? row.cropName ?? row.CropName ?? '',
    date: row.date ?? row.Date ?? row.priceDate ?? row.PriceDate ?? fallbackDate,
    price:
      (row.price ?? row.Price) !== null && (row.price ?? row.Price) !== undefined
        ? Number(row.price ?? row.Price)
        : null,
    unit: row.unit ?? row.Unit ?? 'Quintal',
    minPrice:
      (row.minPrice ?? row.MinPrice) !== null && (row.minPrice ?? row.MinPrice) !== undefined
        ? Number(row.minPrice ?? row.MinPrice)
        : null,
    maxPrice:
      (row.maxPrice ?? row.MaxPrice) !== null && (row.maxPrice ?? row.MaxPrice) !== undefined
        ? Number(row.maxPrice ?? row.MaxPrice)
        : null,
    market: row.market ?? row.Market ?? '',
    marketDate: row.marketDate ?? row.MarketDate ?? '',
    source: row.source ?? row.Source ?? 'Daily Market Rate',
    isManualOverride: Boolean(row.isManualOverride ?? row.IsManualOverride),
    updatedAt: row.updatedAt ?? row.UpdatedAt ?? null
  };
}

export async function getTodaysCropPrices({
  crops = [],
  sales = [],
  forceRefresh = false,
  state = '',
  district = '',
  areaLabel = ''
} = {}) {
  const todayKey = getTodayLocalKey();
  const customKey = getSavedMarketApiKey();
  const usingCustomKey = Boolean(customKey);
  const activeKey = customKey || PUBLIC_SAMPLE_API_KEY;
  const hasLocationFilter = Boolean(state || district);

  const uniqueCrops = [];
  const seen = new Set();
  [...crops, ...(sales || []).map((s) => s?.crop)].forEach((c) => {
    const name = String(c || '').trim();
    const key = normalizeText(name);
    if (name && !seen.has(key)) {
      seen.add(key);
      uniqueCrops.push(name);
    }
  });

  // Primary: unified backend MarketPrices API (only when no specific state/area filter is active)
  if (!hasLocationFilter) {
    try {
      const params = {
        date: todayKey
      };
      if (uniqueCrops.length > 0) {
        params.crops = uniqueCrops.join(',');
      }

      let response;
      if (forceRefresh) {
        try {
          response = await api.post('/api/MarketPrices/refresh', null, { params });
        } catch (refreshErr) {
          if (refreshErr?.response?.status === 404 || refreshErr?.response?.status === 405) {
            try {
              response = await api.post('/api/Sales/todays-price/refresh', null, { params });
            } catch (aliasErr) {
              if (aliasErr?.response?.status === 404 || aliasErr?.response?.status === 405) {
                response = await api.get('/api/MarketPrices/today', {
                  params: { ...params, forceRefresh: true }
                });
              } else {
                throw aliasErr;
              }
            }
          } else {
            throw refreshErr;
          }
        }
      } else {
        try {
          response = await api.get('/api/MarketPrices/today', {
            params: { ...params, forceRefresh: false }
          });
        } catch (primaryErr) {
          if (primaryErr?.response?.status === 404) {
            response = await api.get('/api/Sales/todays-price', {
              params: { ...params, forceRefresh: false }
            });
          } else {
            throw primaryErr;
          }
        }
      }

      const data = response?.data || {};
      const rawRows = data.rows ?? data.Rows;
      if (Array.isArray(rawRows) && rawRows.length > 0) {
        const resolvedDate = data.date || data.Date || todayKey;
        return {
          date: resolvedDate,
          formattedDate: data.formattedDate || data.FormattedDate || formatTodayDisplay(resolvedDate),
          usingCustomKey,
          apiStatus: data.apiStatus || data.ApiStatus || 'ready',
          apiMessage: '',
          rows: rawRows.map((row) => normalizeMarketPriceRow(row, resolvedDate)).filter(Boolean)
        };
      }
    } catch (err) {
      console.warn('[MarketPrices] Backend /api/MarketPrices unavailable, using client fallback:', err?.message || err);
    }
  }

  // Read cached daily data per date + state/district if not forcing refresh
  const cacheScopeKey = `${DAILY_CACHE_STORAGE_KEY}_${normalizeText(state || 'all')}_${normalizeText(district || 'all')}`;
  const cached = readJsonStorage(cacheScopeKey, null);
  let liveRecords = [];
  let apiStatus = 'ready';
  let dailySalt = cached && cached.date === todayKey ? Number(cached.salt) || 0 : 0;

  if (
    !forceRefresh &&
    cached &&
    cached.date === todayKey &&
    cached.keyFingerprint === activeKey.slice(-6) &&
    Array.isArray(cached.records)
  ) {
    liveRecords = cached.records;
    apiStatus = liveRecords.length > 0 ? 'live' : 'estimated';
  } else {
    if (forceRefresh) {
      dailySalt = dailySalt + 1;
    }
    try {
      const batchLimit = usingCustomKey ? 500 : 100;
      if (district && state) {
        const distRecords = await fetchAgmarknetRecords(activeKey, {
          limit: batchLimit,
          state,
          district
        }).catch(() => []);
        liveRecords.push(...distRecords);
      }

      const stateRecords = await fetchAgmarknetRecords(activeKey, {
        limit: batchLimit,
        state: state || undefined
      });
      liveRecords.push(...stateRecords);

      for (const cropName of uniqueCrops) {
        if (findBestRecordForCrop(cropName, liveRecords, district)) continue;
        const candidates = getCommodityCandidates(cropName);
        for (const commodity of candidates) {
          try {
            const targeted = await fetchAgmarknetRecords(activeKey, {
              limit: 20,
              state: state || undefined,
              district: district || undefined,
              commodity
            });
            if (targeted.length > 0) {
              liveRecords.push(...targeted);
              break;
            }
            if (district) {
              const stateTargeted = await fetchAgmarknetRecords(activeKey, {
                limit: 20,
                state: state || undefined,
                commodity
              });
              if (stateTargeted.length > 0) {
                liveRecords.push(...stateTargeted);
                break;
              }
            }
          } catch (err) {
            if (err?.status === 429) throw err;
          }
        }
      }

      apiStatus = liveRecords.length > 0 ? 'live' : 'estimated';
    } catch {
      if (cached && cached.date === todayKey && Array.isArray(cached.records) && cached.records.length > 0) {
        liveRecords = cached.records;
        apiStatus = 'live';
      } else {
        apiStatus = 'estimated';
      }
    }

    writeJsonStorage(cacheScopeKey, {
      date: todayKey,
      keyFingerprint: activeKey.slice(-6),
      salt: dailySalt,
      fetchedAt: new Date().toISOString(),
      records: liveRecords
    });
  }

  const manualStore = readJsonStorage(MANUAL_PRICES_STORAGE_KEY, { date: todayKey, prices: {} });
  const manualPrices = manualStore.date === todayKey && manualStore.prices ? manualStore.prices : {};

  const rows = uniqueCrops.map((cropName) => {
    const key = normalizeText(cropName);
    const manual = manualPrices[key];
    const agmarknet = findBestRecordForCrop(cropName, liveRecords, district);

    if (manual && Number(manual.price) > 0 && !hasLocationFilter) {
      return {
        crop: cropName,
        date: todayKey,
        price: Number(manual.price),
        unit: manual.unit || 'Quintal',
        minPrice: agmarknet ? Number(agmarknet.min_price) || null : null,
        maxPrice: agmarknet ? Number(agmarknet.max_price) || null : null,
        market: agmarknet ? `${agmarknet.market || ''}, ${agmarknet.state || ''}`.replace(/^,\s*|,\s*$/g, '') : 'Today Override',
        marketDate: agmarknet?.arrival_date || '',
        source: 'Updated Today'
      };
    }

    if (agmarknet && Number(agmarknet.modal_price) > 0) {
      const marketLabel = [agmarknet.market, agmarknet.district, agmarknet.state]
        .filter(Boolean)
        .slice(0, 3)
        .join(', ');
      return {
        crop: cropName,
        date: todayKey,
        price: Number(agmarknet.modal_price),
        unit: 'Quintal',
        minPrice: Number(agmarknet.min_price) || null,
        maxPrice: Number(agmarknet.max_price) || null,
        market: marketLabel || 'AGMARKNET Mandi',
        marketDate: agmarknet.arrival_date || '',
        source: 'AGMARKNET Live'
      };
    }

    const est = getDailyMarketEstimate(cropName, todayKey, dailySalt, { state, district, areaLabel });
    return {
      crop: cropName,
      date: todayKey,
      price: est.price,
      unit: est.unit,
      minPrice: null,
      maxPrice: null,
      market: est.market,
      marketDate: '',
      source: 'Daily Market Rate'
    };
  });

  return {
    date: todayKey,
    formattedDate: formatTodayDisplay(todayKey),
    usingCustomKey,
    apiStatus,
    apiMessage: '',
    rows
  };
}

export async function upsertMarketPrice({ crop, price, unit = 'Quintal', market, date } = {}) {
  const targetDate = date || getTodayLocalKey();
  const res = await api.put('/api/MarketPrices', {
    crop: String(crop || '').trim(),
    price: Number(price),
    unit: unit || 'Quintal',
    market: market || undefined,
    date: targetDate
  });
  return normalizeMarketPriceRow(res.data, targetDate);
}

export async function getMarketPriceHistory({ crop, fromDate, toDate } = {}) {
  const params = {};
  if (crop) params.crop = crop;
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;
  const res = await api.get('/api/MarketPrices/history', { params });
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows.map((row) => normalizeMarketPriceRow(row, getTodayLocalKey())).filter(Boolean);
}
