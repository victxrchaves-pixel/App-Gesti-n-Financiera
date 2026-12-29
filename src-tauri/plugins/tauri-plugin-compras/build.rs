// En el iPhone las órdenes las atiende Swift (ios/); en el resto, Rust dice que no hay compras.
const COMMANDS: &[&str] = &["planes", "comprar", "vigentes", "restaurar", "gestionar", "abrir"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
