import { describe, expect, it } from 'vitest';
import { limitesConAhorro } from './planPorcentajes';

const pct = new Map([
  ['casa', 30],
  ['comida', 12],
  ['ocio', 10],
  ['otros', 0],
]);
const suma = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe('presupuestos del alta: cuánto quieres ahorrar', () => {
  it('sin ahorro elegido, cada categoría lleva su porcentaje del reparto', () => {
    const m = limitesConAhorro(200000, pct, new Map(), null);
    expect(Object.fromEntries(m)).toEqual({ casa: 60000, comida: 24000, ocio: 20000 });
  });

  it('con un ahorro, el resto se reparte en la misma proporción y se ahorra justo eso', () => {
    const m = limitesConAhorro(200000, pct, new Map(), 50000);
    expect(suma(m)).toBe(150000);
    expect(m.get('casa')! / m.get('ocio')!).toBeCloseTo(3, 2);
  });

  it('los límites escritos a mano se respetan y las demás se ajustan', () => {
    const m = limitesConAhorro(200000, pct, new Map([['casa', 80000]]), 40000);
    expect(m.has('casa')).toBe(false);
    expect(suma(m) + 80000).toBe(160000);
  });

  it('si no queda nada para gastar, los límites se quedan a cero', () => {
    const m = limitesConAhorro(100000, pct, new Map(), 120000);
    expect(suma(m)).toBe(0);
  });
});
