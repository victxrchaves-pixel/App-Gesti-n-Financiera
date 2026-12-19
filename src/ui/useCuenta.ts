import { useEffect, useSyncExternalStore } from 'react';
import { iniciar, leerEstado, suscribir } from '../lib/nube';

/** Estado de la cuenta (sesión y clave de cifrado), compartido por toda la app. */
export function useCuenta() {
  useEffect(() => {
    void iniciar();
  }, []);
  return useSyncExternalStore(suscribir, leerEstado);
}
