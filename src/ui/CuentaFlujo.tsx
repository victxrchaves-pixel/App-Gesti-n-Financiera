import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { config } from '../config/neto.config';
import {
  EmailSinConfirmar,
  abrirConLlavero,
  abrirConServidor,
  actualizarPerfil,
  comoAbrir,
  conEmail,
  conGoogle,
  confirmarAlta,
  confirmarCambioDeContrasena,
  confirmarClaves,
  crearCuentaConEmail,
  desbloquear,
  emailValido,
  entrarConEmail,
  entrarConGoogle,
  leerEstado,
  pedirCambioDeContrasena,
  prepararClaves,
  recuperarConCodigo,
  reenviarAlta,
  textoEsperandoGoogle,
  type ClavesPreparadas,
} from '../lib/nube';
import { codigoValido } from '../lib/claves';
import { Icon } from './Icon';

type Paso =
  | 'inicio'
  | 'contrasena'
  | 'crear'
  | 'codigo-alta'
  | 'codigo-cambio'
  | 'comprobando'
  | 'recuperacion'
  | 'frase'
  | 'nueva-contrasena'
  | 'lista';

const ORDEN_ALTA: Paso[] = ['inicio', 'crear', 'codigo-alta', 'recuperacion'];
const ORDEN_ENTRAR: Paso[] = ['inicio', 'contrasena'];

/** Cuántas pantallas de cuenta hay abiertas: la puerta de la app no abre otra encima. */
let flujosAbiertos = 0;
const oyentesFlujo = new Set<() => void>();
const avisarFlujo = () => oyentesFlujo.forEach((f) => f());
export const useFlujoAbierto = () =>
  useSyncExternalStore(
    (f) => {
      oyentesFlujo.add(f);
      return () => void oyentesFlujo.delete(f);
    },
    () => flujosAbiertos > 0,
  );

/**
 * Crear cuenta o entrar, a pantalla completa: un paso por pantalla, título grande,
 * pocos campos y la acción principal abajo.
 *
 * - Google: se entra sin contraseña; los datos los abre la clave que guarda el servidor.
 * - Email: una sola contraseña para entrar y cifrar. El alta se confirma con un código del email.
 */
export function CuentaFlujo({
  onClose,
  errorInicial = null,
  enLaPuerta = false,
}: {
  onClose: () => void;
  errorInicial?: string | null;
  /** La abre la puerta de la app (PuertaCuenta): no cuenta como «otra pantalla de cuenta abierta». */
  enLaPuerta?: boolean;
}) {
  const inicial = leerEstado();
  const [paso, setPaso] = useState<Paso>(inicial.userId ? 'comprobando' : 'inicio');
  const [alta, setAlta] = useState(false);
  const [email, setEmail] = useState(inicial.email ?? '');
  const [codigo, setCodigo] = useState('');
  const [frase, setFrase] = useState('');
  const [repetir, setRepetir] = useState('');
  const [recuperacion, setRecuperacion] = useState('');
  const [guardado, setGuardado] = useState(false);
  const [preparadas, setPreparadas] = useState<ClavesPreparadas | null>(null);
  const [error, setError] = useState<string | null>(errorInicial);
  const [ocupado, setOcupado] = useState(false);
  // Camino de Google en la web: la página se va; el botón se queda esperando.
  const [saliendo, setSaliendo] = useState(false);
  const [enviadoEn, setEnviadoEn] = useState(0);
  const [ahora, setAhora] = useState(Date.now());
  const conCodigo = paso === 'codigo-alta' || paso === 'codigo-cambio';

  useEffect(() => {
    if (enLaPuerta) return;
    flujosAbiertos++;
    avisarFlujo();
    return () => {
      flujosAbiertos--;
      avisarFlujo();
    };
  }, [enLaPuerta]);

  useEffect(() => {
    if (!conCodigo) return;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [conCodigo]);

  // Con la sesión abierta (vuelta de Google, o al volver a abrir Neto): en la app, primero el llavero
  // con Face ID o Touch ID; si no, Google se abre solo con la clave del servidor y con email hace
  // falta la contraseña.
  useEffect(() => {
    if (paso !== 'comprobando') return;
    let vivo = true;
    (async () => {
      if (await abrirConLlavero()) {
        if (vivo) setPaso('lista');
        return;
      }
      const como = await comoAbrir();
      if (como === 'servidor') {
        const nueva = await abrirConServidor();
        if (!vivo) return;
        setAlta(nueva);
        void actualizarPerfil();
        setPaso('lista');
      } else if (vivo) {
        setEmail(leerEstado().email ?? '');
        setPaso(como === 'pasar-a-servidor' ? 'frase' : 'contrasena');
      }
    })().catch((e: Error) => {
      if (!vivo) return;
      setError(e.message);
      setPaso('inicio');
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
      return `La contraseña necesita al menos ${config.nube.fraseMinima} caracteres.`;
    if (frase !== repetir) return 'Las dos contraseñas no coinciden.';
    return null;
  };

  const codigoEnviado = () => {
    setCodigo('');
    setEnviadoEn(Date.now());
    setAhora(Date.now());
  };

  /** Con la sesión abierta y la contraseña escrita: abre la clave, o la crea si la cuenta aún no tiene. */
  async function abrirConContrasena() {
    if ((await comoAbrir()) === 'nueva') {
      setPreparadas(await prepararClaves(frase));
      setGuardado(false);
      setAlta(true);
      setPaso('recuperacion');
      return;
    }
    await desbloquear(frase);
    void actualizarPerfil();
    setFrase('');
    setPaso('lista');
  }

  const espera = Math.max(0, config.nube.reenviarSegundos - Math.floor((ahora - enviadoEn) / 1000));
  const codigoListo = (config.nube.cifrasCodigo as readonly number[]).includes(codigo.length);
  const orden = alta ? ORDEN_ALTA : ORDEN_ENTRAR;
  const indice = orden.indexOf(paso);
  const emailLimpio = email.trim().toLowerCase();

  const atras: Partial<Record<Paso, () => void>> = {
    inicio: onClose,
    contrasena: () => ir('inicio'),
    crear: () => ir('inicio'),
    'codigo-alta': () => ir('crear'),
    'codigo-cambio': () => ir('contrasena'),
    frase: onClose,
    'nueva-contrasena': () => ir(leerEstado().conContrasena ? 'contrasena' : 'frase'),
  };

  let contenido: ReactNode = null;
  const irAGoogle = () =>
    hacer(async () => {
      const r = await entrarConGoogle();
      if (r === 'fuera') setSaliendo(true);
      // Apps de iPhone y del ordenador: ya hay sesión, se sigue aquí.
      else if (r === 'dentro') ir('comprobando');
    });

  const botonGoogle = conGoogle && (
    <button type="button" className="btn auth-google" onClick={() => void irAGoogle()} disabled={ocupado || saliendo}>
      <LogoGoogle />
      {saliendo || (ocupado && !conEmail) ? textoEsperandoGoogle : 'Continuar con Google'}
    </button>
  );

  const reenviar = (enviar: () => Promise<void>) => (
    <button
      type="button"
      className="auth-link"
      disabled={espera > 0 || ocupado}
      onClick={() =>
        void hacer(async () => {
          await enviar();
          codigoEnviado();
        })
      }
    >
      {espera > 0 ? `Reenviar código en ${espera} s` : 'Reenviar código'}
    </button>
  );

  if (paso === 'inicio' && !conEmail)
    contenido = (
      <Pantalla
        titulo="Tu cuenta de Neto"
        texto="Entra con tu cuenta de Google. Si todavía no tienes cuenta en Neto, la creamos."
        error={error}
        accion={
          <>
            <LogoGoogle />
            {saliendo || ocupado ? textoEsperandoGoogle : 'Continuar con Google'}
          </>
        }
        deshabilitada={saliendo || ocupado}
        onSubmit={irAGoogle}
      />
    );
  else if (paso === 'inicio')
    contenido = (
      <Pantalla
        titulo="Tu cuenta de Neto"
        texto={
          conGoogle
            ? 'Entra con Google, sin contraseña, o con tu email.'
            : 'Escribe tu email para entrar o crear tu cuenta.'
        }
        error={error}
        accion="Entrar"
        deshabilitada={!emailValido(email) || ocupado || saliendo}
        onSubmit={() => {
          setAlta(false);
          setFrase('');
          ir('contrasena');
        }}
        pie={
          <button
            type="button"
            className="auth-link"
            disabled={!emailValido(email) || ocupado || saliendo}
            onClick={() => {
              setAlta(true);
              setFrase('');
              setRepetir('');
              ir('crear');
            }}
          >
            Crear cuenta con este email
          </button>
        }
      >
        {botonGoogle && (
          <>
            {botonGoogle}
            <p className="auth-o" aria-hidden="true">
              o con tu email
            </p>
          </>
        )}
        <label className="auth-field">
          <span className="sr-only">Email</span>
          <input
            className="auth-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </label>
      </Pantalla>
    );
  else if (paso === 'contrasena')
    contenido = (
      <Pantalla
        titulo="Escribe tu contraseña"
        texto={
          <>
            La de tu cuenta <b>{emailLimpio}</b>.
          </>
        }
        error={error}
        accion={ocupado ? 'Entrando…' : 'Entrar'}
        deshabilitada={!frase || ocupado}
        onSubmit={() =>
          hacer(async () => {
            try {
              // También con la sesión ya abierta: así se comprueba que es la contraseña de la cuenta.
              await entrarConEmail(email, frase);
            } catch (e) {
              if (e instanceof EmailSinConfirmar) {
                setAlta(true);
                codigoEnviado();
                setPaso('codigo-alta');
                return;
              }
              throw e;
            }
            await abrirConContrasena();
          })
        }
        pie={
          <button
            type="button"
            className="auth-link"
            disabled={ocupado}
            onClick={() =>
              void hacer(async () => {
                await pedirCambioDeContrasena(email);
                codigoEnviado();
                setPaso('codigo-cambio');
              })
            }
          >
            He olvidado mi contraseña
          </button>
        }
      >
        <input type="email" autoComplete="username" value={emailLimpio} readOnly hidden />
        <CampoFrase etiqueta="Contraseña" valor={frase} onChange={setFrase} autoFocus />
      </Pantalla>
    );
  else if (paso === 'crear')
    contenido = (
      <Pantalla
        titulo="Crea tu contraseña"
        texto="Con ella entrarás en Neto y se cifrarán tus datos en tu dispositivo antes de subirlos: ni Neto puede leerlos."
        error={error}
        accion={ocupado ? 'Creando…' : 'Continuar'}
        deshabilitada={!frase || !repetir || ocupado}
        onSubmit={() => {
          const fallo = fraseError();
          if (fallo) return setError(fallo);
          return hacer(async () => {
            if (await crearCuentaConEmail(email, frase)) {
              codigoEnviado();
              setPaso('codigo-alta');
            } else await abrirConContrasena();
          });
        }}
      >
        <input type="email" autoComplete="username" value={emailLimpio} readOnly hidden />
        <CampoFrase etiqueta="Contraseña" valor={frase} onChange={setFrase} nueva autoFocus />
        <CampoFrase etiqueta="Repite la contraseña" valor={repetir} onChange={setRepetir} nueva />
        <p className="auth-hint">Mínimo {config.nube.fraseMinima} caracteres. Mejor una frase que puedas recordar.</p>
      </Pantalla>
    );
  else if (conCodigo)
    contenido = (
      <Pantalla
        titulo="Revisa tu email"
        texto={
          <>
            Te hemos enviado un código de 6 cifras a <b>{emailLimpio}</b>.
          </>
        }
        error={error}
        accion={ocupado ? 'Comprobando…' : 'Confirmar'}
        deshabilitada={!codigoListo || ocupado}
        onSubmit={() =>
          hacer(async () => {
            if (paso === 'codigo-alta') {
              await confirmarAlta(email, codigo);
              await abrirConContrasena();
            } else {
              await confirmarCambioDeContrasena(email, codigo);
              setFrase('');
              setRepetir('');
              setPaso('nueva-contrasena');
            }
          })
        }
        pie={reenviar(() => (paso === 'codigo-alta' ? reenviarAlta(email) : pedirCambioDeContrasena(email)))}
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
  else if (paso === 'recuperacion' && preparadas)
    contenido = (
      <Pantalla
        titulo="Tu código de recuperación"
        texto="Si olvidas la contraseña, este código es la única forma de recuperar tus datos. Guárdalo fuera de Neto: en tu gestor de contraseñas o en papel."
        error={error}
        accion={ocupado ? 'Creando…' : 'Crear mi cuenta'}
        deshabilitada={!guardado || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await confirmarClaves(preparadas);
            void actualizarPerfil();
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
        titulo="Una última vez"
        texto="Escribe la contraseña de Neto que elegiste al crear tu cuenta. Después ya no te la pediremos: al entrar con Google tus datos se abrirán solos."
        error={error}
        accion={ocupado ? 'Abriendo…' : 'Desbloquear'}
        deshabilitada={!frase || ocupado}
        onSubmit={() =>
          hacer(async () => {
            await desbloquear(frase);
            void actualizarPerfil();
            setFrase('');
            setPaso('lista');
          })
        }
        pie={
          <button
            type="button"
            className="auth-link"
            onClick={() => {
              setFrase('');
              setRepetir('');
              ir('nueva-contrasena');
            }}
          >
            He olvidado mi contraseña
          </button>
        }
      >
        <CampoFrase etiqueta="Contraseña" valor={frase} onChange={setFrase} autoFocus />
      </Pantalla>
    );
  else if (paso === 'nueva-contrasena')
    contenido = (
      <Pantalla
        titulo="Pon una contraseña nueva"
        texto="Escribe tu código de recuperación para volver a tus datos y elige la contraseña nueva."
        error={error}
        accion={ocupado ? 'Guardando…' : 'Guardar contraseña nueva'}
        deshabilitada={!codigoValido(recuperacion) || !frase || !repetir || ocupado}
        onSubmit={() => {
          const fallo = fraseError();
          if (fallo) return setError(fallo);
          return hacer(async () => {
            await recuperarConCodigo(recuperacion, frase);
            void actualizarPerfil();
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
        <CampoFrase etiqueta="Contraseña nueva" valor={frase} onChange={setFrase} nueva />
        <CampoFrase etiqueta="Repite la contraseña" valor={repetir} onChange={setRepetir} nueva />
      </Pantalla>
    );
  else if (paso === 'lista')
    contenido = (
      <Pantalla
        titulo={alta ? 'Tu cuenta está lista' : 'Ya estás dentro'}
        texto={
          alta
            ? 'Tus datos se cifran antes de subirlos y se guardan en tu cuenta para tus otros dispositivos.'
            : 'Tus datos se descifran solo aquí y se mantienen al día en todos tus dispositivos.'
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
  accion: ReactNode;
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
          aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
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
  const texto = `Código de recuperación de Neto\n\n${codigo}\n\nGuárdalo en un sitio seguro. Sirve para recuperar tus datos si olvidas tu contraseña de Neto.\n`;
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'neto-codigo-recuperacion.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** La «G» de Google, con sus colores, como piden sus normas para el botón de entrar. */
export function LogoGoogle() {
  return (
    <span className="auth-g" aria-hidden="true">
      <svg viewBox="0 0 48 48">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
    </span>
  );
}
