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

## Fase 1 — Servidor

No necesita la cuenta de Apple; se puede hacer ya.

- **Tabla `suscripciones`:** una fila por usuario con el estado, el plan, si está en prueba y hasta cuándo dura.
  - Cada usuario solo puede leer la suya. Ningún usuario puede escribir en ella; solo el servidor.
  - Se borra con la cuenta.
- **Regla en `registros`:** solo se puede guardar, cambiar o borrar con una suscripción activa.
  - Leer sigue abierto, para el modo solo lectura y la copia.
  - Las tablas de la clave y del perfil no cambian, para que se pueda crear la cuenta antes de pagar.
- **Función `revenuecat` en Supabase:** recibe los avisos de RevenueCat.
  - Comprueba una cabecera secreta.
  - No se fía del contenido del aviso: pregunta a RevenueCat el estado real del usuario y lo guarda.
  - Repetir un aviso no cambia nada.
  - Acepta también las compras de prueba (sandbox), porque Apple revisa la app con ellas.
- **Las 3 cuentas que ya existen** quedan con acceso de cortesía, sin pagar.
- **Pruebas en el servidor:** sin suscripción no se escribe; con ella sí; un usuario no puede darse acceso a sí mismo; un aviso falso se rechaza.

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
