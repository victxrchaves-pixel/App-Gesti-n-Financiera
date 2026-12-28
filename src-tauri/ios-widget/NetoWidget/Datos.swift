import Foundation

/// El grupo de apps que comparten Neto y sus widgets. La app deja aquí la foto de sus cifras
/// (ver src/lib/widget.ts y el plugin tauri-plugin-widgets).
let grupoNeto = "group.es.neto.app"
let claveNeto = "neto.widget"

struct Pago: Codable, Hashable {
  let nombre: String
  /// AAAA-MM-DD
  let fecha: String
  /// Céntimos.
  let importe: Int
}

/// Lo que la app le cuenta al widget. Los importes van en céntimos.
struct Instantanea: Codable {
  let version: Int
  let actualizado: String
  /// AAAA-MM-DD del día en que se calculó.
  let hoy: String
  /// «diciembre».
  let mes: String
  let queda: Int
  let base: Int
  let gastado: Int
  /// Lo que salió cada día del mes, del 1 al último. Opcional: las fotos antiguas no lo traen.
  let dias: [Int]?
  let conPresupuesto: Bool
  let conDatos: Bool
  let proximos: [Pago]

  static func leer() -> Instantanea? {
    guard let texto = UserDefaults(suiteName: grupoNeto)?.string(forKey: claveNeto),
      let datos = texto.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(Instantanea.self, from: datos)
  }

  /// La que se ve al elegir el widget en la galería.
  static let ejemplo = Instantanea(
    version: 1, actualizado: "", hoy: diaISO(Date()), mes: nombreMes(Date()),
    queda: 41_230, base: 120_000, gastado: 78_770,
    dias: (1...31).map { [0, 1_250, 4_380, 0, 2_190, 8_640, 650, 0, 3_120, 1_870][$0 % 10] },
    conPresupuesto: true, conDatos: true,
    proximos: [
      Pago(nombre: "Netflix", fecha: diaISO(Date().addingTimeInterval(86_400)), importe: 1_299),
      Pago(nombre: "Alquiler", fecha: diaISO(Date().addingTimeInterval(4 * 86_400)), importe: 65_000),
      Pago(nombre: "Gimnasio", fecha: diaISO(Date().addingTimeInterval(9 * 86_400)), importe: 3_990),
    ])
}

/// La foto, solo si sirve para `fecha`: con cuentas y del mismo mes (el día 1 se espera a la nueva).
func vigente(_ datos: Instantanea?, en fecha: Date) -> Instantanea? {
  guard let d = datos, d.conDatos, d.hoy.prefix(7) == diaISO(fecha).prefix(7) else { return nil }
  return d
}

// MARK: - Fechas e importes, como en la app («1.234,56 €», «3 ene»)

private let calendario: Calendar = {
  var c = Calendar(identifier: .gregorian)
  c.locale = Locale(identifier: "es_ES")
  return c
}()

private let meses = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]
private let mesesCortos = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]

func diaISO(_ fecha: Date) -> String {
  let c = calendario.dateComponents([.year, .month, .day], from: fecha)
  return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 1, c.day ?? 1)
}

func nombreMes(_ fecha: Date) -> String {
  meses[(calendario.component(.month, from: fecha) - 1 + 12) % 12]
}

/// El día del mes de `fecha` (1…31).
func diaDelMes(_ fecha: Date) -> Int { calendario.component(.day, from: fecha) }

/// Días que quedan del mes, contando hoy.
func diasQuedan(_ fecha: Date) -> Int {
  guard let rango = calendario.range(of: .day, in: .month, for: fecha) else { return 0 }
  return rango.count - calendario.component(.day, from: fecha) + 1
}

private func fechaDe(_ iso: String) -> Date? {
  let p = iso.split(separator: "-").compactMap { Int($0) }
  guard p.count == 3 else { return nil }
  return calendario.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
}

/// «Hoy», «Mañana», «3 ene» o «Pendiente» si ya pasó.
func cuando(_ iso: String, hoy: String) -> String {
  if iso < hoy { return "Pendiente" }
  if iso == hoy { return "Hoy" }
  guard let f = fechaDe(iso), let h = fechaDe(hoy) else { return iso }
  if calendario.dateComponents([.day], from: h, to: f).day == 1 { return "Mañana" }
  return "\(calendario.component(.day, from: f)) \(mesesCortos[calendario.component(.month, from: f) - 1])"
}

/// La parte entera con puntos de millar y la de los céntimos: («1.234», ",56 €»).
func partes(_ cents: Int) -> (String, String) {
  let signo = cents < 0 ? "−" : ""
  let total = abs(cents)
  var entero = ""
  for (i, c) in String(total / 100).reversed().enumerated() {
    if i > 0 && i % 3 == 0 { entero.append(".") }
    entero.append(c)
  }
  return (signo + String(entero.reversed()), String(format: ",%02d €", total % 100))
}

func euros(_ cents: Int, centimos: Bool = true) -> String {
  let (entero, resto) = partes(cents)
  return centimos ? entero + resto : entero + " €"
}
