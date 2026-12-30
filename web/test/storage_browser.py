"""Browser storage regression tests. Uses a disposable IndexedDB on loopback."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
rows = (json.loads(line) for line in (root.parent / "evals/edge_cases.jsonl").read_text(encoding="utf8").splitlines())
expected = {r["id"]: r["expected"] for r in rows if r.get("suite") == "pwa-save"}
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root / "src")))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    results = page.evaluate("""async () => {
        const {seedSampleKirana,loadShopState,commitTransaction,reverseTransaction,exportBackup,restoreBackup}=await import('/storage.js');
        const {previewRepayment,previewSale,previewDirectCredit}=await import('/pwaLedger.js');
        const read = loadShopState, results = {};
        const fresh = async () => {await seedSampleKirana({name:"Test"}); return read()};
        const customer = s=>s.customers.find(c=>c.name==="Ramesh Kumar");
        const product = (s,b)=>s.products.find(p=>p.name.startsWith(b));
        const prepare = d=>({...d,draftId:crypto.randomUUID(),issuedAt:Date.now()});
        const trySave = async d=>{try{return await commitTransaction(d)}catch(e){return e.message}};
        let s=await fresh();
        const credit=prepare(previewDirectCredit({customer:customer(s),amountPaise:5000}));
        const [a,b]=await Promise.all([trySave(credit),trySave(structuredClone(credit))]);
        results["same-credit-twice"]=customer(await read()).balancePaise;
        results["reversal-no-approval"]=await reverseTransaction(a.txId);
        s=await fresh();
        const flour=product(s,"Wheat"), sugar=product(s,"Sugar");
        const sell=lines=>prepare(previewSale({lines,customer:customer(s)}));
        const sale=sell([{product:flour,quantity:"1 kg"},{product:sugar,quantity:"1 kg"}]);
        await commitTransaction(prepare(previewSale({lines:[{product:sugar,quantity:"10 kg"}],cashPaise:46000})));
        const before=await read();
        const failed=await trySave(sale);
        const after=await read();
        results["sold-out-second-line"]=product(after,"Wheat").stock;
        s=await fresh();
        const pay=()=>prepare(previewRepayment({customer:customer(s),cashPaise:30000}));
        await Promise.all([trySave(pay()),trySave(pay())]);
        results["concurrent-cash"]=customer(await read()).balancePaise;
        const mohan=s.customers.find(c=>c.name==="Mohan Lal");
        results["pending-overlap"]=previewRepayment({customer:mohan,upiClaimPaise:1000}).error || null;
        const sup=s.suppliers.find(x=>x.name==="Gupta Traders");
        await trySave(prepare({type:"PURCHASE",supplierId:sup.id,supplierName:sup.name,
            billPaise:100,paidPaise:0,dueAfterPaise:sup.duePaise+100,
            items:[{productId:"missing",basis:"INVALID",quantityBase:1000,ratePaise:100}]}));
        results["purchase-abort"]=(await read()).suppliers.find(x=>x.id===sup.id).duePaise;
        const backup = await exportBackup();
        const beforeRestore = await read();
        await restoreBackup(backup);
        const restored = await read();
        let rejected = false;
        try {await restoreBackup('{"customers":[],"products":[],"suppliers":[],"transactions":[]}')}
        catch {rejected=true}
        const backupOk = rejected && JSON.stringify(restored.transactions)===JSON.stringify(beforeRestore.transactions) &&
            JSON.stringify(restored)===JSON.stringify(await read());
        const {backupStatus,saveProfile}=await import('/storage.js');
        const {syncSnapshot,keyFor,newSecret}=await import('/vault.js');
        const key=await keyFor(newSecret()),session={user:{id:crypto.randomUUID()}};
        const files=new Map();
        const client={put:async(_,n,b)=>{if(files.has(n))throw Error("CLOUD_409");files.set(n,b)},get:async(_,n)=>files.get(n)};
        const pending=await backupStatus();
        let offline=false;
        try {await syncSnapshot({...client, put:async()=>{throw Error("offline")}},session,key)} catch {offline=true}
        if(!offline || (await backupStatus()).verified)throw Error('Offline confirmation');
        if(!await syncSnapshot(client,session,key) || !await syncSnapshot(client,session,key) || files.size!==1)
            throw Error('Retry must verify the same version');
        await saveProfile({...restored.profile,location:"A"});
        const race=await syncSnapshot({...client,get:async(_,n)=>{
            await saveProfile({...restored.profile,location:"B"});
            return files.get(n);
        }},session,key);
        if(race || (await backupStatus()).verified)throw Error('Stale upload acknowledged');
        let stale=false;
        try {await restoreBackup(backup,pending.revision)}catch(e){stale=e.message==="SHOP_CHANGED"}
        if(!stale || (await read()).profile.location!=="B")throw Error('Stale restore');
        return {encryptedRetry:true,results, backupOk, duplicate:[a.result,b.result].sort(),reject:typeof failed==="string",
                unchanged:JSON.stringify(before)===JSON.stringify(after)};
    }""")
    print(results)
    assert results["backupOk"]
    assert results["results"] == expected
    assert results["duplicate"] == ["ALREADY_SAVED", "SAVED"]
    assert results["reject"] and results["unchanged"]
    browser.close()
server.shutdown()
