import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './components/App';
import { installBundledFonts } from './lib/fonts';
import { applyTheme } from './lib/themes';
import './components/theme.css';

function bootstrap() {
  installBundledFonts();
  // Paint the default theme before React mounts to avoid a white flash.
  applyTheme('olive', 'dark');
  const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
  root.render(<App />);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
