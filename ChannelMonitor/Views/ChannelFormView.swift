import SwiftUI

enum ChannelFormMode: Identifiable {
    case add
    case edit(Channel)

    var id: String {
        switch self {
        case .add: return "add"
        case .edit(let ch): return ch.id.uuidString
        }
    }
}

struct ChannelFormView: View {
    let store: ChannelStore
    let mode: ChannelFormMode
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var url = ""
    @State private var username = ""
    @State private var password = ""
    @State private var userId = ""
    @State private var priceCNYPerUSD = ""
    @State private var apiKey = ""

    private var isEditing: Bool {
        if case .edit = mode { return true }
        return false
    }

    var body: some View {
        VStack(spacing: 0) {
            Form {
                TextField("渠道名称", text: $name)
                TextField("站点地址", text: $url, prompt: Text("https://api.example.com"))
                TextField("用户名", text: $username)
                SecureField("密码", text: $password)
                TextField("User ID (可选，登录后自动获取)", text: $userId)
                TextField("API Key (可选，用于模型检测)", text: $apiKey, prompt: Text("sk-..."))
                TextField("买入价 ¥/$ (可选)", text: $priceCNYPerUSD, prompt: Text("7.30"))
            }
            .formStyle(.grouped)
            .padding()

            Divider()
            HStack {
                Button("取消") { dismiss() }.keyboardShortcut(.cancelAction)
                Spacer()
                Button(isEditing ? "保存" : "添加") { save() }
                    .keyboardShortcut(.defaultAction)
                    .disabled(name.isEmpty || url.isEmpty || username.isEmpty || password.isEmpty)
            }
            .padding()
        }
        .frame(width: 420)
        .onAppear { populateIfEditing() }
    }
    private func populateIfEditing() {
        if case .edit(let ch) = mode {
            name = ch.name
            url = ch.url
            username = ch.username
            password = ch.password
            userId = ch.userId > 0 ? "\(ch.userId)" : ""
            apiKey = ch.apiKey ?? ""
            priceCNYPerUSD = ch.priceCNYPerUSD.map { String(format: "%.2f", $0) } ?? ""
        }
    }

    private func save() {
        var channel: Channel
        if case .edit(let existing) = mode {
            channel = existing
        } else {
            channel = Channel()
        }
        channel.name = name
        channel.url = url
        channel.username = username
        channel.password = password
        channel.userId = Int(userId) ?? 0
        channel.apiKey = apiKey.isEmpty ? nil : apiKey
        channel.priceCNYPerUSD = Double(priceCNYPerUSD)

        if isEditing {
            store.update(channel)
        } else {
            store.add(channel)
        }
        dismiss()
    }
}
