/**
 * La suscripción de la cuenta abierta, tal como la ve el servidor (`public.suscripciones`).
 *
 * El servidor es quien manda: sin acceso, la regla de `registros` no deja guardar nada. Aquí solo se
 * lee la fila propia para explicarlo y para no dejar empezar un cambio que no se va a poder guardar.
 * La cuenta se compra en el iPhone (`compras.ts`); lo que Apple firma va a la función `revenuecat`,
 * que lo registra en RevenueCat y deja la fila al día.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { demo } from '../db/db';
import { puedeComprar, restaurar, vigentes } from './compras';
import { cliente, leerEstado, nubeDisponible, suscribir as suscribirCuenta } from './nube';

/** La fila propia de `public.suscripciones` (la app solo puede leer la suya). */
export interface FilaSuscripcion {
  activa_hasta: string | null;
  producto: string | null;
  en_prueba: boolean;
  renovacion_cancelada: boolean;
  problema_pago: boolean;
  cortesia: boolean;
  /** Hasta cuándo dura la cortesía (las invitaciones pueden tener fecha). null: para siempre. */
  cortesia_hasta?: string | null;
}

/** Los mismos márgenes que `public.tiene_acceso()`: un día de cortesía tras la fecha de fin. */
const MARGEN = 24 * 60 * 60 * 1000;

export type Situacion =
  /** Aún no se sabe (sin cuenta, o leyendo). */
  | 'desconocida'
  /** Cuentas de antes de la suscripción: gratis para siempre. */
  | 'cortesia'
  | 'prueba'
  | 'activa'
  /** Nunca se ha suscrito. */
  | 'nunca'
  | 'caducada';

export function fin(fila: FilaSuscripcion | null): number | null {
  if (!fila?.activa_hasta) return null;
  if (fila.activa_hasta === 'infinity') return Infinity;
  const t = Date.parse(fila.activa_hasta);
  return Number.isFinite(t) ? t : null;
}

/** La cortesía sigue en pie: para siempre, o hasta una fecha que no ha pasado. */
export function cortesiaVigente(fila: FilaSuscripcion | null, ahora = Date.now()): boolean {
  if (!fila?.cortesia) return false;
  if (!fila.cortesia_hasta) return true;
  const t = Date.parse(fila.cortesia_hasta);
  return !Number.isFinite(t) || t > ahora;
}

/** Como `public.tiene_acceso()`: la cortesía, o una fecha de fin (más un día) que no ha pasado. */
export function tieneAcceso(fila: FilaSuscripcion | null, ahora = Date.now()): boolean {
  if (!fila) return false;
  if (cortesiaVigente(fila, ahora)) return true;
  const f = fin(fila);
  return f !== null && f + MARGEN > ahora;
}

export function situacion(fila: FilaSuscripcion | null, cargada: boolean, ahora = Date.now()): Situacion {
  if (!cargada) return 'desconocida';
  if (cortesiaVigente(fila, ahora)) return 'cortesia';
  if (tieneAcceso(fila, ahora)) return fila?.en_prueba ? 'prueba' : 'activa';
  return fin(fila) === null ? 'nunca' : 'caducada';
}

export interface EstadoSuscripcion {
  /** Se ha leído la fila de la cuenta abierta. */
  cargada: boolean;
  fila: FilaSuscripcion | null;
  /** Puede guardar (fuera de la nube, como la demo, siempre). */
  acceso: boolean;
  situacion: Situacion;
}

const SIN_NUBE: EstadoSuscripcion = { cargada: true, fila: null, acceso: true, situacion: 'activa' };
const INICIAL: EstadoSuscripcion = { cargada: false, fila: null, acceso: false, situacion: 'desconocida' };

let estado: EstadoSuscripcion = nubeDisponible && !demo ? INICIAL : SIN_NUBE;
/** La cuenta a la que corresponde `estado`. */
let de: string | null = null;
const oyentes = new Set<() => void>();

function poner(fila: FilaSuscripcion | null, userId: string) {
  if (leerEstado().userId !== userId) return; // llegó tarde: ya es otra cuenta
  de = userId;
  estado = { cargada: true, fila, acceso: tieneAcceso(fila), situacion: situacion(fila, true) };
  programarCaducidad();
  oyentes.forEach((f) => f());
}

function olvidar() {
  if (!estado.cargada && de === null) return;
  de = null;
  estado = INICIAL;
  oyentes.forEach((f) => f());
}

export const suscribirSuscripcion = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const leerSuscripcion = () => estado;

const COLUMNAS = 'activa_hasta, producto, en_prueba, renovacion_cancelada, problema_pago, cortesia, cortesia_hasta';

let enCurso: Promise<boolean> | null = null;
let enCursoDe: string | null = null;
let lecturas = 0;
let leidaEn = 0;

/** Lee la fila de la cuenta abierta. Devuelve si tiene acceso. Sin conexión, deja lo que había. */
export function comprobarSuscripcion(): Promise<boolean> {
  if (!nubeDisponible || demo) return Promise.resolve(true);
  const userId = leerEstado().userId;
  if (!userId) return Promise.resolve(false);
  if (enCurso && enCursoDe === userId) return enCurso;
  enCursoDe = userId;
  const vuelta = ++lecturas;
  const lectura = (async () => {
    try {
      const c: SupabaseClient = await cliente();
      const { data, error } = await c.from('suscripciones').select(COLUMNAS).maybeSingle();
      if (error) throw new Error(error.message);
      leidaEn = Date.now();
      poner((data as FilaSuscripcion | null) ?? null, userId);
    } catch {
      // Sin conexión: se vuelve a mirar al volver.
    } finally {
      if (vuelta === lecturas) enCurso = null;
    }
    return de === userId && estado.acceso;
  })();
  enCurso = lectura;
  return lectura;
}

/** Lo que se dice cuando la cuenta no puede guardar por no tener suscripción. */
export function mensajeSinAcceso(s: Situacion = estado.situacion): string {
  return s === 'caducada'
    ? 'Tu suscripción ha terminado: Neto está en modo lectura hasta que la renueves.'
    : 'Sin suscripción: Neto está en modo lectura hasta que empieces tu prueba gratis.';
}

export class CompraDeOtraCuenta extends Error {
  constructor() {
    super('Esta suscripción de Apple ya está en otra cuenta de Neto. Entra con esa cuenta para usarla.');
  }
}

/**
 * Manda al servidor las compras firmadas por Apple y deja la fila al día. Las que Apple ató a otra
 * cuenta de Neto no se pasan a esta: si solo había de esas y sigue sin acceso, lanza CompraDeOtraCuenta.
 */
export async function registrarCompras(transacciones: string[]): Promise<boolean> {
  const userId = leerEstado().userId;
  if (!userId) return false;
  const c = await cliente();
  const { data, error } = await c.functions.invoke<{ suscripcion: FilaSuscripcion | null; ajenas?: number }>(
    'revenuecat',
    { body: { transacciones } },
  );
  if (error) {
    const contexto = (error as { context?: Response }).context;
    const cuerpo = contexto && typeof contexto.json === 'function' ? await contexto.json().catch(() => null) : null;
    throw new Error(
      typeof cuerpo?.error === 'string'
        ? cuerpo.error
        : 'No se ha podido comprobar la suscripción. Inténtalo otra vez.',
    );
  }
  poner(data?.suscripcion ?? null, userId);
  if (!estado.acceso && (data?.ajenas ?? 0) > 0) throw new CompraDeOtraCuenta();
  return estado.acceso;
}

/**
 * «Restaurar compras»: pide a Apple las suscripciones de este Apple ID y las manda al servidor.
 * Lanza Error('cancelado') si la persona cancela, y CompraDeOtraCuenta si son de otra cuenta.
 */
export async function restaurarCompras(): Promise<'acceso' | 'sin-compras' | 'terminada'> {
  const jws = await restaurar();
  if (!jws.length) return 'sin-compras';
  return (await registrarCompras(jws)) ? 'acceso' : 'terminada';
}

export const TEXTO_RESTAURAR = {
  'sin-compras': 'Este Apple ID no tiene ninguna suscripción a Neto activa ni el pago de por vida.',
  terminada: 'La suscripción de este Apple ID ya ha terminado.',
} as const;

// ── Mantenerla al día ─────────────────────────────────────────────────────────

let temporizador: ReturnType<typeof setTimeout> | null = null;
/** Cuando pasa la fecha de fin (más el margen), se vuelve a leer: puede haberse renovado. */
function programarCaducidad() {
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  if (!estado.acceso) return;
  const fila = estado.fila;
  // Una cortesía con fecha (una invitación) se acaba ese día; la de siempre, nunca.
  const hasta = cortesiaVigente(fila)
    ? fila?.cortesia_hasta
      ? Date.parse(fila.cortesia_hasta)
      : null
    : (fin(fila) ?? NaN) + MARGEN;
  if (hasta === null || !Number.isFinite(hasta)) return;
  // setTimeout no aguanta más de ~24 días; si queda más, ya se mirará al volver a la app.
  const espera = hasta - Date.now() + 1000;
  if (espera < 2 ** 31 - 1) temporizador = setTimeout(() => void comprobarSuscripcion(), Math.max(espera, 1000));
}

const RELEER_CADA = 5 * 60 * 1000;
function alVolver() {
  if (document.visibilityState === 'hidden') return;
  // Sin acceso se mira siempre (puede haberse suscrito en otro dispositivo); con acceso, de vez en cuando.
  if (estado.acceso && Date.now() - leidaEn <= RELEER_CADA) return;
  const userId = leerEstado().userId;
  void comprobarSuscripcion().then((acceso) => {
    if (!acceso && estado.cargada && userId) void recuperarCompras(userId);
  });
}

/** Compras que Apple tiene y el servidor no (p. ej., se cortó la red justo al comprar): se mandan. */
let recuperadas: string | null = null;
async function recuperarCompras(userId: string) {
  if (!puedeComprar() || recuperadas === userId) return;
  recuperadas = userId;
  try {
    const jws = await vigentes();
    if (jws.length && leerEstado().userId === userId && !estado.acceso) await registrarCompras(jws);
  } catch (e) {
    // Sin conexión: se vuelve a intentar al volver a la app. Si son de otra cuenta, no hay más que hacer.
    if (!(e instanceof CompraDeOtraCuenta) && recuperadas === userId) recuperadas = null;
  }
}

let iniciada = false;
/** Se llama una vez al cargar la app: sigue a la cuenta abierta. */
export function iniciarSuscripcion() {
  if (iniciada || !nubeDisponible || demo) return;
  iniciada = true;
  const revisar = () => {
    const { userId } = leerEstado();
    if (!userId) {
      if (temporizador) clearTimeout(temporizador);
      temporizador = null;
      recuperadas = null;
      olvidar();
      return;
    }
    if (de !== userId) {
      if (de !== null) olvidar();
      void comprobarSuscripcion().then((acceso) => {
        if (!acceso && estado.cargada) void recuperarCompras(userId);
      });
    }
  };
  suscribirCuenta(revisar);
  revisar();
  if (typeof window === 'undefined') return;
  document.addEventListener('visibilitychange', alVolver);
  window.addEventListener('focus', alVolver);
}

/** Solo para tests. */
export const _pruebas = {
  poner,
  alVolver,
  reiniciar() {
    iniciada = false;
    de = null;
    recuperadas = null;
    leidaEn = 0;
    estado = nubeDisponible && !demo ? INICIAL : SIN_NUBE;
  },
};
