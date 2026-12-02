const express             = require('express')
const verifyFirebaseToken = require('../middleware/verifyFirebaseToken')
const requireRole         = require('../middleware/requireRole')
const { rateLimit }       = require('../lib/rateLimit')
const { CARE_ROLES }      = require('../utils/roles')
const { askAutara }       = require('../controllers/assistantController')
const aiClient            = require('../lib/aiClient')
const { ok }              = require('../utils/respond')

const router = express.Router()

const limit = rateLimit({
  max: Number(process.env.ASK_RATE_LIMIT_PER_HOUR) || 20,
  windowMs: 60 * 60 * 1000,
  key: (req) => req.dbUser.uid,
  store: 'mongo',        // survives restarts, shared across instances (D-059)
  name: 'ask',
})

router.post('/ask', verifyFirebaseToken, requireRole(CARE_ROLES), limit, askAutara)

// The Ask page calls this when it opens: it starts waking the AI service (free hosting puts it to sleep) so the first
// question is not the one that waits for the cold start. Returns at once.
router.get('/warmup', verifyFirebaseToken, requireRole(CARE_ROLES), (_req, res) => {
  aiClient.warm().catch(() => {})
  ok(res, { warming: true })
})

module.exports = router
module.exports.limit = limit
