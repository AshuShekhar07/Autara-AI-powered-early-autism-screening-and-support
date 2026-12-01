const app = require('../app')
const User = require('../models/User')
const { connectTestDb, disconnectTestDb, clearDb, api, makeUser } = require('./helpers')

const http = api(app)
beforeAll(connectTestDb)
afterAll(disconnectTestDb)
beforeEach(clearDb)

const caregiverBody = {
  name: 'Casey Caregiver', role: 'caregiver',
  roleDetails: { childName: 'Alex', childDob: '2024-08-01' },
  consent: { terms: true, guardian: true },
}

describe('response envelope', () => {
  it('health returns success envelope', async () => {
    const res = await http.get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } })
  })

  it('unknown route returns error envelope', async () => {
    const res = await http.get('/api/nope')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: expect.any(String) } })
  })

  it('malformed JSON is a 400 INVALID_JSON', async () => {
    const res = await http.post('/api/auth/signup', 'u1').set('Content-Type', 'application/json').send('{bad')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('INVALID_JSON')
  })
})

describe('POST /api/auth/signup', () => {
  it('requires a Firebase token', async () => {
    const res = await http.post('/api/auth/signup').send(caregiverBody)
    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('AUTH_REQUIRED')
  })

  it('rejects an invalid token', async () => {
    const res = await http.post('/api/auth/signup', 'invalid').send(caregiverBody)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('AUTH_INVALID_TOKEN')
  })

  it('takes uid and email from the token, ignoring the body (spoofing fix)', async () => {
    const res = await http.post('/api/auth/signup', 'real-uid', 'real@demo.test')
      .send({ ...caregiverBody, uid: 'victim-uid', email: 'victim@demo.test' })
    expect(res.status).toBe(201)
    expect(res.body.data.uid).toBe('real-uid')
    expect(await User.findOne({ uid: 'victim-uid' })).toBeNull()
    const saved = await User.findOne({ uid: 'real-uid' })
    expect(saved.email).toBe('real@demo.test')
  })

  it('cannot overwrite an existing profile for the same uid/email', async () => {
    await http.post('/api/auth/signup', 'u1', 'u1@demo.test').send(caregiverBody)
    const res = await http.post('/api/auth/signup', 'u1', 'u1@demo.test').send({ ...caregiverBody, role: 'patient' })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('ACCOUNT_EXISTS')
    expect((await User.findOne({ uid: 'u1' })).role).toBe('caregiver')
  })

  it('blocks self-service admin signup', async () => {
    const res = await http.post('/api/auth/signup', 'u2').send({ ...caregiverBody, role: 'admin' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('INVALID_ROLE')
  })

  it('creates clinical accounts unverified', async () => {
    const res = await http.post('/api/auth/signup', 'c1').send({
      name: 'Dr Demo', role: 'clinician', roleDetails: { orgName: 'Demo Clinic', licenseNumber: 'X-1' }, consent: { terms: true },
    })
    expect(res.status).toBe(201)
    expect(res.body.data.verified).toBe(false)
  })

  it('validates role details', async () => {
    const res = await http.post('/api/auth/signup', 'u3').send({ name: 'X', role: 'caregiver', roleDetails: {} })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects object-valued fields (NoSQL injection guard)', async () => {
    const res = await http.post('/api/auth/signup', 'u4').send({ ...caregiverBody, name: { $ne: '' } })
    expect(res.status).toBe(400)
  })
})

describe('GET /api/auth/me', () => {
  it('returns profile in the envelope', async () => {
    await makeUser('cg1', 'caregiver')
    const res = await http.get('/api/auth/me', 'cg1')
    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({ uid: 'cg1', role: 'caregiver', verified: true })
  })

  it('works for an unverified clinician so the UI can show the pending page', async () => {
    await makeUser('cl1', 'clinician')
    const res = await http.get('/api/auth/me', 'cl1')
    expect(res.status).toBe(200)
    expect(res.body.data.verified).toBe(false)
  })

  it('404 PROFILE_NOT_FOUND when signup has not happened', async () => {
    const res = await http.get('/api/auth/me', 'ghost')
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND')
  })
})

describe('consent at sign-up', () => {
  it('a family account needs Terms + guardian consent, and both are recorded with the document version', async () => {
    const noConsent = await http.post('/api/auth/signup', 'g1').send({ ...caregiverBody, consent: undefined })
    expect(noConsent.status).toBe(400)
    expect(noConsent.body.error.code).toBe('CONSENT_REQUIRED')
    const termsOnly = await http.post('/api/auth/signup', 'g1').send({ ...caregiverBody, consent: { terms: true } })
    expect(termsOnly.body.error.code).toBe('CONSENT_REQUIRED')
    expect(await User.countDocuments({ uid: 'g1' })).toBe(0)

    const ok = await http.post('/api/auth/signup', 'g1').send(caregiverBody)
    expect(ok.status).toBe(201)
    const u = await User.findOne({ uid: 'g1' }).lean()
    expect(u.consent.termsAt).toBeInstanceOf(Date)
    expect(u.consent.guardianAt).toBeInstanceOf(Date)
    expect(u.consent.version).toBe('2026-12-01')
  })

  it('a professional needs Terms consent only (no guardian consent)', async () => {
    const body = { name: 'Dr X', role: 'therapist', roleDetails: { orgName: 'O', licenseNumber: 'L' } }
    expect((await http.post('/api/auth/signup', 't1').send(body)).body.error.code).toBe('CONSENT_REQUIRED')
    expect((await http.post('/api/auth/signup', 't1').send({ ...body, consent: { terms: true } })).status).toBe(201)
    const u = await User.findOne({ uid: 't1' }).lean()
    expect(u.consent.guardianAt).toBeUndefined()
  })

  it('"true" as a string or a nested operator is not consent', async () => {
    const res = await http.post('/api/auth/signup', 'g2').send({ ...caregiverBody, consent: { terms: 'true', guardian: { $ne: false } } })
    expect(res.body.error.code).toBe('CONSENT_REQUIRED')
  })
})
