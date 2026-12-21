// Clearly labeled DEMONSTRATION DATA for the AGRIMAN Admin Panel preview.
// None of these values represent live database records.
// Terminology rule:
// - Farm Owner = primary company account administrator (NOT Landowner or Farmer).

export const IS_DEMO_DATA = true

export const USER_ROLES = [
  'Farm Owner',
  'Farm Manager',
  'Accountant',
  'Field Supervisor',
  'Field Staff',
  'Viewer',
]

export const ROLE_DESCRIPTIONS = {
  'Farm Owner': 'Primary company administrator who manages the AGRIMAN company account, users, and operations.',
  'Farm Manager': 'Coordinates daily farm operations, crops, labour, machinery, and inventory.',
  Accountant: 'Manages income, expenses, payments, receipts, loans, and financial reports.',
  'Field Supervisor': 'Oversees field activities, attendance, and input consumption.',
  'Field Staff': 'Records assigned field tasks and daily work updates.',
  Viewer: 'Read-only access to dashboards and permitted reports.',
}

export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'masters', label: 'Masters (Farmers, Farms, Crops, Products, Suppliers)' },
  { key: 'agriculture', label: 'Agriculture (Seasons, Activities, Labour, Machinery)' },
  { key: 'finance', label: 'Finance (Income, Expenses, Payments, Receipts, Loans, Bank)' },
  { key: 'inventory', label: 'Inventory (Purchases & Stock)' },
  { key: 'sales', label: 'Sales (Customers, Sales, Receivables)' },
  { key: 'reports', label: 'Reports' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'settings', label: 'Settings (Users, Roles, Company, Activity History)' },
]

export const INITIAL_COMPANIES = [
  {
    id: 1,
    code: 'CMP-001',
    name: 'GreenValley Agro Pvt Ltd',
    type: 'Organization',
    ownerName: 'Ramesh Rao',
    email: 'contact@greenvalley.example',
    phone: '+91 90000 10001',
    address: 'Plot 14, Madhapur, Hyderabad, Telangana 500081',
    registrationDate: '2026-01-12',
    status: 'Active',
  },
  {
    id: 2,
    code: 'CMP-002',
    name: 'Sri Sai Farms',
    type: 'Individual',
    ownerName: 'Lakshmi Devi',
    email: 'office@srisaifarms.example',
    phone: '+91 90000 10002',
    address: 'Near Bus Stand, Warangal, Telangana 506002',
    registrationDate: '2026-02-04',
    status: 'Active',
  },
  {
    id: 3,
    code: 'CMP-003',
    name: 'KisanRoots Organics',
    type: 'Organization',
    ownerName: 'Suresh Nair',
    email: 'admin@kisanroots.example',
    phone: '+91 90000 10003',
    address: 'MG Road, Thrissur, Kerala 680001',
    registrationDate: '2026-03-19',
    status: 'Suspended',
  },
  {
    id: 4,
    code: 'CMP-004',
    name: 'Deccan Harvest Collective',
    type: 'Organization',
    ownerName: 'Anil Reddy',
    email: 'info@deccanharvest.example',
    phone: '+91 90000 10004',
    address: 'Banjara Hills, Hyderabad, Telangana 500034',
    registrationDate: '2026-05-02',
    status: 'Active',
  },
  {
    id: 5,
    code: 'CMP-005',
    name: 'Malabar Spice Estates',
    type: 'Organization',
    ownerName: 'Joseph Mathew',
    email: 'desk@malabarspice.example',
    phone: '+91 90000 10005',
    address: 'Kalpetta, Wayanad, Kerala 673121',
    registrationDate: '2026-06-21',
    status: 'Pending Approval',
  },
  {
    id: 6,
    code: 'CMP-006',
    name: 'Narmada Green Fields',
    type: 'Individual',
    ownerName: 'Meera Patel',
    email: 'meera@narmadagreen.example',
    phone: '+91 90000 10006',
    address: 'Narmada Road, Bharuch, Gujarat 392001',
    registrationDate: '2026-12-18',
    status: 'Pending Approval',
  },
]

export const INITIAL_USERS = [
  {
    id: 101,
    companyId: 1,
    companyName: 'GreenValley Agro Pvt Ltd',
    name: 'Ramesh Rao',
    email: 'ramesh@greenvalley.example',
    mobile: '+91 90000 10001',
    role: 'Farm Owner',
    isPrimaryOwner: true,
    status: 'Active',
    lastLogin: '2026-12-20 09:12',
  },
  {
    id: 102,
    companyId: 1,
    companyName: 'GreenValley Agro Pvt Ltd',
    name: 'Prakash Kumar',
    email: 'prakash@greenvalley.example',
    mobile: '+91 90000 10102',
    role: 'Farm Manager',
    isPrimaryOwner: false,
    status: 'Active',
    lastLogin: '2026-12-20 08:55',
  },
  {
    id: 103,
    companyId: 1,
    companyName: 'GreenValley Agro Pvt Ltd',
    name: 'Kavitha M',
    email: 'kavitha@greenvalley.example',
    mobile: '+91 90000 10103',
    role: 'Accountant',
    isPrimaryOwner: false,
    status: 'Active',
    lastLogin: '2026-12-20 08:45',
  },
  {
    id: 104,
    companyId: 2,
    companyName: 'Sri Sai Farms',
    name: 'Lakshmi Devi',
    email: 'lakshmi@srisaifarms.example',
    mobile: '+91 90000 10002',
    role: 'Farm Owner',
    isPrimaryOwner: true,
    status: 'Active',
    lastLogin: '2026-12-19 18:20',
  },
  {
    id: 105,
    companyId: 3,
    companyName: 'KisanRoots Organics',
    name: 'Suresh Nair',
    email: 'suresh@kisanroots.example',
    mobile: '+91 90000 10003',
    role: 'Farm Owner',
    isPrimaryOwner: true,
    status: 'Inactive',
    lastLogin: '2026-11-30 14:05',
  },
  {
    id: 106,
    companyId: 4,
    companyName: 'Deccan Harvest Collective',
    name: 'Anil Reddy',
    email: 'anil@deccanharvest.example',
    mobile: '+91 90000 10004',
    role: 'Farm Owner',
    isPrimaryOwner: true,
    status: 'Active',
    lastLogin: '2026-12-20 07:40',
  },
  {
    id: 107,
    companyId: 4,
    companyName: 'Deccan Harvest Collective',
    name: 'Vikram Singh',
    email: 'vikram@deccanharvest.example',
    mobile: '+91 90000 10407',
    role: 'Field Supervisor',
    isPrimaryOwner: false,
    status: 'Active',
    lastLogin: '2026-12-20 07:30',
  },
  {
    id: 108,
    companyId: 4,
    companyName: 'Deccan Harvest Collective',
    name: 'Ravi Teja',
    email: 'ravi@deccanharvest.example',
    mobile: '+91 90000 10408',
    role: 'Field Staff',
    isPrimaryOwner: false,
    status: 'Active',
    lastLogin: '2026-12-19 16:10',
  },
  {
    id: 109,
    companyId: 2,
    companyName: 'Sri Sai Farms',
    name: 'Divya Menon',
    email: 'divya@srisaifarms.example',
    mobile: '+91 90000 10209',
    role: 'Viewer',
    isPrimaryOwner: false,
    status: 'Active',
    lastLogin: '2026-12-18 11:05',
  },
]

const fullAccess = { view: true, create: true, edit: true, delete: true }
const viewEditCreate = { view: true, create: true, edit: true, delete: false }
const viewCreate = { view: true, create: true, edit: false, delete: false }
const viewOnly = { view: true, create: false, edit: false, delete: false }
const noAccess = { view: false, create: false, edit: false, delete: false }

export const INITIAL_ROLE_PERMISSIONS = {
  'Farm Owner': {
    dashboard: { ...fullAccess },
    masters: { ...fullAccess },
    agriculture: { ...fullAccess },
    finance: { ...fullAccess },
    inventory: { ...fullAccess },
    sales: { ...fullAccess },
    reports: { ...viewOnly },
    notifications: { ...viewEditCreate },
    settings: { ...fullAccess },
  },
  'Farm Manager': {
    dashboard: { ...viewOnly },
    masters: { ...viewEditCreate },
    agriculture: { ...fullAccess },
    finance: { ...viewCreate },
    inventory: { ...viewEditCreate },
    sales: { ...viewEditCreate },
    reports: { ...viewOnly },
    notifications: { ...viewOnly },
    settings: { ...noAccess },
  },
  Accountant: {
    dashboard: { ...viewOnly },
    masters: { ...viewOnly },
    agriculture: { ...viewOnly },
    finance: { ...fullAccess },
    inventory: { ...viewOnly },
    sales: { ...viewEditCreate },
    reports: { ...viewOnly },
    notifications: { ...viewOnly },
    settings: { ...noAccess },
  },
  'Field Supervisor': {
    dashboard: { ...viewOnly },
    masters: { ...viewOnly },
    agriculture: { ...viewEditCreate },
    finance: { ...noAccess },
    inventory: { ...viewCreate },
    sales: { ...noAccess },
    reports: { ...viewOnly },
    notifications: { ...viewOnly },
    settings: { ...noAccess },
  },
  'Field Staff': {
    dashboard: { ...viewOnly },
    masters: { ...noAccess },
    agriculture: { ...viewCreate },
    finance: { ...noAccess },
    inventory: { ...viewOnly },
    sales: { ...noAccess },
    reports: { ...noAccess },
    notifications: { ...viewOnly },
    settings: { ...noAccess },
  },
  Viewer: {
    dashboard: { ...viewOnly },
    masters: { ...viewOnly },
    agriculture: { ...viewOnly },
    finance: { ...viewOnly },
    inventory: { ...viewOnly },
    sales: { ...viewOnly },
    reports: { ...viewOnly },
    notifications: { ...viewOnly },
    settings: { ...noAccess },
  },
}

export const DEMO_PLATFORM_ACTIVITY = [
  { id: 1, text: 'Narmada Green Fields submitted a company registration request.', meta: '12 mins ago • Pending Approval' },
  { id: 2, text: 'Ramesh Rao signed in as Farm Owner for GreenValley Agro Pvt Ltd.', meta: '1 hour ago • Company CMP-001' },
  { id: 3, text: 'Vikram Singh (Field Supervisor) updated crop activity records.', meta: '3 hours ago • Company CMP-004' },
  { id: 4, text: 'KisanRoots Organics was suspended pending review.', meta: 'Yesterday • Company CMP-003' },
  { id: 5, text: 'Malabar Spice Estates registration is waiting for approval.', meta: '2 days ago • Pending Approval' },
]

export const DEMO_MODULES = [
  { key: 'dashboard', name: 'Dashboard', description: 'Summary cards, trends, and quick snapshots.', enabled: true, tenants: 6 },
  { key: 'masters', name: 'Masters', description: 'Farmers, farms, land ownership, crops, products, and suppliers.', enabled: true, tenants: 6 },
  { key: 'agriculture', name: 'Agriculture Operations', description: 'Crop seasons, activities, labour, and machinery usage.', enabled: true, tenants: 5 },
  { key: 'finance', name: 'Finance & Accounting', description: 'Income, expenses, payments, receipts, loans, and bank accounts.', enabled: true, tenants: 5 },
  { key: 'inventory', name: 'Inventory & Purchases', description: 'Purchases, stock in/out, transfers, adjustments, and low stock.', enabled: true, tenants: 4 },
  { key: 'sales', name: 'Sales & Receivables', description: 'Customers, sales records, collections, and market prices.', enabled: true, tenants: 4 },
  { key: 'reports', name: 'Reports', description: 'Financial, crop, and stock reports with export options.', enabled: true, tenants: 6 },
  { key: 'notifications', name: 'Notifications', description: 'Low stock, overdue payment, and operational alerts.', enabled: true, tenants: 6 },
  { key: 'docImport', name: 'Document Import', description: 'Import helper for PDF, Word, and scanned documents.', enabled: false, tenants: 1 },
]

export const DEMO_AGRI_CATALOGS = {
  crops: [
    { id: 1, code: 'CRP-01', name: 'Paddy (Rice)', season: 'Kharif / Rabi', unit: 'Quintal', status: 'Active' },
    { id: 2, code: 'CRP-02', name: 'Cotton', season: 'Kharif', unit: 'Quintal', status: 'Active' },
    { id: 3, code: 'CRP-03', name: 'Maize', season: 'Kharif / Rabi', unit: 'Quintal', status: 'Active' },
    { id: 4, code: 'CRP-04', name: 'Chilli', season: 'Rabi', unit: 'Kg', status: 'Active' },
  ],
  units: [
    { id: 1, code: 'KG', name: 'Kilogram', category: 'Weight', status: 'Active' },
    { id: 2, code: 'QTL', name: 'Quintal', category: 'Weight', status: 'Active' },
    { id: 3, code: 'LTR', name: 'Litre', category: 'Volume', status: 'Active' },
    { id: 4, code: 'BAG', name: 'Bag (50kg)', category: 'Count', status: 'Active' },
  ],
  soilTypes: [
    { id: 1, code: 'SOIL-01', name: 'Black Cotton Soil', region: 'Deccan Plateau', status: 'Active' },
    { id: 2, code: 'SOIL-02', name: 'Red Loamy Soil', region: 'Telangana / AP', status: 'Active' },
    { id: 3, code: 'SOIL-03', name: 'Alluvial Soil', region: 'Coastal Plains', status: 'Active' },
  ],
  irrigation: [
    { id: 1, code: 'IRR-01', name: 'Drip Irrigation', efficiency: 'High', status: 'Active' },
    { id: 2, code: 'IRR-02', name: 'Sprinkler', efficiency: 'Medium-High', status: 'Active' },
    { id: 3, code: 'IRR-03', name: 'Borewell / Canal', efficiency: 'Standard', status: 'Active' },
  ],
}

export const DEMO_INTEGRATIONS = [
  { key: 'sms', name: 'SMS OTP Service', provider: 'Twilio / MSG91 / AWS SNS', status: 'Not Configured', desc: 'Sends mobile-number OTP codes for Forgot Password.' },
  { key: 'smtp', name: 'Email Service', provider: 'Configured on Server', status: 'Backend Pending', desc: 'Sends email OTP codes and system notifications.' },
  { key: 'mandi', name: 'Market Price Feed', provider: 'Manual + Refresh', status: 'Sample Active', desc: 'Provides daily crop price references.' },
  { key: 'webhooks', name: 'External Alerts', provider: 'None', status: 'Not Configured', desc: 'Sends company updates to external tools.' },
]

export const DEMO_AUDIT_LOGS = [
  { id: 1, timestamp: '2026-12-20 11:42', actor: 'Admin (Sample)', tenant: 'GreenValley Agro Pvt Ltd', action: 'Updated', target: 'Module: Finance', ip: '203.0.113.14' },
  { id: 2, timestamp: '2026-12-20 10:15', actor: 'Admin (Sample)', tenant: 'KisanRoots Organics', action: 'Suspended', target: 'Company CMP-003', ip: '203.0.113.14' },
  { id: 3, timestamp: '2026-12-19 19:08', actor: 'System (Sample)', tenant: 'Sri Sai Farms', action: 'Created', target: 'Farm Owner: Lakshmi Devi', ip: '198.51.100.42' },
  { id: 4, timestamp: '2026-12-19 15:30', actor: 'Admin (Sample)', tenant: 'Global', action: 'Updated', target: 'Role: Field Supervisor', ip: '203.0.113.14' },
  { id: 5, timestamp: '2026-12-18 12:04', actor: 'System (Sample)', tenant: 'Global', action: 'Exported', target: 'Activity History CSV', ip: '192.0.2.88' },
]

export const DEMO_LOGIN_HISTORY = [
  { id: 1, timestamp: '2026-12-20 09:12', user: 'ramesh@greenvalley.example', tenant: 'GreenValley Agro Pvt Ltd', status: 'Success', ip: '198.51.100.12', note: 'Farm Owner sign-in (sample)' },
  { id: 2, timestamp: '2026-12-20 08:50', user: 'unknown@example.com', tenant: '—', status: 'Failed', ip: '203.0.113.77', note: 'Invalid password (sample)' },
  { id: 3, timestamp: '2026-12-19 18:20', user: '+91 90000 10002', tenant: 'Sri Sai Farms', status: 'Success', ip: '192.0.2.54', note: 'Mobile sign-in (sample)' },
  { id: 4, timestamp: '2026-12-19 14:11', user: 'suresh@kisanroots.example', tenant: 'KisanRoots Organics', status: 'Blocked', ip: '198.51.100.91', note: 'Company suspended (sample)' },
]
