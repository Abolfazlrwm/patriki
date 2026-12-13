//! JNI entry points owned by the bundled Capacitor plugin. Only typed LAN commands cross JNI.
use super::{Command, Hub};
use jni::{
    objects::{JClass, JString},
    sys::jstring,
    JNIEnv,
};
use serde_json::json;
use std::sync::OnceLock;
use tokio::runtime::Runtime;
static HUB: OnceLock<Hub> = OnceLock::new();
static RUNTIME: OnceLock<std::io::Result<Runtime>> = OnceLock::new();
#[no_mangle]
pub extern "system" fn Java_io_github_abolfazlrwm_patriki_LanPlugin_exchange(
    mut env: JNIEnv<'_>,
    _: JClass<'_>,
    input: JString<'_>,
) -> jstring {
    let result = (|| {
        let raw: String = env.get_string(&input).map_err(|_| "lan.command")?.into();
        if raw.len() > 540_000 {
            return Err("lan.frame");
        }
        let cmd: Command = serde_json::from_str(&raw).map_err(|_| "lan.command")?;
        let runtime = RUNTIME
            .get_or_init(|| {
                tokio::runtime::Builder::new_multi_thread()
                    .worker_threads(2)
                    .enable_all()
                    .build()
            })
            .as_ref()
            .map_err(|_| "lan.unavailable")?;
        runtime.block_on(HUB.get_or_init(Hub::default).execute(cmd))
    })();
    let response = match result {
        Ok(value) => json!({"value":value}),
        Err(code) => json!({"error":code}),
    };
    env.new_string(response.to_string())
        .map(|s| s.into_raw())
        .unwrap_or(std::ptr::null_mut())
}
#[no_mangle]
pub extern "system" fn Java_io_github_abolfazlrwm_patriki_LanPlugin_shutdown(
    _: JNIEnv<'_>,
    _: JClass<'_>,
) {
    if let Some(hub) = HUB.get() {
        hub.shutdown();
    }
}
