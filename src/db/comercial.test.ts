import 'fake-indexeddb/auto';
import { beforeEach, afterEach, it, expect } from 'vitest';
import { db } from './db';
import { muestra } from './muestra';
import { contacto, numerar, renovar, resolver, siguiente } from './comercial';
import { obtenerAjustes } from './repo';
import { crearCopia, validarCopia } from '../lib/backup';
import { agenda } from '../lib/agenda';
import { todayISO } from '../lib/dates';
beforeEach(async () => {
  await db.open();
  await muestra();
});
afterEach(async () => {
  await db.delete();
});
it('exige aceptar el presupuesto y lo convierte una sola vez', async () => {
  const id = (await obtenerAjustes()).ofertas![0].id;
  const n = await db.facturas.count();
  await resolver(id, 'Rechazado');
  await expect(resolver(id, 'Facturado')).rejects.toThrow();
  await resolver(id, 'Aceptado');
  await resolver(id, 'Facturado');
  await expect(resolver(id, 'Facturado')).rejects.toThrow();
  expect(await db.facturas.count()).toBe(n + 1);
  expect(validarCopia(await crearCopia())).toMatchObject({ ok: true });
});
it('renueva una factura sin copiar el ingreso y mantiene una sola repetición', async () => {
  const f = (await db.facturas.toArray()).find((f) => f.mensual)!;
  const numero = await renovar(f);
  await expect(renovar(f)).rejects.toThrow();
  expect(await db.facturas.where('numero').equals(numero).first()).toMatchObject({
    mensual: true,
    cobradaEn: null,
    movimientoId: null,
  });
  expect(siguiente('2024-01-31')).toBe('2024-02-29');
  expect(numerar(['A-2026-099', 'B-2026-200'], '2026-02-01', 'A')).toBe('A-2026-100');
});
it('conserva los gastos al renombrar un proveedor y evita duplicarlos en la agenda', async () => {
  const p = (await obtenerAjustes()).proveedores![0];
  await contacto({ ...p, nombre: 'Tinta' }, true);
  const gs = await db.gastosNegocio.toArray();
  expect(gs[0].proveedor).toBe('Tinta');
  const hoy = todayISO();
  const lista = agenda(
    hoy.slice(0, 7),
    hoy,
    await db.facturas.toArray(),
    gs,
    await db.movimientos.toArray(),
    await db.cuentas.toArray(),
    await db.suscripciones.toArray(),
    [],
  );
  expect(lista.filter((x) => x.tipo === 'Gastos')).toHaveLength(1);
  expect(lista.filter((x) => x.tipo === 'Suscripciones')).toHaveLength(1);
  expect(agenda('2027-01', hoy, [], [], [], [], [], []).some((e) => e.tipo === 'Impuestos')).toBe(true);
});
import { crearFactura, cobrarFactura, abonar } from './facturas';
import { perfilNegocio, pendienteFactura } from '../lib/facturas';
import { modelo303 } from '../lib/impuestos';
import { borrarMovimiento, recuperar } from './repo';
it('distribuye el IVA de anticipos sin duplicar la liquidación', async () => {
  const id = await crearFactura({
    fecha: '2024-01-02',
    vencimiento: '2024-04-04',
    numero: 'Test',
    clienteNombre: 'Cliente',
    lineas: [{ base: 10000, tipoIVA: 21, concepto: 'Web' }],
    nota: '',
    retencion: 15,
  });
  const cuentaId = (await db.cuentas.filter((c) => c.ambito === 'negocio').first())!.id;
  await cobrarFactura(id, { cuentaId, fecha: '2024-02-02', importe: 2650 });
  expect(pendienteFactura((await db.facturas.get(id))!)).toBe(7950);
  await expect(cobrarFactura(id, { cuentaId, fecha: '2024-04-01', importe: 7951 })).rejects.toThrow();
  await cobrarFactura(id, { cuentaId, fecha: '2024-04-01' });
  const fs = [(await db.facturas.get(id))!],
    perfil = perfilNegocio({ regimenIVA: 'caja' });
  expect(modelo303(fs, [], { anio: 2024, t: 1 }, perfil).ivaDevengado).toBe(525);
  expect(modelo303(fs, [], { anio: 2024, t: 2 }, perfil).ivaDevengado).toBe(1575);
  await abonar(id, 'Cancelación', cuentaId);
  await expect(abonar(id, 'Otra vez', cuentaId)).rejects.toThrow();
  expect(validarCopia(await crearCopia())).toMatchObject({ ok: true });
});
it('recupera un movimiento independiente una sola vez', async () => {
  const m = (await db.movimientos.filter((m) => m.origen === 'ejemplo').first())!;
  await borrarMovimiento(m.id);
  await recuperar(m.id);
  expect((await db.movimientos.get(m.id))?.importe).toBe(m.importe);
  await expect(recuperar(m.id)).rejects.toThrow();
});
