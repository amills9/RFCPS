# RadioFoundry CPS

An offline CPS for radios running RadioFoundry. The look is like the stock: a tree on the
left, editable grids, a channel dialog, Read from radio / Write to radio. Underneath it is **RadioFoundry's own codeplug
code**, copied unchanged into `app/engine/`, so codeplugs stay compatible with RadioFoundry's web editor.

## Run it (Windows, macOS or Linux)

You need Node.js 20 or newer (https://nodejs.org).

```
npm install
npm start              # the CPS
npm start -- --demo    # with the demo radio turned on
```

**Try it with no radio:** Radio → *Use demo radio*, pick a radio, then Read from radio. That's RadioFoundry's simulated
radio, so reading, writing and reading back all run exactly as they would on the real thing.

**Radios:** every radio RadioFoundry supports or is testing (its `radios.json`): the CPS uses RadioFoundry's own
engine and radio list, and Button Definitions reads each radio's keys from RadioFoundry's board files. Radios without
USB of their own (DM-32UV, DM-1801 Pro, RT10, DB25-D and others) connect with their programming cable: pick its COM port.

**With the radio:** turn it on, plug in USB, Read from radio. The port chooser lists serial ports; a RadioFoundry radio
on its own USB port (1FC9:0094) is picked for you. No internet needed.

## What works in 0.6.0

| Part | State |
|---|---|
| Channels | Grid with in-place edits; the channel page in the stock CPS layout (Digital/Analog Data, Digital Data, Analog Data, plus a box for a RadioFoundry mode) with \|< << >> >\| Add Delete; Add opens the new channel straight away. Channel modes: Analog, DMR, P25, P25 trunked, NXDN, DMR Tier III, DMR AES, YSF (those the connected radio runs) |
| Zones, RX group lists | Grids, then the stock CPS's two-list editor: Available / Add >> / << Delete / Members, move up and down, \|< << >> >\| Add Delete |
| Button Definitions | Short and long press for each reassignable key (every RadioFoundry radio's own keys, read from its board files), written to the codeplug's quick-key slots. Known issue: the keys don't take effect on a real radio yet (to be fixed before 1.0) |
| Contacts, DTMF contacts | Grids with in-place edits |
| General Settings | Radio name, DMR ID, boot text, DMR hang times (in seconds), ARS server and IP gateway, the four sound settings (Not set / On / Off), and the radio-wide settings of each mode (P25 and NXDN unit IDs, YSF callsign) |
| Signaling Tones | Start, End and Idle tones: DMR and FM outputs, ten steps of pitch and length, a picture of the chain and Play to hear it |
| VFO A / VFO B | The channel page for each VFO (FM or DMR). RadioFoundry takes VFO A when the radio next restarts and doesn't use VFO B |
| APRS | Shown |
| Trunked Systems (P25, NXDN, DMR Tier III, DMR AES) | Add, edit, delete: every field the system type declares (P25: WACN, system ID, control channel NAC, skip encrypted, hold, roaming) and its tables (P25: sites, control channels, channel plan; Tier III: channels). Public-safety systems (WACN BEE00) stay listen-only, as RadioFoundry decides. Encryption keys are kept as they are (set them in the web editor for now) |
| Read / Write to radio | Real serial and demo radio; same sequence as RadioFoundry's web editor (claim storage, plan, write only what differs, verify, finish); "keep this radio's name, DMR ID and boot text" |
| Backups | Before every write, the codeplug the radio holds is read and saved first (no backup, no write). File > Backups lists them, newest first; Open loads one, and Write to radio puts it back. Kept in the app's data folder, `backups/` (File > Open backups folder) |
| Open / Save | `.bin` codeplug files, byte for byte what RadioFoundry's web editor saves and opens, so files go both ways; stock DM-1701 (TYT-family) and DM-32 codeplugs are converted on open |
| Import / Export | File > Import: a CSV table, a .zip of CSV tables or a qdmr YAML file, into the open codeplug (Edit > Undo last import). File > Export: the table on screen as CSV, every table as a .zip of CSVs, or qdmr YAML. Same column names and formats as the web editor |
| Check codeplug | RadioFoundry's own checks and wording |
| Themes | Placeholder (needs firmware support first) |

## Roadmap to 1.0

The CPS programs radios; flashing firmware is left to a separate tool.

| Version | What goes in |
|---|---|
| 0.5 | Firmware & builds taken out; a backup before every write |
| 0.6 | VFO A/B and the rest of the settings area (tones, signalling, ARS/gateway IDs) |
| 0.7 | APRS editing, DMR ID database, encryption keys |
| 0.8 | Bulk editing: copy/paste/duplicate, change several channels at once, sorting, clickable problems; repeater, talkgroup and CHIRP imports |
| 0.9 | GitHub Actions tests, Windows build, the CPS's own update check, printable channel list, user guide |
| 1.0 | 0.9, tested on real radios |

## Keeping the engine current

`node scripts/sync-engine.mjs <path to a radiofoundry checkout> [built site directory]`, then `npm test`. It also rebuilds `app/ui/boards.js`
(each radio's reassignable keys) from the checkout's `boards/` and `app/strings.json` from its `site/i18n/en.json`.
`radios.json` comes from the RadioFoundry site build (`pip install -r site/requirements.txt`, then
`python3 site/build.py --out <dir>`): give that directory as the second argument. `app/engine/VERSION.txt` says which
RadioFoundry commit the engine is from.

## Tests

`npm test` runs the engine against the simulated DM-1701 under Node, then opens the app in a virtual display
(Linux, xvfb) and drives it: demo read on a DM-1701, a DM-32UV and a DM-36, edits, the channel page, zones, buttons, a P25 trunked system and channel,
writes, read back, the backups, CSV and YAML.

## Licence

GPL-3.0-or-later (LICENSE).

`app/engine/` and `app/strings.json` are RadioFoundry's code and wording, unchanged, under their MIT licence
(`app/engine/LICENSE-RadioFoundry.txt`, The RadioFoundry Authors). Their files keep their own MIT notices.

Not affiliated with RadioFoundry.
