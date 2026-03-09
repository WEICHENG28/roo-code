import { appConfig } from './config.js';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildBackendError(response, body) {
  const backendCode = body?.error?.code || 'backend/login-failed';
  const backendMessage = body?.error?.message || `Backend login failed (${response.status})`;
  const backendDetails = body?.error?.details || null;
  const detailsText = backendDetails
    ? ` details=${JSON.stringify(backendDetails)}`
    : '';
  const fullMessage = `${backendMessage} (code=${backendCode})${detailsText}`;
  const error = new Error(fullMessage);
  error.code = backendCode;
  error.status = response.status;
  error.payload = body;
  error.details = backendDetails;
  return error;
}

export async function fetchHealth() {
  const response = await fetch(`${appConfig.apiBaseUrl}/health`, {
    method: 'GET'
  });

  const body = await parseJsonSafe(response);
  return {
    status: response.status,
    body
  };
}

export async function backendLoginWithFirebaseIdToken(idToken) {
  try {
    const response = await fetch(`${appConfig.apiBaseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ id_token: idToken })
    });

    const body = await parseJsonSafe(response);
    if (!response.ok) {
      const error = buildBackendError(response, body);
      console.error('[auth][backend] login failed', {
        code: error.code,
        status: error.status,
        message: error.message
      });
      throw error;
    }

    console.info('[auth][backend] login success');
    return body;
  } catch (error) {
    if (error?.status) {
      throw error;
    }

    const networkError = new Error('無法連線至後端登入服務，請檢查網路或後端是否啟動 (code=backend/network-error)');
    networkError.code = 'backend/network-error';
    networkError.cause = error;
    console.error('[auth][backend] network error', error);
    throw networkError;
  }
}

export async function startFocusSession({ idToken, plannedDurationMinutes = 25 }) {
  const response = await fetch(`${appConfig.apiBaseUrl}/sessions/start`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({
      planned_duration_minutes: plannedDurationMinutes
    })
  });

  const body = await parseJsonSafe(response);
  if (!response.ok) {
    throw buildBackendError(response, body);
  }

  return body;
}

export async function stopFocusSession({ idToken, sessionId }) {
  const response = await fetch(`${appConfig.apiBaseUrl}/sessions/${sessionId}/stop`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({})
  });

  const body = await parseJsonSafe(response);
  if (!response.ok) {
    throw buildBackendError(response, body);
  }

  return body;
}

export async function uploadInferenceEvent({
  idToken,
  sessionId,
  requestId,
  capturedAt,
  imageBase64,
  imageMimeType = 'image/jpeg'
}) {
  const response = await fetch(`${appConfig.apiBaseUrl}/inference/events`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({
      request_id: requestId,
      session_id: sessionId,
      captured_at: capturedAt,
      image_mime_type: imageMimeType,
      image_base64: imageBase64
    })
  });

  const body = await parseJsonSafe(response);
  if (!response.ok) {
    throw buildBackendError(response, body);
  }

  return body;
}

