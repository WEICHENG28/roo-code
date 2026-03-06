const express = require('express');
const path = require('path');

function injectModule(relativePath, exportsValue) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  require.cache[absolutePath] = {
    id: absolutePath,
    filename: absolutePath,
    loaded: true,
    exports: exportsValue
  };
}

const sampleEvent = {
  event_id: 'f32f0c45-8f8b-4dbf-b71a-4d5d9ba9f301',
  session_id: '11111111-1111-4111-8111-111111111111',
  label: 'Focus',
  confidence: 0.96,
  model_version: 'focusnet-2026.03',
  latency_ms: 128,
  is_degraded: false,
  reason: null,
  created_at: new Date('2026-03-06T02:00:00.000Z').toISOString()
};

let isDuplicate = false;

injectModule('src/config/env.js', {
  allowedImageMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  maxImageSizeBytes: 2097152
});

injectModule('src/services/ai-client.js', {
  inferWithAi: async () => ({
    label: 'Focus',
    confidence: 0.96,
    model_version: 'focusnet-2026.03',
    latency_ms: 128,
    is_degraded: false,
    fallback_reason: null,
    ai_timeout: false,
    reason: null
  })
});

injectModule('src/db/repositories/sessions.repository.js', {
  findSessionById: async () => ({
    session_id: sampleEvent.session_id,
    status: 'active'
  })
});

injectModule('src/db/repositories/inference-events.repository.js', {
  findInferenceEventBySessionAndRequestId: async () => (isDuplicate ? sampleEvent : null),
  createInferenceEvent: async () => {
    isDuplicate = true;
    return sampleEvent;
  }
});

const inferenceRoutes = require('../src/routes/inference.routes');

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use('/api/v1', inferenceRoutes);

async function run() {
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const payload = {
    request_id: '770e8400-e29b-41d4-a716-446655440000',
    session_id: '11111111-1111-4111-8111-111111111111',
    captured_at: new Date().toISOString(),
    image_mime_type: 'image/jpeg',
    image_base64: Buffer.from('test-image').toString('base64')
  };

  try {
    const first = await fetch(`${baseUrl}/api/v1/inference/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const firstBody = await first.json();

    const second = await fetch(`${baseUrl}/api/v1/inference/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const secondBody = await second.json();

    const pass =
      first.status === 201 &&
      second.status === 201 &&
      firstBody.label === 'Focus' &&
      secondBody.event_id === firstBody.event_id;

    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify(
        {
          test: 'inference image_base64 API request',
          firstStatus: first.status,
          firstBody,
          secondStatus: second.status,
          secondBody,
          pass
        },
        null,
        2
      )
    );

    if (!pass) {
      process.exitCode = 1;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[test-inference-api] failed:', error.message);
    process.exitCode = 1;
  } finally {
    server.close();
  }
}

run();
