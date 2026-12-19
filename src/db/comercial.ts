import { db } from './db';
import { obtenerAjustes, guardarAjustes } from './repo';
import { crearFactura, actualizarCliente, borrarCliente } from './facturas';
import type { Cliente, Factura, Oferta } from './types';
import { newId } from '../lib/id';
import { addMonths, addDays, todayISO } from '../lib/dates';
import { diasHasta } from '../lib/plazos';
import { siguienteNumero, validarFactura, vencimientoSugerido, type DatosFactura } from '../lib/facturas';
export const clave = (s: string) => s.trim().toLocaleLowerCase('es-ES');
export function numerar(numeros: string[], fecha: string, serie = '') {
  if (!serie) return siguienteNumero(numeros, Number(fecha.slice(0, 4)));
  const prefijo = serie + '-' + fecha.slice(0, 4) + '-';
  const n = numeros.reduce(
    (max, s) =>
      s.startsWith(prefijo) && /^\d+$/.test(s.slice(prefijo.length))
        ? Math.max(max, Number(s.slice(prefijo.length)))
        : max,
    0,
  );
  return prefijo + String(n + 1).padStart(3, '0');
}
/** Números de las facturas normales: las rectificativas («R-…») llevan su propia serie. */
async function numerosFacturas() {
  return (await db.facturas.toArray()).filter((f) => !f.rectifica).map((f) => f.numero);
}
/**
 * Fecha de la siguiente factura mensual. `dia` es el día original de emisión: en los meses más cortos
 * se usa el último día, pero el mes siguiente vuelve al día original (31 ene → 28 feb → 31 mar).
 */
export function siguiente(fecha: string, dia = Number(fecha.slice(8))) {
  const mes = addMonths(fecha.slice(0, 7), 1);
  const ultimo = Number(addDays(addMonths(mes, 1) + '-01', -1).slice(8));
  return mes + '-' + String(Math.min(dia, ultimo)).padStart(2, '0');
}
export async function contacto(c: Cliente, proveedor: boolean, origen = '') {
  await db.transaction('rw', [db.ajustes, db.clientes, db.facturas, db.gastosNegocio], async () => {
    const a = await obtenerAjustes(),
      lista = proveedor ? (a.proveedores ?? []) : await db.clientes.toArray();
    const nombre = c.nombre.trim();
    if (!nombre || lista.some((x) => x.id !== c.id && clave(x.nombre) === clave(nombre)))
      throw Error('Indica un nombre único.');
    const registro = { ...c, id: c.id || newId(), nombre, nif: c.nif.trim().toUpperCase() };
    if (proveedor) {
      const anterior = lista.find((x) => x.id === c.id)?.nombre ?? origen;
      if (anterior && anterior !== nombre)
        await db.gastosNegocio.filter((g) => clave(g.proveedor) === clave(anterior)).modify({ proveedor: nombre });
      await guardarAjustes({ proveedores: [...lista.filter((x) => x.id !== c.id), registro] });
    } else {
      if (c.id) await actualizarCliente(c.id, registro);
      await db.clientes.put(registro);
    }
  });
}
export async function propuesta(datos: DatosFactura) {
  const fallo = validarFactura(datos);
  if (fallo) throw Error(fallo);
  await db.transaction('rw', db.ajustes, async () => {
    const ofertas = (await obtenerAjustes()).ofertas ?? [];
    if (ofertas.some((o) => clave(o.numero) === clave(datos.numero))) throw Error('Número de presupuesto repetido.');
    await guardarAjustes({ ofertas: [{ ...datos, id: newId(), estado: 'Pendiente' }, ...ofertas] });
  });
}
export async function resolver(id: string, estado: Oferta['estado']) {
  return db.transaction('rw', [db.ajustes, db.facturas, db.clientes], async () => {
    const a = await obtenerAjustes(),
      ofertas = a.ofertas ?? [],
      o = ofertas.find((x) => x.id === id);
    if (!o || o.estado === 'Facturado' || (estado === 'Facturado' && o.estado !== 'Aceptado'))
      throw Error('Revisa el estado del presupuesto.');
    if (estado === 'Facturado') {
      const fecha = todayISO();
      o.factura = numerar(await numerosFacturas(), fecha, a.emisor?.serie);
      // El vencimiento del presupuesto es su validez, no el plazo de pago: se usa el plazo habitual.
      await crearFactura({
        ...o,
        numero: o.factura,
        fecha,
        vencimiento: vencimientoSugerido(fecha),
      });
    }
    o.estado = estado;
    await guardarAjustes({ ofertas });
    return o.factura;
  });
}
export async function renovar(f: Factura) {
  return db.transaction('rw', [db.ajustes, db.facturas, db.clientes], async () => {
    const actual = await db.facturas.get(f.id);
    if (!actual?.mensual || actual.actualizadaEn !== f.actualizadaEn) throw Error('Revisa la factura de origen.');
    const dia = f.diaMensual ?? Number(f.fecha.slice(8));
    const fecha = siguiente(f.fecha, dia);
    if (fecha > todayISO()) throw Error('Aún no corresponde renovarla.');
    const numero = numerar(await numerosFacturas(), fecha, (await obtenerAjustes()).emisor?.serie);
    const c = f.clienteId ? await db.clientes.get(f.clienteId) : null;
    await crearFactura({
      ...f,
      clienteNombre: c?.nombre ?? f.clienteNombre,
      clienteNif: c?.nif ?? f.clienteNif,
      numero,
      fecha,
      diaMensual: dia,
      vencimiento: addDays(fecha, diasHasta(f.fecha, f.vencimiento)),
    });
    await db.facturas.update(f.id, { mensual: false });
    return numero;
  });
}

/**
 * Borra la ficha de un cliente (solo si no tiene facturas) o de un proveedor.
 * Los gastos del proveedor se conservan con su nombre; los costes asignados al cliente pasan a gasto general.
 */
export async function borrarContacto(c: Cliente, proveedor: boolean) {
  await db.transaction('rw', [db.ajustes, db.clientes, db.facturas, db.gastosNegocio], async () => {
    if (proveedor) {
      const lista = (await obtenerAjustes()).proveedores ?? [];
      await guardarAjustes({ proveedores: lista.filter((x) => x.id !== c.id) });
      return;
    }
    await borrarCliente(c.id);
    await db.gastosNegocio
      .filter((g) => g.clienteCoste === c.id)
      .modify((g) => {
        delete g.clienteCoste;
      });
  });
}
