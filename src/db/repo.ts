import { validarReparto } from '../lib/movements';
import { subcategoriaDe, subcategoriasDe, subcategoriasDeSerie, validarSubcategorias } from '../lib/subcategorias';
import { perfilNegocio, validarPerfilNegocio } from '../lib/facturas';
import { isISODate, todayISO } from '../lib/dates';
import { CAMPOS_COLOR, esColor } from '../lib/colors';
import { esEstiloFondo, sonTonosFondo } from '../lib/fondo';
import { esOrdenWidgets } from '../lib/personalizar';
import { config } from '../config/neto.config';
import { newId } from '../lib/id';
import { aPrincipal, convertir, enOtraMoneda, monedaDeCuenta } from '../lib/cambio';
import { codigoMoneda } from '../lib/money';
import { db, type NetoDB } from './db';
import type {
  Ajustes,
  Categoria,
  Cuenta,
  Movimiento,
  PerfilNegocio,
  PerfilUso,
  Subcategoria,
  TipoCategoria,
} from './types';

/** Operaciones de escritura. Las pantallas leen con useLiveQuery y escriben con estas funciones. */

const ahora = () => new Date().toISOString();

export const AJUSTES_POR_DEFECTO: Ajustes = { id: 'ajustes', nombre: '', autonomo: false, inicioCompletado: false };

export async function obtenerAjustes(d: NetoDB = db): Promise<Ajustes> {
  return (await d.ajustes.get('ajustes')) ?? AJUSTES_POR_DEFECTO;
}

export async function guardarAjustes(cambios: Partial<Omit<Ajustes, 'id'>>, d: NetoDB = db): Promise<void> {
  for (const campo of CAMPOS_COLOR)
    if (cambios[campo] != null && !esColor(cambios[campo]))
      throw new Error('Color no válido. Usa un código hexadecimal como #336699.');
  if (cambios.fondoEstilo != null && !esEstiloFondo(cambios.fondoEstilo)) throw new Error('Estilo de fondo no válido.');
  if (cambios.fondoColores != null && !sonTonosFondo(cambios.fondoColores))
    throw new Error('Los colores del fondo no son válidos.');
  if (cambios.ordenResumen != null && !esOrdenWidgets(cambios.ordenResumen))
    throw new Error('El orden del resumen no es válido.');
  if (cambios.cuentaPrincipalId != null && typeof cambios.cuentaPrincipalId !== 'string')
    throw new Error('La cuenta principal no es válida.');
  if (cambios.negocio) {
    const error = validarPerfilNegocio(cambios.negocio);
    if (error) throw new Error(error);
  }
  await d.transaction('rw', d.ajustes, async () => {
    const actual = await obtenerAjustes(d);
    await d.ajustes.put({ ...actual, ...cambios, id: 'ajustes' });
  });
}

/**
 * Cambia solo los campos indicados del perfil fiscal. Lee y escribe en la misma transacción para que
 * dos cambios seguidos (un interruptor y una fecha) no se pisen.
 */
export async function guardarPerfilNegocio(cambios: Partial<PerfilNegocio>, d: NetoDB = db): Promise<void> {
  await d.transaction('rw', d.ajustes, async () => {
    const actual = await obtenerAjustes(d);
    const negocio = { ...perfilNegocio(actual.negocio), ...cambios };
    const error = validarPerfilNegocio(negocio);
    if (error) throw new Error(error);
    await d.ajustes.put({ ...actual, negocio, id: 'ajustes' });
  });
}

export function categoriasIniciales(): Categoria[] {
  const lista: Categoria[] = [];
  (['gasto', 'ingreso'] as const).forEach((tipo) => {
    config.categoriasIniciales[tipo].forEach((c, i) =>
      lista.push({ id: newId(), nombre: c.nombre, color: c.color, tipo, orden: i }),
    );
  });
  return lista;
}

/** Crea las categorías iniciales si todavía no hay ninguna. */
export async function asegurarCategorias(d: NetoDB = db): Promise<void> {
  if ((await d.categorias.count()) === 0) await d.categorias.bulkAdd(categoriasIniciales());
}

export async function completarInicio(
  datos: { nombre: string; autonomo: boolean; perfil?: PerfilUso },
  d: NetoDB = db,
): Promise<void> {
  await d.transaction('rw', d.ajustes, d.categorias, async () => {
    await asegurarCategorias(d);
    await guardarAjustes({ ...datos, inicioCompletado: true }, d);
  });
}

// ── Cuentas ────────────────────────────────────────────────────────────────

export type DatosCuenta = Pick<Cuenta, 'nombre' | 'tipo' | 'ambito' | 'saldoInicial'> & { moneda?: string };

/**
 * La moneda que se guarda en una cuenta: ninguna si es la principal. La cuenta general de ahorro
 * va siempre en la principal, porque guarda las metas.
 */
function monedaParaCuenta(moneda: string | undefined, ahorroGeneral: boolean): string | undefined {
  if (!moneda || moneda === codigoMoneda()) return undefined;
  if (!/^[A-Z]{3}$/.test(moneda)) throw new Error('La moneda no es válida.');
  if (ahorroGeneral) throw new Error('La cuenta general de ahorro va en tu moneda principal, porque guarda tus metas.');
  return moneda;
}

export async function crearCuenta(datos: DatosCuenta, d: NetoDB = db): Promise<string> {
  return d.transaction('rw', d.cuentas, async () => {
    if (
      datos.tipo === 'ahorro' &&
      datos.ambito === 'personal' &&
      (await d.cuentas.filter((c) => !!c.ahorroGeneral && !c.eliminada && !c.archivada).count())
    )
      throw new Error('Ya tienes una cuenta general de ahorro. Edítala desde Cuentas o crea una meta dentro de ella.');
    const id = newId();
    const orden = await d.cuentas.count();
    const moneda = monedaParaCuenta(datos.moneda, datos.tipo === 'ahorro' && datos.ambito === 'personal');
    await d.cuentas.add({
      ...datos,
      moneda,
      id,
      archivada: false,
      orden,
      creadaEn: ahora(),
      ...(datos.tipo === 'ahorro' && datos.ambito === 'personal' ? { ahorroGeneral: true } : {}),
    });
    return id;
  });
}

export async function actualizarCuenta(
  id: string,
  cambios: Partial<Omit<Cuenta, 'id'>>,
  d: NetoDB = db,
): Promise<void> {
  if (cambios.archivada) throw new Error('Las cuentas no se archivan. Puedes eliminarlas.');
  await d.transaction('rw', d.cuentas, d.movimientos, async () => {
    const actual = await d.cuentas.get(id);
    if (actual && 'moneda' in cambios) {
      const nueva = monedaParaCuenta(cambios.moneda, !!actual.ahorroGeneral);
      if ((nueva ?? '') !== (actual.moneda ?? '')) {
        // Los importes ya guardados son de la moneda anterior: cambiarla los falsearía.
        if (await d.movimientos.filter((m) => m.cuentaId === id || m.cuentaDestinoId === id).count())
          throw new Error(
            'Esta cuenta ya tiene movimientos: su moneda no se puede cambiar. Crea otra cuenta en la nueva moneda.',
          );
      }
      cambios = { ...cambios, moneda: nueva };
    }
    if (
      actual?.ahorroGeneral &&
      ((cambios.tipo && cambios.tipo !== 'ahorro') || (cambios.ambito && cambios.ambito !== 'personal'))
    )
      throw new Error('La cuenta general mantiene el ahorro personal y sus metas.');
    const siguiente = actual ? { ...actual, ...cambios } : undefined;
    if (
      siguiente?.tipo === 'ahorro' &&
      siguiente.ambito === 'personal' &&
      !siguiente.cuentaPadreId &&
      !siguiente.eliminada
    ) {
      if (await d.cuentas.filter((c) => c.id !== id && !!c.ahorroGeneral && !c.eliminada && !c.archivada).count())
        throw new Error(
          'Ya tienes una cuenta general de ahorro. Edítala desde Cuentas o crea una meta dentro de ella.',
        );
      cambios = { ...cambios, ahorroGeneral: true };
    }
    await d.cuentas.update(id, cambios);
  });
}

export async function movimientosDeCuenta(id: string, d: NetoDB = db): Promise<number> {
  const a = await d.movimientos.where('cuentaId').equals(id).count();
  const b = await d.movimientos.where('cuentaDestinoId').equals(id).count();
  return a + b;
}

/** Elimina la cuenta de todas las vistas; conserva referencias para el historial. */
export async function borrarCuenta(id: string, d: NetoDB = db): Promise<void> {
  await d.transaction('rw', d.cuentas, d.metas, async () => {
    const ids = new Set([id, ...(await d.cuentas.filter((c) => c.cuentaPadreId === id).toArray()).map((c) => c.id)]);
    await d.cuentas
      .where('id')
      .anyOf([...ids])
      .modify({ eliminada: true, archivada: false });
    await d.metas
      .filter((m) => ids.has(m.cuentaOrigenId ?? '') || ids.has(m.cuentaAhorroId ?? ''))
      .modify({ activa: false });
  });
}

// ── Movimientos ────────────────────────────────────────────────────────────

export type DatosMovimiento = Pick<
  Movimiento,
  | 'tipo'
  | 'fecha'
  | 'importe'
  | 'cuentaId'
  | 'cuentaDestinoId'
  | 'categoriaId'
  | 'subcategoriaId'
  | 'nota'
  | 'importeCuenta'
  | 'importeDestino'
> & {
  origen?: Movimiento['origen'];
  ticket?: string;
  reparto?: Movimiento['reparto'];
};

export function validarMovimiento(m: DatosMovimiento): string | null {
  if (!['ingreso', 'gasto', 'transferencia'].includes(m.tipo)) return 'El tipo de movimiento no es válido.';
  if (typeof m.fecha !== 'string' || !isISODate(m.fecha) || m.fecha > todayISO())
    return 'Registra únicamente movimientos ya realizados, con fecha hasta hoy.';
  if (!Number.isSafeInteger(m.importe) || m.importe <= 0) return 'El importe tiene que ser mayor que 0.';
  if (!m.cuentaId) return 'Elige una cuenta.';
  if (m.tipo === 'transferencia') {
    if (!m.cuentaDestinoId) return 'Elige la cuenta de destino.';
    if (m.cuentaDestinoId === m.cuentaId) return 'La cuenta de origen y la de destino deben ser distintas.';
  } else if (!m.categoriaId) {
    return 'Elige una categoría.';
  }
  return validarReparto(m);
}

function normalizar(m: DatosMovimiento): DatosMovimiento {
  // La subcategoría se escribe siempre (también vacía) para que al editar no quede la anterior.
  return m.tipo === 'transferencia'
    ? { ...m, categoriaId: undefined, subcategoriaId: undefined, reparto: undefined }
    : {
        ...m,
        cuentaDestinoId: undefined,
        reparto: m.reparto,
        subcategoriaId: m.reparto?.length ? undefined : m.subcategoriaId || undefined,
      };
}

/**
 * Las cuentas en otra moneda. Si sale de una, `importeCuenta` es lo escrito en su moneda y, si no
 * llega `importe`, se calcula en la principal al cambio del día del movimiento. Si una transferencia
 * llega a una, `importeDestino` es lo que llega y, si falta, se calcula igual. En las cuentas en la
 * moneda principal estos campos sobran y se quitan.
 */
export async function completarDivisas(datos: DatosMovimiento, d: NetoDB = db): Promise<DatosMovimiento> {
  const origen = await d.cuentas.get(datos.cuentaId);
  const destino =
    datos.tipo === 'transferencia' && datos.cuentaDestinoId ? await d.cuentas.get(datos.cuentaDestinoId) : undefined;
  const r: DatosMovimiento = { ...datos, importeCuenta: undefined, importeDestino: undefined };
  const sinCambio = (moneda: string) =>
    new Error(`Todavía no tenemos el cambio de ${moneda}. Conéctate a internet y vuelve a intentarlo.`);
  if (enOtraMoneda(origen)) {
    const moneda = monedaDeCuenta(origen);
    // Sin importeCuenta (un extracto importado, un recurrente), el importe es el de la cuenta.
    const enCuenta = datos.importeCuenta === undefined ? datos.importe : datos.importeCuenta;
    if (!Number.isSafeInteger(enCuenta) || enCuenta <= 0) throw new Error('El importe tiene que ser mayor que 0.');
    r.importeCuenta = enCuenta;
    if (datos.importeCuenta === undefined || !(datos.importe > 0)) {
      const enPrincipal = aPrincipal(enCuenta, moneda, datos.fecha);
      if (enPrincipal === null) throw sinCambio(moneda);
      r.importe = Math.max(1, enPrincipal);
    }
  }
  if (enOtraMoneda(destino)) {
    const moneda = monedaDeCuenta(destino);
    // Entre dos cuentas de la misma moneda llega lo mismo que sale.
    if (moneda === monedaDeCuenta(origen) && r.importeCuenta) r.importeDestino = r.importeCuenta;
    else if (Number.isSafeInteger(datos.importeDestino) && datos.importeDestino! > 0)
      r.importeDestino = datos.importeDestino;
    else {
      const llega = convertir(r.importe, codigoMoneda(), moneda, datos.fecha);
      if (llega === null) throw sinCambio(moneda);
      r.importeDestino = Math.max(1, llega);
    }
  }
  return r;
}

/** La subcategoría tiene que ser de la categoría del movimiento. */
async function comprobarSubcategoria(datos: DatosMovimiento, d: NetoDB) {
  if (!datos.subcategoriaId || datos.tipo === 'transferencia' || datos.reparto?.length) return;
  const cat = datos.categoriaId ? await d.categorias.get(datos.categoriaId) : undefined;
  if (!subcategoriaDe(cat, datos.subcategoriaId)) throw new Error('Esa subcategoría no es de la categoría elegida.');
}

export async function crearMovimiento(datos: DatosMovimiento, d: NetoDB = db): Promise<string> {
  datos = await completarDivisas(datos, d);
  const error = validarMovimiento(datos);
  if (error) throw new Error(error);
  if (datos.reparto)
    for (const parte of datos.reparto)
      if ((await d.categorias.get(parte.categoriaId))?.tipo !== datos.tipo)
        throw new Error('El reparto usa una categoría del tipo incorrecto.');
  await comprobarSubcategoria(datos, d);
  const id = newId();
  const t = ahora();
  await d.movimientos.add({
    ...normalizar(datos),
    origen: datos.origen ?? 'manual',
    id,
    nota: datos.nota.trim(),
    creadoEn: t,
    actualizadoEn: t,
  });
  return id;
}

export async function actualizarMovimiento(id: string, datos: DatosMovimiento, d: NetoDB = db): Promise<void> {
  datos = await completarDivisas(datos, d);
  const error = validarMovimiento(datos);
  if (error) throw new Error(error);
  await d.transaction('rw', d.movimientos, d.categorias, async () => {
    const actual = await d.movimientos.get(id);
    if (!actual) throw new Error('El movimiento ya no existe.');
    if (actual.facturaId) throw Error('Modifica el cobro desde Facturas.');
    if (actual.devolucionDe) throw new Error('Anula esta devolución y vuelve a registrarla con los datos correctos.');
    if (await d.movimientos.filter((m) => m.devolucionDe === id).count())
      throw new Error('Anula primero las devoluciones vinculadas antes de modificar el gasto original.');
    if (datos.reparto)
      for (const parte of datos.reparto)
        if ((await d.categorias.get(parte.categoriaId))?.tipo !== datos.tipo)
          throw new Error('El reparto usa una categoría del tipo incorrecto.');
    await comprobarSubcategoria(datos, d);
    await d.movimientos.put({ ...actual, ...normalizar(datos), nota: datos.nota.trim(), actualizadoEn: ahora() });
  });
}

/** Los movimientos sueltos se pueden recuperar; los vinculados (a una meta, factura, recurrente…) no. */
export function vaALaPapelera(m: Movimiento): boolean {
  return (
    !m.metaId && !m.facturaId && !m.gastoNegocioId && !m.devolucionDe && !m.operacionId && m.origen !== 'recurrente'
  );
}

export async function borrarMovimiento(id: string, d: NetoDB = db): Promise<void> {
  await d.transaction('rw', [d.movimientos, d.facturas, d.gastosNegocio, d.papelera], async () => {
    if (await d.movimientos.filter((m) => m.devolucionDe === id).count())
      throw new Error('Anula primero las devoluciones vinculadas antes de borrar el gasto original.');
    const m = await d.movimientos.get(id);
    if (m && vaALaPapelera(m)) await d.papelera.put({ id, m, borrado: ahora() });
    await d.movimientos.delete(id);
    // El cobro de una factura o el pago de un gasto del negocio dejan de estar apuntados en la cuenta,
    // pero la factura sigue cobrada y el gasto sigue registrado.
    if (m?.facturaId) {
      const f = await d.facturas.get(m.facturaId);
      if (f)
        await d.facturas.update(f.id, {
          movimientoId: f.movimientoId === id ? null : f.movimientoId,
          parciales: f.parciales?.map((c) => (c.movimientoId === id ? { ...c, movimientoId: null } : c)),
        });
    }
    if (m?.gastoNegocioId) await d.gastosNegocio.update(m.gastoNegocioId, { movimientoId: null, cuentaId: null });
  });
}

// ── Categorías ─────────────────────────────────────────────────────────────

export async function crearCategoria(
  nombre: string,
  tipo: TipoCategoria,
  color: string,
  d: NetoDB = db,
): Promise<string> {
  if (!esColor(color)) throw new Error('Color no válido.');
  const id = newId();
  const orden = await d.categorias.where('tipo').equals(tipo).count();
  await d.categorias.add({ id, nombre: nombre.trim(), tipo, color, orden });
  return id;
}

export async function actualizarCategoria(
  id: string,
  cambios: Partial<Pick<Categoria, 'nombre' | 'color' | 'icono'>>,
  d: NetoDB = db,
): Promise<void> {
  if (cambios.color !== undefined && !esColor(cambios.color)) throw new Error('Color no válido.');
  await d.transaction('rw', d.categorias, async () => {
    const cat = await d.categorias.get(id);
    // Las subcategorías de serie salen del nombre: al renombrar se guardan para no perderlas.
    const fijar =
      cat && cambios.nombre !== undefined && cambios.nombre !== cat.nombre && !cat.subcategorias
        ? subcategoriasDe(cat)
        : [];
    await d.categorias.update(id, fijar.length ? { ...cambios, subcategorias: fijar } : cambios);
  });
}

/**
 * Guarda la lista de subcategorías de una categoría (`null` vuelve a las de serie). Las que desaparecen
 * se quitan de sus movimientos, que se quedan en la categoría, y sus límites de presupuesto se borran.
 * Devuelve cuántos movimientos se quedaron sin subcategoría.
 */
export async function guardarSubcategorias(
  categoriaId: string,
  lista: Subcategoria[] | null,
  d: NetoDB = db,
): Promise<number> {
  const limpia = lista?.map((x) => ({ id: x.id, nombre: x.nombre.trim(), icono: x.icono || 'otros' })) ?? null;
  if (limpia) {
    const error = validarSubcategorias(limpia);
    if (error) throw new Error(error);
  }
  return d.transaction('rw', d.categorias, d.movimientos, d.presupuestos, d.pagosFijos, async () => {
    const cat = await d.categorias.get(categoriaId);
    if (!cat) throw new Error('La categoría ya no existe.');
    const quedan = new Set((limpia ?? subcategoriasDeSerie(cat.nombre)).map((x) => x.id));
    const antes = subcategoriasDe(cat).map((x) => x.id);
    const fuera = new Set(antes.filter((id) => !quedan.has(id)));
    // Dexie borra la propiedad cuando se le da undefined: vuelve a las de serie.
    await d.categorias.update(categoriaId, { subcategorias: limpia ?? undefined });
    let sueltos = 0;
    if (fuera.size) {
      sueltos = await d.movimientos
        .where('categoriaId')
        .equals(categoriaId)
        .filter((m) => !!m.subcategoriaId && fuera.has(m.subcategoriaId))
        .modify((m) => {
          delete m.subcategoriaId;
        });
      await d.presupuestos
        .where('categoriaId')
        .equals(categoriaId)
        .filter((p) => !!p.subcategoriaId && fuera.has(p.subcategoriaId))
        .delete();
      await d.pagosFijos
        .filter((p) => p.categoriaId === categoriaId && !!p.subcategoriaId && fuera.has(p.subcategoriaId))
        .modify((p) => {
          delete p.subcategoriaId;
        });
    }
    return sueltos;
  });
}

/**
 * Borra una categoría y pasa sus movimientos a otra (por defecto, "Otros" / "Otros ingresos").
 * No deja borrar la última categoría de un tipo.
 */
export async function borrarCategoria(id: string, destinoId?: string, d: NetoDB = db): Promise<void> {
  await d.transaction('rw', d.categorias, d.movimientos, d.presupuestos, d.pagosFijos, async () => {
    const cat = await d.categorias.get(id);
    if (!cat) return;
    const hermanas = (await d.categorias.where('tipo').equals(cat.tipo).toArray()).filter((c) => c.id !== id);
    if (hermanas.length === 0) throw new Error('Tiene que quedar al menos una categoría de este tipo.');
    const porDefecto =
      hermanas.find((c) => c.nombre === config.categoriaPorDefecto[cat.tipo]) ?? hermanas[hermanas.length - 1];
    const destino = destinoId ?? porDefecto.id;
    if (!hermanas.some((c) => c.id === destino)) throw new Error('Elige otra categoría del mismo tipo.');
    for (const p of await d.presupuestos.where('categoriaId').equals(id).toArray()) {
      // Las subcategorías son de la categoría que se borra: sus límites se van con ella.
      if (p.subcategoriaId) {
        await d.presupuestos.delete(p.id);
        continue;
      }
      const receptor = (await d.presupuestos.where('[mes+categoriaId]').equals([p.mes, destino]).toArray()).find(
        (r) => !r.subcategoriaId,
      );
      if (receptor) {
        const limite = receptor.limite + p.limite;
        if (!Number.isSafeInteger(limite)) throw new Error('El presupuesto combinado supera el importe permitido.');
        await d.presupuestos.update(receptor.id, { limite });
        await d.presupuestos.delete(p.id);
      } else await d.presupuestos.update(p.id, { categoriaId: destino });
    }
    await d.movimientos.toCollection().modify((m) => {
      if (m.categoriaId === id) {
        m.categoriaId = destino;
        delete m.subcategoriaId;
      }
      if (m.reparto) {
        const partes = new Map<string, number>();
        for (const p of m.reparto) {
          const clave = p.categoriaId === id ? destino : p.categoriaId;
          partes.set(clave, (partes.get(clave) ?? 0) + p.importe);
        }
        m.reparto =
          partes.size > 1 ? [...partes].map(([categoriaId, importe]) => ({ categoriaId, importe })) : undefined;
        if (partes.size === 1) m.categoriaId = [...partes.keys()][0];
      }
    });
    await d.pagosFijos
      .filter((p) => p.categoriaId === id)
      .modify((p) => {
        p.categoriaId = destino;
        delete p.subcategoriaId;
      });
    await d.categorias.delete(id);
  });
}

// ── Todo ───────────────────────────────────────────────────────────────────

export async function borrarTodo(d: NetoDB = db): Promise<void> {
  await d.transaction('rw', d.tables, async () => {
    await Promise.all(d.tables.map((t) => t.clear()));
  });
}

export async function recuperar(id: string, d: NetoDB = db) {
  await d.transaction('rw', [d.papelera, d.movimientos, d.cuentas, d.categorias], async () => {
    const fila = await d.papelera.get(id);
    if (!fila) throw Error('Registro no disponible.');
    const { m } = fila;
    for (const clave of [m.cuentaId, m.cuentaDestinoId])
      if (clave) {
        const c = await d.cuentas.get(clave);
        if (!c || c.eliminada || c.archivada) throw Error('Falta una cuenta original.');
      }
    for (const p of m.reparto ?? [m])
      if (p.categoriaId && !(await d.categorias.get(p.categoriaId))) throw Error('Falta una categoría original.');
    await d.movimientos.add({ ...m, actualizadoEn: ahora() });
    await d.papelera.delete(id);
  });
}
