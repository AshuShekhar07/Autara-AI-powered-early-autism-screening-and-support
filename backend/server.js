require('dotenv').config()

const dns = require('dns')
const mongoose = require('mongoose')

// Use reliable public DNS resolvers for MongoDB Atlas SRV lookup.
// This works around the local DNS resolver returning ECONNREFUSED.
// Skipped for plain mongodb:// URIs (local / docker), which don't need SRV.
if ((process.env.MONGODB_URI || '').startsWith('mongodb+srv://')) {
  dns.setServers(['1.1.1.1', '8.8.8.8'])
}

// ── Validate required env vars ──
const REQUIRED_ENV = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'MONGODB_URI',
]

for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`[startup] Missing required environment variable: ${key}`)
    console.error('Copy backend/.env.example to backend/.env and fill in all values.')
    process.exit(1)
  }
}

if (!process.env.AI_SERVICE_KEY) {
  console.warn('[startup] AI_SERVICE_KEY is not set — screening scoring and AI insights will fail until it is.')
}

const app = require('./app')

/**
 * Start-up self-check of the Firebase Admin credentials (FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY).
 * Looks up a user id that does not exist: "user not found" proves the credentials work; anything else is logged
 * with the reason, so a bad deployment setting shows up in the logs at start-up instead of as "invalid token".
 */
async function checkFirebaseAdmin() {
  try {
    await require('./lib/firebaseAdmin').auth().getUser('autara-startup-credentials-check')
    console.log('[startup] Firebase Admin credentials OK')
  } catch (err) {
    if (err?.code === 'auth/user-not-found') return console.log('[startup] Firebase Admin credentials OK')
    console.error('[startup] Firebase Admin credentials NOT working:', err?.code, '-', String(err?.message || '').slice(0, 300))
    console.error('[startup] Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (no quotes, keep the \\n).')
  }
}
const PORT = process.env.PORT || 4000

/**
 * Free hosting puts the AI service to sleep after ~15 minutes without traffic, and waking it takes 30-60 s, which used to
 * make the first question of a session fail. While this backend is awake it pings the AI service every 10 minutes
 * (and once at start-up). Set KEEP_AI_WARM=false to switch this off.
 */
function keepAiAwake() {
  if (process.env.KEEP_AI_WARM === 'false' || !process.env.AI_SERVICE_URL) return
  const aiClient = require('./lib/aiClient')
  const ping = () => aiClient.warm().catch(() => {})
  ping()
  setInterval(ping, 10 * 60 * 1000).unref()
}

// ── MongoDB + listen ──
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    // Never log the MongoDB URI because it contains credentials.
    console.log('[mongodb] Connected to MongoDB')
    app.listen(PORT, () => {
      console.log(`[server] Autara backend running on http://localhost:${PORT}`)
      checkFirebaseAdmin()
      keepAiAwake()
    })
  })
  .catch((err) => {
    console.error('[mongodb] Connection failed:', err.message)
    process.exit(1)
  })
