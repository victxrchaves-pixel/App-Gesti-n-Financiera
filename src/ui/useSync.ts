import { useSyncExternalStore } from 'react';
import { leerSync, suscribirSync } from '../lib/sincronizacion';

/** Estado de la sincronización entre dispositivos. */
export const useSync = () => useSyncExternalStore(suscribirSync, leerSync);
