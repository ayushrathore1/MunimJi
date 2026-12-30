"""Integration test for :desktop:installDist, using only a disposable private ledger."""
import os
from pathlib import Path
from subprocess import Popen, PIPE
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

home = Path(__file__).resolve().parent / "build/install/MunimJi"
with TemporaryDirectory() as folder, sync_playwright() as pw:
    proc = Popen(["java", "-Dmunim.noBrowser=true", "-Dmunim.data="+str(Path(folder)/"khata.db"),
                  "-cp", str(home/"lib/*"), "com.munimji.desktop.Launcher"], stdout=PIPE, text=True)
    try:
        url = next(line.strip() for line in proc.stdout if line.startswith("http://"))
        base = url.split("#")[0]
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width":1250,"height":930})
        requests, errors = [], []
        page.on("request", lambda r: requests.append(r.url))
        page.on("pageerror", lambda e: errors.append(str(e)))
        assert page.request.post(base+"api/state", data={}).status == 403
        assert page.request.post(base+"api/state", headers={"Origin":"https://example.org",
            "X-Munim":urlsplit(url).fragment}, data={}).status == 403
        page.goto(url)
        def click(name):
            page.get_by_role("button", name=name, exact=True).click(timeout=7000)
        def fill(**values):
            for key, value in values.items():
                el = page.locator('[name="'+key+'"]')
                if el.evaluate("node=>node.tagName==='SELECT'"):
                    el.select_option(value)
                else:
                    el.fill(value)
        def check(text):
            expect(page.locator(".local")).to_contain_text(text,timeout=8000)
        def post(**values):
            fill(**values)
            click("Review entry")
            click("Confirm & save")
            check("Saved in your private khata")
        key = "disposable test sample"
        fill(key=key,repeat=key)
        click("Create khata")
        check("Shop counter")
        assert "Ramesh" not in page.locator("body").inner_text()
        post(party="Shyam",item="Aata",quantity="10 kg",rate="30",sell="40",threshold="5 kg",amount="100")
        check("₹200.00")
        click("Add customer")
        post(party="Ramesh Kumar")
        click("Sale")
        sale = dict(party="Ramesh Kumar",item="Aata",quantity="dedh kg",amount="10",upi="20")
        fill(**sale)
        click("Review entry")
        check("₹50.00")
        click("Cancel")
        check("10 kg")
        post(**sale)
        check("8.5 kg")
        check("UPI pending ₹20.00")
        click("Collect cash")
        post(party="Ramesh Kumar",amount="30")
        click("Pay supplier")
        post(party="Shyam",amount="99.50")
        check("₹100.50")
        page.get_by_label("Question").fill("आटा कितना बचा है?")
        click("Ask")
        check("Aata in stock. 8.5 kg")
        for width in [320,390,768,1280]:
            page.set_viewport_size({"width":width,"height":900})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        if os.getenv("SHOP_SCREEN"):
            page.screenshot(path=os.environ["SHOP_SCREEN"])
        click("Enable Hindi voice")
        page.get_by_role("button",name="Speak in Hindi").wait_for(timeout=45000)
        click("Lock")
        page.get_by_role("button",name="Unlock").wait_for()
        assert "Ramesh" not in page.locator("body").inner_text()
        fill(key=key)
        click("Unlock")
        check("8.5 kg")
        check("₹100.50")
        assert page.evaluate("!localStorage.length && sessionStorage.length===1 && !location.hash")
        assert all(u.startswith(base) or u.startswith("blob:"+base) for u in requests)
        assert not errors, errors
        print("PASS loopback isolation, entry review, cancel, balance, payment, voice pack, layouts and lock")
        browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
