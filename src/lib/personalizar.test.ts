import { describe, expect, it } from 'vitest';
import { accesoRapido, esPerfilUso, ordenWidgets, quierePresupuesto } from './personalizar';

describe('personalizar Inicio', () => {
  it('sin perfil deja el orden de siempre', () => {
    expect(ordenWidgets()).toEqual(['disponible', 'gastado', 'ahorro', 'balance']);
    expect(accesoRapido().texto).toBe('Presupuesto');
  });
  it('pone primero lo que más importa', () => {
    expect(ordenWidgets({ usos: [], prioridad: 'ahorrar' })).toEqual(['ahorro', 'disponible', 'gastado', 'balance']);
    expect(ordenWidgets({ usos: [], prioridad: 'patrimonio' })[0]).toBe('balance');
  });
  it('elige el acceso rápido por prioridad y después por uso', () => {
    expect(accesoRapido({ usos: ['inversion'], prioridad: 'pagos' }).href).toBe('#/recurrentes');
    expect(accesoRapido({ usos: ['gastos', 'inversion'], prioridad: 'patrimonio' }).href).toBe('#/inversion');
    expect(accesoRapido({ usos: ['ahorro'], prioridad: null }).href).toBe('#/metas');
  });
  it('solo propone el presupuesto a quien le sirve', () => {
    expect(quierePresupuesto({ usos: ['inversion'], prioridad: 'patrimonio' })).toBe(false);
    expect(quierePresupuesto({ usos: ['inversion'], prioridad: 'gastar' })).toBe(true);
    expect(quierePresupuesto({ usos: ['presupuestos'], prioridad: null })).toBe(true);
  });
  it('valida el perfil de una copia', () => {
    expect(esPerfilUso({ usos: ['gastos'], prioridad: 'gastar' })).toBe(true);
    expect(esPerfilUso({ usos: [], prioridad: null })).toBe(true);
    expect(esPerfilUso({ usos: ['otra'], prioridad: null })).toBe(false);
    expect(esPerfilUso({ usos: ['gastos', 'gastos'], prioridad: null })).toBe(false);
    expect(esPerfilUso({ usos: [], prioridad: 'todo' })).toBe(false);
  });
});
