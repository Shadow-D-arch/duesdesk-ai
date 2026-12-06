import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/list-view.css';
import './styles/desk-view.css';
import './styles/motion.css';
import App from './App.jsx';
import { CaseStoreProvider } from './context/CaseStoreContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <CaseStoreProvider>
        <App />
      </CaseStoreProvider>
    </BrowserRouter>
  </StrictMode>
);
