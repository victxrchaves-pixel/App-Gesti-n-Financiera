// swift-tools-version:5.5

import PackageDescription

let package = Package(
  name: "tauri-plugin-compras",
  platforms: [
    .macOS(.v12),
    .iOS(.v15),
  ],
  products: [
    .library(
      name: "tauri-plugin-compras",
      type: .static,
      targets: ["tauri-plugin-compras"])
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "tauri-plugin-compras",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
