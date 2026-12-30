import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NetoDB } from '../db/db';
import { actualizarCuenta, completarInicio, crearCuenta, crearMovimiento } from '../db/repo';
import { dineroDisponible, patrimonio, saldosDirectos } from './balances';
import { cambiosDeCatalogo, convertir, establecerCambios, eurosPorUnidad, type Cambios } from './cambio';
import { establecerMoneda } from './money';
import type { Cotizacion } from './quotes';

// 1 $ = 0,90 € hoy; el 2 de noviembre valía 0,80 € (y no hay cambio el fin de semana del 1).
const CAMBIOS: Cambios = {
  fecha: '2026-11-04',
  actual: { USD: 0.9, GBP: 1.2 },
  historial: {
    USD: [
      ['2026-10-30', 0.85],
      ['2026-11-02', 0.8],
      ['2026-11-04', 0.9],
    ],
  },
};

describe('cambios de divisa', () => {
  it('salen de las divisas del catálogo de cotizaciones', () => {
    const catalogo = [
      {
        id: 'USD',
        tipo: 'divisa',
        precioEUR: 0.9,
        fecha: '2026-11-04',
        historial: [{ fecha: '2026-11-03', precioEUR: 0.88 }],
      },
      { id: 'bitcoin', tipo: 'cripto', precioEUR: 60000, fecha: '2026-11-04' },
    ] as Cotizacion[];
    expect(cambiosDeCatalogo(catalogo)).toEqual({
      fecha: '2026-11-04',
      actual: { USD: 0.9 },
      historial: { USD: [['2026-11-03', 0.88]] },
    });
  });

  it('usan el cambio del día o el último publicado antes', () => {
    expect(eurosPorUnidad('USD', undefined, CAMBIOS)).toBe(0.9);
    expect(eurosPorUnidad('USD', '2026-11-02', CAMBIOS)).toBe(0.8);
    expect(eurosPorUnidad('USD', '2026-11-01', CAMBIOS)).toBe(0.85); // domingo: el del viernes
    expect(eurosPorUnidad('USD', '2026-01-01', CAMBIOS)).toBe(0.85); // antes del historial: el primero
    expect(eurosPorUnidad('EUR', '2026-11-01', CAMBIOS)).toBe(1);
    expect(eurosPorUnidad('MXN', undefined, CAMBIOS)).toBeNull();
  });

  it('convierten cualquier par pasando por el euro', () => {
    expect(convertir(10000, 'USD', 'EUR', undefined, CAMBIOS)).toBe(9000);
    expect(convertir(9000, 'EUR', 'USD', undefined, CAMBIOS)).toBe(10000);
    expect(convertir(12000, 'GBP', 'USD', undefined, CAMBIOS)).toBe(16000);
    expect(convertir(100, 'MXN', 'EUR', undefined, CAMBIOS)).toBeNull();
  });
});

describe('cuentas en otra moneda', () => {
  let d: NetoDB;
  let n = 0;
  let euros: string;
  let dolares: string;
  let gasto: string;
  beforeEach(async () => {
    establecerMoneda('EUR');
    establecerCambios(CAMBIOS, false);
    d = new NetoDB(`cambio-${++n}`);
    await d.open();
    await completarInicio({ nombre: 'Ana', autonomo: false }, d);
    euros = await crearCuenta({ nombre: 'Banco', tipo: 'banco', ambito: 'personal', saldoInicial: 100000 }, d);
    dolares = await crearCuenta(
      { nombre: 'Cuenta USA', tipo: 'banco', ambito: 'personal', saldoInicial: 50000, moneda: 'USD' },
      d,
    );
    gasto = (await d.categorias.filter((c) => c.tipo === 'gasto').first())!.id;
  });
  afterEach(async () => {
    await d.delete();
  });

  it('una cuenta en la moneda principal no guarda moneda', async () => {
    const id = await crearCuenta(
      { nombre: 'Otra', tipo: 'banco', ambito: 'personal', saldoInicial: 0, moneda: 'EUR' },
      d,
    );
    expect((await d.cuentas.get(id))?.moneda).toBeUndefined();
    expect((await d.cuentas.get(dolares))?.moneda).toBe('USD');
  });

  it('un gasto en dólares resta dólares a su cuenta y cuenta en euros al cambio de su día', async () => {
    const id = await crearMovimiento(
      {
        tipo: 'gasto',
        fecha: '2026-11-02',
        importe: 0,
        importeCuenta: 2000,
        cuentaId: dolares,
        categoriaId: gasto,
        nota: '',
      },
      d,
    );
    const m = (await d.movimientos.get(id))!;
    expect(m).toMatchObject({ importeCuenta: 2000, importe: 1600 }); // 20 $ × 0,80
    const saldos = saldosDirectos(await d.cuentas.toArray(), await d.movimientos.toArray());
    expect(saldos.get(dolares)).toBe(48000); // en dólares
  });

  it('el patrimonio suma la cuenta en dólares al cambio de hoy', async () => {
    const cuentas = await d.cuentas.toArray();
    expect(patrimonio(cuentas, [])).toBe(100000 + 45000); // 500 $ × 0,90
    expect(dineroDisponible(cuentas, []).total).toBe(145000);
  });

  it('una transferencia entre monedas guarda lo que sale y lo que llega', async () => {
    // Salen 100 € y llegan 108 $ (lo que dio el banco).
    await crearMovimiento(
      {
        tipo: 'transferencia',
        fecha: '2026-11-04',
        importe: 10000,
        importeDestino: 10800,
        cuentaId: euros,
        cuentaDestinoId: dolares,
        nota: '',
      },
      d,
    );
    // Sin decir lo que llega: se calcula al cambio del día (90 € → 100 $).
    await crearMovimiento(
      {
        tipo: 'transferencia',
        fecha: '2026-11-04',
        importe: 9000,
        cuentaId: euros,
        cuentaDestinoId: dolares,
        nota: '',
      },
      d,
    );
    // De dólares a euros: salen 50 $, que son 45 € al cambio de hoy.
    await crearMovimiento(
      {
        tipo: 'transferencia',
        fecha: '2026-11-04',
        importe: 0,
        importeCuenta: 5000,
        cuentaId: dolares,
        cuentaDestinoId: euros,
        nota: '',
      },
      d,
    );
    const saldos = saldosDirectos(await d.cuentas.toArray(), await d.movimientos.toArray());
    expect(saldos.get(euros)).toBe(100000 - 10000 - 9000 + 4500);
    expect(saldos.get(dolares)).toBe(50000 + 10800 + 10000 - 5000);
  });

  it('entre dos cuentas en la misma moneda llega lo mismo que sale', async () => {
    const otra = await crearCuenta(
      { nombre: 'Otra USA', tipo: 'banco', ambito: 'personal', saldoInicial: 0, moneda: 'USD' },
      d,
    );
    const id = await crearMovimiento(
      {
        tipo: 'transferencia',
        fecha: '2026-11-02',
        importe: 0,
        importeCuenta: 3333,
        cuentaId: dolares,
        cuentaDestinoId: otra,
        nota: '',
      },
      d,
    );
    expect(await d.movimientos.get(id)).toMatchObject({ importeCuenta: 3333, importeDestino: 3333 });
  });

  it('sin el cambio de la moneda, no deja guardar', async () => {
    const pesos = await crearCuenta(
      { nombre: 'México', tipo: 'banco', ambito: 'personal', saldoInicial: 0, moneda: 'MXN' },
      d,
    );
    await expect(
      crearMovimiento(
        {
          tipo: 'gasto',
          fecha: '2026-11-04',
          importe: 0,
          importeCuenta: 1000,
          cuentaId: pesos,
          categoriaId: gasto,
          nota: '',
        },
        d,
      ),
    ).rejects.toThrow('Todavía no tenemos el cambio de MXN');
  });

  it('la moneda de una cuenta con movimientos no se cambia, y la cuenta general de ahorro va en la principal', async () => {
    await crearMovimiento(
      {
        tipo: 'gasto',
        fecha: '2026-11-04',
        importe: 0,
        importeCuenta: 1000,
        cuentaId: dolares,
        categoriaId: gasto,
        nota: '',
      },
      d,
    );
    await expect(actualizarCuenta(dolares, { moneda: 'GBP' }, d)).rejects.toThrow('no se puede cambiar');
    await actualizarCuenta(euros, { moneda: 'EUR' }, d); // la misma: no pasa nada
    await expect(
      crearCuenta({ nombre: 'Ahorro', tipo: 'ahorro', ambito: 'personal', saldoInicial: 0, moneda: 'USD' }, d),
    ).rejects.toThrow('moneda principal');
  });
});
