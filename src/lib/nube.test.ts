import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  borrarCuenta,
  cerrarSesion,
  claveLocal,
  configurarPruebas,
  confirmarClaves,
  cuentaTieneFrase,
  desbloquear,
  emailValido,
  entrarConGoogle,
  leerEstado,
  prepararClaves,
  recuperarConCodigo,
  traducir,
  verificarCodigo,
} from './nube';
import { cifrarRegistro, descifrarRegistro } from './claves';

const app = vi.hoisted(() => ({ ios: false, vuelta: null as string | null, pedido: null as unknown }));
vi.mock('./platform', () => ({ esEscritorio: () => app.ios, esAppIOS: () => app.ios }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (orden: string, args: unknown) => {
    app.pedido = { orden, args };
    return { url: app.vuelta };
  },
}));

type Fila = Record<string, string>;

/** Supabase simulado: una sola cuenta y la tabla de claves en memoria. */
function servidor() {
  const s = {
    fila: null as Fila | null,
    sesion: true as boolean,
    borrada: false,
    oauth: null as unknown,
    canjeado: null as string | null,
  };
  const sesion = () => (s.sesion ? { user: { id: 'u1', email: 'ana@ejemplo.es' } } : null);
  const c = {
    auth: {
      getSession: async () => ({ data: { session: sesion() } }),
      initialize: async () => ({ error: null }),
      exchangeCodeForSession: async (codigo: string) => {
        s.canjeado = codigo;
        s.sesion = true;
        return { data: { session: sesion() }, error: null };
      },
      signInWithOAuth: async (opciones: unknown) => {
        s.oauth = opciones;
        return { data: { provider: 'google', url: 'https://accounts.google.com/x' }, error: null };
      },
      signOut: async () => {
        s.sesion = false;
        return { error: null };
      },
      verifyOtp: async ({ token }: { token: string }) => {
        if (token !== '123456') return { data: { session: null }, error: { code: 'otp_expired', message: 'x' } };
        s.sesion = true;
        return { data: { session: sesion() }, error: null };
      },
    },
    from: () => ({
      select: () => ({ maybeSingle: async () => ({ data: s.fila, error: null }) }),
      insert: async (f: Fila) => {
        if (s.fila) return { error: { code: '23505', message: 'duplicate' } };
        s.fila = { ...f };
        return { error: null };
      },
      update: (cambios: Fila) => ({
        eq: async () => {
          s.fila = { ...s.fila!, ...cambios };
          return { data: null, error: null };
        },
      }),
    }),
    rpc: async () => {
      s.borrada = true;
      return { data: null, error: null };
    },
  };
  configurarPruebas({ cliente: c as unknown as SupabaseClient, iteraciones: 1000 });
  return s;
}

describe('cuenta', () => {
  let s: ReturnType<typeof servidor>;
  beforeEach(async () => {
    s = servidor();
    await verificarCodigo('ana@ejemplo.es', '123 456');
  });

  it('el código se verifica y deja la sesión abierta, pero bloqueada hasta tener frase', async () => {
    expect(leerEstado()).toMatchObject({ listo: true, email: 'ana@ejemplo.es', userId: 'u1', desbloqueada: false });
    await expect(verificarCodigo('ana@ejemplo.es', '000000')).rejects.toThrow('ha caducado');
  });

  it('al crear la frase no se sube nada hasta confirmar que se ha guardado el código', async () => {
    const p = await prepararClaves('mi frase muy larga');
    expect(s.fila).toBeNull();
    expect(await cuentaTieneFrase()).toBe(false);
    await confirmarClaves(p);
    expect(await cuentaTieneFrase()).toBe(true);
    expect(leerEstado().desbloqueada).toBe(true);
    expect(JSON.stringify(s.fila)).not.toContain('mi frase');
    await expect(confirmarClaves(await prepararClaves('otra frase larga'))).rejects.toThrow('ya tiene contraseña');
  });

  it('otro dispositivo abre la misma clave con la frase, y el código pone una frase nueva', async () => {
    const p = await prepararClaves('mi frase muy larga');
    await confirmarClaves(p);
    const fila = await cifrarRegistro((await claveLocal())!, 'movimientos', 'm1', { importe: 990 });

    await cerrarSesion();
    expect(leerEstado()).toMatchObject({ userId: null, desbloqueada: false });
    await verificarCodigo('ana@ejemplo.es', '123456');
    await expect(desbloquear('frase equivocada')).rejects.toThrow('no es correcta');
    await desbloquear('mi frase muy larga');
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });

    await expect(recuperarConCodigo('AAAA-AAAA-AAAA-AAAA-AAAA-AAAA', 'nueva frase segura')).rejects.toThrow(
      'código de recuperación',
    );
    await recuperarConCodigo(p.codigo.toLowerCase(), 'nueva frase segura');
    await cerrarSesion();
    await verificarCodigo('ana@ejemplo.es', '123456');
    await expect(desbloquear('mi frase muy larga')).rejects.toThrow();
    await desbloquear('nueva frase segura');
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });
  });

  it('borrar la cuenta llama al servidor y olvida la clave de este dispositivo', async () => {
    await confirmarClaves(await prepararClaves('mi frase muy larga'));
    await borrarCuenta();
    expect(s.borrada).toBe(true);
    expect(leerEstado().desbloqueada).toBe(false);
    expect(await claveLocal()).toBeNull();
  });
});

describe('Google', () => {
  it('sale a Google y pide volver a la misma dirección', async () => {
    const s = servidor();
    vi.stubGlobal('location', { origin: 'https://neto.test', pathname: '/App-Gesti-n-Financiera/', search: '' });
    try {
      await entrarConGoogle();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(s.oauth).toEqual({
      provider: 'google',
      options: {
        redirectTo: 'https://neto.test/App-Gesti-n-Financiera/',
        queryParams: { prompt: 'select_account' },
      },
    });
  });
});

describe('Google en la app de iPhone', () => {
  beforeEach(() => {
    app.ios = true;
    app.pedido = null;
  });
  afterEach(() => {
    app.ios = false;
  });

  it('abre la hoja del sistema, vuelve a es.neto.app y canjea el código sin salir', async () => {
    const s = servidor();
    app.vuelta = 'es.neto.app://auth?code=abc123';
    expect(await entrarConGoogle()).toBe('dentro');
    expect(s.oauth).toEqual({
      provider: 'google',
      options: {
        redirectTo: 'es.neto.app://auth',
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    expect(app.pedido).toEqual({
      orden: 'plugin:acceso|autenticar',
      args: { url: 'https://accounts.google.com/x', esquema: 'es.neto.app' },
    });
    expect(s.canjeado).toBe('abc123');
    expect(leerEstado().userId).toBe('u1');
  });

  it('cerrar la hoja no es un error', async () => {
    const s = servidor();
    app.vuelta = null;
    expect(await entrarConGoogle()).toBe('cancelado');
    expect(s.canjeado).toBeNull();
  });

  it('traduce el error con el que vuelve Google', async () => {
    servidor();
    app.vuelta = 'es.neto.app://auth?error=access_denied&error_description=access_denied';
    await expect(entrarConGoogle()).rejects.toThrow('Has cancelado la entrada con Google.');
  });
});

describe('ayudas', () => {
  it('valida emails y traduce errores', () => {
    expect(emailValido('ana@ejemplo.es')).toBe(true);
    expect(emailValido('ana@ejemplo')).toBe(false);
    expect(traducir({ status: 429, message: 'x' })).toContain('demasiados códigos');
    expect(traducir(new TypeError('Failed to fetch'))).toContain('conexión');
    expect(traducir({ status: 500, message: 'Error sending magic link email' })).toContain('enviar el email');
    expect(traducir({ code: 'flow_state_not_found' })).toContain('mismo navegador');
    expect(traducir({ message: 'Unsupported provider: provider is not enabled' })).toContain('no está activado');
    expect(traducir({ message: 'access_denied' })).toContain('cancelado');
    expect(traducir({ message: 'permission denied for table claves' })).not.toContain('cancelado');
  });
});
