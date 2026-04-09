import Foundation

/// Minimal SMTP client using Foundation streams for sending email via SSL.
enum EmailService {

    struct Config {
        let smtpHost: String
        let smtpPort: UInt16
        let username: String
        let authCode: String
        let toAddress: String
    }

    enum EmailError: LocalizedError {
        case connectionFailed(String)
        case smtpError(String)
        case timeout

        var errorDescription: String? {
            switch self {
            case .connectionFailed(let msg): return "连接失败: \(msg)"
            case .smtpError(let msg): return "SMTP 错误: \(msg)"
            case .timeout: return "连接超时"
            }
        }
    }

    static func send(config: Config, subject: String, body: String) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            DispatchQueue.global(qos: .utility).async {
                do {
                    try performSend(config: config, subject: subject, body: body)
                    cont.resume()
                } catch {
                    cont.resume(throwing: error)
                }
            }
        }
    }

    private static func performSend(config: Config, subject: String, body: String) throws {
        var readStream: Unmanaged<CFReadStream>?
        var writeStream: Unmanaged<CFWriteStream>?

        CFStreamCreatePairWithSocketToHost(nil, config.smtpHost as CFString,
                                           UInt32(config.smtpPort), &readStream, &writeStream)

        guard let input = readStream?.takeRetainedValue() as InputStream?,
              let output = writeStream?.takeRetainedValue() as OutputStream? else {
            throw EmailError.connectionFailed("无法创建连接")
        }

        // Enable SSL
        input.setProperty(StreamSocketSecurityLevel.negotiatedSSL, forKey: .socketSecurityLevelKey)
        output.setProperty(StreamSocketSecurityLevel.negotiatedSSL, forKey: .socketSecurityLevelKey)

        input.open()
        output.open()

        defer {
            input.close()
            output.close()
        }

        // Wait for connection
        let deadline = Date().addingTimeInterval(10)
        while !output.hasSpaceAvailable && Date() < deadline {
            Thread.sleep(forTimeInterval: 0.1)
        }
        guard output.hasSpaceAvailable else { throw EmailError.timeout }

        // Read greeting
        _ = try readResponse(input)

        // EHLO
        try writeLine(output, "EHLO localhost")
        _ = try readResponse(input)

        // AUTH LOGIN
        try writeLine(output, "AUTH LOGIN")
        _ = try readResponse(input)

        try writeLine(output, Data(config.username.utf8).base64EncodedString())
        _ = try readResponse(input)

        try writeLine(output, Data(config.authCode.utf8).base64EncodedString())
        let authReply = try readResponse(input)
        guard authReply.hasPrefix("235") else {
            throw EmailError.smtpError("认证失败: \(authReply)")
        }

        // MAIL FROM / RCPT TO
        try writeLine(output, "MAIL FROM:<\(config.username)>")
        _ = try readResponse(input)

        try writeLine(output, "RCPT TO:<\(config.toAddress)>")
        _ = try readResponse(input)

        // DATA
        try writeLine(output, "DATA")
        _ = try readResponse(input)

        // Compose message
        let df = DateFormatter()
        df.dateFormat = "EEE, dd MMM yyyy HH:mm:ss Z"
        df.locale = Locale(identifier: "en_US_POSIX")

        let msg = "From: \(config.username)\r\n"
            + "To: \(config.toAddress)\r\n"
            + "Subject: =?UTF-8?B?\(Data(subject.utf8).base64EncodedString())?=\r\n"
            + "Date: \(df.string(from: Date()))\r\n"
            + "MIME-Version: 1.0\r\n"
            + "Content-Type: text/plain; charset=UTF-8\r\n"
            + "Content-Transfer-Encoding: base64\r\n"
            + "\r\n"
            + Data(body.utf8).base64EncodedString() + "\r\n"
            + "."

        try writeLine(output, msg)
        let dataReply = try readResponse(input)
        guard dataReply.hasPrefix("250") else {
            throw EmailError.smtpError("发送失败: \(dataReply)")
        }

        try writeLine(output, "QUIT")
    }

    private static func writeLine(_ stream: OutputStream, _ text: String) throws {
        let data = Array((text + "\r\n").utf8)
        let written = stream.write(data, maxLength: data.count)
        if written < 0 {
            throw EmailError.connectionFailed(stream.streamError?.localizedDescription ?? "写入失败")
        }
    }

    private static func readResponse(_ stream: InputStream) throws -> String {
        let bufSize = 4096
        var buf = [UInt8](repeating: 0, count: bufSize)

        // Wait for data with timeout
        let deadline = Date().addingTimeInterval(10)
        while !stream.hasBytesAvailable && Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        guard stream.hasBytesAvailable else { throw EmailError.timeout }

        let count = stream.read(&buf, maxLength: bufSize)
        if count < 0 {
            throw EmailError.connectionFailed(stream.streamError?.localizedDescription ?? "读取失败")
        }
        return String(bytes: buf[..<count], encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    }
}
