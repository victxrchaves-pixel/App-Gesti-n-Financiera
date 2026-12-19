import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { recuperar } from '../db/repo';
import { cifrar, descifrar } from '../lib/seguridad';
import { useConfirm, useToast } from './Modal';
import { formatMoney } from '../lib/money';
const llave = 'neto.pin.' + db.name;
function leer() {
  return localStorage.getItem(llave);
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
    window.addEventListener('focus', comprobar);
    window.addEventListener('storage', cambio);
    window.addEventListener('neto-bloquear', cerrar);
    return () => {
      clearInterval(id);
      eventos.forEach((e) => window.removeEventListener(e, actividad, true));
      window.removeEventListener('focus', comprobar);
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
        <label className="field">
          PIN del dispositivo
          <input
            className="input"
            type="password"
            inputMode="numeric"
            autoFocus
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
    [busy, esperar] = useState(false);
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
            El PIN bloquea la interfaz de este navegador. Los datos locales siguen sin cifrar. Guarda una copia antes de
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
