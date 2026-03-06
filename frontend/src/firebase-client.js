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

function hasFirebaseConfig() {
  return Boolean(
    appConfig.firebaseApiKey &&
      appConfig.firebaseAuthDomain &&
      appConfig.firebaseProjectId &&
      appConfig.firebaseAppId
  );
}

export function initFirebase() {
  if (!hasFirebaseConfig()) {
    return { enabled: false, reason: 'missing_config' };
  }

  if (!firebaseApp) {
    firebaseApp = initializeApp({
      apiKey: appConfig.firebaseApiKey,
      authDomain: appConfig.firebaseAuthDomain,
      projectId: appConfig.firebaseProjectId,
      appId: appConfig.firebaseAppId
    });
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
  }

  return { enabled: true };
}

export async function loginWithEmail(email, password) {
  if (!auth) {
    throw new Error('Firebase auth is not initialized');
  }

  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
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

