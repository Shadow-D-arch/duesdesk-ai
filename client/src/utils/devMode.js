export const DEV_MODE_STORAGE_KEY = 'duesdesk.devMode';

function getSafeSessionStorage(storageOverride) {
  if (storageOverride !== undefined) return storageOverride;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore restricted sessionStorage access
  }
  return null;
}

/**
 * Pure helper evaluating developer-only UI visibility (?dev=1).
 * Persists within the browser tab session so intra-app route changes retain ?dev=1,
 * and allows explicit opt-out via ?dev=0.
 */
export function resolveDevMode(
  search = typeof window !== 'undefined' ? window.location.search : '',
  storageOverride = undefined
) {
  const storage = getSafeSessionStorage(storageOverride);
  const params = new URLSearchParams(search || '');
  const devParam = params.get('dev');

  if (devParam === '1') {
    try {
      storage?.setItem(DEV_MODE_STORAGE_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
    return true;
  }

  if (devParam === '0') {
    try {
      storage?.removeItem(DEV_MODE_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    return false;
  }

  try {
    return storage?.getItem(DEV_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isDevModeEnabled() {
  return resolveDevMode();
}
