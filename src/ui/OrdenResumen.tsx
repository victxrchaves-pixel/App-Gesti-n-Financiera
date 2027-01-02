import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { guardarAjustes } from '../db/repo';
import { vibrar } from '../lib/haptica';
import { mover, type Widget } from '../lib/personalizar';
import { Icon, type IconName } from './Icon';

/** Nombre e icono de cada tarjeta del resumen de Inicio (los mismos que en Inicio). */
export const TARJETA: Record<Widget, { texto: string; icono: IconName }> = {
  patrimonio: { texto: 'Patrimonio', icono: 'banco' },
  disponible: { texto: 'Disponible', icono: 'cuentas' },
  gastado: { texto: 'Gastado este mes', icono: 'gastos' },
  ahorro: { texto: 'Ahorro', icono: 'metas' },
  balance: { texto: 'Balance del mes', icono: 'informes' },
};

const ALTO = 56;

/**
 * Lista para ordenar las tarjetas del resumen de Inicio: se arrastra cada una por su asa (o se mueve
 * con las flechas del teclado). Se guarda al soltar, y se sincroniza con el resto de dispositivos.
 */
export function OrdenResumen({ orden }: { orden: Widget[] }) {
  const [lista, setLista] = useState(orden);
  const [arrastre, setArrastre] = useState<{ i: number; dy: number } | null>(null);
  const inicio = useRef(0);

  const guardar = (nueva: Widget[]) => {
    setLista(nueva);
    void guardarAjustes({ ordenResumen: nueva });
  };
  const destino = (a: { i: number; dy: number }) =>
    Math.max(0, Math.min(lista.length - 1, a.i + Math.round(a.dy / ALTO)));

  const empezar = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    inicio.current = e.clientY;
    setArrastre({ i, dy: 0 });
    vibrar('tecla');
  };
  const moverDedo = (e: PointerEvent<HTMLButtonElement>) => {
    if (!arrastre) return;
    const dy = e.clientY - inicio.current;
    const antes = destino(arrastre);
    const siguiente = { i: arrastre.i, dy };
    if (destino(siguiente) !== antes) vibrar('seleccion');
    setArrastre(siguiente);
  };
  const soltar = () => {
    if (!arrastre) return;
    const hasta = destino(arrastre);
    setArrastre(null);
    if (hasta !== arrastre.i) guardar(mover(lista, arrastre.i, hasta));
  };
  const teclado = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const paso = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!paso || i + paso < 0 || i + paso >= lista.length) return;
    e.preventDefault();
    guardar(mover(lista, i, i + paso));
    // El foco sigue al asa de la tarjeta movida.
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-asa="${lista[i]}"]`)?.focus());
  };

  const hasta = arrastre ? destino(arrastre) : -1;
  return (
    <ol className="orden-resumen" style={{ '--alto-fila': `${ALTO}px` } as CSSProperties}>
      {lista.map((w, i) => {
        // Mientras se arrastra una, las que quedan entre su sitio y el nuevo se apartan una fila.
        let desplazar = 0;
        if (arrastre && i !== arrastre.i) {
          if (arrastre.i < i && i <= hasta) desplazar = -ALTO;
          else if (hasta <= i && i < arrastre.i) desplazar = ALTO;
        }
        const cogida = arrastre?.i === i;
        return (
          <li
            key={w}
            className={`orden-resumen-fila${cogida ? ' is-cogida' : ''}`}
            style={{ transform: `translateY(${cogida ? arrastre.dy : desplazar}px)` }}
          >
            <span className="orden-resumen-pos" aria-hidden="true">
              {(cogida ? hasta : i + Math.sign(desplazar / ALTO)) + 1}
            </span>
            <span className="orden-resumen-icono" aria-hidden="true">
              <Icon name={TARJETA[w].icono} size={16} stroke={2} />
            </span>
            <span className="orden-resumen-texto">{TARJETA[w].texto}</span>
            <button
              type="button"
              className="orden-resumen-asa"
              data-asa={w}
              aria-label={`Mover ${TARJETA[w].texto}, posición ${i + 1} de ${lista.length}. Usa las flechas arriba y abajo.`}
              onPointerDown={empezar(i)}
              onPointerMove={moverDedo}
              onPointerUp={soltar}
              onPointerCancel={soltar}
              onKeyDown={teclado(i)}
            >
              <Icon name="arrastrar" size={18} stroke={2} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
