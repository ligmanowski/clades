import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import { keycloak } from '@/auth/keycloak';

const AxiosInstance = axios.create({ withCredentials: true });

const isFormData = (v: unknown): v is FormData =>
  typeof FormData !== 'undefined' && v instanceof FormData;

// Attach token (Keycloak > localStorage fallback), best-effort refresh
AxiosInstance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const headers =
    config.headers instanceof AxiosHeaders
      ? config.headers
      : new AxiosHeaders(config.headers);

  if (keycloak?.authenticated) {
    try { await keycloak.updateToken(30); } catch {}
    if (keycloak.token) headers.set('Authorization', `Bearer ${keycloak.token}`);
  } else {
    const ls = localStorage.getItem('token');
    if (ls) headers.set('Authorization', `Bearer ${ls}`);
  }

  // --- multipart safety for FormData uploads ---
  if (isFormData(config.data)) {
    // Let the browser set the boundary; remove any explicit Content-Type
    const ct = headers.get('Content-Type') || headers.getContentType?.();
    if (ct) headers.delete('Content-Type');

    // Allow larger bodies on the client side (server still enforces its own limits)
    (config as any).maxBodyLength = Infinity;
    (config as any).maxContentLength = Infinity;
  }

  config.headers = headers;
  return config;
});

// One retry on 401 after a quick refresh
AxiosInstance.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const original = err.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (err.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      try {
        if (keycloak) {
          await keycloak.updateToken(5);
          if (keycloak.token) {
            const h =
              original.headers instanceof AxiosHeaders
                ? original.headers
                : new AxiosHeaders(original.headers);
            h.set('Authorization', `Bearer ${keycloak.token}`);
            original.headers = h;
          }
        }
        return AxiosInstance.request(original);
      } catch {
        try { await keycloak?.login({ redirectUri: window.location.href }); } catch {}
      }
    }

    return Promise.reject(err);
  }
);

export default AxiosInstance;
