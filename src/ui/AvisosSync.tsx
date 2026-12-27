import { useEffect, useState } from 'react';
import {
  useAjustes,
  useCategorias,
  useCuentas,
  useFacturas,
  useHoy,
  useMovimientos,
  usePagosFijos,
  usePresupuestos,
} from '../db/hooks';
import { calcularAvisos, preferenciasAvisos } from '../lib/avisos';
import { monthKey } from '../lib/dates';
import { cancelarProgramados, entregarAvisos } from '../lib/notificaciones';

/** Recalcula y entrega los avisos cuando cambian los datos, al volver a Neto y cada 10 minutos. */
export function AvisosSync() {
  const ajustes = useAjustes();
  const hoy = useHoy();
  const pagosFijos = usePagosFijos();
  const cuentas = useCuentas();
  const facturas = useFacturas();
  const presupuestos = usePresupuestos(monthKey(hoy));
  const movimientos = useMovimientos();
  const categorias = useCategorias();
  const [pulso, setPulso] = useState(0);

  useEffect(() => {
    const latir = () => document.visibilityState === 'visible' && setPulso((n) => n + 1);
    const t = setInterval(latir, 10 * 60_000);
    document.addEventListener('visibilitychange', latir);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', latir);
    };
  }, []);

  const preferencias = preferenciasAvisos(ajustes?.avisos);
  useEffect(() => {
    if (!ajustes) return;
    // Se espera un momento para no recalcular en cada cambio de una importación grande.
    const t = setTimeout(() => {
      if (!preferencias.activos) return void cancelarProgramados().catch(() => undefined);
      const avisos = calcularAvisos({
        preferencias,
        ahora: new Date(),
        hoy,
        autonomo: ajustes.autonomo,
        pagosFijos,
        cuentas,
        facturas,
        presupuestos,
        movimientos,
        categorias,
      });
      void entregarAvisos(avisos).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(t);
  }, [ajustes, hoy, pagosFijos, cuentas, facturas, presupuestos, movimientos, categorias, pulso]);

  return null;
}
