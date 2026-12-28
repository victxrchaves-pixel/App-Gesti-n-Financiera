import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { recuperar } from '../db/repo';
import { cifrar, descifrar } from '../lib/seguridad';
import { useConfirm, useToast } from './Modal';
import { formatMoney } from '../lib/money';
import { biometriaDisponible, identificar, type Biometria } from '../lib/biometria';
import { Switch } from './Switch';
const llave = 'neto.pin.' + db.name;
function leer() {
  return localStorage.getItem(llave);
}
/** Si la persona eligió desbloquear con Face ID o Touch ID (se guarda junto al PIN). */
function conBiometria() {
  try {
    return Boolean(JSON.parse(leer()!).biometria);
  } catch {
    return false;
  }
}
function guardarBiometria(si: boolean) {
  const datos = leer();
  if (datos) localStorage.setItem(llave, JSON.stringify({ ...JSON.parse(datos), biometria: si }));
}
/** Face ID o Touch ID si está activado y el dispositivo lo tiene; null si toca el PIN. */
function useBiometria(activo: boolean) {
  const [bio, setBio] = useState<Biometria | null>(null);
  useEffect(() => {
    if (!activo) return setBio(null);
    let vivo = true;
    void biometriaDisponible().then((b) => vivo && setBio(b));
    return () => {
      vivo = false;
    };
  }, [activo]);
  return bio;
}
async function correcto(pin: string) {
  try {
    return (await descifrar(JSON.parse(leer()!).prueba, pin)) === 'neto';
  } catch {
    return false;
  }
}
export function Bloqueo({ children }: { children: ReactNode }) {
  const [cerrado, bloquear] = useState(() => !!leer()),
    [pin, set] = useState(''),
    [error, fallo] = useState(''),
    [busy, esperar] = useState(false);
  const bio = useBiometria(cerrado && conBiometria());
  const pidiendo = useRef(false);
  const conCara = async () => {
    if (!bio || pidiendo.current) return;
    pidiendo.current = true;
    const ok = await identificar('Desbloquea Neto');
    pidiendo.current = false;
    if (ok) {
      fallo('');
      set('');
      bloquear(false);
    }
  };
  // Al bloquearse (o al abrir Neto bloqueado) se pide Face ID solo una vez; el botón lo repite.
  const pedido = useRef(false);
  useEffect(() => {
    if (!cerrado) {
      pedido.current = false;
      return;
    }
    if (bio && !pedido.current) {
      pedido.current = true;
      void conCara();
    }
  }, [cerrado, bio]);
  useEffect(() => {
    let ultima = Date.now();
    const cerrar = () => bloquear(!!leer());
    const comprobar = () => {
      const datos = leer();
      if (!datos) return false;
      if (Date.now() - ultima >= JSON.parse(datos).minutos * 60000) {
        cerrar();
        return true;
      }
      return false;
    };
    const actividad = () => {
      if (!comprobar()) ultima = Date.now();
    };
    const cambio = (e: StorageEvent) => {
      if (e.key === llave) cerrar();
    };
    const eventos = ['keydown', 'pointerdown', 'scroll'];
    const id = setInterval(comprobar, 5000);
    eventos.forEach((e) => window.addEventListener(e, actividad, true));
    // En el iPhone, volver a la app no siempre da «focus»: también se mira al volver a verse.
    const visible = () => document.visibilityState === 'visible' && comprobar();
    window.addEventListener('focus', comprobar);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('storage', cambio);
    window.addEventListener('neto-bloquear', cerrar);
    return () => {
      clearInterval(id);
      eventos.forEach((e) => window.removeEventListener(e, actividad, true));
      window.removeEventListener('focus', comprobar);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('storage', cambio);
      window.removeEventListener('neto-bloquear', cerrar);
    };
  }, [cerrado]);
  return cerrado ? (
    <div className="neto-lock">
      <form
        className="card biz-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          esperar(true);
          if (await correcto(pin)) {
            fallo('');
            bloquear(false);
          } else {
            fallo('PIN incorrecto');
            await new Promise((r) => setTimeout(r, 1500));
          }
          set('');
          esperar(false);
        }}
      >
        <h1>Neto bloqueado</h1>
        {bio && (
          <button type="button" className="btn btn-secondary" onClick={() => void conCara()}>
            Usar {bio}
          </button>
        )}
        <label className="field">
          {bio ? 'O escribe el PIN' : 'PIN del dispositivo'}
          <input
            className="input"
            type="password"
            inputMode="numeric"
            // Con Face ID no se abre el teclado encima del aviso del sistema.
            autoFocus={!bio}
            required
            value={pin}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {error && <span role="alert">{error}</span>}
        <button disabled={busy} className="btn btn-primary">
          Desbloquear
        </button>
      </form>
    </div>
  ) : (
    children
  );
}
export function Seguridad() {
  const filas = useLiveQuery(() => db.papelera.orderBy('borrado').reverse().toArray(), [], []);
  const avisar = useToast(),
    confirmar = useConfirm();
  const [activo, activar] = useState(() => !!leer()),
    [pin, set] = useState(''),
    [copia, repetir] = useState(''),
    [minutos, cambiar] = useState(5),
    [busy, esperar] = useState(false),
    [conCaraActivo, setConCara] = useState(conBiometria);
  const bio = useBiometria(activo);
  return (
    <section className="card biz-stack">
      <h2 className="card-title">Seguridad y recuperación</h2>
      <details>
        <summary>Bloqueo por PIN · {activo ? 'Activado' : 'Desactivado'}</summary>
        <form
          className="biz-stack"
          onSubmit={async (ev) => {
            ev.preventDefault();
            esperar(true);
            try {
              if (activo) {
                if (!(await correcto(pin))) return avisar('PIN incorrecto');
                localStorage.removeItem(llave);
                setConCara(false);
              } else {
                if (pin !== copia) return avisar('Los PIN no coinciden');
                localStorage.setItem(llave, JSON.stringify({ minutos, prueba: await cifrar('neto', pin) }));
              }
              activar(!activo);
              set('');
              repetir('');
            } catch {
              avisar('No se pudo guardar el PIN.');
            } finally {
              esperar(false);
            }
          }}
        >
          <small>
            El PIN bloquea Neto en este dispositivo. Los datos locales siguen sin cifrar. Guarda una copia antes de
            activarlo. El PIN no se puede recuperar.
          </small>
          <label className="field">
            {activo ? 'PIN actual' : 'Nuevo PIN de 6 a 12 cifras'}
            <input
              className="input"
              type="password"
              inputMode="numeric"
              required
              pattern="[0-9]{6,12}"
              value={pin}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {!activo && (
            <>
              <label className="field">
                Repetir PIN
                <input
                  className="input"
                  type="password"
                  required
                  inputMode="numeric"
                  value={copia}
                  onChange={(e) => repetir(e.target.value)}
                />
              </label>
              <label className="field">
                Inactividad
                <select className="select" value={minutos} onChange={(e) => cambiar(Number(e.target.value))}>
                  {[1, 5, 15, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} minutos
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {activo && bio && (
            <div className="biz-line">
              <span>
                Desbloquear con {bio}
                <br />
                <small>Si no te reconoce, puedes escribir el PIN.</small>
              </span>
              <Switch
                etiqueta={`Desbloquear con ${bio}`}
                activo={conCaraActivo}
                onChange={async (si) => {
                  // Para activarlo, se comprueba que funciona antes de guardarlo.
                  if (si && !(await identificar(`Activa ${bio} para Neto`))) return avisar(`No se ha activado ${bio}`);
                  guardarBiometria(si);
                  setConCara(si);
                  avisar(si ? `${bio} activado` : `${bio} desactivado`);
                }}
              />
            </div>
          )}
          <div className="biz-actions">
            <button className="btn btn-secondary" disabled={busy}>
              {activo ? 'Desactivar PIN' : 'Activar PIN'}
            </button>
            {activo && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.dispatchEvent(new Event('neto-bloquear'))}
              >
                Bloquear ahora
              </button>
            )}
          </div>
        </form>
      </details>
      <details>
        <summary>Papelera de movimientos · {filas.length}</summary>
        <small>Solo movimientos independientes. Se vacía al restaurar una copia.</small>
        {filas.map(({ id, m }) => (
          <div className="biz-line biz-item" key={id}>
            <span>
              {m.fecha} · {m.nota || m.tipo} · {formatMoney(m.importe)}
            </span>
            <button
              className="btn btn-secondary"
              onClick={async () => {
                try {
                  await recuperar(id);
                  avisar('Movimiento recuperado');
                } catch (e) {
                  avisar((e as Error).message);
                }
              }}
            >
              Recuperar
            </button>
          </div>
        ))}
        {!!filas.length && (
          <button
            className="btn btn-ghost"
            onClick={async () => {
              if (
                await confirmar({
                  titulo: 'Vaciar papelera',
                  mensaje: 'Estos registros se perderán definitivamente.',
                  confirmar: 'Vaciar',
                  peligro: true,
                })
              )
                await db.papelera.clear();
            }}
          >
            Vaciar papelera
          </button>
        )}
      </details>
    </section>
  );
}
