# Microsoft Store Package Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every release builds an unsigned `.msix` for manual upload to the Microsoft Store; a Store install never updates itself; the landing page sends Windows visitors to the Store by default; winget is gone.

**Architecture:** One Windows build serves both the setup and the Store. `main.rs` answers `install_kind` (`"store"` when the process has a package identity); the UI skips every update check for `"store"`. `orch-ui/scripts/pack-msix.ps1` lays out the build output with a committed manifest template and runs the SDK's `makeappx`; the release workflow uploads the result as a workflow artifact.

**Tech Stack:** Rust (Tauri 2, `windows-sys` 0.61), React/TypeScript, PowerShell 7, Windows SDK `makeappx`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-microsoft-store-design.md`

## Global Constraints

- Identity: `Name` `AlinIon.YAAIORCH`, `Publisher` `CN=C47A04FA-B59D-422D-9250-42FBBEC323F7`, `PublisherDisplayName` `Alin Ion`, Store ID `9PLGJTF4M7D4`, listing `https://apps.microsoft.com/detail/9PLGJTF4M7D4`.
- MSIX version = app version + `.0` (fourth part must be 0); x64 only; `MinVersion` `10.0.17763.0`.
- Capabilities: `runFullTrust`, `unvirtualizedResources`; `desktop6:FileSystemWriteVirtualization` and `desktop6:RegistryWriteVirtualization` `disabled`.
- The `.msix` is a workflow artifact, never a release asset. No Partner Center credentials anywhere in the repo.
- A Store install never calls the Tauri updater (start-up check and About's button).
- Landing: plain button in the page's style with the Windows mark, not Microsoft's badge image; GoatCounter event `store/windows`.
- Branch `feat/microsoft-store`. CHANGELOG `[Unreleased]` changes in the same task as the code. Prettier and ESLint cover `.ts/.tsx/.mjs` only; Rust: `cargo fmt`, `cargo clippy --all-targets -- -D warnings`.

## Review Focus

1. `install_kind` fails (an old webview, a thrown invoke): the app behaves as a direct install (updates on). — Task 3 test.
2. A version with a pre-release suffix (`0.8.0-beta.1`): `pack-msix.ps1` refuses with a clear message rather than writing an invalid manifest. — Task 4 check.
3. A build output missing a file (`node.exe`, `resources/dist/index.html`): the script fails naming it, never packs a broken app. — Task 4 check.
4. The GitHub API lookup fails or is rate-limited: Windows visitors still get the Store button. — Task 6 check.
5. About opened in a Store install: no "Check for updates" button that would hit the updater. — Task 3 test.

---

### Task 1: Remove winget

**Files:**
- Delete: `.github/workflows/winget.yml`, `packaging/winget/` (whole folder)
- Modify: `README.md:97-98` (the `# or with winget` and `winget install` lines), `CONTRIBUTING.md:130-131` (step 5), `CHANGELOG.md:11` (the winget bullet)

- [ ] **Step 1: Delete the files and lines** — `git rm -r .github/workflows/winget.yml packaging/winget`; drop the README lines, CONTRIBUTING step 5, the CHANGELOG bullet.
- [ ] **Step 2: Verify** — Run: `git grep -n -i winget -- . ':!docs/superpowers'` → no output.
- [ ] **Step 3: Commit** — `git commit -m "chore: drop winget (the Microsoft Store replaces it)"`

### Task 2: `install_kind` in the desktop shell

**Files:**
- Modify: `orch-ui/src-tauri/Cargo.toml` (target dependency), `orch-ui/src-tauri/src/main.rs` (function, command, handler list at `:390`, test in `mod tests` at `:411`)

**Interfaces:**
- Produces: Tauri command `install_kind` → `"store" | "direct"`; `fn is_packaged() -> bool`.

- [ ] **Step 1: Write the failing test** in `mod tests`:

```rust
#[test]
fn not_packaged_in_tests() {
    assert!(!is_packaged(), "cargo test never runs from an MSIX package");
    assert_eq!(install_kind(), "direct");
}
```

- [ ] **Step 2: Run it** — `cd orch-ui/src-tauri && cargo test not_packaged_in_tests` → FAIL: `cannot find function is_packaged`.
- [ ] **Step 3: Implement** — `Cargo.toml`: `[target.'cfg(windows)'.dependencies] windows-sys = { version = "0.61", features = ["Win32_Storage_Packaging_Appx", "Win32_Foundation"] }`. In `main.rs`: `fn is_packaged() -> bool` — on Windows call `GetCurrentPackageFullName(&mut len, null_mut())` and return `rc != APPMODEL_ERROR_NO_PACKAGE` (15700; with a null buffer a packaged process answers `ERROR_INSUFFICIENT_BUFFER`); `#[cfg(not(windows))]` returns `false`. `#[tauri::command] fn install_kind() -> &'static str` returns `"store"` when packaged, else `"direct"`. Add it to `generate_handler![server_info, install_kind]`. Doc comments: why (Store apps must not update themselves).
- [ ] **Step 4: Run** — `cargo test not_packaged_in_tests` → PASS; `cargo fmt && cargo clippy --all-targets -- -D warnings` → clean.
- [ ] **Step 5: Commit** — `git commit -m "feat(desktop): install_kind tells a Store install from a direct one"`

### Task 3: No self-update in a Store install

**Files:**
- Create: `orch-ui/src/installKind.ts`
- Modify: `orch-ui/src/updater.ts` (`checkForUpdates`), `orch-ui/src/App.tsx:124-136` (start-up check), `orch-ui/src/UpdatePanel.tsx` (render), `test/unit.test.mjs` (new block)

**Interfaces:**
- Consumes: Tauri command `install_kind` (Task 2).
- Produces: `installKind(load?: () => Promise<string>): Promise<"store" | "direct">` (cached after the first call; `load` defaults to `invoke("install_kind")`, injectable for tests); `isStoreKind(answer: unknown): boolean`.

- [ ] **Step 1: Write the failing tests** in `test/unit.test.mjs`, importing `../orch-ui/src/installKind.ts` like the other UI helpers:

```js
describe("install kind (installKind.ts)", () => {
  test("only the answer store is a Store install", () => {
    assert.equal(isStoreKind("store"), true);
    for (const a of ["direct", "", undefined, null, 42, "STORE"]) assert.equal(isStoreKind(a), false);
  });
  test("a failing lookup counts as a direct install, so updates stay on", async () => {
    assert.equal(await installKind(() => Promise.reject(new Error("unknown command"))), "direct");
  });
});
```

- [ ] **Step 2: Run** — `cd orch-ui && node --test --test-name-pattern="install kind" ../test/unit.test.mjs` → FAIL (module not found).
- [ ] **Step 3: Implement `installKind.ts`** — pure apart from the default loader (imports `invoke` from `@tauri-apps/api/core` lazily inside the default so the unit test needs no Tauri); outside Tauri (`isTauri` false) resolves `"direct"`; caches the first resolved value in a module-level promise; any rejection → `"direct"`.
- [ ] **Step 4: Gate the updater** — `checkForUpdates()`: when `await installKind() === "store"` return `{ currentVersion }` without calling `checkUpdate`. `App.tsx` start-up effect: skip the timer for a Store install. `UpdatePanel`: when Store, render one row "Updated by the Microsoft Store." (class `update-status`) and no buttons.
- [ ] **Step 5: Run** — unit tests above PASS; `npm run build` (typecheck) and `npm run lint` clean.
- [ ] **Step 6: Commit** — `git commit -m "feat(ui): a Store install leaves updates to the Store"`

### Task 4: MSIX manifest and packaging script

**Files:**
- Create: `orch-ui/src-tauri/msix/AppxManifest.xml` (template), `orch-ui/scripts/pack-msix.ps1`

**Interfaces:**
- Produces: `pack-msix.ps1 -Source <dir> -Out <dir> [-Version <x.y.z>] [-Layout <dir>]` → writes `<Out>/YAAIORCH_<version>_x64.msix`, prints its path; `-Layout` keeps the staging folder (for `Add-AppxPackage -Register`). `-Version` defaults to `tauri.conf.json`'s.

- [ ] **Step 1: Write the manifest template** — Package with namespaces `uap`, `rescap`, `desktop6` (`IgnorableNamespaces="uap rescap desktop6"`); `Identity` with the Global Constraints values, `Version="{{VERSION}}"`, `ProcessorArchitecture="x64"`; `Properties`: `DisplayName` YAAIORCH, `PublisherDisplayName` Alin Ion, `Logo` `Assets\StoreLogo.png`, `desktop6:FileSystemWriteVirtualization` and `desktop6:RegistryWriteVirtualization` `disabled`; `TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0"`; `Resources` `en-us`; one `Application Id="YAAIORCH" Executable="yaaiorch.exe" EntryPoint="Windows.FullTrustApplication"` with `uap:VisualElements` (DisplayName YAAIORCH, Description "Yet Another AI Orchestrator", BackgroundColor `#09090b`, Square150x150Logo, Square44x44Logo); `Capabilities`: `rescap:Capability runFullTrust` and `unvirtualizedResources`.
- [ ] **Step 2: Write `pack-msix.ps1`** — `$ErrorActionPreference='Stop'`. Refuse a version not matching `^\d+\.\d+\.\d+$` ("MSIX needs a plain x.y.z version, got …"). Require in `-Source`: `yaaiorch.exe`, `node.exe`, `resources/orch.mjs`, `resources/server.mjs`, `resources/dist/index.html`, `licenses/` — fail naming the first missing one. Stage: copy those (not `uninstall.exe`), copy `src-tauri/icons/{StoreLogo,Square150x150Logo,Square44x44Logo}.png` into `Assets/`, write the manifest with `{{VERSION}}` → `<version>.0`. Find `makeappx.exe` under `${env:ProgramFiles(x86)}\Windows Kits\10\bin\<highest 10.*>\x64\` (fail with "Windows SDK not found" if none). `makeappx pack /o /h SHA256 /d <stage> /p <Out>\YAAIORCH_<version>_x64.msix`, then `makeappx unpack /o /d <temp> /p <msix>` as a self-check that the package reads back.
- [ ] **Step 3: Check the refusals** — `pwsh orch-ui/scripts/pack-msix.ps1 -Source $env:TEMP -Out $env:TEMP\m` → fails naming `yaaiorch.exe`; `-Version 0.8.0-beta.1` → fails with the version message.
- [ ] **Step 4: Pack the installed copy** — `pwsh orch-ui/scripts/pack-msix.ps1 -Source "$env:LOCALAPPDATA\YAAIORCH" -Out <scratch>\msix -Layout <scratch>\layout` → prints `...\YAAIORCH_0.7.8_x64.msix`.
- [ ] **Step 5: Test-install the layout** (developer mode on; `Get-WindowsDeveloperLicense` or Settings → For developers): quit YAAIORCH, `Add-AppxPackage -Register <scratch>\layout\AppxManifest.xml`, start it from the Start menu. Check: the window opens with your repos (shared settings), a goal runs with the fake or real claude, a notification shows, About says "Updated by the Microsoft Store." (needs Tasks 2–3 built into the exe: use a local `npm run tauri build` output as `-Source` for this step if the installed copy is older). Then `Get-AppxPackage AlinIon.YAAIORCH | Remove-AppxPackage`. Note any failure (notifications, WebView2) in the PR.
- [ ] **Step 6: Run the certification kit** — `& "${env:ProgramFiles(x86)}\Windows Kits\10\App Certification Kit\appcert.exe" test -appxpackagepath <msix> -reportoutputpath <scratch>\wack.xml` (administrator shell); record the overall result and any failure.
- [ ] **Step 7: Commit** — `git commit -m "feat: MSIX package for the Microsoft Store (pack-msix.ps1)"`

### Task 5: Build the package on every release

**Files:**
- Modify: `.github/workflows/release.yml` (Windows matrix entry, after "Build with Tauri"), `CONTRIBUTING.md` (Releasing step 5)

- [ ] **Step 1: Add the steps** — `Package for the Microsoft Store` (`if: matrix.platform == 'windows-latest'`, `shell: pwsh`, `working-directory: orch-ui`): `./scripts/pack-msix.ps1 -Source src-tauri/target/release -Out "$env:RUNNER_TEMP/msix"`; then `actions/upload-artifact@v4` with `name: microsoft-store-msix`, `path: ${{ runner.temp }}/msix/*.msix`, `if-no-files-found: error`. A comment says why it is not a release asset (unsigned until the Store signs it).
- [ ] **Step 2: CONTRIBUTING step 5** — "Microsoft Store: download the `microsoft-store-msix` artifact from the Release run, then in Partner Center open YAAIORCH → Start update (or the first submission) → Packages, upload the `.msix`, and submit. The Store re-signs it. Restricted capabilities `runFullTrust` and `unvirtualizedResources` need the note: a developer tool that runs the user's own toolchain (claude, git, npm, the project's tests), which must see the same AppData as in a terminal."
- [ ] **Step 3: Verify** — The Release workflow only runs on a tag, so prove its `-Source` path locally: run the same `pack-msix.ps1` line against a local `npm run tauri build` output (`orch-ui/src-tauri/target/release`) → `.msix` written. After the push, the PR's checks show no workflow parse error for `release.yml`.
- [ ] **Step 4: Commit** — `git commit -m "ci: build the Microsoft Store package on release"`

### Task 6: The Store as Windows' default on the site and in the docs

**Files:**
- Modify: `docs/index.html` (hero script, the `INSTALL` table and the GoatCounter click handler), `README.md` (Quick start step 2, Download section), `CHANGELOG.md` (`[Unreleased]`), `orch-ui/scripts/release-notes.mjs` (`FOOTER`)

- [ ] **Step 1: Landing hero for Windows** — before the GitHub API call: `#download` href `https://apps.microsoft.com/detail/9PLGJTF4M7D4`, label "Get it from Microsoft Store", the Windows mark, arrow `↗`. After the API answers, for Windows only: the meta line shows the version tag, then links "installer (.exe)", ".msi", "All downloads" (the button is not overwritten). The API failing leaves the Store button. `INSTALL.windows` label: "Or install from PowerShell". Click handler: `apps.microsoft.com` → event `store/windows`.
- [ ] **Step 2: Check it** — headless Edge screenshot of `docs/index.html` (as in the install-scripts work) shows the Store button and the PowerShell line; with the network blocked to `api.github.com` (`--host-resolver-rules="MAP api.github.com 0.0.0.0"`) the Store button is still there.
- [ ] **Step 3: Docs** — README Quick start step 2 and Download: Windows → Microsoft Store link first; the PowerShell line and the setup as alternatives; one line: after switching to the Store version, uninstall the setup version (same settings, one Start menu entry). CHANGELOG `[Unreleased]` → Added: the Microsoft Store package (listing link; built per release as an artifact; a Store install is updated by the Store; shares settings with a setup install); Changed: the landing page's Windows button opens the Store. `FOOTER`: name the Store first for Windows. Keep `test/unit.test.mjs`'s footer assertions (`**Requirements:**`, `not code-signed`) true.
- [ ] **Step 4: Run** — `cd orch-ui && npm test -- --test-name-pattern="release notes"` (or the unit file) PASS; `npm run format:check`, `npm run lint` clean.
- [ ] **Step 5: Commit** — `git commit -m "docs: the Microsoft Store is the default for Windows"`

### Task 7: Finish

- [ ] **Step 1: Full checks** — `cd orch-ui && npm test` (all suites), `npm run build`, `npm run lint`, `npm run format:check`; `cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`. All pass.
- [ ] **Step 2: Push and open the PR** against `main`, with the Task 4 test-install and certification results, and the first-submission steps.
