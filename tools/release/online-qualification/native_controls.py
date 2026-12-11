"""AT-SPI activation selection for the isolated, process-owned native UI test."""

NAVIGATION = {"Online play": "#/online", "Online account": "#/account"}
BUTTON_ROLES = {"push button", "button", "radio button"}


def activation_index(label, role, action_names):
    """Return the matching advertised action, not an assumed action at index zero.

    WebKitGTK on the qualification runner exposes real HTML anchors as `form` with
    an AT-SPI `jump` action. The identically captioned heading has no such action.
    A role alone, including `form`, never authorizes activation.
    """
    names = [name.strip().casefold() for name in action_names]
    if label in NAVIGATION:
        if "jump" in names:
            return names.index("jump")
        if role != "link":
            return None
        accepted = ("activate", "click", "press")
    else:
        if role not in BUTTON_ROLES:
            return None
        accepted = ("press", "click", "activate")
    return next((names.index(action) for action in accepted if action in names), None)


def is_keyboard_input(label, name, editable, defunct):
    """Match only the requested live, editable field. Do not inspect its contents."""
    return bool(label) and not defunct and editable and (name or '').strip() == label
