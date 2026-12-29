# Servidor de Neto (Supabase)

Todo lo que hay en el servidor está escrito aquí, para poder revisarlo y repetirlo.

- `migrations/`: tablas, reglas por usuario (RLS), permisos, topes y funciones, en el orden en que se aplicaron.
- `functions/revenuecat/`: la función que recibe los avisos de RevenueCat y guarda el estado de la
  suscripción de cada cuenta (ver abajo). La lógica sin red está en `estado.ts` y se prueba con Vitest
  (`src/lib/revenuecat.test.ts`).
- `tests/`: pruebas que se ejecutan en el propio servidor y no dejan rastro (`suscripciones.sql`).
- `auth-config.json`: lo que se ha cambiado en la configuración de acceso: confirmar el email, envío por Resend,
  plantillas de los emails y longitud mínima de la contraseña que recibe el servidor. No lleva claves: la
  contraseña SMTP (la clave de Resend) y Google se ponen en el panel de Supabase.

## Cómo está protegido

- Sin sesión (`anon`) no se puede leer ni escribir nada.
- Con sesión, cada usuario solo ve y cambia sus propias filas, y solo con las operaciones que usa la app.
- Topes por cuenta: 100.000 registros y 100 MB (4 MB por registro), y 500 series de facturas.
- `perfiles` es lo único legible del usuario (email, nombre, foto, proveedor, modo autónomo, país, alta y
  última conexión). El email y el proveedor los pone el servidor; el usuario solo cambia el resto.
- Los datos financieros van cifrados en `registros`:
  - Cuentas con email: la clave de datos va envuelta con la contraseña del usuario y con su código de
    recuperación. Al servidor solo llega un valor sacado de la contraseña con otra sal, así que no puede
    abrirla. Por eso el servidor exige al menos 40 caracteres: la app siempre manda 44.
  - Cuentas con Google: la clave de datos va envuelta con una clave por usuario guardada en Vault, que solo
    entrega `clave_servidor()` al propio usuario. Se borra con la cuenta.
- Ahora el email no se confirma (`mailer_autoconfirm`): la cuenta se crea al momento. Se activará la
  confirmación cuando haya un dominio verificado en Resend.
- Los emails de alta y de cambio de contraseña salen por Resend y llevan un código de 6 cifras, que sirve igual
  en la web, el Mac y el iPhone. Mientras el remitente sea `onboarding@resend.dev`, Resend solo entrega a la
  dirección de la propia cuenta de Resend: para usuarios reales hay que verificar un dominio.

Pendiente, solo en el plan Pro de Supabase: caducar la sesión tras 90 días sin uso.

## Suscripción

- `suscripciones` guarda, por cuenta, hasta cuándo hay acceso pagado (`activa_hasta`, con el periodo de
  gracia de Apple), el plan, si está en la prueba gratis, si se canceló o falló el pago, y `cortesia`
  (acceso sin pagar, solo se pone a mano). Cada usuario solo lee la suya; nadie la escribe desde la app.
- `tiene_acceso()`: cortesía, o `activa_hasta` con un día de margen (el aviso de una renovación puede
  llegar tarde). Las reglas de `registros` y `contadores` la exigen para crear, cambiar y borrar; leer no,
  así que sin suscripción la app queda en solo lectura y se puede descargar la copia.
- Las cuentas que existían al activar la suscripción (29-12-2026) tienen cortesía.
- La función `revenuecat` (sin comprobación de JWT de Supabase, porque hace la suya):
  - con la cabecera `Authorization` igual al secreto `REVENUECAT_WEBHOOK_AUTH`, es un aviso de RevenueCat;
  - con `Bearer <sesión>`, es la app pidiendo poner al día su propia cuenta tras comprar o restaurar. Puede
    traer `{ transacciones: [jws…] }`, las compras de StoreKit 2: cada una se registra en RevenueCat
    (`POST /v1/receipts`, con `REVENUECAT_APPLE_KEY` o, si no está, la secreta) a nombre de la cuenta de la
    sesión. Las atadas a otra cuenta de Neto (`appAccountToken`) no se registran y se cuentan en `ajenas`;
  - en los dos casos pregunta el estado real a la API de RevenueCat (`REVENUECAT_SECRET_KEY`) y lo guarda.
  - Sin la clave secreta responde 503 «La suscripción aún no está configurada».
- Las claves se ponen en Supabase → Edge Functions → Secrets. No van en el código ni en la app.
