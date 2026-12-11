"""Read only the designated QA user's INBOX via certificate-validated IMAPS.

The code is returned on private fd 3, never stdout, test logs or an application/debug API.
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


def receive(user: str) -> str:
    if user not in {"alice", "bob"}:
        raise ValueError("Unknown qualification inbox")
    secrets = Path(os.environ["PATRIKI_SECRETS_DIR"])
    context = ssl.create_default_context(cafile=str(secrets / "ca.crt"))
    password = (secrets / f"mail_{user}").read_text(encoding="ascii").strip()
    address = f"{user}@patriki-qa.test"
    deadline = time.monotonic() + 45
    with imaplib.IMAP4_SSL("127.0.0.1", int(os.environ["QA_IMAP_PORT"]), ssl_context=context, timeout=6) as inbox:
        inbox.login(user, password)
        while time.monotonic() < deadline:
            status, _ = inbox.select("INBOX", readonly=True)
            if status != "OK":
                raise RuntimeError("INBOX not accessible")
            status, rows = inbox.uid("search", None, "TO", address, "SUBJECT", '"Patriki email verification"')
            if status != "OK":
                raise RuntimeError("Mailbox search failed")
            for uid in reversed(rows[0].split()):
                status, parts = inbox.uid("fetch", uid, "(BODY.PEEK[])")
                if status != "OK":
                    continue
                payload = next((part[1] for part in parts if isinstance(part, tuple)), None)
                if not payload:
                    continue
                message = email.message_from_bytes(payload, policy=policy.default)
                if parseaddr(message.get("To", ""))[1] != address or message.get("Subject") != "Patriki email verification":
                    continue
                match = re.search(r"(?m)^([a-zA-Z0-9_-]{43})\r?$", message.get_content())
                if match:
                    return match.group(1)
            time.sleep(0.5)
    raise RuntimeError("No matching delivered verification message before deadline")


if __name__ == "__main__":
    try:
        # Refuse standalone output of secrets. The test parent explicitly creates this pipe.
        with os.fdopen(3, "wb", closefd=False) as output:
            output.write(receive(sys.argv[1]).encode("ascii"))
    except Exception as error:
        print(f"IMAPS qualification failed: {type(error).__name__}", file=sys.stderr)
        sys.exit(1)
