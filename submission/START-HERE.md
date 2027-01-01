# Release maintenance for Benny's Hub Companion 1.2.1

The current release is **Companion 1.2.1**. The website ZIP for manual testing is separate from the [Chrome listing](https://chromewebstore.google.com/detail/bennys-hub-companion/mgebpldbnicoldgheklaaocloplgmmkc). Publishing the website leaves that listing unchanged. Check the Developer Dashboard for its current version and review status.

Version 1.2.1 adds the optional press-down shortcut for scanning backward in the player. Version 1.2.0 introduced switch remapping and activation timing. Unlocking the browser requires confirmation. Host access and required permissions are unchanged.

## Current files

| Local path | Purpose |
| --- | --- |
| `releases/1.2.1-navigation-switches/bennys-hub-companion-1.2.1-navigation-switches.zip` | Current website testing package with the Auto Scan timer fix and assigned navigation switches |
| `releases/1.2.1-navigation-switches/extension/` | Unpacked release for isolated HTTPS testing |
| `releases/1.2.1/bennys-hub-companion-1.2.1.zip` | Original 1.2.1 package. Preserve this and the preceding Auto Scan archive unchanged. |
| `submission/COMPANION-1.2.1-SHA256SUMS.txt` | CI checksum for the current testing package, with the original 1.2.1 checksum as a comment. Preserve the 1.2.0 and 1.1.0 archives and checksums. |
| `extension/` | Workspace extension for local preview; not the production-origin package. |
| `dist/` | Generated public website; Pages uploads its contents only. |
| `submission/STORE-LISTING.md`, `REVIEWER-INSTRUCTIONS.md`, `PERMISSIONS-AND-PRIVACY.md` | Maintained listing/reviewer/privacy reference text. |

Release trees, ZIPs, screenshots, logs and browser profiles are generated/local files, not public source. Every prior archive and external Website Backups snapshot remains preserved. The old artwork kit is historical; verify images against the current UI before reusing them.

## Reproduce the website build

Use Node.js 22.16.0, matching the workflow. Scoped Git attributes preserve the submitted extension bytes, including existing line endings; do not normalize package files during release preparation.

```text
npm ci
npm test
npm run build
npm run audit:release
npm run check:pages
```

The build checks canonical Companion shared assets, regenerates the exact setup-linked production ZIP and includes only that ZIP in `dist/downloads/`. It refuses to overwrite a differing existing release artifact. CI compares the output to the tracked checksum before publishing. The Pages workflow also runs unit tests, public-file audit and link checks. Browser suites have additional prerequisites in [scripts/README.md](../scripts/README.md).

For extension-only work:

```text
node scripts/sync-companion-shared.cjs --check
node scripts/package-companion.cjs --check
```

Run the sync command without `--check` after a reviewed shared helper change. Run the package command without `--check` to create a new release in an unused version folder. Never overwrite a previous archive. Confirm the ZIP hash matches the versioned file used by CI.

## Website publication

With GitHub Pages configured for Actions, a push to `main` runs `.github/workflows/pages.yml` and publishes only the verified `dist/` artifact. A failed build leaves the previous deployment in place. Check the actual Actions run; a local edit/commit does not establish deployment success. A website push does not submit or approve the extension.

Production Hub: https://narbehouse.github.io/bennyshub/. Publish the contents of `dist/` at the project site root. GitHub Pages supplies the `/bennyshub/` URL prefix. `.nojekyll` is generated. The PWA scope is `/bennyshub/`; localhost browser data does not migrate automatically to this HTTPS origin.

After deployment, check refreshed/offline assets, the package checksum, Companion connection, a public YouTube launch/return and the new settings with the actual current store version and isolated production 1.2.1. Protocol 1 remains; older installations retain their previous controls. Storage is negotiated using `journal-storage-v1` and `app-storage-v1`, so the Hub can detect which storage features an installation supports. Until a storage-capable Companion connects, existing browser-storage behavior remains available. Live compatibility still needs that smoke check.

## Store follow-up and manual acceptance

Open the existing item in the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole). For a future update, compare the installed and store versions with the manifest, then review the new package, listing and permissions before an authorized submission. Check the [Chrome update instructions](https://developer.chrome.com/docs/webstore/update). Keep the existing release active during testing. Edge publishing is separate.

With synthetic records, verify automatic migration, draft recovery, clear-site-data recovery, normal extension-update persistence, exports/restores and intentional clearing. Test signed-in providers, particularly Netflix picture framing after resize/fullscreen, Plex Resume, YouTube playlist actions and Disney+ next episode, as well as physical switches, installed voices and intended Chrome/Edge/PWA modes. Native permission prompts and OS UI require manual review. Calendar/news checks should use test data. Browser fixtures do not certify every provider's current UI. See [review steps](REVIEWER-INSTRUCTIONS.md) and [privacy reference](PERMISSIONS-AND-PRIVACY.md).

## Private data and preserved work

The public Streaming library starts empty (`data.json=[]`, `episodes.json={}`); the public Journal has no entries. Existing user browser data is retained locally. Day Hub has no personal calendar or default place, and RT-Convo is not shipped. Exclude local evidence, browser profiles, `TO BE ADDED/`, dependencies, credentials and backup trees from publication. Keep worker secrets in the configured secret store. Removing a current file does not erase Git history or revoke a previously disclosed secret.

A separate Electron port was approved on October 17. It is implemented and tested in the desktop workspace, including the Python Help/Suction bridge, and is not part of this website repository. Desktop source backups and test evidence remain local.
