const { query } = require('../client');

async function createInferenceEvent({
  sessionId,
  requestId,
  capturedAt,
  mimeType,
  imageSha256,
  label,
  confidence,
  modelVersion,
  latencyMs,
  isDegraded,
  reason,
  aiTimeout,
  fallbackReason,
  aiLatencyMs
}) {
  const sql = `
    INSERT INTO inference_events (
      session_id,
      request_id,
      captured_at,
      mime_type,
      image_sha256,
      label,
      confidence,
      model_version,
      latency_ms,
      ai_timeout,
      fallback_reason,
      ai_latency_ms,
      is_degraded,
      reason,
      created_at,
      updated_at
    )
    VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9, $10,
      $11, $12, $13, $14, NOW(), NOW()
    )
    RETURNING
      event_id,
      session_id,
      label,
      confidence,
      model_version,
      latency_ms,
      ai_timeout,
      fallback_reason,
      ai_latency_ms,
      is_degraded,
      reason,
      created_at
  `;

  const params = [
    sessionId,
    requestId,
    capturedAt,
    mimeType,
    imageSha256,
    label,
    confidence,
    modelVersion,
    latencyMs,
    aiTimeout,
    fallbackReason,
    aiLatencyMs,
    isDegraded,
    reason
  ];

  const { rows } = await query(sql, params);
  return rows[0];
}

async function findInferenceEventBySessionAndRequestId(sessionId, requestId) {
  const sql = `
    SELECT
      event_id,
      session_id,
      label,
      confidence,
      model_version,
      latency_ms,
      ai_timeout,
      fallback_reason,
      ai_latency_ms,
      is_degraded,
      reason,
      created_at
    FROM inference_events
    WHERE session_id = $1
      AND request_id = $2
      AND deleted_at IS NULL
    LIMIT 1
  `;

  const { rows } = await query(sql, [sessionId, requestId]);
  return rows[0] || null;
}

module.exports = {
  createInferenceEvent,
  findInferenceEventBySessionAndRequestId
};

