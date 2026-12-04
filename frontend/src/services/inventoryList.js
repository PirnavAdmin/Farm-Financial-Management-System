import api from './api.js'

export function readInventoryList(payload, path) {
  const items = Array.isArray(payload)
    ? payload
    : payload?.data?.items ?? payload?.items ?? payload?.data

  if (!Array.isArray(items)) {
    throw new Error(`Unexpected response from ${path}. Expected a list of records.`)
  }

  return items
}

export async function fetchInventoryList(path, { paginated = false, params, ...options } = {}) {
  const requestPage = (page) => api.get(path, {
    ...options,
    params: paginated ? { ...params, page, pageSize: params?.pageSize ?? 100 } : params
  })

  const { data } = await requestPage(1)
  const records = readInventoryList(data, path)
  const totalPages = Number(data?.totalPages ?? data?.data?.totalPages ?? 1)
  if (!paginated || !Number.isSafeInteger(totalPages) || totalPages <= 1) return records

  const allRecords = [...records]
  for (let page = 2; page <= totalPages; page += 1) {
    const response = await requestPage(page)
    allRecords.push(...readInventoryList(response.data, path))
  }
  return allRecords
}
