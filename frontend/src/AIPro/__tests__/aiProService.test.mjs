import assert from 'node:assert/strict'
import test from 'node:test'
import api from '../../services/api.js'
import { aiProService } from '../services/aiProService.js'

test('sendChatMessage falls back to live AGRIMAN endpoints when /api/ai-pro/chat returns 404 or 502', async () => {
  const originalPost = api.post
  const originalGet = api.get

  api.post = async (url) => {
    assert.equal(url, '/api/ai-pro/chat')
    const err = new Error('Route unavailable')
    err.response = { status: 404, data: { message: 'Not Found' } }
    throw err
  }

  api.get = async (url) => {
    if (url === '/api/Dashboard/summary') {
      return { data: { totalIncome: 850000, totalExpenses: 256000, netProfit: 594000, activeCropsCount: 3 } }
    }
    if (url === '/api/crop-profitability') {
      return {
        data: {
          summary: { totalCrops: 1, totalIncome: 850000, totalExpenses: 256000, totalNetProfit: 594000 },
          crops: [{ crop: 'Cotton', areaAcres: 10, totalIncome: 850000, totalExpense: 256000, netProfit: 594000, roiPercent: 232.0 }],
        },
      }
    }
    if (url === '/api/Dashboard/low-stock-items') {
      return { data: [{ itemName: 'Urea 45kg', currentStock: 3, minimumRequired: 10 }] }
    }
    if (url === '/api/Sales/analytics') {
      return { data: { totalSalesAmount: 850000, pendingCollection: 50000 } }
    }
    if (url === '/api/Sales/receivables') {
      return { data: [{ buyerName: 'Sri Sai Traders', pendingAmount: 50000 }] }
    }
    return { data: [] }
  }

  try {
    const res = await aiProService.sendChatMessage({ message: 'Hello guys', language: 'en' })
    assert.equal(res.isLiveData, true)
    assert.equal(res.topic, 'greeting')
    assert.match(res.reply, /8,50,000|5,94,000|Cotton/i)
    assert.ok(Array.isArray(res.highlights) && res.highlights.length > 0)
  } finally {
    api.post = originalPost
    api.get = originalGet
  }
})

test('executeActionWorkflow builds exact AGRIMAN API payloads for income, expense, farmer, and sale', async () => {
  const originalPost = api.post
  const calls = []

  api.post = async (url, payload) => {
    calls.push({ url, payload })
    return { data: { id: 101, incomeNo: 'INC-101', expenseNo: 'EXP-101', salesNo: 'SAL-101', farmerCode: 'FRM-101' } }
  }

  const lookups = {
    farmers: [{ id: 12, name: 'Prathap', code: 'FRM-012' }],
    farms: [{ id: 4, name: 'Green Valley' }],
    crops: [{ id: 2, name: 'Cotton', extra: 'kg' }],
    incomeCategories: [{ id: 3, name: 'Crop Sales' }],
    expenseCategories: [{ id: 5, name: 'Fertilizer' }],
    suppliers: [{ id: 7, name: 'Coromandel Agro' }],
    buyers: [{ id: 9, name: 'Guntur Mandi' }],
    products: [{ id: 8, name: 'Urea 45kg', extra: 'Bag' }],
  }

  try {
    const inc = await aiProService.executeActionWorkflow(
      'income',
      { source: 'Cotton Lot 1', category: 'Crop Sales', amount: '850000', date: '2026-12-21', crop: 'Cotton' },
      lookups
    )
    assert.equal(inc.reference, 'INC-101')
    assert.equal(calls[0].url, '/api/Income')
    assert.equal(calls[0].payload.categoryId, 3)
    assert.equal(calls[0].payload.farmerId, 12)
    assert.equal(calls[0].payload.rate, 850000)

    const exp = await aiProService.executeActionWorkflow(
      'expense',
      { category: 'Fertilizer', amount: '45000', date: '2026-12-21', crop: 'Cotton' },
      lookups
    )
    assert.equal(exp.reference, 'EXP-101')
    assert.equal(calls[1].url, '/api/expenses')
    assert.equal(calls[1].payload.categoryId, 5)
    assert.equal(calls[1].payload.amount, 45000)

    const frm = await aiProService.executeActionWorkflow(
      'farmer',
      { name: 'Ramesh', mobile: '9876543210', village: 'Guntur', landAcres: '10' },
      lookups
    )
    assert.equal(frm.reference, 'FRM-101')
    assert.equal(calls[2].url, '/api/Farmers')
    assert.equal(calls[2].payload.totalLand, 10)

    const sale = await aiProService.executeActionWorkflow(
      'sale',
      { customer: 'Guntur Mandi', crop: 'Cotton', qty: '100', amount: '850000' },
      lookups
    )
    assert.equal(sale.reference, 'SAL-101')
    assert.equal(calls[3].url, '/api/Sales')
    assert.equal(calls[3].payload.buyerId, 9)
    assert.equal(calls[3].payload.rate, 8500)
    assert.equal(calls[3].payload.netAmount, 850000)
  } finally {
    api.post = originalPost
  }
})
