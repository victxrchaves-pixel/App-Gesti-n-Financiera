import StoreKit
import SwiftRs
import Tauri
import UIKit
import WebKit

class PlanesArgs: Decodable {
  let ids: [String]
}

class AbrirArgs: Decodable {
  let url: String
}

class ComprarArgs: Decodable {
  let id: String
  /// El id de la cuenta de Neto (Supabase). Apple lo guarda en la compra (`appAccountToken`) y el
  /// servidor no la pasa a otra cuenta.
  let cuenta: String
}

// Tauri compila los plugins para iOS 13; StoreKit 2 es de iOS 15. La app pide iOS 16 como mínimo.
/// La suscripción de Neto con StoreKit 2, sin SDK de terceros. La app no decide quién paga: manda
/// las compras firmadas por Apple (JWS) a la función `revenuecat`, que las registra en RevenueCat.
@available(iOS 15.0, macOS 12.0, *)
class ComprasPlugin: Plugin {
  private var escucha: Task<Void, Never>?

  @objc public override func load(webview: WKWebView) {
    // Compras que terminan fuera de la pantalla de planes (renovaciones, «pedir permiso» en
    // familia, una compra que se cortó): se dan por recibidas. El servidor las conoce por Apple y
    // RevenueCat; la app las vuelve a mandar con `vigentes` al abrir.
    escucha = Task.detached {
      for await resultado in Transaction.updates {
        if case .verified(let t) = resultado { await t.finish() }
      }
    }
  }

  deinit { escucha?.cancel() }

  @objc public func planes(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(PlanesArgs.self)
    Task {
      do {
        let productos = try await Product.products(for: args.ids)
        var planes: [JsonObject] = []
        for p in productos {
          // El pago único (no consumible): sin periodo ni prueba gratis.
          if p.type == .nonConsumable {
            planes.append([
              "id": p.id,
              "precio": p.displayPrice,
              "importe": NSDecimalNumber(decimal: p.price).doubleValue,
              "moneda": p.priceFormatStyle.currencyCode,
              "periodo": "vida",
              "diasGratis": NSNull(),
              "elegible": false,
            ])
            continue
          }
          guard let sub = p.subscription else { continue }
          var diasGratis: Int? = nil
          if let oferta = sub.introductoryOffer, oferta.paymentMode == .freeTrial {
            diasGratis = Self.dias(oferta.period)
          }
          let elegible = await sub.isEligibleForIntroOffer
          planes.append([
            "id": p.id,
            "precio": p.displayPrice,
            "importe": NSDecimalNumber(decimal: p.price).doubleValue,
            "moneda": p.priceFormatStyle.currencyCode,
            "periodo": sub.subscriptionPeriod.unit == .year ? "año" : "mes",
            // Un nil dentro de una lista no se convierte solo en null de JSON.
            "diasGratis": diasGratis.map { $0 as Any } ?? NSNull(),
            "elegible": elegible,
          ])
        }
        invoke.resolve(["planes": planes])
      } catch {
        invoke.reject("No se han podido traer los planes del App Store")
      }
    }
  }

  @objc public func comprar(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ComprarArgs.self)
    guard let cuenta = UUID(uuidString: args.cuenta) else {
      invoke.reject("Cuenta no válida")
      return
    }
    Task {
      do {
        guard let producto = try await Product.products(for: [args.id]).first else {
          invoke.reject("Ese plan no está disponible ahora mismo")
          return
        }
        let resultado = try await producto.purchase(options: [.appAccountToken(cuenta)])
        switch resultado {
        case .success(let verificacion):
          guard case .verified(let t) = verificacion else {
            invoke.reject("Apple no ha podido confirmar la compra")
            return
          }
          await t.finish()
          invoke.resolve(["estado": "comprada", "transaccion": verificacion.jwsRepresentation])
        case .userCancelled:
          invoke.resolve(["estado": "cancelada"])
        case .pending:
          // «Pedir permiso» en En familia, o un pago que el banco tiene que aprobar.
          invoke.resolve(["estado": "pendiente"])
        @unknown default:
          invoke.resolve(["estado": "cancelada"])
        }
      } catch {
        invoke.reject("No se ha podido completar la compra")
      }
    }
  }

  /// Las compras vivas de este Apple ID (suscripciones y pago único), sin preguntar nada a la persona.
  @objc public func vigentes(_ invoke: Invoke) throws {
    Task { invoke.resolve(["transacciones": await Self.vivas()]) }
  }

  /// «Restaurar compras»: pide a Apple las compras al día (puede pedir la contraseña del Apple ID).
  @objc public func restaurar(_ invoke: Invoke) throws {
    Task {
      do {
        try await AppStore.sync()
        invoke.resolve(["transacciones": await Self.vivas()])
      } catch StoreKitError.userCancelled {
        invoke.reject("cancelado")
      } catch {
        invoke.reject("No se ha podido hablar con el App Store")
      }
    }
  }

  /// La hoja de Apple para cambiar de plan o cancelar.
  @objc public func gestionar(_ invoke: Invoke) throws {
    Task { @MainActor in
      let escena = UIApplication.shared.connectedScenes
        .compactMap { $0 as? UIWindowScene }
        .first { $0.activationState == .foregroundActive }
      guard let escena else {
        invoke.reject("No se puede abrir ahora")
        return
      }
      do {
        try await AppStore.showManageSubscriptions(in: escena)
        invoke.resolve()
      } catch {
        invoke.reject("No se ha podido abrir la gestión de la suscripción")
      }
    }
  }

  /// Las condiciones y la privacidad, en Safari (la vista web no abre enlaces a otra ventana).
  @objc public func abrir(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AbrirArgs.self)
    guard let url = URL(string: args.url), url.scheme == "https" else {
      invoke.reject("Enlace no válido")
      return
    }
    Task { @MainActor in
      UIApplication.shared.open(url)
      invoke.resolve()
    }
  }

  private static func vivas() async -> [String] {
    var jws: [String] = []
    for await resultado in Transaction.currentEntitlements {
      // Las devueltas (reembolsos) ya no salen aquí: Apple las quita de `currentEntitlements`.
      if case .verified(let t) = resultado, t.productType == .autoRenewable || t.productType == .nonConsumable {
        jws.append(resultado.jwsRepresentation)
      }
    }
    return jws
  }

  private static func dias(_ periodo: Product.SubscriptionPeriod) -> Int {
    switch periodo.unit {
    case .day: return periodo.value
    case .week: return periodo.value * 7
    case .month: return periodo.value * 30
    case .year: return periodo.value * 365
    @unknown default: return periodo.value
    }
  }
}

/// Solo para compilar por debajo de iOS 15, donde no hay StoreKit 2: no tiene órdenes.
class SinCompras: Plugin {}

@_cdecl("init_plugin_compras")
func initPlugin() -> Plugin {
  if #available(iOS 15.0, macOS 12.0, *) {
    return ComprasPlugin()
  }
  return SinCompras()
}
