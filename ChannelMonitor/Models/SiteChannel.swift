import Foundation

struct SiteChannel: Identifiable, Codable {
    var id: Int
    var profileId: UUID
    var name: String
    var baseURL: String
    var status: Int
    var models: String
    var group: String
    var usedQuota: Int
    var todayUsedQuota: Int
    var rolling24hQuota: Int
    var linkedChannelId: UUID?

    var usedUSD: Double { Double(usedQuota) / 500_000.0 }
    var todayUsedUSD: Double { Double(todayUsedQuota) / 500_000.0 }
    var rolling24hUSD: Double { Double(rolling24hQuota) / 500_000.0 }
    var isEnabled: Bool { status == 1 }

    init(id: Int, profileId: UUID, name: String, baseURL: String, status: Int,
         models: String, group: String, usedQuota: Int, todayUsedQuota: Int,
         rolling24hQuota: Int = 0, linkedChannelId: UUID? = nil) {
        self.id = id; self.profileId = profileId; self.name = name
        self.baseURL = baseURL; self.status = status; self.models = models
        self.group = group; self.usedQuota = usedQuota
        self.todayUsedQuota = todayUsedQuota
        self.rolling24hQuota = rolling24hQuota
        self.linkedChannelId = linkedChannelId
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(Int.self, forKey: .id)
        profileId = try c.decode(UUID.self, forKey: .profileId)
        name = try c.decode(String.self, forKey: .name)
        baseURL = try c.decode(String.self, forKey: .baseURL)
        status = try c.decode(Int.self, forKey: .status)
        models = try c.decode(String.self, forKey: .models)
        group = try c.decode(String.self, forKey: .group)
        usedQuota = try c.decode(Int.self, forKey: .usedQuota)
        todayUsedQuota = try c.decode(Int.self, forKey: .todayUsedQuota)
        rolling24hQuota = try c.decodeIfPresent(Int.self, forKey: .rolling24hQuota) ?? 0
        linkedChannelId = try c.decodeIfPresent(UUID.self, forKey: .linkedChannelId)
    }
}
