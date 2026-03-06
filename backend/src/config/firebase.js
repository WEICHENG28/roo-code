const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

const env = require('./env');

let appInstance = null;

function parseServiceAccountFromJson() {
  if (!env.firebaseServiceAccountJson) {
    return null;
  }

  try {
    return JSON.parse(env.firebaseServiceAccountJson);
  } catch {
    return null;
  }
}

function parseServiceAccountFromPath() {
  if (!env.firebaseServiceAccountPath) {
    return null;
  }

  const absolutePath = path.resolve(process.cwd(), env.firebaseServiceAccountPath);
  if (!fs.existsSync(absolutePath)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
  } catch {
    return null;
  }
}

function getCredential() {
  const serviceAccount = parseServiceAccountFromJson() || parseServiceAccountFromPath();
  if (serviceAccount) {
    return admin.credential.cert(serviceAccount);
  }

  return admin.credential.applicationDefault();
}

function isFirebaseConfigured() {
  return Boolean(env.firebaseEnabled && env.firebaseProjectId);
}

function getFirebaseApp() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (appInstance) {
    return appInstance;
  }

  const existing = admin.apps.find((app) => app?.name === 'focus-backend');
  if (existing) {
    appInstance = existing;
    return appInstance;
  }

  appInstance = admin.initializeApp(
    {
      credential: getCredential(),
      projectId: env.firebaseProjectId
    },
    'focus-backend'
  );

  return appInstance;
}

function getFirebaseAuth() {
  const app = getFirebaseApp();
  return app ? admin.auth(app) : null;
}

function getFirestore() {
  const app = getFirebaseApp();
  return app ? admin.firestore(app) : null;
}

module.exports = {
  isFirebaseConfigured,
  getFirebaseApp,
  getFirebaseAuth,
  getFirestore
};

