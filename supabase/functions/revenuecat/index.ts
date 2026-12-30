/**
 * Función `revenuecat`: mantiene `public.suscripciones` al día.
 *
 * La llaman dos:
 *  - RevenueCat, con cada alta, renovación, cancelación o caducidad. Trae la cabecera
 *    `Authorization` con el valor secreto REVENUECAT_WEBHOOK_AUTH.
 *  - La app, con la sesión del usuario (`Bearer <jwt>`), para ver o refrescar su propia cuenta. Tras
 *    comprar o restaurar manda además `{ transacciones: [jws…] }`: las compras firmadas por Apple
 *    (StoreKit 2). Se registran en RevenueCat a nombre de esa cuenta (el id sale de la sesión, nunca
 *    del cuerpo), y desde ahí RevenueCat sigue renovaciones y bajas con los avisos de Apple.
 *
 * No se fía de lo que trae el aviso: pregunta a RevenueCat el estado real de cada cuenta afectada y
 * lo guarda. Repetir un aviso deja todo igual.
 *
 * Secretos de la función (Supabase → Edge Functions → Secrets): REVENUECAT_SECRET_KEY (clave secreta
 * de la API de RevenueCat), REVENUECAT_WEBHOOK_AUTH y REVENUECAT_APPLE_KEY (la clave pública «appl_»
 * de la app en RevenueCat, para registrar compras; sin ella se usa la secreta). SUPABASE_URL y
 * SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo; la clave de servicio no sale nunca de aquí.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { comprasDeLaCuenta, filaDesde, iguales, usuariosDelAviso } from './estado.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function respuesta(estado: number, cuerpo: Record<string, unknown>) {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return respuesta(405, { error: 'Método no permitido' });

  const claveRevenueCat = Deno.env.get('REVENUECAT_SECRET_KEY');
  const secretoAviso = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const autorizacion = req.headers.get('authorization') ?? '';
  let ids: string[];
  let desdeLaApp = false;
  let compras: string[] = [];
  let ajenas = 0;
  if (secretoAviso && iguales(autorizacion, secretoAviso)) {
    const cuerpo = await req.json().catch(() => null);
    const evento = cuerpo?.event;
    if (!evento || typeof evento !== 'object') return respuesta(400, { error: 'Aviso sin evento' });
    // El botón «Send test event» del panel de RevenueCat.
    if (evento.type === 'TEST') return respuesta(200, { ok: true, prueba: true });
    ids = usuariosDelAviso(evento);
  } else if (autorizacion.startsWith('Bearer ')) {
    const { data, error } = await admin.auth.getUser(autorizacion.slice(7));
    if (error || !data.user) return respuesta(401, { error: 'Sin sesión' });
    ids = [data.user.id];
    desdeLaApp = true;
    const cuerpo = await req.json().catch(() => null);
    ({ validas: compras, ajenas } = comprasDeLaCuenta(cuerpo?.transacciones, data.user.id));
  } else {
    return respuesta(401, { error: 'No autorizado' });
  }

  if (!claveRevenueCat) return respuesta(503, { error: 'La suscripción aún no está configurada.' });

  // Cada compra queda en RevenueCat a nombre de la cuenta de la sesión.
  const claveCompras = Deno.env.get('REVENUECAT_APPLE_KEY') || claveRevenueCat;
  for (const jws of compras) {
    const r = await fetch('https://api.revenuecat.com/v1/receipts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${claveCompras}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Platform': 'ios',
      },
      body: JSON.stringify({ app_user_id: ids[0], fetch_token: jws }),
    });
    if (!r.ok) return respuesta(502, { error: `RevenueCat no aceptó la compra (${r.status})` });
  }

  for (const id of ids) {
    const r = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${claveRevenueCat}`, Accept: 'application/json' },
    });
    // Un fallo de RevenueCat devuelve error para que reintente el aviso más tarde.
    if (!r.ok) return respuesta(502, { error: `RevenueCat respondió ${r.status}` });
    const { subscriber } = await r.json();
    const fila = filaDesde(id, subscriber, new Date());
    const { error } = await admin.from('suscripciones').upsert(fila, { onConflict: 'user_id' });
    // 23503: la cuenta ya no existe (se borró). No hay nada que guardar.
    if (error && error.code !== '23503') return respuesta(500, { error: 'No se pudo guardar la suscripción' });
  }

  if (desdeLaApp) {
    const { data } = await admin
      .from('suscripciones')
      .select('activa_hasta, producto, en_prueba, renovacion_cancelada, problema_pago, cortesia, cortesia_hasta')
      .eq('user_id', ids[0])
      .maybeSingle();
    return respuesta(200, { ok: true, suscripcion: data, ajenas });
  }
  return respuesta(200, { ok: true, cuentas: ids.length });
});
