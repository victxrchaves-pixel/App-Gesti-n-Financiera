import { config } from '../config/neto.config';
import { esAppIOS } from './platform';

/**
 * Las compras de Apple (plugin «compras», ver src-tauri/plugins/tauri-plugin-compras). Solo en la
 * app del iPhone; en el Mac y en el navegador la suscripción se hace desde el iPhone.
 *
 * Aquí no se decide quién paga: lo que Apple firma se manda al servidor (ver `suscripcion.ts`).
 */
export const puedeComprar = (): boolean => esAppIOS();

export type IdPlan =
  (typeof config.suscripcion.planes)[keyof typeof config.suscripcion.planes] | typeof config.suscripcion.oferta;

export interface Plan {
  id: IdPlan;
  /** El precio que da Apple, ya con su moneda (p. ej. «29,99 €»). */
  precio: string;
  /** El mismo precio en número, para calcular descuentos. */
  importe: number;
  /** Código ISO de la moneda del App Store de esta persona (p. ej. «EUR»). */
  moneda: string;
  /** «vida»: el pago único, que no se renueva. */
  periodo: 'mes' | 'año' | 'vida';
  /** Días de la prueba gratis del plan, o null si no la tiene (el pago único nunca la tiene). */
  diasGratis: number | null;
  /** Si este Apple ID aún puede usar la prueba gratis (no la ha usado antes). */
  elegible: boolean;
}

export type ResultadoCompra =
  | { estado: 'comprada'; transaccion: string }
  | { estado: 'cancelada' }
  /** «Pedir permiso» en En familia, o un pago que tiene que aprobar el banco. */
  | { estado: 'pendiente' };

/** Tauri rechaza con el texto del plugin; aquí se convierte en Error para leer `.message`. */
async function invocar<T>(orden: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke<T>(`plugin:compras|${orden}`, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(typeof e === 'string' ? e : 'No se ha podido hablar con el App Store');
  }
}

const ORDEN: string[] = Object.values(config.suscripcion.planes);
const TODOS: string[] = [...ORDEN, config.suscripcion.oferta];

/** Una sola consulta al App Store por sesión; si falla, la siguiente vuelve a preguntar. */
let consulta: Promise<Plan[]> | null = null;
function todos(): Promise<Plan[]> {
  consulta ??= invocar<{ planes: Plan[] }>('planes', { ids: TODOS })
    .then((r) => r.planes.filter((p) => TODOS.includes(p.id)))
    .catch((e) => {
      consulta = null;
      throw e;
    });
  return consulta;
}

/** Los planes con el precio de Apple, en el orden de la config (el anual primero). */
export async function planes(): Promise<Plan[]> {
  return (await todos()).filter((p) => ORDEN.includes(p.id)).sort((a, b) => ORDEN.indexOf(a.id) - ORDEN.indexOf(b.id));
}

/** La oferta de salida y el mensual con el que se compara; null si Apple no la tiene. */
export async function oferta(): Promise<{ oferta: Plan; mensual: Plan | null } | null> {
  const lista = await todos();
  const o = lista.find((p) => p.id === config.suscripcion.oferta);
  return o ? { oferta: o, mensual: lista.find((p) => p.id === config.suscripcion.planes.mensual) ?? null } : null;
}

/**
 * Cuánto se ahorra un plan anual frente a pagar el mensual doce meses, en % redondeado. Null si no
 * se puede comparar (otra moneda, otro periodo) o no hay ahorro.
 */
export function ahorro(plan: Plan, mensual: Plan | null | undefined): number | null {
  if (!mensual || plan.periodo !== 'año' || mensual.periodo !== 'mes' || plan.moneda !== mensual.moneda) return null;
  if (!(plan.importe > 0) || !(mensual.importe > 0)) return null;
  const pct = Math.round((1 - plan.importe / (mensual.importe * 12)) * 100);
  return pct > 0 ? pct : null;
}

/** Un importe en la moneda del App Store («83,88 €»); null si la moneda no se reconoce. */
export function precio(importe: number, moneda: string): string | null {
  if (!(importe > 0) || !moneda) return null;
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda }).format(importe);
  } catch {
    return null;
  }
}

/** Lo que sale al mes un plan anual, con la moneda de Apple («4,67 €»). */
export function alMes(plan: Plan): string | null {
  if (plan.periodo !== 'año') return null;
  return precio(Math.floor((plan.importe / 12) * 100) / 100, plan.moneda);
}

/** Lo que costaría un año pagando el mensual («83,88 €»), para tachar junto al anual. */
export function anioAlMes(plan: Plan, mensual: Plan | null | undefined): string | null {
  if (!ahorro(plan, mensual) || !mensual) return null;
  return precio(Math.round(mensual.importe * 12 * 100) / 100, mensual.moneda);
}

/** Compra un plan atado a la cuenta de Neto (Apple guarda el id de la cuenta en la compra). */
export const comprar = (id: IdPlan, cuenta: string) => invocar<ResultadoCompra>('comprar', { id, cuenta });

/** Las compras vivas de este Apple ID (suscripciones y pago único), sin preguntar nada. */
export const vigentes = async () => (await invocar<{ transacciones: string[] }>('vigentes')).transacciones;

/** «Restaurar compras»: puede pedir la contraseña del Apple ID. Lanza «cancelado» si se cancela. */
export const restaurar = async () => (await invocar<{ transacciones: string[] }>('restaurar')).transacciones;

/** La hoja de Apple para cambiar de plan o cancelar. */
export const gestionar = () => invocar<void>('gestionar');

/** Abre un enlace https en Safari (la vista web de la app no abre otra ventana). */
export const abrirFuera = (url: string) => invocar<void>('abrir', { url });
/** Abre una página web: en la app del iPhone, en Safari; en el resto, en una pestaña nueva. */
export const abrirPagina = (url: string) =>
  puedeComprar() ? abrirFuera(url) : void window.open(url, '_blank', 'noopener');
