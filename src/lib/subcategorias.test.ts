import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NetoDB } from '../db/db';
import { actualizarMovimiento, borrarCategoria, completarInicio, crearCuenta, crearMovimiento } from '../db/repo';
import type { Categoria } from '../db/types';
import { desglosarGastos } from './movements';
import {
  nombreConSubcategoria,
  proponerSubcategoria,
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
