import { appConfig } from './config.js';
import {
  initFirebase,
  loginWithEmail,
  logoutFirebase,
  observeAuthState,
  getIdToken,
  loadRecentFirebaseStats
} from './firebase-client.js';
import {
  fetchHealth,
  backendLoginWithFirebaseIdToken,
  startFocusSession,
  stopFocusSession,
  uploadInferenceEvent
} from './api-client.js';
import { renderDashboard } from './dashboard.js';

const loginForm = document.getElementById('loginForm');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const loginSubmitButton = document.getElementById('loginSubmitButton');
const loginHint = document.getElementById('loginHint');
const loginError = document.getElementById('loginError');
const appError = document.getElementById('appError');
const loginPanel = document.getElementById('loginPanel');
const dashboardPanel = document.getElementById('dashboardPanel');
const userGreeting = document.getElementById('userGreeting');
const logoutButton = document.getElementById('logoutButton');
const refreshButton = document.getElementById('refreshButton');
const debugOutput = document.getElementById('debugOutput');

const startFocusButton = document.getElementById('startFocusButton');
const stopFocusButton = document.getElementById('stopFocusButton');
const monitorStatus = document.getElementById('monitorStatus');
const cameraPreview = document.getElementById('cameraPreview');
const liveTotalCount = document.getElementById('liveTotalCount');
const liveFocusCount = document.getElementById('liveFocusCount');
const liveDistractedCount = document.getElementById('liveDistractedCount');
const liveFocusRate = document.getElementById('liveFocusRate');
const latestLabel = document.getElementById('latestLabel');

let currentUser = null;
const loginButtonDefaultText = loginSubmitButton?.textContent || '登入';

const monitoringState = {
  isRunning: false,
  sessionId: null,
  stream: null,
  timerId: null,
  intervalMs: 5000,
  totalCount: 0,
  focusCount: 0,
  distractedCount: 0,
  latestInferenceLabel: '-'
};

function isAuthInvalidTokenError(error) {
  return error?.code === 'AUTH_INVALID_TOKEN';
}

async function runWithFirebaseTokenRetry(task, { forceRefreshFirst = false } = {}) {
  let token = await getIdToken(forceRefreshFirst);
  if (!token) {
    throw new Error('無法取得 Firebase token。');
  }

  try {
    return await task(token);
  } catch (error) {
    if (!isAuthInvalidTokenError(error)) {
      throw error;
    }

    const refreshedToken = await getIdToken(true);
    if (!refreshedToken) {
      throw error;
    }

    return task(refreshedToken);
  }
}

function showMessage(element, message) {
  if (!element) return;
  element.textContent = message || '';
  element.classList.toggle('hidden', !message);
}

function setDebugStatus(status, detail = '') {
  const text = detail ? `${status} | ${detail}` : status;
  console.info('[auth][ui][debug-status]', text);
  if (!debugOutput) return;
  const timestamp = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  debugOutput.textContent = `[${timestamp}] ${text}`;
}

function formatErrorCode(code) {
  return code ? `（${code}）` : '';
}

function formatFirebaseAuthError(error) {
  const code = error?.code || 'auth/unknown';
  const messageByCode = {
    'auth/invalid-api-key': 'Firebase API Key 無效，請檢查 index.html 的 Firebase 設定。',
    'auth/network-request-failed': 'Firebase 網路連線失敗，請檢查網路或稍後再試。',
    'auth/invalid-credential': '帳號或密碼錯誤，請重新確認。',
    'auth/user-not-found': '找不到此帳號，請確認 Email 是否正確。',
    'auth/wrong-password': '密碼錯誤，請重新輸入。',
    'auth/too-many-requests': '嘗試次數過多，請稍後再試。'
  };

  const message = messageByCode[code] || error?.message || 'Firebase 登入失敗';
  return `${message} ${formatErrorCode(code)}`.trim();
}

function setLoginSubmitting(isSubmitting) {
  if (!loginSubmitButton) return;
  loginSubmitButton.disabled = isSubmitting;
  loginSubmitButton.classList.toggle('is-loading', isSubmitting);
  loginSubmitButton.textContent = isSubmitting ? '登入中…' : loginButtonDefaultText;
}

function setLoggedInView(isLoggedIn) {
  loginPanel.classList.toggle('hidden', isLoggedIn);
  dashboardPanel.classList.toggle('hidden', !isLoggedIn);
  logoutButton.disabled = !isLoggedIn;
  refreshButton.disabled = !isLoggedIn;
}

function updateLiveStatsView() {
  const total = monitoringState.totalCount;
  const rate = total > 0 ? Math.round((monitoringState.focusCount / total) * 100) : 0;
  if (liveTotalCount) liveTotalCount.textContent = String(total);
  if (liveFocusCount) liveFocusCount.textContent = String(monitoringState.focusCount);
  if (liveDistractedCount) liveDistractedCount.textContent = String(monitoringState.distractedCount);
  if (liveFocusRate) liveFocusRate.textContent = `${rate}%`;
  if (latestLabel) latestLabel.textContent = monitoringState.latestInferenceLabel;
}

function resetLiveStats() {
  monitoringState.totalCount = 0;
  monitoringState.focusCount = 0;
  monitoringState.distractedCount = 0;
  monitoringState.latestInferenceLabel = '-';
  updateLiveStatsView();
}

function toFiniteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function applyStoppedSessionSnapshot(stoppedSession) {
  if (!stoppedSession || typeof stoppedSession !== 'object') {
    return;
  }

  const summary = stoppedSession.inference_summary && typeof stoppedSession.inference_summary === 'object'
    ? stoppedSession.inference_summary
    : null;

  const summaryTotal = toFiniteNumber(summary?.total_events);
  const summaryFocus = toFiniteNumber(summary?.focus_events);
  const summaryDistracted = toFiniteNumber(summary?.distracted_events);
  const stoppedFocusRate = toFiniteNumber(stoppedSession.focus_rate);
  const stoppedDistractedCount = toFiniteNumber(stoppedSession.distracted_count);

  if (summaryTotal !== null && summaryTotal >= 0) {
    monitoringState.totalCount = Math.round(summaryTotal);
  }

  if (summaryFocus !== null && summaryFocus >= 0) {
    monitoringState.focusCount = Math.round(summaryFocus);
  } else if (stoppedFocusRate !== null && monitoringState.totalCount > 0) {
    monitoringState.focusCount = Math.max(0, Math.min(
      monitoringState.totalCount,
      Math.round(monitoringState.totalCount * stoppedFocusRate)
    ));
  }

  if (summaryDistracted !== null && summaryDistracted >= 0) {
    monitoringState.distractedCount = Math.round(summaryDistracted);
  } else if (stoppedDistractedCount !== null && stoppedDistractedCount >= 0) {
    monitoringState.distractedCount = Math.round(stoppedDistractedCount);
  }

  const minTotal = monitoringState.focusCount + monitoringState.distractedCount;
  if (monitoringState.totalCount < minTotal) {
    monitoringState.totalCount = minTotal;
  }

  updateLiveStatsView();
}

function setMonitorStatus(text) {
  showMessage(monitorStatus, text);
}

function stopCameraStream() {
  if (monitoringState.stream) {
    monitoringState.stream.getTracks().forEach((track) => track.stop());
    monitoringState.stream = null;
  }
  if (cameraPreview) {
    cameraPreview.srcObject = null;
  }
}

function stopCaptureTimer() {
  if (monitoringState.timerId) {
    clearInterval(monitoringState.timerId);
    monitoringState.timerId = null;
  }
}

function getVideoFrameBase64(videoEl) {
  const canvas = document.createElement('canvas');
  canvas.width = videoEl.videoWidth || 640;
  canvas.height = videoEl.videoHeight || 480;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

async function captureAndUploadOnce() {
  if (!monitoringState.isRunning || !monitoringState.sessionId || !monitoringState.stream || !cameraPreview) {
    return;
  }

  const imageBase64 = getVideoFrameBase64(cameraPreview);
  const requestId = crypto.randomUUID();
  const capturedAt = new Date().toISOString();

  const inference = await runWithFirebaseTokenRetry(
    (idToken) => uploadInferenceEvent({
      idToken,
      sessionId: monitoringState.sessionId,
      requestId,
      capturedAt,
      imageBase64,
      imageMimeType: 'image/jpeg'
    }),
    { forceRefreshFirst: false }
  );

  monitoringState.totalCount += 1;
  if (inference.label === 'Focus') {
    monitoringState.focusCount += 1;
  } else if (inference.label === 'Distracted') {
    monitoringState.distractedCount += 1;
  }
  monitoringState.latestInferenceLabel = inference.label;
  updateLiveStatsView();

  setMonitorStatus(`監測中：最新判定 ${inference.label}（${new Date().toLocaleTimeString('zh-TW', { hour12: false })}）`);
}

async function startMonitoring() {
  if (monitoringState.isRunning) return;
  if (!currentUser) {
    showMessage(appError, '請先登入後再開始專注監測。');
    return;
  }

  try {
    showMessage(appError, '');
    setDebugStatus('monitor-starting');
    setMonitorStatus('申請鏡頭權限中…');
    startFocusButton.disabled = true;

    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    monitoringState.stream = stream;
    cameraPreview.srcObject = stream;
    await cameraPreview.play();

    const session = await runWithFirebaseTokenRetry(
      (idToken) => startFocusSession({ idToken, plannedDurationMinutes: 25 }),
      { forceRefreshFirst: true }
    );

    monitoringState.sessionId = session.session_id;
    monitoringState.isRunning = true;
    resetLiveStats();
    setMonitorStatus('監測已開始，每 5 秒自動截圖並送往後端推論。');

    stopFocusButton.disabled = false;
    startFocusButton.disabled = true;

    await captureAndUploadOnce();
    monitoringState.timerId = setInterval(() => {
      captureAndUploadOnce().catch((error) => {
        console.error('[monitor] capture/upload failed', error);
        setMonitorStatus(`監測中（部分失敗）：${error.message}`);
      });
    }, monitoringState.intervalMs);

    setDebugStatus('monitor-started', `session_id=${monitoringState.sessionId}`);
  } catch (error) {
    setDebugStatus('monitor-start-failed', error?.message || 'unknown');
    showMessage(appError, `開始監測失敗：${error.message}`);
    setMonitorStatus('監測尚未啟動。');
    stopCaptureTimer();
    stopCameraStream();
    monitoringState.isRunning = false;
    monitoringState.sessionId = null;
    startFocusButton.disabled = false;
    stopFocusButton.disabled = true;
  }
}

async function stopMonitoring() {
  if (!monitoringState.isRunning) return;

  stopCaptureTimer();
  stopFocusButton.disabled = true;
  setMonitorStatus('停止監測中…');
  let stoppedSession = null;

  try {
    if (monitoringState.sessionId) {
      stoppedSession = await runWithFirebaseTokenRetry(
        (idToken) => stopFocusSession({ idToken, sessionId: monitoringState.sessionId }),
        { forceRefreshFirst: false }
      );
      applyStoppedSessionSnapshot(stoppedSession);
    }
  } catch (error) {
    console.warn('[monitor] stop session failed', error);
    showMessage(appError, `停止專注時發生警告：${error.message}`);
  } finally {
    monitoringState.isRunning = false;
    monitoringState.sessionId = null;
    stopCameraStream();
    startFocusButton.disabled = false;
    stopFocusButton.disabled = true;
    setMonitorStatus('監測已停止。');
    setDebugStatus('monitor-stopped');

    const firstRefresh = await refreshDashboard();
    if (firstRefresh.partial) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await refreshDashboard();
    }
  }
}

async function refreshDashboard() {
  if (!currentUser) {
    return { partial: true, warnings: ['使用者未登入，略過儀表板更新。'] };
  }

  const warnings = [];
  let backendProfile = null;
  let health = { status: 0, body: { status: 'unknown', dependencies: null } };
  let rows = [];

  const [healthResult, rowsResult] = await Promise.allSettled([
    fetchHealth(),
    loadRecentFirebaseStats({ uid: currentUser.uid, maxRows: 12 })
  ]);

  if (healthResult.status === 'fulfilled') {
    health = healthResult.value;
  } else {
    warnings.push('health 讀取失敗，已使用預設值。');
  }

  if (rowsResult.status === 'fulfilled') {
    rows = Array.isArray(rowsResult.value) ? rowsResult.value : [];
  } else {
    warnings.push('Firebase 統計讀取失敗，已顯示空列表。');
  }

  try {
    backendProfile = await runWithFirebaseTokenRetry(
      (idToken) => backendLoginWithFirebaseIdToken(idToken),
      { forceRefreshFirst: false }
    );
  } catch (error) {
    if (error?.message?.includes('無法取得 Firebase token')) {
      warnings.push('警告：無法取得 Firebase token，已略過後端登入。');
    } else {
      warnings.push(`警告：後端登入失敗（${error?.code || 'backend/login-failed'}），已繼續顯示可用資料。`);
    }
  }

  renderDashboard({ rows, health, backendProfile });
  return { partial: warnings.length > 0, warnings };
}

function bindLoginSubmitHandler() {
  if (!loginForm || !emailInput || !passwordInput) {
    setDebugStatus('login-handler-missing', '找不到登入表單元素');
    showMessage(loginError, '登入元件初始化失敗：找不到 loginForm/emailInput/passwordInput');
    return;
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(loginError, '');
    showMessage(appError, '');
    showMessage(loginHint, '登入中，請稍候…');
    setLoginSubmitting(true);

    try {
      await loginWithEmail(emailInput.value.trim(), passwordInput.value);
      showMessage(loginHint, '登入成功，正在同步後端資料…');
      setDebugStatus('login-success');
    } catch (error) {
      setDebugStatus('login-failed', error?.message || 'unknown');
      showMessage(loginHint, '登入失敗，請修正後重試。');
      showMessage(loginError, `登入失敗：${formatFirebaseAuthError(error)}`);
    } finally {
      setLoginSubmitting(false);
    }
  });

  setDebugStatus('login-handler-bound');
}

logoutButton.addEventListener('click', async () => {
  await stopMonitoring();
  await logoutFirebase();
});

refreshButton.addEventListener('click', async () => {
  showMessage(appError, '');
  const result = await refreshDashboard();
  if (result.partial) {
    showMessage(appError, '警告：儀表板部分資料更新失敗，已顯示可用資料。');
    setDebugStatus('dashboard-refresh-partial', result.warnings.join(' | '));
  } else {
    setDebugStatus('dashboard-refresh-success');
  }
});

startFocusButton.addEventListener('click', () => {
  startMonitoring().catch((error) => {
    showMessage(appError, `開始監測失敗：${error.message}`);
  });
});

stopFocusButton.addEventListener('click', () => {
  stopMonitoring().catch((error) => {
    showMessage(appError, `停止監測失敗：${error.message}`);
  });
});

function boot() {
  setDebugStatus('boot-start');
  const firebaseState = initFirebase();
  if (!firebaseState.enabled) {
    if (firebaseState.reason === 'missing_config') {
      const missingKeys = firebaseState.missingKeys || [];
      showMessage(loginError, `Firebase 設定未完成，缺少：${missingKeys.join(', ')}`);
    } else {
      showMessage(loginError, `Firebase 初始化失敗：${firebaseState.error?.message || '未知錯誤'}`);
    }
    showMessage(loginHint, '登入功能已停用，完成 Firebase 設定後請重新整理頁面。');
    userGreeting.textContent = 'Firebase 未啟用';
    setLoggedInView(false);
    return;
  }

  showMessage(loginHint, '請輸入 Email 與 Password 登入。');

  observeAuthState(async (user) => {
    currentUser = user;
    if (!user) {
      setLoggedInView(false);
      userGreeting.textContent = '尚未登入';
      stopFocusButton.disabled = true;
      startFocusButton.disabled = true;
      return;
    }

    setLoggedInView(true);
    userGreeting.textContent = `Hi, ${user.email || user.uid}`;
    startFocusButton.disabled = false;

    const refreshResult = await refreshDashboard();
    if (refreshResult.partial) {
      showMessage(appError, '警告：儀表板部分資料同步失敗，已顯示可用資料。');
      showMessage(loginError, refreshResult.warnings.join(' | '));
      setDebugStatus('dashboard-refresh-partial', refreshResult.warnings.join(' | '));
    } else {
      showMessage(loginError, '');
      showMessage(appError, '');
      setDebugStatus('dashboard-refresh-success');
    }
  });
}

window.FOCUS_APP_CONFIG = window.FOCUS_APP_CONFIG || {
  apiBaseUrl: appConfig.apiBaseUrl,
  firebaseApiKey: appConfig.firebaseApiKey,
  firebaseAuthDomain: appConfig.firebaseAuthDomain,
  firebaseProjectId: appConfig.firebaseProjectId,
  firebaseAppId: appConfig.firebaseAppId,
  firebaseStatsCollection: appConfig.firebaseStatsCollection
};

bindLoginSubmitHandler();
boot();

