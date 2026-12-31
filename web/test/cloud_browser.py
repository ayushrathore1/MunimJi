"""Exercise production browser code against a simulated Supabase Auth + Storage boundary."""
import json, os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "build"
server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url = os.getenv("MUNIMJI_TEST_ORIGIN") or f"http://127.0.0.1:{server.server_port}/"
owner = "01234567-1111-4444-8888-012345678901"
email = "pilot@example.invalid"
files = {}
calls = []

def serve(route):
    req = route.request
    path = req.url.split(".supabase.co")[1]
    calls.append(path)
    headers = {"access-control-allow-origin":"*","cross-origin-resource-policy":"cross-origin"}
    def respond(obj, status=200):
        route.fulfill(status=status, headers=headers, content_type="application/json", body=json.dumps(obj))
    if path.startswith("/auth/v1/signup"):
        return respond({"id":owner})
    if path == "/auth/v1/token?grant_type=password":
        return respond({"user":{"id":owner,"email":email},"access_token":"test-session","expires_in":3600})
    assert req.headers.get("authorization")=="Bearer test-session"
    if path.startswith("/auth/v1/logout"):
        return respond({})
    if path.endswith("/list/munimji-v1"):
        assert req.post_data_json["prefix"] == owner+"/"
        return respond([{"name":k,"created_at":"2026-12-31T10:00:00Z"} for k in files])
    assert "/munimji-v1/"+owner+"/" in path
    name = path.split("/")[-1]
    if req.method=="POST":
        assert req.post_data_buffer[:4]==b"MJI1" and b"Sharma" not in req.post_data_buffer
        files[name] = req.post_data_buffer
        return respond({"Key":name})
    route.fulfill(status=200,headers=headers,content_type="application/octet-stream",body=files[name])

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for new in [True,False]:
        page=browser.new_page(viewport={"width":360,"height":820},service_workers="block")
        page.set_default_timeout(8000)
        page.route("https://*.supabase.co/**",serve)
        page.goto(url+"#access_token=fake&type=signup")
        assert "access_token" not in page.url
        if new:
            page.locator(".startPanel .secondary").click()
            page.get_by_role("button",name="More",exact=True).click()
            page.get_by_role("button",name="Settings",exact=True).click()
            page.get_by_text("Generate recovery key").click()
            key=page.locator(".vault code").inner_text()
        else:
            page.get_by_text("Restore a backup").click()
        page.get_by_placeholder("Recovery key").fill(key)
        page.get_by_text("Unlock backups").click()
        login=page.locator(".backup-login")
        expect(login).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        login.locator("[type=email]").fill(email)
        if new:
            login.get_by_text("Create backup account").click()
            login.locator("[type=password]").fill(key)
            login.get_by_text("Send confirmation link").click()
            expect(page.locator(".vault")).to_contain_text("different from your recovery key")
            assert not calls
            login.locator("[type=password]").fill("only-for-test")
            login.get_by_text("Send confirmation link").click()
            expect(page.locator(".vault")).to_contain_text("Check your inbox")
        login.locator("[type=password]").fill("only-for-test")
        login.get_by_text("Sign in").click()
        if new:
            page.get_by_text("Back up & verify").click()
            expect(page.locator(".vault")).to_contain_text("Verified ")
            assert len(files)==1
            page.get_by_text("Lock & sign out").click()
            expect(page.get_by_text("Unlock backups")).to_be_visible()
        else:
            page.locator(".vault button").filter(has_text="Review ·").click()
            expect(page.locator(".va-draft")).to_contain_text("Sharma Kirana")
            page.once("dialog",lambda d:d.accept())
            page.get_by_text("Replace shop").click()
            expect(page.locator(".metrics")).to_contain_text("₹3,050")
        assert page.evaluate("!JSON.stringify(localStorage).includes('test-session')")
    print("PASS mock signup, password, sign out, encrypted bytes, verify, cross-profile restore")
    browser.close()
server.shutdown()
