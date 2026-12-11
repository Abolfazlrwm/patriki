import unittest

from native_controls import activation_index, is_keyboard_input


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


if __name__ == "__main__":
    unittest.main()
