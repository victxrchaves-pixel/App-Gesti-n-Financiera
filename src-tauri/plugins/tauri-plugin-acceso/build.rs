// La orden la atiende Swift directamente; aquí solo se declara para generar sus permisos.
const COMMANDS: &[&str] = &["autenticar", "apple"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
