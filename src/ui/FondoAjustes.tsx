import type { Ajustes } from '../db/types';
import { guardarAjustes } from '../db/repo';
import {
  ESTILOS_FONDO,
  PALETAS_FONDO,
  colorPlano,
  estiloFondo,
  mismosTonos,
  muestraCss,
  tonosFondo,
} from '../lib/fondo';

import { Segmented } from './Segmented';

/** Tarjeta de Ajustes para elegir el fondo de la app: tema, estilo y paleta. */
export function FondoAjustes({ ajustes }: { ajustes: Ajustes }) {
  const estilo = estiloFondo(ajustes);
  const tonos = tonosFondo(ajustes);
  const elegida = PALETAS_FONDO.find((p) => mismosTonos(p.tonos, tonos));
  return (
    <section className="card" aria-labelledby="ajustes-fondo">
      <div className="card-header">
        <h2 className="card-title" id="ajustes-fondo">
          Fondo
        </h2>
      </div>
      <div className="fondo-seccion">
        <span className="field-label">Apariencia</span>
        <Segmented
          etiqueta="Apariencia"
          valor={ajustes.tema ?? 'claro'}
          opciones={
            [
              { valor: 'claro', texto: 'Claro' },
              { valor: 'oscuro', texto: 'Oscuro' },
              { valor: 'sistema', texto: 'Sistema' },
            ] as const
          }
          onChange={(tema) => void guardarAjustes({ tema })}
        />
      </div>
      <p className="muted">
        El color que se ve detrás de las tarjetas. «Plano» es un solo color liso (con Blanco, el de por defecto);
        «Animado» y «Quieto» usan un degradado, con o sin movimiento.
      </p>

      <div className="fondo-seccion">
        <span className="field-label">Estilo</span>
        <Segmented
          opciones={ESTILOS_FONDO}
          valor={estilo}
          onChange={(fondoEstilo) => void guardarAjustes({ fondoEstilo })}
          etiqueta="Estilo del fondo"
        />
      </div>

      <div className="fondo-seccion">
        <span className="field-label">Colores</span>
        <ul className="fondo-paletas">
          {PALETAS_FONDO.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="fondo-paleta"
                aria-pressed={elegida?.id === p.id}
                onClick={() => void guardarAjustes({ fondoColores: p.id === 'blanco' ? null : p.tonos })}
              >
                <span
                  className="fondo-paleta-muestra"
                  style={{ background: estilo === 'plano' ? colorPlano(p.tonos) : muestraCss(p.tonos) }}
                  aria-hidden="true"
                />
                {p.nombre}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
