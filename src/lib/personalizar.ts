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
