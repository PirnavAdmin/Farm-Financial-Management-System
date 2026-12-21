import * as pdfjs from 'pdfjs-dist'
import mammoth from 'mammoth'
import { createWorker } from 'tesseract.js'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
    reader.readAsArrayBuffer(file)
  })
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
    reader.readAsText(file)
  })
}

async function extractPdfText(file) {
  const buffer = await readFileAsArrayBuffer(file)
  const document = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise
  const pages = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    pages.push(content.items.map(item => item.str).join(' '))
  }
  return pages.join('\n')
}

async function extractDocxText(file) {
  const buffer = await readFileAsArrayBuffer(file)
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  return result.value || ''
}

async function extractImageText(file) {
  const worker = await createWorker('eng')
  const result = await worker.recognize(file)
  await worker.terminate()
  return result.data?.text || ''
}

export async function extractDocumentText(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf')) return extractPdfText(file)
  if (name.endsWith('.docx')) return extractDocxText(file)
  if (name.endsWith('.doc')) throw new Error('DOC files are not readable directly. Please upload DOCX, PDF, image, CSV, or TXT.')
  if (name.match(/\.(png|jpe?g|webp)$/)) return extractImageText(file)
  if (name.match(/\.(txt|csv)$/)) return readFileAsText(file)
  return ''
}

export function normalizeImportDate(value) {
  if (!value) return ''
  const iso = String(value).match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dmy = String(value).match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (dmy) {
    const day = dmy[1].padStart(2, '0')
    const month = dmy[2].padStart(2, '0')
    let year = dmy[3]
    if (year.length === 2) year = `20${year}`
    return `${year}-${month}-${day}`
  }
  return ''
}

function parseIndianAmount(value) {
  if (!value) return 0
  const cleaned = String(value).replace(/[^\d.,-]/g, '').replace(/,/g, '')
  const amount = Number(cleaned)
  return Number.isFinite(amount) ? amount : 0
}

function findLabeledValue(text, labels) {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = text.match(new RegExp(`${escaped}\\s*[:=-]?\\s*(₹?\\s*[\\d,]+(?:\\.\\d+)?)`, 'i'))
    if (match) return parseIndianAmount(match[1])
  }
  return 0
}

export function parseImportedDocument(text, fileName = '', knownCrops = []) {
  const normalized = String(text || '').replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim()

  const dateMatch = normalized.match(/\b(?:date|work date|income date|expense date|invoice date)\s*[:=-]?\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\b/i)
    || normalized.match(/\b(\d{4}-\d{1,2}-\d{1,2})\b/)
    || normalized.match(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/)

  let cropName = ''
  for (const crop of knownCrops) {
    const name = String(crop.cropName || crop.name || '').trim()
    if (name && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(normalized)) {
      cropName = name
      break
    }
  }
  if (!cropName) {
    const cropMatch = normalized.match(/\b(?:crop|crop name)\s*[:=-]\s*([A-Za-z][A-Za-z ()-]{1,39})/i)
    if (cropMatch) cropName = cropMatch[1].split(/\n|\b(?:date|amount|quantity|acres)\b/i)[0].trim()
  }

  let amount = findLabeledValue(normalized, [
    'total amount', 'net amount', 'grand total', 'amount paid', 'payable', 'bill amount', 'invoice amount', 'amount', 'total', 'gross amount'
  ])
  if (!amount) {
    const currencyMatches = [...normalized.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi)]
      .map(m => parseIndianAmount(m[1]))
      .filter(n => n > 0)
    if (currencyMatches.length) {
      amount = Math.max(...currencyMatches)
    }
  }
  const quantity = findLabeledValue(normalized, ['quantity', 'qty', 'units worked', 'days', 'acres'])
  const rate = findLabeledValue(normalized, ['rate', 'unit price', 'daily rate', 'wage'])

  let recordType = 'review'
  const combinedSource = `${fileName}\n${normalized}`
  if (/(attendance|work type|units worked|daily labour|labourer|worker|wages|muster)/i.test(combinedSource)) {
    recordType = 'labour'
  } else if (/(income|sale|sales|harvest|buyer|revenue|received|sold)/i.test(combinedSource)) {
    recordType = 'income'
  } else if (/(expense|purchase|supplier|fertilizer|seed|pesticide|diesel|machinery|invoice|bill|receipt|gst|paid)/i.test(combinedSource)) {
    recordType = 'expense'
  } else if (amount > 0) {
    recordType = 'expense'
  }

  let labourName = ''
  const labourMatch = normalized.match(/\b(?:labour|labourer|worker|employee|name)\s*[:=-]\s*([A-Za-z][A-Za-z .'-]{1,60})/i)
  if (labourMatch) labourName = labourMatch[1].split(/\n|\b(?:date|work|crop|units|rate)\b/i)[0].trim()

  const workTypeMatch = normalized.match(/\b(?:work type|work)\s*[:=-]\s*([A-Za-z][A-Za-z -]{1,40})/i)
  const workType = workTypeMatch
    ? workTypeMatch[1].split(/\n|\b(?:date|labour|units|rate)\b/i)[0].trim()
    : 'Field Operations'

  return {
    fileName,
    recordType,
    date: normalizeImportDate(dateMatch?.[1] || ''),
    cropName,
    amount,
    quantity,
    rate,
    labourName,
    workType,
    text: normalized.slice(0, 5000),
  }
}
