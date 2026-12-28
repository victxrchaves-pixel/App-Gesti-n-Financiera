//! La clave de datos de Neto en el llavero del sistema, para no pedir la contraseña cada vez que se
//! abre la app. Hay una sola entrada (la de la última cuenta que entró); su valor lo compone la web
//! (cuenta y clave) y aquí no se interpreta.
//!
//! - iPhone (Swift, `ios/Sources/LlaveroPlugin.swift`): Keychain con control de acceso «presencia
//!   del usuario». El sistema solo la entrega tras Face ID (o el código del iPhone), y no sale del
//!   dispositivo ni va a las copias de iCloud.
//! - Mac (aquí): llavero de la sesión. La web pide Touch ID antes de leerla, si el Mac lo tiene.
//! - Windows y Linux: no se guarda nada; Neto pide la contraseña al abrir.
//!
//! Órdenes: `guardar { valor }`, `leer { motivo } -> { valor: string | null }`, `borrar`.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_llavero);

#[cfg(not(target_os = "ios"))]
mod escritorio {
    use serde_json::{json, Value};

    #[cfg(target_os = "macos")]
    const SERVICIO: &str = "es.neto.app.clave";
    #[cfg(target_os = "macos")]
    const CUENTA: &str = "datos";
    /// errSecItemNotFound
    #[cfg(target_os = "macos")]
    const NO_ENCONTRADO: i32 = -25300;

    #[tauri::command]
    pub fn guardar(valor: String) -> Result<(), String> {
        #[cfg(target_os = "macos")]
        return security_framework::passwords::set_generic_password(
            SERVICIO,
            CUENTA,
            valor.as_bytes(),
        )
        .map_err(|e| format!("No se pudo guardar en el llavero: {e}"));
        #[cfg(not(target_os = "macos"))]
        {
            let _ = valor;
            Err("Este sistema no tiene llavero para Neto".into())
        }
    }

    #[tauri::command]
    pub fn leer(motivo: String) -> Result<Value, String> {
        let _ = motivo;
        #[cfg(target_os = "macos")]
        return match security_framework::passwords::get_generic_password(SERVICIO, CUENTA) {
            Ok(bytes) => Ok(json!({ "valor": String::from_utf8(bytes).ok() })),
            Err(e) if e.code() == NO_ENCONTRADO => Ok(json!({ "valor": null })),
            Err(e) => Err(format!("No se pudo leer el llavero: {e}")),
        };
        #[cfg(not(target_os = "macos"))]
        Ok(json!({ "valor": null }))
    }

    #[tauri::command]
    pub fn borrar() -> Result<(), String> {
        #[cfg(target_os = "macos")]
        let _ = security_framework::passwords::delete_generic_password(SERVICIO, CUENTA);
        Ok(())
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::new("llavero");
    #[cfg(not(target_os = "ios"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        escritorio::guardar,
        escritorio::leer,
        escritorio::borrar
    ]);
    builder
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_llavero)?;
            Ok(())
        })
        .build()
}
