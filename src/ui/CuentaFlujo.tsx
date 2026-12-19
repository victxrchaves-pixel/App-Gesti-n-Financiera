import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { config } from '../config/neto.config';
import {
  confirmarClaves,
  cuentaTieneFrase,
  desbloquear,
  emailValido,
  enviarCodigo,
  leerEstado,
  prepararClaves,
  recuperarConCodigo,
  verificarCodigo,
  type ClavesPreparadas,
} from '../lib/nube';
import { codigoValido } from '../lib/claves';
import { Icon } from './Icon';

type Paso = 'email' | 'codigo' | 'comprobando' | 'frase-nueva' | 'recuperacion' | 'frase' | 'olvido' | 'lista';

const ORDEN_ALTA: Paso[] = ['email', 'codigo', 'frase-nueva', 'recuperacion'];
const ORDEN_ENTRAR: Paso[] = ['email', 'codigo', 'frase'];

/**
 * Crear cuenta o entrar, a pantalla completa: un paso por pantalla, título grande,
 * un solo campo y la acción principal abajo.
 */
export function CuentaFlujo({ onClose }: { onClose: () => void }) {
  const inicial = leerEstado();
  const [paso, setPaso] = useState<Paso>(inicial.userId ? 'comprobando' : 'email');
  const [alta, setAlta] = useState(true);
  const [email, setEmail] = useState(inicial.email ?? '');
  const [codigo, setCodigo] = useState('');
  const [frase, setFrase] = useState('');
  const [repetir, setRepetir] = useState('');
  const [recuperacion, setRecuperacion] = useState('');
  const [guardado, setGuardado] = useState(false);
  const [preparadas, setPreparadas] = useState<ClavesPreparadas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [enviadoEn, setEnviadoEn] = useState(0);
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => {
    if (paso !== 'codigo') return;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paso]);

  // Con la sesión abierta, mira si la cuenta ya tiene frase (creada en otro dispositivo).
  useEffect(() => {
    if (paso !== 'comprobando') return;
    let vivo = true;
    cuentaTieneFrase()
      .then((tiene) => {
        if (!vivo) return;
        setAlta(!tiene);
        setPaso(tiene ? 'frase' : 'frase-nueva');
      })
      .catch((e: Error) => {
        if (!vivo) return;
        setError(e.message);
        setPaso('email');
      });
    return () => {
      vivo = false;
    };
  }, [paso]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ocupado && paso !== 'recuperacion') onClose();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [ocupado, paso, onClose]);

  const ir = (p: Paso) => {
    setError(null);
    setPaso(p);
  };

  async function hacer(accion: () => Promise<void>) {
    setError(null);
    setOcupado(true);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const fraseError = (): string | null => {
    if (frase.length < config.nube.fraseMinima)
      return `La frase necesita al menos ${config.nube.fraseMinima} caracteres.`;
    if (frase !== repetir) return 'Las dos frases no coinciden.';
    return null;
  };

  const espera = Math.max(0, config.nube.reenviarSegundos - Math.floor((ahora - enviadoEn) / 1000));
  const cifras = codigo.length;
  const codigoListo = (config.nube.cifrasCodigo as readonly number[]).includes(cifras);
  const orden = alta ? ORDEN_ALTA : ORDEN_ENTRAR;
  const indice = orden.indexOf(paso);

  const atras: Partial<Record<Paso, () => void>> = {
    email: onClose,
    codigo: () => ir('email'),
    'frase-nueva': onClose,
    recuperacion: () => ir('frase-nueva'),
    frase: onClose,
    olvido: () => ir('frase'),
  };

  let contenido: ReactNode = null;
  if (paso === 'email')
    contenido = (
      <Pantalla
        titulo="Tu cuenta de Neto"
        texto="Escribe tu email y te enviaremos un código para entrar. Sin contraseñas. Si todavía no tienes cuenta, la creamos."
        error={error}
        accion={ocupado ? 'Enviando…' : 'Continuar'}
        deshabilitada={!emailValido(email) || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await enviarCodigo(email);
            setCodigo('');
            setEnviadoEn(Date.now());
            setAhora(Date.now());
            setPaso('codigo');
          })
        }
      >
        <label className="auth-field">
          <span className="sr-only">Email</span>
          <input
            className="auth-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </label>
      </Pantalla>
    );
  else if (paso === 'codigo')
    contenido = (
      <Pantalla
        titulo="Revisa tu email"
        texto={
          <>
            Te hemos enviado un código a <b>{email.trim().toLowerCase()}</b>. También puedes abrir el enlace del email
            en este navegador.
          </>
        }
        error={error}
        accion={ocupado ? 'Comprobando…' : 'Entrar'}
        deshabilitada={!codigoListo || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await verificarCodigo(email, codigo);
            setPaso('comprobando');
          })
        }
        pie={
          <button
            type="button"
            className="auth-link"
            disabled={espera > 0 || ocupado}
            onClick={() =>
              void hacer(async () => {
                await enviarCodigo(email);
                setCodigo('');
                setEnviadoEn(Date.now());
                setAhora(Date.now());
              })
            }
          >
            {espera > 0 ? `Reenviar código en ${espera} s` : 'Reenviar código'}
          </button>
        }
      >
        <CodigoCasillas
          valor={codigo}
          onChange={(v) => {
            setCodigo(v);
            setError(null);
          }}
        />
      </Pantalla>
    );
  else if (paso === 'comprobando')
    contenido = (
      <div className="auth-centro" role="status">
        <span className="auth-spinner" aria-hidden="true" />
        <span className="sr-only">Comprobando tu cuenta…</span>
      </div>
    );
  else if (paso === 'frase-nueva')
    contenido = (
      <Pantalla
        titulo="Protege tus datos"
        texto="Elige una frase. Con ella se cifran tus datos en tu dispositivo antes de subirlos: ni Neto puede leerlos. La pediremos al entrar en un dispositivo nuevo."
        error={error}
        accion={ocupado ? 'Preparando…' : 'Continuar'}
        deshabilitada={!frase || !repetir || ocupado}
        onSubmit={() => {
          const fallo = fraseError();
          if (fallo) return setError(fallo);
          return hacer(async () => {
            setPreparadas(await prepararClaves(frase));
            setGuardado(false);
            setPaso('recuperacion');
          });
        }}
      >
        <CampoFrase etiqueta="Frase" valor={frase} onChange={setFrase} nueva autoFocus />
        <CampoFrase etiqueta="Repite la frase" valor={repetir} onChange={setRepetir} nueva />
        <p className="auth-hint">
          Mejor varias palabras que solo tú sepas, p. ej. «mi gato duerme en la nevera». Mínimo{' '}
          {config.nube.fraseMinima} caracteres.
        </p>
      </Pantalla>
    );
  else if (paso === 'recuperacion' && preparadas)
    contenido = (
      <Pantalla
        titulo="Tu código de recuperación"
        texto="Si olvidas la frase, este código es la única forma de recuperar tus datos. Guárdalo fuera de Neto: en tu gestor de contraseñas o en papel."
        error={error}
        accion={ocupado ? 'Creando…' : 'Crear mi cuenta'}
        deshabilitada={!guardado || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await confirmarClaves(preparadas);
            setFrase('');
            setRepetir('');
            setPaso('lista');
          })
        }
      >
        <div className="auth-codigo" aria-label="Código de recuperación">
          {preparadas.codigo.split('-').map((g, i) => (
            <span key={i}>{g}</span>
          ))}
        </div>
        <div className="auth-codigo-acciones">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void navigator.clipboard?.writeText(preparadas.codigo)}
          >
            Copiar
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => descargar(preparadas.codigo)}>
            Descargar
          </button>
        </div>
        <label className="auth-check">
          <input type="checkbox" checked={guardado} onChange={(e) => setGuardado(e.target.checked)} />
          He guardado el código en un sitio seguro
        </label>
      </Pantalla>
    );
  else if (paso === 'frase')
    contenido = (
      <Pantalla
        titulo="Desbloquea tus datos"
        texto="Escribe la frase que elegiste al crear tu cuenta."
        error={error}
        accion={ocupado ? 'Abriendo…' : 'Desbloquear'}
        deshabilitada={!frase || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await desbloquear(frase);
            setFrase('');
            setPaso('lista');
          })
        }
        pie={
          <button type="button" className="auth-link" onClick={() => ir('olvido')}>
            He olvidado mi frase
          </button>
        }
      >
        <CampoFrase etiqueta="Frase" valor={frase} onChange={setFrase} autoFocus />
      </Pantalla>
    );
  else if (paso === 'olvido')
    contenido = (
      <Pantalla
        titulo="Recupera tu cuenta"
        texto="Escribe tu código de recuperación y elige una frase nueva."
        error={error}
        accion={ocupado ? 'Recuperando…' : 'Guardar frase nueva'}
        deshabilitada={!codigoValido(recuperacion) || !frase || !repetir || ocupado}
        onSubmit={() => {
          const fallo = fraseError();
          if (fallo) return setError(fallo);
          return hacer(async () => {
            await recuperarConCodigo(recuperacion, frase);
            setFrase('');
            setRepetir('');
            setRecuperacion('');
            setPaso('lista');
          });
        }}
      >
        <label className="auth-field">
          <span className="auth-label">Código de recuperación</span>
          <input
            className="auth-input auth-input-mono"
            autoComplete="off"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            value={recuperacion}
            onChange={(e) => setRecuperacion(e.target.value.toUpperCase())}
            autoFocus
          />
        </label>
        <CampoFrase etiqueta="Frase nueva" valor={frase} onChange={setFrase} nueva />
        <CampoFrase etiqueta="Repite la frase" valor={repetir} onChange={setRepetir} nueva />
      </Pantalla>
    );
  else if (paso === 'lista')
    contenido = (
      <Pantalla
        titulo={alta ? 'Tu cuenta está lista' : 'Ya estás dentro'}
        texto={
          alta
            ? 'Tus datos se cifran en este dispositivo con tu frase. Siguen guardados aquí como hasta ahora.'
            : 'Tu clave está en este dispositivo. Tus datos se descifran solo aquí.'
        }
        accion="Empezar"
        onSubmit={onClose}
        arriba={<CheckAnimado />}
      />
    );

  // En el body: las tarjetas con cristal crean su propio contexto y atraparían la pantalla completa.
  return createPortal(
    <div className="auth" role="dialog" aria-modal="true" aria-label="Tu cuenta de Neto">
      <div className="auth-panel">
        <div className="auth-top">
          {atras[paso] ? (
            <button type="button" className="auth-back" onClick={atras[paso]} aria-label="Atrás" disabled={ocupado}>
              <Icon name="izquierda" size={22} />
            </button>
          ) : (
            <span className="auth-back-placeholder" />
          )}
          {indice >= 0 && (
            <div className="auth-steps" aria-hidden="true">
              {orden.map((p, i) => (
                <span key={p} className={i === indice ? 'is-current' : i < indice ? 'is-done' : ''} />
              ))}
            </div>
          )}
          <span className="auth-back-placeholder" />
        </div>
        {contenido}
      </div>
    </div>,
    document.body,
  );
}

function Pantalla({
  titulo,
  texto,
  children,
  error,
  accion,
  deshabilitada,
  onSubmit,
  pie,
  arriba,
}: {
  titulo: string;
  texto: ReactNode;
  children?: ReactNode;
  error?: string | null;
  accion: string;
  deshabilitada?: boolean;
  onSubmit: () => void | Promise<void>;
  pie?: ReactNode;
  arriba?: ReactNode;
}) {
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!deshabilitada) void onSubmit();
  };
  return (
    <form className="auth-form" onSubmit={enviar} noValidate>
      <div className="auth-body">
        {arriba}
        <h1 className="auth-title">{titulo}</h1>
        <p className="auth-text">{texto}</p>
        {children && <div className="auth-fields">{children}</div>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="auth-footer">
        <button className="btn btn-primary auth-cta" type="submit" disabled={deshabilitada}>
          {accion}
        </button>
        {pie}
      </div>
    </form>
  );
}

function CampoFrase({
  etiqueta,
  valor,
  onChange,
  nueva,
  autoFocus,
}: {
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  nueva?: boolean;
  autoFocus?: boolean;
}) {
  const [ver, setVer] = useState(false);
  return (
    <label className="auth-field">
      <span className="auth-label">{etiqueta}</span>
      <span className="auth-input-wrap">
        <input
          className="auth-input auth-input-left"
          type={ver ? 'text' : 'password'}
          autoComplete={nueva ? 'new-password' : 'current-password'}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          autoFocus={autoFocus}
        />
        <button
          type="button"
          className="auth-ver"
          onClick={() => setVer(!ver)}
          aria-label={ver ? 'Ocultar frase' : 'Mostrar frase'}
          aria-pressed={ver}
        >
          {ver ? 'Ocultar' : 'Ver'}
        </button>
      </span>
    </label>
  );
}

/** Casillas del código del email. Un solo campo real debajo: funciona con pegar y con el autocompletado. */
function CodigoCasillas({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const maximo = Math.max(...config.nube.cifrasCodigo);
  const visibles = Math.max(Math.min(...config.nube.cifrasCodigo), valor.length);
  return (
    <div className="auth-otp" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        className="auth-otp-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Código del email"
        maxLength={maximo}
        value={valor}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, maximo))}
        autoFocus
      />
      <div className="auth-otp-boxes" aria-hidden="true">
        {Array.from({ length: visibles }, (_, i) => (
          <span key={i} className={i < valor.length ? 'is-filled' : i === valor.length ? 'is-active' : ''}>
            {valor[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function CheckAnimado() {
  return (
    <svg className="auth-check-anim" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="44" />
      <path d="M30 49 l12 12 l24 -26" />
    </svg>
  );
}

function descargar(codigo: string) {
  const texto = `Código de recuperación de Neto\n\n${codigo}\n\nGuárdalo en un sitio seguro. Sirve para recuperar tus datos si olvidas tu frase.\n`;
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'neto-codigo-recuperacion.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
