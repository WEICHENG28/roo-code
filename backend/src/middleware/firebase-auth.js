const { validate: isUuidV5, v5: uuidv5 } = require('uuid');

const env = require('../config/env');
const { getFirebaseAuth, isFirebaseConfigured } = require('../config/firebase');
const { createHttpError } = require('../utils/http-error');

function mapFirebaseUidToUserId(uid) {
  return uuidv5(uid, env.firebaseUidNamespace);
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

    // NOTE:
    // `checkRevoked=true` requires additional privileged Firebase access and
    // can fail in local/dev setups even when token itself is valid.
    // For this project flow we only need signature + issuer/audience validation.
    const decoded = await auth.verifyIdToken(token);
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
  mapFirebaseUidToUserId
};

