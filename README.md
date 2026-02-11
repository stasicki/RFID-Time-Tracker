# RFID Time Tracker

Desktop application for tracking time-based sessions using RFID cards.  
Designed for environments like indoor playgrounds, playrooms, and similar venues where simple time tracking and billing is needed.

This project was created as an independent alternative to legacy playroom management software (e.g. *Menadżer Sali Zabaw 2.8.0*).  
It is **not affiliated with or derived from that software**.

---

## Features

- **RFID Scanning**  
  Works with keyboard-wedge RFID readers — just scan a card to check in/out.

- **Manual Entry Fallback**  
  Card ID can be typed manually if the scanner is unavailable.

- **Session Tracking**  
  Active sessions with real-time duration updates.

- **Session History**  
  Full history of sessions with timestamps and duration.

- **Offline-first**  
  SQLite local database — no network required.

- **Themes**  
  Light / Dark mode support.

- **Languages**  
  English and Polish UI.

---

## Build & Run

### Development Mode

```bash
wails dev
```

Runs the application with hot reload.  
Backend dev server available at:

```
http://localhost:34115
```

---

### Build Windows Executable

```bash
wails build
```

Creates a standalone executable in:

```
build/bin/
```

---

## Usage (Operators)

1. Scan RFID card or enter card ID manually  
2. Start session  
3. Stop session when leaving  
4. Review active sessions or session history anytime

---

## Data Storage Location

The app keeps its SQLite database, config files, and logs in per-user folders (not in the install directory) to avoid permission issues such as Windows Program Files. Data stays in place across upgrades, and you can back up the whole folder safely.

- **Windows:** `%LOCALAPPDATA%\RFID-Time-Tracker\` (e.g. `C:\Users\<user>\AppData\Local\RFID-Time-Tracker\`)
- **Linux:** `$XDG_DATA_HOME/RFID-Time-Tracker` if set, otherwise `~/.local/share/RFID-Time-Tracker/`
- **macOS:** `~/Library/Application Support/RFID-Time-Tracker/`

---

## Requirements

### Runtime

- Windows 10 or newer

### Development

- Go 1.20+
- Node.js 16+
- Wails CLI

---

## init.json schema (canonical)

This application accepts a single, canonical `init.json` format used during the first-run seeding process.

Required `pricing` fields:

- `weekdayHourlyRate` (integer) — price in cents for hourly weekday rate
- `weekdayUnlimitedRate` (integer) — price in cents for unlimited weekday rate
- `weekendHourlyRate` (integer) — price in cents for hourly weekend rate
- `weekendUnlimitedRate` (integer) — price in cents for unlimited weekend rate
- `defaultCurrency` (string) — currency code, e.g. `PLN`

`discounts` is an array of discount objects. Each discount must include the canonical fields:

- `name` (string)
- `type` (string) — e.g. `percent`, `fixed_money`, `fixed_minutes`
- `value` (integer)
- `appliesToHourly` (0 or 1)
- `appliesToUnlimited` (0 or 1)
- `isActive` (0 or 1)
- `description` (string) — optional

If a required canonical field is missing or invalid, the application will fail fast during startup seeding with an error indicating the missing field.

If you need to convert older `init.json` files that use legacy keys, update them to the canonical keys before running the application.


---

## License

This project is licensed under the **MIT License** — see the `LICENSE.md`
file for full details.

The software is provided **"as is"**, without warranty of any kind,
express or implied, including but not limited to the warranties of
merchantability, fitness for a particular purpose and non-infringement.

In no event shall the authors or copyright holders be liable for any
claim, damages or other liability arising from the use of this software.

Use it at your own risk.