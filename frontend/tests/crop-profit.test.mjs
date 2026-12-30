import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import api from '../src/services/api.js'
import {
  buildCropProfitabilityParams,
  calculateWhatIfScenario,
  exportCropProfitability,
  fetchCropTransactions,
  fetchCropWisePnl,
  getCropProfitabilityErrorInfo,
} from '../src/Reports/Crop Profit/cropProfitService.js'
import {
  applyMetricOverrides,
  BENCHMARK_CROP_PNL_RECORDS,
  buildCropPnlFromRecords,
  computeCropMetrics,
  mapExpenseCategory,
  normalizeApiCropPnlRow,
  toKg,
} from '../src/Reports/Crop Profit/cropProfitData.js'

test('Cotton 10 Acres canonical Crop-wise Profit & Loss matches exact AgriMan formulas', () => {
  const result = buildCropPnlFromRecords({
    cropSeasons: [
      {
        crop: 'Cotton',
        farm: 'Farm 1 (South Block)',
        season: 'Kharif 2025-26',
        area: '10 Acres',
        actualYield: '118 Quintals',
      },
    ],
    sales: [
      {
        salesNo: 'SAL-COT-001',
        salesDate: '2026-11-15',
        farm: 'Farm 1 (South Block)',
        crop: 'Cotton',
        quantity: 118,
        unit: 'Quintals',
        netAmount: 850000,
      },
    ],
    expenses: [
      { expenseDate: '2026-06-15', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Seeds', amount: 25000, status: 'Paid' },
      { expenseDate: '2026-07-05', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Fertilizers', amount: 45000, status: 'Paid' },
      { expenseDate: '2026-08-10', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Pesticides', amount: 38000, status: 'Paid' },
      { expenseDate: '2026-09-12', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Labour', amount: 85000, status: 'Paid' },
      { expenseDate: '2026-09-20', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Fuel & Diesel', amount: 25000, status: 'Paid' },
      { expenseDate: '2026-10-02', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Machinery Rental', amount: 20000, status: 'Paid' },
      { expenseDate: '2026-11-15', farm: 'Farm 1 (South Block)', crop: 'Cotton', expenseCategory: 'Transportation', amount: 18000, status: 'Paid' },
    ],
  })

  assert.equal(result.length, 1)
  const cotton = result[0]
  assert.equal(cotton.crop, 'Cotton')
  assert.equal(cotton.areaAcres, 10)
  assert.equal(cotton.incomeBreakdown.cropSales, 850000)
  assert.equal(cotton.totalIncome, 850000)

  assert.equal(cotton.expenseBreakdown.seeds, 25000)
  assert.equal(cotton.expenseBreakdown.fertilizer, 45000)
  assert.equal(cotton.expenseBreakdown.pesticides, 38000)
  assert.equal(cotton.expenseBreakdown.labour, 85000)
  assert.equal(cotton.expenseBreakdown.diesel, 25000)
  assert.equal(cotton.expenseBreakdown.machinery, 20000)
  assert.equal(cotton.expenseBreakdown.transport, 18000)
  assert.equal(cotton.totalExpenses, 256000)

  assert.equal(cotton.netProfit, 594000)
  assert.equal(cotton.costPerAcre, 25600)
  assert.equal(cotton.incomePerAcre, 85000)
  assert.equal(cotton.profitPerAcre, 59400)
  assert.equal(cotton.totalQuantityKg, 11800)
  assert.equal(cotton.costPerKg, 21.69)
  assert.equal(cotton.sellingPricePerKg, 72.03)
  assert.equal(cotton.roiPercent, 232.03)
})

test('BENCHMARK_CROP_PNL_RECORDS Cotton entry matches prompt numbers', () => {
  const cotton = BENCHMARK_CROP_PNL_RECORDS.find((r) => r.crop === 'Cotton')
  assert.ok(cotton)
  assert.equal(cotton.areaAcres, 10)
  assert.equal(cotton.totalIncome, 850000)
  assert.equal(cotton.totalExpenses, 256000)
  assert.equal(cotton.netProfit, 594000)
  assert.equal(cotton.costPerAcre, 25600)
  assert.equal(cotton.incomePerAcre, 85000)
  assert.equal(cotton.profitPerAcre, 59400)
  assert.equal(cotton.roiPercent, 232.03)
})

test('toKg converts kg, quintals, tonnes, grams, and bags accurately', () => {
  assert.equal(toKg(500, 'kg'), 500)
  assert.equal(toKg(12, 'Quintals'), 1200)
  assert.equal(toKg(2.5, 'Tonnes'), 2500)
  assert.equal(toKg(5000, 'grams'), 5)
  assert.equal(toKg(10, 'bags'), 500)
  assert.equal(toKg(10, 'boxes'), 0)
})

test('mapExpenseCategory maps agricultural expense labels into canonical buckets', () => {
  assert.equal(mapExpenseCategory('Seeds & Seedlings'), 'Seeds')
  assert.equal(mapExpenseCategory('Fertilizers', 'Urea and DAP'), 'Fertilizer')
  assert.equal(mapExpenseCategory('Pesticides & Crop Protection'), 'Pesticides')
  assert.equal(mapExpenseCategory('Labour Wages'), 'Labour')
  assert.equal(mapExpenseCategory('Fuel & Electricity', 'Tractor Diesel'), 'Diesel')
  assert.equal(mapExpenseCategory('Machinery & Equipment Rental'), 'Machinery')
  assert.equal(mapExpenseCategory('Transportation'), 'Transport')
  assert.equal(mapExpenseCategory('Irrigation & Water'), 'Irrigation & Water')
})

test('cancelled records are excluded and LabourAttendance fallback avoids double counting', () => {
  const rows = buildCropPnlFromRecords({
    sales: [{ crop: 'Paddy', salesDate: '2026-10-20', quantity: 50, unit: 'Quintals', netAmount: 110000 }],
    incomes: [
      { crop: 'Paddy', incomeDate: '2026-10-21', incomeType: 'Government Subsidy', netAmount: 10000, status: 'Received' },
      { crop: 'Paddy', incomeDate: '2026-10-22', incomeType: 'Crop Sales', netAmount: 50000, status: 'Cancelled' },
    ],
    expenses: [
      { crop: 'Paddy', expenseDate: '2026-08-01', expenseCategory: 'Seeds', amount: 12000, status: 'Paid' },
      { crop: 'Paddy', expenseDate: '2026-08-02', expenseCategory: 'Seeds', amount: 99999, status: 'Cancelled' },
    ],
    labourAttendances: [
      { cropName: 'Paddy', attendanceDate: '2026-08-15', amount: 18000 },
    ],
  })

  assert.equal(rows.length, 1)
  assert.equal(rows[0].totalIncome, 120000)
  assert.equal(rows[0].expenseBreakdown.seeds, 12000)
  assert.equal(rows[0].expenseBreakdown.labour, 18000)
  assert.equal(rows[0].totalExpenses, 30000)
  assert.equal(rows[0].netProfit, 90000)
  assert.equal(rows[0].roiPercent, 300)
})

test('applyMetricOverrides and normalizeApiCropPnlRow handle overrides and API shape cleanly', () => {
  const normalized = normalizeApiCropPnlRow({
    crop: 'Cotton',
    areaAcres: 0,
    totalIncome: 850000,
    totalExpenses: 256000,
    soldQuantityKg: 0,
    expenseBreakdown: {
      seeds: 25000,
      fertilizer: 45000,
      pesticides: 38000,
      labour: 85000,
      diesel: 25000,
      machinery: 20000,
      transport: 18000,
    },
  })

  assert.equal(normalized.costPerAcre, null)
  assert.equal(normalized.costPerKg, null)
  assert.equal(normalized.roiPercent, 232.03)

  const overridden = applyMetricOverrides(normalized, { areaAcres: '10', totalQuantityKg: '10000' })
  assert.equal(overridden.costPerAcre, 25600)
  assert.equal(overridden.incomePerAcre, 85000)
  assert.equal(overridden.profitPerAcre, 59400)
  assert.equal(overridden.costPerKg, 25.6)
  assert.equal(overridden.sellingPricePerKg, 85)
})

test('computeCropMetrics handles negative net profit (loss) safely', () => {
  const m = computeCropMetrics({
    totalIncome: 100000,
    cropSales: 100000,
    totalExpenses: 125000,
    areaAcres: 5,
    soldQuantityKg: 2000,
  })
  assert.equal(m.netProfit, -25000)
  assert.equal(m.profitPerAcre, -5000)
  assert.equal(m.roiPercent, -20)
})

test('normalizeApiCropPnlRow handles /api/crop-profitability CropProfitabilityItemDto shape', () => {
  const normalized = normalizeApiCropPnlRow({
    cropId: 1005,
    crop: 'Cotton',
    cropCode: 'CRP-005',
    cropType: 'Commercial',
    areaAcres: 10,
    cropSales: 850000,
    otherIncome: 0,
    totalIncome: 850000,
    incomeBreakdown: [{ category: 'Crop Sales', amount: 850000, recordCount: 2 }],
    expensesByCategory: {
      seeds: 25000,
      fertilizer: 45000,
      pesticides: 38000,
      labour: 85000,
      diesel: 25000,
      machinery: 20000,
      transport: 18000,
      other: 0,
    },
    expenseBreakdown: [
      { category: 'Seeds', amount: 25000, recordCount: 1 },
      { category: 'Fertilizer', amount: 45000, recordCount: 1 },
      { category: 'Pesticides', amount: 38000, recordCount: 1 },
      { category: 'Labour', amount: 85000, recordCount: 1 },
      { category: 'Diesel', amount: 25000, recordCount: 1 },
      { category: 'Machinery', amount: 20000, recordCount: 1 },
      { category: 'Transport', amount: 18000, recordCount: 1 },
    ],
    totalExpenses: 256000,
    netProfit: 594000,
    soldQuantityKg: 11800,
    salesCount: 2,
    incomeTransactionCount: 0,
    expenseTransactionCount: 7,
    labourAttendanceCount: 0,
  })

  assert.equal(normalized.crop, 'Cotton')
  assert.equal(normalized.areaAcres, 10)
  assert.equal(normalized.totalIncome, 850000)
  assert.equal(normalized.totalExpenses, 256000)
  assert.equal(normalized.netProfit, 594000)
  assert.equal(normalized.costPerAcre, 25600)
  assert.equal(normalized.incomePerAcre, 85000)
  assert.equal(normalized.profitPerAcre, 59400)
  assert.equal(normalized.roiPercent, 232.03)
  assert.equal(normalized.expenseBreakdown.seeds, 25000)
  assert.equal(normalized.expenseBreakdown.transport, 18000)
  assert.equal(normalized.counts.expenses, 7)
})

test('Reports/index.jsx routes crop-wise-profit directly to CropProfit with onBackToReports', () => {
  const reportsIndex = fs.readFileSync(path.resolve('frontend/src/Reports/index.jsx'), 'utf8')
  assert.match(reportsIndex, /import\s+CropProfit\s+from\s+'\.\/Crop Profit\/crop profit\.jsx'/)
  assert.match(reportsIndex, /selectedReportId\s*===\s*'crop-wise-profit'/)
  assert.match(reportsIndex, /<CropProfit\s+onBackToReports=\{handleBackToReports\}\s+onNavigateHome=\{handleNavigateHome\}\s*\/>/)
})

test('buildCropProfitabilityParams forwards farmerId and all 5 cost-source flags', () => {
  const params = buildCropProfitabilityParams({
    fromDate: '2026-06-01',
    toDate: '2026-11-30',
    farm: 'North Block',
    season: 'Kharif',
    farmerId: '21',
    includePurchases: false,
    includeLabourAttendance: true,
    includeMachineryExpenses: false,
    includeInventoryStockOut: true,
    includeCropActivities: true,
  })

  assert.equal(params.farmerId, '21')
  assert.equal(params.includePurchases, false)
  assert.equal(params.includeLabourAttendance, true)
  assert.equal(params.includeMachineryExpenses, false)
  assert.equal(params.includeInventoryStockOut, true)
  assert.equal(params.includeCropActivities, true)

  const allFarmers = buildCropProfitabilityParams({ farmerId: 'All' })
  assert.equal('farmerId' in allFarmers, false)
})

test('exportCropProfitability requests backend excel, pdf, and csv endpoints with filters', async () => {
  const origGet = api.get
  const origDoc = globalThis.document
  const origUrl = globalThis.URL
  const calls = []

  globalThis.document = {
    body: { appendChild() {}, removeChild() {} },
    createElement: () => ({ href: '', download: '', click() {} }),
  }
  globalThis.URL = {
    createObjectURL: () => 'blob:mock',
    revokeObjectURL() {},
  }
  api.get = async (url, cfg) => {
    calls.push({ url, cfg })
    return {
      data: new Blob(['ok']),
      headers: { 'content-type': 'application/octet-stream' },
    }
  }

  try {
    await exportCropProfitability('excel', { farmerId: '4', includePurchases: true })
    await exportCropProfitability('pdf', { farmerId: '4', includeCropActivities: true })
    await exportCropProfitability('csv', { farmerId: '4', includeInventoryStockOut: false })

    assert.equal(calls[0].url, '/api/crop-profitability/export/excel')
    assert.equal(calls[1].url, '/api/crop-profitability/export/pdf')
    assert.equal(calls[2].url, '/api/crop-profitability/export/csv')
    assert.equal(calls[0].cfg.responseType, 'blob')
    assert.equal(calls[0].cfg.params.farmerId, '4')
    assert.equal(calls[1].cfg.params.includeCropActivities, true)
    assert.equal(calls[2].cfg.params.includeInventoryStockOut, false)
  } finally {
    api.get = origGet
    globalThis.document = origDoc
    globalThis.URL = origUrl
  }
})

test('fetchCropTransactions calls drill-down endpoint with type and category', async () => {
  const origGet = api.get
  let captured = null
  api.get = async (url, cfg) => {
    captured = { url, cfg }
    return {
      data: [
        {
          date: '2026-09-10',
          referenceNumber: 'EXP-2026-0091',
          source: 'Expenses',
          party: 'GreenGrow Supplies',
          farm: 'North Block',
          amount: 18500,
          status: 'Paid',
        },
      ],
    }
  }

  try {
    const rows = await fetchCropTransactions('Cotton', {
      type: 'Expense',
      category: 'Fertilizer',
      farmerId: '6',
    })
    assert.equal(captured.url, '/api/crop-profitability/Cotton/transactions')
    assert.equal(captured.cfg.params.type, 'Expense')
    assert.equal(captured.cfg.params.category, 'Fertilizer')
    assert.equal(captured.cfg.params.farmerId, '6')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].referenceNumber, 'EXP-2026-0091')
    assert.equal(rows[0].amount, 18500)
  } finally {
    api.get = origGet
  }
})

test('calculateWhatIfScenario posts scenario payload and returns backend metrics', async () => {
  const origPost = api.post
  let captured = null
  api.post = async (url, body) => {
    captured = { url, body }
    return {
      data: {
        crop: 'Cotton',
        netProfit: 594000,
        metrics: { costPerAcre: 25600, costPerKg: 21.69, roiPercent: 232.03 },
      },
    }
  }

  try {
    const res = await calculateWhatIfScenario({
      crop: 'Cotton',
      areaAcres: '10',
      quantityKg: '11800',
      cropSales: '850000',
      seeds: '25000',
      fertilizer: '45000',
      labour: '85000',
      diesel: '25000',
      machinery: '20000',
      transport: '18000',
    })
    assert.equal(captured.url, '/api/crop-profitability/calculate')
    assert.equal(captured.body.areaAcres, 10)
    assert.equal(captured.body.cropSales, 850000)
    assert.equal(res.netProfit, 594000)
    assert.equal(res.metrics.roiPercent, 232.03)
  } finally {
    api.post = origPost
  }
})

test('fetchCropWisePnl propagates API errors and getCropProfitabilityErrorInfo handles 401/403', async () => {
  const origGet = api.get
  api.get = async () => {
    const err = new Error('Unauthorized')
    err.statusCode = 401
    throw err
  }

  try {
    await assert.rejects(() => fetchCropWisePnl({}), /Unauthorized/)
    const info401 = getCropProfitabilityErrorInfo({ statusCode: 401 })
    const info403 = getCropProfitabilityErrorInfo({ statusCode: 403 })
    assert.equal(info401.statusCode, 401)
    assert.equal(info401.isAuthError, true)
    assert.equal(info403.statusCode, 403)
    assert.equal(info403.isAuthError, true)
  } finally {
    api.get = origGet
  }
})
