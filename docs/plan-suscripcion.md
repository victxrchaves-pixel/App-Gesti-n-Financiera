# Plan: Neto por suscripción

Decisiones tomadas:

- **Todo es de pago.** No hay una parte gratis. La demo, que funciona en memoria y no necesita cuenta, sigue abierta para que se vea la app antes de pagar.
- **Prueba gratis de 14 días, la de Apple, con tarjeta.** Al registrarse se elige un plan. Apple no cobra hasta el día 15 y no cobra nada si se cancela antes.
- **Dos planes: mensual y anual.** El anual lleva descuento. Los precios exactos se ponen en App Store Connect y se pueden cambiar sin tocar la app.
- **Cobro con RevenueCat** sobre las compras de Apple. RevenueCat avisa a tu servidor de cada alta, renovación o baja.
- **La cuenta de Apple que cobra es tuya.** Los cobros, el banco y los datos fiscales quedan a tu nombre.

## Cómo funcionará

- **Se compra en el iPhone.** La suscripción va ligada a la cuenta de Neto, no al aparato, así que la misma suscripción abre Neto en el Mac y en la web.
  - En el Mac y en la web, quien no tenga suscripción ve «Suscríbete desde la app del iPhone».
  - Cobrar también en la web (con la facturación web de RevenueCat) queda para más adelante.
- **El servidor manda.** Sin suscripción activa, Supabase rechaza los cambios. Una app manipulada no puede saltárselo.
- **Al caducar, Neto queda en solo lectura.** Se puede ver todo y descargar la copia, pero no apuntar. Los datos no se borran nunca. Al renovar, se puede volver a apuntar al momento.
- **Los avisos de Apple tardan un poco.** Si un pago falla, Apple da unos días de gracia, y durante ese tiempo Neto sigue abierto.

## Fase 1 — Servidor (hecha)

- **Tabla `suscripciones`** (migración `20261229001356_neto_suscripciones.sql`): por cuenta, hasta cuándo
  hay acceso (`activa_hasta`, gracia de Apple incluida), plan, prueba gratis, cancelada, pago fallido,
  entorno y cortesía. Cada usuario solo lee la suya y nadie la escribe desde la app. Se borra con la cuenta.
- **`tiene_acceso()`**: cortesía, o suscripción activa con un día de margen por si el aviso de la
  renovación llega tarde.
- **Reglas:** crear, cambiar y borrar en `registros` y `contadores` (números de factura) exigen acceso.
  Leer no, para el modo solo lectura y la copia. La clave y el perfil no cambian, así que la cuenta se
  crea antes de pagar.
- **Las 3 cuentas que existían** tienen cortesía.
- **Función `revenuecat`** desplegada (`supabase/functions/revenuecat/`):
  - aviso de RevenueCat con la cabecera secreta, o la app con su sesión pidiendo poner al día su cuenta;
  - pregunta el estado real a RevenueCat y lo guarda; repetir un aviso no cambia nada;
  - acepta compras de prueba (sandbox), marcadas como `pruebas`;
  - hasta que pongas las claves de RevenueCat responde «La suscripción aún no está configurada».

Probado:

- En el servidor (`supabase/tests/suscripciones.sql`, 10 comprobaciones): sin suscripción no se guarda ni
  se numera una factura; con ella sí; nadie se crea ni alarga su suscripción; caducada se lee pero no se
  cambia ni se borra; el margen de un día; la cortesía; no se ve la suscripción de otro; sin sesión no se
  lee; se borra con la cuenta.
- La lógica de la función con Vitest (8 pruebas): prueba gratis, gracia por pago fallido, cancelada,
  caducada, acceso sin fin, ids del aviso (solo cuentas de Neto) y la comparación del secreto.
- Contra el servidor real, con una cuenta nueva: la función rechaza llamadas sin permiso, un token falso y
  un aviso con un secreto inventado; con sesión responde que falta configurarla; la cuenta nueva lee pero no
  puede guardar ni darse acceso.

**Ojo hasta la Fase 2:** una cuenta nueva no puede guardar nada y la app aún no lo explica; verá que no se
guarda. Tus 3 cuentas no se ven afectadas.

## Fase 2 — La app

- **Plugin nativo `tauri-plugin-compras` para iOS** (Swift, con el SDK de RevenueCat): ver los planes con su precio, comprar, restaurar compras, consultar el estado y abrir «Gestionar suscripción».
  - Se identifica en RevenueCat con el id de la cuenta de Supabase, nunca con el email.
  - Lleva la clave pública de RevenueCat, que está hecha para ir en la app.
- **Pantalla de suscripción**, después del registro y cada vez que no haya acceso:
  - los dos planes con el precio que da Apple, en euros;
  - «14 días gratis, luego X € al mes. Cancela cuando quieras desde los ajustes del iPhone»;
  - «Restaurar compras» y enlaces a los términos y a la privacidad (Apple lo exige);
  - en el Mac y en la web: «Suscríbete desde la app del iPhone» y un botón para volver a comprobar.
- **Solo lectura al caducar**, con el mismo aviso que sin conexión pero con su propio texto y un botón para suscribirse.
- **Ajustes → Suscripción:** el plan, cuándo se renueva o caduca, «Gestionar» y «Restaurar compras».
- **Sincronización:** si el servidor rechaza un cambio por falta de suscripción, la app vuelve a comprobar el acceso en lugar de reintentar sin fin.
- **Pruebas automáticas** de todo lo anterior.

## Fase 3 — Lo que tienes que hacer tú

Las claves y los certificados no pasan nunca por el chat: cada uno se pega directamente donde va.

1. **Crear tu cuenta de desarrollador de Apple** (99 € al año) y, en App Store Connect:
   - firmar el acuerdo de apps de pago y añadir tu banco y tus datos fiscales;
   - pedir el programa para pequeños desarrolladores (comisión del 15 % en lugar del 30 %);
   - registrar el identificador de la app `es.neto.app` a tu nombre.
2. **Crear la suscripción:** un grupo «Neto» con los planes `neto.mensual` y `neto.anual`, cada uno con una oferta de 2 semanas gratis, y poner los precios.
3. **Crear el proyecto en RevenueCat:**
   - conectarlo con App Store Connect (la clave de compras de Apple se sube directamente a RevenueCat);
   - un acceso llamado `neto` con los dos planes;
   - el aviso (webhook) hacia la función de Supabase, con la cabecera secreta.
4. **Guardar en Supabase** la clave secreta de RevenueCat y la cabecera del aviso, como secretos de la función. Te diré dónde pegarlas.
5. **Términos y privacidad:** Apple pide una política de privacidad. La redacto yo y la publicamos en la web de Neto. Para los términos vale el contrato estándar de Apple.
6. **Firma de la app:** cambiar los certificados de GitHub por los de tu cuenta (`docs/ios.md`).

## Fase 4 — Probar

- Una compra de prueba en el iPhone desde TestFlight. En pruebas, las renovaciones van aceleradas: un mes dura minutos.
- Cancelar → caduca → solo lectura → renovar → se vuelve a poder apuntar.
- «Restaurar compras» en un segundo iPhone.
- La suscripción comprada en el iPhone abre Neto en el Mac y en la web.
- Las 3 cuentas que ya existen siguen entrando sin pagar.
