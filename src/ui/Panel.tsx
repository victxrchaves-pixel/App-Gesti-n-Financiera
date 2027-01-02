import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { formatMoney, datosDeMoneda, separadorDecimal } from '../lib/money';
import { Icon, type IconName } from './Icon';
import { useCifraAnimada } from './entrada';

/** Importe protagonista: la parte entera grande y los céntimos más pequeños («9.864» «,74 €»). */
export function ImporteGrande({
  cents,
  className = '',
  ocultable = false,
  moneda,
}: {
  ocultable?: boolean;
  cents: number;
  className?: string;
  /** Moneda de la cifra si no es la principal (el saldo de una cuenta en dólares, por ejemplo). */
  moneda?: string;
}) {
  const [oculto, set] = useState(() => ocultable && sessionStorage.getItem('neto-privado') === '1');
  // La cifra cuenta hasta su valor la primera vez que se ve en la sesión y cuando cambia.
  const animado = useCifraAnimada(cents, 'importe-grande');
  const final = oculto ? '••••••' : formatMoney(cents, { moneda });
  const texto = oculto ? final : formatMoney(animado, { moneda });
  const coma = texto.lastIndexOf(datosDeMoneda(moneda).decimal);
  return (
    <>
      <span key={final} className={`big-amount ${className}`.trim()} aria-label={final}>
        <span aria-hidden="true">{coma > 0 ? texto.slice(0, coma) : texto}</span>
        {coma > 0 && <small aria-hidden="true">{texto.slice(coma)}</small>}
      </span>
      {ocultable && (
        <button
          type="button"
          className="btn btn-ghost btn-icon neto-eye"
          aria-label={oculto ? 'Mostrar saldo' : 'Ocultar saldo'}
          onClick={() => {
            sessionStorage.setItem('neto-privado', oculto ? '0' : '1');
            set(!oculto);
          }}
        >
          {oculto ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      )}
    </>
  );
}

/** Un importe con los céntimos en gris («1.234,56 €»): la parte entera es la que se lee. */
export function Cifra({
  cents,
  className,
  signo,
  moneda,
}: {
  cents: number;
  className?: string;
  signo?: 'siempre' | 'auto';
  /** Moneda del importe si no es la principal (una cuenta en dólares). */
  moneda?: string;
}) {
  return (
    <TextoCifra
      texto={formatMoney(cents, { ...(signo ? { signo } : {}), moneda })}
      className={className}
      decimal={datosDeMoneda(moneda).decimal}
    />
  );
}
export function TextoCifra({ texto, className, decimal }: { texto: string; className?: string; decimal?: string }) {
  const coma = texto.lastIndexOf(decimal ?? separadorDecimal());
  if (coma < 0) return <span className={className}>{texto}</span>;
  return (
    <span className={className}>
      {texto.slice(0, coma)}
      <span className="cifra-dec">{texto.slice(coma)}</span>
    </span>
  );
}

/** Un importe que cuenta hasta su valor (ver useCifraAnimada); el lector de pantalla oye solo el final. */
export function CifraAnimada({
  cents,
  nombre,
  className,
  as: Etiqueta = 'div',
}: {
  cents: number;
  nombre: string;
  className?: string;
  as?: 'div' | 'strong' | 'span';
}) {
  const animado = useCifraAnimada(cents, nombre);
  const final = formatMoney(cents);
  return (
    <Etiqueta className={className} aria-label={final}>
      <span aria-hidden="true">{formatMoney(animado)}</span>
    </Etiqueta>
  );
}

export interface Accion {
  icono: IconName;
  texto: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
}

/** Fila de botones redondos con su texto debajo, para las acciones principales de un inicio. */
export function AccionesRedondas({ acciones }: { acciones: readonly Accion[] }) {
  return (
    <div className="round-actions">
      {acciones.map((a) => {
        const contenido = (
          <>
            <span className="round-action-icon" aria-hidden="true">
              <Icon name={a.icono} size={22} stroke={2} />
            </span>
            <span className="round-action-text">{a.texto}</span>
          </>
        );
        return a.href ? (
          <a key={a.texto} className="round-action" href={a.href}>
            {contenido}
          </a>
        ) : (
          <button key={a.texto} type="button" className="round-action" onClick={a.onClick} disabled={a.disabled}>
            {contenido}
          </button>
        );
      })}
    </div>
  );
}

/** Tarjeta blanca con título, enlace opcional («Ver todos») y su contenido agrupado. */
export function TarjetaLista({
  titulo,
  enlace,
  children,
  className = '',
}: {
  titulo: string;
  enlace?: { texto: string; href: string };
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`list-card ${className}`.trim()}>
      <div className="list-card-header">
        <h2>{titulo}</h2>
        {enlace && (
          <a className="list-card-link" href={enlace.href}>
            {enlace.texto}
          </a>
        )}
      </div>
      {children}
    </section>
  );
}
