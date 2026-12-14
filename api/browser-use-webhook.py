import hashlib
import hmac
import json
import os
import re
import time
from http.server import BaseHTTPRequestHandler


def verify_webhook(body, signature, timestamp, secret):
    if not secret:
        return False

    if not re.fullmatch(r"[0-9]{1,12}", timestamp):
        return False

    if abs(time.time() - int(timestamp)) > 300:
        return False

    if not re.fullmatch(r"[0-9a-f]{64}", signature):
        return False

    try:
        event = json.loads(body)

        if not isinstance(event, dict):
            return False

        canonical = json.dumps(
            event,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=True,
            allow_nan=False,
        )

        message = f"{timestamp}.{canonical}".encode("utf-8")

        expected = hmac.new(
            secret.encode("utf-8"),
            message,
            hashlib.sha256,
        ).hexdigest()

        return hmac.compare_digest(expected, signature)

    except (ValueError, TypeError, UnicodeError):
        return False


class handler(BaseHTTPRequestHandler):

    def respond(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > 262144:
                return self.respond(
                    400, {"error": "Invalid request size"}
                )

            body = self.rfile.read(length)

            signature = self.headers.get(
                "X-Browser-Use-Signature", ""
            )

            timestamp = self.headers.get(
                "X-Browser-Use-Timestamp", ""
            )

            secret = os.environ.get(
                "BROWSER_USE_WEBHOOK_SIGNING_KEY", ""
            )

            if not verify_webhook(
                body, signature, timestamp, secret
            ):
                return self.respond(
                    401, {"error": "Invalid signature"}
                )

            event = json.loads(body)
            event_type = event.get("type")

            if event_type == "test":
                return self.respond(
                    200, {"status": "verified"}
                )

            return self.respond(
                503,
                {"error": "Event processing not enabled"}
            )

        except Exception:
            return self.respond(
                500, {"error": "Webhook processing failed"}
            )
