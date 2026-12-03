const HEALTH_ENDPOINT = '/api/health';

/**
 * Queries the Express backend health endpoint via Vite's /api proxy.
 * Uses an AbortSignal so callers can cancel stale requests cleanly.
 */
export async function fetchHealthStatus({ signal } = {}) {
  const response = await fetch(HEALTH_ENDPOINT, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Server responded with HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!data || data.status !== 'ok') {
    throw new Error('Unexpected health response payload from server');
  }

  return {
    httpStatus: response.status,
    payload: data,
  };
}
