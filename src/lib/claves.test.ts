import { describe, expect, it } from 'vitest';
import {
  cifrarRegistro,
  claveNoExportable,
  codigoValido,
  descifrarRegistro,
  desenvolverClave,
  envolverClave,
  generarClaveDatos,
  generarCodigoRecuperacion,
  normalizarCodigo,
} from './claves';

const VUELTAS = 1000;

describe('código de recuperación', () => {
  it('tiene 24 caracteres en grupos de 4 y es distinto cada vez', () => {
    const a = generarCodigoRecuperacion();
    expect(a).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(generarCodigoRecuperacion()).not.toBe(a);
    expect(codigoValido(a)).toBe(true);
  });
  it('acepta minúsculas, espacios y letras confundibles', () => {
    expect(normalizarCodigo('ab0o-il1 xy')).toBe('AB00111XY');
    expect(codigoValido('1234')).toBe(false);
    expect(codigoValido('UUUU-UUUU-UUUU-UUUU-UUUU-UUUU')).toBe(false);
  });
});

describe('clave de datos', () => {
  it('se envuelve con una frase y solo esa frase la abre', async () => {
    const clave = await generarClaveDatos();
    const e = await envolverClave(clave, 'una frase larga', VUELTAS);
    const abierta = await desenvolverClave(e, 'una frase larga', VUELTAS);
    const fila = await cifrarRegistro(clave, 'movimientos', 'a1', { importe: -1250 });
    expect(await descifrarRegistro(abierta, 'movimientos', 'a1', fila)).toEqual({ importe: -1250 });
    await expect(desenvolverClave(e, 'otra frase', VUELTAS)).rejects.toThrow('Frase incorrecta');
  });

  it('la copia para el dispositivo no se puede exportar', async () => {
    const clave = await generarClaveDatos();
    const local = await claveNoExportable(clave);
    expect(local.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', local)).rejects.toThrow();
    const fila = await cifrarRegistro(local, 'cuentas', 'c', 'hola');
    expect(await descifrarRegistro(clave, 'cuentas', 'c', fila)).toBe('hola');
  });

  it('el código de recuperación permite volver a envolver con una frase nueva', async () => {
    const clave = await generarClaveDatos();
    const codigo = generarCodigoRecuperacion();
    const conCodigo = await envolverClave(clave, normalizarCodigo(codigo), VUELTAS);
    const recuperada = await desenvolverClave(conCodigo, normalizarCodigo(codigo.toLowerCase()), VUELTAS, true);
    const nueva = await envolverClave(recuperada, 'frase nueva segura', VUELTAS);
    const fila = await cifrarRegistro(clave, 'metas', 'm', [1, 2]);
    const otraVez = await desenvolverClave(nueva, 'frase nueva segura', VUELTAS);
    expect(await descifrarRegistro(otraVez, 'metas', 'm', fila)).toEqual([1, 2]);
  });
});

describe('registros cifrados', () => {
  it('no se pueden mover a otra tabla u otro id', async () => {
    const clave = await generarClaveDatos();
    const fila = await cifrarRegistro(clave, 'facturas', 'f1', { numero: 'F-2026-001' });
    expect(fila.startsWith('v1.')).toBe(true);
    expect(fila).not.toContain('F-2026');
    await expect(descifrarRegistro(clave, 'facturas', 'f2', fila)).rejects.toThrow();
    await expect(descifrarRegistro(clave, 'clientes', 'f1', fila)).rejects.toThrow();
  });
});
