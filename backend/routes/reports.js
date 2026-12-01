const express             = require('express')
const verifyFirebaseToken = require('../middleware/verifyFirebaseToken')
const requireRole         = require('../middleware/requireRole')
const { CARE_ROLES, CLINICAL_ROLES } = require('../utils/roles')
const c = require('../controllers/reportController')

const router = express.Router()
router.use(verifyFirebaseToken)

// Therapists are read-only and cannot export.
router.post('/export', requireRole([...CARE_ROLES, 'clinician']), c.exportReport)
router.get('/',        requireRole([...CARE_ROLES, ...CLINICAL_ROLES]), c.listReports)

// Sharing a reviewed report with verified care-team professionals (in-app; see docs/DECISIONS.md D-085)
const sender = requireRole([...CARE_ROLES, 'clinician'])
router.post('/share',          sender, c.shareReport)
router.get('/shares',          sender, c.listSent)
router.delete('/shares/:id',   sender, c.revokeShare)
router.get('/shared',          requireRole(CLINICAL_ROLES), c.listShared)
router.get('/shared/:id/download', requireRole(CLINICAL_ROLES), c.downloadShared)

module.exports = router
