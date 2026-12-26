# Switch access testing checklist

Use this checklist for the December 25, 2026 web update. Record passes, failures and anything you could not verify. The PC Hub and live publishing are separate.

## Set up the test

1. From the web Hub repository, run `npm start` and open [the local Hub](http://127.0.0.1:4173/bennyshub/) in Chrome or Edge. Keep the individual game checkouts in the sibling `GAMES` directory so game and Hub paths share an origin.
2. Use disposable browser profiles. Keep one for saved preferences and one for first visits, code recovery and offline tests. Leave the player's own storage untouched.
3. On a fresh visit, test **1 switch**, **2 switches** and **Enter a settings code** separately. Wait for the scan or use Space to advance. Enter chooses. Check that one switch starts Auto Scan and two switches starts manual scanning. Reload to check persistence.
4. Repeat with an existing profile. Preserve the player's previous selections. New controls default to Space for Scan, Enter for Select, action on release and Hold and repeat. Check direct game links, the embedded Hub route and return to the same browser.

## 1. Switch buttons and timing

In **Settings → Switch buttons**, use each of these combinations in manual and Auto Scan. Play from the Hub into an app, through play or a task, Pause or Back, Settings and Exit. For one-switch play, put the second switch and mouse out of reach.

| Selection timing | Hold setting | What to check |
| --- | --- | --- |
| When you let go | Hold and repeat | A short tap acts on release. A supported long hold can repeat, such as moving backward through a menu. |
| When you let go | Hold without repeating | The same hold shortcut acts once. Steering and charging still respond to a hold. |
| When you let go | Taps only | A short or long press gives one tap on release. Play, pause and exit remain reachable without holding. |
| When you press down | Shortcuts off | One immediate action. Check repeat, holding and release do nothing more. |
| When you press down | Hold for shortcuts | One immediate action. Hold Scan for 3 seconds in Hub menus to reverse, Select for 2 seconds on a Keyboard key row to jump to suggestions, and Select for 5 seconds while adjusting a supported shot to pause. Check a change of screen, blur or early release cancels the shortcut. Never confirm a warning, fire twice, type an extra key or repeat a lane change. |

- Change Scan and Select to supported keys such as F and J. Confirm each assignment, then check the displayed and spoken prompts. Space and Enter must stop working as switch shortcuts after both are replaced. Ordinary typing in a text field should still work. Check duplicate assignments, an unsupported key, cancellation and resetting buttons separately from timing.
- At each Input Sensitivity setting (50, 100, 200 and 300 ms), try a quick tap, bounce after release and another tap after the interval. Check both timing options. Switch focus, blur the window or change modes while holding. No action should leak into the next screen or get stuck.
- Try a keyboard-style switch, direct clicks and touch on visible controls. A pointer event must not fire twice. Record what the browser actually receives from any assistive device tested.
- In the Hub and in-game Settings, turn Auto Scan on. Turning it off takes another selection of the same option. Check the visible and spoken prompt, cancellation by moving away, and deliberate confirmation. The value stays on until confirmed. Verify the resulting mode in the Hub and another game without a reload.

## 2. Menus, speech and layout

- In manual scanning, loop forward and, where available, backward through a root menu. A recurring blank stop is silent, has no highlight and ignores Select. Changes preserve the active setting.
- Turn Auto Scan on. With Parking off, the blank passes silently after a full interval. With Parking enabled, a new menu starts parked. Select starts scanning without choosing. Try Park when chosen at the blank and automatic parking after one, two and three full loops. Redrawing the menu preserves its state.
- Test the brake on and off. With it on, Scan freezes the current highlight immediately without cutting off its label. A dotted outline shows the pause. Select still chooses. Tap Scan again to resume. With hold shortcuts enabled, also hold Scan and release to resume. The next item waits a full interval. Preserve each player's controls in multiplayer.
- Try each speed from one to five seconds. With Wait for speech on, the interval starts when the current label finishes. Input remains available. Test with speech off and with an unavailable voice.
- Under **Scanning → Game and tool menu scanning**, start with **Cell scanning**. Then choose **Row to cell**. Where paging is available, Next page gets its own stop and loops from the last page to the first. Check the page controls row, then the titles in each visible row, including a partial last row. Select a row and use Back to rows. Focus returns to that row. Repeat after resizing and on both Games and Tools. The Hub main menu and app controls stay unchanged.
- Enter a keyboard or prediction row. Read all current suggestions in order. Skip unavailable cells. Loop through the row and its dashed, spoken Back stop, then return to that same row. A nested loop must not trigger root parking.
- Test wide and narrow windows and each Display size and theme. Keep choices, highlights, status and Back in view. Check text contrast while highlighted, including Bowling’s Close button. Try pointer navigation followed by switch input.

## 3. Settings codes

- Scan to **Settings → Settings code**. Listen to the individual letters and numbers, select to hear the code again and record it. Existing settings codes use 2 to 8 letters or numbers. Enabling **Hold for shortcuts** adds **AH** at the start, for 4 to 10 characters. Old codes restore press-down shortcuts off. Change a switch, scanning or display preference and verify a new code. Changing voice, speech or game progress should leave the code unchanged.
- In a clean browser, enter the recorded code from first visit and from Settings. Try row scanning, delete, replay, a partial or invalid entry and **Review**. Review alone must leave the current settings unchanged. Try Cancel, then **Read settings** and **Apply**.
- If prompted to try buttons, first cancel or allow the trial to time out. The original controls must still work. Repeat and verify each requested button with a fresh press and release. Check that the three sections match in the new browser after reload. Speech, voice and game saves stay local.
- Try a short code and a longer remapped profile, with and without Auto Scan. Repeat without network access on an already loaded Hub. Use recorded valid codes for positive tests.

## 4. Games, tools and exits

Cover every published game and tool. Include these focused checks where the corresponding mechanic is available.

- **Bowling, P3GL and Ballista** — highlight the shot and Pause separately, select each, resume and play. Do not let the resume press also take the shot. Check both native hold play and the tap route.
- **Ballista** — with Easy Aim off, turn on step-by-step aiming. Test with both one and two switches. Aim right twice, aim left once, start at zero power, add two steps and subtract one. Fire should launch one shot at 5%. Try the same shot using the Fire button with a mouse and touchscreen. A tap on the castle aims. Only a separate tap on Fire shoots. With Easy Aim on, choose a target and check that only one bolt launches.
- **Charging and aiming** — with press timing and again with Taps only, start at zero. Check the rise, about a second at maximum, descent to zero and repeated cycles. Stop at several power levels. Switch to Step by step and check individual adjustments and confirmation. Try Fish Mystery and Mini Golf as well.
- **NARBE Racer and Robot Football** — test left and right with two switches, the one-switch alternating direction cue, repeated taps in one direction and a change of direction. In Racer, verify one lane per tap and the repeated outward taps at the edge to pause. In Robot Football, verify short steering bursts. Check ordinary hold controls and native two-player ownership separately.
- **Keyboard, Phrase Board, Journal and other tools** — complete a task using test data, cancel an edit, return to the correct row or item and exit. Check that control labels match the active switches. Use fixtures for any action that could send or publish content.
- **Leaving switch control** — inspect links, credits, editors, file pickers, new windows, native apps and Hub Exit. Keep learning material in the game. Apply the warning to every control in the scan that leaves switch control, including clicks and taps on that same control. A mistaken selection must show and speak the whole warning naming the destination, loss of switch scanning and possible need for help to return. Scan only that dialog, Cancel first. Test Cancel, Back and Escape, then check focus returns to the invoking choice. Intercept the launch and verify a separate deliberate confirmation triggers exactly one request. Ordinary returns to the switch-controlled Hub must still work.
- **Outside the scan** — verify the footer, developer credit, foundation links, installation panel, Companion setup, Companion settings and My data stay out of Step and Auto Scan. Open each by click, touch and keyboard with the destination intercepted. Expect one direct action and no switch warning. Keep ordinary permissions and data confirmations.
- **Offline** — in a clean profile without Companion, choose **Download for offline play**. Check interruption, **Resume download**, progress and **Ready offline**. Disconnect, restart and open every catalog game for the first time through its Hub card. Exercise shared input, settings, speech fallback, a later level or asset and return. Reconnect for **Check for updates**. Check that missing files and failed worker registrations cannot report Ready offline. Repeat the installed app path on phone and PC and record any devices still untested.

## 5. Companion

Use a disposable browser profile and **Companion 1.2.1** for the remapping and press-down shortcut checks. Reload the unpacked extension from `extension/` and refresh the Hub. Use controlled provider fixtures for automated checks. Test live permissions and playback separately with an authorized test account.

- Change the Hub buttons and open a fresh player. Check Scan and Select, old keys after reassignment, press versus release, repeat suppression, parking, braking and return to the Hub. Repeat with one-switch Auto Scan. Confirm toolbar instructions match the current controls.
- In Step mode, set **When you press down**. With shortcuts off, each press acts once. With **Hold for shortcuts** on, Scan advances once, then reverses after three seconds. Release stops it. Holding Select never repeats. Verify a change of focus or menu cancels the pending shortcut.
- Test **Unlock browser** as a scanned exit. Cancel first, return to the same choice, then confirm deliberately in a controlled fixture. Check Alt+Shift+B opens the warning, Escape cancels and Alt+Shift+B after unlocking returns to the bar.
- Check the installed store version separately. Confirm 1.2.0 remaps switches without the press-down shortcut and earlier players use Space and Enter on release. Test connection loss, recovery and **Back to Hub**.

- There is one **Streaming and news** switch above a plain list of supported platforms and an explanation of Day Hub news. There are no per-service or News switches.
- Turn it On and approve browser access. The summary should say all streaming services and news are on. Turning it Off removes that access together; Calendar remains separate and keeps its saved connection.
- If an older installation has only some permissions, it shows **Incomplete**. Turn it Off to remove the remaining access, then On to enable the full group. Declining the browser request must not display On.

Open a fresh stream from the local Hub after enabling access.

- The video stays inside its frame. Buttons spread across one compact row, with playback and scan status inline at the far right; narrow windows scroll the buttons to reveal the selected control while keeping status visible.
- **Mute/Unmute** controls video audio, including when a video starts muted.
- In **Help → Toolbar Speech**, turn speech Off. The bar should stop reading its choices and status while Auto Scan keeps moving. This setting is saved for Companion only; changing Hub TTS should not change it, and changing it should not change Hub TTS or video audio. Turn it back On to hear the controls. The explicit **Say I need help** action still speaks when selected.
- Check blank, Parked, scan pause, Help/Back, fullscreen and Exit to Hub. In the Companion, scan pause uses only a dotted highlight on the selected button; it adds no Paused label or badge.
- Confirm playback with your actual provider. Automated checks use controlled provider fixtures; they cannot establish signed-in DRM playback or audible output from your installed voice.

## Record the result

Run `npm test` for the shared checks, including settings-code portability, validation and button combinations. Use the relevant browser checks in `package.json`, including `test:browser`, `test:exits`, `test:player-access` and tool-specific checks. Record the actual commands and outcomes. A page load alone does not verify a full playthrough, hardware access, speech quality or signed-in playback.

For each issue, record the build, browser, input device, app, screen, button assignments, timing, hold option, sensitivity, scan mode, parking, brake, speech settings and exact steps. Use synthetic examples and omit personal data. See [the accessibility rules](../../ACCESSIBILITY.md) and [the validation record](../../submission/VALIDATION.md).
