import type { Cuenta } from '../db/types';
import { codigoMoneda } from './money';
import type { Cotizacion } from './quotes';

/**
 * Cambios de divisa para las cuentas en otra moneda. Salen del mismo catálogo público que las
 * cotizaciones (BCE vía Frankfurter): cuántos euros vale una unidad de cada moneda, hoy y en
 * cada día del último año. Así cualquier par se calcula pasando por el euro.
 *
 * Se guardan en el dispositivo para que los totales salgan también sin conexión.
 */
export interface Cambios {
  /** Día de los cambios más recientes («AAAA-MM-DD»). */
  fecha: string;
  /** Euros por unidad de cada moneda, hoy. */
  actual: Record<string, number>;
  /** Euros por unidad en cada día, de más antiguo a más reciente. */
  historial: Record<string, [fecha: string, eur: number][]>;
}

const CLAVE = 'neto-cambios';
const VACIO: Cambios = { fecha: '', actual: {}, historial: {} };
let cambios: Cambios = leerGuardados();

function leerGuardados(): Cambios {
  try {
    if (typeof localStorage === 'undefined') return VACIO;
    const datos = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    return datos && typeof datos.actual === 'object' && typeof datos.historial === 'object' ? datos : VACIO;
  } catch {
    return VACIO;
  }
}

/** Usa estos cambios en toda la app y los guarda para la próxima vez. */
export function establecerCambios(nuevos: Cambios, guardar = true): void {
  cambios = nuevos;
  if (!guardar) return;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(nuevos));
  } catch {
    /* sin almacenamiento: valen para esta sesión */
  }
}

export const cambiosActuales = (): Cambios => cambios;

/** Los cambios que trae el catálogo de cotizaciones (las divisas, con su historial). */
export function cambiosDeCatalogo(cotizaciones: Cotizacion[]): Cambios {
  const actual: Record<string, number> = {};
  const historial: Cambios['historial'] = {};
  let fecha = '';
  for (const q of cotizaciones) {
    if (q.tipo !== 'divisa' || !/^[A-Z]{3}$/.test(q.id) || !(q.precioEUR > 0)) continue;
    actual[q.id] = q.precioEUR;
    historial[q.id] = (q.historial ?? [])
      .filter((h) => h.precioEUR > 0 && /^\d{4}-\d{2}-\d{2}$/.test(h.fecha))
      .map((h) => [h.fecha, h.precioEUR] as [string, number])
      .sort((a, b) => a[0].localeCompare(b[0]));
    const dia = q.fecha.slice(0, 10);
    if (dia > fecha) fecha = dia;
  }
  return { fecha, actual, historial };
}

/**
 * Euros por unidad de una moneda: el de ese día (o el último anterior con cambio publicado; los
 * fines de semana no hay) o, sin fecha, el de hoy. null si no se conoce.
 */
export function eurosPorUnidad(codigo: string, fecha?: string, c: Cambios = cambios): number | null {
  if (codigo === 'EUR') return 1;
  const hoy = c.actual[codigo];
  if (!fecha || fecha >= c.fecha) return hoy ?? null;
  const dias = c.historial[codigo];
  if (!dias?.length) return hoy ?? null;
  if (fecha < dias[0][0]) return dias[0][1];
  // Búsqueda binaria del último día <= fecha.
  let lo = 0,
    hi = dias.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (dias[mid][0] <= fecha) lo = mid;
    else hi = mid - 1;
  }
  return dias[lo][1];
}

/** Si se puede convertir entre estas monedas (hay cambio para las dos). */
export function hayCambio(de: string, a: string, c: Cambios = cambios): boolean {
  return de === a || (eurosPorUnidad(de, undefined, c) !== null && eurosPorUnidad(a, undefined, c) !== null);
}

/** Céntimos de una moneda en otra, al cambio de ese día (o de hoy). null si falta algún cambio. */
export function convertir(cents: number, de: string, a: string, fecha?: string, c: Cambios = cambios): number | null {
  if (de === a) return cents;
  const origen = eurosPorUnidad(de, fecha, c);
  const destino = eurosPorUnidad(a, fecha, c);
  if (origen === null || destino === null) return null;
  return Math.round((cents * origen) / destino);
}

/** La moneda de una cuenta: la suya o, si no tiene, la principal de la app. */
export function monedaDeCuenta(cuenta: Pick<Cuenta, 'moneda'> | undefined): string {
  return cuenta?.moneda || codigoMoneda();
}

/** Si una cuenta va en una moneda distinta de la principal. */
export function enOtraMoneda(cuenta: Pick<Cuenta, 'moneda'> | undefined): boolean {
  return monedaDeCuenta(cuenta) !== codigoMoneda();
}

/**
 * Un importe en la moneda principal que entra o sale de una cuenta (el cobro de una factura, el
 * pago de un gasto del negocio): lo que es en la moneda de la cuenta, al cambio de ese día. En las
 * cuentas en la moneda principal no hace falta (undefined).
 */
export function importeCuentaDe(importe: number, cuenta: Pick<Cuenta, 'moneda'> | undefined, fecha: string) {
  if (!enOtraMoneda(cuenta)) return { importeCuenta: undefined };
  const moneda = monedaDeCuenta(cuenta);
  const v = convertir(importe, codigoMoneda(), moneda, fecha);
  if (v === null)
    throw new Error(`Todavía no tenemos el cambio de ${moneda}. Conéctate a internet y vuelve a intentarlo.`);
  return { importeCuenta: Math.max(1, v) };
}

/** Un importe de una cuenta pasado a la moneda principal (al cambio de ese día o de hoy). */
export function aPrincipal(cents: number, moneda: string, fecha?: string): number | null {
  return convertir(cents, moneda, codigoMoneda(), fecha);
}
