/**
 * Lógica pura de la función `revenuecat`: sin red ni base de datos, para poder probarla.
 *
 * RevenueCat es quien sabe si alguien paga. De su respuesta («subscriber» de la API v1) se saca la
 * fila de `public.suscripciones` que el servidor usa para dejar guardar datos o no.
 */

/** El acceso («entitlement») que abren los planes y el pago único en RevenueCat. */
export const ACCESO = 'neto';

type Fecha = string | null | undefined;

export type Suscriptor = {
  entitlements?: Record<
    string,
    { expires_date?: Fecha; grace_period_expires_date?: Fecha; product_identifier?: string }
  >;
  subscriptions?: Record<
    string,
    {
      expires_date?: Fecha;
      grace_period_expires_date?: Fecha;
      period_type?: string;
      is_sandbox?: boolean;
      unsubscribe_detected_at?: Fecha;
      billing_issues_detected_at?: Fecha;
    }
  >;
  /** Las compras que no se renuevan, como el pago único de por vida. */
  non_subscriptions?: Record<string, { is_sandbox?: boolean; purchase_date?: Fecha }[]>;
};

export type FilaSuscripcion = {
  user_id: string;
  activa_hasta: string | null;
  producto: string | null;
  en_prueba: boolean;
  renovacion_cancelada: boolean;
  problema_pago: boolean;
  entorno: 'produccion' | 'pruebas' | null;
  actualizado: string;
};

function fecha(f: Fecha): number | null {
  if (!f) return null;
  const t = Date.parse(f);
  return Number.isFinite(t) ? t : null;
}

/** La fila de `suscripciones` para un usuario, a partir de lo que dice RevenueCat. No toca la cortesía. */
export function filaDesde(userId: string, s: Suscriptor | null | undefined, ahora: Date): FilaSuscripcion {
  const vacia: FilaSuscripcion = {
    user_id: userId,
    activa_hasta: null,
    producto: null,
    en_prueba: false,
    renovacion_cancelada: false,
    problema_pago: false,
    entorno: null,
    actualizado: ahora.toISOString(),
  };
  const acceso = s?.entitlements?.[ACCESO];
  if (!acceso) return vacia;
  const producto = typeof acceso.product_identifier === 'string' ? acceso.product_identifier.slice(0, 120) : null;
  const sub = producto ? s?.subscriptions?.[producto] : undefined;
  const compras = producto ? s?.non_subscriptions?.[producto] : undefined;
  const unica = Array.isArray(compras) && compras.length ? compras[compras.length - 1] : undefined;
  // De dónde sale el entorno (pruebas o de verdad): la suscripción, o la compra del pago único.
  const origen = sub ?? unica;
  // Sin fecha de fin es un acceso sin caducidad: el pago único, o uno promocional dado desde RevenueCat.
  const sinFin = acceso.expires_date === null;
  const fin = Math.max(
    ...[acceso.expires_date, acceso.grace_period_expires_date, sub?.grace_period_expires_date]
      .map(fecha)
      .filter((t): t is number => t !== null),
  );
  return {
    ...vacia,
    activa_hasta: sinFin ? 'infinity' : Number.isFinite(fin) ? new Date(fin).toISOString() : null,
    producto,
    en_prueba: sub?.period_type === 'trial',
    renovacion_cancelada: !!sub?.unsubscribe_detected_at,
    problema_pago: !!sub?.billing_issues_detected_at,
    entorno: origen ? (origen.is_sandbox ? 'pruebas' : 'produccion') : null,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Las cuentas de Neto a las que afecta un aviso: la app se identifica en RevenueCat con el id de la
 * cuenta de Supabase, así que solo cuentan los ids con esa forma (los anónimos de RevenueCat, no).
 */
export function usuariosDelAviso(evento: Record<string, unknown> | null | undefined): string[] {
  if (!evento) return [];
  const sueltos = [evento.app_user_id, evento.original_app_user_id];
  const listas = [evento.aliases, evento.transferred_from, evento.transferred_to].flatMap((l) =>
    Array.isArray(l) ? l : [],
  );
  const ids = [...sueltos, ...listas].filter((x): x is string => typeof x === 'string' && UUID.test(x));
  return [...new Set(ids.map((x) => x.toLowerCase()))].slice(0, 10);
}

/** Compara la cabecera secreta sin delatar por el tiempo cuántos caracteres acierta. */
export function iguales(a: string, b: string): boolean {
  const ca = new TextEncoder().encode(a);
  const cb = new TextEncoder().encode(b);
  let diferencia = ca.length ^ cb.length;
  for (let i = 0; i < Math.max(ca.length, cb.length); i++) diferencia |= (ca[i] ?? 0) ^ (cb[i] ?? 0);
  return diferencia === 0;
}

/** Como mucho, las compras que la app manda de una vez (las suscripciones vivas de un Apple ID). */
export const MAX_TRANSACCIONES = 20;

/**
 * La cuenta de Neto a la que Apple ató una compra: el `appAccountToken` que la app pone al comprar
 * (el id de la cuenta de Supabase). Se lee sin comprobar la firma: eso lo hace RevenueCat con Apple.
 * Aquí solo sirve para no pasar a esta cuenta una compra hecha desde otra.
 */
export function cuentaDeLaCompra(jws: string): string | null {
  const partes = jws.split('.');
  if (partes.length !== 3) return null;
  try {
    const b64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const datos = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    const t = datos?.appAccountToken;
    return typeof t === 'string' && UUID.test(t) ? t.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Las compras que la app puede registrar para su cuenta. Fuera las que no parecen una compra de
 * Apple (JWS) y las atadas a otra cuenta de Neto (`ajenas`): una suscripción de un Apple ID no abre
 * a la vez dos cuentas.
 */
export function comprasDeLaCuenta(lista: unknown, userId: string): { validas: string[]; ajenas: number } {
  const jws = (Array.isArray(lista) ? lista : [])
    .filter((x): x is string => typeof x === 'string' && x.length < 20_000 && x.split('.').length === 3)
    .slice(0, MAX_TRANSACCIONES);
  const id = userId.toLowerCase();
  const validas = jws.filter((j) => {
    const cuenta = cuentaDeLaCompra(j);
    return cuenta === null || cuenta === id;
  });
  return { validas: [...new Set(validas)], ajenas: jws.length - validas.length };
}
