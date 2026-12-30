import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generarClaveDatos } from './claves';

type Fila = { user_id: string; tabla: string; id: string; datos: string; borrado: boolean; actualizado: string };

/** Supabase simulado: la tabla «registros» de una cuenta, con «actualizado» que siempre crece. */
function servidor() {
  const filas = new Map<string, Fila>();
  let reloj = Date.parse('2026-01-01T00:00:00Z');
  const s = {
    filas,
    peticiones: 0,
    /** Mientras no se resuelve, las lecturas esperan (para cortar la bajada a mitad). */
    espera: null as Promise<void> | null,
    /** Error que devuelve el servidor al guardar (p. ej., un 500). */
    falloAlGuardar: null as { message: string } | null,
    /** La cuenta se ha borrado desde otro dispositivo. */
    cuentaBorrada: false,
    /** La regla del servidor no deja guardar: la cuenta no tiene suscripción (error 42501). */
    sinAcceso: false,
    /** La fila propia de «suscripciones» que lee la app. */
    suscripcion: null as Record<string, unknown> | null,
    /** Se llama en cada lectura, antes de responder (para cambiar filas a mitad de una bajada). */
    alLeer: null as (() => void) | null,
    cliente: {
      from(tabla: string) {
        if (tabla === 'suscripciones')
          return { select: () => ({ maybeSingle: async () => ({ data: s.suscripcion, error: null }) }) };
        const filtros: ((f: Fila) => boolean)[] = [];
        const orden: [string, boolean][] = [];
        let rango: [number, number] | null = null;
        let cols: string[] = [];
        const q = {
          select(c: string) {
            cols = c.split(',');
            return q;
          },
          eq(col: keyof Fila, v: unknown) {
            filtros.push((f) => f[col] === v);
            return q;
          },
          gt(col: keyof Fila, v: string) {
            filtros.push((f) => String(f[col]) > v);
            return q;
          },
          gte(col: keyof Fila, v: string) {
            filtros.push((f) => String(f[col]) >= v);
            return q;
          },
          order(col: string, o: { ascending: boolean }) {
            orden.push([col, o.ascending]);
            return q;
          },
          range(a: number, b: number) {
            rango = [a, b];
            return q;
          },
          async upsert(nuevas: Omit<Fila, 'user_id' | 'actualizado'>[]) {
            s.peticiones++;
            if (s.falloAlGuardar) return { data: null, error: s.falloAlGuardar };
            if (s.cuentaBorrada) return { data: null, error: { message: 'violates foreign key constraint' } };
            if (s.sinAcceso)
              return {
                data: null,
                error: { message: 'new row violates row-level security policy', code: '42501' },
              };
            for (const n of nuevas) {
              reloj += 1000;
              filas.set(`${n.tabla}/${n.id}`, { ...n, user_id: 'u1', actualizado: new Date(reloj).toISOString() });
            }
            return { data: null, error: null };
          },
          then(ok: (r: { data: unknown; error: null }) => void) {
            if (s.espera) return void s.espera.then(() => q.then(ok));
            s.alLeer?.();
            let r = [...filas.values()].filter((f) => filtros.every((p) => p(f)));
            r.sort((x, y) => {
              for (const [c, asc] of orden) {
                const a = String(x[c as keyof Fila]);
                const b = String(y[c as keyof Fila]);
                if (a !== b) return (a < b ? -1 : 1) * (asc ? 1 : -1);
              }
              return 0;
            });
            if (rango) r = r.slice(rango[0], rango[1] + 1);
            ok({ data: r.map((f) => Object.fromEntries(cols.map((c) => [c, f[c as keyof Fila]]))), error: null });
          },
        };
        return q;
      },
      channel() {
        const ch = { on: () => ch, subscribe: () => ch };
        return ch;
      },
      removeChannel: async () => undefined,
    },
  };
  return s;
}

let clave: CryptoKey;
let srv: ReturnType<typeof servidor>;
const abiertos: Disp[] = [];

/** Un dispositivo: su propia memoria, su propia copia de los módulos y su propia sesión. */
async function dispositivo() {
  Dexie.dependencies.indexedDB = new IDBFactory();
  vi.resetModules();
  const sesion = { listo: true, userId: 'u1' as string | null, desbloqueada: true };
  const oyentes = new Set<() => void>();
  vi.doMock('./nube', () => ({
    nubeDisponible: true,
    hayRastroDeSesion: () => true,
    leerEstado: () => sesion,
    suscribir: (f: () => void) => {
      oyentes.add(f);
      return () => void oyentes.delete(f);
    },
    claveLocal: async () => clave,
    cliente: async () => srv.cliente,
    cuentaSigue: async () => {
      if (!srv.cuentaBorrada) return sesion.userId !== null;
      salir();
      return false;
    },
  }));
  const dbm = await import('../db/db');
  const sync = await import('./sincronizacion');
  const suscripcion = await import('./suscripcion');
  const repo = await import('../db/repo');
  await dbm.db.open();
  await sync._pruebas.sdb().open();
  /** Salir de la cuenta en este dispositivo. */
  const salir = () => {
    Object.assign(sesion, { userId: null, desbloqueada: false });
    oyentes.forEach((f) => f());
  };
  const d = { db: dbm.db, dbm, sync, suscripcion, repo, salir };
  abiertos.push(d);
  return d;
}
type Disp = {
  db: import('../db/db').NetoDB;
  dbm: typeof import('../db/db');
  sync: typeof import('./sincronizacion');
  suscripcion: typeof import('./suscripcion');
  repo: typeof import('../db/repo');
  salir: () => void;
};

/** Entra en la cuenta: escucha los cambios y baja los datos. */
async function abrir(d: Disp) {
  d.sync.iniciarSincronizacion();
  await d.sync.ciclo();
}
const esperar = () => new Promise((r) => setTimeout(r, 20));

async function conDatos(d: Disp, nombre = 'Ana') {
  await d.db.ajustes.put({ id: 'ajustes', nombre, autonomo: false, inicioCompletado: true });
  await d.db.cuentas.put({ id: 'c1', nombre: 'Banco', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
  await esperar();
}

/** Lo que guardaban en el dispositivo las versiones anteriores (en la IndexedDB del navegador). */
async function datosAntiguos(opciones: { vinculado?: string; pendientes?: string[]; nombre?: string } = {}) {
  const real = { indexedDB: globalThis.indexedDB, IDBKeyRange: globalThis.IDBKeyRange };
  const { NetoDB } = await import('../db/db');
  const vieja = new NetoDB('neto', real);
  await vieja.ajustes.put({
    id: 'ajustes',
    nombre: opciones.nombre ?? 'De antes',
    autonomo: false,
    inicioCompletado: true,
  });
  await vieja.cuentas.put({
    id: 'vieja',
    nombre: 'Cuenta de antes',
    tipo: 'banco',
    ambito: 'personal',
    orden: 0,
  } as never);
  vieja.close();
  const sync = new Dexie('neto-sync', real);
  sync.version(1).stores({ pendientes: 'k', estado: 'id' });
  if (opciones.vinculado) await sync.table('estado').put({ id: 'vinculado', userId: opciones.vinculado, cursor: null });
  for (const k of opciones.pendientes ?? []) {
    const [tabla, id] = k.split('/');
    await sync.table('pendientes').put({ k, tabla, id, n: 1 });
  }
  sync.close();
  const cuenta = new Dexie('neto-cuenta', real);
  cuenta.version(1).stores({ clave: 'id' });
  await cuenta.table('clave').put({ id: 'datos', userId: 'u1' });
  cuenta.close();
}
const basesDelDispositivo = async () => (await globalThis.indexedDB.databases()).map((d) => d.name).sort();

beforeEach(async () => {
  clave = await generarClaveDatos();
  srv = servidor();
  for (const n of ['neto', 'neto-sync', 'neto-cuenta'])
    await new Promise((r) => (indexedDB.deleteDatabase(n).onsuccess = r));
});
afterEach(() => {
  for (const d of abiertos.splice(0)) d.sync._pruebas.parar();
});

describe('datos solo en la cuenta', () => {
  it('baja los datos al entrar, sube cifrado cada cambio y lo baja en otro dispositivo', async () => {
    const a = await dispositivo();
    await abrir(a);
    expect(a.sync.leerSync().lista).toBe(true);
    await conDatos(a);
    await a.sync.ciclo();
    expect(srv.filas.has('cuentas/c1')).toBe(true);
    expect(srv.filas.get('cuentas/c1')!.datos).not.toContain('Banco');
    expect(a.sync.leerSync().pendientes).toBe(0);

    const b = await dispositivo();
    expect(await b.db.cuentas.count()).toBe(0);
    await abrir(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Banco');
    expect((await b.db.ajustes.get('ajustes'))?.nombre).toBe('Ana');
    // Lo que baja no se vuelve a subir.
    expect(await b.sync._pruebas.sdb().pendientes.count()).toBe(0);
  });

  it('antes de tener los datos de la cuenta no acepta cambios', async () => {
    const a = await dispositivo();
    a.sync.iniciarSincronizacion();
    await expect(a.db.cuentas.put({ id: 'x', nombre: 'X' } as never)).rejects.toThrow('trayendo tus datos');
    await a.sync.ciclo();
    await a.db.cuentas.put({ id: 'x', nombre: 'X', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
  });

  it('sin conexión queda en solo lectura y al volver sube lo pendiente', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    const subir = srv.cliente.from;
    srv.cliente.from = () => {
      throw new TypeError('Failed to fetch');
    };
    await a.db.cuentas.update('c1', { nombre: 'Sin red' });
    await esperar();
    await a.sync.ciclo();
    expect(a.sync.leerSync().sinConexion).toBe(true);
    expect(a.sync.leerSync().pendientes).toBeGreaterThan(0);
    await expect(a.db.cuentas.update('c1', { nombre: 'Otra' })).rejects.toThrow('modo lectura');

    srv.cliente.from = subir;
    await a.sync.ciclo();
    expect(a.sync.leerSync().sinConexion).toBe(false);
    expect(a.sync.leerSync().pendientes).toBe(0);
    const b = await dispositivo();
    await abrir(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Sin red');
  });

  it('los cambios y borrados de un dispositivo llegan al otro', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    const b = await dispositivo();
    await abrir(b);

    await b.db.cuentas.put({ id: 'c2', nombre: 'Ahorro', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await b.db.cuentas.update('c1', { nombre: 'Banco nuevo' });
    await esperar();
    await b.sync.ciclo();
    expect(await b.sync._pruebas.sdb().pendientes.count()).toBe(0);

    await a.sync.ciclo();
    expect((await a.db.cuentas.get('c1'))?.nombre).toBe('Banco nuevo');
    expect((await a.db.cuentas.get('c2'))?.nombre).toBe('Ahorro');

    await a.db.cuentas.delete('c2');
    await esperar();
    await a.sync.ciclo();
    expect(srv.filas.get('cuentas/c2')?.borrado).toBe(true);
    await b.sync.ciclo();
    expect(await b.db.cuentas.get('c2')).toBeUndefined();
  });

  it('vaciar una tabla borra en el servidor lo que ya no está', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.db.cuentas.put({ id: 'c2', nombre: 'Ahorro', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await esperar();
    await a.sync.ciclo();
    await a.db.cuentas.clear();
    await a.db.cuentas.put({ id: 'c3', nombre: 'Nueva', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
    await esperar();
    await a.sync.ciclo();
    expect(srv.filas.get('cuentas/c1')?.borrado).toBe(true);
    expect(srv.filas.get('cuentas/c2')?.borrado).toBe(true);
    expect(srv.filas.get('cuentas/c3')?.borrado).toBe(false);
  });

  it('al vaciar una tabla, una fila demasiado grande no frena la subida de las demás', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    await a.db.cuentas.clear();
    await a.db.cuentas.bulkPut([
      { id: 'c2', nombre: 'Normal', tipo: 'banco', ambito: 'personal', orden: 0 },
      { id: 'c3', nombre: 'x'.repeat(3_000_000), tipo: 'banco', ambito: 'personal', orden: 1 },
    ] as never);
    await esperar();
    await a.sync.ciclo();
    expect(srv.filas.get('cuentas/c2')?.borrado).toBe(false);
    expect(srv.filas.has('cuentas/c3')).toBe(false);
    expect(srv.filas.get('cuentas/c1')?.borrado).toBe(true);
  });

  it('dos presupuestos iguales creados a la vez acaban en uno', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    const b = await dispositivo();
    await abrir(b);

    await a.db.presupuestos.put({ id: 'p-b', mes: '2026-05', categoriaId: 'comida', importe: 100 } as never);
    await b.db.presupuestos.put({ id: 'p-a', mes: '2026-05', categoriaId: 'comida', importe: 200 } as never);
    await esperar();
    await a.sync.ciclo();
    await b.sync.ciclo();
    await a.sync.ciclo();
    expect((await a.db.presupuestos.toArray()).map((p) => p.id)).toEqual(['p-a']);
    expect((await b.db.presupuestos.toArray()).map((p) => p.id)).toEqual(['p-a']);
    expect(srv.filas.get('presupuestos/p-b')?.borrado).toBe(true);
  });

  it('el presupuesto de una subcategoría no choca con el de su categoría', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    const b = await dispositivo();
    await abrir(b);

    await a.db.presupuestos.put({ id: 'p-z', mes: '2026-05', categoriaId: 'comida', importe: 300 } as never);
    await a.db.presupuestos.put({
      id: 'p-a',
      mes: '2026-05',
      categoriaId: 'comida',
      subcategoriaId: 'cafe',
      importe: 30,
    } as never);
    await esperar();
    await a.sync.ciclo();
    await b.sync.ciclo();
    await a.sync.ciclo();
    for (const d of [a, b]) expect((await d.db.presupuestos.toArray()).map((p) => p.id).sort()).toEqual(['p-a', 'p-z']);
    expect(srv.filas.get('presupuestos/p-z')?.borrado).toBe(false);
  });

  it('con más de una página, un cambio a mitad de la bajada no deja filas sin bajar', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.db.cuentas.bulkPut(
      Array.from({ length: 1500 }, (_, i) => ({
        id: `m${String(i).padStart(4, '0')}`,
        nombre: `Cuenta ${i}`,
        tipo: 'banco',
        ambito: 'personal',
        orden: i,
      })) as never,
    );
    await esperar();
    await a.sync.ciclo();
    expect(a.sync.leerSync().pendientes).toBe(0);

    // Mientras B baja la primera página, A cambia una fila de esa página: pasa al final.
    let lecturas = 0;
    srv.alLeer = () => {
      if (++lecturas !== 2) return;
      const f = srv.filas.get('cuentas/m0005')!;
      srv.filas.set('cuentas/m0005', { ...f, actualizado: '2099-01-01T00:00:00.000Z' });
    };
    const b = await dispositivo();
    await abrir(b);
    srv.alLeer = null;
    expect(await b.db.cuentas.count()).toBe(1501);
  });

  it('si se sale de la cuenta mientras bajan los datos, no se quedan en memoria', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();

    const b = await dispositivo();
    let soltar!: () => void;
    srv.espera = new Promise((r) => (soltar = r));
    b.sync.iniciarSincronizacion();
    const bajando = b.sync.ciclo();
    await esperar();
    b.salir();
    srv.espera = null;
    soltar();
    await bajando;
    await esperar();
    expect(await b.db.cuentas.count()).toBe(0);
    expect(await b.db.ajustes.count()).toBe(0);
    expect(b.sync.leerSync().fase).toBe('apagada');
  });

  it('si el servidor falla al guardar, el cambio sigue pendiente y se sube al reintentar', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    srv.falloAlGuardar = { message: 'Internal Server Error' };
    await a.db.cuentas.update('c1', { nombre: 'Tras el fallo' });
    await esperar();
    await a.sync.ciclo();
    expect(a.sync.leerSync()).toMatchObject({ fase: 'error', sinConexion: false });
    expect(a.sync.leerSync().pendientes).toBe(1);
    // Un fallo del servidor no es falta de conexión: se puede seguir apuntando.
    await a.db.cuentas.update('c1', { nombre: 'Tras el fallo 2' });
    srv.falloAlGuardar = null;
    await esperar();
    await a.sync.ciclo();
    expect(a.sync.leerSync()).toMatchObject({ fase: 'al-dia', pendientes: 0 });
    const b = await dispositivo();
    await abrir(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Tras el fallo 2');
  });

  it('si la cuenta se borra desde otro dispositivo, este sale solo y no deja nada en memoria', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    srv.cuentaBorrada = true;
    await a.db.cuentas.update('c1', { nombre: 'Ya no va a ninguna parte' });
    await esperar();
    await a.sync.ciclo();
    await esperar();
    expect(a.sync.leerSync().fase).toBe('apagada');
    expect(await a.db.cuentas.count()).toBe(0);
  });

  it('sin suscripción el servidor no deja guardar: no se reintenta sin parar y lo pendiente sube al renovar', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    // Terminó ayer (y el día de margen ya pasó): el servidor rechaza lo nuevo.
    const fila = { producto: 'neto.mensual', en_prueba: false, renovacion_cancelada: true };
    srv.suscripcion = { ...fila, problema_pago: false, cortesia: false, activa_hasta: '2020-01-01T00:00:00Z' };
    srv.sinAcceso = true;
    await a.db.cuentas.update('c1', { nombre: 'Tras caducar' });
    await esperar();
    await a.sync.ciclo();
    expect(a.suscripcion.leerSuscripcion()).toMatchObject({ cargada: true, acceso: false, situacion: 'caducada' });
    expect(a.sync.leerSync()).toMatchObject({ fase: 'error', pendientes: 1, sinConexion: false });
    expect(a.sync.leerSync().error).toMatch(/modo lectura/);
    // Ni se reintenta solo, ni se puede seguir apuntando.
    const peticiones = srv.peticiones;
    await new Promise((r) => setTimeout(r, 3_300));
    expect(srv.peticiones).toBe(peticiones);
    await expect(a.db.cuentas.update('c1', { nombre: 'No' })).rejects.toThrow(/modo lectura/);
    // Al renovar se desbloquea y sube lo que esperaba.
    srv.sinAcceso = false;
    srv.suscripcion = { ...srv.suscripcion, activa_hasta: '2999-01-01T00:00:00Z', renovacion_cancelada: false };
    await a.suscripcion.comprobarSuscripcion();
    await esperar();
    await esperar();
    expect(a.sync.leerSync()).toMatchObject({ fase: 'al-dia', pendientes: 0 });
    const b = await dispositivo();
    await abrir(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Tras caducar');
    await a.db.cuentas.update('c1', { nombre: 'Ya se puede' });
  }, 10_000);

  it('salir de la cuenta desde la app vacía la memoria y para de subir', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    a.salir();
    await esperar();
    expect(await a.db.cuentas.count()).toBe(0);
    const antes = srv.peticiones;
    // Lo que se apunte sin cuenta (no debería poder) no se sube a ninguna.
    await a.db.cuentas.put({ id: 'x', nombre: 'Sin cuenta', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
    await esperar();
    await a.sync.ciclo();
    expect(srv.peticiones).toBe(antes);
    expect(srv.filas.has('cuentas/x')).toBe(false);
  });

  it('al salir de la cuenta no queda nada en memoria', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a);
    await a.sync.ciclo();
    a.sync._pruebas.parar();
    await a.sync._pruebas.olvidar();
    expect(await a.db.cuentas.count()).toBe(0);
    expect(await a.db.ajustes.count()).toBe(0);
  });
});

describe('datos que guardaban las versiones anteriores', () => {
  it('con la cuenta vacía, los sube, comprueba que están y los borra del dispositivo', async () => {
    await datosAntiguos();
    const a = await dispositivo();
    await abrir(a);
    expect(srv.filas.get('cuentas/vieja')?.borrado).toBe(false);
    expect((await a.db.cuentas.get('vieja'))?.nombre).toBe('Cuenta de antes');
    expect(await basesDelDispositivo()).toEqual([]);
  });

  it('si ya estaba vinculado a la cuenta, solo sube lo que no llegó a subirse', async () => {
    await datosAntiguos({ vinculado: 'u1', pendientes: ['cuentas/vieja'] });
    const a = await dispositivo();
    await abrir(a);
    expect(srv.filas.has('cuentas/vieja')).toBe(true);
    expect(srv.filas.has('ajustes/ajustes')).toBe(false);
    expect(await basesDelDispositivo()).toEqual([]);
  });

  it('los de otra cuenta no se tocan', async () => {
    await datosAntiguos({ vinculado: 'otra' });
    const a = await dispositivo();
    await abrir(a);
    expect(srv.filas.size).toBe(0);
    expect(await basesDelDispositivo()).toContain('neto');
  });

  it('si la cuenta ya tiene datos, pregunta; con «los de mi cuenta» se borran los del dispositivo', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a, 'Ana');
    await a.sync.ciclo();

    await datosAntiguos({ nombre: 'Otra' });
    const b = await dispositivo();
    await abrir(b);
    expect(b.sync.leerSync().fase).toBe('elegir');
    expect(b.sync.leerSync().lista).toBe(false);
    await b.sync.elegirDatos('cuenta');
    expect(b.sync.leerSync().lista).toBe(true);
    expect((await b.db.ajustes.get('ajustes'))?.nombre).toBe('Ana');
    expect(await b.db.cuentas.get('vieja')).toBeUndefined();
    expect(await basesDelDispositivo()).toEqual([]);
  });

  it('o sustituye lo de la cuenta por los del dispositivo', async () => {
    const a = await dispositivo();
    await abrir(a);
    await conDatos(a, 'Ana');
    await a.sync.ciclo();

    await datosAntiguos({ nombre: 'Otra' });
    const b = await dispositivo();
    await abrir(b);
    await b.sync.elegirDatos('dispositivo');
    expect(srv.filas.get('cuentas/c1')?.borrado).toBe(true);
    expect((await b.db.ajustes.get('ajustes'))?.nombre).toBe('Otra');
    await a.sync.ciclo();
    expect((await a.db.cuentas.get('vieja'))?.nombre).toBe('Cuenta de antes');
    expect(await basesDelDispositivo()).toEqual([]);
  });
});
