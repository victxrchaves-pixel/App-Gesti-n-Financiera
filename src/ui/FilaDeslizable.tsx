import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { CURVA_HOJA, esHojaMovil } from './hoja';
import { vibrar } from '../lib/haptica';

export interface AccionFila {
  texto: string;
  icono: IconName;
  tono?: 'peligro' | 'exito' | 'neutro';
  alPulsar: () => void;
}

const ANCHO_ACCION = 76;
/** Hueco entre la fila y su primera acción (y entre acciones), igual que en CSS. */
const HUECO = 8;

/** Al soltar: abre las acciones, las cierra o (deslizando casi toda la fila) lanza la primera. */
export function finDeslizar(
  desplazamiento: number,
  velocidad: number,
  anchoAcciones: number,
  anchoFila: number,
): 'abrir' | 'cerrar' | 'lanzar' {
  const d = -desplazamiento;
  if (d > anchoFila * 0.6) return 'lanzar';
  if (velocidad < -0.5) return 'abrir';
  if (velocidad > 0.5) return 'cerrar';
  return d > anchoAcciones / 2 ? 'abrir' : 'cerrar';
}

/**
 * Fila que se desliza hacia la izquierda para enseñar sus acciones, como en Mail o Mensajes.
 * Deslizar casi toda la fila lanza la primera acción. Tocar la fila abierta la cierra.
 * Solo en el móvil; en el ordenador la fila queda igual y las acciones siguen dentro de su ficha.
 */
export function FilaDeslizable({ acciones, children }: { acciones: AccionFila[]; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const contenido = useRef<HTMLDivElement>(null);
  const abierta = useRef(false);
  const ocultar = useRef(0);
  const accionesRef = useRef(acciones);
  accionesRef.current = acciones;
  const ancho = acciones.length * (ANCHO_ACCION + HUECO);

  const mover = (x: number, animado: boolean) => {
    const el = contenido.current;
    if (!el) return;
    el.style.transition = animado ? `transform 320ms ${CURVA_HOJA}` : 'none';
    el.style.transform = x ? `translateX(${x}px)` : '';
    // Al cerrarse, las acciones siguen visibles hasta que la fila ha vuelto a su sitio.
    window.clearTimeout(ocultar.current);
    if (x < 0 || !animado) caja.current?.setAttribute('data-abierta', String(x < 0));
    else ocultar.current = window.setTimeout(() => caja.current?.setAttribute('data-abierta', 'false'), 320);
  };
  const cerrar = () => {
    abierta.current = false;
    mover(0, true);
  };

  useEffect(() => {
    const el = contenido.current;
    const fila = caja.current;
    if (!el || !fila || !ancho) return;
    let estado: 'nada' | 'posible' | 'arrastrando' = 'nada';
    let x0 = 0,
      y0 = 0,
      base = 0,
      x = 0,
      ultimoX = 0,
      ultimoT = 0,
      velocidad = 0,
      lanzar = false;

    const inicio = (e: TouchEvent) => {
      if (!esHojaMovil() || e.touches.length !== 1) return;
      const t = e.touches[0];
      estado = 'posible';
      x0 = ultimoX = t.clientX;
      y0 = t.clientY;
      ultimoT = performance.now();
      base = abierta.current ? -ancho : 0;
      x = base;
      velocidad = 0;
      lanzar = false;
    };
    const moverDedo = (e: TouchEvent) => {
      if (estado === 'nada') return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (estado === 'posible') {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return void (estado = 'nada');
        if (Math.abs(dx) < 8) return;
        estado = 'arrastrando';
        fila.dataset.arrastrando = 'true';
      }
      e.preventDefault();
      // Hacia la derecha, más allá del sitio, apenas se mueve.
      const crudo = base + dx;
      x = crudo > 0 ? crudo / 5 : crudo;
      const pasa = -x > el.offsetWidth * 0.6;
      if (pasa !== lanzar) {
        lanzar = pasa;
        vibrar('umbral');
      }
      fila.dataset.lanzar = String(pasa);
      mover(x, false);
      const ahora = performance.now();
      if (ahora > ultimoT) velocidad = (t.clientX - ultimoX) / (ahora - ultimoT);
      ultimoX = t.clientX;
      ultimoT = ahora;
    };
    const fin = () => {
      if (estado !== 'arrastrando') return void (estado = 'nada');
      estado = 'nada';
      delete fila.dataset.arrastrando;
      delete fila.dataset.lanzar;
      const decision = finDeslizar(x, velocidad, ancho, el.offsetWidth);
      if (decision === 'lanzar') {
        abierta.current = false;
        mover(0, true);
        accionesRef.current[0]?.alPulsar();
      } else if (decision === 'abrir') {
        abierta.current = true;
        mover(-ancho, true);
      } else cerrar();
    };
    // Tocar la fila abierta la cierra en vez de abrirla.
    const alTocar = (e: MouseEvent) => {
      if (!abierta.current) return;
      e.preventDefault();
      e.stopPropagation();
      cerrar();
    };
    // Tocar cualquier otro sitio también la cierra.
    const fuera = (e: TouchEvent) => {
      if (abierta.current && !fila.contains(e.target as Node)) cerrar();
    };
    el.addEventListener('touchstart', inicio, { passive: true });
    el.addEventListener('touchmove', moverDedo, { passive: false });
    el.addEventListener('touchend', fin);
    el.addEventListener('touchcancel', fin);
    el.addEventListener('click', alTocar, true);
    document.addEventListener('touchstart', fuera, { passive: true });
    return () => {
      el.removeEventListener('touchstart', inicio);
      el.removeEventListener('touchmove', moverDedo);
      el.removeEventListener('touchend', fin);
      el.removeEventListener('touchcancel', fin);
      el.removeEventListener('click', alTocar, true);
      document.removeEventListener('touchstart', fuera);
    };
    // Las acciones se leen de accionesRef: lo que importa aquí es cuántas hay.
  }, [ancho]);

  if (!acciones.length) return <>{children}</>;
  return (
    <div ref={caja} className="fila-deslizable" data-abierta="false">
      <div className="fila-acciones" style={{ width: ancho }}>
        {acciones.map((a) => (
          <button
            key={a.texto}
            type="button"
            className={`fila-accion fila-accion-${a.tono ?? 'neutro'}`}
            tabIndex={-1}
            onClick={() => {
              cerrar();
              a.alPulsar();
            }}
          >
            <Icon name={a.icono} size={20} />
            <span>{a.texto}</span>
          </button>
        ))}
      </div>
      <div ref={contenido} className="fila-contenido">
        {children}
      </div>
    </div>
  );
}
