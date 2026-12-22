// ============================================================================
// AGRIMAN Module 19 — Reports Service
// Handles authoritative API communication, pagination, metrics calculation,
// and realistic fallback data generation for development review.
// ============================================================================

import api from '../services/api.js';
import { getReportById } from './reportsCatalog.js';
import {
  formatDateDDMMYYYY,
  getTodayIST,
  isFullDateColumn,
  parseDateToISO
} from './reportDateUtils.js';

export const formatINR = (value) => {
  if (value === undefined || value === null || value === '' || Number.isNaN(Number(value))) {
    return '₹0';
  }
  const num = Math.round(Number(value));
  return `₹${num.toLocaleString('en-IN')}`;
};

export const formatNumber = (value) => {
  if (value === undefined || value === null || value === '' || Number.isNaN(Number(value))) {
    return '0';
  }
  return Number(value).toLocaleString('en-IN');
};

export { getTodayIST };
export const formatDate = formatDateDDMMYYYY;

function shiftISODate(isoYmd, deltaDays) {
  const [y, m, d] = String(isoYmd).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

// ── Fallback Dataset Generator for Development & Offline Verification ────────
export function generateSampleRows(reportId, filters = {}) {
  const today = getTodayIST();
  const yesterday = shiftISODate(today, -1);
  const dayBefore = shiftISODate(today, -2);
  const formattedSelectedDate = filters.date ? formatDate(filters.date) : formatDate(today);

  switch (reportId) {
    case 'daily-income': {
      return [
        // Today's records (2026-11-25) across diverse farms, crops, payment modes
        { id: 1, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-081', farmer: 'Ramanaiah Naidu', farm: 'Green Valley Farm', crop: 'Cotton', incomeType: 'Crop Harvest Sale', buyer: 'Balaji Cotton Ginning', amount: 84500, paymentMode: 'Bank Transfer', status: 'Received' },
        { id: 2, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-082', farmer: 'Siva Krishna', farm: 'Sunrise Acres', crop: 'Paddy', incomeType: 'Mandi Direct Sale', buyer: 'Kisan Mandi Depot', amount: 62000, paymentMode: 'Cash', status: 'Received' },
        { id: 3, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-083', farmer: 'Kavitha Devi', farm: 'Riverbank Farm', crop: 'Chilli', incomeType: 'Contract Procurement', buyer: 'Ramesh Agro Traders', amount: 48000, paymentMode: 'UPI', status: 'Received' },
        { id: 4, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-084', farmer: 'Venkatesh Rao', farm: 'Green Valley Farm', crop: 'Maize', incomeType: 'Bulk Grain Collection', buyer: 'Vijaya Feeds Cooperative', amount: 34200, paymentMode: 'Bank Transfer', status: 'Received' },
        { id: 5, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-085', farmer: 'Narayana Reddy', farm: 'North Ridge Orchard', crop: 'Paddy', incomeType: 'By-Product (Hay/Straw)', buyer: 'Local Cattle Feeders', amount: 9800, paymentMode: 'Cash', status: 'Received' },
        { id: 6, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-086', farmer: 'Anjaneyulu M', farm: 'Sunrise Acres', crop: 'Sugarcane', incomeType: 'Sugar Factory Advance', buyer: 'Deccan Sugars Mill', amount: 75000, paymentMode: 'Cheque', status: 'Pending' },
        { id: 7, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-087', farmer: 'Lakshmi Prasad', farm: 'Riverbank Farm', crop: 'Groundnut', incomeType: 'Oil Mill Procurement', buyer: 'Sri Balaji Oil Mills', amount: 52500, paymentMode: 'UPI', status: 'Received' },
        { id: 8, rawDate: today, date: formatDate(today), incomeNo: 'INC-2026-088', farmer: 'Ramesh Chandra', farm: 'Green Valley Farm', crop: 'Cotton', incomeType: 'Seed Cotton Mandi Lot', buyer: 'Kisan Mandi Depot', amount: 41000, paymentMode: 'Cash', status: 'Received' },

        // Yesterday's records
        { id: 9, rawDate: yesterday, date: formatDate(yesterday), incomeNo: 'INC-2026-077', farmer: 'Srinivas G', farm: 'Green Valley Farm', crop: 'Cotton', incomeType: 'Crop Harvest Sale', buyer: 'Balaji Cotton Ginning', amount: 92000, paymentMode: 'Bank Transfer', status: 'Received' },
        { id: 10, rawDate: yesterday, date: formatDate(yesterday), incomeNo: 'INC-2026-078', farmer: 'Madhav Rao', farm: 'Sunrise Acres', crop: 'Paddy', incomeType: 'Mandi Direct Sale', buyer: 'Kisan Mandi Depot', amount: 58000, paymentMode: 'Cash', status: 'Received' },
        { id: 11, rawDate: yesterday, date: formatDate(yesterday), incomeNo: 'INC-2026-079', farmer: 'Kavitha Devi', farm: 'Riverbank Farm', crop: 'Chilli', incomeType: 'Contract Procurement', buyer: 'Ramesh Agro Traders', amount: 46000, paymentMode: 'UPI', status: 'Received' },

        // Day before yesterday's records
        { id: 12, rawDate: dayBefore, date: formatDate(dayBefore), incomeNo: 'INC-2026-074', farmer: 'Ramanaiah Naidu', farm: 'Green Valley Farm', crop: 'Cotton', incomeType: 'Crop Harvest Sale', buyer: 'Balaji Cotton Ginning', amount: 76000, paymentMode: 'Bank Transfer', status: 'Received' }
      ];
    }

    case 'daily-expense': {
      return [
        { id: 1, date: formattedSelectedDate, voucherNo: 'EXP-2026-112', farm: 'Green Valley Farm', crop: 'Cotton', category: 'Fertilizers', payee: 'IFFCO Fertilizer Hub', amount: 18400, paymentMode: 'Bank Transfer', status: 'Paid' },
        { id: 2, date: formattedSelectedDate, voucherNo: 'EXP-2026-113', farm: 'Green Valley Farm', crop: 'Cotton', category: 'Labour Wages', payee: 'Field Gang - Sowing Team (12 workers)', amount: 9600, paymentMode: 'Cash', status: 'Paid' },
        { id: 3, date: formattedSelectedDate, voucherNo: 'EXP-2026-114', farm: 'Sunrise Acres', crop: 'Paddy', category: 'Machinery Fuel', payee: 'Bharat Petroleum Fuel Station', amount: 6500, paymentMode: 'UPI', status: 'Paid' },
        { id: 4, date: formattedSelectedDate, voucherNo: 'EXP-2026-115', farm: 'Riverbank Farm', crop: 'Chilli', category: 'Pesticides', payee: 'Rasi Agro Chemicals', amount: 12200, paymentMode: 'Bank Transfer', status: 'Paid' },
        { id: 5, date: formattedSelectedDate, voucherNo: 'EXP-2026-116', farm: 'Sunrise Acres', crop: 'General', category: 'Equipment Repair', payee: 'Sri Balaji Tractor Workshop', amount: 4800, paymentMode: 'Cash', status: 'Paid' }
      ];
    }

    case 'monthly-income': {
      return [
        { id: 1, period: 'Apr 2025', txnCount: 42, cropSales: 480000, farmOps: 45000, subsidies: 50000, rentalIncome: 25000, totalIncome: 600000 },
        { id: 2, period: 'May 2025', txnCount: 38, cropSales: 350000, farmOps: 40000, subsidies: 0, rentalIncome: 30000, totalIncome: 420000 },
        { id: 3, period: 'Jun 2025', txnCount: 51, cropSales: 610000, farmOps: 52000, subsidies: 75000, rentalIncome: 35000, totalIncome: 772000 },
        { id: 4, period: 'Jul 2025', txnCount: 46, cropSales: 540000, farmOps: 48000, subsidies: 0, rentalIncome: 40000, totalIncome: 628000 },
        { id: 5, period: 'Aug 2025', txnCount: 59, cropSales: 720000, farmOps: 61000, subsidies: 0, rentalIncome: 45000, totalIncome: 826000 },
        { id: 6, period: 'Sep 2025', txnCount: 64, cropSales: 890000, farmOps: 70000, subsidies: 100000, rentalIncome: 42000, totalIncome: 1102000 },
        { id: 7, period: 'Oct 2025', txnCount: 72, cropSales: 1150000, farmOps: 85000, subsidies: 0, rentalIncome: 50000, totalIncome: 1285000 },
        { id: 8, period: 'Nov 2025', txnCount: 68, cropSales: 980000, farmOps: 76000, subsidies: 0, rentalIncome: 48000, totalIncome: 1104000 },
        { id: 9, period: 'Dec 2025', txnCount: 55, cropSales: 740000, farmOps: 64000, subsidies: 50000, rentalIncome: 38000, totalIncome: 892000 },
        { id: 10, period: 'Jan 2026', txnCount: 48, cropSales: 620000, farmOps: 55000, subsidies: 0, rentalIncome: 32000, totalIncome: 707000 },
        { id: 11, period: 'Feb 2026', txnCount: 52, cropSales: 680000, farmOps: 59000, subsidies: 0, rentalIncome: 36000, totalIncome: 775000 },
        { id: 12, period: 'Mar 2026', txnCount: 60, cropSales: 820000, farmOps: 68000, subsidies: 120000, rentalIncome: 44000, totalIncome: 1052000 }
      ];
    }

    case 'monthly-expense': {
      return [
        { id: 1, period: 'Apr 2025', voucherCount: 54, inputsCost: 180000, labourCost: 110000, machineryCost: 45000, overheadCost: 25000, totalExpense: 360000 },
        { id: 2, period: 'May 2025', voucherCount: 46, inputsCost: 140000, labourCost: 95000, machineryCost: 38000, overheadCost: 22000, totalExpense: 295000 },
        { id: 3, period: 'Jun 2025', voucherCount: 68, inputsCost: 260000, labourCost: 145000, machineryCost: 65000, overheadCost: 30000, totalExpense: 500000 },
        { id: 4, period: 'Jul 2025', voucherCount: 62, inputsCost: 210000, labourCost: 130000, machineryCost: 55000, overheadCost: 28000, totalExpense: 423000 },
        { id: 5, period: 'Aug 2025', voucherCount: 74, inputsCost: 290000, labourCost: 165000, machineryCost: 72000, overheadCost: 32000, totalExpense: 559000 },
        { id: 6, period: 'Sep 2025', voucherCount: 70, inputsCost: 250000, labourCost: 155000, machineryCost: 68000, overheadCost: 31000, totalExpense: 504000 },
        { id: 7, period: 'Oct 2025', voucherCount: 82, inputsCost: 320000, labourCost: 190000, machineryCost: 85000, overheadCost: 35000, totalExpense: 630000 },
        { id: 8, period: 'Nov 2025', voucherCount: 78, inputsCost: 280000, labourCost: 175000, machineryCost: 78000, overheadCost: 34000, totalExpense: 567000 },
        { id: 9, period: 'Dec 2025', voucherCount: 58, inputsCost: 190000, labourCost: 120000, machineryCost: 50000, overheadCost: 26000, totalExpense: 386000 },
        { id: 10, period: 'Jan 2026', voucherCount: 50, inputsCost: 160000, labourCost: 105000, machineryCost: 42000, overheadCost: 24000, totalExpense: 331000 },
        { id: 11, period: 'Feb 2026', voucherCount: 56, inputsCost: 175000, labourCost: 115000, machineryCost: 46000, overheadCost: 25000, totalExpense: 361000 },
        { id: 12, period: 'Mar 2026', voucherCount: 65, inputsCost: 220000, labourCost: 140000, machineryCost: 60000, overheadCost: 30000, totalExpense: 450000 }
      ];
    }

    case 'annual-income': {
      return [
        { id: 1, fy: '2025-2026', q1: 1792000, q2: 2556000, q3: 3281000, q4: 2534000, totalRevenue: 10163000, growth: '+18.4%' },
        { id: 2, fy: '2024-2025', q1: 1520000, q2: 2180000, q3: 2790000, q4: 2090000, totalRevenue: 8580000, growth: '+14.2%' },
        { id: 3, fy: '2023-2024', q1: 1350000, q2: 1910000, q3: 2420000, q4: 1830000, totalRevenue: 7510000, growth: 'Baseline' }
      ];
    }

    case 'annual-expense': {
      return [
        { id: 1, fy: '2025-2026', q1: 1155000, q2: 1486000, q3: 1583000, q4: 1142000, totalExpense: 5366000, variance: '-4.2% Under' },
        { id: 2, fy: '2024-2025', q1: 1020000, q2: 1310000, q3: 1420000, q4: 1010000, totalExpense: 4760000, variance: '+1.5% Over' },
        { id: 3, fy: '2023-2024', q1: 890000, q2: 1180000, q3: 1250000, q4: 920000, totalExpense: 4240000, variance: 'Baseline' }
      ];
    }

    case 'pnl': {
      return [
        { id: 1, accountHead: 'Crop Harvest Sales (Paddy, Cotton, Chilli)', category: 'Direct Revenue', revenue: 8580000, expense: 0, net: 8580000, margin: '84.4%' },
        { id: 2, accountHead: 'Dairy & Livestock Operations', category: 'Farm Operations', revenue: 840000, expense: 0, net: 840000, margin: '8.3%' },
        { id: 3, accountHead: 'Government Agriculture Subsidies (PM-KISAN/Rythu)', category: 'Other Income', revenue: 395000, expense: 0, net: 395000, margin: '3.9%' },
        { id: 4, accountHead: 'Machinery Rental Service to Neighbour Farmers', category: 'Other Income', revenue: 348000, expense: 0, net: 348000, margin: '3.4%' },
        { id: 5, accountHead: 'Seeds, Seedlings & Nursery Material', category: 'Direct Operating Cost', revenue: 0, expense: 780000, net: -780000, margin: '-14.5%' },
        { id: 6, accountHead: 'Fertilizers & Bio-Nutrients (Urea, DAP, NPK)', category: 'Direct Operating Cost', revenue: 0, expense: 1240000, net: -1240000, margin: '-23.1%' },
        { id: 7, accountHead: 'Pesticides, Fungicides & Plant Protection', category: 'Direct Operating Cost', revenue: 0, expense: 650000, net: -650000, margin: '-12.1%' },
        { id: 8, accountHead: 'Field Labour Wages & Muster Payroll', category: 'Labour Wages', revenue: 0, expense: 1580000, net: -1580000, margin: '-29.4%' },
        { id: 9, accountHead: 'Tractor Diesel, Harvester Hire & Maintenance', category: 'Machinery Costs', revenue: 0, expense: 746000, net: -746000, margin: '-13.9%' },
        { id: 10, accountHead: 'Electricity, Borewell Power & General Repairs', category: 'Overhead & Admin', revenue: 0, expense: 370000, net: -370000, margin: '-6.9%' }
      ];
    }

    case 'cash-flow': {
      return [
        { id: 1, date: '18 Nov 2026', refNo: 'REC-2026-401', description: 'Cotton harvest final settlement payment', counterparty: 'Balaji Cotton Ginning', inflow: 125000, outflow: 0, balance: 485000 },
        { id: 2, date: '17 Nov 2026', refNo: 'PAY-2026-382', description: 'Weekly muster wages for weeding crew', counterparty: 'Field Labour Crew (18 workers)', inflow: 0, outflow: 24500, balance: 360000 },
        { id: 3, date: '15 Nov 2026', refNo: 'REC-2026-400', description: 'Tractor rental hire receipt from Farmer Ravi', counterparty: 'Ravi Kumar (Rentee)', inflow: 18000, outflow: 0, balance: 384500 },
        { id: 4, date: '14 Nov 2026', refNo: 'PAY-2026-381', description: '50 bags NPK 19:19:19 fertilizer purchase', counterparty: 'IFFCO Primary Society', inflow: 0, outflow: 42500, balance: 366500 },
        { id: 5, date: '11 Nov 2026', refNo: 'REC-2026-399', description: 'Chilli spice market procurement check', counterparty: 'Ramesh Agro Traders', inflow: 88000, outflow: 0, balance: 409000 },
        { id: 6, date: '08 Nov 2026', refNo: 'PAY-2026-380', description: 'Diesel refill 200L for John Deere Tractor', counterparty: 'Bharat Petroleum Outlet', inflow: 0, outflow: 19400, balance: 321000 }
      ];
    }

    case 'receivables': {
      return [
        { id: 1, invoiceNo: 'INV-2026-092', date: '02 Nov 2026', buyer: 'Ramesh Agro Traders', dueDate: '17 Nov 2026', totalAmount: 185000, receivedAmount: 100000, outstanding: 85000, agingDays: '8 Days', status: 'Overdue' },
        { id: 2, invoiceNo: 'INV-2026-098', date: '10 Nov 2026', buyer: 'Balaji Cotton Ginning', dueDate: '25 Nov 2026', totalAmount: 240000, receivedAmount: 0, outstanding: 240000, agingDays: 'Due in 2d', status: 'Pending' },
        { id: 3, invoiceNo: 'INV-2026-104', date: '15 Nov 2026', buyer: 'Kisan Mandi Depot', dueDate: '30 Nov 2026', totalAmount: 96000, receivedAmount: 50000, outstanding: 46000, agingDays: 'Due in 7d', status: 'Partially Paid' },
        { id: 4, invoiceNo: 'INV-2026-071', date: '12 Oct 2026', buyer: 'Supreme Grains Corp', dueDate: '27 Oct 2026', totalAmount: 320000, receivedAmount: 200000, outstanding: 120000, agingDays: '29 Days', status: 'Overdue' },
        { id: 5, invoiceNo: 'INV-2026-055', date: '18 Sep 2026', buyer: 'Andhra Agro Exports', dueDate: '03 Oct 2026', totalAmount: 150000, receivedAmount: 0, outstanding: 150000, agingDays: '53 Days', status: 'Critical' }
      ];
    }

    case 'payables': {
      return [
        { id: 1, billNo: 'SUP-2026-140', date: '05 Nov 2026', supplier: 'IFFCO Fertilizer Outlet', category: 'Fertilizers', dueDate: '20 Nov 2026', totalAmount: 78000, paidAmount: 40000, outstanding: 38000, agingDays: '5 Days', status: 'Overdue' },
        { id: 2, billNo: 'SUP-2026-148', date: '12 Nov 2026', supplier: 'Mahyco Seed Depot', category: 'Hybrid Seeds', dueDate: '27 Nov 2026', totalAmount: 45000, paidAmount: 0, outstanding: 45000, agingDays: 'Due in 4d', status: 'Pending' },
        { id: 3, billNo: 'SUP-2026-152', date: '16 Nov 2026', supplier: 'Rasi Agro Chemicals', category: 'Pesticides', dueDate: '01 Dec 2026', totalAmount: 62000, paidAmount: 20000, outstanding: 42000, agingDays: 'Due in 8d', status: 'Partially Paid' },
        { id: 4, billNo: 'SUP-2026-121', date: '15 Oct 2026', supplier: 'Jai Kisan Tractor Spares', category: 'Machinery Spares', dueDate: '30 Oct 2026', totalAmount: 28500, paidAmount: 0, outstanding: 28500, agingDays: '26 Days', status: 'Overdue' }
      ];
    }

    case 'crop-wise-income': {
      return [
        { id: 1, crop: 'Cotton (BT Hybrid)', season: 'Kharif', harvestArea: '45.0 Acres', quantitySold: '480 Quintals', avgRate: '₹7,400/Qtl', grossIncome: 3552000, netIncome: 3410000 },
        { id: 2, crop: 'Paddy (BPT 5204)', season: 'Kharif', harvestArea: '60.0 Acres', quantitySold: '1,320 Quintals', avgRate: '₹2,250/Qtl', grossIncome: 2970000, netIncome: 2850000 },
        { id: 3, crop: 'Chilli (Teja Variety)', season: 'Rabi', harvestArea: '22.5 Acres', quantitySold: '340 Quintals', avgRate: '₹14,200/Qtl', grossIncome: 4828000, netIncome: 4650000 },
        { id: 4, crop: 'Sugarcane (Co 86032)', season: 'Annual', harvestArea: '30.0 Acres', quantitySold: '1,800 Tonnes', avgRate: '₹3,100/Ton', grossIncome: 5580000, netIncome: 5350000 },
        { id: 5, crop: 'Maize (Kaveri 50)', season: 'Rabi', harvestArea: '25.0 Acres', quantitySold: '550 Quintals', avgRate: '₹1,950/Qtl', grossIncome: 1072500, netIncome: 1025000 }
      ];
    }

    case 'crop-wise-expense': {
      return [
        { id: 1, crop: 'Cotton (BT Hybrid)', season: 'Kharif', seedCost: 240000, chemCost: 480000, labourCost: 650000, machineryCost: 320000, totalCost: 1690000 },
        { id: 2, crop: 'Paddy (BPT 5204)', season: 'Kharif', seedCost: 180000, chemCost: 420000, labourCost: 720000, machineryCost: 380000, totalCost: 1700000 },
        { id: 3, crop: 'Chilli (Teja Variety)', season: 'Rabi', seedCost: 310000, chemCost: 620000, labourCost: 890000, machineryCost: 240000, totalCost: 2060000 },
        { id: 4, crop: 'Sugarcane (Co 86032)', season: 'Annual', seedCost: 220000, chemCost: 510000, labourCost: 980000, machineryCost: 540000, totalCost: 2250000 },
        { id: 5, crop: 'Maize (Kaveri 50)', season: 'Rabi', seedCost: 110000, chemCost: 190000, labourCost: 240000, machineryCost: 160000, totalCost: 700000 }
      ];
    }

    case 'crop-wise-profit': {
      return [
        { id: 1, crop: 'Chilli (Teja Variety)', acreage: '22.5', revenue: 4828000, expenses: 2060000, netProfit: 2768000, margin: '57.3%', roi: '134.4%' },
        { id: 2, crop: 'Sugarcane (Co 86032)', acreage: '30.0', revenue: 5580000, expenses: 2250000, netProfit: 3330000, margin: '59.7%', roi: '148.0%' },
        { id: 3, crop: 'Cotton (BT Hybrid)', acreage: '45.0', revenue: 3552000, expenses: 1690000, netProfit: 1862000, margin: '52.4%', roi: '110.2%' },
        { id: 4, crop: 'Paddy (BPT 5204)', acreage: '60.0', revenue: 2970000, expenses: 1700000, netProfit: 1270000, margin: '42.8%', roi: '74.7%' },
        { id: 5, crop: 'Maize (Kaveri 50)', acreage: '25.0', revenue: 1072500, expenses: 700000, netProfit: 372500, margin: '34.7%', roi: '53.2%' }
      ];
    }

    case 'farm-wise-profit': {
      return [
        { id: 1, farm: 'Green Valley Farm', location: 'Guntur Rural', acreage: '85 Acres', revenue: 6420000, expenses: 3150000, netProfit: 3270000, margin: '50.9%' },
        { id: 2, farm: 'Sunrise Acres', location: 'Tenali Mandal', acreage: '55 Acres', revenue: 4180000, expenses: 2120000, netProfit: 2060000, margin: '49.3%' },
        { id: 3, farm: 'Riverbank Farm', location: 'Amaravathi Basin', acreage: '42 Acres', revenue: 3840000, expenses: 1980000, netProfit: 1860000, margin: '48.4%' },
        { id: 4, farm: 'North Ridge Orchard', location: 'Mangalagiri Foot Hills', acreage: '35 Acres', revenue: 2850000, expenses: 1420000, netProfit: 1430000, margin: '50.2%' }
      ];
    }

    case 'season-wise-profit': {
      return [
        { id: 1, season: 'Kharif', year: '2025', cropsPlanted: 'Cotton, Paddy, Red Gram', acreage: '105 Acres', revenue: 6522000, expenses: 3390000, netProfit: 3132000, margin: '48.0%' },
        { id: 2, season: 'Rabi', year: '2025-26', cropsPlanted: 'Chilli, Maize, Groundnut', acreage: '75 Acres', revenue: 5900500, expenses: 2760000, netProfit: 3140500, margin: '53.2%' },
        { id: 3, season: 'Zaid', year: '2025', cropsPlanted: 'Sesame, Watermelon, Fodder', acreage: '32 Acres', revenue: 1450000, expenses: 680000, netProfit: 770000, margin: '53.1%' },
        { id: 4, season: 'Annual', year: '2025-26', cropsPlanted: 'Sugarcane, Banana, Papaya', acreage: '45 Acres', revenue: 6240000, expenses: 2650000, netProfit: 3590000, margin: '57.5%' }
      ];
    }

    case 'acre-wise-cost': {
      return [
        { id: 1, farm: 'Green Valley Farm', crop: 'Cotton (BT Hybrid)', season: 'Kharif', area: '45.0', totalCost: 1690000, costPerAcre: 37556, status: 'Optimal' },
        { id: 2, farm: 'Sunrise Acres', crop: 'Paddy (BPT 5204)', season: 'Kharif', area: '60.0', totalCost: 1700000, costPerAcre: 28333, status: 'Low Cost' },
        { id: 3, farm: 'Riverbank Farm', crop: 'Chilli (Teja)', season: 'Rabi', area: '22.5', totalCost: 2060000, costPerAcre: 91556, status: 'Intensive' },
        { id: 4, farm: 'North Ridge Orchard', crop: 'Sugarcane', season: 'Annual', area: '30.0', totalCost: 2250000, costPerAcre: 75000, status: 'Optimal' },
        { id: 5, farm: 'Sunrise Acres', crop: 'Maize', season: 'Rabi', area: '25.0', totalCost: 700000, costPerAcre: 28000, status: 'Low Cost' }
      ];
    }

    case 'acre-wise-revenue': {
      return [
        { id: 1, farm: 'Riverbank Farm', crop: 'Chilli (Teja)', season: 'Rabi', area: '22.5', totalRevenue: 4828000, revPerAcre: 214578, profitPerAcre: 123022 },
        { id: 2, farm: 'North Ridge Orchard', crop: 'Sugarcane', season: 'Annual', area: '30.0', totalRevenue: 5580000, revPerAcre: 186000, profitPerAcre: 111000 },
        { id: 3, farm: 'Green Valley Farm', crop: 'Cotton (BT Hybrid)', season: 'Kharif', area: '45.0', totalRevenue: 3552000, revPerAcre: 78933, profitPerAcre: 41378 },
        { id: 4, farm: 'Sunrise Acres', crop: 'Paddy (BPT 5204)', season: 'Kharif', area: '60.0', totalRevenue: 2970000, revPerAcre: 49500, profitPerAcre: 21167 },
        { id: 5, farm: 'Sunrise Acres', crop: 'Maize', season: 'Rabi', area: '25.0', totalRevenue: 1072500, revPerAcre: 42900, profitPerAcre: 14900 }
      ];
    }

    case 'yield-report': {
      return [
        { id: 1, crop: 'Paddy (BPT 5204)', farm: 'Sunrise Acres - Block A', season: 'Kharif', area: '30.0', totalYield: '680 Qtl', yieldPerAcre: '22.7 Qtl/Acre', grade: 'Grade A Superfine', status: 'High Yield' },
        { id: 2, crop: 'Paddy (BPT 5204)', farm: 'Sunrise Acres - Block B', season: 'Kharif', area: '30.0', totalYield: '640 Qtl', yieldPerAcre: '21.3 Qtl/Acre', grade: 'Grade A', status: 'Optimal' },
        { id: 3, crop: 'Cotton (BT Hybrid)', farm: 'Green Valley Farm', season: 'Kharif', area: '45.0', totalYield: '480 Qtl', yieldPerAcre: '10.7 Qtl/Acre', grade: 'Long Staple 32mm', status: 'Optimal' },
        { id: 4, crop: 'Chilli (Teja)', farm: 'Riverbank Farm', season: 'Rabi', area: '22.5', totalYield: '340 Qtl', yieldPerAcre: '15.1 Qtl/Acre', grade: 'Deep Red Export', status: 'High Yield' },
        { id: 5, crop: 'Sugarcane (Co 86032)', farm: 'North Ridge Orchard', season: 'Annual', area: '30.0', totalYield: '1,800 Tons', yieldPerAcre: '60.0 Tons/Acre', grade: 'High Recovery 11.2%', status: 'Optimal' }
      ];
    }

    case 'labour-cost-report': {
      return [
        { id: 1, date: '16 Nov 2026', farm: 'Green Valley Farm', crop: 'Cotton', activity: 'Second Picking (Harvesting)', menCount: 6, womenCount: 24, totalHours: 240, avgRate: 420, totalCost: 12600 },
        { id: 2, date: '15 Nov 2026', farm: 'Sunrise Acres', crop: 'Paddy', activity: 'Bunding & Canal Cleaning', menCount: 14, womenCount: 4, totalHours: 144, avgRate: 500, totalCost: 9000 },
        { id: 3, date: '14 Nov 2026', farm: 'Riverbank Farm', crop: 'Chilli', activity: 'Manual Weeding & Drip Check', menCount: 4, womenCount: 18, totalHours: 176, avgRate: 410, totalCost: 9020 },
        { id: 4, date: '12 Nov 2026', farm: 'Green Valley Farm', crop: 'Cotton', activity: 'NPK Top Dressing Application', menCount: 10, womenCount: 2, totalHours: 96, avgRate: 520, totalCost: 6240 },
        { id: 5, date: '10 Nov 2026', farm: 'North Ridge Orchard', crop: 'Sugarcane', activity: 'Trash Mulching & Earthing Up', menCount: 16, womenCount: 8, totalHours: 192, avgRate: 480, totalCost: 11520 }
      ];
    }

    case 'input-cost-report': {
      return [
        { id: 1, date: '17 Nov 2026', itemName: 'Urea 46% Nitrogen', category: 'Fertilizer', farm: 'Green Valley Farm', crop: 'Cotton', qty: '40 Bags (50kg)', unitRate: 268, totalCost: 10720 },
        { id: 2, date: '16 Nov 2026', itemName: 'DAP Di-Ammonium Phosphate', category: 'Fertilizer', farm: 'Sunrise Acres', crop: 'Paddy', qty: '30 Bags (50kg)', unitRate: 1350, totalCost: 40500 },
        { id: 3, date: '14 Nov 2026', itemName: 'Coragen Chlorantraniliprole', category: 'Pesticide', farm: 'Riverbank Farm', crop: 'Chilli', qty: '6 Litres', unitRate: 2850, totalCost: 17100 },
        { id: 4, date: '11 Nov 2026', itemName: 'Neem Oil Bio-Formulation', category: 'Bio-Nutrient', farm: 'Green Valley Farm', crop: 'Cotton', qty: '20 Litres', unitRate: 420, totalCost: 8400 },
        { id: 5, date: '08 Nov 2026', itemName: 'BPT 5204 Foundation Seed', category: 'Seed', farm: 'Sunrise Acres', crop: 'Paddy', qty: '12 Bags (25kg)', unitRate: 1150, totalCost: 13800 }
      ];
    }

    case 'machinery-cost-report': {
      return [
        { id: 1, machineCode: 'MCH-001', machineName: 'John Deere 5310 4WD', type: 'Tractor', hoursRun: '184 Hrs', fuelConsumed: '680 L', fuelCost: 65960, maintenance: 12400, totalCost: 78360 },
        { id: 2, machineCode: 'MCH-002', machineName: 'Mahindra 575 DI PowerPlus', type: 'Tractor', hoursRun: '142 Hrs', fuelConsumed: '495 L', fuelCost: 48015, maintenance: 8600, totalCost: 56615 },
        { id: 3, machineCode: 'MCH-003', machineName: 'Kubota Harvester DC-68G', type: 'Harvester', hoursRun: '64 Hrs', fuelConsumed: '380 L', fuelCost: 36860, maintenance: 21500, totalCost: 58360 },
        { id: 4, machineCode: 'MCH-004', machineName: 'Shaktiman Rotavator 7ft', type: 'Rotavator', hoursRun: '96 Hrs', fuelConsumed: 'PTO Driven', fuelCost: 0, maintenance: 6200, totalCost: 6200 },
        { id: 5, machineCode: 'MCH-005', machineName: 'Aspee HTP Tractor Sprayer', type: 'Sprayer', hoursRun: '88 Hrs', fuelConsumed: 'PTO Driven', fuelCost: 0, maintenance: 4100, totalCost: 4100 }
      ];
    }

    case 'stock-report': {
      return [
        { id: 1, itemCode: 'FERT-001', itemName: 'NPK 19:19:19 Fertilizer', category: 'Fertilizer', unit: 'Bags (50kg)', availableQty: 84, reorderLevel: 25, unitPrice: 1450, valuation: 121800, status: 'In Stock' },
        { id: 2, itemCode: 'FERT-002', itemName: 'Urea 46% Nitrogen', category: 'Fertilizer', unit: 'Bags (45kg)', availableQty: 110, reorderLevel: 40, unitPrice: 268, valuation: 29480, status: 'In Stock' },
        { id: 3, itemCode: 'FERT-003', itemName: 'DAP Di-Ammonium Phosphate', category: 'Fertilizer', unit: 'Bags (50kg)', availableQty: 18, reorderLevel: 30, unitPrice: 1350, valuation: 24300, status: 'Low Stock' },
        { id: 4, itemCode: 'PEST-001', itemName: 'Coragen 18.5% SC', category: 'Pesticide', unit: 'Litres', availableQty: 14, reorderLevel: 10, unitPrice: 2850, valuation: 39900, status: 'In Stock' },
        { id: 5, itemCode: 'PEST-002', itemName: 'Confidor 200 SL', category: 'Pesticide', unit: 'Litres', availableQty: 4, reorderLevel: 15, unitPrice: 1650, valuation: 6600, status: 'Critical' },
        { id: 6, itemCode: 'SEED-001', itemName: 'RCH 659 BT Cotton Seeds', category: 'Seed', unit: 'Packets', availableQty: 42, reorderLevel: 20, unitPrice: 853, valuation: 35826, status: 'In Stock' },
        { id: 7, itemCode: 'FUEL-001', itemName: 'High Speed Diesel (HSD)', category: 'Fuel', unit: 'Litres', availableQty: 450, reorderLevel: 200, unitPrice: 97, valuation: 43650, status: 'In Stock' }
      ];
    }

    case 'stock-ledger': {
      return [
        { id: 1, date: '18 Nov 2026', product: 'NPK 19:19:19 Fertilizer', movementType: 'Stock Out', refNo: 'ISSUE-2026-141', openingQty: '104 Bags', qtyIn: '—', qtyOut: '20 Bags', closingQty: '84 Bags', remarks: 'Issued for Green Valley Farm (Cotton)' },
        { id: 2, date: '15 Nov 2026', product: 'NPK 19:19:19 Fertilizer', movementType: 'Stock In', refNo: 'PUR-2026-088', openingQty: '54 Bags', qtyIn: '50 Bags', qtyOut: '—', closingQty: '104 Bags', remarks: 'Received from IFFCO Society' },
        { id: 3, date: '11 Nov 2026', product: 'DAP Di-Ammonium Phosphate', movementType: 'Stock Out', refNo: 'ISSUE-2026-138', openingQty: '48 Bags', qtyIn: '—', qtyOut: '30 Bags', closingQty: '18 Bags', remarks: 'Issued for Sunrise Acres (Paddy)' },
        { id: 4, date: '08 Nov 2026', product: 'High Speed Diesel (HSD)', movementType: 'Stock In', refNo: 'PUR-2026-085', openingQty: '250 Ltrs', qtyIn: '200 Ltrs', qtyOut: '—', closingQty: '450 Ltrs', remarks: 'Main Tank Refill BPCL' },
        { id: 5, date: '05 Nov 2026', product: 'Coragen 18.5% SC', movementType: 'Stock Out', refNo: 'ISSUE-2026-135', openingQty: '20 Litres', qtyIn: '—', qtyOut: '6 Litres', closingQty: '14 Litres', remarks: 'Pest spray for Riverbank Chilli' }
      ];
    }

    case 'purchase-report': {
      return [
        { id: 1, date: '15 Nov 2026', poNo: 'PO-2026-088', supplier: 'IFFCO Fertilizer Outlet', item: 'NPK 19:19:19 Fertilizer', qty: '50 Bags', unitRate: 1450, totalAmount: 72500, paymentStatus: 'Paid' },
        { id: 2, date: '12 Nov 2026', poNo: 'PO-2026-086', supplier: 'Mahyco Seed Depot', item: 'RCH 659 BT Cotton Seeds', qty: '40 Packets', unitRate: 853, totalAmount: 34120, paymentStatus: 'Paid' },
        { id: 3, date: '08 Nov 2026', poNo: 'PO-2026-085', supplier: 'Bharat Petroleum Outlet', item: 'High Speed Diesel (HSD)', qty: '200 Litres', unitRate: 97, totalAmount: 19400, paymentStatus: 'Paid' },
        { id: 4, date: '04 Nov 2026', poNo: 'PO-2026-082', supplier: 'Rasi Agro Chemicals', item: 'Coragen 18.5% SC', qty: '10 Litres', unitRate: 2850, totalAmount: 28500, paymentStatus: 'Pending' },
        { id: 5, date: '28 Oct 2026', poNo: 'PO-2026-079', supplier: 'Jai Kisan Tractor Spares', item: 'Rotavator Blades Set & Oil', qty: '2 Sets', unitRate: 6400, totalAmount: 12800, paymentStatus: 'Paid' }
      ];
    }

    case 'consumption-report': {
      return [
        { id: 1, date: '18 Nov 2026', issueNo: 'ISSUE-2026-141', farm: 'Green Valley Farm', crop: 'Cotton', item: 'NPK 19:19:19 Fertilizer', qty: '20 Bags', costRate: 1450, totalValue: 29000 },
        { id: 2, date: '14 Nov 2026', issueNo: 'ISSUE-2026-139', farm: 'Riverbank Farm', crop: 'Chilli', item: 'Coragen Chlorantraniliprole', qty: '6 Litres', costRate: 2850, totalValue: 17100 },
        { id: 3, date: '11 Nov 2026', issueNo: 'ISSUE-2026-138', farm: 'Sunrise Acres', crop: 'Paddy', item: 'DAP Di-Ammonium Phosphate', qty: '30 Bags', costRate: 1350, totalValue: 40500 },
        { id: 4, date: '07 Nov 2026', issueNo: 'ISSUE-2026-136', farm: 'North Ridge Orchard', crop: 'Sugarcane', item: 'Urea 46% Nitrogen', qty: '25 Bags', costRate: 268, totalValue: 6700 },
        { id: 5, date: '03 Nov 2026', issueNo: 'ISSUE-2026-132', farm: 'Green Valley Farm', crop: 'Cotton', item: 'Neem Oil 1500 PPM', qty: '10 Litres', costRate: 420, totalValue: 4200 }
      ];
    }

    case 'low-stock': {
      return [
        { id: 1, itemCode: 'PEST-002', itemName: 'Confidor 200 SL (Imidacloprid)', category: 'Pesticide', availableQty: '4 Litres', reorderLevel: '15 Litres', deficit: '11 Litres', leadTime: '3 Days', status: 'Critical' },
        { id: 2, itemCode: 'FERT-003', itemName: 'DAP Di-Ammonium Phosphate', category: 'Fertilizer', availableQty: '18 Bags', reorderLevel: '30 Bags', deficit: '12 Bags', leadTime: '5 Days', status: 'Warning' },
        { id: 3, itemCode: 'MCH-SP-04', itemName: 'Fuel Filter Element (John Deere)', category: 'Spares', availableQty: '1 Set', reorderLevel: '4 Sets', deficit: '3 Sets', leadTime: '7 Days', status: 'Critical' },
        { id: 4, itemCode: 'SEED-004', itemName: 'Kaveri 50 Hybrid Maize Seed', category: 'Seed', availableQty: '6 Bags', reorderLevel: '15 Bags', deficit: '9 Bags', leadTime: '4 Days', status: 'Warning' },
        { id: 5, itemCode: 'DRIP-008', itemName: 'Lateral Drip Connector Plugs', category: 'Irrigation', availableQty: '12 Pcs', reorderLevel: '50 Pcs', deficit: '38 Pcs', leadTime: '2 Days', status: 'Depleted' }
      ];
    }

    default:
      return [];
  }
}

const isAllOption = (val) => !val || /^all\b/i.test(String(val).trim());

const classifyPaymentMode = (rawMode) => {
  const m = String(rawMode || '').trim().toLowerCase();
  if (!m || m === '—' || m === 'pending' || m === 'partially paid' || m === 'paid' || m === 'unpaid' || m === 'cancelled') {
    return 'other';
  }
  if (m === 'cash' || m.includes('cash in hand')) {
    return 'cash';
  }
  if (
    m.includes('bank') ||
    m.includes('upi') ||
    m.includes('neft') ||
    m.includes('rtgs') ||
    m.includes('imps') ||
    m.includes('online') ||
    m.includes('cheque') ||
    m.includes('check') ||
    m.includes('card') ||
    m.includes('transfer')
  ) {
    return 'bank';
  }
  return 'other';
};

const parseMonthNumber = (val) => {
  if (isAllOption(val)) return undefined;
  const num = parseInt(String(val).trim(), 10);
  return num >= 1 && num <= 12 ? num : undefined;
};

const applyYearOrFyParams = (params, val, useDateBoundsOnly = false) => {
  if (isAllOption(val)) return;
  const s = String(val).trim();
  const fyMatch = s.match(/^(\d{4})-(\d{4})$/);
  if (fyMatch) {
    params.fromDate = `${fyMatch[1]}-04-01T00:00:00`;
    params.toDate = `${fyMatch[2]}-03-31T23:59:59`;
    return;
  }
  if (/^\d{4}$/.test(s)) {
    if (useDateBoundsOnly) {
      params.fromDate = `${s}-01-01T00:00:00`;
      params.toDate = `${s}-12-31T23:59:59`;
    } else {
      params.year = Number(s);
    }
  }
};

const DAILY_INCOME_AGGREGATE_COLUMNS = [
  { key: 'date', label: 'DATE / PERIOD', align: 'center', width: '130px' },
  { key: 'rowType', label: 'RECORD TYPE', align: 'center', width: '135px', isBadge: true },
  { key: 'transactionCount', label: 'TRANSACTIONS', align: 'center', width: '120px' },
  { key: 'cropSalesRevenue', label: 'CROP SALES (₹)', align: 'center', isCurrency: true },
  { key: 'otherIncome', label: 'OTHER INCOME (₹)', align: 'center', isCurrency: true },
  { key: 'grossAmount', label: 'GROSS INCOME (₹)', align: 'center', isCurrency: true },
  { key: 'netAmount', label: 'NET INCOME (₹)', align: 'center', isCurrency: true, isHighlight: true },
  { key: 'crop', label: 'TOP CROP', align: 'left' },
  { key: 'farm', label: 'TOP FARM', align: 'left' }
];

const DAILY_EXPENSE_AGGREGATE_COLUMNS = [
  { key: 'date', label: 'DATE / PERIOD', align: 'center', width: '130px' },
  { key: 'rowType', label: 'RECORD TYPE', align: 'center', width: '135px', isBadge: true },
  { key: 'transactionCount', label: 'TRANSACTIONS', align: 'center', width: '120px' },
  { key: 'topCategory', label: 'TOP CATEGORY', align: 'left' },
  { key: 'operatingExpenses', label: 'OPERATING (₹)', align: 'center', isCurrency: true },
  { key: 'labourWages', label: 'LABOUR WAGES (₹)', align: 'center', isCurrency: true },
  { key: 'machineryExpenses', label: 'MACHINERY (₹)', align: 'center', isCurrency: true },
  { key: 'inputPurchases', label: 'INPUT PURCHASES (₹)', align: 'center', isCurrency: true },
  { key: 'loanInterest', label: 'LOAN INTEREST (₹)', align: 'center', isCurrency: true },
  { key: 'totalExpense', label: 'TOTAL EXPENSE (₹)', align: 'center', isCurrency: true, isHighlight: true }
];

const PERIOD_INCOME_COLUMNS = [
  { key: 'period', label: 'PERIOD', align: 'center', width: '130px' },
  { key: 'txnCount', label: 'TRANSACTIONS', align: 'center', width: '120px' },
  { key: 'cropSales', label: 'CROP SALES (₹)', align: 'center', isCurrency: true },
  { key: 'otherIncome', label: 'OTHER INCOME (₹)', align: 'center', isCurrency: true },
  { key: 'grossAmount', label: 'GROSS INCOME (₹)', align: 'center', isCurrency: true },
  { key: 'totalIncome', label: 'NET INCOME (₹)', align: 'center', isCurrency: true, isHighlight: true },
  { key: 'topCrop', label: 'TOP CROP', align: 'left' },
  { key: 'topFarm', label: 'TOP FARM', align: 'left' }
];

const PERIOD_EXPENSE_COLUMNS = [
  { key: 'period', label: 'PERIOD', align: 'center', width: '130px' },
  { key: 'voucherCount', label: 'TRANSACTIONS', align: 'center', width: '120px' },
  { key: 'inputsCost', label: 'INPUT PURCHASES (₹)', align: 'center', isCurrency: true },
  { key: 'labourCost', label: 'LABOUR WAGES (₹)', align: 'center', isCurrency: true },
  { key: 'machineryCost', label: 'MACHINERY (₹)', align: 'center', isCurrency: true },
  { key: 'overheadCost', label: 'OPERATING (₹)', align: 'center', isCurrency: true },
  { key: 'loanInterest', label: 'LOAN INTEREST (₹)', align: 'center', isCurrency: true },
  { key: 'totalExpense', label: 'TOTAL EXPENSE (₹)', align: 'center', isCurrency: true, isHighlight: true },
  { key: 'topCategory', label: 'TOP CATEGORY', align: 'left' }
];

// ── Summary Cards Calculator based on Live Data & Backend Summaries ─────────
function computeSummaryCards(reportId, rows = [], backendSummary = null, rowMode = 'default') {
  switch (reportId) {
    case 'daily-income': {
      if (rowMode === 'aggregate' && backendSummary) {
        const total = Number(backendSummary.totalNetIncome) || 0;
        const cropRev = Number(backendSummary.totalCropSalesRevenue) || 0;
        const otherInc = Number(backendSummary.totalOtherIncome) || 0;
        const txns = Number(backendSummary.totalTransactions) || 0;
        return [
          { label: 'Total Daily Income', value: formatINR(total), hint: txns === 0 ? 'No transactions recorded' : `${txns} transactions recorded` },
          { label: 'Crop Sales Revenue', value: formatINR(cropRev), hint: 'Harvest market realizations' },
          { label: 'Other Farm Income', value: formatINR(otherInc), hint: 'Subsidies, rentals & miscellaneous' },
          {
            label: 'Transactions Audited',
            value: formatNumber(txns),
            hint: txns === 0 ? 'No transactions to audit' : `Peak: ${backendSummary.peakPeriod ? formatDate(backendSummary.peakPeriod) : '—'}`
          }
        ];
      }
      const total = backendSummary?.totalNetIncome !== undefined && rowMode !== 'filtered-client'
        ? Number(backendSummary.totalNetIncome)
        : rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const cashReceived = rows.reduce((sum, r) => sum + (Number(r.cashReceivedAmount) || 0), 0);
      const bankReceived = rows.reduce((sum, r) => sum + (Number(r.bankReceivedAmount) || 0), 0);
      const txnCount = backendSummary?.totalTransactions !== undefined && rowMode !== 'filtered-client'
        ? Number(backendSummary.totalTransactions)
        : rows.length;
      const verifiedRowsCount = rows.filter((r) => typeof r.isVerified === 'boolean' && r.isVerified).length;
      const hasExplicitAudit = rows.some((r) => typeof r.isVerified === 'boolean') || backendSummary?.verifiedCount !== undefined;
      let auditHint = 'No transactions to audit';
      if (txnCount > 0) {
        if (hasExplicitAudit) {
          const vCount = backendSummary?.verifiedCount !== undefined ? Number(backendSummary.verifiedCount) : verifiedRowsCount;
          const pct = Math.round((vCount / txnCount) * 100);
          auditHint = `${pct}% verified entries`;
        } else {
          auditHint = `${txnCount} recorded ${txnCount === 1 ? 'entry' : 'entries'}`;
        }
      }
      return [
        {
          label: 'Total Daily Income',
          value: formatINR(total),
          hint: txnCount === 0 ? 'No transactions recorded' : `${txnCount} ${txnCount === 1 ? 'voucher' : 'vouchers'} recorded`
        },
        { label: 'Cash Received', value: formatINR(cashReceived), hint: 'Confirmed cash receipts' },
        { label: 'Bank / Online Received', value: formatINR(bankReceived), hint: 'Confirmed bank, UPI & cheque receipts' },
        { label: 'Transactions Audited', value: formatNumber(txnCount), hint: auditHint }
      ];
    }

    case 'daily-expense': {
      if (rowMode === 'itemized') {
        const total = rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        const cash = rows.filter((r) => String(r.paymentMode || '').toLowerCase() === 'cash').reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        const bank = rows.filter((r) => String(r.paymentMode || '').toLowerCase() !== 'cash').reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        return [
          { label: 'Total Daily Expense', value: formatINR(total), hint: `${rows.length} vouchers logged` },
          { label: 'Cash Disbursements', value: formatINR(cash), hint: 'Petty cash field payments' },
          { label: 'Bank / Cheque Payments', value: formatINR(bank), hint: 'Direct vendor settlement' },
          { label: 'Expense Vouchers', value: formatNumber(rows.length), hint: 'Approved accounts payable' }
        ];
      }
      const total = backendSummary?.totalExpense !== undefined
        ? Number(backendSummary.totalExpense)
        : rows.reduce((sum, r) => sum + (Number(r.totalExpense ?? r.amount) || 0), 0);
      const labour = backendSummary?.totalLabourWages !== undefined
        ? Number(backendSummary.totalLabourWages)
        : rows.reduce((sum, r) => sum + (Number(r.labourWages) || 0), 0);
      const other = backendSummary
        ? (Number(backendSummary.totalOperatingExpenses) || 0) +
          (Number(backendSummary.totalMachineryExpenses) || 0) +
          (Number(backendSummary.totalInputPurchases) || 0) +
          (Number(backendSummary.totalLoanInterest) || 0)
        : rows.reduce(
            (sum, r) =>
              sum +
              (Number(r.operatingExpenses) || 0) +
              (Number(r.machineryExpenses) || 0) +
              (Number(r.inputPurchases) || 0) +
              (Number(r.loanInterest) || 0),
            0
          );
      const txns = backendSummary?.totalTransactions !== undefined
        ? Number(backendSummary.totalTransactions)
        : rows.reduce((sum, r) => sum + (Number(r.transactionCount) || 1), 0);
      return [
        {
          label: 'Total Daily Expense',
          value: formatINR(total),
          hint: txns === 0 ? 'No transactions recorded' : `${txns} transaction(s) across ${rows.length} daily ${rows.length === 1 ? 'summary' : 'summaries'}`
        },
        { label: 'Labour Wages', value: formatINR(labour), hint: 'Payroll & muster wages' },
        { label: 'Operating / Inputs / Interest', value: formatINR(other), hint: 'Expenses, purchases, fleet & loan interest' },
        {
          label: 'Transactions Audited',
          value: formatNumber(txns),
          hint: txns === 0 ? 'No transactions to audit' : `${rows.length} daily summary ${rows.length === 1 ? 'row' : 'rows'} in table`
        }
      ];
    }

    case 'monthly-income': {
      const total = backendSummary?.totalNetIncome !== undefined
        ? Number(backendSummary.totalNetIncome)
        : rows.reduce((sum, r) => sum + (Number(r.totalIncome) || 0), 0);
      const avg = backendSummary?.averagePerPeriod !== undefined
        ? Number(backendSummary.averagePerPeriod)
        : (rows.length ? total / rows.length : 0);
      const totalTxns = backendSummary?.totalTransactions !== undefined
        ? Number(backendSummary.totalTransactions)
        : rows.reduce((sum, r) => sum + (Number(r.txnCount) || 0), 0);
      const peakPeriod = backendSummary?.peakPeriod || rows[0]?.period || '—';
      const peakAmt = backendSummary?.peakAmount !== undefined ? Number(backendSummary.peakAmount) : (rows[0]?.totalIncome || 0);
      return [
        { label: 'Cumulative Period Revenue', value: formatINR(total), hint: `${rows.length} month(s) aggregated` },
        { label: 'Average Monthly Revenue', value: formatINR(avg), hint: 'Monthly steady run-rate' },
        { label: 'Total Transactions', value: formatNumber(totalTxns), hint: 'Farm sales & income receipts' },
        { label: 'Top Performing Month', value: peakPeriod, hint: `${formatINR(peakAmt)} peak turnover` }
      ];
    }

    case 'monthly-expense': {
      const total = backendSummary?.totalExpense !== undefined
        ? Number(backendSummary.totalExpense)
        : rows.reduce((sum, r) => sum + (Number(r.totalExpense) || 0), 0);
      const avg = backendSummary?.averagePerPeriod !== undefined
        ? Number(backendSummary.averagePerPeriod)
        : (rows.length ? total / rows.length : 0);
      const totalVouchers = backendSummary?.totalTransactions !== undefined
        ? Number(backendSummary.totalTransactions)
        : rows.reduce((sum, r) => sum + (Number(r.voucherCount) || 0), 0);
      const peakPeriod = backendSummary?.peakPeriod || rows[0]?.period || '—';
      const peakAmt = backendSummary?.peakAmount !== undefined ? Number(backendSummary.peakAmount) : (rows[0]?.totalExpense || 0);
      return [
        { label: 'Cumulative Period Spend', value: formatINR(total), hint: `${rows.length} month(s) of operations` },
        { label: 'Average Monthly Cost', value: formatINR(avg), hint: 'Standard monthly operating cost' },
        { label: 'Expense Entries Logged', value: formatNumber(totalVouchers), hint: 'Expenses, wages, fleet & bills' },
        { label: 'Peak Spending Month', value: peakPeriod, hint: `${formatINR(peakAmt)} peak spend` }
      ];
    }

    case 'annual-income': {
      const total = backendSummary?.totalNetIncome !== undefined
        ? Number(backendSummary.totalNetIncome)
        : rows.reduce((sum, r) => sum + (Number(r.totalIncome ?? r.totalRevenue) || 0), 0);
      const gross = backendSummary?.totalGrossIncome !== undefined
        ? Number(backendSummary.totalGrossIncome)
        : rows.reduce((sum, r) => sum + (Number(r.grossAmount) || 0), 0);
      const txns = backendSummary?.totalTransactions !== undefined
        ? Number(backendSummary.totalTransactions)
        : rows.reduce((sum, r) => sum + (Number(r.txnCount) || 0), 0);
      const peakPeriod = backendSummary?.peakPeriod || rows[0]?.period || rows[0]?.fy || '—';
      const peakAmt = backendSummary?.peakAmount !== undefined ? Number(backendSummary.peakAmount) : 0;
      return [
        { label: 'Annual Net Revenue', value: formatINR(total), hint: `${rows.length} period(s) reported` },
        { label: 'Annual Gross Revenue', value: formatINR(gross), hint: 'Before commissions & transport' },
        { label: 'Total Transactions', value: formatNumber(txns), hint: 'Recorded annual transactions' },
        { label: 'Peak Year', value: peakPeriod, hint: `${formatINR(peakAmt)} peak turnover` }
      ];
    }

    case 'annual-expense': {
      const total = backendSummary?.totalExpense !== undefined
        ? Number(backendSummary.totalExpense)
        : rows.reduce((sum, r) => sum + (Number(r.totalExpense) || 0), 0);
      const labour = backendSummary?.totalLabourWages !== undefined
        ? Number(backendSummary.totalLabourWages)
        : rows.reduce((sum, r) => sum + (Number(r.labourCost) || 0), 0);
      const txns = backendSummary?.totalTransactions !== undefined
        ? Number(backendSummary.totalTransactions)
        : rows.reduce((sum, r) => sum + (Number(r.voucherCount) || 0), 0);
      const peakPeriod = backendSummary?.peakPeriod || rows[0]?.period || rows[0]?.fy || '—';
      return [
        { label: 'Annual Expenditure', value: formatINR(total), hint: `${rows.length} period(s) reported` },
        { label: 'Labour Wages Share', value: formatINR(labour), hint: 'Annual payroll & muster payouts' },
        { label: 'Total Expense Entries', value: formatNumber(txns), hint: 'All verified disbursements' },
        { label: 'Peak Year', value: peakPeriod, hint: `${formatINR(backendSummary?.peakAmount || 0)} peak spend` }
      ];
    }

    case 'pnl': {
      const totalRev = backendSummary?.totalRevenue !== undefined
        ? Number(backendSummary.totalRevenue)
        : rows.reduce((sum, r) => sum + (Number(r.revenue) || 0), 0);
      const totalExp = backendSummary?.totalExpenses !== undefined
        ? Number(backendSummary.totalExpenses)
        : rows.reduce((sum, r) => sum + (Number(r.expense) || 0), 0);
      const net = backendSummary?.netProfit !== undefined ? Number(backendSummary.netProfit) : (totalRev - totalExp);
      const margin = backendSummary?.profitMarginPercent !== undefined
        ? Number(backendSummary.profitMarginPercent)
        : (totalRev > 0 ? Number(((net / totalRev) * 100).toFixed(1)) : 0);
      return [
        { label: 'Total Farm Revenue', value: formatINR(totalRev), hint: 'Gross operational receipts' },
        { label: 'Total Farm Expenses', value: formatINR(totalExp), hint: 'Operating, labour, fleet & interest' },
        { label: 'Net Farm Profit', value: formatINR(net), hint: 'Bottom line operating margin' },
        { label: 'Profit Margin', value: `${margin}%`, hint: 'Net margin on total revenue' }
      ];
    }

    case 'cash-flow': {
      const totalIn = backendSummary?.totalCashInflow !== undefined
        ? Number(backendSummary.totalCashInflow)
        : rows.reduce((sum, r) => sum + (Number(r.inflow) || 0), 0);
      const totalOut = backendSummary?.totalCashOutflow !== undefined
        ? Number(backendSummary.totalCashOutflow)
        : rows.reduce((sum, r) => sum + (Number(r.outflow) || 0), 0);
      const net = backendSummary?.netCashFlow !== undefined ? Number(backendSummary.netCashFlow) : (totalIn - totalOut);
      return [
        { label: 'Total Cash Inflow', value: formatINR(totalIn), hint: 'Collections & bank credits' },
        { label: 'Total Cash Outflow', value: formatINR(totalOut), hint: 'Disbursements & payments' },
        { label: 'Net Cash Flow', value: formatINR(net), hint: 'Period net cash delta' },
        { label: 'Total Transactions', value: formatNumber(rows.length), hint: 'Recent receipts & payments' }
      ];
    }

    case 'receivables': {
      const totalOut = rows.reduce((sum, r) => sum + (Number(r.outstanding) || 0), 0);
      const totalCollected = rows.reduce((sum, r) => sum + (Number(r.receivedAmount) || 0), 0);
      const overdue = rows.filter((r) => (Number(r.daysOutstanding) || 0) > 30 || r.status === 'Overdue' || r.status === 'Critical')
        .reduce((sum, r) => sum + (Number(r.outstanding) || 0), 0);
      const pendingCount = rows.filter((r) => (Number(r.outstanding) || 0) > 0).length;
      const totalBilled = rows.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
      const rate = totalBilled > 0 ? ((totalCollected / totalBilled) * 100).toFixed(1) : '0';
      return [
        { label: 'Total Receivables', value: formatINR(totalOut), hint: `${pendingCount} unsettled invoice(s)` },
        { label: 'Overdue Dues (>30d)', value: formatINR(overdue), hint: 'Invoices past 30 days' },
        { label: 'Total Collected', value: formatINR(totalCollected), hint: `${rate}% collection rate` },
        { label: 'Total Invoices', value: formatNumber(rows.length), hint: 'Matched sales & income' }
      ];
    }

    case 'payables': {
      const totalPay = rows.reduce((sum, r) => sum + (Number(r.outstanding) || 0), 0);
      const totalPaid = rows.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
      const overdue = rows.filter((r) => (Number(r.daysPending) || 0) > 30 || r.status === 'Overdue')
        .reduce((sum, r) => sum + (Number(r.outstanding) || 0), 0);
      return [
        { label: 'Total Accounts Payable', value: formatINR(totalPay), hint: `${rows.length} outstanding item(s)` },
        { label: 'Overdue (>30 Days)', value: formatINR(overdue), hint: 'Aged supplier / bill dues' },
        { label: 'Total Paid / Settled', value: formatINR(totalPaid), hint: 'Settled against billed principal' },
        { label: 'Active Payables Count', value: formatNumber(rows.length), hint: 'Purchases, ledger, labour & loans' }
      ];
    }

    case 'crop-wise-income': {
      const salesRev = rows.reduce((sum, r) => sum + (Number(r.salesRevenue) || 0), 0);
      const totalInc = rows.reduce((sum, r) => sum + (Number(r.totalIncome) || 0), 0);
      const top = [...rows].sort((a, b) => (Number(b.totalIncome) || 0) - (Number(a.totalIncome) || 0))[0];
      return [
        { label: 'Total Crop Sales', value: formatINR(salesRev), hint: 'Direct crop harvest sales' },
        { label: 'Total Crop Income', value: formatINR(totalInc), hint: 'Sales + other farm income' },
        { label: 'Highest Revenue Crop', value: top?.crop || '—', hint: top ? formatINR(top.totalIncome) : 'No crop sales' },
        { label: 'Crops Marketed', value: `${rows.length} Crops`, hint: 'Commercial harvest volume' }
      ];
    }

    case 'crop-wise-expense': {
      const total = rows.reduce((sum, r) => sum + (Number(r.totalCost) || 0), 0);
      const activity = rows.reduce((sum, r) => sum + (Number(r.activityCost) || 0), 0);
      const sorted = [...rows].sort((a, b) => (Number(b.totalCost) || 0) - (Number(a.totalCost) || 0));
      const highest = sorted[0];
      const lowest = sorted[sorted.length - 1];
      return [
        { label: 'Total Cultivation Cost', value: formatINR(total), hint: `${rows.length} crop(s) audited` },
        { label: 'Crop Activity Costs', value: formatINR(activity), hint: `${Math.round((activity / (total || 1)) * 100)}% of total spend` },
        { label: 'Highest Cost Crop', value: highest?.crop || '—', hint: highest ? formatINR(highest.totalCost) : 'No expenses' },
        { label: 'Lowest Cost Crop', value: lowest?.crop || '—', hint: lowest ? formatINR(lowest.totalCost) : 'No expenses' }
      ];
    }

    case 'crop-wise-profit': {
      const totalRev = rows.reduce((sum, r) => sum + (Number(r.revenue) || 0), 0);
      const totalExp = rows.reduce((sum, r) => sum + (Number(r.expenses) || 0), 0);
      const profit = totalRev - totalExp;
      const top = [...rows].sort((a, b) => (Number(b.netProfit) || 0) - (Number(a.netProfit) || 0))[0];
      return [
        { label: 'Cumulative Crop Revenue', value: formatINR(totalRev), hint: 'All commercial harvest sales' },
        { label: 'Direct Production Costs', value: formatINR(totalExp), hint: 'Inputs, labour, activities' },
        { label: 'Net Farm Harvest Profit', value: formatINR(profit), hint: 'Consolidated crop profit' },
        { label: 'Top Profitable Crop', value: top ? `${top.crop} (${top.margin})` : '—', hint: top ? formatINR(top.netProfit) : 'No data' }
      ];
    }

    case 'farm-wise-profit': {
      const totalRev = rows.reduce((sum, r) => sum + (Number(r.revenue) || 0), 0);
      const totalExp = rows.reduce((sum, r) => sum + (Number(r.expenses) || 0), 0);
      const top = [...rows].sort((a, b) => (Number(b.netProfit) || 0) - (Number(a.netProfit) || 0))[0];
      return [
        { label: 'Total Farm Turnover', value: formatINR(totalRev), hint: `${rows.length} farm location(s)` },
        { label: 'Total Farm Expenditure', value: formatINR(totalExp), hint: 'Combined operational overhead' },
        { label: 'Net Aggregated Profit', value: formatINR(totalRev - totalExp), hint: 'Consolidated farm return' },
        { label: 'Top Performing Plot', value: top?.farm || '—', hint: top ? `${formatINR(top.netProfit)} (${top.margin})` : 'No data' }
      ];
    }

    case 'season-wise-profit': {
      const expRev = backendSummary?.totalExpectedRevenue !== undefined
        ? Number(backendSummary.totalExpectedRevenue)
        : rows.reduce((sum, r) => sum + (Number(r.expectedRevenue) || 0), 0);
      const actRev = backendSummary?.totalActualRevenue !== undefined
        ? Number(backendSummary.totalActualRevenue)
        : rows.reduce((sum, r) => sum + (Number(r.revenue) || 0), 0);
      const cost = backendSummary?.totalCost !== undefined
        ? Number(backendSummary.totalCost)
        : rows.reduce((sum, r) => sum + (Number(r.expenses) || 0), 0);
      const profit = backendSummary?.totalNetProfit !== undefined ? Number(backendSummary.totalNetProfit) : (actRev - cost);
      return [
        { label: 'Expected Season Revenue', value: formatINR(expRev), hint: `${rows.length} crop season(s)` },
        { label: 'Actual Revenue Realized', value: formatINR(actRev), hint: 'Sales & harvest receipts' },
        { label: 'Total Season Cost', value: formatINR(cost), hint: 'Combined seasonal expenditure' },
        { label: 'Net Seasonal Profit', value: formatINR(profit), hint: `${backendSummary?.overallMarginPercent ?? 0}% overall margin` }
      ];
    }

    case 'acre-wise-cost': {
      const rowCropArea = rows.filter((r) => r.groupType === 'Crop').reduce((sum, r) => sum + (Number(r.area) || 0), 0);
      const rowAnyArea = rows.reduce((sum, r) => sum + (Number(r.area) || 0), 0);
      const bsArea = Number(backendSummary?.totalAreaAcres) || 0;
      const totalArea = (backendSummary?.totalAreaAcres !== undefined && rowMode !== 'filtered-client' && bsArea > 0)
        ? bsArea
        : (rowCropArea > 0 ? rowCropArea : rowAnyArea);
      const totalCost = backendSummary?.totalAmount !== undefined && rowMode !== 'filtered-client'
        ? Number(backendSummary.totalAmount)
        : rows.reduce((sum, r) => sum + (Number(r.totalCost) || 0), 0);
      const bsAvg = Number(backendSummary?.averagePerAcre) || 0;
      const avg = (backendSummary?.averagePerAcre !== undefined && rowMode !== 'filtered-client' && bsArea > 0)
        ? bsAvg
        : (totalArea > 0 ? totalCost / totalArea : 0);
      const top = [...rows].sort((a, b) => (Number(b.costPerAcre) || 0) - (Number(a.costPerAcre) || 0))[0];
      return [
        { label: 'Average Cost / Acre', value: formatINR(avg), hint: 'Weighted operational average' },
        { label: 'Total Cost Tracked', value: formatINR(totalCost), hint: `${rows.length} group(s) analyzed` },
        { label: 'Highest Cost / Acre', value: top ? formatINR(top.costPerAcre) : '₹0', hint: top?.name || '—' },
        { label: 'Total Cultivated Area', value: `${Number(totalArea).toFixed(1)} Acres`, hint: 'Registered farm & crop acreage' }
      ];
    }

    case 'acre-wise-revenue': {
      const rowCropArea = rows.filter((r) => r.groupType === 'Crop').reduce((sum, r) => sum + (Number(r.area) || 0), 0);
      const rowAnyArea = rows.reduce((sum, r) => sum + (Number(r.area) || 0), 0);
      const bsArea = Number(backendSummary?.totalAreaAcres) || 0;
      const totalArea = (backendSummary?.totalAreaAcres !== undefined && rowMode !== 'filtered-client' && bsArea > 0)
        ? bsArea
        : (rowCropArea > 0 ? rowCropArea : rowAnyArea);
      const totalRev = backendSummary?.totalAmount !== undefined && rowMode !== 'filtered-client'
        ? Number(backendSummary.totalAmount)
        : rows.reduce((sum, r) => sum + (Number(r.totalRevenue) || 0), 0);
      const bsAvg = Number(backendSummary?.averagePerAcre) || 0;
      const avg = (backendSummary?.averagePerAcre !== undefined && rowMode !== 'filtered-client' && bsArea > 0)
        ? bsAvg
        : (totalArea > 0 ? totalRev / totalArea : 0);
      const top = [...rows].sort((a, b) => (Number(b.revPerAcre) || 0) - (Number(a.revPerAcre) || 0))[0];
      return [
        { label: 'Average Revenue / Acre', value: formatINR(avg), hint: 'Across cultivated acreage' },
        { label: 'Total Revenue Tracked', value: formatINR(totalRev), hint: `${rows.length} group(s) analyzed` },
        { label: 'Highest Revenue / Acre', value: top ? formatINR(top.revPerAcre) : '₹0', hint: top?.name || '—' },
        { label: 'Total Cultivated Area', value: `${Number(totalArea).toFixed(1)} Acres`, hint: 'Active farm & crop acreage' }
      ];
    }

    case 'yield-report': {
      const expected = backendSummary?.totalExpectedYield !== undefined
        ? Number(backendSummary.totalExpectedYield)
        : rows.reduce((sum, r) => sum + (Number(r.expectedYieldVal) || 0), 0);
      const actual = backendSummary?.totalActualYield !== undefined
        ? Number(backendSummary.totalActualYield)
        : rows.reduce((sum, r) => sum + (Number(r.actualYieldVal) || 0), 0);
      const area = backendSummary?.totalAreaAcres !== undefined
        ? Number(backendSummary.totalAreaAcres)
        : rows.reduce((sum, r) => sum + (Number(r.area) || 0), 0);
      const avgYield = backendSummary?.averageYieldPerAcre !== undefined
        ? Number(backendSummary.averageYieldPerAcre)
        : (area > 0 ? actual / area : 0);
      return [
        { label: 'Expected Harvest Yield', value: formatNumber(expected), hint: `${rows.length} crop season(s)` },
        { label: 'Actual Yield Recorded', value: formatNumber(actual), hint: `${backendSummary?.overallAchievementPercent ?? 0}% achievement` },
        { label: 'Average Yield / Acre', value: `${avgYield.toFixed(1)}`, hint: 'Units per cultivated acre' },
        { label: 'Total Planted Area', value: `${Number(area).toFixed(1)} Acres`, hint: 'Active season parcels' }
      ];
    }

    case 'labour-cost-report': {
      const totalPaid = backendSummary?.totalPaidWages !== undefined
        ? Number(backendSummary.totalPaidWages)
        : rows.reduce((sum, r) => sum + (Number(r.paidWages) || 0), 0);
      const totalCalc = backendSummary?.totalCalculatedWages !== undefined
        ? Number(backendSummary.totalCalculatedWages)
        : rows.reduce((sum, r) => sum + (Number(r.earnedWages) || 0), 0);
      const outstanding = backendSummary?.outstandingWages !== undefined
        ? Number(backendSummary.outstandingWages)
        : rows.reduce((sum, r) => sum + (Number(r.balanceWages) || 0), 0);
      const workersCount = backendSummary?.totalWorkers !== undefined ? Number(backendSummary.totalWorkers) : rows.length;
      const activeCount = backendSummary?.activeWorkers !== undefined ? Number(backendSummary.activeWorkers) : rows.length;
      return [
        { label: 'Total Wages Paid', value: formatINR(totalPaid), hint: `${backendSummary?.totalAttendanceEntries ?? 0} attendance entries` },
        { label: 'Calculated Earned Wages', value: formatINR(totalCalc), hint: 'Based on attendance muster' },
        { label: 'Outstanding Wages', value: formatINR(outstanding), hint: 'Pending worker settlements' },
        { label: 'Total Workforce', value: `${workersCount} Workers`, hint: `${activeCount} currently active` }
      ];
    }

    case 'input-cost-report': {
      const total = backendSummary?.totalInputCost !== undefined ? Number(backendSummary.totalInputCost) : rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const pur = backendSummary?.totalPurchaseInputCost !== undefined ? Number(backendSummary.totalPurchaseInputCost) : 0;
      const dir = backendSummary?.totalDirectInputExpenses !== undefined ? Number(backendSummary.totalDirectInputExpenses) : 0;
      const cons = backendSummary?.totalStockConsumptionCost !== undefined ? Number(backendSummary.totalStockConsumptionCost) : 0;
      return [
        { label: 'Total Input Cost', value: formatINR(total), hint: `${rows.length} breakdown item(s)` },
        { label: 'Purchase Orders Input', value: formatINR(pur), hint: `${backendSummary?.purchaseOrdersCount ?? 0} purchase orders` },
        { label: 'Direct Input Expenses', value: formatINR(dir), hint: `${backendSummary?.directExpenseCount ?? 0} direct vouchers` },
        { label: 'Stock Consumption Cost', value: formatINR(cons), hint: `${backendSummary?.consumptionEventsCount ?? 0} issue events` }
      ];
    }

    case 'machinery-cost-report': {
      const machinesCount = rows.length;
      const activeCount = rows.filter((r) => String(r.status || '').toLowerCase() === 'active').length;
      const totalPurchase = rows.reduce((sum, r) => sum + (Number(r.purchaseCost) || 0), 0);
      const totalValue = rows.reduce((sum, r) => sum + (Number(r.currentValue) || 0), 0);
      const totalOp = backendSummary?.totalCombinedMachineryCost !== undefined && rowMode !== 'filtered-client'
        ? Number(backendSummary.totalCombinedMachineryCost)
        : rows.reduce((sum, r) => sum + (Number(r.totalOperatingCost) || 0), 0);
      return [
        { label: 'Fleet Machines', value: `${machinesCount} Machines`, hint: `${activeCount} active in fleet` },
        { label: 'Fleet Purchase Cost', value: formatINR(totalPurchase), hint: 'Historical acquisition value' },
        { label: 'Fleet Current Value', value: formatINR(totalValue), hint: 'Depreciated valuation' },
        { label: 'Operating & Maint. Cost', value: formatINR(totalOp), hint: `${backendSummary?.expenseEntriesCount ?? 0} expense entries` }
      ];
    }

    case 'stock-report': {
      const val = backendSummary?.totalStockValuation !== undefined
        ? Number(backendSummary.totalStockValuation)
        : rows.reduce((sum, r) => sum + (Number(r.valuation) || 0), 0);
      const lowStockCount = backendSummary?.lowStockCount !== undefined
        ? Number(backendSummary.lowStockCount)
        : rows.filter((r) => r.status === 'Low Stock' || r.status === 'Critical').length;
      const outCount = backendSummary?.outOfStockCount !== undefined ? Number(backendSummary.outOfStockCount) : 0;
      return [
        { label: 'Total Items in Catalog', value: formatNumber(rows.length), hint: 'Active stock keeping units' },
        { label: 'Total Inventory Valuation', value: formatINR(val), hint: 'At standard cost rate' },
        { label: 'Low Stock Alerts', value: formatNumber(lowStockCount), hint: 'Items below reorder level' },
        { label: 'Out of Stock Items', value: formatNumber(outCount), hint: 'Zero on-hand inventory' }
      ];
    }

    case 'stock-ledger': {
      const entries = backendSummary?.totalEntries !== undefined ? Number(backendSummary.totalEntries) : rows.length;
      const inQty = backendSummary?.totalStockInQty !== undefined ? Number(backendSummary.totalStockInQty) : 0;
      const outQty = backendSummary?.totalStockOutQty !== undefined ? Number(backendSummary.totalStockOutQty) : 0;
      const inVal = backendSummary?.totalInwardValue !== undefined ? Number(backendSummary.totalInwardValue) : 0;
      return [
        { label: 'Audit Trail Entries', value: formatNumber(entries), hint: 'Chronological inventory ledger' },
        { label: 'Total Stock In Qty', value: formatNumber(inQty), hint: 'Inward stock receipts' },
        { label: 'Total Stock Out Qty', value: formatNumber(outQty), hint: 'Outward field issues' },
        { label: 'Total Inward Value', value: formatINR(inVal), hint: 'Gross inward inventory value' }
      ];
    }

    case 'purchase-report': {
      const total = backendSummary?.totalAmount !== undefined ? Number(backendSummary.totalAmount) : rows.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
      const paid = backendSummary?.totalPaid !== undefined ? Number(backendSummary.totalPaid) : rows.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
      const balance = backendSummary?.totalBalance !== undefined ? Number(backendSummary.totalBalance) : rows.reduce((sum, r) => sum + (Number(r.balanceAmount) || 0), 0);
      const orders = backendSummary?.totalOrders !== undefined ? Number(backendSummary.totalOrders) : rows.length;
      return [
        { label: 'Total Purchase Outlay', value: formatINR(total), hint: `${orders} procurement order(s)` },
        { label: 'Paid Procurement Value', value: formatINR(paid), hint: 'Settled vendor vouchers' },
        { label: 'Pending Balance Due', value: formatINR(balance), hint: 'Unpaid supplier invoices' },
        { label: 'Purchase Orders', value: formatNumber(orders), hint: 'Verified inward PO bills' }
      ];
    }

    case 'consumption-report': {
      const total = backendSummary?.totalConsumptionValue !== undefined ? Number(backendSummary.totalConsumptionValue) : rows.reduce((sum, r) => sum + (Number(r.totalValue) || 0), 0);
      const qty = backendSummary?.totalConsumedQuantity !== undefined ? Number(backendSummary.totalConsumedQuantity) : 0;
      const products = backendSummary?.distinctProducts !== undefined ? Number(backendSummary.distinctProducts) : 0;
      const events = backendSummary?.totalEvents !== undefined ? Number(backendSummary.totalEvents) : rows.length;
      return [
        { label: 'Total Consumed Value', value: formatINR(total), hint: `${events} field issue(s)` },
        { label: 'Total Consumed Qty', value: formatNumber(qty), hint: 'Units issued to fields' },
        { label: 'Distinct Products', value: formatNumber(products), hint: 'Unique consumables issued' },
        { label: 'Consumption Events', value: formatNumber(events), hint: 'Authorized store stock-outs' }
      ];
    }

    case 'low-stock': {
      const criticalCount = backendSummary?.criticalLowCount !== undefined
        ? Number(backendSummary.criticalLowCount)
        : rows.filter((r) => r.status === 'Critical Low' || r.status === 'Critical').length;
      const outCount = backendSummary?.outOfStockCount !== undefined
        ? Number(backendSummary.outOfStockCount)
        : rows.filter((r) => r.status === 'Out of Stock' || r.status === 'Depleted').length;
      const estCost = backendSummary?.totalEstimatedReorderCost !== undefined
        ? Number(backendSummary.totalEstimatedReorderCost)
        : rows.reduce((sum, r) => sum + (Number(r.estimatedReorderCost) || 0), 0);
      return [
        { label: 'Total Low Stock Items', value: formatNumber(rows.length), hint: 'Items at or below reorder level' },
        { label: 'Critical Shortages', value: `${criticalCount} Items`, hint: 'Below 50% safety threshold' },
        { label: 'Out of Stock', value: `${outCount} Items`, hint: 'Immediate restock needed' },
        { label: 'Estimated Reorder Cost', value: formatINR(estCost), hint: 'To restore reorder levels' }
      ];
    }

    default: {
      return [
        { label: 'Total Records', value: formatNumber(rows.length), hint: 'Audited rows in report' },
        { label: 'Status', value: 'Active', hint: 'Verified data' }
      ];
    }
  }
}

// ── Main Asynchronous Data Resolver with Backend Integration ────────────────
export async function fetchReportData(reportId, filters = {}, pagination = { page: 1, pageSize: 10 }, signal) {
  const catalogEntry = getReportById(reportId);
  if (!catalogEntry) {
    throw new Error(`Report "${reportId}" not found in catalog.`);
  }

  // Development sample data is displayed ONLY when explicitly requested or enabled via preview config
  const isDevPreviewEnabled = Boolean(
    filters?.useDevSample ||
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_DEV_SAMPLE === 'true') ||
    (typeof window !== 'undefined' && (
      window.sessionStorage?.getItem('agriman_dev_sample') === 'true' ||
      window.localStorage?.getItem('agriman_dev_sample') === 'true'
    ))
  );

  let rawRows = [];
  let isAuthoritativeBackend = false;
  let backendNotice = '';
  let backendSummary = null;
  let cashFlowMeta = null;
  let effectiveColumns = catalogEntry.columns;
  let rowMode = 'default';
  let applyClientFilters = {
    date: false,
    farm: false,
    crop: false,
    paymentMode: false,
    category: false,
    status: false
  };

  try {
    // 1. Live Backend Integration for all 26 Module 19 Reports
    if (reportId === 'daily-income') {
      const params = { page: 1, pageSize: 500 };
      if (filters.date) {
        params.date = filters.date;
        params.fromDate = `${filters.date}T00:00:00`;
        params.toDate = `${filters.date}T23:59:59`;
      }
      if (!isAllOption(filters.farm)) {
        params.farm = filters.farm;
        params.search = filters.farm;
      }
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (!isAllOption(filters.paymentMode)) params.paymentMode = filters.paymentMode;

      const res = await api.get('/api/Reports/financial/daily-income', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;

        let itemizedRows = [];
        try {
          const itemParams = {};
          if (filters.date) {
            itemParams.fromDate = `${filters.date}T00:00:00`;
            itemParams.toDate = `${filters.date}T23:59:59`;
          }
          if (!isAllOption(filters.farm)) itemParams.search = filters.farm;

          const [salesRes, incRes] = await Promise.allSettled([
            api.get('/api/sales', { params: { ...itemParams, pageSize: 200 }, signal }),
            api.get('/api/income', { params: itemParams, signal })
          ]);

          if (salesRes.status === 'fulfilled' && salesRes.value?.data) {
            const sList = salesRes.value.data.items || (Array.isArray(salesRes.value.data) ? salesRes.value.data : []);
            sList.forEach((s, idx) => {
              const payments = Array.isArray(s.payments) ? s.payments : [];
              let cashReceivedAmount = 0;
              let bankReceivedAmount = 0;
              let receivedAmount = 0;
              const recordedModes = [];

              if (payments.length > 0) {
                payments.forEach((p) => {
                  const pAmt = Number(p.paymentAmount) || 0;
                  const pMode = String(p.paymentMode || '').trim();
                  if (pMode && !recordedModes.includes(pMode)) recordedModes.push(pMode);
                  const bucket = classifyPaymentMode(pMode);
                  if (bucket === 'cash') cashReceivedAmount += pAmt;
                  else if (bucket === 'bank') bankReceivedAmount += pAmt;
                  receivedAmount += pAmt;
                });
              } else {
                const paidAmt = s.paidAmount !== undefined && s.paidAmount !== null ? Number(s.paidAmount) || 0 : 0;
                const explicitMode = String(s.paymentMode || '').trim();
                receivedAmount = paidAmt;
                if (explicitMode && paidAmt > 0) {
                  recordedModes.push(explicitMode);
                  const bucket = classifyPaymentMode(explicitMode);
                  if (bucket === 'cash') cashReceivedAmount += paidAmt;
                  else if (bucket === 'bank') bankReceivedAmount += paidAmt;
                } else if (explicitMode) {
                  recordedModes.push(explicitMode);
                }
              }

              const modeDisplay = recordedModes.length > 0 ? recordedModes.join(', ') : (String(s.paymentMode || '').trim() || '—');
              itemizedRows.push({
                id: `sale-${s.id || idx + 1}`,
                rawDate: parseDateToISO(s.salesDate || s.date),
                date: formatDate(s.salesDate || s.date),
                incomeNo: s.salesNo || `SAL-${s.id}`,
                farmer: s.farmer || s.farmerName || 'N/A',
                farm: s.farm || s.farmName || '—',
                crop: s.crop || s.cropName || '—',
                incomeType: 'Crop Harvest Sale',
                buyer: s.buyer || s.buyerName || 'Direct Buyer',
                amount: Number(s.netAmount ?? s.amount ?? 0),
                receivedAmount,
                cashReceivedAmount,
                bankReceivedAmount,
                paymentMode: modeDisplay,
                status: s.paymentStatus || s.status || 'Pending'
              });
            });
          }
          if (incRes.status === 'fulfilled' && incRes.value?.data) {
            const incList = Array.isArray(incRes.value.data) ? incRes.value.data : (incRes.value.data.items || []);
            incList.forEach((inc, idx) => {
              const rawMode = String(inc.paymentMode || '').trim();
              const confirmedReceived = inc.amountReceived !== undefined && inc.amountReceived !== null
                ? Number(inc.amountReceived) || 0
                : 0;
              const bucket = classifyPaymentMode(rawMode);
              const cashReceivedAmount = bucket === 'cash' ? confirmedReceived : 0;
              const bankReceivedAmount = bucket === 'bank' ? confirmedReceived : 0;

              itemizedRows.push({
                id: `inc-${inc.id || idx + 1}`,
                rawDate: parseDateToISO(inc.date || inc.incomeDate),
                date: formatDate(inc.date || inc.incomeDate),
                incomeNo: inc.incomeNo || `INC-${inc.id}`,
                farmer: inc.farmer || inc.farmerName || 'N/A',
                farm: inc.farm || inc.farmName || '—',
                crop: inc.crop || inc.cropName || '—',
                incomeType: inc.incomeType || inc.category || 'Farm Income',
                buyer: inc.buyer || inc.buyerName || 'Mandi Yard',
                amount: Number(inc.netAmount ?? inc.amount ?? 0),
                receivedAmount: confirmedReceived,
                cashReceivedAmount,
                bankReceivedAmount,
                paymentMode: rawMode || '—',
                status: inc.status || 'Pending'
              });
            });
          }
        } catch {
          // Preserve report aggregate response if itemized sub-queries fail
        }

        if (itemizedRows.length > 0) {
          rawRows = itemizedRows;
          applyClientFilters = {
            date: Boolean(filters.date),
            farm: !isAllOption(filters.farm),
            crop: !isAllOption(filters.crop),
            paymentMode: !isAllOption(filters.paymentMode),
            category: false,
            status: false
          };
          if (!isAllOption(filters.paymentMode)) rowMode = 'filtered-client';
        } else {
          // Aggregate daily rows from /api/Reports/financial/daily-income — keep strictly distinct from individual transactions
          const aggList = res.data.rows || [];
          if (aggList.length > 0) {
            rowMode = 'aggregate';
            effectiveColumns = DAILY_INCOME_AGGREGATE_COLUMNS;
            rawRows = aggList.map((item, idx) => ({
              id: `agg-inc-${item.periodKey || idx}`,
              rawDate: parseDateToISO(item.periodKey),
              date: formatDate(item.periodLabel || item.periodKey),
              rowType: 'Daily Summary',
              transactionCount: Number(item.totalTransactions) || 0,
              cropSalesRevenue: Number(item.cropSalesRevenue) || 0,
              otherIncome: Number(item.otherIncome) || 0,
              grossAmount: Number(item.grossAmount) || 0,
              netAmount: Number(item.netAmount) || 0,
              amount: Number(item.netAmount) || 0,
              crop: item.topCrop || '—',
              farm: item.topFarm || '—'
            }));
          }
        }
      }
    } else if (reportId === 'daily-expense') {
      const params = { page: 1, pageSize: 500 };
      if (filters.date) {
        params.date = filters.date;
        params.fromDate = `${filters.date}T00:00:00`;
        params.toDate = `${filters.date}T23:59:59`;
      }
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.category)) params.category = filters.category;
      if (!isAllOption(filters.paymentMode)) params.paymentMode = filters.paymentMode;

      const res = await api.get('/api/Reports/financial/daily-expense', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;

        // Check /api/expenses only when all expenses are operating vouchers (matching ExpensesController query params)
        let itemizedExp = [];
        const hasNonOperating =
          Number(backendSummary?.totalLabourWages || 0) > 0 ||
          Number(backendSummary?.totalMachineryExpenses || 0) > 0 ||
          Number(backendSummary?.totalInputPurchases || 0) > 0 ||
          Number(backendSummary?.totalLoanInterest || 0) > 0;

        if (!hasNonOperating) {
          try {
            const expParams = { pageSize: 200 };
            if (filters.date) {
              expParams.startDate = `${filters.date}T00:00:00`;
              expParams.endDate = `${filters.date}T23:59:59`;
            }
            if (!isAllOption(filters.farm)) expParams.farm = filters.farm;
            if (!isAllOption(filters.category)) expParams.expenseCategory = filters.category;
            if (!isAllOption(filters.paymentMode)) expParams.paymentMode = filters.paymentMode;

            const expRes = await api.get('/api/expenses', { params: expParams, signal });
            const expList = Array.isArray(expRes.data) ? expRes.data : (expRes.data?.data || expRes.data?.items || []);
            if (expList.length > 0) {
              itemizedExp = expList.map((item, idx) => ({
                id: `exp-${item.id || idx + 1}`,
                rawDate: parseDateToISO(item.expenseDate || item.date || item.Date),
                date: formatDate(item.expenseDate || item.date || item.Date),
                voucherNo: item.expenseNo || item.voucherNo || `EXP-${item.id}`,
                farm: item.farmName || item.farm || '—',
                crop: item.cropName || item.crop || '—',
                category: item.expenseCategory || item.categoryName || item.category || 'General',
                payee: item.supplier || item.vendorName || item.payee || 'Vendor',
                amount: Number(item.amount || item.Amount) || 0,
                paymentMode: item.paymentMode || item.PaymentMode || 'Cash',
                status: item.status || 'Paid'
              }));
            }
          } catch {
            // Preserve report aggregate response if itemized lookup fails
          }
        }

        if (itemizedExp.length > 0 && !hasNonOperating) {
          rowMode = 'itemized';
          rawRows = itemizedExp;
          applyClientFilters = {
            date: Boolean(filters.date),
            farm: !isAllOption(filters.farm),
            crop: false,
            paymentMode: !isAllOption(filters.paymentMode),
            category: !isAllOption(filters.category),
            status: false
          };
        } else {
          // Keep daily aggregate rows distinct from individual transaction vouchers
          const aggRows = res.data.rows || [];
          rowMode = 'aggregate';
          effectiveColumns = DAILY_EXPENSE_AGGREGATE_COLUMNS;
          rawRows = aggRows.map((item, idx) => ({
            id: `agg-exp-${item.periodKey || idx}`,
            rawDate: parseDateToISO(item.periodKey),
            date: formatDate(item.periodLabel || item.periodKey),
            rowType: 'Daily Summary',
            transactionCount: Number(item.totalTransactions) || 0,
            topCategory: item.topCategory || '—',
            operatingExpenses: Number(item.operatingExpenses) || 0,
            labourWages: Number(item.labourWages) || 0,
            machineryExpenses: Number(item.machineryExpenses) || 0,
            inputPurchases: Number(item.inputPurchases) || 0,
            loanInterest: Number(item.loanInterest) || 0,
            totalExpense: Number(item.totalExpense) || 0
          }));
        }
      }
    } else if (reportId === 'monthly-income') {
      const params = { page: 1, pageSize: 500 };
      const monthNum = parseMonthNumber(filters.month);
      if (monthNum) params.month = monthNum;
      applyYearOrFyParams(params, filters.year, false);
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/financial/monthly-income', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = PERIOD_INCOME_COLUMNS;
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: item.periodKey || idx + 1,
          period: item.periodLabel || item.periodKey,
          txnCount: Number(item.totalTransactions) || 0,
          cropSales: Number(item.cropSalesRevenue) || 0,
          otherIncome: Number(item.otherIncome) || 0,
          grossAmount: Number(item.grossAmount) || 0,
          totalIncome: Number(item.netAmount) || 0,
          topCrop: item.topCrop || '—',
          topFarm: item.topFarm || '—'
        }));
      }
    } else if (reportId === 'monthly-expense') {
      const params = { page: 1, pageSize: 500 };
      const monthNum = parseMonthNumber(filters.month);
      if (monthNum) params.month = monthNum;
      applyYearOrFyParams(params, filters.year, false);
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/financial/monthly-expense', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = PERIOD_EXPENSE_COLUMNS;
        let monthRows = res.data.rows || [];
        if (monthNum && !params.year && !params.fromDate) {
          monthRows = monthRows.filter((item) => Number(item.month) === monthNum);
          backendSummary = null;
        }
        rawRows = monthRows.map((item, idx) => ({
          id: item.periodKey || idx + 1,
          period: item.periodLabel || item.periodKey,
          voucherCount: Number(item.totalTransactions) || 0,
          inputsCost: Number(item.inputPurchases) || 0,
          labourCost: Number(item.labourWages) || 0,
          machineryCost: Number(item.machineryExpenses) || 0,
          overheadCost: Number(item.operatingExpenses) || 0,
          loanInterest: Number(item.loanInterest) || 0,
          totalExpense: Number(item.totalExpense) || 0,
          topCategory: item.topCategory || '—'
        }));
      }
    } else if (reportId === 'annual-income') {
      const params = { page: 1, pageSize: 500 };
      applyYearOrFyParams(params, filters.financialYear, false);
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/financial/annual-income', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = PERIOD_INCOME_COLUMNS;
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: item.periodKey || idx + 1,
          period: item.periodLabel || String(item.year || item.periodKey),
          txnCount: Number(item.totalTransactions) || 0,
          cropSales: Number(item.cropSalesRevenue) || 0,
          otherIncome: Number(item.otherIncome) || 0,
          grossAmount: Number(item.grossAmount) || 0,
          totalIncome: Number(item.netAmount) || 0,
          topCrop: item.topCrop || '—',
          topFarm: item.topFarm || '—'
        }));
      }
    } else if (reportId === 'annual-expense') {
      const params = { page: 1, pageSize: 500 };
      applyYearOrFyParams(params, filters.financialYear, false);
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/financial/annual-expense', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = PERIOD_EXPENSE_COLUMNS;
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: item.periodKey || idx + 1,
          period: item.periodLabel || String(item.year || item.periodKey),
          voucherCount: Number(item.totalTransactions) || 0,
          inputsCost: Number(item.inputPurchases) || 0,
          labourCost: Number(item.labourWages) || 0,
          machineryCost: Number(item.machineryExpenses) || 0,
          overheadCost: Number(item.operatingExpenses) || 0,
          loanInterest: Number(item.loanInterest) || 0,
          totalExpense: Number(item.totalExpense) || 0,
          topCategory: item.topCategory || '—'
        }));
      }
    } else if (reportId === 'pnl') {
      const params = {};
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/pnl', { params, signal });
      const data = res.data;
      if (data && (data.TotalRevenue !== undefined || data.totalRevenue !== undefined)) {
        isAuthoritativeBackend = true;
        backendSummary = data;
        const totalRev = Number(data.totalRevenue ?? data.TotalRevenue) || 0;
        const totalExp = Number(data.totalExpenses ?? data.TotalExpenses) || 0;
        const cropSales = Number(data.cropSalesRevenue ?? data.CropSalesRevenue) || 0;
        const otherInc = Number(data.otherFarmIncome ?? data.OtherFarmIncome) || 0;
        const opExp = Number(data.operatingExpenses ?? data.OperatingExpenses) || 0;
        const labour = Number(data.labourWages ?? data.LabourWages) || 0;
        const mach = Number(data.machineryExpenses ?? data.MachineryExpenses) || 0;
        const inp = Number(data.inputPurchases ?? data.InputPurchases) || 0;
        const interest = Number(data.loanInterestPaid ?? data.LoanInterestPaid) || 0;
        const netProfit = Number(data.netProfit ?? data.NetProfit) || 0;

        rawRows = [
          { id: 1, accountHead: 'Crop Sales Revenue (Direct Harvest Realizations)', category: 'Direct Revenue', revenue: cropSales, expense: 0, net: cropSales, margin: totalRev > 0 ? `${((cropSales / totalRev) * 100).toFixed(1)}%` : '0%' },
          { id: 2, accountHead: 'Other Farm Income (Milk, Animal, Subsidies, Rental)', category: 'Other Income', revenue: otherInc, expense: 0, net: otherInc, margin: totalRev > 0 ? `${((otherInc / totalRev) * 100).toFixed(1)}%` : '0%' },
          { id: 3, accountHead: 'General Farm Operating Expenses', category: 'Operating Expenses', revenue: 0, expense: opExp, net: -opExp, margin: totalExp > 0 ? `-${((opExp / totalExp) * 100).toFixed(1)}%` : '0%' },
          { id: 4, accountHead: 'Field Labour Wages & Muster Payroll', category: 'Labour Wages', revenue: 0, expense: labour, net: -labour, margin: totalExp > 0 ? `-${((labour / totalExp) * 100).toFixed(1)}%` : '0%' },
          { id: 5, accountHead: 'Machinery & Equipment Expenses', category: 'Machinery Costs', revenue: 0, expense: mach, net: -mach, margin: totalExp > 0 ? `-${((mach / totalExp) * 100).toFixed(1)}%` : '0%' },
          { id: 6, accountHead: 'Input Purchases (Seeds, Fertilizers, Pesticides)', category: 'Input Purchases', revenue: 0, expense: inp, net: -inp, margin: totalExp > 0 ? `-${((inp / totalExp) * 100).toFixed(1)}%` : '0%' },
          { id: 7, accountHead: 'Loan Interest & Penalties Paid', category: 'Finance Cost', revenue: 0, expense: interest, net: -interest, margin: totalExp > 0 ? `-${((interest / totalExp) * 100).toFixed(1)}%` : '0%' },
          { id: 8, accountHead: 'NET PROFIT / (LOSS) FOR PERIOD', category: 'Net Bottom Line', revenue: totalRev, expense: totalExp, net: netProfit, margin: totalRev > 0 ? `${((netProfit / totalRev) * 100).toFixed(1)}%` : '0%' }
        ];
      }
    } else if (reportId === 'cash-flow') {
      const params = {};
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;
      if (!isAllOption(filters.account)) params.paymentMode = filters.account;

      const res = await api.get('/api/Reports/cash-flow', { params, signal });
      const data = res.data;
      if (data) {
        isAuthoritativeBackend = true;
        backendSummary = data;
        cashFlowMeta = {
          monthlyCashFlow: Array.isArray(data.monthlyCashFlow || data.MonthlyCashFlow)
            ? (data.monthlyCashFlow || data.MonthlyCashFlow).map((m) => ({
                monthLabel: m.monthLabel || m.MonthLabel || `${m.month}/${m.year}`,
                inflow: Number(m.inflow ?? m.Inflow) || 0,
                outflow: Number(m.outflow ?? m.Outflow) || 0,
                netCashFlow: Number(m.netCashFlow ?? m.NetCashFlow) || 0
              }))
            : [],
          byPaymentMode: Array.isArray(data.byPaymentMode || data.ByPaymentMode)
            ? (data.byPaymentMode || data.ByPaymentMode).map((m) => ({
                paymentMode: m.paymentMode || m.PaymentMode || 'Other',
                inflow: Number(m.inflow ?? m.Inflow) || 0,
                outflow: Number(m.outflow ?? m.Outflow) || 0,
                netFlow: Number(m.netFlow ?? m.NetFlow) || 0
              }))
            : [],
          inflowSources: [
            { label: 'Sales Collections', amount: Number(data.salesCollectionsInflow ?? data.SalesCollectionsInflow) || 0 },
            { label: 'Finance Receipts', amount: Number(data.financeReceiptsInflow ?? data.FinanceReceiptsInflow) || 0 },
            { label: 'Farm Income Payments', amount: Number(data.incomePaymentsInflow ?? data.IncomePaymentsInflow) || 0 },
            { label: 'Loan Disbursements', amount: Number(data.loanDisbursementsInflow ?? data.LoanDisbursementsInflow) || 0 }
          ].filter((s) => s.amount > 0),
          outflowSources: [
            { label: 'Finance Payments', amount: Number(data.financePaymentsOutflow ?? data.FinancePaymentsOutflow) || 0 },
            { label: 'Expense Payments', amount: Number(data.expensePaymentsOutflow ?? data.ExpensePaymentsOutflow) || 0 },
            { label: 'Supplier Payments', amount: Number(data.supplierPaymentsOutflow ?? data.SupplierPaymentsOutflow) || 0 },
            { label: 'Purchase Payments', amount: Number(data.purchasePaymentsOutflow ?? data.PurchasePaymentsOutflow) || 0 },
            { label: 'Labour Wages', amount: Number(data.labourPaymentsOutflow ?? data.LabourPaymentsOutflow) || 0 },
            { label: 'Loan Repayments', amount: Number(data.loanPaymentsOutflow ?? data.LoanPaymentsOutflow) || 0 }
          ].filter((s) => s.amount > 0)
        };
        const receipts = data.recentReceipts || data.RecentReceipts || [];
        const payments = data.recentPayments || data.RecentPayments || [];
        const combined = [
          ...receipts.map((r, i) => ({
            id: `r-${r.source || r.Source || 'rec'}-${r.id ?? r.Id ?? i}-${i}`,
            rawDate: String(r.date || r.Date || ''),
            date: formatDate(r.date || r.Date),
            refNo: r.voucherNo || r.VoucherNo || r.receiptNo || r.ReceiptNo || `REC-${r.id || i + 1}`,
            description: `${r.source || r.Source || r.description || 'Receipt'} (${r.paymentMode || r.PaymentMode || 'Bank'})`,
            counterparty: r.party || r.Party || r.receivedFrom || r.ReceivedFrom || 'Payer',
            inflow: Number(r.amount ?? r.Amount) || 0,
            outflow: 0,
            balance: 0
          })),
          ...payments.map((p, i) => ({
            id: `p-${p.source || p.Source || 'pay'}-${p.id ?? p.Id ?? i}-${i}`,
            rawDate: String(p.date || p.Date || ''),
            date: formatDate(p.date || p.Date),
            refNo: p.voucherNo || p.VoucherNo || p.paymentNo || p.PaymentNo || `PAY-${p.id || i + 1}`,
            description: `${p.source || p.Source || p.description || 'Payment'} (${p.paymentMode || p.PaymentMode || 'Bank'})`,
            counterparty: p.party || p.Party || p.paidTo || p.PaidTo || 'Payee',
            inflow: 0,
            outflow: Number(p.amount ?? p.Amount) || 0,
            balance: 0
          }))
        ].sort((a, b) => b.rawDate.localeCompare(a.rawDate));
        let running = Number(data.netCashFlow ?? ((Number(data.totalCashInflow ?? data.TotalCashInflow) || 0) - (Number(data.totalCashOutflow ?? data.TotalCashOutflow) || 0)));
        rawRows = combined.map((c) => {
          c.balance = Math.round((running + Number.EPSILON) * 100) / 100;
          running = running - c.inflow + c.outflow;
          return c;
        });
      }
    } else if (reportId === 'receivables') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.buyer)) params.party = filters.buyer;
      if (!isAllOption(filters.status)) params.status = filters.status;

      const res = await api.get('/api/Reports/financial/receivables', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'invoiceNo', label: 'INVOICE NO', align: 'center', width: '130px' },
          { key: 'date', label: 'INVOICE DATE', align: 'center', width: '110px' },
          { key: 'buyer', label: 'BUYER / TRADER', align: 'left' },
          { key: 'farm', label: 'FARM', align: 'left' },
          { key: 'crop', label: 'CROP', align: 'left' },
          { key: 'totalAmount', label: 'INVOICE (₹)', align: 'center', isCurrency: true },
          { key: 'receivedAmount', label: 'COLLECTED (₹)', align: 'center', isCurrency: true },
          { key: 'outstanding', label: 'OUTSTANDING (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'agingDays', label: 'AGING', align: 'center', width: '130px' },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '120px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.referenceNo}-${idx}`,
          invoiceNo: item.referenceNo,
          date: formatDate(item.date),
          buyer: item.party || '—',
          farm: item.farm || '—',
          crop: item.crop || '—',
          totalAmount: Number(item.totalAmount) || 0,
          receivedAmount: Number(item.collectedAmount) || 0,
          outstanding: Number(item.balanceAmount) || 0,
          daysOutstanding: Number(item.daysOutstanding) || 0,
          agingDays: item.daysOutstanding > 0 ? `${item.daysOutstanding}d (${item.agingBucket})` : (item.agingBucket || 'Settled'),
          status: item.status || 'Pending'
        }));
      }
    } else if (reportId === 'payables') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.supplier)) params.party = filters.supplier;
      if (!isAllOption(filters.status)) params.status = filters.status;

      const res = await api.get('/api/Reports/financial/payables', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'billNo', label: 'REF / BILL NO', align: 'center', width: '130px' },
          { key: 'date', label: 'DATE', align: 'center', width: '110px' },
          { key: 'supplier', label: 'SUPPLIER / LENDER', align: 'left' },
          { key: 'category', label: 'SOURCE TYPE', align: 'center', width: '130px' },
          { key: 'totalAmount', label: 'TOTAL AMOUNT (₹)', align: 'center', isCurrency: true },
          { key: 'paidAmount', label: 'PAID (₹)', align: 'center', isCurrency: true },
          { key: 'outstanding', label: 'PAYABLE (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'agingDays', label: 'AGING', align: 'center', width: '130px' },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '125px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.referenceNo}-${idx}`,
          billNo: item.referenceNo,
          date: formatDate(item.date),
          supplier: item.party || '—',
          category: item.sourceType || '—',
          totalAmount: Number(item.totalAmount) || 0,
          paidAmount: Number(item.paidAmount) || 0,
          outstanding: Number(item.balanceAmount) || 0,
          daysPending: Number(item.daysPending) || 0,
          agingDays: `${item.daysPending || 0}d (${item.agingBucket || '0-30 days'})`,
          status: item.status || 'Pending'
        }));
      }
    } else if (reportId === 'crop-wise-income') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      applyYearOrFyParams(params, filters.year, false);

      const res = await api.get('/api/Reports/agriculture/crop-income', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'crop', label: 'CROP NAME', align: 'left' },
          { key: 'salesCount', label: 'SALES COUNT', align: 'center', width: '115px' },
          { key: 'quantitySold', label: 'QTY SOLD', align: 'center', width: '120px' },
          { key: 'salesRevenue', label: 'SALES REVENUE (₹)', align: 'center', isCurrency: true },
          { key: 'otherIncome', label: 'OTHER INCOME (₹)', align: 'center', isCurrency: true },
          { key: 'totalIncome', label: 'TOTAL INCOME (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'sharePercent', label: 'SHARE %', align: 'center', width: '100px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.crop}-${idx}`,
          crop: item.crop,
          salesCount: Number(item.salesCount) || 0,
          quantitySold: formatNumber(item.totalQuantitySold || 0),
          salesRevenue: Number(item.salesRevenue) || 0,
          otherIncome: Number(item.otherIncome) || 0,
          totalIncome: Number(item.totalIncome) || 0,
          sharePercent: `${item.sharePercent ?? 0}%`
        }));
      }
    } else if (reportId === 'crop-wise-expense') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (!isAllOption(filters.farm)) params.farm = filters.farm;

      const res = await api.get('/api/Reports/agriculture/crop-expense', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'crop', label: 'CROP NAME', align: 'left' },
          { key: 'operatingExpenses', label: 'OPERATING (₹)', align: 'center', isCurrency: true },
          { key: 'labourCost', label: 'LABOUR (₹)', align: 'center', isCurrency: true },
          { key: 'inputPurchases', label: 'INPUTS (₹)', align: 'center', isCurrency: true },
          { key: 'activityCost', label: 'ACTIVITY COST (₹)', align: 'center', isCurrency: true },
          { key: 'totalCost', label: 'TOTAL COST (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'sharePercent', label: 'SHARE %', align: 'center', width: '100px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.crop}-${idx}`,
          crop: item.crop,
          operatingExpenses: Number(item.operatingExpenses) || 0,
          labourCost: Number(item.labourCost) || 0,
          inputPurchases: Number(item.inputPurchases) || 0,
          activityCost: Number(item.activityCost) || 0,
          totalCost: Number(item.totalExpense) || 0,
          sharePercent: `${item.sharePercent ?? 0}%`
        }));
      }
    } else if (reportId === 'monthly-income') {
      const params = {};
      if (filters.year) params.year = filters.year;
      if (filters.farm && filters.farm !== 'All Farms') params.farm = filters.farm;
      const res = await api.get('/api/Reports/monthly-income', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        period: r.periodLabel || r.PeriodLabel || r.periodKey,
        txnCount: Number(r.totalTransactions ?? r.TotalTransactions) || 0,
        cropSales: Number(r.cropSalesIncome ?? r.CropSalesIncome) || 0,
        farmOps: Number(r.otherFarmIncome ?? r.OtherFarmIncome) || 0,
        subsidies: 0,
        rentalIncome: 0,
        totalIncome: Number(r.netIncome ?? r.NetIncome) || 0
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/monthly-income';
    } else if (reportId === 'annual-income') {
      const params = {};
      if (filters.farm && filters.farm !== 'All Farms') params.farm = filters.farm;
      const res = await api.get('/api/Reports/annual-income', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        fy: r.periodLabel || r.PeriodLabel || r.periodKey,
        q1: Number(r.cropSalesIncome ?? r.CropSalesIncome) || 0,
        q2: Number(r.otherFarmIncome ?? r.OtherFarmIncome) || 0,
        q3: 0,
        q4: 0,
        totalRevenue: Number(r.netIncome ?? r.NetIncome) || 0,
        growth: r.changePercent != null ? `${r.changePercent}%` : '—'
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/annual-income';
    } else if (reportId === 'monthly-expense') {
      const params = {};
      if (filters.year) params.year = filters.year;
      if (filters.farm && filters.farm !== 'All Farms') params.farm = filters.farm;
      const res = await api.get('/api/Reports/monthly-expense', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        period: r.periodLabel || r.PeriodLabel || r.periodKey,
        voucherCount: Number(r.totalTransactions ?? r.TotalTransactions) || 0,
        inputsCost: Number(r.inputPurchases ?? r.InputPurchases) || 0,
        labourCost: Number(r.labourWages ?? r.LabourWages) || 0,
        machineryCost: Number(r.machineryExpenses ?? r.MachineryExpenses) || 0,
        overheadCost: (Number(r.operatingExpenses ?? r.OperatingExpenses) || 0) + (Number(r.loanInterest ?? r.LoanInterest) || 0),
        totalExpense: Number(r.totalExpense ?? r.TotalExpense) || 0
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/monthly-expense';
    } else if (reportId === 'annual-expense') {
      const params = {};
      if (filters.farm && filters.farm !== 'All Farms') params.farm = filters.farm;
      const res = await api.get('/api/Reports/annual-expense', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        fy: r.periodLabel || r.PeriodLabel || r.periodKey,
        q1: Number(r.operatingExpenses ?? r.OperatingExpenses) || 0,
        q2: Number(r.labourWages ?? r.LabourWages) || 0,
        q3: Number(r.machineryExpenses ?? r.MachineryExpenses) || 0,
        q4: (Number(r.inputPurchases ?? r.InputPurchases) || 0) + (Number(r.loanInterest ?? r.LoanInterest) || 0),
        totalExpense: Number(r.totalExpense ?? r.TotalExpense) || 0,
        variance: r.changePercent != null ? `${r.changePercent}%` : '—'
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/annual-expense';
    } else if (reportId === 'receivables') {
      const params = {};
      if (filters.status && filters.status !== 'All Statuses') params.status = filters.status;
      const res = await api.get('/api/Reports/receivables', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        invoiceNo: r.referenceNo || r.ReferenceNo || `INV-${i + 1}`,
        date: formatDate(r.date || r.Date),
        buyer: r.party || r.Party || 'Buyer',
        dueDate: formatDate(r.date || r.Date),
        totalAmount: Number(r.totalAmount ?? r.TotalAmount) || 0,
        receivedAmount: Number(r.collectedAmount ?? r.CollectedAmount) || 0,
        outstanding: Number(r.balanceAmount ?? r.BalanceAmount) || 0,
        agingDays: `${r.daysOutstanding ?? r.DaysOutstanding ?? 0}d`,
        status: r.status || r.Status || 'Pending'
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/receivables';
    } else if (reportId === 'payables') {
      const params = {};
      if (filters.status && filters.status !== 'All Statuses') params.status = filters.status;
      const res = await api.get('/api/Reports/payables', { params, signal });
      const rows = res.data?.rows || res.data?.Rows || [];
      isAuthoritativeBackend = true;
      rawRows = rows.map((r, i) => ({
        id: i + 1,
        billNo: r.referenceNo || r.ReferenceNo || `BILL-${i + 1}`,
        date: formatDate(r.date || r.Date),
        supplier: r.party || r.Party || 'Supplier',
        category: r.sourceType || r.SourceType || 'Payable',
        dueDate: formatDate(r.date || r.Date),
        totalAmount: Number(r.totalAmount ?? r.TotalAmount) || 0,
        paidAmount: Number(r.paidAmount ?? r.PaidAmount) || 0,
        outstanding: Number(r.balanceAmount ?? r.BalanceAmount) || 0,
        agingDays: `${r.daysPending ?? r.DaysPending ?? 0}d`,
        status: r.status || r.Status || 'Pending'
      }));
      backendNotice = 'Live data from ASP.NET Core endpoint /api/Reports/payables';
    } else if (reportId === 'crop-wise-profit') {
      const params = {};
      if (!isAllOption(filters.crop)) params.crop = filters.crop;

      const res = await api.get('/api/Reports/agriculture/crop-profit', { params, signal });
      if (Array.isArray(res.data)) {
        isAuthoritativeBackend = true;
        rawRows = res.data.map((item, idx) => {
          const rev = Number(item.revenue ?? item.Revenue) || 0;
          const exp = Number(item.expenses ?? item.Expenses) || 0;
          const net = Number(item.netProfit ?? item.NetProfit) || 0;
          return {
            id: idx + 1,
            crop: item.crop || item.Crop || 'Unnamed Crop',
            acreage: item.areaAcres != null ? `${item.areaAcres}` : (item.acreage || '0'),
            revenue: rev,
            expenses: exp,
            netProfit: net,
            margin: `${item.profitMarginPercent ?? item.ProfitMarginPercent ?? 0}%`,
            roi: exp > 0 ? `${Math.round((net / exp) * 100)}%` : '—'
          };
        });
      }
    } else if (reportId === 'farm-wise-profit') {
      const params = {};
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      applyYearOrFyParams(params, filters.year, false);

      const res = await api.get('/api/Reports/agriculture/farm-profit', { params, signal });
      if (Array.isArray(res.data)) {
        isAuthoritativeBackend = true;
        effectiveColumns = [
          { key: 'farm', label: 'FARM NAME', align: 'left' },
          { key: 'acreage', label: 'AREA (ACRES)', align: 'center', width: '120px' },
          { key: 'salesRevenue', label: 'SALES REVENUE (₹)', align: 'center', isCurrency: true },
          { key: 'otherIncome', label: 'OTHER INCOME (₹)', align: 'center', isCurrency: true },
          { key: 'expenses', label: 'EXPENSES (₹)', align: 'center', isCurrency: true },
          { key: 'netProfit', label: 'NET PROFIT (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'margin', label: 'PROFIT MARGIN %', align: 'center', width: '130px' }
        ];
        rawRows = res.data.map((item, idx) => ({
          id: item.farmId || idx + 1,
          farm: item.farm || item.Farm || 'Farm Plot',
          acreage: item.areaAcres != null ? `${item.areaAcres} Acres` : '0 Acres',
          salesRevenue: Number(item.salesRevenue) || 0,
          otherIncome: Number(item.otherIncome) || 0,
          revenue: Number(item.revenue ?? item.Revenue) || 0,
          expenses: Number(item.expenses ?? item.Expenses) || 0,
          netProfit: Number(item.netProfit ?? item.NetProfit) || 0,
          margin: `${item.profitMarginPercent ?? item.ProfitMarginPercent ?? 0}%`
        }));
      }
    } else if (reportId === 'season-wise-profit') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.season)) params.season = filters.season;
      applyYearOrFyParams(params, filters.year, true);

      const res = await api.get('/api/Reports/agriculture/season-profit', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'season', label: 'SEASON', align: 'center', width: '120px' },
          { key: 'farmName', label: 'FARM', align: 'left' },
          { key: 'cropName', label: 'CROP', align: 'left' },
          { key: 'acreage', label: 'AREA (ACRES)', align: 'center', width: '115px' },
          { key: 'expectedRevenue', label: 'EXPECTED REV (₹)', align: 'center', isCurrency: true },
          { key: 'revenue', label: 'ACTUAL REV (₹)', align: 'center', isCurrency: true },
          { key: 'expenses', label: 'TOTAL COST (₹)', align: 'center', isCurrency: true },
          { key: 'netProfit', label: 'NET PROFIT (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '115px' }
        ];
        rawRows = (res.data.rows || []).map((item) => ({
          id: item.seasonId,
          season: item.seasonName,
          farmName: item.farmName || '—',
          cropName: item.cropName || '—',
          acreage: `${item.areaAcres ?? 0} Acres`,
          expectedRevenue: Number(item.expectedRevenue) || 0,
          revenue: Number(item.actualRevenue) || 0,
          expenses: Number(item.totalCost) || 0,
          netProfit: Number(item.netProfit) || 0,
          status: item.status || 'Active'
        }));
      }
    } else if (reportId === 'acre-wise-cost') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.crop)) params.crop = filters.crop;

      const res = await api.get('/api/Reports/agriculture/acre-cost', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'groupType', label: 'GROUP', align: 'center', width: '95px' },
          { key: 'name', label: 'FARM / CROP NAME', align: 'left' },
          { key: 'area', label: 'AREA (ACRES)', align: 'center', width: '115px' },
          { key: 'operatingCost', label: 'OPERATING (₹)', align: 'center', isCurrency: true },
          { key: 'labourCost', label: 'LABOUR (₹)', align: 'center', isCurrency: true },
          { key: 'inputCost', label: 'INPUTS (₹)', align: 'center', isCurrency: true },
          { key: 'activityCost', label: 'ACTIVITY (₹)', align: 'center', isCurrency: true },
          { key: 'totalCost', label: 'TOTAL COST (₹)', align: 'center', isCurrency: true },
          { key: 'costPerAcre', label: 'COST / ACRE (₹)', align: 'center', isCurrency: true, isHighlight: true }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.groupType}-${item.name}-${idx}`,
          groupType: item.groupType,
          name: item.name,
          area: item.areaAcres ?? 0,
          operatingCost: Number(item.operatingCost) || 0,
          labourCost: Number(item.labourCost) || 0,
          inputCost: Number(item.inputCost) || 0,
          activityCost: Number(item.activityCost) || 0,
          totalCost: Number(item.totalCost) || 0,
          costPerAcre: Number(item.costPerAcre) || 0
        }));
      }
    } else if (reportId === 'acre-wise-revenue') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.crop)) params.crop = filters.crop;

      const res = await api.get('/api/Reports/agriculture/acre-revenue', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'groupType', label: 'GROUP', align: 'center', width: '95px' },
          { key: 'name', label: 'FARM / CROP NAME', align: 'left' },
          { key: 'area', label: 'AREA (ACRES)', align: 'center', width: '115px' },
          { key: 'salesRevenue', label: 'SALES REV (₹)', align: 'center', isCurrency: true },
          { key: 'otherIncome', label: 'OTHER INCOME (₹)', align: 'center', isCurrency: true },
          { key: 'totalRevenue', label: 'TOTAL REVENUE (₹)', align: 'center', isCurrency: true },
          { key: 'revPerAcre', label: 'REV / ACRE (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'soldQuantity', label: 'SOLD QTY', align: 'center', width: '105px' },
          { key: 'yieldPerAcre', label: 'YIELD / ACRE', align: 'center', width: '110px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: `${item.groupType}-${item.name}-${idx}`,
          groupType: item.groupType,
          name: item.name,
          area: item.areaAcres ?? 0,
          salesRevenue: Number(item.salesRevenue) || 0,
          otherIncome: Number(item.otherIncome) || 0,
          totalRevenue: Number(item.totalRevenue) || 0,
          revPerAcre: Number(item.revenuePerAcre) || 0,
          soldQuantity: formatNumber(item.soldQuantity || 0),
          yieldPerAcre: item.yieldPerAcre ?? 0
        }));
      }
    } else if (reportId === 'yield-report') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.season)) params.season = filters.season;
      applyYearOrFyParams(params, filters.year, true);

      const res = await api.get('/api/Reports/agriculture/yield', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'season', label: 'SEASON', align: 'center', width: '115px' },
          { key: 'farm', label: 'FARM / PLOT', align: 'left' },
          { key: 'crop', label: 'CROP', align: 'left' },
          { key: 'area', label: 'AREA (ACRES)', align: 'center', width: '110px' },
          { key: 'unit', label: 'UNIT', align: 'center', width: '110px' },
          { key: 'expectedYield', label: 'EXPECTED YIELD', align: 'center', width: '130px' },
          { key: 'actualYield', label: 'ACTUAL YIELD', align: 'center', width: '125px' },
          { key: 'soldQuantity', label: 'SOLD QTY', align: 'center', width: '105px' },
          { key: 'yieldPerAcre', label: 'YIELD / ACRE', align: 'center', width: '115px', isHighlight: true },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '115px' }
        ];
        rawRows = (res.data.rows || []).map((item) => ({
          id: item.seasonId,
          season: item.seasonName,
          farm: item.farmName || '—',
          crop: item.cropName || '—',
          area: item.areaAcres ?? 0,
          unit: item.unit || 'Units',
          expectedYieldVal: Number(item.expectedYield) || 0,
          actualYieldVal: Number(item.actualYield) || 0,
          expectedYield: formatNumber(item.expectedYield || 0),
          actualYield: formatNumber(item.actualYield || 0),
          soldQuantity: formatNumber(item.soldQuantity || 0),
          yieldPerAcre: item.yieldPerAcre ?? 0,
          status: item.status || 'Active'
        }));
      }
    } else if (reportId === 'labour-cost-report') {
      const params = {};
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (!isAllOption(filters.activity)) params.category = filters.activity;
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/agriculture/labour-cost', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data;
        effectiveColumns = [
          { key: 'labourCode', label: 'CODE', align: 'center', width: '105px' },
          { key: 'labourName', label: 'WORKER NAME', align: 'left' },
          { key: 'dailyRate', label: 'DAILY RATE (₹)', align: 'center', isCurrency: true, width: '125px' },
          { key: 'attendanceDays', label: 'ATTENDANCE DAYS', align: 'center', width: '130px' },
          { key: 'totalUnitsWorked', label: 'UNITS WORKED', align: 'center', width: '120px' },
          { key: 'earnedWages', label: 'EARNED WAGES (₹)', align: 'center', isCurrency: true },
          { key: 'paidWages', label: 'PAID WAGES (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'balanceWages', label: 'BALANCE (₹)', align: 'center', isCurrency: true },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '110px' }
        ];
        rawRows = (res.data.byWorker || []).map((w) => ({
          id: w.labourId,
          labourCode: w.labourCode,
          labourName: w.labourName,
          dailyRate: Number(w.dailyRate) || 0,
          attendanceDays: Number(w.attendanceDays) || 0,
          totalUnitsWorked: Number(w.totalUnitsWorked) || 0,
          earnedWages: Number(w.earnedWages) || 0,
          paidWages: Number(w.paidWages) || 0,
          balanceWages: Number(w.balanceWages) || 0,
          status: w.status || 'Active'
        }));
      }
    } else if (reportId === 'input-cost-report') {
      const params = {};
      if (!isAllOption(filters.category)) params.category = filters.category;
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/agriculture/input-cost', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data;
        effectiveColumns = [
          { key: 'dimension', label: 'GROUPING', align: 'center', width: '120px' },
          { key: 'category', label: 'CATEGORY / ITEM / SUPPLIER', align: 'left' },
          { key: 'count', label: 'ENTRIES', align: 'center', width: '100px' },
          { key: 'amount', label: 'TOTAL COST (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'sharePercent', label: 'SHARE %', align: 'center', width: '100px' }
        ];
        const rowsCombined = [
          ...(res.data.byProduct || []).map((x, i) => ({ id: `p-${i}`, dimension: 'Product', category: x.category, count: x.count, amount: Number(x.amount) || 0, sharePercent: `${x.sharePercent ?? 0}%` })),
          ...(res.data.byCategory || []).map((x, i) => ({ id: `c-${i}`, dimension: 'Category', category: x.category, count: x.count, amount: Number(x.amount) || 0, sharePercent: `${x.sharePercent ?? 0}%` })),
          ...(res.data.byFarm || []).map((x, i) => ({ id: `f-${i}`, dimension: 'Farm', category: x.category, count: x.count, amount: Number(x.amount) || 0, sharePercent: `${x.sharePercent ?? 0}%` })),
          ...(res.data.byCrop || []).map((x, i) => ({ id: `cr-${i}`, dimension: 'Crop', category: x.category, count: x.count, amount: Number(x.amount) || 0, sharePercent: `${x.sharePercent ?? 0}%` }))
        ];
        rawRows = rowsCombined;
      }
    } else if (reportId === 'machinery-cost-report') {
      const params = {};
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/agriculture/machinery-cost', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data;
        effectiveColumns = [
          { key: 'machineCode', label: 'MACHINE ID', align: 'center', width: '110px' },
          { key: 'machineName', label: 'MACHINE NAME', align: 'left' },
          { key: 'type', label: 'TYPE', align: 'center', width: '130px' },
          { key: 'purchaseCost', label: 'PURCHASE COST (₹)', align: 'center', isCurrency: true },
          { key: 'currentValue', label: 'CURRENT VALUE (₹)', align: 'center', isCurrency: true },
          { key: 'expenseCount', label: 'EXPENSES', align: 'center', width: '100px' },
          { key: 'totalOperatingCost', label: 'OPERATING COST (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '150px' }
        ];
        rawRows = (res.data.byMachine || []).map((m, idx) => ({
          id: m.machineryId || idx + 1,
          machineCode: `MCH-${String(m.machineryId || idx + 1).padStart(3, '0')}`,
          machineName: m.machineName,
          type: m.machineType || '—',
          purchaseCost: Number(m.purchaseCost) || 0,
          currentValue: Number(m.currentValue) || 0,
          expenseCount: Number(m.expenseCount) || 0,
          totalOperatingCost: Number(m.totalOperatingCost) || 0,
          status: m.status || 'Active'
        }));
        if (!isAllOption(filters.machineType)) {
          rowMode = 'filtered-client';
          rawRows = rawRows.filter((r) => String(r.type || '').toLowerCase().includes(filters.machineType.toLowerCase()));
        }
      }
    } else if (reportId === 'stock-report') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.category)) params.category = filters.category;
      if (!isAllOption(filters.status)) params.status = filters.status;

      const res = await api.get('/api/Reports/inventory/stock', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'itemCode', label: 'ITEM CODE', align: 'center', width: '110px' },
          { key: 'itemName', label: 'PRODUCT / MATERIAL', align: 'left' },
          { key: 'category', label: 'CATEGORY', align: 'left' },
          { key: 'storageLocation', label: 'LOCATION', align: 'left' },
          { key: 'unit', label: 'UNIT', align: 'center', width: '90px' },
          { key: 'availableQty', label: 'AVAILABLE QTY', align: 'center', width: '120px' },
          { key: 'reorderLevel', label: 'MIN LEVEL', align: 'center', width: '100px' },
          { key: 'unitPrice', label: 'UNIT RATE (₹)', align: 'center', isCurrency: true, width: '120px' },
          { key: 'valuation', label: 'VALUATION (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'status', label: 'STATUS', align: 'center', isBadge: true, width: '115px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: item.inventoryId || idx + 1,
          itemCode: item.productCode || `PRD-${item.productId || idx + 1}`,
          itemName: item.productName || 'Material Item',
          category: item.categoryName || 'General',
          storageLocation: item.storageLocation || 'Main Store',
          unit: item.unit || 'Units',
          availableQty: item.availableStock ?? item.currentStock ?? 0,
          reorderLevel: item.reorderLevel ?? 0,
          unitPrice: Number(item.standardCost) || 0,
          valuation: Number(item.stockValue) || 0,
          status: item.stockStatus || 'In Stock'
        }));
      }
    } else if (reportId === 'stock-ledger') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.product)) params.search = filters.product;
      if (!isAllOption(filters.movementType)) {
        params.transactionType = filters.movementType.replace(/\s*\(.*?\)/g, '').replace(/\s+/g, '');
      }
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/inventory/stock-ledger', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'date', label: 'DATE', align: 'center', width: '110px' },
          { key: 'product', label: 'MATERIAL NAME', align: 'left' },
          { key: 'movementType', label: 'TYPE', align: 'center', width: '115px' },
          { key: 'refNo', label: 'REFERENCE', align: 'center', width: '130px' },
          { key: 'qty', label: 'QUANTITY', align: 'center', width: '105px' },
          { key: 'unitPrice', label: 'UNIT PRICE (₹)', align: 'center', isCurrency: true },
          { key: 'totalValue', label: 'TOTAL VALUE (₹)', align: 'center', isCurrency: true },
          { key: 'closingQty', label: 'CLOSING BAL', align: 'center', width: '115px', isHighlight: true },
          { key: 'remarks', label: 'LOCATION / NOTES', align: 'left' }
        ];
        rawRows = (res.data.rows || []).map((item) => ({
          id: item.id,
          date: formatDate(item.transactionDate),
          product: item.productName || item.productCode || '—',
          movementType: item.transactionType || '—',
          refNo: item.referenceNumber || item.referenceType || '—',
          qty: `${item.quantity ?? 0} ${item.unit || ''}`.trim(),
          unitPrice: Number(item.unitPrice) || 0,
          totalValue: Number(item.totalValue) || 0,
          closingQty: `${item.balanceAfterTransaction ?? 0} ${item.unit || ''}`.trim(),
          remarks: [item.storageLocation, item.notes].filter(Boolean).join(' • ') || '—'
        }));
      }
    } else if (reportId === 'purchase-report') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.supplier)) params.party = filters.supplier;
      if (!isAllOption(filters.category)) params.search = filters.category;
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/inventory/purchases', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'date', label: 'PURCHASE DATE', align: 'center', width: '120px' },
          { key: 'poNo', label: 'PO / BILL NO', align: 'center', width: '130px' },
          { key: 'supplier', label: 'SUPPLIER NAME', align: 'left' },
          { key: 'item', label: 'ITEMS SUMMARY', align: 'left' },
          { key: 'itemCount', label: 'ITEMS', align: 'center', width: '80px' },
          { key: 'totalAmount', label: 'TOTAL AMOUNT (₹)', align: 'center', isCurrency: true, isHighlight: true },
          { key: 'paidAmount', label: 'PAID (₹)', align: 'center', isCurrency: true },
          { key: 'balanceAmount', label: 'BALANCE (₹)', align: 'center', isCurrency: true },
          { key: 'paymentStatus', label: 'STATUS', align: 'center', isBadge: true, width: '115px' }
        ];
        rawRows = (res.data.rows || []).map((item) => ({
          id: item.id,
          date: formatDate(item.purchaseDate),
          poNo: item.purchaseNo,
          supplier: item.supplierName || '—',
          item: item.itemsSummary || '—',
          itemCount: item.itemCount ?? 0,
          totalAmount: Number(item.totalAmount) || 0,
          paidAmount: Number(item.paidAmount) || 0,
          balanceAmount: Number(item.balanceAmount) || 0,
          paymentStatus: item.paymentStatus || 'Pending'
        }));
      }
    } else if (reportId === 'consumption-report') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.farm)) params.farm = filters.farm;
      if (!isAllOption(filters.crop)) params.crop = filters.crop;
      if (!isAllOption(filters.category)) params.category = filters.category;
      if (filters.fromDate) params.fromDate = `${filters.fromDate}T00:00:00`;
      if (filters.toDate) params.toDate = `${filters.toDate}T23:59:59`;

      const res = await api.get('/api/Reports/inventory/consumption', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'date', label: 'ISSUE DATE', align: 'center', width: '110px' },
          { key: 'issueNo', label: 'REFERENCE', align: 'center', width: '120px' },
          { key: 'farm', label: 'DESTINATION FARM', align: 'left' },
          { key: 'crop', label: 'TARGET CROP', align: 'left' },
          { key: 'item', label: 'MATERIAL ISSUED', align: 'left' },
          { key: 'qty', label: 'QUANTITY', align: 'center', width: '110px' },
          { key: 'costRate', label: 'COST RATE (₹)', align: 'center', isCurrency: true, width: '120px' },
          { key: 'totalValue', label: 'TOTAL VALUE (₹)', align: 'center', isCurrency: true, isHighlight: true }
        ];
        rawRows = (res.data.rows || []).map((item) => ({
          id: item.transactionId,
          date: formatDate(item.date),
          issueNo: item.referenceNumber || `ISS-${item.transactionId}`,
          farm: item.farm || item.storageLocation || '—',
          crop: item.crop || '—',
          item: item.productName || '—',
          qty: `${item.consumedQuantity ?? 0} ${item.unit || ''}`.trim(),
          costRate: Number(item.unitCost) || 0,
          totalValue: Number(item.totalValue) || 0
        }));
      }
    } else if (reportId === 'low-stock') {
      const params = { page: 1, pageSize: 500 };
      if (!isAllOption(filters.category)) params.category = filters.category;
      if (!isAllOption(filters.severity)) {
        params.status = filters.severity.replace(/\s*\(.*?\)/g, '').trim();
      }

      const res = await api.get('/api/Reports/inventory/low-stock', { params, signal });
      if (res && res.data) {
        isAuthoritativeBackend = true;
        backendSummary = res.data.summary || null;
        effectiveColumns = [
          { key: 'itemCode', label: 'ITEM CODE', align: 'center', width: '110px' },
          { key: 'itemName', label: 'PRODUCT / MATERIAL', align: 'left' },
          { key: 'category', label: 'CATEGORY', align: 'left' },
          { key: 'availableQty', label: 'CURRENT STOCK', align: 'center', width: '130px' },
          { key: 'reorderLevel', label: 'MIN REORDER', align: 'center', width: '120px' },
          { key: 'deficit', label: 'DEFICIT QTY', align: 'center', width: '120px' },
          { key: 'estimatedReorderCost', label: 'REORDER COST (₹)', align: 'center', isCurrency: true },
          { key: 'status', label: 'URGENCY', align: 'center', isBadge: true, width: '125px' }
        ];
        rawRows = (res.data.rows || []).map((item, idx) => ({
          id: item.productId || idx + 1,
          itemCode: item.productCode || `PRD-${idx + 1}`,
          itemName: item.productName || 'Material Item',
          category: item.categoryName || 'General',
          availableQty: `${item.currentStock ?? 0} ${item.unit || 'Units'}`.trim(),
          reorderLevel: `${item.reorderLevel ?? 0} ${item.unit || 'Units'}`.trim(),
          deficit: `${item.deficitQuantity ?? 0} ${item.unit || 'Units'}`.trim(),
          estimatedReorderCost: Number(item.estimatedReorderCost) || 0,
          status: item.severity || 'Low Stock'
        }));
      }
    }
  } catch (apiError) {
    if (apiError.name === 'CanceledError' || apiError.name === 'AbortError') {
      throw apiError;
    }
    if (!isDevPreviewEnabled) {
      throw apiError;
    }
    console.warn(`[Reports API] Fallback activated for ${reportId}:`, apiError.message || apiError);
  }

  // 2. Fallback to development sample ONLY if dev preview is explicitly enabled and backend is not authoritative
  if (!isAuthoritativeBackend && isDevPreviewEnabled) {
    const sampleRows = generateSampleRows(reportId, filters);
    const sampleDateCols = effectiveColumns.filter(isFullDateColumn);
    rawRows = sampleRows.map((row) => {
      if (sampleDateCols.length === 0) return row;
      const next = { ...row };
      sampleDateCols.forEach((col) => {
        if (next[col.key]) next[col.key] = formatDate(next[col.key]);
      });
      return next;
    });
    backendNotice = `Showing development records for ${catalogEntry.name}. (API: ${catalogEntry.endpoint})`;
    applyClientFilters = {
      date: Boolean(filters.date),
      farm: !isAllOption(filters.farm),
      crop: !isAllOption(filters.crop),
      paymentMode: !isAllOption(filters.paymentMode),
      category: !isAllOption(filters.category),
      status: !isAllOption(filters.status)
    };
  } else {
    rawRows = rawRows || [];
    backendNotice = '';
  }

  // 3. Client-side Multi-filter Processing (only where backend doesn't already filter or on itemized sub-queries)
  let filteredRows = [...rawRows];

  if (applyClientFilters.date && filters.date) {
    filteredRows = filteredRows.filter((r) => {
      if (r.rawDate) return r.rawDate.slice(0, 10) === filters.date;
      return String(formatDate(r.date) || '').includes(formatDate(filters.date));
    });
  }
  if (applyClientFilters.farm && !isAllOption(filters.farm)) {
    filteredRows = filteredRows.filter((r) =>
      String(r.farm || '').toLowerCase().includes(filters.farm.toLowerCase())
    );
  }
  if (applyClientFilters.crop && !isAllOption(filters.crop)) {
    filteredRows = filteredRows.filter((r) =>
      String(r.crop || '').toLowerCase().includes(filters.crop.toLowerCase())
    );
  }
  if (applyClientFilters.paymentMode && !isAllOption(filters.paymentMode)) {
    const modeQuery = filters.paymentMode.toLowerCase();
    filteredRows = filteredRows.filter((r) => {
      const modeMatches = String(r.paymentMode || '').toLowerCase().includes(modeQuery);
      const statusMatches = String(r.status || '').toLowerCase() === modeQuery;
      return modeMatches || statusMatches;
    });
  }
  if (applyClientFilters.category && !isAllOption(filters.category)) {
    filteredRows = filteredRows.filter((r) =>
      String(r.category || '').toLowerCase().includes(filters.category.toLowerCase())
    );
  }
  if (applyClientFilters.status && !isAllOption(filters.status)) {
    filteredRows = filteredRows.filter((r) =>
      String(r.status || '').toLowerCase() === filters.status.toLowerCase()
    );
  }

  // Aging bucket filter for receivables & payables
  if ((reportId === 'receivables' || reportId === 'payables') && !isAllOption(filters.aging)) {
    const aging = filters.aging;
    const daysKey = reportId === 'receivables' ? 'daysOutstanding' : 'daysPending';
    filteredRows = filteredRows.filter((r) => {
      const days = Number(r[daysKey]) || 0;
      const bal = Number(r.outstanding) || 0;
      if (bal <= 0) return false;
      if (aging.includes('< 15')) return days < 15;
      if (aging.includes('15–30') || aging.includes('15-30')) return days >= 15 && days <= 30;
      if (aging.includes('< 30')) return days <= 30;
      if (aging.includes('30–60') || aging.includes('31–60') || aging.includes('30-60') || aging.includes('31-60')) return days > 30 && days <= 60;
      if (aging.includes('61–90') || aging.includes('61-90')) return days > 60 && days <= 90;
      if (aging.includes('> 60')) return days > 60;
      if (aging.includes('> 90')) return days > 90;
      return true;
    });
  }

  // Authoritative Totals (Calculated from ALL matching filtered rows or authoritative backend summary)
  const summaryCards = computeSummaryCards(reportId, filteredRows, backendSummary, rowMode);

  // Pagination Slice
  const totalCount = filteredRows.length;
  const page = Math.max(1, Number(pagination.page) || 1);
  const pageSize = Math.max(1, Number(pagination.pageSize) || 10);
  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const startIndex = (page - 1) * pageSize;
  const paginatedRows = filteredRows.slice(startIndex, startIndex + pageSize);

  return {
    reportId,
    reportName: catalogEntry.name,
    columns: effectiveColumns,
    rowMode,
    totalTransactions: backendSummary?.totalTransactions !== undefined ? Number(backendSummary.totalTransactions) : undefined,
    summaryCards,
    rows: paginatedRows,
    allFilteredRows: filteredRows,
    totalCount,
    page,
    pageSize,
    totalPages,
    isAuthoritativeBackend,
    backendNotice,
    cashFlowMeta
  };
}

// ── Export to CSV Helper ────────────────────────────────────────────────────
export function exportReportToCSV(reportName, columns, rows, customFilename) {
  if (!rows || rows.length === 0) {
    throw new Error('No data available to export.');
  }

  // 1. Column Headers
  const headers = columns.map((c) => `"${(c.label || '').replace(/"/g, '""')}"`).join(',');

  // 2. Data Lines
  const lines = rows.map((row) =>
    columns
      .map((col) => {
        let val = row[col.key];
        if (col.isCurrency) {
          val = formatINR(val);
        } else if (isFullDateColumn(col)) {
          val = val ? formatDateDDMMYYYY(val) : '—';
        } else if (val === undefined || val === null || val === '') {
          val = '—';
        }
        // Properly escape double quotes by doubling them
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(',')
  );

  // 3. Prepend UTF-8 BOM (\uFEFF) for Microsoft Excel compatibility
  const csvString = '\uFEFF' + [headers, ...lines].join('\r\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  const dateStr = getTodayIST();
  const filename = customFilename || `${reportName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${dateStr}.csv`;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
