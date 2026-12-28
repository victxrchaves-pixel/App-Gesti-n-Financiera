// En el iPhone las órdenes las atiende Swift (ios/); en el Mac, Rust (src/lib.rs).
const COMMANDS: &[&str] = &["guardar", "leer", "borrar"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
