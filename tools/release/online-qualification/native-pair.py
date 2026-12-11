"""Use the installed Tauri shell and its real remote WebViews. No injected application API,
relaxed TLS, public endpoint, development guest or browser-storage authentication shortcut.
The two workers have distinct X servers, D-Bus sessions, data directories and login details.
"""
import json
import os
from pathlib import Path
import secrets
import shutil
import ssl
import subprocess
import sys
import time
import urllib.request
import uuid

from native_controls import NAVIGATION, activation_index, is_keyboard_input

ORIGIN = os.environ["PATRIKI_ORIGIN"]
SECRETS = Path(os.environ["PATRIKI_SECRETS_DIR"])
SYNC = SECRETS / "native-state"
EXE = Path(os.environ["QA_NATIVE_EXE"]).resolve()
if ORIGIN != "https://127.0.0.1:14443" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
    raise RuntimeError("Use the disposable, loopback-only native qualification job")


def wait(label, check, seconds=25):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = check()
        if value:
            return value
        time.sleep(0.25)
    raise RuntimeError(f"Native qualification deadline: {label}")


def post(path, body, token=None):
    headers = {"Content-Type": "application/json", "x-patriki-client": "web"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(ORIGIN + "/api" + path, data=json.dumps(body).encode(), headers=headers)
    with urllib.request.urlopen(request, context=ssl.create_default_context(cafile=str(SECRETS / "ca.crt")), timeout=10) as response:
        raw = response.read()
        return json.loads(raw) if raw else None


def initialize():
    users = {}
    compose = ["docker", "compose", "-f", "infrastructure/docker/compose.online.yml", "-f",
               "tools/release/online-qualification/compose.qualification.yml", "-p", "patriki-ci-online"]
    for who in ("alice", "bob"):
        address = who + "@patriki-qa.test"
        password = secrets.token_urlsafe(30)
        post('/auth/register', {"email": address, "password": secrets.token_urlsafe(28), "displayName": who.title()})
        # No test inbox HTTP API and no reading application data. Private pipe only.
        proof = subprocess.run(compose + ['exec','-T','inbox-'+who,'python3','/qualification/read-mailbox.py',who],
                               stdout=subprocess.PIPE, check=True, timeout=55).stdout.decode('ascii')
        if len(proof) != 43: raise RuntimeError('Expected a delivered verification message')
        post('/auth/email/verify', {"code": proof, "password": password})
        users[who] = {"address": address, "password": password}
    host = users['alice']
    token = post('/auth/login', {"email": host['address'], "password": host['password']})['token']
    room = post('/rooms', {"gameId": "connect-four", "visibility": "public"}, token)
    # Public room setup is server-authorized; both installed clients still log in and join themselves.
    for who, user in users.items():
        with (SYNC / who).open('x',encoding='utf-8') as data:
            json.dump({**user, "code":room['code']}, data)
    print('PASS native setup: two independent IMAPS proofs consumed; server-authorized public room', flush=True)
    return str(uuid.UUID(room['roomId']))


def worker(who):
    import pyatspi as a11y
    from gi.repository import Gio, GLib

    user = json.loads((SYNC / who).read_text(encoding='utf-8'))
    (SYNC / who).unlink()
    profile = SYNC / ('profile-' + who)
    profile.mkdir()
    env = {**os.environ, "XDG_DATA_HOME":str(profile/'data'), "XDG_CACHE_HOME":str(profile/'cache'),
           "XDG_CONFIG_HOME":str(profile/'config'), "GTK_MODULES":"gail:atk-bridge", "NO_AT_BRIDGE":"0", "LANG":"en_US.UTF-8"}
    wm = subprocess.Popen(['openbox','--sm-disable'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    proc = None
    remote = None
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    bus.call_sync('org.a11y.Bus','/org/a11y/bus','org.freedesktop.DBus.Properties','Set',
                  GLib.Variant('(ssv)', ('org.a11y.Status','IsEnabled',GLib.Variant('b', True))), None, Gio.DBusCallFlags.NONE, 5000, None)
    desktop = a11y.Registry.getDesktop(0)

    def children(element):
        return [element.getChildAtIndex(i) for i in range(element.childCount)]

    def tree(element):
        todo = [element]
        seen = 0
        while todo and seen < 2000:
            node = todo.pop()
            if node is None: continue
            seen += 1
            yield node
            try: todo.extend(reversed(children(node)))
            except (GLib.Error, RuntimeError, LookupError): continue

    def frame(online):
        if proc.poll() is not None: raise RuntimeError(f'Installed process exited before {who} could continue')
        for app in children(desktop):
            if app is None or app.get_process_id() != proc.pid: continue
            frames = [entry for entry in children(app) if entry is not None and entry.getRoleName() in ('frame','window')]
            for entry in frames:
                if (ORIGIN in (entry.name or '')) == online and entry.getState().contains(a11y.STATE_SHOWING):
                    return entry
            # A document can set its own title. Identify the remote frame by exclusion of the
            # bundled window we have already observed, never by selecting an unrelated process.
            if online and len(frames) == 2:
                other = next((entry for entry in frames if entry != main_frame), None)
                if other: return other
        return None

    def advertised_action(node, label):
        try:
            interface = node.queryAction()
            names = [interface.getName(i) or '' for i in range(interface.nActions)]
            index = activation_index(label, node.getRoleName(), names)
            return (interface, index) if index is not None else None
        except (NotImplementedError, GLib.Error):
            return None

    def visible_caption(node):
        # WebKit can expose a link's caption through Text rather than Accessible.Name.
        # Never read an editable control or a password value for matching/logging.
        state = node.getState()
        if state.contains(a11y.STATE_EDITABLE) or node.getRoleName() == 'password text':
            return ()
        captions = [(node.name or '').strip()]
        try:
            interface = node.queryText()
            if interface.characterCount <= 160:
                captions.append(interface.getText(0, -1).strip())
        except (NotImplementedError, GLib.Error):
            pass
        return captions

    def matches_link(node, label):
        if label not in NAVIGATION:
            return False
        try:
            uri = node.queryHyperlink().getURI(0) or ''
            return uri.split('#', 1)[-1] == NAVIGATION[label][1:] and '#' in uri
        except (AttributeError, NotImplementedError, GLib.Error):
            return False

    def find(parent, text, action=False):
        for node in tree(parent):
            try:
                if node.getState().contains(a11y.STATE_DEFUNCT):
                    continue
                if text in visible_caption(node) or (action and matches_link(node, text)):
                    if not action or advertised_action(node, text) is not None:
                        return node
            except (GLib.Error, RuntimeError, LookupError):
                # A single detached React node is not the end of the accessible tree.
                continue
        return None

    def stage(label):
        print(f'Native {who}: {label}', flush=True)

    def press(parent, label):
        node = wait(f'{who} control {label}', lambda: find(parent, label, True))
        # Use the real UI once. Do not repeatedly trigger a navigation while waiting
        # for an implementation-specific AT-SPI action return value. The caller checks
        # the actual next view, turn or persisted result.
        selected = advertised_action(node, label)
        if selected is None:
            raise RuntimeError(f'Native control lost its action: {label}')
        interface, index = selected
        if not interface.doAction(index):
            raise RuntimeError(f'Native control refused its advertised action: {label}')

    def input_named(parent, label):
        matches = []
        for node in tree(parent):
            try:
                state = node.getState()
                if not is_keyboard_input(label, node.name, state.contains(a11y.STATE_EDITABLE),
                                         state.contains(a11y.STATE_DEFUNCT)):
                    continue
                # Only focus and normal keyboard input are required. Installed WebKitGTK
                # explicitly reported editable=True and no EditableText interface.
                node.queryComponent()
                matches.append(node)
            except (NotImplementedError, GLib.Error, LookupError):
                continue
        return matches[0] if len(matches) == 1 else None

    def inspect_picker(parent):
        # Only the bundled, pre-login window; never dump input contents or operator pages.
        safe_names = {'Online play', 'Connect to your Patriki server', 'Server HTTPS origin (no path)', 'Open server window'}
        observations = []
        for node in tree(parent):
            try:
                name = (node.name or '').strip()
                state = node.getState()
                editable = state.contains(a11y.STATE_EDITABLE)
                if name not in safe_names and not editable:
                    continue
                try:
                    node.queryEditableText()
                    edits_text = True
                except NotImplementedError:
                    edits_text = False
                observations.append({'name': name if name in safe_names else '[editable]',
                                     'role': node.getRoleName(), 'editable': editable,
                                     'editableTextInterface': edits_text,
                                     'focused': state.contains(a11y.STATE_FOCUSED)})
            except (GLib.Error, LookupError):
                continue
        stage('picker observation: ' + json.dumps(observations, ensure_ascii=False))

    def type_field(element, value):
        element.queryComponent().grabFocus()
        wait('editable field has native keyboard focus', lambda: element.getState().contains(a11y.STATE_FOCUSED))
        subprocess.run(['xdotool','key','--clearmodifiers','ctrl+a'], check=True)
        # Secrets enter only this dedicated X server via stdin. Not a process argument or log line.
        subprocess.run(['xdotool','type','--clearmodifiers','--file','-'], input=value.encode(), check=True)

    def normalize(parent):
        nodes_ready = lambda: find(parent,'English',True) or find(parent,'فارسی',True)
        wait(f'{who} frontend language switcher', nodes_ready)
        if find(parent, 'English', True):
            press(parent, 'English')
        wait(f'{who} English UI applied', lambda: find(parent, 'فارسی', True))

    main_frame = None
    def launch_and_join():
        nonlocal proc, main_frame, remote
        proc = subprocess.Popen([str(EXE)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        main_frame = wait(f'{who} installed main frame', lambda: frame(False))
        stage('installed main window identified by process')
        normalize(main_frame)
        # Snapshot only the bundled, pre-credential main frame on this worker's own
        # display. Do not inspect remote pages, values, browser storage or user mail.
        scene = []
        for node in tree(main_frame):
            try:
                role = node.getRoleName()
                state = node.getState()
                if state.contains(a11y.STATE_EDITABLE) or role == 'password text':
                    continue
                captions = visible_caption(node)
                safe_name = ' '.join((node.name or '').split())[:80]
                safe_text = [s for s in captions if s and s != safe_name]
                try:
                    acts = [node.queryAction().getName(i) for i in range(node.queryAction().nActions)]
                except NotImplementedError:
                    acts = []
                scene.append({'role':role, 'name':safe_name, 'text':[s[:80] for s in safe_text[:1]],
                              'actions':acts, 'focused':state.contains(a11y.STATE_FOCUSED),
                              'showing':state.contains(a11y.STATE_SHOWING)})
            except (GLib.Error, RuntimeError, LookupError):
                continue
        stage('main frame before first navigation: ' + json.dumps(scene[:120], ensure_ascii=False))
        press(main_frame,'Online play')
        try:
            entry = wait(f'{who} server picker', lambda: input_named(main_frame, 'Server HTTPS origin (no path)'))
        finally:
            inspect_picker(main_frame)
        type_field(entry,ORIGIN)
        press(main_frame,'Open server window')
        remote = wait(f'{who} origin-pinned native server window', lambda: frame(True))
        stage('separate operator window identified')
        normalize(remote)
        press(remote,'Online account')
        email_field = wait(f'{who} email field', lambda: input_named(remote, 'Email address'))
        password_field = wait(f'{who} password field', lambda: input_named(remote, 'Password'))
        type_field(email_field, user['address'])
        type_field(password_field, user['password'])
        press(remote,'Continue')
        wait(f'{who} authenticated profile', lambda: find(remote,'You are signed in.'))
        stage('signed in through the operator UI')
        press(remote,'Online play')
        press(remote,'Continue with my account')
        entry = wait(f'{who} join-code field', lambda: input_named(remote, 'Room code'))
        type_field(entry,user['code'])
        subprocess.run(['xdotool','key','Return'], check=True)
        stage('submitted room join through the UI')

    def close():
        if proc is None or proc.poll() is not None: return
        # WM_CLOSE both views of this process only. A forced kill is not a passing shutdown.
        lines = subprocess.check_output(['wmctrl','-lp'],text=True).splitlines()
        windows = [line.split()[0] for line in lines if len(line.split()) >= 3 and line.split()[2] == str(proc.pid)]
        for window in reversed(windows):
            subprocess.run(['wmctrl','-ic',window],check=True)
        proc.wait(timeout=12)
        if proc.returncode != 0: raise RuntimeError('Installed native client did not quit normally')

    try:
        launch_and_join()
        for turn, column in enumerate([3,4,3,4,3,4,3]):
            if turn % 2 != (0 if who == 'alice' else 1): continue
            if turn: wait('opponent committed previous move', (SYNC / f'move-{turn}').exists, 45)
            wait(f'{who} authoritative turn', lambda: find(remote, 'Your turn'))
            if who == 'bob' and turn == 1:
                close()
                launch_and_join()
                wait('same native account recovered its turn', lambda: find(remote, 'Your turn'))
                print('PASS installed native peer closed, restarted, authenticated and recovered its seat', flush=True)
            press(remote, f'Drop a disc in column {column + 1}')
            wait('server advanced native turn', lambda: not find(remote,'Your turn'))
            (SYNC / f'move-{turn+1}').touch(exist_ok=False)
        wait(f'{who} received verified native result', lambda: find(remote,'Result confirmed by the server.'), 45)
        print(f'PASS installed native {who}: isolated HTTPS window, authenticated seat, completed verified match', flush=True)
        close()
    finally:
        if proc and proc.poll() is None: proc.terminate()
        wm.terminate()
        wm.wait(timeout=10)


def run():
    os.umask(0o077)
    SYNC.mkdir()
    room_id = initialize()
    processes = []
    try:
        for index, user in enumerate(('alice','bob')):
            args = ['xvfb-run','-n',str(130+index),'-a','dbus-run-session','--','/usr/bin/python3',__file__,'--client',user]
            processes.append(subprocess.Popen(args))
        expiry = time.monotonic() + 160
        while time.monotonic() < expiry:
            statuses = [proc.poll() for proc in processes]
            if any(code not in (None,0) for code in statuses): raise RuntimeError('A native client failed')
            if statuses == [0,0]: break
            time.sleep(0.3)
        else: raise RuntimeError('Native pair timed out')
        (SECRETS / 'qualified-native-room').write_text(room_id+'\n', encoding='ascii')
    finally:
        for proc in processes:
            if proc.poll() is None: proc.terminate()


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--client' and sys.argv[2] in ('alice','bob'):
        worker(sys.argv[2])
    else:
        run()
