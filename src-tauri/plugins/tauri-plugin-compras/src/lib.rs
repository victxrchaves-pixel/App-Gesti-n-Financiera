//! La suscripción de Neto con las compras de Apple. Solo en el iPhone (Swift, StoreKit 2, en
//! `ios/Sources/ComprasPlugin.swift`); en el Mac, Windows y Linux las órdenes responden que no hay
//! compras y Neto pide suscribirse desde la app del iPhone.
//!
//! La app no decide quién paga: manda las compras firmadas por Apple a la función `revenuecat` de
//! Supabase, que las registra en RevenueCat y guarda el estado en `public.suscripciones`.
//!
//! Órdenes:
//! - `planes { ids } -> { planes: [{ id, precio, periodo, diasGratis, elegible }] }`
//! - `comprar { id, cuenta } -> { estado: "comprada" | "cancelada" | "pendiente", transaccion? }`
//! - `vigentes -> { transacciones }` (sin preguntar nada a la persona)
//! - `restaurar -> { transacciones }` (puede pedir la contraseña del Apple ID)
//! - `gestionar` (la hoja de suscripciones de Apple)
//! - `abrir { url }` (las condiciones o la privacidad, en Safari; solo https)

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_compras);

#[cfg(not(target_os = "ios"))]
mod escritorio {
    const SIN_COMPRAS: &str = "Las suscripciones se gestionan desde la app de Neto del iPhone";

    #[tauri::command]
    pub fn planes() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
    #[tauri::command]
    pub fn comprar() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
    #[tauri::command]
    pub fn vigentes() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
    #[tauri::command]
    pub fn restaurar() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
    #[tauri::command]
    pub fn gestionar() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
    #[tauri::command]
    pub fn abrir() -> Result<(), String> {
        Err(SIN_COMPRAS.into())
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::new("compras");
    #[cfg(not(target_os = "ios"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        escritorio::planes,
        escritorio::comprar,
        escritorio::vigentes,
        escritorio::restaurar,
        escritorio::gestionar,
        escritorio::abrir
    ]);
    builder
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_compras)?;
            Ok(())
        })
        .build()
}
