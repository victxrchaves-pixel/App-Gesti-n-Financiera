import { useEffect, useRef } from 'react';

/**
 * Barra de arriba del móvil, como en las apps del iPhone: al bajar, el título grande se va con el
 * contenido y aparece aquí en pequeño, sobre un fondo translúcido que tapa lo que pasa por debajo de
 * la isla. Tocarla vuelve arriba del todo, como tocar la hora en iOS.
 */
export function BarraTitulo({ ruta }: { ruta: string }) {
  const barra = useRef<HTMLDivElement>(null);
  const texto = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>('.main');
    const el = barra.current;
    if (!main || !el) return;
    let pendiente = 0;
    const medir = () => {
      pendiente = 0;
      const h1 = main.querySelector<HTMLElement>('.page h1, .page .page-title');
      if (texto.current && h1) texto.current.textContent = h1.textContent;
      const abajo = el.getBoundingClientRect().bottom;
      // Fondo en cuanto algo pasa por debajo; título cuando el grande ya no se ve.
      el.dataset.fondo = String(main.scrollTop > 2);
      el.dataset.titulo = String(!!h1 && h1.getBoundingClientRect().bottom < abajo);
      // Las cabeceras fijas (la fecha de cada día) solo llevan fondo mientras están pegadas arriba.
      // También mientras la siguiente la empuja hacia arriba.
      for (const c of main.querySelectorAll<HTMLElement>('.day-header')) {
        const r = c.getBoundingClientRect();
        c.dataset.fijo = String(r.top < abajo + 1.5 && r.bottom > 0);
      }
    };
    const programar = () => {
      if (!pendiente) pendiente = requestAnimationFrame(medir);
    };
    medir();
    // El título puede cambiar al cargar los datos (p. ej. el nombre del negocio).
    const vigilar = new MutationObserver(programar);
    vigilar.observe(main, { childList: true, subtree: true, characterData: true });
    main.addEventListener('scroll', programar, { passive: true });
    return () => {
      cancelAnimationFrame(pendiente);
      vigilar.disconnect();
      main.removeEventListener('scroll', programar);
    };
  }, [ruta]);

  return (
    <div
      ref={barra}
      className="barra-titulo"
      data-fondo="false"
      data-titulo="false"
      aria-hidden="true"
      onClick={() => document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <span ref={texto} className="barra-titulo-texto" />
    </div>
  );
}
