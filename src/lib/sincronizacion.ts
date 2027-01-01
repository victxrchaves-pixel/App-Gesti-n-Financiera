/**
 * Los datos de la cuenta, en memoria y cifrados en el servidor.
 *
 * - Al entrar (con la clave abierta) se baja todo de «registros» y se descifra en la base en memoria.
 *   Hasta entonces no se aceptan cambios.
 * - Cada cambio se anota y se sube al momento, cifrado. Mientras el servidor no lo confirma está
 *   pendiente; si se cierra la app con algo pendiente, se avisa.
 * - Los cambios de otros dispositivos llegan por Realtime y desde un cursor (columna «actualizado»).
 *   Lo pendiente en este dispositivo gana a lo que baja.
 * - Sin conexión, Neto queda en solo lectura hasta que vuelve.
 * - Una sola vez: los datos que guardaban en el dispositivo las versiones anteriores se suben, se
 *   comprueba que están en el servidor y se borran del dispositivo (ver `recogerAntiguos`).
 */
import Dexie, { type DexieOptions, type Table } from 'dexie';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  db,
  demo,
  escucharCambios,
  fijarBloqueo,
  marcarRemota,
  NetoDB,
  TABLAS,
  type Cambio,
  type NombreTabla,
} from '../db/db';
import { cifrarRegistro, descifrarRegistro } from './claves';
import { comprobarSuscripcion, leerSuscripcion, mensajeSinAcceso, suscribirSuscripcion } from './suscripcion';
import {
  claveLocal,
  cliente,
  hayRastroDeSesion,
  cuentaSigue,
  leerEstado,
  nubeDisponible,
  suscribir as suscribirCuenta,
} from './nube';

// ── Bandeja de salida ────────────────────────────────────────────────────────

interface Pendiente {
  /** «tabla/id», o «tabla/*» si se vació la tabla entera. */
  k: string;
  tabla: NombreTabla;
  id: string;
  /** Sube con cada cambio: solo se borra si no ha cambiado mientras se subía. */
  n: number;
}
interface EstadoSync {
  id: 'estado' | 'vinculado';
  userId: string;
  /** Último «actualizado» del servidor que ya se ha aplicado aquí. */
  cursor: string | null;
}
class SyncDB extends Dexie {
  pendientes!: Table<Pendiente, string>;
  estado!: Table<EstadoSync, string>;
  constructor(opciones?: DexieOptions) {
    super('neto-sync', opciones);
    this.version(1).stores({ pendientes: 'k', estado: 'id' });
  }
}
let baseSync: SyncDB | null = null;
const sdb = () => (baseSync ??= new SyncDB());

/** Anota los cambios locales para subirlos (solo con la cuenta abierta). */
async function anotar(cambios: Cambio[]) {
  if (!activa) return;
  const filas: Pendiente[] = [];
  for (const c of cambios) {
    if (c.ids === '*') filas.push({ k: `${c.tabla}/*`, tabla: c.tabla, id: '*', n: 0 });
    else for (const id of c.ids) filas.push({ k: `${c.tabla}/${id}`, tabla: c.tabla, id, n: 0 });
  }
  if (!filas.length) return;
  await sdb().transaction('rw', sdb().pendientes, async () => {
    const previos = await sdb().pendientes.bulkGet(filas.map((f) => f.k));
    await sdb().pendientes.bulkPut(filas.map((f, i) => ({ ...f, n: (previos[i]?.n ?? 0) + 1 })));
  });
  await contarPendientes();
  programar(300);
}

async function contarPendientes() {
  const n = await sdb().pendientes.count();
  if (n !== estado.pendientes) fijar({ pendientes: n });
}

// ── Estado observable ────────────────────────────────────────────────────────

export type FaseSync = 'apagada' | 'sincronizando' | 'al-dia' | 'error' | 'elegir';
export interface EstadoSincronizacion {
  fase: FaseSync;
  /** Momento de la última sincronización completa (ISO). */
  ultima: string | null;
  error: string | null;
  /** Ya se han bajado los datos de la cuenta: se pueden ver y cambiar. */
  lista: boolean;
  /** No hay conexión con el servidor: Neto está en solo lectura. */
  sinConexion: boolean;
  /** Cambios de este dispositivo que el servidor aún no ha confirmado. */
  pendientes: number;
  /** Filas que no se han podido subir (demasiado grandes) o conflictos de numeración. */
  avisos: string[];
  /** Qué se está haciendo ahora, para contarlo en la pantalla de carga. */
  etapa: EtapaSync | null;
  /** Cuántos datos se están descifrando o guardando, si se sabe. */
  cuantos: number | null;
}
export type EtapaSync = 'cuenta' | 'anteriores' | 'bajando' | 'descifrando' | 'guardando' | 'subiendo';
// Con una sesión guardada, la app espera a la primera bajada antes de enseñar nada.
let estado: EstadoSincronizacion = {
  fase: 'apagada',
  ultima: null,
  error: null,
  lista: !(nubeDisponible && !demo && hayRastroDeSesion()),
  sinConexion: false,
  pendientes: 0,
  avisos: [],
  etapa: null,
  cuantos: null,
};
const oyentes = new Set<() => void>();
function fijar(c: Partial<EstadoSincronizacion>) {
  estado = { ...estado, ...c };
  actualizarBloqueo();
  oyentes.forEach((f) => f());
}
export const suscribirSync = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const leerSync = () => estado;

export const MENSAJE_SIN_CONEXION = 'Sin conexión: Neto está en modo lectura hasta que vuelva.';

/** Sin suscripción, el servidor no deja guardar: se sabe antes de intentarlo. */
const sinAcceso = () => {
  const s = leerSuscripcion();
  return s.cargada && !s.acceso;
};

/** Con la cuenta abierta, los cambios solo se aceptan cuando se pueden guardar en ella. */
function actualizarBloqueo() {
  if (!activa) fijarBloqueo(null);
  else if (estado.sinConexion) fijarBloqueo(MENSAJE_SIN_CONEXION);
  else if (!descargada) fijarBloqueo('Un momento: todavía se están trayendo tus datos.');
  else if (sinAcceso()) fijarBloqueo(mensajeSinAcceso());
  else fijarBloqueo(null);
}

// ── Servidor ─────────────────────────────────────────────────────────────────

interface FilaServidor {
  tabla: string;
  id: string;
  datos: string;
  borrado: boolean;
  actualizado: string;
}

const MAX_DATOS = 3_900_000;
const LOTE_FILAS = 100;
const LOTE_BYTES = 2_000_000;
const PAGINA = 1000;

/** Un error del servidor con su código de Postgres (p. ej. 42501: la regla no deja escribir). */
class ErrorServidor extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function comprobar<T>(p: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new ErrorServidor(error.message, error.code);
  return data;
}

/**
 * Todas las filas del servidor (o las cambiadas desde `desde`), en orden de «actualizado».
 *
 * Cada página sigue desde el «actualizado» de la última fila leída, no desde una posición: si otro
 * dispositivo cambia una fila mientras se baja, esa fila pasa al final y las demás no se corren (con
 * posiciones, la primera de la página siguiente se saltaría y el cursor ya no volvería a por ella).
 * Las filas con el mismo «actualizado» que la última se saltan por cuántas ya se han leído.
 */
async function bajar(c: SupabaseClient, desde: string | null): Promise<FilaServidor[]> {
  const todas: FilaServidor[] = [];
  let desdeIncluido: string | null = null;
  let saltar = 0;
  for (;;) {
    let q = c.from('registros').select('tabla,id,datos,borrado,actualizado');
    if (desdeIncluido) q = q.gte('actualizado', desdeIncluido);
    else if (desde) q = q.gt('actualizado', desde);
    const filas = await comprobar<FilaServidor[] | null>(
      q
        .order('actualizado', { ascending: true })
        .order('tabla', { ascending: true })
        .order('id', { ascending: true })
        .range(saltar, saltar + PAGINA - 1),
    );
    todas.push(...(filas ?? []));
    if (!filas || filas.length < PAGINA) return todas;
    const ultimo = filas[filas.length - 1].actualizado;
    const conElMismo = filas.filter((f) => f.actualizado === ultimo).length;
    // Si la página entera tiene el mismo «actualizado» que la anterior, se sigue sumando.
    saltar = (ultimo === desdeIncluido ? saltar : 0) + conElMismo;
    desdeIncluido = ultimo;
  }
}

/** Solo las claves (tabla e id) de lo que hay en el servidor sin borrar. */
async function clavesServidor(c: SupabaseClient, tabla?: NombreTabla): Promise<Set<string>> {
  const claves = new Set<string>();
  for (let pagina = 0; ; pagina++) {
    let q = c.from('registros').select('tabla,id').eq('borrado', false);
    if (tabla) q = q.eq('tabla', tabla);
    const filas = await comprobar<{ tabla: string; id: string }[] | null>(
      q
        .order('tabla', { ascending: true })
        .order('id', { ascending: true })
        .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1),
    );
    for (const f of filas ?? []) claves.add(`${f.tabla}/${f.id}`);
    if (!filas || filas.length < PAGINA) return claves;
  }
}

async function subirFilas(c: SupabaseClient, filas: { tabla: string; id: string; datos: string; borrado: boolean }[]) {
  let lote: typeof filas = [];
  let bytes = 0;
  const enviar = async () => {
    if (!lote.length) return;
    await comprobar(c.from('registros').upsert(lote, { onConflict: 'user_id,tabla,id' }));
    lote = [];
    bytes = 0;
  };
  for (const f of filas) {
    if (lote.length >= LOTE_FILAS || bytes + f.datos.length > LOTE_BYTES) await enviar();
    lote.push(f);
    bytes += f.datos.length;
  }
  await enviar();
}

const tablaValida = (t: string): t is NombreTabla => (TABLAS as readonly string[]).includes(t);

// ── Subir ────────────────────────────────────────────────────────────────────

async function cifrarFila(clave: CryptoKey, tabla: NombreTabla, id: string, fuente: NetoDB = db) {
  const fila = await fuente.table(tabla).get(id);
  if (fila === undefined) return { tabla, id, datos: '', borrado: true };
  return { tabla, id, datos: await cifrarRegistro(clave, tabla, id, fila), borrado: false };
}

type FilaSubida = { tabla: string; id: string; datos: string; borrado: boolean };

/** Las filas cifradas que corresponden a unos cambios anotados, leídas de `fuente`. */
async function filasDePendientes(c: SupabaseClient, clave: CryptoKey, pendientes: Pendiente[], fuente: NetoDB) {
  const filas: FilaSubida[] = [];
  const grandes: string[] = [];
  for (const p of pendientes) {
    if (!tablaValida(p.tabla)) continue;
    if (p.id === '*') {
      // Se vació la tabla: sube lo que queda y borra en el servidor lo que ya no está aquí.
      const locales = (await fuente.table(p.tabla).toCollection().primaryKeys()).map(String);
      const enServidor = await clavesServidor(c, p.tabla);
      for (const id of locales) enServidor.delete(`${p.tabla}/${id}`);
      for (const k of enServidor)
        filas.push({ tabla: p.tabla, id: k.slice(p.tabla.length + 1), datos: '', borrado: true });
      for (const id of locales) {
        const f = await cifrarFila(clave, p.tabla, id, fuente);
        if (f.datos.length > MAX_DATOS) grandes.push(`${p.tabla}/${id}`);
        else filas.push(f);
      }
    } else {
      const f = await cifrarFila(clave, p.tabla, p.id, fuente);
      if (f.datos.length > MAX_DATOS) grandes.push(p.k);
      else filas.push(f);
    }
  }
  return { filas, grandes };
}

function avisarGrandes(grandes: string[]) {
  if (grandes.length)
    fijar({
      avisos: [
        `Hay ${grandes.length} elemento(s) demasiado grandes para guardar en la cuenta (p. ej., tickets enormes).`,
      ],
    });
}

async function empujar(c: SupabaseClient, clave: CryptoKey) {
  const pendientes = await sdb().pendientes.toArray();
  if (!pendientes.length) return;
  const { filas, grandes } = await filasDePendientes(c, clave, pendientes, db);
  await subirFilas(c, filas);
  // Solo se dan por subidos los que no han vuelto a cambiar mientras tanto.
  await sdb().transaction('rw', sdb().pendientes, async () => {
    const actuales = await sdb().pendientes.bulkGet(pendientes.map((p) => p.k));
    await sdb().pendientes.bulkDelete(pendientes.filter((p, i) => actuales[i]?.n === p.n).map((p) => p.k));
  });
  await contarPendientes();
  avisarGrandes(grandes);
}

// ── Bajar y aplicar ──────────────────────────────────────────────────────────

/**
 * Filas que no pueden repetirse: dos dispositivos pueden crear a la vez dos que chocan. El índice
 * para buscarla y, si el índice no basta, qué más tiene que coincidir.
 */
type Unico = [indice: string, valor: unknown, igual?: (otra: Record<string, unknown>) => boolean];
const UNICOS: Partial<Record<NombreTabla, (f: Record<string, unknown>) => Unico | null>> = {
  // Un presupuesto por mes y categoría, y otro por cada subcategoría (el índice no la incluye).
  presupuestos: (f) => [
    '[mes+categoriaId]',
    [f.mes, f.categoriaId],
    (otra) => (otra.subcategoriaId ?? null) === (f.subcategoriaId ?? null),
  ],
  movimientos: (f) => (f.operacionId != null ? ['operacionId', f.operacionId] : null),
  pagosRegistrados: (f) => ['[origen+recurrenteId+periodoFecha]', [f.origen, f.recurrenteId, f.periodoFecha]],
  facturas: (f) => ['numero', f.numero],
};

interface Descifrada {
  tabla: NombreTabla;
  id: string;
  fila: Record<string, unknown> | null;
}

async function descifrarTodas(clave: CryptoKey, filas: FilaServidor[]): Promise<Descifrada[]> {
  const fuera: Descifrada[] = [];
  for (const f of filas) {
    if (!tablaValida(f.tabla)) continue;
    if (f.borrado || !f.datos) fuera.push({ tabla: f.tabla, id: f.id, fila: null });
    else {
      const fila = (await descifrarRegistro(clave, f.tabla, f.id, f.datos)) as Record<string, unknown>;
      fuera.push({ tabla: f.tabla, id: f.id, fila });
    }
  }
  return fuera;
}

/**
 * Aplica filas del servidor en una transacción marcada como remota (no se vuelven a subir).
 * Si una fila choca con un índice único, gana el id menor; el perdedor se borra aquí y se anota
 * su borrado para subirlo. Las facturas nunca se borran: se avisa del conflicto.
 */
async function aplicar(cambios: Descifrada[], omitir: Set<string>): Promise<string[]> {
  if (!cambios.length) return [];
  const anotarBorrado: Cambio[] = [];
  const conflictos: string[] = [];
  /** Movimientos de pagos registrados que han perdido: se borran al final, lleguen cuando lleguen. */
  const movimientosSobrantes = new Set<string>();
  await db.transaction(
    'rw',
    TABLAS.map((t) => db.table(t)),
    async (tx) => {
      marcarRemota(tx);
      for (const { tabla, id, fila } of cambios) {
        if (omitir.has(`${tabla}/${id}`) || omitir.has(`${tabla}/*`)) continue;
        const t = db.table(tabla);
        if (!fila) {
          await t.delete(id);
          continue;
        }
        const unico = UNICOS[tabla]?.(fila);
        if (unico) {
          const [indice, valor, igual] = unico;
          const otra = (await t
            .where(indice)
            .equals(valor as never)
            .filter((o: Record<string, unknown>) => o.id !== id && (!igual || igual(o)))
            .first()) as { id: string } | undefined;
          if (otra && otra.id !== id) {
            if (tabla === 'facturas') {
              conflictos.push(`Dos facturas con el número ${String(fila.numero)}: revisa la numeración.`);
              continue;
            }
            const pierdeLaQueLlega = otra.id < id;
            const perdedora = (pierdeLaQueLlega ? fila : otra) as { id: string; movimientoId?: string };
            const ganadora = (pierdeLaQueLlega ? otra : fila) as { movimientoId?: string };
            if (
              tabla === 'pagosRegistrados' &&
              perdedora.movimientoId &&
              perdedora.movimientoId !== ganadora.movimientoId
            ) {
              movimientosSobrantes.add(perdedora.movimientoId);
            }
            if (pierdeLaQueLlega) {
              // Gana la que ya está aquí: la que llega se borra también en el servidor.
              anotarBorrado.push({ tabla, ids: [id] });
              continue;
            }
            await t.delete(otra.id);
            anotarBorrado.push({ tabla, ids: [otra.id] });
          }
        }
        try {
          await t.put(fila);
        } catch {
          conflictos.push(`No se ha podido aplicar un cambio de ${tabla} que choca con otro dato.`);
        }
      }
      if (movimientosSobrantes.size) {
        await db.movimientos.bulkDelete([...movimientosSobrantes]);
        anotarBorrado.push({ tabla: 'movimientos', ids: [...movimientosSobrantes] });
      }
    },
  );
  if (anotarBorrado.length) await anotar(anotarBorrado);
  return conflictos;
}

/**
 * Lo bajado solo se aplica si la cuenta sigue abierta: si se ha salido (o entrado con otra) mientras
 * llegaba, no se deja nada en memoria.
 */
function sigueLaMisma(userId: string): boolean {
  const cuenta = leerEstado();
  return activa && cuenta.userId === userId && cuenta.desbloqueada;
}

async function tirar(c: SupabaseClient, clave: CryptoKey, userId: string) {
  const e = await sdb().estado.get('estado');
  // Margen de 10 s: una fila escrita justo antes puede tener un «actualizado» algo menor que el cursor.
  const desde = e?.cursor ? new Date(Date.parse(e.cursor) - 10_000).toISOString() : null;
  const filas = await bajar(c, desde);
  if (!filas.length) return;
  const pendientes = new Set((await sdb().pendientes.toCollection().primaryKeys()).map(String));
  const descifradas = await descifrarTodas(clave, filas);
  if (!sigueLaMisma(userId)) return;
  const conflictos = await aplicar(descifradas, pendientes);
  await sdb().estado.put({ id: 'estado', userId, cursor: filas[filas.length - 1].actualizado });
  if (conflictos.length) fijar({ avisos: conflictos });
}

// ── Bajada completa ──────────────────────────────────────────────────────────

/** Sustituye lo que hay en memoria por los datos de la cuenta. Devuelve false si se salió mientras tanto. */
async function reemplazarLocal(c: SupabaseClient, clave: CryptoKey, userId: string): Promise<boolean> {
  fijar({ etapa: 'bajando', cuantos: null });
  const filas = await bajar(c, null);
  fijar({ etapa: 'descifrando', cuantos: filas.length });
  const datos = (await descifrarTodas(clave, filas)).filter((d) => d.fila);
  if (!sigueLaMisma(userId)) return false;
  fijar({ etapa: 'guardando', cuantos: datos.length });
  await db.transaction(
    'rw',
    TABLAS.map((t) => db.table(t)),
    async (tx) => {
      marcarRemota(tx);
      for (const t of TABLAS) await db.table(t).clear();
      for (const t of TABLAS) {
        const deTabla = datos.filter((d) => d.tabla === t).map((d) => d.fila);
        if (deTabla.length) await db.table(t).bulkPut(deTabla);
      }
    },
  );
  await sdb().pendientes.clear();
  await contarPendientes();
  await sdb().estado.put({ id: 'estado', userId, cursor: filas.length ? filas[filas.length - 1].actualizado : null });
  return true;
}

/** Al salir de la cuenta: no queda nada de sus datos en memoria. */
async function olvidar() {
  descargada = false;
  antiguosRevisados = false;
  antiguos = null;
  await db.transaction(
    'rw',
    TABLAS.map((t) => db.table(t)),
    async (tx) => {
      marcarRemota(tx);
      for (const t of TABLAS) await db.table(t).clear();
    },
  );
  await sdb().pendientes.clear();
  await sdb().estado.clear();
  fijar({ pendientes: 0, avisos: [], ultima: null });
}

// ── Datos de versiones anteriores ────────────────────────────────────────────

/** Bases que las versiones anteriores guardaban en el dispositivo. */
const BASES_ANTIGUAS = ['neto', 'neto-sync', 'neto-cuenta'];
interface Antiguos {
  db: NetoDB;
  sync: SyncDB;
}
/** Los datos antiguos, abiertos mientras se pregunta cuáles usar. */
let antiguos: Antiguos | null = null;
let antiguosRevisados = false;

/** La IndexedDB del navegador (la de la app vive en memoria). */
function idbDelDispositivo(): DexieOptions | null {
  const indexedDB = globalThis.indexedDB;
  const IDBKeyRange = globalThis.IDBKeyRange;
  return indexedDB && IDBKeyRange ? { indexedDB, IDBKeyRange } : null;
}

async function abrirAntiguos(): Promise<Antiguos | null> {
  const real = idbDelDispositivo();
  if (!real?.indexedDB) return null;
  const idb = real.indexedDB as IDBFactory;
  if (typeof idb.databases === 'function') {
    const nombres = new Set((await idb.databases()).map((d) => d.name));
    if (!BASES_ANTIGUAS.some((n) => nombres.has(n))) return null;
  }
  return { db: new NetoDB('neto', real), sync: new SyncDB(real) };
}

async function borrarAntiguos(a: Antiguos) {
  await a.db.delete();
  await a.sync.delete();
  const real = idbDelDispositivo();
  if (real) await new Dexie('neto-cuenta', real).delete();
}

/** Sube los datos antiguos y comprueba que están en el servidor antes de borrarlos. */
async function subirYComprobar(c: SupabaseClient, filas: FilaSubida[]) {
  await subirFilas(c, filas);
  const enServidor = await clavesServidor(c);
  const faltan = filas.filter((f) => !f.borrado && !enServidor.has(`${f.tabla}/${f.id}`));
  if (faltan.length) throw new Error('No se han podido guardar en la cuenta todos los datos de este dispositivo.');
}

/** Todas las filas de `fuente` para sustituir con ellas lo que hay en la cuenta. */
async function filasParaSustituir(c: SupabaseClient, clave: CryptoKey, fuente: NetoDB) {
  const enServidor = await clavesServidor(c);
  const filas: FilaSubida[] = [];
  const grandes: string[] = [];
  for (const t of TABLAS) {
    for (const id of (await fuente.table(t).toCollection().primaryKeys()).map(String)) {
      enServidor.delete(`${t}/${id}`);
      const f = await cifrarFila(clave, t, id, fuente);
      if (f.datos.length <= MAX_DATOS) filas.push(f);
      else grandes.push(`${t}/${id}`);
    }
  }
  for (const k of enServidor) {
    const [tabla, ...resto] = k.split('/');
    filas.push({ tabla, id: resto.join('/'), datos: '', borrado: true });
  }
  avisarGrandes(grandes);
  return filas;
}

/**
 * Antes de la primera bajada, recoge lo que las versiones anteriores dejaron en el dispositivo:
 * - vinculado a esta cuenta: sube lo que no llegó a subirse;
 * - nunca vinculado: si la cuenta está vacía se sube todo; si no, se pregunta (fase «elegir»);
 * - vinculado a otra cuenta: no se toca.
 * Lo subido se comprueba en el servidor y después se borra del dispositivo.
 * Devuelve false mientras se espera la respuesta.
 */
async function recogerAntiguos(c: SupabaseClient, clave: CryptoKey, userId: string): Promise<boolean> {
  const a = await abrirAntiguos();
  if (!a) return true;
  const ajustes = await a.db.ajustes.get('ajustes');
  if (!ajustes?.inicioCompletado) {
    await borrarAntiguos(a);
    return true;
  }
  const vinculo = await a.sync.estado.get('vinculado');
  if (vinculo) {
    if (vinculo.userId !== userId) {
      a.db.close();
      a.sync.close();
      return true;
    }
    const { filas, grandes } = await filasDePendientes(c, clave, await a.sync.pendientes.toArray(), a.db);
    avisarGrandes(grandes);
    await subirYComprobar(c, filas);
    await borrarAntiguos(a);
    return true;
  }
  if ((await clavesServidor(c)).size > 0) {
    antiguos = a;
    fijar({ fase: 'elegir', lista: false });
    return false;
  }
  await subirYComprobar(c, await filasParaSustituir(c, clave, a.db));
  await borrarAntiguos(a);
  return true;
}

/** Respuesta a «¿qué datos quieres usar?»: los de la cuenta, o los que había en este dispositivo. */
export async function elegirDatos(cuales: 'cuenta' | 'dispositivo') {
  const ctx = await contexto();
  const a = antiguos;
  if (!ctx || !a) return;
  fijar({ fase: 'sincronizando', error: null });
  try {
    if (cuales === 'dispositivo') await subirYComprobar(ctx.c, await filasParaSustituir(ctx.c, ctx.clave, a.db));
    await borrarAntiguos(a);
    antiguos = null;
    antiguosRevisados = true;
  } catch (e) {
    fijar({ fase: 'elegir', error: mensaje(e) });
    return;
  }
  await ciclo();
}

// ── Ciclo ────────────────────────────────────────────────────────────────────

async function contexto() {
  const { userId, desbloqueada } = leerEstado();
  if (!userId || !desbloqueada) return null;
  const clave = await claveLocal();
  if (!clave) return null;
  return { c: await cliente(), clave, userId };
}

let activa = false;
/** Ya se han bajado los datos de la cuenta en esta sesión. */
let descargada = false;
let enCurso: Promise<void> | null = null;
let otraVez = false;

/** Una vuelta completa: recoger los datos antiguos y bajar la primera vez, después bajar y subir. Nunca hay dos a la vez. */
export function ciclo(): Promise<void> {
  if (enCurso) {
    otraVez = true;
    return enCurso;
  }
  enCurso = (async () => {
    try {
      do {
        otraVez = false;
        await unaVuelta();
      } while (otraVez && activa);
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}

const ESPERAS = [3_000, 10_000, 30_000, 60_000];
let fallos = 0;

/** La última vez que se comprobó que la cuenta sigue existiendo (ver `cuentaSigue`). */
let comprobadaEn = 0;
const COMPROBAR_CADA = 60_000;

async function unaVuelta() {
  if (!activa || estado.fase === 'elegir') return;
  const ctx = await contexto();
  if (!ctx) return;
  fijar({ fase: 'sincronizando' });
  try {
    if (Date.now() - comprobadaEn > COMPROBAR_CADA) {
      if (!descargada) fijar({ etapa: 'cuenta', cuantos: null });
      if (!(await cuentaSigue())) return;
      comprobadaEn = Date.now();
    }
    if (!antiguosRevisados) {
      if (!descargada) fijar({ etapa: 'anteriores', cuantos: null });
      if (!(await recogerAntiguos(ctx.c, ctx.clave, ctx.userId))) return;
      antiguosRevisados = true;
    }
    if (!descargada) {
      if (!(await reemplazarLocal(ctx.c, ctx.clave, ctx.userId))) return;
      descargada = true;
    } else await tirar(ctx.c, ctx.clave, ctx.userId);
    // Sin suscripción no se sube: lo pendiente espera a que vuelva (ver `iniciarSincronizacion`).
    if (!sinAcceso()) await empujar(ctx.c, ctx.clave);
    fallos = 0;
    fijar({
      fase: 'al-dia',
      etapa: null,
      cuantos: null,
      error: null,
      ultima: new Date().toISOString(),
      lista: true,
      sinConexion: false,
    });
  } catch (e) {
    // La regla del servidor no deja guardar (42501): la suscripción ha terminado. No se reintenta
    // sin parar; se vuelve a subir cuando haya acceso.
    if (e instanceof ErrorServidor && e.code === '42501' && !(await comprobarSuscripcion())) {
      fijar({ fase: 'error', error: mensajeSinAcceso(), lista: descargada, sinConexion: false });
      return;
    }
    // Un guardado rechazado puede ser que la cuenta se borró en otro dispositivo: entonces se sale.
    if (!esDeRed(e) && !(await cuentaSigue().catch(() => true))) return;
    fijar({ fase: 'error', etapa: null, cuantos: null, error: mensaje(e), lista: descargada, sinConexion: esDeRed(e) });
    // Se reintenta solo, cada vez con más calma.
    programar(ESPERAS[Math.min(fallos++, ESPERAS.length - 1)]);
  }
}

function esDeRed(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const texto = e instanceof Error ? e.message : String(e);
  return /fetch|network|load failed|conexi/i.test(texto);
}

function mensaje(e: unknown): string {
  if (esDeRed(e)) return 'Sin conexión con el servidor. Se reintentará sola.';
  const texto = e instanceof Error ? e.message : String(e);
  if (/decrypt|operation-specific|OperationError/i.test(texto))
    return 'No se han podido descifrar algunos datos de la cuenta. Vuelve a escribir tu contraseña.';
  if (/dispositivo/.test(texto)) return texto;
  return 'No se ha podido guardar en la cuenta. Se reintentará sola.';
}

let temporizador: ReturnType<typeof setTimeout> | null = null;
function programar(ms: number) {
  if (!activa) return;
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(() => {
    temporizador = null;
    void ciclo();
  }, ms);
}

// ── Arrancar y parar ─────────────────────────────────────────────────────────

let canal: RealtimeChannel | null = null;
let intervalo: ReturnType<typeof setInterval> | null = null;
const alVolver = () => programar(300);
const alPerderRed = () => {
  if (activa) fijar({ sinConexion: true, error: MENSAJE_SIN_CONEXION });
};
const alVisible = () => {
  if (document.visibilityState === 'visible') programar(300);
};
/** Si se cierra con cambios sin guardar en la cuenta, el navegador pregunta antes. */
const alCerrar = (e: BeforeUnloadEvent) => {
  if (estado.pendientes > 0) e.preventDefault();
};

async function arrancar() {
  if (activa) return;
  activa = true;
  const userId = leerEstado().userId;
  // Hasta tener los datos de la cuenta, la app espera y no acepta cambios.
  fijar({ fase: 'sincronizando', lista: descargada });
  if (typeof window !== 'undefined') {
    window.addEventListener('online', alVolver);
    window.addEventListener('offline', alPerderRed);
    window.addEventListener('focus', alVolver);
    window.addEventListener('beforeunload', alCerrar);
    document.addEventListener('visibilitychange', alVisible);
  }
  intervalo = setInterval(() => void ciclo(), 5 * 60_000);
  void ciclo();
  try {
    const c = await cliente();
    if (!activa || !userId) return;
    canal = c
      .channel(`registros-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'registros', filter: `user_id=eq.${userId}` },
        () => programar(800),
      )
      .subscribe();
  } catch {
    // Sin tiempo real: sigue al día al volver a la app y cada 5 minutos.
  }
}

function parar() {
  if (!activa) {
    if (!estado.lista) fijar({ lista: true });
    return;
  }
  activa = false;
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  if (intervalo) clearInterval(intervalo);
  intervalo = null;
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', alVolver);
    window.removeEventListener('offline', alPerderRed);
    window.removeEventListener('focus', alVolver);
    window.removeEventListener('beforeunload', alCerrar);
    document.removeEventListener('visibilitychange', alVisible);
  }
  const ch = canal;
  canal = null;
  if (ch) void cliente().then((c) => c.removeChannel(ch));
  fijar({ fase: 'apagada', error: null, lista: true, sinConexion: false });
}

let iniciada = false;
let usuarioActivo: string | null = null;
/** Se llama una vez al cargar la app: escucha los cambios locales y la sesión. */
export function iniciarSincronizacion() {
  if (iniciada || demo || !nubeDisponible) return;
  iniciada = true;
  escucharCambios((cambios) => void anotar(cambios));
  // Al empezar o renovar la suscripción se desbloquea y se sube lo que esperaba.
  let conAcceso = leerSuscripcion().acceso;
  suscribirSuscripcion(() => {
    actualizarBloqueo();
    const ahora = leerSuscripcion().acceso;
    if (ahora && !conAcceso && activa) void ciclo();
    conAcceso = ahora;
  });
  const revisar = () => {
    const { listo, userId, desbloqueada } = leerEstado();
    if (userId && desbloqueada) {
      // Otra cuenta en la misma sesión de la app: nada de la anterior se queda en memoria.
      if (usuarioActivo && usuarioActivo !== userId) {
        parar();
        void olvidar().then(arrancar);
      } else void arrancar();
      usuarioActivo = userId;
    } else if (listo) {
      parar();
      if (usuarioActivo) void olvidar();
      usuarioActivo = null;
    }
  };
  suscribirCuenta(revisar);
  revisar();
}

/** Fuerza una vuelta ahora (botón «Sincronizar ahora»). */
export const sincronizarAhora = () => ciclo();

/** Solo para tests. */
export const _pruebas = { arrancar, parar, olvidar, sdb };
