//! patriki desktop shell. It hosts the `apps/web` build in the system WebView and exposes no
//! custom commands yet: the LAN host (SP-01) and the OS keychain bridge (SP-04) arrive as
//! separately reviewed commands with their own capabilities.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("the patriki desktop shell failed to start");
}
