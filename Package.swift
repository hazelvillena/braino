// swift-tools-version: 5.9
// For editors. `./build.sh` builds the app itself.
import PackageDescription

let package = Package(
    name: "Braino",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(name: "Braino", path: "Sources", exclude: ["Helper"], sources: ["Braino", "Shared"]),
        .executableTarget(name: "braino-mcp", path: "Sources", exclude: ["Braino"], sources: ["Helper", "Shared"]),
    ]
)
