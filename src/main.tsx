import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/global.css';
import './styles/tema.css';
import './styles/cristal.css';
import './styles/comercial.css';
import { demo } from './db/db';

// Pide al sistema que no borre los datos de Neto si falta espacio (en el navegador).
void navigator.storage?.persist?.();

function montar() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
if (demo)
  void import('./db/muestra')
    .then((m) => m.muestra())
    .then(montar)
    .catch(() => {
      document.body.textContent = 'No se pudo abrir la demo.';
    });
else montar();
