const defaults = {
  apiBaseUrl: 'http://localhost:3000/api/v1',
  firebaseApiKey: '',
  firebaseAuthDomain: '',
  firebaseProjectId: '',
  firebaseAppId: '',
  firebaseStatsCollection: 'focus_session_stats'
};

export const appConfig = {
  ...defaults,
  ...(window.FOCUS_APP_CONFIG || {})
};

