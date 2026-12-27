import { describe, expect, it } from 'vitest';
import {
  accesoRapido,
  esPerfilUso,
  ordenarMenu,
  ordenWidgets,
  proximaFechaDia,
  quierePresupuesto,
} from './personalizar';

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

describe('alta: pagos fijos y menú', () => {
  it('la próxima fecha es este mes si el día no ha pasado, si no el siguiente', () => {
    expect(proximaFechaDia(28, '2026-12-27')).toBe('2026-12-28');
    expect(proximaFechaDia(27, '2026-12-27')).toBe('2026-12-27');
    expect(proximaFechaDia(1, '2026-12-27')).toBe('2027-01-01');
    expect(proximaFechaDia(31, '2026-02-10')).toBe('2026-02-28');
    expect(proximaFechaDia(30, '2026-01-31')).toBe('2026-02-28');
  });

  it('pone primero lo elegido, sin ocultar nada', () => {
    const menu = ['inicio', 'movimientos', 'presupuestos', 'informes', 'metas', 'recurrentes', 'inversion'].map(
      (ruta) => ({ ruta }),
    );
    const orden = ordenarMenu(menu, { usos: ['inversion', 'ahorro'], prioridad: null }).map((e) => e.ruta);
    expect(orden).toEqual(['inicio', 'inversion', 'metas', 'movimientos', 'presupuestos', 'informes', 'recurrentes']);
    expect(ordenarMenu(menu, null)).toBe(menu);
  });
});
