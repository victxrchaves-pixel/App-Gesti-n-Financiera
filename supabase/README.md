# Servidor de Neto (Supabase)

Todo lo que hay en el servidor está escrito aquí, para poder revisarlo y repetirlo.

- `migrations/`: tablas, reglas por usuario (RLS), permisos, topes y funciones, en el orden en que se aplicaron.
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
