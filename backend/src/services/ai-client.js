const env = require('../config/env');

function fallbackResult({ timeout }) {
  return {
    label: 'unknown',
    confidence: 0,
    model_version: env.modelVersion,
    latency_ms: timeout ? env.aiTimeoutMs : 0,
    reason: 'timeout_or_unavailable',
    is_degraded: true,
    ai_timeout: Boolean(timeout),
    fallback_reason: timeout ? 'ai_timeout' : 'ai_unavailable'
  };
}

async function inferWithAi(payload) {
  if (!env.aiServiceUrl || typeof env.aiServiceUrl !== 'string') {
    return fallbackResult({ timeout: false });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  try {
    const response = await fetch(env.aiServiceUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        ...payload,
        timeout_ms: env.aiTimeoutMs
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      return fallbackResult({ timeout: false });
    }

    const data = await response.json();
    const latencyMs = Number.isInteger(data.latency_ms) && data.latency_ms >= 0
      ? data.latency_ms
      : 0;

    return {
      label: data.label,
      confidence: Number(data.confidence),
      model_version: data.model_version || env.modelVersion,
      latency_ms: latencyMs,
      reason: null,
      is_degraded: false,
      ai_timeout: false,
      fallback_reason: null
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      return fallbackResult({ timeout: true });
    }

    return fallbackResult({ timeout: false });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  inferWithAi
};

