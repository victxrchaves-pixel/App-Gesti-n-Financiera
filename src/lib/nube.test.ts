import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  EmailSinConfirmar,
  abrirConServidor,
  borrarCuenta,
  cerrarSesion,
  claveLocal,
  comoAbrir,
  configurarPruebas,
  confirmarAlta,
  confirmarCambioDeContrasena,
  confirmarClaves,
  crearCuentaConEmail,
  cuentaTieneFrase,
  desbloquear,
  emailValido,
  entrarConApple,
  entrarConEmail,
  entrarConGoogle,
  leerEstado,
  prepararClaves,
  recuperarConCodigo,
  traducir,
} from './nube';
import { cifrarRegistro, contrasenaDeAcceso, descifrarRegistro } from './claves';

const app = vi.hoisted(() => ({
  ios: false,
  vuelta: null as string | null,
  pedido: null as unknown,
  apple: null as { token: string | null; nombre?: string | null } | null,
}));
vi.mock('./platform', () => ({ esEscritorio: () => app.ios, esAppIOS: () => app.ios }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (orden: string, args: unknown) => {
    app.pedido = { orden, args };
    if (orden === 'plugin:acceso|apple') return app.apple;
    return { url: app.vuelta };
  },
}));

type Fila = Record<string, string | null>;
const VUELTAS = 1000;
const EMAIL = 'ana@ejemplo.es';

/**
 * Supabase simulado: una sola cuenta, de Google o con email y contraseña, y la tabla de claves en memoria.
 * Guarda lo que recibe como contraseña para comprobar que nunca es la del usuario.
 */
function servidor(proveedor: 'google' | 'apple' | 'email' = 'email', sinConfirmar = false) {
  const s = {
    fila: null as Fila | null,
    sesion: false as boolean,
    confirmado: false,
    contrasena: null as string | null,
    recibidas: [] as string[],
    secreto: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))),
    pedidasClaveServidor: 0,
    borrada: false,
    oauth: null as unknown,
    canjeado: null as string | null,
    perfil: null as Record<string, unknown> | null,
    idToken: null as { provider: string; token: string; nonce: string } | null,
    metadatos: {} as Record<string, unknown>,
  };
  const sesion = () =>
    s.sesion
      ? {
          user: {
            id: 'u1',
            email: EMAIL,
            app_metadata: { provider: proveedor, providers: [proveedor] },
            user_metadata: s.metadatos,
          },
        }
      : null;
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
      signUp: async ({ password }: { email: string; password: string }) => {
        s.recibidas.push(password);
        if (s.contrasena && sinConfirmar)
          return { data: { user: null, session: null }, error: { code: 'user_already_exists', message: 'x' } };
        if (s.contrasena) return { data: { user: { id: 'falso', identities: [] }, session: null }, error: null };
        s.contrasena = password;
        if (sinConfirmar) {
          s.confirmado = true;
          s.sesion = true;
        }
        return { data: { user: { id: 'u1', identities: [{}] }, session: sesion() }, error: null };
      },
      signInWithPassword: async ({ password }: { email: string; password: string }) => {
        s.recibidas.push(password);
        if (password !== s.contrasena)
          return { data: { session: null }, error: { code: 'invalid_credentials', message: 'x' } };
        if (!s.confirmado) return { data: { session: null }, error: { code: 'email_not_confirmed', message: 'x' } };
        s.sesion = true;
        return { data: { session: sesion() }, error: null };
      },
      resend: async () => ({ data: {}, error: null }),
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      signInWithIdToken: async (d: { provider: string; token: string; nonce: string }) => {
        s.idToken = d;
        if (d.token === 'malo') return { data: { session: null, user: null }, error: { message: 'Invalid token' } };
        s.sesion = true;
        return { data: { session: sesion(), user: sesion()!.user }, error: null };
      },
      updateUser: async ({ password, data }: { password?: string; data?: Record<string, unknown> }) => {
        if (data) {
          s.metadatos = { ...s.metadatos, ...data };
          return { data: { user: sesion()?.user ?? {} }, error: null };
        }
        s.recibidas.push(password!);
        s.contrasena = password!;
        return { data: { user: {} }, error: null };
      },
      verifyOtp: async ({ token, type }: { token: string; type: string }) => {
        if (token !== '123456') return { data: { session: null }, error: { code: 'otp_expired', message: 'x' } };
        if (type === 'signup') s.confirmado = true;
        s.sesion = true;
        return { data: { session: sesion() }, error: null };
      },
    },
    from: (tabla: string) => ({
      select: () => ({ maybeSingle: async () => ({ data: s.fila, error: null }) }),
      insert: async (f: Fila) => {
        if (s.fila) return { error: { code: '23505', message: 'duplicate' } };
        s.fila = { ...f };
        return { error: null };
      },
      update: (cambios: Fila) => ({
        eq: async () => {
          if (tabla === 'perfiles') s.perfil = { ...s.perfil, ...cambios };
          else s.fila = { ...s.fila!, ...cambios };
          return { data: null, error: null };
        },
      }),
    }),
    rpc: async (nombre: string) => {
      if (nombre === 'clave_servidor') {
        s.pedidasClaveServidor++;
        if (proveedor === 'email') return { data: null, error: { message: 'cuenta con contraseña' } };
        return { data: s.secreto, error: null };
      }
      s.borrada = true;
      return { data: null, error: null };
    },
  };
  configurarPruebas({ cliente: c as unknown as SupabaseClient, iteraciones: VUELTAS });
  return s;
}

/** Alta completa con email: crear, confirmar el código y guardar la clave. */
async function altaConEmail(contrasena: string) {
  await crearCuentaConEmail(EMAIL, contrasena);
  await confirmarAlta(EMAIL, '123 456');
  expect(await comoAbrir()).toBe('nueva');
  const p = await prepararClaves(contrasena);
  await confirmarClaves(p);
  return p;
}

describe('cuenta con email y contraseña', () => {
  let s: ReturnType<typeof servidor>;
  beforeEach(async () => {
    s = servidor('email');
    await cerrarSesion();
  });

  it('el alta pide confirmar el email con un código y no abre sesión antes', async () => {
    expect(await crearCuentaConEmail(EMAIL, 'mi contraseña larga')).toBe(true);
    expect(leerEstado().userId).toBeNull();
    await expect(confirmarAlta(EMAIL, '000000')).rejects.toThrow('ha caducado');
    await confirmarAlta(EMAIL, '123456');
    expect(leerEstado()).toMatchObject({ userId: 'u1', conContrasena: true, desbloqueada: false });
  });

  it('al servidor nunca llega la contraseña, sino un valor sacado de ella', async () => {
    await altaConEmail('mi contraseña larga');
    expect(s.recibidas).toHaveLength(1);
    expect(s.recibidas[0]).not.toContain('mi contraseña');
    expect(s.recibidas[0]).toBe(await contrasenaDeAcceso(' ANA@ejemplo.es ', 'mi contraseña larga', VUELTAS));
    expect(s.recibidas[0].length).toBeGreaterThanOrEqual(40);
    // Ni la clave envuelta se puede abrir con lo que recibió el servidor.
    await cerrarSesion();
    s.sesion = true;
    await expect(desbloquear(s.recibidas[0])).rejects.toThrow('no es correcta');
  });

  it('sin verificación de email, el alta abre la sesión al momento', async () => {
    s = servidor('email', true);
    await cerrarSesion();
    expect(await crearCuentaConEmail(EMAIL, 'mi contraseña larga')).toBe(false);
    expect(leerEstado()).toMatchObject({ userId: 'u1', conContrasena: true });
    expect(await comoAbrir()).toBe('nueva');
    await cerrarSesion();
    await expect(crearCuentaConEmail(EMAIL, 'otra contraseña larga')).rejects.toThrow('Ya hay una cuenta');
  });

  it('la clave abierta vive solo en memoria: nada en el almacenamiento del dispositivo', async () => {
    await altaConEmail('mi contraseña larga');
    expect(leerEstado().desbloqueada).toBe(true);
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain('neto-cuenta');
    await cerrarSesion();
    expect(await claveLocal()).toBeNull();
  });

  it('no se puede crear otra cuenta con el mismo email', async () => {
    await altaConEmail('mi contraseña larga');
    await expect(crearCuentaConEmail(EMAIL, 'otra contraseña larga')).rejects.toThrow('Ya hay una cuenta');
  });

  it('entrar sin haber confirmado el email lleva a pedir el código', async () => {
    await crearCuentaConEmail(EMAIL, 'mi contraseña larga');
    await expect(entrarConEmail(EMAIL, 'mi contraseña larga')).rejects.toBeInstanceOf(EmailSinConfirmar);
  });

  it('otro dispositivo entra y abre los datos con la misma contraseña', async () => {
    await altaConEmail('mi contraseña larga');
    const fila = await cifrarRegistro((await claveLocal())!, 'movimientos', 'm1', { importe: 990 });
    await cerrarSesion();

    await expect(entrarConEmail(EMAIL, 'contraseña equivocada')).rejects.toThrow('no son correctos');
    await entrarConEmail(EMAIL, 'mi contraseña larga');
    expect(await comoAbrir()).toBe('contrasena');
    await desbloquear('mi contraseña larga');
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });
    // Una cuenta con contraseña nunca usa la clave del servidor.
    expect(s.pedidasClaveServidor).toBe(0);
    expect(s.fila?.clave_con_servidor ?? null).toBeNull();
  });

  it('al olvidar la contraseña, el código del email y el de recuperación ponen una nueva para entrar y cifrar', async () => {
    const p = await altaConEmail('mi contraseña larga');
    const fila = await cifrarRegistro((await claveLocal())!, 'movimientos', 'm1', { importe: 990 });
    await cerrarSesion();

    await confirmarCambioDeContrasena(EMAIL, '123456');
    await expect(recuperarConCodigo('AAAA-AAAA-AAAA-AAAA-AAAA-AAAA', 'nueva contraseña segura')).rejects.toThrow(
      'código de recuperación',
    );
    await recuperarConCodigo(p.codigo.toLowerCase(), 'nueva contraseña segura');
    await cerrarSesion();

    await expect(entrarConEmail(EMAIL, 'mi contraseña larga')).rejects.toThrow('no son correctos');
    await entrarConEmail(EMAIL, 'nueva contraseña segura');
    await desbloquear('nueva contraseña segura');
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });
  });

  it('borrar la cuenta llama al servidor y olvida la clave de este dispositivo', async () => {
    await altaConEmail('mi contraseña larga');
    await borrarCuenta();
    expect(s.borrada).toBe(true);
    expect(leerEstado().desbloqueada).toBe(false);
    expect(await claveLocal()).toBeNull();
  });
});

/** Entra con Google como en la app de iPhone: abre la sesión sin salir de la página. */
async function entrarDesdeLaApp() {
  app.ios = true;
  app.vuelta = 'es.neto.app://auth?code=abc';
  try {
    expect(await entrarConGoogle()).toBe('dentro');
  } finally {
    app.ios = false;
  }
}

describe('cuenta con Google', () => {
  it('sin contraseña: la primera vez crea la clave con la del servidor y en otro dispositivo se abre sola', async () => {
    const s = servidor('google');
    await cerrarSesion();
    await entrarDesdeLaApp();
    expect(leerEstado().conContrasena).toBe(false);
    expect(await comoAbrir()).toBe('servidor');
    expect(await abrirConServidor()).toBe(true);
    expect(s.fila?.clave_con_servidor).toBeTruthy();
    expect(s.fila?.clave_con_frase ?? null).toBeNull();
    expect(await cuentaTieneFrase()).toBe(false);
    const fila = await cifrarRegistro((await claveLocal())!, 'movimientos', 'm1', { importe: 990 });

    await cerrarSesion();
    await entrarDesdeLaApp();
    expect(await abrirConServidor()).toBe(false);
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });
  });

  it('una cuenta de Google de antes, con contraseña de Neto, la pide una última vez', async () => {
    const s = servidor('google');
    await cerrarSesion();
    await entrarDesdeLaApp();
    const p = await prepararClaves('frase de antes');
    s.fila = { ...p.fila };
    const fila = await cifrarRegistro(p.clave, 'movimientos', 'm1', { importe: 990 });

    expect(await comoAbrir()).toBe('pasar-a-servidor');
    await desbloquear('frase de antes');
    expect(s.fila?.clave_con_servidor).toBeTruthy();

    await cerrarSesion();
    await entrarDesdeLaApp();
    expect(await comoAbrir()).toBe('servidor');
    expect(await abrirConServidor()).toBe(false);
    expect(await descifrarRegistro((await claveLocal())!, 'movimientos', 'm1', fila)).toEqual({ importe: 990 });
  });
});

describe('Google', () => {
  it('sale a Google y pide volver a la misma dirección', async () => {
    const s = servidor('google');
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
    const s = servidor('google');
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
    const s = servidor('google');
    app.vuelta = null;
    expect(await entrarConGoogle()).toBe('cancelado');
    expect(s.canjeado).toBeNull();
  });

  it('traduce el error con el que vuelve Google', async () => {
    servidor('google');
    app.vuelta = 'es.neto.app://auth?error=access_denied&error_description=access_denied';
    await expect(entrarConGoogle()).rejects.toThrow('Has cancelado la entrada con Google.');
  });
});

describe('Apple en la app de iPhone', () => {
  beforeEach(() => {
    app.ios = true;
    app.pedido = null;
  });
  afterEach(() => {
    app.ios = false;
    app.apple = null;
  });

  it('pide la hoja de Apple con el hash del nonce y Supabase recibe el original', async () => {
    const s = servidor('apple');
    app.apple = { token: 'jwt-de-apple', nombre: 'Ana López' };
    expect(await entrarConApple()).toBe('dentro');
    const pedido = app.pedido as { orden: string; args: { nonce: string } };
    expect(pedido.orden).toBe('plugin:acceso|apple');
    expect(s.idToken?.provider).toBe('apple');
    expect(s.idToken?.token).toBe('jwt-de-apple');
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.idToken!.nonce));
    const hex = Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('');
    expect(pedido.args.nonce).toBe(hex);
    expect(pedido.args.nonce).not.toBe(s.idToken!.nonce);
    // Apple da el nombre solo la primera vez: se guarda en la cuenta.
    expect(s.metadatos.full_name).toBe('Ana López');
    expect(leerEstado()).toMatchObject({ userId: 'u1', nombre: 'Ana López', conContrasena: false });
  });

  it('una cuenta de Apple abre sus datos con la clave del servidor, sin contraseña', async () => {
    servidor('apple');
    app.apple = { token: 'jwt-de-apple', nombre: null };
    await entrarConApple();
    expect(await comoAbrir()).toBe('servidor');
  });

  it('cerrar la hoja no es un error', async () => {
    const s = servidor('apple');
    app.apple = { token: null };
    expect(await entrarConApple()).toBe('cancelado');
    expect(s.idToken).toBeNull();
  });

  it('un token rechazado da un error comprensible', async () => {
    servidor('apple');
    app.apple = { token: 'malo' };
    await expect(entrarConApple()).rejects.toThrow('No se ha podido completar. Inténtalo de nuevo.');
    expect(traducir({ message: 'Provider is not enabled' }, 'Apple')).toBe(
      'Entrar con Apple no está activado todavía.',
    );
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
    expect(traducir({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toContain(
      'no son correctos',
    );
  });
});
