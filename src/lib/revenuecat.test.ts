import { describe, expect, it } from 'vitest';
import {
  comprasDeLaCuenta,
  cuentaDeLaCompra,
  filaDesde,
  iguales,
  MAX_TRANSACCIONES,
  usuariosDelAviso,
} from '../../supabase/functions/revenuecat/estado';

const ID = '3f1c9a52-7b1e-4d2a-9c3e-0a1b2c3d4e5f';
const ahora = new Date('2026-12-29T10:00:00Z');

describe('función revenuecat: estado de la suscripción', () => {
  it('sin el acceso «neto» no hay suscripción', () => {
    const f = filaDesde(ID, { entitlements: {}, subscriptions: {} }, ahora);
    expect(f).toMatchObject({ user_id: ID, activa_hasta: null, producto: null, en_prueba: false, entorno: null });
    expect(filaDesde(ID, null, ahora).activa_hasta).toBeNull();
  });

  it('en los 14 días gratis: activa hasta el fin de la prueba y marcada como prueba', () => {
    const f = filaDesde(
      ID,
      {
        entitlements: { neto: { expires_date: '2027-01-12T10:00:00Z', product_identifier: 'neto.mensual' } },
        subscriptions: {
          'neto.mensual': { expires_date: '2027-01-12T10:00:00Z', period_type: 'trial', is_sandbox: false },
        },
      },
      ahora,
    );
    expect(f).toMatchObject({
      activa_hasta: '2027-01-12T10:00:00.000Z',
      producto: 'neto.mensual',
      en_prueba: true,
      renovacion_cancelada: false,
      problema_pago: false,
      entorno: 'produccion',
    });
  });

  it('con un pago fallido cuenta el periodo de gracia de Apple', () => {
    const f = filaDesde(
      ID,
      {
        entitlements: { neto: { expires_date: '2026-12-28T10:00:00Z', product_identifier: 'neto.anual' } },
        subscriptions: {
          'neto.anual': {
            expires_date: '2026-12-28T10:00:00Z',
            grace_period_expires_date: '2027-01-13T10:00:00Z',
            billing_issues_detected_at: '2026-12-28T10:00:05Z',
            period_type: 'normal',
            is_sandbox: true,
          },
        },
      },
      ahora,
    );
    expect(f).toMatchObject({ activa_hasta: '2027-01-13T10:00:00.000Z', problema_pago: true, entorno: 'pruebas' });
  });

  it('cancelada: sigue activa hasta su fecha y se marca que no se renovará', () => {
    const f = filaDesde(
      ID,
      {
        entitlements: { neto: { expires_date: '2027-01-29T10:00:00Z', product_identifier: 'neto.mensual' } },
        subscriptions: {
          'neto.mensual': { unsubscribe_detected_at: '2026-12-29T09:00:00Z', period_type: 'normal' },
        },
      },
      ahora,
    );
    expect(f).toMatchObject({ activa_hasta: '2027-01-29T10:00:00.000Z', renovacion_cancelada: true });
  });

  it('caducada: guarda la fecha pasada (el servidor decide que ya no hay acceso)', () => {
    const f = filaDesde(
      ID,
      { entitlements: { neto: { expires_date: '2026-11-01T00:00:00Z', product_identifier: 'neto.mensual' } } },
      ahora,
    );
    expect(f.activa_hasta).toBe('2026-11-01T00:00:00.000Z');
  });

  it('un acceso sin fecha de fin (promocional) no caduca', () => {
    const f = filaDesde(
      ID,
      { entitlements: { neto: { expires_date: null, product_identifier: 'rc_promo_neto' } } },
      ahora,
    );
    expect(f.activa_hasta).toBe('infinity');
  });

  it('el pago único de por vida: acceso sin fin, sin prueba ni renovación, con su entorno', () => {
    const f = filaDesde(
      ID,
      {
        entitlements: { neto: { expires_date: null, product_identifier: 'neto.vida' } },
        non_subscriptions: { 'neto.vida': [{ is_sandbox: true, purchase_date: '2026-12-29T09:00:00Z' }] },
        // Una suscripción mensual anterior, ya caducada, no cambia nada.
        subscriptions: { 'neto.mensual': { expires_date: '2026-11-01T00:00:00Z', period_type: 'normal' } },
      },
      ahora,
    );
    expect(f).toMatchObject({
      activa_hasta: 'infinity',
      producto: 'neto.vida',
      en_prueba: false,
      renovacion_cancelada: false,
      problema_pago: false,
      entorno: 'pruebas',
    });
  });

  it('del aviso solo salen ids de cuentas de Neto, sin repetir', () => {
    expect(
      usuariosDelAviso({
        type: 'TRANSFER',
        app_user_id: ID.toUpperCase(),
        original_app_user_id: '$RCAnonymousID:abc',
        aliases: [ID, '$RCAnonymousID:abc', 42],
        transferred_from: ['0b9d8c7e-6f5a-4b3c-8d2e-1f0a9b8c7d6e'],
        transferred_to: [ID],
      }),
    ).toEqual([ID, '0b9d8c7e-6f5a-4b3c-8d2e-1f0a9b8c7d6e']);
    expect(usuariosDelAviso({ app_user_id: "'; drop table x; --" })).toEqual([]);
    expect(usuariosDelAviso(null)).toEqual([]);
  });

  it('la cabecera secreta se compara entera', () => {
    expect(iguales('Bearer abc123', 'Bearer abc123')).toBe(true);
    expect(iguales('Bearer abc12', 'Bearer abc123')).toBe(false);
    expect(iguales('Bearer abc124', 'Bearer abc123')).toBe(false);
    expect(iguales('', 'x')).toBe(false);
  });
});

/** Una compra firmada de mentira con la forma de las de Apple (cabecera.datos.firma, en base64url). */
function compra(datos: Record<string, unknown>): string {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'ES256' })}.${b64(datos)}.firma`;
}

describe('función revenuecat: compras que manda la app', () => {
  const OTRO = '9b2d4c61-1a2b-4c3d-8e9f-112233445566';

  it('lee la cuenta de Neto a la que Apple ató la compra', () => {
    expect(cuentaDeLaCompra(compra({ appAccountToken: ID.toUpperCase() }))).toBe(ID);
    expect(cuentaDeLaCompra(compra({ productId: 'neto.mensual' }))).toBeNull();
    expect(cuentaDeLaCompra('no-es-un-jws')).toBeNull();
    expect(cuentaDeLaCompra('a.%%%.c')).toBeNull();
  });

  it('solo pasa las compras de esta cuenta; las de otra cuenta de Neto se cuentan aparte', () => {
    const mia = compra({ appAccountToken: ID });
    const sinCuenta = compra({ productId: 'neto.anual' });
    const ajena = compra({ appAccountToken: OTRO });
    const r = comprasDeLaCuenta([mia, mia, sinCuenta, ajena, 42, 'texto'], ID);
    expect(r.validas).toEqual([mia, sinCuenta]);
    expect(r.ajenas).toBe(1);
  });

  it('sin lista o con demasiadas, no se desborda', () => {
    expect(comprasDeLaCuenta(undefined, ID)).toEqual({ validas: [], ajenas: 0 });
    const muchas = Array.from({ length: 50 }, (_, i) => compra({ appAccountToken: ID, n: i }));
    expect(comprasDeLaCuenta(muchas, ID).validas).toHaveLength(MAX_TRANSACCIONES);
  });
});
