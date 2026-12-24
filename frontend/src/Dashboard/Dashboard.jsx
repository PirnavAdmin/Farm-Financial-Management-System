import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { labourService } from '../services/labourService';
import { cropService } from '../services/cropService';
import WorkDateInput from '../Agriculture/Labour Attendance/WorkDateInput.jsx';
import { formatDateDDMMYYYY, parseCalendarDate } from '../utils/cropSeasonTimeline';
import api, { BUSINESS_API_BASE_URL } from '../services/api';
import { extractDocumentText, parseImportedDocument } from '../services/documentImportService';
import {
  createIncome,
  listIncome,
  listIncomeCategories,
  listIncomeCrops,
  listIncomeFarmers,
} from '../Finance/Income/incomeService';
import {
  buildExpensePayload,
  createExpense,
  listExpenses,
  listExpenseCategories,
  listExpenseCrops,
  listExpenseFarmers,
} from '../Finance/Expenses/expenseService';

async function generateDocumentFingerprint(file, text) {
  const identity = `${file.name.toLowerCase()}|${file.size}|${String(text || '').replace(/\s+/g, ' ').trim().toLowerCase()}`
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity))
    return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')
  }
  return `${file.name.toLower()}-${file.size}-${String(text || '').length}`
}
import {
  loadCompleteDashboard,
  buildDashboardWidgets,
  formatINR
} from '../services/dashboardService';
import {
  farmerService,
  getFarmerProfileSelectionId,
  resolveCurrentFarmerProfile,
} from '../services/farmerService'
import {
  TrendingUpIcon,
  TrendingDownIcon,
  ChartNoAxesCombinedIcon,
  WalletIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  LandmarkIcon,
  LandPlotIcon,
  MapIcon,
  SproutIcon,
  ShoppingBagIcon,
  WalletCardsIcon,
  ReceiptIcon,
  UsersIcon,
  PackageIcon,
  TractorIcon,
  CalendarIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  ArrowRightIcon
} from './DashboardIcons';
import './Dashboard.css';
import { useLocalization } from '../LocalizationContext.jsx'

export default function Dashboard({ onNavigate, userName, profileEmail }) {
  const { t } = useLocalization()
  const [txFilter, setTxFilter] = useState('All');
  const [selectedSeason, setSelectedSeason] = useState('Kharif 2025');
  const [showSeasonDropdown, setShowSeasonDropdown] = useState(false);
  const seasonDropdownRef = useRef(null);

  // Loading & error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Financial summary primary cards
  const [financialCards, setFinancialCards] = useState({
    totalIncome: '₹ 0',
    totalExpense: '₹ 0',
    netProfit: '₹ 0',
    marginText: '0.0% operating margin',
    operatingMargin: '100.0',
    rawIncome: 0,
    rawExpense: 0,
    rawProfit: 0,
    loansFinance: '₹ 0'
  });

  // KPI Widgets (includes 12 standard + loans-finance)
  const [widgets, setWidgets] = useState(() => buildDashboardWidgets({}));

  // Analytical Charts
  const [cropProfitData, setCropProfitData] = useState([]);
  const [cropMetric, setCropMetric] = useState('area'); // 'area' or 'profit'

  // Operational Panels Data
  const [activeCrops, setActiveCrops] = useState([]);
  const [upcomingPayments, setUpcomingPayments] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [profileFarmArea, setProfileFarmArea] = useState(null)
  const [profileFarmAreaError, setProfileFarmAreaError] = useState('')
  const [masterCultivatedAcres, setMasterCultivatedAcres] = useState(null)
  const [labourOptions, setLabourOptions] = useState([])
  const [workTypeOptions, setWorkTypeOptions] = useState([])
  const [labourSheet, setLabourSheet] = useState({
    date: new Date().toISOString().split('T')[0],
    labourId: '',
    workType: 'Land Preparation',
    unitsWorked: 1,
    rate: 500,
  })
  const [labourSheetMessage, setLabourSheetMessage] = useState('')
  const [labourSaving, setLabourSaving] = useState(false)
  const [dashboardDocuments, setDashboardDocuments] = useState([])
  const [documentImportPreview, setDocumentImportPreview] = useState([])
  const [documentImportPreviewOpen, setDocumentImportPreviewOpen] = useState(false)
  const [documentImportLoading, setDocumentImportLoading] = useState(false)
  const [documentImportMessage, setDocumentImportMessage] = useState('')
  const dashboardUploadRef = useRef(null)

  /**
   * Fetch all dashboard data from backend API
   */
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await loadCompleteDashboard();

      setFinancialCards(data.financialCards);
      setWidgets(data.widgets);
      setCropProfitData(data.cropProfitData || []);
      setActiveCrops(data.activeCrops);
      setUpcomingPayments(data.upcomingPayments);
      setRecentTransactions(data.recentTransactions);
      setLowStockItems(data.lowStockItems);

      try {
        const [farmsRes, cropsRes] = await Promise.allSettled([
          api.get('/api/Farms', { baseURL: BUSINESS_API_BASE_URL }),
          cropService.getCrops(),
        ])

        const convertToAcres = (area, unit = 'Acres') => {
          const val = Number(area) || 0
          if (val <= 0) return 0
          const u = String(unit || '').toLowerCase()
          if (u.includes('hectare') || u === 'ha') return val * 2.47105
          if (u.includes('cent')) return val / 100
          if (u.includes('gunta')) return val / 40
          return val
        }

        let farmsTotal = 0
        if (farmsRes.status === 'fulfilled') {
          const raw = farmsRes.value?.data?.data ?? farmsRes.value?.data
          const farmList = Array.isArray(raw)
            ? raw
            : raw?.items || raw?.results || raw?.records || raw?.farms || raw?.data || []
          if (Array.isArray(farmList) && farmList.length > 0) {
            farmsTotal = farmList.reduce((sum, f) => {
              const status = String(f?.status ?? f?.statusName ?? (f?.isActive === false ? 'Inactive' : 'Active')).toLowerCase()
              if (status === 'inactive') return sum
              const land = f?.landDetails || f?.primaryLandParcel || f?.land || f
              const area = land?.landArea ?? land?.area ?? land?.areaValue ?? f?.landArea ?? 0
              const unit = land?.areaUnit ?? land?.areaUnitName ?? land?.unit ?? f?.areaUnit ?? 'Acres'
              return sum + convertToAcres(area, unit)
            }, 0)
          }
        }

        let cropsTotal = 0
        if (cropsRes.status === 'fulfilled' && Array.isArray(cropsRes.value)) {
          cropsTotal = cropsRes.value.reduce((sum, c) => {
            if (String(c?.status || 'Active').toLowerCase() === 'inactive') return sum
            return sum + (Number(c?.cultivatedArea) || 0)
          }, 0)
        }

        const resolvedAcres = farmsTotal > 0 ? farmsTotal : cropsTotal
        setMasterCultivatedAcres(resolvedAcres > 0 ? Math.round(resolvedAcres * 100) / 100 : null)
      } catch (masterLandError) {
        console.warn('[Dashboard] Could not compute cultivated land from Masters:', masterLandError)
      }

      try {
        const farmers = await farmerService.getFarmers()
        const selectedProfileId = getFarmerProfileSelectionId(profileEmail, userName)
        const currentFarmer = resolveCurrentFarmerProfile(
          farmers,
          profileEmail,
          userName,
          selectedProfileId
        )
        const area = Number(currentFarmer?.totalLand ?? 0)
        if (!Number.isFinite(area) || area < 0) {
          throw new Error('The linked farmer profile has an invalid total land value.')
        }
        setProfileFarmArea(area)
        setProfileFarmAreaError('')
      } catch (profileError) {
        console.error('[Dashboard] Could not load the linked farmer profile area:', profileError)
        setProfileFarmArea(null)
        setProfileFarmAreaError(profileError.message || 'Unable to load the linked farmer profile area.')
      }
    } catch (err) {
      console.error('[Dashboard] Error fetching backend data:', err);
      setError(err.message || 'Unable to load real-time dashboard data');
    } finally {
      setLoading(false);
    }
  }, [profileEmail, userName]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    const loadLabourOptions = async () => {
      try {
        const [labours, workTypes] = await Promise.all([
          labourService.getLabours(),
          labourService.getWorkTypes(),
        ])
        setLabourOptions((labours || []).filter(labour => labour.status !== 'Inactive'))
        setWorkTypeOptions((workTypes || []).filter(workType => workType.status !== 'Inactive'))
      } catch (labourError) {
        console.error('[Dashboard] Could not load labour options:', labourError)
      }
    }

    loadLabourOptions()
    window.addEventListener('agriman:labours-updated', loadLabourOptions)

    try {
      const savedDocuments = JSON.parse(localStorage.getItem('agriman_dashboard_documents') || '[]')
      if (Array.isArray(savedDocuments)) setDashboardDocuments(savedDocuments)
    } catch (documentError) {
      console.warn('[Dashboard] Could not load dashboard documents:', documentError)
    }

    return () => {
      window.removeEventListener('agriman:labours-updated', loadLabourOptions)
    }
  }, [])

  const handleLabourSheetChange = (field, value) => {
    setLabourSheetMessage('')
    setLabourSheet(current => {
      const next = { ...current, [field]: value }
      if (field === 'labourId') {
        const labour = labourOptions.find(item => String(item.id) === String(value))
        if (labour) next.rate = Number(labour.dailyRate) || next.rate
      }
      if (field === 'workType') {
        const workType = workTypeOptions.find(item => item.workTypeName === value)
        if (workType) next.rate = Number(workType.defaultRate) || next.rate
      }
      return next
    })
  }

  const saveLabourSheetEntry = async () => {
    if (!labourSheet.date) {
      setLabourSheetMessage('Please select a work date.')
      return
    }
    if (!parseCalendarDate(labourSheet.date)) {
      setLabourSheetMessage('Please enter a valid work date in DD-MM-YYYY format.')
      return
    }
    if (!labourSheet.labourId) {
      setLabourSheetMessage('Please select a labourer.')
      return
    }

    const labour = labourOptions.find(item => String(item.id) === String(labourSheet.labourId))
    const unitsWorked = Number(labourSheet.unitsWorked)
    const rate = Number(labourSheet.rate)
    if (!Number.isFinite(unitsWorked) || unitsWorked <= 0 || !Number.isFinite(rate) || rate < 0) {
      setLabourSheetMessage('Enter valid units and rate.')
      return
    }

    setLabourSaving(true)
    try {
      const totalAmount = Math.round(unitsWorked * rate * 100) / 100
      await labourService.createAttendance({
        date: labourSheet.date,
        labourId: Number(labourSheet.labourId),
        labourName: labour?.labourName || 'Unknown Labourer',
        farmName: 'Farm 1 (South Block)',
        cropName: 'General Farm Work',
        workType: labourSheet.workType,
        workBasis: 'Days',
        unitsWorked,
        rate,
        amount: totalAmount,
        notes: 'Added from Dashboard Daily Labour Update',
      })
      await fetchDashboardData()
      setLabourSheet(current => ({ ...current, labourId: '', unitsWorked: 1 }))
      setLabourSheetMessage(`Saved for ${formatDateDDMMYYYY(labourSheet.date)} (₹ ${totalAmount.toLocaleString('en-IN')}). Added to Labour Attendance.`)
    } catch (saveError) {
      setLabourSheetMessage(saveError.message || 'Could not save the labour update.')
    } finally {
      setLabourSaving(false)
    }
  }

  const markDuplicateImports = async (previews) => {
    let savedFingerprints = []
    try {
      savedFingerprints = JSON.parse(localStorage.getItem('agriman_document_import_fingerprints') || '[]')
    } catch {
      savedFingerprints = []
    }

    let existingIncomes = []
    let existingExpenses = []
    let existingAttendance = []
    try {
      existingIncomes = await listIncome({ pageSize: 500 })
    } catch {}
    try {
      const expenseResponse = await listExpenses({ pageSize: 500 })
      existingExpenses = Array.isArray(expenseResponse)
        ? expenseResponse
        : (Array.isArray(expenseResponse?.data) ? expenseResponse.data : [])
    } catch {}
    try {
      existingAttendance = await labourService.getAttendance()
    } catch {}

    for (const preview of previews) {
      if (preview.fingerprint && savedFingerprints.includes(preview.fingerprint)) {
        preview.status = 'Already exists'
        preview.selected = false
        continue
      }

      const normalizedDate = preview.date
      const normalizedAmount = Number(preview.amount) || 0
      if (preview.recordType === 'income') {
        const duplicate = existingIncomes.some(record =>
          String(record.incomeDate || '').slice(0, 10) === normalizedDate &&
          Number(record.amount ?? record.netAmount ?? 0) === normalizedAmount &&
          (!preview.cropName || String(record.crop || '').toLowerCase() === preview.cropName.toLowerCase())
        )
        if (duplicate) {
          preview.status = 'Already exists'
          preview.selected = false
        }
      } else if (preview.recordType === 'expense') {
        const duplicate = existingExpenses.some(record =>
          String(record.expenseDate || record.expenseDateRaw || '').slice(0, 10) === normalizedDate &&
          Number(record.amount ?? record.totalAmount ?? 0) === normalizedAmount &&
          (!preview.cropName || String(record.crop || '').toLowerCase() === preview.cropName.toLowerCase())
        )
        if (duplicate) {
          preview.status = 'Already exists'
          preview.selected = false
        }
      } else if (preview.recordType === 'labour') {
        const duplicate = existingAttendance.some(record =>
          String(record.date || '').slice(0, 10) === normalizedDate &&
          String(record.labourName || '').toLowerCase() === preview.labourName.toLowerCase() &&
          String(record.workType || '').toLowerCase() === preview.workType.toLowerCase()
        )
        if (duplicate) {
          preview.status = 'Already exists'
          preview.selected = false
        }
      }
    }
  }

  const updateDocumentImportPreview = (index, field, value) => {
    setDocumentImportPreview(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value, status: 'New' } : item
    )))
  }

  const saveDocumentImports = async (importsOverride = null) => {
    const importsToSave = (importsOverride || documentImportPreview).filter(item => item.selected)
    if (!importsToSave.length) {
      setDocumentImportMessage('Select at least one new record to save.')
      return
    }

    setDocumentImportLoading(true)
    setDocumentImportMessage('')
    let importedCount = 0
    const savedFingerprints = (() => {
      try {
        return JSON.parse(localStorage.getItem('agriman_document_import_fingerprints') || '[]')
      } catch {
        return []
      }
    })()

    for (const item of importsToSave) {
      if (item.status === 'Already exists') continue
      if (item.recordType === 'review') {
        item.status = item.error || 'Needs review'
        continue
      }

      try {
        if (item.cropName) {
          const crops = await cropService.getCrops()
          const existingCrop = crops.find(crop =>
            String(crop.cropName || '').trim().toLowerCase() === item.cropName.trim().toLowerCase()
          )
          if (!existingCrop) {
            await cropService.createCrop({
              cropName: item.cropName.trim(),
              cropType: 'Field Crop',
              defaultUnit: 'Quintals',
              status: 'Active',
            })
          }
        }

        if (item.recordType === 'income') {
          const [categories, farmers, crops] = await Promise.all([
            listIncomeCategories(),
            listIncomeFarmers(),
            listIncomeCrops(),
          ])
          const category = categories.find(record =>
            /(sale|harvest|crop|produce)/i.test(record.name)
          ) || categories[0]
          if (!category) throw new Error('No Income category is available.')
          const cropName = item.cropName || crops[0]?.name || ''
          const quantity = Number(item.quantity) > 0 ? Number(item.quantity) : 1
          const rate = Number(item.rate) > 0
            ? Number(item.rate)
            : (Number(item.amount) > 0 ? Number(item.amount) : 1)
          await createIncome({
            incomeDate: item.date || new Date().toISOString().slice(0, 10),
            incomeType: category.name,
            incomeSource: 'Harvest Crop Sales',
            farmer: farmers[0]?.name || '',
            farm: '',
            fieldParcel: '',
            crop: cropName,
            season: 'Annual / Perennial',
            quantity,
            unit: 'quintal',
            rate,
            discount: '0',
            otherCharges: '0',
            buyer: '',
            expectedCollectionDate: '',
            paymentTerms: 'Immediate / Cash on Delivery',
            amountReceived: '',
            paymentMode: 'Bank Transfer',
            bankCash: '',
            referenceNumber: item.documentId || '',
            invoiceNo: '',
            status: 'Received',
            remarks: `Imported from ${item.fileName}`,
            description: `Imported crop record from ${item.fileName}`,
          }, categories, farmers)
        } else if (item.recordType === 'expense') {
          const [categories, farmers, crops] = await Promise.all([
            listExpenseCategories(),
            listExpenseFarmers(),
            listExpenseCrops(),
          ])
          const categoryName = categories.find(record =>
            /(seed|fertilizer|pesticide|labour|machinery|diesel)/i.test(record.name)
          )?.name || categories[0]?.name || 'Other Expenses'
          const cropName = item.cropName || crops[0]?.name || ''
          const amount = Number(item.amount) > 0
            ? Number(item.amount)
            : (Number(item.quantity) * Number(item.rate)) || 0
          if (amount <= 0) throw new Error(`No valid amount was found in ${item.fileName}.`)
          const payload = buildExpensePayload({
            expenseDate: item.date || new Date().toISOString().slice(0, 10),
            expenseCategory: categoryName,
            categoryId: categories.find(record => record.name === categoryName)?.id || null,
            supplier: 'Direct Purchase',
            farmer: farmers[0]?.name || '',
            farm: '',
            crop: cropName,
            fieldParcel: '',
            season: 'Annual / Perennial',
            invoiceNo: '',
            invoiceDate: '',
            supplierRef: '',
            dueDate: '',
            bankCash: '',
            paymentRef: item.documentId || '',
            calcMode: 'direct',
            quantity: '',
            rate: '',
            amount,
            discount: '0',
            taxPercent: '0',
            otherCharges: '0',
            description: `Imported document expense from ${item.fileName}`,
            remarks: `Imported from ${item.fileName}`,
            paymentMode: 'Cash',
            status: 'Paid',
          }, categories, farmers)
          await createExpense(payload)
        } else if (item.recordType === 'labour') {
          const labourName = item.labourName?.trim()
          if (!labourName) throw new Error(`Labourer name was not found in ${item.fileName}.`)
          const labours = await labourService.getLabours()
          let labour = labours.find(record =>
            String(record.labourName || '').trim().toLowerCase() === labourName.toLowerCase()
          )
          if (!labour) {
            labour = await labourService.createLabour({
              labourName,
              dailyRate: Number(item.rate) || 400,
              status: 'Active',
            })
          }
          await labourService.createAttendance({
            date: item.date || new Date().toISOString().slice(0, 10),
            labourId: labour.id,
            labourName: labour.labourName,
            farmName: 'Farm 1 (South Block)',
            cropName: item.cropName || 'General Farm Work',
            workType: item.workType || 'Field Operations',
            workBasis: 'Days',
            unitsWorked: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
            rate: Number(item.rate) > 0 ? Number(item.rate) : Number(labour.dailyRate) || 400,
            notes: `Imported from ${item.fileName}`,
          })
        }

        importedCount += 1
        if (item.fingerprint && !savedFingerprints.includes(item.fingerprint)) {
          savedFingerprints.push(item.fingerprint)
        }
      } catch (saveError) {
        item.status = saveError.message
      }
    }

    localStorage.setItem('agriman_document_import_fingerprints', JSON.stringify(savedFingerprints))
    setDocumentImportPreview(current => [...current])
    if (importedCount > 0) {
      await fetchDashboardData()
      setDocumentImportPreviewOpen(false)
    }
    setDocumentImportLoading(false)
    const hasNeedsReview = importsToSave.some(
      item => item.status !== 'Already exists' && (item.recordType === 'review' || item.status !== 'New')
    )
    if (importedCount === 0 && hasNeedsReview) {
      setDocumentImportPreviewOpen(true)
    }
    const message = importedCount
      ? `${importedCount} document record${importedCount === 1 ? '' : 's'} imported to ${[...new Set(importsToSave.map(item => item.recordType).filter(type => type !== 'review'))].join(', ') || 'modules'}.`
      : hasNeedsReview
        ? 'Review extracted document fields and click Import selected.'
        : 'All selected documents were already imported.'
    setDocumentImportMessage(message)
    return {
      importedCount,
      recordTypes: [...new Set(importsToSave.map(item => item.recordType).filter(type => type !== 'review'))],
    }
  }

  const processDashboardFiles = (files, { persistToList = true } = {}) => {
    if (!files.length) return Promise.resolve({ importedCount: 0, recordTypes: [] })

    setDocumentImportLoading(true)
    setDocumentImportMessage('')

    const readerTasks = persistToList
      ? files.map(file => new Promise((resolve, reject) => {
          if (file.size > 10 * 1024 * 1024) {
            reject(new Error(`${file.name} is larger than 10 MB.`))
            return
          }
          const reader = new FileReader()
          reader.onload = () => resolve({
            id: `${Date.now()}-${file.name}`,
            name: file.name,
            type: file.type,
            size: file.size,
            dataUrl: reader.result,
            uploadedAt: new Date().toISOString(),
          })
          reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
          reader.readAsDataURL(file)
        }))
      : []

    return Promise.allSettled(readerTasks)
      .then(async uploadResults => {
        const nextFiles = uploadResults
          .filter(result => result.status === 'fulfilled')
          .map(result => result.value)
        if (persistToList && nextFiles.length) {
          const nextDocuments = [...nextFiles, ...dashboardDocuments].slice(0, 5)
          try {
            localStorage.setItem('agriman_dashboard_documents', JSON.stringify(nextDocuments))
            setDashboardDocuments(nextDocuments)
          } catch {
            setDocumentImportMessage('Document is too large to save in browser storage.')
          }
        }

        const crops = await cropService.getCrops()
        const previews = []
        for (const file of files) {
          try {
            const text = await extractDocumentText(file)
            const parsed = parseImportedDocument(text, file.name, crops)
            const fingerprint = await generateDocumentFingerprint(file, text)
            previews.push({
              ...parsed,
              fingerprint,
              status: 'New',
              selected: true,
              documentId: nextFiles.find(item => item.name === file.name)?.id || `${Date.now()}-${file.name}`,
            })
          } catch (importError) {
            previews.push({
              fileName: file.name,
              recordType: 'review',
              date: '',
              cropName: '',
              amount: 0,
              quantity: 0,
              rate: 0,
              labourName: '',
              workType: 'Field Operations',
              text: '',
              status: 'Review required',
              selected: true,
              error: importError.message,
            })
          }
        }

        await markDuplicateImports(previews)
        setDocumentImportPreview(previews)
        setDocumentImportLoading(false)
        if (!previews.length) {
          setDocumentImportPreviewOpen(false)
          setDocumentImportMessage('No document data could be read.')
          return { importedCount: 0, recordTypes: [] }
        }

        const needsReview = previews.some(item => {
          if (item.status === 'Already exists') return false
          if (item.recordType === 'review' || item.error) return true
          if (item.recordType === 'expense' && !(Number(item.amount) > 0 || (Number(item.quantity) * Number(item.rate)) > 0)) return true
          if (item.recordType === 'labour' && !item.labourName?.trim()) return true
          return false
        })

        if (needsReview) {
          setDocumentImportPreviewOpen(true)
          setDocumentImportMessage('Please review extracted fields and click Import selected.')
          return { importedCount: 0, recordTypes: [] }
        }

        setDocumentImportPreviewOpen(false)
        return await saveDocumentImports(previews)
      })
      .catch(uploadError => {
        setDocumentImportLoading(false)
        setDocumentImportMessage(uploadError.message)
      })
  }

  const dataUrlToFile = async (document) => {
    const response = await fetch(document.dataUrl)
    const blob = await response.blob()
    return new File([blob], document.name, { type: document.type || blob.type || 'application/octet-stream' })
  }

  const sendDashboardDocuments = async () => {
    if (!dashboardDocuments.length) {
      setDocumentImportMessage('Upload a photo or document before sending.')
      return
    }

    setDocumentImportLoading(true)
    setDocumentImportMessage('Reading and importing document...')
    try {
      const files = await Promise.all(dashboardDocuments.map(dataUrlToFile))
      const result = await processDashboardFiles(files, { persistToList: false })
      if (result?.importedCount > 0 && result?.recordTypes?.length && onNavigate) {
        const moduleName = result.recordTypes.includes('labour')
          ? 'Labour Attendance'
          : result.recordTypes.includes('expense')
            ? 'Expenses'
            : result.recordTypes.includes('income')
              ? 'Income'
              : 'Crops'
        onNavigate(moduleName)
      }
    } catch (sendError) {
      setDocumentImportLoading(false)
      setDocumentImportMessage(sendError.message || 'Could not send the uploaded documents.')
    }
  }

  const handleDashboardDocumentUpload = (event) => {
    const files = Array.from(event.target.files || [])
    if (!files.length) return

    const readerTasks = files.map(file => new Promise((resolve, reject) => {
      if (file.size > 10 * 1024 * 1024) {
        reject(new Error(`${file.name} is larger than 10 MB.`))
        return
      }
      const reader = new FileReader()
      reader.onload = () => resolve({
        id: `${Date.now()}-${file.name}`,
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: reader.result,
        uploadedAt: new Date().toISOString(),
      })
      reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
      reader.readAsDataURL(file)
    }))

    Promise.allSettled(readerTasks).then(results => {
      const nextFiles = results
        .filter(result => result.status === 'fulfilled')
        .map(result => result.value)
      if (!nextFiles.length) {
        setDocumentImportMessage('Could not upload the selected file.')
        return
      }
      const nextDocuments = [...nextFiles, ...dashboardDocuments].slice(0, 5)
      try {
        localStorage.setItem('agriman_dashboard_documents', JSON.stringify(nextDocuments))
        setDashboardDocuments(nextDocuments)
        setDocumentImportMessage(`${nextFiles.length} file${nextFiles.length === 1 ? '' : 's'} ready. Click Send to extract & import.`)
      } catch {
        setDocumentImportMessage('Document is too large to save in browser storage.')
      }
    })
    event.target.value = ''
  }

  // Click outside to close season dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (seasonDropdownRef.current && !seasonDropdownRef.current.contains(e.target)) {
        setShowSeasonDropdown(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const filteredTransactions = recentTransactions.filter((tx) => {
    if (txFilter === 'All') return true;
    return tx.type.toLowerCase() === txFilter.toLowerCase();
  });

  // Helper widget lookups
  const farmAreaWidget = widgets.find((widget) => widget.id === 'total-farm-area');
  const activeCropsWidget = widgets.find((widget) => widget.id === 'active-crops');
  const totalSalesWidget = widgets.find((widget) => widget.id === 'total-sales');
  const totalPurchasesWidget = widgets.find((widget) => widget.id === 'total-purchases');
  const outstandingReceivablesWidget = widgets.find((widget) => widget.id === 'outstanding-receivables');
  const outstandingPayablesWidget = widgets.find((widget) => widget.id === 'outstanding-payables');
  const labourCostWidget = widgets.find((widget) => widget.id === 'labour-cost');
  const inputCostWidget = widgets.find((widget) => widget.id === 'input-cost');
  const machineryCostWidget = widgets.find((widget) => widget.id === 'machinery-cost');
  const loansFinanceWidget = widgets.find((widget) => widget.id === 'loans-finance');

  // Crop Performance computed metrics
  const totalCropArea = cropProfitData.reduce((acc, c) => acc + (Number(c.acres) || 0), 0) || (farmAreaWidget?.numeric || 50);
  const maxCropProfit = Math.max(...cropProfitData.map((c) => Math.abs(Number(c.netProfit) || 0)), 1);

  const pieChartData = [
    { name: 'Income', value: Number(financialCards.rawIncome) || 0, color: '#16a34a' },
    { name: 'Expenses', value: Number(financialCards.rawExpense) || 0, color: '#ea580c' },
  ].filter(item => item.value > 0)

  return (
    <div className="dashboard-page">
      {/* =========================================================================
          1. HEADER SECTION
          ========================================================================= */}
      <div className="financial-summary-header">
        <div className="header-left-title-group">
          <div>
            <h1 className="financial-summary-title">{t('Financial Summary')}</h1>
            <p className="financial-summary-sub">{t('A quick look at your numbers for this season')}</p>
          </div>
        </div>

        <div className="header-right-season-group" ref={seasonDropdownRef}>
          {loading && (
            <span className="sync-status-indicator">
              <span className="sync-dot" /> {t('Syncing live data...')}
            </span>
          )}
          {error && !loading && (
            <button
              type="button"
              className="sync-retry-btn"
              onClick={fetchDashboardData}
              title={error}
            >
              ⚠ {t('Retry Sync')}
            </button>
          )}

          {/* Season Selector Dropdown */}
          <div className="season-selector-wrapper">
            <button
              type="button"
              className="season-selector-btn"
              onClick={() => setShowSeasonDropdown((prev) => !prev)}
              aria-expanded={showSeasonDropdown}
              aria-haspopup="listbox"
            >
              <span className="season-cal-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </span>
              <span className="season-name-label">
                {t('Season:')} <strong>{selectedSeason}</strong>
              </span>
              <span className={`season-chevron ${showSeasonDropdown ? 'open' : ''}`} aria-hidden="true">
                ⌄
              </span>
            </button>

            {showSeasonDropdown && (
              <div className="season-dropdown-menu" role="listbox">
                {['Kharif 2025', 'Rabi 2025–26', 'Zaid 2025', 'Full Year 2025–26'].map((season) => (
                  <button
                    key={season}
                    type="button"
                    className={`season-option-item ${selectedSeason === season ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedSeason(season);
                      setShowSeasonDropdown(false);
                    }}
                    role="option"
                    aria-selected={selectedSeason === season}
                  >
                    {selectedSeason === season && <span className="season-check">✓</span>}
                    <span>{season}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. MAIN 2-COLUMN DASHBOARD LAYOUT
          ========================================================================= */}
      <section className="dashboard-summary-grid">
        {/* COLUMN 1: Clean Enterprise Net Profit KPI Card */}
        <div
          className="net-profit-panel"
          onClick={() => onNavigate && onNavigate('Reports')}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && onNavigate) {
              e.preventDefault();
              onNavigate('Reports');
            }
          }}
          role="button"
          tabIndex={0}
        >
          <div className="net-profit-top-row">
            <span className="net-profit-title">{t('Net Profit')}</span>
            <div className="net-profit-badge-btn" aria-hidden="true">
              <ChartNoAxesCombinedIcon size={18} strokeWidth={2.2} />
            </div>
          </div>

          <div className="net-profit-main-val">
            {financialCards.netProfit}
          </div>

          <div className="net-profit-growth-badge">
            {(() => {
              const marginNum = parseFloat(financialCards.operatingMargin || '0');
              const isNeg = marginNum < 0;
              const sign = isNeg ? '' : '+';
              const marginStr = financialCards.operatingMargin || '100.0';
              return (
                <span className={`growth-pill ${isNeg ? 'growth-negative' : 'growth-positive'}`}>
                  {isNeg ? (
                    <TrendingDownIcon size={12} strokeWidth={2.5} />
                  ) : (
                    <TrendingUpIcon size={12} strokeWidth={2.5} />
                  )}
                  {sign}{marginStr}%
                </span>
              );
            })()}
            <span className="growth-text">{t('Compared with last season')}</span>
          </div>

          {/* Bottom stats row separated by a subtle divider */}
          <div className="net-profit-bottom-row">
            <div className="net-profit-bottom-item">
              <span className="net-profit-stat-icon" aria-hidden="true">
                <LandPlotIcon size={16} strokeWidth={2} />
              </span>
              <div className="net-profit-stat-texts">
                <strong className="net-profit-stat-val">
                  {masterCultivatedAcres != null
                    ? `${masterCultivatedAcres.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${t('Acres')}`
                    : (farmAreaWidget?.value ?? `0 ${t('Acres')}`)}
                </strong>
                <span className="net-profit-stat-label">{t('Cultivated Land')}</span>
              </div>
            </div>

            <div className="net-profit-stat-divider" aria-hidden="true" />

            <div className="net-profit-bottom-item">
              <span className="net-profit-stat-icon" aria-hidden="true">
                <SproutIcon size={16} strokeWidth={2} />
              </span>
              <div className="net-profit-stat-texts">
                <strong className="net-profit-stat-val">
                  {activeCropsWidget?.numeric ?? activeCrops.length} {t('Crops')}
                </strong>
                <span className="net-profit-stat-label">{t('Active Crops')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN 2: PIE CHART, DOCUMENTS, AND DAILY LABOUR UPDATE */}
        <div className="income-expense-chart-card dashboard-operational-card">
          <div className="dashboard-operational-grid">
            <section className="dashboard-pie-section" aria-label="Income and expense pie chart">
              <div className="chart-header-row">
                <h3 className="chart-panel-title">{t('Income vs Expense')}</h3>
              </div>
              <div className="dashboard-pie-body">
                {pieChartData.length === 0 ? (
                  <div className="chart-empty-state">
                    <p>No income or expense records available.</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={pieChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="48%"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={2}
                      >
                        {pieChartData.map(item => (
                          <Cell key={item.name} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={value => `₹ ${Number(value).toLocaleString('en-IN')}`} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <aside className="dashboard-right-stack">
              <section className="dashboard-upload-card" aria-label="Upload pictures or documents">
                <div className="dashboard-card-heading">
                  <div>
                    <h3>Documents</h3>
                    <p>Upload pictures or files</p>
                  </div>
                  <div className="dashboard-card-actions">
                    <button
                      type="button"
                      className="dashboard-upload-btn"
                      onClick={() => dashboardUploadRef.current?.click()}
                      disabled={documentImportLoading}
                    >
                      Upload
                    </button>
                    <button
                      type="button"
                      className="dashboard-send-btn"
                      onClick={sendDashboardDocuments}
                      disabled={documentImportLoading || dashboardDocuments.length === 0}
                    >
                      {documentImportLoading ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                  <input
                    ref={dashboardUploadRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,image/*"
                    multiple
                    hidden
                    onChange={handleDashboardDocumentUpload}
                  />
                </div>
                {dashboardDocuments.length === 0 ? (
                  <button type="button" className="dashboard-upload-dropzone" onClick={() => dashboardUploadRef.current?.click()}>
                    <span className="dashboard-upload-icon">＋</span>
                    <strong>Upload Photo / Document</strong>
                    <small>PDF, DOC, JPG or PNG · 10 MB each</small>
                  </button>
                ) : (
                  <div className="dashboard-document-list">
                    {dashboardDocuments.slice(0, 3).map(document => (
                      <div key={document.id} className="dashboard-document-row">
                        <a className="dashboard-document-link" href={document.dataUrl} download={document.name} title={`Download ${document.name}`}>
                          <span className="dashboard-document-icon">{document.type?.startsWith('image/') ? 'IMG' : 'DOC'}</span>
                          <span><strong>{document.name}</strong><small>{(document.size / 1024).toFixed(1)} KB</small></span>
                        </a>
                        <button type="button" className="dashboard-document-remove" aria-label={`Remove ${document.name}`} title="Remove" onClick={() => {
                          const nextDocuments = dashboardDocuments.filter(item => item.id !== document.id)
                          setDashboardDocuments(nextDocuments)
                          try { localStorage.setItem('agriman_dashboard_documents', JSON.stringify(nextDocuments)) } catch {}
                          setDocumentImportMessage(`${document.name} removed.`)
                        }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                {documentImportLoading && <p className="dashboard-document-loading">Reading and importing document...</p>}
                {!documentImportLoading && documentImportMessage && (
                  <p className="dashboard-labour-message" role="status">{documentImportMessage}</p>
                )}
              </section>
              <section className="dashboard-labour-sheet" aria-label="Daily labour update">
                <div className="dashboard-card-heading"><div><h3>Daily Labour Update</h3><p>Record attendance for Labour Management</p></div></div>
                <div className="dashboard-labour-grid">
                  <label>Date<WorkDateInput value={labourSheet.date} onChange={val => handleLabourSheetChange('date', val)} /></label>
                  <label>Labourer<select value={labourSheet.labourId} onChange={event => handleLabourSheetChange('labourId', event.target.value)}><option value="">Select labourer</option>{labourOptions.map(labour => <option key={labour.id} value={labour.id}>{labour.labourName}</option>)}</select></label>
                  <label>Work Type<select value={labourSheet.workType} onChange={event => handleLabourSheetChange('workType', event.target.value)}>{workTypeOptions.map(workType => <option key={workType.id} value={workType.workTypeName}>{workType.workTypeName}</option>)}</select></label>
                  <label>Units / Days<input type="number" min="0.01" step="0.01" value={labourSheet.unitsWorked} onChange={event => handleLabourSheetChange('unitsWorked', event.target.value)} /></label>
                  <label>Daily Rate<input type="number" min="0" step="1" value={labourSheet.rate} onChange={event => handleLabourSheetChange('rate', event.target.value)} /></label>
                  <button
                    type="button"
                    className="dashboard-labour-save"
                    onClick={saveLabourSheetEntry}
                    disabled={labourSaving}
                  >
                    {labourSaving ? 'Saving...' : 'Save update'}
                  </button>
                </div>
                {labourSheetMessage && (
                  <p className="dashboard-labour-message" role="status">
                    {labourSheetMessage}
                    {labourSheetMessage.startsWith('Saved') && onNavigate && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => onNavigate('Labour Attendance')}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#15803d',
                            fontWeight: 700,
                            textDecoration: 'underline',
                            cursor: 'pointer',
                            padding: 0,
                            font: 'inherit'
                          }}
                        >
                          View in Labour Attendance →
                        </button>
                      </>
                    )}
                  </p>
                )}
              </section>
            </aside>
          </div>
        </div>

      </section>

      {documentImportPreviewOpen && (
        <div className="dashboard-import-overlay" role="dialog" aria-modal="true" onClick={() => setDocumentImportPreviewOpen(false)}>
          <section className="dashboard-import-modal" onClick={event => event.stopPropagation()}>
            <header className="dashboard-import-header">
              <div>
                <h2>Review Document Data</h2>
                <p>Check extracted fields before they are added to Crop, Income, Expense, or Labour Attendance.</p>
              </div>
              <button type="button" onClick={() => setDocumentImportPreviewOpen(false)} aria-label="Close">×</button>
            </header>
            <div className="dashboard-import-list">
              {documentImportPreview.map((item, index) => (
                <article className="dashboard-import-row" key={`${item.fileName}-${index}`}>
                  <div className="dashboard-import-row-head">
                    <label className="dashboard-import-select">
                      <input
                        type="checkbox"
                        checked={item.selected && item.status !== 'Already exists'}
                        disabled={item.status === 'Already exists'}
                        onChange={event => updateDocumentImportPreview(index, 'selected', event.target.checked)}
                      />
                      <strong>{item.fileName}</strong>
                    </label>
                    <span className={`dashboard-import-status ${item.status === 'Already exists' ? 'duplicate' : ''}`}>
                      {item.status}
                    </span>
                  </div>
                  {item.error && <p className="dashboard-import-error">{item.error}</p>}
                  <div className="dashboard-import-fields">
                    <label>
                      Module
                      <select
                        value={item.recordType}
                        onChange={event => updateDocumentImportPreview(index, 'recordType', event.target.value)}
                      >
                        <option value="income">Income</option>
                        <option value="expense">Expense</option>
                        <option value="labour">Labour Attendance</option>
                        <option value="review">Needs review</option>
                      </select>
                    </label>
                    <label>
                      Date
                      <input
                        type="date"
                        value={item.date || ''}
                        onChange={event => updateDocumentImportPreview(index, 'date', event.target.value)}
                      />
                    </label>
                    <label>
                      Crop
                      <input
                        type="text"
                        value={item.cropName || ''}
                        onChange={event => updateDocumentImportPreview(index, 'cropName', event.target.value)}
                        placeholder="Crop name"
                      />
                    </label>
                    {item.recordType === 'labour' ? (
                      <>
                        <label>
                          Labourer
                          <input
                            type="text"
                            value={item.labourName || ''}
                            onChange={event => updateDocumentImportPreview(index, 'labourName', event.target.value)}
                          />
                        </label>
                        <label>
                          Work Type
                          <input
                            type="text"
                            value={item.workType || ''}
                            onChange={event => updateDocumentImportPreview(index, 'workType', event.target.value)}
                          />
                        </label>
                        <label>
                          Units / Days
                          <input
                            type="number"
                            value={item.quantity || ''}
                            onChange={event => updateDocumentImportPreview(index, 'quantity', Number(event.target.value))}
                          />
                        </label>
                        <label>
                          Rate
                          <input
                            type="number"
                            value={item.rate || ''}
                            onChange={event => updateDocumentImportPreview(index, 'rate', Number(event.target.value))}
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label>
                          Quantity
                          <input
                            type="number"
                            value={item.quantity || ''}
                            onChange={event => updateDocumentImportPreview(index, 'quantity', Number(event.target.value))}
                          />
                        </label>
                        <label>
                          Amount
                          <input
                            type="number"
                            value={item.amount || ''}
                            onChange={event => updateDocumentImportPreview(index, 'amount', Number(event.target.value))}
                          />
                        </label>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {documentImportMessage && <p className="dashboard-import-message">{documentImportMessage}</p>}
            <footer className="dashboard-import-footer">
              <button type="button" className="dashboard-import-cancel" onClick={() => setDocumentImportPreviewOpen(false)}>
                Close
              </button>
              <button
                type="button"
                className="dashboard-import-save"
                onClick={saveDocumentImports}
                disabled={documentImportLoading}
              >
                {documentImportLoading ? 'Importing...' : 'Import selected'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* =========================================================================
          3. MORE FARM METRICS SECTION (Farm metrics and financial cards)
          ========================================================================= */}
      <section className="more-metrics-section">
        <div className="more-metrics-header">
          <div className="more-metrics-title-row">
            <span className="more-metrics-icon" aria-hidden="true">
              <ChartNoAxesCombinedIcon size={20} strokeWidth={2.2} />
            </span>
            <div>
              <h3 className="more-metrics-title">{t('More Farm Metrics')}</h3>
              <p className="more-metrics-sub">{t('Income, expense, sales and total farm area.')}</p>
            </div>
          </div>
        </div>

        <div className="financial-kpi-row">
          <div
            className="more-metric-card"
            onClick={() => onNavigate && onNavigate('Income')}
            role="button"
            tabIndex={0}
          >
            <div className="more-metric-icon-box icon-box-income" aria-hidden="true">
              <WalletIcon size={25} strokeWidth={2.2} />
            </div>
            <span className="more-metric-name">{t('Total Income')}</span>
            <strong className="more-metric-value">{financialCards.totalIncome}</strong>
          </div>

          <div
            className="more-metric-card"
            onClick={() => onNavigate && onNavigate('Expenses')}
            role="button"
            tabIndex={0}
          >
            <div className="more-metric-icon-box icon-box-expense" aria-hidden="true">
              <ReceiptTextIcon size={25} strokeWidth={2.2} />
            </div>
            <span className="more-metric-name">{t('Total Expense')}</span>
            <strong className="more-metric-value">{financialCards.totalExpense}</strong>
          </div>

          <div
            className="more-metric-card"
            onClick={() => onNavigate && onNavigate('Sales')}
            role="button"
            tabIndex={0}
          >
            <div className="more-metric-icon-box icon-box-sales" aria-hidden="true">
              <ShoppingCartIcon size={25} strokeWidth={2.2} />
            </div>
            <span className="more-metric-name">{t('Total Sales')}</span>
            <strong className="more-metric-value">{totalSalesWidget?.value ?? '₹ 0'}</strong>
          </div>

          <div
            className="more-metric-card"
            onClick={() => onNavigate && onNavigate('Farmers')}
            role="button"
            tabIndex={0}
          >
            <div className="more-metric-icon-box icon-box-land" aria-hidden="true">
              <MapIcon size={25} strokeWidth={2.2} />
            </div>
            <span className="more-metric-name">{t('Total Farm Area')}</span>
            <strong
              className="more-metric-value"
              title={profileFarmAreaError || undefined}
            >
              {profileFarmArea == null
                ? '—'
                : `${profileFarmArea.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Acres`}
            </strong>
          </div>
        </div>

      </section>

      {/* =========================================================================
          4. ROW ONE: CROP PERFORMANCE (Left) & ACTIVE CROPS (Right)
          ========================================================================= */}
      <section className="dashboard-two-col-row">
        {/* Section 1: Crop Performance */}
        <div className="panel-box crop-performance-panel">
          <div className="panel-box-header">
            <div>
              <h3 className="panel-title">{t('Crop Performance')}</h3>
              <span className="panel-sub">{t('Cultivated area and profitability by crop.')}</span>
            </div>
            <div className="crop-metric-toggle">
              <button
                type="button"
                className={`metric-toggle-btn ${cropMetric === 'area' ? 'active' : ''}`}
                onClick={() => setCropMetric('area')}
              >
                {t('Area')}
              </button>
              <button
                type="button"
                className={`metric-toggle-btn ${cropMetric === 'profit' ? 'active' : ''}`}
                onClick={() => setCropMetric('profit')}
              >
                {t('Profit')}
              </button>
            </div>
          </div>

          <div className="crop-performance-body">
            {cropProfitData.length === 0 ? (
              <div className="dashboard-empty-card-state">
                <SproutIcon size={28} strokeWidth={1.8} className="empty-state-icon" />
                <p>{loading ? t('Loading crop performance data...') : t('No crop performance records available.')}</p>
              </div>
            ) : cropMetric === 'area' ? (
              /* Area View: Horizontal progress bars */
              <div className="crop-area-list">
                {cropProfitData.map((item, idx) => {
                  const acres = Number(item.acres) || 0;
                  const pct = totalCropArea > 0 ? ((acres / totalCropArea) * 100).toFixed(1) : '0.0';
                  const greenShades = [
                    'linear-gradient(90deg, #1b4332, #2d6a4f)',
                    'linear-gradient(90deg, #245438, #16834a)',
                    'linear-gradient(90deg, #2d6a4f, #40916c)',
                    'linear-gradient(90deg, #1e4620, #386641)',
                    'linear-gradient(90deg, #2b6140, #52b788)',
                    'linear-gradient(90deg, #1a4329, #2d6a4f)',
                    'linear-gradient(90deg, #2d5a3c, #40916c)'
                  ];
                  const barGradient = greenShades[idx % greenShades.length];

                  return (
                    <div key={item.id || item.crop} className="crop-area-row">
                      <div className="crop-area-meta">
                        <span className="crop-area-name">{item.crop}</span>
                        <div className="crop-area-numbers">
                          <strong className="crop-area-val">{acres} {t('Acres')}</strong>
                          <span className="crop-area-pct">({pct}%)</span>
                        </div>
                      </div>
                      <div className="crop-area-track">
                        <div
                          className="crop-area-fill"
                          style={{
                            width: `${Math.min(Math.max(Number(pct), 4), 100)}%`,
                            background: barGradient
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Profit View: Horizontal bar chart with Income, Expense & Net Profit */
              <div className="crop-profit-list">
                {cropProfitData.map((item) => {
                  const profit = Number(item.netProfit) || 0;
                  const isPositive = profit >= 0;
                  const profitRatio = maxCropProfit > 0 ? (Math.abs(profit) / maxCropProfit) * 100 : 0;

                  return (
                    <div key={item.id || item.crop} className="crop-profit-row">
                      <div className="crop-profit-meta">
                        <div className="crop-profit-name-group">
                          <strong className="crop-profit-name">{item.crop}</strong>
                          <span className="crop-profit-breakdown">
                            Inc: {formatINR(item.income)} • Exp: {formatINR(item.expense)}
                          </span>
                        </div>
                        <span className={`crop-profit-badge ${isPositive ? 'profit-pos' : 'profit-neg'}`}>
                          {isPositive ? `+ ${formatINR(profit)}` : `- ${formatINR(Math.abs(profit))}`}
                        </span>
                      </div>
                      <div className="crop-profit-track">
                        <div
                          className={`crop-profit-fill ${isPositive ? 'fill-pos' : 'fill-neg'}`}
                          style={{
                            width: `${Math.min(Math.max(profitRatio, 5), 100)}%`
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Section 2: Active Crops */}
        <div className="panel-box active-crops-panel">
          <div className="panel-box-header">
            <div>
              <h3 className="panel-title">{t('Active Crops')}</h3>
              <span className="panel-sub">{t('Current standing crop cycles.')}</span>
            </div>
            <button
              type="button"
              className="panel-link-btn"
              onClick={() => onNavigate && onNavigate('Crops')}
            >
              {t('View Crops')} ({activeCrops.length}) →
            </button>
          </div>

          <div className="panel-table-container">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>{t('Crop & Variety')}</th>
                  <th>{t('Farm Parcel')}</th>
                  <th>{t('Area')}</th>
                  <th>{t('Sowing')}</th>
                  <th>{t('Harvest')}</th>
                  <th>{t('Exp. Revenue')}</th>
                  <th>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {activeCrops.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="dashboard-table-empty">
                      {loading ? t('Loading active crops...') : t('No active crop cycles found.')}
                    </td>
                  </tr>
                ) : (
                  activeCrops.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="crop-td-name">
                          <span className="crop-outline-icon" aria-hidden="true">
                            <SproutIcon size={16} strokeWidth={2} />
                          </span>
                          <div>
                            <strong>{c.crop}</strong>
                            <small>{c.variety}</small>
                          </div>
                        </div>
                      </td>
                      <td>{c.farm}</td>
                      <td><strong className="text-forest">{c.area}</strong></td>
                      <td>{c.sowing}</td>
                      <td>{c.harvest}</td>
                      <td className="amount-col">{c.expRevenue}</td>
                      <td>
                        <span className={`status-badge ${c.status === 'Harvested' ? 'done' : c.status === 'Registered' ? 'neutral' : 'live'}`}>
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. ROW TWO: UPCOMING PAYMENTS (Left) & RECENT TRANSACTIONS (Right)
          ========================================================================= */}
      <section className="dashboard-two-col-row">
        {/* Section 3: Upcoming Payments */}
        <div className="panel-box upcoming-payments-panel">
          <div className="panel-box-header">
            <div>
              <h3 className="panel-title">{t('Upcoming Payments')}</h3>
              <span className="panel-sub">{t('Loan EMIs, input dealer and labour dues.')}</span>
            </div>
            <button
              type="button"
              className="panel-link-btn"
              onClick={() => onNavigate && onNavigate('Payments')}
            >
              {t('Payments Ledger')} →
            </button>
          </div>

          <div className="payments-cards-list">
            {upcomingPayments.length === 0 ? (
              <div className="dashboard-empty-card-state">
                <CalendarIcon size={32} strokeWidth={1.8} className="empty-state-icon" />
                <p>{t('No upcoming payments scheduled.')}</p>
              </div>
            ) : (
              upcomingPayments.map((p) => {
                const isOverdue = p.status?.toLowerCase().includes('overdue');
                const isPaid = p.status?.toLowerCase().includes('paid');
                const isUpcoming = p.status?.toLowerCase().includes('upcoming');
                const statusClass = isOverdue ? 'status-overdue' : isPaid ? 'status-paid' : isUpcoming ? 'status-upcoming' : 'status-due-soon';

                return (
                  <div key={p.id} className={`payment-item-card ${isOverdue ? 'payment-card-overdue' : ''}`}>
                    <div className="payment-date-badge">
                      <span className="p-day">{p.day}</span>
                      <span className="p-month">{p.month}</span>
                    </div>
                    <div className="payment-body">
                      <strong className="payment-title">{p.payee}</strong>
                      <p className="payment-purpose">{p.purpose}</p>
                      <span className="payment-tag">{p.category}</span>
                    </div>
                    <div className="payment-right">
                      <span className="p-amount">{p.amount}</span>
                      <span className={`p-status-pill ${statusClass}`}>{p.status}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Section 4: Recent Transactions */}
        <div className="panel-box recent-transactions-panel">
          <div className="panel-box-header">
            <div>
              <h3 className="panel-title">{t('Recent Transactions')}</h3>
              <span className="panel-sub">{t('Latest cash and bank log.')}</span>
            </div>
            <div className="tx-filter-pills">
              {['All', 'Income', 'Expense'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`tx-filter-btn ${txFilter === f ? 'active' : ''}`}
                  onClick={() => setTxFilter(f)}
                >
                  {t(f === 'All' ? 'All' : f === 'Expense' ? 'Expenses' : f)}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-table-container">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>{t('Voucher')}</th>
                  <th>{t('Date')}</th>
                  <th>{t('Description / Party')}</th>
                  <th>{t('Type')}</th>
                  <th>{t('Payment Mode')}</th>
                  <th>{t('Amount')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="dashboard-table-empty">
                      {loading ? t('Loading recent transactions...') : `${t('No transactions found for')} "${t(txFilter)}".`}
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => {
                    const isIncome = tx.type?.toLowerCase() === 'income';
                    return (
                      <tr key={tx.id}>
                        <td><span className="voucher-tag">{tx.voucher}</span></td>
                        <td>{tx.date}</td>
                        <td>
                          <div>
                            <strong>{tx.title}</strong>
                            <small className="tx-party-sub">{tx.party}</small>
                          </div>
                        </td>
                        <td>
                          <span className={`tx-type-badge ${isIncome ? 'in' : 'out'}`}>
                            {isIncome ? `↗ ${t('Income')}` : `↘ ${t('Expense')}`}
                          </span>
                        </td>
                        <td>{tx.mode}</td>
                        <td className={`amount-col ${isIncome ? 'text-income-cell' : 'text-expense-cell'}`}>
                          {isIncome ? `+ ${tx.amount}` : `- ${tx.amount}`}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. ROW THREE: LOW STOCK ITEMS (Full Width)
          ========================================================================= */}
      <section className="dashboard-full-row">
        <div className="panel-box low-stock-panel">
          <div className="panel-box-header">
            <div>
              <h3 className="panel-title">{t('Low Stock Items')}</h3>
              <span className="panel-sub">{t('Critical inventory replenishment alerts.')}</span>
            </div>
            <button
              type="button"
              className="panel-link-btn"
              onClick={() => onNavigate && onNavigate('Inventory')}
            >
              {t('Inventory Ledger')} →
            </button>
          </div>

          <div className="panel-table-container">
            <table className="clean-table low-stock-table">
              <thead>
                <tr>
                  <th>{t('Item Description')}</th>
                  <th>{t('Category')}</th>
                  <th>{t('Current Stock')}</th>
                  <th>{t('Min. Threshold')}</th>
                  <th>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="dashboard-table-empty">
                      <div className="empty-inline-box">
                        <CheckCircleIcon size={18} strokeWidth={2} className="text-green" />
                        <span>{t('All inventory items are within safe stock levels.')}</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  lowStockItems.map((s) => {
                    const isCritical = s.level === 'critical';
                    const isWarning = s.level === 'warning';
                    const isLowStock = s.status.trim().toLowerCase() === 'low stock';
                    const badgeClass = isLowStock || isCritical ? 'stock-critical' : isWarning ? 'stock-warning' : 'stock-normal';

                    return (
                      <tr key={s.id}>
                        <td>
                          <div className="stock-td-item">
                            <span className="stock-outline-icon" aria-hidden="true">
                              <PackageIcon size={16} strokeWidth={2} />
                            </span>
                            <strong>{s.item}</strong>
                          </div>
                        </td>
                        <td>{s.category}</td>
                        <td>
                          <strong className={isCritical ? 'text-red' : isWarning ? 'text-amber' : 'text-green'}>
                            {s.currentQty}
                          </strong>
                        </td>
                        <td>{s.minStock}</td>
                        <td>
                          <span className={`stock-status-pill ${badgeClass}`}>
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
