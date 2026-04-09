import Foundation

// 1:1 from check-cx constants
private let DEFAULT_TIMEOUT: TimeInterval = 45
private let DEGRADED_THRESHOLD_MS = 6000
private let PING_TIMEOUT: TimeInterval = 8

enum HealthStatus: String {
    case operational, degraded, validation_failed, failed, error
}

struct HealthResult {
    let status: HealthStatus
    let firstTokenMs: Int?
    let totalMs: Int?
    let pingLatencyMs: Int?
    let message: String
}

// MARK: - Challenge (1:1 from challenge.ts)

private struct Challenge {
    let prompt: String
    let expectedAnswer: String
}

private func generateChallenge() -> Challenge {
    let a = Int.random(in: 1...50)
    let b = Int.random(in: 1...50)
    let isAddition = Bool.random()

    if isAddition {
        let answer = a + b
        return Challenge(
            prompt: buildPromptWithExamples("\(a) + \(b) = ?"),
            expectedAnswer: String(answer))
    } else {
        let larger = max(a, b)
        let smaller = min(a, b)
        let answer = larger - smaller
        return Challenge(
            prompt: buildPromptWithExamples("\(larger) - \(smaller) = ?"),
            expectedAnswer: String(answer))
    }
}

private func buildPromptWithExamples(_ question: String) -> String {
    """
    Calculate and respond with ONLY the number, nothing else.

    Q: 3 + 5 = ?
    A: 8

    Q: 12 - 7 = ?
    A: 5

    Q: \(question)
    A:
    """
}

// MARK: - Validation (1:1 from challenge.ts validateResponse)

private func validateResponse(_ response: String, expectedAnswer: String) -> (valid: Bool, extractedNumbers: [String]?) {
    guard !response.isEmpty, !expectedAnswer.isEmpty else { return (false, nil) }
    let regex = try? NSRegularExpression(pattern: "-?\\d+")
    let range = NSRange(response.startIndex..., in: response)
    guard let matches = regex?.matches(in: response, range: range), !matches.isEmpty else {
        return (false, nil)
    }
    let numbers = matches.compactMap { Range($0.range, in: response).map { String(response[$0]) } }
    return (numbers.contains(expectedAnswer), numbers)
}

// MARK: - Ping (1:1 from endpoint-ping.ts)

private func measurePing(baseURL: String) async -> Int? {
    guard let url = URL(string: baseURL), let origin = URL(string: "\(url.scheme ?? "https")://\(url.host ?? "")") else { return nil }

    // Try HEAD first, then GET
    if let ms = await tryPing(origin, method: "HEAD") { return ms }
    return await tryPing(origin, method: "GET")
}

private func tryPing(_ url: URL, method: String) async -> Int? {
    var request = URLRequest(url: url, timeoutInterval: PING_TIMEOUT)
    request.httpMethod = method
    request.cachePolicy = .reloadIgnoringLocalCacheData
    request.setValue("check-cx/ping", forHTTPHeaderField: "User-Agent")

    let start = Date()
    do {
        let _ = try await URLSession.shared.data(for: request)
        return Int(Date().timeIntervalSince(start) * 1000)
    } catch {
        return nil
    }
}

// MARK: - Health Check (1:1 from ai-sdk-check.ts checkWithAiSdk)

enum HealthChecker {

    static func check(baseURL: String, apiKey: String, model: String) async -> HealthResult {
        let challenge = generateChallenge()
        async let pingTask = measurePing(baseURL: baseURL)
        let endpoint = resolveCompletionsEndpoint(baseURL)
        let start = Date()

        do {
            let (response, firstTokenMs) = try await sendStreamingCompletion(
                endpoint: endpoint, apiKey: apiKey, model: model, prompt: challenge.prompt, start: start)
            let totalMs = Int(Date().timeIntervalSince(start) * 1000)
            let pingMs = await pingTask

            guard let text = response, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return HealthResult(status: .failed, firstTokenMs: firstTokenMs, totalMs: totalMs, pingLatencyMs: pingMs, message: "回复为空")
            }

            let (valid, extractedNumbers) = validateResponse(text, expectedAnswer: challenge.expectedAnswer)
            if !valid {
                let actual = extractedNumbers?.joined(separator: ", ") ?? "(无数字)"
                return HealthResult(status: .validation_failed, firstTokenMs: firstTokenMs, totalMs: totalMs, pingLatencyMs: pingMs,
                    message: "验证失败: 期望 \(challenge.expectedAnswer), 实际: \(actual)")
            }

            let ftMs = firstTokenMs ?? totalMs
            let status: HealthStatus = ftMs <= DEGRADED_THRESHOLD_MS ? .operational : .degraded
            let msg = status == .degraded ? "首字 \(ftMs)ms (慢)" : "首字 \(ftMs)ms"
            return HealthResult(status: status, firstTokenMs: firstTokenMs, totalMs: totalMs, pingLatencyMs: pingMs, message: msg)

        } catch {
            let pingMs = await pingTask
            return HealthResult(status: .error, firstTokenMs: nil, totalMs: nil, pingLatencyMs: pingMs, message: error.localizedDescription)
        }
    }

    private static func resolveCompletionsEndpoint(_ rawUrl: String) -> String {
        var base = rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base = String(base.dropLast()) }
        let suffixes = ["/v1/chat/completions", "/chat/completions", "/v1/messages", "/v1"]
        for s in suffixes {
            if base.lowercased().hasSuffix(s.lowercased()) {
                base = String(base.dropLast(s.count))
            }
        }
        while base.hasSuffix("/") { base = String(base.dropLast()) }
        return "\(base)/v1/chat/completions"
    }

    /// Streaming request, returns (fullText, firstTokenMs)
    private static func sendStreamingCompletion(endpoint: String, apiKey: String, model: String, prompt: String, start: Date) async throws -> (String?, Int?) {
        guard let url = URL(string: endpoint) else { throw NewAPIError.requestFailed("无效 URL") }

        let body: [String: Any] = [
            "model": model,
            "messages": [["role": "user", "content": prompt]],
            "max_tokens": 100,
            "stream": true,
        ]

        var request = URLRequest(url: url, timeoutInterval: DEFAULT_TIMEOUT)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        request.setValue("check-cx/0.1.0", forHTTPHeaderField: "User-Agent")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (bytes, response) = try await URLSession.shared.bytes(for: request)

        if let httpResp = response as? HTTPURLResponse, httpResp.statusCode >= 300 {
            var errBody = ""
            for try await line in bytes.lines { errBody += line }
            throw NewAPIError.requestFailed("HTTP \(httpResp.statusCode): \(errBody.prefix(200))")
        }

        var collected = ""
        var firstTokenMs: Int? = nil

        for try await line in bytes.lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            guard trimmed.hasPrefix("data:") else { continue }
            let data = trimmed.dropFirst(5).trimmingCharacters(in: .whitespaces)
            if data.isEmpty || data == "[DONE]" { continue }

            guard let jsonData = data.data(using: .utf8),
                  let event = try? JSONSerialization.jsonObject(with: jsonData) as? [String: Any],
                  let choices = event["choices"] as? [[String: Any]],
                  let delta = choices.first?["delta"] as? [String: Any],
                  let content = delta["content"] as? String else { continue }

            if firstTokenMs == nil {
                firstTokenMs = Int(Date().timeIntervalSince(start) * 1000)
            }
            collected += content
        }

        return (collected.isEmpty ? nil : collected, firstTokenMs)
    }
}
