import SwiftUI

struct DetectionView: View {
    let channel: Channel
    let store: ChannelStore
    @Environment(\.dismiss) private var dismiss

    @State private var apiKey = ""
    @State private var selectedModel = "claude-sonnet-4-6"
    @State private var isScanning = false
    @State private var result: DetectionResult?
    @State private var errorMessage: String?

    private let models = ["claude-sonnet-4-6", "claude-opus-4-6"]

    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("模型纯度检测").font(.headline)
                    Text(channel.name).foregroundStyle(.secondary)
                }
                Spacer()
                Button { dismiss() } label: {
                    Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                }.buttonStyle(.plain)
            }
            .padding()

            Divider()

            if let result {
                resultView(result)
            } else {
                configView
            }
        }
        .frame(width: 480, height: 500)
        .onAppear { apiKey = channel.apiKey ?? "" }
    }

    private var configView: some View {
        VStack(spacing: 16) {
            Form {
                TextField("API Key", text: $apiKey, prompt: Text("sk-..."))
                Picker("模型", selection: $selectedModel) {
                    ForEach(models, id: \.self) { Text($0) }
                }
            }
            .formStyle(.grouped)

            if isScanning {
                VStack(spacing: 8) {
                    ProgressView().controlSize(.large)
                    Text("正在检测...").foregroundStyle(.secondary)
                }
                .padding()
            }

            if let err = errorMessage {
                Text(err).foregroundStyle(.red).font(.caption).padding(.horizontal)
            }

            Spacer()

            HStack {
                Button("取消") { dismiss() }.keyboardShortcut(.cancelAction)
                Spacer()
                Button("开始检测") { startDetection() }
                    .keyboardShortcut(.defaultAction)
                    .disabled(apiKey.isEmpty || isScanning)
            }
            .padding()
        }
    }

    private func resultView(_ detectionResult: DetectionResult) -> some View {
        ScrollView {
            VStack(spacing: 16) {
                // Score gauge
                ZStack {
                    Circle()
                        .stroke(detectionResult.passed ? Color.green.opacity(0.2) : Color.red.opacity(0.2), lineWidth: 12)
                        .frame(width: 100, height: 100)
                    Circle()
                        .trim(from: 0, to: Double(detectionResult.score) / 100.0)
                        .stroke(detectionResult.passed ? Color.green : Color.red, style: StrokeStyle(lineWidth: 12, lineCap: .round))
                        .frame(width: 100, height: 100)
                        .rotationEffect(.degrees(-90))
                    VStack(spacing: 2) {
                        Text("\(detectionResult.score)").font(.system(size: 28, weight: .bold)).monospacedDigit()
                        Text(detectionResult.passed ? "PASS" : "FAIL")
                            .font(.caption).fontWeight(.semibold)
                            .foregroundStyle(detectionResult.passed ? .green : .red)
                    }
                }
                .padding(.top, 8)

                // Stats
                HStack(spacing: 24) {
                    statItem("延迟", "\(detectionResult.latencyMs)ms")
                    statItem("TPS", String(format: "%.1f", detectionResult.tps))
                    statItem("输入", "\(detectionResult.inputTokens)")
                    statItem("输出", "\(detectionResult.outputTokens)")
                }
                .font(.caption).foregroundStyle(.secondary)

                Divider()

                // Check items
                VStack(spacing: 8) {
                    ForEach(detectionResult.checks) { check in
                        HStack {
                            Image(systemName: check.status == .pass ? "checkmark.circle.fill" :
                                    check.status == .warning ? "exclamationmark.triangle.fill" : "xmark.circle.fill")
                                .foregroundStyle(check.status == .pass ? .green : check.status == .warning ? .orange : .red)
                            Text(check.name).fontWeight(.medium)
                            Spacer()
                            Text(check.detail).foregroundStyle(.secondary).font(.caption)
                        }
                        .padding(.horizontal)
                    }
                }

                Spacer()

                HStack {
                    Button("重新检测") { self.result = nil; errorMessage = nil }
                    Spacer()
                    Button("关闭") { dismiss() }.keyboardShortcut(.defaultAction)
                }
                .padding()
            }
        }
    }

    private func statItem(_ label: String, _ value: String) -> some View {
        VStack(spacing: 2) {
            Text(value).monospacedDigit().fontWeight(.medium)
            Text(label)
        }
    }

    private func startDetection() {
        isScanning = true
        errorMessage = nil
        Task {
            do {
                let r = try await ModelDetector.detect(
                    baseURL: channel.url, apiKey: apiKey, model: selectedModel)
                await MainActor.run {
                    result = r
                    isScanning = false
                    // Save score back to channel
                    if let idx = store.channels.firstIndex(where: { $0.id == channel.id }) {
                        if selectedModel.contains("sonnet") {
                            store.channels[idx].sonnetScore = r.score
                        } else {
                            store.channels[idx].opusScore = r.score
                        }
                        store.saveChannels()
                    }
                }
            } catch {
                await MainActor.run { errorMessage = error.localizedDescription; isScanning = false }
            }
        }
    }
}
