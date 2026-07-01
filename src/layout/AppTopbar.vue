<script setup>
import { useLayout } from '@/layout/composables/layout';
import OverlayPanel from 'primevue/overlaypanel';
import { ref, inject, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppConfigurator from './AppConfigurator.vue';
import { UserServiceKey } from '@/services/UserService';
import { keycloak } from '@/auth/keycloak';
import { appVersion } from '@/version';

/* ── Version text ─────────────────────────────────────────────────────────── */
const versionText = computed(() => {
  const v = appVersion?.version || 'dev version';
  const sha = appVersion?.commit ? ` (${String(appVersion.commit).slice(0, 7)})` : '';
  return `Version: ${v}${sha}`;
});

/* ── Layout & i18n ───────────────────────────────────────────────────────── */
const { toggleMenu, toggleDarkMode, isDarkTheme } = useLayout();
const { locale } = useI18n();
const languages = [
  { label: 'English', code: 'en' },
  { label: 'Español', code: 'es' },
  { label: 'Português', code: 'pt' },
];
const selectedLang = ref(locale.value);
function setLang(code) {
  locale.value = code;
  selectedLang.value = code;
  langMenu.value?.hide();
}

// Language dropdown
const langMenu = ref();
function toggleLangMenu(e) {
  langMenu.value?.toggle(e);
}

/* ── User service & friendly display ─────────────────────────────────────── */
const userService = inject(UserServiceKey);
const email = computed(() => userService?.email || keycloak?.tokenParsed?.email || '');

/* ── Profile dropdown ───────────────────────────────────────────────────── */
const profileMenu = ref();
function toggleProfileMenu(e) { profileMenu.value?.toggle(e); }

/* ── Logout helpers ──────────────────────────────────────────────────────── */

/** Where we want to land after logout */
const logoutRedirect = computed(() => {
  // Respect BASE_URL (e.g., if the app is served from a subpath)
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '/');
  return `${window.location.origin}${base}`;
});

/** Purge any local footprint even if the IdP call fails */
function clearLocalAuth() {
  try {
    // If you cache anything in your UserService, clear it here:
    if (userService?.clear) userService.clear();

    // Wipe common keycloak/oidc leftovers (safe no-ops if missing)
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (/^kc|keycloak|oidc|pkce|code_verifier|code_verifier_storage/i.test(k)) {
        localStorage.removeItem(k);
      }
    }
    sessionStorage.clear();
  } catch {}
}

/** Robust sign out: try KC logout; on error, fall back to local clear + hard redirect */
async function signOut() {
  try {
    await keycloak.logout({ redirectUri: logoutRedirect.value });
    // On success, keycloak-js clears tokens; the browser will be redirected by the IdP.
  } catch (err) {
    // If the IdP rejects the redirect (e.g., not whitelisted), still clear locally
    clearLocalAuth();
    // Force navigation to our home (acts like post-logout landing)
    window.location.href = logoutRedirect.value;
  }
}
</script>

<template>
  <div class="layout-topbar">
    <div class="layout-topbar-logo-container">
      <button class="layout-menu-button layout-topbar-action" @click="toggleMenu">
        <i class="pi pi-bars"></i>
      </button>
      <router-link to="/" class="layout-topbar-logo">
        <span class="hidden md:inline">bee finance</span>
      </router-link>
    </div>

    <div class="layout-topbar-actions">
      <div class="layout-config-menu">
        <button type="button" class="layout-topbar-action" @click="toggleDarkMode">
          <i :class="['pi', { 'pi-moon': isDarkTheme, 'pi-sun': !isDarkTheme }]" />
        </button>
        <div class="relative">
          <button
            v-styleclass="{ selector: '@next', enterFromClass: 'hidden', enterActiveClass: 'animate-scalein', leaveToClass: 'hidden', leaveActiveClass: 'animate-fadeout', hideOnOutsideClick: true }"
            type="button" class="layout-topbar-action layout-topbar-action-highlight">
            <i class="pi pi-palette" />
          </button>
          <AppConfigurator />
        </div>
      </div>

      <!-- Language selector button -->
      <button type="button" class="layout-topbar-action" @click="toggleLangMenu($event)">
        <i class="pi pi-globe" />
      </button>

      <!-- Language dropdown menu -->
      <OverlayPanel ref="langMenu" :dismissable="true" :showCloseIcon="false" appendTo="body" style="min-width: 10rem">
        <ul class="list-none m-0 p-0">
          <li
            v-for="lang in languages"
            :key="lang.code"
            class="py-2 px-3 cursor-pointer hover:surface-100 rounded flex items-center gap-2"
            :class="{ 'surface-100 font-semibold': selectedLang === lang.code }"
            @click="setLang(lang.code)"
          >
            <i v-if="selectedLang === lang.code" class="pi pi-check text-primary" />
            <span :class="{ 'ml-5': selectedLang !== lang.code }">{{ lang.label }}</span>
          </li>
        </ul>
      </OverlayPanel>

      <!-- Profile button -->
      <button type="button" class="layout-topbar-action" @click="toggleProfileMenu($event)">
        <i class="pi pi-user" />
      </button>

      <!-- Profile dropdown -->
      <OverlayPanel ref="profileMenu" :dismissable="true" :showCloseIcon="false" appendTo="body" style="min-width: 16rem">
        <div class="p-3">
          <div class="font-semibold mb-2" style="word-break: break-word;">
            {{ email }}
          </div>
          <div class="border-top my-2" style="border-top:1px solid var(--surface-border)"></div>
          <ul class="list-none m-0 p-0">
            <li class="py-2 px-2 cursor-pointer hover:surface-100 rounded">Profile</li>
            <li class="py-2 px-2 cursor-pointer hover:surface-100 rounded">Team</li>
            <li class="py-2 px-2 cursor-pointer hover:surface-100 rounded">Download</li>

            <div class="border-top my-2" style="border-top:1px solid var(--surface-border)"></div>
            <li class="py-2 px-2 text-color-secondary cursor-default select-none" style="pointer-events:none">
              {{ versionText }}
            </li>

            <div class="border-top my-2" style="border-top:1px solid var(--surface-border)"></div>
            <li class="py-2 px-2 cursor-pointer hover:surface-100 rounded text-red-600" @click="signOut">
              Sign out
            </li>
          </ul>
        </div>
      </OverlayPanel>
    </div>
  </div>
</template>
