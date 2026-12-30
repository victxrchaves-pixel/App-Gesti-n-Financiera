import { db, type NetoDB } from './db';
import type { Presupuesto } from './types';
import { clavePresupuesto, mesValido, validarPresupuesto } from '../lib/budgets';
import { subcategoriaDe } from '../lib/subcategorias';
import { newId } from '../lib/id';

/** Prepara cada mes una sola vez. Un plan vacío es intencionado y nunca recupera límites borrados. */
export async function asegurarPlanMes(mes: string, d: NetoDB = db) {
  if (!mesValido(mes)) throw new Error('Elige un mes válido.');
  return d.transaction('rw', d.planesMes, d.presupuestos, d.categorias, async () => {
    const existente = await d.planesMes.get(mes);
    if (existente) return existente;
    const presupuestos = await d.presupuestos.toArray(),
      planes = await d.planesMes.toArray();
    const anterior = [...new Set([...presupuestos.map((p) => p.mes), ...planes.map((p) => p.id)])]
      .filter((m) => m < mes)
      .sort()
      .at(-1);
    if (anterior) await copiarPresupuestos(anterior, mes, d);
    const plan = { id: mes, repetidoDe: anterior, revisado: !anterior };
    await d.planesMes.add(plan);
    return plan;
  });
}

export async function guardarPresupuesto(datos: Omit<Presupuesto, 'id'>, id?: string, d: NetoDB = db) {
  const error = validarPresupuesto(datos);
  if (error) throw new Error(error);
  return d.transaction('rw', d.presupuestos, d.categorias, async () => {
    const cat = await d.categorias.get(datos.categoriaId);
    if (cat?.tipo !== 'gasto') throw new Error('La categoría de gasto ya no existe.');
    if (datos.subcategoriaId && !subcategoriaDe(cat, datos.subcategoriaId))
      throw new Error('Esa subcategoría ya no existe en la categoría.');
    if (id && !(await d.presupuestos.get(id))) throw new Error('El presupuesto ya no existe.');
    const delMes = await d.presupuestos.where('mes').equals(datos.mes).toArray();
    const duplicado = delMes.find((p) => clavePresupuesto(p) === clavePresupuesto(datos));
    if (duplicado && duplicado.id !== id)
      throw new Error(
        datos.subcategoriaId
          ? 'Esta subcategoría ya tiene un presupuesto para ese mes. Edítalo desde su tarjeta.'
          : 'Esta categoría ya tiene un presupuesto para ese mes. Edítalo desde su tarjeta.',
      );
    const otros = delMes.filter((p) => p.id !== id);
    if (!Number.isSafeInteger(otros.reduce((s, p) => s + p.limite, datos.limite)))
      throw new Error('El total supera el importe permitido.');
    const clave = id ?? newId();
    await d.presupuestos.put({ ...datos, subcategoriaId: datos.subcategoriaId || undefined, id: clave });
    return clave;
  });
}
export async function borrarPresupuesto(id: string, d: NetoDB = db) {
  await d.presupuestos.delete(id);
}
/** Copia solo límites ausentes; nunca movimientos ni presupuestos existentes. */
export async function copiarPresupuestos(origen: string, destino: string, d: NetoDB = db) {
  if (!mesValido(origen) || !mesValido(destino) || origen === destino)
    throw new Error('Elige dos meses distintos y válidos.');
  return d.transaction('rw', d.presupuestos, d.categorias, async () => {
    const existentes = await d.presupuestos.where('mes').equals(destino).toArray();
    const usados = new Set(existentes.map(clavePresupuesto));
    const categorias = new Map((await d.categorias.where('tipo').equals('gasto').toArray()).map((c) => [c.id, c]));
    const nuevos = (await d.presupuestos.where('mes').equals(origen).toArray())
      .filter(
        (p) =>
          !usados.has(clavePresupuesto(p)) &&
          categorias.has(p.categoriaId) &&
          (!p.subcategoriaId || subcategoriaDe(categorias.get(p.categoriaId), p.subcategoriaId)),
      )
      .map((p) => ({ ...p, id: newId(), mes: destino }));
    if (!Number.isSafeInteger([...existentes, ...nuevos].reduce((s, p) => s + p.limite, 0)))
      throw new Error('El total supera el importe permitido.');
    await d.presupuestos.bulkAdd(nuevos);
    return nuevos.length;
  });
}

/**
 * Crea el presupuesto de un mes a partir del reparto por porcentajes. Sustituye los límites
 * que hubiera ese mes (conserva el color propio de cada uno) y no toca ningún movimiento.
 */
export async function aplicarPlanPorcentajes(
  mes: string,
  limites: { categoriaId: string; limite: number }[],
  d: NetoDB = db,
) {
  if (!mesValido(mes)) throw new Error('Elige un mes válido.');
  if (!limites.length) throw new Error('Pon un porcentaje al menos a una categoría.');
  for (const l of limites)
    if (!Number.isSafeInteger(l.limite) || l.limite <= 0) throw new Error('Hay un límite no válido.');
  await asegurarPlanMes(mes, d);
  return d.transaction('rw', d.presupuestos, d.categorias, d.planesMes, async () => {
    const deGasto = new Set((await d.categorias.where('tipo').equals('gasto').toArray()).map((c) => c.id));
    if (limites.some((l) => !deGasto.has(l.categoriaId))) throw new Error('Alguna categoría de gasto ya no existe.');
    // Los límites de subcategoría se conservan: el reparto por porcentajes es por categorías.
    const existentes = (await d.presupuestos.where('mes').equals(mes).toArray()).filter((p) => !p.subcategoriaId);
    const anterior = new Map(existentes.map((p) => [p.categoriaId, p]));
    const nuevas = new Set(limites.map((l) => l.categoriaId));
    await d.presupuestos.bulkDelete(existentes.filter((p) => !nuevas.has(p.categoriaId)).map((p) => p.id));
    for (const l of limites) {
      const previo = anterior.get(l.categoriaId);
      await d.presupuestos.put({
        id: previo?.id ?? newId(),
        mes,
        categoriaId: l.categoriaId,
        limite: l.limite,
        color: previo?.color ?? null,
      });
    }
    await d.planesMes.update(mes, { revisado: true });
    return limites.length;
  });
}
