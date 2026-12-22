// Static configuration and workflow definitions for AGRIMAN AI Pro.
// Contains no mock/demo farm records or fabricated assistant replies.

export const SUGGESTED_PROMPTS = {
  en: [
    'Give me a live farm overview',
    'Summarize farm income vs expenses',
    'Which inventory items are low in stock?',
    'Summarize sales & pending receivables',
    'Show crop profitability & ROI',
  ],
  te: [
    'లైవ్ ఫామ్ సారాంశం చూపండి',
    'ఆదాయం మరియు ఖర్చుల సారాంశం చూపండి',
    'ఏ స్టాక్ వస్తువులు తక్కువగా ఉన్నాయి?',
    'అమ్మకాలు & రావాల్సిన బకాయిలు చూపండి',
  ],
}

export const ACTION_WORKFLOWS = [
  {
    key: 'income',
    label: 'Add Income',
    desc: 'Directly record a crop sale or farm income entry.',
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
    desc: 'Directly log a farm input, labour, or fuel expense.',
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
    desc: 'Directly capture a new farmer profile.',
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
    desc: 'Directly record an input purchase from a supplier.',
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
    desc: 'Directly record produce sold to a customer.',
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
    desc: 'Directly request an agricultural or financial report.',
    fields: [
      { name: 'reportType', label: 'Report Type *', type: 'select', options: ['Profit & Loss', 'Crop Profitability', 'Cash Flow', 'Stock Summary', 'Receivables'], required: true },
      { name: 'fromDate', label: 'From Date *', type: 'date', required: true },
      { name: 'toDate', label: 'To Date *', type: 'date', required: true },
      { name: 'format', label: 'Format', type: 'select', options: ['Live Report', 'CSV Download'] },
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
