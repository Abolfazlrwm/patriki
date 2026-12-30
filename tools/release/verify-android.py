"""Validate the actual release build. PR checks require no secrets and never sign anything."""
import argparse
import json
from pathlib import Path
import re
import struct
import subprocess
from zipfile import BadZipFile, ZipFile
from xml.etree import ElementTree

from android_signing import require, sdk_tool, sign_local


APP = 'io.github.abolfazlrwm.patriki'
# ELF class and e_machine, not just the directory name.
ABIS = {'arm64-v8a': (2, 183), 'armeabi-v7a': (1, 40), 'x86_64': (2, 62), 'x86': (1, 3)}


PERMISSIONS = {'INTERNET', 'ACCESS_LOCAL_NETWORK', 'CHANGE_WIFI_MULTICAST_STATE'}
CAPTURE = 'android.media.action.IMAGE_CAPTURE'


def check_permissions(badging, manifest_tree):
    requested = set(re.findall(r"^uses-permission(?:-sdk-\d+)?: name='android\.permission\.([A-Z0-9_]+)'",
                               badging, re.M))
    require(requested == PERMISSIONS, 'Unexpected or missing Android system permission')
    require('application-debuggable' not in badging and 'application-testOnly' not in badging,
            'Debug or test application')
    require(CAPTURE in manifest_tree, 'Android system capture intent visibility missing')
    # The installed bridge resolves a camera intent and shares only its temporary picture URI.
    paths = ElementTree.parse('apps/mobile/android/app/src/main/res/xml/file_paths.xml').getroot()
    require(len(paths) == 1 and paths[0].tag == 'external-files-path'
            and paths[0].get('path') == 'Pictures/', 'File provider scope is not the approved picture path')


def check_web_asset(data):
    require(b'sourceMappingURL=' not in data, 'Inline or external source map reference')
    require(not re.search(rb'(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0):[0-9]{1,5}\b', data, re.I),
            'Development endpoint present in release web assets')
    require(not re.search(rb'(?:postgres(?:ql)?|rediss?)://|patriki-(?:ci|dev)-only|BEGIN [A-Z ]*PRIVATE KEY',
                          data, re.I), 'Unexpected server or signing material in web assets')


def check_alignment(library):
    # zipalign only covers the APK container; inspect 64-bit ELF load segments too.
    table = struct.unpack_from('<Q', library, 32)[0]
    size, count = struct.unpack_from('<HH', library, 54)
    require(size >= 56 and count > 0 and table + count * size <= len(library), 'Malformed ELF program table')
    load_count = 0
    for index in range(count):
        entry = table + index * size
        if struct.unpack_from('<I', library, entry)[0] != 1:
            continue
        load_count += 1
        offset, address = struct.unpack_from('<QQ', library, entry + 8)
        alignment = struct.unpack_from('<Q', library, entry + 48)[0]
        require(alignment >= 16384 and (address - offset) % 16384 == 0,
                'ELF load segment is not compatible with 16 KB pages')
    require(load_count > 0, 'No loadable ELF segments')


def verify_payload(path):
    with ZipFile(path) as apk:
        names = set(apk.namelist())
        require(len(names) == len(apk.infolist()) and apk.testzip() is None, 'Duplicate or corrupt APK entry')
        require({'AndroidManifest.xml', 'classes.dex', 'assets/public/index.html'} <= names, 'Incomplete APK')
        config = json.loads(apk.read('assets/capacitor.config.json'))
        require(config['appId'] == APP and config['server'] == {'androidScheme': 'https'}, 'Unexpected origin')
        require(config['android']['webContentsDebuggingEnabled'] is False, 'WebView debugging enabled')
        require(config['android']['allowMixedContent'] is False, 'Mixed content enabled')
        require(config['android'].get('loggingBehavior') == 'none', 'Native bridge logging must be off')
        require(config['android'].get('captureInput') is False, 'Unexpected input capture override')
        for name in names:
            lower = name.lower()
            require(not lower.startswith('/') and '..' not in lower.split('/') and '\\' not in lower, 'Unsafe path')
            require(not lower.endswith(('.map', '.map.gz', '.ts', '.tsx', '.pdb', '.jks', '.keystore', '.pem',
                                        '.key', '.pfx', '.p12', '.rsa', '.dsa', '.ec', '.p8', '.idsig', '.aab', '.apk')), 'Unexpected release file')
            require(not re.search(r'(^|/)(\.env\b|debug/|__tests__/|node_modules/|mapping\.txt$)', lower),
                    'Debug or development file present')
            if lower.startswith('assets/public/') and lower.endswith(('.js', '.css', '.html', '.json')):
                check_web_asset(apk.read(name))
        for chunk in ['qrcode-', 'jsQR-']:
            require(any(name.startswith('assets/public/assets/' + chunk) and name.endswith('.js')
                        for name in names), 'Missing QR chunk')
        dex = [apk.read(name) for name in names if re.fullmatch(r'classes\d*\.dex', name)]
        for symbol in (b'Lio/github/abolfazlrwm/patriki/LanPlugin;', b'localNetworkPermission', b'PatrikiLan'):
            require(any(symbol in item for item in dex), 'R8 removed a required Capacitor LAN symbol')
        require({name.split('/')[1] for name in names if name.startswith('lib/')} == set(ABIS), 'ABI set changed')
        for abi, target in ABIS.items():
            library = apk.read(f'lib/{abi}/libpatriki_lan.so')
            require(library[:4] == b'\x7fELF' and library[5] == 1, 'Not a little-endian ELF')
            require((library[4], struct.unpack_from('<H', library, 18)[0]) == target, 'Wrong ELF architecture')
            if target[0] == 2:
                check_alignment(library)
            for method in (b'exchange', b'shutdown'):
                require(b'Java_io_github_abolfazlrwm_patriki_LanPlugin_' + method in library, 'Missing JNI method')
            print(f'{abi}: ELF + JNI verified, {len(library)} bytes')


def main(apk, tools, sign=False):
    version = json.loads(Path('package.json').read_text(encoding='utf-8'))['version']
    version_code = sum(n * scale for n, scale in zip(map(int, version.split('.')), (10000, 100, 1), strict=True))
    require(apk.name == 'app-release-unsigned.apk' and apk.parent.name == 'release', 'Not the unsigned release variant')
    mapping = apk.parents[2] / 'mapping/release/mapping.txt'
    require(mapping.stat().st_size > 0, 'Missing R8 mapping for release build')
    print('Checking packaged application ID, version, SDK and permissions')
    badging = subprocess.check_output([sdk_tool(tools, 'aapt'), 'dump', 'badging', apk], text=True)
    expected = f"package: name='{APP}' versionCode='{version_code}' versionName='{version}'"
    require(expected in badging, 'Wrong application ID or release version')
    require("sdkVersion:'26'" in badging and "targetSdkVersion:'37'" in badging, 'Unexpected SDK range')
    tree = subprocess.check_output([sdk_tool(tools, 'aapt'), 'dump', 'xmltree', apk, 'AndroidManifest.xml'], text=True)
    check_permissions(badging, tree)
    print('Checking APK alignment and unsigned status with Android SDK tools')
    subprocess.run([sdk_tool(tools, 'zipalign'), '-c', '-P', '16', '4', apk], check=True, capture_output=True)
    signature = subprocess.run([sdk_tool(tools, 'apksigner'), 'verify', apk], capture_output=True, text=True)
    require(signature.returncode != 0 and ('No signatures' in signature.stderr or 'No JAR signatures' in signature.stderr or
            'Missing META-INF/MANIFEST.MF' in signature.stderr or 'not signed' in signature.stderr.lower()),
            'Expected a recognized unsigned APK, not a signed archive or a signing-tool error')
    print('Checking WebView privacy, release assets, native ABI and ELF alignment')
    verify_payload(apk)
    print(f'{expected}: min 26, target 37, non-debug, R8, LAN permissions, QR, zipalign, no maps; UNSIGNED')
    if sign:
        sign_local(apk, tools, version)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('tools', type=Path)
    parser.add_argument('--sign-local', action='store_true', help='Owner only: sign after all unsigned checks pass')
    args = parser.parse_args()
    try:
        main(args.apk, args.tools, args.sign_local)
    except (ValueError, OSError, KeyError, BadZipFile, struct.error, subprocess.SubprocessError, ElementTree.ParseError):
        # Never echo key paths, SDK command lines, credentials or untrusted tool output.
        raise SystemExit('Release APK check failed; review the build and approved signing inputs privately.') from None
