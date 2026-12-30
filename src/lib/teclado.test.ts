import { describe, expect, it } from 'vitest';
import { etiquetaFecha, importeVisible, teclear, type Tecla } from './teclado';
import { parseMoney } from './money';

const escribir = (teclas: Tecla[], inicio = '') => teclas.reduce((texto, tecla) => teclear(texto, tecla), inicio);

describe('teclado del alta rápida', () => {
  it('escribe enteros y decimales con coma', () => {
    expect(escribir(['1', '2', ',', '5', '0'])).toBe('12,50');
    expect(parseMoney(escribir(['1', '2', ',', '5']))).toBe(1250);
  });
  it('no deja ceros a la izquierda ni dos comas', () => {
    expect(escribir(['0', '0', '7'])).toBe('7');
    expect(escribir(['3', ',', ','])).toBe('3,');
    expect(escribir([','])).toBe('0,');
  });
  it('limita a dos decimales y nueve cifras enteras', () => {
    expect(escribir(['1', ',', '2', '3', '4'])).toBe('1,23');
    expect(escribir(Array(12).fill('9') as Tecla[])).toBe('999999999');
  });
  it('borra la última tecla', () => {
    expect(escribir(['4', ',', '5', 'borrar', 'borrar'])).toBe('4');
    expect(escribir(['borrar'])).toBe('');
  });
  it('sigue un importe ya formateado sin romperlo', () => {
    expect(teclear('1.250,00', 'borrar')).toBe('1250,0');
    expect(parseMoney(teclear('1.250', '0'))).toBe(1250000);
  });
  it('muestra el importe con puntos de miles', () => {
    expect(importeVisible('')).toBe('0');
    expect(importeVisible('1250,5')).toBe('1.250,5');
    expect(importeVisible('0,')).toBe('0,');
  });
  it('nombra la fecha como Hoy, Ayer o corta', () => {
    expect(etiquetaFecha('2026-12-28', '2026-12-28')).toBe('Hoy');
    expect(etiquetaFecha('2026-12-27', '2026-12-28')).toBe('Ayer');
    expect(etiquetaFecha('2026-12-01', '2026-12-28')).toBe('1 dic');
    expect(etiquetaFecha('2025-03-05', '2026-12-28')).toBe('5 mar 2025');
  });
});

describe('teclado con punto decimal (dólares, libras…)', () => {
  it('la tecla decimal escribe un punto y los miles van con coma', () => {
    const texto = (['1', '2', '5', '0', ',', '5'] as Tecla[]).reduce((t, k) => teclear(t, k, '.'), '');
    expect(texto).toBe('1250.5');
    expect(importeVisible(texto, '.', ',')).toBe('1,250.5');
    expect(parseMoney(texto, '.')).toBe(125050);
  });
});
