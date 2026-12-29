# Pulse DJ 2.1

## Windows desktop

For Windows 10 or 11 x64, download the [installer](https://github.com/burrell12/pulse-dj/releases/latest/download/PulseDJ-Setup.exe) to install for the current account, or download the [portable ZIP](https://github.com/burrell12/pulse-dj/releases/latest/download/PulseDJ-Windows.zip) and extract it. The installer creates Desktop and Start menu shortcuts; for the ZIP build run PulseDJ.exe and keep the app folder and all DLLs beside it. The app runs its bundled mixer in Microsoft Edge WebView2. No server or Node installation is needed to play. Requirements include .NET Framework 4.8 and the [Microsoft WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download). Pulse DJ can open the Microsoft download page if the runtime is absent.

The Windows builds are unsigned. Both use the same Windows profile under `%LOCALAPPDATA%\PulseDJ\Profile` and serve packaged files under a fixed local origin. Local import and playback work offline. SoundCloud needs internet and remains a separate player. Close Pulse DJ before updates. Windows uninstall keeps the library in the profile. Keep your original audio files backed up. The Windows, Android and browser libraries are independent.

| Shortcut | Action |
| --- | --- |
| Shift + I | Import local audio |
| Shift + Space | Play or pause the current track |
| Shift + M | Mix now |
| Shift + A or B | Toggle the corresponding deck in Pro DJ |

To rebuild from Windows, use PowerShell, .NET Framework 4.8 and NSIS 3. The script downloads and verifies the pinned Microsoft WebView2 SDK from NuGet. The bundled dist directory is ready for packaging. After any web source changes run the Node commands in the local setup section first.

    .\windows\build.ps1

A custom NSIS location can be supplied with `-MakeNSIS`. Outputs are out/PulseDJ-Setup.exe and out/PulseDJ-Windows.zip. The release executables were cross-compiled using Roslyn and Microsoft .NET Framework 4.8 reference assemblies. Verify installation, keyboard shortcuts, drag-and-drop, offline restart, fullscreen and audio device switching on a Windows machine before live use.

## Transitions

Choose a style first, then select a transition in Mix settings or next to Auto-Mix in Pro DJ. Your choice and bar length are saved on this device and shared across both views. Pending transitions can be changed until the effect starts. Track lengths and late triggers can shorten the available time.

| Timing at a steady 4/4 tempo | Effects |
| --- | --- |
| Up to 4, 8 or 16 bars | Smooth, EQ blend, Bass swap, Filter sweep, Echo out, Reverb out |
| One bar | Drop, Beat chop, Loop roll |
| One beat | Vinyl brake, Backspin |
| Beat boundary with a 16 ms fade | Hard cut |

Loop roll repeats one beat as halves, quarters and eighths. It and both turntable stops leave the incoming intro intact. In Smart Mix, tempo gaps over 6.5% or unknown tempo use a short echo for beat-dependent blends. Hard cut, the solo finishes and Reverb out keep their effect with unmodified incoming tempo. Beat markers are estimates, so check the first beat on imports. All effects run on local deck audio.

## Quick start

Open Smart Mix, tap Import tracks and pick two or more audio files. The six initial test signals are calibration clicks, not songs. Pick Party, Chill, Club, Rap or R&B and tap Play. Change the play length to 25%, 50%, 75% or Full. Changing the length during an active Smart Mix jumps to the newly selected section.

- Tap the cover controls or swipe left to advance and right to go back. Mix now starts a transition on the next available beat.
- Drag an upcoming song by its handle, or open the row menu for accessible reorder and removal. Swipe a row left to remove it. Swipe right or tap headphones to hear a short preview. The preview plays through the main output and lowers the mix temporarily.
- Smart sort rebuilds the remaining list from the chosen source. A session plays once. Use the source selector to choose a crate made in Pro DJ. Set order and previews are temporary. Preferences, audio files and track analysis stay on the current device.
- Switch to Pro DJ for live controls on the same engine. Manual deck adjustments can take over from automatic mixing. SoundCloud remains a separate listening tab, with no access to the mixer or effects.

src/plan.js uses the saved peak envelope to select a strong contiguous section near a bar boundary. This estimates musical highlights and does not recognize lyrics or choruses. Queue scoring considers harmonic compatibility, tempo changes and energy. The top 100 positions are optimized. src/smart.js manages the shared interface, queue and transport. src/cover.js supplies procedural sleeves when artwork is absent.

Android 2.1 uses version code 6. The signing key is excluded. Tests include offline Web Audio renders of all twelve transitions, deck handoff, cancellation, beat math, harmonic matching and pitch lock. Native Windows and Android hardware checks remain open.

## Earlier feature notes

## Product brief

For a DJ preparing a local set on a phone, the goal is to go from a group of audio files to a beat-aligned, hands-free mix without a remote music service. The web, Windows and Android apps share one Web Audio engine with separate IndexedDB storage.

1. Import DRM-free audio using the system picker or drag files onto the page. Six calibration signals are available until the first successful import. MP3, WAV, M4A and FLAC decoding depends on the browser and codec. Keep original files backed up.
2. Select New crate, open All tracks and tap a track's ellipsis to add or remove it. The same dialog corrects BPM, the first beat in seconds, key and genre for imports. Search, sort with column headers or use Filters. On mobile, swipe along the library menu to see crates and tempo lists.
3. Load A, enable Auto-Mix and press play. Harmonic Match follows the active deck. The automatic queue uses the current filtered selection at scheduling time. Matching accepts the same key, relative major/minor or a neighboring number on the same Camelot ring, including 12 to 1. The original BPM must be within 6% of the active track. An additional 6.5% limit against the live tempo avoids excessive accumulated pitch-lock processing. Previously played tracks can repeat when choices run out.
4. Queue next overrides matching. Mix now starts at the next available beat using the queue or other deck. If no automatic candidate exists, manually queue a track. Manual mixing allows a wider ratio of 0.75 to 1.33 with Sync on. Disable incoming Sync to play at original speed. Waveform seeking, 40 ms nudges, loading and moving the crossfader take over from automation. Set the bar count before the transition starts.

## Scope and engineering limits

- Import once per file name, byte size and last-modified tuple. Store original blobs, tags, peaks and analysis. Clearing site data, browser eviction or uninstalling can remove everything. No cloud sync, streaming through local decks, export, account sharing or background audio service.
- Fixed 4/4 tempo and estimated beat phase. Long blends use up to the last 4, 8 or 16 bars before the last whole beat. Short tracks and late triggers shorten the transition. No phrase, vocal or variable-tempo analysis. Check grids and keys before a live set. Energy is an RMS estimate.
- Predecode two sources. A dedicated worker uses waveform similarity overlap-add (WSOLA) to stretch incoming PCM without resampling pitch. The audio clock schedules source starts, equal-power gains and opposing low-pass/high-pass sweeps. The UI advances the queue after the fade. Keep the app foregrounded. Large files can exhaust mobile RAM and manual sync can interrupt the deck being processed. Glitch-free playback is a design goal, not a guarantee.
- Release checks on target phones should include picker permissions, a full set, interruptions, thermal load, Bluetooth, Safari reload and listening tests with representative genres. Current verification covers synthetic DSP inputs, Chrome import and deck handoff, and Android package signature. No physical device verification.

## Schema

IndexedDB database pulse-local, version 1. All keys are out of line.

| Store | Key | Value |
| --- | --- | --- |
| tracks | JSON string of file name, size and last modified | id, title, artist, genre and Camelot key as strings, bpm as number (0 unknown), phase and duration in seconds, energy integer 1–10, peaks array of 1200 amplitudes, art as Blob or null |
| files | track id | Original File blob |
| crates | UUID | id, name and ordered ids array |

## Run locally

Use Node 22 or newer, npm and Python 3. Prebuilt assets are in dist. To rebuild and test from this folder run

    npm ci
    npm test
    npm run build
    npm start

Open http://localhost:8080 on the same computer. Serve dist over HTTPS for iPhone Safari. The static files require no API keys. Do not open index.html directly from disk.

## iPhone and PWA

Serve `dist` over HTTPS, open it in Safari on iPhone, and use Share → Add to Home Screen. The browser build registers an app cache, launches in standalone mode and supports local file import, the on-screen DJ controls and headphone-safe use. Audio access, codec support and background playback remain subject to iOS and Safari limitations.

The GitHub Pages deployment publishes the current web build at https://burrell12.github.io/pulse-dj/.

## Android build

Use Linux, JDK 17 or 21, zip, Android platform 35 and build-tools 35.0.0. Build the web assets first. Set ANDROID_HOME to the SDK folder. Create your own signing identity once and retain it securely.

    export KEYSTORE="$HOME/pulse-release.jks"
    keytool -genkeypair -alias pulse -keystore "$KEYSTORE" -keyalg RSA -keysize 3072 -validity 10000
    read -rs -p "Keystore password " STOREPASS
    export STOREPASS
    bash android/build.sh
    unset STOREPASS

Output is out/PulseDJ.apk. Minimum Android 9 with current Android System WebView. ECJ can optionally point to an Eclipse compiler JAR instead of javac. The supplied APK uses an MVP signing identity. The private key is excluded. Rebuilding with your own identity requires a new install or a different application ID.

## Modules

- src/main.js, index.html and style.css implement the responsive controller and views.
- src/library.js handles IndexedDB, tags, worker dispatch and test signals.
- src/engine.js owns deck transport, the audio graph and scheduling. src/transitions.js supplies the shared catalog, envelopes and audio automation.
- windows contains the desktop host, manifest, icon, installer and build script.
- src/dsp.js and worker.js analyze samples and stretch stereo audio.
- src/match.js ranks compatible tracks. tests/core.test.js covers matching, detection, tags and pitch.
- android contains the launcher, local asset routing, file picker, manifest, icon and build script. dist/licenses.txt lists bundled third-party notices.

## Spatial FX

Select 8D for one full-band orbit or 16D for opposing paths split at 900 Hz. These names describe binaural stereo effects. Listen with stereo headphones. Adjust controls the dry/spatial blend, 140 Hz low shelf, stereo convolution reverb and feedback echo. Beat sync locks one rotation to 1, 2, 4, 8 or 16 four-beat bars and sets echo to a dotted eighth. With sync disabled or BPM unknown, rotation takes 2–30 seconds. Off bypasses the entire effects bus. Preferences persist in localStorage under pulse-spatial-v1.

The graph in src/spatial.js processes the master after deck EQ and crossfade. src/fx-ui.js manages controls and motion scheduling. Keep the app visible for continuous position updates. The earlier Android package app.juder.pulsedj.spatial uses a separate signing identity and independent local storage. Import files again there. The hosted web app retains the original origin and database.

## SoundCloud listening

Select SoundCloud, paste a public track or playlist share URL and press Load. Press play inside the official player. Save stores a bookmark on this device. Open in SoundCloud uses the original link and the SoundCloud account available on that device. Switching back to DJ decks unloads the player. Switching to SoundCloud stops both local sources and disables Auto-Mix.

The optional player uses the SoundCloud oEmbed endpoint and an isolated iframe. It sends the link to SoundCloud on demand and stores the link, title and resource identifier in localStorage. It never downloads audio to the library. Embedding, regional access, previews and availability are controlled by SoundCloud. Go-only tracks offer 30-second previews in embeds. There is no SoundCloud login, synced Likes, mixing, analysis or Spatial FX for streams.

The Android package app.juder.pulsedj.stream needs internet for the player and installs independently of earlier releases. Local libraries stay in the earlier installations. The private web app retains its existing origin.

## Pro 1.3

Use the ? button for the in-app control guide. This version retains the app.juder.pulsedj.stream package, version code 4, and signing identity of the supplied Stream APK. Install over version 1.2. The older Spatial and MVP builds are independent apps.

src/console.js implements the decks, scrolling waveform, platter, cues, mixer, video and layout controls. src/channel.js contains the signal chain and transport helpers. src/sampler.js generates short synthetic effects and accepts replacement clips. src/pro.css adapts the console for narrow screens. Hot cues and ratings persist locally. Sampler replacements, stem layers, videos and mixer settings are session-only.

The EQ pads apply cuts centered on specific frequencies. To control actual stems, use Stems and import separate aligned files at the original tempo. There is no automatic source separation. Reset stems before using Auto-Mix. Key shifts and master tempo adjustments reprocess a full track on release and can pause playback. Jog scratching triggers short audio grains. Video is a muted looping preview with crossfade. Split cue uses two mono channels on a stereo splitter. Use wired audio for the lowest monitoring delay. Other music providers and desktop device trees in the reference are not connected. This release has automated tests and offline signal checks, with physical-device and visual QA still pending.
