# winget

YAAIORCH's package in the [Windows Package Manager](https://github.com/microsoft/winget-pkgs) is `alyn3d.YAAIORCH`:

```powershell
winget install alyn3d.YAAIORCH
```

A winget install shows no SmartScreen prompt, although the installer is not code-signed.

## First submission (once, by hand)

`manifests/` holds the manifests for the first version, in winget-pkgs' layout. Check them, then submit:

```powershell
winget validate --manifest packaging/winget/manifests/a/alyn3d/YAAIORCH/0.7.8
# Optional, a local install test (needs an administrator shell once: winget settings --enable LocalManifestFiles)
winget install --manifest packaging/winget/manifests/a/alyn3d/YAAIORCH/0.7.8
# Opens the pull request to microsoft/winget-pkgs from your fork (wingetcreate: winget install Microsoft.WingetCreate)
wingetcreate submit --token <classic PAT, public_repo> packaging/winget/manifests/a/alyn3d/YAAIORCH/0.7.8
```

Microsoft's bots validate the pull request (installs it in a sandbox, scans it); a moderator merges it, usually within
a few days.

## Later versions (automatic)

`.github/workflows/winget.yml` runs when a release is published and opens the pull request for the new version with
[winget-releaser](https://github.com/vedantmgoyal9/winget-releaser). It needs a fork of `microsoft/winget-pkgs` under
your account and the repository secret `WINGET_TOKEN` (a classic personal access token with the `public_repo` scope);
without the secret it skips. To submit a release again: Actions → winget → Run workflow, with the tag.

The manifests here are not updated after the first submission; winget-pkgs holds the current ones.
