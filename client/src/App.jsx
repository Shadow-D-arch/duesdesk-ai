import { useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from './components/Footer.jsx';
import { AppHeader } from './components/common/AppHeader.jsx';
import { HelpDrawer } from './components/common/HelpDrawer.jsx';
import { CursorGlow } from './components/effects/CursorGlow.jsx';
import { IntroSequence } from './components/intro/IntroSequence.jsx';
import { HelpProvider } from './context/HelpContext.jsx';
import { useHealthStatus } from './hooks/useHealthStatus.js';
import { CaseWorkspacePage } from './pages/CaseWorkspacePage.jsx';
import { CreateCasePage } from './pages/CreateCasePage.jsx';
import { HomeCasesPage } from './pages/HomeCasesPage.jsx';
import { GlassCardDeck } from './lab/glass/GlassCardDeck.jsx';
import { resolveDevMode } from './utils/devMode.js';

export default function App() {
  const health = useHealthStatus();
  const [healthDrawerOpen, setHealthDrawerOpen] = useState(false);
  const location = useLocation();
  const devMode = resolveDevMode(location.search);

  return (
    <HelpProvider>
      <div className="app-shell">
        <CursorGlow search={location.search} />

        {location.pathname === '/' && (
          <IntroSequence
            key={`${location.pathname}${location.search}`}
            pathname={location.pathname}
            search={location.search}
          />
        )}

        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <AppHeader
          health={health}
          devMode={devMode}
          isHome={location.pathname === '/'}
          healthDrawerOpen={healthDrawerOpen}
          onToggleHealthDrawer={() => setHealthDrawerOpen((prev) => !prev)}
        />

        <Routes>
          <Route path="/" element={<HomeCasesPage />} />
          <Route path="/cases/new" element={<CreateCasePage />} />
          <Route path="/cases/:caseId" element={<CaseWorkspacePage />} />
          <Route path="/lab/glass" element={<GlassCardDeck />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <HelpDrawer />

        <Footer />
      </div>
    </HelpProvider>
  );
}
