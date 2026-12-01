const User = require('../models/User')
const { AppError, ok, created, asyncHandler } = require('../utils/respond')
const { cleanString, parseDate, requireBodyObject } = require('../utils/validate')
const { isCareRole } = require('../utils/roles')
const Child = require('../models/Child')
const RateLimitHit = require('../models/RateLimitHit')
const SharedReport = require('../models/SharedReport')
const firebaseAdmin = require('../lib/firebaseAdmin')
const { deleteChildData } = require('../lib/dataDeletion')
const { isAllowedAdmin } = require('../lib/adminAllowlist')
const { audit } = require('../lib/audit')

const SIGNUP_ROLES = ['caregiver', 'patient', 'therapist', 'clinician'] // admin is never self-service
const CONSENT_VERSION = '2026-12-01'   // date of the Terms / Privacy notice / Disclaimer shown at sign-up

/** Builds the sanitised roleDetails object for a role, or throws 400. */
function buildRoleDetails(role, raw) {
  const details = raw && typeof raw === 'object' ? raw : {}

  if (isCareRole(role)) {
    const childName = cleanString(details.childName, { max: 120 })
    const dob = parseDate(details.childDob)
    if (!childName) throw new AppError(400, 'VALIDATION_ERROR', "Child's name is required.")
    if (!dob || dob.getTime() > Date.now()) {
      throw new AppError(400, 'VALIDATION_ERROR', "A valid child date of birth (not in the future) is required.")
    }
    return { childName, childDob: dob.toISOString().slice(0, 10) }
  }

  const orgName = cleanString(details.orgName, { max: 160 })
  const licenseNumber = cleanString(details.licenseNumber, { max: 80 })
  if (!orgName || !licenseNumber) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Organisation name and licence number are required.')
  }
  return { orgName, licenseNumber }
}

/**
 * POST /api/auth/signup   (requires a valid Firebase ID token)
 *
 * Creates the User document for a Firebase account that was just created.
 * SECURITY: `uid` and `email` come ONLY from the verified token — never from
 * the request body — so nobody can create a profile for someone else's UID.
 *
 * Body: { name, role, roleDetails }
 */
const signup = asyncHandler(async (req, res) => {
  const body = requireBodyObject(req)
  const uid = req.firebaseUser.uid
  const email = (req.firebaseUser.email || '').toLowerCase()

  if (!email) throw new AppError(400, 'VALIDATION_ERROR', 'Your Firebase account has no email address.')

  const name = cleanString(body.name, { max: 120 })
  if (!name) throw new AppError(400, 'VALIDATION_ERROR', 'Name is required.')

  if (!SIGNUP_ROLES.includes(body.role)) {
    throw new AppError(400, 'INVALID_ROLE', `Invalid role. Must be one of: ${SIGNUP_ROLES.join(', ')}.`)
  }
  const roleDetails = buildRoleDetails(body.role, body.roleDetails)

  // Consent is required to create an account: Terms + Privacy for everyone, and for families an explicit
  // statement that they are the child's parent / legal guardian and consent to processing the child's data.
  const consent = body.consent && typeof body.consent === 'object' && !Array.isArray(body.consent) ? body.consent : {}
  if (consent.terms !== true) {
    throw new AppError(400, 'CONSENT_REQUIRED', 'Please accept the Terms of use and Privacy notice to create an account.')
  }
  if (isCareRole(body.role) && consent.guardian !== true) {
    throw new AppError(400, 'CONSENT_REQUIRED', "Please confirm you are the child's parent or legal guardian and consent to their information being used.")
  }
  const now = new Date()

  const existing = await User.findOne({ $or: [{ uid }, { email }] }).lean()
  if (existing) {
    throw new AppError(409, 'ACCOUNT_EXISTS', 'An account with this email or UID already exists.')
  }

  const user = await User.create({
    uid, name, email, role: body.role, roleDetails,
    consent: { termsAt: now, guardianAt: isCareRole(body.role) ? now : undefined, version: CONSENT_VERSION },
  })

  return created(res, {
    uid: user.uid,
    role: user.role,
    verified: user.verified,
  })
})

/**
 * GET /api/auth/me
 *
 * Returns the current user's profile. Available to unverified clinical
 * accounts too (the frontend needs `verified: false` to show the pending page).
 */
const me = asyncHandler(async (req, res) => {
  const user = req.dbUser
  // keep the stored "email confirmed" flag in step with Firebase (admins see it when approving professionals)
  const emailVerified = req.firebaseUser.email_verified === true
  if (user.emailVerified !== emailVerified) await User.updateOne({ uid: user.uid }, { emailVerified })
  return ok(res, {
    emailVerified,
    uid:      user.uid,
    name:     user.name,
    email:    user.email,
    role:     user.role,
    verified: user.verified,
    // Caregiver / patient: { childName, childDob }. Clinical: { orgName, licenseNumber }.
    roleDetails: user.roleDetails || {},
  })
})

/**
 * POST /api/auth/admin-access   (used only by the hidden /admin/login page)
 *
 * Body (optional): { name }
 *
 * Lets an address on the ADMIN_EMAILS list into the admin panel:
 *   - not on the list            → 403 NOT_ADMIN ("You're not an admin")
 *   - email not yet verified     → 403 EMAIL_NOT_VERIFIED (stops someone who registers the address in
 *                                   Firebase before its real owner from becoming admin)
 *   - no Autara profile yet      → creates one with role admin ("sign up")
 *   - profile with another role  → switches it to admin (audited)
 */
const adminAccess = asyncHandler(async (req, res) => {
  const { uid } = req.firebaseUser
  const email = (req.firebaseUser.email || '').toLowerCase()

  if (!isAllowedAdmin(email)) {
    await audit(req, 'ADMIN_ACCESS_DENIED', { type: 'user', id: uid })
    throw new AppError(403, 'NOT_ADMIN', "You're not an admin. This area is only for Autara administrators.")
  }
  if (req.firebaseUser.email_verified !== true) {
    throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Please confirm your email address first: open the link we email you, then log in again.')
  }

  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
  let user = await User.findOne({ $or: [{ uid }, { email }] })
  if (user && user.uid !== uid) {
    throw new AppError(409, 'ACCOUNT_EXISTS', 'This email is linked to a different sign-in. Contact the other administrator.')
  }

  if (!user) {
    const name = cleanString(body.name, { max: 120 }) || email.split('@')[0]
    user = await User.create({ uid, name, email, role: 'admin', verified: true, roleDetails: {} })
    req.dbUser = user
    await audit(req, 'ADMIN_CREATED', { type: 'user', id: uid })
  } else if (user.role !== 'admin') {
    const previousRole = user.role
    user.role = 'admin'
    user.verified = true
    user.verificationStatus = undefined
    await user.save()
    req.dbUser = user
    await audit(req, 'ADMIN_PROMOTED', { type: 'user', id: uid }, { previousRole })
  }

  return ok(res, { uid: user.uid, name: user.name, email: user.email, role: 'admin', verified: true, roleDetails: {} })
})

/**
 * DELETE /api/auth/me   body { confirm: "DELETE" }
 *
 * Permanently deletes the signed-in user's account:
 *   caregiver / patient  → every child they own and all of those children's records
 *   therapist / clinician → removed from every care team (notes/reviews they wrote stay part of the child's record)
 * then the Autara profile and the Firebase sign-in. Admins are removed by taking their email off ADMIN_EMAILS.
 */
const deleteAccount = asyncHandler(async (req, res) => {
  const user = req.dbUser
  if (user.role === 'admin') {
    throw new AppError(400, 'ADMIN_ACCOUNT', 'Admin accounts are removed by taking the email off ADMIN_EMAILS.')
  }
  if (requireBodyObject(req).confirm !== 'DELETE') {
    throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Type DELETE to confirm.')
  }

  let children = 0
  if (isCareRole(user.role)) {
    const owned = await Child.find({ caregiverUid: user.uid }).select('_id').lean()
    for (const c of owned) await deleteChildData(c._id)
    children = owned.length
  } else {
    await Child.updateMany({ 'careTeam.uid': user.uid }, { $pull: { careTeam: { uid: user.uid } } })
  }
  await RateLimitHit.deleteMany({ key: user.uid })
  await SharedReport.deleteMany({ recipientUid: user.uid })   // copies shared with this person go with their account
  await audit(req, 'ACCOUNT_DELETED', { type: 'user', id: user.uid }, { role: user.role, children })
  await User.deleteOne({ uid: user.uid })

  try {
    await firebaseAdmin.auth().deleteUser(user.uid)
  } catch (err) {
    // the Autara data is already gone; a left-over sign-in has no profile and can't see anything
    if (err?.code !== 'auth/user-not-found') console.error('[deleteAccount] Firebase deleteUser failed:', err?.code)
  }
  return ok(res, { deleted: true, children })
})

module.exports = { signup, me, adminAccess, deleteAccount }
