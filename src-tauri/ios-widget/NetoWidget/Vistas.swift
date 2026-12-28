import SwiftUI
import WidgetKit

/// Una cifra como en la app: la parte entera grande y los céntimos más pequeños y en gris.
/// Se oculta con el iPhone bloqueado (`privacySensitive`).
struct Cifra: View {
  let cents: Int
  var tamano: CGFloat = 28
  var body: some View {
    let (entero, resto) = partes(cents)
    (Text(entero).font(.system(size: tamano, weight: .semibold))
      + Text(resto).font(.system(size: tamano * 0.55, weight: .semibold)).foregroundColor(.secondary))
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .privacySensitive()
  }
}

/// Barra de lo gastado sobre el total, en el color del texto (negro o blanco).
struct Barra: View {
  let fraccion: Double
  var body: some View {
    GeometryReader { g in
      ZStack(alignment: .leading) {
        Capsule().fill(Color.primary.opacity(0.12))
        Capsule().fill(Color.primary).frame(width: max(6, g.size.width * min(1, max(0, fraccion))))
      }
    }
    .frame(height: 6)
    .privacySensitive()
  }
}

/// Lo que se ve cuando aún no hay datos (sin cuentas, sin sesión o de un mes que ya pasó).
struct AbreNeto: View {
  let texto: String
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("Neto").font(.headline)
      Text(texto).font(.subheadline).foregroundColor(.secondary)
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

extension View {
  /// Fondo neutro del widget: blanco en claro y negro en oscuro, como la app.
  func fondoNeto() -> some View {
    containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
  }
}
