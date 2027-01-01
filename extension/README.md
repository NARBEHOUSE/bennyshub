# Benny’s Hub Companion 1.2.1

Companion connects Streaming, Day Hub and Journal to the web Hub. Games and their offline downloads work without it. Use [Companion setup](https://narbehouse.github.io/bennyshub/extension-setup.html) for store installation. Check the installed version in the browser’s Extensions page before diagnosing a control mismatch.

## Development and release

- For local testing, load this directory unpacked in a disposable desktop Chrome or Edge profile. Start the Hub at http://127.0.0.1:4173/bennyshub/ and refresh it after reloading the extension. Close old player windows and open a fresh stream.
- The production ZIP for manual testing is `releases/1.2.1-navigation-switches/bennys-hub-companion-1.2.1-navigation-switches.zip`. It connects to the public Hub. Localhost access is removed. The file at the root of the ZIP is `manifest.json`. Publishing Hub files does not change the store listing.
- Follow [release maintenance](../submission/START-HERE.md) for shared helper synchronization and immutable archives. From the Hub root, run `node scripts/sync-companion-shared.cjs --check` and `node scripts/package-companion.cjs --check` to verify without writing. Follow [switch testing](../docs/testing/SWITCH-ACCESS-TESTING.md#5-companion) and [setup and permissions](../docs/development/WEB-COMPANION.md).
- Review `policy.mjs`, `hub-content.js` and `manifest.json` together if the production Hub address or path changes. Preserve the bundled ical.js 2.2.1 MPL-2.0 [license](vendor/ICAL-LICENSE).

## Setup and playback

Open **Install, offline, Companion & data → Companion settings**. This area opens directly outside the player scan. The **Streaming and news** switch requests all listed streaming hosts and Day Hub news together. A partial grant shows **Incomplete**. Turn access off and on to request the complete set. Calendar connects separately. No API credential or calendar address is bundled.

- The player follows the Hub’s Scan and Select assignments and button timing. With default settings in Step, Space advances and Enter selects on release. Blank steps are silent and inert. Auto Scan follows the Hub’s parking, Scan Brake, speed and Wait for speech choices. When parked, Select resumes without activating a control.
- **When you press down** acts once immediately. With **Hold for shortcuts** enabled in Step mode, hold Scan for three seconds to start moving backward. Release stops reverse scanning. Select never repeats. Companion 1.2.0 supports remapping and timing without the press-down shortcut. Earlier players use Space and Enter on release.
- The bottom bar leaves room for the video above. The button row scrolls when narrow. Playback and scan status stay inline. **Return to Hub** is last. If the original tab is gone, the player checks for a matching Hub before reopening the verified address. Closing the player window itself does not open a new Hub.
- **Help → Toolbar Speech** controls Companion narration independently of Hub TTS and video sound. **Say I need help** still speaks when selected. **Mute/Unmute** changes video sound.
- Provider support varies. Test actual signed-in playback separately from fixtures. Check Plex Play/Resume and Previous/Next with toolbar focus, YouTube playlists, ten-second seeks, native fullscreen recovery and missing controls. Disabled or missing controls should report their status without navigating away.

## App storage and caregiver backups

Journal entries and drafts are saved automatically in Companion local storage for this browser profile. They are not sent to NARBE LLC, Google Drive or browser account sync. The Hub provides the accessible writing and entry-list interface; Companion keeps the records independently of Hub website storage. The web client checks the `journal-storage-v1` capability rather than the manifest version. With an older Companion it keeps the existing website-storage behavior until the update is installed. On first connection to storage-capable Companion, it merges existing website entries and draft into Companion without discarding the retained legacy copy. Once migrated, Companion is the authoritative store. Normal updates to the same installed extension preserve this storage. Removing Companion or deleting its browser profile removes it.

Keyboard, Streaming and Day Hub use the `app-storage-v1` capability for their app-specific local records. A validated per-app bridge permits only that app’s known keys. Existing Companion values win migration conflicts; conflicting browser-origin values remain in recovery archives included in version 2 exports. With an older Companion, these app records continue using website storage until app-storage support is available; existing tool connection gates remain unchanged. Calendar addresses and streaming-service sign-ins are not part of these app backups.

The existing **Install, offline, Companion & data → My data → Journal → Export Journal** and **Restore journal entries** controls remain the caregiver backup and restore route, now including the draft as well as completed entries. Restore merges entries and preserves conflicts. Keyboard, Streaming and Day Hub also have app-specific export/restore controls. A downloaded backup is a separate snapshot; entries written afterward require another export. Export before uninstalling Companion, switching between unpacked and store installations, clearing Companion data, or moving computers. The everyday user does not choose files or download backups while writing.

## Signing in and choosing a profile

Choose **Unlock browser** and confirm to hand control to the streaming site. This is a scanned exit. Show and speak the full warning before releasing the switches. Cancel keeps the bar in control. Alt+Shift+B opens the warning and a second press confirms. Escape cancels. When unlocked, choose **Lock controls** or press Alt+Shift+B to resume scanning. This choice stays with the playback tab across sign-in reloads. Netflix profile tiles can appear as scannable choices. The player never chooses a profile automatically.

Scan pause uses only a dotted outline on the selected Companion button; the shared outline-only policy adds no Paused text marker or badge. Parked status and normal playback feedback remain inline.

The player advertises both switch-input-v1 and switch-input-navigation. The Hub checks both when the player assigns an arrow, Home, End, Page Up, Page Down, Insert or Delete. Older players keep their working controls on a live settings change. Starting a new stream with unsupported assignments requires a spoken warning and confirmation.
