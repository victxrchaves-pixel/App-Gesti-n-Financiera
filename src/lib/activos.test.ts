import { describe, expect, it } from 'vitest';
import { buscarActivos, normalizar } from './activos';
import { carteraAlCierre, valorCartera } from './cartera';
import type { Cotizacion } from './quotes';
import type { HistorialCartera, Inversion } from '../db/types';

const q = (id: string, nombre: string, simbolo: string, tipo: Cotizacion['tipo']): Cotizacion => ({
  id,
  nombre,
  simbolo,
  tipo,
  precioEUR: 1,
  fecha: '2026-12-01',
  fuente: 'prueba',
});
const catalogo = [
  q('TEF.MC', 'Telefónica', 'TEF', 'accion'),
  q('SAN.MC', 'Banco Santander', 'SAN', 'accion'),
  q('SAN.PA', 'Sanofi', 'SAN', 'accion'),
  q('bitcoin', 'Bitcoin', 'BTC', 'cripto'),
  q('bitcoin-cash', 'Bitcoin Cash', 'BCH', 'cripto'),
  q('IWDA.AS', 'iShares Core MSCI World ETF', 'IWDA', 'fondo'),
];

describe('buscar activos', () => {
  it('no distingue tildes ni mayúsculas', () => {
    expect(normalizar('  TelefÓnica ')).toBe('telefonica');
    expect(buscarActivos(catalogo, 'telefonica').map((c) => c.id)).toEqual(['TEF.MC']);
  });
  it('pone primero el símbolo exacto y luego lo que empieza igual', () => {
    expect(buscarActivos(catalogo, 'btc')[0].id).toBe('bitcoin');
    expect(buscarActivos(catalogo, 'bitcoin').map((c) => c.id)).toEqual(['bitcoin', 'bitcoin-cash']);
  });
  it('encuentra por una palabra del nombre', () => {
    expect(buscarActivos(catalogo, 'santander').map((c) => c.id)).toEqual(['SAN.MC']);
    expect(buscarActivos(catalogo, 'msci').map((c) => c.id)).toEqual(['IWDA.AS']);
  });
  it('filtra por tipo y, sin texto, ordena por nombre', () => {
    expect(buscarActivos(catalogo, '', 'cripto').map((c) => c.id)).toEqual(['bitcoin', 'bitcoin-cash']);
    expect(buscarActivos(catalogo, 'san', 'cripto')).toEqual([]);
  });
});

describe('cartera en el patrimonio', () => {
  const inv = (cantidad: number, precioEUR: number): Inversion => ({
    id: String(cantidad),
    nombre: 'x',
    tipo: 'accion',
    activoId: null,
    cantidad,
    coste: 0,
    precioEUR,
    precioFecha: '2026-12-01',
    fuente: 'Manual',
    nota: '',
  });
  it('suma el valor de mercado de cada posición', () => {
    expect(valorCartera([inv(2, 10.5), inv(0.5, 100)])).toBe(2100 + 5000);
  });
  it('la evolución mide lo que se mueve el mercado, no lo que se apunta', () => {
    const h = (fecha: string, valores: Record<string, number>) =>
      ({ id: fecha, fecha, total: 0, coste: 0, valores }) as HistorialCartera;
    const a = { ...inv(1, 20), id: 'a' };
    const b = { ...inv(1, 50), id: 'b' };
    const historial = [
      h('2026-10-03T10:00:00Z', { a: 1000 }),
      h('2026-10-20T10:00:00Z', { a: 1500 }),
      // «b» se apunta en diciembre: antes cuenta con lo que valía ese día.
      h('2026-12-02T10:00:00Z', { a: 1800, b: 5000 }),
    ];
    expect(carteraAlCierre(historial, [a, b], ['2026-09', '2026-10', '2026-11', '2026-12'], '2026-12', 7000)).toEqual([
      6000, 6500, 6500, 7000,
    ]);
    // Sin historial, cada posición cuenta con su valor de hoy.
    expect(carteraAlCierre([], [a], ['2026-11', '2026-12'], '2026-12', 2000)).toEqual([2000, 2000]);
  });
});
