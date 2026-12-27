//! Abre la pantalla de inicio de sesión del sistema (ASWebAuthenticationSession) dentro de la app
//! de iPhone y devuelve la dirección con la que vuelve. Apple no acepta mandar a Safari para entrar,
//! y Google no deja entrar desde una vista web incrustada.
//!
//! Solo hay código nativo para iOS: en el escritorio el plugin no hace nada y la web no lo llama.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_acceso);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("acceso")
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_acceso)?;
            Ok(())
        })
        .build()
}
