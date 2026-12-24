# CueScope desktop guide

CueScope combines a native Go launcher, a small local HTTP service, and the analysis engine embedded in the executable. The interface runs in its own application window using an installed Chrome, Edge, Chromium or Brave browser. If no supported executable is found in a standard location, the launcher asks your default browser to open the dashboard. Screen selection and video codecs depend on that browser. The full numerical replay works offline.

## Start the app

| Platform | Package | Start |
| --- | --- | --- |
| macOS 13 or later on Apple silicon or Intel | `CueScope-Mac.zip` | Extract the ZIP, move **CueScope.app** to Applications and open it. |
| Windows x64 | `CueScope-Windows.zip` | Extract and open **CueScope-Windows-x64.exe**. Edge is tried first. |
| Linux x86-64 desktop | `CueScope-Linux.zip` | Extract the archive. Give the binary execute permission if needed and run it from a terminal. |

These builds do not carry a verified publisher signature or Apple notarization. If your system blocks opening the application, use the source build below after reviewing the code. A local build on macOS uses the system's ad hoc signature. Managed devices can require administrator approval.

```sh
chmod +x CueScope-linux-amd64
./CueScope-linux-amd64
```

Closing the window normally shuts down the local service after a short grace period. **Detection settings → Quit CueScope** stops it directly. The service also expires after ten minutes without a browser heartbeat if a window crashes. A suspended browser may need a fresh launch.

## Follow a match

1. **Try the replay.** Press **Replay** to start at the opening position, or step with the arrows and timeline. The left panel reconstructs a broadcast view from the observed coordinates. The right panel projects the table and draws a selected route. The 31 positions are a numerical case study. No broadcast footage is bundled.
2. **Choose your input.** Use **Import** to select a local image or a browser-compatible video. Use **Share screen** to select a match tab or window. Grant the browser screen-recording permission if prompted. Choose the match itself to avoid capturing other apps. A protected stream may appear blank.
3. **Verify the table.** Keep four cushions in view. **Align table** allows dragging the four corners. **Photo** shows the rectified input. Stop and restart capture when changing the broadcast. A camera cut can leave the previous estimate in place until the next confirmed position.
4. **Check the score and player.** The optical reader supports the development recording's red scoreboard layout. With other graphics, enter the frame score, striker and reds left under **Edit data**. Select **Ball on** for a target correction. Uncertain values may withhold a forecast.
5. **Read the estimates.** Last shot evaluates the table actually left. Simulate tests a prospective safety and, where enough information exists, compares first-shot decisions. Forecasts cover one stroke, the rest of a visit, and the frame. Odds are model estimates. A single replay cannot establish calibration.
6. **Export.** The replay timeline exports a CSV of forecasts. **Positions** exports ball coordinates in millimetres. The table download button saves a PNG. **Shot review** opens the historical replay audit and its separate CSV. Live history holds up to 16 observations in memory.

## Optional image review

Local tracking starts with automatic review disabled. The default analysis needs no account or API key. To enable external review, open **Detection settings**, enter your own key, press **Set key**, then **Enable DeepSeek**. Pressing **Set key** alone sends nothing to the provider. **Clear** disables automatic review and removes the key from the running service. You can also provide `DEEPSEEK_API_KEY` in the launcher's environment. Use `DEEPSEEK_MODEL` to select an image-capable model available to that account. The default model identifier is `deepseek-flash`, inherited from the original analysis project.

- The local service passes requests only to the specified DeepSeek HTTPS endpoint. The key is held in process memory. It is never included in the compiled resources, browser storage or exports. Do not add credentials, recordings or capture logs to Git.
- Automatic review sends cropped table, numbered ball and scoreboard images plus prior score context for new positions. A late scoreboard update can trigger another crop request. The supplied replay does not trigger automatic calls. Manual review sends one previewed crop after confirmation. Calls may incur charges and require a provider that accepts image input.
- The local server binds to a random port on 127.0.0.1. API calls require the current session token and a matching local origin. Keep the session URL private. Reopening an old address cannot launch a new session.
- Historical A/B results are stored data. Tests use mock responses. No reproducibility check requires calling an external model.

## Build from source

Go 1.23 or newer is required. The release packages here used Go 1.27.5. No npm dependencies or JavaScript bundler are needed for normal use. Start at the repository root.

```sh
go run -buildvcs=false .
```

For automation or to select a browser manually, start the service with the following command and open the complete URL printed on the first line. This mode waits for Ctrl+C.

```sh
go run -buildvcs=false . -headless
```

To produce app packages, install Python 3.10 or newer and run the build script. Choose one target or omit the argument to build all three. The command regenerates the requested files in `dist/`, replacing any older CueScope app bundle there.

```sh
python3 scripts/build.py macos
python3 scripts/build.py windows
python3 scripts/build.py linux
python3 scripts/build.py all
python3 scripts/release.py all
```

After building, the optional release script creates the downloadable ZIP files with the paper, this guide and third-party notices. The macOS archive contains a universal FAT executable with arm64 and x86_64 slices. Building on a Mac also invokes `codesign` and verifies the local ad hoc signature. A distributable publisher signature requires separate credentials. The Python build script uses standard library modules. The output includes `SHA256SUMS` for the artifacts built by the most recent command.

## Verify

Go tests cover session validation, local resource routing, API payloads, response validation, and a mocked provider fallback. Node.js 24 runs the optical tracking and numerical regression suite.

```sh
go test -buildvcs=false ./...
npm test
node scripts/reproduce.mjs --check
node scripts/visit-check.mjs --check
```

For an optional UI smoke test, install Playwright for Python and provide a Chromium executable. This test launches a local binary, blocks external review requests, verifies the replay and compares all 31 forecast exports. Optional `--video` and `--image` arguments point to local media.

```sh
python3 -m pip install playwright
python3 scripts/test-desktop.py dist/CueScope-linux-amd64 --chromium /path/to/chromium
```

For an optical motion test, provide a 1280 × 728 RGBA rendering of the illustrated example to `node scripts/test-motion.mjs example.rgba`. A local recording can be scanned without external review using FFmpeg and `node scripts/scan.mjs input.mp4 output.jsonl 5`. The scan file contains your recording's measurements. Keep it outside version control.

The desktop workflow builds Linux and Windows packages and checks a universal Mac build on a macOS runner. Its artifacts are available after a successful workflow run. It does not publish releases.
