"""Exercise an installed Patriki desktop binary via WebKitGTK's supported WebDriver.

Run only inside the CI job's own Xvfb/DBus session. No web preview server or game API.
"""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from Xlib import X, display


def until(work, label, seconds=20):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = work()
        if value:
            return value
        time.sleep(0.15)
    raise RuntimeError(f"Deadline waiting for {label}")


def run(executable: Path):
    driver_path = shutil.which("WebKitWebDriver")
    if not driver_path or not executable.is_file() or os.environ.get("RUNNER_OS") != "Linux":
        raise RuntimeError("Use a disposable Linux runner with the installed package and WebKitWebDriver")
    with socket.socket() as port_probe:
        port_probe.bind(("127.0.0.1", 0))
        port = port_probe.getsockname()[1]
    manager = subprocess.Popen(["openbox", "--sm-disable"])
    screen = display.Display()
    root_window = screen.screen().root
    until(lambda: root_window.get_full_property(screen.intern_atom('_NET_SUPPORTING_WM_CHECK'), X.AnyPropertyType), 'private Xvfb window manager')
    driver = subprocess.Popen([driver_path, f"--port={port}", "--host=127.0.0.1"], env={**os.environ, "TAURI_WEBVIEW_AUTOMATION": "true"})
    origin = f"http://127.0.0.1:{port}"
    def request(method, route, data=None):
        body = None if data is None else json.dumps(data).encode()
        req = urllib.request.Request(origin + route, method=method, data=body, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=35) as response:
                return json.load(response).get("value")
        except urllib.error.HTTPError as error:
            message = json.load(error).get("value", {})
            raise RuntimeError(f"WebDriver {method} {route}: {message.get('error')} {message.get('message', '')[:250]}") from None
    def ready():
        if driver.poll() is not None:
            raise RuntimeError(f"WebKitWebDriver exited {driver.returncode}")
        try:
            return request("GET", "/status").get("ready")
        except urllib.error.URLError:
            return False
    try:
        until(ready, "local native driver")
        session = request("POST", "/session", {"capabilities": {"alwaysMatch": {"webkitgtk:browserOptions": {"binary": str(executable)}}}})
        prefix = "/session/" + session["sessionId"]
        def js(script, *args):
            return request("POST", prefix + "/execute/sync", {"script": script, "args": list(args)})
        def click(selector, label=None):
            lookup = "return Array.from(document.querySelectorAll(arguments[0])).find(e => arguments[1]===null || e.textContent.trim()===arguments[1]) || null"
            element = until(lambda: js(lookup, selector, label), label or selector)
            element_id = element["element-6066-11e4-a52e-4f735466cecf"]
            request("POST", f"{prefix}/element/{element_id}/click", {})
        until(lambda: js("return !!document.querySelector('[data-testid=nav-games]')"), "bundled catalog")
        if not js("return '__TAURI_INTERNALS__' in window && ['tauri:', 'http:', 'https:'].includes(location.protocol) && ['localhost','tauri.localhost'].includes(location.hostname)"):
            raise RuntimeError("Not the installed native application")
        if js("return document.documentElement.lang !== 'en'"):
            click("nav button[lang=en]")
        until(lambda: js("return document.documentElement.lang === 'en'"), 'English applied')
        # Independent of AT-SPI: inspect rendered controls and click the real native WebView link.
        # This session contains no private operator page, accounts or credentials.
        navigation = js("""return Array.from(document.querySelectorAll('nav a, nav button'), e => ({
          text: e.innerText.trim(), role: e.getAttribute('role') || e.tagName.toLowerCase(),
          route: e.tagName === 'A' ? new URL(e.href).hash : null,
          visible: e.getClientRects().length > 0, focused: e === document.activeElement
        }))""")
        print('BUNDLED_NAVIGATION', json.dumps(navigation, ensure_ascii=False), flush=True)
        click('[data-testid="nav-online"]')
        until(lambda: js("return !!document.querySelector('input[name=origin]')"), 'rendered HTTPS operator picker')
        print('PASS independent installed WebKit pointer activation opened the server picker', flush=True)
        js("location.hash='/play/connect-four';return true")
        click("[role=radio]", "Two players on this device")
        click("[data-testid=start-game]")
        for index, column in enumerate([3, 4, 3, 4, 3, 4, 3], start=1):
            click(f"button[data-column='{column}']")
            until(lambda: js("return document.querySelectorAll('[data-testid^=disc-]').length") == index, "committed disc")
        until(lambda: js("return document.querySelector('[data-testid=game-status]')?.textContent") == 'Player 1 wins!', 'terminal result')
        print('PASS installed Linux WebView: offline two-player Four in a Row, seven moves and correct win', flush=True)
        # Send the window manager's normal close request, only to this exact installed executable.
        def owned_window():
            # GTK also creates an unmapped leader window with the application PID. Only a
            # mapped, managed top-level advertising WM_DELETE_WINDOW is a real close target.
            listed = root_window.get_full_property(screen.intern_atom('_NET_CLIENT_LIST'), X.AnyPropertyType)
            for window_id in listed.value if listed is not None else []:
                win = screen.create_resource_object('window', int(window_id))
                prop = win.get_full_property(screen.intern_atom('_NET_WM_PID'), X.AnyPropertyType)
                if not prop or len(prop.value) != 1 or win.get_attributes().map_state != X.IsViewable:
                    continue
                pid = int(prop.value[0])
                binary = Path(f'/proc/{pid}/exe')
                if (binary.exists() and binary.resolve() == executable.resolve()
                        and screen.intern_atom('WM_DELETE_WINDOW') in (win.get_wm_protocols() or [])):
                    return int(window_id), pid
            return None
        window_id, pid = until(owned_window, 'mapped managed Patriki window')
        # wmctrl -c requests an ordinary close through the X window manager, not XDestroyWindow or kill.
        subprocess.run(['wmctrl', '-i', '-c', hex(window_id)], check=True, timeout=10)
        until(lambda: not Path(f'/proc/{pid}/exe').exists(), 'normal desktop shutdown')
        print('PASS Linux native window closed and installed process exited normally', flush=True)
    finally:
        driver.terminate()
        driver.wait(timeout=10)
        screen.close()
        manager.terminate()
        manager.wait(timeout=10)


if __name__ == '__main__':
    run(Path(sys.argv[1]))
