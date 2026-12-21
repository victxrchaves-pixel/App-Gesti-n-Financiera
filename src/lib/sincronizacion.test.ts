import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generarClaveDatos } from './claves';

type Fila = { user_id: string; tabla: string; id: string; datos: string; borrado: boolean; actualizado: string };

/** Supabase simulado: la tabla «registros» de una cuenta, con «actualizado» que siempre crece. */
function servidor() {
  const filas = new Map<string, Fila>();
  let reloj = Date.parse('2026-01-01T00:00:00Z');
  const s = {
    filas,
    peticiones: 0,
    cliente: {
      from() {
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
            for (const n of nuevas) {
              reloj += 1000;
              filas.set(`${n.tabla}/${n.id}`, { ...n, user_id: 'u1', actualizado: new Date(reloj).toISOString() });
            }
            return { data: null, error: null };
          },
          then(ok: (r: { data: unknown; error: null }) => void) {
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

/** Un dispositivo: su propia IndexedDB y su propia copia de los módulos. */
async function dispositivo() {
  Dexie.dependencies.indexedDB = new IDBFactory();
  vi.resetModules();
  vi.doMock('./nube', () => ({
    nubeDisponible: true,
    hayRastroDeSesion: () => true,
    leerEstado: () => ({ listo: true, userId: 'u1', desbloqueada: true }),
    suscribir: () => () => undefined,
    claveLocal: async () => clave,
    cliente: async () => srv.cliente,
  }));
  const dbm = await import('../db/db');
  const sync = await import('./sincronizacion');
  const repo = await import('../db/repo');
  await dbm.db.open();
  await sync._pruebas.sdb().open();
  sync.iniciarSincronizacion();
  return { db: dbm.db, sync, repo };
}
type Disp = Awaited<ReturnType<typeof dispositivo>>;

async function conDatos(d: Disp, nombre = 'Ana') {
  await d.db.ajustes.put({ id: 'ajustes', nombre, autonomo: false, inicioCompletado: true });
  await d.db.cuentas.put({ id: 'c1', nombre: 'Banco', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
}

/** Arranca, hace una vuelta y para (sin temporizadores pendientes). */
async function vuelta(d: Disp) {
  await d.sync._pruebas.arrancar();
  await d.sync.ciclo();
  d.sync._pruebas.parar();
}

beforeEach(async () => {
  clave = await generarClaveDatos();
  srv = servidor();
});

describe('sincronización', () => {
  it('sube cifrado lo de un dispositivo y lo baja en otro', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await vuelta(a);
    expect(a.sync.leerSync().fase).toBe('apagada');
    expect(srv.filas.has('cuentas/c1')).toBe(true);
    expect(srv.filas.get('cuentas/c1')!.datos).not.toContain('Banco');

    const b = await dispositivo();
    await vuelta(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Banco');
    expect((await b.db.ajustes.get('ajustes'))?.nombre).toBe('Ana');
    // Lo que baja no se vuelve a subir.
    expect(await b.sync._pruebas.sdb().pendientes.count()).toBe(0);
  });

  it('los cambios y borrados de un dispositivo llegan al otro', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await vuelta(a);
    const b = await dispositivo();
    await vuelta(b);

    await b.db.cuentas.put({ id: 'c2', nombre: 'Ahorro', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await b.db.cuentas.update('c1', { nombre: 'Banco nuevo' });
    await new Promise((r) => setTimeout(r, 20));
    expect(await b.sync._pruebas.sdb().pendientes.count()).toBe(2);
    await vuelta(b);
    expect(await b.sync._pruebas.sdb().pendientes.count()).toBe(0);

    await vuelta(a);
    expect((await a.db.cuentas.get('c1'))?.nombre).toBe('Banco nuevo');
    expect((await a.db.cuentas.get('c2'))?.nombre).toBe('Ahorro');

    await a.db.cuentas.delete('c2');
    await new Promise((r) => setTimeout(r, 20));
    await vuelta(a);
    expect(srv.filas.get('cuentas/c2')?.borrado).toBe(true);
    await vuelta(b);
    expect(await b.db.cuentas.get('c2')).toBeUndefined();
  });

  it('vaciar una tabla borra en el servidor lo que ya no está', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await a.db.cuentas.put({ id: 'c2', nombre: 'Ahorro', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await vuelta(a);
    await a.db.cuentas.clear();
    await a.db.cuentas.put({ id: 'c3', nombre: 'Nueva', tipo: 'banco', ambito: 'personal', orden: 0 } as never);
    await new Promise((r) => setTimeout(r, 20));
    await vuelta(a);
    expect(srv.filas.get('cuentas/c1')?.borrado).toBe(true);
    expect(srv.filas.get('cuentas/c2')?.borrado).toBe(true);
    expect(srv.filas.get('cuentas/c3')?.borrado).toBe(false);
  });

  it('lo pendiente en este dispositivo gana a lo que baja', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await vuelta(a);
    const b = await dispositivo();
    await vuelta(b);

    await a.db.cuentas.update('c1', { nombre: 'Desde A' });
    await new Promise((r) => setTimeout(r, 20));
    await vuelta(a);
    await b.db.cuentas.update('c1', { nombre: 'Desde B' });
    await new Promise((r) => setTimeout(r, 20));
    await vuelta(b);
    expect((await b.db.cuentas.get('c1'))?.nombre).toBe('Desde B');
    await vuelta(a);
    expect((await a.db.cuentas.get('c1'))?.nombre).toBe('Desde B');
  });

  it('si hay datos en los dos lados, pregunta cuáles usar', async () => {
    const a = await dispositivo();
    await conDatos(a, 'Ana');
    await vuelta(a);
    const b = await dispositivo();
    await conDatos(b, 'Otra');
    await b.db.cuentas.put({ id: 'solo-b', nombre: 'Solo B', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await b.sync._pruebas.arrancar();
    await b.sync.ciclo();
    expect(b.sync.leerSync().fase).toBe('elegir');
    expect(b.sync.leerSync().lista).toBe(false);

    await b.sync.elegirDatos('cuenta');
    b.sync._pruebas.parar();
    expect((await b.db.ajustes.get('ajustes'))?.nombre).toBe('Ana');
    expect(await b.db.cuentas.get('solo-b')).toBeUndefined();
  });

  it('o sube los de este dispositivo y borra los demás de la cuenta', async () => {
    const a = await dispositivo();
    await conDatos(a, 'Ana');
    await a.db.cuentas.put({ id: 'solo-a', nombre: 'Solo A', tipo: 'banco', ambito: 'personal', orden: 1 } as never);
    await vuelta(a);
    const b = await dispositivo();
    await conDatos(b, 'Otra');
    await b.sync._pruebas.arrancar();
    await b.sync.ciclo();
    await b.sync.elegirDatos('dispositivo');
    b.sync._pruebas.parar();
    expect(srv.filas.get('cuentas/solo-a')?.borrado).toBe(true);

    await vuelta(a);
    expect((await a.db.ajustes.get('ajustes'))?.nombre).toBe('Otra');
    expect(await a.db.cuentas.get('solo-a')).toBeUndefined();
  });

  it('dos presupuestos iguales creados a la vez acaban en uno', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await vuelta(a);
    const b = await dispositivo();
    await vuelta(b);

    await a.db.presupuestos.put({ id: 'p-b', mes: '2026-05', categoriaId: 'comida', importe: 100 } as never);
    await b.db.presupuestos.put({ id: 'p-a', mes: '2026-05', categoriaId: 'comida', importe: 200 } as never);
    await new Promise((r) => setTimeout(r, 20));
    await vuelta(a);
    await vuelta(b);
    await vuelta(a);
    expect((await a.db.presupuestos.toArray()).map((p) => p.id)).toEqual(['p-a']);
    expect((await b.db.presupuestos.toArray()).map((p) => p.id)).toEqual(['p-a']);
    expect(srv.filas.get('presupuestos/p-b')?.borrado).toBe(true);
  });

  it('no anota nada si el dispositivo nunca se ha vinculado', async () => {
    const a = await dispositivo();
    await conDatos(a);
    await new Promise((r) => setTimeout(r, 20));
    expect(await a.sync._pruebas.sdb().pendientes.count()).toBe(0);
  });
});
