import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

export function useHealthStatus() {
  const [status, setStatus] = useState('loading');
  const [healthData, setHealthData] = useState(null);
  const [httpStatus, setHttpStatus] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const abortControllerRef = useRef(null);

  const checkHealth = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStatus('loading');
    setErrorMessage('');

    try {
      const result = await api.checkHealth({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setHealthData(result.payload);
      setHttpStatus(result.httpStatus);
      setStatus('connected');
      setLastCheckedAt(new Date());
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setHealthData(null);
      setHttpStatus(err?.status ?? null);
      setErrorMessage(err?.message || 'Unable to reach backend server');
      setStatus('disconnected');
      setLastCheckedAt(new Date());
    }
  }, []);

  useEffect(() => {
    checkHealth();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [checkHealth]);

  return {
    status,
    healthData,
    httpStatus,
    errorMessage,
    lastCheckedAt,
    checkHealth,
  };
}
