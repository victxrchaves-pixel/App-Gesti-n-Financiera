import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilaSuscripcion } from './suscripcion';

const AHORA = Date.parse('2026-12-29T10:00:00Z');
const DIA = 24 * 60 * 60 * 1000;
const fila = (c: Partial<FilaSuscripcion> = {}): FilaSuscripcion => ({
  activa_hasta: null,
  producto: null,
  en_prueba: false,
  renovacion_cancelada: false,
  problema_pago: false,
  cortesia: false,
  ...c,
});

/** El módulo con una cuenta y un servidor simulados. */
async function modulo() {
  vi.resetModules();
  const sesion = { listo: true, userId: 'u1' as string | null, desbloqueada: true };
  const oyentes = new Set<() => void>();
  const srv = {
    fila: null as FilaSuscripcion | null,
    /** Respuesta de la función `revenuecat`. */
    funcion: { data: null as unknown, error: null as unknown },
    enviadas: [] as unknown[],
  };
  vi.doMock('./nube', () => ({
    nubeDisponible: true,
    leerEstado: () => sesion,
    suscribir: (f: () => void) => {
      oyentes.add(f);
      return () => void oyentes.delete(f);
    },
    cliente: async () => ({
      from: () => ({ select: () => ({ maybeSingle: async () => ({ data: srv.fila, error: null }) }) }),
      functions: {
        invoke: async (_: string, { body }: { body: unknown }) => {
          srv.enviadas.push(body);
          return srv.funcion;
        },
      },
    }),
  }));
  const m = await import('./suscripcion');
  const cambiar = (userId: string | null) => {
    sesion.userId = userId;
    oyentes.forEach((f) => f());
  };
  return { m, srv, sesion, cambiar };
}

describe('suscripción: quién puede guardar', () => {
  it('igual que el servidor: cortesía, o fecha de fin más un día de margen', async () => {
    const { m } = await modulo();
    expect(m.tieneAcceso(null, AHORA)).toBe(false);
    expect(m.tieneAcceso(fila(), AHORA)).toBe(false);
    expect(m.tieneAcceso(fila({ cortesia: true }), AHORA)).toBe(true);
    expect(m.tieneAcceso(fila({ activa_hasta: 'infinity' }), AHORA)).toBe(true);
    expect(m.tieneAcceso(fila({ activa_hasta: new Date(AHORA + DIA).toISOString() }), AHORA)).toBe(true);
    // Terminó hace 23 horas: aún dentro del margen.
    expect(m.tieneAcceso(fila({ activa_hasta: new Date(AHORA - 23 * 3600e3).toISOString() }), AHORA)).toBe(true);
    expect(m.tieneAcceso(fila({ activa_hasta: new Date(AHORA - DIA - 1).toISOString() }), AHORA)).toBe(false);
    expect(m.tieneAcceso(fila({ activa_hasta: 'no es una fecha' }), AHORA)).toBe(false);
  });

  it('una invitación con fecha da acceso hasta ese día, y después no', async () => {
    const { m } = await modulo();
    const invitada = fila({ cortesia: true, cortesia_hasta: new Date(AHORA + DIA).toISOString() });
    expect(m.tieneAcceso(invitada, AHORA)).toBe(true);
    expect(m.situacion(invitada, true, AHORA)).toBe('cortesia');
    expect(m.tieneAcceso(invitada, AHORA + 2 * DIA)).toBe(false);
    expect(m.situacion(invitada, true, AHORA + 2 * DIA)).toBe('nunca');
    // Sin fecha, para siempre.
    expect(m.tieneAcceso(fila({ cortesia: true, cortesia_hasta: null }), AHORA + 9999 * DIA)).toBe(true);
  });

  it('la situación que se enseña en Ajustes', async () => {
    const { m } = await modulo();
    const futuro = new Date(AHORA + 10 * DIA).toISOString();
    expect(m.situacion(null, false, AHORA)).toBe('desconocida');
    expect(m.situacion(null, true, AHORA)).toBe('nunca');
    expect(m.situacion(fila({ cortesia: true }), true, AHORA)).toBe('cortesia');
    expect(m.situacion(fila({ activa_hasta: futuro, en_prueba: true }), true, AHORA)).toBe('prueba');
    expect(m.situacion(fila({ activa_hasta: futuro }), true, AHORA)).toBe('activa');
    expect(m.situacion(fila({ activa_hasta: '2020-01-01T00:00:00Z' }), true, AHORA)).toBe('caducada');
    expect(m.mensajeSinAcceso('caducada')).toMatch(/ha terminado/);
    expect(m.mensajeSinAcceso('nunca')).toMatch(/prueba gratis/);
  });
});

describe('suscripción: seguir a la cuenta abierta', () => {
  beforeEach(() => vi.useRealTimers());

  it('lee la fila al entrar y la olvida al salir', async () => {
    const { m, srv, cambiar } = await modulo();
    srv.fila = fila({ cortesia: true });
    expect(m.leerSuscripcion()).toMatchObject({ cargada: false, acceso: false });
    m.iniciarSuscripcion();
    await new Promise((r) => setTimeout(r, 0));
    expect(m.leerSuscripcion()).toMatchObject({ cargada: true, acceso: true, situacion: 'cortesia' });
    cambiar(null);
    expect(m.leerSuscripcion()).toMatchObject({ cargada: false, acceso: false, fila: null });
  });

  it('una lectura que llega cuando ya es otra cuenta no se aplica', async () => {
    const { m, srv, sesion } = await modulo();
    srv.fila = fila({ cortesia: true });
    const lectura = m.comprobarSuscripcion();
    sesion.userId = 'otra';
    expect(await lectura).toBe(false);
    expect(m.leerSuscripcion().cargada).toBe(false);
  });

  it('tras comprar: manda la compra y abre la cuenta con lo que responde el servidor', async () => {
    const { m, srv } = await modulo();
    srv.funcion = {
      data: { suscripcion: fila({ activa_hasta: '2999-01-01T00:00:00Z', en_prueba: true }) },
      error: null,
    };
    expect(await m.registrarCompras(['a.b.c'])).toBe(true);
    expect(srv.enviadas).toEqual([{ transacciones: ['a.b.c'] }]);
    expect(m.leerSuscripcion()).toMatchObject({ acceso: true, situacion: 'prueba' });
  });

  it('una compra de otra cuenta de Neto no abre esta', async () => {
    const { m, srv } = await modulo();
    srv.funcion = { data: { suscripcion: null, ajenas: 1 }, error: null };
    await expect(m.registrarCompras(['a.b.c'])).rejects.toBeInstanceOf(m.CompraDeOtraCuenta);
    expect(m.leerSuscripcion()).toMatchObject({ acceso: false, situacion: 'nunca' });
  });

  it('si el servidor aún no está configurado, se dice tal cual', async () => {
    const { m, srv } = await modulo();
    const respuesta = new Response(JSON.stringify({ error: 'La suscripción aún no está configurada.' }), {
      status: 503,
    });
    srv.funcion = {
      data: null,
      error: { message: 'Edge Function returned a non-2xx status code', context: respuesta },
    };
    await expect(m.registrarCompras(['a.b.c'])).rejects.toThrow('La suscripción aún no está configurada.');
  });

  it('si recuperar las compras de Apple falla sin conexión, se vuelve a intentar al volver a la app', async () => {
    vi.resetModules();
    const apple = { falla: true };
    vi.doMock('./compras', () => ({
      puedeComprar: () => true,
      restaurar: async () => [],
      vigentes: async () => {
        if (apple.falla) throw new Error('Failed to fetch');
        return ['a.b.c'];
      },
    }));
    const { m, srv } = await modulo();
    vi.stubGlobal('document', { visibilityState: 'visible' });
    try {
      m.iniciarSuscripcion();
      await vi.waitFor(() => expect(m.leerSuscripcion().cargada).toBe(true));
      await new Promise((r) => setTimeout(r, 0));
      expect(srv.enviadas).toEqual([]);

      apple.falla = false;
      srv.funcion = { data: { suscripcion: fila({ activa_hasta: '2999-01-01T00:00:00Z' }) }, error: null };
      m._pruebas.alVolver();
      await vi.waitFor(() => expect(m.leerSuscripcion().acceso).toBe(true));
      expect(srv.enviadas).toEqual([{ transacciones: ['a.b.c'] }]);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('./compras');
    }
  });
});
