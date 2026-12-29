# Fase 3 — Apple, RevenueCat y Supabase, paso a paso

Lo hace el titular de la app, en su navegador. **Ninguna clave pasa por el chat:** cada una se copia de
una web y se pega directamente en la otra. Cuando termines un bloque, dímelo y compruebo lo que pueda
desde aquí.

Orden recomendado: 1 → 2 → 3 → 4 → 5 → 6. Apple tarda en aprobar la cuenta (de horas a un par de días);
mientras tanto no se puede seguir.

## 1. Cuenta de desarrollador de Apple

1. En [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll/), con tu Apple ID
   (con verificación en dos pasos), date de alta como **persona física**. Son 99 € al año.
   - Como persona física, en la App Store sale tu nombre y apellidos como vendedor. Para que salga el
     nombre de una empresa hace falta una sociedad con número D-U-N-S.
2. Cuando Apple la apruebe, en [appstoreconnect.apple.com](https://appstoreconnect.apple.com):
   - **Business (Negocios) → Agreements:** acepta el acuerdo de **Paid Apps** (apps de pago) y rellena el
     banco y los datos fiscales (el formulario W-8BEN, como residente en España). Sin esto Apple no vende
     suscripciones.
3. Pide el **programa para pequeños desarrolladores** en
   [developer.apple.com/app-store/small-business-program](https://developer.apple.com/app-store/small-business-program/):
   la comisión pasa del 30 % al 15 %. Apple lo aplica desde que lo aprueba, no antes.

## 2. El identificador de la app y la ficha

1. En [developer.apple.com/account/resources/identifiers](https://developer.apple.com/account/resources/identifiers/list),
   **+ → App IDs → App**:
   - Bundle ID **explícito**: `es.neto.app`.
   - Capacidades: marca **App Groups**. Las compras dentro de la app (In-App Purchase) vienen ya activadas.
2. En **Identifiers**, cambia el desplegable a **App Groups** y crea `group.es.neto.app` (lo usan los widgets).
   Vuelve a `es.neto.app` → App Groups → **Configure** y elige ese grupo.
3. Crea también el identificador de los widgets: `es.neto.app.widget`, con App Groups y el mismo grupo.
4. En App Store Connect, **Apps → + → Nueva app**: iOS, nombre (si «Neto» está cogido, prueba con
   «Neto: dinero y autónomos» o similar), idioma principal español (España), bundle ID `es.neto.app` y
   SKU `neto`.

## 3. Las suscripciones y los precios

En App Store Connect → tu app → **Monetización → Suscripciones**:

1. Crea un **grupo** llamado `Neto`. En su localización en español, el nombre que se ve: `Neto`.
2. Dentro del grupo crea las tres suscripciones, con el **ID de producto** exacto (la app los busca por él):

   | Nombre de referencia | ID de producto      | Duración | Precio (España) |
   | -------------------- | ------------------- | -------- | --------------- |
   | Neto mensual         | `neto.mensual`      | 1 mes    | 6,99 €          |
   | Neto anual           | `neto.anual`        | 1 año    | 66,99 €         |
   | Neto anual (oferta)  | `neto.anual.oferta` | 1 año    | 41,99 €         |

   En cada una:
   - **Precio:** elige España como país base y el precio de la tabla; Apple calcula el de los demás países.
   - **Localización (español):** nombre visible y una descripción corta («Neto, pagando mes a mes»…).
   - **Oferta introductoria:** gratis, **2 semanas**, en todos los países. Es la prueba de 14 días.
   - **Información para la revisión:** una captura de la pantalla de planes. Sirve una hecha con el
     StoreKit de prueba (ver `docs/ios.md` › «Probar los planes y la oferta sin App Store Connect»).
   - **Nivel:** las tres en el mismo nivel del grupo.

3. **El pago de por vida** no va en el grupo: en **Monetización → Compras dentro de la app → +**, elige
   **No consumible**, nombre de referencia `Neto de por vida`, ID de producto `neto.vida`, precio
   **149,99 €** (España como país base), su localización en español y la misma captura para la revisión.
   No lleva prueba gratis: Apple no la permite en un pago único.
4. Las suscripciones y el pago único nuevos se envían a revisión **junto con la primera versión de la
   app**, no solos.

## 4. Avisos de Apple hacia RevenueCat, y RevenueCat

1. Crea la cuenta en [app.revenuecat.com](https://app.revenuecat.com) y un **proyecto** `Neto`.
2. **Añade la app de App Store** con el bundle ID `es.neto.app`.
3. **Clave de compras de Apple:** en App Store Connect → **Usuarios y acceso → Integraciones → Compras
   dentro de la app** (In-App Purchase), genera una clave y descarga el archivo `.p8` (solo se puede
   descargar una vez). En RevenueCat, en la configuración de la app, súbelo con su **Key ID** y el
   **Issuer ID** que salen en esa misma página de Apple. No lo mandes por el chat ni lo subas al repositorio.
4. **Productos:** en RevenueCat → Product catalog → Products, añade (o importa) los cuatro:
   `neto.mensual`, `neto.anual`, `neto.anual.oferta` y `neto.vida`.
5. **Acceso (entitlement):** crea uno con el identificador exacto `neto` y asígnale los cuatro productos.
   Las «Offerings» de RevenueCat no hacen falta: Neto no usa su SDK.
6. **Avisos de Apple (App Store Server Notifications):** en la configuración de la app en RevenueCat sale
   una dirección para los avisos de Apple. Cópiala y pégala en App Store Connect → tu app → **Información
   de la app → Notificaciones del servidor de App Store**, tanto en **Producción** como en **Sandbox**,
   versión **2**.
7. **Aviso hacia Neto (webhook):** en RevenueCat → Integrations → **Webhooks → + New**:
   - URL: `https://tsdruailsjlslsvzpwnk.supabase.co/functions/v1/revenuecat`
   - Entorno: producción y sandbox (los dos).
   - **Authorization header:** un secreto que te inventas tú. Créalo en el Terminal del Mac con
     `openssl rand -hex 32`, pégalo aquí y guárdalo para el paso 5. Pega exactamente el mismo texto en
     los dos sitios (sin añadir «Bearer»).

## 5. Las claves en Supabase

En [supabase.com/dashboard](https://supabase.com/dashboard) → proyecto de Neto → **Edge Functions →
Secrets** (en algunas versiones, _Manage secrets_), añade estos tres:

| Nombre                    | De dónde sale                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `REVENUECAT_SECRET_KEY`   | RevenueCat → Project settings → **API keys → Secret API keys → + New**, versión de la API **v1** (`sk_…`) |
| `REVENUECAT_WEBHOOK_AUTH` | El secreto del paso 4.7, exactamente igual                                                                |
| `REVENUECAT_APPLE_KEY`    | RevenueCat → Project settings → API keys → la clave pública de la app de App Store (`appl_…`)             |

Cuando estén, dímelo. Desde aquí compruebo que la función ya no responde «sin configurar» y, si pulsas
**Send test event** en el webhook de RevenueCat, que el aviso llega y se acepta.

## 6. Privacidad y ficha de la App Store

1. **Política de privacidad:** ya está publicada en
   `https://victxrchaves-pixel.github.io/App-Gesti-n-Financiera/privacidad.html` (el archivo es
   `public/privacidad.html`) y enlazada en la pantalla de planes. Pega esa dirección en App Store Connect →
   tu app → **Privacidad de la app → URL de la política de privacidad**.
2. **Condiciones de uso:** en la descripción de la app, añade al final
   `Condiciones de uso: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/`
   (Apple lo pide en las apps con suscripción).
3. **Privacidad de la app** (App Store Connect → tu app → Privacidad de la app). Respuestas:
   - ¿Recopilas datos? **Sí.**
   - **Información de contacto → Dirección de correo electrónico y Nombre:** vinculados a la persona; para
     la funcionalidad de la app; sin rastreo.
   - **Información financiera → Otra información financiera:** vinculada; funcionalidad; sin rastreo. Con
     email los datos van cifrados y no se pueden leer, pero con Google el servidor guarda la clave aparte,
     así que lo honrado es declararlo.
   - **Compras → Historial de compras:** vinculado; funcionalidad; sin rastreo.
   - **Identificadores → ID de usuario:** vinculado; funcionalidad; sin rastreo.
   - Nada de rastreo, publicidad ni analítica: Neto no lleva nada de eso.

## 7. Firma de la app con tu cuenta

En `docs/ios.md`, apartado 3: `export APPLE_DEVELOPMENT_TEAM=` con **tu** Team ID (lo ves en
[developer.apple.com/account](https://developer.apple.com/account) → Membership details) y vuelve a
ejecutar `npm run tauri ios init` y `npm run ios:preparar`. En Xcode, en Signing & Capabilities, elige tu
equipo en la app y en NetoWidget.

Después viene la Fase 4: la primera compra de prueba con TestFlight.
