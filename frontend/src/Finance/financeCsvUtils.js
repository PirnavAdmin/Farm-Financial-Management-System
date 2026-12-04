/**
 * Shared CSV escaping and Blob download utilities for the Finance module.
 */

/**
 * Escapes a CSV cell value and neutralizes spreadsheet formula injection
 * (cells starting with =, +, -, @, tab, or carriage return).
 */
export function escapeCsvCell(value) {
  let str = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Triggers a browser file download from a Blob or CSV string.
 */
export function downloadBlobFile(blobOrText, filename, mimeType = 'text/csv;charset=utf-8;') {
  const blob = blobOrText instanceof Blob
    ? blobOrText
    : new Blob([blobOrText], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
