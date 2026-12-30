import { agruparAhorro } from './savings';
import { neutralizarInicial, colorSemanticoInicial, colorDePaleta } from '../lib/colors';
import Dexie, { type DBCore, type DexieOptions, type EntityTable, type Middleware } from 'dexie';
import { IDBFactory, IDBKeyRange as IDBKeyRangeMemoria } from 'fake-indexeddb';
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

/**
 * Los datos de Neto viven solo en memoria mientras la app está abierta: se bajan de la cuenta al entrar
 * y desaparecen al cerrarla o salir. Todas las bases de Dexie usan esta IndexedDB en memoria; la del
 * navegador solo se abre para recoger los datos que guardaban las versiones anteriores (ver
 * `datosAntiguos` en lib/sincronizacion).
 */
Dexie.dependencies.indexedDB = new IDBFactory();
Dexie.dependencies.IDBKeyRange = IDBKeyRangeMemoria;

/** Base de datos de Neto (en memoria; ver arriba). */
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

  constructor(nombre = 'neto', opciones?: DexieOptions) {
    super(nombre, opciones);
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
    // Una categoría puede tener su límite y otros de sus subcategorías en el mismo mes: la unicidad
    // (mes, categoría, subcategoría) la comprueba guardarPresupuesto.
    this.version(13).stores({ presupuestos: 'id, mes, categoriaId, [mes+categoriaId]' });
    // El servidor guarda el color tal cual; las categorías iniciales con un color por defecto de antes se ven
    // con el de la paleta actual, sin tocar los que se eligieron a mano.
    this.table('categorias').hook('reading', (c: Categoria | undefined) => {
      if (!c) return c;
      const color = colorDePaleta(c);
      return color === c.color ? c : { ...c, color };
    });
  }
}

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

// ── Cambios para sincronizar ─────────────────────────────────────────────────

/** Tabla y claves que han cambiado en una transacción terminada; «*» si se vació la tabla entera. */
export type Cambio = { tabla: NombreTabla; ids: string[] | '*' };
type Oyente = (cambios: Cambio[]) => void;
let oyente: Oyente | null = null;
/** La sincronización escucha aquí los cambios locales (no los que ella misma aplica). */
export function escucharCambios(f: Oyente | null) {
  oyente = f;
}

/** Marca una transacción como «viene del servidor» para no volver a subir lo que se acaba de bajar. */
const MARCA_REMOTA = '__netoRemoto';
export function marcarRemota(tx: unknown) {
  const idb = (tx as { idbtrans?: object } | null)?.idbtrans;
  if (idb) (idb as Record<string, boolean>)[MARCA_REMOTA] = true;
}

/**
 * Mientras no se puede guardar en la cuenta (sin conexión, o aún bajando los datos), los cambios se
 * rechazan con este mensaje. Lo que llega del servidor sí se aplica.
 */
let bloqueo: string | null = null;
export function fijarBloqueo(mensaje: string | null) {
  bloqueo = mensaje;
}
export const leerBloqueo = () => bloqueo;

const sincronizables = new Set<string>(TABLAS);
const porTransaccion = new WeakMap<object, Map<NombreTabla, Set<string> | '*'>>();

function anotar(trans: object, tabla: NombreTabla, ids: string[] | '*') {
  let mapa = porTransaccion.get(trans);
  if (!mapa) {
    mapa = new Map();
    porTransaccion.set(trans, mapa);
    // Solo se avisa cuando la transacción se confirma: si se deshace, no ha cambiado nada.
    const t = trans as IDBTransaction;
    t.addEventListener?.('complete', () => {
      const m = porTransaccion.get(trans);
      if (m && oyente) oyente([...m].map(([tabla, v]) => ({ tabla, ids: v === '*' ? '*' : [...v] })));
    });
  }
  const previo = mapa.get(tabla);
  if (ids === '*' || previo === '*') mapa.set(tabla, '*');
  else mapa.set(tabla, new Set([...(previo ?? []), ...ids]));
}

const captura: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'neto-captura',
  create(abajo) {
    return {
      ...abajo,
      table(nombre) {
        const t = abajo.table(nombre);
        if (!sincronizables.has(nombre)) return t;
        return {
          ...t,
          async mutate(req) {
            const trans = req.trans as unknown as Record<string, unknown>;
            if (bloqueo && !trans[MARCA_REMOTA]) throw new Error(bloqueo);
            const res = await t.mutate(req);
            if (oyente && !trans[MARCA_REMOTA]) {
              const tabla = nombre as NombreTabla;
              if (req.type === 'deleteRange') anotar(trans, tabla, '*');
              else if (req.type === 'delete') anotar(trans, tabla, req.keys.map(String));
              else {
                const claves = (res.results ??
                  req.keys ??
                  req.values.map((v) => (v as { id: string }).id)) as unknown[];
                anotar(trans, tabla, claves.filter((k) => k != null).map(String));
              }
            }
            return res;
          },
        };
      },
    };
  },
};

/** Datos ficticios para probar la app (también en memoria); solo existe en desarrollo, nunca en la versión publicada. */
export const demo =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(location.search).get('demo') === 'negocio';
export const db = new NetoDB(demo ? 'neto-demo-agenda' : undefined);
db.use(captura);
