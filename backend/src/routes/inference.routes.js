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

    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'image_base64 must be non-empty');
    }

    if (!env.allowedImageMimeTypes.includes(imageMimeType)) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'image_mime_type is not allowed');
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

    const imageSha256 = crypto.createHash('sha256').update(imageBase64).digest('hex');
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
      reason: aiResult.fallback_reason,
      aiTimeout: aiResult.ai_timeout,
      fallbackReason: aiResult.reason,
      aiLatencyMs: aiResult.latency_ms
    });

    if (persisted.is_degraded) {
      res.setHeader('X-Inference-Degraded', 'true');
    }

    return res.status(201).json(toApiResponse(persisted));
  } catch (error) {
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

