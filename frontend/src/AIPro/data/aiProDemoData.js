// Clearly labelled FRONTEND DEMONSTRATION DATA for AGRIMAN AI Pro.
// No backend API or external AI provider is connected.

export const IS_PREVIEW_DATA = true

export const SUGGESTED_PROMPTS = {
  en: [
    'Which crop is best for Kharif season?',
    'Summarize sample farm income vs expenses',
    'Which inventory items are low in stock?',
    'How to manage paddy leaf folder pest?',
    'Show sample loan and cash-flow outlook',
  ],
  te: [
    'ఖరీఫ్ సీజన్‌కు ఏ పంట మంచిది?',
    'నమూనా ఆదాయం మరియు ఖర్చుల సారాంశం చూపండి',
    'ఏ స్టాక్ వస్తువులు తక్కువగా ఉన్నాయి?',
    'వరి ఆకు ముడత పురుగు నివారణ సూచనలు',
  ],
}

export const INITIAL_CONVERSATIONS = [
  {
    id: 'conv-1',
    title: 'Kharif Crop Planning (Demo)',
    updatedAt: 'Today, 09:40 AM',
    messages: [
      {
        id: 'm-1',
        role: 'user',
        text: 'Which crop is best for Kharif season with borewell irrigation?',
        timestamp: '09:40 AM',
      },
      {
        id: 'm-2',
        role: 'assistant',
        text: 'Demo Response: For Kharif with moderate borewell irrigation, consider Cotton, Maize, or short-duration Paddy depending on soil type and drainage. Drip irrigation reduces water usage significantly for Cotton and Chilli. (Preview sample guidance — verify locally with your agronomist.)',
        timestamp: '09:40 AM',
        feedback: null,
      },
    ],
  },
  {
    id: 'conv-2',
    title: 'Finance Snapshot (Demo)',
    updatedAt: 'Yesterday',
    messages: [
      {
        id: 'm-3',
        role: 'user',
        text: 'Summarize sample farm income vs expenses.',
        timestamp: 'Yesterday',
      },
      {
        id: 'm-4',
        role: 'assistant',
        text: 'Demo Response (Preview Data): Sample YTD income is ₹8,45,000 against sample expenses of ₹5,12,000, leaving an illustrative surplus of ₹3,33,000. Open the Intelligence → Financial tab for the full preview charts.',
        timestamp: 'Yesterday',
        feedback: 'up',
      },
    ],
  },
]

const DEMO_REPLY_VARIANTS = {
  crop: [
    'Demo Response (Preview): For Kharif, Cotton (black soil), Maize (well-drained loamy soil), and short-duration Paddy are strong options. Check soil moisture and local market rates before sowing.',
    'Demo Response (Alternate Preview): Consider diversifying with a primary cash crop (Cotton/Chilli) plus a short-duration pulse intercrop to balance risk and improve soil nitrogen.',
  ],
  finance: [
    'Demo Response (Preview Data): Sample figures show Income ₹8.45L vs Expenses ₹5.12L (39% illustrative margin). Active sample loans total ₹4.20L outstanding.',
    'Demo Response (Alternate Preview): Cash flow is positive in 4 of the last 6 sample months, peaking after harvest sales in Oct–Nov. Check Financial Intelligence for chart breakdowns.',
  ],
  inventory: [
    'Demo Response (Preview Data): 3 sample items are below reorder threshold — Urea 50kg (4 bags left), Neem Oil (3 L left), and Drip Laterals (2 rolls left).',
    'Demo Response (Alternate Preview): Reviewing stock movement before sowing helps avoid last-minute input shortages. See Inventory Intelligence for the sample table.',
  ],
  sales: [
    'Demo Response (Preview Data): Sample sales total ₹8.45L across 4 wholesale buyers, with ₹1.15L pending in illustrative receivables.',
    'Demo Response (Alternate Preview): Top sample buyer accounts for 38% of revenue. Timely collection follow-ups can improve working capital.',
  ],
  pest: [
    'Demo Response (Preview Guidance): Inspect underside of leaves weekly, maintain field bund cleanliness, and consult your local agricultural extension officer before applying any crop protection chemical.',
    'Demo Response (Alternate Preview): Integrated Pest Management (IPM) combines light traps, balanced nitrogen usage, and timely scouting to reduce pest pressure sustainably.',
  ],
  default: [
    'Demo Response (Preview Mode): I am a frontend demonstration assistant — no live AI model is connected yet. Try asking about crops, income/expenses, low stock, sales, or pests, or explore the Intelligence and Action Centre tabs.',
    'Demo Response (Alternate Preview): This reply is simulated locally for UI preview. Use the Intelligence tab for sample charts or Action Centre for guided demo forms.',
  ],
}

export function getDemoAssistantReply(prompt = '', variantIndex = 0, language = 'en') {
  const lower = String(prompt).toLowerCase()
  let bucket = 'default'
  if (/crop|kharif|rabi|variety|soil|irrigat|పంట|ఖరీఫ్/.test(lower)) bucket = 'crop'
  else if (/income|expense|profit|loan|cash|finance|ఆదాయం|ఖర్చు/.test(lower)) bucket = 'finance'
  else if (/stock|inventory|purchase|urea|seed|స్టాక్/.test(lower)) bucket = 'inventory'
  else if (/sale|customer|buyer|receiv/.test(lower)) bucket = 'sales'
  else if (/pest|disease|leaf|folder|పురుగు/.test(lower)) bucket = 'pest'

  const choices = DEMO_REPLY_VARIANTS[bucket]
  const text = choices[variantIndex % choices.length]
  if (language === 'te') {
    return `[తెలుగు డెమో ప్రతిస్పందన] ${text} (గమనిక: ఇది ఫ్రంటెండ్ ప్రివ్యూ డేటా మాత్రమే — లైవ్ AI కనెక్ట్ కాలేదు.)`
  }
  return text
}

export const AGRI_RECOMMENDATIONS = [
  { crop: 'Paddy (RNR-15048)', season: 'Kharif', soil: 'Clay / Alluvial', irrigation: 'Canal / Borewell', duration: '125 days', estYield: '26 qtl/acre' },
  { crop: 'Cotton (BT Hybrid)', season: 'Kharif', soil: 'Black Cotton', irrigation: 'Drip / Rainfed', duration: '160 days', estYield: '10 qtl/acre' },
  { crop: 'Maize (Hybrid)', season: 'Kharif / Rabi', soil: 'Red Loamy', irrigation: 'Sprinkler / Furrow', duration: '110 days', estYield: '24 qtl/acre' },
  { crop: 'Chilli (Teja)', season: 'Rabi', soil: 'Loamy / Black', irrigation: 'Drip', duration: '150 days', estYield: '18 qtl/acre' },
]

export const PEST_GUIDANCE = [
  { name: 'Leaf Folder (Paddy)', signs: 'Folded leaves with white streaks', action: 'Balanced nitrogen, light traps, scout early.' },
  { name: 'Whitefly (Cotton/Chilli)', signs: 'Yellowing, honeydew on leaves', action: 'Yellow sticky traps, neem-based spray per label.' },
  { name: 'Fall Armyworm (Maize)', signs: 'Ragged whorl leaves', action: 'Monitor whorls weekly; consult local agronomist.' },
]

export const FINANCE_MONTHLY_DATA = [
  { month: 'Jul', income: 95000, expense: 72000, cashFlow: 23000 },
  { month: 'Aug', income: 110000, expense: 88000, cashFlow: 22000 },
  { month: 'Sep', income: 130000, expense: 95000, cashFlow: 35000 },
  { month: 'Oct', income: 215000, expense: 102000, cashFlow: 113000 },
  { month: 'Nov', income: 165000, expense: 85000, cashFlow: 80000 },
  { month: 'Dec', income: 130000, expense: 70000, cashFlow: 60000 },
]

export const INVENTORY_LOW_STOCK = [
  { item: 'Urea (50kg Bag)', stock: 4, reorder: 15, status: 'Low Stock' },
  { item: 'Neem Oil (1L)', stock: 3, reorder: 10, status: 'Low Stock' },
  { item: 'Drip Laterals (Roll)', stock: 2, reorder: 6, status: 'Critical' },
  { item: 'DAP (50kg Bag)', stock: 18, reorder: 10, status: 'Healthy' },
]

export const INVENTORY_MOVEMENT_DATA = [
  { category: 'Seeds', purchased: 42, used: 36 },
  { category: 'Fertilizers', purchased: 68, used: 54 },
  { category: 'Pesticides', purchased: 24, used: 18 },
  { category: 'Drip Kits', purchased: 12, used: 10 },
]

export const SALES_TREND_DATA = [
  { month: 'Jul', sales: 82000 },
  { month: 'Aug', sales: 105000 },
  { month: 'Sep', sales: 128000 },
  { month: 'Oct', sales: 210000 },
  { month: 'Nov', sales: 175000 },
  { month: 'Dec', sales: 145000 },
]

export const SALES_CUSTOMERS = [
  { name: 'Sri Lakshmi Traders', orders: 8, total: '₹3,20,000', pending: '₹45,000', status: 'Active' },
  { name: 'Deccan Agro Foods', orders: 5, total: '₹2,40,000', pending: '₹0', status: 'Paid' },
  { name: 'Kisan Mandi Co-op', orders: 6, total: '₹1,85,000', pending: '₹70,000', status: 'Pending' },
  { name: 'GreenLeaf Wholesale', orders: 3, total: '₹1,00,000', pending: '₹0', status: 'Paid' },
]

export const ACTION_WORKFLOWS = [
  {
    key: 'income',
    label: 'Add Income',
    desc: 'Preview recording a crop sale or farm income entry.',
    fields: [
      { name: 'source', label: 'Income Source *', type: 'text', placeholder: 'e.g., Paddy Crop Sale', required: true },
      { name: 'amount', label: 'Amount (₹) *', type: 'number', placeholder: 'e.g., 45000', required: true },
      { name: 'date', label: 'Date *', type: 'date', required: true },
      { name: 'mode', label: 'Payment Mode', type: 'select', options: ['Bank Transfer', 'Cash', 'UPI'] },
    ],
  },
  {
    key: 'expense',
    label: 'Add Expense',
    desc: 'Preview logging a farm input, labour, or fuel expense.',
    fields: [
      { name: 'category', label: 'Expense Category *', type: 'select', options: ['Seeds', 'Fertilizers', 'Labour', 'Fuel', 'Repairs'], required: true },
      { name: 'amount', label: 'Amount (₹) *', type: 'number', placeholder: 'e.g., 8500', required: true },
      { name: 'date', label: 'Date *', type: 'date', required: true },
      { name: 'notes', label: 'Notes', type: 'text', placeholder: 'Optional description' },
    ],
  },
  {
    key: 'farmer',
    label: 'Register Farmer',
    desc: 'Preview capturing a new farmer profile.',
    fields: [
      { name: 'name', label: 'Farmer Name *', type: 'text', placeholder: 'Full name', required: true },
      { name: 'mobile', label: 'Mobile Number *', type: 'tel', placeholder: '+91 90000 00000', required: true },
      { name: 'village', label: 'Village / Area *', type: 'text', placeholder: 'Village name', required: true },
      { name: 'landAcres', label: 'Area (Acres)', type: 'number', placeholder: 'e.g., 5' },
    ],
  },
  {
    key: 'purchase',
    label: 'Record Purchase',
    desc: 'Preview recording an input purchase from a supplier.',
    fields: [
      { name: 'supplier', label: 'Supplier Name *', type: 'text', placeholder: 'Agro dealer name', required: true },
      { name: 'product', label: 'Product *', type: 'text', placeholder: 'e.g., Urea 50kg', required: true },
      { name: 'qty', label: 'Quantity *', type: 'number', placeholder: 'e.g., 10', required: true },
      { name: 'amount', label: 'Total Amount (₹) *', type: 'number', placeholder: 'e.g., 2700', required: true },
    ],
  },
  {
    key: 'sale',
    label: 'Record Sale',
    desc: 'Preview recording produce sold to a customer.',
    fields: [
      { name: 'customer', label: 'Customer / Buyer *', type: 'text', placeholder: 'Buyer name', required: true },
      { name: 'crop', label: 'Crop *', type: 'text', placeholder: 'e.g., Paddy', required: true },
      { name: 'qty', label: 'Quantity (Qtl) *', type: 'number', placeholder: 'e.g., 20', required: true },
      { name: 'amount', label: 'Total Amount (₹) *', type: 'number', placeholder: 'e.g., 46000', required: true },
    ],
  },
  {
    key: 'report',
    label: 'Generate Report',
    desc: 'Preview requesting an agricultural or financial report.',
    fields: [
      { name: 'reportType', label: 'Report Type *', type: 'select', options: ['Profit & Loss', 'Crop Profitability', 'Cash Flow', 'Stock Summary', 'Receivables'], required: true },
      { name: 'fromDate', label: 'From Date *', type: 'date', required: true },
      { name: 'toDate', label: 'To Date *', type: 'date', required: true },
      { name: 'format', label: 'Format', type: 'select', options: ['PDF Preview', 'CSV Preview'] },
    ],
  },
]

export function validateActionWorkflow(workflow, values = {}) {
  const errors = {}
  if (!workflow || !Array.isArray(workflow.fields)) return errors
  for (const field of workflow.fields) {
    const val = String(values[field.name] ?? '').trim()
    if (field.required && !val) {
      errors[field.name] = `${field.label.replace(/\s*\*$/, '')} is required.`
    } else if (field.type === 'number' && val && (Number.isNaN(Number(val)) || Number(val) <= 0)) {
      errors[field.name] = 'Enter a number greater than 0.'
    }
  }
  return errors
}
