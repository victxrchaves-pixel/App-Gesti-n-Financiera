import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NetoDB } from '../db/db';
import {
  actualizarCategoria,
  actualizarMovimiento,
  borrarCategoria,
  completarInicio,
  crearCuenta,
  crearMovimiento,
  guardarSubcategorias,
} from '../db/repo';
import { guardarPresupuesto } from '../db/budgets';
import { importarCSV } from '../db/csv';
import { csvMovimientos } from './exportar';
import type { Categoria } from '../db/types';
import { desglosarGastos } from './movements';
import {
  nombreConSubcategoria,
  proponerSubcategoria,
  subcategoriaDe,
  subcategoriasDe,
  subcategoriasDeSerie,
  validarSubcategorias,
} from './subcategorias';
import { ICONOS_VALIDOS } from './iconos';

const comida: Categoria = { id: 'c1', nombre: 'Comida', tipo: 'gasto', color: '#000000', orden: 0 };

describe('subcategorías de serie', () => {
  it('cada categoría inicial trae las suyas, con iconos que existen', () => {
    for (const n of ['Casa', 'Comida', 'Transporte', 'Ocio', 'Salud', 'Ropa', 'Suscripciones', 'Otros']) {
      const lista = subcategoriasDeSerie(n);
      expect(lista.length).toBeGreaterThan(4);
      expect(validarSubcategorias(lista)).toBeNull();
      for (const s of lista) expect(ICONOS_VALIDOS.has(s.icono)).toBe(true);
    }
    expect(subcategoriasDe(comida).map((s) => s.nombre)).toContain('Café');
  });

  it('las guardadas mandan; los ingresos y los nombres desconocidos no traen ninguna', () => {
    expect(subcategoriasDe({ ...comida, subcategorias: [] })).toEqual([]);
    expect(subcategoriasDe({ ...comida, tipo: 'ingreso' })).toEqual([]);
    expect(subcategoriasDe({ ...comida, nombre: 'Varios' })).toEqual([]);
  });

  it('nombre completo y propuesta por concepto o por historial', () => {
    expect(nombreConSubcategoria(comida, 'cafe')).toBe('Comida › Café');
    expect(nombreConSubcategoria(comida, undefined)).toBe('Comida');
    expect(proponerSubcategoria(comida, 'Starbucks Gran Vía')).toBe('cafe');
    expect(proponerSubcategoria(comida, 'Glovo')).toBe('domicilio');
    expect(proponerSubcategoria(comida, 'Pepe')).toBeUndefined();
    expect(
      proponerSubcategoria(comida, 'Casa Pepe', [{ categoriaId: 'c1', subcategoriaId: 'bares', nota: 'casa pepe' }]),
    ).toBe('bares');
  });

  it('rechaza listas con nombres repetidos o vacíos', () => {
    expect(validarSubcategorias([{ id: 'a', nombre: ' ', icono: 'cafe' }])).toMatch('nombre');
    expect(
      validarSubcategorias([
        { id: 'a', nombre: 'Café', icono: 'cafe' },
        { id: 'b', nombre: 'cafe', icono: 'cafe' },
      ]),
    ).toMatch('mismo nombre');
  });
});

describe('movimientos con subcategoría', () => {
  let d: NetoDB;
  let n = 0;
  let cuentaId = '';
  let comidaId = '';
  let ocioId = '';
  beforeEach(async () => {
    d = new NetoDB(`sub-${++n}`);
    await d.open();
    await completarInicio({ nombre: 'Ana', autonomo: false }, d);
    cuentaId = await crearCuenta({ nombre: 'Banco', tipo: 'banco', saldoInicial: 0, ambito: 'personal' }, d);
    const cats = await d.categorias.toArray();
    comidaId = cats.find((c) => c.nombre === 'Comida')!.id;
    ocioId = cats.find((c) => c.nombre === 'Ocio')!.id;
  });
  afterEach(async () => {
    await d.delete();
  });
  const base = () => ({
    tipo: 'gasto' as const,
    fecha: '2026-11-04',
    importe: 350,
    cuentaId,
    categoriaId: comidaId,
    nota: 'Café',
  });

  it('guarda la subcategoría de su categoría y rechaza la de otra', async () => {
    const id = await crearMovimiento({ ...base(), subcategoriaId: 'cafe' }, d);
    expect((await d.movimientos.get(id))?.subcategoriaId).toBe('cafe');
    await expect(crearMovimiento({ ...base(), subcategoriaId: 'cine' }, d)).rejects.toThrow('subcategoría');
    await expect(crearMovimiento({ ...base(), categoriaId: ocioId, subcategoriaId: 'cafe' }, d)).rejects.toThrow(
      'subcategoría',
    );
  });

  it('al editar sin subcategoría se quita, y los repartos no la llevan', async () => {
    const id = await crearMovimiento({ ...base(), subcategoriaId: 'cafe' }, d);
    await actualizarMovimiento(id, base(), d);
    expect((await d.movimientos.get(id))?.subcategoriaId).toBeUndefined();
    const r = await crearMovimiento(
      {
        ...base(),
        subcategoriaId: 'cafe',
        reparto: [
          { categoriaId: comidaId, importe: 200 },
          { categoriaId: ocioId, importe: 150 },
        ],
      },
      d,
    );
    const m = (await d.movimientos.get(r))!;
    expect(m.subcategoriaId).toBeUndefined();
    expect(desglosarGastos([m]).every((p) => p.subcategoriaId === undefined)).toBe(true);
  });

  it('al borrar la categoría, sus movimientos pasan a otra sin la subcategoría', async () => {
    const id = await crearMovimiento({ ...base(), subcategoriaId: 'cafe' }, d);
    await borrarCategoria(comidaId, ocioId, d);
    const m = await d.movimientos.get(id);
    expect(m?.categoriaId).toBe(ocioId);
    expect(m?.subcategoriaId).toBeUndefined();
  });
});

describe('gestionar subcategorías', () => {
  let d: NetoDB;
  let n = 0;
  let cuentaId = '';
  let comidaId = '';
  beforeEach(async () => {
    d = new NetoDB(`gestion-sub-${++n}`);
    await d.open();
    await completarInicio({ nombre: 'Ana', autonomo: false }, d);
    cuentaId = await crearCuenta({ nombre: 'Banco', tipo: 'banco', saldoInicial: 0, ambito: 'personal' }, d);
    comidaId = (await d.categorias.toArray()).find((c) => c.nombre === 'Comida')!.id;
  });
  afterEach(async () => {
    await d.delete();
  });
  const gasto = (subcategoriaId?: string, nota = 'Café') => ({
    tipo: 'gasto' as const,
    fecha: '2026-11-04',
    importe: 350,
    cuentaId,
    categoriaId: comidaId,
    subcategoriaId,
    nota,
  });
  const comida = async () => (await d.categorias.get(comidaId))!;

  it('renombrar y cambiar el icono conserva el id y los movimientos', async () => {
    const id = await crearMovimiento(gasto('cafe'), d);
    const lista = subcategoriasDe(await comida()).map((s) =>
      s.id === 'cafe' ? { ...s, nombre: 'Cafeterías', icono: 'panaderia' } : s,
    );
    expect(await guardarSubcategorias(comidaId, lista, d)).toBe(0);
    expect(subcategoriaDe(await comida(), 'cafe')).toMatchObject({ nombre: 'Cafeterías', icono: 'panaderia' });
    expect((await d.movimientos.get(id))?.subcategoriaId).toBe('cafe');
  });

  it('añadir una nueva y borrar otra: sus movimientos y su límite se quitan', async () => {
    const conCafe = await crearMovimiento(gasto('cafe'), d);
    const sinTocar = await crearMovimiento(gasto('supermercado', 'Mercadona'), d);
    await guardarPresupuesto(
      { mes: '2026-11', categoriaId: comidaId, subcategoriaId: 'cafe', limite: 3000 },
      undefined,
      d,
    );
    const lista = subcategoriasDe(await comida()).filter((s) => s.id !== 'cafe');
    lista.push({ id: 'menu', nombre: 'Menú del día', icono: 'restaurante' });
    expect(await guardarSubcategorias(comidaId, lista, d)).toBe(1);
    expect((await d.movimientos.get(conCafe))?.subcategoriaId).toBeUndefined();
    expect((await d.movimientos.get(sinTocar))?.subcategoriaId).toBe('supermercado');
    expect(await d.presupuestos.count()).toBe(0);
    await crearMovimiento(gasto('menu', 'Menú'), d);
    await expect(crearMovimiento(gasto('cafe'), d)).rejects.toThrow(/subcategoría/);
    await expect(
      guardarSubcategorias(comidaId, [...lista, { id: 'otro', nombre: 'menú del día', icono: 'otros' }], d),
    ).rejects.toThrow(/mismo nombre/);
  });

  it('volver a las de serie quita las propias y recupera las de serie', async () => {
    await guardarSubcategorias(comidaId, [{ id: 'menu', nombre: 'Menú del día', icono: 'restaurante' }], d);
    const id = await crearMovimiento(gasto('menu', 'Menú'), d);
    expect(await guardarSubcategorias(comidaId, null, d)).toBe(1);
    expect((await comida()).subcategorias).toBeUndefined();
    expect(subcategoriaDe(await comida(), 'cafe')).toBeDefined();
    expect((await d.movimientos.get(id))?.subcategoriaId).toBeUndefined();
  });

  it('al renombrar la categoría se guardan sus subcategorías de serie', async () => {
    const id = await crearMovimiento(gasto('cafe'), d);
    await actualizarCategoria(comidaId, { nombre: 'Alimentación' }, d);
    expect(subcategoriaDe(await comida(), 'cafe')?.nombre).toBe('Café');
    expect((await d.movimientos.get(id))?.subcategoriaId).toBe('cafe');
  });

  it('el CSV del banco importa con subcategoría y el de exportar la lleva en su columna', async () => {
    const r = await importarCSV(
      {
        filas: [['04/11/2026', 'Starbucks', '-4,20']],
        columnas: { fecha: 0, nota: 1, importe: 2, modo: 'signo' },
        cuentaId,
        seleccion: [{ linea: 2, categoriaId: comidaId, subcategoriaId: 'cafe', permitirDuplicado: false }],
        conservarSaldo: false,
        loteId: 'lote',
      },
      d,
    );
    expect(r.guardados).toBe(1);
    const movs = await d.movimientos.toArray();
    expect(movs[0].subcategoriaId).toBe('cafe');
    const csv = csvMovimientos(
      movs,
      new Map((await d.categorias.toArray()).map((c) => [c.id, c])),
      new Map((await d.cuentas.toArray()).map((c) => [c.id, c])),
    );
    const lineas = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(lineas[0]).toBe('Fecha;Tipo;Concepto;Categoría;Subcategoría;Cuenta;Cuenta destino;Importe');
    expect(lineas[1]).toBe('04/11/2026;Gasto;Starbucks;Comida;Café;Banco;;-4,20');
  });
});
