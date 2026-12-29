import { describe, expect, it } from 'vitest';
import { ahorro, alMes, type Plan } from './compras';

const plan = (c: Partial<Plan>): Plan => ({
  id: 'neto.anual',
  precio: '',
  importe: 0,
  moneda: 'EUR',
  periodo: 'año',
  diasGratis: 14,
  elegible: true,
  ...c,
});
const mensual = plan({ id: 'neto.mensual', precio: '6,99 €', importe: 6.99, periodo: 'mes' });
const anual = plan({ precio: '55,99 €', importe: 55.99 });
const oferta = plan({ id: 'neto.anual.oferta', precio: '41,99 €', importe: 41.99 });

describe('descuento de los planes', () => {
  it('los precios propuestos: anual −33 % y oferta −50 % frente a pagar mes a mes', () => {
    expect(ahorro(anual, mensual)).toBe(33);
    expect(ahorro(oferta, mensual)).toBe(50);
  });

  it('no se inventa un descuento que no se puede comparar', () => {
    expect(ahorro(mensual, mensual)).toBeNull();
    expect(ahorro(anual, null)).toBeNull();
    expect(ahorro(anual, { ...mensual, moneda: 'USD' })).toBeNull();
    expect(ahorro(plan({ importe: 90 }), mensual)).toBeNull();
    expect(ahorro(plan({ importe: 0 }), mensual)).toBeNull();
  });

  it('lo que sale al mes, sin redondear hacia arriba', () => {
    const limpio = (t: string | null) => t?.replace(/\s/g, ' ');
    expect(limpio(alMes(anual))).toBe('4,66 €');
    expect(limpio(alMes(oferta))).toBe('3,49 €');
    expect(alMes(mensual)).toBeNull();
  });
});
