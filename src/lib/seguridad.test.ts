import { expect, it } from 'vitest';
import { cifrar, descifrar } from './seguridad';
it('cifra la copia y rechaza contraseñas incorrectas', async () => {
  const datos = { nombre: 'Víctor', nota: '💸' };
  const c = await cifrar(datos, 'secreto de prueba');
  expect(await descifrar(c, 'secreto de prueba')).toEqual(datos);
  await expect(descifrar(c, 'incorrecta')).rejects.toThrow();
});
