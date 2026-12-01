const Report = require('../models/Report')
const SharedReport = require('../models/SharedReport')
const Child = require('../models/Child')
const User = require('../models/User')
const Insight = require('../models/Insight')
const BehaviourLog = require('../models/BehaviourLog')
const { renderReportPdf } = require('../lib/reportPdf')
const { buildCsv } = require('../lib/reportCsv')
const { computeBehaviourSummary } = require('../lib/behaviourSummary')
const { getInstrument } = require('../lib/instrument')
const { labels } = require('../lib/behaviourEnums')
const { loadScreening } = require('./screeningController')
const { getAccessibleChild } = require('../middleware/childAccess')
const { AppError, ok, asyncHandler } = require('../utils/respond')
const { requireBodyObject, isObjectId, parseLimit } = require('../utils/validate')
const { audit } = require('../lib/audit')

const MAX_CSV_LOGS = 5000
const MAX_PDF_LOGS = 150       // most recent entries in a shared report's full log
const MAX_RECIPIENTS = 5

/** "Alexandra Demo" → "A.D." — reports never carry the full name. Only letters count ("River (demo)" → "R.D."). */
function initialsOf(name) {
  const words = String(name || '').match(/\p{L}[\p{L}'’-]*/gu) || []
  return (words.length ? words.map((w) => w[0].toUpperCase() + '.').join('') : '?').slice(0, 8)
}

/**
 * POST /api/reports/export { screeningId, format: 'pdf' | 'csv' }
 *  - clinicians: any scored screening on their caseload
 *  - caregivers / patients: only REVIEWED screenings of their own child
 *  - therapists: not allowed (read-only role)
 * Streams the file and records a Report history row.
 */
const exportReport = asyncHandler(async (req, res) => {
  const { screeningId, format } = requireBodyObject(req)
  if (!isObjectId(screeningId)) throw new AppError(400, 'VALIDATION_ERROR', 'screeningId is required.')
  if (!['pdf', 'csv'].includes(format)) throw new AppError(400, 'VALIDATION_ERROR', 'format must be "pdf" or "csv".')

  const { screening, child } = await loadScreening(req, screeningId)
  const role = req.dbUser.role
  const isClinician = role === 'clinician'
  if (!screening.riskTier) throw new AppError(409, 'SCREENING_NOT_SCORED', 'This screening has no result to export yet.')
  if (!isClinician && screening.status !== 'REVIEWED') {
    throw new AppError(403, 'REPORT_NOT_AVAILABLE', 'A report is available once a clinician has reviewed the screening.')
  }

  await Report.create({ childId: child._id, screeningId: screening._id, format, generatedBy: req.dbUser.uid })
  await audit(req, 'REPORT_EXPORTED', { type: 'screening', id: screening._id }, { format, audience: isClinician ? 'clinician' : 'caregiver' })

  const instrument = await getInstrument()
  const stamp = new Date().toISOString().slice(0, 10)
  const base = `autara-report-${initialsOf(child.name).replace(/\./g, '')}-${stamp}`

  if (format === 'csv') {
    const logs = await BehaviourLog.find({ childId: child._id }).sort({ occurredAt: 1 }).limit(MAX_CSV_LOGS)
    const csv = buildCsv({ screening, instrument, logs, labels })
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.csv"`, 'Cache-Control': 'no-store' })
    return res.send(csv)
  }

  const [summary, insight] = await Promise.all([
    computeBehaviourSummary(child._id),
    Insight.findOne({ screeningId: screening._id, status: 'approved' }).sort({ approvedAt: -1 }),
  ])
  const doc = renderReportPdf({
    initials: initialsOf(child.name), ageMonths: screening.childAgeMonths, screening, instrument,
    behaviour: { ...summary, labels }, insight: insight && insight.toObject(),
    annotations: isClinician ? screening.clinicianReview?.annotations || [] : [],
    audience: isClinician ? 'clinician' : 'caregiver',
  })
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${base}.pdf"`, 'Cache-Control': 'no-store' })
  doc.pipe(res)
  doc.end()
})

/** GET /api/reports?childId= — export history for a child the viewer can access. */
const listReports = asyncHandler(async (req, res) => {
  if (!isObjectId(req.query.childId)) throw new AppError(400, 'VALIDATION_ERROR', 'childId is required.')
  await getAccessibleChild(req.dbUser, req.query.childId)
  const limit = parseLimit(req.query.limit, 20, 100)
  const rows = await Report.find({ childId: req.query.childId }).sort({ createdAt: -1 }).limit(limit)
  return ok(res, {
    reports: rows.map((r) => ({ id: String(r._id), screeningId: String(r.screeningId), format: r.format, generatedBy: r.generatedBy === req.dbUser.uid ? 'you' : 'care team', createdAt: r.createdAt })),
  })
})

// ───────────────────────── Sharing a report with the care team ─────────────────────────

/** Renders a PDF document stream into one Buffer. */
function toBuffer(doc) {
  return new Promise((resolve, reject) => {
    const chunks = []
    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.end()
  })
}

/** Builds the PDF a given kind of recipient should see ('clinician' | 'therapist'). */
async function buildSharedPdf({ screening, child, audience, includeFullLog }) {
  const instrument = await getInstrument()
  const [summary, insight] = await Promise.all([
    computeBehaviourSummary(child._id),
    Insight.findOne({ screeningId: screening._id, status: 'approved' }).sort({ approvedAt: -1 }),
  ])
  let logs
  if (includeFullLog) {
    const [rows, total] = await Promise.all([
      BehaviourLog.find({ childId: child._id }).sort({ occurredAt: -1 }).limit(MAX_PDF_LOGS).lean(),
      BehaviourLog.countDocuments({ childId: child._id }),
    ])
    logs = { rows, total, labels }
  }
  const doc = renderReportPdf({
    initials: initialsOf(child.name), ageMonths: screening.childAgeMonths, screening, instrument,
    behaviour: { ...summary, labels }, insight: insight && insight.toObject(),
    annotations: audience === 'clinician' ? screening.clinicianReview?.annotations || [] : [],
    audience, logs,
  })
  return toBuffer(doc)
}

const shareView = (s, names = {}) => ({
  id: String(s._id), screeningId: String(s.screeningId), childId: String(s.childId),
  recipient: { uid: s.recipientUid, role: s.recipientRole, name: names[s.recipientUid] || 'Unknown' },
  sharedBy: { uid: s.sharedBy, role: s.sharedByRole, name: names[s.sharedBy] || 'Unknown' },
  includeFullLog: !!s.includeFullLog, createdAt: s.createdAt, openedAt: s.openedAt || null, revokedAt: s.revokedAt || null,
})

async function namesFor(uids) {
  const users = await User.find({ uid: { $in: [...new Set(uids)] } }).select('uid name').lean()
  return Object.fromEntries(users.map((u) => [u.uid, u.name]))
}

/**
 * POST /api/reports/share { screeningId, recipientUids: [uid…], includeFullLog? }
 *  - sender: the child's parent (owner) or a clinician on the care team
 *  - only REVIEWED screenings; recipients must be verified, enabled members of this child's care team (not the sender)
 *  - each recipient gets their own fixed PDF copy (clinician copy has annotations; therapist copy does not)
 *  - sharing again with the same person replaces their earlier copy
 */
const shareReport = asyncHandler(async (req, res) => {
  const body = requireBodyObject(req)
  if (!isObjectId(body.screeningId)) throw new AppError(400, 'VALIDATION_ERROR', 'screeningId is required.')
  if (!Array.isArray(body.recipientUids) || body.recipientUids.length === 0 || body.recipientUids.length > MAX_RECIPIENTS) {
    throw new AppError(400, 'VALIDATION_ERROR', `Choose between 1 and ${MAX_RECIPIENTS} people to share with.`)
  }
  if (body.includeFullLog !== undefined && typeof body.includeFullLog !== 'boolean') {
    throw new AppError(400, 'VALIDATION_ERROR', '"includeFullLog" must be true or false.')
  }
  const includeFullLog = body.includeFullLog === true
  const wanted = [...new Set(body.recipientUids.map((u) => (typeof u === 'string' ? u.trim() : '')))]
  if (wanted.some((u) => !u || u.length > 128)) throw new AppError(400, 'VALIDATION_ERROR', 'Each recipient must be a valid person id.')

  const { screening, child } = await loadScreening(req, body.screeningId)
  if (screening.status !== 'REVIEWED') {
    throw new AppError(409, 'SHARE_NOT_AVAILABLE', 'A report can be shared once a clinician has reviewed the screening.')
  }

  const sender = req.dbUser
  const team = new Map(child.careTeam.map((m) => [m.uid, m.role]))
  const people = await User.find({ uid: { $in: wanted }, verified: true, disabled: { $ne: true } }).lean()
  const byUid = Object.fromEntries(people.map((u) => [u.uid, u]))
  for (const uid of wanted) {
    if (uid === sender.uid || !team.has(uid) || !byUid[uid]) {
      throw new AppError(400, 'RECIPIENT_NOT_ON_CARE_TEAM', 'Reports can only be shared with verified professionals on the care team.')
    }
  }

  const now = new Date()
  const base = `autara-report-${initialsOf(child.name).replace(/\./g, '')}-${now.toISOString().slice(0, 10)}`
  const created = []
  for (const uid of wanted) {
    const recipientRole = team.get(uid)
    const pdf = await buildSharedPdf({ screening, child, audience: recipientRole === 'clinician' ? 'clinician' : 'therapist', includeFullLog })
    // sharing again replaces the earlier copy for that person
    await SharedReport.updateMany(
      { screeningId: screening._id, recipientUid: uid, revokedAt: { $exists: false } },
      { $set: { revokedAt: now, revokedBy: 'replaced' }, $unset: { pdf: '' } },
    )
    created.push(await SharedReport.create({
      childId: child._id, screeningId: screening._id, sharedBy: sender.uid, sharedByRole: sender.role,
      recipientUid: uid, recipientRole, includeFullLog, filename: `${base}.pdf`, pdf,
    }))
  }
  await audit(req, 'REPORT_SHARED', { type: 'screening', id: screening._id },
    { recipients: wanted, recipientCount: wanted.length, includeFullLog, sharedBy: sender.role })
  return ok(res, { shares: created.map((s) => shareView(s, { ...Object.fromEntries(people.map((u) => [u.uid, u.name])), [sender.uid]: sender.name })) }, 201)
})

/** GET /api/reports/shares?screeningId= — who a report was shared with (owner sees all, a clinician sees their own). */
const listSent = asyncHandler(async (req, res) => {
  if (!isObjectId(req.query.screeningId)) throw new AppError(400, 'VALIDATION_ERROR', 'screeningId is required.')
  const { screening } = await loadScreening(req, req.query.screeningId)
  const filter = { screeningId: screening._id }
  if (req.dbUser.role === 'clinician') filter.sharedBy = req.dbUser.uid
  const rows = await SharedReport.find(filter).sort({ createdAt: -1 }).limit(50).lean()
  const names = await namesFor(rows.flatMap((r) => [r.recipientUid, r.sharedBy]))
  return ok(res, { shares: rows.map((r) => shareView(r, names)) })
})

/** DELETE /api/reports/shares/:id — take access back (the sender, or the child's parent). The stored copy is deleted. */
const revokeShare = asyncHandler(async (req, res) => {
  const { id } = req.params
  const share = isObjectId(id) && await SharedReport.findById(id).select('-pdf')
  if (!share) throw new AppError(404, 'SHARE_NOT_FOUND', 'Shared report not found.')
  const child = await Child.findById(share.childId).lean()
  const isOwner = child && child.caregiverUid === req.dbUser.uid
  if (!isOwner && share.sharedBy !== req.dbUser.uid) throw new AppError(404, 'SHARE_NOT_FOUND', 'Shared report not found.')
  if (!share.revokedAt) {
    await SharedReport.updateOne({ _id: share._id }, { $set: { revokedAt: new Date(), revokedBy: req.dbUser.uid }, $unset: { pdf: '' } })
    await audit(req, 'REPORT_SHARE_REVOKED', { type: 'screening', id: share.screeningId }, { recipient: share.recipientUid })
  }
  return ok(res, { revoked: true })
})

/** Active shares for this recipient that they may still open (still verified on the child's care team). */
async function activeSharesFor(user) {
  const rows = await SharedReport.find({ recipientUid: user.uid, revokedAt: { $exists: false } }).sort({ createdAt: -1 }).limit(100).lean()
  if (!rows.length) return { rows: [], children: {} }
  const kids = await Child.find({ _id: { $in: rows.map((r) => r.childId) }, 'careTeam.uid': user.uid }).lean()
  const children = Object.fromEntries(kids.map((k) => [String(k._id), k]))
  return { rows: rows.filter((r) => children[String(r.childId)]), children }
}

/** GET /api/reports/shared — reports shared with me (therapist / clinician). */
const listShared = asyncHandler(async (req, res) => {
  const { rows, children } = await activeSharesFor(req.dbUser)
  const names = await namesFor(rows.map((r) => r.sharedBy))
  return ok(res, {
    shared: rows.map((r) => ({
      id: String(r._id), childId: String(r.childId), childName: children[String(r.childId)].name,
      screeningId: String(r.screeningId), sharedBy: { name: names[r.sharedBy] || 'Unknown', role: r.sharedByRole },
      includeFullLog: !!r.includeFullLog, createdAt: r.createdAt, openedAt: r.openedAt || null,
    })),
  })
})

/** GET /api/reports/shared/:id/download — the recipient opens their fixed copy. */
const downloadShared = asyncHandler(async (req, res) => {
  const { id } = req.params
  const share = isObjectId(id) && await SharedReport.findOne({ _id: id, recipientUid: req.dbUser.uid }).select('+pdf')
  if (!share || share.revokedAt || !share.pdf) throw new AppError(404, 'SHARE_NOT_FOUND', 'This report is no longer available.')
  const stillOnTeam = await Child.exists({ _id: share.childId, 'careTeam.uid': req.dbUser.uid })
  if (!stillOnTeam) throw new AppError(404, 'SHARE_NOT_FOUND', 'This report is no longer available.')
  if (!share.openedAt) await SharedReport.updateOne({ _id: share._id }, { $set: { openedAt: new Date() } })
  await audit(req, 'SHARED_REPORT_OPENED', { type: 'screening', id: share.screeningId })
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${share.filename}"`, 'Cache-Control': 'no-store' })
  return res.send(share.pdf)
})

module.exports = { exportReport, listReports, initialsOf, shareReport, listSent, revokeShare, listShared, downloadShared }
