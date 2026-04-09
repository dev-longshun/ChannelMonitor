import Foundation

struct Channel: Identifiable, Codable {
    var id: UUID = UUID()
    var profileId: UUID = UUID()
    var name: String = ""
    var url: String = ""
    var username: String = ""
    var password: String = ""
    var userId: Int = 0
    var priceCNYPerUSD: Double?
    var apiKey: String?
    var sonnetScore: Int?
    var opusScore: Int?

    // Runtime state (not persisted)
    var quota: Int?
    var lastChecked: Date?
    var error: String?
    var isRefreshing: Bool = false
    var upstreamUsedQuota: Int?
    var upstream24hQuota: Int?
    var isDetectingSonnet: Bool = false
    var isDetectingOpus: Bool = false
    var sonnetError: String? = nil
    var opusError: String? = nil

    // Health check runtime state (per model)
    var sonnetHealth: HealthStatus? = nil
    var sonnetFirstTokenMs: Int? = nil
    var opusHealth: HealthStatus? = nil
    var opusFirstTokenMs: Int? = nil
    var isHealthCheckingSonnet: Bool = false
    var isHealthCheckingOpus: Bool = false
    var sonnetHealthMsg: String? = nil
    var opusHealthMsg: String? = nil

    var balanceUSD: Double? {
        quota.map { Double($0) / 500_000.0 }
    }

    var balanceCNY: Double? {
        guard let usd = balanceUSD, let rate = priceCNYPerUSD else { return nil }
        return usd * rate
    }

    enum CodingKeys: String, CodingKey {
        case id, profileId, name, url, username, password, userId, priceCNYPerUSD, apiKey, sonnetScore, opusScore
    }
}
