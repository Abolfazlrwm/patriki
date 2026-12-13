//! Offline games run locally. A separate capability-free window can connect to an operator chosen by the player.
#[cfg(all(windows, feature = "account-lab"))]
mod accounts;
#[cfg(all(windows, feature = "account-lab"))]
mod credential;
mod server_window;
use tauri::Manager;

#[tauri::command]
async fn lan_exchange(
    window: tauri::WebviewWindow,
    hub: tauri::State<'_, patriki_lan::Hub>,
    command: patriki_lan::Command,
) -> Result<serde_json::Value, &'static str> {
    if window.label() != "main" {
        return Err("lan.unavailable");
    }
    hub.execute(command).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let guard = tauri::plugin::Builder::<tauri::Wry, ()>::new("local-navigation")
        .on_navigation(|webview, url| {
            if webview.label() == server_window::LABEL {
                // The window also enforces its immutable origin pin. Never allow a jump into the shell.
                return url.scheme() == "https"
                    && url.host_str().is_some_and(|h| {
                        let host = h.trim_end_matches('.');
                        host != "localhost" && !host.ends_with(".localhost")
                    });
            }
            let bundled = matches!(
                (url.scheme(), url.host_str()),
                ("http" | "https", Some("tauri.localhost")) | ("tauri", Some("localhost"))
            ) && url.port().is_none();
            let development = cfg!(debug_assertions)
                && url.origin().ascii_serialization() == "http://127.0.0.1:5317";
            bundled || development
        })
        .build();
    let builder = tauri::Builder::default()
        .plugin(guard)
        .manage(patriki_lan::Hub::default())
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.state::<patriki_lan::Hub>().shutdown();
            }
        });
    #[cfg(all(windows, feature = "account-lab"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        server_window::open_online,
        lan_exchange,
        accounts::account_ready,
        accounts::account_request
    ]);
    #[cfg(not(all(windows, feature = "account-lab")))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        server_window::open_online,
        lan_exchange
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("desktop startup failed");
}
