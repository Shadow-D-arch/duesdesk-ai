export const INTRO_SEEN_KEY = 'duesdesk.intro.seen';

function isSeen(seenFlag) {
  return seenFlag === true || seenFlag === '1' || seenFlag === 'true';
}

/**
 * Pure gating helper deciding whether the Home intro overlay should play.
 * Returns:
 * - 'full'    -> Full ~2.9s paper-to-ribbon sequence
 * - 'reduced' -> Gentle 600ms fade-in + 300ms fade-out of wordmark + tagline only
 * - 'off'     -> Do not render the intro overlay
 */
export function shouldPlayIntro({
  pathname = '/',
  search = '',
  seenFlag = null,
  reducedMotion = false,
} = {}) {
  const normalizedPath = String(pathname || '').trim() || '/';
  const cleanSearch = String(search || '').replace(/^\?/, '');
  const introParam = new URLSearchParams(cleanSearch).get('intro');

  if (introParam === '0') {
    return 'off';
  }

  if (normalizedPath !== '/') {
    return 'off';
  }

  if (isSeen(seenFlag) && introParam !== '1') {
    return 'off';
  }

  if (Boolean(reducedMotion)) {
    return 'reduced';
  }

  return 'full';
}

export function readIntroSeenFlag() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(INTRO_SEEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted modes
  }
  return null;
}

export function markIntroSeenFlag() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage access errors cleanly
  }
}
