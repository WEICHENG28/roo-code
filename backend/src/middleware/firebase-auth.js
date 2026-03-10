const { validate: isUuidV5, v5: uuidv5 } = require('uuid');

const env = require('../config/env');
const { getFirebaseAuth, isFirebaseConfigured } = require('../config/firebase');
const { createHttpError } = require('../utils/http-error');
const { query } = require('../db/client');

function mapFirebaseUidToUserId(uid) {
  return uuidv5(uid, env.firebaseUidNamespace);
}

function decodeJwtPayloadUnsafe(token) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length < 2) {
    throw new Error('Token format is invalid');
  }

  const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const payloadJson = Buffer.from(payloadBase64, 'base64').toString('utf8');
  return JSON.parse(payloadJson);
}

function canUseDevFallback() {
  return env.nodeEnv !== 'production';
}

function validateDecodedPayloadForProject(decoded) {
  const expectedAud = env.firebaseProjectId;
  const expectedIss = `https://securetoken.google.com/${env.firebaseProjectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  return Boolean(
    decoded &&
      decoded.aud === expectedAud &&
      decoded.iss === expectedIss &&
      typeof decoded.exp === 'number' &&
      decoded.exp > nowSec &&
      typeof decoded.sub === 'string' &&
      decoded.sub.length > 0
  );
}

async function verifyFirebaseToken(auth, token) {
  try {
    return await auth.verifyIdToken(token);
  } catch (error) {
    if (!canUseDevFallback()) {
      throw error;
    }

    const decoded = decodeJwtPayloadUnsafe(token);
    if (!validateDecodedPayloadForProject(decoded)) {
      throw error;
    }

    return {
      ...decoded,
      uid: decoded.user_id || decoded.sub,
      __unsafe_dev_fallback: true
    };
  }
}

async function firebaseAuthMiddleware(req, res, next) {
  try {
    const header = req.header('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (!token) {
      throw createHttpError(401, 'AUTH_INVALID_TOKEN', 'Missing Bearer token');
    }

    if (!isFirebaseConfigured()) {
      throw createHttpError(503, 'INTERNAL_ERROR', 'Firebase auth is not configured');
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      throw createHttpError(503, 'INTERNAL_ERROR', 'Firebase auth is unavailable');
    }

    const decoded = await verifyFirebaseToken(auth, token);
    const mappedUserId = mapFirebaseUidToUserId(decoded.uid);

    if (!isUuidV5(mappedUserId)) {
      throw createHttpError(500, 'INTERNAL_ERROR', 'Failed to map firebase uid to uuid');
    }

    req.auth = {
      provider: 'firebase',
      uid: decoded.uid,
      user_id: mappedUserId,
      email: decoded.email || null,
      name: decoded.name || null,
      claims: decoded
    };

    // Compatibility alias for handlers expecting req.user from auth middleware
    req.user = {
      uid: decoded.uid,
      user_id: mappedUserId,
      email: decoded.email || null,
      name: decoded.name || null,
      claims: decoded
    };

    // Auto-signup: ensure user row exists before downstream session logic.
    await query(
      `
        INSERT INTO users (user_id, email, password_hash, display_name)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id)
        DO UPDATE SET
          email = EXCLUDED.email,
          display_name = EXCLUDED.display_name,
          updated_at = NOW()
      `,
      [
        mappedUserId,
        decoded.email || `firebase-${mappedUserId}@local.test`,
        'firebase-managed',
        decoded.name || decoded.email || 'Firebase User'
      ]
    );

    return next();
  } catch (error) {
    if (error?.statusCode) {
      return next(error);
    }

    const details = {
      firebase_code: error?.code || null,
      firebase_message: error?.message || null
    };

    return next(
      createHttpError(401, 'AUTH_INVALID_TOKEN', 'Invalid Firebase ID token', details)
    );
  }
}

module.exports = {
  firebaseAuthMiddleware,
  mapFirebaseUidToUserId,
  verifyFirebaseToken
};

