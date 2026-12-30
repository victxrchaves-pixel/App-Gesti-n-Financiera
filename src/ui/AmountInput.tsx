import { useState } from 'react';
import type { CSSProperties } from 'react';
import { centsToInput, datosDeMoneda, parseMoney } from '../lib/money';

/**
 * Campo de importe: guarda el texto mientras se escribe y entrega céntimos (o null si no es válido).
 */
export function useAmountField(inicial?: number, moneda?: string) {
  const [texto, setTexto] = useState(inicial === undefined ? '' : centsToInput(inicial, moneda));
  return { texto, setTexto, cents: parseMoney(texto, datosDeMoneda(moneda).decimal) };
}

export function AmountInput({
  texto,
  onChange,
  grande = false,
  autoFocus = false,
  permitirNegativo = false,
  id,
  etiqueta,
  moneda,
}: {
  texto: string;
  onChange: (t: string) => void;
  grande?: boolean;
  autoFocus?: boolean;
  permitirNegativo?: boolean;
  id?: string;
  /** Nombre para lectores de pantalla cuando el campo no tiene una etiqueta visible. */
  etiqueta?: string;
  /** Moneda del importe si no es la principal (una cuenta en dólares). */
  moneda?: string;
}) {
  const { simbolo, delante, decimal } = datosDeMoneda(moneda);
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
        placeholder={`0${decimal}00`}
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
