// js/router.js — CareRoute v3 Hash Router with View Transitions

const VALID_ROUTES = new Set([
  '#/home',
  '#/chat',
  '#/risk',
  '#/fundraise',
  '#/lab',
  '#/trust'
]);

export function normalizeHash(rawHash) {
  const clean = String(rawHash || '').trim();
  if (VALID_ROUTES.has(clean)) return clean;
  const lower = clean.toLowerCase();
  if (VALID_ROUTES.has(lower)) return lower;
  return '#/home';
}

export function navigate(route, { replace = false } = {}) {
  const target = normalizeHash(route);
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}${target}`;
    window.location.replace(url);
  } else {
    window.location.hash = target;
  }
}

export function startRouter(onRouteChange) {
  const applyRoute = async () => {
    const route = normalizeHash(window.location.hash);
    if (window.location.hash !== route) {
      history.replaceState(null, '', route);
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion && typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(() => onRouteChange(route));
      try {
        await transition.ready;
      } catch {
        // Ignore interrupted transitions on rapid taps
      }
    } else {
      onRouteChange(route);
    }
  };

  window.addEventListener('hashchange', applyRoute);
  applyRoute();

  return () => window.removeEventListener('hashchange', applyRoute);
}
