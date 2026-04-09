import SwiftUI

@main
struct ChannelMonitorApp: App {
    @State private var store = ChannelStore()
    @State private var settings = AppSettings()
    @State private var refreshTimer: Timer?
    @State private var healthTimer: Timer?

    var body: some Scene {
        WindowGroup {
            NavigationSplitView {
                SidebarView(store: store, settings: settings)
            } detail: {
                if store.showSiteChannels {
                    SiteChannelsView(store: store, settings: settings)
                } else {
                    DashboardView(store: store)
                }
            }
            .frame(minWidth: 900, minHeight: 450)
            .onAppear { store.settings = settings; setupRefreshTimer(); setupHealthTimer() }
            .onChange(of: settings.autoRefreshEnabled) { _, _ in setupRefreshTimer() }
            .onChange(of: settings.autoRefreshIntervalMinutes) { _, _ in setupRefreshTimer() }
            .onChange(of: settings.healthCheckEnabled) { _, _ in setupHealthTimer() }
            .onChange(of: settings.healthCheckIntervalSeconds) { _, _ in setupHealthTimer() }
        }
    }

    private func setupRefreshTimer() {
        refreshTimer?.invalidate()
        refreshTimer = nil
        guard settings.autoRefreshEnabled else { return }
        let interval = TimeInterval(settings.autoRefreshIntervalMinutes * 60)
        refreshTimer = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { _ in
            Task { await store.refreshAll() }
        }
    }

    private func setupHealthTimer() {
        healthTimer?.invalidate()
        healthTimer = nil
        guard settings.healthCheckEnabled else { return }
        let interval = TimeInterval(settings.healthCheckIntervalSeconds)
        healthTimer = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { _ in
            Task { await store.healthCheckAll() }
        }
    }
}
