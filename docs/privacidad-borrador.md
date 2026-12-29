# Política de privacidad de Neto — borrador

> **Borrador sin publicar.** Faltan los dos datos marcados con ⟦ ⟧: el nombre del responsable y un email
> de contacto. Cuando estén, se publica en la web de Neto y su dirección va en la app
> (`src/config/neto.config.ts`) y en la ficha de la App Store. Escrito a partir de lo que hace la app
> de verdad (diciembre de 2026). No es asesoramiento legal: si puedes, que lo revise alguien de confianza.

---

**Última actualización:** ⟦fecha de publicación⟧

## Quién es el responsable

Neto es una app de ⟦nombre y apellidos o empresa⟧ (en adelante, «nosotros»). Para cualquier cosa sobre tus
datos, escríbenos a ⟦email de contacto⟧.

## Lo esencial

- Tus movimientos, cuentas, presupuestos, facturas y demás datos de Neto se **cifran en tu dispositivo**
  antes de subir a tu cuenta.
- No hay publicidad, ni rastreo, ni analítica, y no vendemos ni cedemos tus datos a nadie.
- Puedes descargar una copia de tus datos y borrar tu cuenta desde la app, cuando quieras.

## Qué datos tratamos

**Tu cuenta**

- Email y, si entras con Google, el nombre y la foto de tu cuenta de Google.
- Cómo entras (email o Google), tu país, si usas Neto como autónomo, la fecha de alta y la de la última
  conexión.
- Si entras con email, el servidor no guarda tu contraseña: solo un valor derivado de ella con el que se
  comprueba que eres tú y con el que no se pueden abrir tus datos.

**Tus datos de Neto (movimientos, cuentas, presupuestos, metas, contactos, facturas…)**

- Se cifran en tu dispositivo y se guardan cifrados en tu cuenta, para que los veas en todos tus
  dispositivos.
- **Si entras con email**, la clave que los abre sale de tu contraseña y solo la tienes tú: nosotros no
  podemos leerlos. Si pierdes la contraseña y el código de recuperación, no se pueden recuperar.
- **Si entras con Google**, no hay contraseña: la clave que abre tus datos se guarda aparte, en un
  almacén protegido del servidor, y solo se entrega a tu propia sesión. Es menos privado que entrar con
  email, porque esa clave está en nuestro servidor.

**Tu suscripción**

- Si tienes suscripción, su estado: el plan, hasta cuándo dura, si está en prueba gratis, si se va a
  renovar y si ha fallado un pago.
- Para saberlo, la app manda a nuestro servidor la compra firmada por Apple, y el servidor se la pasa a
  RevenueCat junto con el identificador interno de tu cuenta (nunca tu email).
- El pago lo hace Apple: nosotros no vemos tu tarjeta ni tus datos de pago.

**Datos técnicos**

- Nuestro proveedor de servidor guarda durante un tiempo limitado registros técnicos de las conexiones
  (por ejemplo, la dirección IP y la hora) para que el servicio funcione y sea seguro.

**Lo que se queda en tu dispositivo** (no nos llega)

- Face ID o Touch ID: lo gestiona iOS; Neto solo recibe si has sido tú o no.
- La clave guardada en el llavero de iOS, las notificaciones que programa la app y el resumen que ven los
  widgets.

## Para qué y con qué base

| Para qué                                                                               | Base legal (RGPD)                         |
| -------------------------------------------------------------------------------------- | ----------------------------------------- |
| Darte tu cuenta y guardar y sincronizar tus datos                                      | Ejecutar el contrato contigo (art. 6.1.b) |
| Saber si tienes suscripción y abrir o cerrar el acceso                                 | Ejecutar el contrato contigo (art. 6.1.b) |
| Mandarte los correos de la cuenta (p. ej., verificar el email o cambiar la contraseña) | Ejecutar el contrato contigo (art. 6.1.b) |
| Mantener el servicio seguro y evitar abusos                                            | Nuestro interés legítimo (art. 6.1.f)     |

No tomamos decisiones automatizadas sobre ti ni hacemos perfiles.

## Con quién trabajamos

Solo con proveedores que necesitamos para que Neto funcione, que tratan los datos por encargo nuestro:

- **Supabase** (servidor y cuentas). Los datos están en la Unión Europea (París).
- **RevenueCat** (estado de las suscripciones). Está en Estados Unidos; recibe el identificador interno
  de tu cuenta y las compras de Apple, no tu email. La transferencia se ampara en las cláusulas
  contractuales tipo de la Comisión Europea.
- **Resend** (envío de los correos de la cuenta).
- **Google**, solo si eliges entrar con Google.

**Apple** cobra la suscripción como responsable independiente, con su propia política de privacidad.

## Cuánto tiempo

- Mientras tengas la cuenta.
- Si borras la cuenta desde Ajustes, se borran al momento tu perfil, tus datos cifrados, tus claves y el
  estado de tu suscripción en nuestro servidor. Los registros técnicos desaparecen solos en unos días.
  Apple y RevenueCat guardan los datos de las compras según sus propias obligaciones.
- Una suscripción no se cancela al borrar la cuenta: se cancela en los ajustes del iPhone.

## Tus derechos

Puedes pedir acceder a tus datos, corregirlos, borrarlos, llevártelos (en la app hay una copia
descargable), limitar su uso u oponerte a él. Escríbenos a ⟦email de contacto⟧. Si crees que no lo hemos
hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos ([aepd.es](https://www.aepd.es)).

## Menores

Neto no está pensada para menores de 14 años.

## Cambios

Si cambiamos esta política, lo diremos aquí con la nueva fecha y, si el cambio es importante, también
en la app.
