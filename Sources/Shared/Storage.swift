// What is on disk, shared by the app and its assistant helper. Foundation only.
import Foundation

struct TaskItem: Codable, Identifiable {
    var id = UUID()
    var title: String
    var notes = ""
    var today = false // Legacy flag, migrated on load.
    var completed = false
    var created = Date()
    var scheduled: Date? = nil
    var completedAt: Date? = nil
    var dueDate: Date? = nil
    var bucket: String? = nil
    // Added with goals. Files from earlier versions do not have these.
    var goal: String? = nil
    var plan: String? = nil
    var source: String? = nil
    /// The planned and due days as `yyyy-MM-dd`. A moment in time would turn into the day before
    /// when someone travels west. The two dates above are still written for earlier versions.
    var day: String? = nil
    var due: String? = nil
}

enum BrainoFiles {
    /// `~/Library/Application Support/Braino`, or a folder a test chose.
    static var folder: URL {
        if let test = ProcessInfo.processInfo.environment["BRAINO_TEST_DATA_DIR"] { return URL(fileURLWithPath: test) }
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Braino")
    }
    static func write(_ data: Data, to url: URL) throws {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url, options: .atomic)
    }
}

final class TaskStore {
    private(set) var tasks: [TaskItem] = []
    private(set) var categories: [String] = []
    private(set) var goals: [Any] = []
    private(set) var setup: [String: Any] = [:]
    /// Set when something on disk could not be read. Nothing is written over it then.
    private(set) var problem: String?
    let folder: URL
    var isNew: Bool { !FileManager.default.fileExists(atPath: file("tasks").path) }

    init(folder: URL = BrainoFiles.folder) {
        self.folder = folder
        do {
            if let data = try read("tasks") { tasks = try JSONDecoder().decode([TaskItem].self, from: data) }
            if let data = try read("goals") {
                guard let list = try JSONSerialization.jsonObject(with: data) as? [Any] else { throw CocoaError(.fileReadCorruptFile) }
                goals = list
            }
        } catch { problem = "Couldn’t read your tasks: \(error.localizedDescription)" }
        // These only hold choices, so a damaged file means starting from the usual ones.
        categories = (try? read("categories")).flatMap { $0 }.flatMap { try? JSONDecoder().decode([String].self, from: $0) } ?? []
        setup = (try? read("setup")).flatMap { $0 }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
        for index in tasks.indices where tasks[index].today {
            if tasks[index].scheduled == nil { tasks[index].scheduled = Calendar.current.startOfDay(for: Date()) }
            tasks[index].today = false
        }
        for index in tasks.indices {
            if tasks[index].day == nil { tasks[index].day = tasks[index].scheduled.map(DesktopBridge.day) }
            if tasks[index].due == nil { tasks[index].due = tasks[index].dueDate.map(DesktopBridge.day) }
        }
    }
    private func file(_ name: String) -> URL { folder.appendingPathComponent(name + ".json") }
    private func read(_ name: String) throws -> Data? {
        FileManager.default.fileExists(atPath: file(name).path) ? try Data(contentsOf: file(name)) : nil
    }
    private func write(_ data: Data, _ name: String) throws {
        guard problem == nil else { throw CocoaError(.fileWriteNoPermission) }
        try BrainoFiles.write(data, to: file(name))
    }
    func save(tasks next: [TaskItem]) throws {
        let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        try write(encoder.encode(next), "tasks")
        tasks = next
    }
    func save(categories next: [String]) throws {
        try write(JSONEncoder().encode(next), "categories")
        categories = next
    }
    /// Goals and setup belong to the interface. The app keeps them as they are.
    func save(_ name: String, _ value: Any) throws {
        guard ["goals", "setup"].contains(name), JSONSerialization.isValidJSONObject(value) else { throw CocoaError(.fileWriteUnknown) }
        try write(JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys]), name)
        if name == "goals" { goals = value as? [Any] ?? [] } else { setup = value as? [String: Any] ?? [:] }
    }
}

/// Turns saved tasks into what the interface works with, and back.
enum DesktopBridge {
    enum Failure: Error { case invalidTask }
    static let dayFormat: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX"); format.dateFormat = "yyyy-MM-dd"; format.isLenient = false
        return format
    }()
    static func day(_ date: Date) -> String { dayFormat.string(from: date) }
    static func date(_ value: Any?) -> Date? { (value as? String).flatMap(dayFormat.date(from:)) }
    static func text(_ value: Any?) -> String? { (value as? String).flatMap { $0.isEmpty ? nil : $0 } }
    static func optional(_ value: String?) -> Any { if let value { return value }; return NSNull() }
    static func timestamp(_ value: Any?) -> Date? {
        guard let value = value as? String else { return nil }
        let precise = ISO8601DateFormatter(); precise.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return precise.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }
    static func state(_ store: TaskStore) -> [String: Any] {
        let iso = ISO8601DateFormatter()
        let rows: [[String: Any]] = store.tasks.map { task in
            ["id": task.id.uuidString, "title": task.title, "notes": task.notes,
             "date": optional(task.day), "dueDate": optional(task.due),
             "bucket": task.bucket ?? "", "completed": task.completed,
             "completedAt": optional(task.completedAt.map(iso.string(from:))),
             "goal": optional(task.goal), "plan": optional(task.plan), "source": optional(task.source)]
        }
        return ["tasks": rows, "goals": store.goals, "setup": store.setup, "categories": store.categories,
                "readOnly": store.problem != nil, "error": store.problem ?? ""]
    }
    static func tasks(_ rows: [[String: Any]], existing: [TaskItem]) throws -> [TaskItem] {
        var seen = Set<UUID>()
        let known = Dictionary(existing.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return try rows.map { row in
            guard let id = (row["id"] as? String).flatMap(UUID.init(uuidString:)), seen.insert(id).inserted,
                  let title = row["title"] as? String, let notes = row["notes"] as? String else { throw Failure.invalidTask }
            var task = known[id] ?? TaskItem(id: id, title: title)
            task.title = title; task.notes = notes; task.today = false
            task.scheduled = date(row["date"]); task.dueDate = date(row["dueDate"])
            task.day = task.scheduled.map(day); task.due = task.dueDate.map(day)
            task.bucket = text(row["bucket"])
            task.goal = text(row["goal"]); task.plan = text(row["plan"]); task.source = text(row["source"])
            task.completed = row["completed"] as? Bool == true; task.completedAt = timestamp(row["completedAt"])
            return task
        }
    }
}

/// Where the assistant helper leaves things for the app. Each delivery is one small file, so it
/// arrives whole, and waits its turn when Braino is not running.
struct Inbox {
    let folder: URL
    init(in data: URL = BrainoFiles.folder) { folder = data.appendingPathComponent("inbox") }

    func leave(_ items: [[String: Any]], from who: String) throws {
        // Names sort by time, so things land in the order they were sent.
        let name = String(format: "%018.0f-", Date().timeIntervalSince1970 * 1_000_000) + UUID().uuidString
        try write(["who": who, "items": items], name)
    }
    /// Lets the app show that an assistant is connected.
    func sayHello(from who: String) throws {
        let safe = String(who.unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
        try write(["who": who, "hello": true], "hello-" + safe)
    }
    private func write(_ value: [String: Any], _ name: String) throws {
        try BrainoFiles.write(JSONSerialization.data(withJSONObject: value), to: folder.appendingPathComponent(name + ".json"))
    }
    struct Delivery { let file: URL, who: String, items: [[String: Any]], hello: Bool }
    func waiting() -> [Delivery] {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }.compactMap { file in
            guard let data = try? Data(contentsOf: file), let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let who = body["who"] as? String else { return nil }
            let items = (body["items"] as? [[String: Any]] ?? []).filter { $0["title"] is String }
            return Delivery(file: file, who: who, items: items, hello: body["hello"] as? Bool == true)
        }
    }
}
