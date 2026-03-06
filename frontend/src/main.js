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
const loginError = document.getElementById('loginError');
const loginPanel = document.getElementById('loginPanel');
const dashboardPanel = document.getElementById('dashboardPanel');
const userGreeting = document.getElementById('userGreeting');
const logoutButton = document.getElementById('logoutButton');
const refreshButton = document.getElementById('refreshButton');

let currentUser = null;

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

  const idToken = await getIdToken();
  if (!idToken) {
    throw new Error('無法取得 Firebase token');
  }

  const [backendProfile, health, rows] = await Promise.all([
    backendLoginWithFirebaseIdToken(idToken),
    fetchHealth(),
    loadRecentFirebaseStats({ uid: currentUser.uid, maxRows: 12 })
  ]);

  renderDashboard({ rows, health, backendProfile });
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.textContent = '';

  try {
    await loginWithEmail(emailInput.value.trim(), passwordInput.value);
  } catch (error) {
    loginError.textContent = `登入失敗：${error.message}`;
  }
});

logoutButton.addEventListener('click', async () => {
  await logoutFirebase();
});

refreshButton.addEventListener('click', async () => {
  try {
    await refreshDashboard();
  } catch (error) {
    loginError.textContent = `更新失敗：${error.message}`;
  }
});

function boot() {
  const firebaseState = initFirebase();
  if (!firebaseState.enabled) {
    loginError.textContent =
      'Firebase 設定未完成，請先在 index.html 內設定 window.FOCUS_APP_CONFIG。';
    userGreeting.textContent = 'Firebase 未啟用';
    setLoggedInView(false);
    return;
  }

  observeAuthState(async (user) => {
    currentUser = user;

    if (!user) {
      setLoggedInView(false);
      userGreeting.textContent = '尚未登入';
      return;
    }

    setLoggedInView(true);
    userGreeting.textContent = `Hi, ${user.email || user.uid}`;

    try {
      await refreshDashboard();
    } catch (error) {
      loginError.textContent = `儀表板載入失敗：${error.message}`;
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

