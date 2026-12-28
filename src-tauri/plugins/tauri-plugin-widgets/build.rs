// «guardar» lo hace Swift (escribe en el grupo de apps); «accion» lo atiende Rust.
const COMMANDS: &[&str] = &["guardar", "accion"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
