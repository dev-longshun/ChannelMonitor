import SwiftUI

// Column visibility keys
enum SiteCol: String, CaseIterable, Identifiable {
    case name = "渠道名称"
    case myUsed = "我方消耗($)"
    case upUsed = "上游消耗($)"
    case totalProfit = "总利润(¥)"
    case totalROI = "总ROI"
    case day24My = "24h我方($)"
    case day24Up = "24h上游($)"
    case day24Profit = "24h利润(¥)"
    case day24ROI = "24hROI"
    case link = "关联"

    var id: String { rawValue }
    var key: String { String(describing: self) }  // e.g. "totalProfit"
}

struct SiteChannelsView: View {
    @Bindable var store: ChannelStore
    let settings: AppSettings

    var body: some View {
        VStack(spacing: 0) {
            if !hasSiteConfig {
                ContentUnavailableView("未绑定站点", systemImage: "server.rack",
                    description: Text("请先在身份设置中绑定 NewAPI 站点"))
            } else if store.currentSiteChannels.isEmpty && !store.isFetchingSiteChannels {
                ContentUnavailableView("暂无渠道数据", systemImage: "tray",
                    description: Text("点击右上角刷新拉取渠道列表"))
            } else if store.currentSiteChannels.isEmpty && store.isFetchingSiteChannels {
                VStack(spacing: 12) {
                    ProgressView().controlSize(.large)
                    Text("正在拉取渠道数据...").foregroundStyle(.secondary)
                }
            } else {
                siteList
                if store.isFetchingSiteChannels {
                    HStack(spacing: 6) {
                        ProgressView().controlSize(.small)
                        Text("正在刷新...").font(.caption).foregroundStyle(.secondary)
                    }.padding(.vertical, 4)
                }
            }
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                HStack(spacing: 8) {
                    Menu {
                        ForEach(SiteCol.allCases) { col in
                            Toggle(col.rawValue, isOn: Binding(
                                get: { !settings.hiddenSiteCols.contains(col.key) },
                                set: {
                                    if $0 { settings.hiddenSiteCols.remove(col.key) }
                                    else { settings.hiddenSiteCols.insert(col.key) }
                                    settings.save()
                                }
                            ))
                        }
                    } label: {
                        Label("显示列", systemImage: "line.3.horizontal.decrease.circle")
                    }
                    Button {
                        Task { await store.fetchSiteChannels() }
                    } label: {
                        if store.isFetchingSiteChannels {
                            ProgressView().controlSize(.small)
                        } else {
                            Label("刷新渠道", systemImage: "arrow.clockwise")
                        }
                    }
                    .disabled(!hasSiteConfig || store.isFetchingSiteChannels)
                }
            }
        }
        .navigationTitle("渠道消耗")
    }

    private var hasSiteConfig: Bool {
        guard let p = store.currentProfile else { return false }
        return !(p.siteURL ?? "").isEmpty
    }

    private func show(_ col: SiteCol) -> Bool { !settings.hiddenSiteCols.contains(col.key) }

    private var siteList: some View {
        VStack(spacing: 0) {
            // Header
            HStack(spacing: 0) {
                ForEach(SiteCol.allCases.filter { show($0) }) { col in
                    Text(col.rawValue).font(.caption).fontWeight(.semibold).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 4)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(.bar)

            Divider()

            List(store.currentSiteChannels) { ch in
                HStack(spacing: 0) {
                    if show(.name) { cellName(ch).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.myUsed) { cellText(String(format: "$%.2f", ch.usedUSD)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.upUsed) { cellUpstream(ch).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.totalProfit) { cellProfit(totalProfit(for: ch)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.totalROI) { cellROI(totalROI(for: ch)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.day24My) { cellText(String(format: "$%.2f", ch.rolling24hUSD), dim: ch.rolling24hUSD == 0).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.day24Up) { cellDay24Up(ch).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.day24Profit) { cellProfit(dayProfit(for: ch)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.day24ROI) { cellROI(dayROI(for: ch)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                    if show(.link) { linkPicker(siteChannel: ch).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4) }
                }
            }
            .listStyle(.plain)
        }
    }

    // MARK: - Cell views

    private func cellName(_ ch: SiteChannel) -> some View {
        HStack(spacing: 4) {
            Circle().fill(ch.isEnabled ? .green : .red).frame(width: 8, height: 8)
            Text(ch.name).fontWeight(.medium).lineLimit(1)
        }
    }

    private func cellText(_ text: String, dim: Bool = false) -> some View {
        Text(text).monospacedDigit().foregroundStyle(dim ? .tertiary : .primary)
    }

    private func cellUpstream(_ ch: SiteChannel) -> some View {
        Group {
            if let linked = linkedChannel(for: ch), let uq = linked.upstreamUsedQuota {
                Text(String(format: "$%.2f", Double(uq) / 500_000.0)).monospacedDigit()
            } else {
                Text("--").foregroundStyle(.tertiary)
            }
        }
    }

    private func cellDay24Up(_ ch: SiteChannel) -> some View {
        Group {
            if let linked = linkedChannel(for: ch), let dq = linked.upstream24hQuota {
                Text(String(format: "$%.2f", Double(dq) / 500_000.0)).monospacedDigit()
            } else {
                Text("--").foregroundStyle(.tertiary)
            }
        }
    }

    private func cellProfit(_ profit: Double?) -> some View {
        Group {
            if let p = profit {
                Text(String(format: "¥%.2f", p)).monospacedDigit()
                    .foregroundStyle(p >= 0 ? .green : .red)
            } else {
                Text("--").foregroundStyle(.tertiary)
            }
        }
    }

    private func cellROI(_ roi: Double?) -> some View {
        Group {
            if let r = roi {
                let pct = (r - 1.0) * 100
                Text(String(format: "%+.1f%%", pct)).monospacedDigit()
                    .foregroundStyle(pct >= 0 ? .green : .red)
            } else {
                Text("--").foregroundStyle(.tertiary)
            }
        }
    }

    // MARK: - ROI Helpers

    private func linkedChannel(for sc: SiteChannel) -> Channel? {
        guard let lid = sc.linkedChannelId else { return nil }
        return store.channels.first { $0.id == lid }
    }

    private func totalProfit(for sc: SiteChannel) -> Double? {
        guard let ch = linkedChannel(for: sc), let uq = ch.upstreamUsedQuota,
              let buyPrice = ch.priceCNYPerUSD else { return nil }
        let revenue = sc.usedUSD * settings.sellPriceCNYPerUSD
        let cost = (Double(uq) / 500_000.0) * buyPrice
        return revenue - cost
    }

    private func totalROI(for sc: SiteChannel) -> Double? {
        guard let ch = linkedChannel(for: sc), let uq = ch.upstreamUsedQuota,
              let buyPrice = ch.priceCNYPerUSD else { return nil }
        let revenue = sc.usedUSD * settings.sellPriceCNYPerUSD
        let cost = (Double(uq) / 500_000.0) * buyPrice
        guard cost > 0 else { return nil }
        return revenue / cost
    }

    private func dayProfit(for sc: SiteChannel) -> Double? {
        guard let ch = linkedChannel(for: sc), let dq = ch.upstream24hQuota,
              let buyPrice = ch.priceCNYPerUSD else { return nil }
        let revenue = sc.rolling24hUSD * settings.sellPriceCNYPerUSD
        let cost = (Double(dq) / 500_000.0) * buyPrice
        return revenue - cost
    }

    private func dayROI(for sc: SiteChannel) -> Double? {
        guard let ch = linkedChannel(for: sc), let dq = ch.upstream24hQuota,
              let buyPrice = ch.priceCNYPerUSD else { return nil }
        let revenue = sc.rolling24hUSD * settings.sellPriceCNYPerUSD
        let cost = (Double(dq) / 500_000.0) * buyPrice
        guard cost > 0 else { return nil }
        return revenue / cost
    }

    private func linkPicker(siteChannel: SiteChannel) -> some View {
        Picker("", selection: Binding<UUID?>(
            get: { siteChannel.linkedChannelId },
            set: { store.linkSiteChannel(siteChannelId: siteChannel.id, to: $0) }
        )) {
            Text("未关联").tag(nil as UUID?)
            ForEach(store.currentChannels) { ch in
                Text(ch.name).tag(ch.id as UUID?)
            }
        }
        .labelsHidden()
    }
}
