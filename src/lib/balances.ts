import { aPrincipal, monedaDeCuenta } from './cambio';
import { todayISO } from './dates';
import type { Ambito, Cuenta, Movimiento } from '../db/types';

/** Lo que mueve un movimiento en la cuenta de la que sale (o a la que entra un ingreso), en su moneda. */
export const enOrigen = (m: Movimiento) => m.importeCuenta ?? m.importe;
/** Lo que llega a la cuenta de destino de una transferencia, en su moneda. */
export const enDestino = (m: Movimiento) => m.importeDestino ?? m.importe;

/** Efecto de un movimiento sobre el saldo de una cuenta concreta, en la moneda de esa cuenta. */
export function efectoEnCuenta(m: Movimiento, cuentaId: string): number {
  switch (m.tipo) {
    case 'ingreso':
      return m.cuentaId === cuentaId ? enOrigen(m) : 0;
    case 'gasto':
      return m.cuentaId === cuentaId ? -enOrigen(m) : 0;
    case 'transferencia': {
      let e = 0;
      if (m.cuentaId === cuentaId) e -= enOrigen(m);
      if (m.cuentaDestinoId === cuentaId) e += enDestino(m);
      return e;
    }
  }
}

/**
 * El saldo de una cuenta en la moneda principal, al cambio de hoy. Las cuentas en la moneda
 * principal no cambian; sin cambio conocido para su moneda, la cuenta no suma (null).
 */
export function saldoEnPrincipal(saldo: number, cuenta: Cuenta): number | null {
  return aPrincipal(saldo, monedaDeCuenta(cuenta));
}

/** Saldo de cada cuenta, en su moneda: saldo inicial + efecto de todos sus movimientos. */
export function saldosDirectos(cuentas: Cuenta[], movimientos: Movimiento[]): Map<string, number> {
  const saldos = new Map<string, number>();
  for (const c of cuentas) saldos.set(c.id, c.saldoInicial);
  const sumar = (id: string | undefined, v: number) => {
    if (id !== undefined && saldos.has(id)) saldos.set(id, saldos.get(id)! + v);
  };
  for (const m of movimientos.filter((m) => m.fecha <= todayISO())) {
    if (m.tipo === 'ingreso') sumar(m.cuentaId, enOrigen(m));
    else if (m.tipo === 'gasto') sumar(m.cuentaId, -enOrigen(m));
    else {
      sumar(m.cuentaId, -enOrigen(m));
      sumar(m.cuentaDestinoId, enDestino(m));
    }
  }
  return saldos;
}

/** Los saldos agrupados son de las cuentas visibles; cada bolsillo conserva su propio saldo. */
export function saldosPorCuenta(cuentas: Cuenta[], movimientos: Movimiento[]) {
  const directos = saldosDirectos(cuentas, movimientos);
  const saldos = new Map(directos);
  for (const c of cuentas)
    if (c.cuentaPadreId && !c.eliminada && !c.archivada) {
      const padre = cuentas.find((p) => p.id === c.cuentaPadreId && !p.eliminada && !p.archivada);
      if (padre) saldos.set(padre.id, (saldos.get(padre.id) ?? 0) + (directos.get(c.id) ?? 0));
    }
  return saldos;
}

/** El ahorro que no está en bolsillos de metas puede financiar una nueva reserva; las demás metas quedan protegidas. */
export function saldoParaReservar(id: string, cuentas: Cuenta[], movimientos: Movimiento[]) {
  const directos = saldosDirectos(cuentas, movimientos);
  let saldo = directos.get(id) ?? 0;
  if (cuentas.find((c) => c.id === id)?.ahorroGeneral)
    for (const c of cuentas) {
      if (c.cuentaPadreId === id && !c.bolsilloMetaId && !c.eliminada && !c.archivada) saldo += directos.get(c.id) ?? 0;
    }
  return saldo;
}

/**
 * Patrimonio: suma de los saldos de todas las cuentas vigentes, en la moneda principal (las cuentas
 * en otra moneda, al cambio de hoy). Si se indica un ámbito, solo cuenta las cuentas de ese ámbito.
 */
export function patrimonio(cuentas: Cuenta[], movimientos: Movimiento[], ambito?: Ambito): number {
  const saldos = saldosPorCuenta(cuentas, movimientos);
  let total = 0;
  for (const c of cuentas) {
    if (c.eliminada || c.archivada || c.cuentaPadreId) continue;
    if (ambito && c.ambito !== ambito) continue;
    total += saldoEnPrincipal(saldos.get(c.id) ?? 0, c) ?? 0;
  }
  return total;
}

/** Disponible real: saldos de uso, excluyendo cuentas de ahorro y cuentas eliminadas. */
export function dineroDisponible(cuentas: Cuenta[], movimientos: Movimiento[]) {
  const saldos = saldosPorCuenta(cuentas, movimientos);
  let total = 0,
    ahorro = 0;
  for (const c of cuentas) {
    if (c.ambito !== 'personal' || c.eliminada || c.archivada || c.cuentaPadreId) continue;
    const saldo = saldoEnPrincipal(saldos.get(c.id) ?? 0, c) ?? 0;
    total += saldo;
    if (c.tipo === 'ahorro') ahorro += saldo;
  }
  return { total, ahorro, disponible: total - ahorro };
}

/** Cuenta que ve la persona: el bolsillo interno de una meta se muestra como su cuenta de ahorro. */
export function cuentaVisible(id: string | undefined, cuentas: Map<string, Cuenta>): string | undefined {
  if (!id) return undefined;
  return cuentas.get(id)?.cuentaPadreId ?? id;
}

/**
 * Reparto interno del ahorro: un traspaso entre el ahorro general y sus metas, o entre metas.
 * No cambia el saldo de ninguna cuenta visible, así que no se muestra en las listas de
 * movimientos salvo que se pida (sí aparece en el detalle de cada meta).
 */
export function esRepartoInterno(m: Movimiento, cuentas: Map<string, Cuenta>): boolean {
  if (m.tipo !== 'transferencia' || !m.cuentaDestinoId) return false;
  return cuentaVisible(m.cuentaId, cuentas) === cuentaVisible(m.cuentaDestinoId, cuentas);
}

/**
 * La cuenta que se ve en grande en Inicio: la que la persona eligió o, si no eligió ninguna (o ya no
 * existe), la primera cuenta del banco; sin banco, la primera que no sea de ahorro.
 */
export function cuentaPrincipal(cuentas: Cuenta[], elegida?: string | null): Cuenta | undefined {
  const vigentes = cuentas
    .filter((c) => c.ambito === 'personal' && !c.eliminada && !c.archivada && !c.cuentaPadreId)
    .sort((a, b) => a.orden - b.orden);
  return (
    vigentes.find((c) => c.id === elegida) ??
    vigentes.find((c) => c.tipo === 'banco') ??
    vigentes.find((c) => c.tipo !== 'ahorro') ??
    vigentes[0]
  );
}
