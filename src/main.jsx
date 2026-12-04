import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import EgideTwin from './egide/EgideTwin.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <EgideTwin />
  </StrictMode>
);
