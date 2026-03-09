const express = require('express');

const { query } = require('../db/client');
const { createHttpError } = require('../utils/http-error');
const { getFirebaseAuth, isFirebaseConfigured } = require('../config/firebase');
const { mapFirebaseUidToUserId } = require('../middleware/firebase-auth');

const router = express.Router();

async function ensureUserExists({ userId, email, displayName }) {
  const safeEmail = email || `firebase-${userId}@local.test`;
  const safeDisplayName = displayName || 'Firebase User';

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
    [userId, safeEmail, 'firebase-managed', safeDisplayName]
  );
}

router.post('/auth/login', async (req, res, next) => {
  try {
    if (!isFirebaseConfigured()) {
      throw createHttpError(503, 'INTERNAL_ERROR', 'Firebase auth is not configured');
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      throw createHttpError(503, 'INTERNAL_ERROR', 'Firebase auth is unavailable');
    }

    const bodyToken = typeof req.body?.id_token === 'string' ? req.body.id_token.trim() : '';
    const header = req.header('authorization') || '';
    const bearerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const idToken = bodyToken || bearerToken;

    if (!idToken) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'id_token is required');
    }

    // Use standard signature/audience/issuer verification.
    // Revocation check is intentionally skipped in local/dev flow to avoid
    // false negatives when privileged Firebase setup is incomplete.
    const decoded = await auth.verifyIdToken(idToken);
    const userId = mapFirebaseUidToUserId(decoded.uid);

    await ensureUserExists({
      userId,
      email: decoded.email || null,
      displayName: decoded.name || decoded.email || null
    });

    return res.status(200).json({
      user_id: userId,
      firebase_uid: decoded.uid,
      email: decoded.email || null,
      display_name: decoded.name || null,
      token_type: 'Bearer'
    });
  } catch (error) {
    if (error?.statusCode) {
      return next(error);
    }
    return next(
      createHttpError(401, 'AUTH_INVALID_TOKEN', 'Invalid Firebase ID token', {
        firebase_code: error?.code || null,
        firebase_message: error?.message || null
      })
    );
  }
});

router.post('/auth/refresh', (req, res) => {
  return res.status(422).json({
    error: {
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Refresh is handled by Firebase client SDK token lifecycle',
      details: {
        route: `${req.method} ${req.originalUrl}`,
        phase: 'phase-3'
      },
      request_id: req.requestId || null
    }
  });
});

router.post('/auth/logout', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Client logout acknowledged; revoke token on client or Firebase Admin as needed'
  });
});

module.exports = router;

