// braino-mcp: a small local MCP server, so an assistant on this Mac can add things to Braino.
// It speaks JSON-RPC over standard input and output, one message per line, and uses no network.
// It can add. It cannot change, finish or delete, and only reads the list if the person allows it.
import Foundation

let versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
var client = "Assistant"

struct Refusal: Error { let message: String }

// ---------- what assistants are told
func text(_ description: String, _ extra: [String: Any] = [:]) -> [String: Any] {
    ["type": "string", "description": description].merging(extra) { $1 }
}
let title = text("A short action in plain words, such as “Call the dentist”. Leave the day out of it.", ["maxLength": 500])
let taskSchema: [String: Any] = [
    "type": "object", "required": ["title"], "additionalProperties": false,
    "properties": [
        "title": title,
        "day": text("When to do it: YYYY-MM-DD, or “someday”. Without one, a task lands in Today and a goal’s step has no day."),
        "due": text("A real deadline as YYYY-MM-DD, only if there is one."),
        "category": text("One category, only if the person uses it.", ["maxLength": 40]),
        "note": text("Details the person needs, if any.", ["maxLength": 2000]),
    ],
]
func tool(_ name: String, _ label: String, _ description: String, _ properties: [String: Any], required: [String], reads: Bool = false) -> [String: Any] {
    ["name": name, "title": label, "description": description,
     "inputSchema": ["type": "object", "properties": properties, "required": required, "additionalProperties": false] as [String: Any],
     "annotations": ["readOnlyHint": reads, "destructiveHint": false, "idempotentHint": reads, "openWorldHint": false]]
}
let tools = [
    tool("add_tasks", "Add tasks",
         "Add small tasks to Braino, the person’s to-do app. They appear right away and the person can undo them. Add only what was asked for.",
         ["tasks": ["type": "array", "minItems": 1, "maxItems": 50, "items": taskSchema] as [String: Any],
          "goal": text("The exact title of an existing goal, to add these as its steps.")], required: ["tasks"]),
    tool("add_goal", "Add a goal",
         "Add one goal for a quarter or a year to Braino, with a few small steps if they help.",
         ["title": text("The goal in a few words, such as “Run a 10k”.", ["maxLength": 200]),
          "when": text("A quarter such as 2027-Q1, or a year such as 2027. Without one it is this quarter."),
          "steps": ["type": "array", "maxItems": 20, "items": taskSchema] as [String: Any]], required: ["title"]),
    tool("see_list", "See the list",
         "Read the person’s open tasks and goals. It only works if they switched this on in Braino.", [:], required: [], reads: true),
]

// ---------- reading what an assistant sends
func line(_ value: Any?, _ limit: Int) -> String? {
    guard let value = value as? String else { return nil }
    let words = value.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    return words.isEmpty ? nil : String(words.prefix(limit))
}
func day(_ value: Any?, _ name: String) throws -> String? {
    guard let value = line(value, 40) else { return nil }
    guard let date = DesktopBridge.date(value) else { throw Refusal(message: "“\(value)” is not a \(name) Braino can read. Use YYYY-MM-DD.") }
    return DesktopBridge.day(date)
}
func readTask(_ value: Any) throws -> [String: Any] {
    guard let body = value as? [String: Any], let title = line(body["title"], 500) else { throw Refusal(message: "Every task needs a title.") }
    var item: [String: Any] = ["title": title]
    if line(body["day"], 40)?.lowercased() == "someday" { item["plan"] = "someday" }
    else { item["date"] = try day(body["day"], "day") }
    item["dueDate"] = try day(body["due"], "due date")
    item["bucket"] = line(body["category"], 40)
    if let note = body["note"] as? String, !note.isEmpty { item["notes"] = String(note.prefix(2000)) }
    return item
}
func currentPeriods() -> (quarter: String, year: String) {
    let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: Date())
    return ("\(parts.year!)-Q\((parts.month! - 1) / 3 + 1)", "\(parts.year!)")
}

func call(_ name: String, _ input: [String: Any]) throws -> String {
    switch name {
    case "add_tasks":
        guard let list = input["tasks"] as? [Any], !list.isEmpty, list.count <= 50 else { throw Refusal(message: "Send between 1 and 50 tasks.") }
        var items = try list.map(readTask)
        if let goal = line(input["goal"], 200) { for index in items.indices { items[index]["of"] = goal } }
        try Inbox().leave(items, from: client)
        return items.count == 1 ? "Added “\(items[0]["title"]!)” to Braino." : "Added \(items.count) tasks to Braino."
    case "add_goal":
        guard let title = line(input["title"], 200) else { throw Refusal(message: "A goal needs a title.") }
        let now = currentPeriods(), when = line(input["when"], 7) ?? now.quarter
        guard when.range(of: "^[0-9]{4}(-Q[1-4])?$", options: .regularExpression) != nil else { throw Refusal(message: "Use a quarter such as \(now.quarter), or a year such as \(now.year).") }
        guard when >= (when.count == 4 ? now.year : now.quarter) else { throw Refusal(message: "\(when) is already over. This quarter is \(now.quarter).") }
        let steps = try (input["steps"] as? [Any] ?? []).prefix(20).map(readTask)
        try Inbox().leave([["title": title, "goal": true, "when": when, "steps": steps]], from: client)
        return "Added the goal “\(title)” for \(when) to Braino" + (steps.isEmpty ? "." : ", with \(steps.count) step\(steps.count == 1 ? "" : "s").")
    case "see_list": return try seeList()
    default: throw Refusal(message: "Braino has no tool called \(name).")
    }
}
func seeList() throws -> String {
    let store = TaskStore()
    guard store.setup["seen"] as? Bool == true else {
        throw Refusal(message: "The person has not allowed this. They can switch on “Let it see my list” in Braino, under Make it yours, then Ask an assistant. Adding still works.")
    }
    guard store.problem == nil else { throw Refusal(message: "Braino’s list could not be read.") }
    let goals = store.goals.compactMap { $0 as? [String: Any] }.filter { $0["won"] as? Bool != true }
    let names = Dictionary(goals.compactMap { g in (g["id"] as? String).map { ($0, g["title"] as? String ?? "") } }, uniquingKeysWith: { first, _ in first })
    let tasks: [[String: Any]] = store.tasks.filter { !$0.completed }.map { task in
        var row: [String: Any] = ["title": task.title]
        row["day"] = task.scheduled.map(DesktopBridge.day); row["due"] = task.dueDate.map(DesktopBridge.day)
        row["category"] = task.bucket; row["goal"] = task.goal.flatMap { names[$0] }
        if !task.notes.isEmpty { row["note"] = task.notes }
        return row
    }
    let list: [String: Any] = ["today": DesktopBridge.day(Date()), "tasks": tasks,
                               "goals": goals.map { ["title": $0["title"] ?? "", "when": $0["when"] ?? ""] }]
    return String(decoding: try JSONSerialization.data(withJSONObject: list, options: [.sortedKeys]), as: UTF8.self)
}

/// The name people know the assistant by.
func friendlyName(_ info: [String: Any]?) -> String {
    let name = line(info?["title"] ?? info?["name"], 40) ?? "Assistant", low = ((info?["name"] as? String ?? "") + name).lowercased()
    if low.contains("claude") { return "Claude" }
    if low.contains("cursor") { return "Cursor" }
    if ["openai", "chatgpt", "codex"].contains(where: low.contains) { return "ChatGPT" }
    return name
}

// ---------- the conversation
func send(_ message: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: message.merging(["jsonrpc": "2.0"]) { $1 }) else { return }
    FileHandle.standardOutput.write(data + Data("\n".utf8))
}
func refuse(_ id: Any, _ code: Int, _ message: String) { send(["id": id, "error": ["code": code, "message": message] as [String: Any]]) }

while let input = readLine() {
    if input.allSatisfy(\.isWhitespace) { continue }
    guard let message = try? JSONSerialization.jsonObject(with: Data(input.utf8)) else { refuse(NSNull(), -32700, "Not valid JSON."); continue }
    guard let body = message as? [String: Any], let method = body["method"] as? String else { refuse(NSNull(), -32600, "Not a request."); continue }
    guard let id = body["id"] else { continue } // A notification needs no answer.
    let params = body["params"] as? [String: Any] ?? [:]
    switch method {
    case "initialize":
        client = friendlyName(params["clientInfo"] as? [String: Any])
        try? Inbox().sayHello(from: client)
        let asked = params["protocolVersion"] as? String ?? ""
        send(["id": id, "result": [
            "protocolVersion": versions.contains(asked) ? asked : versions[0],
            "capabilities": ["tools": [String: Any]()],
            "serverInfo": ["name": "braino", "title": "Braino", "version": "1"],
            "instructions": "Braino is a small to-do app on this Mac. Keep titles short, and add only what the person asked for.",
        ] as [String: Any]])
    case "ping": send(["id": id, "result": [String: Any]()])
    case "tools/list": send(["id": id, "result": ["tools": tools]])
    case "tools/call":
        var answer: String, failed = false
        do { answer = try call(params["name"] as? String ?? "", params["arguments"] as? [String: Any] ?? [:]) }
        catch let refusal as Refusal { answer = refusal.message; failed = true }
        catch { answer = "Braino couldn’t save that: \(error.localizedDescription)"; failed = true }
        send(["id": id, "result": ["content": [["type": "text", "text": answer]], "isError": failed] as [String: Any]])
    default: refuse(id, -32601, "Braino does not know \(method).")
    }
}
