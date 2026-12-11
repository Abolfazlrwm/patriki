//! A user-selected, same-origin online window. This label has **no** Tauri capability.
//! It never receives native credentials, a filesystem grant, or a local navigation exception.
use tauri::{
    Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, webview::NewWindowResponse,
};

pub const LABEL: &str = "online-server";

fn server_origin(input: &str) -> Result<Url, &'static str> {
    if input.len() > 512 || input.trim() != input {
        return Err("online.origin-invalid");
    }
    let url = Url::parse(input).map_err(|_| "online.origin-invalid")?;
    let host = url.host_str().unwrap_or("").trim_end_matches('.');
    if url.scheme() != "https"
        || host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.fragment().is_some()
        || url.query().is_some()
        || input.trim_end_matches('/') != url.origin().ascii_serialization()
    {
        return Err("online.origin-invalid");
    }
    Ok(url)
}

#[tauri::command]
pub async fn open_online(
    window: WebviewWindow,
    origin: String,
    game: Option<String>,
) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("online.unavailable");
    }
    let mut url = server_origin(&origin)?;
    let pin = url.origin();
    let title = format!("Patriki — {}", pin.ascii_serialization());
    match game {
        Some(id)
            if id.len() <= 64
                && !id.is_empty()
                && id
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-') =>
        {
            url.set_fragment(Some(&format!("/online/{id}")));
        }
        Some(_) => return Err("online.unavailable"),
        None => url.set_fragment(Some("/online")),
    }
    let app = window.app_handle();
    // Do not silently retarget an existing account window to a different operator.
    if app.get_webview_window(LABEL).is_some() {
        return Err("online.already-open");
    }
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title(title)
        .inner_size(1050.0, 780.0)
        .min_inner_size(360.0, 560.0)
        .incognito(true)
        .on_navigation(move |next| {
            next.origin() == pin && next.username().is_empty() && next.password().is_none()
        })
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map_err(|_| "online.unavailable")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::server_origin;
    #[test]
    fn accepts_only_an_explicit_https_origin_outside_the_application() {
        assert!(server_origin("https://games.example:8443/").is_ok());
        for invalid in [
            "http://games.example",
            "file:///tmp",
            "https://tauri.localhost",
            "https://ipc.localhost.",
            "https://games.example@other.example",
            "https://games.example/path",
            "https://games.example/#/online",
            "https://games.example?name=player",
        ] {
            assert!(server_origin(invalid).is_err());
        }
    }
}
