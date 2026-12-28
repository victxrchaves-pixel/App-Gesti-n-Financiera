import { describe, expect, it } from 'vitest';
import { debeVolver } from './atras';

describe('volver deslizando desde el borde', () => {
  it('vuelve al llevar la página más de un tercio del ancho (como mucho 120 px)', () => {
    expect(debeVolver(125, 0, 393)).toBe(true);
    expect(debeVolver(100, 0, 393)).toBe(false);
    expect(debeVolver(110, 0, 300)).toBe(true);
  });
  it('vuelve con un gesto rápido aunque sea corto', () => {
    expect(debeVolver(40, 0.7, 393)).toBe(true);
    expect(debeVolver(40, 0.2, 393)).toBe(false);
  });
  it('no vuelve si no se ha movido hacia la derecha', () => {
    expect(debeVolver(0, 1, 393)).toBe(false);
  });
});
