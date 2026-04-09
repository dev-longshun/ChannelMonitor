import SwiftUI

struct SidebarView: View {
    @Bindable var store: ChannelStore
    let settings: AppSettings
    @State private var showAddProfile = false
    @State private var editingProfile: Profile?
    @State private var newProfileName = ""
    @State private var showSettings = false

    var body: some View {
        List(selection: $store.selectedProfileId) {
            Section("身份") {
                ForEach(store.profiles) { profile in
                    Label(profile.name, systemImage: profile.icon)
                        .tag(profile.id)
                        .contextMenu {
                            Button("编辑") { editingProfile = profile }
                            if store.profiles.count > 1 {
                                Button("删除", role: .destructive) {
                                    store.deleteProfile(profile)
                                }
                            }
                        }
                }
            }
            Section("功能") {
                HStack {
                    Label("上游监控", systemImage: "antenna.radiowaves.left.and.right")
                    Spacer()
                }
                .padding(.vertical, 2).padding(.horizontal, 6)
                .background(!store.showSiteChannels ? Color.accentColor.opacity(0.15) : Color.clear, in: RoundedRectangle(cornerRadius: 6))
                .contentShape(Rectangle())
                .onTapGesture { store.showSiteChannels = false }

                HStack {
                    Label("渠道消耗", systemImage: "chart.bar.fill")
                    Spacer()
                }
                .padding(.vertical, 2).padding(.horizontal, 6)
                .background(store.showSiteChannels ? Color.accentColor.opacity(0.15) : Color.clear, in: RoundedRectangle(cornerRadius: 6))
                .contentShape(Rectangle())
                .onTapGesture { store.showSiteChannels = true }
            }
        }
        .listStyle(.sidebar)
        .navigationSplitViewColumnWidth(min: 150, ideal: 180)
        .safeAreaInset(edge: .bottom) {
            Button { showSettings = true } label: {
                HStack {
                    Image(systemName: "gearshape")
                    Text("设置")
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity)
        }
        .toolbar {
            ToolbarItem {
                Button { showAddProfile = true } label: {
                    Label("添加身份", systemImage: "person.badge.plus")
                }
            }
        }
        .alert("新建身份", isPresented: $showAddProfile) {
            TextField("身份名称", text: $newProfileName)
            Button("取消", role: .cancel) { newProfileName = "" }
            Button("添加") {
                guard !newProfileName.isEmpty else { return }
                store.addProfile(Profile(name: newProfileName))
                newProfileName = ""
            }
        }
        .sheet(item: $editingProfile) { profile in
            ProfileEditView(store: store, profile: profile)
        }
        .sheet(isPresented: $showSettings) {
            SettingsView(settings: settings)
        }
    }
}

struct ProfileEditView: View {
    let store: ChannelStore
    @State var profile: Profile
    @Environment(\.dismiss) private var dismiss

    private let icons = ["person.fill", "briefcase.fill", "building.2.fill", "star.fill"]

    var body: some View {
        VStack(spacing: 16) {
            Form {
                Section("基本信息") {
                    TextField("身份名称", text: $profile.name)
                    Picker("图标", selection: $profile.icon) {
                        ForEach(icons, id: \.self) { icon in
                            Label(icon, systemImage: icon).tag(icon)
                        }
                    }
                }
                Section("站点绑定") {
                    TextField("站点地址", text: Binding(
                        get: { profile.siteURL ?? "" },
                        set: { profile.siteURL = $0.isEmpty ? nil : $0 }
                    ), prompt: Text("https://your-newapi-site.com"))
                    TextField("管理员用户名", text: Binding(
                        get: { profile.siteUsername ?? "" },
                        set: { profile.siteUsername = $0.isEmpty ? nil : $0 }
                    ))
                    SecureField("管理员密码", text: Binding(
                        get: { profile.sitePassword ?? "" },
                        set: { profile.sitePassword = $0.isEmpty ? nil : $0 }
                    ))
                }
            }
            .formStyle(.grouped)

            HStack {
                Button("取消") { dismiss() }.keyboardShortcut(.cancelAction)
                Spacer()
                Button("保存") {
                    store.updateProfile(profile)
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
                .disabled(profile.name.isEmpty)
            }
            .padding(.horizontal)
            .padding(.bottom)
        }
        .frame(width: 320)
    }
}
