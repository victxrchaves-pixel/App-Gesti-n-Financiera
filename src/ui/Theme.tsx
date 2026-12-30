import { useLayoutEffect } from 'react';
import { useAjustes } from '../db/hooks';
import { variablesTema } from '../lib/colors';
const BARRA = { claro: '#fafafa', oscuro: '#000000' } as const;

export function Theme() {
  const ajustes = useAjustes();
  useLayoutEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const tema =
        ajustes?.tema === 'oscuro' ||
        // Sin elegir (o «Automático», que es lo que muestra Ajustes en ese caso) sigue al teléfono.
        ((ajustes?.tema ?? 'sistema') === 'sistema' && query.matches)
          ? 'oscuro'
          : 'claro';
      document.documentElement.dataset.tema = tema;
      try {
        localStorage.setItem('neto-tema', tema); // para la pantalla de arranque (public/tema-inicial.js)
      } catch {
        // sin almacenamiento, no pasa nada
      }
      // La barra de estado del móvil toma el color de la parte de arriba de la app, no el del sistema.
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BARRA[tema]);
      document
        .querySelector('meta[name="color-scheme"]')
        ?.setAttribute('content', tema === 'oscuro' ? 'dark' : 'light');
    };
    apply();
    query.addEventListener('change', apply);
    for (const [key, value] of Object.entries(variablesTema(ajustes)))
      document.documentElement.style.setProperty(key, value);
    return () => query.removeEventListener('change', apply);
  }, [ajustes]);
  return null;
}
