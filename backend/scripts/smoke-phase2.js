const baseUrl = process.env.BASE_URL || 'http://localhost:3000/api/v1';

const sampleImageBase64 = Buffer.from('phase2-smoke-image').toString('base64');

function logStep(title, payload) {
  // eslint-disable-next-line no-console
  console.log(`\n[SMOKE] ${title}`);
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(payload, null, 2));
}

async function callJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(options.headers || {})
    }
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body
  };
}

async function run() {
  const health = await callJson('/health', { method: 'GET', headers: {} });
  logStep('health', health);

  const start = await callJson('/sessions/start', {
    method: 'POST',
    body: JSON.stringify({
      planned_duration_minutes: 25,
      user_id: '00000000-0000-4000-8000-000000000001'
    })
  });
  logStep('session start', start);

  const sessionId = start.body?.session_id;
  const requestId = '770e8400-e29b-41d4-a716-446655440000';

  if (!sessionId) {
    // eslint-disable-next-line no-console
    console.log('\n[SMOKE] skip inference: session_id unavailable');
    return;
  }

  const inferencePayload = {
    request_id: requestId,
    session_id: sessionId,
    captured_at: new Date().toISOString(),
    image_mime_type: 'image/jpeg',
    image_base64: sampleImageBase64
  };

  const inferenceCreate = await callJson('/inference/events', {
    method: 'POST',
    body: JSON.stringify(inferencePayload)
  });
  logStep('inference create', inferenceCreate);

  const inferenceDuplicate = await callJson('/inference/events', {
    method: 'POST',
    body: JSON.stringify(inferencePayload)
  });
  logStep('inference duplicate', inferenceDuplicate);

  const stop = await callJson(`/sessions/${sessionId}/stop`, {
    method: 'POST',
    body: JSON.stringify({})
  });
  logStep('session stop', stop);
}

run().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('[SMOKE] failed:', error.message);
  process.exit(1);
});

