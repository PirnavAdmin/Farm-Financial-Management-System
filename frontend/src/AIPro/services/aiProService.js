import api from '../../services/api.js'
import { getDemoAssistantReply } from '../data/aiProDemoData.js'

const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatInr(value) {
  const num = Number(value || 0)
  if (!Number.isFinite(num)) return '₹0'
  const prefix = num < 0 ? '-₹' : '₹'
  return `${prefix}${INR.format(Math.round(Math.abs(num)))}`
}

function extractRows(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.data)) return data.data
  if (Array.isArray(data?.rows)) return data.rows
  if (Array.isArray(data?.crops)) return data.crops
  if (Array.isArray(data?.value)) return data.value
  return []
}

function isRouteUnavailableError(err) {
  const status = err?.response?.status
  return status === 404 || status === 405 || status === 501
}

async function safeGet(url) {
  try {
    const res = await api.get(url)
    return res.data
  } catch {
    return null
  }
}

function detectTopic(prompt, crops = []) {
  const lower = String(prompt || '').trim().toLowerCase()
  if (!lower) return 'overview'
  if (/^(hi|hello|hey|namaste|good morning|good afternoon|good evening|హలో|నమస్తే)(\s+guys|\s+team|\s+all|\s+agriman)?[!.\s]*$/i.test(lower)) {
    return 'greeting'
  }
  if (crops.some((c) => c?.crop && lower.includes(String(c.crop).split('(')[0].trim().toLowerCase()))) {
    return 'profitability'
  }
  if (/roi|profit\/acre|cost\/acre|income\/acre|cost\/kg|selling price|profitability|లాభం|ఎకరా/i.test(lower)) return 'profitability'
  if (/pest|disease|leaf|folder|whitefly|bollworm|armyworm|spray|పురుగు|తెగులు/i.test(lower)) return 'pest'
  if (/stock|inventory|urea|dap|reorder|warehouse|godown|purchase|స్టాక్|నిల్వ/i.test(lower)) return 'inventory'
  if (/sale|sales|buyer|customer|receivable|mandi|collection|అమ్మకా|బకాయి/i.test(lower)) return 'sales'
  if (/labour|labor|worker|wage|attendance|machinery|tractor|diesel|కూలీ|యంత్ర/i.test(lower)) return 'operations'
  if (/income|expense|profit|loss|loan|emi|cash|finance|bank|p&l|ఆదాయం|ఖర్చు|రుణ/i.test(lower)) return 'finance'
  if (/crop|kharif|rabi|variety|soil|irrigat|sowing|harvest|పంట|ఖరీఫ్|రబీ/i.test(lower)) return 'crop'
  return 'overview'
}

function buildFallbackPestAdvisories(cropNames = []) {
  const all = [
    { name: 'Whitefly & Bollworm', crop: 'Cotton', signs: 'Honeydew on leaves, curling, bored squares/bolls', action: 'Install yellow sticky & pheromone traps; monitor ETL before neem or recommended spray.' },
    { name: 'Leaf Folder & BPH', crop: 'Paddy (Rice)', signs: 'Folded leaves with white streaks, hopperburn patches', action: 'Avoid excess nitrogen, maintain alternate wetting/drying, use light traps.' },
    { name: 'Thrips & Mites', crop: 'Chilli', signs: 'Upward/downward leaf curl and silvering', action: 'Maintain field sanitation, blue/yellow sticky traps, scout apical shoots weekly.' },
    { name: 'Fall Armyworm', crop: 'Maize', signs: 'Windowpane feeding and ragged whorl leaves', action: 'Scout 20 plants/acre weekly at whorl stage; apply targeted biocontrol early.' },
  ]
  const normalized = cropNames.map((n) => String(n || '').toLowerCase())
  const matched = all.filter((a) => normalized.some((n) => n.includes(a.crop.split('(')[0].trim().toLowerCase())))
  return matched.length > 0 ? matched : all.slice(0, 3)
}

async function buildLiveIntelligenceFromExistingApis() {
  const [
    summaryRes,
    monthlyRes,
    lowStockRes,
    cropProfRes,
    seasonsRes,
    inventoryRes,
    productsRes,
    salesAnalyticsRes,
    receivablesRes,
    purchasesRes,
    loanSummaryRes,
  ] = await Promise.all([
    safeGet('/api/Dashboard/summary'),
    safeGet('/api/Dashboard/monthly-income-expense'),
    safeGet('/api/Dashboard/low-stock-items'),
    safeGet('/api/crop-profitability'),
    safeGet('/api/CropSeason'),
    safeGet('/api/Inventory?page=1&pageSize=100'),
    safeGet('/api/Products?page=1&pageSize=100'),
    safeGet('/api/Sales/analytics'),
    safeGet('/api/Sales/receivables'),
    safeGet('/api/Purchases'),
    safeGet('/api/Loan/summary'),
  ])

  const anyLiveSuccess = Boolean(
    summaryRes || monthlyRes || lowStockRes || cropProfRes || seasonsRes || inventoryRes || salesAnalyticsRes
  )
  if (!anyLiveSuccess) {
    throw new Error('AGRIMAN backend APIs could not be reached.')
  }

  const cropsList = Array.isArray(cropProfRes?.crops) ? cropProfRes.crops : []
  const seasonsList = extractRows(seasonsRes)
  const lowStockList = extractRows(lowStockRes)
  const stockList = extractRows(inventoryRes)
  const productList = extractRows(productsRes)
  const purchaseList = extractRows(purchasesRes)
  const monthlyRaw = extractRows(monthlyRes)

  const totalIncome = Number(summaryRes?.totalIncome ?? 0)
  const totalExpenses = Number(summaryRes?.totalExpenditure ?? 0)
  const netProfit = Number(summaryRes?.netProfit ?? (totalIncome - totalExpenses))
  const margin = totalIncome > 0 ? Number(((netProfit / totalIncome) * 100).toFixed(2)) : 0

  const areaFromSummary = Array.isArray(summaryRes?.totalFarmArea) && summaryRes.totalFarmArea[0]
    ? Number(summaryRes.totalFarmArea[0].totalArea ?? 0)
    : 0
  const totalCultivatedAcres = Number(cropProfRes?.summary?.totalAreaAcres ?? 0) || areaFromSummary

  const activeSeason = seasonsList.find((s) => String(s.status || '').toLowerCase() !== 'cancelled')?.seasonName || 'Current Season'

  const cropPerformance = cropsList.slice(0, 12).map((c) => ({
    cropId: c.cropId ?? null,
    crop: c.crop || 'Crop',
    season: (Array.isArray(c.seasons) && c.seasons[0]) || c.cropType || 'Kharif',
    areaAcres: Number(c.areaAcres ?? 0),
    totalIncome: Number(c.totalIncome ?? 0),
    totalExpenses: Number(c.totalExpenses ?? 0),
    netProfit: Number(c.netProfit ?? 0),
    profitPerAcre: Number(c.metrics?.profitPerAcre ?? 0),
    roiPercent: Number(c.metrics?.roiPercent ?? 0),
    status: c.profitStatus || 'Active',
  }))

  const pestAdvisories = buildFallbackPestAdvisories(cropPerformance.map((c) => c.crop))

  const monthlyData = monthlyRaw.map((m) => ({
    month: m.monthName || String(m.month || ''),
    income: Number(m.totalIncome ?? m.income ?? 0),
    expense: Number(m.totalExpenses ?? m.expense ?? 0),
    cashFlow: Number(m.netProfit ?? ((m.totalIncome ?? 0) - (m.totalExpenses ?? 0))),
  }))

  const lowStockItems = lowStockList.slice(0, 10).map((item) => ({
    productId: item.productId || item.id || 0,
    item: item.productName || item.itemName || 'Product',
    category: item.category || 'Farm Supplies',
    unit: item.unit || 'Units',
    stock: Number(item.currentStock ?? 0),
    reorder: Number(item.reorderLevel ?? item.minThreshold ?? 0),
    status: Number(item.currentStock ?? 0) <= 0 ? 'Critical' : (item.status || 'Low Stock'),
  }))

  const movementMap = new Map()
  stockList.forEach((s) => {
    const cat = s.categoryName || s.product?.category?.name || 'General'
    const curr = movementMap.get(cat) || { category: cat, purchased: 0, used: 0 }
    curr.purchased += Number(s.currentStock ?? 0)
    movementMap.set(cat, curr)
  })

  const salesSummary = salesAnalyticsRes?.summary || {}
  const salesTrend = (Array.isArray(salesAnalyticsRes?.monthlyTrend) ? salesAnalyticsRes.monthlyTrend : []).map((m) => ({
    month: m.monthLabel || `${m.month}/${m.year}`,
    sales: Number(m.netAmount ?? m.grossAmount ?? 0),
  }))

  const byBuyer = Array.isArray(salesAnalyticsRes?.byBuyer) ? salesAnalyticsRes.byBuyer : []
  const customers = byBuyer.slice(0, 10).map((b) => {
    const pending = Number(b.outstandingAmount ?? 0)
    const received = Number(b.amountReceived ?? 0)
    const total = Number(b.netAmount ?? 0)
    return {
      name: b.key || 'Buyer',
      orders: Number(b.salesCount ?? 0),
      totalAmount: total,
      pendingAmount: pending,
      total: formatInr(total),
      pending: formatInr(pending),
      status: pending <= 0.01 ? 'Paid' : received > 0 ? 'Partial' : 'Pending',
    }
  })

  const totalSales = Number(salesSummary.totalNetAmount ?? summaryRes?.totalSales ?? 0)
  const collected = Number(receivablesRes?.totalReceived ?? salesSummary.paidAmount ?? 0)
  const pendingReceivables = Number(receivablesRes?.totalOutstanding ?? salesSummary.pendingAmount ?? summaryRes?.outstandingReceivables ?? 0)
  const collectionRate = totalSales > 0 ? Number(((collected / totalSales) * 100).toFixed(1)) : 0

  const outstandingLoans = Number(
    loanSummaryRes?.totalOutstandingPrincipal ?? loanSummaryRes?.totalOutstanding ?? loanSummaryRes?.outstandingAmount ?? 0
  )
  const activeLoansCount = Number(loanSummaryRes?.activeLoansCount ?? loanSummaryRes?.activeCount ?? 0)

  return {
    generatedAtUtc: new Date().toISOString(),
    isLiveData: true,
    dataSource: 'live-api-aggregation',
    agricultural: {
      activeSeason,
      totalCrops: Number(cropProfRes?.summary?.totalCrops ?? summaryRes?.activeCrops ?? cropPerformance.length),
      activeSeasonsCount: seasonsList.filter((s) => String(s.status || '').toLowerCase() !== 'cancelled').length,
      totalCultivatedAcres,
      pestAdvisoriesCount: pestAdvisories.length,
      cropPerformance,
      pestAdvisories,
    },
    financial: {
      totalIncome,
      totalExpenses,
      netProfit,
      profitMarginPercent: margin,
      outstandingLoans,
      activeLoansCount,
      monthlyData,
    },
    inventory: {
      trackedProducts: productList.length || stockList.length,
      lowStockCount: Number(summaryRes?.lowStockCount ?? lowStockItems.length),
      totalPurchases: Number(summaryRes?.totalPurchases ?? purchaseList.reduce((sum, p) => sum + Number(p.totalAmount ?? 0), 0)),
      stockValue: Number(summaryRes?.inventoryValuation ?? 0),
      lowStockItems,
      movementData: [...movementMap.values()].slice(0, 8),
    },
    sales: {
      totalSales,
      totalOrders: Number(salesSummary.totalSalesCount ?? 0),
      activeCustomers: customers.length,
      collectedAmount: collected,
      pendingReceivables,
      collectionRatePercent: collectionRate,
      salesTrend,
      customers,
    },
  }
}

async function buildLiveChatFromExistingApis({ message, language = 'en', attachmentName, variantIndex = 0 }) {
  const [intel, cropProfRes, farmersRes, farmsRes] = await Promise.all([
    buildLiveIntelligenceFromExistingApis(),
    safeGet('/api/crop-profitability'),
    safeGet('/api/Farmers'),
    safeGet('/api/Farms'),
  ])

  const crops = Array.isArray(cropProfRes?.crops) ? cropProfRes.crops : []
  const farmers = extractRows(farmersRes)
  const farms = extractRows(farmsRes)
  const topic = detectTopic(message, crops)
  const lower = String(message || '').toLowerCase()
  const prefix = attachmentName ? `[Attached: ${attachmentName}] ` : ''

  const highlights = [
    { label: 'Total Income', value: formatInr(intel.financial.totalIncome), tone: 'positive' },
    { label: 'Total Expenses', value: formatInr(intel.financial.totalExpenses), tone: 'neutral' },
    { label: 'Net Profit', value: formatInr(intel.financial.netProfit), tone: intel.financial.netProfit >= 0 ? 'positive' : 'warning' },
    { label: 'Low Stock', value: String(intel.inventory.lowStockCount), tone: intel.inventory.lowStockCount > 0 ? 'warning' : 'positive' },
  ]

  let reply = ''

  if (topic === 'greeting' || topic === 'overview') {
    const topCrop = crops.find((c) => c.totalIncome > 0 || c.totalExpenses > 0)
    if (language === 'te') {
      reply = `${prefix}నమస్తే! AGRIMAN AI Pro లైవ్ డేటాతో కనెక్ట్ అయ్యింది (${farms.length} ఫామ్స్, ${farmers.length} మంది రైతులు):\n• మొత్తం ఆదాయం: ${formatInr(intel.financial.totalIncome)} | ఖర్చులు: ${formatInr(intel.financial.totalExpenses)} | నికర లాభం: ${formatInr(intel.financial.netProfit)}\n• అమ్మకాలు: ${formatInr(intel.sales.totalSales)} | రావాల్సిన బకాయిలు: ${formatInr(intel.sales.pendingReceivables)}\n• స్టాక్ అలర్ట్స్: ${intel.inventory.lowStockCount} వస్తువులు తక్కువగా ఉన్నాయి` +
        (topCrop ? `\n• టాప్ పంట: ${topCrop.crop} (నికర లాభం ${formatInr(topCrop.netProfit)}, ROI ${topCrop.metrics?.roiPercent ?? 0}%)` : '')
    } else if (variantIndex % 2 === 1) {
      reply = `${prefix}Hello! Here is your live AGRIMAN snapshot across ${farms.length} farm(s) and ${farmers.length} farmer(s):\n• Net Profit: ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin) from ${formatInr(intel.financial.totalIncome)} income and ${formatInr(intel.financial.totalExpenses)} expenses\n• Sales: ${intel.sales.totalOrders} orders totaling ${formatInr(intel.sales.totalSales)} (${formatInr(intel.sales.pendingReceivables)} pending)\n• Inventory: ${intel.inventory.trackedProducts} products, ${intel.inventory.lowStockCount} low-stock alert(s).`
    } else {
      reply = `${prefix}Hello! AGRIMAN AI Pro is connected to your live farm data (${farms.length} farm(s), ${farmers.length} farmer(s), ${intel.agricultural.totalCrops} crops):\n• Financial Summary: Income ${formatInr(intel.financial.totalIncome)} | Expenses ${formatInr(intel.financial.totalExpenses)} | Net Profit ${formatInr(intel.financial.netProfit)}\n• Sales & Receivables: ${formatInr(intel.sales.totalSales)} total sales (${formatInr(intel.sales.pendingReceivables)} pending)\n• Inventory Alerts: ${intel.inventory.lowStockCount} low-stock item(s) (Stock value ${formatInr(intel.inventory.stockValue)})` +
        (topCrop ? `\n• Top Crop: ${topCrop.crop} — Net Profit ${formatInr(topCrop.netProfit)}, ROI ${topCrop.metrics?.roiPercent ?? 0}%.` : '')
    }
  } else if (topic === 'profitability' || topic === 'crop') {
    const matched = crops.find((c) => lower.includes(String(c.crop || '').split('(')[0].trim().toLowerCase()))
    if (matched) {
      reply = language === 'te'
        ? `${prefix}${matched.crop} లైవ్ P&L (${matched.areaDisplay || `${matched.areaAcres} Acres`}):\n• ఆదాయం: ${formatInr(matched.totalIncome)} | ఖర్చులు: ${formatInr(matched.totalExpenses)} | నికర లాభం: ${formatInr(matched.netProfit)}\n• Cost/Acre: ${formatInr(matched.metrics?.costPerAcre)} | Profit/Acre: ${formatInr(matched.metrics?.profitPerAcre)} | ROI: ${matched.metrics?.roiPercent ?? 0}%`
        : `${prefix}${matched.crop} — Live Crop P&L (${matched.areaDisplay || `${matched.areaAcres} Acres`}):\n• Income: ${formatInr(matched.totalIncome)} | Expenses: ${formatInr(matched.totalExpenses)} | Net Profit: ${formatInr(matched.netProfit)}\n• Breakdown: Seeds ${formatInr(matched.expensesByCategory?.seeds)}, Fertilizer ${formatInr(matched.expensesByCategory?.fertilizer)}, Pesticides ${formatInr(matched.expensesByCategory?.pesticides)}, Labour ${formatInr(matched.expensesByCategory?.labour)}, Diesel ${formatInr(matched.expensesByCategory?.diesel)}, Machinery ${formatInr(matched.expensesByCategory?.machinery)}, Transport ${formatInr(matched.expensesByCategory?.transport)}\n• Metrics: Cost/Acre ${formatInr(matched.metrics?.costPerAcre)} | Income/Acre ${formatInr(matched.metrics?.incomePerAcre)} | Profit/Acre ${formatInr(matched.metrics?.profitPerAcre)} | ROI ${matched.metrics?.roiPercent ?? 0}%`
    } else {
      const topLines = intel.agricultural.cropPerformance.slice(0, 4)
        .map((c) => `• ${c.crop} (${c.areaAcres} Acres): Income ${formatInr(c.totalIncome)}, Expenses ${formatInr(c.totalExpenses)}, Net Profit ${formatInr(c.netProfit)}, ROI ${c.roiPercent}%`)
      reply = `${prefix}${language === 'te' ? 'లైవ్ పంటల లాభాలు:' : 'Live Crop Performance:'}\n${topLines.length ? topLines.join('\n') : '• No crop financial records found yet.'}`
    }
  } else if (topic === 'inventory') {
    const lowLines = intel.inventory.lowStockItems.slice(0, 5)
      .map((i) => `• ${i.item}: ${i.stock} ${i.unit} left (Reorder ${i.reorder} — ${i.status})`)
    reply = `${prefix}${language === 'te' ? 'లైవ్ ఇన్వెంటరీ సారాంశం' : 'Live Inventory Summary'} (${intel.inventory.trackedProducts} products, Stock Value ${formatInr(intel.inventory.stockValue)}, Low Stock: ${intel.inventory.lowStockCount}):\n${lowLines.length ? lowLines.join('\n') : '• All inventory items are sufficiently stocked.'}`
  } else if (topic === 'sales') {
    const custLines = intel.sales.customers.slice(0, 4)
      .map((c) => `• ${c.name}: ${c.orders} order(s), Total ${c.total}, Pending ${c.pending} (${c.status})`)
    reply = `${prefix}${language === 'te' ? 'లైవ్ అమ్మకాలు & బకాయిలు' : 'Live Sales & Receivables'}: Total ${formatInr(intel.sales.totalSales)} (${intel.sales.totalOrders} orders) | Collected ${formatInr(intel.sales.collectedAmount)} | Pending ${formatInr(intel.sales.pendingReceivables)}\n${custLines.length ? custLines.join('\n') : '• No buyer sales recorded yet.'}`
  } else if (topic === 'finance') {
    reply = language === 'te'
      ? `${prefix}లైవ్ ఆర్థిక సారాంశం: ఆదాయం ${formatInr(intel.financial.totalIncome)} | ఖర్చులు ${formatInr(intel.financial.totalExpenses)} | నికర లాభం ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}%) | యాక్టివ్ రుణాలు: ${formatInr(intel.financial.outstandingLoans)}`
      : `${prefix}Live Financial Summary: Total Income ${formatInr(intel.financial.totalIncome)} | Total Expenses ${formatInr(intel.financial.totalExpenses)} | Net Profit ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin) | Outstanding Loans: ${formatInr(intel.financial.outstandingLoans)}.`
  } else {
    const pestLines = intel.agricultural.pestAdvisories.slice(0, 3)
      .map((p) => `• ${p.name} (${p.crop}): ${p.action}`)
    reply = `${prefix}AGRIMAN Live Guidance:\n${pestLines.join('\n')}`
  }

  return {
    reply,
    topic,
    dataSource: 'live-api-aggregation',
    isLiveData: true,
    language,
    generatedAtUtc: new Date().toISOString(),
    highlights,
    suggestedFollowUps: language === 'te'
      ? ['మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి', 'తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?', 'Cotton పంట లాభం ఎంత?']
      : ['Show Cotton profitability & ROI', 'Which inventory items are low in stock?', 'Summarize sales & pending receivables'],
  }
}

export const aiProService = {
  async sendChatMessage({ message, language = 'en', conversationId, attachmentName, variantIndex = 0, history = [], signal }) {
    try {
      const res = await api.post(
        '/api/ai-pro/chat',
        { message, language, conversationId, attachmentName, variantIndex, history },
        { signal }
      )
      return res.data
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err
      }
      if (isRouteUnavailableError(err) || !err?.response || err?.response?.status >= 502) {
        try {
          return await buildLiveChatFromExistingApis({ message, language, attachmentName, variantIndex })
        } catch {
          return {
            reply: `${getDemoAssistantReply(message, variantIndex, language)} (Backend API is currently unreachable — showing offline fallback.)`,
            topic: 'offline',
            dataSource: 'offline-fallback',
            isLiveData: false,
            language,
            generatedAtUtc: new Date().toISOString(),
            highlights: [],
            suggestedFollowUps: [],
          }
        }
      }
      throw new Error(err?.response?.data?.message || err.message || 'AI Pro request failed.')
    }
  },

  async getIntelligenceData() {
    try {
      const res = await api.get('/api/ai-pro/intelligence')
      return res.data
    } catch (err) {
      if (isRouteUnavailableError(err) || !err?.response || err?.response?.status >= 502) {
        return await buildLiveIntelligenceFromExistingApis()
      }
      throw new Error(err?.response?.data?.message || err.message || 'Failed to load AI Pro intelligence data.')
    }
  },

  async getActionLookups() {
    try {
      const res = await api.get('/api/ai-pro/action-lookups')
      return res.data
    } catch (err) {
      if (!isRouteUnavailableError(err) && err?.response && err?.response?.status < 502) {
        throw new Error(err?.response?.data?.message || 'Failed to load action lookups.')
      }

      const [farmers, farms, crops, incomeCats, expenseCats, suppliers, buyers, products, units] = await Promise.all([
        safeGet('/api/Farmers'),
        safeGet('/api/Farms'),
        safeGet('/api/Crop'),
        safeGet('/api/Income/categories'),
        safeGet('/api/expense-categories'),
        safeGet('/api/Suppliers'),
        safeGet('/api/Buyers'),
        safeGet('/api/Products?page=1&pageSize=100'),
        safeGet('/api/Units'),
      ])

      return {
        farmers: extractRows(farmers).map((f) => ({ id: f.id, name: f.farmerName || f.name, code: f.farmerCode })),
        farms: extractRows(farms).map((f) => ({ id: f.id, name: f.farmName || f.name })),
        crops: extractRows(crops).map((c) => ({ id: c.id, name: c.cropName || c.name, extra: c.defaultUnit || 'kg' })),
        incomeCategories: extractRows(incomeCats).map((c) => ({ id: c.id, name: c.name })),
        expenseCategories: extractRows(expenseCats).map((c) => ({ id: c.id, name: c.name })),
        suppliers: extractRows(suppliers).map((s) => ({ id: s.id, name: s.supplierName || s.name })),
        buyers: extractRows(buyers).map((b) => ({ id: b.id, name: b.buyerName || b.name })),
        products: extractRows(products).map((p) => ({ id: p.id, name: p.productName || p.name, extra: p.unitShortCode || 'unit' })),
        units: extractRows(units).map((u) => ({ id: u.id, name: u.name, code: u.shortCode })),
      }
    }
  },

  async executeActionWorkflow(workflowKey, values, lookups = {}) {
    const farmers = lookups.farmers || []
    const farms = lookups.farms || []
    const crops = lookups.crops || []
    const incomeCats = lookups.incomeCategories || []
    const expenseCats = lookups.expenseCategories || []
    const suppliers = lookups.suppliers || []
    const buyers = lookups.buyers || []
    const products = lookups.products || []

    const defaultFarmer = farmers[0]
    const defaultFarm = farms[0]

    switch (workflowKey) {
      case 'income': {
        const matchedCat =
          incomeCats.find((c) => c.name.toLowerCase() === String(values.category || '').toLowerCase()) ||
          incomeCats.find((c) => c.name.toLowerCase().includes('crop')) ||
          incomeCats[0]

        if (!matchedCat?.id) {
          throw new Error('No Income Category found in backend. Create an income category first.')
        }

        const matchedCrop = crops.find((c) => c.name.toLowerCase() === String(values.crop || '').toLowerCase())
        const amount = Number(values.amount)
        const payload = {
          incomeDate: `${values.date}T00:00:00`,
          categoryId: Number(matchedCat.id),
          farmerId: values.farmerId ? Number(values.farmerId) : (defaultFarmer?.id ? Number(defaultFarmer.id) : null),
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop || matchedCrop?.name || values.source || 'General',
          buyer: values.buyer || values.source || 'Direct Buyer',
          quantity: 1,
          unit: matchedCrop?.extra || 'Lot',
          rate: amount,
          discount: 0,
          otherCharges: 0,
          paymentMode: values.mode || 'Bank Transfer',
          status: 'Completed',
          remarks: values.source || 'Recorded via AGRIMAN AI Pro',
        }
        const res = await api.post('/api/Income', payload)
        return {
          title: 'Income Recorded',
          reference: res.data?.incomeNo || `ID #${res.data?.id ?? ''}`,
          summary: `${formatInr(amount)} saved under ${matchedCat.name} (${payload.farm}).`,
          data: res.data,
        }
      }

      case 'expense': {
        const matchedCat = expenseCats.find((c) => c.name.toLowerCase().includes(String(values.category || '').toLowerCase()))
        const amount = Number(values.amount)
        const payload = {
          expenseDate: `${values.date}T00:00:00`,
          farmer: values.farmer || defaultFarmer?.name || 'Farm Admin',
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop || crops[0]?.name || 'General',
          expenseCategory: matchedCat?.name || values.category,
          categoryId: matchedCat?.id ? Number(matchedCat.id) : null,
          supplier: values.supplier || suppliers[0]?.name || 'General Supplier',
          description: values.notes?.trim() || `${values.category} expense via AI Pro`,
          amount,
          paymentMode: values.mode || 'Cash',
          status: 'Paid',
        }
        const res = await api.post('/api/expenses', payload)
        return {
          title: 'Expense Recorded',
          reference: res.data?.expenseNo || `ID #${res.data?.id ?? ''}`,
          summary: `${formatInr(amount)} saved for ${payload.expenseCategory} (${payload.crop}).`,
          data: res.data,
        }
      }

      case 'farmer': {
        const payload = {
          farmerName: values.name.trim(),
          mobile: values.mobile.trim(),
          village: values.village.trim(),
          totalLand: values.landAcres ? Number(values.landAcres) : 0,
          status: 'Active',
        }
        const res = await api.post('/api/Farmers', payload)
        const created = res.data?.data || res.data
        return {
          title: 'Farmer Registered',
          reference: created?.farmerCode || `ID #${created?.id ?? ''}`,
          summary: `${payload.farmerName} (${payload.village}) saved to Farmers Registry.`,
          data: created,
        }
      }

      case 'purchase': {
        const matchedFarmer = farmers.find((f) => String(f.id) === String(values.farmerId)) || defaultFarmer
        const matchedSupplier =
          suppliers.find((s) => s.name.toLowerCase() === String(values.supplier || '').toLowerCase()) ||
          suppliers[0]

        if (!matchedFarmer?.id) throw new Error('Please register at least one Farmer before recording a purchase.')
        if (!matchedSupplier?.id) throw new Error('No Supplier found in backend. Register a supplier first.')

        const matchedProduct = products.find((p) => p.name.toLowerCase().includes(String(values.product || '').toLowerCase()))
        const qty = Number(values.qty)
        const totalAmount = Number(values.amount)
        const rate = qty > 0 ? Number((totalAmount / qty).toFixed(2)) : totalAmount

        const payload = {
          farmerId: Number(matchedFarmer.id),
          supplierId: Number(matchedSupplier.id),
          purchaseDate: new Date().toISOString(),
          notes: `Recorded via AGRIMAN AI Pro (${values.supplier})`,
          items: [
            {
              productId: matchedProduct?.id ? Number(matchedProduct.id) : null,
              productName: values.product.trim(),
              unit: matchedProduct?.extra || 'unit',
              quantity: qty,
              rate,
              discount: 0,
              taxRate: 0,
            },
          ],
        }
        const res = await api.post('/api/Purchases', payload)
        return {
          title: 'Purchase Recorded',
          reference: res.data?.purchaseNo || `ID #${res.data?.id ?? ''}`,
          summary: `${values.product} (${qty} × ${formatInr(rate)} = ${formatInr(totalAmount)}) saved for ${matchedSupplier.name}.`,
          data: res.data,
        }
      }

      case 'sale': {
        const matchedBuyer = buyers.find((b) => b.name.toLowerCase() === String(values.customer || '').toLowerCase())
        const qty = Number(values.qty)
        const totalAmount = Number(values.amount)
        const rate = qty > 0 ? Number((totalAmount / qty).toFixed(2)) : totalAmount

        const payload = {
          salesDate: new Date().toISOString(),
          buyerId: matchedBuyer?.id ? Number(matchedBuyer.id) : null,
          buyer: values.customer.trim(),
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop.trim(),
          quantity: qty,
          unit: 'Quintals',
          rate,
          grossAmount: totalAmount,
          commission: 0,
          transport: 0,
          netAmount: totalAmount,
          paymentStatus: 'Pending',
          remarks: 'Recorded via AGRIMAN AI Pro',
        }
        const res = await api.post('/api/Sales', payload)
        return {
          title: 'Sale Recorded',
          reference: res.data?.salesNo || `ID #${res.data?.id ?? ''}`,
          summary: `${values.crop} (${qty} Qtl, ${formatInr(totalAmount)}) sold to ${payload.buyer}.`,
          data: res.data,
        }
      }

      case 'report': {
        const map = {
          'Profit & Loss': { url: '/api/Reports/financial/profit-and-loss', csv: '/api/Reports/export/profit-and-loss', label: 'Profit & Loss' },
          'Crop Profitability': { url: '/api/crop-profitability', csv: '/api/crop-profitability/export/csv', label: 'Crop Profitability' },
          'Cash Flow': { url: '/api/Reports/financial/cash-flow', csv: '/api/Reports/export/cash-flow', label: 'Cash Flow' },
          'Stock Summary': { url: '/api/Reports/inventory/stock', csv: '/api/Reports/export/stock', label: 'Stock Summary' },
          'Receivables': { url: '/api/Reports/financial/receivables', csv: '/api/Reports/export/receivables', label: 'Receivables' },
        }
        const target = map[values.reportType] || map['Profit & Loss']
        const qs = new URLSearchParams()
        if (values.fromDate) qs.set('fromDate', values.fromDate)
        if (values.toDate) qs.set('toDate', values.toDate)
        const query = qs.toString() ? `?${qs.toString()}` : ''

        const res = await api.get(`${target.url}${query}`)
        let csvDownloaded = false
        if (String(values.format || '').toLowerCase().includes('csv')) {
          try {
            const csvRes = await api.get(`${target.csv}${query}`, { responseType: 'blob' })
            const blobUrl = URL.createObjectURL(csvRes.data)
            const link = document.createElement('a')
            link.href = blobUrl
            link.download = `agriman_${target.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`
            link.click()
            URL.revokeObjectURL(blobUrl)
            csvDownloaded = true
          } catch {
            // CSV export optional; JSON report still retrieved
          }
        }

        const reportData = res.data
        let summaryText = `${target.label} report generated from live database.`
        if (reportData?.netProfit !== undefined) {
          summaryText = `Revenue ${formatInr(reportData.totalRevenue)} | Expenses ${formatInr(reportData.totalExpenses)} | Net Profit ${formatInr(reportData.netProfit)}.`
        } else if (reportData?.summary?.totalNetProfit !== undefined) {
          summaryText = `${reportData.summary.totalCrops} crops | Income ${formatInr(reportData.summary.totalIncome)} | Net Profit ${formatInr(reportData.summary.totalNetProfit)}.`
        } else if (reportData?.netCashFlow !== undefined) {
          summaryText = `Cash Inflow ${formatInr(reportData.totalCashInflow)} | Outflow ${formatInr(reportData.totalCashOutflow)} | Net ${formatInr(reportData.netCashFlow)}.`
        } else if (reportData?.summary?.totalStockValuation !== undefined) {
          summaryText = `${reportData.summary.distinctProducts} products | Valuation ${formatInr(reportData.summary.totalStockValuation)} | Low Stock ${reportData.summary.lowStockCount}.`
        } else if (reportData?.summary?.totalOutstanding !== undefined) {
          summaryText = `Billed ${formatInr(reportData.summary.totalBilled)} | Collected ${formatInr(reportData.summary.totalCollected)} | Pending ${formatInr(reportData.summary.totalOutstanding)}.`
        }

        return {
          title: `${target.label} Report Ready`,
          reference: csvDownloaded ? 'CSV Downloaded' : 'Live Report',
          summary: summaryText,
          data: reportData,
        }
      }

      default:
        throw new Error(`Unsupported workflow '${workflowKey}'.`)
    }
  },
}
