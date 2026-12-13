import unittest

from native_controls import activation_index, displayed_board, expected_board, is_keyboard_input


class InstalledWebKitControlTests(unittest.TestCase):
    def test_observed_anchor_not_the_identically_named_heading(self):
        self.assertEqual(activation_index("Online play", "form", ["jump"]), 0)
        self.assertIsNone(activation_index("Online play", "document frame", [""]))
        self.assertIsNone(activation_index("Online play", "form", ["select"]))

    def test_selects_advertised_action_not_first_or_arbitrary_form(self):
        self.assertEqual(activation_index("Online account", "form", ["", "jump"]), 1)
        self.assertEqual(activation_index("Open server window", "push button", ["press"]), 0)
        self.assertIsNone(activation_index("Open server window", "form", ["jump"]))

    def test_picker_is_keyboard_editable_without_an_editabletext_api(self):
        label = 'Server HTTPS origin (no path)'
        # Observed role was "embedded", and queryEditableText was unavailable. The
        # noneditable picker heading and a different editable field must not match.
        self.assertTrue(is_keyboard_input(label, label, True, False))
        self.assertFalse(is_keyboard_input(label, label, False, False))
        self.assertFalse(is_keyboard_input(label, 'Room code', True, False))
        self.assertFalse(is_keyboard_input(label, label, True, True))


    def test_screen_decoder_distinguishes_cells_clipping_and_unrecognized_pieces(self):
        from PIL import Image, ImageDraw

        # Tile 30px; intentionally add a disconnected blue UI decoration above it.
        image = Image.new('RGB', (250, 220), 'white')
        draw = ImageDraw.Draw(image)
        draw.rectangle((3, 2, 11, 6), fill='#1d458c')
        draw.rectangle((12, 20, 221, 199), fill='#1d458c')
        for row in range(6):
            for col in range(7):
                x, y = 27 + 30 * col, 35 + 30 * row
                color = {(5, 2): '#f2a516', (4, 2): '#d9384a'}.get((row, col), '#f8f6f1')
                draw.ellipse((x - 11, y - 11, x + 11, y + 11), fill=color)
        self.assertEqual(displayed_board(image), expected_board([2, 2]))
        self.assertNotEqual(displayed_board(image), expected_board([2, 3]))
        self.assertIsNone(displayed_board(image.crop((0, 0, 250, 170))))
        draw.rectangle((91, 182, 96, 188), fill='green')
        self.assertIsNone(displayed_board(image))


if __name__ == "__main__":
    unittest.main()
