/**
 * Sincronización cifrada entre dispositivos.
 *
 * Cada fila local se sube cifrada a «registros» (tabla, id, datos). El servidor solo ve texto cifrado.
 * - Los cambios locales se anotan en una bandeja de salida («neto-sync») y se suben en cuanto se puede.
 * - Los cambios de otros dispositivos se bajan desde un cursor (columna «actualizado») y llegan en
 *   directo por Realtime. Lo pendiente en este dispositivo gana a lo que baja.
 * - La primera vez que se vincula un dispositivo se decide qué datos mandan (ver `vincular`).
 */
import Dexie, { type Table } from 'dexie';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { db, demo, escucharCambios, marcarRemota, TABLAS, type Cambio, type NombreTabla } from '../db/db';
import { cifrarRegistro, descifrarRegistro } from './claves';
import {
  claveLocal,
  cliente,
  hayRastroDeSesion,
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
  constructor() {
    super('neto-sync');
    this.version(1).stores({ pendientes: 'k', estado: 'id' });
  }
}
let baseSync: SyncDB | null = null;
const sdb = () => (baseSync ??= new SyncDB());

/** Este dispositivo se ha vinculado alguna vez a una cuenta: desde entonces se anotan sus cambios. */
let vinculado: Promise<boolean> | null = null;
const vinculadoAlgunaVez = () =>
  (vinculado ??= sdb()
    .estado.get('vinculado')
    .then((v) => !!v)
    .catch(() => false));

/** Anota los cambios locales (solo si este dispositivo se ha vinculado alguna vez a una cuenta). */
async function anotar(cambios: Cambio[]) {
  if (!(await vinculadoAlgunaVez())) return;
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
  programar(1500);
}

// ── Estado observable ────────────────────────────────────────────────────────

export type FaseSync = 'apagada' | 'sincronizando' | 'al-dia' | 'error' | 'elegir';
export interface EstadoSincronizacion {
  fase: FaseSync;
  /** Momento de la última sincronización completa (ISO). */
  ultima: string | null;
  error: string | null;
  /** Ya se ha hecho la primera bajada o vinculación: los procesos automáticos pueden generar datos. */
  lista: boolean;
  /** Filas que no se han podido subir (demasiado grandes) o conflictos de numeración. */
  avisos: string[];
}
// Con una sesión guardada, los procesos automáticos esperan a la primera bajada para no duplicar datos.
let estado: EstadoSincronizacion = {
  fase: 'apagada',
  ultima: null,
  error: null,
  lista: !(nubeDisponible && !demo && hayRastroDeSesion()),
  avisos: [],
};
const oyentes = new Set<() => void>();
function fijar(c: Partial<EstadoSincronizacion>) {
  estado = { ...estado, ...c };
  oyentes.forEach((f) => f());
}
export const suscribirSync = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const leerSync = () => estado;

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

async function comprobar<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

/** Todas las filas del servidor (o las cambiadas desde `desde`), en orden de «actualizado». */
async function bajar(c: SupabaseClient, desde: string | null): Promise<FilaServidor[]> {
  const todas: FilaServidor[] = [];
  for (let pagina = 0; ; pagina++) {
    let q = c.from('registros').select('tabla,id,datos,borrado,actualizado');
    if (desde) q = q.gt('actualizado', desde);
    const filas = await comprobar<FilaServidor[] | null>(
      q
        .order('actualizado', { ascending: true })
        .order('tabla', { ascending: true })
        .order('id', { ascending: true })
        .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1),
    );
    todas.push(...(filas ?? []));
    if (!filas || filas.length < PAGINA) return todas;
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

async function cifrarFila(clave: CryptoKey, tabla: NombreTabla, id: string) {
  const fila = await db.table(tabla).get(id);
  if (fila === undefined) return { tabla, id, datos: '', borrado: true };
  return { tabla, id, datos: await cifrarRegistro(clave, tabla, id, fila), borrado: false };
}

async function empujar(c: SupabaseClient, clave: CryptoKey) {
  const pendientes = await sdb().pendientes.toArray();
  if (!pendientes.length) return;
  const filas: { tabla: string; id: string; datos: string; borrado: boolean }[] = [];
  const grandes: string[] = [];
  const hechos = new Map<string, number>();
  for (const p of pendientes) {
    if (!tablaValida(p.tabla)) {
      hechos.set(p.k, p.n);
      continue;
    }
    if (p.id === '*') {
      // Se vació la tabla: sube lo que queda y borra en el servidor lo que ya no está aquí.
      const locales = (await db.table(p.tabla).toCollection().primaryKeys()).map(String);
      const enServidor = await clavesServidor(c, p.tabla);
      for (const id of locales) enServidor.delete(`${p.tabla}/${id}`);
      for (const k of enServidor)
        filas.push({ tabla: p.tabla, id: k.slice(p.tabla.length + 1), datos: '', borrado: true });
      for (const id of locales) filas.push(await cifrarFila(clave, p.tabla, id));
    } else {
      const f = await cifrarFila(clave, p.tabla, p.id);
      if (f.datos.length > MAX_DATOS) grandes.push(p.k);
      else filas.push(f);
    }
    hechos.set(p.k, p.n);
  }
  await subirFilas(c, filas);
  await sdb().transaction('rw', sdb().pendientes, async () => {
    const actuales = await sdb().pendientes.bulkGet([...hechos.keys()]);
    const borrar = [...hechos].filter(([, n], i) => actuales[i]?.n === n).map(([k]) => k);
    await sdb().pendientes.bulkDelete(borrar);
  });
  if (grandes.length) {
    fijar({
      avisos: [`Hay ${grandes.length} elemento(s) demasiado grandes para sincronizar (p. ej., tickets enormes).`],
    });
  }
}

// ── Bajar y aplicar ──────────────────────────────────────────────────────────

/** Índices únicos de cada tabla: dos dispositivos pueden crear a la vez filas que chocan. */
const UNICOS: Partial<Record<NombreTabla, (f: Record<string, unknown>) => [string, unknown] | null>> = {
  presupuestos: (f) => ['[mes+categoriaId]', [f.mes, f.categoriaId]],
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
          const otra = (await t
            .where(unico[0])
            .equals(unico[1] as never)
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

async function tirar(c: SupabaseClient, clave: CryptoKey, userId: string) {
  const e = await sdb().estado.get('estado');
  // Margen de 10 s: una fila escrita justo antes puede tener un «actualizado» algo menor que el cursor.
  const desde = e?.cursor ? new Date(Date.parse(e.cursor) - 10_000).toISOString() : null;
  const filas = await bajar(c, desde);
  if (!filas.length) return;
  const pendientes = new Set((await sdb().pendientes.toCollection().primaryKeys()).map(String));
  const conflictos = await aplicar(await descifrarTodas(clave, filas), pendientes);
  await sdb().estado.put({ id: 'estado', userId, cursor: filas[filas.length - 1].actualizado });
  if (conflictos.length) fijar({ avisos: conflictos });
}

// ── Primera vinculación ──────────────────────────────────────────────────────

const tieneDatosLocales = async () => !!(await db.ajustes.get('ajustes'))?.inicioCompletado;

/** Sustituye los datos de este dispositivo por los de la cuenta. */
async function reemplazarLocal(c: SupabaseClient, clave: CryptoKey, userId: string) {
  const filas = await bajar(c, null);
  const datos = (await descifrarTodas(clave, filas)).filter((d) => d.fila);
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
  await sdb().estado.put({ id: 'estado', userId, cursor: filas.length ? filas[filas.length - 1].actualizado : null });
}

/** Sustituye lo guardado en la cuenta por los datos de este dispositivo. */
async function reemplazarServidor(c: SupabaseClient, clave: CryptoKey, userId: string) {
  // El cursor se toma antes: lo que se suba ahora se volverá a bajar, pero es idéntico.
  const enServidor = await clavesServidor(c);
  const filas: { tabla: string; id: string; datos: string; borrado: boolean }[] = [];
  for (const t of TABLAS) {
    for (const id of (await db.table(t).toCollection().primaryKeys()).map(String)) {
      enServidor.delete(`${t}/${id}`);
      const f = await cifrarFila(clave, t, id);
      if (f.datos.length <= MAX_DATOS) filas.push(f);
    }
  }
  for (const k of enServidor) {
    const [tabla, ...resto] = k.split('/');
    filas.push({ tabla, id: resto.join('/'), datos: '', borrado: true });
  }
  await subirFilas(c, filas);
  await sdb().pendientes.clear();
  await sdb().estado.put({ id: 'estado', userId, cursor: await ultimoActualizado(c) });
}

/** El «actualizado» más reciente del servidor, para no volver a bajar lo que se acaba de subir. */
async function ultimoActualizado(c: SupabaseClient): Promise<string | null> {
  const filas = await comprobar<{ actualizado: string }[] | null>(
    c.from('registros').select('actualizado').order('actualizado', { ascending: false }).range(0, 0),
  );
  return filas?.[0]?.actualizado ?? null;
}

async function marcarVinculado(userId: string) {
  await sdb().estado.put({ id: 'vinculado', userId, cursor: null });
  vinculado = Promise.resolve(true);
}

/**
 * Decide qué hacer la primera vez que este dispositivo entra en la cuenta:
 * - nada en ningún lado: listo;  - solo aquí: se sube;  - solo en la cuenta: se baja;
 * - en los dos: se pregunta (fase «elegir»).
 */
async function vincular(c: SupabaseClient, clave: CryptoKey, userId: string): Promise<boolean> {
  const local = await tieneDatosLocales();
  const remoto = (await clavesServidor(c)).size > 0;
  if (local && remoto) {
    fijar({ fase: 'elegir', lista: false });
    return false;
  }
  await marcarVinculado(userId);
  if (remoto) await reemplazarLocal(c, clave, userId);
  else if (local) await reemplazarServidor(c, clave, userId);
  else {
    await sdb().pendientes.clear();
    await sdb().estado.put({ id: 'estado', userId, cursor: await ultimoActualizado(c) });
  }
  return true;
}

/** Respuesta a la pregunta de la primera vinculación. */
export async function elegirDatos(cuales: 'cuenta' | 'dispositivo') {
  const ctx = await contexto();
  if (!ctx) return;
  fijar({ fase: 'sincronizando', error: null });
  try {
    await marcarVinculado(ctx.userId);
    if (cuales === 'cuenta') await reemplazarLocal(ctx.c, ctx.clave, ctx.userId);
    else await reemplazarServidor(ctx.c, ctx.clave, ctx.userId);
    fijar({ lista: true });
    await ciclo();
  } catch (e) {
    fijar({ fase: 'elegir', error: mensaje(e) });
  }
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
let enCurso: Promise<void> | null = null;
let otraVez = false;

/** Una vuelta completa: vincular si hace falta, bajar y subir. Nunca hay dos a la vez. */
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

async function unaVuelta() {
  if (!activa || estado.fase === 'elegir') return;
  const ctx = await contexto();
  if (!ctx) return;
  fijar({ fase: 'sincronizando' });
  try {
    const e = await sdb().estado.get('estado');
    if (!e || e.userId !== ctx.userId || !(await vinculadoAlgunaVez())) {
      if (e && e.userId !== ctx.userId) await sdb().pendientes.clear();
      if (!(await vincular(ctx.c, ctx.clave, ctx.userId))) return;
    } else {
      await tirar(ctx.c, ctx.clave, ctx.userId);
    }
    await empujar(ctx.c, ctx.clave);
    fijar({ fase: 'al-dia', error: null, ultima: new Date().toISOString(), lista: true });
  } catch (e) {
    fijar({ fase: 'error', error: mensaje(e), lista: true });
  }
}

function mensaje(e: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sin conexión. Se sincronizará al volver.';
  const texto = e instanceof Error ? e.message : String(e);
  if (/fetch|network/i.test(texto)) return 'No hay conexión con el servidor. Se reintentará sola.';
  if (/decrypt|operation-specific|OperationError/i.test(texto))
    return 'No se han podido descifrar algunos datos de la cuenta. Vuelve a escribir tu contraseña.';
  return 'No se ha podido sincronizar. Se reintentará sola.';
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
const alVisible = () => {
  if (document.visibilityState === 'visible') programar(300);
};

async function arrancar() {
  if (activa) return;
  activa = true;
  const e = await sdb().estado.get('estado');
  const userId = leerEstado().userId;
  // Hasta la primera vuelta, los procesos automáticos esperan para no crear duplicados.
  fijar({ fase: 'sincronizando', lista: !!e && e.userId === userId && (await vinculadoAlgunaVez()) });
  if (typeof window !== 'undefined') {
    window.addEventListener('online', alVolver);
    window.addEventListener('focus', alVolver);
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
    // Sin tiempo real: sigue sincronizando al volver a la app y cada 5 minutos.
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
    window.removeEventListener('focus', alVolver);
    document.removeEventListener('visibilitychange', alVisible);
  }
  const ch = canal;
  canal = null;
  if (ch) void cliente().then((c) => c.removeChannel(ch));
  fijar({ fase: 'apagada', error: null, lista: true });
}

let iniciada = false;
/** Se llama una vez al cargar la app: escucha los cambios locales y la sesión. */
export function iniciarSincronizacion() {
  if (iniciada || demo || !nubeDisponible) return;
  iniciada = true;
  escucharCambios((cambios) => void anotar(cambios));
  const revisar = () => {
    const { listo, userId, desbloqueada } = leerEstado();
    if (userId && desbloqueada) void arrancar();
    else if (listo) parar();
  };
  suscribirCuenta(revisar);
  revisar();
}

/** Fuerza una vuelta ahora (botón «Sincronizar ahora»). */
export const sincronizarAhora = () => ciclo();

/** Solo para tests. */
export const _pruebas = { arrancar, parar, sdb };
