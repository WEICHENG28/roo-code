import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';
import {
  getFirestore,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs
} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js';

import { appConfig } from './config.js';

let firebaseApp = null;
let auth = null;
let db = null;

const REQUIRED_FIREBASE_KEYS = [
  'firebaseApiKey',
  'firebaseAuthDomain',
  'firebaseProjectId',
  'firebaseAppId'
];

function getMissingFirebaseKeys() {
  return REQUIRED_FIREBASE_KEYS.filter((key) => !appConfig[key]);
}

function hasFirebaseConfig() {
  return getMissingFirebaseKeys().length === 0;
}

export function initFirebase() {
  const missingKeys = getMissingFirebaseKeys();
  if (missingKeys.length > 0) {
    console.error('[auth][firebase] missing config keys', { missingKeys });
    return { enabled: false, reason: 'missing_config', missingKeys };
  }

  if (!firebaseApp) {
    try {
      firebaseApp = initializeApp({
        apiKey: appConfig.firebaseApiKey,
        authDomain: appConfig.firebaseAuthDomain,
        projectId: appConfig.firebaseProjectId,
        appId: appConfig.firebaseAppId
      });
      auth = getAuth(firebaseApp);
      db = getFirestore(firebaseApp);
      console.info('[auth][firebase] initialized');
    } catch (error) {
      console.error('[auth][firebase] initialize failed', error);
      return { enabled: false, reason: 'init_failed', error };
    }
  }

  return { enabled: true };
}

export async function loginWithEmail(email, password) {
  if (!auth) {
    const error = new Error('Firebase auth is not initialized');
    error.code = 'auth/not-initialized';
    throw error;
  }

  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    console.info('[auth][firebase] login success', {
      uid: result.user?.uid,
      email: result.user?.email || null
    });
    return result.user;
  } catch (error) {
    console.error('[auth][firebase] login failed', {
      code: error?.code,
      message: error?.message
    });
    throw error;
  }
}

export async function logoutFirebase() {
  if (!auth) {
    return;
  }
  await signOut(auth);
}

export function observeAuthState(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }

  return onAuthStateChanged(auth, callback);
}

export async function getIdToken(forceRefresh = false) {
  if (!auth?.currentUser) {
    return null;
  }
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function loadRecentFirebaseStats({ uid, maxRows = 10 }) {
  if (!db || !uid) {
    return [];
  }

  const ref = collection(db, appConfig.firebaseStatsCollection);
  const q = query(
    ref,
    where('firebase_uid', '==', uid),
    orderBy('ended_at', 'desc'),
    limit(maxRows)
  );
  const snap = await getDocs(q);

  return snap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data()
  }));
}

