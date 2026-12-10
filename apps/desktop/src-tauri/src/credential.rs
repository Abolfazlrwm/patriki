//! Only patriki's fixed test-account slot is accessible. There is no IPC command to read a secret.
use std::{ptr, slice};
use windows_sys::Win32::{
    Foundation::{ERROR_NOT_FOUND, GetLastError},
    Security::Credentials::*,
};
pub fn session_slot() -> &'static str {
    if std::env::var("PATRIKI_ACCOUNT_QA_SLOT").as_deref() == Ok("1") {
        "io.github.abolfazlrwm.patriki/account-lab/qa-session-v1"
    } else {
        "io.github.abolfazlrwm.patriki/account-lab/session-v1"
    }
}
const PROBE: &str = "io.github.abolfazlrwm.patriki/account-lab/probe-v1";
fn wide(name: &str) -> Vec<u16> {
    name.encode_utf16().chain(Some(0)).collect()
}
pub fn valid(token: &str) -> bool {
    token.len() == 43
        && token
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}
pub fn put(name: &str, token: &str) -> Result<(), ()> {
    if !valid(token) {
        return Err(());
    }
    let mut target = wide(name);
    let record = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: target.as_mut_ptr(),
        CredentialBlobSize: token.len() as u32,
        CredentialBlob: token.as_ptr().cast_mut(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    // Win32 copies the input synchronously and does not modify the token bytes.
    if unsafe { CredWriteW(&record, 0) } == 0 {
        Err(())
    } else {
        Ok(())
    }
}
pub fn read(name: &str) -> Result<Option<String>, ()> {
    let target = wide(name);
    let mut record = ptr::null_mut();
    // CredReadW owns the returned allocation until CredFree; copy only the bounded app blob.
    if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut record) } == 0 {
        return if unsafe { GetLastError() } == ERROR_NOT_FOUND {
            Ok(None)
        } else {
            Err(())
        };
    }
    let value = unsafe {
        let r = &*record;
        let value = if r.CredentialBlobSize == 43 && !r.CredentialBlob.is_null() {
            std::str::from_utf8(slice::from_raw_parts(r.CredentialBlob, 43))
                .ok()
                .filter(|s| valid(s))
                .map(str::to_owned)
        } else {
            None
        };
        CredFree(record.cast());
        value
    };
    value.map(Some).ok_or(())
}
pub fn remove(name: &str) -> Result<(), ()> {
    let target = wide(name);
    if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } != 0
        || unsafe { GetLastError() } == ERROR_NOT_FOUND
    {
        Ok(())
    } else {
        Err(())
    }
}
pub fn available() -> bool {
    let sample = "x".repeat(43);
    put(PROBE, &sample).is_ok()
        && read(PROBE).ok().flatten().as_ref() == Some(&sample)
        && remove(PROBE).is_ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn isolated_credential_roundtrip() {
        let key = format!(
            "io.github.abolfazlrwm.patriki/unit-test/{}",
            std::process::id()
        );
        let value = "z".repeat(43);
        assert!(put(&key, "not-a-refresh-token").is_err());
        assert!(read(&key).unwrap().is_none());
        put(&key, &value).unwrap();
        assert!(read(&key).unwrap().as_ref() == Some(&value));
        remove(&key).unwrap();
        assert!(read(&key).unwrap().is_none());
    }
}
