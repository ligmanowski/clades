// Minimal local typings so we can `import Keycloak from 'keycloak-js'`
// without changing tsconfig/moduleResolution.
declare module 'keycloak-js' {
  export interface KeycloakInitOptions {
    onLoad?: 'login-required' | 'check-sso';
    pkceMethod?: 'S256';
    silentCheckSsoRedirectUri?: string;
    checkLoginIframe?: boolean;
  }

  export interface KeycloakTokenParsed {
    preferred_username?: string;
    email?: string;
    name?: string;
    realm_access?: { roles?: string[] };
    resource_access?: Record<string, { roles?: string[] }>;
    [key: string]: any;
  }

  export interface KeycloakInstance {
    token?: string;
    tokenParsed?: KeycloakTokenParsed;
    idToken?: string;
    authenticated?: boolean;

    init(options?: KeycloakInitOptions): Promise<boolean>;
    updateToken(minValidity: number): Promise<boolean>;
    login(options?: any): Promise<void>;
    logout(options?: any): Promise<void>;

    onTokenExpired?: () => void;
  }

  const Keycloak: {
    new(config?: { url: string; realm: string; clientId: string }): KeycloakInstance;
  };

  export default Keycloak;
}
