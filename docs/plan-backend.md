# Plan: cuentas, perfiles y datos solo en Supabase

Decisiones tomadas:

- Los datos se guardan cifrados con tu contraseña. Solo quedan legibles el nombre, el email y la información del usuario.
- Sin internet, la app queda en solo lectura hasta que vuelve la conexión.
- La cuenta es obligatoria en todas partes. Se quita el modo sin cuenta del Mac.
- La clave de cifrado se recuerda en el llavero del sistema, con Face ID o Touch ID.
- **Registro con Google o con email:**
  - Con Google no se crea ninguna contraseña. La clave que cifra sus datos la guarda el servidor aparte, en la caja fuerte de Supabase (Vault). Se entra en cualquier dispositivo solo con Google.
  - Con email se crea una contraseña, que sirve para entrar y para cifrar los datos. El servidor nunca la recibe entera: la app saca de ella dos valores distintos, uno para entrar y otro para cifrar.
  - Si alguien que se registró con email olvida la contraseña, la recupera por email y vuelve a sus datos con el código de recuperación.

## Cómo está hoy

**Datos**

- Todo vive en el dispositivo (IndexedDB) y se sube cifrado a la tabla `registros`.
- El servidor solo ve texto cifrado.

**Lo que ya está bien**

- Las tres tablas (`registros`, `claves`, `contadores`) tienen reglas por usuario.
- Cada usuario solo ve y cambia lo suyo.

**Lo que hay que cerrar**

- **Permisos de más:** los visitantes sin sesión (`anon`) tienen todos los permisos en las tablas, incluidos borrar y vaciar. Las reglas por usuario impiden que lean o cambien filas, pero sobra.
- **Permisos sin uso:** los usuarios con sesión tienen además permisos que la app no usa (vaciar tablas, disparadores, referencias).
- **Funciones abiertas:** `siguiente_numero_factura` y `borrar_mi_cuenta` no tienen limitado quién puede llamarlas.
- **Alta abierta sin límites:** cualquiera puede darse de alta con Google y guardar todo lo que quiera, porque no hay tope de filas ni de espacio por usuario.
- **Email y contraseña:** este método de entrada está activo en Supabase, pero la app solo usa el código por email, que está apagado. Además pide solo 6 caracteres y no comprueba contraseñas filtradas.
- **Sesiones:** no caducan nunca por inactividad.
- **Perfiles:** no hay tabla de perfiles. El nombre y lo demás van cifrados dentro de los datos.
- **Cambios del servidor sin escribir en el código:** la estructura del servidor no está en el repositorio. Solo hay una migración aplicada a mano.

## Fase 1 — Cerrar el servidor y crear los perfiles (hecha)

Esta fase no cambia cómo se guardan los datos.

1. **Permisos mínimos:**
   - Los visitantes sin sesión no podrán hacer nada.
   - Los usuarios con sesión podrán solo leer, crear, cambiar y borrar sus filas.
   - Las funciones solo las podrán llamar usuarios con sesión.
2. **Topes por usuario,** para que nadie llene el servidor:
   - un número máximo de registros;
   - un tamaño máximo por registro.
3. **Acceso:**
   - Registro con email y contraseña: mínimo 10 caracteres, confirmación del email con un código de 6 cifras (sirve igual en la web, el Mac y el iPhone) y comprobación de contraseñas filtradas si el plan de Supabase lo permite.
   - Pantalla de entrada con dos opciones: «Continuar con Google» y «Continuar con email».
   - «He olvidado mi contraseña», con un código por email.
   - La sesión caduca tras 90 días sin abrir la app. **Pendiente:** Supabase solo lo permite en el plan Pro.
4. **Tabla `perfiles`, legible:**
   - Se crea sola al darte de alta y se borra con la cuenta.
   - Cada usuario solo ve y cambia el suyo.
   - Campos propuestos:
     - nombre
     - email
     - foto de Google
     - fecha de alta
     - si usa el modo autónomo
     - país
     - última conexión
   - **Confírmame la lista.** Los datos fiscales del negocio (NIF, dirección) seguirían cifrados.
5. **Clave de los usuarios de Google en Vault,** que solo se puede leer desde una función del servidor y solo para el propio usuario.
6. **Migraciones en el repositorio** (`supabase/migrations`), para que todo el servidor quede escrito en el código.

## Fase 2 — Datos solo en Supabase (hecha)

1. **Al entrar:** se descargan los datos y se descifran en memoria (`src/db/db.ts` usa una IndexedDB en memoria). Nada se escribe en el dispositivo.
   - Hasta tenerlos, la app enseña «Trayendo tus datos…» y no acepta cambios (`src/ui/PuertaCuenta.tsx`).
2. **Cada cambio se sube al momento** (`src/lib/sincronizacion.ts`).
   - Mientras el servidor no lo confirma, queda pendiente y se reintenta solo, cada vez con más calma.
   - Si se cierra con algo pendiente, el navegador avisa.
3. **Sin internet:**
   - Con la app abierta: píldora «Sin conexión · Solo lectura» y los cambios se rechazan hasta que vuelve.
   - Al abrir sin conexión: pantalla «Sin conexión» con «Reintentar».
   - Recurrentes y ahorro automáticos esperan a que vuelva.
4. **Al salir de la cuenta o cerrar la app,** no queda nada de tus datos en el dispositivo (se vacía la memoria).
5. **Paso único para quien ya tiene datos en el dispositivo:**
   - Si estaba vinculado a la cuenta, se sube lo que no llegó a subirse.
   - Si nunca se vinculó y la cuenta está vacía, se sube todo. Si la cuenta ya tiene datos, se pregunta cuáles usar.
   - Se comprueba que todo está en el servidor y después se borran las bases antiguas (`neto`, `neto-sync`, `neto-cuenta`).
   - Si eran de otra cuenta, no se tocan.
6. **La clave de cifrado** vive solo en memoria.
   - En iPhone y Mac se guarda además en el llavero (plugin `src-tauri/plugins/tauri-plugin-llavero`):
     - en el iPhone, el Keychain la entrega solo tras Face ID o el código, y no sale del teléfono;
     - en el Mac, se pide Touch ID antes de leerla.
   - En la web se pide la contraseña al abrir. Con Google entra solo.
7. **Se ha quitado el modo sin cuenta:** siempre se entra con cuenta. También se ha quitado el recordatorio de copia de seguridad.
8. **La demo** (`?demo=negocio`) funciona en memoria, sin cuenta.
9. **El widget del iPhone** guarda solo sus 2 o 3 cifras en el teléfono, y se vacían al salir de la cuenta.

## Fase 3 — Comprobar (hecha)

Pruebas automáticas (`src/lib/sincronizacion.test.ts`, con un servidor simulado):

- Salir de la cuenta mientras bajan los datos: no se quedan en memoria.
- El servidor falla al guardar (un 500): el cambio sigue pendiente y se sube al reintentar; un fallo
  del servidor no deja la app en solo lectura, solo la falta de conexión.
- Salir desde la app: la memoria se vacía y no se sube nada más.
- La cuenta se borra desde otro dispositivo: este sale solo y no deja nada en memoria.

Contra el servidor real, con dos navegadores y la misma cuenta:

- Dispositivo nuevo: al entrar se traen todos los datos.
- Un gasto apuntado en uno aparece en el otro en unos 3 segundos, sin recargar (tiempo real).
- Sin conexión: el otro queda en solo lectura con el aviso; al volver se pone al día solo.
- Los dos acaban con el mismo saldo.

Aislamiento entre cuentas (con la sesión de una cuenta, contra los datos de otra): no ve sus
registros, ni su clave, ni su perfil; escribir le da 403; cambiar o borrar no afecta a ninguna fila;
sin sesión, 401.

Borrar la cuenta: en el servidor no queda nada (las tablas cuelgan de `auth.users` con borrado en
cascada). Lo que se encontró y se corrigió: el otro dispositivo seguía abierto con los datos y
dejaba apuntar cosas que ya no iban a ninguna parte. Ahora comprueba cada minuto, y cuando el
servidor rechaza un guardado, que la cuenta sigue existiendo (`cuentaSigue` en `nube.ts`); si no,
sale y lo explica.

Falta por probar en un aparato de verdad: Face ID en el iPhone y Touch ID en el Mac.
