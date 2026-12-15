# Changelog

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
