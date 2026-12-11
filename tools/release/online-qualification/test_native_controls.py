import unittest

from native_controls import activation_index


class InstalledWebKitControlTests(unittest.TestCase):
    def test_observed_anchor_not_the_identically_named_heading(self):
        self.assertEqual(activation_index("Online play", "form", ["jump"]), 0)
        self.assertIsNone(activation_index("Online play", "document frame", [""]))
        self.assertIsNone(activation_index("Online play", "form", ["select"]))

    def test_selects_advertised_action_not_first_or_arbitrary_form(self):
        self.assertEqual(activation_index("Online account", "form", ["", "jump"]), 1)
        self.assertEqual(activation_index("Open server window", "push button", ["press"]), 0)
        self.assertIsNone(activation_index("Open server window", "form", ["jump"]))


if __name__ == "__main__":
    unittest.main()
