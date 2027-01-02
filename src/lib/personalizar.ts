import { config } from '../config/neto.config';
import type { PerfilUso, PrioridadNeto } from '../db/types';

const USOS = new Set<string>(config.alta.usos.map((u) => u.id));
const PRIORIDADES = new Set<string>(config.alta.prioridades.map((p) => p.id));

/** Comprueba un perfil que viene de una copia de seguridad. */
export function esPerfilUso(v: unknown): v is PerfilUso {
  if (!v || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  return (
    Array.isArray(p.usos) &&
    p.usos.every((u) => typeof u === 'string' && USOS.has(u)) &&
    new Set(p.usos).size === p.usos.length &&
    (p.prioridad === null || (typeof p.prioridad === 'string' && PRIORIDADES.has(p.prioridad)))
  );
}

/** Tarjetas pequeñas del resumen de Inicio. */
export type Widget = 'patrimonio' | 'disponible' | 'gastado' | 'ahorro' | 'balance';
const WIDGETS: Widget[] = ['disponible', 'gastado', 'ahorro', 'balance', 'patrimonio'];
/** Tarjetas que llegaron después: un orden guardado antes de que existieran sigue valiendo sin ellas. */
const NUEVAS: Widget[] = ['patrimonio'];
export const PRIMERO: Record<PrioridadNeto, Widget> = {
  gastar: 'disponible',
  ahorrar: 'ahorro',
  pagos: 'gastado',
  patrimonio: 'patrimonio',
};

/** ¿Es un orden de tarjetas válido (todas, una vez cada una; las nuevas pueden faltar)? */
export function esOrdenWidgets(v: unknown): v is Widget[] {
  return (
    Array.isArray(v) &&
    new Set(v).size === v.length &&
    v.every((w) => (WIDGETS as unknown[]).includes(w)) &&
    WIDGETS.every((w) => NUEVAS.includes(w) || v.includes(w))
  );
}

/**
 * Orden de las tarjetas: el que la persona eligió moviéndolas o, si no ha tocado nada, la que más
 * importa primero. Si el orden guardado es de antes de una tarjeta nueva, la nueva va al final.
 */
export function ordenWidgets(perfil?: PerfilUso | null, elegido?: unknown): Widget[] {
  if (esOrdenWidgets(elegido)) return [...elegido, ...WIDGETS.filter((w) => !elegido.includes(w))];
  const primero = perfil?.prioridad ? PRIMERO[perfil.prioridad] : null;
  return primero ? [primero, ...WIDGETS.filter((w) => w !== primero)] : WIDGETS;
}

/** Mueve un elemento de una posición a otra. */
export function mover<T>(lista: readonly T[], desde: number, hasta: number): T[] {
  const copia = [...lista];
  const [x] = copia.splice(desde, 1);
  copia.splice(Math.max(0, Math.min(copia.length, hasta)), 0, x);
  return copia;
}

export interface AccesoRapido {
  icono: 'metas';
  texto: string;
  href: string;
}
const METAS: AccesoRapido = { icono: 'metas', texto: 'Metas', href: '#/metas' };

/**
 * Cuarto botón de Inicio, junto a Gasto, Ingreso y Mover: siempre Metas, igual en todos los
 * dispositivos. A Presupuestos se llega desde su ficha, justo encima.
 */
export function accesoRapido(perfil?: PerfilUso | null): AccesoRapido {
  void perfil;
  return METAS;
}

/** ¿Merece la pena el paso del presupuesto en el alta? */
export const quierePresupuesto = (perfil: PerfilUso) =>
  perfil.usos.includes('presupuestos') || perfil.usos.includes('gastos') || perfil.prioridad === 'gastar';

/** Siguiente fecha (hoy incluido) con ese día del mes; en meses más cortos, el último día. */
export function proximaFechaDia(dia: number, hoy: string): string {
  const [a, m, d] = hoy.split('-').map(Number);
  const fecha = (anio: number, mes: number) => {
    const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
  };
  const esteMes = fecha(a, m);
  if (Number(esteMes.slice(-2)) >= d) return esteMes;
  return m === 12 ? fecha(a + 1, 1) : fecha(a, m + 1);
}

/** Sección del menú que corresponde a cada uso elegido en el alta. */
const RUTA_USO: Partial<Record<string, string>> = {
  gastos: 'movimientos',
  presupuestos: 'presupuestos',
  ahorro: 'metas',
  recurrentes: 'recurrentes',
  inversion: 'inversion',
};

/** Menú personal con lo elegido en el alta primero (tras Inicio), en el orden en que se eligió. Nada se oculta. */
export function ordenarMenu<T extends { ruta: string }>(menu: T[], perfil?: PerfilUso | null): T[] {
  const elegidas = (perfil?.usos ?? []).map((u) => RUTA_USO[u]).filter((r): r is string => !!r);
  if (!elegidas.length) return menu;
  const peso = (r: string) => (r === 'inicio' ? -1 : elegidas.includes(r) ? elegidas.indexOf(r) : elegidas.length);
  return menu
    .map((e, i) => ({ e, i }))
    .sort((x, y) => peso(x.e.ruta) - peso(y.e.ruta) || x.i - y.i)
    .map((x) => x.e);
}
