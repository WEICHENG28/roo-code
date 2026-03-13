const express = require('express');
const crypto = require('crypto');
const { validate: isUuid, version: uuidVersion } = require('uuid');

const env = require('../config/env');
const { createHttpError } = require('../utils/http-error');
const { inferWithAi } = require('../services/ai-client');
const {
  createInferenceEvent,
  findInferenceEventBySessionAndRequestId
} = require('../db/repositories/inference-events.repository');
const { findSessionById } = require('../db/repositories/sessions.repository');

const router = express.Router();

const DB_ALLOWED_REASONS = new Set(['ai_timeout', 'ai_unavailable']);

function normalizeReason(value, { aiTimeout = false } = {}) {
  if (value == null) {
    return null;
  }

  if (DB_ALLOWED_REASONS.has(value)) {
    return value;
  }

  if (value === 'timeout_or_unavailable') {
    return aiTimeout ? 'ai_timeout' : 'ai_unavailable';
  }

  return null;
}

function isUuidV4(value) {
  if (!isUuid(value)) {
    return false;
  }

  try {
    return uuidVersion(value) === 4;
  } catch {
    return false;
  }
}

function isIsoUtc(value) {
  if (typeof value !== 'string' || !value.endsWith('Z')) {
    return false;
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp);
}

function isStrictBase64(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const normalized = value.trim();
  if (!normalized || normalized.length % 4 !== 0) {
    return false;
  }

  return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalized);
}

function decodeBase64Image(value) {
  const normalized = value.trim();
  return Buffer.from(normalized, 'base64');
}

function toApiResponse(eventRow) {
  return {
    event_id: eventRow.event_id,
    session_id: eventRow.session_id,
    label: eventRow.label,
    confidence: Number(eventRow.confidence),
    model_version: eventRow.model_version,
    latency_ms: Number(eventRow.latency_ms),
    is_degraded: Boolean(eventRow.is_degraded),
    ...(eventRow.reason ? { reason: eventRow.reason } : {}),
    created_at: new Date(eventRow.created_at).toISOString()
  };
}

router.post('/inference/events', async (req, res, next) => {
  try {
    const sessionId = req.body?.session_id;
    const requestId = req.body?.request_id;
    const capturedAt = req.body?.captured_at;
    const imageBase64 = req.body?.image_base64;
    const imageMimeType = req.body?.image_mime_type || req.body?.mime_type;

    if (!isUuid(sessionId)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'session_id must be a valid UUID');
    }

    if (!isUuidV4(requestId)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'request_id must be a valid UUID v4');
    }

    if (!isIsoUtc(capturedAt)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'captured_at must be an ISO 8601 UTC datetime');
    }

    if (!isStrictBase64(imageBase64)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'image_base64 must be a valid Base64 string');
    }

    if (!env.allowedImageMimeTypes.includes(imageMimeType)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'image_mime_type is not allowed');
    }

    const imageBuffer = decodeBase64Image(imageBase64);
    if (!imageBuffer.length) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'image_base64 must decode to non-empty binary');
    }

    if (imageBuffer.length > env.maxImageSizeBytes) {
      throw createHttpError(413, 'PAYLOAD_TOO_LARGE', 'decoded image size exceeds 2 MiB limit');
    }

    const existingEvent = await findInferenceEventBySessionAndRequestId(sessionId, requestId);
    if (existingEvent) {
      if (existingEvent.is_degraded) {
        res.setHeader('X-Inference-Degraded', 'true');
      }

      return res.status(201).json(toApiResponse(existingEvent));
    }

    const session = await findSessionById(sessionId);
    if (!session) {
      throw createHttpError(404, 'RESOURCE_NOT_FOUND', 'Session not found');
    }

    if (session.status !== 'active') {
      throw createHttpError(422, 'BUSINESS_RULE_VIOLATION', 'Session is not active');
    }

    const aiResult = await inferWithAi({
      request_id: requestId,
      session_id: sessionId,
      captured_at: capturedAt,
      mime_type: imageMimeType,
      image_base64: imageBase64
    });

    const normalizedReason = normalizeReason(aiResult.reason, {
      aiTimeout: Boolean(aiResult.ai_timeout)
    });

    const imageSha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');
    const persisted = await createInferenceEvent({
      sessionId,
      requestId,
      capturedAt,
      mimeType: imageMimeType,
      imageSha256,
      label: aiResult.label,
      confidence: aiResult.confidence,
      modelVersion: aiResult.model_version,
      latencyMs: aiResult.latency_ms,
      isDegraded: aiResult.is_degraded,
      reason: normalizedReason,
      aiTimeout: aiResult.ai_timeout,
      fallbackReason: normalizeReason(aiResult.fallback_reason, {
        aiTimeout: Boolean(aiResult.ai_timeout)
      }),
      aiLatencyMs: aiResult.latency_ms
    });

    if (persisted.is_degraded) {
      res.setHeader('X-Inference-Degraded', 'true');
    }

    return res.status(201).json(toApiResponse(persisted));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[inference.routes] create event failed', {
      message: error?.message,
      code: error?.code,
      statusCode: error?.statusCode,
      stack: error?.stack
    });

    if (error?.code === '23505') {
      const existingEvent = await findInferenceEventBySessionAndRequestId(
        req.body?.session_id,
        req.body?.request_id
      );

      if (existingEvent) {
        if (existingEvent.is_degraded) {
          res.setHeader('X-Inference-Degraded', 'true');
        }

        return res.status(201).json(toApiResponse(existingEvent));
      }
    }

    return next(error);
  }
});

module.exports = router;

