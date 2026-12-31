"""Exercise the built Hindi recognizer with model faults and offline PWA reloads."""
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "build"
hits = Counter()


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path.endswith(".bin"):
            hits[self.path] += 1
            # Serve a plausible HTTP 200 with the correct size but wrong bytes.
            if len(hits) == 2 and hits[self.path] == 1:
                data = (root / self.path[1:]).read_bytes()
                self.send_response(200)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(bytes(len(data)))
                return
            if len(hits) == 3 and hits[self.path] <= 3:
                return self.send_error(503)
        if self.path.startswith("/voice/detector.js"):
            return self.send_error(503)
        super().do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 360, "height": 780})
    page.set_default_timeout(35000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script("""window.calls=0;
        navigator.mediaDevices.getUserMedia=async()=>{
            ++window.calls;
            if(navigator.onLine) throw new DOMException("Denied","NotAllowedError");
            return new AudioContext().createMediaStreamDestination().stream;
        };""")
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.get_by_role("button", name="Start with Sample Kirana (Demo)").click()
    page.locator(".pwa-fab").click()
    mic = page.locator(".va-mic-btn")
    error = page.locator(".va-error")
    retry = page.get_by_role("button", name="Retry Hindi pack")
    page.evaluate("""async () => {
        const cache = await caches.open('munimji-models-v2');
        await cache.put('/voice/vosk.js?rev=2',new Response('broken'));
    }""")
    page.context.set_offline(True)
    mic.click()
    expect(error).to_contain_text("Reconnect", timeout=10000)
    assert page.evaluate("window.calls") == 0
    page.context.set_offline(False)
    retry.click()
    expect(error).to_contain_text("Part 3", timeout=35000)
    assert list(hits.values()) == [1, 2, 3], hits
    assert page.evaluate("window.calls") == 0
    retry.click()
    expect(error).to_contain_text("permission denied", timeout=35000)
    assert list(hits.values())[:3] == [1, 2, 4], hits
    assert len(hits) == len(list((root / "voice").glob("hi-*.bin"))) > 3
    assert page.evaluate("window.calls") == 1
    expect(page.locator(".va-pack")).to_contain_text("Basic offline mode")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.context.set_offline(True)
    page.reload()
    page.locator(".pwa-fab").click()
    mic.click()
    page.get_by_role("button", name="Stop setup").click()
    assert page.evaluate("window.calls") == 0
    mic.click()
    expect(mic).to_have_attribute("aria-label", "Stop listening", timeout=35000)
    mic.click()
    assert page.evaluate("window.calls") == 1
    assert not errors, errors
    print("PASS cold offline, checksum, retries, resume, missing detector, denial, cancel, offline mic")
    browser.close()
server.shutdown()
