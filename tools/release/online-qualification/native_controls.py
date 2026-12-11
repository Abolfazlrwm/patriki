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


def longest_span(projection):
    """Largest contiguous occupied interval; a disconnected logo is not a board."""
    start = None
    best = (0, 0)
    for index, occupied in enumerate([*projection, 0]):
        if occupied and start is None:
            start = index
        if not occupied and start is not None:
            if index - start > best[1] - best[0]:
                best = (start, index)
            start = None
    return best


def displayed_board(image):
    """Read the seven-by-six SVG as displayed, without WebView or server state.

    Locate the blue board plate within the game window. Both themes and the normal
    hover/focus overlays are supported. Reject clipped boards and unknown cells.
    Output rows run top to bottom; 0 is empty, 1 is saffron and 2 is pomegranate.
    """
    from PIL import ImageChops

    channels = image.convert('RGB').split()
    mask = None
    for base in ((29, 69, 140), (24, 55, 102)):
        for overlay in (0, 0.10, 0.15):
            rgb = [round(value + (255 - value) * overlay) for value in base]
            parts = [channel.point([255 if abs(i - target) <= 2 else 0 for i in range(256)])
                     for channel, target in zip(channels, rgb)]
            color = ImageChops.darker(parts[0], ImageChops.darker(parts[1], parts[2]))
            mask = color if mask is None else ImageChops.lighter(mask, color)
    top, bottom = longest_span(mask.getprojection()[1])
    if bottom - top < 60:
        return None
    left, right = longest_span(mask.crop((0, top, image.width, bottom)).getprojection()[0])
    width, height = right - left, bottom - top
    if abs(6 * width - 7 * height) > 0.025 * 7 * height:
        return None
    palette = ((0, (248, 246, 241)), (0, (11, 13, 23)), (1, (242, 165, 22)), (2, (217, 56, 74)))
    board = []
    for row in range(6):
        for col in range(7):
            # Outside the ring/cross marker, well inside the disc and its outline.
            x = left + int((col + 0.73) * width / 7)
            y = top + int((row + 0.50) * height / 6)
            pixel = image.getpixel((x, y))
            error, cell = min((max(abs(a - b) for a, b in zip(pixel, rgb)), value) for value, rgb in palette)
            if error > 42:
                return None
            board.append(str(cell))
    return ''.join(board)


def expected_board(moves):
    board = ['0'] * 42
    heights = [0] * 7
    for turn, col in enumerate(moves):
        if col not in range(7) or heights[col] >= 6:
            raise ValueError('Illegal qualification fixture move')
        board[(5 - heights[col]) * 7 + col] = str(1 + turn % 2)
        heights[col] += 1
    return ''.join(board)
