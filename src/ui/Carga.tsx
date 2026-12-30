import type { ReactNode } from 'react';
import { BrandMark } from './Icon';

/**
 * Pantalla de carga de Neto: la «n» arriba, qué está pasando y, mientras se espera, un boceto de
 * Inicio (la banda y unas filas) que brilla. Así, al llegar los datos, la app ocupa el mismo sitio
 * y no hay salto. Sin boceto (`boceto={false}`), para los avisos con botones (sin conexión, error).
 */
export function PantallaCarga({
  titulo,
  texto,
  boceto = true,
  esperando,
  dentro = false,
  children,
}: {
  titulo: string;
  texto?: ReactNode;
  boceto?: boolean;
  /** Un punto que late con este texto: la app sigue intentándolo sola (p. ej., sin conexión). */
  esperando?: string;
  /** Dentro de otra pantalla que ya pone el fondo y los márgenes (la de la cuenta). */
  dentro?: boolean;
  children?: ReactNode;
}) {
  const clase = ['carga', boceto && 'carga-esperando', dentro && 'carga-dentro'].filter(Boolean).join(' ');
  return (
    <div className={clase} role="status" aria-live="polite">
      <span className="carga-marca" aria-hidden="true">
        <BrandMark size={28} />
      </span>
      <h1 className="carga-titulo">{titulo}</h1>
      {texto && <p className="carga-texto">{texto}</p>}
      {esperando && (
        <p className="carga-latiendo">
          <span aria-hidden="true" />
          {esperando}
        </p>
      )}
      {children}
      {boceto && <Boceto />}
    </div>
  );
}

/** El esqueleto de Inicio: la banda con lo disponible del mes y tres movimientos. */
function Boceto() {
  return (
    <div className="carga-boceto" aria-hidden="true">
      <div className="carga-banda">
        <span className="carga-linea carga-corta" />
        <span className="carga-linea carga-cifra" />
        <span className="carga-barra" />
        <span className="carga-pastillas">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="carga-hoja">
        {[0, 1, 2].map((i) => (
          <div className="carga-fila" key={i} style={{ animationDelay: `${300 + i * 60}ms` }}>
            <span className="carga-circulo" />
            <span className="carga-lineas">
              <span className="carga-linea" />
              <span className="carga-linea carga-corta" />
            </span>
            <span className="carga-linea carga-importe" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Lo primero que se ve mientras abre la base de datos: solo la «n», en el mismo sitio que en `index.html`. */
export function Arranque() {
  return (
    <div className="carga" aria-hidden="true">
      <span className="carga-marca">
        <BrandMark size={28} />
      </span>
    </div>
  );
}
