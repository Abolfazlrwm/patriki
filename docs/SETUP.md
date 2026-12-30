# Setup guide

Development setup. For end-user installation see [0.7.0 English](releases/RELEASE_NOTES_0.7.0.md) or [فارسی](releases/RELEASE_NOTES_0.7.0.fa.md). Older Phase 1 measurements are historical. See [release workflow and evidence boundaries](releases/RELEASE_WORKFLOW_0.7.0.md) for current CI and signing limits.

## 1. Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 24.15 or later (`.nvmrc`: 24) | Everything |
| Corepack | Bundled with Node.js 24 | Provides pnpm 12.28.0 from `package.json` |
| Docker (Desktop or Engine) | Recent; Compose v2 | PostgreSQL 18 and Redis 8 for the server and its integration tests |
| Rust | Stable with the platform toolchain (MSVC on Windows); Android requires the four cross targets below | Desktop and Android |
| WebView2 runtime (Windows), WebKitGTK 4.1 (Linux) | System packages | Desktop builds only |
| JDK 21 and the Android SDK (API 37) | Android Studio or command-line tools | Android builds only |

Microsoft Edge or Chromium is used by the Playwright tests (`PLAYWRIGHT_CHANNEL=msedge` uses the installed Edge; otherwise run `pnpm --filter @patriki/web exec playwright install chromium`).

## 2. pnpm through Corepack

The repository pins `pnpm@12.28.0`. Turborepo starts package scripts with the `pnpm` found on `PATH`, so that `pnpm` must be the pinned version (decision P1-19):

```bash
corepack enable          # may need an administrator shell on Windows
pnpm --version           # must print 12.28.0
```

Without administrator rights, install the shims into a folder of your own and put it first on `PATH`:

```powershell
New-Item -ItemType Directory -Force .cache/corepack-bin
corepack enable --install-directory "$PWD\.cache\corepack-bin" pnpm
$env:PATH = "$PWD\.cache\corepack-bin;" + $env:PATH
```

An older globally installed pnpm refuses to run in this repository ("This project is configured to use 12.28.0 of pnpm").

## 3. Install

```bash
pnpm install
```

The install refuses packages younger than three days and runs install scripts only for the packages listed under `allowBuilds` in `pnpm-workspace.yaml` (today: the Prisma CLI and engines).

## 4. Services: PostgreSQL 18 and Redis 8

```bash
pnpm services:up      # docker compose -f infrastructure/docker/compose.dev.yml up -d --wait
pnpm services:down
```

The containers listen on `127.0.0.1:55418` (PostgreSQL 18.7) and `127.0.0.1:56418` (Redis 8.12.2), with development-only credentials. The first start also creates the `patriki_test` database used by the integration tests.

## 5. Server configuration and database

```bash
cp apps/server/.env.example apps/server/.env      # then set AUTH_JWT_SECRET (at least 32 characters)
pnpm --filter @patriki/server run db:migrate      # prisma migrate deploy
```

| Variable | Meaning |
|---|---|
| `DATABASE_URL`, `REDIS_URL` | Connection strings (defaults in `.env.example` match the containers) |
| `DATABASE_POOL_MAX` | PostgreSQL connections per server instance (default 20) |
| `AUTH_JWT_SECRET` | HS256 signing secret, 32 characters or more |
| `AUTH_DEV_GUEST_ENABLED` | Development-only guest sign-in; refused when `NODE_ENV=production` |
| `CORS_ORIGINS` | Exact browser origins allowed to call the API |
| `HTTP_RATE_LIMIT_PER_MINUTE`, `AUTH_GUEST_BURST` | Per-address request limits |

The server validates all variables at start-up and stops with a message that names (never prints) any invalid value.

## 6. Everyday commands

| Task | Command |
|---|---|
| Web app in development (`http://127.0.0.1:5317`) | `pnpm --filter @patriki/web dev` |
| Build everything except the native shells | `pnpm build` |
| Start the server (after `pnpm build`) | `pnpm --filter @patriki/server start` |
| All quality gates | `pnpm verify` |
| Unit and integration tests | `pnpm test` |
| End-to-end tests (Edge on Windows; builds the web app first) | `PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e` |
| Lint and types | `pnpm lint` and `pnpm typecheck` |
| Dependency boundaries | `pnpm deps:check` |
| Licenses and notices | `pnpm licenses:check` (`pnpm licenses:notices` regenerates `THIRD_PARTY_NOTICES.txt`) |
| Game registries | `pnpm registry:generate` (CI runs `pnpm registry:check`) |
| Documentation QA | `pnpm docs:qa` |

See [TESTING.md](TESTING.md) for what each test suite covers and how integration tests behave without Docker.

## 7. Desktop (Tauri 2)

```bash
pnpm build:desktop
```

This builds the web app and then the unsigned bundles in `apps/desktop/src-tauri/target/release/bundle` (MSI and NSIS on Windows). The first build compiles the Rust dependencies and took 11.5 minutes on the Phase 1 machine. `pnpm --filter @patriki/desktop dev` runs the shell against the web dev server.

## 8. Android (Capacitor 9)

For the unreleased 0.7.1 build see [Android signing and recovery](releases/ANDROID_SIGNING_0.7.1.md), [build results](releases/PATRIKI_0.7.1_ANDROID_BUILD_REPORT.md) and [فارسی](releases/RELEASE_NOTES_0.7.1.fa.md). The normal build and PR job require no private key. Do not install their unsigned output.

Use JDK 21, Android SDK 37 with build tools, the pinned NDK `27.2.12479018`, Rust stable and the frozen workspace installation. The SDK must also have the NDK installed under its versioned directory. `ANDROID_HOME` points to that SDK. Use the Gradle wrapper for the host (`gradlew.bat` on Windows).

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android i686-linux-android
pnpm install --frozen-lockfile
pnpm mobile:sync
(cd apps/mobile/android && ./gradlew assembleDebug assembleRelease --no-daemon)
```

The Linux CI job runs `python3 tools/release/verify-android.py` on the actual unsigned release APK, passing the SDK build tools directory as its second argument. See [the workflow](../.github/workflows/android.yml) and [LAN requirements](LAN.md). The debug variant is never a release asset. An installable Android build requires the owner's approved signing key, device tests and a separately approved distribution process. Never store a key in this tree.

## Email account sandbox

Copy the server environment example locally, set a random `AUTH_JWT_SECRET`, explicitly set `AUTH_TEST_PASSWORD_MIN` for testing, and leave mail settings unset unless a local transport is available. From the repository root:

```bash
pnpm services:up
pnpm --filter @patriki/server db:migrate
pnpm build
pnpm --filter @patriki/server exec node --env-file=.env dist/main.js
# Separate terminal:
pnpm --filter @patriki/web dev
```

Use **Online account** in the browser. This loopback sandbox is not a public service. Follow the [operator deployment guide](deployment/PRODUCTION_DEPLOYMENT.md) for production account policy, mail, TLS and data requirements. The desktop opens an operator in a separate HTTPS window.

## Historical Windows checkpoint

For the Windows offline edition build `pnpm build:desktop` without any Cargo feature. The `account-lab` build is a different executable and must never be packaged as the normal app. Follow the [installation guide](release/WINDOWS_INSTALLATION_GUIDE.md) or [engineering handoff](release/WINDOWS_RELEASE_FINAL_REPORT.md).
