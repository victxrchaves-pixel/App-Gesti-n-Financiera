import LocalAuthentication
import Security
import SwiftRs
import Tauri
import UIKit
import WebKit

/// Dónde guarda Neto su clave de datos en el Keychain. Una sola entrada: la de la última cuenta.
/// Su valor (cuenta y clave) lo compone la web; aquí no se interpreta.
let servicioNeto = "es.neto.app.clave"
let cuentaNeto = "datos"

class GuardarArgs: Decodable {
  let valor: String
}

class LeerArgs: Decodable {
  let motivo: String
}

/// La clave de datos en el Keychain, que solo la entrega tras Face ID (o el código del iPhone).
/// Se queda en este iPhone: no pasa a otro dispositivo ni a las copias de iCloud.
class LlaveroPlugin: Plugin {
  // Face ID bloquea a quien espera: nunca en el hilo principal.
  private let cola = DispatchQueue(label: "es.neto.app.llavero", qos: .userInitiated)

  @objc public func guardar(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(GuardarArgs.self)
    cola.async {
      SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: servicioNeto] as CFDictionary)
      var error: Unmanaged<CFError>?
      // Sin código en el iPhone no se puede proteger: no se guarda y Neto pedirá la contraseña.
      guard
        let acceso = SecAccessControlCreateWithFlags(
          nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .userPresence, &error)
      else {
        invoke.reject("No se pudo preparar el llavero")
        return
      }
      let item: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: servicioNeto,
        kSecAttrAccount: cuentaNeto,
        kSecValueData: Data(args.valor.utf8),
        kSecAttrAccessControl: acceso,
      ]
      let estado = SecItemAdd(item as CFDictionary, nil)
      if estado == errSecSuccess {
        invoke.resolve()
      } else {
        invoke.reject("No se pudo guardar en el llavero (\(estado))")
      }
    }
  }

  @objc public func leer(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(LeerArgs.self)
    cola.async {
      let contexto = LAContext()
      contexto.localizedReason = args.motivo
      let consulta: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: servicioNeto,
        kSecAttrAccount: cuentaNeto,
        kSecReturnData: true,
        kSecMatchLimit: kSecMatchLimitOne,
        kSecUseAuthenticationContext: contexto,
      ]
      var resultado: AnyObject?
      let estado = SecItemCopyMatching(consulta as CFDictionary, &resultado)
      switch estado {
      case errSecSuccess:
        if let datos = resultado as? Data, let valor = String(data: datos, encoding: .utf8) {
          invoke.resolve(["valor": valor])
        } else {
          invoke.resolve(["valor": NSNull()])
        }
      case errSecItemNotFound:
        invoke.resolve(["valor": NSNull()])
      case errSecUserCanceled:
        invoke.reject("cancelado")
      default:
        invoke.reject("No se pudo leer el llavero (\(estado))")
      }
    }
  }

  @objc public func borrar(_ invoke: Invoke) throws {
    cola.async {
      SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: servicioNeto] as CFDictionary)
      invoke.resolve()
    }
  }
}

@_cdecl("init_plugin_llavero")
func initPlugin() -> Plugin {
  return LlaveroPlugin()
}
