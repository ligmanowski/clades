// src/auth/keycloak.ts
import Keycloak from 'keycloak-js';
// If you have the local shim, it already declares KeycloakInitOptions.
// Otherwise, this still works without the import of the type because we use `as const`.

export const keycloak = new Keycloak({
  url: 'https://keycloak.guinefort.co',
  realm: 'finance',
  clientId: 'finance-ui',
});

export async function initAuth() {
  const isLocal =
    location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  // 👇 Pin literal types so TS doesn’t widen to string
  const devOptions = {
    onLoad: 'login-required' as const,    // redirect login in dev (no hidden iframe)
    pkceMethod: 'S256' as const,
    checkLoginIframe: false,
  };

  const prodOptions = {
    onLoad: 'check-sso' as const,         // silent SSO in prod
    pkceMethod: 'S256' as const,
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    checkLoginIframe: false,
  };

  const authenticated = await keycloak.init(isLocal ? devOptions : prodOptions);

  keycloak.onTokenExpired = async () => {
    try {
      await keycloak.updateToken(30);
    } catch {
      keycloak.login({ redirectUri: window.location.href });
    }
  };

  return authenticated;
}
