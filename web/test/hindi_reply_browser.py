"""Verify audible Hindi output, fallback WAV, offline replay, mute and native voice."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "build"
server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width":360,"height":800})
    page.set_default_timeout(45000)
    page.add_init_script("""window.audioPlayed=[];window.spoken=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
            const f=this.buffer.getChannelData(0);
            window.audioPlayed.push([this.buffer.duration,f.some(x=>Math.abs(x)>.005)]);
            return start.apply(this,args);
        };
        window.speechSynthesis.getVoices=()=>[];
        const send=Worker.prototype.postMessage;
        Worker.prototype.postMessage=function(v,...args){
            if(typeof v==='string') window.spoken.push(v);
            return send.call(this,v,...args)
        };""")
    failures = []
    page.on("pageerror",lambda e: failures.append(str(e)))
    page.goto(os.getenv("MUNIMJI_TEST_ORIGIN") or f"http://127.0.0.1:{server.server_port}/")
    page.evaluate("navigator.serviceWorker.ready")
    page.locator(".startPanel .secondary").click()
    for offline in [False,True]:
        if offline:
            page.context.set_offline(True)
            page.reload()
        page.locator(".pwa-fab").click()
        sheet = page.locator(".va-sheet")
        sheet.locator("input").fill("आटा कितना बचा है")
        sheet.locator(".va-send").click()
        expect(sheet).to_contain_text("12 kg")
        page.wait_for_function("window.audioPlayed.length>0 || document.body.innerText.includes('Connect once and tap')")
        print(offline,page.evaluate("[spoken,audioPlayed]"))
        assert page.evaluate("audioPlayed[0]?.[0]>0.5 && audioPlayed[0]?.[1] && spoken[0].includes('आटा') && spoken[0].includes('12 किलो')")
        sheet.get_by_role("button",name="Hindi replies").click()
        sheet.locator("input").fill("Low stock")
        sheet.locator(".va-send").click()
        expect(sheet).to_contain_text("Low stock items")
        assert page.evaluate("audioPlayed.length===1")
        sheet.get_by_role("button",name="Replies muted").click()
        sheet.locator(".va-speak").first.click()
        page.wait_for_function("audioPlayed.length===2")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not failures, failures
    browser.close()
server.shutdown()
