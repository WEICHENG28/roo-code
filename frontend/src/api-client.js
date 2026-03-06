import { appConfig } from './config.js';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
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
    const message = body?.error?.message || `Backend login failed (${response.status})`;
    throw new Error(message);
  }

  return body;
}

