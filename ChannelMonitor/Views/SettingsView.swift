import SwiftUI

struct SettingsView: View {
    @Bindable var settings: AppSettings
    @Environment(\.dismiss) private var dismiss

    @State private var isSendingTest = false
    @State private var testResult: String?

    private let intervalOptions = [1, 2, 5, 10, 15, 30, 60]
    private let healthIntervalOptions = [60, 120, 300, 600]

    var body: some View {
        VStack(spacing: 0) {
            Form {
                Section("余额自动刷新") {
                    Toggle("启用自动刷新", isOn: $settings.autoRefreshEnabled)
                    Picker("刷新间隔", selection: $settings.autoRefreshIntervalMinutes) {
                        ForEach(intervalOptions, id: \.self) { min in
                            Text(min < 60 ? "\(min) 分钟" : "1 小时").tag(min)
                        }
                    }
                    .disabled(!settings.autoRefreshEnabled)
                }

                Section("余额不足自动禁用") {
                    Toggle("启用自动禁用", isOn: $settings.autoDisableEnabled)
                    HStack {
                        Text("阈值 (¥)")
                        Spacer()
                        TextField("", value: $settings.autoDisableThresholdCNY, format: .number)
                            .frame(width: 80)
                            .multilineTextAlignment(.trailing)
                    }
                    .disabled(!settings.autoDisableEnabled)
                    Text("当上游渠道人民币余额低于此值时，自动禁用对应站点渠道")
                        .font(.caption).foregroundStyle(.secondary)
                }

                Section("邮件通知") {
                    Toggle("禁用时发送邮件提醒", isOn: $settings.emailNotifyEnabled)
                    TextField("QQ 邮箱", text: $settings.smtpUsername)
                        .disabled(!settings.emailNotifyEnabled)
                    SecureField("SMTP 授权码", text: $settings.smtpAuthCode)
                        .disabled(!settings.emailNotifyEnabled)
                    HStack {
                        Button(action: sendTestEmail) {
                            if isSendingTest {
                                ProgressView().controlSize(.small)
                            } else {
                                Text("发送测试邮件")
                            }
                        }
                        .disabled(!settings.emailNotifyEnabled || settings.smtpUsername.isEmpty
                                  || settings.smtpAuthCode.isEmpty || isSendingTest)

                        if let testResult {
                            Text(testResult)
                                .font(.caption)
                                .foregroundStyle(testResult.contains("成功") ? .green : .red)
                        }
                    }
                    Text("渠道因余额不足被自动禁用时，发送邮件提醒到该邮箱")
                        .font(.caption).foregroundStyle(.secondary)
                }

                Section("健康检测自动轮询") {
                    Toggle("启用自动轮询", isOn: $settings.healthCheckEnabled)
                    Picker("轮询间隔", selection: $settings.healthCheckIntervalSeconds) {
                        ForEach(healthIntervalOptions, id: \.self) { sec in
                            Text(sec < 120 ? "\(sec) 秒" : "\(sec / 60) 分钟").tag(sec)
                        }
                    }
                    .disabled(!settings.healthCheckEnabled)
                }

                Section("定价") {
                    HStack {
                        Text("卖出价 (¥/$)")
                        Spacer()
                        TextField("", value: $settings.sellPriceCNYPerUSD, format: .number)
                            .frame(width: 80)
                            .multilineTextAlignment(.trailing)
                    }
                }
            }
            .formStyle(.grouped)
            .onChange(of: settings.autoRefreshEnabled) { _, _ in settings.save() }
            .onChange(of: settings.autoRefreshIntervalMinutes) { _, _ in settings.save() }
            .onChange(of: settings.autoDisableEnabled) { _, _ in settings.save() }
            .onChange(of: settings.autoDisableThresholdCNY) { _, _ in settings.save() }
            .onChange(of: settings.healthCheckEnabled) { _, _ in settings.save() }
            .onChange(of: settings.healthCheckIntervalSeconds) { _, _ in settings.save() }
            .onChange(of: settings.sellPriceCNYPerUSD) { _, _ in settings.save() }
            .onChange(of: settings.emailNotifyEnabled) { _, _ in settings.save() }
            .onChange(of: settings.smtpUsername) { _, _ in settings.save() }
            .onChange(of: settings.smtpAuthCode) { _, _ in settings.save() }

            Spacer()

            HStack {
                Spacer()
                Button("完成") { dismiss() }.keyboardShortcut(.defaultAction)
            }
            .padding()
        }
        .frame(width: 400, height: 680)
    }

    private func sendTestEmail() {
        isSendingTest = true
        testResult = nil
        Task {
            let config = EmailService.Config(
                smtpHost: "smtp.qq.com",
                smtpPort: 465,
                username: settings.smtpUsername,
                authCode: settings.smtpAuthCode,
                toAddress: settings.smtpUsername
            )
            do {
                try await EmailService.send(
                    config: config,
                    subject: "【ChannelMonitor】测试邮件",
                    body: "这是一封测试邮件，说明邮件通知功能配置正确。\n\n发送时间: \(Date().formatted())"
                )
                testResult = "发送成功"
            } catch {
                testResult = error.localizedDescription
            }
            isSendingTest = false
        }
    }
}
