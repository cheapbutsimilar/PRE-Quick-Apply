import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { HostProvider } from './app/HostProvider';
import { connectLauncher, isWindowsCEP, LAUNCHER, runLauncher } from './lib/host/windowsHotkey';
import { startUpdates } from './lib/update/background';
import './index.css';

const cep = window.__adobe_cep__;
const background = cep?.getExtensionId?.() === LAUNCHER;
if (cep && isWindowsCEP()) {
  const dispose = background ? runLauncher(cep) : connectLauncher(cep);
  window.addEventListener('unload', dispose, { once: true });
  const stopUpdates = startUpdates(cep, background);
  if (stopUpdates) window.addEventListener('unload', stopUpdates, { once: true });
}
if (!background) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HostProvider>
        <App />
      </HostProvider>
    </StrictMode>,
  );
}
