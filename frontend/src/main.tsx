import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/legacy.css';

const rootEl = document.getElementById('root');
if (!rootEl) { throw new Error('Root element not found'); }

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
