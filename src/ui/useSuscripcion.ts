import { useSyncExternalStore } from 'react';
import { leerSuscripcion, suscribirSuscripcion } from '../lib/suscripcion';

/** La suscripción de la cuenta abierta (ver lib/suscripcion). */
export const useSuscripcion = () => useSyncExternalStore(suscribirSuscripcion, leerSuscripcion);
