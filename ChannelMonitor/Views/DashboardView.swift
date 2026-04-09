import SwiftUI

struct DashboardView: View {
    @Bindable var store: ChannelStore
    @State private var showAddSheet = false
    @State private var editingChannel: Channel?
    @State private var selectedID: Channel.ID?
    @State private var apiKeyPromptChannel: Channel?
    @State private var apiKeyPromptModel: String = ""
    @State private var apiKeyInput: String = ""

    var body: some View {
        VStack(spacing: 0) {
            if store.currentChannels.isEmpty {
                ContentUnavailableView("暂无渠道", systemImage: "antenna.radiowaves.left.and.right",
                    description: Text("点击右上角 + 添加上游渠道"))
            } else {
                channelTable
            }
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                HStack(spacing: 8) {
                    Button { Task { await store.refreshAll() } } label: {
                        Label("刷新余额", systemImage: "arrow.clockwise")
                    }
                    Button { Task { await store.detectAllModels() } } label: {
                        Label("全部检测", systemImage: "shield.checkered")
                    }
                    Button { Task { await store.healthCheckAll() } } label: {
                        Label("健康检测", systemImage: "heart.text.square")
                    }
                    Button { showAddSheet = true } label: {
                        Label("添加渠道", systemImage: "plus")
                    }
                }
            }
        }
        .sheet(isPresented: $showAddSheet) {
            ChannelFormView(store: store, mode: .add)
        }
        .sheet(item: $editingChannel) { channel in
            ChannelFormView(store: store, mode: .edit(channel))
        }
        .alert("输入 API Key", isPresented: .init(
            get: { apiKeyPromptChannel != nil },
            set: { if !$0 { apiKeyPromptChannel = nil } }
        )) {
            SecureField("sk-...", text: $apiKeyInput)
            Button("取消", role: .cancel) { apiKeyInput = "" }
            Button("确认并检测") { saveKeyAndDetect() }
        } message: {
            Text("该渠道尚未配置 API Key，请输入后开始检测")
        }
        .navigationTitle(store.currentProfile?.name ?? "渠道监控")
    }

    private var channelTable: some View {
        Table(store.currentChannels, selection: $selectedID) {
            TableColumn("渠道名称") { ch in
                Text(ch.name).fontWeight(.medium)
            }.width(min: 80, ideal: 140)

            TableColumn("上线") { ch in
                siteStatusToggle(for: ch)
            }.width(min: 40, ideal: 50)

            TableColumn("余额($)") { ch in
                if ch.isRefreshing {
                    ProgressView().controlSize(.small)
                } else if let usd = ch.balanceUSD {
                    Text(String(format: "$%.2f", usd))
                        .foregroundStyle(usd < 10 ? .red : .primary)
                        .monospacedDigit()
                } else {
                    Text("--").foregroundStyle(.tertiary)
                }
            }.width(min: 70, ideal: 90)

            TableColumn("余额(¥)") { ch in
                if let cny = ch.balanceCNY {
                    Text(String(format: "¥%.2f", cny)).monospacedDigit()
                } else {
                    Text("--").foregroundStyle(.tertiary)
                }
            }.width(min: 70, ideal: 90)

            TableColumn("买入价(¥/$)") { ch in
                if let price = ch.priceCNYPerUSD {
                    Text(String(format: "%.2f", price)).monospacedDigit()
                } else {
                    Text("--").foregroundStyle(.tertiary)
                }
            }.width(min: 60, ideal: 70)

            TableColumn("上次刷新") { ch in
                if let date = ch.lastChecked {
                    Text(Self.timeFormatter.string(from: date))
                        .monospacedDigit().foregroundStyle(.secondary)
                } else {
                    Text("--").foregroundStyle(.tertiary)
                }
            }.width(min: 60, ideal: 80)

            TableColumn("Sonnet") { ch in
                detectButton(ch: ch, model: "claude-sonnet-4-6", score: ch.sonnetScore, isDetecting: ch.isDetectingSonnet, error: ch.sonnetError)
            }.width(min: 60, ideal: 75)

            TableColumn("Opus") { ch in
                detectButton(ch: ch, model: "claude-opus-4-6", score: ch.opusScore, isDetecting: ch.isDetectingOpus, error: ch.opusError)
            }.width(min: 60, ideal: 75)

            TableColumn("Sonnet 健康") { ch in
                healthCell(ch: ch, model: "claude-sonnet-4-6", status: ch.sonnetHealth, firstTokenMs: ch.sonnetFirstTokenMs, isChecking: ch.isHealthCheckingSonnet, msg: ch.sonnetHealthMsg)
            }.width(min: 70, ideal: 90)

            TableColumn("Opus 健康") { ch in
                healthCell(ch: ch, model: "claude-opus-4-6", status: ch.opusHealth, firstTokenMs: ch.opusFirstTokenMs, isChecking: ch.isHealthCheckingOpus, msg: ch.opusHealthMsg)
            }.width(min: 70, ideal: 90)
        }
        .contextMenu(forSelectionType: Channel.ID.self) { ids in
            if let id = ids.first, let ch = store.channels.first(where: { $0.id == id }) {
                Button("刷新") { Task { await store.refresh(ch) } }
                Button("编辑") { editingChannel = ch }
                Divider()
                Button("删除", role: .destructive) { store.delete(ch) }
            }
        } primaryAction: { ids in
            if let id = ids.first, let ch = store.channels.first(where: { $0.id == id }) {
                editingChannel = ch
            }
        }
    }

    private static let timeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        return f
    }()

    private func detectButton(ch: Channel, model: String, score: Int?, isDetecting: Bool, error: String?) -> some View {
        Button { startDetect(ch: ch, model: model) } label: {
            if isDetecting {
                ProgressView().controlSize(.small)
            } else if let s = score {
                Text("\(s)")
                    .monospacedDigit()
                    .foregroundStyle(s >= 70 ? .green : .red)
                    .fontWeight(.medium)
            } else if error != nil {
                Image(systemName: "exclamationmark.triangle.fill")
                    .foregroundStyle(.orange)
            } else {
                Image(systemName: "play.circle")
                    .foregroundStyle(.blue)
            }
        }
        .buttonStyle(.plain)
        .disabled(isDetecting)
        .help(error ?? (score != nil ? "点击重新检测" : ch.apiKey == nil ? "请先配置 API Key" : "点击检测纯度"))
    }

    private func healthCell(ch: Channel, model: String, status: HealthStatus?, firstTokenMs: Int?, isChecking: Bool, msg: String?) -> some View {
        Button {
            if let key = ch.apiKey, !key.isEmpty {
                Task { await store.healthCheck(ch, model: model) }
            }
        } label: {
            if isChecking {
                ProgressView().controlSize(.small)
            } else if let s = status, let ms = firstTokenMs {
                Text("\(ms)ms")
                    .monospacedDigit().font(.caption)
                    .foregroundStyle(s == .operational ? .green : s == .degraded ? .orange : .red)
            } else if let s = status {
                Image(systemName: s == .error || s == .failed ? "xmark.circle.fill" : "exclamationmark.triangle.fill")
                    .foregroundStyle(.red)
            } else {
                Image(systemName: "heart.circle").foregroundStyle(.tertiary)
            }
        }
        .buttonStyle(.plain)
        .disabled(isChecking || ch.apiKey == nil || (ch.apiKey?.isEmpty ?? true))
        .help(msg ?? (ch.apiKey == nil ? "请先配置 API Key" : "点击检测"))
    }

    private func startDetect(ch: Channel, model: String) {
        if let key = ch.apiKey, !key.isEmpty {
            Task { await store.detectModel(ch, model: model) }
        } else {
            apiKeyPromptChannel = ch
            apiKeyPromptModel = model
            apiKeyInput = ""
        }
    }

    private func saveKeyAndDetect() {
        guard let ch = apiKeyPromptChannel, !apiKeyInput.isEmpty else { return }
        if let idx = store.channels.firstIndex(where: { $0.id == ch.id }) {
            store.channels[idx].apiKey = apiKeyInput
            store.saveChannels()
            let updated = store.channels[idx]
            Task { await store.detectModel(updated, model: apiKeyPromptModel) }
        }
        apiKeyInput = ""
        apiKeyPromptChannel = nil
    }

    private func linkedSiteChannel(for ch: Channel) -> SiteChannel? {
        store.currentSiteChannels.first { $0.linkedChannelId == ch.id }
    }

    private func siteStatusToggle(for ch: Channel) -> some View {
        Group {
            if let sc = linkedSiteChannel(for: ch) {
                Toggle("", isOn: Binding(
                    get: { sc.isEnabled },
                    set: { _ in Task { await store.toggleSiteChannelStatus(sc) } }
                ))
                .toggleStyle(.switch)
                .controlSize(.mini)
                .help(sc.isEnabled ? "点击禁用" : "点击启用")
            } else {
                Text("--").foregroundStyle(.tertiary)
                    .help("未关联站点渠道")
            }
        }
    }
}
