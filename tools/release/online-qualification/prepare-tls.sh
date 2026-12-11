#!/usr/bin/env bash
# TLS identities only for this isolated job; never an Authenticode or public publisher identity.
set -euo pipefail
: "${PATRIKI_SECRETS_DIR:?}" "${QA_BROWSER_HOME:?}"
[[ -d "$PATRIKI_SECRETS_DIR" && ! -e "$PATRIKI_SECRETS_DIR/ca.crt" ]]
umask 077
for key in mail_alice mail_bob mail_sender; do
    openssl rand -hex 32 > "$PATRIKI_SECRETS_DIR/$key"
done
(
    cd "$PATRIKI_SECRETS_DIR"
    openssl req -x509 -newkey rsa:2048 -noenc -days 2 -keyout ca.key -out ca.crt \
        -subj '/CN=Disposable Patriki TLS qualification CA' \
        -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
        -addext 'nameConstraints=critical,permitted;IP:127.0.0.1/255.255.255.255,permitted;DNS:mail,permitted;DNS:site' 2>/dev/null
    for service in site mail; do
        openssl req -new -newkey rsa:2048 -noenc -keyout "$service.key" -out "$service.csr" -subj "/CN=$service" 2>/dev/null
        printf 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1,DNS:%s\n' "$service" > "$service.ext"
        openssl x509 -req -in "$service.csr" -CA ca.crt -CAkey ca.key -set_serial "0x01$(openssl rand -hex 15)" -days 2 \
            -extfile "$service.ext" -out "$service.crt" 2>/dev/null
    done
    openssl verify -CAfile ca.crt -purpose sslserver -verify_ip 127.0.0.1 site.crt
    openssl verify -CAfile ca.crt -purpose sslserver -verify_hostname mail mail.crt
    rm -- ca.key site.csr mail.csr site.ext mail.ext
    # The containing host directory is 0700. Each container receives only its own secret bind mounts.
    chmod 0444 mail_alice mail_bob mail_sender ca.crt site.crt site.key mail.crt mail.key
)
mkdir -p "$QA_BROWSER_HOME/.pki/nssdb"
certutil -N -d "sql:$QA_BROWSER_HOME/.pki/nssdb" --empty-password
certutil -A -d "sql:$QA_BROWSER_HOME/.pki/nssdb" -n 'Disposable Patriki TLS QA' -t 'C,,' -i "$PATRIKI_SECRETS_DIR/ca.crt"
