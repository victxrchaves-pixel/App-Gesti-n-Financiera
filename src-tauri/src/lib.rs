#[cfg(not(target_os = "ios"))]
use tauri_plugin_dialog::DialogExt;

/// Abre el diálogo "Guardar como" del sistema y escribe el archivo elegido.
/// Devuelve `false` si la persona cancela. Lo usan la copia de seguridad y,
/// más adelante, la exportación a CSV para el gestor.
#[cfg(not(target_os = "ios"))]
#[tauri::command]
async fn guardar_archivo(
    app: tauri::AppHandle,
    nombre: String,
    contenido: String,
    descripcion: String,
    extension: String,
) -> Result<bool, String> {
    let ruta = app
        .dialog()
        .file()
        .set_file_name(&nombre)
        .add_filter(&descripcion, &[extension.as_str()])
        .blocking_save_file();
    let Some(ruta) = ruta else {
        return Ok(false);
    };
    let ruta = ruta.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&ruta, contenido).map_err(|e| format!("No se pudo escribir el archivo: {e}"))?;
    Ok(true)
}

/// En el iPhone no hay "Guardar como": el archivo va a Documentos, que se ve en
/// Archivos › En mi iPhone › Neto (lo activa Info.ios.plist).
#[cfg(target_os = "ios")]
#[tauri::command]
async fn guardar_archivo(
    app: tauri::AppHandle,
    nombre: String,
    contenido: String,
    descripcion: String,
    extension: String,
) -> Result<bool, String> {
    use tauri::Manager;
    let _ = (descripcion, extension);
    let carpeta = app.path().document_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&carpeta).map_err(|e| e.to_string())?;
    // Solo el nombre, sin carpetas: el archivo se queda en Documentos.
    let nombre = std::path::Path::new(&nombre)
        .file_name()
        .ok_or("Nombre de archivo no válido")?
        .to_owned();
    std::fs::write(carpeta.join(nombre), contenido).map_err(|e| format!("No se pudo escribir el archivo: {e}"))?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_acceso::init())
        .plugin(tauri_plugin_widgets::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_haptics::init())
        .plugin(tauri_plugin_biometric::init())
        .invoke_handler(tauri::generate_handler![guardar_archivo])
        .run(tauri::generate_context!())
        .expect("no se pudo arrancar Neto");
}
