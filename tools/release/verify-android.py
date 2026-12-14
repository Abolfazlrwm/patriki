"""Check the actual unsigned release payload. No signing credentials belong in this job."""
import json
from pathlib import Path
import re
import struct
import subprocess
import sys
from zipfile import ZipFile


APP = 'io.github.abolfazlrwm.patriki'
# ELF class and e_machine, not just the directory name.
ABIS = {'arm64-v8a': (2, 183), 'armeabi-v7a': (1, 40), 'x86_64': (2, 62), 'x86': (1, 3)}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_payload(path):
    with ZipFile(path) as apk:
        names = set(apk.namelist())
        require(len(names) == len(apk.infolist()) and apk.testzip() is None, 'Duplicate or corrupt APK entry')
        require({'AndroidManifest.xml', 'classes.dex', 'assets/public/index.html'} <= names, 'Incomplete APK')
        config = json.loads(apk.read('assets/capacitor.config.json'))
        require(config['appId'] == APP and config['server'] == {'androidScheme': 'https'}, 'Unexpected origin')
        require(config['android']['webContentsDebuggingEnabled'] is False, 'WebView debugging enabled')
        require(config['android']['allowMixedContent'] is False, 'Mixed content enabled')
        for name in names:
            lower = name.lower()
            require(not lower.startswith('/') and '..' not in lower.split('/') and '\\' not in lower, 'Unsafe path')
            require(not lower.endswith(('.map', '.map.gz', '.ts', '.tsx', '.pdb', '.jks', '.keystore', '.pem',
                                        '.key', '.pfx', '.p12', '.rsa', '.dsa', '.ec')), 'Unexpected release file')
            require(not re.search(r'(^|/)(\.env\b|debug/|__tests__/|node_modules/|mapping\.txt$)', lower),
                    'Debug or development file present')
            if lower.startswith('assets/public/') and lower.endswith(('.js', '.css')):
                require(b'sourceMappingURL=' not in apk.read(name), 'Inline or external source map reference')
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
            for method in (b'exchange', b'shutdown'):
                require(b'Java_io_github_abolfazlrwm_patriki_LanPlugin_' + method in library, 'Missing JNI method')
            print(f'{abi}: ELF + JNI verified, {len(library)} bytes')


def main(apk, tools):
    version = json.loads(Path('package.json').read_text())['version']
    version_code = sum(n * scale for n, scale in zip(map(int, version.split('.')), (10000, 100, 1), strict=True))
    require(apk.name == 'app-release-unsigned.apk' and apk.parent.name == 'release', 'Not the unsigned release variant')
    mapping = apk.parents[2] / 'mapping/release/mapping.txt'
    require(mapping.stat().st_size > 0, 'Missing R8 mapping for release build')
    badging = subprocess.check_output([tools / 'aapt', 'dump', 'badging', apk], text=True)
    expected = f"package: name='{APP}' versionCode='{version_code}' versionName='{version}'"
    require(expected in badging, 'Wrong application ID or release version')
    require("sdkVersion:'26'" in badging and "targetSdkVersion:'37'" in badging, 'Unexpected SDK range')
    require('application-debuggable' not in badging and 'application-testOnly' not in badging, 'Debug/test build')
    for permission in ('INTERNET', 'CHANGE_WIFI_MULTICAST_STATE', 'ACCESS_LOCAL_NETWORK'):
        require(f"'android.permission.{permission}'" in badging, 'Missing ' + permission)
    subprocess.run([tools / 'zipalign', '-c', '-P', '16', '4', apk], check=True)
    signature = subprocess.run([tools / 'apksigner', 'verify', apk], capture_output=True, text=True)
    require(signature.returncode != 0 and ('No signatures' in signature.stderr or 'No JAR signatures' in signature.stderr or
            'Missing META-INF/MANIFEST.MF' in signature.stderr or 'not signed' in signature.stderr.lower()),
            'Expected a recognized unsigned APK, not a signed archive or a signing-tool error')
    verify_payload(apk)
    print(f'{expected}: min 26, target 37, non-debug, R8, LAN permissions, QR, zipalign, no maps; UNSIGNED')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
