import { describe, expect, it } from 'vitest';
import {
  accesoRapido,
  esOrdenWidgets,
  esPerfilUso,
  mover,
  ordenarMenu,
  ordenWidgets,
  proximaFechaDia,
  quierePresupuesto,
} from './personalizar';

describe('personalizar Inicio', () => {
  it('sin perfil deja el orden de siempre', () => {
    expect(ordenWidgets()).toEqual(['disponible', 'gastado', 'ahorro', 'balance', 'patrimonio']);
    expect(accesoRapido().texto).toBe('Metas');
  });
  it('pone primero lo que más importa', () => {
    expect(ordenWidgets({ usos: [], prioridad: 'ahorrar' })).toEqual([
      'ahorro',
      'disponible',
      'gastado',
      'balance',
      'patrimonio',
    ]);
    expect(ordenWidgets({ usos: [], prioridad: 'patrimonio' })[0]).toBe('patrimonio');
  });
  it('el orden que la persona eligió manda sobre el del perfil', () => {
    const elegido = ['balance', 'patrimonio', 'ahorro', 'disponible', 'gastado'];
    expect(ordenWidgets({ usos: [], prioridad: 'ahorrar' }, elegido)).toEqual(elegido);
    // Un orden roto (repetido, incompleto o con tarjetas que no existen) se ignora.
    expect(ordenWidgets(null, ['balance', 'balance', 'ahorro', 'gastado'])[0]).toBe('disponible');
    expect(ordenWidgets(null, ['balance'])[0]).toBe('disponible');
    expect(esOrdenWidgets(['balance', 'ahorro', 'disponible', 'otra'])).toBe(false);
    expect(esOrdenWidgets(elegido)).toBe(true);
  });
  it('un orden guardado antes de la tarjeta de patrimonio sigue valiendo y la suma al final', () => {
    const antiguo = ['balance', 'ahorro', 'disponible', 'gastado'];
    expect(esOrdenWidgets(antiguo)).toBe(true);
    expect(ordenWidgets(null, antiguo)).toEqual([...antiguo, 'patrimonio']);
  });
  it('mueve una tarjeta a otra posición', () => {
    expect(mover(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(mover(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(mover(['a', 'b', 'c'], 1, 9)).toEqual(['a', 'c', 'b']);
  });
  it('el acceso rápido es siempre Metas, elija lo que elija en el alta', () => {
    expect(accesoRapido({ usos: ['inversion'], prioridad: 'pagos' }).href).toBe('#/metas');
    expect(accesoRapido({ usos: ['presupuestos'], prioridad: 'gastar' }).texto).toBe('Metas');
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
