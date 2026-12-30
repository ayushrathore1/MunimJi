"""Exercise the real encrypted file path across two isolated browser profiles."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "build"
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    url = os.getenv("MUNIMJI_TEST_ORIGIN") or f"http://127.0.0.1:{server.server_port}/"
    errors = []

    def screen(width):
        tab = browser.new_page(viewport={"width":width, "height":850})
        tab.set_default_timeout(12000)
        tab.on("pageerror",lambda exc:errors.append(str(exc)))
        tab.goto(url)
        return tab

    page = screen(1280)
    page.locator(".startPanel .secondary").click()
    page.get_by_role("button",name="Settings",exact=True).click()
    page.get_by_text("Generate recovery key").click()
    secret = page.locator(".vault code").inner_text()
    page.get_by_placeholder("Recovery key").fill(secret)
    page.get_by_text("Unlock backups").click()
    with page.expect_download() as download:
        page.get_by_text("Save encrypted file").click()
    data = download.value.path().read_bytes()
    assert data[:4] == b"MJI1" and b"Sharma" not in data
    other = screen(390)
    other.get_by_text("Restore a backup").click()
    other.get_by_placeholder("Recovery key").fill(secret)
    other.get_by_text("Unlock backups").click()
    other.locator('input[type=file]').set_input_files({"name":"test.mji","mimeType":"application/octet-stream","buffer":data})
    expect(other.locator(".va-draft")).to_contain_text("Sharma Kirana")
    other.once("dialog",lambda d:d.dismiss())
    other.get_by_text("Replace shop").click()
    expect(other.locator(".va-draft")).to_be_visible()
    other.once("dialog",lambda d:d.accept())
    other.get_by_text("Replace shop").click()
    expect(other.locator(".metrics")).to_contain_text("₹3,050")
    other.reload()
    expect(other.locator(".metrics")).to_contain_text("₹650")
    other.locator("header .lang").click()
    expect(other.locator(".metrics")).to_contain_text("आज की बिक्री")
    for width in [320,390,600,768,1024,1280]:
        other.set_viewport_size({"width":width, "height":844})
        assert other.evaluate("""() => document.documentElement.scrollWidth<=innerWidth &&
             [...document.querySelectorAll('.shortcuts button,.metrics .metric')].every(b=>b.scrollWidth<=b.clientWidth+1)"""), width
    assert not errors,errors
    print("PASS encrypted backup, review, cancel, cross-profile restore, Hindi at 6 widths")
    browser.close()
server.shutdown()
