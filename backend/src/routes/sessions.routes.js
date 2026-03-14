const express = require('express');
const { validate: isUuid } = require('uuid');

const { createHttpError } = require('../utils/http-error');
const {
  createSession,
  findActiveSessionByUser,
  findSessionById,
  stopSession
} = require('../db/repositories/sessions.repository');
const { query } = require('../db/client');
const { firebaseAuthMiddleware } = require('../middleware/firebase-auth');
const { writeSessionStatsToFirebase } = require('../services/firebase-stats.service');

const router = express.Router();

const DEFAULT_USER_ID = '00000000-0000-4000-8000-000000000001';

async function syncSessionStatsSafely({ sessionId, userId, firebaseUid, startedAt, endedAt, focusRate, distractedCount }) {
  try {
    const firebaseResult = await writeSessionStatsToFirebase({
      sessionId,
      userId,
      firebaseUid,
      startedAt,
      endedAt,
      focusRate,
      distractedCount
    });

    return {
      ok: true,
      ...(firebaseResult && typeof firebaseResult === 'object'
        ? firebaseResult
        : { result: firebaseResult })
    };
  } catch (firebaseError) {
    const firebaseErrorMessage = firebaseError?.message || String(firebaseError);
    // eslint-disable-next-line no-console
    console.warn('STOP_SESSION_FIREBASE_SYNC_FAILED', {
      sessionId,
      userId,
      error: firebaseErrorMessage
    });

    return {
      ok: false,
      error: firebaseErrorMessage
    };
  }
}

async function settleActiveSessionsForUser(userId) {
  await query(
    `
      UPDATE focus_sessions
      SET
        status = 'stopped',
        ended_at = NOW(),
        updated_at = NOW()
      WHERE user_id = $1
        AND status = 'active'
        AND deleted_at IS NULL
    `,
    [userId]
  );
}

async function ensureUserExists(userId) {
  await query(
    `
      INSERT INTO users (user_id, email, password_hash, display_name)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) DO NOTHING
    `,
    [userId, `phase2-${userId}@local.test`, 'phase2-placeholder', 'Phase2 User']
  );
}

router.post(['/focus-sessions/start', '/sessions/start'], firebaseAuthMiddleware, async (req, res, next) => {
  try {
    const plannedDurationMinutes = req.body?.planned_duration_minutes;
    const userId = req.user?.user_id || req.auth?.user_id || null;

    if (!Number.isInteger(plannedDurationMinutes) || plannedDurationMinutes < 1 || plannedDurationMinutes > 240) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'planned_duration_minutes must be an integer between 1 and 240');
    }

    if (!userId) {
      throw createHttpError(401, 'AUTH_INVALID_TOKEN', 'Authenticated user_id is missing');
    }

    if (!isUuid(userId)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'authenticated user_id must be a valid UUID');
    }

    const existing = await findActiveSessionByUser(userId);
    if (existing) {
      await settleActiveSessionsForUser(userId);
    }

    await ensureUserExists(userId);
    const session = await createSession({ userId, plannedDurationMinutes });

    return res.status(201).json(session);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('CRITICAL_START_ERROR:', error);
    // eslint-disable-next-line no-console
    console.dir(error, { depth: null });

    if (error?.code === '23505') {
      const userId = req.user?.user_id || req.auth?.user_id || null;
      if (userId) {
        await settleActiveSessionsForUser(userId);

        await ensureUserExists(userId);
        const session = await createSession({ userId, plannedDurationMinutes: req.body?.planned_duration_minutes });
        return res.status(201).json(session);
      }
    }
    return next(error);
  }
});

router.post([
  '/focus-sessions/:session_id/stop',
  '/sessions/:session_id/stop',
  '/sessions/:id/stop'
], firebaseAuthMiddleware, async (req, res, next) => {
  try {
    const sessionId = req.params.session_id || req.params.id;
    if (!isUuid(sessionId)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'session_id must be a valid UUID');
    }

    const session = await findSessionById(sessionId);
    if (!session) {
      throw createHttpError(404, 'RESOURCE_NOT_FOUND', 'Session not found');
    }

    if (session.status !== 'active') {
      throw createHttpError(409, 'SESSION_NOT_ACTIVE', 'Session is not active');
    }

    if (req.auth?.user_id && session.user_id !== req.auth.user_id) {
      throw createHttpError(403, 'BUSINESS_RULE_VIOLATION', 'Session does not belong to current user');
    }

    const stopped = await stopSession(sessionId);
    // eslint-disable-next-line no-console
    console.info('STOP_SESSION_DB_STOPPED', {
      sessionId,
      userId: session.user_id,
      status: stopped?.status || null
    });

    const firebaseSync = await syncSessionStatsSafely({
      sessionId,
      userId: session.user_id,
      firebaseUid: req.auth?.uid || null,
      startedAt: session.started_at,
      endedAt: stopped?.ended_at || new Date().toISOString(),
      focusRate: stopped?.focus_rate,
      distractedCount: stopped?.distracted_count
    });

    // eslint-disable-next-line no-console
    console.info('STOP_SESSION_RESPONSE', {
      sessionId,
      userId: session.user_id,
      firebaseSyncOk: firebaseSync.ok
    });

    return res.status(200).json({
      ...stopped,
      firebaseSync
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('STOP_SESSION_HANDLER_ERROR', {
      sessionId: req.params?.session_id || req.params?.id || null,
      userId: req.auth?.user_id || req.user?.user_id || null,
      error: error?.message || String(error)
    });
    return next(error);
  }
});

router.get('/focus-sessions/:session_id', async (req, res, next) => {
  try {
    const { session_id: sessionId } = req.params;
    if (!isUuid(sessionId)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'session_id must be a valid UUID');
    }

    const session = await findSessionById(sessionId);
    if (!session) {
      throw createHttpError(404, 'RESOURCE_NOT_FOUND', 'Session not found');
    }

    return res.status(200).json(session);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;

