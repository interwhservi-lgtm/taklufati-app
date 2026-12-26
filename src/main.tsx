import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { LanguageProvider } from './lib/i18n.tsx';
import './index.css';

// Prevent pinch-to-zoom and gesture zoom on iOS Safari, Android WebViews, tablets, and trackpads
const blockPinchGesture = (event: Event) => {
  event.preventDefault();
};
document.addEventListener('gesturestart', blockPinchGesture, { passive: false });
document.addEventListener('gesturechange', blockPinchGesture, { passive: false });
document.addEventListener('gestureend', blockPinchGesture, { passive: false });

document.addEventListener(
  'touchmove',
  (event) => {
    if (event.touches.length > 1) {
      event.preventDefault();
    }
  },
  { passive: false },
);

document.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
    }
  },
  { passive: false },
);

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
);
