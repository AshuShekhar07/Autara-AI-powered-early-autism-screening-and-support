// Replace Firebase Admin token verification. Test tokens look like "uid|email".
// Special uids for edge cases: "expired" (always rejected), "revoked" / "disabled" (rejected only when the
// server asks for the revocation check, i.e. verifyIdToken(token, true)). Calls are recorded in global.__verifyCalls.
global.__verifyCalls = []
global.__firebaseCalls = []
jest.mock('../lib/firebaseAdmin', () => ({
  auth: () => ({
    verifyIdToken: async (token, checkRevoked) => {
      global.__verifyCalls.push({ token, checkRevoked: !!checkRevoked })
      const [uid, email, flag] = String(token).split('|')   // "uid|email|unverified" = email not yet confirmed
      const fail = (code) => { throw Object.assign(new Error(code), { code }) }
      if (!uid || uid === 'invalid') fail('auth/invalid-id-token')
      if (uid === 'expired') fail('auth/id-token-expired')
      if (uid === 'misconfigured') fail('app/invalid-credential')   // server's Firebase Admin key is broken
      if (checkRevoked && uid === 'revoked') fail('auth/id-token-revoked')
      if (checkRevoked && uid === 'disabled') fail('auth/user-disabled')
      return { uid, email, email_verified: flag !== 'unverified' }
    },
    deleteUser: async (uid) => { global.__firebaseCalls.push(['deleteUser', uid]) },
    updateUser: async (uid, props) => { global.__firebaseCalls.push(['updateUser', uid, props]) },
    revokeRefreshTokens: async (uid) => { global.__firebaseCalls.push(['revokeRefreshTokens', uid]) },
  }),
}))
