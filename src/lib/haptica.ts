import { impactFeedback, notificationFeedback, selectionFeedback } from '@tauri-apps/plugin-haptics';
import { esAppIOS } from './platform';

/**
 * Vibración al tocar, solo en la app del iPhone. El sistema ya respeta el ajuste «Vibración del
 * sistema» de la persona: si la tiene desactivada, estas llamadas no hacen nada.
 *
 * - tecla: cada tecla del teclado de importes.
 * - seleccion: cambiar una opción (pestañas, interruptores, Personal/Negocio, categorías).
 * - umbral: al pasar el punto en el que soltar cierra una hoja, vuelve atrás o lanza una acción.
 * - exito: algo se ha guardado.
 * - fuerte: algo se ha borrado.
 * - error: no se ha podido hacer.
 */
export type Toque = 'tecla' | 'seleccion' | 'umbral' | 'exito' | 'fuerte' | 'error';

let activa: boolean | null = null;
function disponible(): boolean {
  if (activa === null) activa = typeof window !== 'undefined' && esAppIOS();
  return activa;
}

export function vibrar(toque: Toque): void {
  if (!disponible()) return;
  const llamada =
    toque === 'tecla'
      ? impactFeedback('light')
      : toque === 'seleccion'
        ? selectionFeedback()
        : toque === 'umbral'
          ? impactFeedback('rigid')
          : toque === 'exito'
            ? notificationFeedback('success')
            : toque === 'fuerte'
              ? impactFeedback('medium')
              : notificationFeedback('error');
  // Si el plugin no responde, la app sigue igual: la vibración es un extra.
  void llamada.catch(() => {});
}

/** Lo que toca vibrar al pulsar un elemento, o nada. Se separa para poder probarlo. */
export function toqueDe(el: Element | null): Toque | null {
  if (!el) return null;
  const control = el.closest('button, [role="tab"], [role="switch"], [role="radio"], label, a');
  if (!control || control.matches(':disabled, [aria-disabled="true"]')) return null;
  if (control.closest('.rapido-teclado')) return null; // el teclado vibra por su cuenta
  if (control.matches('.segmented button, [role="tab"], [role="radio"], [aria-pressed], .chip, .rapido-tipos button'))
    return 'seleccion';
  return null;
}

/**
 * Vibración en toda la app sin tocar cada pantalla: pestañas, selectores e interruptores dan un
 * toque de selección. Guardar y borrar vibran desde la ventana y la confirmación.
 */
export function instalarHaptica(): void {
  if (!disponible()) return;
  document.addEventListener(
    'click',
    (e) => {
      const t = toqueDe(e.target as Element);
      if (t) vibrar(t);
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'change',
    (e) => {
      const el = e.target as HTMLElement;
      if (el.matches('input[type="checkbox"], input[type="radio"], select')) vibrar('seleccion');
    },
    { capture: true, passive: true },
  );
}
