import Foundation

struct ProbeResult {
    var responseText: String = ""
    var parseOk: Bool = false
    var latencyMs: Int = 0
    var firstTokenLatencyMs: Int? = nil
    var tps: Double = 0
    var inputTokens: Int? = nil
    var outputTokens: Int? = nil
    var totalTokens: Int? = nil
    var signatureDeltaTotalLength: Int = 0
    var signatureDeltaCount: Int = 0
    var contentTypes: [String] = []
    var protocolHints: ProtocolHints = ProtocolHints()
    var modelName: String? = nil
    var stopReason: String? = nil
}

struct ProtocolHints {
    var hasModel: Bool = false
    var hasRole: Bool = false
    var hasContentArray: Bool = false
    var hasUsage: Bool = false
    var hasStopReason: Bool = false
}

enum CheckStatus: String {
    case pass, warning, fail
}

struct CheckItem: Identifiable {
    let id = UUID()
    let name: String
    let status: CheckStatus
    let detail: String
}

struct DetectionResult {
    let score: Int
    let passed: Bool
    let checks: [CheckItem]
    let latencyMs: Int
    let tps: Double
    let inputTokens: Int
    let outputTokens: Int
    let totalTokens: Int
}
