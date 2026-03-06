const { randomUUID } = require('crypto');

const baseUrl = process.env.BASE_URL || 'http://localhost:3000/api/v1';
const token = process.env.FIREBASE_TEST_TOKEN || '';

async function callJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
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
    body
  };
}

async function run() {
  if (!token) {
    // eslint-disable-next-line no-console
    console.log('[SMOKE:PHASE3] skipped: FIREBASE_TEST_TOKEN is not set');
    process.exit(0);
  }

  const login = await callJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ id_token: token })
  });

  // eslint-disable-next-line no-console
  console.log('[SMOKE:PHASE3] login', JSON.stringify(login, null, 2));

  if (login.status !== 200) {
    process.exit(1);
  }

  const start = await callJson('/sessions/start', {
    method: 'POST',
    body: JSON.stringify({ planned_duration_minutes: 1 })
  });

  // eslint-disable-next-line no-console
  console.log('[SMOKE:PHASE3] start', JSON.stringify(start, null, 2));

  if (start.status !== 201 || !start.body?.session_id) {
    process.exit(1);
  }

  const sessionId = start.body.session_id;
  const inferencePayload = {
    request_id: randomUUID(),
    session_id: sessionId,
    captured_at: new Date().toISOString(),
    image_mime_type: 'image/jpeg',
    image_base64: Buffer.from('phase3-firebase-smoke').toString('base64')
  };

  const inference = await callJson('/inference/events', {
    method: 'POST',
    body: JSON.stringify(inferencePayload)
  });

  // eslint-disable-next-line no-console
  console.log('[SMOKE:PHASE3] inference', JSON.stringify(inference, null, 2));

  if (inference.status !== 201) {
    process.exit(1);
  }

  const stop = await callJson(`/sessions/${sessionId}/stop`, {
    method: 'POST',
    body: JSON.stringify({})
  });

  // eslint-disable-next-line no-console
  console.log('[SMOKE:PHASE3] stop', JSON.stringify(stop, null, 2));

  const firebaseSynced = stop.body?.firebase_sync?.synced;
  if (stop.status !== 200 || typeof firebaseSynced !== 'boolean') {
    process.exit(1);
  }
}

run().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('[SMOKE:PHASE3] failed:', error.message);
  process.exit(1);
});

