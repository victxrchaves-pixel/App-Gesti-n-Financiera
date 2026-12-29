import { describe, expect, it } from 'vitest';
import { filaDesde, iguales, usuariosDelAviso } from '../../supabase/functions/revenuecat/estado';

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
