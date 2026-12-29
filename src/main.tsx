import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/global.css';
import './styles/tema.css';
import './styles/cristal.css';
import './styles/comercial.css';
import './styles/neto.css';
import './styles/cuenta.css';
import './styles/listas.css';
import './styles/movil.css';
import { demo } from './db/db';
import { instalarHaptica } from './lib/haptica';
import { hayRastroDeSesion, iniciar } from './lib/nube';
import { iniciarSincronizacion } from './lib/sincronizacion';
import { iniciarSuscripcion } from './lib/suscripcion';

// Si volvemos del enlace del email, canjea el código cuanto antes (y recupera la sesión guardada).
if (!demo && hayRastroDeSesion()) void iniciar();
// Trae los datos de la cuenta en cuanto esté desbloqueada y sube cada cambio.
iniciarSincronizacion();
// Sigue la suscripción de la cuenta abierta (sin ella, Neto queda en modo lectura).
iniciarSuscripcion();

instalarHaptica();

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
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  /^https?:$/.test(location.protocol) &&
  !('__TAURI_INTERNALS__' in window)
) {
  window.addEventListener(
    'load',
    () =>
      void navigator.serviceWorker.register('./neto-sw.js').catch(() => console.warn('Neto sin instalación local.')),
  );
}
