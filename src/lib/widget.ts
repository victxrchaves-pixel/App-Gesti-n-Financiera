/**
 * Los widgets de la app de iPhone. Neto guarda sus datos cifrados en la vista web, donde el widget
 * no llega, así que la app le deja una foto pequeña de lo que enseña (lo que te queda este mes y
 * los próximos pagos) en el grupo de apps compartido con él. Solo eso: ni movimientos ni cuentas.
 * Las cifras se ocultan en la pantalla bloqueada (lo hace iOS, ver ios-widget/).
 *
 * Al tocar un botón del widget, iOS abre Neto con un enlace «neto://…» que lee `leerEnlace`.
 */
import type { Cuenta, Movimiento, PagoFijo, Presupuesto, Suscripcion, TipoMovimiento } from '../db/types';
import { gastosPresupuesto, resumenPresupuestos } from './budgets';
import { addDays, monthKey, monthLabel } from './dates';
import { gastosPorDia, resumenMes } from './stats';

export interface PagoWidget {
  nombre: string;
  /** AAAA-MM-DD; si es anterior a `hoy`, está pendiente de apuntar. */
  fecha: string;
  /** Céntimos. */
  importe: number;
}

export interface InstantaneaWidget {
  version: 1;
  /** Fecha y hora en que se calculó (ISO). */
  actualizado: string;
  /** AAAA-MM-DD: el widget no enseña cifras de un mes que ya pasó. */
  hoy: string;
  /** «diciembre». */
  mes: string;
  /** Lo que te queda: del presupuesto si tienes, si no de lo que ha entrado este mes. Céntimos. */
  queda: number;
  /** El total del que sale lo que queda: la suma de los presupuestos o lo que ha entrado. */
  base: number;
  gastado: number;
  /** Lo que salió cada día de este mes, del 1 al último (los que faltan, a 0). Céntimos. */
  dias: number[];
  conPresupuesto: boolean;
  /** Hay cuentas personales: si no, el widget invita a abrir Neto. */
  conDatos: boolean;
  proximos: PagoWidget[];
}

export interface DatosWidget {
  ahora: Date;
  hoy: string;
  cuentas: Cuenta[];
  movimientos: Movimiento[];
  /** Los del mes de `hoy`. */
  presupuestos: Presupuesto[];
  pagosFijos: PagoFijo[];
  suscripciones: Suscripcion[];
}

/** Cuántos días por delante se miran los próximos pagos, y cuántos se mandan como mucho. */
const HORIZONTE_DIAS = 31;
const MAX_PROXIMOS = 4;

export function calcularInstantanea(d: DatosWidget): InstantaneaWidget {
  const mes = monthKey(d.hoy);
  const personales = new Set(
    d.cuentas.filter((c) => c.ambito === 'personal' && !c.eliminada && !c.archivada).map((c) => c.id),
  );

  const presupuestos = d.presupuestos.filter((p) => p.mes === mes);
  let queda: number, base: number, gastado: number;
  if (presupuestos.length) {
    // Lo mismo que «Te queda por gastar» en Presupuestos.
    const r = resumenPresupuestos(presupuestos, gastosPresupuesto(d.movimientos, d.cuentas, mes, d.hoy));
    ({ restante: queda, limite: base, gastado } = r);
  } else {
    // Sin presupuestos: lo que ha entrado este mes menos lo que ha salido, como el balance de Inicio.
    const r = resumenMes(d.movimientos, d.cuentas, mes);
    ({ neto: queda, ingresos: base, gastos: gastado } = r);
  }

  const hasta = addDays(d.hoy, HORIZONTE_DIAS);
  const proximos: PagoWidget[] = [
    ...d.pagosFijos
      .filter((f) => f.activo && f.tipo === 'gasto' && personales.has(f.cuentaId))
      .map((f) => ({ nombre: f.nombre, fecha: f.proximaFecha, importe: f.importe })),
    ...d.suscripciones
      .filter((s) => s.ambito === 'personal' && s.estado === 'activa')
      .map((s) => ({ nombre: s.nombre, fecha: s.proximaFecha, importe: s.importe })),
  ]
    .filter((p) => p.fecha <= hasta)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, MAX_PROXIMOS);

  return {
    version: 1,
    actualizado: d.ahora.toISOString(),
    hoy: d.hoy,
    mes: monthLabel(mes, false),
    queda,
    base,
    gastado,
    dias: gastosPorDia(d.movimientos, d.cuentas, mes, d.hoy),
    conPresupuesto: presupuestos.length > 0,
    conDatos: personales.size > 0,
    proximos,
  };
}

/** La foto que se deja al cerrar sesión o borrar los datos: el widget vuelve a «Abre Neto». */
export function instantaneaVacia(ahora: Date, hoy: string): InstantaneaWidget {
  return {
    version: 1,
    actualizado: ahora.toISOString(),
    hoy,
    mes: monthLabel(monthKey(hoy), false),
    queda: 0,
    base: 0,
    gastado: 0,
    dias: [],
    conPresupuesto: false,
    conDatos: false,
    proximos: [],
  };
}

/** Pantallas a las que puede llevar un widget. */
const RUTAS = new Set(['inicio', 'presupuestos', 'recurrentes', 'movimientos']);
const ATAJOS = new Set<TipoMovimiento>(['gasto', 'ingreso', 'transferencia']);

/** «neto://nuevo/gasto» abre el formulario; «neto://ir/presupuestos», la pantalla. */
export function leerEnlace(url: string): { atajo: TipoMovimiento } | { ruta: string } | null {
  const m = /^neto:\/\/(nuevo|ir)\/([a-z-]+)\/?(?:[?#].*)?$/.exec(url.trim());
  if (!m) return null;
  if (m[1] === 'nuevo') return ATAJOS.has(m[2] as TipoMovimiento) ? { atajo: m[2] as TipoMovimiento } : null;
  return RUTAS.has(m[2]) ? { ruta: m[2] } : null;
}

/** Deja la foto para el widget. Solo hace algo en la app de iPhone. */
export async function enviarAlWidget(i: InstantaneaWidget): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('plugin:widgets|guardar', { datos: JSON.stringify(i) });
}

/** El enlace con el que un widget abrió Neto y que aún no se ha atendido. */
export async function enlacePendiente(): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  return (await invoke<string | null>('plugin:widgets|accion')) ?? null;
}
