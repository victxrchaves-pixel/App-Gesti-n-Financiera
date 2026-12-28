/**
 * Cuenta de Neto en Supabase: sesión con Google o por código de email, y clave de cifrado del usuario.
 *
 * El cliente de Supabase se carga solo cuando hace falta, para que quien no usa cuenta no lo descargue.
 * La clave de datos se guarda en este dispositivo como CryptoKey no exportable (IndexedDB «neto-cuenta»).
 */
import Dexie, { type Table } from 'dexie';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config/neto.config';
import {
  claveNoExportable,
  desenvolverClave,
  envolverClave,
  generarClaveDatos,
  generarCodigoRecuperacion,
  normalizarCodigo,
} from './claves';
import { esAppIOS, esEscritorio } from './platform';
import { todayISO } from './dates';

const demo =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(location.search).get('demo') === 'negocio';
/** Sin cuenta en la demo (solo en desarrollo, para probar) ni fuera del navegador. */
export const nubeDisponible = typeof window !== 'undefined' && !demo && !!config.nube.url;
const CLAVE_SESION = 'neto-cuenta';
/**
 * En la web, Google vuelve a la misma dirección. La app de iPhone entra con la hoja de inicio de sesión
 * del sistema y vuelve a «es.neto.app://auth». La del ordenador abre el navegador y vuelve a una
 * dirección local que escucha la propia app (ver `vuelta` en src-tauri/src/lib.rs).
 */
export const conGoogle: boolean = nubeDisponible && config.nube.entrarConGoogle;
/** Esquema propio de la app de iPhone. Supabase solo devuelve a direcciones de su lista permitida. */
const ESQUEMA_APP = 'es.neto.app';
const VUELTA_APP = `${ESQUEMA_APP}://auth`;
/** Lo que dice el botón de Google mientras espera: en el ordenador la persona sigue en el navegador. */
export const textoEsperandoGoogle = esEscritorio() && !esAppIOS() ? 'Sigue en el navegador…' : 'Abriendo Google…';
export const conEmail: boolean = nubeDisponible && config.nube.entrarConEmail;
/** Hay al menos una forma de entrar en este dispositivo. */
export const puedeEntrar = conGoogle || conEmail;

class CuentaDB extends Dexie {
  clave!: Table<{ id: 'datos'; userId: string; clave: CryptoKey }, string>;
  constructor() {
    super('neto-cuenta');
    this.version(1).stores({ clave: 'id' });
  }
}
let baseLocal: CuentaDB | null = null;
const local = () => (baseLocal ??= new CuentaDB());

let vueltas: number = config.nube.iteraciones;
let promesa: Promise<SupabaseClient> | null = null;

/** Solo para tests: cliente simulado y menos vueltas de PBKDF2. */
export function configurarPruebas(p: { cliente: SupabaseClient; iteraciones: number }) {
  promesa = Promise.resolve(p.cliente);
  vueltas = p.iteraciones;
}

export function cliente(): Promise<SupabaseClient> {
  if (!promesa) {
    if (!nubeDisponible) return Promise.reject(new Error('La cuenta no está disponible aquí.'));
    promesa = import('@supabase/supabase-js').then(({ createClient }) => {
      const c = createClient(config.nube.url, config.nube.clavePublica, {
        auth: {
          flowType: 'pkce',
          storageKey: CLAVE_SESION,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      c.auth.onAuthStateChange((_evento, sesion) => {
        // Fuera del callback: Supabase pide no esperar otras llamadas dentro de él.
        setTimeout(() => void actualizar(sesion), 0);
      });
      return c;
    });
  }
  return promesa;
}

/** Volvemos de Google o del enlace del email: con «?code=…» o con el error del intento. */
const vueltaEnUrl = () => {
  if (typeof location === 'undefined') return false;
  const q = new URLSearchParams(location.search);
  return q.has('code') || q.has('error_description');
};

/** ¿Hay una sesión guardada o volvemos de Google o del enlace del email? Si no, no hace falta cargar Supabase. */
export function hayRastroDeSesion(): boolean {
  try {
    return !!localStorage.getItem(CLAVE_SESION) || vueltaEnUrl();
  } catch {
    return false;
  }
}

// ── Estado observable ────────────────────────────────────────────────────────

export interface EstadoCuenta {
  /** Ya sabemos si hay sesión. */
  listo: boolean;
  email: string | null;
  /** Nombre de la cuenta de Google, si lo hay (para no volver a preguntarlo). */
  nombre: string | null;
  /** Foto de la cuenta de Google (https), si la hay. */
  foto: string | null;
  userId: string | null;
  /** La clave de datos está en este dispositivo. */
  desbloqueada: boolean;
  /** Error al volver de Google o del enlace del email (p. ej., abierto en otro navegador). */
  errorEnlace: string | null;
  /** Se acaba de entrar con Google o con el enlace del email: hay que seguir con la frase. */
  vieneDelEnlace: boolean;
}

let estado: EstadoCuenta = {
  listo: !nubeDisponible || !hayRastroDeSesion(),
  email: null,
  nombre: null,
  foto: null,
  userId: null,
  desbloqueada: false,
  errorEnlace: null,
  vieneDelEnlace: false,
};
const oyentes = new Set<() => void>();
function fijar(cambios: Partial<EstadoCuenta>) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((f) => f());
}
export const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const leerEstado = () => estado;

async function actualizar(sesion: Session | null) {
  const userId = sesion?.user.id ?? null;
  let desbloqueada = false;
  if (userId) {
    const guardada = await local().clave.get('datos');
    desbloqueada = guardada?.userId === userId;
  }
  const meta = (sesion?.user.user_metadata ?? {}) as Record<string, unknown>;
  const nombre = [meta.full_name, meta.name].find((n): n is string => typeof n === 'string' && !!n.trim()) ?? null;
  const foto =
    [meta.avatar_url, meta.picture].find((f): f is string => typeof f === 'string' && f.startsWith('https://')) ?? null;
  fijar({ listo: true, email: sesion?.user.email ?? null, nombre, foto, userId, desbloqueada });
}

let iniciado: Promise<void> | null = null;
/** Recupera la sesión guardada o la de la vuelta desde Google o el email. Se puede llamar varias veces. */
export function iniciar(): Promise<void> {
  if (!nubeDisponible || !hayRastroDeSesion()) {
    if (!estado.listo) fijar({ listo: true });
    return Promise.resolve();
  }
  return (iniciado ??= (async () => {
    const venia = vueltaEnUrl();
    try {
      const c = await cliente();
      const { error } = await c.auth.initialize();
      const { data } = await c.auth.getSession();
      if (venia) {
        // Quita «?code=…» (o el error) de la dirección. El alta sigue donde esté la persona.
        history.replaceState(null, '', location.pathname + location.hash);
        fijar({ errorEnlace: error ? traducir(error) : null, vieneDelEnlace: !error && !!data.session });
      }
      await actualizar(data.session);
    } catch (e) {
      fijar({ listo: true, errorEnlace: venia ? traducir(e) : null });
    }
  })());
}

export function olvidarAvisoDelEnlace() {
  fijar({ errorEnlace: null, vieneDelEnlace: false });
}

// ── Errores en castellano ────────────────────────────────────────────────────

export function traducir(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number; name?: string };
  const m = (err?.message ?? '').toLowerCase();
  const code = err?.code ?? '';
  if (err?.status === 429 || code.includes('rate_limit') || m.includes('rate limit') || m.includes('security purposes'))
    return 'Has pedido demasiados códigos seguidos. Espera unos minutos y vuelve a intentarlo.';
  if (code === 'otp_expired' || m.includes('expired') || m.includes('token has expired or is invalid'))
    return 'El código no es correcto o ha caducado. Revisa el último email o pide uno nuevo.';
  if (code === 'email_address_not_authorized' || m.includes('not authorized'))
    return 'Ahora mismo Neto no puede enviar emails a esta dirección. Prueba más tarde.';
  if (code === 'email_address_invalid' || m.includes('invalid format') || m.includes('validate email'))
    return 'Revisa el email: no parece válido.';
  if (m.includes('code verifier') || code === 'bad_code_verifier' || code === 'flow_state_not_found')
    return 'Abre el enlace en el mismo navegador donde pediste el código, o escribe el código de 6 cifras.';
  if (m.includes('provider is not enabled') || m.includes('unsupported provider'))
    return 'Entrar con Google no está activado todavía.';
  if (code === 'access_denied' || m.includes('access_denied') || m.includes('access denied'))
    return 'Has cancelado la entrada con Google.';
  if (m.includes('error sending')) return 'No hemos podido enviar el email. Inténtalo de nuevo en unos minutos.';
  if (m.includes('frase incorrecta')) return 'La contraseña no es correcta.';
  if (err?.name === 'TypeError' || m.includes('failed to fetch') || m.includes('network'))
    return 'No hay conexión con el servidor. Comprueba tu conexión e inténtalo de nuevo.';
  return 'No se ha podido completar. Inténtalo de nuevo.';
}

async function comprobar<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(traducir(error));
  return data;
}

// ── Entrar ───────────────────────────────────────────────────────────────────

export function emailValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Cómo acaba entrarConGoogle: «fuera» si la página se va a Google (web), «dentro» si ya hay sesión
 * (apps de iPhone y del ordenador) y «cancelado» si la persona cerró la hoja de Google o no terminó.
 */
export type ResultadoGoogle = 'fuera' | 'dentro' | 'cancelado';

/**
 * En la web sale a Google y vuelve a esta misma dirección con «?code=…», que recoge iniciar().
 * En la app de iPhone abre la hoja de inicio de sesión del sistema y abre la sesión sin salir.
 * Si la cuenta no existe, se crea.
 */
export async function entrarConGoogle(): Promise<ResultadoGoogle> {
  const c = await cliente();
  if (esAppIOS()) return entrarConGoogleEnApp(c);
  if (esEscritorio()) return entrarConGoogleEnOrdenador(c);
  const { error } = await c.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error(traducir(error));
  return 'fuera';
}

async function entrarConGoogleEnApp(c: SupabaseClient): Promise<ResultadoGoogle> {
  const { data, error } = await c.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: VUELTA_APP, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) throw new Error(traducir(error));
  const { invoke } = await import('@tauri-apps/api/core');
  const { url } = await invoke<{ url: string | null }>('plugin:acceso|autenticar', {
    url: data.url,
    esquema: ESQUEMA_APP,
  });
  if (!url) return 'cancelado';
  return terminarConGoogle(c, new URL(url).searchParams);
}

/** En el ordenador: Google se abre en el navegador, que vuelve a la app por una dirección local. */
async function entrarConGoogleEnOrdenador(c: SupabaseClient): Promise<ResultadoGoogle> {
  const { invoke } = await import('@tauri-apps/api/core');
  const puerto = await invoke<number>('preparar_vuelta');
  const { data, error } = await c.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `http://127.0.0.1:${puerto}/auth`,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data.url) throw new Error(traducir(error));
  const ruta = await invoke<string | null>('esperar_vuelta', { url: data.url });
  if (!ruta) return 'cancelado';
  return terminarConGoogle(c, new URL(ruta, 'http://127.0.0.1').searchParams);
}

/** Lo común al volver de Google en las apps: el error, o el código que se canjea por la sesión. */
async function terminarConGoogle(c: SupabaseClient, q: URLSearchParams): Promise<ResultadoGoogle> {
  const fallo = q.get('error_description') ?? q.get('error');
  if (fallo) throw new Error(traducir({ message: fallo, code: q.get('error_code') ?? q.get('error') ?? '' }));
  const codigo = q.get('code');
  if (!codigo) throw new Error(traducir(null));
  // El verificador PKCE se guardó en este mismo dispositivo al pedir la dirección de Google.
  const { data: sesion, error: errorSesion } = await c.auth.exchangeCodeForSession(codigo);
  if (errorSesion) throw new Error(traducir(errorSesion));
  await actualizar(sesion.session);
  return 'dentro';
}

/** Tras entrar con Google sin salir de la app: que se abra el paso de la contraseña, como al volver en la web. */
export function seguirTrasGoogle() {
  fijar({ vieneDelEnlace: true, errorEnlace: null });
}

/** Envía el código (y el enlace) al email. Si la cuenta no existe, se crea. */
export async function enviarCodigo(email: string) {
  const c = await cliente();
  await comprobar(
    c.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname },
    }),
  );
}

export async function verificarCodigo(email: string, codigo: string) {
  const c = await cliente();
  const data = await comprobar(
    c.auth.verifyOtp({ email: email.trim().toLowerCase(), token: codigo.replace(/\D/g, ''), type: 'email' }),
  );
  await actualizar(data.session);
}

// ── Clave de cifrado ─────────────────────────────────────────────────────────

interface FilaClaves {
  sal: string;
  clave_con_frase: string;
  sal_recuperacion: string;
  clave_con_recuperacion: string;
}

async function usuario() {
  const c = await cliente();
  const { data } = await c.auth.getSession();
  if (!data.session) throw new Error('Tu sesión ha caducado. Vuelve a entrar con tu email.');
  return { c, userId: data.session.user.id };
}

async function leerFila(): Promise<FilaClaves | null> {
  const { c } = await usuario();
  return comprobar(
    c.from('claves').select('sal, clave_con_frase, sal_recuperacion, clave_con_recuperacion').maybeSingle(),
  ) as Promise<FilaClaves | null>;
}

/** ¿La cuenta ya tiene frase (se creó en otro dispositivo)? */
export async function cuentaTieneFrase(): Promise<boolean> {
  return !!(await leerFila());
}

async function guardarLocal(clave: CryptoKey, userId: string) {
  await local().clave.put({ id: 'datos', userId, clave: await claveNoExportable(clave) });
  fijar({ desbloqueada: true });
}

export interface ClavesPreparadas {
  codigo: string;
  clave: CryptoKey;
  fila: FilaClaves;
}

/** Genera la clave y el código de recuperación. No se guarda nada hasta confirmarClaves. */
export async function prepararClaves(frase: string): Promise<ClavesPreparadas> {
  const clave = await generarClaveDatos();
  const codigo = generarCodigoRecuperacion();
  const conFrase = await envolverClave(clave, frase, vueltas);
  const conCodigo = await envolverClave(clave, normalizarCodigo(codigo), vueltas);
  return {
    codigo,
    clave,
    fila: {
      sal: conFrase.sal,
      clave_con_frase: conFrase.envuelta,
      sal_recuperacion: conCodigo.sal,
      clave_con_recuperacion: conCodigo.envuelta,
    },
  };
}

/** Sube la clave envuelta y la guarda en este dispositivo. */
export async function confirmarClaves(p: ClavesPreparadas) {
  const { c, userId } = await usuario();
  const { error } = await c.from('claves').insert(p.fila);
  if (error) {
    if ((error as { code?: string }).code === '23505')
      throw new Error('Esta cuenta ya tiene contraseña. Vuelve atrás y escríbela para entrar.');
    throw new Error(traducir(error));
  }
  await guardarLocal(p.clave, userId);
}

/** Abre la clave de datos con la frase (cuenta creada en otro dispositivo). */
export async function desbloquear(frase: string) {
  const { userId } = await usuario();
  const fila = await leerFila();
  if (!fila) throw new Error('Esta cuenta todavía no tiene contraseña.');
  try {
    const clave = await desenvolverClave({ sal: fila.sal, envuelta: fila.clave_con_frase }, frase, vueltas);
    await guardarLocal(clave, userId);
  } catch {
    throw new Error('La contraseña no es correcta.');
  }
}

/** Con el código de recuperación, pone una frase nueva. */
export async function recuperarConCodigo(codigo: string, nuevaFrase: string) {
  const { c, userId } = await usuario();
  const fila = await leerFila();
  if (!fila) throw new Error('Esta cuenta todavía no tiene contraseña.');
  let clave: CryptoKey;
  try {
    clave = await desenvolverClave(
      { sal: fila.sal_recuperacion, envuelta: fila.clave_con_recuperacion },
      normalizarCodigo(codigo),
      vueltas,
      true,
    );
  } catch {
    throw new Error('El código de recuperación no es correcto.');
  }
  const nueva = await envolverClave(clave, nuevaFrase, vueltas);
  await comprobar(
    c
      .from('claves')
      .update({ sal: nueva.sal, clave_con_frase: nueva.envuelta, actualizada: new Date().toISOString() })
      .eq('user_id', userId),
  );
  await guardarLocal(clave, userId);
}

/** La clave de datos de este dispositivo, para cifrar y descifrar al sincronizar. */
export async function claveLocal(): Promise<CryptoKey | null> {
  if (!estado.userId) return null;
  const g = await local().clave.get('datos');
  return g?.userId === estado.userId ? g.clave : null;
}

/** Sin sesión, el widget del iPhone deja de enseñar cifras y vuelve a «Abre Neto». */
async function vaciarWidget() {
  if (!esAppIOS()) return;
  const { enviarAlWidget, instantaneaVacia } = await import('./widget');
  const ahora = new Date();
  await enviarAlWidget(instantaneaVacia(ahora, todayISO(ahora))).catch(() => undefined);
}

// ── Salir ────────────────────────────────────────────────────────────────────

/** Cierra la sesión en este dispositivo. Los datos locales de Neto se quedan. */
export async function cerrarSesion() {
  const c = await cliente();
  await c.auth.signOut({ scope: 'local' });
  await local().clave.clear();
  fijar({ email: null, nombre: null, foto: null, userId: null, desbloqueada: false });
  await vaciarWidget();
}

/** Borra la cuenta y todo lo guardado en el servidor. Los datos de este dispositivo se quedan. */
export async function borrarCuenta() {
  const c = await cliente();
  await comprobar(c.rpc('borrar_mi_cuenta'));
  await c.auth.signOut({ scope: 'local' });
  await local().clave.clear();
  fijar({ email: null, nombre: null, foto: null, userId: null, desbloqueada: false });
  await vaciarWidget();
}
