import assert from 'node:assert/strict'
import test from 'node:test'
import api from '../../services/api.js'
import { aiProService, parseChatActionIntent } from '../services/aiProService.js'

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

test('parseChatActionIntent extracts inline expense & income chat commands', () => {
  const exp = parseChatActionIntent('add expense Fertilizer 4500 Cotton')
  assert.equal(exp?.workflowKey, 'expense')
  assert.equal(exp?.readyToSave, true)
  assert.equal(exp?.values.amount, '4500')
  assert.equal(exp?.values.category, 'Fertilizers')
  assert.equal(exp?.values.crop, 'Cotton')

  const inc = parseChatActionIntent('record income Cotton Sales 85000 UPI')
  assert.equal(inc?.workflowKey, 'income')
  assert.equal(inc?.readyToSave, true)
  assert.equal(inc?.values.amount, '85000')
  assert.equal(inc?.values.mode, 'UPI')
})

test('sendChatMessage answers farmer and loan chatbot queries with actions and follow-ups', async () => {
  const originalPost = api.post
  const originalGet = api.get

  api.post = async () => {
    const err = new Error('Not found')
    err.response = { status: 404 }
    throw err
  }
  api.get = async (url) => {
    if (url === '/api/Dashboard/summary') {
      return { data: { totalIncome: 500000, totalExpenses: 120000, netProfit: 380000 } }
    }
    if (url === '/api/Farmers') {
      return { data: [{ id: 1, farmerName: 'Prathap', village: 'Guntur', totalLand: 12 }] }
    }
    if (url === '/api/Farms') {
      return { data: [{ id: 1, farmName: 'Mango Farm', totalArea: 50 }] }
    }
    if (url === '/api/Loan/summary') {
      return { data: { totalOutstandingPrincipal: 91931, activeLoansCount: 2 } }
    }
    return { data: [] }
  }

  try {
    const farmerRes = await aiProService.sendChatMessage({ message: 'how many farmers do we have?' })
    assert.equal(farmerRes.topic, 'farmers')
    assert.match(farmerRes.reply, /Prathap/i)
    assert.ok(Array.isArray(farmerRes.actions) && farmerRes.actions.length > 0)
    assert.ok(Array.isArray(farmerRes.suggestedFollowUps) && farmerRes.suggestedFollowUps.length > 0)

    const loanRes = await aiProService.sendChatMessage({ message: 'show loans summary' })
    assert.equal(loanRes.topic, 'loans')
    assert.match(loanRes.reply, /91,931/)
  } finally {
    api.post = originalPost
    api.get = originalGet
  }
})

test('getConversations, deleteConversation, and submitMessageFeedback wire cleanly to AI Pro backend routes', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const originalDelete = api.delete
  const calls = []

  api.get = async (url) => {
    calls.push({ method: 'GET', url })
    return {
      data: [
        {
          id: 'conv-srv-1',
          title: 'Cotton Profit Chat',
          language: 'en',
          updatedAtUtc: '2026-12-23T06:00:00Z',
          messages: [
            {
              id: 10,
              role: 'user',
              text: 'Show Cotton ROI',
              attachmentName: 'leaf.png',
              imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
              createdAtUtc: '2026-12-23T06:00:00Z',
            },
            {
              id: 11,
              role: 'assistant',
              text: 'Cotton ROI is 232%',
              isLiveData: true,
              feedback: 'up',
              highlights: [{ label: 'Net Profit', value: '₹5,94,000', tone: 'positive' }],
              actions: [{ type: 'navigate', target: 'intelligence', subTab: 'agri', label: 'Open Crop Intelligence' }],
              suggestedFollowUps: ['Show loans summary'],
              createdAtUtc: '2026-12-23T06:00:01Z',
            },
          ],
        },
      ],
    }
  }
  api.post = async (url, body) => {
    calls.push({ method: 'POST', url, body })
    return { data: { updated: true } }
  }
  api.delete = async (url) => {
    calls.push({ method: 'DELETE', url })
    return { data: { deleted: true } }
  }

  try {
    const convs = await aiProService.getConversations(20)
    assert.equal(convs.length, 1)
    assert.equal(convs[0].id, 'conv-srv-1')
    assert.equal(convs[0].messages[0].imageName, 'leaf.png')
    assert.equal(convs[0].messages[0].imageUrl, 'data:image/png;base64,iVBORw0KGgo=')
    assert.equal(convs[0].messages[1].serverMessageId, 11)
    assert.equal(convs[0].messages[1].imageUrl, null)
    assert.equal(convs[0].messages[1].feedback, 'up')

    const fbOk = await aiProService.submitMessageFeedback(11, 'down')
    assert.equal(fbOk, true)
    assert.equal(calls[1].url, '/api/ai-pro/messages/11/feedback')
    assert.deepEqual(calls[1].body, { feedback: 'down' })

    const delOk = await aiProService.deleteConversation('conv-srv-1')
    assert.equal(delOk, true)
    assert.equal(calls[2].url, '/api/ai-pro/conversations/conv-srv-1')
  } finally {
    api.get = originalGet
    api.post = originalPost
    api.delete = originalDelete
  }
})

test('sendChatMessage forwards attachmentData and attachmentMimeType to /api/ai-pro/chat', async () => {
  const originalPost = api.post
  let capturedPayload = null

  api.post = async (url, payload) => {
    assert.equal(url, '/api/ai-pro/chat')
    capturedPayload = payload
    return {
      data: {
        reply: 'Detected whitefly on Cotton leaf.',
        topic: 'pest',
        dataSource: 'ai-vision-grounded-live-database',
        isLiveData: true,
      },
    }
  }

  try {
    const res = await aiProService.sendChatMessage({
      message: 'Identify this pest',
      language: 'en',
      attachmentName: 'leaf.png',
      attachmentMimeType: 'image/png',
      attachmentData: 'data:image/png;base64,iVBORw0KGgo=',
    })
    assert.equal(res.dataSource, 'ai-vision-grounded-live-database')
    assert.equal(capturedPayload.attachmentName, 'leaf.png')
    assert.equal(capturedPayload.attachmentMimeType, 'image/png')
    assert.equal(capturedPayload.attachmentData, 'data:image/png;base64,iVBORw0KGgo=')
  } finally {
    api.post = originalPost
  }
})
