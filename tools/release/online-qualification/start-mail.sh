#!/bin/sh
set -eu
umask 077
: > /run/patriki-imap-passwd
for mailbox in alice bob sender; do
    id "$mailbox" >/dev/null 2>&1 || useradd --create-home --shell /usr/sbin/nologin "$mailbox"
    hash=$(openssl passwd -6 -stdin < "/run/secrets/mail_$mailbox")
    printf '%s:{SHA512-CRYPT}%s\n' "$mailbox" "$hash" >> /run/patriki-imap-passwd
    unset hash
    install -d -m 700 -o "$mailbox" -g "$mailbox" "/home/$mailbox/Maildir"
    for dir in cur new tmp; do install -d -m 700 -o "$mailbox" -g "$mailbox" "/home/$mailbox/Maildir/$dir"; done
done
chgrp dovecot /run/patriki-imap-passwd
chmod 0640 /run/patriki-imap-passwd
postconf -e \
    'myhostname=mail.patriki-qa.test' 'mydomain=patriki-qa.test' \
    'myorigin=$mydomain' 'mydestination=$mydomain, $myhostname, localhost' \
    'inet_interfaces=all' 'inet_protocols=ipv4' 'home_mailbox=Maildir/' 'smtpd_peername_lookup=no' 'maillog_file=/dev/stdout' \
    'mynetworks=127.0.0.0/8' 'default_transport=error:outside the qualification domain' \
    'smtpd_tls_security_level=encrypt' 'smtpd_tls_cert_file=/run/secrets/mail_cert' \
    'smtpd_tls_key_file=/run/secrets/mail_key' 'smtpd_tls_auth_only=yes' \
    'smtpd_sasl_type=dovecot' 'smtpd_sasl_path=private/auth' 'smtpd_sasl_auth_enable=yes' \
    'smtpd_sasl_security_options=noanonymous' 'smtpd_relay_restrictions=reject_unauth_destination' \
    'smtpd_recipient_restrictions=permit_sasl_authenticated,reject'
dovecot
exec postfix start-fg
