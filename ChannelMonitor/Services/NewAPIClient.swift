import Foundation

enum NewAPIError: LocalizedError {
    case loginFailed(String)
    case requestFailed(String)

    var errorDescription: String? {
        switch self {
        case .loginFailed(let msg): return "登录失败: \(msg)"
        case .requestFailed(let msg): return "请求失败: \(msg)"
        }
    }
}

struct LoginResponse: Decodable {
    let success: Bool
    let message: String
    let data: LoginData?

    struct LoginData: Decodable {
        let id: Int
        let username: String
    }
}

struct UserSelfResponse: Decodable {
    let success: Bool
    let message: String
    let data: UserData?

    struct UserData: Decodable {
        let quota: Int
        let used_quota: Int
    }
}

enum NewAPIClient {

    /// Login and return (sessionCookie, userId)
    static func login(baseURL: String, username: String, password: String) async throws -> (String, Int) {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/user/login")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["username": username, "password": password])

        let config = URLSessionConfiguration.ephemeral
        config.httpCookieAcceptPolicy = .always
        let session = URLSession(configuration: config)

        let (data, response) = try await session.data(for: request)
        let loginResp = try JSONDecoder().decode(LoginResponse.self, from: data)

        guard loginResp.success, let userData = loginResp.data else {
            throw NewAPIError.loginFailed(loginResp.message)
        }

        // Extract session cookie
        guard let httpResp = response as? HTTPURLResponse,
              let headerFields = httpResp.allHeaderFields as? [String: String],
              let respURL = httpResp.url else {
            throw NewAPIError.loginFailed("无法获取 Cookie")
        }

        let cookies = HTTPCookie.cookies(withResponseHeaderFields: headerFields, for: respURL)
        guard let sessionCookie = cookies.first(where: { $0.name == "session" })?.value else {
            throw NewAPIError.loginFailed("响应中无 session cookie")
        }

        return (sessionCookie, userData.id)
    }

    /// Fetch quota using session cookie
    static func fetchQuota(baseURL: String, sessionCookie: String, userId: Int) async throws -> Int {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/user/self")!
        var request = URLRequest(url: url)
        request.setValue("session=\(sessionCookie)", forHTTPHeaderField: "Cookie")
        request.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")

        let (data, _) = try await URLSession.shared.data(for: request)
        let resp = try JSONDecoder().decode(UserSelfResponse.self, from: data)

        guard resp.success, let userData = resp.data else {
            throw NewAPIError.requestFailed(resp.message)
        }

        return userData.quota
    }

    /// Fetch channel list (admin API)
    static func fetchChannels(baseURL: String, sessionCookie: String, userId: Int) async throws -> [[String: Any]] {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/channel/?p=0&page_size=100")!
        var request = URLRequest(url: url)
        request.setValue("session=\(sessionCookie)", forHTTPHeaderField: "Cookie")
        request.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")

        let (data, _) = try await URLSession.shared.data(for: request)
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let success = json["success"] as? Bool, success,
              let dataObj = json["data"] as? [String: Any],
              let items = dataObj["items"] as? [[String: Any]] else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "未知错误"
            throw NewAPIError.requestFailed(msg)
        }
        return items
    }

    /// Fetch admin log stat for a specific channel in time range
    static func fetchChannelStat(baseURL: String, sessionCookie: String, userId: Int,
                                  channelId: Int, startTimestamp: Int, endTimestamp: Int) async throws -> Int {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/log/stat?channel=\(channelId)&start_timestamp=\(startTimestamp)&end_timestamp=\(endTimestamp)")!
        var request = URLRequest(url: url)
        request.setValue("session=\(sessionCookie)", forHTTPHeaderField: "Cookie")
        request.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")

        let (data, _) = try await URLSession.shared.data(for: request)
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let success = json["success"] as? Bool, success,
              let dataObj = json["data"] as? [String: Any],
              let quota = dataObj["quota"] as? Int else {
            return 0
        }
        return quota
    }

    /// Fetch user log stat for time range (regular user API)
    static func fetchUserStat(baseURL: String, sessionCookie: String, userId: Int,
                               startTimestamp: Int, endTimestamp: Int) async throws -> Int {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/log/self/stat?start_timestamp=\(startTimestamp)&end_timestamp=\(endTimestamp)")!
        var request = URLRequest(url: url)
        request.setValue("session=\(sessionCookie)", forHTTPHeaderField: "Cookie")
        request.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")

        let (data, _) = try await URLSession.shared.data(for: request)
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let success = json["success"] as? Bool, success,
              let dataObj = json["data"] as? [String: Any],
              let quota = dataObj["quota"] as? Int else {
            return 0
        }
        return quota
    }

    /// Update channel status (admin API). status: 1=enabled, 2=disabled
    static func updateChannelStatus(baseURL: String, sessionCookie: String, userId: Int,
                                     channelId: Int, status: Int) async throws {
        let url = URL(string: "\(baseURL.trimmingSuffix("/"))/api/channel/")!
        var request = URLRequest(url: url)
        request.httpMethod = "PUT"
        request.setValue("session=\(sessionCookie)", forHTTPHeaderField: "Cookie")
        request.setValue("\(userId)", forHTTPHeaderField: "New-Api-User")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["id": channelId, "status": status])

        let (data, _) = try await URLSession.shared.data(for: request)
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let success = json["success"] as? Bool, success else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "未知错误"
            throw NewAPIError.requestFailed(msg)
        }
    }
}

private extension String {
    func trimmingSuffix(_ suffix: String) -> String {
        if hasSuffix(suffix) { return String(dropLast(suffix.count)) }
        return self
    }
}
