import type { Factura, GastoNegocio, Movimiento, Suscripcion, Cuenta, PagoRegistrado } from '../db/types';
import { anticipos, totalesFactura } from './facturas';
import { siguienteRenovacion } from './subscriptions';
import { plazoDe } from './plazos';
import { addMonths, addDays } from './dates';
export const clases = ['Cobros', 'Gastos', 'Vencimientos', 'Impuestos', 'Suscripciones'] as const;
export type Evento = {
  fecha: string;
  tipo: (typeof clases)[number];
  texto: string;
  importe?: number;
  ruta: string;
  factura?: Factura;
};
export function agenda(
  mes: string,
  hoy: string,
  fs: Factura[],
  gs: GastoNegocio[],
  ms: Movimiento[],
  cs: Cuenta[],
  subs: Suscripcion[],
  pagos: PagoRegistrado[],
) {
  const eventos: Evento[] = [],
    fin = addDays(addMonths(mes, 1) + '-01', -1);
  const agregar = (e: Evento) => {
    if (e.fecha.startsWith(mes + '-')) eventos.push(e);
  };
  for (const f of fs) {
    for (const c of f.parciales ?? [])
      agregar({
        fecha: c.fecha,
        tipo: 'Cobros',
        texto: f.clienteNombre + ' · ' + f.numero + ' · Anticipo',
        importe: c.importe,
        ruta: 'facturas',
      });
    if (f.rectifica) {
      const original = fs.find((x) => x.id === f.rectifica);
      if (f.movimientoId && original)
        agregar({
          fecha: f.fecha,
          tipo: 'Gastos',
          texto: 'Abono ' + f.numero,
          importe: original.cobradaEn ? totalesFactura(original.lineas, original.retencion).total : anticipos(original),
          ruta: 'facturas',
        });
      continue;
    }
    if (f.anuladaPor && !f.cobradaEn) continue;
    const fecha = f.cobradaEn || f.vencimiento;
    agregar({
      fecha,
      tipo: f.cobradaEn || fecha > hoy ? 'Cobros' : 'Vencimientos',
      texto: [
        f.clienteNombre,
        f.numero,
        f.cobradaEn ? 'Cobrado' : fecha < hoy ? 'Vencida' : fecha === hoy ? 'Vence hoy' : 'Previsto',
      ].join(' · '),
      importe: totalesFactura(f.lineas, f.retencion).total - anticipos(f),
      ruta: 'facturas',
      factura: f,
    });
  }
  for (const g of gs)
    agregar({
      fecha: g.fecha,
      tipo: 'Gastos',
      texto: g.proveedor + ' · ' + g.concepto,
      importe: g.base + g.cuotaIVA,
      ruta: 'gastos',
    });
  const cuentas = new Set(cs.filter((c) => c.ambito === 'negocio').map((c) => c.id));
  const registrados = new Map(pagos.filter((p) => p.origen === 'suscripcion').map((p) => [p.movimientoId, p]));
  for (const m of ms)
    if (cuentas.has(m.cuentaId) && !m.facturaId && !m.gastoNegocioId && m.tipo !== 'transferencia') {
      const sub = registrados.has(m.id);
      agregar({
        fecha: m.fecha,
        tipo: sub ? 'Suscripciones' : m.tipo === 'ingreso' ? 'Cobros' : 'Gastos',
        texto: m.nota || 'Movimiento',
        importe: m.importe,
        ruta: 'negocio-movimientos',
      });
    }
  for (const s of subs)
    if (s.ambito === 'negocio' && s.estado === 'activa') {
      for (let fecha = s.proximaFecha; fecha <= fin; fecha = siguienteRenovacion({ ...s, proximaFecha: fecha })) {
        if (
          !s.periodosOmitidos?.includes(fecha) &&
          !pagos.some((p) => p.origen === 'suscripcion' && p.recurrenteId === s.id && p.periodoFecha === fecha)
        )
          agregar({
            fecha,
            tipo: 'Suscripciones',
            texto: s.nombre + ' · Renovación',
            importe: s.importe,
            ruta: 'suscripciones-negocio',
          });
      }
    }
  const y = Number(mes.slice(0, 4));
  for (const t of [1, 2, 3, 4]) {
    const p = plazoDe(t === 4 ? y - 1 : y, t);
    for (const [fecha, accion] of [
      [p.domiciliacion, 'Domiciliación'],
      [p.fin, 'Presentación'],
    ])
      agregar({ fecha, tipo: 'Impuestos', texto: accion + ' · IVA / IRPF · T' + t + ' ' + p.anio, ruta: 'impuestos' });
  }
  return eventos.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
