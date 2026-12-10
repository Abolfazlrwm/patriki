//! The standard bundle is offline-only. It has no account network command handler.
#[cfg(all(windows, feature = "account-lab"))]
mod accounts;
#[cfg(all(windows, feature = "account-lab"))]
mod credential;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let guard = tauri::plugin::Builder::<tauri::Wry, ()>::new("local-navigation")
        .on_navigation(|_, url| {
            let bundled = matches!(
                (url.scheme(), url.host_str()),
                ("http" | "https", Some("tauri.localhost")) | ("tauri", Some("localhost"))
            ) && url.port().is_none();
            let development = cfg!(debug_assertions)
                && url.origin().ascii_serialization() == "http://127.0.0.1:5317";
            bundled || development
        })
        .build();
    let builder = tauri::Builder::default().plugin(guard);
    #[cfg(all(windows, feature = "account-lab"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        accounts::account_ready,
        accounts::account_request
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("desktop startup failed");
}
