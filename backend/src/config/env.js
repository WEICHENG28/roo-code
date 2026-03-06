const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const toInt = (value, fallback) => {
  if (typeof value !== 'string' || value.trim() === '') {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const toMimeTypes = (value, fallback) => {
  if (typeof value !== 'string') {
    return fallback;
  }

  const parsed = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return parsed.length > 0 ? parsed : fallback;
};

const toBool = (value, fallback = false) => {
  if (typeof value !== 'string' || value.trim() === '') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }

  return fallback;
};

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toInt(process.env.PORT, 3000),
  apiBasePath: process.env.API_BASE_PATH || '/api/v1',
  databaseUrl: process.env.DATABASE_URL || '',
  logLevel: process.env.LOG_LEVEL || 'info',
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:8001/infer',
  aiTimeoutMs: toInt(process.env.AI_TIMEOUT_MS, 1500),
  modelVersion: process.env.MODEL_VERSION || 'focusnet-2026.03',
  maxImageSizeBytes: toInt(process.env.MAX_IMAGE_SIZE_BYTES, 2097152),
  allowedImageMimeTypes: toMimeTypes(process.env.ALLOWED_IMAGE_MIME_TYPES, [
    'image/jpeg',
    'image/png',
    'image/webp'
  ]),
  firebaseEnabled: toBool(process.env.FIREBASE_ENABLED, false),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
  firebaseStatsCollection: process.env.FIREBASE_STATS_COLLECTION || 'focus_session_stats',
  firebaseUidNamespace: process.env.FIREBASE_UID_NAMESPACE || '6ba7b810-9dad-11d1-80b4-00c04fd430c8'
};

