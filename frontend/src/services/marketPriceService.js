import api from './api.js';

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

function normalizeText(val) {
  return String(val || '').trim().toLowerCase();
}

export function classifyMarketPriceRow(row) {
  const price = row?.price;
  if (price === null || price === undefined || !Number.isFinite(Number(price)) || Number(price) <= 0) {
    return { kind: 'unavailable', label: 'Unavailable' };
  }
  if (row?.isManualOverride || normalizeText(row?.source).includes('manual') || normalizeText(row?.source).includes('updated today')) {
    return { kind: 'manual', label: 'Manual Price' };
  }
  const src = normalizeText(row?.source);
  if (src.includes('agmarknet') || src.includes('live')) {
    return { kind: 'live', label: 'Live Market Price' };
  }
  if (src.includes('cache')) {
    return { kind: 'cached', label: 'Cached Market Price' };
  }
  return { kind: 'estimated', label: 'Estimated Price' };
}

function normalizeMarketPriceRow(row, fallbackDate) {
  if (!row || typeof row !== 'object') return null;
  const rawPrice = row.price ?? row.Price;
  const parsedPrice =
    rawPrice !== null && rawPrice !== undefined && Number.isFinite(Number(rawPrice)) && Number(rawPrice) > 0
      ? Number(rawPrice)
      : null;

  const normalized = {
    id: row.id ?? row.Id ?? null,
    crop: row.crop ?? row.Crop ?? row.cropName ?? row.CropName ?? '',
    date: row.date ?? row.Date ?? row.priceDate ?? row.PriceDate ?? fallbackDate,
    price: parsedPrice,
    unit: row.unit ?? row.Unit ?? 'Quintal',
    minPrice:
      (row.minPrice ?? row.MinPrice) !== null && (row.minPrice ?? row.MinPrice) !== undefined
        ? Number(row.minPrice ?? row.MinPrice)
        : null,
    maxPrice:
      (row.maxPrice ?? row.MaxPrice) !== null && (row.maxPrice ?? row.MaxPrice) !== undefined
        ? Number(row.maxPrice ?? row.MaxPrice)
        : null,
    state: row.state ?? row.State ?? '',
    district: row.district ?? row.District ?? '',
    market: row.market ?? row.Market ?? '',
    marketDate: row.marketDate ?? row.MarketDate ?? '',
    source: row.source ?? row.Source ?? 'Daily Market Rate',
    isManualOverride: Boolean(row.isManualOverride ?? row.IsManualOverride),
    updatedAt: row.updatedAt ?? row.UpdatedAt ?? null
  };

  const classification = classifyMarketPriceRow(normalized);
  normalized.priceKind = classification.kind;
  normalized.priceKindLabel = classification.label;
  return normalized;
}

export async function getTodaysCropPrices({
  crops = [],
  sales = [],
  forceRefresh = false,
  state = '',
  district = '',
  signal
} = {}) {
  const todayKey = getTodayLocalKey();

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

  const params = { date: todayKey };
  if (uniqueCrops.length > 0) params.crops = uniqueCrops.join(',');
  if (state) params.state = state;
  if (district) params.district = district;

  let response;
  if (forceRefresh) {
    try {
      response = await api.post('/api/MarketPrices/refresh', null, { params, signal });
    } catch (refreshErr) {
      if (refreshErr?.name === 'CanceledError' || refreshErr?.code === 'ERR_CANCELED') throw refreshErr;
      const status = refreshErr?.response?.status;
      if (status === 404 || status === 405) {
        try {
          response = await api.post('/api/Sales/todays-price/refresh', null, { params, signal });
        } catch (aliasErr) {
          if (aliasErr?.name === 'CanceledError' || aliasErr?.code === 'ERR_CANCELED') throw aliasErr;
          const aliasStatus = aliasErr?.response?.status;
          if (aliasStatus === 404 || aliasStatus === 405) {
            response = await api.get('/api/MarketPrices/today', {
              params: { ...params, forceRefresh: true },
              signal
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
        params: { ...params, forceRefresh: false },
        signal
      });
    } catch (primaryErr) {
      if (primaryErr?.name === 'CanceledError' || primaryErr?.code === 'ERR_CANCELED') throw primaryErr;
      if (primaryErr?.response?.status === 404) {
        response = await api.get('/api/Sales/todays-price', {
          params: { ...params, forceRefresh: false },
          signal
        });
      } else {
        throw primaryErr;
      }
    }
  }

  const data = response?.data || {};
  const rawRows = Array.isArray(data.rows ?? data.Rows) ? (data.rows ?? data.Rows) : [];
  const resolvedDate = data.date || data.Date || todayKey;

  return {
    date: resolvedDate,
    formattedDate: data.formattedDate || data.FormattedDate || formatTodayDisplay(resolvedDate),
    usingCustomKey: Boolean(data.usingCustomKey ?? data.UsingCustomKey),
    apiStatus: data.apiStatus || data.ApiStatus || 'ready',
    apiMessage: data.apiMessage || data.ApiMessage || '',
    rows: rawRows.map((row) => normalizeMarketPriceRow(row, resolvedDate)).filter(Boolean)
  };
}

export async function upsertMarketPrice({ crop, price, unit = 'Quintal', market, state, district, date } = {}) {
  const targetDate = date || getTodayLocalKey();
  const res = await api.put('/api/MarketPrices', {
    crop: String(crop || '').trim(),
    price: Number(price),
    unit: unit || 'Quintal',
    market: market || undefined,
    state: state || undefined,
    district: district || undefined,
    date: targetDate
  });
  return normalizeMarketPriceRow(res.data, targetDate);
}

export async function getMarketPriceHistory({ crop, fromDate, toDate, state, district } = {}) {
  const params = {};
  if (crop) params.crop = crop;
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;
  if (state) params.state = state;
  if (district) params.district = district;
  const res = await api.get('/api/MarketPrices/history', { params });
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows.map((row) => normalizeMarketPriceRow(row, getTodayLocalKey())).filter(Boolean);
}
