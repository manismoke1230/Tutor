/* Torque entry: fonts (latin subsets only), shared styles, then the app. */
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/shell.css';
import { startApp } from './app';

const root = document.getElementById('app');
if (root) {
  startApp(root).catch((err: unknown) => {
    console.error('[torque] failed to start:', err);
    root.textContent = 'Torque could not start. Reload to try again.';
  });
}
