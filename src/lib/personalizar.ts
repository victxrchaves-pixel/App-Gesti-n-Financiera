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

/** Tarjetas pequeñas del lateral de Inicio. */
export type Widget = 'disponible' | 'gastado' | 'ahorro' | 'balance';
const WIDGETS: Widget[] = ['disponible', 'gastado', 'ahorro', 'balance'];
const PRIMERO: Record<PrioridadNeto, Widget> = {
  gastar: 'disponible',
  ahorrar: 'ahorro',
  pagos: 'gastado',
  patrimonio: 'balance',
};

/** Orden de las tarjetas: la que más importa va primero (y se destaca). */
export function ordenWidgets(perfil?: PerfilUso | null): Widget[] {
  const primero = perfil?.prioridad ? PRIMERO[perfil.prioridad] : null;
  return primero ? [primero, ...WIDGETS.filter((w) => w !== primero)] : WIDGETS;
}

export interface AccesoRapido {
  icono: 'presupuestos' | 'metas' | 'inversion' | 'recurrentes';
  texto: string;
  href: string;
}
const ACCESOS: Record<'presupuestos' | 'ahorro' | 'inversion' | 'recurrentes', AccesoRapido> = {
  presupuestos: { icono: 'presupuestos', texto: 'Presupuesto', href: '#/presupuestos' },
  ahorro: { icono: 'metas', texto: 'Metas', href: '#/metas' },
  inversion: { icono: 'inversion', texto: 'Inversión', href: '#/inversion' },
  recurrentes: { icono: 'recurrentes', texto: 'Pagos', href: '#/recurrentes' },
};

/** Cuarto botón redondo de Inicio: lo que más importa; si no, lo primero que se eligió usar. */
export function accesoRapido(perfil?: PerfilUso | null): AccesoRapido {
  if (perfil?.prioridad === 'ahorrar') return ACCESOS.ahorro;
  if (perfil?.prioridad === 'pagos') return ACCESOS.recurrentes;
  if (perfil?.prioridad === 'gastar') return ACCESOS.presupuestos;
  const uso = perfil?.usos.find((u): u is keyof typeof ACCESOS => u in ACCESOS);
  return uso ? ACCESOS[uso] : ACCESOS.presupuestos;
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
