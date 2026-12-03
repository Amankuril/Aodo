# SuperApp (Appzeto): project rules

## Map
| Folder | What |
| --- | --- |
| `Backend-v2/` | Node modular monolith (API + worker) |
| `Frontend/` | Vite + React web, admin panel |
| `UserApk/` | Customer app, React Native (see its `CLAUDE.md`) |
| `DeliveryApk/` | Rider/driver app, React Native (see its `CLAUDE.md`) |
| `RestuarntApk/` | Partner app, React Native (the double-r spelling is real) |

## Scope
- One task at a time. Find relevant files with targeted search; do not scan the whole repo.
- `PROGRESS.md` is large: search it, never read it whole. Older entries are in `PROGRESS-ARCHIVE.md`; open it only when needed.
- Do not touch unrelated files. The working tree often holds uncommitted work: do not revert or overwrite it.
- Reuse existing components, hooks, utilities and patterns. No new dependencies or native libraries without asking.
- Keep API contracts, routes and business logic unless the task requires a change. UI work changes UI only.

## Workflow
- Bug: trace the flow, find the root cause, fix, verify. If two attempts fail, stop and report what was tried.
- UI: follow the app's own `CLAUDE.md`; theme tokens only; cover loading, empty, error, success and disabled states; guard double-tap.
- Big features or architecture changes: show the structure and a recommendation first. Do routine safe decisions without asking.

## Verify (affected area only)
- Backend: `cd Backend-v2 && node --import ./tests/setup.js --test --test-reporter=spec <test files>`; filter output to failures and totals.
- Web and RN syntax: `Frontend/node_modules/.bin/esbuild <file> --loader:.js=jsx --log-level=error`.
- RN tests: `npm test` inside the app folder.
- Do not run `vite`, `npm start/dev/build` or `node init` unless asked.
- Say "verified" only for checks that ran and passed. Say whether it was tested on a device.

## Safety
- No adb, device or Metro unless the user says the phone is free. Never change rotation; no blind taps.
- The deployed server and database are off-limits.
- Files use CRLF. Keep each file's line endings; check with `git diff --numstat`.
- Commit or push only when asked.

## Device testing
- How-to, test accounts and helper scripts: root `MEMORY.md`, "Local device testing". Counted pass record: `PROGRESS.md`, "Food and Taxi device test: full record".
- Check the app is in front before every phone action; stop if the screen changes on its own (someone else may be using the phone).
- After any local-server build, restore `DEPLOYED_API` in `src/config.js` and confirm with `git diff`. Remove test offers, coupons and temporary servers when done.

## Reporting
- Reply in Hinglish, short, answer first. No full file or log dumps.
- End coding tasks with: Implemented, Files changed, Verification (PASS/FAIL), Remaining issues.
- After a meaningful step, add a short entry to root `PROGRESS.md` (newest first) and lasting facts to root `MEMORY.md`. No secrets.
