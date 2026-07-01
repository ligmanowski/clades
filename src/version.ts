import { reactive } from 'vue';

export type AppVersion = {
  version?: string;
  commit?: string;
  builtAt?: string;
};

export const appVersion = reactive<AppVersion>({
  version: 'dev version',
  commit: '',
  builtAt: ''
});

export async function initVersion() {
  try {
    const res = await fetch('/app-version.json?nocache=' + Date.now(), { cache: 'no-store' });
    if (res.ok) Object.assign(appVersion, await res.json());
  } catch {
    // ignore – defaults stay ("dev version")
  }
}
