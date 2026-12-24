import SwiftUI
import Shared

@main struct iOSApp: App {
    var body: some Scene { WindowGroup { Dot().ignoresSafeArea() } }
}
struct Dot: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController { MainViewControllerKt.MainViewController() }
    func updateUIViewController(_ controller: UIViewController, context: Context) {}
}
