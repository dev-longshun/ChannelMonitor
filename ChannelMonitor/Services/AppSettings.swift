import Foundation

@Observable
final class AppSettings {
    var autoRefreshEnabled: Bool = false
    var autoRefreshIntervalMinutes: Int = 5
    var healthCheckEnabled: Bool = false
    var healthCheckIntervalSeconds: Int = 60
    var sellPriceCNYPerUSD: Double = 0.3
    var autoDisableEnabled: Bool = false
    var autoDisableThresholdCNY: Double = 10.0
    var emailNotifyEnabled: Bool = false
    var smtpUsername: String = ""
    var smtpAuthCode: String = ""
    var hiddenSiteCols: Set<String> = ["totalProfit"]

    private let storageDir: URL = {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("ChannelMonitor", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private var fileURL: URL { storageDir.appendingPathComponent("settings.json") }

    init() { load() }

    func load() {
        guard let data = try? Data(contentsOf: fileURL),
              let dict = try? JSONDecoder().decode(SettingsData.self, from: data) else { return }
        autoRefreshEnabled = dict.autoRefreshEnabled
        autoRefreshIntervalMinutes = dict.autoRefreshIntervalMinutes
        healthCheckEnabled = dict.healthCheckEnabled
        healthCheckIntervalSeconds = dict.healthCheckIntervalSeconds
        sellPriceCNYPerUSD = dict.sellPriceCNYPerUSD
        autoDisableEnabled = dict.autoDisableEnabled
        autoDisableThresholdCNY = dict.autoDisableThresholdCNY
        emailNotifyEnabled = dict.emailNotifyEnabled
        smtpUsername = dict.smtpUsername
        smtpAuthCode = dict.smtpAuthCode
        hiddenSiteCols = Set(dict.hiddenSiteCols)
    }

    func save() {
        let data = SettingsData(autoRefreshEnabled: autoRefreshEnabled,
                                autoRefreshIntervalMinutes: autoRefreshIntervalMinutes,
                                healthCheckEnabled: healthCheckEnabled,
                                healthCheckIntervalSeconds: healthCheckIntervalSeconds,
                                sellPriceCNYPerUSD: sellPriceCNYPerUSD,
                                autoDisableEnabled: autoDisableEnabled,
                                autoDisableThresholdCNY: autoDisableThresholdCNY,
                                emailNotifyEnabled: emailNotifyEnabled,
                                smtpUsername: smtpUsername,
                                smtpAuthCode: smtpAuthCode,
                                hiddenSiteCols: Array(hiddenSiteCols))
        guard let encoded = try? JSONEncoder().encode(data) else { return }
        try? encoded.write(to: fileURL, options: .atomic)
    }
}

private struct SettingsData: Codable {
    var autoRefreshEnabled: Bool = false
    var autoRefreshIntervalMinutes: Int = 5
    var healthCheckEnabled: Bool = false
    var healthCheckIntervalSeconds: Int = 60
    var sellPriceCNYPerUSD: Double = 0.3
    var autoDisableEnabled: Bool = false
    var autoDisableThresholdCNY: Double = 10.0
    var emailNotifyEnabled: Bool = false
    var smtpUsername: String = ""
    var smtpAuthCode: String = ""
    var hiddenSiteCols: [String] = ["totalProfit"]

    init(autoRefreshEnabled: Bool = false, autoRefreshIntervalMinutes: Int = 5,
         healthCheckEnabled: Bool = false, healthCheckIntervalSeconds: Int = 60,
         sellPriceCNYPerUSD: Double = 0.3, autoDisableEnabled: Bool = false,
         autoDisableThresholdCNY: Double = 10.0, emailNotifyEnabled: Bool = false,
         smtpUsername: String = "", smtpAuthCode: String = "",
         hiddenSiteCols: [String] = ["totalProfit"]) {
        self.autoRefreshEnabled = autoRefreshEnabled
        self.autoRefreshIntervalMinutes = autoRefreshIntervalMinutes
        self.healthCheckEnabled = healthCheckEnabled
        self.healthCheckIntervalSeconds = healthCheckIntervalSeconds
        self.sellPriceCNYPerUSD = sellPriceCNYPerUSD
        self.autoDisableEnabled = autoDisableEnabled
        self.autoDisableThresholdCNY = autoDisableThresholdCNY
        self.emailNotifyEnabled = emailNotifyEnabled
        self.smtpUsername = smtpUsername
        self.smtpAuthCode = smtpAuthCode
        self.hiddenSiteCols = hiddenSiteCols
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        autoRefreshEnabled = (try? c.decode(Bool.self, forKey: .autoRefreshEnabled)) ?? false
        autoRefreshIntervalMinutes = (try? c.decode(Int.self, forKey: .autoRefreshIntervalMinutes)) ?? 5
        healthCheckEnabled = (try? c.decode(Bool.self, forKey: .healthCheckEnabled)) ?? false
        healthCheckIntervalSeconds = (try? c.decode(Int.self, forKey: .healthCheckIntervalSeconds)) ?? 60
        sellPriceCNYPerUSD = (try? c.decode(Double.self, forKey: .sellPriceCNYPerUSD)) ?? 0.3
        autoDisableEnabled = (try? c.decode(Bool.self, forKey: .autoDisableEnabled)) ?? false
        autoDisableThresholdCNY = (try? c.decode(Double.self, forKey: .autoDisableThresholdCNY)) ?? 10.0
        emailNotifyEnabled = (try? c.decode(Bool.self, forKey: .emailNotifyEnabled)) ?? false
        smtpUsername = (try? c.decode(String.self, forKey: .smtpUsername)) ?? ""
        smtpAuthCode = (try? c.decode(String.self, forKey: .smtpAuthCode)) ?? ""
        hiddenSiteCols = (try? c.decode([String].self, forKey: .hiddenSiteCols)) ?? ["totalProfit"]
    }
}
