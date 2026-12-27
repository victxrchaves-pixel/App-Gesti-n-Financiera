import AuthenticationServices
import SwiftRs
import Tauri
import UIKit
import WebKit

class AutenticarArgs: Decodable {
  let url: String
  let esquema: String
}

/// Abre la hoja de inicio de sesión del sistema y devuelve la dirección de vuelta («es.neto.app://auth?code=…»).
class AccesoPlugin: Plugin {
  // La sesión se guarda mientras está abierta: si se libera, la hoja se cierra sola.
  private var sesion: ASWebAuthenticationSession?

  @objc public func autenticar(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AutenticarArgs.self)
    guard let url = URL(string: args.url), url.scheme == "https" else {
      invoke.reject("Dirección de inicio de sesión no válida")
      return
    }

    DispatchQueue.main.async {
      let sesion = ASWebAuthenticationSession(url: url, callbackURLScheme: args.esquema) {
        [weak self] vuelta, error in
        self?.sesion = nil
        if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
          invoke.resolve(["url": NSNull()])
          return
        }
        if let error = error {
          invoke.reject(error.localizedDescription)
          return
        }
        invoke.resolve(["url": vuelta?.absoluteString ?? NSNull()])
      }
      sesion.presentationContextProvider = self
      // Comparte las cookies de Safari: si ya entró en Google allí, no vuelve a escribir la contraseña.
      sesion.prefersEphemeralWebBrowserSession = false
      self.sesion = sesion
      if !sesion.start() {
        self.sesion = nil
        invoke.reject("No se pudo abrir el inicio de sesión")
      }
    }
  }
}

extension AccesoPlugin: ASWebAuthenticationPresentationContextProviding {
  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    let escenas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return escenas.flatMap { $0.windows }.first { $0.isKeyWindow } ?? ASPresentationAnchor()
  }
}

@_cdecl("init_plugin_acceso")
func initPlugin() -> Plugin {
  return AccesoPlugin()
}
