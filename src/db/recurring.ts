import { db, type NetoDB } from './db';
import { config } from '../config/neto.config';
import type { PagoFijo, Suscripcion } from './types';
import { newId } from '../lib/id';
import { isISODate, todayISO } from '../lib/dates';
import { siguienteRenovacion } from '../lib/subscriptions';
import { crearMovimiento } from './repo';
import { proponerSubcategoria, subcategoriaDe } from '../lib/subcategorias';
export function validarPagoFijo(p: Omit<PagoFijo, 'id'>) {
  if (typeof p.nombre !== 'string' || !p.nombre.trim() || p.nombre.length > 80)
    return 'Escribe un nombre de hasta 80 caracteres.';
  if (!['gasto', 'ingreso'].includes(p.tipo) || !Number.isSafeInteger(p.importe) || p.importe <= 0)
    return 'Revisa el tipo y el importe de la cuota.';
  if (
    !config.suscripciones.periodos.some((x) => x.id === p.periodo) ||
    !isISODate(p.proximaFecha) ||
    !Number.isInteger(p.diaCobro) ||
    p.diaCobro < 1 ||
    p.diaCobro > 31
  )
    return 'Revisa la periodicidad y la fecha de referencia.';
  if (
    typeof p.cuentaId !== 'string' ||
    !p.cuentaId ||
    typeof p.categoriaId !== 'string' ||
    !p.categoriaId ||
    typeof p.activo !== 'boolean' ||
    typeof p.nota !== 'string'
  )
    return 'Elige cuenta y categoría.';
  if (p.subcategoriaId != null && (typeof p.subcategoriaId !== 'string' || !p.subcategoriaId))
    return 'La subcategoría no es válida.';
  return null;
}
export async function guardarPagoFijo(datos: Omit<PagoFijo, 'id'>, id?: string, d: NetoDB = db) {
  const error = validarPagoFijo(datos);
  if (error) throw new Error(error);
  await d.transaction('rw', d.pagosFijos, d.cuentas, d.categorias, async () => {
    const cuenta = await d.cuentas.get(datos.cuentaId);
    const cat = await d.categorias.get(datos.categoriaId);
    if (!cuenta || cuenta.eliminada || cuenta.archivada || cuenta.ambito !== 'personal' || cat?.tipo !== datos.tipo)
      throw new Error('Elige una cuenta personal disponible y una categoría del tipo correcto.');
    if (datos.subcategoriaId && !subcategoriaDe(cat, datos.subcategoriaId))
      throw new Error('Esa subcategoría no es de la categoría elegida.');
    if (id && !(await d.pagosFijos.get(id))) throw new Error('El recurrente ya no existe.');
    await d.pagosFijos.put({
      ...(id ? await d.pagosFijos.get(id) : {}),
      ...datos,
      subcategoriaId: datos.subcategoriaId || undefined,
      nombre: datos.nombre.trim(),
      id: id ?? newId(),
    });
  });
}
export async function registrarPago(
  datos: {
    origen: 'fijo' | 'suscripcion';
    recurrenteId: string;
    periodoFecha: string;
    fecha: string;
    importe: number;
    cuentaId: string;
    categoriaId: string;
    /** `undefined`: la de la ficha (o, en una suscripción, la que encaje con su nombre); `null`: ninguna. */
    subcategoriaId?: string | null;
  },
  d: NetoDB = db,
) {
  if (!isISODate(datos.fecha) || datos.fecha > todayISO() || !Number.isSafeInteger(datos.importe) || datos.importe <= 0)
    throw new Error('Registra el importe y la fecha de un pago o ingreso ya realizado, hasta hoy.');
  return d.transaction(
    'rw',
    [d.pagosRegistrados, d.pagosFijos, d.suscripciones, d.movimientos, d.cuentas, d.categorias],
    async () => {
      const existente = await d.pagosRegistrados
        .where('[origen+recurrenteId+periodoFecha]')
        .equals([datos.origen, datos.recurrenteId, datos.periodoFecha])
        .first();
      if (existente && (await d.movimientos.get(existente.movimientoId))) return existente.movimientoId;
      if (existente) await d.pagosRegistrados.delete(existente.id);
      const fijo = datos.origen === 'fijo' ? await d.pagosFijos.get(datos.recurrenteId) : undefined;
      const sub = datos.origen === 'suscripcion' ? await d.suscripciones.get(datos.recurrenteId) : undefined;
      const item = fijo ?? sub;
      if (!item || item.proximaFecha !== datos.periodoFecha)
        throw new Error('La ficha cambió o este periodo ya se registró. Actualiza la pantalla.');
      if ((fijo && !fijo.activo) || (sub && sub.estado !== 'activa')) throw new Error('El recurrente no está activo.');
      const tipo = fijo?.tipo ?? 'gasto';
      const cuenta = await d.cuentas.get(datos.cuentaId);
      const cat = await d.categorias.get(datos.categoriaId);
      if (
        !cuenta ||
        cuenta.eliminada ||
        cuenta.archivada ||
        cuenta.ambito !== (sub?.ambito ?? 'personal') ||
        cat?.tipo !== tipo
      )
        throw new Error('Revisa la cuenta y la categoría.');
      const pedida =
        datos.subcategoriaId === undefined
          ? fijo
            ? fijo.categoriaId === datos.categoriaId
              ? fijo.subcategoriaId
              : undefined
            : proponerSubcategoria(cat, item.nombre)
          : datos.subcategoriaId;
      // Si la categoría cambió y la subcategoría ya no es suya, el pago se apunta sin ella.
      const subcategoriaId = pedida && subcategoriaDe(cat, pedida) ? pedida : undefined;
      const movimientoId = await crearMovimiento(
        {
          tipo,
          fecha: datos.fecha,
          importe: datos.importe,
          cuentaId: datos.cuentaId,
          categoriaId: datos.categoriaId,
          subcategoriaId,
          nota: item.nombre,
          origen: 'recurrente',
        },
        d,
      );
      await d.pagosRegistrados.add({
        id: newId(),
        origen: datos.origen,
        recurrenteId: datos.recurrenteId,
        periodoFecha: datos.periodoFecha,
        fecha: datos.fecha,
        importe: datos.importe,
        movimientoId,
      });
      let proximaFecha = siguienteRenovacion(item);
      // Deshacer un pago antiguo no debe volver a pedir los periodos posteriores ya confirmados.
      while (true) {
        const pago = await d.pagosRegistrados
          .where('[origen+recurrenteId+periodoFecha]')
          .equals([datos.origen, item.id, proximaFecha])
          .first();
        if (!item.periodosOmitidos?.includes(proximaFecha) && (!pago || !(await d.movimientos.get(pago.movimientoId))))
          break;
        proximaFecha = siguienteRenovacion({ ...item, proximaFecha });
      }
      if (fijo)
        await d.pagosFijos.update(fijo.id, {
          proximaFecha,
          cuentaId: datos.cuentaId,
          categoriaId: datos.categoriaId,
          // Lo que se elige al confirmar queda para los siguientes periodos.
          subcategoriaId,
        });
      else await d.suscripciones.update(sub!.id, { proximaFecha });
      return movimientoId;
    },
  );
}

export async function omitirPeriodo(origen: 'fijo' | 'suscripcion', id: string, periodo: string, d: NetoDB = db) {
  return d.transaction('rw', d.pagosFijos, d.suscripciones, d.pagosRegistrados, d.movimientos, async () => {
    const tabla = origen === 'fijo' ? d.pagosFijos : d.suscripciones;
    const item = await tabla.get(id);
    if (item?.periodosOmitidos?.includes(periodo)) return;
    if (!item || item.proximaFecha !== periodo) throw new Error('La ficha cambió. Actualiza la pantalla.');
    if (('activo' in item && !item.activo) || ('estado' in item && item.estado !== 'activa'))
      throw new Error('El recurrente no está activo.');
    const periodosOmitidos = [...(item.periodosOmitidos ?? []), periodo];
    let proximaFecha = siguienteRenovacion(item);
    while (true) {
      const pago = await d.pagosRegistrados
        .where('[origen+recurrenteId+periodoFecha]')
        .equals([origen, id, proximaFecha])
        .first();
      if (!periodosOmitidos.includes(proximaFecha) && (!pago || !(await d.movimientos.get(pago.movimientoId)))) break;
      proximaFecha = siguienteRenovacion({ ...item, proximaFecha });
    }
    await tabla.update(id, { proximaFecha, periodosOmitidos });
  });
}

export async function deshacerPago(id: string, d: NetoDB = db) {
  return d.transaction('rw', d.pagosRegistrados, d.movimientos, d.pagosFijos, d.suscripciones, async () => {
    const pago = await d.pagosRegistrados.get(id);
    if (!pago) return;
    if (await d.movimientos.filter((m) => m.devolucionDe === pago.movimientoId).count())
      throw new Error('Anula primero la devolución de este pago.');
    await d.movimientos.delete(pago.movimientoId);
    await d.pagosRegistrados.delete(id);
    const tabla = pago.origen === 'fijo' ? d.pagosFijos : d.suscripciones;
    const item = await tabla.get(pago.recurrenteId);
    if (item && item.proximaFecha > pago.periodoFecha) await tabla.update(item.id, { proximaFecha: pago.periodoFecha });
  });
}

/** Como mucho, cuántos periodos atrasados de una ficha se apuntan de una vez (3 años de cuotas mensuales). */
const MAX_PERIODOS_ATRASADOS = 36;

/**
 * Apunta solos los periodos ya vencidos (hasta hoy) de las fichas con «Apuntar automáticamente».
 * Usa el mismo registro que el botón «Pagado», así que nunca duplica un periodo. Si falta la
 * cuenta o la categoría, la ficha se queda pendiente para confirmarla a mano.
 * Devuelve cuántos movimientos ha creado.
 */
export async function registrarAutomaticos(hoy: string = todayISO(), d: NetoDB = db): Promise<number> {
  let creados = 0;
  const cuentas = await d.cuentas.toArray();
  const categorias = await d.categorias.toArray();
  const deUso = (ambito: 'personal' | 'negocio') =>
    cuentas.find((c) => c.ambito === ambito && !c.eliminada && !c.archivada && !c.cuentaPadreId && c.tipo !== 'ahorro');
  const categoriaSuscripciones =
    categorias.find((c) => c.tipo === 'gasto' && c.nombre.trim().toLowerCase() === 'suscripciones') ??
    categorias.find((c) => c.tipo === 'gasto');

  for (const inicial of await d.pagosFijos.toArray()) {
    if (!inicial.automatico) continue;
    let f: PagoFijo | undefined = inicial;
    for (let i = 0; f && f.activo && f.proximaFecha <= hoy && i < MAX_PERIODOS_ATRASADOS; i++) {
      try {
        await registrarPago(
          {
            origen: 'fijo',
            recurrenteId: f.id,
            periodoFecha: f.proximaFecha,
            fecha: f.proximaFecha,
            importe: f.importe,
            cuentaId: f.cuentaId,
            categoriaId: f.categoriaId,
          },
          d,
        );
        creados++;
      } catch {
        break;
      }
      f = await d.pagosFijos.get(f.id);
    }
  }

  for (const inicial of await d.suscripciones.toArray()) {
    if (!inicial.automatico) continue;
    const cuentaId = inicial.cuentaId ?? deUso(inicial.ambito)?.id;
    if (!cuentaId || !categoriaSuscripciones) continue;
    let s: Suscripcion | undefined = inicial;
    for (let i = 0; s && s.estado === 'activa' && s.proximaFecha <= hoy && i < MAX_PERIODOS_ATRASADOS; i++) {
      try {
        await registrarPago(
          {
            origen: 'suscripcion',
            recurrenteId: s.id,
            periodoFecha: s.proximaFecha,
            fecha: s.proximaFecha,
            importe: s.importe,
            cuentaId,
            categoriaId: categoriaSuscripciones.id,
          },
          d,
        );
        creados++;
      } catch {
        break;
      }
      s = await d.suscripciones.get(s.id);
    }
  }
  return creados;
}
