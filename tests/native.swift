// Compiled together with Sources/Shared/Storage.swift. Runs in a folder of its own.
import Foundation

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
try? FileManager.default.removeItem(at: folder)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
func check(_ passed: Bool, _ what: String, line: Int = #line) {
    guard passed else { print("Failed at line \(line): \(what)"); exit(1) }
}
func write(_ text: String, _ name: String) throws { try Data(text.utf8).write(to: folder.appendingPathComponent(name)) }

// A new person, then a list from an earlier version.
check(TaskStore(folder: folder).isNew, "an empty folder is a new person")
let id = UUID()
try write(#"[{"id":"\#(id.uuidString)","title":"Legacy","notes":"Keep","today":true,"completed":false,"created":0}]"#, "tasks.json")
let store = TaskStore(folder: folder)
check(!store.isNew && store.problem == nil && store.tasks.count == 1, "earlier files load")
check(store.tasks[0].id == id && store.tasks[0].notes == "Keep", "nothing is lost")
check(store.tasks[0].scheduled == Calendar.current.startOfDay(for: Date()), "the old Today flag becomes a day")

// Through the interface and back.
func json(_ value: Any) throws -> Any { try JSONSerialization.jsonObject(with: JSONSerialization.data(withJSONObject: value)) }
var rows = (try json(DesktopBridge.state(store)) as! [String: Any])["tasks"] as! [[String: Any]]
var step = rows[0]
step["id"] = UUID().uuidString; step["title"] = "Step"; step["date"] = NSNull(); step["goal"] = "g"; step["plan"] = "someday"
step["source"] = "Claude"; step["dueDate"] = "2031-02-03"; step["bucket"] = "Work"
step["completed"] = true; step["completedAt"] = "2031-01-02T03:04:05.678Z"
rows.insert(step, at: 0)
try store.save(tasks: DesktopBridge.tasks(rows, existing: store.tasks))
let reopened = TaskStore(folder: folder).tasks
check(reopened.map(\.title) == ["Step", "Legacy"], "order is kept")
check(reopened[1].created == store.tasks[1].created && reopened[1].created == Date(timeIntervalSinceReferenceDate: 0), "creation dates are kept")
check(reopened[0].goal == "g" && reopened[0].plan == "someday" && reopened[0].source == "Claude" && reopened[0].bucket == "Work", "new fields are kept")
check(reopened[0].scheduled == nil && reopened[0].dueDate.map(DesktopBridge.day) == "2031-02-03" && reopened[0].completedAt != nil, "dates are kept")
do { _ = try DesktopBridge.tasks([rows[0], rows[0]], existing: []); check(false, "two tasks can’t share an id") } catch DesktopBridge.Failure.invalidTask {}

// Someone travels: the saved moment is now the evening before, but the day stays the day.
var moved = try JSONSerialization.jsonObject(with: Data(contentsOf: folder.appendingPathComponent("tasks.json"))) as! [[String: Any]]
moved[0]["dueDate"] = (moved[0]["dueDate"] as! Double) - 3600
try JSONSerialization.data(withJSONObject: moved).write(to: folder.appendingPathComponent("tasks.json"))
let abroad = (DesktopBridge.state(TaskStore(folder: folder))["tasks"] as! [[String: Any]])[0]
check(abroad["dueDate"] as? String == "2031-02-03", "days survive a change of time zone")

// Goals, setup and categories.
try store.save("goals", [["id": "g", "title": "Run a 10k", "when": "2031-Q1", "open": true]])
try store.save("setup", ["remind": "Monthly", "seen": true])
try store.save(categories: ["Work"])
do { try store.save("../tasks", [1]); check(false, "only known files can be written") } catch {}
let again = TaskStore(folder: folder)
check((again.goals.first as? [String: Any])?["title"] as? String == "Run a 10k" && again.setup["remind"] as? String == "Monthly" && again.categories == ["Work"], "choices are kept")

// The assistant’s inbox.
let inbox = Inbox(in: folder)
check(inbox.waiting().isEmpty, "nothing waits at first")
try inbox.leave([["title": "One"]], from: "Claude")
try inbox.leave([["title": "Two"], ["name": "no title"]], from: "Claude")
try inbox.sayHello(from: "Cursor")
try write("not json", "inbox/broken.json")
let waiting = inbox.waiting()
check(waiting.filter { !$0.hello }.map { $0.items[0]["title"] as? String } == ["One", "Two"], "deliveries keep their order")
check(waiting.filter { !$0.hello }.last?.items.count == 1 && waiting.last?.hello == true, "only things with a title count")

// Something unreadable is never written over.
for name in ["goals.json", "tasks.json"] {
    try write("{ broken", name)
    let damaged = TaskStore(folder: folder)
    check(damaged.problem != nil, "\(name) damage is noticed")
    do { try damaged.save(tasks: []); check(false, "a damaged list must not be replaced") } catch {}
    check(try String(contentsOf: folder.appendingPathComponent(name), encoding: .utf8) == "{ broken", "\(name) is left alone")
}
try write("[]", "tasks.json"); try write("[]", "goals.json"); try write("{ broken", "setup.json")
check(TaskStore(folder: folder).problem == nil, "damaged choices fall back to the usual ones")
print("Storage checks passed: earlier files, round trip, goals, inbox and damaged files.")
