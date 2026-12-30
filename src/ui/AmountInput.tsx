import { useState } from 'react';
import type { CSSProperties } from 'react';
import { centsToInput, monedaDelante, parseMoney, separadorDecimal, simboloMoneda } from '../lib/money';

/**
 * Campo de importe: guarda el texto mientras se escribe y entrega céntimos (o null si no es válido).
 */
export function useAmountField(inicial?: number) {
  const [texto, setTexto] = useState(inicial === undefined ? '' : centsToInput(inicial));
  return { texto, setTexto, cents: parseMoney(texto) };
}

export function AmountInput({
  texto,
  onChange,
  grande = false,
  autoFocus = false,
  permitirNegativo = false,
  id,
  etiqueta,
}: {
  texto: string;
  onChange: (t: string) => void;
  grande?: boolean;
  autoFocus?: boolean;
  permitirNegativo?: boolean;
  id?: string;
  /** Nombre para lectores de pantalla cuando el campo no tiene una etiqueta visible. */
  etiqueta?: string;
}) {
  const simbolo = simboloMoneda();
  const delante = monedaDelante();
  return (
    <div
      className={`input-wrap${delante ? ' con-prefijo' : ''}`}
      style={delante ? ({ '--prefijo-car': simbolo.length } as CSSProperties) : undefined}
    >
      {delante && <span className="prefix">{simbolo}</span>}
      <input
        id={id}
        aria-label={etiqueta}
        className={`input num${grande ? ' input-amount' : ''}`}
        inputMode="decimal"
        placeholder={`0${separadorDecimal()}00`}
        value={texto}
        autoFocus={autoFocus}
        data-autofocus={autoFocus ? true : undefined}
        onChange={(e) => {
          const v = e.target.value;
          const permitido = permitirNegativo ? /^[-−]?[\d.,]*$/ : /^[\d.,]*$/;
          if (permitido.test(v)) onChange(v);
        }}
      />
      {!delante && <span className="suffix">{simbolo}</span>}
    </div>
  );
}
