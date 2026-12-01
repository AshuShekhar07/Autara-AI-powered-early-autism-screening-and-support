const mongoose = require('mongoose')

/**
 * A report a parent (or clinician) chose to share with ONE care-team professional.
 * The PDF is a fixed copy made at the moment of sharing (so later edits don't change what the recipient was sent).
 * It is removed when access is revoked, when the person leaves the care team and when the child/account is deleted.
 */
const sharedReportSchema = new mongoose.Schema(
  {
    childId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Child', required: true },
    screeningId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Screening', required: true },
    sharedBy:       { type: String, required: true },                       // uid
    sharedByRole:   { type: String, required: true },
    recipientUid:   { type: String, required: true },
    recipientRole:  { type: String, enum: ['therapist', 'clinician'], required: true },
    includeFullLog: { type: Boolean, default: false },
    filename:       { type: String, required: true },
    pdf:            { type: Buffer, select: false },                        // fixed copy; unset on revoke
    openedAt:       { type: Date, default: undefined },
    revokedAt:      { type: Date, default: undefined },
    revokedBy:      { type: String, default: undefined },                   // uid, or "replaced" / "left-care-team"
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false } }
)

sharedReportSchema.index({ recipientUid: 1, createdAt: -1 })
sharedReportSchema.index({ childId: 1, screeningId: 1 })

module.exports = mongoose.model('SharedReport', sharedReportSchema)
