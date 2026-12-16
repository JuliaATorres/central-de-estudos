import os
import unittest
from unittest.mock import patch

from backend_preview_render import create_selected_preview


class PreviewModeTests(unittest.TestCase):
    def test_default_preserves_token_mode(self):
        with patch.dict(os.environ, {}, clear=True), patch('backend_preview_render.create_preview') as legacy:
            self.assertIs(create_selected_preview(), legacy.return_value)

    def test_google_mode_uses_only_google_factory(self):
        with patch.dict(os.environ, {'PREVIEW_AUTH_MODE': 'google'}), \
                patch('backend_preview_google.create_google_preview') as google, \
                patch('backend_preview_render.create_preview') as legacy:
            self.assertIs(create_selected_preview(), google.return_value)
            legacy.assert_not_called()
            google.side_effect = RuntimeError('configuration missing')
            with self.assertRaises(RuntimeError):
                create_selected_preview()
            legacy.assert_not_called()

    def test_unknown_mode_fails_closed(self):
        with patch.dict(os.environ, {'PREVIEW_AUTH_MODE': 'unknown'}):
            with self.assertRaises(RuntimeError):
                create_selected_preview()
