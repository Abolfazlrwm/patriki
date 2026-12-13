//! Opt-in loopback lab. No caller-controlled host, path, headers, file, credential target or redirects.
use crate::credential;
use reqwest::{Client, header, redirect};
use serde_json::{Value, json};
use std::time::Duration;

const COOKIE: &str = "__Host-patriki-refresh=";
const ORIGIN: &str = "http://127.0.0.1:3317/auth";
const STORAGE: &str = "account.storage";
const UNAVAILABLE: &str = "account.unavailable";

#[tauri::command]
pub fn account_ready() -> bool {
    credential::available()
}

#[tauri::command]
pub async fn account_request(
    operation: String,
    body: Option<Value>,
    access: Option<String>,
) -> Result<Value, &'static str> {
    // Avoid overlapping single-use exchanges without holding a blocking Mutex guard across await.
    static BUSY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    use std::sync::atomic::Ordering;
    if BUSY.swap(true, Ordering::AcqRel) {
        return Err("account.busy");
    }
    struct Reset;
    impl Drop for Reset {
        fn drop(&mut self) {
            BUSY.store(false, Ordering::Release);
        }
    }
    let _guard = Reset;
    let (path, fields): (&str, &[&str]) = match operation.as_str() {
        "login" => ("login", &["email", "password"]),
        "register" => ("register", &["email", "password", "displayName"]),
        "forgot" => ("password/forgot", &["email"]),
        "reset" => ("password/reset", &["code", "password"]),
        "verify" => ("email/verify", &["code", "password"]),
        "resend" => ("email/request", &["email"]),
        "resume" => ("session/refresh", &[]),
        "logout" => ("session/logout", &[]),
        "revokeAll" => ("session/revoke-all", &[]),
        _ => return Err(UNAVAILABLE),
    };
    if fields.is_empty() {
        if body.is_some() {
            return Err(UNAVAILABLE);
        }
    } else {
        let obj = body
            .as_ref()
            .and_then(Value::as_object)
            .ok_or(UNAVAILABLE)?;
        if obj.len() != fields.len()
            || !fields.iter().all(|k| {
                obj.get(*k)
                    .and_then(Value::as_str)
                    .is_some_and(|s| !s.is_empty() && s.len() <= 512)
            })
        {
            return Err(UNAVAILABLE);
        }
    }
    let client = Client::builder()
        .no_proxy()
        .redirect(redirect::Policy::none())
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|_| UNAVAILABLE)?;
    let mut request = client
        .post(format!("{ORIGIN}/{path}"))
        .header("x-patriki-client", "web");
    if let Some(body) = body {
        request = request.json(&body);
    }
    if operation == "revokeAll" {
        let jwt = access
            .filter(|s| s.len() <= 2048 && s.is_ascii())
            .ok_or(UNAVAILABLE)?;
        request = request.bearer_auth(jwt);
    }
    if operation == "resume" || operation == "logout" {
        match credential::read(credential::session_slot()).map_err(|_| STORAGE)? {
            Some(token) => request = request.header(header::COOKIE, format!("{COOKIE}{token}")),
            None if operation == "resume" => {
                return Ok(json!({"status":401, "error":"auth.invalid"}));
            }
            _ => (),
        }
    }
    // Local logout cannot be undone by an unavailable service. Report remote failure distinctly.
    if matches!(operation.as_str(), "logout" | "revokeAll") {
        credential::remove(credential::session_slot()).map_err(|_| STORAGE)?;
    }
    let mut response = request.send().await.map_err(|_| UNAVAILABLE)?;
    let status = response.status().as_u16();
    let issued = response
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(';').next())
        .and_then(|s| s.strip_prefix(COOKIE))
        .filter(|s| credential::valid(s))
        .map(str::to_owned);
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| UNAVAILABLE)? {
        if bytes.len() + chunk.len() > 8192 {
            return Err(UNAVAILABLE);
        }
        bytes.extend_from_slice(&chunk);
    }
    let data: Value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    if matches!(operation.as_str(), "login" | "resume") && status == 200 {
        let jwt = data
            .get("token")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty() && s.len() <= 2048)
            .ok_or(UNAVAILABLE)?;
        credential::put(
            credential::session_slot(),
            issued.as_deref().ok_or(UNAVAILABLE)?,
        )
        .map_err(|_| STORAGE)?;
        return Ok(json!({"status":status,"token":jwt}));
    }
    if status == 401 && operation == "resume" {
        credential::remove(credential::session_slot()).map_err(|_| STORAGE)?;
    }
    let code = match data.get("error").and_then(Value::as_str) {
        Some(
            s @ ("auth.invalid"
            | "auth.password-policy"
            | "auth.mail-unavailable"
            | "request.invalid"
            | "rate-limited"
            | "auth.busy"),
        ) => s,
        _ => "auth.unavailable",
    };
    Ok(json!({"status":status,"error":code}))
}
