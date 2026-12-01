import React, { useCallback, useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { formatDate } from '../../lib/format'
import './ShareReport.css'

/**
 * "Share this report" — sends a fixed PDF copy (result + behaviour summary, optionally the individual log entries)
 * to chosen professionals on the child's care team, who then find it under "Shared reports".
 * You can see who has it and whether they opened it, and take access back at any time.
 *
 * Props: screeningId, childId — only render this for a REVIEWED screening (the server enforces it too).
 */
export default function ShareReportPanel({ screeningId, childId }) {
  const uid = useId()
  const { user } = useAuth()
  const [team, setTeam] = useState(null)          // null = loading
  const [shares, setShares] = useState([])
  const [picked, setPicked] = useState([])
  const [fullLog, setFullLog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const loadShares = useCallback(async () => {
    try { setShares((await api.get('/api/reports/shares', { screeningId })).shares || []) } catch { /* shown on next action */ }
  }, [screeningId])

  useEffect(() => {
    let live = true
    api.get(`/api/children/${childId}/care-team`)
      .then((d) => { if (live) setTeam(d.careTeam || []) })
      .catch(() => { if (live) setTeam([]) })
    loadShares()
    return () => { live = false }
  }, [childId, loadShares])

  const people = (team || []).filter((m) => m.uid !== user?.uid)
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  async function send(e) {
    e.preventDefault()
    if (!picked.length || busy) return
    setBusy(true); setError(''); setDone('')
    try {
      const { shares: made } = await api.post('/api/reports/share', { screeningId, recipientUids: picked, includeFullLog: fullLog })
      setDone(`Report shared with ${made.map((s) => s.recipient.name).join(' and ')}.`)
      setPicked([])
      await loadShares()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function revoke(id) {
    setError(''); setDone('')
    try { await api.delete(`/api/reports/shares/${id}`); await loadShares() }
    catch (err) { setError(err.message) }
  }

  const active = shares.filter((s) => !s.revokedAt)

  return (
    <section className="share" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`} className="share__title">Share this report</h3>
      <p className="share__intro">
        Send a copy of this report (the result and a behaviour summary) to professionals on the care team.
        They will find it under <strong>Shared reports</strong>. You can take access back at any time.
      </p>

      {team === null ? (
        <div role="status" aria-busy="true"><div className="spinner spinner--brand" /></div>
      ) : people.length === 0 ? (
        <p className="share__empty">
          There is no one to share with yet. <Link to="/dashboard#care-team">Add a professional to the care team</Link> first.
        </p>
      ) : (
        <form onSubmit={send} className="share__form">
          <fieldset className="share__people">
            <legend>Share with</legend>
            {people.map((m) => (
              <label key={m.uid} className="share__person">
                <input type="checkbox" checked={picked.includes(m.uid)} onChange={() => toggle(m.uid)} />
                <span><strong>{m.name}</strong> <span className="share__role">{m.role}{m.orgName ? ` · ${m.orgName}` : ''}</span></span>
              </label>
            ))}
          </fieldset>
          <label className="share__person share__option">
            <input type="checkbox" checked={fullLog} onChange={(e) => setFullLog(e.target.checked)} />
            <span>
              Also include the <strong>full behaviour log</strong> (every entry's date, what came before, the behaviour and what happened after).
              Your written notes are never included.
            </span>
          </label>
          <button type="submit" className="btn btn--primary share__send" disabled={!picked.length || busy} aria-busy={busy}>
            {busy ? 'Sharing…' : `Share report${picked.length > 1 ? ` with ${picked.length} people` : ''}`}
          </button>
        </form>
      )}

      {error && <div className="status-box status-box--error" role="alert">{error}</div>}
      {done && <div className="status-box status-box--ok" role="status">{done}</div>}

      {active.length > 0 && (
        <div className="share__list">
          <h4>Shared with</h4>
          <ul>
            {active.map((s) => (
              <li key={s.id}>
                <span>
                  <strong>{s.recipient.name}</strong> <span className="share__role">{s.recipient.role}</span>
                  <span className="share__meta">
                    {' '}· sent {formatDate(s.createdAt)}{s.includeFullLog ? ' · includes full behaviour log' : ''}
                    {' '}· {s.openedAt ? `opened ${formatDate(s.openedAt)}` : 'not opened yet'}
                  </span>
                </span>
                <button type="button" className="sc-link-btn" onClick={() => revoke(s.id)} aria-label={`Take back access from ${s.recipient.name}`}>
                  Take back access
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
