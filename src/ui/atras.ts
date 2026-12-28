import { useEffect, useRef } from 'react';
import { CURVA_HOJA, esHojaMovil } from './hoja';
import { vibrar } from '../lib/haptica';

/** Desde cuántos píxeles del borde izquierdo empieza el gesto, como en iOS. */
const BORDE_PX = 24;

/** Al soltar: vuelve atrás si se ha llevado más de un tercio del ancho (o 120 px) o con un gesto rápido. */
export function debeVolver(desplazamiento: number, velocidad: number, ancho: number): boolean {
  if (desplazamiento <= 0) return false;
  return desplazamiento > Math.min(120, ancho / 3) || velocidad > 0.5;
}

/**
 * Deslizar desde el borde izquierdo para volver, en las pantallas que tienen «‹ Atrás».
 * La página sigue al dedo; al soltar, sale por la derecha y se vuelve, o regresa a su sitio.
 */
export function useDeslizarAtras(volver: () => void, activo = true) {
  const volverRef = useRef(volver);
  volverRef.current = volver;

  useEffect(() => {
    if (!activo) return;
    let estado: 'nada' | 'posible' | 'arrastrando' = 'nada';
    let x0 = 0,
      y0 = 0,
      ultimoX = 0,
      ultimoT = 0,
      velocidad = 0,
      dx = 0,
      pasadoUmbral = false;
    let pagina: HTMLElement | null = null;

    const inicio = (e: TouchEvent) => {
      if (!esHojaMovil() || e.touches.length !== 1 || document.querySelector('dialog[open]')) return;
      const t = e.touches[0];
      if (t.clientX > BORDE_PX) return;
      pagina = document.querySelector<HTMLElement>('.main .page') ?? document.querySelector<HTMLElement>('.page');
      if (!pagina) return;
      estado = 'posible';
      x0 = ultimoX = t.clientX;
      y0 = t.clientY;
      ultimoT = performance.now();
      velocidad = 0;
      dx = 0;
      pasadoUmbral = false;
    };

    const mover = (e: TouchEvent) => {
      if (estado === 'nada' || !pagina) return;
      const t = e.touches[0];
      const mx = t.clientX - x0;
      const my = t.clientY - y0;
      if (estado === 'posible') {
        if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) return void (estado = 'nada');
        if (mx < 10) return;
        estado = 'arrastrando';
        pagina.style.transition = 'none';
        pagina.classList.add('pagina-arrastrando');
      }
      e.preventDefault();
      dx = Math.max(0, mx);
      const pasado = dx > Math.min(120, pagina.offsetWidth / 3);
      if (pasado !== pasadoUmbral) {
        pasadoUmbral = pasado;
        vibrar('umbral');
      }
      pagina.style.transform = `translateX(${dx}px)`;
      const ahora = performance.now();
      if (ahora > ultimoT) velocidad = (t.clientX - ultimoX) / (ahora - ultimoT);
      ultimoX = t.clientX;
      ultimoT = ahora;
    };

    const fin = () => {
      if (estado !== 'arrastrando' || !pagina) return void (estado = 'nada');
      estado = 'nada';
      const p = pagina;
      p.classList.remove('pagina-arrastrando');
      if (debeVolver(dx, velocidad, p.offsetWidth)) {
        p.style.transition = `transform 220ms ${CURVA_HOJA}, opacity 220ms ease-out`;
        p.style.transform = 'translateX(100%)';
        p.style.opacity = '0.6';
        window.setTimeout(() => {
          volverRef.current();
          // La pantalla anterior aparece en su sitio, sin heredar el desplazamiento.
          requestAnimationFrame(() => {
            p.style.transition = 'none';
            p.style.transform = '';
            p.style.opacity = '';
            requestAnimationFrame(() => (p.style.transition = ''));
          });
        }, 200);
      } else {
        p.style.transition = `transform 300ms ${CURVA_HOJA}`;
        p.style.transform = '';
        window.setTimeout(() => (p.style.transition = ''), 320);
      }
    };

    document.addEventListener('touchstart', inicio, { passive: true });
    document.addEventListener('touchmove', mover, { passive: false });
    document.addEventListener('touchend', fin);
    document.addEventListener('touchcancel', fin);
    return () => {
      document.removeEventListener('touchstart', inicio);
      document.removeEventListener('touchmove', mover);
      document.removeEventListener('touchend', fin);
      document.removeEventListener('touchcancel', fin);
    };
  }, [activo]);
}
