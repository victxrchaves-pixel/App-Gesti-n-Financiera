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

describe('texto de la pantalla de carga', () => {
  it('solo aparece si la carga dura; después, cada cambio se ve al momento', () => {
    p.desfaseInicial(1000);
    p.montar();
    expect(p.retrasoTexto(1000)).toBe(700);
    expect(p.retrasoTexto(1500)).toBe(200);
    expect(p.retrasoTexto(2500)).toBe(0);
  });
});

describe('lo que se cuenta según la etapa', async () => {
  const { textoDeCarga } = await import('./PuertaCuenta');
  it('dice qué está haciendo y cuántos datos', () => {
    expect(textoDeCarga('cuenta', null).titulo).toBe('Comprobando tu cuenta');
    expect(textoDeCarga('descifrando', 1240)).toEqual({
      titulo: 'Descifrando tus datos',
      texto: '1240 datos, solo en este dispositivo'.replace('1240', (1240).toLocaleString('es-ES')),
    });
    expect(textoDeCarga('guardando', 1).texto).toBe('1 dato');
    expect(textoDeCarga(null, null).titulo).toBe('Trayendo tus datos');
  });
});
