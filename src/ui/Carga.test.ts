import { beforeEach, describe, expect, it } from 'vitest';
import { _pruebas as p } from './Carga';

beforeEach(() => p.reiniciar());

describe('logotipo de carga: la animación sigue entre pantallas', () => {
  it('al pasar de una pantalla de carga a otra no vuelve a empezar', () => {
    expect(p.desfaseInicial(1000)).toBe(0);
    p.montar();
    // 2 s después llega la siguiente: React la monta antes de quitar la anterior.
    expect(p.desfaseInicial(3000)).toBe(-2000);
    p.montar();
    p.desmontar(3000);
    expect(p.desfaseInicial(3100)).toBe(-2100);
  });

  it('justo después de quitar la última, también sigue', () => {
    p.desfaseInicial(1000);
    p.montar();
    p.desmontar(2000);
    expect(p.desfaseInicial(2100)).toBe(-1100);
  });

  it('si hace rato que no había ninguna, empieza de nuevo', () => {
    p.desfaseInicial(1000);
    p.montar();
    p.desmontar(2000);
    expect(p.desfaseInicial(5000)).toBe(0);
  });
});
