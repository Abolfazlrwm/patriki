"""Explicit owner-side signing of a verified release APK. No key generation or publication."""
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile


PIN = 'PATRIKI_ANDROID_CERT_SHA256'
KEYSTORE = 'PATRIKI_ANDROID_KEYSTORE'
ALIAS = 'PATRIKI_ANDROID_KEY_ALIAS'
STORE_PASSWORD = 'PATRIKI_ANDROID_STORE_PASSWORD'
KEY_PASSWORD = 'PATRIKI_ANDROID_KEY_PASSWORD'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sdk_tool(directory, name):
    suffix = ('.bat' if name == 'apksigner' else '.exe') if os.name == 'nt' else ''
    tool = directory / (name + suffix)
    require(tool.is_file(), 'Missing required Android SDK build tool')
    return tool


def fingerprint(value):
    value = value.strip()
    require(re.fullmatch(r'(?:[0-9A-Fa-f]{64}|(?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})', value),
            'Expected an independently approved SHA-256 signing certificate fingerprint')
    return value.replace(':', '').lower()


def check_signer(report, pin):
    # These are signer certificate digests, not source stamps, APK hashes or public key hashes.
    matching = re.findall(r'^Signer #(\d+) certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$', report, re.M)
    require(len(matching) == 1 and matching[0][0] == '1', 'Expected exactly one app signer')
    require(matching[0][1].lower() == fingerprint(pin), 'Signing identity does not match the approved certificate')
    require(not re.search(r'CN\s*=\s*Android Debug\b', report, re.I), 'Debug signer rejected')
    for scheme in ('v2', 'v3'):
        require(re.search(rf'^Verified using {scheme} scheme [^\n]*: true\s*$', report, re.M),
                'Both v2 and v3 Android signatures must verify')
    return matching[0][1].lower()


def apk_entries(path):
    with ZipFile(path) as archive:
        records = archive.infolist()
        require(len({item.filename for item in records}) == len(records), 'Repeated ZIP member')
        return {item.filename: hashlib.sha256(archive.read(item)).digest() for item in records}


def verified_signed_copy(unsigned, signed, tools, pin):
    require(apk_entries(unsigned) == apk_entries(signed), 'Signing changed the application payload')
    subprocess.run([sdk_tool(tools, 'zipalign'), '-c', '-P', '16', '4', signed], check=True, capture_output=True)
    inspection = subprocess.run([
        sdk_tool(tools, 'apksigner'), 'verify', '--verbose', '--print-certs', signed,
    ], capture_output=True, text=True)
    require(inspection.returncode == 0, 'Android SDK signature verification failed')
    return check_signer(inspection.stdout, pin)


def signing_inputs(env, root):
    require(not env.get('CI') and not env.get('GITHUB_ACTIONS'),
            'Local release signing must never run in the PR or build job')
    require(all(env.get(name) for name in (KEYSTORE, ALIAS, STORE_PASSWORD, KEY_PASSWORD, PIN)),
            'No complete authorized Android signing configuration supplied')
    pin = fingerprint(env[PIN])
    source = Path(env[KEYSTORE])
    require(source.is_absolute() and source.is_file() and not source.resolve().is_relative_to(root),
            'An existing owner-managed keystore outside the repository is required')
    require(re.fullmatch(r'[A-Za-z0-9_.-]{1,128}', env[ALIAS]), 'Invalid release alias')
    require(env[ALIAS].lower() != 'androiddebugkey', 'Debug alias rejected')
    return source.resolve(), env[ALIAS], pin


def confirm_public_certificate(store, alias, pin):
    # Check the public DER certificate before signing anything. Avoid parsing localized output.
    java_home = os.environ.get('JAVA_HOME')
    require(java_home and Path(java_home).is_absolute(), 'Use the approved JDK')
    keytool = Path(java_home) / 'bin' / ('keytool.exe' if os.name == 'nt' else 'keytool')
    require(keytool.is_file(), 'Missing JDK certificate tool')
    public = subprocess.run([
        keytool, '-exportcert', '-keystore', store, '-alias', alias,
        '-storepass:env', STORE_PASSWORD,
    ], capture_output=True, stdin=subprocess.DEVNULL)
    require(public.returncode == 0 and public.stdout and hashlib.sha256(public.stdout).hexdigest() == pin,
            'Keystore identity not approved; no signing attempted')


def sign_local(unsigned, tools, version):
    # This mode is opt-in. Gradle and PR jobs never need or receive any signing material.
    root = Path.cwd().resolve()
    store, alias, pin = signing_inputs(os.environ, root)
    require(re.fullmatch(r'[0-9]+[.][0-9]+[.][0-9]+', version), 'Invalid version')
    require(unsigned.resolve() == root / 'apps/mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk',
            'Only sign the reviewed release output')
    confirm_public_certificate(store, alias, pin)
    release = root / 'release'
    require(not release.is_symlink() and release.resolve().is_relative_to(root), 'Invalid release directory')
    release.mkdir(exist_ok=True)
    destination = release / f'{version}-signed-internal'
    require(not destination.exists() and not destination.is_symlink(), 'Refusing to replace a previous build')
    filename = f'patriki_{version}_android_release.apk'
    with tempfile.TemporaryDirectory(prefix='verify-signer-', dir=release) as workspace:
        signed = Path(workspace) / filename
        # Only the environment variable names, never their values, go into arguments.
        result = subprocess.run([
            sdk_tool(tools, 'apksigner'), 'sign', '--ks', store, '--ks-key-alias', alias,
            '--ks-pass', 'env:' + STORE_PASSWORD, '--key-pass', 'env:' + KEY_PASSWORD,
            '--v1-signing-enabled', 'false', '--v2-signing-enabled', 'true',
            '--v3-signing-enabled', 'true', '--v4-signing-enabled', 'false',
            '--out', signed, unsigned,
        ], capture_output=True, stdin=subprocess.DEVNULL)
        require(result.returncode == 0, 'Signing failed; verify authorized key configuration privately')
        actual = verified_signed_copy(unsigned, signed, tools, pin)
        digest = hashlib.sha256(signed.read_bytes()).hexdigest()
        destination.mkdir(mode=0o700)
        with signed.open('rb') as source, (destination / filename).open('xb') as out:
            shutil.copyfileobj(source, out)
        require(hashlib.sha256((destination / filename).read_bytes()).hexdigest() == digest,
                'Signed copy digest mismatch')
        with (destination / 'SHA256SUMS.txt').open('x', encoding='ascii', newline='\n') as manifest:
            manifest.write(f'{digest}  {filename}\n')
    print(f'Verified owner signing certificate SHA-256: {actual}. Internal device QA only.')
