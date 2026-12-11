"""Authenticate to an actual mailbox from a separate read-only client container.

No password, message or code is logged. The parent captures one code from docker
exec's private stdout pipe. Neither client's container contains the other's login.
"""
import email
from email import policy
from email.utils import parseaddr
import imaplib
import os
from pathlib import Path
import re
import ssl
import sys
import time


def receive(user: str, mode: str):
    stage = "configuration"
    try:
        if user not in {"alice", "bob"} or sys.stdout.isatty():
            raise ValueError("Use the isolated non-interactive client")
        root = Path("/run/secrets")
        context = ssl.create_default_context(cafile=str(root / "qa_ca"))
        password = (root / f"mail_{user}").read_text(encoding="ascii").strip()
        address = f"{user}@patriki-qa.test"
        deadline = time.monotonic() + 45
        stage = "connect"
        with imaplib.IMAP4_SSL("mail", 993, ssl_context=context, timeout=6) as inbox:
            stage = "authenticate"
            inbox.login(user, password)
            while time.monotonic() < deadline:
                stage = "select"
                if inbox.select("INBOX", readonly=True)[0] != "OK":
                    raise RuntimeError("INBOX not available")
                if mode == "--probe":
                    return "OK"
                stage = "search"
                subject = "Patriki transport readiness" if mode == "--transport" else "Patriki email verification"
                status, rows = inbox.uid("search", None, "TO", address, "SUBJECT", f'"{subject}"')
                if status != "OK":
                    raise RuntimeError("Search failed")
                for uid in reversed(rows[0].split()):
                    stage = "fetch"
                    status, parts = inbox.uid("fetch", uid, "(BODY.PEEK[])")
                    if status != "OK":
                        continue
                    payload = next((part[1] for part in parts if isinstance(part, tuple)), None)
                    if not payload:
                        continue
                    message = email.message_from_bytes(payload, policy=policy.default)
                    if (parseaddr(message.get("To", ""))[1] != address
                            or parseaddr(message.get("From", ""))[1] != "sender@patriki-qa.test"
                            or message.get("Subject") != subject):
                        continue
                    if mode == "--transport":
                        return "OK"
                    match = re.search(r"(?m)^([a-zA-Z0-9_-]{43})\r?$", message.get_content())
                    if match:
                        return match.group(1)
                time.sleep(0.5)
        stage = "delivery"
        raise TimeoutError("No verification mail")
    except Exception as error:
        number = getattr(error, "errno", None)
        suffix = f" errno={number}" if isinstance(number, int) else ""
        print(f"IMAPS stage {stage}: {type(error).__name__}{suffix}", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    mode = sys.argv[2] if len(sys.argv) > 2 else "--verification"
    if mode not in {"--verification", "--probe", "--transport"}:
        raise SystemExit("Invalid mailbox operation")
    sys.stdout.write(receive(sys.argv[1], mode))
