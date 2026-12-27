import { useEffect, useRef, useState, type ReactNode } from 'react';
import { config } from '../config/neto.config';
import { formatMoney } from '../lib/money';
import { LogoGoogle } from './CuentaFlujo';
import { BrandMark, Icon } from './Icon';

const PANTALLAS = config.alta.bienvenida;
const CADA_MS = 5000;

/** Dibujo de cada pantalla: una pieza de la app en pequeño, con datos inventados. */
function Ilustracion({ id }: { id: (typeof PANTALLAS)[number]['id'] }) {
  if (id === 'vistazo')
    return (
      <div className="bv-ilus" aria-hidden="true">
        <div className="bv-tarjeta">
          <span className="bv-etiqueta">Patrimonio</span>
          <b className="bv-cifra">{formatMoney(1248035)}</b>
          {(
            [
              ['banco', 'Cuenta nómina', 324010],
              ['ahorro', 'Ahorro', 890000],
              ['efectivo', 'Efectivo', 34025],
            ] as const
          ).map(([icono, nombre, cents]) => (
            <span key={nombre} className="bv-fila">
              <span className="bv-icono">
                <Icon name={icono} size={16} />
              </span>
              <span>{nombre}</span>
              <b>{formatMoney(cents)}</b>
            </span>
          ))}
        </div>
      </div>
    );
  if (id === 'control')
    return (
      <div className="bv-ilus" aria-hidden="true">
        <div className="bv-tarjeta">
          <span className="bv-etiqueta">Presupuesto de diciembre</span>
          {(
            [
              ['comida', 'Comida', 62],
              ['casa', 'Casa', 84],
              ['ocio', 'Ocio', 35],
            ] as const
          ).map(([icono, nombre, uso]) => (
            <span key={nombre} className="bv-barra">
              <span className="bv-icono">
                <Icon name={icono} size={16} />
              </span>
              <span className="bv-barra-texto">
                <span>{nombre}</span>
                <span className="bv-pista" style={{ ['--uso' as string]: `${uso}%` }} />
              </span>
              <b>{uso} %</b>
            </span>
          ))}
        </div>
        <span className="bv-chip">
          <Icon name="calendario" size={14} /> Luz · se cobra el día 5
        </span>
      </div>
    );
  return (
    <div className="bv-ilus" aria-hidden="true">
      <div className="bv-tarjeta">
        <span className="bv-espacios">
          <span>Personal</span>
          <span className="activo">Negocio</span>
        </span>
        <span className="bv-fila">
          <span className="bv-icono">
            <Icon name="facturas" size={16} />
          </span>
          <span>Factura · Estudio Norte</span>
          <b>{formatMoney(121000)}</b>
        </span>
        <span className="bv-fila">
          <span className="bv-icono">
            <Icon name="impuestos" size={16} />
          </span>
          <span>IVA del trimestre</span>
          <b>≈ {formatMoney(63000)}</b>
        </span>
      </div>
    </div>
  );
}

/**
 * Primera pantalla: tres pantallas que pasan solas y, abajo, crear cuenta o iniciar sesión.
 * Sin Google (app de escritorio), un solo botón para empezar en este dispositivo.
 */
export function Bienvenida({
  conCuenta,
  abriendo,
  error,
  onCuenta,
  onEmpezar,
}: {
  conCuenta: boolean;
  abriendo: boolean;
  error: string | null;
  onCuenta: () => void;
  onEmpezar: () => void;
}) {
  const [actual, setActual] = useState(0);
  const [parado, setParado] = useState(false);
  const inicioToque = useRef<number | null>(null);

  useEffect(() => {
    if (parado) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setActual((i) => (i + 1) % PANTALLAS.length);
    }, CADA_MS);
    return () => window.clearInterval(t);
  }, [parado, actual]);

  const ir = (i: number) => setActual((i + PANTALLAS.length) % PANTALLAS.length);

  let acciones: ReactNode;
  if (conCuenta)
    acciones = (
      <>
        <button type="button" className="btn btn-primary btn-lg" disabled={abriendo} onClick={onCuenta}>
          {abriendo ? 'Abriendo Google…' : 'Crear cuenta'}
        </button>
        <button type="button" className="btn btn-secondary btn-lg" disabled={abriendo} onClick={onCuenta}>
          <LogoGoogle />
          Iniciar sesión
        </button>
        <p className="bv-nota">
          Con tu cuenta de Google. Tus datos se cifran en tu dispositivo con una contraseña que solo tú conoces.
        </p>
      </>
    );
  else
    acciones = (
      <>
        <button type="button" className="btn btn-primary btn-lg" onClick={onEmpezar}>
          Empezar
        </button>
        <p className="bv-nota">Tus datos se guardan solo en este dispositivo.</p>
      </>
    );

  return (
    <div className="bienvenida">
      <div className="bv-marca">
        <span className="brand-mark">
          <BrandMark size={30} />
        </span>
        <span>Neto</span>
      </div>

      <section
        className="bv-carrusel"
        aria-roledescription="carrusel"
        aria-label="Qué puedes hacer con Neto"
        onPointerDown={(e) => {
          inicioToque.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (inicioToque.current === null) return;
          const dx = e.clientX - inicioToque.current;
          inicioToque.current = null;
          if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
        }}
        onFocus={() => setParado(true)}
        onBlur={() => setParado(false)}
      >
        <div className="bv-pantallas">
          {PANTALLAS.map((p, i) => (
            <div
              key={p.id}
              className="bv-pantalla"
              role="group"
              aria-roledescription="pantalla"
              aria-label={`${i + 1} de ${PANTALLAS.length}`}
              aria-hidden={i !== actual}
              data-activa={i === actual}
            >
              <Ilustracion id={p.id} />
              <h1 className="bv-titulo">{p.titulo}</h1>
              <p className="bv-texto">{p.texto}</p>
            </div>
          ))}
        </div>
        <div className="bv-puntos">
          {PANTALLAS.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Ver pantalla ${i + 1}`}
              aria-current={i === actual}
              onClick={() => ir(i)}
            >
              {/* La pastilla de la pantalla actual se llena mientras espera a pasar a la siguiente. */}
              <span key={i === actual ? `${actual}-lleno` : undefined} className={parado ? 'quieto' : undefined} />
            </button>
          ))}
        </div>
      </section>

      <div className="bv-acciones">
        {acciones}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
