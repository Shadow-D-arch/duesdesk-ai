export const CURSOR_GLOW_CORE_SIZE_PX = 14;
export const CURSOR_GLOW_HALO_SIZE_PX = 120;
export const CURSOR_GLOW_HALO_LERP = 0.15;
export const CURSOR_GLOW_SETTLE_EPSILON = 0.25;
export const CURSOR_GLOW_MAX_RINGS = 8;
export const CURSOR_GLOW_RING_STAGGER_MS = 110;
export const CURSOR_GLOW_RING_COUNT = 3;
export const CURSOR_ACTIVE_HTML_CLASS = 'cursor-glow--active';

const TEXT_INPUT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
const INTERACTIVE_CURSOR_SELECTOR =
  'button, a, [role="button"], summary, label, input[type="checkbox"], input[type="radio"]';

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

export function isTextInputTarget(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (typeof target.closest !== 'function') return false;
  return Boolean(target.closest(TEXT_INPUT_SELECTOR));
}

export function isInteractiveCursorTarget(target) {
  if (!target || isTextInputTarget(target)) return false;
  if (typeof target.closest !== 'function') return false;
  return Boolean(target.closest(INTERACTIVE_CURSOR_SELECTOR));
}

export function syncHtmlCursorClass(doc, active) {
  const root = doc?.documentElement;
  if (!root || !root.classList) return false;
  if (active) {
    root.classList.add(CURSOR_ACTIVE_HTML_CLASS);
    return true;
  }
  root.classList.remove(CURSOR_ACTIVE_HTML_CLASS);
  return false;
}
