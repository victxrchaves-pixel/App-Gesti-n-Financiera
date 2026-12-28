import { describe, expect, it } from 'vitest';
import { debeCerrarse } from './hoja';

describe('cerrar una hoja arrastrándola', () => {
  it('se cierra al bajarla más de un cuarto de su alto (como mucho 140 px)', () => {
    expect(debeCerrarse(130, 0, 400)).toBe(true);
    expect(debeCerrarse(90, 0, 400)).toBe(false);
    expect(debeCerrarse(150, 0, 800)).toBe(true);
    expect(debeCerrarse(130, 0, 800)).toBe(false);
  });
  it('se cierra con un gesto rápido aunque se haya bajado poco', () => {
    expect(debeCerrarse(40, 0.8, 800)).toBe(true);
    expect(debeCerrarse(40, 0.3, 800)).toBe(false);
  });
  it('no se cierra si se ha subido', () => {
    expect(debeCerrarse(-20, 2, 800)).toBe(false);
  });
});
