const { query } = require('../client');

async function createSession({ userId, plannedDurationMinutes }) {
  const sql = `
    INSERT INTO focus_sessions (
      user_id,
      planned_duration_minutes,
      started_at,
      status,
      focus_rate,
      distracted_count
    )
    VALUES ($1, $2, NOW(), 'active', 0, 0)
    RETURNING session_id, user_id, started_at, status
  `;

  const { rows } = await query(sql, [userId, plannedDurationMinutes]);
  return rows[0];
}

async function findActiveSessionByUser(userId) {
  const sql = `
    SELECT session_id, user_id, status
    FROM focus_sessions
    WHERE user_id = $1
      AND status = 'active'
      AND deleted_at IS NULL
    LIMIT 1
  `;

  const { rows } = await query(sql, [userId]);
  return rows[0] || null;
}

async function findSessionById(sessionId) {
  const sql = `
    SELECT
      session_id,
      user_id,
      started_at,
      ended_at,
      status,
      focus_rate,
      distracted_count
    FROM focus_sessions
    WHERE session_id = $1
      AND deleted_at IS NULL
    LIMIT 1
  `;

  const { rows } = await query(sql, [sessionId]);
  return rows[0] || null;
}

async function stopSession(sessionId) {
  const sql = `
    WITH metrics AS (
      SELECT
        COALESCE(
          SUM(CASE WHEN label = 'Focus' THEN 1 ELSE 0 END)::numeric
          / NULLIF(COUNT(*)::numeric, 0),
          0
        ) AS focus_rate,
        COALESCE(SUM(CASE WHEN label = 'Distracted' THEN 1 ELSE 0 END), 0)::int AS distracted_count
      FROM inference_events
      WHERE session_id = $1
        AND deleted_at IS NULL
    )
    UPDATE focus_sessions
    SET
      ended_at = NOW(),
      status = 'stopped',
      focus_rate = metrics.focus_rate,
      distracted_count = metrics.distracted_count,
      updated_at = NOW()
    FROM metrics
    WHERE focus_sessions.session_id = $1
      AND focus_sessions.deleted_at IS NULL
    RETURNING
      focus_sessions.session_id,
      focus_sessions.ended_at,
      focus_sessions.status,
      focus_sessions.focus_rate,
      focus_sessions.distracted_count
  `;

  const { rows } = await query(sql, [sessionId]);
  return rows[0] || null;
}

module.exports = {
  createSession,
  findActiveSessionByUser,
  findSessionById,
  stopSession
};

