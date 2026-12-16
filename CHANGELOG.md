# Changelog

## 0.6.0

- General Settings: ARS server and IP gateway, the four sound settings (Not set / On / Off), and each mode's
  radio-wide settings (P25 and NXDN unit IDs, YSF callsign). Hang times are shown in seconds: they are kept in 0.5 s
  steps, which the old page wrongly called milliseconds. A value out of range is refused with the reason.
- Signaling Tones: Start, End and Idle tones with DMR and FM outputs, ten steps, a picture of the chain and Play.
- VFO A and VFO B: the channel page for each, FM or DMR. RadioFoundry takes VFO A at its next restart and ignores VFO B.
- Engine synced to RadioFoundry 3059a85d: YSF channels, the Rooms key job, the current radios.json.
- sync-engine.mjs also refreshes app/strings.json and, given the built site, radios.json.
- The demo radio reports the modes RadioFoundry builds for the radio it simulates.

## 0.5.2

- Every radio RadioFoundry supports or is testing. Button Definitions takes each radio's reassignable keys from
  RadioFoundry's own board files (scripts/sync-keys.mjs writes app/ui/boards.js; sync-engine.mjs runs it), so a new
  radio or key comes in with the next engine sync. Radios with no reassignable keys (DM-36) say so.
- Radio > Use demo radio asks which radio to simulate, with that radio's codeplug area and connection.
- An erased key area no longer reads as another firmware's settings.

## 0.5.1

- Button Definitions for the Baofeng DM-32UV: SK1, SK2 and the P1/P2 arrow keys (home keys, so Monitor, Tone burst and
  Emergency aren't offered on them, as RadioFoundry rules).

## 0.5.0

- Removed Firmware & builds (the GitHub release check and downloads): the CPS programs radios, and flashing firmware
  belongs to a separate tool.
- A backup before every write: the radio's codeplug is read fresh and saved before anything is written. If the
  backup can't be saved, nothing is written. Backups are named `<radio>-before-write-<date>-<time>.bin` in the
  app's data folder, `backups/`.
- File > Backups… (Ctrl+B, and on the toolbar) lists them, newest first; Open loads one, ready to write back.
  File > Open backups folder opens the folder.

## 0.4.1

- GPL-3.0-or-later. RadioFoundry's engine files keep their MIT notices.
- .gitignore.

## 0.4.0

- Channel page in the stock CPS layout; Add opens the new channel.
- RadioFoundry channel modes (P25, P25 trunked, NXDN, DMR Tier III, DMR AES) and trunked system editing.

## 0.3.0

- CSV and qdmr YAML import and export, Edit > Undo last import.

## 0.2.0

- Two-list zone and RX group list editor; Button Definitions.

## 0.1.0

- First scaffold: tree, grids, channel dialog, read and write (real and demo radio), open and save.
