import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';
import './styles/layout.css';
import './styles/sidebar.css';
import './styles/chat.css';
import './styles/activity.css';
import './styles/components.css';
import './styles/responsive.css';
import './styles/redesign.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
