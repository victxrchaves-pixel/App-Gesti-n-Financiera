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
