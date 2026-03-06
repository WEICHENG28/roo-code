import { appConfig } from './config.js';
import {
  initFirebase,
  loginWithEmail,
  logoutFirebase,
  observeAuthState,
  getIdToken,
  loadRecentFirebaseStats
} from './firebase-client.js';
import { fetchHealth, backendLoginWithFirebaseIdToken } from './api-client.js';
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

let currentUser = null;
const loginButtonDefaultText = loginSubmitButton?.textContent || '登入';

function showMessage(element, message) {
  if (!element) {
    return;
  }
  element.textContent = message || '';
  element.classList.toggle('hidden', !message);
}

function formatErrorCode(code) {
  if (!code) {
    return '';
  }
  return `（${code}）`;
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
  if (!loginSubmitButton) {
    return;
  }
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

async function refreshDashboard() {
  if (!currentUser) {
    return;
  }

  console.info('[auth][ui] start refresh dashboard', { uid: currentUser.uid });
  const idToken = await getIdToken();
  if (!idToken) {
    throw new Error('無法取得 Firebase token');
  }

  const [backendProfile, health, rows] = await Promise.all([
    backendLoginWithFirebaseIdToken(idToken),
    fetchHealth(),
    loadRecentFirebaseStats({ uid: currentUser.uid, maxRows: 12 })
  ]);

  console.info('[auth][ui] refresh dashboard success');
  renderDashboard({ rows, health, backendProfile });
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage(loginError, '');
  showMessage(appError, '');
  setLoginSubmitting(true);
  console.info('[auth][ui] login submit start', {
    email: emailInput.value.trim()
  });

  try {
    await loginWithEmail(emailInput.value.trim(), passwordInput.value);
    console.info('[auth][ui] login submit success');
  } catch (error) {
    console.error('[auth][ui] login submit failed', {
      code: error?.code,
      message: error?.message
    });
    showMessage(loginError, `登入失敗：${formatFirebaseAuthError(error)}`);
  } finally {
    setLoginSubmitting(false);
  }
});

logoutButton.addEventListener('click', async () => {
  await logoutFirebase();
});

refreshButton.addEventListener('click', async () => {
  showMessage(appError, '');
  try {
    await refreshDashboard();
  } catch (error) {
    showMessage(appError, `更新失敗：${error.message} ${formatErrorCode(error?.code)}`.trim());
  }
});

function boot() {
  console.info('[auth][ui] boot start');
  const firebaseState = initFirebase();
  if (!firebaseState.enabled) {
    if (firebaseState.reason === 'missing_config') {
      const missingKeys = firebaseState.missingKeys || [];
      showMessage(
        loginError,
        `Firebase 設定未完成，缺少：${missingKeys.join(', ')}。請先在 index.html 的 window.FOCUS_APP_CONFIG 填入。`
      );
      console.error('[auth][ui] boot failed: missing firebase config', { missingKeys });
    } else {
      showMessage(loginError, `Firebase 初始化失敗：${firebaseState.error?.message || '未知錯誤'}`);
      console.error('[auth][ui] boot failed: firebase init failed', firebaseState.error);
    }
    showMessage(loginHint, '登入功能已停用，完成 Firebase 設定後請重新整理頁面。');
    userGreeting.textContent = 'Firebase 未啟用';
    setLoginSubmitting(false);
    if (loginSubmitButton) {
      loginSubmitButton.disabled = true;
    }
    setLoggedInView(false);
    return;
  }

  showMessage(loginHint, '請輸入 Email 與 Password 登入。');
  if (loginSubmitButton) {
    loginSubmitButton.disabled = false;
  }

  observeAuthState(async (user) => {
    console.info('[auth][ui] auth state changed', { uid: user?.uid || null });
    currentUser = user;

    if (!user) {
      setLoggedInView(false);
      userGreeting.textContent = '尚未登入';
      return;
    }

    setLoggedInView(true);
    userGreeting.textContent = `Hi, ${user.email || user.uid}`;

    try {
      showMessage(appError, '');
      await refreshDashboard();
    } catch (error) {
      showMessage(
        appError,
        `後端登入/儀表板同步失敗：${error.message} ${formatErrorCode(error?.code)}`.trim()
      );
      console.error('[auth][ui] dashboard load failed', {
        code: error?.code,
        message: error?.message
      });
    }
  });
}

// 提供最基本的 runtime config 範本
window.FOCUS_APP_CONFIG = window.FOCUS_APP_CONFIG || {
  apiBaseUrl: appConfig.apiBaseUrl,
  firebaseApiKey: appConfig.firebaseApiKey,
  firebaseAuthDomain: appConfig.firebaseAuthDomain,
  firebaseProjectId: appConfig.firebaseProjectId,
  firebaseAppId: appConfig.firebaseAppId,
  firebaseStatsCollection: appConfig.firebaseStatsCollection
};

boot();

