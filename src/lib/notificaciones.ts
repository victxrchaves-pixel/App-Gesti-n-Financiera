import { idAviso, type Aviso } from './avisos';
import { esAppIOS, esEscritorio } from './platform';

/**
 * Entrega de avisos. En la app de iPhone se programan en el sistema y llegan aunque Neto esté
 * cerrado; en el ordenador y en la web salen mientras Neto está abierto (sin servidor de avisos,
 * nada sale del dispositivo).
 */
export type Permiso = 'concedido' | 'denegado' | 'pendiente' | 'no-disponible';

const plugin = () => import('@tauri-apps/plugin-notification');
const CLAVE_VISTOS = 'neto.avisos.vistos';
const CLAVE_PROGRAMADOS = 'neto.avisos.programados';
/** iOS guarda como mucho 64 avisos programados por app. */
const MAX_PROGRAMADOS = 60;

/** Los avisos llegan aunque Neto esté cerrado. */
export const avisosEnSegundoPlano = () => esAppIOS();

/** Cómo llegan los avisos en este dispositivo, en una frase. */
export function comoLleganAvisos(): string {
  if (esAppIOS()) return 'Te llegan aunque Neto esté cerrado.';
  if (esEscritorio()) return 'En el ordenador te llegan mientras Neto está abierto, aunque esté en segundo plano.';
  return 'En el navegador te llegan mientras Neto está abierto; en la app de iPhone, siempre.';
}

export async function estadoPermiso(): Promise<Permiso> {
  try {
    if (esEscritorio()) return (await (await plugin()).isPermissionGranted()) ? 'concedido' : 'pendiente';
    if (typeof Notification === 'undefined') return 'no-disponible';
    return Notification.permission === 'granted'
      ? 'concedido'
      : Notification.permission === 'denied'
        ? 'denegado'
        : 'pendiente';
  } catch {
    return 'no-disponible';
  }
}

/** Pide permiso al sistema. Solo debe llamarse tras pulsar un botón. */
export async function pedirPermiso(): Promise<Permiso> {
  try {
    if (esEscritorio()) {
      const p = await plugin();
      if (await p.isPermissionGranted()) return 'concedido';
      const r = await p.requestPermission();
      return r === 'granted' ? 'concedido' : r === 'denied' ? 'denegado' : 'pendiente';
    }
    if (typeof Notification === 'undefined') return 'no-disponible';
    const r = await Notification.requestPermission();
    return r === 'granted' ? 'concedido' : r === 'denied' ? 'denegado' : 'pendiente';
  } catch {
    return 'no-disponible';
  }
}

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}
function escribir(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* sin espacio: se repetirá algún aviso, nada más */
  }
}

/** Claves ya mandadas, con cuándo; se olvidan a los 90 días. */
function vistos(): Record<string, number> {
  const v = leer<Record<string, number>>(CLAVE_VISTOS, {});
  const corte = Date.now() - 90 * 86400000;
  for (const k of Object.keys(v)) if (v[k] < corte) delete v[k];
  return v;
}

async function mostrarAhora(a: Aviso) {
  if (esEscritorio()) {
    (await plugin()).sendNotification({ id: idAviso(a.clave), title: a.titulo, body: a.cuerpo });
    return;
  }
  const n = new Notification(a.titulo, {
    body: a.cuerpo,
    tag: a.clave,
    icon: `${import.meta.env.BASE_URL}icons/neto192.png`,
  });
  n.onclick = () => {
    window.focus();
    n.close();
  };
}

/** Quita los avisos programados en el sistema (iPhone). */
export async function cancelarProgramados() {
  const ids = Object.values(programados()).map((x) => x.id);
  if (ids.length && esAppIOS()) await (await plugin()).cancel(ids).catch(() => undefined);
  escribir(CLAVE_PROGRAMADOS, {});
}

/** Avisos que se dejaron programados en el sistema: clave → id y hora a la que salen. */
const programados = () => leer<Record<string, { id: number; t: number }>>(CLAVE_PROGRAMADOS, {});

/**
 * Manda los avisos que tocan ya (una sola vez cada uno) y, en el iPhone, deja programados los
 * siguientes. Se puede llamar tantas veces como se quiera: no repite nada.
 */
export async function entregarAvisos(avisos: Aviso[], ahora = new Date()): Promise<void> {
  if ((await estadoPermiso()) !== 'concedido') return;
  const v = vistos();
  const margen = ahora.getTime() + 60_000;
  // Los que el sistema ya mandó a su hora (estaban programados) no se repiten.
  for (const [clave, x] of Object.entries(programados())) if (x.t <= ahora.getTime()) v[clave] = x.t;
  for (const a of avisos)
    if (a.fecha.getTime() <= margen && !v[a.clave]) {
      v[a.clave] = ahora.getTime();
      await mostrarAhora(a).catch(() => undefined);
    }
  escribir(CLAVE_VISTOS, v);
  if (!esAppIOS()) return;
  // En el iPhone: se rehace la lista de programados con lo que hay ahora.
  await cancelarProgramados();
  const p = await plugin();
  const futuros = avisos.filter((a) => a.fecha.getTime() > margen && !v[a.clave]).slice(0, MAX_PROGRAMADOS);
  for (const a of futuros)
    p.sendNotification({ id: idAviso(a.clave), title: a.titulo, body: a.cuerpo, schedule: p.Schedule.at(a.fecha) });
  escribir(
    CLAVE_PROGRAMADOS,
    Object.fromEntries(futuros.map((a) => [a.clave, { id: idAviso(a.clave), t: a.fecha.getTime() }])),
  );
}

/** Aviso de prueba, para ver cómo llegan. */
export async function avisoDePrueba() {
  await mostrarAhora({
    clave: `prueba:${Date.now()}`,
    fecha: new Date(),
    titulo: 'Así te llegarán los avisos',
    cuerpo: 'Mañana se cobra Luz · 45,50 € · Cuenta principal',
  });
}
