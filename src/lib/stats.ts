import { desglosarGastos } from './movements';
import type { Ambito, Cuenta, Movimiento } from '../db/types';
import { lastMonths, monthKey, todayISO } from './dates';

/**
 * Cómo cuenta cada movimiento para un ámbito (personal o negocio):
 * - Ingresos y gastos cuentan en el ámbito de su cuenta.
 * - Las transferencias dentro del mismo ámbito no son ni ingreso ni gasto (el dinero sigue siendo tuyo).
 * - Una transferencia de una cuenta del negocio a una personal ("Me pago a mí") cuenta como
 *   ingreso personal y NO como gasto del negocio.
 */
export interface Clasificacion {
  ingreso: number;
  gasto: number;
}

export function clasificar(
  m: Movimiento,
  ambitoDe: (cuentaId: string | undefined) => Ambito | undefined,
  ambito: Ambito,
): Clasificacion {
  const origen = ambitoDe(m.cuentaId);
  if (m.devolucionDe) return { ingreso: 0, gasto: origen === ambito ? -m.importe : 0 };
  if (m.tipo === 'ingreso') return { ingreso: origen === ambito ? m.importe : 0, gasto: 0 };
  if (m.tipo === 'gasto') return { ingreso: 0, gasto: origen === ambito ? m.importe : 0 };
  const destino = ambitoDe(m.cuentaDestinoId);
  if (ambito === 'personal' && origen === 'negocio' && destino === 'personal') return { ingreso: m.importe, gasto: 0 };
  return { ingreso: 0, gasto: 0 };
}

function indiceAmbitos(cuentas: Cuenta[]) {
  const mapa = new Map(cuentas.map((c) => [c.id, c.ambito] as const));
  return (id: string | undefined) => (id === undefined ? undefined : mapa.get(id));
}

export interface ResumenMes {
  mes: string;
  ingresos: number;
  gastos: number;
  /** ingresos − gastos */
  neto: number;
}

export function resumenMes(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  mes: string,
  ambito: Ambito = 'personal',
): ResumenMes {
  return serieMensual(movimientos, cuentas, [mes], ambito)[0];
}

/** Ingresos y gastos de cada mes de `meses`, en el mismo orden. */
export function serieMensual(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  meses: string[],
  ambito: Ambito = 'personal',
): ResumenMes[] {
  const ambitoDe = indiceAmbitos(cuentas);
  const acc = new Map(meses.map((mes) => [mes, { mes, ingresos: 0, gastos: 0, neto: 0 }]));
  for (const m of movimientos.filter((m) => m.fecha <= todayISO())) {
    const fila = acc.get(monthKey(m.fecha));
    if (!fila) continue;
    const c = clasificar(m, ambitoDe, ambito);
    fila.ingresos += c.ingreso;
    fila.gastos += c.gasto;
  }
  for (const fila of acc.values()) fila.neto = fila.ingresos - fila.gastos;
  return meses.map((mes) => acc.get(mes)!);
}

/**
 * Lo que salió cada día del mes `mes` (AAAA-MM), uno por día, del 1 al último. Los días después de
 * `hasta` quedan a 0. Cuenta como `resumenMes`: las devoluciones restan y las transferencias no salen.
 */
export function gastosPorDia(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  mes: string,
  hasta: string,
  ambito: Ambito = 'personal',
): number[] {
  const [a, m] = mes.split('-').map(Number);
  const dias = new Array<number>(new Date(Date.UTC(a, m, 0)).getUTCDate()).fill(0);
  const ambitoDe = indiceAmbitos(cuentas);
  for (const mv of movimientos) {
    if (!mv.fecha.startsWith(`${mes}-`) || mv.fecha > hasta) continue;
    dias[Number(mv.fecha.slice(8, 10)) - 1] += clasificar(mv, ambitoDe, ambito).gasto;
  }
  return dias;
}

export function ultimosMeses(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  mesFinal: string,
  n: number,
  ambito: Ambito = 'personal',
): ResumenMes[] {
  return serieMensual(movimientos, cuentas, lastMonths(mesFinal, n), ambito);
}

export interface GastoCategoria {
  categoriaId: string | undefined;
  importe: number;
}

/** Gasto del mes agrupado por categoría, de mayor a menor. */
export function gastoPorCategoria(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  mes: string,
  ambito: Ambito = 'personal',
): GastoCategoria[] {
  const ambitoDe = indiceAmbitos(cuentas);
  const acc = new Map<string | undefined, number>();
  for (const m of desglosarGastos(movimientos).filter((m) => m.fecha <= todayISO())) {
    if (!['gasto', 'ingreso'].includes(m.tipo) || monthKey(m.fecha) !== mes || ambitoDe(m.cuentaId) !== ambito)
      continue;
    acc.set(m.categoriaId, (acc.get(m.categoriaId) ?? 0) + m.importe);
  }
  return [...acc.entries()]
    .map(([categoriaId, importe]) => ({ categoriaId, importe }))
    .filter((p) => p.importe !== 0)
    .sort((a, b) => b.importe - a.importe);
}

export interface GastoCategoriaDetalle extends GastoCategoria {
  /** Reparto dentro de la categoría; `undefined` agrupa lo que no lleva subcategoría. */
  subcategorias: { subcategoriaId: string | undefined; importe: number }[];
}

/** Gasto de varios meses por categoría y, dentro de cada una, por subcategoría; de mayor a menor. */
export function gastoPorSubcategoria(
  movimientos: Movimiento[],
  cuentas: Cuenta[],
  meses: string[],
  ambito: Ambito = 'personal',
): GastoCategoriaDetalle[] {
  const ambitoDe = indiceAmbitos(cuentas);
  const enPeriodo = new Set(meses);
  const acc = new Map<string | undefined, Map<string | undefined, number>>();
  for (const m of desglosarGastos(movimientos).filter((m) => m.fecha <= todayISO())) {
    if (!enPeriodo.has(monthKey(m.fecha)) || ambitoDe(m.cuentaId) !== ambito) continue;
    const subs = acc.get(m.categoriaId) ?? new Map<string | undefined, number>();
    subs.set(m.subcategoriaId, (subs.get(m.subcategoriaId) ?? 0) + m.importe);
    acc.set(m.categoriaId, subs);
  }
  return [...acc.entries()]
    .map(([categoriaId, subs]) => ({
      categoriaId,
      importe: [...subs.values()].reduce((s, v) => s + v, 0),
      subcategorias: [...subs.entries()]
        .map(([subcategoriaId, importe]) => ({ subcategoriaId, importe }))
        .filter((x) => x.importe > 0)
        .sort((a, b) => (a.subcategoriaId ? 0 : 1) - (b.subcategoriaId ? 0 : 1) || b.importe - a.importe),
    }))
    .filter((p) => p.importe > 0)
    .sort((a, b) => b.importe - a.importe);
}

/** Ordena por fecha descendente; a igual fecha, por hora de creación y, si coincide, por identificador. */
export function ordenarMovimientos(movimientos: Movimiento[]): Movimiento[] {
  return [...movimientos].sort((a, b) =>
    a.fecha !== b.fecha
      ? b.fecha.localeCompare(a.fecha)
      : a.creadoEn !== b.creadoEn
        ? b.creadoEn.localeCompare(a.creadoEn)
        : a.id.localeCompare(b.id),
  );
}
