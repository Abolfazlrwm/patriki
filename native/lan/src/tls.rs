//! The self-signed room certificate is a transport identity, not an OS trust anchor or a publisher signature.
use rustls::{
    client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
    crypto::{ring, verify_tls12_signature, verify_tls13_signature},
    pki_types::{CertificateDer, PrivatePkcs8KeyDer, ServerName, UnixTime},
    ClientConfig, DigitallySignedStruct, Error, ServerConfig, SignatureScheme,
};
use sha2::{Digest, Sha256};
use std::sync::Arc;

fn fingerprint(cert: &[u8]) -> String {
    format!("{:x}", Sha256::digest(cert))
}

pub(crate) fn host_identity() -> Result<(Arc<ServerConfig>, String), &'static str> {
    let identity = rcgen::generate_simple_self_signed(vec!["patriki-lan.invalid".to_owned()])
        .map_err(|_| "lan.identity")?;
    let cert = identity.cert.der().clone();
    let pin = fingerprint(cert.as_ref());
    let key = PrivatePkcs8KeyDer::from(identity.key_pair.serialize_der());
    let config = ServerConfig::builder_with_provider(Arc::new(ring::default_provider()))
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(|_| "lan.identity")?
        .with_no_client_auth()
        .with_single_cert(vec![cert], key.into())
        .map_err(|_| "lan.identity")?;
    Ok((Arc::new(config), pin))
}

#[derive(Debug)]
struct InvitationPin(String);
impl ServerCertVerifier for InvitationPin {
    fn verify_server_cert(
        &self,
        cert: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        _: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        if fingerprint(cert.as_ref()).starts_with(&self.0) {
            Ok(ServerCertVerified::assertion())
        } else {
            Err(Error::General("room identity mismatch".into()))
        }
    }
    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        sig: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls12_signature(
            message,
            cert,
            sig,
            &ring::default_provider().signature_verification_algorithms,
        )
    }
    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        sig: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls13_signature(
            message,
            cert,
            sig,
            &ring::default_provider().signature_verification_algorithms,
        )
    }
    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        ring::default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}

pub(crate) fn guest_identity(pin: &str) -> Result<Arc<ClientConfig>, &'static str> {
    // QR carries all 256 bits. The typed identity prefix has 64 bits; it is never taken from mDNS.
    if !matches!(pin.len(), 16 | 64) || !pin.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("lan.pin");
    }
    Ok(Arc::new(
        ClientConfig::builder_with_provider(Arc::new(ring::default_provider()))
            .with_protocol_versions(&[&rustls::version::TLS13])
            .map_err(|_| "lan.identity")?
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(InvitationPin(pin.to_ascii_lowercase())))
            .with_no_client_auth(),
    ))
}
