import { api } from './api'

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Requests a report and saves it through the browser. The server returns the file with a
 * Content-Disposition name (initials + date only — never the child's full name).
 */
export async function downloadReport(screeningId, format) {
  const { blob, filename } = await api.download('/api/reports/export', { screeningId, format })
  saveBlob(blob, filename)
}

/** Opens a report that was shared with me (therapist / clinician). */
export async function downloadSharedReport(shareId) {
  const { blob, filename } = await api.downloadGet(`/api/reports/shared/${shareId}/download`)
  saveBlob(blob, filename)
}
