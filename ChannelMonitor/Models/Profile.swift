import Foundation

struct Profile: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var name: String = ""
    var icon: String = "person.fill"
    var siteURL: String?
    var siteUsername: String?
    var sitePassword: String?
}
