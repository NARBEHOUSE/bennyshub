# Benny's Hub

> **Notice:** NARBE House, NARBE Foundation, SwitchedGames, and Benny's Hub are not affiliated with any cryptocurrency or crypto token. We accept donations only through official campaigns listed on our official websites.

Benny's Hub is a free collection of accessible games and everyday tools, most of it open source, built for Ben and families like ours. It is built for one- and two-switch access first, with touch and mouse or pointer clicks to play the games and use the tools. Other access methods that work like a mouse, such as head pointers or eye gaze, should work in theory, but we haven't tested them extensively.

**[Open Benny's Hub at bennyshub.com](https://bennyshub.com)**

Use the Hub online in your browser and choose a game or tool to get started.

## Install & play offline

On your phone or computer, open **Install, offline, Companion & data** while connected. Choose **Install Benny’s Hub** if offered, or use the browser’s install or home screen option. Open the installed app to let the games download. You can also choose **Download for offline play** in your browser without installing.

Keep the Hub open until you see **Ready offline**. If interrupted, reconnect and choose **Resume download**. Use **Check for updates** while online. Open the Hub on the same device and in the same browser profile to play offline. Clearing site data can remove the download.

Games work without Companion. Streaming, YouTube, live feeds and online AI need internet. Optional voices and AI models have separate downloads.

On the Games and Tools pages, **Sort** cycles through **A–Z**, **Recently used**, and **Most played / Most used**. The Hub saves each list's choice and ranks the full list before dividing it into pages. Counts are based on openings through the Hub on this device and begin with this feature; they are independent of analytics.

## Games and tools

- Play accessible arcade, sports, puzzle, and board games.
- Communicate with the predictive keyboard and customizable phrase and media boards.
- Use Companion-enabled tools for streaming, journaling, and Day Hub.
- Adjust switch scanning, input sensitivity, and voice settings to suit the person using the Hub.

## Switch access

On a first visit choose **1 switch**, **2 switches** or **Enter a settings code**. Wait for the highlight to move or press Space to move it. Enter chooses. Returning players keep their saved controls.

- **Settings → Switch buttons** changes Scan and Select, activation timing, sensitivity and hold behavior. The default is Space to scan and Enter to select when released. When you press down acts immediately. Holding still counts once unless you enable Hold for shortcuts in Switch buttons. This enables backward menu scanning, jumping to Keyboard suggestions and pausing while aiming in supported games. Keyboard-emulating switches work when the browser receives a supported key. Ordinary pointer and touch controls stay available.
- **Settings → Scanning** controls Auto Scan, speed, parking, braking and speech wait. Select Auto Scan again to confirm turning it off. Changing the highlight cancels. Cell scanning is the default. Optional row scanning applies to Games and Tools menus only. Next page loops to page one.
- **Settings → Settings code** reads your current code aloud. The code works offline on a compatible Hub. Existing codes use 2–8 letters or digits. With Hold for shortcuts on, AH comes before the code, adding two letters. Enter it with the scanning keyboard, type it or paste it. Review first. Cancel keeps the current settings. Apply may ask you to try the new buttons.
- A code restores Switch buttons, Scanning and Display, including the Hub graphics choice. It leaves speech, voice files, saved games, personal data and individual game graphics overrides alone. Write down a new code when you change these preferences. There is no account or stored code list.

When a choice in the scan takes you outside switch control, the Hub shows and reads a warning. Choose **Cancel** to go back. Ordinary footer links and the installation and data panel are outside the scan and open directly.

See [the switch-access guide](ACCESSIBILITY.md) for gameplay and developer requirements.

## Optional browser Companion

For the Companion-enabled tools, install [Benny's Hub Companion from the Chrome Web Store](https://chromewebstore.google.com/detail/bennys-hub-companion/mgebpldbnicoldgheklaaocloplgmmkc), then return to the Hub in the same browser profile and refresh. Other games and tools can be used without the Companion.

The Hub's **Install, offline, Companion & data** area includes Companion setup, connection checks, and data controls. Your streaming library and journal start empty so you can add your own content.

The current version is **Companion 1.2.1**. [Companion setup](https://narbehouse.github.io/bennyshub/extension-setup.html) explains store installation and the separate ZIP for manual testing. Check the installed version before streaming. Version 1.2.0 introduced remapped playback buttons and press or release timing. Version 1.2.1 adds backward scanning when you hold Scan for three seconds with press timing and **Hold for shortcuts** enabled. Earlier than 1.2.0, use Space and Enter on release.

## Where things live

- **This repo** is the Hub itself (menus, settings, tools, and the shared scanning, speech and graphics code in `shared/`), published at https://narbehouse.github.io/bennyshub/. It also holds the Companion browser extension (`extension/`), its store submission records (`submission/`) and the Cloudflare workers (`workers/`); none of those are published to the site.
- **Each game is its own repo**, published at https://narbehouse.github.io/<repo>/ and listed in `apps/games/games.json`. Games load the Hub's shared files by root path (`/bennyshub/shared/...`), and the Hub's offline download saves each game's files from its `offline.json`.
- **The NARBE House website** is https://github.com/NARBEHOUSE/Narbehouse.github.io.

## Developing

Keep the game repos you work on in a `GAMES` folder beside this one, each in a folder named like its repo, then:

```text
npm ci
npm start      # http://127.0.0.1:4173/bennyshub/, with every ../GAMES/<repo> at /<repo>/ like the live site
npm test
npm run build  # dist/: exactly what GitHub Pages publishes
```

[ACCESSIBILITY.md](ACCESSIBILITY.md) is the switch-access contract every game and tool follows; [docs/](docs/README.md) and [scripts/README.md](scripts/README.md) cover development, testing and releases.

## Open source

NARBE-authored source code is available under the MIT License for anyone who wants to contribute or adapt the tools. A few games have their own licenses: Benny's Bowling (GPLv3), Chasing Rainbows (its card art and rules belong to Inclusive Imagination), and Ben's Food Court and NARBE A Maze In Stories, which are free to play and source-available (their code may be used in free projects, their characters and stories belong to NARBE, and nobody may charge for them). Holiday Lights Tour is free to play and its source is open to read, but copying, changing or publishing it needs NARBE's written permission. Check the license in each game's repository. Third-party game content, artwork, fonts and branding can have separate terms; review each game’s LICENSE and NOTICE before hosting or distributing a complete copy.

---

## License

© 2026 NARBE LLC

The NARBE-authored software is licensed under the **MIT License**, subject to separately identified third-party content and licenses.

You are free to use, modify, distribute, and use this software commercially, provided that the original copyright notice and license are included in all copies or substantial portions of the Software.

A few games have their own licenses: Benny's Bowling (GPLv3), Chasing Rainbows (its card art and rules belong to Inclusive Imagination), and Ben's Food Court and NARBE A Maze In Stories, which are free to play and source-available (their code may be used in free projects, their characters and stories belong to NARBE, and nobody may charge for them). Holiday Lights Tour is free to play and its source is open to read, but copying, changing or publishing it needs NARBE's written permission. Check the license in each game's repository.

See the [LICENSE](./LICENSE) file for the software terms. **Chasing Rainbows has open-source implementation code and separately protected game content and artwork**; its [game LICENSE](https://github.com/NARBEHOUSE/chasing-rainbows/blob/main/LICENSE) and [ownership notice](https://github.com/NARBEHOUSE/chasing-rainbows/blob/main/NOTICE.md) identify the exclusions, credits and separate font license.

Companion packaging uses the byte-preserved `extension/LICENSE` snapshot so website branding updates do not rewrite released archives. Packaging requires every part except the separate branding paragraph to match the root license. Changes to software license terms require review of the snapshot and a new immutable release candidate.

---

## Trademark & Attribution

"Benny’s Accessibility Hub," "NARBE," "NARBE Foundation," and related names, logos, and branding are identifiers associated with the original project.

The MIT License applies to the source code only.

Use of the project name, logo, or branding does **not** grant trademark rights. This includes SwitchedGames (also presented as Switched Games and SwitchedGames.org), a product of NARBE LLC.

Forks and derivative works must not imply endorsement, sponsorship, or official affiliation with NARBE LLC or the NARBE Foundation without written permission.

If you redistribute modified versions of this software, you must clearly indicate that your version is a derivative work and not the original project.

For partnership or branding inquiries, please visit:
[https://narbehouse.com](https://narbehouse.com)

---

## Disclaimer

This accessibility software is not medical software and is provided “AS IS,” without warranty of any kind, express or implied.

The keyboard, phrase board, and other communication features are supplemental tools and are not a replacement for a prescribed augmentative and alternative communication (AAC) device.

---

<details>
<summary>For developers and maintainers</summary>

Local development and release preparation are optional workflows for people changing or publishing the project. Start with the [documentation index](docs/README.md).

| Folder | Contents |
| --- | --- |
| `bennyshub/` | Hub, games, tools and shared runtime assets |
| `extension/` | Optional browser Companion source |
| `workers/` | Optional backend services |
| `docs/` | Development guides and test checklists |
| `scripts/` and `tests/` | Build, release and automated checks |
| `submission/` | Companion publishing instructions and checksums |

For a local preview, run `npm install`, then `npm start`, and open http://127.0.0.1:4173/bennyshub/index.html. To test Companion features locally, load the `extension/` folder as an unpacked extension in desktop Chrome or Edge and refresh the Hub.

- [Switch-access testing guide](docs/testing/SWITCH-ACCESS-TESTING.md)
- [Development setup, validation, and limitations](docs/development/WEB-COMPANION.md)
- [Website publishing and Companion release preparation](submission/START-HERE.md)
- [Streaming collection maintenance](submission/STARTER-COLLECTIONS.md)
- [Optional TMDB metadata Worker](workers/tmdb/README.md)

</details>
