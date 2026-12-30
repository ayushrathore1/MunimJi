"""Optional end-to-end checks. Build first and run with Python + Playwright Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import threading

from playwright.sync_api import sync_playwright, expect


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


root = Path(__file__).resolve().parents[1] / 'build'
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Static, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--enable-precise-memory-info'])
    for width in (1440, 390):
        page = browser.new_page(viewport=dict(width=width, height=890))
        page.set_default_timeout(3500)
        errors, requests = [], []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.on('request', lambda req: requests.append((req.method, req.url)))
        page.add_init_script("""navigator.mediaDevices.getUserMedia = () => {
            window.micRequested = true; throw Error("Unexpected mic request")
        }""")
        # No account updates or browser state are expected from this preview.
        page.goto(base + '#preview')
        dialog = page.get_by_role('dialog')

        def click(text):
            page.get_by_role('button', name=text, exact=True).click()

        def pick(text):
            dialog.locator('button').filter(has_text=text).first.click()

        def dismiss():
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)

        def check_width():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert page.evaluate("[...document.querySelectorAll('dialog, .panel')].every(el=>el.scrollWidth<=el.clientWidth+1)")

        expect(page.get_by_role('heading', name='Namaste, Aman!')).to_be_visible()
        print('viewport', width, 'DOM ready ms, JS heap bytes', page.evaluate(
            "[performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,performance.memory.usedJSHeapSize]"))
        def ask(question):
            click('Ask MunimJi')
            dialog.locator('#question').fill(question)
            click('Ask')
            check_width()

        ask('रमेश का कितना बाकी है?')
        expect(dialog).to_contain_text('Gandhi Chowk')
        expect(dialog).not_to_contain_text('₹')
        pick('Ramesh Yadav')
        expect(dialog).to_contain_text('₹960')
        dismiss()
        ask('tel kitna hai?')
        expect(dialog).to_contain_text("Which oil?")
        pick('Cooking oil')
        expect(dialog).to_contain_text('27 pcs')
        dismiss()
        ask('Mohan ki UPI pending hai?')
        expect(dialog).to_contain_text('Unverified')
        expect(dialog).to_contain_text('₹450')
        dismiss()
        ask('nahi rehne do')
        expect(dialog).to_contain_text('Cancelled')
        dismiss()
        ask('Chaawal kitna hai?')
        expect(dialog).to_contain_text('60 MB')
        assert not any('/spelling/' in url for _, url in requests)
        if width == 1440:
            from time import perf_counter
            for word, hindi, result in [('chaawal','चावल','15 kg'), ('duudh','दूध','18 L')]:
                start = perf_counter()
                click('Suggest Hindi spelling')
                expect(dialog.get_by_role('button', name=hindi)).to_be_visible(timeout=30000)
                print('Suggestion ms', word, round((perf_counter()-start)*1000))
                expect(dialog).not_to_contain_text(result)
                click(hindi)
                expect(dialog).to_contain_text(result)
                dismiss()
                if word == 'chaawal':
                    page.context.set_offline(True)
                    ask('duudh kitna hai?')
            ask('raamesh ka udhaar?')
            click('Suggest Hindi spelling')
            click('रमेश')
            expect(dialog).to_contain_text('Which Ramesh?')
            expect(dialog).not_to_contain_text('₹')
            dismiss()
        else:
            page.context.set_offline(True)
            click('Suggest Hindi spelling')
            expect(dialog).to_contain_text('Spelling help unavailable')
            dismiss()
        ask('आटा कितना बचा है?')
        expect(dialog).to_contain_text('4 kg')
        dismiss()
        page.context.set_offline(False)
        click('Ask MunimJi')
        pick('Ramesh ka kitna baaki hai?')
        expect(dialog).to_contain_text('Ramesh Yadav')
        pick('Ramesh Kumar')
        expect(dialog).to_contain_text('₹400')
        click('Preview collection')
        expect(dialog).to_contain_text('₹250')
        click('Review entry')
        click('Finish preview')
        expect(page.locator('.metric').first).to_contain_text('₹12,480')
        click('Ask MunimJi')
        pick('Ramesh ko dedh kilo atta')
        pick('Ramesh Yadav')
        expect(dialog).to_contain_text('₹1,020')
        click('Cancel')
        click('Ask MunimJi')
        pick('Do peti tel aaya')
        expect(dialog).to_contain_text('51 pcs')
        dismiss()
        click('Ask MunimJi')
        pick('Nahi, rehne do')
        expect(dialog).to_contain_text('Cancelled')
        dismiss()
        click('New entry')
        pick('Sale')
        dialog.locator('select').select_option('2')
        click('Review entry')
        expect(dialog).to_contain_text('UPI pending')
        expect(dialog).to_contain_text('₹500')
        click('Go back')
        click('Cancel')
        page.locator('.restock').first.click()
        expect(dialog).to_contain_text('Mustard oil')
        dismiss()
        page.keyboard.press('Control+k')
        dialog.locator('input').fill('Sugar')
        pick('Sugar')
        expect(dialog).to_contain_text('2 kg')
        dismiss()
        click('Notifications')
        pick('₹450 UPI pending')
        expect(dialog).to_contain_text('Unverified')
        dismiss()
        click('Today')
        pick('This week')
        expect(page.locator('.report')).to_contain_text('₹74,670')
        page.go_back()
        page.locator('.panelTitle button').last.click()
        expect(page.locator('main .row')).to_have_count(4)
        click('All items')
        expect(page.locator('main .row')).to_have_count(8)
        page.locator('main input').fill('xyz')
        expect(page.locator('.empty')).to_be_visible()
        if width < 1021:
            click('Open menu')
        click('Suppliers')
        page.locator('main .row').first.click()
        click('Preview payment out')
        expect(dialog).to_contain_text('₹3,600')
        dismiss()
        click('English')
        pick('हिंदी')
        expect(page.locator('html')).to_have_attribute('lang','hi')
        page.evaluate("location.hash='home'")
        page.wait_for_function("document.querySelector('main').dataset.page === 'home'")
        click('मुनीमजी से पूछें')
        dialog.locator('#question').fill('चीनी कितनी बची है?')
        click('पूछें')
        expect(dialog).to_contain_text('2 kg')
        dismiss()
        for w in (320, 390, 560, 768, 1024, 1440):
            page.set_viewport_size(dict(width=w, height=820))
            for route in ('home','customers','suppliers','reports','inventory','transactions','help','settings'):
                page.evaluate("route=>location.hash=route",route)
                page.wait_for_function("route => document.querySelector('main').dataset.page === route",arg=route)
                check_width()
        # Check before navigating away so the microphone sentinel survives.
        assert page.evaluate("!window.micRequested && !localStorage.length && !sessionStorage.length")
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang','en')
        assert page.evaluate("!window.micRequested && !localStorage.length && !sessionStorage.length")
        assert all(m == 'GET' and u.startswith(base) for m,u in requests), requests
        assert not any('/voice/' in u for m,u in requests)
        assert not errors, errors
        print('PASS: sample flows, route widths, language, local requests only', width)
        page.close()
    # Exercise the real model loader, then stub only the mic permission boundary.
    page = browser.new_page(viewport=dict(width=320, height=780))
    page.add_init_script("""window.calls = 0;
        navigator.mediaDevices.getUserMedia = async () => {
            ++window.calls;
            if (window.calls === 1) throw new DOMException("Denied", "NotAllowedError");
            return new Promise(resolve => window.grant = () => {
                const stream = new AudioContext().createMediaStreamDestination().stream;
                window.track = stream.getAudioTracks()[0];
                resolve(stream);
            });
        };
    """)
    page.goto(base + '#preview')
    click("Ask MunimJi")
    click("Enable Hindi voice")
    expect(page.get_by_role("button", name="Speak in Hindi")).to_be_visible(timeout=35000)
    assert page.evaluate("window.calls === 0")
    check_width()
    page.context.set_offline(True)
    click("Speak in Hindi")
    expect(page.locator(".talk")).to_contain_text("permission denied")
    click("Speak in Hindi")
    page.wait_for_function("!!window.grant")
    click("Cancel")
    page.evaluate("window.grant()")
    page.wait_for_function("window.track.readyState === 'ended'")
    page.locator("#question").fill("Tel kitna hai?")
    click("Ask")
    expect(page.get_by_role("dialog")).to_contain_text("Which oil?")
    print("PASS: opt-in model, denied mic, late permission, offline typed fallback")
    page.close()
    browser.close()
server.shutdown()
