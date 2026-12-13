import SwiftUI
import Capacitor
import GameKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        let vc = KudosBridgeViewController()
        vc.isStatusBarVisible = false   // no clock / signal bar over the game
        return vc
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// (13 Dec) The app's own plugins, registered when the bridge is ready (no npm package needed).
class KudosBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameCenterPlugin())
    }
}

// Game Center: sign in quietly, report achievements (percent done), show the achievements screen.
// From the page: Capacitor.nativePromise('GameCenter', 'signIn' | 'report' | 'show', {...})   (js/app.js APP.gc)
@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise)
    ]
    private var waiting: [CAPPluginCall] = []
    private var started = false

    @objc func signIn(_ call: CAPPluginCall) {
        let me = GKLocalPlayer.local
        if me.isAuthenticated { call.resolve(["ok": true, "name": me.displayName]); return }
        call.keepAlive = true; waiting.append(call)
        if started { return }
        started = true
        me.authenticateHandler = { [weak self] vc, err in
            guard let self = self else { return }
            if let vc = vc {   // Apple's own sign-in sheet (only when the player isn't signed in to Game Center on the phone)
                DispatchQueue.main.async { self.bridge?.viewController?.present(vc, animated: true) }
                return
            }
            let ok = GKLocalPlayer.local.isAuthenticated
            for c in self.waiting { c.keepAlive = false; c.resolve(["ok": ok, "name": ok ? GKLocalPlayer.local.displayName : "", "error": err?.localizedDescription ?? ""]) }
            self.waiting.removeAll()
        }
    }

    @objc func report(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated else { call.resolve(["ok": false]); return }
        let list = (call.getArray("list") ?? []).compactMap { $0 as? JSObject }
        let ach: [GKAchievement] = list.compactMap { d in
            guard let id = d["id"] as? String else { return nil }
            let a = GKAchievement(identifier: id)
            a.percentComplete = (d["pct"] as? NSNumber)?.doubleValue ?? 100
            a.showsCompletionBanner = (d["banner"] as? Bool) ?? true
            return a
        }
        if ach.isEmpty { call.resolve(["ok": true]); return }
        GKAchievement.report(ach) { err in call.resolve(["ok": err == nil, "error": err?.localizedDescription ?? ""]) }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 14.0, *) { GKAccessPoint.shared.trigger(state: .achievements) { } }
            call.resolve()
        }
    }
}
