"""Policy and packaging regression tests, never a signing or device qualification result."""
import hashlib
import importlib.util
from pathlib import Path
import struct
import subprocess
import unittest
from unittest.mock import patch

import android_signing as signer


spec = importlib.util.spec_from_file_location('apk_checks', Path(__file__).with_name('verify-android.py'))
checks = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checks)


class SigningPolicyTests(unittest.TestCase):
    def test_no_automatic_signing_in_ci_or_without_authority(self):
        with patch.object(signer.subprocess, 'run') as command:
            for environment in ({}, {'CI': 'true'}, {'GITHUB_ACTIONS': 'true'}):
                with self.subTest(environment=tuple(environment)), self.assertRaises(ValueError):
                    signer.signing_inputs(environment, Path.cwd())
            command.assert_not_called()

    def test_signer_parser_requires_pinned_certificate_and_both_app_signature_schemes(self):
        # Parser inputs are text, not certificates or proof of a real APK signature.
        digest = hashlib.sha256(b'parser input').hexdigest()
        other = hashlib.sha256(b'different identity').hexdigest()
        lines = [
            'Verified using v2 scheme (APK Signature Scheme v2): true',
            'Verified using v3 scheme (APK Signature Scheme v3): true',
            f'Signer #1 certificate SHA-256 digest: {digest}',
        ]
        example = '\n'.join(lines)
        colon_pin = bytes.fromhex(digest).hex(':').upper()
        self.assertEqual(signer.check_signer(example, colon_pin), digest)
        for invalid in [
            example.replace(digest, other), example.replace('certificate', 'public key'),
            example.replace('true', 'false', 1), example.replace('v3 scheme', 'v1 scheme'),
            example + f'\nSigner #2 certificate SHA-256 digest: {other}',
            example + '\nSigner #1 certificate DN: CN=Android Debug, O=Android',
        ]:
            with self.assertRaises(ValueError):
                signer.check_signer(invalid, colon_pin)
        for bad_pin in ('', digest[:-1], digest + ':', 'not a digest'):
            with self.assertRaises(ValueError):
                signer.fingerprint(bad_pin)

    def test_wrong_keystore_certificate_stops_before_apksigner_is_run(self):
        root = Path.cwd().resolve()
        jar = root / 'apps/mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk'
        requested = hashlib.sha256(b'required identity').hexdigest()
        with patch.object(signer, 'signing_inputs', return_value=(Path('not-opened'), 'owner', requested)), \
                patch.dict(signer.os.environ, {'JAVA_HOME': str(root)}), \
                patch.object(Path, 'is_file', return_value=True), \
                patch.object(signer.subprocess, 'run', return_value=subprocess.CompletedProcess(
                    [], 0, stdout=b'non-certificate parser fixture')) as command:
            with self.assertRaisesRegex(ValueError, 'identity not approved'):
                signer.sign_local(jar, root, '0.7.1')
            self.assertEqual(command.call_count, 1)
            self.assertIn('-exportcert', command.call_args.args[0])

    def test_payload_change_rejected_even_before_signature_validation(self):
        with patch.object(signer, 'apk_entries', side_effect=[{'app': b'one'}, {'app': b'two'}]), \
                patch.object(signer.subprocess, 'run') as command, self.assertRaisesRegex(ValueError, 'payload'):
            try:
                signer.verified_signed_copy(None, None, None, None)
            finally:
                command.assert_not_called()


class PackagingPolicyTests(unittest.TestCase):
    def test_permissions_keep_camera_delegated_and_lan_declared(self):
        permissions = '\n'.join(f"uses-permission: name='android.permission.{name}'" for name in checks.PERMISSIONS)
        checks.check_permissions(permissions, checks.CAPTURE)
        for invalid in [
            permissions.replace('ACCESS_LOCAL_NETWORK', 'CAMERA'),
            permissions + "\nuses-permission: name='android.permission.READ_CONTACTS'",
            permissions + "\nuses-permission-sdk-23: name='android.permission.CAMERA'",
            permissions + '\napplication-debuggable', permissions + '\napplication-testOnly',
        ]:
            with self.assertRaises(ValueError):
                checks.check_permissions(invalid, checks.CAPTURE)
        with self.assertRaises(ValueError):
            checks.check_permissions(permissions, '')

    def test_block_development_endpoints_without_rejecting_bundled_origins(self):
        checks.check_web_asset(b'https://localhost https://tauri.localhost http://ipc.localhost /api/')
        for marker in (b'http://127.0.0.1:5317', b'http://localhost:3317', b'ws://[::1]:5317',
                       b'sourceMappingURL=data:', b'postgresql://', b'BEGIN PRIVATE KEY'):
            with self.assertRaises(ValueError):
                checks.check_web_asset(marker)

    def test_elf_payload_must_support_16k_pages_independently_of_zip_alignment(self):
        header = bytearray(120)
        struct.pack_into('<Q', header, 32, 64)
        struct.pack_into('<HH', header, 54, 56, 1)
        struct.pack_into('<I', header, 64, 1)
        struct.pack_into('<Q', header, 112, 16384)
        checks.check_alignment(header)
        for position, value in ((112, 4096), (80, 4096), (64, 0)):
            changed = bytearray(header)
            struct.pack_into('<Q', changed, position, value)
            with self.assertRaises(ValueError):
                checks.check_alignment(changed)


if __name__ == '__main__':
    unittest.main()
