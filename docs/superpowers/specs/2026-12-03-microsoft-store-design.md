# Microsoft Store package (design)

## Intent

Windows users get YAAIORCH from the Microsoft Store with no SmartScreen warning and without the project paying for code
signing: the Store signs MSIX packages itself after certification. The Store replaces winget, whose automatic updates
would need a GitHub token with write access in the repo, which the maintainer does not want. The name "YAAIORCH" is
reserved in Partner Center (2026-12-03; a reservation lapses after about three months without a submission).

## Goals

- Every release's Windows build job also produces `YAAIORCH_<version>_x64.msix`, ready to upload to Partner Center.
- A Store install never updates itself (Store policy): the Store updates it.
- The landing page's default for Windows visitors is the Store; the setup download and the PowerShell one-liner stay as
  other options.
- Winget is dropped: the workflow, the manifests and every mention.

## Non-goals

- Automatic Store submissions (Partner Center's submission API needs Azure credentials in the repo: ruled out). The
  maintainer uploads the `.msix` by hand per release.
- An ARM64 package, MSIX outside the Store (sideloading needs a signed package), a Store listing's screenshots and text
  (written in Partner Center, not in the repo).

## Anti-goals

- A Store install that behaves differently from a setup.exe install beyond updates: same settings, same `claude` and
  tools, same files on disk. A Store user whose `npm test` or `claude` writes land in a hidden per-package copy of
  AppData would be a failure even if the app starts.
- A second Windows build of the app to maintain.

## Approaches

**Turning off self-update in a Store install.**
- *Chosen:* one build detects at run time that it runs from a package (`GetCurrentPackageFullName` succeeds) and skips
  the update check and hides the update panel. The setup and the Store package hold the same `yaaiorch.exe`; CI builds
  once.
- *Rejected:* a separate Store build with the updater compiled out: doubles the Windows build and adds a second path
  to keep working.

**Making the `.msix`.**
- *Chosen:* `makeappx` from the Windows SDK (preinstalled on GitHub's Windows runners), a committed
  `AppxManifest.xml` template and the Store logos `tauri icon` already generates. No new dependency; every step is in
  the repo.
- *Rejected:* Microsoft's `winapp` CLI (generates the manifest and logos, but a new tool downloaded in CI, less
  predictable); the MSIX Packaging Tool (converts an installer, needs a desktop session, no CI).

## Design

### Package contents

The package holds what the NSIS setup installs, from the Tauri build output on the Windows runner
(`orch-ui/src-tauri/target/release/`): `yaaiorch.exe`, the Node.js sidecar `node.exe`, `resources/` (orch.mjs,
server.mjs, the UI's `dist/`) and `licenses/`, plus `AppxManifest.xml` and `Assets/` (the logos). The builder confirms
the exact layout against an installed copy (`%LOCALAPPDATA%\YAAIORCH`: `yaaiorch.exe`, `node.exe`, `resources\`,
`licenses\`, `uninstall.exe`; the uninstaller is not packaged).

### Manifest (`orch-ui/src-tauri/msix/AppxManifest.xml`, a template)

- Partner Center's Product identity: `Name` **AlinIon.YAAIORCH**, `Publisher` **CN=C47A04FA-B59D-422D-9250-42FBBEC323F7**,
  `PublisherDisplayName` **Alin Ion**, Store ID **9PLGJTF4M7D4** (listing:
  `https://apps.microsoft.com/detail/9PLGJTF4M7D4`).
- `Identity`: `Name` and `Publisher` as above, `Version` = the app version plus
  `.0` (the Store requires the fourth part to be 0), `ProcessorArchitecture="x64"`.
- `Properties`: `DisplayName` YAAIORCH, `PublisherDisplayName` Alin Ion, `Logo` Assets\StoreLogo.png.
- `Dependencies`: `Windows.Desktop`, `MinVersion` 10.0.17763.0 (Windows 10 1809; WebView2 and Node 24 need no less).
- One `Application`, `Executable="yaaiorch.exe"`, `EntryPoint="Windows.FullTrustApplication"`, visual elements from
  `Assets\Square150x150Logo.png` and `Assets\Square44x44Logo.png`, background `#09090b`.
- Capabilities: `runFullTrust` (the app starts Node.js, `claude`, git and the project's own commands) and
  `unvirtualizedResources` with `desktop6:FileSystemWriteVirtualization` and `desktop6:RegistryWriteVirtualization`
  disabled. Without that, writes to AppData by the app *and every process it starts* (claude, npm, the project's tests)
  go to a per-package copy: the Store install would lose the settings of an existing install and tools would see a
  different AppData than in a terminal (anti-goal). Both capabilities are restricted: the submission explains them
  (a developer tool that runs the user's own toolchain).
- The template's placeholders (`{{VERSION}}`, identity values) are filled by the packaging script; the identity values
  are committed (they are public on the Store listing), not secrets.

### Packaging script (`orch-ui/scripts/pack-msix.ps1`)

PowerShell, run by the Windows job after `tauri-action`: lays out a staging folder from the build output, copies the
logos into `Assets\`, writes the manifest with the version from `tauri.conf.json`, runs `makepri` (resources index for
the logos) and `makeappx pack /h SHA256`, and checks the result with `makeappx unpack` into a temp folder (or a
manifest schema check). Finds the SDK tools under `C:\Program Files (x86)\Windows Kits\10\bin\<newest>\x64`. Usable
locally too, with the path to a build output.

### Release workflow

The Windows matrix entry runs the script and uploads `YAAIORCH_<version>_x64.msix` as a **workflow artifact**, not a
release asset: the package is unsigned until the Store signs it, so it cannot be installed from the releases page and
would only confuse people there. CONTRIBUTING's release steps gain: download the artifact from the run, upload it in
Partner Center (new submission → Packages), submit.

### Store install detection and updates

- `main.rs`: a function `is_packaged()` (Windows: `GetCurrentPackageFullName` returns something other than
  `APPMODEL_ERROR_NO_PACKAGE`; other OSes: false), through the `windows-sys` crate (already in the dependency tree via
  tauri; add it with the one feature it needs), answered by a Tauri command `install_kind` → `"store"` or `"direct"`.
- The UI asks once at start (`transport.ts` or `updater.ts`): in a Store install `checkForUpdates` never runs (the
  startup check in `App.tsx`) and `UpdatePanel` in About shows "Updated by the Microsoft Store" instead of its button.
- The updater plugin stays registered: nothing calls it.

### Coexistence with a setup.exe install

With write virtualization off, both installs read the same settings (`app_config_dir`), and the single-instance plugin
lets only one run at a time. Store users who had the setup version keep their repos. The README says to uninstall the
setup version after installing from the Store, to avoid two Start menu entries.

### Landing page and docs

- Windows visitors: the main button reads "Get it from Microsoft Store" and opens the listing
  (`https://apps.microsoft.com/detail/9PLGJTF4M7D4`). The meta line under it lists the setup `.exe`, the `.msi` and All
  downloads; the PowerShell line stays ("Or install from PowerShell"). macOS and Linux are unchanged. A plain button in
  the page's own style with the Windows mark, not Microsoft's badge image. GoatCounter event `store/windows`.
- README Download section: the Store first for Windows; the PowerShell line and the download as alternatives.
  CONTRIBUTING: the release step above. CHANGELOG `[Unreleased]`: the Store package; winget removed (it never shipped,
  so only the Unreleased entry changes). Release notes footer: the Store for Windows.
- Winget removed: `.github/workflows/winget.yml`, `packaging/winget/`, and the README / CONTRIBUTING / CHANGELOG
  lines.

### Testing

- `pack-msix.ps1` runs in CI on every tag; locally on a build output.
- On a Windows machine in developer mode: `Add-AppxPackage -Register <staging folder>\AppxManifest.xml` installs the
  unpacked layout without signing. Check: the app starts, the server comes up, a goal runs with `claude`, settings are
  those of the existing install (virtualization off), notifications show, About shows the Store line and no update
  check runs, the tray's Quit works. Remove with `Remove-AppxPackage`.
- Unit test: the UI's handling of `install_kind` if it gets a pure helper; a Rust unit test for `is_packaged()`
  returning false in tests.
- Microsoft's Windows App Certification Kit (`appcert.exe`, in the SDK) on the `.msix` before the first submission.

### Where the work lands (maintainer's calls are marked; the rest are the designer's)

- On a new branch from `main` (PR #31, with the winget work, is merged; this branch removes it). *(Maintainer's call.)*
- The Store button does not depend on the GitHub API: it is the default for Windows even when the release lookup
  fails, unlike the download button. *(Designer's call.)*

## Left to the builder

- The exact staging layout and whether `makepri` is needed for the logos as plain files.
- Where in the UI the `install_kind` answer is kept (a module-level promise in `updater.ts` is fine).
- The manifest's `MinVersion` if a capability needs a newer Windows (desktop6 elements need 10.0.17763.0).

## Risks to verify on the first test install

- Toast notifications from a packaged app: *confirmed on the test install* — Windows drops a packaged app's toasts sent
  under the plugin's bundle identifier. Fixed with `store_notify` (the shell sends them under the package's app ID; a
  click comes back as the `store-notification-action` event).
- WebView2: the NSIS setup installs the WebView2 runtime when it is missing; an MSIX cannot. Windows 11 ships it and
  Windows 10 gets it through Edge updates, so this is rare; the listing's system requirements mention it.
- `unvirtualizedResources` is restricted: certification may ask for a justification or refuse it. If refused, a
  fallback is to keep virtualization on and document that a Store install starts with its own settings; the child
  process AppData issue would then need its own check.
