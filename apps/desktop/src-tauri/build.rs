fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "account_ready",
        "account_request",
        "open_online",
        "lan_exchange",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("invalid desktop build configuration");
}
