/**
 * Cuenta de Neto en Supabase: sesión con Google o con email y contraseña, y clave de cifrado del usuario.
 *
 * - Con email: una sola contraseña sirve para entrar y para cifrar. Al servidor solo llega un valor
 *   sacado de ella con otra sal (ver `contrasenaDeAcceso`), con el que no se pueden abrir los datos.
 * - Con Google: no hay contraseña. La clave de datos se guarda envuelta con una clave que el servidor
 *   guarda aparte (Vault) y solo entrega al propio usuario (`clave_servidor`).
 *
 * El cliente de Supabase se carga solo cuando hace falta, para que quien no usa cuenta no lo descargue.
 * La clave de datos abierta vive solo en memoria (CryptoKey no exportable). En la app se guarda además
 * en el llavero del sistema, que la entrega con Face ID o Touch ID (ver lib/llavero).
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config/neto.config';
import {
  claveNoExportable,
  contrasenaDeAcceso,
  desenvolverClave,
  desenvolverConServidor,
  envolverClave,
  envolverConServidor,
  generarClaveDatos,
  generarCodigoRecuperacion,
  normalizarCodigo,
} from './claves';
import { esAppIOS, esEscritorio } from './platform';
import { borrarDelLlavero, guardarEnLlavero, hayLlavero, leerDelLlavero } from './llavero';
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
/** «Iniciar sesión con Apple»: solo en la app de iPhone, con la hoja del sistema. */
export const conApple: boolean = nubeDisponible && config.nube.entrarConApple && esAppIOS();
/** Hay al menos una forma de entrar en este dispositivo. */
export const puedeEntrar = conGoogle || conEmail || conApple;

/**
 * La clave de datos abierta, solo en memoria: al cerrar Neto desaparece. En la app se guarda además
 * en el llavero del sistema para abrir con Face ID o Touch ID (ver lib/llavero).
 */
let claveAbierta: { userId: string; clave: CryptoKey } | null = null;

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
  /** La cuenta se registró con email y contraseña: sus datos solo los abre su contraseña. */
  conContrasena: boolean;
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
  conContrasena: false,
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
    desbloqueada = claveAbierta?.userId === userId;
  }
  const meta = (sesion?.user.user_metadata ?? {}) as Record<string, unknown>;
  const nombre = [meta.full_name, meta.name].find((n): n is string => typeof n === 'string' && !!n.trim()) ?? null;
  const foto =
    [meta.avatar_url, meta.picture].find((f): f is string => typeof f === 'string' && f.startsWith('https://')) ?? null;
  const proveedores = (sesion?.user.app_metadata?.providers as string[] | undefined) ?? [];
  const conContrasena = proveedores.includes('email') || sesion?.user.app_metadata?.provider === 'email';
  fijar({ listo: true, email: sesion?.user.email ?? null, nombre, foto, userId, desbloqueada, conContrasena });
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

export function traducir(e: unknown, proveedor: 'Google' | 'Apple' = 'Google'): string {
  const err = e as { message?: string; code?: string; status?: number; name?: string };
  const m = (err?.message ?? '').toLowerCase();
  const code = err?.code ?? '';
  if (err?.status === 429 || code.includes('rate_limit') || m.includes('rate limit') || m.includes('security purposes'))
    return 'Has pedido demasiados códigos seguidos. Espera unos minutos y vuelve a intentarlo.';
  if (code === 'invalid_credentials' || m.includes('invalid login credentials'))
    return 'El email o la contraseña no son correctos. Si todavía no tienes cuenta, créala.';
  if (code === 'user_already_exists' || m.includes('already registered'))
    return `Ya hay una cuenta con este email. Entra con tu contraseña o con ${proveedor}.`;
  if (code === 'otp_expired' || m.includes('expired') || m.includes('token has expired or is invalid'))
    return 'El código no es correcto o ha caducado. Revisa el último email o pide uno nuevo.';
  if (code === 'email_address_not_authorized' || m.includes('not authorized'))
    return 'Ahora mismo Neto no puede enviar emails a esta dirección. Prueba más tarde.';
  if (code === 'email_address_invalid' || m.includes('invalid format') || m.includes('validate email'))
    return 'Revisa el email: no parece válido.';
  if (m.includes('code verifier') || code === 'bad_code_verifier' || code === 'flow_state_not_found')
    return 'Abre el enlace en el mismo navegador donde pediste el código, o escribe el código de 6 cifras.';
  if (m.includes('provider is not enabled') || m.includes('unsupported provider'))
    return `Entrar con ${proveedor} no está activado todavía.`;
  if (code === 'access_denied' || m.includes('access_denied') || m.includes('access denied'))
    return `Has cancelado la entrada con ${proveedor}.`;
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

/** Un texto al azar para atar el token de Apple a esta petición (Supabase recibe el original). */
function nonceAlAzar() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(texto: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * «Iniciar sesión con Apple» en la app de iPhone: la hoja del sistema devuelve un token de identidad,
 * que Supabase canjea por la sesión. Si la cuenta no existe, se crea. Como con Google, no hay contraseña.
 * Apple da el nombre solo la primera vez: se guarda en la cuenta para no volver a preguntarlo.
 */
export async function entrarConApple(): Promise<'dentro' | 'cancelado'> {
  const c = await cliente();
  const nonce = nonceAlAzar();
  const { invoke } = await import('@tauri-apps/api/core');
  const r = await invoke<{ token: string | null; nombre?: string | null }>('plugin:acceso|apple', {
    nonce: await sha256Hex(nonce),
  });
  if (!r.token) return 'cancelado';
  const { data, error } = await c.auth.signInWithIdToken({ provider: 'apple', token: r.token, nonce });
  if (error) throw new Error(traducir(error, 'Apple'));
  let sesion = data.session;
  const nombre = r.nombre?.trim();
  if (nombre && !data.user?.user_metadata?.full_name) {
    const { data: hecho } = await c.auth.updateUser({ data: { full_name: nombre } });
    if (hecho.user && sesion) sesion = { ...sesion, user: hecho.user };
  }
  await actualizar(sesion);
  return 'dentro';
}

/** Tras entrar con Google sin salir de la app: que se abra el paso de la contraseña, como al volver en la web. */
export function seguirTrasGoogle() {
  fijar({ vieneDelEnlace: true, errorEnlace: null });
}

// ── Entrar con email y contraseña ────────────────────────────────────────────

const limpio = (email: string) => email.trim().toLowerCase();
const soloCifras = (codigo: string) => codigo.replace(/\D/g, '');

/** Error de «entrar» cuando el email aún no se ha confirmado: la pantalla pasa a pedir el código. */
export class EmailSinConfirmar extends Error {
  constructor() {
    super('Confirma tu email: te hemos enviado un código.');
  }
}

/**
 * Crea la cuenta. Si el servidor pide confirmar el email, envía un código y devuelve true (aún sin sesión);
 * si no lo pide, abre la sesión al momento y devuelve false.
 */
export async function crearCuentaConEmail(email: string, contrasena: string): Promise<boolean> {
  const c = await cliente();
  const data = await comprobar(
    c.auth.signUp({ email: limpio(email), password: await contrasenaDeAcceso(email, contrasena, vueltas) }),
  );
  // Si el email ya tiene cuenta, Supabase no lo dice (para no revelar quién está registrado):
  // devuelve un usuario sin identidades y no envía nada.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
    throw new Error('Ya hay una cuenta con este email. Entra con tu contraseña o con Google.');
  if (data.session) {
    await actualizar(data.session);
    return false;
  }
  return true;
}

/** Comprueba el código del email de alta y abre la sesión. */
export async function confirmarAlta(email: string, codigo: string) {
  const c = await cliente();
  const data = await comprobar(c.auth.verifyOtp({ email: limpio(email), token: soloCifras(codigo), type: 'signup' }));
  await actualizar(data.session);
}

export async function reenviarAlta(email: string) {
  const c = await cliente();
  await comprobar(c.auth.resend({ type: 'signup', email: limpio(email) }));
}

/** Entra con email y contraseña. Lanza EmailSinConfirmar si falta confirmar el email (y reenvía el código). */
export async function entrarConEmail(email: string, contrasena: string) {
  const c = await cliente();
  const { data, error } = await c.auth.signInWithPassword({
    email: limpio(email),
    password: await contrasenaDeAcceso(email, contrasena, vueltas),
  });
  if (error) {
    const e = error as { code?: string; message?: string };
    if (e.code === 'email_not_confirmed' || (e.message ?? '').toLowerCase().includes('not confirmed')) {
      await reenviarAlta(email).catch(() => undefined);
      throw new EmailSinConfirmar();
    }
    throw new Error(traducir(error));
  }
  await actualizar(data.session);
}

/** «He olvidado mi contraseña»: envía un código al email. */
export async function pedirCambioDeContrasena(email: string) {
  const c = await cliente();
  await comprobar(c.auth.resetPasswordForEmail(limpio(email)));
}

/** Comprueba el código del email de cambio de contraseña y abre la sesión para poner una nueva. */
export async function confirmarCambioDeContrasena(email: string, codigo: string) {
  const c = await cliente();
  const data = await comprobar(c.auth.verifyOtp({ email: limpio(email), token: soloCifras(codigo), type: 'recovery' }));
  await actualizar(data.session);
}

// ── Clave de cifrado ─────────────────────────────────────────────────────────

interface FilaClaves {
  sal: string | null;
  clave_con_frase: string | null;
  sal_recuperacion: string | null;
  clave_con_recuperacion: string | null;
  clave_con_servidor?: string | null;
}

async function usuario() {
  const c = await cliente();
  const { data } = await c.auth.getSession();
  if (!data.session) throw new Error('Tu sesión ha caducado. Vuelve a entrar.');
  return { c, userId: data.session.user.id, email: data.session.user.email ?? '' };
}

async function leerFila(): Promise<FilaClaves | null> {
  const { c } = await usuario();
  return comprobar(
    c
      .from('claves')
      .select('sal, clave_con_frase, sal_recuperacion, clave_con_recuperacion, clave_con_servidor')
      .maybeSingle(),
  ) as Promise<FilaClaves | null>;
}

/** ¿La cuenta ya tiene frase (se creó en otro dispositivo)? */
export async function cuentaTieneFrase(): Promise<boolean> {
  return !!(await leerFila())?.clave_con_frase;
}

/**
 * Qué falta para abrir los datos en este dispositivo, según la cuenta:
 * - «nueva»: cuenta con email sin clave todavía (hay que crearla con su contraseña).
 * - «contrasena»: cuenta con email que ya tiene clave (se abre con su contraseña).
 * - «servidor»: cuenta con Google; se abre sola (o se crea) con la clave del servidor.
 * - «pasar-a-servidor»: cuenta con Google de antes, con contraseña de Neto; se pide una última vez.
 */
export type ComoAbrir = 'nueva' | 'contrasena' | 'servidor' | 'pasar-a-servidor';

export async function comoAbrir(): Promise<ComoAbrir> {
  const fila = await leerFila();
  if (estado.conContrasena) return fila?.clave_con_frase ? 'contrasena' : 'nueva';
  if (fila?.clave_con_servidor || !fila) return 'servidor';
  return 'pasar-a-servidor';
}

async function claveDelServidor(): Promise<string> {
  const c = await cliente();
  const secreto = await comprobar(c.rpc('clave_servidor'));
  if (typeof secreto !== 'string' || !secreto) throw new Error(traducir(null));
  return secreto;
}

/** Cuenta con Google: abre la clave de datos con la del servidor, o la crea si la cuenta es nueva. Devuelve si era nueva. */
export async function abrirConServidor(): Promise<boolean> {
  const { c, userId } = await usuario();
  const fila = await leerFila();
  const secreto = await claveDelServidor();
  if (fila?.clave_con_servidor) {
    await guardarLocal(await desenvolverConServidor(fila.clave_con_servidor, secreto, hayLlavero()), userId);
    return false;
  }
  if (fila) throw new Error('Esta cuenta tiene contraseña de Neto. Escríbela para seguir.');
  const clave = await generarClaveDatos();
  const { error } = await c.from('claves').insert({ clave_con_servidor: await envolverConServidor(clave, secreto) });
  if (error) {
    // Otro dispositivo la ha creado a la vez: vale la suya.
    if ((error as { code?: string }).code === '23505') return abrirConServidor();
    throw new Error(traducir(error));
  }
  await guardarLocal(clave, userId);
  return true;
}

async function guardarLocal(clave: CryptoKey, userId: string) {
  await guardarEnLlavero(userId, clave);
  claveAbierta = { userId, clave: await claveNoExportable(clave) };
  fijar({ desbloqueada: true });
}

/**
 * En la app: abre la clave guardada en el llavero, con Face ID o Touch ID. Funciona también sin
 * conexión. Devuelve false si no hay, es de otra cuenta o la persona prefiere su contraseña.
 */
export async function abrirConLlavero(): Promise<boolean> {
  const userId = estado.userId;
  if (!userId) return false;
  const clave = await leerDelLlavero(userId);
  if (!clave || estado.userId !== userId) return false;
  claveAbierta = { userId, clave };
  fijar({ desbloqueada: true });
  return true;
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
  if (!fila?.sal || !fila.clave_con_frase) throw new Error('Esta cuenta todavía no tiene contraseña.');
  let clave: CryptoKey;
  try {
    clave = await desenvolverClave({ sal: fila.sal, envuelta: fila.clave_con_frase }, frase, vueltas, true);
  } catch {
    throw new Error('La contraseña no es correcta.');
  }
  // Cuenta con Google de antes: desde ahora la abre la clave del servidor y no se vuelve a pedir.
  if (!estado.conContrasena && !fila.clave_con_servidor) {
    const { c } = await usuario();
    const envuelta = await envolverConServidor(clave, await claveDelServidor());
    await comprobar(
      c
        .from('claves')
        .update({ clave_con_servidor: envuelta, actualizada: new Date().toISOString() })
        .eq('user_id', userId),
    );
  }
  await guardarLocal(clave, userId);
}

/** Con el código de recuperación, pone una frase nueva. */
export async function recuperarConCodigo(codigo: string, nuevaFrase: string) {
  const { c, userId, email } = await usuario();
  const fila = await leerFila();
  if (!fila?.sal_recuperacion || !fila.clave_con_recuperacion)
    throw new Error('Esta cuenta todavía no tiene contraseña.');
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
  // Con email, la misma contraseña sirve para entrar: primero se cambia la de acceso.
  if (estado.conContrasena) {
    const acceso = await contrasenaDeAcceso(email, nuevaFrase, vueltas);
    const { error } = await c.auth.updateUser({ password: acceso });
    if (error) throw new Error(traducir(error));
  }
  await comprobar(
    c
      .from('claves')
      .update({ sal: nueva.sal, clave_con_frase: nueva.envuelta, actualizada: new Date().toISOString() })
      .eq('user_id', userId),
  );
  await guardarLocal(clave, userId);
}

// ── Perfil ───────────────────────────────────────────────────────────────────

/** Lo legible de la cuenta (tabla «perfiles»): nombre, modo autónomo y país. El email lo pone el servidor. */
export interface CambiosPerfil {
  nombre?: string;
  autonomo?: boolean;
  pais?: string;
}

/** Guarda en el perfil la última conexión y, si se dan, el nombre, el modo autónomo y el país. Nunca falla. */
export async function actualizarPerfil(cambios: CambiosPerfil = {}) {
  if (!estado.userId) return;
  const fila: Record<string, unknown> = { ultima_conexion: new Date().toISOString() };
  if (cambios.nombre !== undefined) fila.nombre = cambios.nombre.trim().slice(0, 120) || null;
  if (cambios.autonomo !== undefined) fila.autonomo = cambios.autonomo;
  if (cambios.pais !== undefined) fila.pais = /^[A-Z]{2}$/.test(cambios.pais) ? cambios.pais : null;
  try {
    const c = await cliente();
    await c.from('perfiles').update(fila).eq('id', estado.userId);
  } catch {
    // El perfil es informativo: si falla, se vuelve a intentar en la próxima conexión.
  }
}

/** La clave de datos de este dispositivo, para cifrar y descifrar al sincronizar. */
export async function claveLocal(): Promise<CryptoKey | null> {
  if (!estado.userId) return null;
  return claveAbierta?.userId === estado.userId ? claveAbierta.clave : null;
}

/** Sin sesión, el widget del iPhone deja de enseñar cifras y vuelve a «Abre Neto». */
async function vaciarWidget() {
  if (!esAppIOS()) return;
  const { enviarAlWidget, instantaneaVacia } = await import('./widget');
  const ahora = new Date();
  await enviarAlWidget(instantaneaVacia(ahora, todayISO(ahora))).catch(() => undefined);
}

// ── Salir ────────────────────────────────────────────────────────────────────

/** Cierra la sesión en este dispositivo. Los datos siguen en la cuenta; aquí no queda nada. */
export async function cerrarSesion() {
  const c = await cliente();
  await c.auth.signOut({ scope: 'local' });
  claveAbierta = null;
  await borrarDelLlavero();
  fijar({ email: null, nombre: null, foto: null, userId: null, desbloqueada: false, conContrasena: false });
  await vaciarWidget();
}

/**
 * Si la cuenta se ha borrado desde otro dispositivo, este se entera y sale: no se queda enseñando
 * ni apuntando datos que ya no van a ninguna parte. Devuelve si la cuenta sigue existiendo. Sin
 * conexión no se puede saber, así que se da por buena.
 */
export async function cuentaSigue(): Promise<boolean> {
  if (!estado.userId) return false;
  const c = await cliente();
  const { data, error } = await c.auth.getUser();
  if (data?.user || !error) return true;
  const estadoHttp = (error as { status?: number }).status ?? 0;
  if (estadoHttp !== 401 && estadoHttp !== 403 && estadoHttp !== 404) return true;
  await cerrarSesion();
  fijar({
    errorEnlace: 'Tu cuenta se ha borrado o ya no está disponible. Puedes crear otra o entrar con otra cuenta.',
  });
  return false;
}

/** Borra la cuenta y todo lo guardado en el servidor. */
export async function borrarCuenta() {
  const c = await cliente();
  await comprobar(c.rpc('borrar_mi_cuenta'));
  await c.auth.signOut({ scope: 'local' });
  claveAbierta = null;
  await borrarDelLlavero();
  fijar({ email: null, nombre: null, foto: null, userId: null, desbloqueada: false, conContrasena: false });
  await vaciarWidget();
}
