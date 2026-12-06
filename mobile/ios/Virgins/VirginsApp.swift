import SwiftUI
import UIKit
import Foundation
import Combine

@main
struct VirginsApp: App {
    var body: some Scene { WindowGroup { MemberView() } }
}
final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
}
struct PreviewAPI {
    static var enabled: Bool {
        #if DEBUG && targetEnvironment(simulator)
        return true
        #else
        return false
        #endif
    }
    static func call(_ path: String, body: [String: Any]? = nil, token: String? = nil) async throws -> [String: Any] {
        guard enabled, let url = URL(string: "http://127.0.0.1:3000/api/v1/" + path) else { throw URLError(.unsupportedURL) }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.httpMethod = body == nil ? "GET" : "POST"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        if let body {
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCache = nil
        let session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, data.count <= 262144 else { throw URLError(.badServerResponse) }
        guard (200...299).contains(http.statusCode) else { throw NSError(domain: "PreviewHTTP", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: "Request failed (\(http.statusCode))."]) }
        guard let result = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw URLError(.cannotParseResponse) }
        return result
    }
}
struct Member: Identifiable {
    let id: String
    let name: String
    let detail: String
}
struct MemberView: View {
    @Environment(\.scenePhase) private var phase
    @Environment(\.isSceneCaptured) private var captured
    @State private var token: String?
    @State private var email = ""
    @State private var password = ""
    @State private var message = ""
    @State private var screen = "Your space"
    @State private var rows: [Member] = []
    @State private var peer: Member?
    @State private var notice = ""
    @State private var hidden = false
    @State private var busy = false
    @State private var generation = 0
    @State private var screenshotWarning = false
    @State private var pendingSafety: Member?
    @State private var safetyAction = "block"

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("VIRGINS.").font(.largeTitle.bold())
                    Text("SYNTHETIC DEVELOPMENT PREVIEW").font(.caption).foregroundStyle(.secondary)
                    if captured || phase != .active || hidden {
                        Text("Private content hidden").font(.title2)
                        if !captured && phase == .active {
                            Button("Resume") { hidden = false; dashboard() }.buttonStyle(.borderedProminent)
                            Button("Forget local session") { reset() }
                        }
                    } else if token == nil {
                        Text("Love worth waiting for.").font(.title)
                        Text("Use fictional accounts created and activated in the web preview.")
                        if PreviewAPI.enabled {
                            TextField("Synthetic email", text: $email).textContentType(.emailAddress).textInputAutocapitalization(.never).keyboardType(.emailAddress).textFieldStyle(.roundedBorder)
                            SecureField("Password", text: $password).textFieldStyle(.roundedBorder)
                            Button("Sign in") { let p = password; password = ""; request("id/login", body: ["email": email, "password": p], authenticated: false) { data in
                                if let value = data["token"] as? String, value.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil { token = value; dashboard() }
                            } }.buttonStyle(.borderedProminent)
                        } else { Text("Network disabled: use an iOS simulator debug build. Physical-device testing requires approved staging.") }
                    } else {
                        Text(screen).font(.title2.bold())
                        if screen == "Your space" {
                            Button("Account status") { request("id/me") { d in screen = "Account"; rows = []; notice = "State: " + (d["state"] as? String ?? "Unknown") + " · Adult assurance: " + String(d["ageAssured"] as? Bool ?? false) } }
                            Button("Discover") { load("match/discover", key: "profiles", title: "Discover") }
                            Button("Matches") { load("match/matches", key: "matches", title: "Matches") }
                            Button("Messages") { load("connect/inbox", key: "conversations", title: "Messages") }
                            Button("Billing status") { request("plus/status") { d in screen = "VIRGINS PLUS"; rows = []; notice = "Plan: " + (d["plan"] as? String ?? "free") + " · Synthetic only." } }
                            Button("Privacy shield") { conceal() }
                            Button("Sign out") { request("id/logout", body: [:]) { _ in reset() } }
                            Button("Forget local session") { reset() }
                        } else {
                            ForEach(rows) { item in
                                VStack(alignment: .leading, spacing: 8) {
                                    Text(item.name).font(.headline)
                                    Text(item.detail)
                                    if screen == "Discover" {
                                        Button("Like") { request("match/like", body: ["targetId": item.id]) { d in notice = (d["matched"] as? Bool ?? false) ? "Mutual match created." : "Like saved." } }
                                    }
                                    if screen == "Messages" { Button("Open conversation") { conversation(item) } }
                                    if ["Discover","Matches","Messages"].contains(screen) {
                                        Button("Block", role: .destructive) { safetyAction = "block"; pendingSafety = item }
                                        Button("Report scam") { safetyAction = "report"; pendingSafety = item }
                                    }
                                }.padding(12).frame(maxWidth: .infinity, alignment: .leading).background(Color.secondary.opacity(0.08)).clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                            if screen == "Conversation", let peer {
                                TextField("Message", text: $message).textFieldStyle(.roundedBorder)
                                Button("Send") { let body = message; request("connect/send", body: ["targetId": peer.id, "clientId": UUID().uuidString.lowercased(), "body": body]) { _ in message = ""; conversation(peer) } }.buttonStyle(.borderedProminent)
                                Button("Refresh") { conversation(peer) }
                            }
                            Button("Back to dashboard") { dashboard() }
                        }
                    }
                    if !hidden && !captured && phase == .active { Text(notice).font(.footnote).foregroundStyle(.secondary) }
                    if busy { ProgressView() }
                }.padding(24).frame(maxWidth: 600, alignment: .leading)
                .disabled(busy)
                .frame(maxWidth: .infinity)
            }
            .tint(Color(red: 0.41, green: 0.28, blue: 0.47))
            .onChange(of: phase) { _, value in if value != .active { conceal() } }
            .onChange(of: captured) { _, value in if value { conceal() } }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.userDidTakeScreenshotNotification)) { _ in conceal(); screenshotWarning = true }
            .alert("Respect member privacy", isPresented: $screenshotWarning) { Button("OK", role: .cancel) {} } message: { Text("A screenshot was taken. Do not redistribute private content.") }
            .confirmationDialog("Confirm safety action", isPresented: Binding(get: { pendingSafety != nil }, set: { if !$0 { pendingSafety = nil } }), titleVisibility: .visible) {
                Button(safetyAction == "block" ? "Block account" : "Submit scam report", role: .destructive) {
                    if let item = pendingSafety {
                        let action = safetyAction
                        pendingSafety = nil
                        if action == "block" { request("match/block", body: ["targetId": item.id]) { _ in dashboard() } }
                        else { request("secure/report", body: ["targetId": item.id,"category":"scam"]) { _ in notice = "Report submitted." } }
                    }
                }
                Button("Cancel", role: .cancel) { pendingSafety = nil }
            }
        }
    }
    private func reset() { token = nil; email = ""; password = ""; message = ""; hidden = false; dashboard(); generation += 1 }
    private func dashboard() { screen = "Your space"; rows = []; peer = nil; message = ""; notice = ""; generation += 1 }
    private func conceal() { hidden = true; password = ""; pendingSafety = nil; dashboard() }
    private func load(_ path: String, key: String, title: String) {
        request(path) { data in
            screen = title
            rows = (data[key] as? [[String: Any]] ?? []).compactMap { d in
                guard let id = d["id"] as? String, let name = d["displayName"] as? String else { return nil }
                let bio = d["bio"] as? String ?? ""
                let score = (d["score"] as? Int).map { " · Compatibility: \($0)/100" } ?? ""
                let unread = (d["unreadCount"] as? Int).map { " · \($0) unread" } ?? ""
                return Member(id: id, name: name, detail: bio + score + unread)
            }
            notice = rows.isEmpty ? "Nothing to show." : ""
        }
    }
    private func conversation(_ item: Member) {
        request("connect/history", body: ["targetId": item.id]) { data in
            screen = "Conversation"; peer = item
            rows = (data["messages"] as? [[String: Any]] ?? []).reversed().compactMap { m in
                guard let id = m["id"] as? String else { return nil }
                return Member(id: id, name: (m["isMine"] as? Bool ?? false) ? "You" : item.name, detail: m["body"] as? String ?? "")
            }
        }
    }
    private func request(_ path: String, body: [String: Any]? = nil, authenticated: Bool = true, done: @escaping ([String: Any]) -> Void) {
        guard !busy, !hidden, !captured, phase == .active else { return }
        busy = true; notice = ""; let mark = generation; let auth = authenticated ? token : nil
        Task { @MainActor in
            do {
                let data = try await PreviewAPI.call(path, body: body, token: auth)
                guard mark == generation, !hidden, !captured, phase == .active else { busy = false; return }
                busy = false
                done(data)
            } catch {
                busy = false
                guard mark == generation, !hidden else { return }
                let e = error as NSError
                if e.domain == "PreviewHTTP" && e.code == 401 && authenticated { reset() }
                notice = e.domain == "PreviewHTTP" ? e.localizedDescription : "Cannot reach local preview. Start the backend on this Mac."
            }
        }
    }
}
private extension Optional where Wrapped == String { var orEmpty: String { self ?? "" } }
