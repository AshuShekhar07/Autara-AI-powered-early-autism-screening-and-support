import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../components/dashboard/DashboardLayout'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { downloadSharedReport } from '../lib/download'
import { formatDate } from '../lib/format'
import { DISCLAIMER } from '../lib/screeningCopy'
import { useAuth } from '../context/AuthContext'
import '../components/clinical/clinical.css'
import '../components/share/ShareReport.css'

/**
 * Shared reports (/shared-reports) — the inbox for therapists and clinicians: reports that families (or a clinician)
 * chose to share. Each is a fixed PDF copy; it disappears if access is taken back or you leave the care team.
 */
export default function SharedReports() {
  const { role } = useAuth()
  const { data, loading, error, reload } = useApi(() => api.get('/api/reports/shared'), [])
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const home = role === 'clinician' ? '/clinician/caseload' : '/therapist'

  async function open(id) {
    setBusy(id); setActionError('')
    try { await downloadSharedReport(id); reload() }
    catch (err) { setActionError(err.message); reload() }
    setBusy('')
  }

  const items = data?.shared || []
  return (
    <DashboardLayout activeNav="shared" pageTitle="Shared reports">
      <div className="cl-wrap">
        <div>
          <h1 className="sc-title">Shared reports</h1>
          <p className="sc-muted">Screening reports that families or colleagues shared with you. Each is a PDF copy made when it was shared.</p>
        </div>

        {loading ? <div className="cl-state" role="status" aria-busy="true"><div className="spinner spinner--brand" /></div>
        : error ? <div className="cl-card cl-empty" role="alert">{error} <button type="button" className="sc-link-btn" onClick={reload}>Try again</button></div>
        : items.length === 0 ? (
          <div className="cl-card cl-empty" role="status">
            <p>Nothing has been shared with you yet.</p>
            <p className="sc-muted">When a parent shares a reviewed report, it appears here and in your notifications. <Link to={home}>Go to your caseload</Link></p>
          </div>
        ) : (
          <ul className="sr-inbox" aria-label="Reports shared with you">
            {items.map((r) => (
              <li key={r.id} className="sr-inbox__item">
                <div>
                  <p className="sr-inbox__child">{r.childName}</p>
                  <p className="sr-inbox__meta">Shared by {r.sharedBy.name} ({r.sharedBy.role}) · {formatDate(r.createdAt)}</p>
                  <p className="sr-inbox__tags">
                    {!r.openedAt && <span className="sr-tag sr-tag--new">New</span>}
                    <span className="sr-tag">{r.includeFullLog ? 'Result + behaviour summary + full log' : 'Result + behaviour summary'}</span>
                  </p>
                </div>
                <span style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={`${role === 'clinician' ? '/clinician' : '/therapist'}/children/${r.childId}`} className="btn btn--ghost">Open child</Link>
                  <button type="button" className="btn btn--primary" onClick={() => open(r.id)} disabled={busy === r.id}>
                    {busy === r.id ? 'Preparing…' : 'Download PDF'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {actionError && <div className="status-box status-box--error" role="alert">{actionError}</div>}
        <p className="sc-hint">{DISCLAIMER}</p>
      </div>
    </DashboardLayout>
  )
}
