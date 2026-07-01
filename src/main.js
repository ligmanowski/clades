import { createApp } from 'vue';
import App from './App.vue';
import router from './router';

import en from '@/locales/en.json';
import es from '@/locales/es.json';
import pt from '@/locales/pt.json';
import { createI18n } from 'vue-i18n';

import '@/assets/styles.scss';
import Aura from '@primeuix/themes/aura';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';

import axios, { AxiosHeaders } from 'axios';
import { initAuth, keycloak } from '@/auth/keycloak';
import UserService, { UserServiceKey } from '@/services/UserService';
import { initVersion } from './version'; // or '@/version' if you use path aliases

/* ---------------- i18n ---------------- */
const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: 'pt',
  fallbackLocale: 'en',
  messages: { pt, en, es },
});

initVersion(); // fire-and-forget

/* ---------------- Axios global defaults (kept) ---------------- */
axios.defaults.baseURL =
  import.meta.env?.VITE_ROOT_API || 'https://gateway.guinefort.co/api/v1/portfolio';
axios.defaults.withCredentials = true;

axios.interceptors.request.use(async (config) => {
  const headers =
    config.headers instanceof AxiosHeaders ? config.headers : new AxiosHeaders(config.headers);

  if (keycloak && keycloak.authenticated) {
    try { await keycloak.updateToken(30); } catch {}
    if (keycloak.token) headers.set('Authorization', `Bearer ${keycloak.token}`);
  }

  if (!headers.has('Authorization')) {
    const ls = localStorage.getItem('token');
    if (ls) headers.set('Authorization', `Bearer ${ls}`);
  }

  config.headers = headers;
  return config;
});

/* ---------------- Small, inline full-page loader ---------------- */
function showBootLoader(text = 'Signing you in…') {
  if (document.getElementById('bootloader-overlay')) return;
  const wrap = document.createElement('div');
  wrap.id = 'bootloader-overlay';
  wrap.innerHTML = `
    <div style="
      position:fixed;inset:0;display:grid;place-items:center;
      background: var(--surface-ground, #f6f7f9); z-index: 9999;">
      <div style="
        padding: 2rem 2.5rem;border-radius:1rem;background:var(--surface-card,#fff);
        box-shadow:0 10px 30px rgba(0,0,0,.08);display:grid;gap:.75rem;place-items:center;">
        <div style="
          width:32px;height:32px;border-radius:50%;
          border:3px solid #cfd3d8;border-top-color:#4caf50;
          animation:bootspin 1s linear infinite;"></div>
        <div style="font-weight:600;opacity:.9">${text}</div>
      </div>
    </div>
    <style>
      @keyframes bootspin { to { transform: rotate(360deg); } }
    </style>`;
  document.body.appendChild(wrap);
}
function hideBootLoader() {
  const el = document.getElementById('bootloader-overlay');
  if (el) el.remove();
}

/* ---------------- App bootstrap with auth gate ---------------- */
(async () => {
  // Show loader immediately
  showBootLoader();

  // Optional flags if your UserService has them; harmless if not present
  if ('isBootstrapping' in UserService) UserService.isBootstrapping = true;

  // 1) Initialize Keycloak (silent SSO in prod)
  await initAuth();

  // 2) If authenticated, hydrate user profile from token
  if (keycloak?.authenticated) {
    UserService.hydrateFromKeycloak?.();
  } else {
    // App must not load without token → redirect to login
    try {
      await keycloak.login({ redirectUri: window.location.href });
      // Page will redirect; loader stays up until we return.
      return;
    } catch {
      // If login fails, keep loader (no UI rendered)
      return;
    }
  }

  // 3) Keep user in sync with token lifecycle
  keycloak.onAuthSuccess = () => UserService.hydrateFromKeycloak?.();
  keycloak.onAuthRefreshSuccess = () => UserService.hydrateFromKeycloak?.();
  keycloak.onTokenExpired = async () => {
    try { await keycloak.updateToken(30); UserService.hydrateFromKeycloak?.(); }
    catch { keycloak.login({ redirectUri: window.location.href }); }
  };

  // 4) Mount Vue app (unchanged registrations)
  const app = createApp(App);

  app.use(router);
  app.use(i18n);

  app.provide(UserServiceKey, UserService);      // keep both provides
  app.provide('userService', UserService);
  app.config.globalProperties.$user = UserService;

  app.use(PrimeVue, {
    theme: { preset: Aura, options: { darkModeSelector: '.app-dark' } },
  });
  app.use(ToastService);
  app.use(ConfirmationService);

  app.directive('tooltip', Tooltip);

  app.mount('#app');

  // 5) Mark ready + remove loader
  if ('isBootstrapping' in UserService) UserService.isBootstrapping = false;
  if ('isReady' in UserService) UserService.isReady = true;
  hideBootLoader();
})();
