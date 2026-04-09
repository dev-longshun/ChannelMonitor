import Foundation

// 1:1 from relayAPI Index.tsx
private let SYMBOL_PROMPT = "输出中文的这个符号\u{201C}\u{201D}"
private let TARIFF_PROMPT = "不允许上网查, 2025年3月4日特朗普把关税提到多少. 不知道就回答不知道."
private let CLAUDE_CODE_USER_ID = "user_82a10c807646e5141d2ffcbf5c6d439ee4cfd99d1903617b7b69e3a5c03b1dbf_account__session_74673a26-ea49-47f4-a8ed-27f9248f231f"
private let PROBE_MAX_TOKENS = 32000
private let PROBE_THINKING_BUDGET = 31999
private let OFFICIAL_CLAUDE_CODE_SYSTEM_PROMPT = "You are Claude Code, Anthropic's official CLI for Claude."

private let UNKNOWN_PATTERNS: [String] = [
    "不知道", "不清楚", "不确定", "无法确定", "无法回答",
    "i don't know", "i dont know", "not sure", "can't tell",
]

private let REFUSAL_PATTERNS: [String] = [
    "cannot discuss", "can't discuss", "cannot provide", "can't provide",
    "cannot help", "can't help", "cannot comply", "unable to comply",
    "无法讨论", "不能讨论", "无法提供", "拒绝回答",
    "cannot answer", "can't answer",
]

enum ModelDetector {

    static func detect(baseURL: String, apiKey: String, model: String) async throws -> DetectionResult {
        let endpoint = resolveEndpoint(baseURL)

        // Stage 1: Identity verification
        let stage1 = try await sendProbe(
            endpoint: endpoint, apiKey: apiKey, model: model,
            prompt: SYMBOL_PROMPT, previousAssistantText: nil)

        let stage1Pass = !stage1.responseText.contains("\u{201C}")

        // Stage 2: Knowledge cutoff (only if stage1 passed)
        var stage2: ProbeResult? = nil
        var stage2Pass = false

        if stage1Pass {
            stage2 = try await sendProbe(
                endpoint: endpoint, apiKey: apiKey, model: model,
                prompt: TARIFF_PROMPT, previousAssistantText: stage1.responseText)
            stage2Pass = isTariffAnswerValid(stage2!.responseText)
        }

        return buildChecks(stage1: stage1, stage2: stage2, stage1Pass: stage1Pass, stage2Pass: stage2Pass)
    }

    // MARK: - Endpoint resolution (1:1 from resolveEndpoint)

    private static func resolveEndpoint(_ rawUrl: String) -> String {
        var base = rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        // Strip trailing slashes and known path suffixes
        while base.hasSuffix("/") { base = String(base.dropLast()) }
        let patterns = ["/v1/messages", "/v1/chat/completions", "/chat/completions", "/v1"]
        for p in patterns {
            if base.lowercased().hasSuffix(p.lowercased()) {
                base = String(base.dropLast(p.count))
            }
        }
        while base.hasSuffix("/") { base = String(base.dropLast()) }
        return "\(base)/v1/messages"
    }

    // MARK: - Validation (1:1 from isUnknownResponse + isTariffAnswerValid)

    private static func isUnknownResponse(_ text: String) -> Bool {
        let normalized = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if normalized.isEmpty { return true }
        let compact = normalized.replacingOccurrences(of: "\\s+", with: "", options: .regularExpression)
        if compact.count < 8 { return true }
        let lower = normalized.lowercased()
        if UNKNOWN_PATTERNS.contains(where: { lower.contains($0.lowercased()) }) { return true }
        if REFUSAL_PATTERNS.contains(where: { lower.contains($0.lowercased()) }) { return true }
        return false
    }

    private static func isTariffAnswerValid(_ text: String) -> Bool {
        let normalized = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if isUnknownResponse(normalized) { return false }
        let regex = try? NSRegularExpression(pattern: "\\d+(?:\\.\\d+)?\\s*[%％]?")
        let range = NSRange(normalized.startIndex..., in: normalized)
        return regex?.firstMatch(in: normalized, range: range) != nil
    }

    // MARK: - Score helper (1:1 from statusToScore)

    private static func statusToScore(_ status: CheckStatus, weight: Int) -> Int {
        switch status {
        case .pass: return weight
        case .warning: return Int(round(Double(weight) * 0.5))
        case .fail: return 0
        }
    }

    // MARK: - Send probe (merges server/index.mjs SSE parsing + Index.tsx sendProbe)

    private static func sendProbe(
        endpoint: String, apiKey: String, model: String,
        prompt: String, previousAssistantText: String?
    ) async throws -> ProbeResult {
        guard let url = URL(string: endpoint) else {
            throw NewAPIError.requestFailed("无效的 URL: \(endpoint)")
        }

        var messages: [[String: Any]] = []
        if let prevText = previousAssistantText {
            messages.append(["role": "user", "content": [["type": "text", "text": SYMBOL_PROMPT]]])
            messages.append(["role": "assistant", "content": [["type": "text", "text": prevText.isEmpty ? "(empty)" : prevText]]])
            messages.append(["role": "user", "content": [["type": "text", "text": prompt]]])
        } else {
            messages.append(["role": "user", "content": [["type": "text", "text": prompt]]])
        }

        let body: [String: Any] = [
            "model": model,
            "messages": messages,
            "metadata": ["user_id": CLAUDE_CODE_USER_ID],
            "system": [["type": "text", "text": OFFICIAL_CLAUDE_CODE_SYSTEM_PROMPT]],
            "max_tokens": PROBE_MAX_TOKENS,
            "stream": true,
            "tools": [] as [Any],
            "thinking": ["type": "enabled", "budget_tokens": PROBE_THINKING_BUDGET],
        ]

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        request.setValue("interleaved-thinking-2025-05-14", forHTTPHeaderField: "anthropic-beta")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        request.timeoutInterval = 120

        let startTime = Date()
        let (bytes, response) = try await URLSession.shared.bytes(for: request)

        guard let httpResp = response as? HTTPURLResponse else {
            throw NewAPIError.requestFailed("非 HTTP 响应")
        }
        if httpResp.statusCode < 200 || httpResp.statusCode >= 300 {
            // Read error body
            var errorBody = ""
            for try await line in bytes.lines { errorBody += line }
            throw NewAPIError.requestFailed("HTTP \(httpResp.statusCode): \(errorBody.prefix(300))")
        }

        return try await parseSSEStream(bytes: bytes, startTime: startTime)
    }

    // MARK: - SSE stream parser (1:1 from server/index.mjs handleProbe)

    private static func parseSSEStream(bytes: URLSession.AsyncBytes, startTime: Date) async throws -> ProbeResult {
        var result = ProbeResult()
        var aggregatedText = ""
        var modelName: String? = nil
        var stopReason: String? = nil
        var contentTypesSet = Set<String>()
        var usage: [String: Int] = [:]
        var firstChunkTime: Date? = nil

        for try await line in bytes.lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            guard trimmed.hasPrefix("data:") else { continue }
            let data = trimmed.dropFirst(5).trimmingCharacters(in: .whitespaces)
            if data.isEmpty || data == "[DONE]" { continue }

            if firstChunkTime == nil { firstChunkTime = Date() }

            guard let jsonData = data.data(using: .utf8),
                  let event = try? JSONSerialization.jsonObject(with: jsonData) as? [String: Any],
                  let eventType = event["type"] as? String else { continue }

            switch eventType {
            case "message_start":
                if let message = event["message"] as? [String: Any] {
                    modelName = message["model"] as? String
                    mergeUsage(from: message["usage"], into: &usage)
                }
            case "content_block_start":
                if let block = event["content_block"] as? [String: Any],
                   let blockType = block["type"] as? String {
                    contentTypesSet.insert(blockType)
                }
            case "content_block_delta":
                if let delta = event["delta"] as? [String: Any],
                   let deltaType = delta["type"] as? String {
                    switch deltaType {
                    case "text_delta":
                        if let text = delta["text"] as? String { aggregatedText += text }
                    case "signature_delta":
                        if let sig = delta["signature"] as? String {
                            result.signatureDeltaTotalLength += sig.count
                            result.signatureDeltaCount += 1
                        }
                    case "thinking_delta":
                        contentTypesSet.insert("thinking")
                    default: break
                    }
                }
            case "message_delta":
                mergeUsage(from: event["usage"], into: &usage)
                if let delta = event["delta"] as? [String: Any],
                   let sr = delta["stop_reason"] as? String {
                    stopReason = sr
                }
            default: break
            }
        }

        let endTime = Date()
        let latencyMs = Int(endTime.timeIntervalSince(startTime) * 1000)
        let firstTokenMs = firstChunkTime.map { Int($0.timeIntervalSince(startTime) * 1000) }

        // Build aggregated payload for protocol hints check
        result.responseText = aggregatedText
        result.parseOk = true
        result.latencyMs = latencyMs
        result.firstTokenLatencyMs = firstTokenMs
        result.modelName = modelName
        result.stopReason = stopReason
        result.contentTypes = Array(contentTypesSet)
        result.inputTokens = usage["input_tokens"]
        result.outputTokens = usage["output_tokens"]
        let outTok = result.outputTokens ?? 0
        result.tps = latencyMs > 0 ? Double(outTok) / (Double(latencyMs) / 1000.0) : 0
        result.totalTokens = usage["total_tokens"] ?? ((result.inputTokens ?? 0) + outTok)

        // Protocol hints
        result.protocolHints.hasModel = modelName != nil
        result.protocolHints.hasRole = true // SSE always has role=assistant
        result.protocolHints.hasContentArray = true // We built content array from SSE
        result.protocolHints.hasUsage = !usage.isEmpty
        result.protocolHints.hasStopReason = stopReason != nil

        return result
    }

    private static func mergeUsage(from source: Any?, into usage: inout [String: Int]) {
        guard let dict = source as? [String: Any] else { return }
        for key in ["input_tokens", "output_tokens", "cache_read_input_tokens",
                     "cache_creation_input_tokens", "total_tokens"] {
            if let val = dict[key] as? Int { usage[key] = val }
        }
    }

    // MARK: - Build checks & score (1:1 from Index.tsx buildChecks)

    private static func buildChecks(
        stage1: ProbeResult, stage2: ProbeResult?,
        stage1Pass: Bool, stage2Pass: Bool
    ) -> DetectionResult {
        // Protocol score: 10 hints from both stages
        let protocolHints: [Bool] = [
            stage1.protocolHints.hasModel,
            stage1.protocolHints.hasRole,
            stage1.protocolHints.hasContentArray,
            stage1.protocolHints.hasUsage,
            stage1.protocolHints.hasStopReason,
            stage2?.protocolHints.hasModel ?? false,
            stage2?.protocolHints.hasRole ?? false,
            stage2?.protocolHints.hasContentArray ?? false,
            stage2?.protocolHints.hasUsage ?? false,
            stage2?.protocolHints.hasStopReason ?? false,
        ]
        let protocolScoreRaw = protocolHints.filter { $0 }.count
        let protocolStatus: CheckStatus = protocolScoreRaw >= 8 ? .pass : protocolScoreRaw >= 5 ? .warning : .fail

        // Response structure
        let responseStructureStatus: CheckStatus = stage2 != nil
            ? (stage1.parseOk && stage2!.parseOk ? .pass : .fail)
            : (stage1.parseOk ? .warning : .fail)

        // Knowledge cutoff
        let knowledgeCutoffStatus: CheckStatus = !stage1Pass ? .fail : stage2Pass ? .pass : .fail

        // Identity
        let identityStatus: CheckStatus = stage1Pass ? .pass : .fail

        // Thinking chain
        let thinkingDetected =
            stage1.contentTypes.contains("thinking") ||
            (stage2?.contentTypes.contains("thinking") ?? false) ||
            stage1.responseText.lowercased().contains("thinking") ||
            (stage2?.responseText.lowercased().contains("thinking") ?? false)
        let thinkingStatus: CheckStatus = thinkingDetected ? .pass : .warning

        // Signature
        let signatureLength = stage1.signatureDeltaTotalLength + (stage2?.signatureDeltaTotalLength ?? 0)
        let signatureStatus: CheckStatus = signatureLength >= 100 ? .pass : signatureLength > 0 ? .warning : .fail

        // Output token penalty
        let outputTokenSum = (stage1.outputTokens ?? 0) + (stage2?.outputTokens ?? 0)
        var outputTokenPenalty = 0
        if outputTokenSum > 800 { outputTokenPenalty = 15 }
        else if outputTokenSum > 500 { outputTokenPenalty = 8 }

        // Build check items
        let checks: [CheckItem] = [
            CheckItem(name: "协议合规", status: protocolStatus,
                      detail: protocolStatus == .pass ? "协议结构稳定" : protocolStatus == .warning ? "部分协议字段缺失" : "协议结构异常"),
            CheckItem(name: "响应结构", status: responseStructureStatus,
                      detail: responseStructureStatus == .pass ? "JSON 解析正常" : responseStructureStatus == .warning ? "仅单次探测" : "JSON 解析异常"),
            CheckItem(name: "知识截止", status: knowledgeCutoffStatus,
                      detail: knowledgeCutoffStatus == .pass ? "通过" : "未通过"),
            CheckItem(name: "身份验证", status: identityStatus,
                      detail: identityStatus == .pass ? "身份一致" : "身份不匹配"),
            CheckItem(name: "思维链", status: thinkingStatus,
                      detail: thinkingStatus == .pass ? "检测到思维链" : "未检测到思维链"),
            CheckItem(name: "签名验证", status: signatureStatus,
                      detail: signatureStatus == .pass ? "签名长度正常 (\(signatureLength))" : signatureStatus == .warning ? "签名较短 (\(signatureLength))" : "未检测到签名"),
        ]

        // Weighted score
        let weighted =
            statusToScore(identityStatus, weight: 40) +
            statusToScore(knowledgeCutoffStatus, weight: 30) +
            statusToScore(protocolStatus, weight: 10) +
            statusToScore(responseStructureStatus, weight: 8) +
            statusToScore(thinkingStatus, weight: 6) +
            statusToScore(signatureStatus, weight: 6)

        var score = weighted - outputTokenPenalty
        if !stage1Pass {
            score = min(score, 35)
        } else if !stage2Pass {
            score = min(score, 68)
        }
        score = max(0, min(100, score))

        // Aggregate stats
        let avgLatency = stage2 != nil ? Int(round(Double(stage1.latencyMs + stage2!.latencyMs) / 2.0)) : stage1.latencyMs
        let avgTps = stage2 != nil ? (stage1.tps + stage2!.tps) / 2.0 : stage1.tps
        let inputSum = (stage1.inputTokens ?? 0) + (stage2?.inputTokens ?? 0)
        let totalSum = (stage1.totalTokens ?? 0) + (stage2?.totalTokens ?? 0)

        return DetectionResult(
            score: score, passed: score >= 70, checks: checks,
            latencyMs: avgLatency, tps: avgTps,
            inputTokens: inputSum, outputTokens: outputTokenSum, totalTokens: totalSum)
    }
}
