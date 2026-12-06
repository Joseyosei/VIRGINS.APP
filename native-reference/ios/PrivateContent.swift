import SwiftUI
import UIKit
// Reference only: modern SwiftUI scene-capture API. Compile and test against
// the chosen iOS SDK in Stage 9. Does not prevent still screenshots.
@available(iOS 18.0, *)
struct PrivateContent<Content: View>: View {
    @Environment(\.isSceneCaptured) private var captured
    @Environment(\.scenePhase) private var phase
    @State private var screenshotWarning = false
    @ViewBuilder var content: () -> Content
    var body: some View {
        Group {
            if captured || phase != .active {
                Text("Private content hidden")
            } else {
                content()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.userDidTakeScreenshotNotification)) { _ in
            screenshotWarning = true
        }
        .alert("Respect member privacy", isPresented: $screenshotWarning) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("A screenshot was taken. Please do not redistribute private content.")
        }
    }
}
