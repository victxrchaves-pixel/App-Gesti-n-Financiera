import { vibrar } from '../lib/haptica';
import { datosDeMoneda } from '../lib/money';
import { importeVisible, teclear, type Tecla } from '../lib/teclado';
import { Icon } from './Icon';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'borrar'] as const;

/** El importe en grande de las altas rápidas; se encoge para caber siempre en una línea. */
export function CifraTecleada({
  texto,
  etiqueta = 'Importe',
  moneda,
}: {
  texto: string;
  etiqueta?: string;
  /** Moneda del importe si no es la principal (una cuenta en dólares). */
  moneda?: string;
}) {
  const m = datosDeMoneda(moneda);
  const visible = importeVisible(texto, m.decimal, m.miles);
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
      {m.delante ? (
        <>
          <span className="rapido-moneda">{m.simbolo}</span>
          {visible}
        </>
      ) : (
        <>
          {visible}
          <span className="rapido-moneda"> {m.simbolo}</span>
        </>
      )}
    </output>
  );
}

/** Teclado numérico propio: cifras, coma decimal y borrar, con un toque háptico por tecla. */
export function TecladoNumerico({
  texto,
  onCambio,
  moneda,
}: {
  texto: string;
  onCambio: (texto: string) => void;
  /** Moneda del importe si no es la principal: decide si la tecla decimal es coma o punto. */
  moneda?: string;
}) {
  const decimal = datosDeMoneda(moneda).decimal;
  const pulsar = (t: Tecla) => {
    vibrar('tecla');
    onCambio(teclear(texto, t, decimal));
  };
  return (
    <div className="rapido-teclado" role="group" aria-label="Teclado numérico">
      {TECLAS.map((t) => (
        <button
          key={t}
          type="button"
          className="rapido-tecla"
          aria-label={
            t === 'borrar' ? 'Borrar' : t === ',' ? (decimal === ',' ? 'Coma decimal' : 'Punto decimal') : undefined
          }
          onClick={() => pulsar(t)}
        >
          {t === 'borrar' ? <Icon name="tecla-borrar" size={24} stroke={1.75} /> : t === ',' ? decimal : t}
        </button>
      ))}
    </div>
  );
}
