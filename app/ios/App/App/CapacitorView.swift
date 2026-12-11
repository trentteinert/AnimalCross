import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        let vc = CAPBridgeViewController()
        vc.isStatusBarVisible = false   // no clock / signal bar over the game
        return vc
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
