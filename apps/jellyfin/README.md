# ValveFin 0.4.0

Controller-first media launcher and native Jellyfin client for **Windows and Linux/SteamOS**, designed for Steam Big Picture and Game Mode. Visual language follows [ElegantFin](https://github.com/lscambo13/ElegantFin): dark slate, cinematic backdrops and highly visible white focus borders.

## Media launcher

The original-art, Google-TV-inspired home has a wordmark/clock/settings top bar, crossfading featured hero and smooth-scrolling **Recently watched**, **Your apps** and **Continue in Jellyfin** rows. Focus or hover previews the title and platform; A opens/resumes, and Y on a recent item removes it locally. Saved-session Jellyfin resume/next-up loads after first paint and stays hidden if the server is unavailable. Jellyfin recent cards open the native Detail screen. Existing theme tokens, tile visibility/order and custom services are retained.

**Remember what I watch in services** defaults on. A visible video playing for about 20 seconds records a cleaned title, deep link, timestamp and readable progress; same-origin iframe videos are supported. History is deduplicated per service/URL/title and pruned to 30. Login/private/sensitive URLs are rejected. Metadata stays in `<userData>/watch-history.json`, with bounded raster artwork cached in `<userData>/watch-artwork` for offline display. Disabling recording preserves old entries; **Clear watch history** removes local service history/artwork, not Jellyfin server state. This is best-effort page metadata, not access to providers' account histories; inaccessible cross-origin players cannot be observed.

Home/detail rails and virtualized library grids use larger cover-filled artwork and viewport/clamped sizing for 720p, 1080p and 4K, targeting about 5–6 landscape cards or 7–8 posters at 1080p.

**Settings → About → Playback capabilities** checks the Widevine CDM version, `SW_SECURE_CRYPTO`, `SW_SECURE_DECODE`, `HW_SECURE_ALL`, HDCP 2.2 policy when supported, GPU video-decode feature status, OS/device scale, service zoom and the build's VMP signing record. Acceptance is not a provider resolution guarantee: CDM/platform security, provider license policy, VMP requirements, subscription, codecs and the complete HDCP output chain determine Prime/Netflix quality. GPU feature status is not proof that an individual stream uses hardware decoding. Linux VA-API flags are process-wide, including service views; service zoom starts at 1× and cannot be reduced below it in ValveFin's controls. No platform spoofing or DRM bypass is added. Gamescope's actual output scale and hardware decode still require testing on the target GPU/display.

After building, `node scripts/check-watch-history.mjs` checks persistence/filtering/deduplication and `node scripts/check-launcher-gtv.mjs` plays a local MP4 in the real service view, checks the 20-second threshold/opt-out/deep links, uses simulated controller Y, probes capabilities/`chrome://gpu` and captures 1920×1080 screenshots in `~/shots/0.4.0/`. It requires ffmpeg, a display and the dedicated local Jellyfin fixture. `--visual-only` reuses its saved history profile for layout checks. With Vite on port 5173 and Chrome CDP on 29229, `node scripts/check-launcher-history-browser.mjs` checks blocked/offline/no-session resume requests, merged recents, native Jellyfin details, history controls and capability errors/retry using a fixture bridge.

ValveFin starts with Jellyfin, Netflix, Prime Video, Disney+, Hulu, Max, YouTube (`youtube.com/tv`) and Add custom service. Brand wordmarks are local text, not downloaded logos. Jellyfin opens the existing native client; its Launcher button returns here, including from login. Launcher settings show/hide/reorder tiles, edit/remove custom services, and choose **Start in: Launcher** (default) or **Jellyfin directly**. Custom services require a name and an HTTP(S) URL; embedded credentials and non-web URLs are rejected.

Web services run in sandboxed, isolated `WebContentsView`s using desktop Chrome user agents, with one persistent login partition per service (`persist:svc-<id>`). Logins survive closing a service and restarting ValveFin. Camera, microphone, geolocation and device access are denied. Web popups navigate the same service view; non-HTTP(S) navigation is blocked. HTML fullscreen stays inside the ValveFin window. Sign out / clear service data clears only the selected service, not Jellyfin or other services.

| Service controls | Action |
| --- | --- |
| A | Click virtual cursor; otherwise Enter on the focused element / click at the mouse position |
| B | Escape HTML fullscreen, otherwise history Back; at the start page return to Launcher |
| D-pad | Arrow keys |
| Left stick | Accelerating virtual cursor |
| Right stick / LT / RT | Scroll |
| X | Space (play/pause on compatible players) |
| Y | ValveFin on-screen keyboard; Done inserts text into the service's focused field |
| Start / hold B for ~1 second | ValveFin overlay menu |
| F10 / hold Escape ~1 second | Overlay menu; holding the opening key/button does not immediately close it |
| BrowserBack / Alt+Left | History Back, or Launcher at the service start page |
| BrowserHome | Return directly to Launcher |
| Trackpad / mouse | Click the small ValveFin Home pill: shown briefly on open or near the top edge; auto-hides |

The controller-navigable overlay is a separate trusted view above the website: Continue, Home/Launcher, Back, Forward, Reload, Zoom ±, Toggle cursor, OSK, confirmed Sign out/clear data and Exit ValveFin. Service sites still control their own navigation and player shortcuts; account, region and subscription requirements apply. **Netflix on Linux is typically limited to approximately 720p**; do not expect Windows-level resolutions or universal service support. Widevine availability does not override service policies.

Steam Input can keep the trackpads mapped as a mouse. A Gamepad template is recommended for the full controller map; keyboard/mouse mappings can use the fallback keys or the clickable Home pill. The pill occupies only a 140×42 region at the top center while visible, never takes focus merely by appearing, and hides on HTML fullscreen entry until mouse movement reveals it. It is a trusted ValveFin view, not injected into the website. Short Escape remains available to the site, including exiting its fullscreen.

Overlapping physical/virtual gamepad presses are combined in native Jellyfin and launcher keyboards as well as service overlays, so mirrored A presses type only once. Prime Video uses `https://www.primevideo.com/` and a desktop Chrome UA; Amazon sign-in HTTP(S) links/popups stay in the service partition, preserving popup POST data and referrers.

After building, `node scripts/check-keyboard-prime.mjs` requires native X input (`xdotool`), ImageMagick `import`, a display and the local Jellyfin fixture on port 8096 (`devin` test account). It tests every text-entry surface with native key events, separately simulates staggered mirrored controllers, and checks a local POST login popup. Set `KEYBOARD_APPIMAGE` to test a package instead of built Electron. Add `--prime-live` for the real Prime home → Amazon Sign-In probe; it never submits credentials. Screenshots are saved in `~/shots/0.3.3/`. A physical SteamOS/Steam Input keyboard configuration is not reproduced by X input alone.

Service text uses Chromium's native input path, never key/text forwarding from the launcher or Home pill. While a service is active, root/pill focus and native window reactivation restore the service; an open menu/keyboard owns focus until dismissed. This does not activate ValveFin over another application. ValveFin's OSK commits once per open keyboard and ignores stale submissions after closing.

Launcher settings and Jellyfin Settings include **Fix doubled typing in services** (on by default). The service-only capture guard suppresses trusted duplicate non-repeat keydown and matching keypress/text-input events within 30 ms without a key release. The keydown window also expires when a shortcut consumes keyup, so separate Escape/F10/Alt+Left/BrowserBack/Home taps cannot remain stuck. It also suppresses a composition commit followed by the same keypress. Key release/repress and held-key repeat remain supported. Turn it off if it interferes with a site's editor; Chromium's non-cancelable composition updates cannot be canceled by a preload.

**Log keyboard input (diagnostics)** is off by default. When enabled, root/service views append compact JSONL to `<userData>/logs/keyboard.log`, including event metadata, epoch-millisecond timestamps, native focus owner and one startup environment/flags record per process. Password key/code/data are masked; unknown/retargeted fields (including closed-shadow fields) are conservatively masked too. URLs and page contents are not collected. Other typed text is sensitive: turn logging off after reproducing, review before sharing, and delete the file when finished. **Open log folder** opens the directory shown beside the controls. Preferences persist across restart and apply to already-open services.

`node scripts/check-service-keyboard.mjs` checks native X typing with service/root/Home focus, overlay close and window blur/refocus, records trusted input events and instruments injected input. It also checks composition through CDP (not a native XIM engine). Set `SERVICE_KEYBOARD_APPIMAGE` for a packaged check; `--diagnose` logs focus/input without asserting the focus-recovery expectations. These checks reproduce lost keyboard routing on 0.3.2, not the reported gamescope-specific doubled input; actual gamescope/Steam IME behavior remains hardware-unverified.

Service overlays/Home views are excluded from the log so ValveFin's service OSK cannot expose a password through its plain-text editing field. The resulting service password-field input is masked as usual. `node scripts/check-keyboard-guard.mjs` covers the guard state machine and logger permissions/settings; `check-service-keyboard.mjs` also exercises trusted Chromium duplicate events and native diagnostic/password checks.

`node scripts/check-service-input.mjs` checks mirrored/staggered controller deduplication and unavailable Gamepad API handling. After building, `node scripts/check-service-return.mjs` is a Linux native-focus regression: it uses `/dev/uinput` and passwordless `sudo -n` to create temporary kernel gamepads, clicks the service view, operates the real Gamepad API and menu, and checks keyboard/mouse fallbacks. Only its temporary virtual input devices are made readable and they are destroyed on exit. Native Windows/physical Steam Controller behavior still requires hardware verification.

The Castlabs ECS runtime prepares Widevine before loading services, with a Preparing DRM state and retryable errors. First-time Linux CDM installation can need a restart. See [ECS runtime / EVS signing](ECS.md) for the real EME/demo probe and CI secrets **`EVS_ACCOUNT_NAME` / `EVS_PASSWORD`**. Missing secrets warn and skip Windows VMP signing; services can reject unsigned builds. The afterPack preflight pairs with afterSign VMP finalization so subsequent executable editing / Authenticode signing cannot invalidate VMP.

Launcher/unit checks: `node scripts/check-launcher.mjs`, `node scripts/check-services-unit.mjs`. `node scripts/check-launcher-browser.mjs` uses a Vite server on port 5173 and a disposable browser debug page on port 29229 for settings, custom services and DRM error/retry UI. After `npm run build`, `node scripts/check-services.mjs` launches an isolated Linux desktop profile, local HTTP fixture and real service views, exercising controller input through isolated-preload gamepad simulation. It requires a display, `dbus-run-session` and ImageMagick `import`; screenshots go to `~/shots/0.3.0/`. No commercial login is required. Remove only deletes a custom tile; sign out / clear its service data first if you also want its saved login removed.

## Features

- Featured carousel; Continue Watching, Next Up, per-library Latest and Favorites. Toggle/reorder home rows.
- Paginated, virtualized libraries and collections with saved sorts/filters and A–Z navigation.
- Controller keyboard, grouped search, recent searches, favorites and watched-state controls.
- Details, seasons, people/filmography, similar titles, chapters, versions, media info, trailers and special features when supplied by the server. Remote trailers open in your browser.
- Capability-aware DirectPlay/remux/transcode, audio/subtitle selection, external text subtitles and bitmap burn-in. Windows HEVC support is probed at runtime and depends on OS/drivers.
- Resume/start over, skip segments, next-episode countdown, trickplay, speed/quality, subtitle styling/delay and playback information. Segments/trickplay require server-generated data.
- Music albums/artists/songs, background playback and queue.
- Dedicated Live TV: Programs, virtualized Guide, Channels, Recordings, Schedule and Series; recording/series timers, live channel switching and an optional Home On Now row.
- Manual login, LAN discovery, Quick Connect, multiple saved servers/users and avatars.
- Persistent settings, idle backdrop slideshow, fullscreen/window state and playback sleep inhibition.

## Live TV

Open your Live TV library. LB/RB switch tabs; in the Guide, D-pad/stick moves across programs/channels and scrolls the time axis. Up from the first channel reaches the day picker. A plays an airing program/channel or opens future-program recording controls. B closes details before leaving Live TV. Schedule and Series let you cancel recordings.

During live playback, LB/RB change channels; D-pad Up/Down also changes channels when the OSD is hidden. Hidden A/Enter immediately toggles play/pause and reveals controls; visible A/Enter activates the focused control. Other input reveals the OSD first; Start toggles pause, B reveals/exits and Y toggles fullscreen. The OSD shows current/next programs and broadcast progress, not an unsupported VOD seek range. Home On Now can be disabled in Settings.

The local development fixture requires Docker Jellyfin at `127.0.0.1:8096`, the existing `devin` test account, ffmpeg and Docker bridge networking. Run `node --experimental-strip-types scripts/setup-livetv.mjs` and leave it running. It serves four looping HLS channels, logos, an M3U and XMLTV with series/movie/sports/kids/news and NEW flags for at least the next two days, on the private Docker bridge only. Ctrl+C stops the fixture processes. Files stay in `/home/ubuntu/jellyfin-test/livetv`.

With the fixture running, use `node --experimental-strip-types scripts/check-livetv.mjs` for real API/DVR/HLS checks. The browser check, `node --experimental-strip-types scripts/check-livetv-browser.mjs`, expects Vite on 5173 and the existing Chrome CDP on 29229; it exercises virtual-pad navigation, real streaming/DVR and bounded/empty/error states, and writes screenshots to `/home/ubuntu/shots/livetv/`. DVR checks remove timers they create. Recordings are empty unless you have actually recorded content; no recordings are fabricated.

## Windows install

For Steam Big Picture, add the **installed NSIS app executable** to Steam. Windows fullscreen uses a borderless normal-z-order window, not Electron's native fullscreen; other windows can appear above it. Returning from playback only restores renderer focus if ValveFin is already the foreground window. A second launch does not raise an existing background window (select it in Steam or the taskbar instead). No focus-on-blur or always-on-top policy is used.

The portable `ValveFin.exe` is an NSIS launcher: it extracts the app into a temporary directory and waits for a child executable. Steam can attach to the launcher rather than the running app, so prefer the installed version for overlay compatibility. This is a separate caveat, **not an explanation for the reported installed-build overlay issue**. Native Windows/Steam overlay behavior still needs verification on the target machine.

Download from [Releases](https://github.com/ActOfRod/AppDev/releases) when available:

- **ValveFin.exe**: portable; keep it in a permanent, writable folder and run it.
- **ValveFin-Setup-0.4.0.exe**: optional NSIS installer.

Unsigned builds can trigger SmartScreen. Verify the source/download before choosing **More info → Run anyway**. Add the portable or installed executable with **Steam → Games → Add a Non-Steam Game**, then launch from Big Picture. Preferences live in your user profile, not beside the executable.

## SteamOS / Steam Deck install

1. Switch to **Desktop Mode** and download **ValveFin-0.4.0-x86_64.AppImage** to a permanent folder, e.g. `~/Applications/`.
2. Dolphin → Properties → Permissions → **Is executable**, or run:
   ```bash
   chmod +x ~/Applications/ValveFin-0.4.0-x86_64.AppImage
   ```
3. Run it once; sign in using the controller keyboard, a physical keyboard or Quick Connect.
4. Steam → **Add a Non-Steam Game → Browse**, select the AppImage (show all files), and name it ValveFin. **Do not force Proton**: this is a native Linux app.
5. Return to **Game Mode** and launch. Game Mode/gamescope forces fullscreen; desktop launches default to fullscreen but respect Settings → Launch fullscreen.

Use Steam Input's **Gamepad** / **Gamepad with Joystick Trackpad** template, not a desktop keyboard/mouse layout. Keep ABXY, D-pad, left stick, bumpers, Start and Select mapped to standard gamepad controls. Press A once after launch if the browser has not exposed the controller yet. If you get double inputs, remove custom keyboard bindings or duplicate remappers. No special Chromium Gamepad API flags are required.

The AppImage stores data under your home directory (`~/.config/valvefin` by default) and needs neither root access nor a writable system partition. A Linux launcher passes the sandbox flag before Chromium starts **only for AppImage launches** to avoid SteamOS setuid/user-namespace restrictions; context isolation and disabled renderer Node integration remain enabled. Normal tar.gz launches keep Chromium's sandbox. Install only trusted builds and connect only to trusted servers.

Without FUSE, set the Steam shortcut's launch options to:

```text
--appimage-extract-and-run
```

Or run `./ValveFin-0.4.0-x86_64.AppImage --appimage-extract-and-run` in Desktop Mode. No `sudo`, chrome-sandbox permission changes or read-only-root changes are needed.

The alternative **ValveFin-0.4.0-x64.tar.gz** contains an unpacked native app. Extract into a writable folder and run `ValveFin`. It uses Chromium's normal Linux sandbox; prefer the AppImage on SteamOS rather than modifying sandbox permissions.

Linux VA-API decode is enabled where Electron/Mesa/drivers support it; unsupported codecs fall back to software decoding or Jellyfin transcoding. Hardware decode and physical-controller behavior should be checked on the target device.

## Controller map

| Input | Browsing / login | Player |
|---|---|---|
| D-pad / left stick | Move focus, navigate keyboard | Move OSD/menu focus; left/right adjust focused sliders; seek ±10s with controls hidden |
| A / South | Select, activate key/action | Activate focused control/prompt; otherwise play/pause |
| B / East | Back, dismiss keyboard/context menu | Cancel Up Next; close menu; hide controls; then leave player |
| X / West | Card context menu | Subtitle menu |
| Y / North | Toggle fullscreen | Toggle fullscreen |
| LB / RB | — | Seek −/+30s |
| Start / Menu | Focus navigation (dismiss modal/screensaver first) | Play/pause |
| Select / View | — | Playback information |

Audio tracks, quality, speed and subtitle settings are reachable through focused OSD buttons. Keyboard arrows/Enter navigate; Escape/Backspace go back; F11 toggles fullscreen. Player shortcuts: Space/K play/pause, A audio, C subtitles, `[`/`]` seek −/+30s. Physical typing works in search and controller-keyboard dialogs.

## Develop and build

Use **Node.js 22+** and npm. From the repository root:

```bash
cd apps/jellyfin
npm ci
npm run dev
npm run build
npm run pack:linux   # Linux x64: AppImage + tar.gz
npm run pack:win     # Windows x64: portable + NSIS
```

Build on the matching OS where possible. Windows cross-builds on Linux need Wine; electron-builder downloads packaging tools. Outputs are in `apps/jellyfin/release/`. `public/icon.png` (512×512) and `public/icon.ico` are the packaged/window icons; regenerate with `python scripts/generate-icons.py` (requires Pillow). Linux packages include a generated `.desktop` entry.

The [Build ValveFin workflow](../../.github/workflows/build-jellyfin-windows.yml) builds on `windows-latest` and `ubuntu-latest` for relevant PRs, main pushes and manual dispatch. Download `valvefin-windows` / `valvefin-linux` workflow artifacts for untagged builds.

Maintainers can publish all four packages by pushing **`valvefin-v0.4.0`** after checking the matching package version. Tag builds validate the version and publish packages plus `SHA256SUMS.txt` only after both platforms succeed. Builds are unsigned unless optional signing credentials are configured. SHA-256 checksums detect corrupt downloads; they are not code signatures.

## Client updates

Settings → Updates checks stable `valvefin-v*` releases from ActOfRod/AppDev. Startup checks default to On and announce available updates without moving focus; they never download or install automatically. Release notes are paged for gamepad use. Downloads show progress and can be cancelled before installation. Offline and GitHub rate-limit errors are shown in Settings.

Installed Windows NSIS builds download the matching Setup executable, verify SHA-256, then start the silent installer and quit. The installer restarts ValveFin. Linux AppImages download beside the current file, verify SHA-256, mark it executable and atomically replace the same path before relaunch, preserving the Steam shortcut. The AppImage and its containing directory must be writable; symlink targets are refused. Portable Windows, Linux tar/unpacked and development builds only open the release page. Releases without a matching checksums asset cannot be installed in-app. Network, filesystem and installer actions run only in the main process through validated IPC.

## 0.4.0

- Cinematic original-art launcher, platform-badged recent history, asynchronous Jellyfin continuation and larger responsive artwork.
- Local-only 20-second playback recording with offline artwork, opt-out/clear/remove controls and native Jellyfin detail links.
- Playback capability diagnostics, service zoom floor and unthrottled renderers; existing Steam overlay flags/repaint, updater and AppImage handling are retained.

## 0.3.3

- Service native-focus ownership and one-shot ValveFin OSK commits; no ordinary key forwarding. Optional default-on duplicate-text protection and opt-in masked keyboard diagnostics help investigate SteamOS input routing. See the service keyboard regression above for reproduction limits.

## 0.3.2

- Combine mirrored controller input in all ValveFin on-screen keyboards, including staggered overlapping presses.
- Preserve POST payloads, content types and referrers when service login popups navigate the current view.
- Add native keyboard coverage across launcher, Jellyfin and service text entry, plus an optional live Prime sign-in probe.

## 0.3.1

- Fixed service menus immediately dismissing when the Start/B press that opened them followed focus into the overlay. Service input stays in the service preload; the newly focused overlay waits for release before accepting gamepad actions.
- Coalesced mirrored gamepads and added keyboard/browser-key fallbacks plus a small auto-hiding, mouse-clickable ValveFin Home pill.
- Preserved Windows Steam overlay flags, repaint behavior and AppImage sandbox launch behavior.

## 0.3.0

- Added the controller-first launcher, configurable/custom service tiles and a native Jellyfin return path.
- Switched to matching Castlabs Electron 37.10.3+wvcus, verified Widevine and added optional Windows EVS VMP signing.
- Added isolated persistent service views, virtual cursor, scrolling, keyboard and in-window overlay/fullscreen controls. Existing Windows Steam overlay mitigations and AppImage launch behavior are retained.

## 0.2.3

- Hidden player OSD: gamepad A or Enter immediately toggles play/pause and reveals controls, for both VOD and Live TV. Visible A/Enter still activates the focused control.
- Added verified, cancellable desktop updates and optional startup checks. Windows Steam overlay compatibility from 0.2.2 is retained.

Integration scripts in `scripts/check-phase*.mjs` expect the local test Jellyfin at port 8096 and, for browser/Electron checks, the debugging endpoints specified in each script. Run API checks with `node --experimental-strip-types scripts/check-phase3.mjs`. They mutate/restore test-user state; do not point them at production.

With the local `devin` test account and a desktop display running, `node scripts/check-phase4-appimage.mjs` launches the packaged AppImage twice using extraction mode, tests UI login and simulated controller navigation, and checks Game Mode fullscreen. It uses a separate profile/log directory at `~/.local/share/valvefin-phase4-smoke` and saves `~/shots/phase4/appimage.png`. It does not prove physical Steam Input or hardware decode support.

Session tokens (not passwords) are stored in your local user profile. Forget saved profiles from the account picker on shared machines. LAN discovery requires UDP 7359; manual URL entry works across subnets or when broadcast is blocked.

## 0.2.2

- Home episode cards use show artwork and show name, with season/episode and title underneath.
- Continue Watching opens full cinematic details rather than a standalone resume prompt. Details include media selectors carried into playback, cast, credits and external links.
- Caption, audio and fullscreen controls use clear inline SVG artwork without icon-font dependencies.
- Windows uses borderless display bounds rather than native fullscreen. Background screen transitions, fullscreen shortcuts and second launches never reclaim focus. Installed Steam builds remain recommended; native Steam overlay verification is still required.

## 0.2.1

- Bundled ElegantFin-inspired slate gradients, glass surfaces, white controller focus borders, cards, tabs and player OSD. No remote theme stylesheet is loaded. Custom accent preferences are preserved.
- Live TV Programs always orders On Now, Shows, Movies, Sports, Kids and News; program artwork falls back through backdrop and channel images, with channel labels and logos.
- Includes dedicated Live TV browsing, guide, channel switching and DVR timer support, plus live server-subpath, keyboard activation and sleep-blocker fixes.
