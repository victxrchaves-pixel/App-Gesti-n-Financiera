import { vibrar } from '../lib/haptica';
import { monedaDelante, separadorDecimal, simboloMoneda } from '../lib/money';
import { importeVisible, teclear, type Tecla } from '../lib/teclado';
import { Icon } from './Icon';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'borrar'] as const;

/** El importe en grande de las altas rápidas; se encoge para caber siempre en una línea. */
export function CifraTecleada({ texto, etiqueta = 'Importe' }: { texto: string; etiqueta?: string }) {
  const visible = importeVisible(texto);
  const largo = visible.length > 11 ? 'l' : visible.length > 7 ? 'm' : undefined;
  return (
    <output
      // Una clave por cifra hace que el pulso se repita con cada tecla.
      key={texto}
      className="rapido-cifra num"
      aria-live="polite"
      aria-label={etiqueta}
      data-largo={largo}
      data-pulso={texto ? '' : undefined}
    >
      {monedaDelante() ? (
        <>
          <span className="rapido-moneda">{simboloMoneda()}</span>
          {visible}
        </>
      ) : (
        <>
          {visible}
          <span className="rapido-moneda"> {simboloMoneda()}</span>
        </>
      )}
    </output>
  );
}

/** Teclado numérico propio: cifras, coma decimal y borrar, con un toque háptico por tecla. */
export function TecladoNumerico({ texto, onCambio }: { texto: string; onCambio: (texto: string) => void }) {
  const pulsar = (t: Tecla) => {
    vibrar('tecla');
    onCambio(teclear(texto, t));
  };
  return (
    <div className="rapido-teclado" role="group" aria-label="Teclado numérico">
      {TECLAS.map((t) => (
        <button
          key={t}
          type="button"
          className="rapido-tecla"
          aria-label={
            t === 'borrar'
              ? 'Borrar'
              : t === ','
                ? separadorDecimal() === ','
                  ? 'Coma decimal'
                  : 'Punto decimal'
                : undefined
          }
          onClick={() => pulsar(t)}
        >
          {t === 'borrar' ? <Icon name="tecla-borrar" size={24} stroke={1.75} /> : t === ',' ? separadorDecimal() : t}
        </button>
      ))}
    </div>
  );
}
