const env = require('../config/env');
const { getFirestore, isFirebaseConfigured } = require('../config/firebase');

function calculateFocusDurationSeconds({ startedAt, endedAt, focusRate }) {
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }

  const totalSeconds = Math.floor((end - start) / 1000);
  const rate = Number(focusRate);
  const normalizedRate = Number.isFinite(rate) ? Math.max(0, Math.min(1, rate)) : 0;
  return Math.round(totalSeconds * normalizedRate);
}

async function writeSessionStatsToFirebase({
  sessionId,
  userId,
  firebaseUid,
  startedAt,
  endedAt,
  focusRate,
  distractedCount
}) {
  if (!isFirebaseConfigured()) {
    return {
      synced: false,
      reason: 'firebase_not_configured'
    };
  }

  const firestore = getFirestore();
  if (!firestore) {
    return {
      synced: false,
      reason: 'firebase_unavailable'
    };
  }

  const focusDurationSeconds = calculateFocusDurationSeconds({ startedAt, endedAt, focusRate });

  const payload = {
    session_id: sessionId,
    user_id: userId,
    firebase_uid: firebaseUid || null,
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    focus_rate: Number(focusRate),
    distracted_count: Number(distractedCount),
    focus_duration_seconds: focusDurationSeconds,
    synced_at: new Date().toISOString()
  };

  await firestore.collection(env.firebaseStatsCollection).doc(sessionId).set(payload, { merge: true });

  return {
    synced: true,
    collection: env.firebaseStatsCollection,
    focus_duration_seconds: focusDurationSeconds
  };
}

module.exports = {
  writeSessionStatsToFirebase,
  calculateFocusDurationSeconds
};

