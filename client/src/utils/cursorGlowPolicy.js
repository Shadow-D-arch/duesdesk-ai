export const CURSOR_GLOW_CORE_SIZE_PX = 14;
export const CURSOR_GLOW_HALO_SIZE_PX = 120;
export const CURSOR_GLOW_CORE_LERP = 0.35;
export const CURSOR_GLOW_HALO_LERP = 0.15;
export const CURSOR_GLOW_SETTLE_EPSILON = 0.25;
export const CURSOR_GLOW_MAX_RINGS = 8;
export const CURSOR_GLOW_RING_STAGGER_MS = 110;
export const CURSOR_GLOW_RING_COUNT = 3;

export function isCursorParamDisabled(search = '') {
  if (!search || typeof search !== 'string') return false;
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return params.get('cursor') === '0';
}

export function shouldEnableCursorGlow({ fineHover, reducedMotion, search = '' }) {
  return Boolean(fineHover) && !Boolean(reducedMotion) && !isCursorParamDisabled(search);
}

export function isInsideGlassCard(target) {
  return Boolean(target && typeof target.closest === 'function' && target.closest('.glass-doc-card'));
}
