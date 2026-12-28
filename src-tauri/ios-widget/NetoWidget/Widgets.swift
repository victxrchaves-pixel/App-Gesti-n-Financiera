import AppIntents
import SwiftUI
import WidgetKit

@main
struct NetoWidgets: WidgetBundle {
  var body: some Widget {
    AccionesWidget()
    MesWidget()
    ProximosWidget()
  }
}

// MARK: - Datos para «Lo que te queda» y «Próximos pagos»

struct Entrada: TimelineEntry {
  let date: Date
  let datos: Instantanea?
}

struct Proveedor: TimelineProvider {
  func placeholder(in context: Context) -> Entrada { Entrada(date: Date(), datos: .ejemplo) }

  func getSnapshot(in context: Context, completion: @escaping (Entrada) -> Void) {
    completion(Entrada(date: Date(), datos: context.isPreview ? (Instantanea.leer() ?? .ejemplo) : Instantanea.leer()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entrada>) -> Void) {
    let ahora = Date()
    let datos = Instantanea.leer()
    // A medianoche cambian «Hoy», «Mañana» y los días que quedan: se redibuja entonces.
    // Las cifras nuevas llegan cuando la app las deja (WidgetCenter.reloadAllTimelines).
    let manana = Calendar.current.startOfDay(for: ahora.addingTimeInterval(86_400))
    completion(
      Timeline(
        entries: [Entrada(date: ahora, datos: datos), Entrada(date: manana, datos: datos)],
        policy: .after(manana)))
  }
}

// MARK: - Acciones rápidas: Gasto, Ingreso y Mover

enum AccionRapida: String, AppEnum {
  case gasto, ingreso, transferencia

  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Acción"
  static let caseDisplayRepresentations: [AccionRapida: DisplayRepresentation] = [
    .gasto: "Gasto", .ingreso: "Ingreso", .transferencia: "Mover dinero",
  ]

  var texto: String {
    switch self {
    case .gasto: return "Gasto"
    case .ingreso: return "Ingreso"
    case .transferencia: return "Mover"
    }
  }
  var icono: String {
    switch self {
    case .gasto: return "arrow.up.right"
    case .ingreso: return "arrow.down.left"
    case .transferencia: return "arrow.left.arrow.right"
    }
  }
  var enlace: URL { URL(string: "neto://nuevo/\(rawValue)")! }
}

struct ElegirAccion: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Acción rápida"
  static let description = IntentDescription("Lo que abre el widget pequeño al tocarlo.")

  @Parameter(title: "Acción", default: .gasto)
  var accion: AccionRapida
}

struct EntradaAccion: TimelineEntry {
  let date: Date
  let accion: AccionRapida
}

struct ProveedorAcciones: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> EntradaAccion { EntradaAccion(date: Date(), accion: .gasto) }
  func snapshot(for configuration: ElegirAccion, in context: Context) async -> EntradaAccion {
    EntradaAccion(date: Date(), accion: configuration.accion)
  }
  func timeline(for configuration: ElegirAccion, in context: Context) async -> Timeline<EntradaAccion> {
    Timeline(entries: [EntradaAccion(date: Date(), accion: configuration.accion)], policy: .never)
  }
}

struct AccionesWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "es.neto.acciones", intent: ElegirAccion.self, provider: ProveedorAcciones()) {
      VistaAcciones(entrada: $0)
    }
    .configurationDisplayName("Acciones rápidas")
    .description("Apunta un gasto, un ingreso o mueve dinero sin buscar la app.")
    .supportedFamilies([.systemMedium, .systemSmall, .accessoryCircular])
  }
}

struct VistaAcciones: View {
  @Environment(\.widgetFamily) private var familia
  let entrada: EntradaAccion

  var body: some View {
    switch familia {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "plus").font(.title2.weight(.semibold))
      }
      .accessibilityLabel("Nuevo \(entrada.accion.texto.lowercased())")
      .widgetURL(entrada.accion.enlace)
      .containerBackground(for: .widget) { Color.clear }
    case .systemSmall:
      // El pequeño es un solo botón (iOS no deja poner varios); se elige cuál al editar el widget.
      VStack(alignment: .leading, spacing: 0) {
        Image(systemName: "plus")
          .font(.title3.weight(.semibold))
          .foregroundColor(Color(uiColor: .systemBackground))
          .frame(width: 44, height: 44)
          .background(Circle().fill(Color.primary))
        Spacer(minLength: 0)
        Text("Nuevo").font(.subheadline).foregroundColor(.secondary)
        Text(entrada.accion == .transferencia ? "Mover dinero" : entrada.accion.texto)
          .font(.title3.weight(.semibold))
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .widgetURL(entrada.accion.enlace)
      .fondoNeto()
    default:
      VStack(alignment: .leading, spacing: 10) {
        Text("Apuntar").font(.subheadline.weight(.semibold)).foregroundColor(.secondary)
        HStack(spacing: 8) {
          ForEach([AccionRapida.gasto, .ingreso, .transferencia], id: \.self) { a in
            Link(destination: a.enlace) {
              VStack(spacing: 8) {
                Image(systemName: a.icono).font(.title3.weight(.semibold))
                Text(a.texto).font(.subheadline.weight(.semibold))
              }
              .frame(maxWidth: .infinity, maxHeight: .infinity)
              .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color(uiColor: .tertiarySystemFill)))
            }
            .accessibilityLabel(a == .transferencia ? "Mover dinero" : "Nuevo \(a.texto.lowercased())")
          }
        }
      }
      .foregroundColor(.primary)
      .fondoNeto()
    }
  }
}

// MARK: - Lo que te queda este mes

struct MesWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "es.neto.mes", provider: Proveedor()) { VistaMes(entrada: $0) }
      .configurationDisplayName("Lo que te queda")
      .description("Lo que te queda este mes, de tu presupuesto o de lo que ha entrado.")
      .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryInline])
  }
}

struct VistaMes: View {
  @Environment(\.widgetFamily) private var familia
  let entrada: Entrada

  /// Las cifras solo valen en su mes: el día 1 se espera a que la app deje las nuevas.
  private var datos: Instantanea? {
    guard let d = entrada.datos, d.conDatos, d.hoy.prefix(7) == diaISO(entrada.date).prefix(7) else { return nil }
    return d
  }

  var body: some View {
    Group {
      if let d = datos {
        contenido(d)
      } else if familia == .systemSmall {
        AbreNeto(texto: "Abre Neto para ver lo que te queda en \(nombreMes(entrada.date)).")
      } else {
        Text("Abre Neto")
      }
    }
    .widgetURL(URL(string: datos?.conPresupuesto == true ? "neto://ir/presupuestos" : "neto://ir/inicio")!)
    .fondoNeto()
  }

  private func titulo(_ d: Instantanea) -> String { d.queda < 0 ? "Te has pasado" : "Te queda" }

  @ViewBuilder
  private func contenido(_ d: Instantanea) -> some View {
    let fraccion = d.base > 0 ? Double(d.gastado) / Double(d.base) : (d.gastado > 0 ? 1 : 0)
    switch familia {
    case .accessoryInline:
      Text("\(titulo(d)) \(euros(abs(d.queda), centimos: false))").privacySensitive()
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 3) {
        Text("\(titulo(d)) · \(d.mes)").font(.caption).foregroundColor(.secondary)
        Cifra(cents: abs(d.queda), tamano: 20)
        ProgressView(value: min(1, max(0, fraccion))).tint(.primary).privacySensitive()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    default:
      VStack(alignment: .leading, spacing: 0) {
        Text("\(titulo(d)) en \(d.mes)").font(.subheadline).foregroundColor(.secondary)
        Cifra(cents: abs(d.queda), tamano: 30)
          .foregroundColor(d.queda < 0 ? .red : .primary)
          .padding(.top, 2)
        Spacer(minLength: 8)
        Barra(fraccion: fraccion)
        Group {
          if d.base > 0 {
            Text("De \(euros(d.base, centimos: false)) \(d.conPresupuesto ? "de presupuesto" : "que entraron")")
              .privacySensitive()
          } else {
            Text("Aún no ha entrado nada")
          }
        }
        .font(.caption).foregroundColor(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        .padding(.top, 8)
        let dias = diasQuedan(entrada.date)
        Text(dias == 1 ? "Último día del mes" : "Quedan \(dias) días")
          .font(.caption).foregroundColor(.secondary)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
  }
}

// MARK: - Próximos pagos

struct ProximosWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "es.neto.proximos", provider: Proveedor()) { VistaProximos(entrada: $0) }
      .configurationDisplayName("Próximos pagos")
      .description("Tus próximos recibos y suscripciones, con su fecha.")
      .supportedFamilies([.systemMedium, .systemSmall])
  }
}

struct VistaProximos: View {
  @Environment(\.widgetFamily) private var familia
  let entrada: Entrada

  /// Los que siguen por delante y los que ya estaban pendientes al calcularse. Los que vencieron
  /// después no se enseñan: puede que ya se hayan apuntado y la app aún no lo haya contado.
  private func pagos(_ d: Instantanea) -> [Pago] {
    let hoy = diaISO(entrada.date)
    return d.proximos.filter { $0.fecha >= hoy || $0.fecha < d.hoy }
  }

  var body: some View {
    Group {
      if let d = entrada.datos, d.conDatos {
        let lista = Array(pagos(d).prefix(familia == .systemSmall ? 2 : 3))
        VStack(alignment: .leading, spacing: familia == .systemSmall ? 8 : 6) {
          Text("Próximos pagos").font(.subheadline.weight(.semibold)).foregroundColor(.secondary)
          if lista.isEmpty {
            Text("Nada en los próximos 30 días.").font(.subheadline).foregroundColor(.secondary)
          }
          ForEach(lista, id: \.self) { p in fila(p, hoy: diaISO(entrada.date)) }
          Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        AbreNeto(texto: "Abre Neto para ver tus próximos pagos.")
      }
    }
    .widgetURL(URL(string: "neto://ir/recurrentes")!)
    .fondoNeto()
  }

  @ViewBuilder
  private func fila(_ p: Pago, hoy: String) -> some View {
    let fecha = cuando(p.fecha, hoy: hoy)
    if familia == .systemSmall {
      VStack(alignment: .leading, spacing: 1) {
        Text(p.nombre).font(.subheadline.weight(.semibold)).lineLimit(1)
        HStack(spacing: 4) {
          Text(fecha).foregroundColor(fecha == "Pendiente" ? .red : .secondary)
          Text("·").foregroundColor(.secondary)
          Text(euros(p.importe)).monospacedDigit().foregroundColor(.secondary).privacySensitive()
        }
        .font(.caption).lineLimit(1).minimumScaleFactor(0.8)
      }
    } else {
      HStack(spacing: 10) {
        VStack(alignment: .leading, spacing: 1) {
          Text(p.nombre).font(.subheadline.weight(.semibold)).lineLimit(1)
          Text(fecha).font(.caption).foregroundColor(fecha == "Pendiente" ? .red : .secondary)
        }
        Spacer(minLength: 8)
        Cifra(cents: p.importe, tamano: 16)
      }
      .padding(.horizontal, 12)
      .padding(.vertical, 6)
      .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color(uiColor: .tertiarySystemFill)))
    }
  }
}
