// swift-tools-version:5.3

import PackageDescription

let package = Package(
  name: "tauri-plugin-llavero",
  platforms: [
    .macOS(.v10_13),
    .iOS(.v14),
  ],
  products: [
    .library(
      name: "tauri-plugin-llavero",
      type: .static,
      targets: ["tauri-plugin-llavero"])
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "tauri-plugin-llavero",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
