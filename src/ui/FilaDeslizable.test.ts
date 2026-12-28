import { describe, expect, it } from 'vitest';
import { finDeslizar } from './FilaDeslizable';

describe('soltar una fila deslizada', () => {
  it('se abre si se ha llevado más de la mitad de sus acciones', () => {
    expect(finDeslizar(-50, 0, 76, 350)).toBe('abrir');
    expect(finDeslizar(-30, 0, 76, 350)).toBe('cerrar');
  });
  it('un gesto rápido decide aunque sea corto', () => {
    expect(finDeslizar(-20, -0.8, 76, 350)).toBe('abrir');
    expect(finDeslizar(-60, 0.8, 76, 350)).toBe('cerrar');
  });
  it('deslizarla casi entera lanza la primera acción', () => {
    expect(finDeslizar(-220, 0, 76, 350)).toBe('lanzar');
    expect(finDeslizar(-200, 0, 76, 350)).toBe('abrir');
  });
});
