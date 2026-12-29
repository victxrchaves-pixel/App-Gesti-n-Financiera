import { config } from '../config/neto.config';
import { esAppIOS } from './platform';

/**
 * Las compras de Apple (plugin «compras», ver src-tauri/plugins/tauri-plugin-compras). Solo en la
 * app del iPhone; en el Mac y en el navegador la suscripción se hace desde el iPhone.
 *
 * Aquí no se decide quién paga: lo que Apple firma se manda al servidor (ver `suscripcion.ts`).
 */
export const puedeComprar = (): boolean => esAppIOS();

export type IdPlan = (typeof config.suscripcion.planes)[keyof typeof config.suscripcion.planes];

export interface Plan {
  id: IdPlan;
  /** El precio que da Apple, ya con su moneda (p. ej. «29,99 €»). */
  precio: string;
  periodo: 'mes' | 'año';
  /** Días de la prueba gratis del plan, o null si no la tiene. */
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

/** Los planes con el precio de Apple, en el orden de la config (el anual primero). */
export async function planes(): Promise<Plan[]> {
  const { planes } = await invocar<{ planes: Plan[] }>('planes', { ids: ORDEN });
  return planes.filter((p) => ORDEN.includes(p.id)).sort((a, b) => ORDEN.indexOf(a.id) - ORDEN.indexOf(b.id));
}

/** Compra un plan atado a la cuenta de Neto (Apple guarda el id de la cuenta en la compra). */
export const comprar = (id: IdPlan, cuenta: string) => invocar<ResultadoCompra>('comprar', { id, cuenta });

/** Las suscripciones vivas de este Apple ID, sin preguntar nada. */
export const vigentes = async () => (await invocar<{ transacciones: string[] }>('vigentes')).transacciones;

/** «Restaurar compras»: puede pedir la contraseña del Apple ID. Lanza «cancelado» si se cancela. */
export const restaurar = async () => (await invocar<{ transacciones: string[] }>('restaurar')).transacciones;

/** La hoja de Apple para cambiar de plan o cancelar. */
export const gestionar = () => invocar<void>('gestionar');

/** Abre un enlace https en Safari (la vista web de la app no abre otra ventana). */
export const abrirFuera = (url: string) => invocar<void>('abrir', { url });
