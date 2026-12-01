jest.mock('../lib/aiClient')
const aiClient = require('../lib/aiClient')
const pdfParse = require('pdf-parse')
const app = require('../app')
const Screening = require('../models/Screening')
const Insight = require('../models/Insight')
const BehaviourLog = require('../models/BehaviourLog')
const SharedReport = require('../models/SharedReport')
const Child = require('../models/Child')
const AuditLog = require('../models/AuditLog')
const { clearInstrumentCache } = require('../lib/instrument')
const { localFacets } = require('../lib/localTime')
const { connectTestDb, disconnectTestDb, clearDb, api, makeUser, makeChild } = require('./helpers')

const http = api(app)
beforeAll(connectTestDb)
afterAll(disconnectTestDb)

const instrument = {
  copyright: 'M-CHAT-R/F © 2009 Diana Robins, Deborah Fein, & Marianne Barton.', domainGroupingNote: 'Autara grouping, not part of the official instrument.',
  items: Array.from({ length: 20 }, (_, i) => ({ number: i + 1, text: `Question text ${i + 1}?`, domain: 'joint_attention' })), domains: [],
}
const binary = (req) => req.buffer(true).parse((res, cb) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks))) })

let ids
beforeEach(async () => {
  await clearDb(); jest.resetAllMocks(); clearInstrumentCache()
  aiClient.instrument.mockResolvedValue(instrument)
  await makeUser('cg1', 'caregiver'); await makeUser('cg2', 'caregiver')
  await makeUser('cl1', 'clinician', { verified: true }); await makeUser('cl2', 'clinician', { verified: true })
  await makeUser('th1', 'therapist', { verified: true }); await makeUser('th2', 'therapist', { verified: true })
  await makeUser('thx', 'therapist')      // not verified
  const child = await makeChild('cg1', { name: 'Alexandra Demo', ageMonths: 22, careTeam: [
    { uid: 'cl1', role: 'clinician' }, { uid: 'th1', role: 'therapist' }, { uid: 'thx', role: 'therapist' }] })
  const s = await Screening.create({
    childId: child._id, submittedBy: 'cg1', childAgeMonths: 22, answers: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 'yes'])),
    riskScore: 3, riskTier: 'medium', atRiskItems: [1, 7, 9], status: 'REVIEWED',
    domainBreakdown: [{ domain: 'joint_attention', label: 'Joint attention & sharing interest', atRiskCount: 3, totalItems: 7 }],
    clinicianReview: { reviewedAt: new Date(), annotations: [{ text: 'CLINICIAN-ONLY-ANNOTATION', by: 'cl1', at: new Date() }] },
  })
  await BehaviourLog.create({
    childId: child._id, loggedBy: 'cg1', loggedByRole: 'caregiver', occurredAt: new Date('2026-09-01T10:00:00Z'), setting: 'home',
    antecedent: { category: 'transition', notes: 'PRIVATE-NOTE-TEXT' }, behaviour: { category: 'meltdown_tantrum', description: 'PRIVATE-DESCRIPTION' },
    consequence: { category: 'comforted' }, intensity: 4, durationMinutes: 7, local: localFacets('2026-09-01T10:00:00Z', 0),
  })
  await Insight.create({
    screeningId: s._id, childId: child._id, status: 'approved', generatedBy: 'cl1', approvedBy: 'cl1', approvedAt: new Date(),
    summary: 'CLINICIAN-SUMMARY-TEXT', caregiverSummary: 'FAMILY-SUMMARY-TEXT', uncertainty: 'UNCERTAINTY-TEXT',
    flaggedAreas: [{ area: 'Joint attention', explanation: 'EXPLANATION-TEXT', evidence: [{ type: 'screening_response', id: '7' }], references: [] }],
  })
  ids = { child: String(child._id), screening: String(s._id) }
})

const share = (uid, body) => http.post('/api/reports/share', uid).send({ screeningId: ids.screening, ...body })
const open = (uid, id) => binary(http.get(`/api/reports/shared/${id}/download`, uid))
const textOf = async (res) => (await pdfParse(res.body)).text

describe('sharing a reviewed report with the care team', () => {
  it('the parent shares with a clinician and a therapist: each gets their own fixed PDF, no full name, disclaimer present', async () => {
    const res = await share('cg1', { recipientUids: ['cl1', 'th1'] })
    expect(res.status).toBe(201)
    expect(res.body.data.shares).toHaveLength(2)
    expect(res.body.data.shares[0].recipient).toMatchObject({ uid: 'cl1', role: 'clinician' })

    const clShare = (await SharedReport.findOne({ recipientUid: 'cl1' }))._id
    const thShare = (await SharedReport.findOne({ recipientUid: 'th1' }))._id
    const clText = await textOf(await open('cl1', clShare))
    const thText = await textOf(await open('th1', thShare))
    for (const t of [clText, thText]) {
      expect(t).toMatch(/Child: A\.D\./)
      expect(t).not.toMatch(/Alexandra/)
      expect(t).toMatch(/screening aid, not a diagnosis/i)
      expect(t).toMatch(/Behaviour log summary/)
      expect(t).toMatch(/CLINICIAN-SUMMARY-TEXT/)
    }
    expect(clText).toMatch(/CLINICIAN-ONLY-ANNOTATION/)       // clinician copy keeps annotations …
    expect(thText).not.toMatch(/CLINICIAN-ONLY-ANNOTATION/)   // … the therapist copy does not
    expect(thText).not.toMatch(/FAMILY-SUMMARY-TEXT/)
  })

  it('the full behaviour log is included only when asked, and never carries the free-text notes', async () => {
    await share('cg1', { recipientUids: ['th1'] })
    let t = await textOf(await open('th1', (await SharedReport.findOne({ recipientUid: 'th1', revokedAt: { $exists: false } }))._id))
    expect(t).not.toMatch(/individual entries/)

    await share('cg1', { recipientUids: ['th1'], includeFullLog: true })      // replaces the earlier copy
    const rows = await SharedReport.find({ recipientUid: 'th1' })
    expect(rows.filter((r) => !r.revokedAt)).toHaveLength(1)
    expect(rows.filter((r) => r.revokedBy === 'replaced')).toHaveLength(1)
    t = await textOf(await open('th1', rows.find((r) => !r.revokedAt)._id))
    expect(t).toMatch(/Behaviour log \(individual entries\)/)
    expect(t).toMatch(/2026-09-01/)
    expect(t).toMatch(/Meltdown/)
    expect(t).not.toMatch(/PRIVATE-NOTE-TEXT|PRIVATE-DESCRIPTION/)
  })

  it('only reviewed screenings can be shared', async () => {
    await Screening.updateOne({ _id: ids.screening }, { status: 'UNDER_CLINICAL_REVIEW' })
    const res = await share('cg1', { recipientUids: ['cl1'] })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('SHARE_NOT_AVAILABLE')
  })

  it('only verified members of THIS child\'s care team can receive it; you cannot share with yourself', async () => {
    for (const uid of ['cl2', 'th2', 'thx', 'cg2', 'nobody']) {
      const res = await share('cg1', { recipientUids: [uid] })
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('RECIPIENT_NOT_ON_CARE_TEAM')
    }
    expect((await share('cl1', { recipientUids: ['cl1'] })).body.error.code).toBe('RECIPIENT_NOT_ON_CARE_TEAM')
    expect(await SharedReport.countDocuments()).toBe(0)
  })

  it('a clinician on the care team can share with the therapist; another parent and an outside clinician cannot share', async () => {
    expect((await share('cl1', { recipientUids: ['th1'] })).status).toBe(201)
    expect((await share('cg2', { recipientUids: ['th1'] })).status).toBe(404)     // not their child
    expect((await share('cl2', { recipientUids: ['th1'] })).status).toBe(404)     // not on the care team
    expect((await share('th1', { recipientUids: ['cl1'] })).status).toBe(403)     // therapists are read-only
  })

  it('validates input', async () => {
    expect((await share('cg1', { recipientUids: [] })).status).toBe(400)
    expect((await share('cg1', {})).status).toBe(400)
    expect((await share('cg1', { recipientUids: [{ $ne: null }] })).status).toBe(400)
    expect((await share('cg1', { recipientUids: ['th1'], includeFullLog: 'yes' })).status).toBe(400)
    expect((await http.post('/api/reports/share', 'cg1').send({ screeningId: 'nope', recipientUids: ['th1'] })).status).toBe(400)
  })
})

describe('receiving, listing and revoking', () => {
  beforeEach(async () => { await share('cg1', { recipientUids: ['cl1', 'th1'] }) })

  it('recipients see only their own shares, with the child name they already have access to', async () => {
    const mine = await http.get('/api/reports/shared', 'th1')
    expect(mine.status).toBe(200)
    expect(mine.body.data.shared).toHaveLength(1)
    expect(mine.body.data.shared[0]).toMatchObject({ childName: 'Alexandra Demo', sharedBy: { role: 'caregiver' }, openedAt: null })
    expect((await http.get('/api/reports/shared', 'th2')).body.data.shared).toHaveLength(0)
    expect((await http.get('/api/reports/shared', 'cg1')).status).toBe(403)      // parents don't have an inbox
    const other = (await SharedReport.findOne({ recipientUid: 'cl1' }))._id
    expect((await open('th1', other)).status).toBe(404)                           // can't open someone else's copy
  })

  it('opening marks it opened, is audited, and the bell shows an unopened share until then', async () => {
    const before = await http.get('/api/me/notifications', 'th1')
    expect(before.body.data.notifications.some((n) => n.title === 'Report shared with you')).toBe(true)
    const id = (await SharedReport.findOne({ recipientUid: 'th1' }))._id
    expect((await open('th1', id)).status).toBe(200)
    expect((await http.get('/api/reports/shared', 'th1')).body.data.shared[0].openedAt).toBeTruthy()
    expect((await http.get('/api/me/notifications', 'th1')).body.data.notifications.some((n) => n.title === 'Report shared with you')).toBe(false)
    expect(await AuditLog.countDocuments({ action: 'SHARED_REPORT_OPENED' })).toBe(1)
    expect(await AuditLog.countDocuments({ action: 'REPORT_SHARED' })).toBe(1)
  })

  it('the parent sees who received it; the parent or the sender can take it back and the stored copy is deleted', async () => {
    const list = await http.get(`/api/reports/shares?screeningId=${ids.screening}`, 'cg1')
    expect(list.body.data.shares.map((s) => s.recipient.name).sort()).toEqual(['Demo cl1', 'Demo th1'])
    const thId = list.body.data.shares.find((s) => s.recipient.uid === 'th1').id
    expect((await http.delete(`/api/reports/shares/${thId}`, 'cg2')).status).toBe(404)   // someone else's child
    expect((await http.delete(`/api/reports/shares/${thId}`, 'cg1')).status).toBe(200)
    const row = await SharedReport.findById(thId).select('+pdf')
    expect(row.revokedAt).toBeTruthy()
    expect(row.pdf).toBeUndefined()
    expect((await open('th1', thId)).status).toBe(404)
    expect((await http.get('/api/reports/shared', 'th1')).body.data.shared).toHaveLength(0)
    expect(await AuditLog.countDocuments({ action: 'REPORT_SHARE_REVOKED' })).toBe(1)
  })

  it('a clinician who shared sees only their own shares', async () => {
    await share('cl1', { recipientUids: ['th1'] })
    const list = await http.get(`/api/reports/shares?screeningId=${ids.screening}`, 'cl1')
    expect(list.body.data.shares.every((s) => s.sharedBy.uid === 'cl1')).toBe(true)
  })

  it('removing a professional from the care team immediately removes their access', async () => {
    const id = (await SharedReport.findOne({ recipientUid: 'th1' }))._id
    expect((await http.delete(`/api/children/${ids.child}/care-team/th1`, 'cg1')).status).toBe(200)
    expect((await open('th1', id)).status).toBe(404)
    expect((await SharedReport.findById(id)).revokedBy).toBe('left-care-team')
  })

  it('even if a copy somehow survived, a person no longer on the care team cannot open it', async () => {
    const id = (await SharedReport.findOne({ recipientUid: 'th1' }))._id
    await Child.updateOne({ _id: ids.child }, { $pull: { careTeam: { uid: 'th1' } } })
    expect((await open('th1', id)).status).toBe(404)
    expect((await http.get('/api/reports/shared', 'th1')).body.data.shared).toHaveLength(0)
  })

  it('deleting the child deletes every shared copy; deleting a professional\'s account deletes copies shared with them', async () => {
    expect(await SharedReport.countDocuments()).toBe(2)
    await http.delete('/api/auth/me', 'th1').send({ confirm: 'DELETE' })
    expect(await SharedReport.countDocuments({ recipientUid: 'th1' })).toBe(0)
    expect(await SharedReport.countDocuments()).toBe(1)
    await http.delete(`/api/children/${ids.child}`, 'cg1').send({ confirmName: 'Alexandra Demo' })
    expect(await SharedReport.countDocuments()).toBe(0)
  })
})
