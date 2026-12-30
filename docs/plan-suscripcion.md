# Plan: Neto por suscripción

Decisiones tomadas:

- **Todo es de pago.** No hay una parte gratis. La demo, que funciona en memoria y no necesita cuenta, sigue abierta para que se vea la app antes de pagar.
- **Prueba gratis de 7 días, la de Apple, con tarjeta.** Al registrarse se elige un plan. Apple no cobra hasta el día 8 y no cobra nada si se cancela antes.
- **Dos planes: mensual y anual.** El anual lleva descuento. Los precios exactos se ponen en App Store Connect y se pueden cambiar sin tocar la app.
- **Oferta al cerrar los planes:** la primera vez en cada sesión que alguien cierra los planes sale una hoja con un anual mucho más barato. Es el precio que se quiere que paguen; en los planes no aparece.

## Precios

| Plan             | Producto            | Precio                         | Frente a pagar mes a mes |
| ---------------- | ------------------- | ------------------------------ | ------------------------ |
| Mensual          | `neto.mensual`      | 6,99 € al mes                  | —                        |
| Anual            | `neto.anual`        | 66,99 € al año (5,58 € al mes) | −20 %                    |
| Oferta al cerrar | `neto.anual.oferta` | 41,99 € al año (3,49 € al mes) | −50 %                    |
| De por vida      | `neto.vida`         | 149,99 € una sola vez          | —                        |

Las tres suscripciones llevan 7 días gratis. Están en el mismo grupo de Apple, así que la prueba gratis se da una
sola vez por persona, sea cual sea el plan, y se puede pasar de uno a otro sin pagar dos veces. La
oferta se renueva siempre a 41,99 €. Los porcentajes y el precio al mes los calcula la app con los
precios de Apple: si cambian en App Store Connect, la app los enseña bien sin tocarla.

El pago de por vida es una compra no consumible, no una suscripción: Apple no deja ponerle prueba
gratis, así que se paga en el momento, y no se renueva. Sale como tercera opción en los planes (en el
alta, en «Renovar» y en Ajustes). En RevenueCat abre el mismo acceso `neto`, sin fecha de fin, y el
servidor lo guarda como acceso para siempre. Si alguien con una suscripción en marcha lo compra, Apple
no cancela la suscripción: tiene que cancelarla desde los ajustes del iPhone.

Cómo funciona la oferta:

- En el iPhone, al cerrar los planes (la X del último paso del alta, o la hoja de «Renovar» y la de
  Ajustes) sale «Una oferta para ti»: el precio, el descuento, lo que sale al mes y la prueba gratis.
- «No, gracias» (o cerrarla): en el alta se vuelve a los planes y la X desaparece; en las hojas, se
  cierra. No vuelve a salir hasta que se abra la app otra vez.
- En el Mac y en la web no hay oferta: allí no se compra.
- Apple acepta ofertas así si el precio y la renovación están claros y cerrar cierra de verdad, que es
  como está hecho.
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

## Fase 2 — La app (hecha)

**Cambio respecto al plan: la app compra con StoreKit 2 de Apple, sin el SDK de RevenueCat.**
El SDK de RevenueCat para iOS carga archivos propios que, tal como Tauri une los plugins nativos a la
app, no llegarían al iPhone: la app se cerraría al comprar. Así que la app habla directamente con Apple y
RevenueCat se queda en el servidor:

1. La app compra con StoreKit 2 y ata la compra a la cuenta de Neto (`appAccountToken` = el id de la
   cuenta de Supabase; nunca el email).
2. Manda la compra firmada por Apple a la función `revenuecat`, que la registra en RevenueCat a nombre
   de la cuenta de la sesión (el id sale de la sesión, nunca de lo que manda la app).
3. La función pregunta el estado a RevenueCat y guarda la fila. Desde ahí, RevenueCat sigue renovaciones,
   bajas y pagos fallidos con los avisos de Apple, y el aviso (webhook) mantiene la fila al día.

**Sin comprobar todavía:** el registro de la compra en RevenueCat (`POST /v1/receipts`) está hecho como lo
hace el propio SDK de RevenueCat, pero desde aquí no se puede llegar a RevenueCat. Se confirma con la
primera compra de prueba de la Fase 4; si hiciera falta un ajuste, es solo en la función, no en la app.

Lo que hay:

- **Plugin nativo `tauri-plugin-compras`** (`src-tauri/plugins/`, Swift con StoreKit 2): planes con el
  precio de Apple y si queda prueba gratis, comprar, compras vigentes, restaurar, «Gestionar
  suscripción» de Apple y abrir enlaces fuera. En el Mac y en la web no compra.
- **Estado de la suscripción** (`src/lib/suscripcion.ts`): lee la fila de la cuenta, la misma regla que el
  servidor (cortesía, o fecha de fin más un día), vuelve a mirar al caducar y al volver a la app, y
  recupera en el iPhone una compra que no llegó a registrarse.
- **Paso «Empieza tus 7 días gratis»** al final del alta, si la cuenta no tiene acceso:
  - en el iPhone: anual y mensual con su precio, «7 días gratis, luego X al mes. Cancela cuando quieras
    desde los ajustes del iPhone», «Restaurar compras» y las condiciones de uso;
  - en el Mac y en la web: «La suscripción se hace desde la app de Neto en el iPhone» y «Ya me he suscrito».
- **Solo lectura al caducar:** se ve todo; al guardar sale «Tu suscripción ha terminado: Neto está en modo
  lectura hasta que la renueves», y abajo un aviso «Solo lectura · Renovar» que abre los planes.
- **Ajustes → Suscripción:** plan, hasta cuándo, si se renueva o termina, pago fallido, «Gestionar
  suscripción», «Restaurar compras» y, en el Mac y en la web, «Comprobar otra vez».
- **Sincronización:** si el servidor rechaza un cambio por falta de suscripción, la app comprueba el
  acceso, para y no reintenta; lo pendiente sube en cuanto vuelve el acceso.

Probado:

- Vitest: 411 pruebas. Nuevas: la regla de acceso y la situación de la suscripción, seguir a la cuenta,
  registrar una compra, una compra de otra cuenta de Neto, la función sin configurar, la sincronización
  sin acceso (no reintenta, bloquea, sube lo pendiente al renovar) y el filtro de compras de la función.
- En el navegador contra el servidor real, con una cuenta de prueba (borrada después): el alta acaba en
  los planes; con la prueba gratis se apunta un gasto y Ajustes dice «Prueba gratis»; caducada, otro
  dispositivo ve los datos, no puede guardar y ve el aviso; renovada, se vuelve a apuntar y lo ve un
  tercer dispositivo.
- Sin probar aquí: la compra en el iPhone (Fase 4).

## Fase 3 — Lo que tienes que hacer tú

Las claves y los certificados no pasan nunca por el chat: cada uno se pega directamente donde va.
Los pasos detallados, pantalla por pantalla, están en [`docs/fase3.md`](fase3.md), y el borrador de la
política de privacidad en [`public/privacidad.html`](../public/privacidad.html).

1. **Crear tu cuenta de desarrollador de Apple** (99 € al año) y, en App Store Connect:
   - firmar el acuerdo de apps de pago y añadir tu banco y tus datos fiscales;
   - pedir el programa para pequeños desarrolladores (comisión del 15 % en lugar del 30 %);
   - registrar el identificador de la app `es.neto.app` a tu nombre.
2. **Crear la suscripción:** un grupo «Neto» con los tres planes de la tabla de precios (`neto.mensual`, `neto.anual` y `neto.anual.oferta`), cada uno con una oferta introductoria de 1 semana gratis y su precio; y, aparte, la compra no consumible `neto.vida` a 149,99 €.
3. **Crear el proyecto en RevenueCat:**
   - conectarlo con App Store Connect (la clave de compras de Apple se sube directamente a RevenueCat);
   - un acceso llamado `neto` con los tres planes y el pago de por vida;
   - el aviso (webhook) hacia la función de Supabase, con la cabecera secreta.
4. **Avisos de Apple hacia RevenueCat:** en App Store Connect, la dirección de «App Store Server
   Notifications» (versión 2) es la que da RevenueCat. Así RevenueCat se entera de renovaciones y bajas.
5. **Guardar en Supabase**, como secretos de la función: la clave secreta de RevenueCat
   (`REVENUECAT_SECRET_KEY`), la cabecera del aviso (`REVENUECAT_WEBHOOK_AUTH`) y la clave pública de la app
   en RevenueCat (`REVENUECAT_APPLE_KEY`, la que empieza por `appl_`). Te diré dónde pegarlas.
6. **Términos y privacidad:** hecho. La política está en `public/privacidad.html`, se publica con la web
   y su dirección va en `src/config/neto.config.ts`. Para los términos vale el contrato estándar de
   Apple, que ya está enlazado.
7. **Firma de la app:** cambiar los certificados de GitHub por los de tu cuenta (`docs/ios.md`).

## Fase 4 — Probar

- Una compra de prueba en el iPhone desde TestFlight. En pruebas, las renovaciones van aceleradas: un mes dura minutos.
- Cancelar → caduca → solo lectura → renovar → se vuelve a poder apuntar.
- «Restaurar compras» en un segundo iPhone.
- La suscripción comprada en el iPhone abre Neto en el Mac y en la web.
- Las 3 cuentas que ya existen siguen entrando sin pagar.

## Invitaciones: Neto gratis para quien tú elijas

No hay códigos dentro de la app: Apple no deja desbloquear funciones con códigos propios (norma
3.1.1) y rechazaría la app en la revisión. En su lugar hay una lista de emails en el servidor.

**Añadir a alguien:** Supabase → Table Editor → `invitaciones` → Insert row.

- `email`: en minúsculas, el mismo con el que creará la cuenta.
- `hasta`: vacío para siempre, o una fecha para que se acabe ese día.
- `nota`: opcional, para acordarte de quién es.

Si esa persona ya tiene cuenta, entra gratis al momento (la app lo ve al volver a ella). Si aún no
la tiene, entra gratis en cuanto la cree y confirme el email, sin pasar por los planes.

**Quitar a alguien:** borra su fila. Vuelve a necesitar suscripción. Las cuentas de antes de la
suscripción no pierden su acceso aunque se las invite y desinvite.

**Cambiar la fecha:** edita `hasta`.

Ojo con «Iniciar sesión con Apple»: si la persona elige «Ocultar mi correo», Apple da un email
inventado (`…@privaterelay.appleid.com`) y no coincidirá con el de la lista. Que entre con Google,
con su email, o añade ese email inventado.

En Ajustes › Suscripción sale «Gratis» y, si tiene fecha, hasta cuándo.

Las ofertas de Apple (códigos que se canjean en la App Store, p. ej. meses gratis) se pueden añadir
más adelante desde App Store Connect, cuando la app esté publicada.
