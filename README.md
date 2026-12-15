# RadioFoundry CPS (scaffold, v0.4.1)

An offline, OpenGD77-style CPS for radios running RadioFoundry. The look is the stock / OpenGD77 one: a tree on the
left, editable grids, a channel dialog, Read from radio / Write to radio. Underneath it is **RadioFoundry's own codeplug
code**, copied unchanged into `app/engine/`, so codeplugs stay compatible with RadioFoundry's web editor.

## Run it (Windows, macOS or Linux)

You need Node.js 20 or newer (https://nodejs.org).

```
npm install
npm start              # the CPS
npm start -- --demo    # with the demo radio turned on
```

**Try it with no radio:** Radio → *Use demo radio*, then Read from radio. That's RadioFoundry's simulated DM-1701, so
reading, writing and reading back all run exactly as they would on the real thing.

**With the radio:** turn it on, plug in USB, Read from radio. The port chooser lists serial ports; a RadioFoundry radio
on its own USB port (1FC9:0094) is picked for you. No internet needed.

To make a single .exe to carry around: `npm run dist:win` (downloads electron-builder the first time).

## What works in 0.1

| Part | State |
|---|---|
| Channels | Grid with in-place edits; the channel page in the stock CPS layout (Digital/Analog Data, Digital Data, Analog Data, plus a box for a RadioFoundry mode) with \|< << >> >\| Add Delete; Add opens the new channel straight away. Channel modes: Analog, DMR, P25, P25 trunked, NXDN, DMR Tier III, DMR AES (those the connected radio runs) |
| Zones, RX group lists | Grids, then the stock CPS's two-list editor: Available / Add >> / << Delete / Members, move up and down, \|< << >> >\| Add Delete |
| Button Definitions | Short and long press for each reassignable key (DM-1701: SK1, SK2, SK3, P1, P2), written to the codeplug's quick-key slots, which RadioFoundry reads after every write |
| Contacts, DTMF contacts | Grids with in-place edits |
| General Settings | Radio name, DMR ID, boot text, hang times |
| APRS | Shown |
| Trunked Systems (P25, NXDN, DMR Tier III, DMR AES) | Add, edit, delete: every field the system type declares (P25: WACN, system ID, control channel NAC, skip encrypted, hold, roaming) and its tables (P25: sites, control channels, channel plan; Tier III: channels). Public-safety systems (WACN BEE00) stay listen-only, as RadioFoundry decides. Encryption keys are kept as they are (set them in the web editor for now) |
| Read / Write to radio | Real serial and demo radio; same sequence as RadioFoundry's web editor (claim storage, plan, write only what differs, verify, finish); "keep this radio's name, DMR ID and boot text" |
| Open / Save | `.bin` codeplug files, byte for byte what RadioFoundry's web editor saves and opens, so files go both ways; stock DM-1701 (TYT-family) and DM-32 codeplugs are converted on open |
| Import / Export | File > Import: a CSV table, a .zip of CSV tables or a qdmr YAML file, into the open codeplug (Edit > Undo last import). File > Export: the table on screen as CSV, every table as a .zip of CSVs, or qdmr YAML. Same column names and formats as the web editor |
| Check codeplug | RadioFoundry's own checks and wording |
| Firmware & builds | Lists GitHub releases and keeps copies in the app's data folder for offline use |
| Themes | Placeholder (needs firmware support first) |

## Next steps

1. Encryption keys (Tier III, AES) and Tier III site lists.
2. The settings area (tones, signalling), the DMR ID database builder.
3. Flashing a kept firmware build from inside the app.

## Keeping the engine current

`node scripts/sync-engine.mjs <path to a radiofoundry checkout>`, then `npm test`. `app/engine/VERSION.txt` says which
RadioFoundry commit the engine is from.

## Tests

`npm test` runs the engine against the simulated DM-1701 under Node, then opens the app in a virtual display
(Linux, xvfb) and drives it: demo read, edits, the channel dialog, write, read back, a P25 system.

## Licence

GPL-3.0-or-later (LICENSE).

`app/engine/` and `app/strings.json` are RadioFoundry's code and wording, unchanged, under their MIT licence
(`app/engine/LICENSE-RadioFoundry.txt`, The RadioFoundry Authors). Their files keep their own MIT notices.

Not affiliated with RadioFoundry.
