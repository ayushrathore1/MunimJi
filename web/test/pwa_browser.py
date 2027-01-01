"""End-to-end Playwright verification for the installable MunimJi Web PWA & Voice Transaction Assistant."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import threading

from playwright.sync_api import sync_playwright, expect


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


root = Path(__file__).resolve().parents[1] / "build"
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"

chrome_exe = os.getenv("CHROMIUM_PATH")
if not chrome_exe:
    # Prefer cached Playwright Chromium headless/chrome if present
    cache = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
    candidates = list(cache.glob("chromium-*/chrome-win*/chrome.exe"))
    if candidates:
        chrome_exe = str(candidates[0])
    elif Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe").exists():
        chrome_exe = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=chrome_exe)
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    page.goto(base)
    # 1. Verify PWA manifest link and Service Worker support
    manifest_href = page.locator('link[rel="manifest"]').get_attribute("href")
    assert manifest_href == "./manifest.webmanifest", manifest_href
    sw_ready = page.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
    assert sw_ready, "Service worker did not activate"

    # 2. Onboarding -> load realistic sample kirana
    expect(page.get_by_role("heading", name="Your AI Voice Munim")).to_be_visible()
    page.get_by_role("button", name="Start with Sample Kirana (Demo)").click()

    # 3. Verify real calculated dashboard metrics (2 seeded sales: 200+450 = 650, cash 100, udhaar 400+960+1240+450 = 3050)
    expect(page.locator(".metrics")).to_contain_text("₹650")
    expect(page.locator(".metrics")).to_contain_text("₹100")
    expect(page.locator(".metrics")).to_contain_text("₹3,050")
    expect(page.locator(".metrics")).to_contain_text("UPI pending: ₹450")

    # 4. Complete Voice Transaction Flow: Ambiguous customer -> disambiguate -> live correction -> confirm!
    page.locator(".pwa-fab").click()
    dialog = page.locator(".va-sheet")
    expect(dialog).to_be_visible()

    def say(text):
        dialog.locator("input").fill(text)
        dialog.locator("button.va-send").click()

    say("Ramesh Kumar ne 100 rupaye nahi diye")
    expect(dialog.locator(".va-draft")).to_have_count(0)
    say("Ramesh Kumar ne 100 rupaye PhonePe se de diye")
    say("100 nahi 50")
    expect(dialog.locator(".va-draft .warn-row")).to_contain_text("₹50")
    say("haan")
    expect(dialog.locator(".va-draft")).to_contain_text("₹400")
    say("800 nahi 50")
    expect(dialog.locator(".va-draft")).to_have_count(0)
    say("Shyam ko 2 kg aata diya 50 cash 30 UPI mila")
    expect(dialog.locator(".va-draft")).to_contain_text("Sale Preview")
    expect(dialog.locator(".va-draft")).to_contain_text("₹80")
    say("cancel")
    say("Ramesh ke naam 500 rupaye udhaar likh do")
    expect(dialog).to_contain_text("Found 2 customers")
    dialog.get_by_role("button", name="Ramesh Kumar · Azad Nagar").click()
    expect(dialog.locator(".va-draft")).to_contain_text("₹500")
    expect(dialog.locator(".va-draft")).to_contain_text("₹900")

    # Live correction before confirming
    say("500 nahi 50 rupaye")
    expect(dialog.locator(".va-draft")).to_contain_text("₹50")
    expect(dialog.locator(".va-draft")).to_contain_text("₹450")

    # Voice confirm
    say("Haan, save kar do")
    expect(dialog).to_contain_text("Saved securely")

    # Multi-item sale draft then cancel
    say("Shyam ko dedh kilo aata aur do kilo cheeni di hai")
    expect(dialog.locator(".va-draft")).to_contain_text("1.5 kg")
    expect(dialog.locator(".va-draft")).to_contain_text("2 kg")
    say("Rehne do, cancel kar do")
    expect(dialog).to_contain_text("Cancelled. Nothing was saved.")

    # Repayment flow (sales stay ₹700, cash increases by ₹200 -> ₹300)
    say("Ramesh ne 200 rupaye de diye")
    dialog.get_by_role("button", name="Ramesh Kumar · Azad Nagar").click()
    expect(dialog.locator(".va-draft")).to_contain_text("₹250")
    say("Haan, save kar do")
    expect(dialog).to_contain_text("Saved securely")

    # Live business questions from real IndexedDB state
    say("Aaj kitni sale hui?")
    expect(dialog).to_contain_text("Sales ₹700")
    expect(dialog).to_contain_text("Cash received ₹300")
    say("Kaunsa samaan khatam hone wala hai?")
    expect(dialog).to_contain_text("Mustard oil")

    dialog.get_by_role("button", name="Close").click()

    # 5. Reload page to prove IndexedDB persistence across refreshes
    page.reload()
    expect(page.locator(".metrics")).to_contain_text("₹700")
    expect(page.locator(".metrics")).to_contain_text("₹300")
    expect(page.locator(".metrics")).to_contain_text("₹2,900")

    # 6. Test Offline Vosk default + Online explicit consent checkbox
    page.locator(".pwa-fab").click()
    dialog = page.locator(".va-sheet")
    expect(dialog).to_contain_text("Offline")
    dialog.get_by_role("button", name="Offline").click()
    expect(dialog).to_contain_text("I consent to send mic audio")
    dialog.get_by_role("button", name="Online").click()
    expect(dialog).to_contain_text("Offline")
    # Test exact Devanagari Vosk sentence sequence for a brand-new customer (₹0 -> ₹500 -> ₹50 -> -₹20 = ₹30)
    say("naya grahak jodo Suresh")
    say("Haan, save kar do")
    expect(dialog).to_contain_text("Customer Suresh added.")
    say("Suresh ke naam पांच सौ रुपये udhaar likh do")
    expect(dialog.locator(".va-draft")).to_contain_text("₹500")
    say("पांच सौ नहीं पचास रुपये")
    expect(dialog.locator(".va-draft")).to_contain_text("₹50")
    say("हाँ सेव कर दो")
    expect(dialog).to_contain_text("Saved securely")
    say("Suresh ने बीस रुपये दे दिए")
    expect(dialog.locator(".va-draft")).to_contain_text("₹30")
    say("हाँ सेव कर दो")
    expect(dialog).to_contain_text("Saved securely")
    say("अब Suresh का कितना बाकी है")
    expect(dialog).to_contain_text("Suresh owes ₹30")
    dialog.get_by_role("button", name="Close").click()

    # 7. Test Search, Edit Customer, Reports (Today / 7 Days / 30 Days), and Multi-item Sale modal
    page.get_by_role("button", name="Customer khata").click()
    page.locator(".pwa-search").fill("Suresh")
    expect(page.locator("main")).to_contain_text("₹30")
    page.get_by_role("button", name="Edit").first.click()
    page.locator('input[name="locality"]').fill("Malviya Nagar")
    page.once("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Review entry").click()
    expect(page.locator("main")).to_contain_text("Malviya Nagar")

    page.get_by_role("button", name="Reports").click()
    page.get_by_role("button", name="7 Days").click()
    page.get_by_role("button", name="30 Days").click()
    expect(page.locator("main")).to_contain_text("Audit Log")

    page.get_by_role("button", name="Dashboard").click()
    # 8. Check mobile viewport (390px) for zero horizontal overflow
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Mobile overflow detected"

    # 9. Test Owner-gated Reversal & Audit trail persistence
    page.set_viewport_size({"width": 1280, "height": 900})
    reverse = page.locator('button[title="Reverse entry"]').first
    page.once("dialog", lambda d: d.dismiss())
    reverse.click()
    expect(reverse).to_be_visible()
    page.once("dialog", lambda d: d.accept())
    reverse.click()
    expect(page.locator(".metrics")).to_contain_text("₹750")

    # 10. Check sample preview route still works cleanly at #preview
    page.goto(base + "#preview")
    expect(page.get_by_role("heading", name="Namaste, Aman!")).to_be_visible()

    # 11. Verify offline navigation works from Service Worker cache!
    page.context.set_offline(True)
    page.goto(base + "#app")
    expect(page.locator(".metrics")).to_contain_text("₹750")
    expect(page.locator(".pwa-badge")).to_contain_text("Offline")

    # 12. Open pending UPI offline. Only the UPI portion belongs in this list.
    page.locator(".pwa-fab").click()
    for phrase in ["Shyam ko 2 kg aata diya 50 cash 30 UPI mila", "Ramesh Kumar ne 100 rupaye PhonePe se de diye"]:
        say(phrase)
        expect(dialog.locator(".va-draft")).to_be_visible()
        say("Haan, save kar do")
        expect(dialog).to_contain_text("Saved securely")
    dialog.get_by_role("button", name="Close").click()
    page.set_viewport_size({"width": 360, "height": 780})
    page.get_by_role("button", name="UPI pending: ₹580").click()
    rows = page.locator("main .transactions .row")
    expect(rows).to_have_count(3)
    expect(rows.filter(has_text="Shyam Verma").locator("strong")).to_have_text("₹30")
    expect(rows.filter(has_text="Ramesh Kumar").locator("strong")).to_have_text("₹100")
    expect(page.locator("main [role=status]")).to_contain_text("₹580")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for left in [2, 1, 0]:
        page.once("dialog", lambda d: d.accept())
        rows.first.get_by_title("Reverse entry").click()
        expect(rows).to_have_count(left)
    expect(page.locator("main")).to_contain_text("No pending UPI payments")
    page.locator("header .lang").click()
    expect(page.locator("main")).to_contain_text("कोई यूपीआई लंबित नहीं")
    page.get_by_role("button", name="सभी", exact=True).click()
    expect(rows.first).to_be_visible()
    expect(rows.locator(".chip")).to_have_count(0)

    assert not errors, f"Page errors: {errors}"
    print("PASS: ALL PWA E2E checks (manifest, SW, offline launch, real metrics, ₹0->₹500->₹50->₹30 Devanagari sequence, offline/online consent toggle, search, edit customer, 1/7/30d reports, reversal/audit, mobile 390px, #preview, offline pending UPI at 360px)")
    browser.close()

server.shutdown()
