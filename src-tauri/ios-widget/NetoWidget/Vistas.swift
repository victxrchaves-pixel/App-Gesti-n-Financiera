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

/// Lo que salió cada día del mes, en barras finas: los días pasados en gris, hoy entero y los que
/// faltan como puntos. Sin ejes ni números: solo la forma del mes.
struct BarrasMes: View {
  let dias: [Int]
  let hoy: Int

  var body: some View {
    GeometryReader { g in
      let n = max(dias.count, 1)
      // Cada hueco mide el 60 % de una barra.
      let ancho = g.size.width / (CGFloat(n) + CGFloat(n - 1) * 0.6)
      let maximo = CGFloat(max(dias.prefix(hoy).max() ?? 0, 1))
      HStack(alignment: .bottom, spacing: ancho * 0.6) {
        ForEach(0..<dias.count, id: \.self) { i in
          let dia = i + 1
          let valor = CGFloat(max(dias[i], 0))
          Capsule()
            .fill(Color.primary.opacity(dia == hoy ? 1 : dia < hoy ? 0.32 : 0.12))
            .frame(
              width: ancho,
              height: dia > hoy || valor == 0 ? ancho : max(ancho, g.size.height * valor / maximo))
        }
      }
      .frame(width: g.size.width, height: g.size.height, alignment: .bottomLeading)
    }
    .privacySensitive()
    .accessibilityHidden(true)
  }
}

/// «Te queda en diciembre» y la cifra, arriba de los widgets del mes.
struct ResumenMes: View {
  let datos: Instantanea
  var tamano: CGFloat = 26

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(datos.queda < 0 ? "Te has pasado en \(datos.mes)" : "Te queda en \(datos.mes)")
        .font(.caption)
        .foregroundColor(.secondary)
        .lineLimit(1)
      Cifra(cents: abs(datos.queda), tamano: tamano)
        .foregroundColor(datos.queda < 0 ? .red : .primary)
    }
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
