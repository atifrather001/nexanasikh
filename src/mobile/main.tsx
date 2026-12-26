import React from 'react';
import ReactDOM from 'react-dom/client';
import { installBundledFonts } from '../lib/fonts';
import { applyTheme, resolveColorMode } from '../lib/themes';
import MobileApp from './MobileApp';
import { prepareKeyboard } from './device';
import '../components/theme.css';
import './mobile.css';

installBundledFonts();
applyTheme('olive', resolveColorMode('system'));
prepareKeyboard();
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(<MobileApp />);
