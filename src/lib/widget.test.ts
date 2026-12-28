import { describe, expect, it } from 'vitest';
import type { PagoFijo, Presupuesto, Suscripcion } from '../db/types';
import { cuenta, mov } from './testdata';
import { calcularInstantanea, instantaneaVacia, leerEnlace } from './widget';

const cuentas = [cuenta('banco'), cuenta('empresa', 0, { ambito: 'negocio' })];
const movimientos = [
  mov('ingreso', 180000, '2026-12-01', 'banco', { categoriaId: 'nomina' }),
  mov('gasto', 65000, '2026-12-02', 'banco', { categoriaId: 'casa' }),
  mov('gasto', 8435, '2026-12-10', 'banco', { categoriaId: 'comida' }),
  mov('gasto', 50000, '2026-12-11', 'empresa', { categoriaId: 'comida' }),
];
const fijo = (nombre: string, fecha: string, extra: Partial<PagoFijo> = {}): PagoFijo => ({
  id: nombre,
  nombre,
  tipo: 'gasto',
  importe: 65000,
  periodo: 'mensual',
  proximaFecha: fecha,
  diaCobro: Number(fecha.slice(-2)),
  cuentaId: 'banco',
  categoriaId: 'casa',
  activo: true,
  nota: '',
  ...extra,
});
const sus = (nombre: string, fecha: string, extra: Partial<Suscripcion> = {}): Suscripcion => ({
  id: nombre,
  nombre,
  categoria: 'Ocio',
  ambito: 'personal',
  importe: 1299,
  periodo: 'mensual',
  proximaFecha: fecha,
  diaCobro: Number(fecha.slice(-2)),
  estado: 'activa',
  nota: '',
  ...extra,
});
const base = {
  ahora: new Date('2026-12-28T10:00:00Z'),
  hoy: '2026-12-28',
  cuentas,
  movimientos,
  presupuestos: [] as Presupuesto[],
  pagosFijos: [] as PagoFijo[],
  suscripciones: [] as Suscripcion[],
};

describe('la foto del widget', () => {
  it('sin presupuestos, lo que queda es lo que entró este mes menos lo que salió (solo lo personal)', () => {
    const i = calcularInstantanea(base);
    expect(i).toMatchObject({ mes: 'diciembre', queda: 106565, base: 180000, gastado: 73435, conPresupuesto: false });
    expect(i.conDatos).toBe(true);
  });

  it('manda lo que salió cada día del mes, sin transferencias ni lo del negocio', () => {
    const dias = calcularInstantanea(base).dias;
    expect(dias).toHaveLength(31);
    expect(dias[1]).toBe(65000);
    expect(dias[9]).toBe(8435);
    expect(dias[10]).toBe(0);
    expect(dias.reduce((a, b) => a + b, 0)).toBe(73435);
  });

  it('con presupuestos, lo que queda por gastar de ellos, como en Presupuestos', () => {
    const presupuestos = [{ id: 'p', mes: '2026-12', categoriaId: 'comida', limite: 30000 }];
    expect(calcularInstantanea({ ...base, presupuestos })).toMatchObject({
      queda: 21565,
      base: 30000,
      gastado: 8435,
      conPresupuesto: true,
    });
  });

  it('los próximos pagos: gastos fijos y suscripciones personales activas del próximo mes, por fecha', () => {
    const i = calcularInstantanea({
      ...base,
      pagosFijos: [
        fijo('Alquiler', '2027-01-01'),
        fijo('Nómina', '2027-01-01', { tipo: 'ingreso' }),
        fijo('Gestoría', '2027-01-05', { cuentaId: 'empresa' }),
        fijo('Gimnasio', '2026-12-27'),
        fijo('Seguro', '2027-03-01'),
      ],
      suscripciones: [
        sus('Netflix', '2026-12-29'),
        sus('Spotify', '2027-01-03', { estado: 'pausada' }),
        sus('Figma', '2027-01-02', { ambito: 'negocio' }),
        sus('iCloud+', '2027-01-10'),
      ],
    });
    expect(i.proximos.map((p) => [p.nombre, p.fecha])).toEqual([
      ['Gimnasio', '2026-12-27'],
      ['Netflix', '2026-12-29'],
      ['Alquiler', '2027-01-01'],
      ['iCloud+', '2027-01-10'],
    ]);
  });

  it('sin cuentas personales, invita a abrir Neto', () => {
    expect(calcularInstantanea({ ...base, cuentas: [cuentas[1]] }).conDatos).toBe(false);
    expect(instantaneaVacia(base.ahora, base.hoy)).toMatchObject({ conDatos: false, queda: 0, proximos: [] });
  });
});

describe('los enlaces del widget', () => {
  it('abren un formulario o una pantalla', () => {
    expect(leerEnlace('neto://nuevo/gasto')).toEqual({ atajo: 'gasto' });
    expect(leerEnlace('neto://nuevo/transferencia')).toEqual({ atajo: 'transferencia' });
    expect(leerEnlace('neto://ir/presupuestos')).toEqual({ ruta: 'presupuestos' });
  });

  it('no hacen nada con lo que no conocen', () => {
    expect(leerEnlace('neto://nuevo/borrar')).toBeNull();
    expect(leerEnlace('neto://ir/ajustes')).toBeNull();
    expect(leerEnlace('https://ejemplo.com/nuevo/gasto')).toBeNull();
    expect(leerEnlace('es.neto.app://auth?code=1')).toBeNull();
  });
});
