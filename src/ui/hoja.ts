import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { vibrar } from '../lib/haptica';

/**
 * Hojas del móvil: suben desde abajo, se cierran deslizándose hacia abajo y se pueden arrastrar
 * con el dedo para cerrarlas, como en iOS. En el ordenador no cambia nada.
 *
 * - Se arrastra desde la cabecera (asa, título, X) o desde el contenido cuando está arriba del todo.
 * - Al soltar se cierra si se ha bajado bastante o con un gesto rápido; si no, vuelve a su sitio.
 * - Un gesto que empieza en horizontal (una fila que se desliza) no mueve la hoja.
 */

/** Curva de las hojas de iOS: arranca rápido y frena suave. */
export const CURVA_HOJA = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SALIDA_MS = 260;
const UMBRAL_PX = 8;

export function esHojaMovil(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(max-width: 640px)').matches;
}

function sinMovimiento(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Cuánto hay que bajarla para que se cierre al soltar: un cuarto de su alto, como mucho 140 px. */
export function debeCerrarse(desplazamiento: number, velocidad: number, alto: number): boolean {
  if (desplazamiento <= 0) return false;
  return desplazamiento > Math.min(140, alto * 0.25) || velocidad > 0.55;
}

function ponerFondo(el: HTMLElement, opacidad: number) {
  el.style.setProperty('--hoja-fondo', String(Math.max(0, Math.min(1, opacidad))));
}

/** Baja la hoja hasta fuera de la pantalla y avisa al terminar. */
function deslizarFuera(el: HTMLElement, alTerminar: () => void) {
  el.style.transition = `transform ${SALIDA_MS}ms ${CURVA_HOJA}`;
  el.classList.add('hoja-saliendo');
  requestAnimationFrame(() => {
    el.style.transform = 'translateY(calc(100% + 40px))';
    ponerFondo(el, 0);
  });
  window.setTimeout(alTerminar, SALIDA_MS);
}

function limpiar(el: HTMLElement) {
  el.style.transition = '';
  el.style.transform = '';
  el.style.removeProperty('--hoja-fondo');
  el.classList.remove('hoja-saliendo', 'hoja-arrastrando');
}

/**
 * Cuando la ventana se cierra desde fuera (al guardar, por ejemplo) React la quita al instante.
 * Para que también baje animada, se deja una copia inerte que se desliza y desaparece.
 */
export function dejarFantasma(el: HTMLElement) {
  if (!esHojaMovil() || sinMovimiento() || !el.isConnected) return;
  const caja = el.getBoundingClientRect();
  if (caja.height === 0) return;
  const fondo = document.createElement('div');
  fondo.className = 'hoja-fantasma-fondo';
  const copia = el.cloneNode(true) as HTMLElement;
  copia.setAttribute('open', '');
  copia.setAttribute('inert', '');
  copia.setAttribute('aria-hidden', 'true');
  copia.removeAttribute('id');
  copia.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copia.classList.add('hoja-fantasma');
  copia.style.top = `${caja.top}px`;
  copia.style.height = `${caja.height}px`;
  copia.style.transform = el.style.transform;
  const scroll = el.scrollTop;
  document.body.append(fondo, copia);
  copia.scrollTop = scroll;
  void copia.offsetHeight;
  copia.style.transition = `transform ${SALIDA_MS}ms ${CURVA_HOJA}`;
  copia.style.transform = 'translateY(calc(100% + 40px))';
  fondo.style.opacity = '0';
  window.setTimeout(() => {
    copia.remove();
    fondo.remove();
  }, SALIDA_MS + 40);
}

/**
 * Engancha el arrastre a una hoja (un <dialog>) y devuelve la forma de cerrarla con animación.
 * `cerrar` es lo que de verdad la cierra (quitarla o llamar a dialog.close()).
 */
export function useHoja(ref: RefObject<HTMLDialogElement | null>, cerrar: () => void) {
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  const cerrando = useRef(false);

  const cerrarAnimado = useCallback(() => {
    const el = ref.current;
    if (!el || cerrando.current) return;
    if (!esHojaMovil() || sinMovimiento()) return cerrarRef.current();
    cerrando.current = true;
    deslizarFuera(el, () => {
      cerrando.current = false;
      cerrarRef.current();
      // Si la hoja sigue en la página (el menú «Más»), queda lista para abrirse otra vez.
      limpiar(el);
    });
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let estado: 'nada' | 'posible' | 'arrastrando' | 'no' = 'nada';
    let x0 = 0,
      y0 = 0,
      desde = 0,
      ultimoY = 0,
      ultimoT = 0,
      velocidad = 0,
      desplazamiento = 0,
      desdeCabecera = false,
      pasadoUmbral = false;

    const inicio = (e: TouchEvent) => {
      if (!esHojaMovil() || cerrando.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const objetivo = e.target as HTMLElement;
      if (objetivo.closest('input[type="range"], textarea')) return;
      desdeCabecera = !!objetivo.closest('.modal-heading, .card-header');
      estado = 'posible';
      x0 = t.clientX;
      y0 = t.clientY;
      ultimoY = t.clientY;
      ultimoT = performance.now();
      velocidad = 0;
      desplazamiento = 0;
      pasadoUmbral = false;
      desde = el.scrollTop;
    };

    const mover = (e: TouchEvent) => {
      if (estado === 'nada' || estado === 'no') return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (estado === 'posible') {
        if (Math.abs(dx) > UMBRAL_PX && Math.abs(dx) > Math.abs(dy)) return void (estado = 'no');
        if (dy < -UMBRAL_PX) return void (estado = 'no');
        if (dy > UMBRAL_PX && (desdeCabecera || (desde <= 0 && el.scrollTop <= 0))) {
          estado = 'arrastrando';
          el.style.transition = 'none';
          el.classList.add('hoja-arrastrando');
          y0 = t.clientY;
        } else return;
      }
      e.preventDefault();
      // Hacia arriba apenas se mueve (resistencia); hacia abajo sigue al dedo.
      const d = t.clientY - y0;
      desplazamiento = d > 0 ? d : d / 6;
      // Un toque al pasar el punto en el que soltar la cierra (y otro si se vuelve atrás).
      const pasado = desplazamiento > Math.min(140, el.offsetHeight * 0.25);
      if (pasado !== pasadoUmbral) {
        pasadoUmbral = pasado;
        vibrar('umbral');
      }
      el.style.transform = `translateY(${desplazamiento}px)`;
      ponerFondo(el, 1 - Math.max(0, desplazamiento) / el.offsetHeight);
      const dt = performance.now() - ultimoT;
      if (dt > 0) velocidad = (t.clientY - ultimoY) / dt;
      ultimoY = t.clientY;
      ultimoT = performance.now();
    };

    const fin = () => {
      if (estado !== 'arrastrando') return void (estado = 'nada');
      estado = 'nada';
      el.classList.remove('hoja-arrastrando');
      if (debeCerrarse(desplazamiento, velocidad, el.offsetHeight)) {
        cerrando.current = true;
        deslizarFuera(el, () => {
          cerrando.current = false;
          cerrarRef.current();
          limpiar(el);
        });
      } else {
        el.style.transition = `transform 320ms ${CURVA_HOJA}`;
        el.style.transform = '';
        ponerFondo(el, 1);
        window.setTimeout(() => {
          if (!cerrando.current) limpiar(el);
        }, 340);
      }
    };

    el.addEventListener('touchstart', inicio, { passive: true });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fin);
    el.addEventListener('touchcancel', fin);
    return () => {
      el.removeEventListener('touchstart', inicio);
      el.removeEventListener('touchmove', mover);
      el.removeEventListener('touchend', fin);
      el.removeEventListener('touchcancel', fin);
    };
  }, [ref]);

  return { cerrarAnimado, cerrando };
}

/** Si la pantalla es de móvil (las ventanas salen como hojas desde abajo); se actualiza al girar o redimensionar. */
export function useEsMovil(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const q = window.matchMedia('(max-width: 640px)');
      q.addEventListener('change', avisar);
      return () => q.removeEventListener('change', avisar);
    },
    esHojaMovil,
    () => false,
  );
}
