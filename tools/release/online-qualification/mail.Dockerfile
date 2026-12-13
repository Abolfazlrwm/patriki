# A real MTA and authenticated IMAP provider for a private, disposable qualification domain.
# This image is never shipped with the game and contains no credentials.
FROM debian:bookworm-slim AS inbox
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
COPY read-mailbox.py /qualification/read-mailbox.py
CMD ["sleep", "infinity"]

FROM debian:bookworm-slim AS provider
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates openssl postfix dovecot-imapd && rm -rf /var/lib/apt/lists/*
COPY dovecot.conf /etc/dovecot/dovecot.conf
COPY start-mail.sh /usr/local/bin/patriki-start-mail
ENTRYPOINT ["/bin/sh", "/usr/local/bin/patriki-start-mail"]
