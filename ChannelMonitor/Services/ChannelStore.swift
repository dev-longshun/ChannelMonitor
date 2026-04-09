import Foundation
import SwiftUI

@MainActor @Observable
final class ChannelStore {
    var profiles: [Profile] = []
    var channels: [Channel] = []
    var siteChannels: [SiteChannel] = []
    var selectedProfileId: UUID?
    var showSiteChannels: Bool = false
    var isFetchingSiteChannels: Bool = false
    var settings: AppSettings?

    var currentChannels: [Channel] {
        guard let pid = selectedProfileId else { return [] }
        return channels.filter { $0.profileId == pid }
    }

    var currentSiteChannels: [SiteChannel] {
        guard let pid = selectedProfileId else { return [] }
        return siteChannels.filter { $0.profileId == pid }
    }

    var currentProfile: Profile? {
        profiles.first { $0.id == selectedProfileId }
    }

    private let storageDir: URL = {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("ChannelMonitor", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private var profilesURL: URL { storageDir.appendingPathComponent("profiles.json") }
    private var channelsURL: URL { storageDir.appendingPathComponent("channels.json") }
    private var siteChannelsURL: URL { storageDir.appendingPathComponent("site_channels.json") }

    init() {
        load()
        if profiles.isEmpty {
            let defaultProfile = Profile(name: "默认身份", icon: "person.fill")
            profiles.append(defaultProfile)
            selectedProfileId = defaultProfile.id
            saveProfiles()
        }
        if selectedProfileId == nil {
            selectedProfileId = profiles.first?.id
        }
    }

    // MARK: - Persistence

    func load() {
        if let data = try? Data(contentsOf: profilesURL),
           let decoded = try? JSONDecoder().decode([Profile].self, from: data) {
            profiles = decoded
        }
        if let data = try? Data(contentsOf: channelsURL),
           let decoded = try? JSONDecoder().decode([Channel].self, from: data) {
            channels = decoded
        }
        if let data = try? Data(contentsOf: siteChannelsURL),
           let decoded = try? JSONDecoder().decode([SiteChannel].self, from: data) {
            siteChannels = decoded
        }
    }

    func saveProfiles() {
        guard let data = try? JSONEncoder().encode(profiles) else { return }
        try? data.write(to: profilesURL, options: .atomic)
    }

    func saveChannels() {
        guard let data = try? JSONEncoder().encode(channels) else { return }
        try? data.write(to: channelsURL, options: .atomic)
    }

    // MARK: - Profile CRUD

    func addProfile(_ profile: Profile) {
        profiles.append(profile)
        selectedProfileId = profile.id
        saveProfiles()
    }

    func updateProfile(_ profile: Profile) {
        guard let idx = profiles.firstIndex(where: { $0.id == profile.id }) else { return }
        profiles[idx] = profile
        saveProfiles()
    }

    func deleteProfile(_ profile: Profile) {
        channels.removeAll { $0.profileId == profile.id }
        profiles.removeAll { $0.id == profile.id }
        if selectedProfileId == profile.id {
            selectedProfileId = profiles.first?.id
        }
        saveProfiles()
        saveChannels()
    }

    // MARK: - Channel CRUD

    func add(_ channel: Channel) {
        var ch = channel
        if let pid = selectedProfileId { ch.profileId = pid }
        channels.append(ch)
        saveChannels()
    }

    func update(_ channel: Channel) {
        guard let idx = channels.firstIndex(where: { $0.id == channel.id }) else { return }
        let quota = channels[idx].quota
        let lastChecked = channels[idx].lastChecked
        let error = channels[idx].error
        channels[idx] = channel
        channels[idx].quota = quota
        channels[idx].lastChecked = lastChecked
        channels[idx].error = error
        saveChannels()
    }

    func delete(_ channel: Channel) {
        channels.removeAll { $0.id == channel.id }
        saveChannels()
    }

    // MARK: - Refresh

    func refresh(_ channel: Channel) async {
        guard let idx = channels.firstIndex(where: { $0.id == channel.id }) else { return }
        channels[idx].isRefreshing = true
        channels[idx].error = nil

        do {
            let (cookie, userId) = try await NewAPIClient.login(
                baseURL: channel.url, username: channel.username, password: channel.password)
            let resolvedUserId = channel.userId > 0 ? channel.userId : userId
            let quota = try await NewAPIClient.fetchQuota(
                baseURL: channel.url, sessionCookie: cookie, userId: resolvedUserId)

            if let idx = channels.firstIndex(where: { $0.id == channel.id }) {
                channels[idx].quota = quota
                channels[idx].userId = resolvedUserId
                channels[idx].lastChecked = Date()
                channels[idx].isRefreshing = false
                channels[idx].error = nil
                saveChannels()

                // Auto-disable check
                await checkAutoDisable(for: channels[idx])
            }
        } catch {
            if let idx = channels.firstIndex(where: { $0.id == channel.id }) {
                channels[idx].error = error.localizedDescription
                channels[idx].isRefreshing = false
            }
        }
    }

    func refreshAll() async {
        await withTaskGroup(of: Void.self) { group in
            for channel in currentChannels {
                group.addTask { await self.refresh(channel) }
            }
        }
    }

    /// If balance in CNY is below threshold, auto-disable the linked site channel
    private func checkAutoDisable(for channel: Channel) async {
        guard let settings, settings.autoDisableEnabled else { return }
        guard let balanceCNY = channel.balanceCNY else { return }

        if balanceCNY < settings.autoDisableThresholdCNY {
            // Find linked site channel that is currently enabled
            if let sc = currentSiteChannels.first(where: { $0.linkedChannelId == channel.id && $0.isEnabled }) {
                await toggleSiteChannelStatus(sc)

                // Send email notification
                await sendDisableNotification(channel: channel, balanceCNY: balanceCNY)
            }
        }
    }

    private func sendDisableNotification(channel: Channel, balanceCNY: Double) async {
        guard let settings,
              settings.emailNotifyEnabled,
              !settings.smtpUsername.isEmpty,
              !settings.smtpAuthCode.isEmpty else { return }

        let config = EmailService.Config(
            smtpHost: "smtp.qq.com",
            smtpPort: 465,
            username: settings.smtpUsername,
            authCode: settings.smtpAuthCode,
            toAddress: settings.smtpUsername
        )

        let subject = "【ChannelMonitor】渠道已自动禁用"
        let body = """
        渠道名称: \(channel.name)
        当前余额: ¥\(String(format: "%.2f", balanceCNY))
        禁用阈值: ¥\(String(format: "%.2f", settings.autoDisableThresholdCNY))
        时间: \(Date().formatted())

        该渠道因余额不足已被自动禁用，请及时充值。
        """

        do {
            try await EmailService.send(config: config, subject: subject, body: body)
        } catch {
            print("[EmailService] 发送通知失败: \(error.localizedDescription)")
        }
    }

    func detectModel(_ channel: Channel, model: String) async {
        guard let idx = channels.firstIndex(where: { $0.id == channel.id }) else { return }
        let isSonnet = model.contains("sonnet")
        if isSonnet {
            channels[idx].isDetectingSonnet = true
            channels[idx].sonnetError = nil
        } else {
            channels[idx].isDetectingOpus = true
            channels[idx].opusError = nil
        }

        guard let key = channel.apiKey, !key.isEmpty else { return }

        do {
            let result = try await ModelDetector.detect(baseURL: channel.url, apiKey: key, model: model)
            if let idx = channels.firstIndex(where: { $0.id == channel.id }) {
                if isSonnet {
                    channels[idx].sonnetScore = result.score
                    channels[idx].sonnetError = nil
                    channels[idx].isDetectingSonnet = false
                } else {
                    channels[idx].opusScore = result.score
                    channels[idx].opusError = nil
                    channels[idx].isDetectingOpus = false
                }
                saveChannels()
            }
        } catch {
            if let idx = channels.firstIndex(where: { $0.id == channel.id }) {
                let msg = error.localizedDescription
                if isSonnet {
                    channels[idx].sonnetError = msg
                    channels[idx].sonnetScore = nil
                    channels[idx].isDetectingSonnet = false
                } else {
                    channels[idx].opusError = msg
                    channels[idx].opusScore = nil
                    channels[idx].isDetectingOpus = false
                }
                saveChannels()
            }
        }
    }

    func detectAllModels() async {
        await withTaskGroup(of: Void.self) { group in
            for channel in currentChannels {
                guard let key = channel.apiKey, !key.isEmpty else { continue }
                group.addTask { await self.detectModel(channel, model: "claude-sonnet-4-6") }
                group.addTask { await self.detectModel(channel, model: "claude-opus-4-6") }
            }
        }
    }

    // MARK: - Health Check

    func healthCheck(_ channel: Channel, model: String) async {
        guard let idx = channels.firstIndex(where: { $0.id == channel.id }) else { return }
        guard let key = channel.apiKey, !key.isEmpty else { return }
        let isSonnet = model.contains("sonnet")

        if isSonnet { channels[idx].isHealthCheckingSonnet = true }
        else { channels[idx].isHealthCheckingOpus = true }

        let result = await HealthChecker.check(baseURL: channel.url, apiKey: key, model: model)

        if let idx = channels.firstIndex(where: { $0.id == channel.id }) {
            if isSonnet {
                channels[idx].sonnetHealth = result.status
                channels[idx].sonnetFirstTokenMs = result.firstTokenMs
                channels[idx].sonnetHealthMsg = result.message
                channels[idx].isHealthCheckingSonnet = false
            } else {
                channels[idx].opusHealth = result.status
                channels[idx].opusFirstTokenMs = result.firstTokenMs
                channels[idx].opusHealthMsg = result.message
                channels[idx].isHealthCheckingOpus = false
            }
        }
    }

    func healthCheckAll() async {
        await withTaskGroup(of: Void.self) { group in
            for channel in currentChannels {
                guard let key = channel.apiKey, !key.isEmpty else { continue }
                group.addTask { await self.healthCheck(channel, model: "claude-sonnet-4-6") }
                group.addTask { await self.healthCheck(channel, model: "claude-opus-4-6") }
            }
        }
    }

    // MARK: - Site Channels

    func saveSiteChannels() {
        guard let data = try? JSONEncoder().encode(siteChannels) else { return }
        try? data.write(to: siteChannelsURL, options: .atomic)
    }

    func fetchSiteChannels() async {
        guard let profile = currentProfile,
              let siteURL = profile.siteURL, !siteURL.isEmpty,
              let username = profile.siteUsername, !username.isEmpty,
              let password = profile.sitePassword, !password.isEmpty else { return }

        isFetchingSiteChannels = true
        defer { isFetchingSiteChannels = false }

        do {
            let (cookie, userId) = try await NewAPIClient.login(
                baseURL: siteURL, username: username, password: password)
            let items = try await NewAPIClient.fetchChannels(
                baseURL: siteURL, sessionCookie: cookie, userId: userId)

            let pid = profile.id
            // Preserve existing linkedChannelId
            let existingLinks = Dictionary(uniqueKeysWithValues:
                siteChannels.filter { $0.profileId == pid }.compactMap { ch in
                    ch.linkedChannelId.map { (ch.id, $0) }
                })

            // Remove old entries for this profile
            siteChannels.removeAll { $0.profileId == pid }

            for item in items {
                guard let id = item["id"] as? Int else { continue }
                let sc = SiteChannel(
                    id: id,
                    profileId: pid,
                    name: item["name"] as? String ?? "",
                    baseURL: item["base_url"] as? String ?? "",
                    status: item["status"] as? Int ?? 0,
                    models: item["models"] as? String ?? "",
                    group: item["group"] as? String ?? "",
                    usedQuota: item["used_quota"] as? Int ?? 0,
                    todayUsedQuota: item["today_used_quota"] as? Int ?? 0,
                    linkedChannelId: existingLinks[id])
                siteChannels.append(sc)
            }
            saveSiteChannels()

            // Fetch rolling 24h stats per channel (admin API)
            let now = Int(Date().timeIntervalSince1970)
            let dayAgo = now - 86400
            let channelIds = siteChannels.filter { $0.profileId == pid }.map { $0.id }

            struct StatResult { let channelId: Int; let quota: Int }
            let stats = await withTaskGroup(of: StatResult?.self, returning: [StatResult].self) { group in
                for chId in channelIds {
                    group.addTask {
                        let q = try? await NewAPIClient.fetchChannelStat(
                            baseURL: siteURL, sessionCookie: cookie, userId: userId,
                            channelId: chId, startTimestamp: dayAgo, endTimestamp: now)
                        return q.map { StatResult(channelId: chId, quota: $0) }
                    }
                }
                var collected: [StatResult] = []
                for await r in group { if let r { collected.append(r) } }
                return collected
            }
            for s in stats {
                if let idx = siteChannels.firstIndex(where: { $0.id == s.channelId && $0.profileId == pid }) {
                    siteChannels[idx].rolling24hQuota = s.quota
                }
            }
            saveSiteChannels()

            // Fetch upstream stats for linked channels
            await fetchUpstreamStats()
        } catch {
            // silently fail for now
        }
    }

    func fetchUpstreamStats() async {
        let now = Int(Date().timeIntervalSince1970)
        let dayAgo = now - 86400

        // Collect channel info needed for network calls
        struct FetchJob { let linkedId: UUID; let url: String; let username: String; let password: String }
        var jobs: [FetchJob] = []
        for sc in currentSiteChannels {
            guard let linkedId = sc.linkedChannelId,
                  let channel = channels.first(where: { $0.id == linkedId }),
                  !channel.url.isEmpty, !channel.username.isEmpty, !channel.password.isEmpty else { continue }
            jobs.append(FetchJob(linkedId: linkedId, url: channel.url, username: channel.username, password: channel.password))
        }

        struct FetchResult { let linkedId: UUID; let usedQuota: Int; let dayQuota: Int }

        let results = await withTaskGroup(of: FetchResult?.self, returning: [FetchResult].self) { group in
            for job in jobs {
                group.addTask {
                    do {
                        let (cookie, userId) = try await NewAPIClient.login(
                            baseURL: job.url, username: job.username, password: job.password)
                        let dayQuota = try await NewAPIClient.fetchUserStat(
                            baseURL: job.url, sessionCookie: cookie, userId: userId,
                            startTimestamp: dayAgo, endTimestamp: now)

                        let userSelfURL = URL(string: "\(job.url.trimmingCharacters(in: CharacterSet(charactersIn: "/")))/api/user/self")!
                        var req = URLRequest(url: userSelfURL)
                        req.setValue("session=\(cookie)", forHTTPHeaderField: "Cookie")
                        req.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")
                        let (data, _) = try await URLSession.shared.data(for: req)
                        var usedQuota = 0
                        if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                           let d = json["data"] as? [String: Any],
                           let uq = d["used_quota"] as? Int {
                            usedQuota = uq
                        }
                        return FetchResult(linkedId: job.linkedId, usedQuota: usedQuota, dayQuota: dayQuota)
                    } catch {
                        return nil
                    }
                }
            }
            var collected: [FetchResult] = []
            for await r in group { if let r { collected.append(r) } }
            return collected
        }

        // Write back on MainActor
        for r in results {
            if let idx = channels.firstIndex(where: { $0.id == r.linkedId }) {
                channels[idx].upstreamUsedQuota = r.usedQuota
                channels[idx].upstream24hQuota = r.dayQuota
            }
        }
    }

    func linkSiteChannel(siteChannelId: Int, to channelId: UUID?) {
        guard let idx = siteChannels.firstIndex(where: { $0.id == siteChannelId }) else { return }
        siteChannels[idx].linkedChannelId = channelId
        saveSiteChannels()
    }

    func toggleSiteChannelStatus(_ siteChannel: SiteChannel) async {
        guard let profile = currentProfile,
              let siteURL = profile.siteURL, !siteURL.isEmpty,
              let username = profile.siteUsername,
              let password = profile.sitePassword else { return }

        let newStatus = siteChannel.isEnabled ? 2 : 1
        do {
            let (cookie, userId) = try await NewAPIClient.login(
                baseURL: siteURL, username: username, password: password)
            try await NewAPIClient.updateChannelStatus(
                baseURL: siteURL, sessionCookie: cookie, userId: userId,
                channelId: siteChannel.id, status: newStatus)

            if let idx = siteChannels.firstIndex(where: { $0.id == siteChannel.id && $0.profileId == siteChannel.profileId }) {
                siteChannels[idx].status = newStatus
                saveSiteChannels()
            }
        } catch {
            // silently fail
        }
    }
}
