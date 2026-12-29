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
    std::fs::write(carpeta.join(nombre), contenido)
        .map_err(|e| format!("No se pudo escribir el archivo: {e}"))?;
    Ok(true)
}

/// Entrar con Google en el ordenador. Google no deja entrar desde una vista web incrustada, así que
/// se abre en el navegador y Supabase vuelve a una dirección local que escucha la app
/// (`http://127.0.0.1:PUERTO/auth?code=…`), como hacen las apps de escritorio. El código lo canjea la
/// web con el verificador que guardó al pedir la dirección de Google.
#[cfg(desktop)]
mod vuelta {
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use tauri::Manager;

    /// Los puertos que están en la lista de direcciones permitidas de Supabase.
    const PUERTOS: [u16; 3] = [53682, 53683, 53684];
    /// Lo que se espera a que la persona termine en el navegador.
    const ESPERA: Duration = Duration::from_secs(180);

    #[derive(Default)]
    pub struct Vuelta {
        escucha: Mutex<Option<TcpListener>>,
        /// Cambia con cada intento: el anterior deja de esperar.
        intento: AtomicU64,
    }

    /// Abre la escucha y devuelve su puerto, para pedir a Supabase que vuelva ahí.
    #[tauri::command]
    pub fn preparar_vuelta(vuelta: tauri::State<'_, Vuelta>) -> Result<u16, String> {
        vuelta.intento.fetch_add(1, Ordering::SeqCst);
        let mut escucha = vuelta
            .escucha
            .lock()
            .map_err(|_| "No se pudo preparar la entrada")?;
        *escucha = None;
        for puerto in PUERTOS {
            if let Ok(l) = TcpListener::bind(("127.0.0.1", puerto)) {
                l.set_nonblocking(true).map_err(|e| e.to_string())?;
                *escucha = Some(l);
                return Ok(puerto);
            }
        }
        Err("Otro programa está usando lo que Neto necesita para entrar con Google. Ciérralo e inténtalo de nuevo.".into())
    }

    /// Abre `url` (la de Google) en el navegador y espera la vuelta. Devuelve la ruta con la que volvió
    /// («/auth?code=…») o nada si pasó el tiempo o se empezó otro intento.
    #[tauri::command]
    pub async fn esperar_vuelta(
        app: tauri::AppHandle,
        url: String,
    ) -> Result<Option<String>, String> {
        if !url.starts_with("https://") || url.chars().any(|c| c.is_whitespace() || c.is_control())
        {
            return Err("La dirección para entrar no es válida".into());
        }
        let (escucha, intento) = {
            let vuelta = app.state::<Vuelta>();
            let escucha = vuelta
                .escucha
                .lock()
                .map_err(|_| "No se pudo preparar la entrada")?
                .take();
            (
                escucha.ok_or("No se pudo preparar la entrada")?,
                vuelta.intento.load(Ordering::SeqCst),
            )
        };
        abrir_navegador(&url)?;
        tauri::async_runtime::spawn_blocking(move || {
            let fin = Instant::now() + ESPERA;
            while Instant::now() < fin {
                if app.state::<Vuelta>().intento.load(Ordering::SeqCst) != intento {
                    return Ok(None);
                }
                match escucha.accept() {
                    Ok((mut conexion, _)) => {
                        if let Some(ruta) = atender(&mut conexion) {
                            if let Some(ventana) = app.get_webview_window("main") {
                                let _ = ventana.unminimize();
                                let _ = ventana.set_focus();
                            }
                            return Ok(Some(ruta));
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(150))
                    }
                    Err(e) => return Err(e.to_string()),
                }
            }
            Ok(None)
        })
        .await
        .map_err(|e| e.to_string())?
    }

    /// Lee la petición del navegador. Si es la vuelta («GET /auth…»), contesta con una página que
    /// manda volver a Neto y devuelve la ruta; si es otra cosa (el icono de la pestaña), un 404.
    pub(super) fn atender(conexion: &mut TcpStream) -> Option<String> {
        let _ = conexion.set_nonblocking(false);
        let _ = conexion.set_read_timeout(Some(Duration::from_secs(5)));
        let mut leido = Vec::new();
        let mut trozo = [0u8; 2048];
        while !leido.windows(2).any(|w| w == b"\r\n") && leido.len() < 16 * 1024 {
            match conexion.read(&mut trozo) {
                Ok(0) | Err(_) => break,
                Ok(n) => leido.extend_from_slice(&trozo[..n]),
            }
        }
        let texto = String::from_utf8_lossy(&leido);
        let ruta = texto
            .lines()
            .next()
            .and_then(|l| l.strip_prefix("GET "))
            .and_then(|l| l.split(' ').next())
            .filter(|r| *r == "/auth" || r.starts_with("/auth?"))
            .map(str::to_owned);
        let (estado, cuerpo) = match &ruta {
            Some(r) if r.contains("error") => (
                "200 OK",
                pagina(
                    "No se ha podido entrar",
                    "Vuelve a Neto para intentarlo de nuevo.",
                ),
            ),
            Some(_) => (
                "200 OK",
                pagina("Ya puedes volver a Neto", "Puedes cerrar esta pestaña."),
            ),
            None => ("404 Not Found", String::new()),
        };
        let _ = write!(
            conexion,
            "HTTP/1.1 {estado}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{cuerpo}",
            cuerpo.len()
        );
        let _ = conexion.flush();
        ruta
    }

    fn pagina(titulo: &str, texto: &str) -> String {
        format!(
            "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">\
             <title>Neto</title><body style=\"margin:0;padding:72px 32px;background:#FAFAFA;color:#111;\
             font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif\">\
             <h1 style=\"font-size:26px;margin:0 0 8px\">{titulo}</h1>\
             <p style=\"font-size:16px;color:#555;margin:0\">{texto}</p></body></html>"
        )
    }

    fn abrir_navegador(url: &str) -> Result<(), String> {
        #[cfg(target_os = "macos")]
        let r = std::process::Command::new("open").arg(url).status();
        #[cfg(target_os = "windows")]
        let r = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .status();
        #[cfg(all(unix, not(target_os = "macos")))]
        let r = std::process::Command::new("xdg-open").arg(url).status();
        match r {
            Ok(s) if s.success() => Ok(()),
            _ => Err("No se pudo abrir el navegador.".into()),
        }
    }
}

#[cfg(all(test, desktop))]
mod pruebas_vuelta {
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};

    fn pedir(peticion: &str) -> (Option<String>, String) {
        let escucha = TcpListener::bind("127.0.0.1:0").unwrap();
        let direccion = escucha.local_addr().unwrap();
        let peticion = peticion.to_owned();
        let navegador = std::thread::spawn(move || {
            let mut c = TcpStream::connect(direccion).unwrap();
            c.write_all(peticion.as_bytes()).unwrap();
            let mut respuesta = String::new();
            c.read_to_string(&mut respuesta).unwrap();
            respuesta
        });
        let (mut conexion, _) = escucha.accept().unwrap();
        let ruta = super::vuelta::atender(&mut conexion);
        drop(conexion);
        (ruta, navegador.join().unwrap())
    }

    #[test]
    fn devuelve_la_ruta_de_la_vuelta_de_google() {
        let (ruta, respuesta) = pedir("GET /auth?code=abc-123 HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n");
        assert_eq!(ruta.as_deref(), Some("/auth?code=abc-123"));
        assert!(respuesta.starts_with("HTTP/1.1 200 OK"));
        assert!(respuesta.contains("Ya puedes volver a Neto"));
    }

    #[test]
    fn avisa_si_google_vuelve_con_un_error() {
        let (ruta, respuesta) = pedir("GET /auth?error=access_denied HTTP/1.1\r\n\r\n");
        assert_eq!(ruta.as_deref(), Some("/auth?error=access_denied"));
        assert!(respuesta.contains("No se ha podido entrar"));
    }

    #[test]
    fn ignora_otras_peticiones_del_navegador() {
        let (ruta, respuesta) = pedir("GET /favicon.ico HTTP/1.1\r\n\r\n");
        assert_eq!(ruta, None);
        assert!(respuesta.starts_with("HTTP/1.1 404"));
        assert_eq!(pedir("POST /auth?code=x HTTP/1.1\r\n\r\n").0, None);
        assert_eq!(pedir("GET /authx HTTP/1.1\r\n\r\n").0, None);
    }
}

/// En el iPhone se entra con la hoja del sistema (plugin acceso): aquí no hay nada que esperar.
#[cfg(mobile)]
mod vuelta {
    #[derive(Default)]
    pub struct Vuelta;

    #[tauri::command]
    pub fn preparar_vuelta() -> Result<u16, String> {
        Err("Solo en el ordenador".into())
    }

    #[tauri::command]
    pub async fn esperar_vuelta(url: String) -> Result<Option<String>, String> {
        let _ = url;
        Err("Solo en el ordenador".into())
    }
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
        .plugin(tauri_plugin_llavero::init())
        .plugin(tauri_plugin_compras::init())
        .manage(vuelta::Vuelta::default())
        .invoke_handler(tauri::generate_handler![
            guardar_archivo,
            vuelta::preparar_vuelta,
            vuelta::esperar_vuelta
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo arrancar Neto");
}
