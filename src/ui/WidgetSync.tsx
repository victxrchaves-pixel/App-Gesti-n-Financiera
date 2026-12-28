import { useEffect, useState } from 'react';
import {
  useAjustes,
  useCuentas,
  useHoy,
  useMovimientos,
  usePagosFijos,
  usePresupuestos,
  useSuscripciones,
} from '../db/hooks';
import { pedirAtajo } from '../lib/atajos';
import { monthKey } from '../lib/dates';
import { calcularInstantanea, enlacePendiente, enviarAlWidget, leerEnlace } from '../lib/widget';

/**
 * Solo en la app de iPhone: deja al día los widgets de Neto cuando cambian los datos, al volver a la
 * app y cada 10 minutos, y atiende los botones del widget («Gasto», «Ingreso», «Mover»).
 */
export function WidgetSync() {
  const ajustes = useAjustes();
  const hoy = useHoy();
  const cuentas = useCuentas();
  const movimientos = useMovimientos();
  const presupuestos = usePresupuestos(monthKey(hoy));
  const pagosFijos = usePagosFijos();
  const suscripciones = useSuscripciones();
  const [pulso, setPulso] = useState(0);

  // Los enlaces «neto://…» con los que un widget abre Neto: el que la abrió y los que lleguen después.
  useEffect(() => {
    let vivo = true;
    const atender = async () => {
      const url = await enlacePendiente().catch(() => null);
      const destino = vivo && url ? leerEnlace(url) : null;
      if (!destino) return;
      if ('ruta' in destino) window.location.hash = `#/${destino.ruta}`;
      else {
        // Los widgets son de lo personal: se va a Inicio y se abre el formulario.
        window.location.hash = '#/inicio';
        pedirAtajo(destino.atajo);
      }
    };
    void atender();
    let quitar: (() => void) | undefined;
    void import('@tauri-apps/api/event')
      .then(({ listen }) => listen('neto-widget', () => void atender()))
      .then((f) => (vivo ? (quitar = f) : f()))
      .catch(() => undefined);
    return () => {
      vivo = false;
      quitar?.();
    };
  }, []);

  useEffect(() => {
    const latir = () => document.visibilityState === 'visible' && setPulso((n) => n + 1);
    const t = setInterval(latir, 10 * 60_000);
    document.addEventListener('visibilitychange', latir);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', latir);
    };
  }, []);

  useEffect(() => {
    if (!ajustes) return;
    // Se espera un momento para no reescribir en cada cambio de una importación grande.
    const t = setTimeout(() => {
      const foto = calcularInstantanea({
        ahora: new Date(),
        hoy,
        cuentas,
        movimientos,
        presupuestos,
        pagosFijos,
        suscripciones,
      });
      void enviarAlWidget(foto).catch(() => undefined);
    }, 2000);
    return () => clearTimeout(t);
  }, [ajustes, hoy, cuentas, movimientos, presupuestos, pagosFijos, suscripciones, pulso]);

  return null;
}
