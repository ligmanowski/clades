// src/config/apiBase.ts
type Service = 'portfolio' | 'homebudget' | 'backtest' | 'farm' | 'gateway';

const LOCAL_PORTS: Record<Service, number> = {
  portfolio: 14002,
  homebudget: 14003,
  backtest: 14004,
  farm: 14005,
  gateway: 14006, // pick any free local port you use for dev/proxy
};

const INTERNAL_GROUP: Record<Service, string> = {
  portfolio: '/portfolio',
  homebudget: '', // homebudget endpoints don't have a /homebudget prefix in backend
  backtest: '',
  farm: '/farm',
  gateway: '/gateway', // only if your gateway groups under /gateway internally; otherwise set to ''.
};

// map services → production hosts
const PROD_HOST: Record<Service, string> = {
  portfolio: 'https://finance.guinefort.co',
  homebudget: 'https://finance.guinefort.co',
  backtest: 'https://finance.guinefort.co',
  gateway: 'https://finance.guinefort.co',
  farm: 'https://farm.guinefort.co',
};

export function apiUrls(service: Service) {
  const { hostname } = window.location;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';

  const host = isLocal
    ? `http://${hostname}:${LOCAL_PORTS[service]}`
    : PROD_HOST[service];

  const mount = `/${service}`;                     // ingress prefix
  const v1 = `${host}${mount}/api/v1`;             // .../api/v1
  const serviceRoot = `${v1}${INTERNAL_GROUP[service]}`; // .../api/v1/<group>
  const hello = `${v1}/hello`;

  return { host, mount, v1, serviceRoot, hello };
}
