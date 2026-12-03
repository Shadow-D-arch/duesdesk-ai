import { useCallback, useEffect, useRef, useState } from 'react';
import { Footer } from './components/Footer.jsx';
import { Header } from './components/Header.jsx';
import { HeroSection } from './components/HeroSection.jsx';
import { WorkflowOverview } from './components/WorkflowOverview.jsx';
import { fetchHealthStatus } from './services/healthService.js';

export default function App() {
  const [status, setStatus] = useState('loading');
  const [healthData, setHealthData] = useState(null);
  const [httpStatus, setHttpStatus] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const abortControllerRef = useRef(null);

  const checkBackendHealth = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStatus('loading');
    setErrorMessage('');

    try {
      const result = await fetchHealthStatus({ signal: controller.signal });
      setHealthData(result.payload);
      setHttpStatus(result.httpStatus);
      setStatus('connected');
      setLastCheckedAt(new Date());
    } catch (error) {
      if (error.name === 'AbortError') {
        return;
      }
      setHealthData(null);
      setHttpStatus(null);
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to connect to backend'
      );
      setStatus('disconnected');
      setLastCheckedAt(new Date());
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [checkBackendHealth]);

  return (
    <div className="app-shell" id="top">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <Header status={status} />

      <main className="main-content" id="main-content">
        <HeroSection
          status={status}
          healthData={healthData}
          httpStatus={httpStatus}
          errorMessage={errorMessage}
          lastCheckedAt={lastCheckedAt}
          onRetry={checkBackendHealth}
        />

        <WorkflowOverview />
      </main>

      <Footer />
    </div>
  );
}
