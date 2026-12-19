import { agruparAhorro } from './savings';
import { neutralizarInicial, colorSemanticoInicial } from '../lib/colors';
import Dexie, { type EntityTable } from 'dexie';
import type {
  Cliente,
  Factura,
  GastoNegocio,
  Ajustes,
  Categoria,
  Cuenta,
  Movimiento,
  Suscripcion,
  Inversion,
  HistorialCartera,
  Presupuesto,
  Meta,
  AporteMeta,
  PagoFijo,
  PagoRegistrado,
  PlanMes,
} from './types';

/** Base de datos local (IndexedDB). Los datos nunca salen del ordenador. */
export class NetoDB extends Dexie {
  papelera!: EntityTable<{ id: string; m: Movimiento; borrado: string }, 'id'>;
  cuentas!: EntityTable<Cuenta, 'id'>;
  movimientos!: EntityTable<Movimiento, 'id'>;
  categorias!: EntityTable<Categoria, 'id'>;
  ajustes!: EntityTable<Ajustes, 'id'>;

  suscripciones!: EntityTable<Suscripcion, 'id'>;
  inversiones!: EntityTable<Inversion, 'id'>;
  historialCartera!: EntityTable<HistorialCartera, 'id'>;
  presupuestos!: EntityTable<Presupuesto, 'id'>;

  metas!: EntityTable<Meta, 'id'>;
  aportesMetas!: EntityTable<AporteMeta, 'id'>;

  planesMes!: EntityTable<PlanMes, 'id'>;
  pagosFijos!: EntityTable<PagoFijo, 'id'>;
  pagosRegistrados!: EntityTable<PagoRegistrado, 'id'>;
  clientes!: EntityTable<Cliente, 'id'>;
  facturas!: EntityTable<Factura, 'id'>;
  gastosNegocio!: EntityTable<GastoNegocio, 'id'>;

  constructor(nombre = 'neto') {
    super(nombre);
    this.version(1).stores({
      cuentas: 'id, ambito, orden',
      movimientos: 'id, fecha, cuentaId, cuentaDestinoId, categoriaId, tipo',
      categorias: 'id, tipo, orden',
      ajustes: 'id',
    });
    this.version(2).stores({
      suscripciones: 'id, ambito, estado, categoria, proximaFecha',
      inversiones: 'id, tipo, activoId',
      historialCartera: 'id, fecha',
    });
    this.version(3).stores({ presupuestos: 'id, mes, categoriaId, &[mes+categoriaId]' });
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table('categorias')
          .toCollection()
          .modify((c) => {
            c.color = neutralizarInicial(c);
          });
      });
    this.version(5).stores({ metas: 'id, mesInicio', aportesMetas: 'id, metaId, mes, &[metaId+mes]' });
    this.version(6)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table('categorias')
          .toCollection()
          .modify((c) => {
            c.color = colorSemanticoInicial(c);
          });
      });
    this.version(7)
      .stores({
        movimientos: 'id, fecha, cuentaId, cuentaDestinoId, categoriaId, tipo, &operacionId',
        pagosFijos: 'id, tipo, proximaFecha',
        pagosRegistrados: 'id, fecha, movimientoId, &[origen+recurrenteId+periodoFecha]',
        aportesMetas: 'id, metaId, mes, grupoId, [metaId+mes]',
      })
      .upgrade(async (tx) => {
        const eliminadas = new Set<string>();
        await tx
          .table('cuentas')
          .toCollection()
          .modify((c) => {
            if (c.archivada) c.eliminada = true;
            c.archivada = false;
            if (c.eliminada) eliminadas.add(c.id);
          });
        await tx
          .table('metas')
          .toCollection()
          .modify((m) => {
            if (eliminadas.has(m.cuentaOrigenId) || eliminadas.has(m.cuentaAhorroId)) m.activa = false;
          });
      });
    this.version(8)
      .stores({})
      .upgrade((tx) => agruparAhorro({ cuentas: tx.table('cuentas'), metas: tx.table('metas') }).then(() => undefined));
    this.version(9).stores({ planesMes: 'id' });
    this.version(10).stores({ clientes: 'id, nombre', facturas: 'id, fecha, clienteId, &numero' });
    this.version(11).stores({ gastosNegocio: 'id, fecha, categoria' });
    this.version(12).stores({ papelera: 'id,borrado' });
  }
}

export const demo = typeof window !== 'undefined' && new URLSearchParams(location.search).get('demo') === 'negocio';
export const db = new NetoDB(demo ? 'neto-demo-agenda' : undefined);

/** Tablas incluidas en la copia de seguridad. Añade aquí las nuevas tablas. */
export const TABLAS = [
  'cuentas',
  'movimientos',
  'categorias',
  'ajustes',
  'suscripciones',
  'inversiones',
  'historialCartera',
  'presupuestos',
  'metas',
  'aportesMetas',
  'pagosFijos',
  'pagosRegistrados',
  'planesMes',
  'clientes',
  'facturas',
  'gastosNegocio',
] as const;
export type NombreTabla = (typeof TABLAS)[number];
