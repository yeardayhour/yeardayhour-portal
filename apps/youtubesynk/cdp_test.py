import subprocess
import time
import json
import asyncio
import base64
import os
import sys
import httpx
import websockets

sys.stdout.reconfigure(encoding='utf-8')

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
TEMP_DIR = os.path.join(os.environ.get("TEMP", "C:\\temp"), "chrome_cdp_profile")

async def run_browser_test():
    print("Launching Chrome...", flush=True)
    cmd = [
        CHROME_PATH,
        "--remote-debugging-port=9222",
        f"--user-data-dir={TEMP_DIR}",
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check"
    ]
    proc = subprocess.Popen(cmd)
    await asyncio.sleep(2)

    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get("http://127.0.0.1:9222/json")
            tabs = resp.json()
            ws_url = tabs[0]["webSocketDebuggerUrl"]
            print(f"Connected to CDP WebSocket: {ws_url}", flush=True)

        async with websockets.connect(ws_url) as ws:
            msg_id = 0
            async def send_cmd(method, params=None):
                nonlocal msg_id
                msg_id += 1
                req = {"id": msg_id, "method": method}
                if params:
                    req["params"] = params
                await ws.send(json.dumps(req))
                while True:
                    raw = await asyncio.wait_for(ws.recv(), timeout=10.0)
                    data = json.loads(raw)
                    if data.get("id") == msg_id:
                        return data.get("result", {})
                    elif "method" in data:
                        m = data["method"]
                        if m in ["Runtime.consoleAPICalled", "Runtime.exceptionThrown", "Log.entryAdded"]:
                            print(f"[BROWSER EVENT {m}]:", json.dumps(data.get("params", {}), ensure_ascii=False)[:300], flush=True)

            print("Enabling CDP domains...", flush=True)
            await send_cmd("Page.enable")
            await send_cmd("Runtime.enable")
            await send_cmd("DOM.enable")

            print("Navigating to http://yeardayhour.duckdns.org/youtubesynk/ ...", flush=True)
            await send_cmd("Page.navigate", {"url": "http://yeardayhour.duckdns.org/youtubesynk/"})
            await asyncio.sleep(3)

            eval_res = await send_cmd("Runtime.evaluate", {
                "expression": "document.title + ' | readyState: ' + document.readyState + ' | btn: ' + !!document.getElementById('btn-submit-create-room')"
            })
            print("Initial Page State:", eval_res.get("result", {}).get("value"), flush=True)

            print("Clicking Create Room button...", flush=True)
            click_res = await send_cmd("Runtime.evaluate", {
                "expression": """
                (async () => {
                    const btn = document.getElementById('btn-submit-create-room');
                    if (!btn) return { error: 'Button not found' };
                    btn.click();
                    await new Promise(r => setTimeout(r, 2000));
                    return {
                        lobbyDisplay: document.getElementById('lobby-container').style.display,
                        partyDisplay: document.getElementById('party-container').style.display,
                        url: window.location.href,
                        title: document.title,
                        roomPill: document.getElementById('room-pill').style.display
                    };
                })()
                """,
                "awaitPromise": True,
                "returnByValue": True
            })
            print("After Click Result:", json.dumps(click_res.get("result", {}).get("value"), ensure_ascii=False), flush=True)

            # Capture Screenshot
            ss = await send_cmd("Page.captureScreenshot", {"format": "png"})
            if "data" in ss:
                with open("screenshot.png", "wb") as f:
                    f.write(base64.b64decode(ss["data"]))
                print("Screenshot saved to screenshot.png", flush=True)

    finally:
        proc.kill()

if __name__ == "__main__":
    asyncio.run(run_browser_test())
