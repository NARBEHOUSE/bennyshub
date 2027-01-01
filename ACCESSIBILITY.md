# Building for Benny's Hub

**Web edition · 25 December 2026** · [Switch buttons](#2-switches-and-activation) · [Scanning](#3-scanning-and-startup) · [Settings code](#settings-code) · [Games](#8-game-controls-and-pause) · [Release checks](#10-shipping-checklist)

This guide covers [Benny’s Hub](https://narbehouse.github.io/bennyshub/), its published games and web tools. Existing players keep their saved preferences. The defaults are Space to scan and Enter to select on release, with hold shortcuts enabled. The first visit offers an automatic scan for players with one switch.

## 1. Design for independence

Benny's Hub began with caregivers building for Ben, who has TUBB4A-related Leukodystrophy (H-ABC). Keep a complete journey in mind.

> Can someone start the Hub, choose an app, learn the controls, play, pause, recover from a mistake and return independently with one switch?

- A player may have one or two reliable movements, using a hand, cheek, head or knee. Support brief taps, slow releases, fatigue and accidental presses. Avoid simultaneous actions, dragging, pointing or a third required input.
- Provide speech for people who cannot read a choice quickly. Keep instructions brief, respectful and age appropriate. Make the highlight, outcome and route back clear even with speech disabled.
- Separate access from difficulty. Preserve challenging play while offering adjustable speed, short sessions and no-fail options such as Cruise in Race Tracks. Prefer turn-based decisions and generous time limits. For moving aim, consider a slow sweep a player can stop with one action.
- Keep tutorials and reference material in the game. Offer customization where useful, from quiz packs to courses. Prefer switch-operable editors. Apply the [handoff rules](#7-game-structure-and-leaving-switch-control) to every route that needs outside help.
- Use high contrast, large targets (aim for at least 64 px on tablets), generous spacing and a clear outline. Distinguish states by shape, text or line style as well as color. Test each highlight style and size, short windows, zoom and scrolling above the fixed footer.

## 2. Switches and activation

**Switch input is exclusive.** For the web launcher, games, tools, menus, dialogs, nested frames and standalone player pages, load the shared switch runtime first and mark the root `<html data-switch-only>`. Only the Hub Scan Manager’s current Scan and Select assignments drive the player interface. Default to Spacebar and Return (including number-pad Enter), then retire the original bindings when changed. Show the assigned names or say Scan and Select. Do not add Tab or Shift+Tab navigation, arrow controls, hotkeys, gamepad polling, native button activation or a second keyboard path. Preserve direct mouse and touch. Text entry in an intentionally focused editor and the Hub binding capture are scoped exceptions. Back or Escape can cancel a warning about leaving switch control. Always offer a scanned Cancel and a switch route back. Keep browser and OS commands with the host.

**Scan** moves through choices. **Select** chooses one. The defaults are Spacebar and Return. Return and number-pad Enter form one assignment. Use the current physical button names in prompts. Older code may still say Space or Enter for these logical roles.

The web Hub accepts supported keyboard events by `KeyboardEvent.code`. These include letters, digits, Space, Return, assignable navigation keys and selected punctuation and number-pad keys in `shared/switch-input.js`. An external switch that sends a supported keystroke can use that route. Test the device's actual output. Dedicated switch events, mouse buttons as switch bindings and gamepads have no general binding path here. Direct mouse or touch actions remain available. Preserve native typing and composition in editable fields.

Only assigned keys are switches. The four arrow keys, Home, End, Page Up, Page Down, Insert and Delete can be assigned to either role in Settings → Switch buttons. A Down arrow assigned to Scan does exactly what Scan does, including in Auto Scan. It has no built-in direction or focus action. Keep Tab and Shift+Tab reserved. Escape, Backspace and browser Back cancel where offered. Modifier combinations and system shortcuts are not switch assignments.

Test a Down arrow assignment for Scan and Right arrow for Select. Confirm both twice, reload, then check Step, one-switch Auto Scan, Pause and return. The remaining arrows, Tab and the original Space and Return must stay inactive. Restore the buttons and confirm the arrows become inactive again.

### Settings → Switch buttons

| Control | Current behavior |
| --- | --- |
| Button timing | **When you let go** is the default. Ordinary choices commit on release. **When you press down** commits once on a fresh down. Repeat events and release cannot choose again. A deliberate hold can use an enabled shortcut. |
| Change Scan Button and Change Select Button | Wait for the opening press to clear. Press and release a supported button twice, leaving the sensitivity interval between presses. Reusing the other button requires a swap decision. When changing Scan also changes Select, verify the new Select once. Cancel, timeout or a failed save preserves the old assignment. |
| Input Sensitivity | **50 ms** by default, also 100, 200 or 300 ms. This is quiet time after release. A press has no minimum duration. |
| Holding a button with **When you press down** | **Shortcuts off** (default) gives one action per press. **Hold for shortcuts** keeps that immediate action. Hold Scan for 3 seconds in Hub menus to move backward, then keep holding to continue. Scan Brake takes priority in Auto Scan. Hold Select on a Keyboard key row for 2 seconds to jump to word suggestions. While adjusting a supported shot, hold Select for 5 seconds to pause. Aiming, charging and steering still use taps. |
| Holding a button with **When you let go** | **Hold and repeat** (default) and **Hold without repeating** both let you hold to steer or charge. With Auto Scan off, hold Scan for 3 seconds in a Hub menu. The first option keeps moving backward. The second moves back one item. With Auto Scan and Scan Brake on, Scan pauses the highlight. To compare the two options in Build n Bash, turn on Hold to Build and hold Select on Build. The first option adds blocks repeatedly. The second adds one block on release. **Taps only** treats a long press as a single tap on release, including when steering or charging. |
| Aiming and charging | Appears for tap play. **Automatic** is the default. **Step by step** lets the player adjust aim and power with single taps. Both choices apply across supported games. |
| Reset button timing | Select twice to restore **When you let go** and **Hold and repeat**, and turn off the press-down shortcuts. Keep button assignments, sensitivity and the saved aiming preference. |
| Reset Buttons | Select twice to restore Spacebar and Return while keeping activation and scan preferences. |

Generate visual and spoken instructions from the live assignments and current input mode. Keep key labels on typing keyboards distinct from instructions about operating a switch. Use only the assigned buttons for switch actions. Replacing a default retires it, including native focused-button activation. Test moving either default to the other role. Capture must reject modifiers, chords and unsupported codes, allow cancellation, and prevent the confirming release from activating the next choice.

**Tap play** means **When you press down**, or **When you let go** with **Taps only**. **Native play** below means **When you let go** with **Hold and repeat** or **Hold without repeating**. Native play preserves local hold gestures and immediate actions, including steering and musical notes. Test both the start and end of those actions. Direct pointer gestures keep their own controls. See [game controls](#8-game-controls-and-pause) for aim, power and driving.

Keep these controls directly on the Switch buttons page. A timing change should keep focus on the selected control. Verify that inactive settings disappear from the screen, Tab order and scan order, and that switching back restores the previous values. Reset and reassignment prompts must return to their own controls.

## 3. Scanning and startup

### Settings → Scanning

| Control | Default | What it affects |
| --- | --- | --- |
| Auto Scan | Off | Step uses Scan and Select. Auto moves the highlight on a timer and supports Select alone. A second switch can still brake in Auto. |
| Game and tool menu scanning | Cell scanning | Optional Row to cell applies only to the Games and Tools grids, in Step and Auto. |
| Scan Speed | 2 seconds | 1, 2, 3, 4 or 5 seconds. Also used by backward scanning, so Step keeps it available. |
| Parking | Off | Off, Park when chosen or Auto park. |
| Loops before parking | 2 | 1, 2 or 3 complete root loops. Enabled only with Auto park. |
| Scan Brake | On | The label reflects the assigned Scan button. It pauses automatic movement on eligible choices. |
| Wait for speech | Off | Gives the player an interval after the current spoken choice. |

The last four options stay visible with descriptions when Auto is off. Disable and skip unavailable choices without losing saved values. Keep one Auto Scan control in Hub Settings. Existing local app controls can change the shared mode. Game-specific scanning and live controls can differ.

### First visit

A browser with no scan settings or saved startup choice offers **1 switch**, **2 switches** and **Enter a settings code**. Wait for the temporary highlight or use Space to move it. Enter chooses. One switch enables Auto Scan. The two-switch option uses Step. Canceling code entry returns to this choice. Test with a fresh browser profile, with an existing profile and when browser storage is unavailable. The temporary scan must leave saved settings alone until the player chooses.

A single switch connected as Select works with Auto Scan. A device that exposes only a pointer, a system accessibility command or a dedicated switch event may require configuration outside the browser. Verify what actually reaches the page and that the player can make the first selection.

**Turning Auto Scan off** takes two selections on the same setting in the Hub, games and tools. Turning it on takes one. With Auto Scan off the player needs a second switch to move between choices.

For Auto Scan off and both switch resets, keep the highlight still and the saved setting unchanged on the first selection. Show and speak the request to tap again. A second, separate Select or another tap on the same control within 20 seconds confirms. Respect the selected activation edge and sensitivity. A held switch cannot confirm. Scan cancels when it is a navigation button. In Racer's shared two-player Auto menus either player's switch selects. Waiting, moving to another choice or leaving the screen must discard the request. Resume scanning according to the original parking and brake state. No keyboard shortcut is required.

This inline confirmation applies to those three changes only. Keep the separate verification of button assignments and the explicit, Cancel-first warnings for destinations outside switch control.

## 4. Choice scanning contract

Ask **“If Ben stops pressing, does anything in the game keep happening?”** Classify the task being performed. A decorative animation can run while a menu waits for a decision.

Classify each state separately. A **choice** waits for a decision, such as a menu, answer, board destination, confirmation or result. A **mechanic** can continue without input, such as a pitch, charge, moving target or steering. Pause and results can be stationary choices inside a live game. Preserve each mechanic's timing, physics, player ownership and pause route.

### Start, park and return

Every root choice loop includes a recurring blank at index `-1` in both directions. Skip hidden and disabled choices. Only root loops count toward parking.

| State | Action |
| --- | --- |
| Step | Start blank and silent. Select is inert on the blank. Scan advances to the first item. Supported reverse scan reaches the last one. |
| Auto with Parking off | Start blank. Allow a full interval before advancing. Pass the blank silently on each loop. |
| Auto with either parking option | Fresh menus and fresh returns open parked. Show Parked outside the choices. The host can introduce the screen and tell the player how to start. Select resumes at the first choice without activating it. |
| Passing the blank with Parking enabled | Speak “Park” if speech is enabled. With Park when chosen, Select here parks. Auto park counts complete loops, excluding partial loops and child rows. |
| Actually parking | Clear the highlight, stop the timer and bring the existing Parked indicator into view. Announce “Parked” on a parking action. Avoid duplicate speech on fresh openings. |
| Redraw or nested Back | Preserve the current stable ID and valid parent. Back restores the invoking choice. Avoid reopening a running menu as a fresh parked context. If the target disappears, discard the pending action and use a safe position. |

### Brake, holds and speech timing

- With Auto and Brake on, freeze immediately on Scan down. Preserve the current label and show a dotted outline on the choice or row. A short tap leaves it paused. Select still works. Another Scan tap resumes after a full interval. In native play, holding past the surface's threshold resumes on release. Tap play never converts a long press into a second action.
- Consume the brake on the blank, while parked and on the dashed row Back stop without pausing there. With Brake off, preserve local Auto Scan input behavior. Reserve both players' switches during multiplayer. Set `brakeKeyAvailable:false` where a player's button would conflict.
- Use the current label's own speech ticket. With Wait for speech on, a started label settles before the next full interval, allowing for remaining switch quiet time. If speech never starts, ordinary timing continues. Ignore stale completion callbacks. A pause notice can follow a normally completed label. Suppress it after a cancellation, timeout or change of choice.
- For a nested scan, enter the group, loop through its cells and a spoken Back stop in both directions, and draw a dashed outline on Back. Provide a Select-only way to restore the parent. The adapter supports `backStop:true`. Direct controllers must supply their own Back item. Never make Escape or a hold the only way out.
- In native Hub menus, holding Scan for 3 seconds moves backward. Hold Select for 3 seconds on a control registered with `hub-toggle-cycle.js` to reverse its value, including Filter and Sort. With **Hold and repeat**, further steps use the scan interval and applicable speech wait. Consume release. Cancel on loss of the target or its owner. Local apps have their own thresholds.

### One physical press

Use the shared guard. Reject both edges of a bounce. A rejected release restarts quiet time for that switch. Ordinary controls also respect the last accepted release across buttons. Keep split driving independent. Preserve the shared cooldown across menu and frame changes. Do not add a second debounce.

Wait for saved settings before accepting input. A press begun during startup must clear before the next action. On blur, cancellation, mode change or transfer of control, clear held state, repeats, timers and pending commits. A later release cannot launch a different cell, shoot or select the next menu item. Check both handler registration and actual delivery of `narbe-input-cancelled`. Never treat cancellation as an ordinary release.

Only the root owns the blank. In the adapter, enter rows with `enterGroup(children, {wrap:true, backStop:true})`. Repeated scanning stays in the same row until the player chooses a cell or Back. Display the paused scan with the dotted outline alone. Reserve text badges for **Parked**, and keep a game’s actual Pause menu distinct. Keep the player's place when resizing or redrawing a setting, including the Auto Scan confirmation.

## 5. Shared implementation

### Page entry and settings

Serve the Hub at `/bennyshub/` and each game at its own `/<repo>/` route on the same origin. For local development start the Hub with `npm start` and use the local origin on port 4173. Opening a game file directly omits the shared assets. Changing hostname, browser profile or port can change the preferences you see.

Load these shared scripts once, **before** switch listeners in a game, tool or nested playable route. Keep release versions aligned with the deployed Hub.

```html
<script src="/bennyshub/shared/switch-input.js?v=20270101b"></script>
<script src="/bennyshub/shared/switch-runtime.js?v=20270101a"></script>
<script src="/bennyshub/shared/aim-pause.js?v=20261225"></script>
<script src="/bennyshub/shared/shot.js?v=20261225"></script>
```

- Load `choose-lane.js` for racing. Preserve SafeAudio ordering. Load `platform.js`, `scan-status-badge.js` and `choice-scan.js` before the manager, then `choice-scan-adapter.js` before app bridges. Check early capture in Racer, dynamically loaded scripts in Museum and the shared board scripts used by Chess and Checkers.
- `NarbePlatform` handles storage, input capture, lifecycle and speech events. Web scan settings use `narbe-scan-settings` in browser storage. Share changes across frames and tabs on this origin through the shared managers. Only Hub Settings saves physical switch preferences. Preserve unrelated fields and normalize legacy six-second intervals to five.
- Generate prompts with `NarbeSwitchInput.label('scan')`, `.label('select')`, `.hints()`, `.menuHint()` or `.autoHint()`. Use `.tapEnabled()` for action alternatives. The router supplies logical actions to older handlers after matching physical codes. Avoid parallel raw-key shortcuts and extra repeat handlers. Preserve Space and Enter behavior in text fields.
- Await `NarbeScanManager.ready`. Read `getSettings()`, `getSwitchPreferences()`, `getScanInterval()` and `getInputSensitivity()`. Subscribe for changes and unsubscribe on disposal. Avoid a second timer, storage copy or sensitivity filter. Use the manager for Auto and speed changes. Keep a stable row identifier when the confirmation appears. Read the final mode from the manager on change, or provide a refresh callback to `toggleAutoScan({refresh})` for menus that rebuild their own labels. Test the visible and spoken state, the next highlight and the saved value after confirming with a switch or tapping another part of the same row.
- Use `createChoiceScan` with `choice:true`, the surface's existing `holdThreshold`, stable IDs, short labels, a status host outside the choices and explicit highlight and selection callbacks. Use `open` for a new menu, `setItems` for redraws and `enterGroup` and `back` for nested tasks. Suspend the inactive owner. Dispose timers and listeners on teardown.
- `NarbeChoiceScanAdapter.create` adds context keys, synchronization, group navigation, pointer alignment and cancellation. Canvas and 3D apps draw equivalent cues at the current choice. Supply intrinsic dimensions on SVG textures and verify they render in the actual WebGL scene.
- Use `shot.js` for live tap actions and cycling power. Reset the controls when a turn changes. A fresh Select must use the displayed power, including on the way down. Keep each game's timing, aiming assistance, easy presets and pointer gestures.

### Speech, sound and graphics

Use `NarbeVoiceManager` for voice selection, speech on/off, focus, selection, results and errors. Wait for voices to load. Its `speak` ticket provides `started`, `finished` and `cancel`. Ordinary labels settle on completion, error, cancellation, disabled output or an estimated timeout capped at **10 seconds**. A timeout releases the wait without stopping audio. Narration can run longer. Never block ordinary input while announcing a choice.

Settings → Menu speech controls spoken feedback and the voice that reads choices. Settings → Communication speaker controls messages and Help requests independently. Load `communication-channel.js` and `communication-speech.js` after the voice manager. Use `NarbeCommunicationSpeech.speak` for messages and `.help` for caregiver requests. Preserve the caller's fallback, including forced Help when general TTS is off. Keep scan labels on the ordinary voice channel. See [communication routing](docs/development/COMMUNICATION-SPEAKER.md).

For Help, keep the menu open and allow manual stepping and Brake. Where `holdForSpeech` is used, hold Auto on Help until its own ticket settles, then allow a full interval. The fallback is normally **12 seconds** and can extend to a longer declared ticket timeout. A missing ticket uses a bounded word estimate. Verify the entire request, including repetitions, on the target output device.

`SafeAudio` uses HTML audio. Preload a file with its correct URL, or omit the URL to use a built-in sound such as `select`, `bounce` or `catch`. A bad first URL can leave a cached silent entry even if a warning is logged. Test mute and real first-gesture playback. Where present, preserve `ios-audio-fix.js` unlock listeners. A synthetic key does not prove audible output. Check `BennyTutorial` placeholders, Close and the route back independently. Verify external video playback separately.

Settings → Display → Graphics quality offers High (default), Standard and Low. The resolver maps legacy Auto to High and Lightweight to Low. Preserve local overrides. Await `NarbeGraphics.openGame(id).ready` before creating the renderer. Verify that graphics changes keep choice identity, speech and timing intact.

## 6. Hub and tools

Home offers Tools, Games, Settings and Exit. Exit requires confirmation. **Home and Settings always scan by cell.** Games and Tools show up to nine apps per page. Cell scanning visits each available control and app directly. The saved `rowScanning` preference defaults to false.

### Settings sections

Show six choices after Back to main menu. **Switch buttons** contains assignments, timing, sensitivity and holding a button. **Scanning** contains Auto Scan, catalog layout, speed, parking, brake and speech wait. **Display** contains size, colors, highlight style and graphics. **Menu speech** and **Communication speaker** separate spoken navigation from messages and Help. **Settings code** shows a portable code for the first three sections.

Only the visible section's enabled controls participate. Open a section blank or parked according to the saved mode. Back to Settings is its first scan stop. The scanned Back choice restores the section card. A dialog owns scanning until it closes, then restores the initiating control. Keep setup and confirmation dialogs visible regardless of which section opened them. Cancel an unfinished press if focus moves away.

### Settings code

Scan to **Settings code** to hear the letters and numbers in pairs. Keep any leading zero. Existing settings codes use 2 to 8 letters or numbers. Enabling **Hold for shortcuts** adds **AH** at the start, for 4 to 10 characters. Old codes restore press-down shortcuts off. Each letter has a spoken example. With menu speech on, the scan waits for the reading. Choose **Your code** to repeat it even when ordinary menu speech is off. Write down the new code after changing settings. Keep a copy outside the browser in case site data is cleared.

One code restores **Switch buttons**, **Scanning** and **Display** together. This includes button assignments, timing, sensitivity, hold and aim choices, scan mode, menu layout, speed, parking, brake, speech wait, visual appearance and Hub graphics quality. Menu speech, Communication speaker, voices, devices, game-specific settings, history and saves stay as they are.

- Choose **Enter a code**. Scan one of the six keyboard rows and then a letter or number. **Rows** leaves a row without typing. Direct typing, clicks, touch and paste also work. The assigned Scan and Select buttons keep their roles. Select **Your entry** to hear the code so far, or **Delete** to undo one character. Completing a code highlights **Review** without applying it.
- Review starts on **Cancel**. **Read settings** speaks the proposed settings. **Edit code** returns to the keyboard. Choose **Apply** to save all three sections. If a button check is needed, complete it before the settings take effect.
- If returning from Auto to Step or changing buttons in Step, test Scan and Select in sequence. A changed Select in Auto needs only that button. Press and release each named button. Another button or waiting 25 seconds after the prompt cancels. Keep the working controls until the checks and save succeed.
- Each code fully describes the three sections. The same combination always produces the same code on Hubs that implement this format. No account, local code list or network is needed. Keep codes as preferences only. They contain no names, device IDs, media or voice data.
- Short codes include a check character. Eight-character codes use all positions for data. A typing error can produce another valid setup. Always read the review before applying. Only the Hub can commit controls. Reject invalid codes, changed preferences and failed writes. Preserve the field, key and alphabet order in the shared codec across releases.

### Row to cell

1. **Next Page** is a single direct stop on every page of a multi-page list. Select advances and announces the new page number. The last page loops to page 1. Keep the stop selected so another press can advance again. This loop also applies to Cell scanning. Skip Next for a single page or no results. Never repeat it inside Page controls.
2. **Page controls** groups Back to main menu, Filter, Reset, Sort and Previous when available. Select enters the group at its first control.
3. Highlight each visible row in order. Speak just the titles from left to right. Follow the rendered grid at three, two or one columns and skip empty slots. Even a single card in a partial row gets a row cue.
4. Select a row to focus its first cell. Scan within it, select an app, or choose **Back to rows** after the last cell. Back restores the same parent row. Distinguish Back to rows from the control that leaves the catalog.
5. Direct mouse or touch selection can enter a cell. Continue scanning in its row. Rebuild after a page, filter, sort or layout change. Update speech if titles change at the same row number. Keep the selected cell by ID when possible. Never send a pending release to a replacement item.

`index.html` owns the menu scanner. `hub-rows.js` groups the existing choices. Use the same clock, speech, brake and parking policy for both layouts.

### Catalog and frame ownership

The [game catalog](apps/games/games.json) contains 44 entries. Each lives in a separate GitHub Pages repository. The [tool catalog](apps/tools/tools.json) contains eight web tools. Companion availability affects which tools are offered. Build cards from the manifest with a stable, unique ID, title, description, path, image and existing genres where appropriate. Keep descriptions within 120 characters. Stable IDs preserve usage, sorting and saves across releases.

An open app owns the switches in its frame. The header Back control is an additional pointer route. The app needs a scannable Exit. Use the existing frame handoff and a standalone return when opened directly.

```js
if (window.parent !== window) {
  window.parent.postMessage({ action: 'focusBackButton' }, location.origin);
} else {
  location.href = '/bennyshub/';
}
```

Despite its name, `focusBackButton` requests return to the Hub. Verify a fresh scan, the original mode and no second action on return. Avoid adding frame history entries because a browser opened by an AAC launcher may only be able to close a tab with one entry.

### Tool routes

| Tool | What to check |
| --- | --- |
| Keyboard | Read every current word, phrase or letter suggestion in display order when its row receives focus. Skip empty or disabled predictions. Verify live labels in Auto, reverse and parent returns, typing and speech. |
| RTC Lite | Verify Exit through Controls and the Foundation link from Help, including the warning before leaving. |
| Phrase & Media Board | Test Create, Load and Edit this board separately. Include editor and file warnings with speech off. |
| YouTube Search | Test query entry, results, loading, media, playback restrictions, Close and recovery. Intercept external launches. |
| Day Hub | Verify the date and information rows, calendar, Settings and an accessible return if a provider or the Companion is unavailable. |
| Calculator | Return to the key’s row. Speak the operation or result on landing, such as “2 plus 3 equals 5.” |
| Journal | Check calendar rows, writing, predictions, saves and row Back using synthetic entries. |
| Streaming | Test browsing, search, playback, Pause, return and the editor warning. Verify external player controls separately. |

### Companion and setup

Companion installation, connection diagnostics, permissions and data management stay in the collapsed setup area, outside player scanning (`data-scan-exclude`). Keep work intact when a tool becomes unavailable. Offer a switch-accessible **Back to Hub** and put technical detail in setup. Test the extension absent, disconnected and connected. Use [Companion notes](docs/development/WEB-COMPANION.md) for installation and migration.

The Companion player has its own scan. Test **Companion 1.2.1**, the current release. Check the installed version and distinguish a store installation from a manually loaded ZIP. Games and offline downloads do not require Companion.

- In Step mode, remap Scan and Select and test both timings. With **When you press down** and **Hold for shortcuts** on, Scan advances immediately. Holding it for three seconds starts backward scanning. Release stops it. Select never repeats. With shortcuts off, verify one action per press.
- Version 1.2.0 supports remapping and timing without this press-down shortcut. Earlier players use Space and Enter on release. Check the fallback warning and the route back to the Hub.
- **Unlock browser** leaves switch control. Check the full warning, cancellation, confirmation and return via **Lock controls**. Follow the [Companion checks](docs/testing/SWITCH-ACCESS-TESTING.md#5-companion).

## 7. Game structure and leaving switch control

Use a reachable main menu with Play, modes, in-app instructions, Settings and Exit. Let players adjust access during a session without losing progress. Reuse shared Auto, speed, voice and TTS preferences. Keep local difficulty, control modes, sound effects and saves separate. Preserve existing player choices when adding a tap route. Save progress as play proceeds. Require a separate confirmation for reset, deletion and other destructive actions.

Provide Pause or an equivalent scanned route at every controllable stage. Check Continue, Restart, Settings, Main Menu, Exit and caregiver Help. Treat computer turns, locked reveals, transitions, error screens and failure screens offering only Exit as separate states. A visible button alone does not establish switch access. Document any periods where a player must wait or still needs a hold.

For a typical game’s Settings, offer speech and voice, local game options, Auto Scan with one- or two-switch meaning, Scan Speed, sound effects, a confirmed progress reset where applicable, and Back. Make these reachable during play when practical. Keep parking, loops, brake, speech wait, remapping and button timing central. Keep Help in the current menu, with speech on the communication channel.

### Handoffs

Keep learning and reference material in the game. Audit links, Credits, Help, editors, new windows, native apps, downloads, file or folder selection, open/save dialogs and permission prompts. Follow indirect paths, retries and fallbacks.

**Warn on every game handoff and whenever a scanned Hub or tool control takes the player outside switch control.** Check the control’s place in the scan, regardless of whether the player selects it by switch, touch, mouse or keyboard. Include alternate menus and shortcuts that invoke the same action. Scanned examples include Hub Exit and the player’s Unlock browser.

The web launcher’s ordinary helper links and controls outside the scan open directly. This exception does not apply to game links. Examples include the Hub footer, developer credit, foundation links and **Install, offline, Companion & data**. Verify that these controls stay outside Step and Auto Scan and open once without a switch warning. Keep native permission prompts, data deletion and overwrite confirmations intact. A return to a switch-controlled menu stays direct.

1. Before leaving switch control, show and speak the **entire warning on opening**. Name the destination, the loss of switch scanning and possible need for help to return. For example, “Opening Course Creator will stop switch scanning. You may need someone to help you return to the game.”
2. Suspend the underlying scan. Scan only the warning. Put **Cancel first**, followed by a separate action such as **Open Course Creator**. Ignore the opening press, release and repeat. Never time out into confirmation.
3. Make Cancel reachable without a hold. Back and Escape cancel. Restore the initiating screen and choice safely.
4. Test a mistaken selection, full speech, Cancel, Escape and deliberate confirmation with the destination intercepted. Verify one request, no real effect and a usable return. Repeat with Select alone, two switches and direct pointer entry. Test unavailable destinations and failed operations too.

## 8. Game controls and Pause

The following checks apply to the published web catalog. Use switch settings to adapt the existing controls. Preserve each game’s default art, local difficulty, scoring, players, physics and direct pointer actions. Reuse the existing highlights, directional cues and Pause controls. Game and tool menu scanning applies to the Hub catalogs only.

### Hold shortcuts on press

Use the existing menu, keyboard row or shot control. A press acts immediately. Arm a shortcut only for a supported action on the current control. Cancel on release, another input, a change of screen or focus, or a hidden page. A hold cannot accept an inline warning, fire a second shot, steer again or select an item on a new menu. A silent gap in Auto Scan must never show a selectable action. Test with a stationary mouse over the next screen as well as with switches alone.

### Aiming and charging

- **Tap play, automatic aim and power.** Where a meter is used, Select locks the aim and starts at zero. The meter rises, holds at full for one second, falls to zero and repeats. Select again to use the current power. Holding or letting go of the first press cannot fire a second action. A timed pitch can end before a full cycle.
- **Pause.** In two-switch play, Scan highlights Pause during a shot. Select opens it. Scan again to return to the shot. With one switch, some games briefly highlight Pause at the end of an aim sweep. Select it to pause or let it pass. Check each stage separately, especially after locking aim.
- **Step by step.** Scan to a direction or power change, then Select once per step. With Auto Scan, wait for the desired action. Choose the main action to lock aim, start power or finish. Check Park, Brake and speech wait on the moving highlight. Preserve games that fire directly or offer a choice of preset strengths.

### Tap to steer

Race Tracks and NARBE Racer keep moving while the player steers. In Step, Scan moves one lane left and Select moves one lane right. In Auto, Left and Right alternate at the chosen scan interval. Select moves one lane in the lit direction and restarts the full interval on that side. Wait to change sides. A second switch can use Scan Brake to hold or resume the direction highlight. With Brake off, Scan changes direction. In split play each driver has an independent highlight and switch.

Once the vehicle reaches either outside lane, three **additional** outward taps in the same direction pause the race. Arriving at the edge does not count. A change of direction clears the count. Native play keeps saved Hold to Slide or Press to Step controls. A saved `lane` setting now means **Tap to steer**.

### Routes to check

| Game | Play and control differences | Pause, return and checks |
| --- | --- | --- |
| Benny Says | Wait for playback, then repeat the colors. | Pause follows the colors on the player's turn. Playback has no Pause stop. Check recovery and the absence of caregiver Help. |
| Benny's Ballista | Easy Aim offers targets. With Easy Aim off and Step by step on, use Scan or wait for Auto Scan to highlight Aim right or Aim left. Select changes aim by 1°. Choose Charge, then adjust power by 5% per selection and choose Fire. Auto Scan still offers targets with automatic aiming. Native manual aim and charge use holds. | Check Pause during manual aim and power, at ammunition, targets and flight. Verify Workshop, file, link and export warnings. |
| Benny's Baseball | Pick a Swing waits for a choice. Timed batting uses a native hold or two taps. With steps, Charge stops the ball while power changes. Lock power resumes the pitch. Swing at the cue or wait to take. | Check Pause before and during timed tap batting, at frozen swing and pitching choices. Fielding offers throws without Pause. |
| Benny's Basketball Shooter | Choose Take Shot. In tap play, Charge locks aim and Shoot uses the current power. Check both automatic and incremental aim with Aim Assist on and off. Native aim uses Scan or a sweep. | Test the Pause highlight during aim and power in Shootout and HORSE. Auto can offer Pause at the edge of the aim sweep. Check the native 10-second pause hold separately. |
| Benny's Battle Boats | Place ships, then choose a row and an untouched target. | Back to Main during placement. Back from a cell to rows for Pause. |
| Benny's Bowling | Lock position and angle separately by sweep or in steps. Choose Bowl to start power, then Roll. Native Bowl charges while held. | Check Pause while positioning and aiming. After locking aim choose Bowl, Pause or Re-aim. Scanning away from a rising meter cancels that charge. |
| Benny's Bug Blaster | Choose upgrades between waves. Scan moving targets or use Auto Stomp. | The wave scan includes Pause, even without a target. Check a target disappearing before release. |
| Benny's Checkers | Choose a movable piece and a legal square. Forced jumps restrict choices. | Choose another piece to cancel before jumping. Pause follows pieces and stays available during chained jumps. |
| Benny's Chess | Choose a piece and legal move. Check promotion and castling choices. | Choose another piece to return to the piece list for Pause. |
| Benny's Connect Four | Choose an open column. Scanning waits through computer play. | Pause follows the columns. Verify scanning resumes after the computer moves. |
| Benny's Dice | Choose Roll and scoring actions. Fahtzee lets players keep dice. Yarkle keeps scoring dice automatically. | Pause remains during initiative, rolling and computer turns. Results return to scanned choices. |
| Benny's Fish Mystery | Scan helm arrows and nearby spots. Sweep or adjust aim, then Charge and Cast. The meter starts at zero and the line retains a minimum reach. Hook and toggle the reel, including an empty line. | Options at destinations and helm. Check Pause while aiming, charging, waiting, hooking and reeling. Check Select-only recovery separately. |
| Benny's Football | Choose a play and receiver. Sweep or adjust kick aim up and down. Test power on passes and kicks. Easy Throw skips power. Native kick aim uses a hold. | Pause in play calls, tap kick aim and tap power. The receiver cycle has no Pause stop. Check recovery after the play. |
| Benny's Matchy Match | Choose a row and a card. Wait through busy reveals. | Back from a card to rows for Pause. Check custom folder and pack editor warnings. |
| Benny's P3GL Game | Sweep or adjust aim. Shoot fires directly. Native Step holds Scan to aim. Before Each Shot can offer Pause and Take Shot. | Check Pause during tap aim and the Auto sweep. With the pre-shot choice off, native Pause takes 2 seconds in Auto or 5 in Step. Verify editor and file warnings. |
| Benny's Race Tracks | Check Tap to steer on Cruise and ordinary tracks. Try rapid lane changes, waiting for the opposite direction and Scan Brake. | Test three outward taps at both edges. Native hold steering retains its pause hold. |
| Benny's Show n Sound | Select to stop a spin early. Dismiss the reveal separately. Another spin needs a new choice. | Scan Spin or Pause while idle. Check Wheel Editor warnings from both Settings routes. |
| Benny's Sphere Splash | The match runs automatically. Open the Huddle for tactics or Continue. In tap play either switch opens it once. | Choose Pause Menu in the Huddle. Native play also supports a direct hold. |
| Benny's Tic Tac Toe | Choose an empty square. | Pause remains during computer turns. Test resume, win, replay and exit. |
| Benny's Word Jumble | Scan unused letters, readout and filled slots. | Pause follows the slots. Check file and editor warnings and return from a bad file. |
| Ben's Food Court | Simple cooking waits for each choice. Timed cooking advances until a switch is held. An input during locked narration must not choose the next dish. | Pause in the court, order line, review and receipt. Check the ticket and retry flow. |
| Chasing Rainbows | Choose a legal move. Card and player selections have a spoken Back. Check handoff and untimed Block prompts. | Pause in turn, Block and handoff choices. Check the Inclusive Imagination website warning. |
| Elouise's Word Search | Choose a row, start letter and available direction. Extend to select the word. | Back from later stages to the word bank and Pause. Check editor and file warnings. |
| Glow Pop | Scan Pop or Pause by default. Native optional hold mode pops on press. Tap play uses the scan while preserving that preference. | Check Pause and one pop per action, including Build Up. |
| Holiday Lights Tour | Automatic directs the view. Look Around scans viewing directions. | Pause ends the looking row. In Automatic, Step brings up that row and Auto lets a press pause. Check reawakening an idle row. |
| Museum of Discovery | Choose rooms, exhibits and inspection directions. A short direction action turns the object 15 degrees. | Pause in movement and inspection, Back from reading. Check that Select stops a spoken introduction and starts scanning without opening the first item. Test a release after the narration changes. Verify each external Credits warning separately. |
| NARBE A Maze In Stories | Explore or follow Guided arrows. Choose directions at stops. Let readings finish or use the skip action. | Pause at forks, dead ends and exits. Between stops it is the only action. |
| NARBE Animal Friends | Choose a reveal or an animal. | Pause remains available during reveals. Check return to the play choices. |
| NARBE Build n Bash | Choose Build or Destroy when available. Native Hold to Build can repeat. Taps and Hold without repeating place one block. | Pause remains while destruction runs. Check Build Again and Pick Another. |
| NARBE Build n Ride | Build, Quick Build and Undo have native hold shortcuts. Check single actions in tap play. | Pause during building, connection and riding. Check return from each stage. |
| NARBE Color Splash | In the Scan is the default. Tap play keeps Pause in the scan even with a saved hold preference. Paint always scans. | Pause in Color, Paint and Palette. End Surprise Me before returning. Check maker, import and save warnings. |
| NARBE Loops | Choose a beat line and toggle individual steps during preview. | Use row Back or the native 5-second shortcut. Options offers Help, saved loops and Exit. |
| NARBE Magic Button | Scan Magic or Pause by default. Native optional hold mode triggers magic on release unless the hold paused. | Tap play keeps Pause in the scan. Check Sky Word row and letter return. |
| NARBE Mini Golf | Native Step holds Scan to aim. Tap aim sweeps or moves in steps. Choose a strength, use Automatic or use the meter and Putt. | Easy Pause defaults on before a turn. Check Pause in the power list, tap aim and charge. Verify Course Creator and file warnings. |
| NARBE Pet Pals | Choose room objects and outings. Name a pet with row and letter choices. | Pause beside More to Do. Check save, load and retry warnings. |
| NARBE Racer | Check Tap to steer, obstacles and finishing. In split play each driver taps to move in their own highlighted direction. | Test three outward taps for each driver, resume and return after graphics failure. Native steering can require a pause hold. |
| NARBE Robot Pickleball | Sweep or adjust serve aim. Select to serve or move to a return. Assisted play moves and returns automatically. | Check Pause during serve aim, rallies and optional Rally breaks. In assisted Auto play Select pauses the live rally. Verify the warning and return route for the original court. |
| NARBE Space Explorer | Choose a destination, explore a system or steer in individual steps. The ship travels automatically. | Pause during flight, steering and orbit. Finish the current prompt or use Back to regain flight controls. |
| NARBE Switch Songs | Browse songs and highlight the keyboard. Native note input acts on press. Check Listen and Free Play separately. | Choose Options to pause or exit. Check that a note release cannot select another action. |
| Robot Baseball | Pick a Swing waits. Timed batting uses a native hold or two taps. With steps, choose Charge, adjust and Lock power, then Swing during the pitch window. | Check Pause during timed tap batting, pitch location and frozen fielding choices. |
| Robot Football | On offense and defense, tap Scan to steer left or Select to steer right. In Auto, Select steers toward the lit side. Tap again to keep going or wait to switch sides. Native play keeps holds. Advanced Choose direction still waits between moves. | Pause between plays, during tap kicks and pass power, or in receiver and direction choices. Check Easy Throw and straight kicks separately. |
| Switch Stories | Scan page action or Pause by default. Tap play preserves a saved native hold preference while using the scan. | With Parking enabled, resume scanning before acting on a fresh page. Check narration and image descriptions separately. |
| Trivia Master | Choose an answer. Verify local video replay and recovery when autoplay is blocked. | Pause follows answers on the game screen. Check return during a question change, quiz file and editor warnings. |
| Winter Builder | Just Build adds a surprise piece. Custom Build offers styles and Undo. | Pause while building and at completion. Check My Creations carefully because edits save immediately. |

**Lily’s original Pickleball Rally** opens from Robot Pickleball after a warning. It has its own three court zones. In tap play the existing Pause button follows those zones. Check Casual, timed Auto play, Continue and the exit back to the Hub. The original is a nested page, outside the 44 catalog tiles.

## 9. Design rules

- Preserve the decisions that matter. For example, an untimed choice of swing lets a player choose a strategy and still face an uncertain result. A preset throw can keep receiver choice and defensive pressure intact. Keep local alternatives to timing separate from the shared switch settings.
- Give moving targets a readable cue and enough time to choose. Consider a speed option, a no-fail mode and turn-based alternatives. Never require a precise pointer, simultaneous presses or a hidden shortcut for ordinary navigation.
- Test keyboard, touch, mouse and physical switches separately. Bind the same action once, even on browsers that synthesize a click after touch. Verify dark text on light highlights and the reverse, including Close, disabled items, confirmation text, warnings and the first choice after a dialog.
- Speak the meaning of a change, including how to play with the selected mode. Prefer a short label for repeated steps. Keep warning messages complete. A sustained press while a spoken prompt changes must never choose the next action.

## 10. Shipping checklist

Check Step, Auto Scan with Select alone and remapped switches in the launcher and every playable entry, both framed and standalone. Test Tab, Shift+Tab, arrows, old bindings and unrelated letters on a focused button. They must never move the scan or activate anything. Repeat in nested rows, menus, Pause, Settings and dialogs. Confirm text entry stays local and switching resumes on return. Test short taps, holds, recovery without holding and Exit.

Run `npm run test:switch-only` with the sibling game checkouts present. Use `-- --sources --nested` for the source audit, `-- --standalone --nested` for direct entries and `-- --handoffs` for intercepted destinations. Also run `node scripts/check-hub-switch-exits.cjs`. With an older Companion, verify the player warning and its Cancel option before launching with assigned arrows. A browser test cannot verify an actual switch or a player’s ability to recover.

Record the app, mode, player, setting combination, expected result, actual result, device and remaining limits. Treat a simulated test, an intercepted action and a player completing a task as distinct evidence.

- [ ] Start fresh in Step, start with Auto saved, and try assisted setup with only Select. Reach Settings, a game and a tool, then return independently. Test a mistaken selection, timeout and deliberate two-tap confirmation of Auto Scan off in the Hub and in an app.
- [ ] Check both button timing options and the two press-down and three release options for Holding a button with default, swapped and custom buttons. Try zero-duration taps, long holds, duplicate downs, rapid release pairs, simultaneous switches and a lost release. Check all four sensitivity values and typing during the guard window.
- [ ] Test each speed and parking option, 1–3 complete loops, partial and reverse loops, Brake on and off, and speech wait on and off. Include disabled speech, cancellation, a failed or missing voice, stale completion, timeout, Help and user interruption.
- [ ] Check both catalog layouts, Next Page, the final partial page, Previous, Filter, Reset, Sort, disabled buttons, empty lists and resize while holding Select. Test row Back, reverse, all highlight colors, direct focus and a frame return.
- [ ] Verify prompts, actions and the number of activations at each stage of play. Include aiming, power, live motion, local presets, split ownership, computer turns, losing focus, error recovery, Pause, resume, a result, replay and Exit.
- [ ] At aim and power, scan to Pause, scan past it, then deliberately select it. Check two full power cycles where time allows, including the one-second hold and a shot on the way down. With steps on, wait without input, then adjust both ways. Check both edges of the road and independent split drivers.
- [ ] Scan to the code, interrupt and replay it, then enter it with switches alone. Test row return, Delete, Cancel, a typo, a missing button, a failed save, and restoration on a fresh compatible Hub. Verify both short and eight-character codes. Check menu speech and game data remain unchanged.
- [ ] Check saved preferences after redraw, frame transfer, failure to save and process restart. Verify that cancellation cannot erase progress or cause an action.
- [ ] Classify every route, including alternate menus, bad imports and retries. Apply the [handoff checks](#handoffs) to scanned exits and test ordinary links separately. Keep actual destinations intercepted during automated tests.
- [ ] Verify real speech, first-gesture audio, readable focus, touch and physical switch behavior on the intended setup. Have a player complete the full route independently before release.
- [ ] Repeat the first-visit setup and code restore on a clean browser profile. Check browser storage blocked or cleared, a reload, a second tab, the Hub frame and standalone game URLs. Include an unavailable Companion and a player running a previous extension version.
- [ ] Check mobile touch, portrait and landscape, short desktop windows, zoom, text contrast while highlighted, browser audio unlock, graphics fallback and shared speaker routing. Verify real hardware separately from virtual events.
- [ ] Verify release manifests, public paths and first launch offline for every catalog game. Test the fallback for optional online features without a connection. Keep intercepted navigation, file operations and speech dispatch distinct from actually opening files, hearing audio or completing a provider flow.

## 11. Web release and offline access

Follow the [offline library guide](docs/development/OFFLINE-LIBRARY.md). Keep the Hub scripts and game releases compatible. Deploy new shared assets before game entry points that require them. Check cache versions for changed scripts, including nested pages. Verify MIME types, case-sensitive paths and all shared assets under `/bennyshub/`.

For offline games, the Pages build creates `offline.json` from tracked files via `.github/publish.cjs`. Keep the shared worker import in `sw.js`. Check each newly added script in the published inventory. The Hub verifies revisions and sizes as it saves the library. Test a fresh download followed by first launch with networking disabled. Keep engines, fonts, art, sound and modules local with their licenses. External services can still require a connection.

Every catalog game must launch and play offline after **Ready offline**. The download needs a valid inventory and a working service worker for each game. A missing inventory, corrupt file or failed registration must leave a clear recovery path. Verify **Resume download** and **Check for updates**. Test games without Companion and check that a failed online feature never blocks built-in play.

## 12. Browser compatibility and graphics

Check browser permissions, switch interfaces, speaker support, fullscreen, media autoplay and frame focus on the target device. Provide a scanned recovery path when a feature fails. Verify permission denial and cancellation as carefully as a successful grant. Use synthetic profiles and content for tests. A page load, an intercepted launch or a simulated event only verifies the route exercised.

Follow the [graphics quality guide](docs/development/GRAPHICS-QUALITY.md) and the [developer guide](https://narbehouse.github.io/developer-guide.html#graphics). Keep highlights, text, aim, physics, timing and speech independent of rendering quality. Check quality changes, reduced motion, WebGL failure, short viewports and slow hardware separately. See [desktop parity notes](docs/development/GRAPHICS-DESKTOP-PARITY.md) for additional hardware checks.

## 13. Licence and attribution

Source is MIT (see `LICENSE`). Individual adapted games may carry their own
licence — Benny's Bowling is GPLv3, inherited from the original project it was
built on. Check the game's repo before you reuse it. Chasing Rainbows' name, rules text and
card art belong to Inclusive Imagination LLC and are not covered by the MIT licence at all
(`NOTICE.md` in the `chasing-rainbows` repo). Ben's Food Court and NARBE A Maze In Stories are not
MIT either: each lives in its own repository (NARBEHOUSE/bens-food-court,
NARBEHOUSE/a-maze-in-stories) and is free to play and source-available under its own community
license (`LICENSE.md` there). Their code may be used in free projects and forked on GitHub;
their characters and stories, with their artwork, dialogue and voices, belong to NARBE; and
nobody may charge for them, or host a copy that includes those characters and stories, without
NARBE's written permission. Holiday Lights Tour (NARBEHOUSE/narbe-holiday-lights-tour) is not MIT either: it
is free to play and its source is open to read, but copying, changing, republishing or reusing any
part of it needs NARBE's written permission (`LICENSE.md` there).

"Benny's Accessibility Hub," "NARBE," and "NARBE Foundation" are project
identifiers, and the MIT licence covers **code only** — it grants no trademark
rights. Forks must not imply endorsement or affiliation.

This is not medical software. It was made by a family, for a brother, and then
opened up because other families needed the same thing.

Dedicated to [@BEAMINBENNY](https://github.com/narbehouse).
