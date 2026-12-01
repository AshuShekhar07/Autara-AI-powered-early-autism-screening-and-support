const mongoose = require('mongoose')

const ROLES = ['caregiver', 'patient', 'therapist', 'clinician', 'admin']

/**
 * Determines the default `verified` value based on role.
 * Clinical roles (therapist, clinician) require manual verification.
 * Care roles (caregiver, patient) and admin are immediately verified.
 */
function defaultVerified() {
  // `this` refers to the document being created
  return !['therapist', 'clinician'].includes(this.role)
}

const userSchema = new mongoose.Schema(
  {
    /** Firebase UID — the canonical user identifier across both services */
    uid: {
      type:     String,
      required: true,
      unique:   true,
      index:    true,
    },

    name: {
      type:     String,
      required: true,
      trim:     true,
      maxlength: 120,
    },

    email: {
      type:      String,
      required:  true,
      unique:    true,
      lowercase: true,
      trim:      true,
    },

    role: {
      type:     String,
      enum:     ROLES,
      required: true,
    },

    /**
     * Role-specific extra data stored as a flexible Mixed field.
     * Caregiver / Patient: { childName, childDob }
     * Therapist / Clinician: { orgName, licenseNumber }
     */
    roleDetails: {
      type:    mongoose.Schema.Types.Mixed,
      default: {},
    },

    /**
     * Whether the account is active and verified.
     * - caregiver, patient, admin → true by default (immediate access)
     * - therapist, clinician → false by default (requires manual review)
     */
    verified: {
      type:    Boolean,
      default: defaultVerified,
    },

    /**
     * Admin review state for clinical accounts (drives the verification queue):
     *   pending  → waiting for an admin        approved → verified: true
     *   rejected → an admin said no (or revoked access later)
     * Undefined for caregiver / patient / admin.
     */
    /** Mirrors Firebase's email_verified (updated on every GET /api/auth/me). Shown to admins. */
    emailVerified: {
      type:    Boolean,
      default: false,
    },

    /**
     * Consent given at sign-up (DPDP Act 2023): when the person accepted the Terms + Privacy notice and — for
     * caregiver/patient accounts — confirmed they are the child's parent or legal guardian and consent to the
     * child's data being processed. `version` is the date of the documents they accepted.
     */
    consent: {
      termsAt:    { type: Date, default: undefined },
      guardianAt: { type: Date, default: undefined },
      version:    { type: String, default: undefined },
    },

    /** Set by an admin. A disabled account is refused on every route (and switched off in Firebase too). */
    disabled: {
      type:    Boolean,
      default: false,
    },

    verificationStatus: {
      type:    String,
      enum:    ['pending', 'approved', 'rejected'],
      default: function () { return ['therapist', 'clinician'].includes(this.role) ? 'pending' : undefined },
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: false },
  }
)

module.exports = mongoose.model('User', userSchema)
