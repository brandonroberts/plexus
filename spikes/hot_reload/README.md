# Phase 0 Spike 1: Dev Hot-Reload (`dylib` vs. Zero-FFI Worker Supervisor)

## Findings (Blood `v0.0.23`, Linux `x86_64`)

| Mode | Uncached 1-line Edit Rebuild | Store-Cached Rebuild | Requires FFI? | Crash/Trap Isolation |
|---|---:|---:|---|---|
| `blood build --dev --emit exe` + `BLOOD_DAEMON=1` | **258–272 ms** | **7–10 ms** | **No (Zero FFI)** | **Full OS process isolation** |
| `blood build --dev --emit exe` (no daemon) | 312 ms | — | **No (Zero FFI)** | **Full OS process isolation** |
| `blood build --dev --emit dylib --state-type ...` + `BLOOD_DAEMON=1` | 780 ms | — | **Yes (`dlopen`/`dlsym` + `@export`)** | Shared address space (trap kills host) |

## Go / No-Go Decision

- **GO: Zero-FFI Subprocess Worker Supervisor** (`nitrox_dev` driving `BLOOD_DAEMON=1 blood build --dev` + `pkg/watch` + linear `std.sys.PipeChild` / loopback HTTP swap).
- **NO-GO: `--emit dylib`** for `nitrox dev`: ~3× slower to link on incremental edits, violates Nitrox's zero-FFI constraint, and lacks crash isolation if user route code traps.

## Files

- `app.blood` — Sample Nitrox route handler with `--worker` pipe mode and unit tests.
- `supervisor.blood` — Zero-FFI supervisor verifying live `v1 -> v2` source edit, incremental rebuild, worker swap, and compile-time-verified linear `PipeChild` cleanup.
