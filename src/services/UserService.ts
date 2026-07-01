// src/services/UserService.ts
import { reactive } from 'vue';
import { keycloak } from '@/auth/keycloak';

export const UserServiceKey = Symbol('UserService');
type AnyToken = Record<string, any>;

const waiters: Array<() => void> = [];

const UserService = reactive({
  // profile
  id: '',
  firstName: '',
  lastName: '',
  email: '',
  fullName: '',

  // token debug
  tokenClaims: {} as AnyToken,
  tokenExp: 0,

  // boot flags
  isBootstrapping: true,   // true while initAuth runs / token being fetched
  isReady: false,          // true when we’re allowed to render the app
  requireAuth: true,       // gate the UI until we have a token (toggle if needed)

  hydrateFromKeycloak() {
    const t = (keycloak?.tokenParsed || {}) as AnyToken;

    this.id = t.sub ?? '';
    this.firstName = t.given_name ?? (t.name ? String(t.name).split(' ')[0] : '') ?? '';
    this.lastName = t.family_name ?? '';
    this.email = t.email ?? '';
    this.fullName = t.name ?? [this.firstName, this.lastName].filter(Boolean).join(' ');

    this.tokenClaims = t;
    this.tokenExp = typeof t.exp === 'number' ? t.exp : 0;
  },

  markReady() {
    this.isBootstrapping = false;
    this.isReady = true;
    waiters.splice(0).forEach(fn => fn());
  },

  waitUntilReady(): Promise<void> {
    if (this.isReady) return Promise.resolve();
    return new Promise<void>(res => waiters.push(res));
  },

  get ownerId(): string {
    return this.id;
  },
});

export default UserService;
