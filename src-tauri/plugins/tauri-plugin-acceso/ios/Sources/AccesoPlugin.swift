import AuthenticationServices
import SwiftRs
import Tauri
import UIKit
import WebKit

class AutenticarArgs: Decodable {
  let url: String
  let esquema: String
}

class AppleArgs: Decodable {
  /// SHA-256 (hex) del nonce que la app guarda: Apple lo mete en el token y Supabase lo comprueba.
  let nonce: String
}

/// Abre la hoja de inicio de sesión del sistema y devuelve la dirección de vuelta («es.neto.app://auth?code=…»).
class AccesoPlugin: Plugin {
  // La sesión se guarda mientras está abierta: si se libera, la hoja se cierra sola.
  private var sesion: ASWebAuthenticationSession?
  // Lo mismo con la hoja de «Iniciar sesión con Apple» y su respuesta pendiente.
  private var controlApple: ASAuthorizationController?
  private var pendienteApple: Invoke?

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

extension AccesoPlugin {
  /// «Iniciar sesión con Apple» con la hoja del sistema. Devuelve el token de identidad (JWT) para
  /// Supabase y, solo la primera vez, el nombre (Apple no lo vuelve a dar).
  @objc public func apple(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AppleArgs.self)
    DispatchQueue.main.async {
      if let anterior = self.pendienteApple {
        anterior.reject("Se ha vuelto a pedir el inicio de sesión con Apple")
      }
      let peticion = ASAuthorizationAppleIDProvider().createRequest()
      peticion.requestedScopes = [.fullName, .email]
      peticion.nonce = args.nonce
      let control = ASAuthorizationController(authorizationRequests: [peticion])
      control.delegate = self
      control.presentationContextProvider = self
      self.controlApple = control
      self.pendienteApple = invoke
      control.performRequests()
    }
  }

  private func acabarApple(_ hacer: (Invoke) -> Void) {
    guard let invoke = pendienteApple else { return }
    pendienteApple = nil
    controlApple = nil
    hacer(invoke)
  }
}

extension AccesoPlugin: ASAuthorizationControllerDelegate {
  func authorizationController(
    controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization
  ) {
    guard let credencial = authorization.credential as? ASAuthorizationAppleIDCredential,
      let datos = credencial.identityToken, let token = String(data: datos, encoding: .utf8)
    else {
      acabarApple { $0.reject("Apple no ha devuelto la identidad") }
      return
    }
    let nombre = [credencial.fullName?.givenName, credencial.fullName?.familyName]
      .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
    acabarApple {
      $0.resolve([
        "token": token,
        "nombre": nombre.isEmpty ? NSNull() as Any : nombre as Any,
      ])
    }
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    if let error = error as? ASAuthorizationError, error.code == .canceled {
      acabarApple { $0.resolve(["token": NSNull()]) }
      return
    }
    acabarApple { $0.reject(error.localizedDescription) }
  }
}

extension AccesoPlugin: ASAuthorizationControllerPresentationContextProviding {
  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    let escenas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return escenas.flatMap { $0.windows }.first { $0.isKeyWindow } ?? ASPresentationAnchor()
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
