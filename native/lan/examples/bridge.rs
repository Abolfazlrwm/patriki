//! Test-only stdin/stdout adapter to exercise the exact native transport in separate processes.
//! Not packaged with either application. Do not log commands or frames (invitations and private views).
use patriki_lan::{Command, Hub};
use serde_json::json;
use std::io::{self, BufRead, Write};
#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() {
    let hub = Hub::default();
    for line in io::stdin()
        .lock()
        .lines()
        .map_while(std::result::Result::ok)
    {
        let result = match serde_json::from_str::<Command>(&line) {
            Ok(command) => hub.execute(command).await,
            Err(_) => Err("lan.command"),
        };
        let response = match result {
            Ok(value) => json!({"value":value}),
            Err(error) => json!({"error":error}),
        };
        println!("{response}");
        if io::stdout().flush().is_err() {
            break;
        }
    }
    hub.shutdown();
}
