import { describe, expect, it } from 'vitest';
import type { Factura, PagoFijo, Presupuesto, Movimiento, Cuenta, Categoria } from '../db/types';
import { calcularAvisos, idAviso, preferenciasAvisos, type DatosAvisos } from './avisos';

const cuenta: Cuenta = {
  id: 'c1',
  nombre: 'Cuenta principal',
  tipo: 'banco',
  ambito: 'personal',
  saldoInicial: 0,
} as Cuenta;
const pago = (o: Partial<PagoFijo> = {}): PagoFijo => ({
  id: 'p1',
  nombre: 'Luz',
  tipo: 'gasto',
  importe: 4550,
  periodo: 'mensual',
  proximaFecha: '2026-03-10',
  diaCobro: 10,
  cuentaId: 'c1',
  categoriaId: 'x',
  activo: true,
  nota: '',
  ...o,
});
const base = (o: Partial<DatosAvisos> = {}): DatosAvisos => ({
  preferencias: preferenciasAvisos({ activos: true }),
  ahora: new Date(2026, 2, 5, 8, 0),
  hoy: '2026-03-05',
  autonomo: false,
  pagosFijos: [],
  cuentas: [cuenta],
  facturas: [],
  presupuestos: [],
  movimientos: [],
  categorias: [],
  ...o,
});

describe('calcularAvisos', () => {
  it('no prepara nada con los avisos desactivados', () => {
    expect(calcularAvisos(base({ preferencias: preferenciasAvisos(), pagosFijos: [pago()] }))).toEqual([]);
  });

  it('avisa el día antes de un pago, a la hora elegida', () => {
    const [a] = calcularAvisos(base({ pagosFijos: [pago()] }));
    expect(a.titulo).toBe('Mañana se cobra Luz');
    expect(a.cuerpo).toBe('45,50\u00a0€ · Cuenta principal');
    expect(a.fecha).toEqual(new Date(2026, 2, 9, 9, 0));
    expect(a.clave).toBe('pago:p1:2026-03-10');
  });

  it('si la hora del aviso ya pasó hoy, sale ahora y dice cuántos días faltan', () => {
    const ahora = new Date(2026, 2, 9, 20, 0);
    const [a] = calcularAvisos(base({ ahora, hoy: '2026-03-09', pagosFijos: [pago()] }));
    expect(a.fecha).toEqual(ahora);
    expect(a.titulo).toBe('Mañana se cobra Luz');
  });

  it('el mismo día y para ingresos', () => {
    const preferencias = preferenciasAvisos({ activos: true, diasAntes: 0 });
    const [a] = calcularAvisos(base({ preferencias, pagosFijos: [pago({ nombre: 'Nómina', tipo: 'ingreso' })] }));
    expect(a.titulo).toBe('Hoy entra Nómina');
  });

  it('omite pagos inactivos y los ya pasados', () => {
    expect(
      calcularAvisos(base({ pagosFijos: [pago({ activo: false }), pago({ id: 'p2', proximaFecha: '2026-03-01' })] })),
    ).toEqual([]);
  });

  it('facturas e impuestos solo en modo autónomo', () => {
    const factura = {
      id: 'f1',
      numero: '2026-024',
      fecha: '2026-03-01',
      vencimiento: '2026-03-20',
      clienteId: null,
      clienteNombre: 'Estudio Norte',
      lineas: [{ concepto: 'Diseño', base: 100000, tipoIVA: 21 }],
      retencion: 15,
      nota: '',
      cobradaEn: null,
      movimientoId: null,
      creadaEn: '',
      actualizadaEn: '',
    } as unknown as Factura;
    expect(calcularAvisos(base({ facturas: [factura] }))).toEqual([]);
    const avisos = calcularAvisos(base({ autonomo: true, facturas: [factura], hoy: '2026-03-05' }));
    const f = avisos.find((a) => a.clave.startsWith('factura:'))!;
    expect(f.titulo).toBe('Hoy vence la factura 2026-024');
    expect(f.cuerpo).toContain('Estudio Norte');
    const imp = avisos.filter((a) => a.clave.startsWith('impuestos:'));
    expect(imp.length).toBe(2);
    expect(imp[0].cuerpo).toContain('confírmalo con tu gestor');
  });

  it('avisa del presupuesto cerca del límite y al pasarse', () => {
    const categorias = [{ id: 'k1', nombre: 'Comida', tipo: 'gasto', color: '#000', orden: 0 }] as Categoria[];
    const presupuestos = [{ id: 'b1', mes: '2026-03', categoriaId: 'k1', limite: 10000 }] as Presupuesto[];
    const mov = (importe: number): Movimiento =>
      ({
        id: 'm' + importe,
        cuentaId: 'c1',
        tipo: 'gasto',
        importe,
        fecha: '2026-03-02',
        categoriaId: 'k1',
        concepto: '',
      }) as unknown as Movimiento;
    const cerca = calcularAvisos(base({ categorias, presupuestos, movimientos: [mov(8500)] }));
    expect(cerca[0].titulo).toBe('Comida: llevas el 85 % del presupuesto');
    const pasado = calcularAvisos(base({ categorias, presupuestos, movimientos: [mov(12000)] }));
    expect(pasado[0].titulo).toBe('Te has pasado en Comida');
    expect(pasado[0].clave).toBe('presupuesto:k1:2026-03:superado');
  });
});

describe('idAviso', () => {
  it('es estable y positivo', () => {
    expect(idAviso('pago:p1:2026-03-10')).toBe(idAviso('pago:p1:2026-03-10'));
    expect(idAviso('a')).toBeGreaterThan(0);
    expect(idAviso('pago:p1')).not.toBe(idAviso('pago:p2'));
  });
});
