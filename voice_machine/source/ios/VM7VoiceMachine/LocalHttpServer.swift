import Foundation
import Network

/// Lightweight loopback HTTP server (127.0.0.1) so WKWebView treats the app
/// as a true W3C Secure Context (enables microphone getUserMedia, AudioWorklet & persistent IndexedDB).
final class LocalHttpServer {
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "engineering.voice.vm7.http", qos: .userInitiated)
    private var activeConnections: [ObjectIdentifier: NWConnection] = [:]
    private let htmlData: Data

    private(set) var port: UInt16 = 0

    init(htmlData: Data) {
        self.htmlData = htmlData
    }

    func start(preferredPort: UInt16 = 48712, completion: @escaping (UInt16?) -> Void) {
        startListener(on: preferredPort) { [weak self] boundPort in
            if let boundPort = boundPort {
                completion(boundPort)
                return
            }
            // Fallback to ephemeral port if preferred port is occupied
            self?.startListener(on: 0, completion: completion)
        }
    }

    private func startListener(on desiredPort: UInt16, completion: @escaping (UInt16?) -> Void) {
        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            let nwPort = desiredPort == 0 ? NWEndpoint.Port.any : (NWEndpoint.Port(rawValue: desiredPort) ?? .any)
            let newListener = try NWListener(using: params, on: nwPort)

            var didComplete = false
            let finish: (UInt16?) -> Void = { p in
                guard !didComplete else { return }
                didComplete = true
                DispatchQueue.main.async {
                    completion(p)
                }
            }

            newListener.stateUpdateHandler = { [weak self] state in
                switch state {
                case .ready:
                    if let assigned = newListener.port?.rawValue {
                        self?.port = assigned
                        finish(assigned)
                    } else {
                        finish(nil)
                    }
                case .failed:
                    newListener.cancel()
                    finish(nil)
                default:
                    break
                }
            }

            newListener.newConnectionHandler = { [weak self] conn in
                self?.handleConnection(conn)
            }

            self.listener = newListener
            newListener.start(queue: queue)
        } catch {
            DispatchQueue.main.async {
                completion(nil)
            }
        }
    }

    private func handleConnection(_ connection: NWConnection) {
        let key = ObjectIdentifier(connection)
        activeConnections[key] = connection
        connection.start(queue: queue)

        connection.receive(minimumIncompleteLength: 1, maximumLength: 16384) { [weak self] data, _, _, error in
            guard let self = self else {
                connection.cancel()
                return
            }
            if error != nil || data == nil {
                self.closeConnection(connection)
                return
            }

            let requestText = String(decoding: data!, as: UTF8.self)
            let firstLine = requestText.components(separatedBy: "\r\n").first ?? ""
            let isFavicon = firstLine.contains("/favicon.ico")

            let bodyData: Data
            let statusLine: String
            let contentType: String

            if isFavicon {
                statusLine = "HTTP/1.1 204 No Content"
                contentType = "image/x-icon"
                bodyData = Data()
            } else {
                statusLine = "HTTP/1.1 200 OK"
                contentType = "text/html; charset=utf-8"
                bodyData = self.htmlData
            }

            let header = "\(statusLine)\r\nContent-Type: \(contentType)\r\nContent-Length: \(bodyData.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
            var response = Data(header.utf8)
            response.append(bodyData)

            connection.send(content: response, completion: .contentProcessed { [weak self] _ in
                self?.closeConnection(connection)
            })
        }
    }

    private func closeConnection(_ connection: NWConnection) {
        let key = ObjectIdentifier(connection)
        activeConnections.removeValue(forKey: key)
        connection.cancel()
    }

    func stop() {
        queue.async { [weak self] in
            self?.activeConnections.values.forEach { $0.cancel() }
            self?.activeConnections.removeAll()
            self?.listener?.cancel()
            self?.listener = nil
        }
    }
}
