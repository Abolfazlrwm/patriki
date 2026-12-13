"""Use the installed Tauri shell and its real remote WebViews. No injected application API,
relaxed TLS, public endpoint, development guest or browser-storage authentication shortcut.
The two workers have distinct X servers, D-Bus sessions, data directories and login details.
"""
import json
import os
from pathlib import Path
import secrets
import ssl
import subprocess
import sys
import time
import urllib.request
import uuid

from native_controls import NAVIGATION, activation_index, displayed_board, expected_board, is_keyboard_input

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
    request = urllib.request.Request(ORIGIN + "/api" + path, data=None if body is None else json.dumps(body).encode(), headers=headers)
    with urllib.request.urlopen(request, context=ssl.create_default_context(cafile=str(SECRETS / "ca.crt")), timeout=10) as response:
        raw = response.read()
        return json.loads(raw) if raw else None


def initialize():
    users = {}
    compose = ["docker", "compose", "-f", "infrastructure/docker/compose.online.yml", "-f",
               "tools/release/online-qualification/compose.qualification.yml", "-p", "patriki-ci-online"]
    for who in ("alice", "bob"):
        address = who + "@patriki-qa.test"
        # An unmodified US keyboard can type these 256 random bits without modifier
        # synthesis. Production password rules and the separate multilingual tests still apply.
        password = secrets.token_hex(32)
        post('/auth/register', {"email": address, "password": secrets.token_urlsafe(28), "displayName": who.title()})
        # No test inbox HTTP API and no reading application data. Private pipe only.
        proof = subprocess.run(compose + ['exec','-T','inbox-'+who,'python3','/qualification/read-mailbox.py',who],
                               stdout=subprocess.PIPE, check=True, timeout=55).stdout.decode('ascii')
        if len(proof) != 43: raise RuntimeError('Expected a delivered verification message')
        post('/auth/email/verify', {"code": proof, "password": password})
        users[who] = {"address": address, "password": password}
    for who, user in users.items():
        with (SYNC / who).open('x', encoding='utf-8') as data:
            json.dump(user, data)
    print('PASS native setup: two independent IMAPS proofs consumed', flush=True)


def signal(name, value):
    # Publish a complete checkpoint before the other desktop may read it.
    destination = SYNC / name
    temporary = destination.with_suffix('.partial')
    with temporary.open('x', encoding='ascii') as handle:
        handle.write(value)
    temporary.rename(destination)


def worker(who):
    import pyatspi as a11y
    from gi.repository import Gio, GLib
    from PIL import Image
    from Xlib import X, display

    user = json.loads((SYNC / who).read_text(encoding='utf-8'))
    (SYNC / who).unlink()
    profile = SYNC / ('profile-' + who)
    profile.mkdir()
    env = {**os.environ, "XDG_DATA_HOME":str(profile/'data'), "XDG_CACHE_HOME":str(profile/'cache'),
           "XDG_CONFIG_HOME":str(profile/'config'), "GTK_MODULES":"gail:atk-bridge", "NO_AT_BRIDGE":"0", "LANG":"en_US.UTF-8"}
    wm = subprocess.Popen(['openbox','--sm-disable'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    proc = None
    remote = None
    x_server = display.Display()
    root = x_server.screen().root
    remote_xid = None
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

    def type_field(element, value, verify_email=False):
        element.queryComponent().grabFocus()
        wait('editable field has native keyboard focus', lambda: element.getState().contains(a11y.STATE_FOCUSED))
        subprocess.run(['xdotool','key','--clearmodifiers','ctrl+a'], check=True)
        # Secrets enter only this dedicated X server via stdin. Not a process argument or log line.
        subprocess.run(['xdotool', 'type', '--clearmodifiers', '--file', '-'], input=value.encode(), check=True)
        # Compare only the known test mailbox address. Never read a password or
        # serialize any field value; accessibility actions and real key events are asynchronous.
        if verify_email:
            text_interface = element.queryText()
            wait('public test mailbox typed into the intended control',
                 lambda: text_interface.getText(0, -1) == value)
        else:
            try:
                text_interface = element.queryText()
            except NotImplementedError:
                return
            wait('keyboard input reached the control at the expected length',
                 lambda: text_interface.characterCount == len(value))

    def normalize(parent):
        nodes_ready = lambda: find(parent,'English',True) or find(parent,'فارسی',True)
        wait(f'{who} frontend language switcher', nodes_ready)
        if find(parent, 'English', True):
            press(parent, 'English')
        wait(f'{who} English UI applied', lambda: find(parent, 'فارسی', True))

    main_frame = None
    def launch_lobby():
        nonlocal proc, main_frame, remote, remote_xid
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
        def owned_windows():
            rows = subprocess.check_output(['wmctrl', '-lp'], text=True).splitlines()
            return {int(parts[0], 16) for row in rows if len(parts := row.split()) >= 3
                    and parts[2] == str(proc.pid)}

        bundled_windows = owned_windows()
        if len(bundled_windows) != 1:
            raise RuntimeError('Expected exactly one managed bundled window before the handoff')
        press(main_frame, 'Open server window')
        remote = wait(f'{who} origin-pinned native server window', lambda: frame(True))
        def new_operator_window():
            created = owned_windows() - bundled_windows
            return next(iter(created)) if len(created) == 1 else None

        remote_xid = wait('new managed operator window belonging to this process', new_operator_window)
        subprocess.run(['wmctrl', '-ir', hex(remote_xid), '-b', 'add,maximized_vert,maximized_horz'], check=True)
        subprocess.run(['wmctrl', '-ia', hex(remote_xid)], check=True)
        wait('operator window actually has X keyboard focus', lambda: int(subprocess.check_output(
            ['xdotool', 'getactivewindow'], text=True)) == remote_xid)
        stage('separate operator window identified')
        normalize(remote)
        press(remote,'Online account')
        email_field = wait(f'{who} email field', lambda: input_named(remote, 'Email address'))
        password_field = wait(f'{who} password field', lambda: input_named(remote, 'Password'))
        type_field(email_field, user['address'], verify_email=True)
        type_field(password_field, user['password'])
        press(remote,'Continue')
        def sign_in_outcome():
            if find(remote, 'You are signed in.'):
                return True
            # Emit only a fixed category; never log remote forms, mailbox addresses,
            # response bodies or credential text, even when a real sign-in fails.
            errors = {
                'invalid': 'The credentials or recovery code are invalid, or the session has expired.',
                'unavailable': 'The account service is unavailable. Offline games still work.',
                'busy': 'The server is busy. Try again shortly.',
                'input': 'Check the information and try again.',
                'limited': 'Too many attempts. Wait before trying again.',
            }
            for category, caption in errors.items():
                if find(remote, caption):
                    raise RuntimeError(f'Installed sign-in refused: {category}')
            return False

        wait(f'{who} authenticated profile', sign_in_outcome)
        stage('signed in through the operator UI')
        press(remote,'Online play')
        press(remote,'Continue with my account')
        wait(f'{who} online lobby', lambda: input_named(remote, 'Room code'))

    def join_code(code):
        entry = wait(f'{who} join-code field', lambda: input_named(remote, 'Room code'))
        type_field(entry, code)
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

    def choose(label, key):
        # Native keyboard selection. The subsequent public discovery query AND the
        # installed host's rendered room code prove which game/control was selected.
        def focused_control():
            for node in tree(remote):
                try:
                    name = (node.name or '').strip()
                    state = node.getState()
                    if not (name == label or name.startswith(label + ' ')):
                        continue
                    if not state.contains(a11y.STATE_FOCUSABLE) or state.contains(a11y.STATE_DEFUNCT):
                        continue
                    node.queryComponent().grabFocus()
                    if state.contains(a11y.STATE_FOCUSED) or node.getState().contains(a11y.STATE_FOCUSED):
                        return node
                except (GLib.Error, NotImplementedError, LookupError):
                    continue
            return None
        try:
            wait(f'{who} keyboard selection for {label}', focused_control)
        except RuntimeError:
            for node in tree(remote):
                try:
                    state = node.getState()
                    name = (node.name or '').strip()
                    if (state.contains(a11y.STATE_FOCUSABLE) or name in ('Game', 'Room visibility')):
                        allowed = ('Game', 'Room visibility', 'Four in a Row', 'Public', 'Private', 'Room code')
                        stage('lobby control: ' + json.dumps({
                            'label': next((s for s in allowed if name == s or name.startswith(s + ' ')), '[other]'),
                            'role': node.getRoleName(), 'focusable': state.contains(a11y.STATE_FOCUSABLE),
                        }))
                except (GLib.Error, LookupError):
                    continue
            raise
        subprocess.run(['xdotool', 'key', '--clearmodifiers', 'alt+Down', 'Home', key, 'Return'], check=True)

    def rendered_board():
        # Only sample the visible, public game surface of this worker's already
        # authenticated foreground window. Never persist images, account or inbox pages.
        current = root.get_full_property(x_server.intern_atom('_NET_ACTIVE_WINDOW'), X.AnyPropertyType)
        if current is None or int(current.value[0]) != remote_xid:
            return None
        window = x_server.create_resource_object('window', remote_xid)
        geom = window.get_geometry()
        pos = root.translate_coords(window, 0, 0)
        shot = root.get_image(pos.x, pos.y, geom.width, geom.height, X.ZPixmap, 0xffffffff)
        if not shot or shot.depth != 24:
            raise RuntimeError('Expected the isolated 24-bit game display')
        return displayed_board(Image.frombytes('RGB', (geom.width, geom.height), shot.data, 'raw', 'BGRX'))

    def observe(moves):
        expected = expected_board(moves)
        wait('installed game board is present', lambda: find(remote, 'Drop a disc in column 1'))
        last = None
        def matches_screen():
            nonlocal last
            last = rendered_board()
            return last == expected
        try:
            wait(f'{who} rendered 42-cell board at turn {len(moves)}', matches_screen)
        except RuntimeError:
            stage(f'board read: turn={len(moves)} expected={expected} observed={last or "no complete board"}')
            raise
        return last

    counterpart = 'bob' if who == 'alice' else 'alice'

    def compare_boards(game, moves):
        prefix = f'board-{game}-{len(moves)}-'
        observed = observe(moves)
        signal(prefix + who, observed)
        peer = SYNC / (prefix + counterpart)
        wait('other installed client observed the same turn', peer.exists, 50)
        if peer.read_text(encoding='ascii') != observed:
            raise RuntimeError('The two installed clients displayed different boards')

    try:
        launch_lobby()
        seen_rooms = set()
        reader_token = None
        if who == 'alice':
            reader_token = post('/auth/login', {'email': user['address'], 'password': user['password']})['token']
        for game, columns in enumerate(([3, 4, 3, 4, 3, 4, 3], [1, 5, 1, 5, 1, 5, 1]), start=1):
            if game == 2:
                press(remote, 'Back to online play')
                wait('back in the native lobby', lambda: input_named(remote, 'Room code'))
            room_signal = SYNC / f'room-{game}'
            if who == 'alice':
                choose('Game', 'f')
                choose('Room visibility', 'Down')
                press(remote, 'Create room')
                def public_listing():
                    listing = post('/rooms?gameId=connect-four&limit=10', None, reader_token)['rooms']
                    rooms = [room for room in listing if room['roomId'] not in seen_rooms]
                    return rooms[0] if len(rooms) == 1 else None
                try:
                    room = wait('native-created public Four in a Row room is discoverable', public_listing)
                except Exception:
                    own = post('/rooms/mine', None, reader_token)['rooms']
                    listed = post('/rooms?limit=10', None, reader_token)['rooms']
                    stage('Room selection: own game IDs=' + str([r['gameId'] for r in own])
                          + '; public game IDs=' + str([r['gameId'] for r in listed]))
                    raise
                room_id = str(uuid.UUID(room['roomId']))
                code = room['code']
                wait('room code is rendered in the installed host lobby', lambda: find(remote, code))
                seen_rooms.add(room_id)
                signal(room_signal.name, json.dumps({'id': room_id, 'code': code}))
                stage(f'created public room {game} using the installed host UI')
            else:
                wait('native host created room', room_signal.exists, 55)
                code = json.loads(room_signal.read_text(encoding='ascii'))['code']
                join_code(code)
            compare_boards(game, [])
            for turn, column in enumerate(columns):
                if game == 2 and turn == 1:
                    if who == 'bob':
                        close()
                        wait('opponent saw the disconnect', (SYNC / 'away-observed').exists)
                        launch_lobby()
                        join_code(code)
                        wait('same account recovered its turn', lambda: find(remote, 'Your turn'))
                        if observe(columns[:1]) != (SYNC / 'board-2-1-bob').read_text(encoding='ascii'):
                            raise RuntimeError('Restarted seat did not recover its previously displayed board')
                        stage('restarted, reauthenticated and recovered the exact board in match two')
                    else:
                        wait('opponent disconnect reported in the installed host UI',
                             lambda: find(remote, 'Your opponent lost the connection. The game continues when they return.'))
                        signal('away-observed', 'true')
                if turn % 2 == (0 if who == 'alice' else 1):
                    wait(f'{who} authoritative turn', lambda: find(remote, 'Your turn'))
                    press(remote, f'Drop a disc in column {column + 1}')
                    wait('server advanced native turn', lambda: not find(remote, 'Your turn'))
                compare_boards(game, columns[:turn + 1])
            wait(f'{who} received verified native result', lambda: find(remote, 'Result confirmed by the server.'), 45)
            stage(f'PASS game {game}: all 42 cells matched on both displays at every turn; result confirmed')
        close()
        stage('PASS normal native shutdown')
    finally:
        if proc and proc.poll() is None: proc.terminate()
        wm.terminate()
        wm.wait(timeout=10)
        x_server.close()


def run():
    os.umask(0o077)
    SYNC.mkdir()
    initialize()
    processes = []
    try:
        for index, user in enumerate(('alice','bob')):
            args = ['xvfb-run','-n',str(130+index),'-a', '-s', '-screen 0 1280x1024x24', 'dbus-run-session','--','/usr/bin/python3',__file__,'--client',user]
            processes.append(subprocess.Popen(args))
        # Two full matches, a process restart and bilateral screen barriers.
        expiry = time.monotonic() + 240
        while time.monotonic() < expiry:
            statuses = [proc.poll() for proc in processes]
            if any(code not in (None,0) for code in statuses): raise RuntimeError('A native client failed')
            if statuses == [0,0]: break
            time.sleep(0.3)
        else: raise RuntimeError('Native pair timed out')
        ids = [str(uuid.UUID(json.loads((SYNC / f'room-{game}').read_text(encoding='ascii'))['id']))
               for game in (1, 2)]
        if ids[0] == ids[1]:
            raise RuntimeError('Expected two different native games')
        (SECRETS / 'qualified-native-rooms').write_text('\n'.join(ids) + '\n', encoding='ascii')
    finally:
        for proc in processes:
            if proc.poll() is None: proc.terminate()


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--client' and sys.argv[2] in ('alice','bob'):
        worker(sys.argv[2])
    else:
        run()
