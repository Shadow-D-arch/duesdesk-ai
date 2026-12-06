const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_BASE_URL = '/api';

export class ApiError extends Error {
  constructor(message, { status = null, code = 'API_ERROR', data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function getBaseUrl() {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_BASE_URL
      : undefined;

  const base =
    typeof configured === 'string' && configured.trim()
      ? configured.trim()
      : DEFAULT_BASE_URL;

  return base.replace(/\/+$/, '');
}

function buildUrl(path, baseUrl = getBaseUrl()) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

function createAbortError(message = 'Request was aborted') {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'AbortError');
  }
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

function extractSafeErrorMessage(payload, status) {
  if (payload && typeof payload === 'object') {
    const candidate =
      typeof payload.message === 'string'
        ? payload.message
        : typeof payload.error === 'string'
          ? payload.error
          : '';

    const trimmed = candidate.trim();
    if (trimmed && trimmed.length <= 240 && !trimmed.includes('\n')) {
      return trimmed;
    }
  }

  return `Server responded with HTTP ${status}`;
}

async function parseResponseBody(response) {
  if (response.status === 204) {
    return { data: null, isValidJson: true };
  }

  const text = await response.text();
  if (!text || !text.trim()) {
    return { data: null, isValidJson: true };
  }

  try {
    return { data: JSON.parse(text), isValidJson: true };
  } catch {
    return { data: null, isValidJson: false };
  }
}

/**
 * Core HTTP request helper for talking to the DuesDesk Express backend.
 * Supports JSON bodies, FormData uploads, AbortSignal cancellation, and timeouts.
 */
export async function request(
  path,
  {
    method = 'GET',
    body,
    headers = {},
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    baseUrl,
  } = {}
) {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const controller = new AbortController();
  let timedOut = false;
  let abortedByCaller = false;

  const onCallerAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };

  if (signal) {
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timeoutId =
    typeof timeoutMs === 'number' && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Accept')) {
    requestHeaders.set('Accept', 'application/json');
  }

  let requestBody;
  if (body !== undefined && body !== null) {
    if (isFormData) {
      // Let the browser set the multipart/form-data boundary automatically.
      requestHeaders.delete('Content-Type');
      requestBody = body;
    } else if (typeof body === 'string') {
      if (!requestHeaders.has('Content-Type')) {
        requestHeaders.set('Content-Type', 'application/json');
      }
      requestBody = body;
    } else {
      if (!requestHeaders.has('Content-Type')) {
        requestHeaders.set('Content-Type', 'application/json');
      }
      requestBody = JSON.stringify(body);
    }
  }

  try {
    const response = await fetch(buildUrl(path, baseUrl), {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal: controller.signal,
    });

    const { data, isValidJson } = await parseResponseBody(response);

    if (!response.ok) {
      throw new ApiError(extractSafeErrorMessage(data, response.status), {
        status: response.status,
        code: 'HTTP_ERROR',
        data: data && typeof data === 'object' ? { status: data.status } : null,
      });
    }

    if (!isValidJson) {
      throw new ApiError('Invalid JSON response received from server', {
        status: response.status,
        code: 'INVALID_JSON',
      });
    }

    return {
      status: response.status,
      data,
    };
  } catch (error) {
    if (timedOut) {
      throw new ApiError('Request timed out while waiting for server response', {
        status: null,
        code: 'TIMEOUT',
      });
    }

    if (abortedByCaller || error?.name === 'AbortError') {
      throw createAbortError();
    }

    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError('Network error: unable to reach the server', {
      status: null,
      code: 'NETWORK_ERROR',
    });
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    if (signal) {
      signal.removeEventListener('abort', onCallerAbort);
    }
  }
}

export const apiClient = {
  request,
  get: (path, options = {}) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) =>
    request(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) =>
    request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options = {}) =>
    request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) =>
    request(path, { ...options, method: 'DELETE' }),
};
