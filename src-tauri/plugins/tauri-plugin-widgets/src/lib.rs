//! Los widgets de Neto en el iPhone.
//!
//! - `guardar`: la app deja la foto de sus cifras en el grupo de apps que comparte con el widget
//!   (lo escribe Swift, ver `ios/Sources/WidgetsPlugin.swift`) y le pide que se redibuje.
//! - `accion`: el enlace «neto://…» con el que un botón del widget abrió Neto, si aún no se ha
//!   atendido. Al llegar uno se avisa además a la web con el evento `neto-widget`.
//!
//! En el escritorio no hay widgets: `guardar` no hace nada.

use std::sync::Mutex;

use tauri::{
    plugin::{Builder, TauriPlugin},
    AppHandle, Manager, Runtime, State,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_widgets);

/// El último enlace del widget que aún no ha leído la web.
#[derive(Default)]
struct Pendiente(Mutex<Option<String>>);

#[cfg(target_os = "ios")]
struct Movil<R: Runtime>(tauri::plugin::PluginHandle<R>);

#[tauri::command]
fn guardar<R: Runtime>(app: AppHandle<R>, datos: String) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        let movil = app.state::<Movil<R>>();
        movil
            .0
            .run_mobile_plugin::<serde_json::Value>(
                "guardar",
                serde_json::json!({ "datos": datos }),
            )
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "ios"))]
    let _ = (app, datos);
    Ok(())
}

#[tauri::command]
fn accion(pendiente: State<'_, Pendiente>) -> Option<String> {
    pendiente.0.lock().ok().and_then(|mut p| p.take())
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("widgets")
        .invoke_handler(tauri::generate_handler![guardar, accion])
        .setup(|app, api| {
            app.manage(Pendiente::default());
            #[cfg(target_os = "ios")]
            app.manage(Movil(api.register_ios_plugin(init_plugin_widgets)?));
            #[cfg(not(target_os = "ios"))]
            let _ = api;
            Ok(())
        })
        .on_event(|app, evento| {
            #[cfg(any(target_os = "ios", target_os = "macos"))]
            if let tauri::RunEvent::Opened { urls } = evento {
                for url in urls.iter().filter(|u| u.scheme() == "neto") {
                    if let Some(p) = app.try_state::<Pendiente>() {
                        if let Ok(mut p) = p.0.lock() {
                            *p = Some(url.to_string());
                        }
                    }
                    use tauri::Emitter;
                    let _ = app.emit("neto-widget", ());
                }
            }
            #[cfg(not(any(target_os = "ios", target_os = "macos")))]
            let _ = (app, evento);
        })
        .build()
}
