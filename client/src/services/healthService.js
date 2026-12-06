import { ApiError, apiClient } from './apiClient.js';

/**
 * Queries the Express backend health endpoint via the shared API client.
 * Preserves AbortSignal support and validates the Phase 1 health contract.
 */
export async function fetchHealthStatus({ signal, timeoutMs } = {}) {
  const { status, data } = await apiClient.get('/health', {
    signal,
    timeoutMs,
  });

  if (!data || data.status !== 'ok') {
    throw new ApiError('Unexpected health response payload from server', {
      status,
      code: 'INVALID_HEALTH_PAYLOAD',
    });
  }

  return {
    httpStatus: status,
    payload: data,
  };
}
