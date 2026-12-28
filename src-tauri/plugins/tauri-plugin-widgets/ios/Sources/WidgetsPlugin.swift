import SwiftRs
import Tauri
import UIKit
import WebKit
import WidgetKit

/// El grupo de apps que Neto comparte con sus widgets (ver ios-widget/).
let grupoNeto = "group.es.neto.app"
let claveNeto = "neto.widget"

class GuardarArgs: Decodable {
  let datos: String
}

/// Deja la foto de las cifras en el grupo de apps y pide a los widgets que se redibujen.
class WidgetsPlugin: Plugin {
  @objc public func guardar(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(GuardarArgs.self)
    guard let compartido = UserDefaults(suiteName: grupoNeto) else {
      invoke.reject("Falta el grupo de apps \(grupoNeto) en la firma de Neto")
      return
    }
    // Solo se reescribe y se redibuja si algo cambió: iOS limita cuántas veces se recarga un widget.
    if compartido.string(forKey: claveNeto) != args.datos {
      compartido.set(args.datos, forKey: claveNeto)
      // Tauri compila los plugins para un iOS anterior al de los widgets (iOS 14).
      if #available(iOS 14.0, macOS 11.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }
    invoke.resolve()
  }
}

@_cdecl("init_plugin_widgets")
func initPlugin() -> Plugin {
  return WidgetsPlugin()
}
