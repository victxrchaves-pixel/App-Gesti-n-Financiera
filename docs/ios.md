# App de Neto para iPhone

La app de iPhone es la misma web de Neto dentro de una app nativa (Tauri). Los datos se
guardan en el iPhone y, con cuenta de Google, se sincronizan cifrados con el ordenador y la web.

## 1. Instalar en el Mac (una vez)

1. **Xcode** desde la App Store. Ábrelo una vez, acepta la licencia y en
   Xcode › Ajustes › Components descarga la plataforma **iOS**.
2. **Homebrew** (si no lo tienes): https://brew.sh
3. **Node.js 22, CocoaPods y XcodeGen**: `brew install node@22 cocoapods xcodegen`
4. **Rust**: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
   y, en una Terminal nueva, `rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios`

## 2. Acceso a la cuenta de desarrollador de tu amigo

No hace falta su contraseña: te invita con tu propio Apple ID.

1. Él entra en **appstoreconnect.apple.com › Usuarios y acceso › Personas › +**, pone tu
   nombre y tu email y elige el rol **App Manager** (o **Developer** si prefiere darte menos).
   Si aparece **Acceso a certificados, identificadores y perfiles**, que la marque.
2. Tú aceptas el email de Apple y añades tu Apple ID en **Xcode › Ajustes › Cuentas**.
3. Él (o tú, si tienes el acceso a certificados) registra el identificador **`es.neto.app`** en
   developer.apple.com › Identifiers y crea la app en **App Store Connect › Apps › +**.
   Para los widgets hacen falta también el identificador **`es.neto.app.widget`** y el grupo
   de apps **`group.es.neto.app`** (Identifiers › App Groups), marcado en los dos
   identificadores. Con la firma automática de Xcode se suelen crear solos al compilar.
4. Apunta el **Team ID** (10 caracteres, en developer.apple.com › Account › Membership).
   No es secreto.

Si su cuenta es **Individual**, puede que solo él pueda firmar. Entonces el paso 5 de abajo
lo hace él desde su Mac, o te da el acceso cuando la cuenta lo permita.

Nunca se mandan por chat contraseñas, certificados (.p12) ni claves de App Store Connect.

## 3. Probar en el simulador o en tu iPhone

```bash
git clone https://github.com/victxrchaves-pixel/App-Gesti-n-Financiera.git
cd App-Gesti-n-Financiera
git checkout claude/busy-babbage-vt67in
npm ci
export APPLE_DEVELOPMENT_TEAM=TU_TEAM_ID
npm run tauri ios init
npm run ios:preparar
npm run tauri ios dev
```

`tauri ios dev` pregunta en qué simulador o iPhone abrirla. Para tu iPhone:

- Conéctalo por cable y confía en el Mac.
- Activa **Ajustes › Privacidad y seguridad › Modo de desarrollador** y reinicia.
- La primera vez, en el iPhone: Ajustes › General › VPN y gestión de dispositivos › confiar en el desarrollador.

`npm run tauri ios init` solo hace falta la primera vez o cuando cambie la configuración
de `src-tauri` (crea `src-tauri/gen/apple`, que no se sube al repositorio). Después de
`init` hay que ejecutar siempre `npm run ios:preparar`: `init` pone iconos de serie y no
sabe de widgets, y este comando copia los iconos de Neto (`src-tauri/icons/ios`) y añade los
widgets al proyecto de Xcode (`scripts/ios-widget.mjs`). Si el simulador sigue mostrando el
icono antiguo, borra la app del simulador y vuelve a abrirla con `tauri ios dev`.

### Probar los planes y la oferta sin App Store Connect

`src-tauri/ios-storekit/Neto.storekit` hace de App Store de mentira con los planes y sus precios
(6,99 € al mes, 66,99 € al año y la oferta de 41,99 €, todos con 7 días gratis, y el pago de por vida de
149,99 €). `npm run ios:preparar`
lo pone en el esquema de la app, pero solo se usa cuando la app se abre **desde Xcode**:

```bash
npm run ios:preparar
npm run tauri ios dev -- --open
```

Se abre Xcode: elige arriba tu iPhone o un simulador y pulsa ▶ (Run).

- Para ver los planes hace falta una cuenta **sin** suscripción: crea una con otro email. Las cuentas
  que ya existían tienen cortesía y entran sin ver los planes.
- La hoja de compra es la de Apple, pero no cobra nada.
- Después de comprar, Neto dirá que la suscripción aún no está configurada: es lo normal. Estas compras
  de prueba solo valen dentro de Xcode y el servidor no las da por buenas. La compra de verdad se prueba
  en la Fase 4, con TestFlight.
- Para empezar de cero (borrar las compras y volver a tener la prueba gratis): en Xcode,
  **Debug › StoreKit › Manage Transactions**, selecciónalas y bórralas.
- Los precios se cambian abriendo `Neto.storekit` en Xcode. TestFlight y la App Store no usan este
  archivo: allí mandan los precios de App Store Connect.

## 4. Qué comprobar en el iPhone

- Arriba no se tapa nada con la muesca ni con la isla.
- «Continuar con Google» abre la hoja del sistema (dice que la app quiere usar
  «supabase.co» para iniciar sesión), y al volver pide la contraseña de cifrado.
- Con la misma cuenta, los datos coinciden con la web y el ordenador.
- Ajustes › Copia de seguridad: el archivo aparece en **Archivos › En mi iPhone › Neto**.
- Face ID: en Ajustes › Seguridad activa el PIN y después «Desbloquear con Face ID». En el
  simulador, primero **Features › Face ID › Enrolled**; al bloquear, **Matching Face** desbloquea
  y **Non-matching Face** deja escribir el PIN. La primera vez iOS pregunta si Neto puede usar
  Face ID.

- Widgets: mantén pulsado el fondo de la pantalla de inicio › **Editar › Añadir widget** › Neto.
  Hay tres:
  - **Acciones rápidas**: arriba, lo que te queda este mes y unas barras con lo que has gastado
    cada día; abajo, Gasto, Ingreso y Mover, que abren su formulario. El pequeño y el de la
    pantalla bloqueada tienen un solo botón: mantenlo pulsado › **Editar widget** para elegir cuál.
  - **Lo que te queda**: lo que te queda del presupuesto del mes (o, sin presupuestos, de lo que
    ha entrado), con su barra. También para la pantalla bloqueada.
  - **Próximos pagos**: los siguientes recibos y suscripciones, con su fecha.

  Las cifras salen después de abrir Neto una vez (la app se las deja al widget) y se ocultan
  con el iPhone bloqueado. Al cerrar sesión, el widget vuelve a «Abre Neto». En el simulador
  los widgets se añaden igual, desde la pantalla de inicio.

## 5. Subir a TestFlight

1. Sube el número de versión en `src-tauri/tauri.conf.json` (`version`) en cada subida.
2. Comprueba que el icono es el de Neto (`npm run ios:preparar` si regeneraste el proyecto) y crea el paquete:

   ```bash
   npm run tauri ios build -- --export-method app-store-connect
   ```

   El `.ipa` queda en `src-tauri/gen/apple/build/arm64/`.

3. Ábrelo con la app **Transporter** (gratis en la App Store del Mac) y pulsa **Entregar**.
4. En App Store Connect › TestFlight, cuando termine de procesarse, añádete como
   **probador interno** e instálala con la app TestFlight del iPhone.

## 6. Antes de enviarla a la App Store

- **Iniciar sesión con Apple (norma 4.8).** Apple la exige porque se ofrece Google. Ya está en la app
  de iPhone, con la hoja nativa, y activada en Supabase (Authentication › Providers › Apple, con
  `es.neto.app` como Client ID; para la hoja nativa no hace falta clave secreta). Falta marcar la
  capacidad **Sign in with Apple** en el identificador `es.neto.app` (developer.apple.com ›
  Identifiers); con la firma automática de Xcode suele marcarse sola al compilar.
- **URLs de la ficha.** Soporte: `…/soporte.html`; privacidad: `…/privacidad.html` (las dos en
  `public/`, publicadas con la web; sus direcciones completas están en `src/config/neto.config.ts`).
- **Ficha de privacidad.** Neto no recoge datos para publicidad ni seguimiento. El email
  de la cuenta se usa solo para entrar, y los datos financieros viajan cifrados y nadie
  más puede leerlos.
- **Nombre.** «Neto» puede estar cogido en la App Store; tener una alternativa
  («Neto: finanzas»).
- **Cifrado.** `Info.ios.plist` declara que solo se usa el cifrado del sistema (WebCrypto y
  HTTPS), así que App Store Connect no pide la documentación de exportación.
- La app sale a nombre del titular de la cuenta. Si más adelante tienes tu propia cuenta,
  Apple permite transferir la app sin perder usuarios ni valoraciones.

## Cómo está montado

- `src-tauri/tauri.ios.conf.json`: ventana a pantalla completa e iOS 16 como mínimo.
- `src-tauri/Info.ios.plist`: archivos visibles en Archivos, declaración de cifrado y el texto
  que iOS enseña al pedir Face ID (`NSFaceIDUsageDescription`).
- `tauri-plugin-biometric`: Face ID o Touch ID para desbloquear; si falla, se escribe el PIN.
- `src-tauri/icons/ios`: iconos sin transparencia (Apple la rechaza).
- `src-tauri/plugins/tauri-plugin-compras`: la suscripción con StoreKit 2 (planes, comprar, restaurar,
  «Gestionar suscripción»). Cada compra va atada a la cuenta de Neto y la registra el servidor; ver
  `docs/plan-suscripcion.md`. Las compras dentro de la app vienen activadas en todo identificador de app.
- `src-tauri/plugins/tauri-plugin-acceso`: inicio de sesión con `ASWebAuthenticationSession`.
  Google no deja entrar desde una vista web incrustada y Apple no acepta mandar a Safari.
  La vuelta es `es.neto.app://auth`, que está en la lista permitida de Supabase.
  El mismo plugin abre «Iniciar sesión con Apple» (`ASAuthorizationController`): devuelve el token de
  identidad, que Supabase canjea con `signInWithIdToken` y un nonce. `scripts/ios-widget.mjs` añade a la
  app el permiso `com.apple.developer.applesignin`. Como con Google, no hay contraseña: la clave de datos
  se guarda envuelta con la del servidor. En el Mac y en la web no sale (Apple solo la exige en iOS).
- Widgets (iOS 17 o posterior; en iOS 16 la app va sin ellos):
  - `src-tauri/ios-widget/NetoWidget`: los widgets en SwiftUI y WidgetKit.
  - `scripts/ios-widget.mjs`: los añade al proyecto que genera `tauri ios init` y da a la app
    y al widget el grupo `group.es.neto.app`.
  - `src-tauri/plugins/tauri-plugin-widgets`: la app deja en ese grupo una foto pequeña de sus
    cifras (lo que queda este mes y los próximos pagos; nada de movimientos ni cuentas), y
    atiende los enlaces `neto://…` con los que los botones del widget abren Neto
    (`CFBundleURLTypes` en `Info.ios.plist`). La foto la calcula `src/lib/widget.ts`.
- `.github/workflows/ios.yml`: compila la parte nativa en un Mac de GitHub cuando cambia
  `src-tauri`, incluidos los widgets (genera el proyecto, añade los widgets y compila su
  objetivo para el simulador, sin firmar).
