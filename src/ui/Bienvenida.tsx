import { useEffect, useRef, useState, type ReactNode } from 'react';
import { textoEsperandoGoogle } from '../lib/nube';
import { config } from '../config/neto.config';
import { formatMoney } from '../lib/money';
import { LogoGoogle } from './CuentaFlujo';
import { BrandMark, Icon, Logotipo } from './Icon';

const PANTALLAS = config.alta.bienvenida;
const CADA_MS = 5000;

/** Una pieza flotante de la escena; `orden` escalona su entrada. */
function Pieza({ className, orden, children }: { className: string; orden: number; children: ReactNode }) {
  return (
    <div className={`bv-pieza ${className}`} style={{ ['--orden' as string]: orden }}>
      {children}
    </div>
  );
}

function Fila({ icono, nombre, valor }: { icono: string; nombre: string; valor: string }) {
  return (
    <span className="bv-fila">
      <span className="bv-icono">
        <Icon name={icono} size={16} />
      </span>
      <span>{nombre}</span>
      <b>{valor}</b>
    </span>
  );
}

/** Escena de cada pantalla: piezas de la app en grande, con datos inventados. */
function Escena({ id }: { id: (typeof PANTALLAS)[number]['id'] }) {
  if (id === 'vistazo')
    return (
      <div className="bv-escena" aria-hidden="true">
        <Pieza className="bv-tarjeta-negra" orden={0}>
          <span className="bv-tn-marca">
            <BrandMark size={22} />
          </span>
          <span className="bv-tn-numero">•••• 4821</span>
        </Pieza>
        <Pieza className="bv-principal" orden={1}>
          <span className="bv-etiqueta">Patrimonio</span>
          <b className="bv-cifra-grande">{formatMoney(1248035)}</b>
          <svg className="bv-linea" viewBox="0 0 200 48" preserveAspectRatio="none">
            <path d="M0 40 C 20 38, 30 30, 50 32 S 80 22, 100 24 S 140 10, 160 14 S 190 4, 200 6" />
          </svg>
          <Fila icono="banco" nombre="Cuenta nómina" valor={formatMoney(324010)} />
          <Fila icono="ahorro" nombre="Ahorro" valor={formatMoney(890000)} />
        </Pieza>
        <Pieza className="bv-flota bv-flota-a" orden={2}>
          <span className="bv-icono bv-icono-solido">
            <Icon name="ingreso" size={16} />
          </span>
          <span>
            <b>+1.850,00 €</b>
            <small>Nómina · hoy</small>
          </span>
        </Pieza>
        <Pieza className="bv-flota bv-flota-b" orden={3}>
          <b>+12 %</b>
          <small>este año</small>
        </Pieza>
      </div>
    );
  if (id === 'control')
    return (
      <div className="bv-escena" aria-hidden="true">
        <Pieza className="bv-anillo" orden={0}>
          <svg viewBox="0 0 120 120">
            <circle className="bv-anillo-pista" cx="60" cy="60" r="50" />
            <circle className="bv-anillo-uso" cx="60" cy="60" r="50" pathLength={100} />
          </svg>
          <span className="bv-anillo-texto">
            <b>68 %</b>
            <small>del mes</small>
          </span>
        </Pieza>
        <Pieza className="bv-principal bv-presupuesto" orden={1}>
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
        </Pieza>
        <Pieza className="bv-flota bv-flota-a" orden={2}>
          <span className="bv-icono bv-icono-solido">
            <Icon name="luz" size={16} />
          </span>
          <span>
            <b>Luz · 45,50 €</b>
            <small>Se cobra el día 5</small>
          </span>
        </Pieza>
        <Pieza className="bv-flota bv-flota-b" orden={3}>
          <Icon name="viaje" size={16} />
          <span>
            <b>Viaje</b>
            <small>70 % reunido</small>
          </span>
        </Pieza>
      </div>
    );
  return (
    <div className="bv-escena" aria-hidden="true">
      <Pieza className="bv-espacios-pieza" orden={0}>
        <span className="bv-espacios">
          <span>Personal</span>
          <span className="activo">Negocio</span>
        </span>
      </Pieza>
      <Pieza className="bv-principal bv-factura" orden={1}>
        <span className="bv-factura-cabeza">
          <span className="bv-icono">
            <Icon name="facturas" size={16} />
          </span>
          <span>
            <span className="bv-etiqueta">Factura 2026-024</span>
            <b>Estudio Norte</b>
          </span>
          <span className="bv-sello">
            <Icon name="check" size={12} /> Cobrada
          </span>
        </span>
        <b className="bv-cifra-grande">{formatMoney(121000)}</b>
        <span className="bv-desglose">
          <span>
            Base <b>{formatMoney(100000)}</b>
          </span>
          <span>
            IVA 21 % <b>{formatMoney(21000)}</b>
          </span>
        </span>
      </Pieza>
      <Pieza className="bv-flota bv-flota-a" orden={2}>
        <span className="bv-icono bv-icono-solido">
          <Icon name="impuestos" size={16} />
        </span>
        <span>
          <b>IVA del trimestre</b>
          <small>≈ {formatMoney(63000)} para apartar</small>
        </span>
      </Pieza>
      <Pieza className="bv-flota bv-flota-b" orden={3}>
        <Icon name="transferencia" size={16} />
        <span>
          <b>Pagarme</b>
          <small>{formatMoney(150000)}</small>
        </span>
      </Pieza>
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
          {abriendo ? textoEsperandoGoogle : 'Crear cuenta'}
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
        <Logotipo size={26} />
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
              <Escena id={p.id} />
              <div className="bv-letras">
                <h1 className="bv-titulo">{p.titulo}</h1>
                <p className="bv-texto">{p.texto}</p>
              </div>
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
