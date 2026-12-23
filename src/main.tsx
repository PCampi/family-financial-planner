import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root mount element');
}

createRoot(rootElement).render(
  <StrictMode>
    <main>Family Finance Planner</main>
  </StrictMode>,
);
