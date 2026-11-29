# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Mom² helps a mother decide what to attend to today based on each child's developmental/school stage. It is an Expo app (iOS, Android, web) plus a small Node server that hosts web "tools". All UI copy, docs, test names and commit messages are in **Mexican Spanish**; keep new text in that register. Sample data (Leo, three Chihuahua daycares) is fictional. `BACKLOG.md` holds task acceptance criteria (T01…) and the brand palette/typography (lavender `#514477`, salmon `#E99A89`, ivory `#F8F4EF`, charcoal `#34343B`; Sora / Plus Jakarta Sans / Inter).

## Commands

```sh
npm ci
npm start                 # scripts/start.mjs: starts server.mjs on 4173 (unless one is already healthy or EXPO_PUBLIC_API_URL is set), then `expo start` on 8081
npm run ios               # or npm run android / npm run web
npm run server            # tools server alone on 127.0.0.1:4173
npm test                  # node --test: all *.test.mjs files
node --test growth.test.mjs                       # single test file
node --test --test-name-pattern="cumpleaños" growth.test.mjs   # single test
npm run test:expo         # Playwright (system Chrome) against Expo Web; needs Metro on 8081 + server on 4173
npm run test:navegador    # Playwright against the web tools; needs server on 4173
node qa/etapas.mjs        # stage-change browser walkthrough
npm run export            # production bundles into dist/
```

There is no linter or build step for the web tools; they are plain ES modules served as-is. Node ≥ 22.13 is required.

## Architecture

Two front ends share the same domain modules:

1. **Expo app** (`mobile/`, entry `mobile/index.js` → `App.jsx`). Native screens (Hoy, Agenda, Familia, Settings, Ask, Tools and ENCAJE in `mobile/jobs/`). State is a single `store = { family, shared }` persisted to AsyncStorage under `mom2-expo-v1` (`mobile/state.js`). On web it migrates from the legacy browser `localStorage` keys on first load.
2. **Web tools** served by `server.mjs` (`index.html`, `app.js`, `family/`, `school/`, `extras/`, `growth-web.js`). Only files listed in `publicFiles` in `server.mjs` are served. **Add new static assets there**, or the server returns 404.

**Shared domain logic lives at the repo root and in feature folders**, imported by both sides via relative paths (e.g. `mobile/*` imports `../growth.js`, `../family/household.js`, `../planner.js`, `../school/notices.js`, `../si/schedule.mjs`):
- `growth.js`: stage computation (`stageForChild`, `dateKey`) and per-stage actions. Stages: bebé → primera infancia → transición kínder → preescolar → primaria → secundaria → adolescencia.
- `planner.js` + `demo-data.js`: daycare compatibility (opening hour, drop-off, commute margin per weekday).
- `family/household.js`: family/member model (`FAMILY_KEY`, `LEGACY_KEY`, `loadFamily`, `newMember`), versioned (`family.version === 2`).
- `si/schedule.mjs`: Spanish schedule parsing with a rules fallback.

**Host ↔ tools bridge.** The Expo "Tools" screen embeds the web tools (`/?expo=1&session=…&parent=…`) through `ToolFrame.web.jsx` (iframe) or `ToolFrame.native.jsx` (react-native-webview). They exchange JSON messages: tools send `{scope:'mom2-tools', type:'ready'|'loaded'|'storage'|'link'}`, and the host answers `ready` with `{scope:'mom2-host', type:'init', storage}`. The snapshot is built by `toolSnapshot()` in `mobile/state.js`, and incoming `storage` writes are folded back with `applyToolChange()`. Only whitelisted keys cross the bridge (`mom2-extras-v1`, `mom2-encaje-v1`, `mom2-school-v1:<childId>`, `mom2-welcome-seen`, family key). The tools side is in `family/entry.js`. When you change persisted shapes, update both sides and `mobile/state.test.mjs`. `qa/bridge-expo.mjs` covers the round trip.

**Server** (`server.mjs`): static files plus `/api/health` (returns `bridge:1`, which `start.mjs` uses for detection), `/api/interpret`, `/api/status`, `/api/school/ocr`, `/api/school/interpret`, `/api/voice/*`, and push and help endpoints. On macOS it compiles `si/LocalInterpreter.swift` (and the `school/*.swift` and `family/transcribe.swift` helpers) with `xcrun swiftc` at runtime to use Apple Intelligence, Vision and speech. Everywhere else, or with `MOM2_SI_MODE=rules`, it falls back to rule-based interpretation. CSP `frame-ancestors` only allows the Metro origin and `MOM2_WEB_ORIGIN`.

**Platform splits** use the `.native.jsx` / `.web.jsx` suffix (ToolFrame, AuthBar, alerts). Metro resolves them automatically; import without the suffix.

**Backend URL** (`mobile/backend.js`): `EXPO_PUBLIC_API_URL` if set. Otherwise, in dev only, the Metro host plus `EXPO_PUBLIC_API_PORT` (default 4173). Release builds without `EXPO_PUBLIC_API_URL` have no tools server, but stage activities still work offline.

**Auth and family sync (Clerk + Convex).** `mobile/index.js` wraps `App` in `ClerkProvider` only when `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is set (from `.env.local`, which is gitignored). Without the key the app runs without sign-in, so keep that path working. When `EXPO_PUBLIC_CONVEX_URL` is also set and the user is signed in, it calls `families:connect` and passes `App` a `familyConnection` whose `remote` adapter (`mobile/sync/convex-remote.js`) talks to `convex/families.js`. The server logic lives in `convex/familyStore.js` (tested with an in-memory db in `mobile/sync/convex-store.test.mjs`); the access contract is in `mobile/sync/README.md`. Convex validates Clerk tokens from the `convex` JWT template against `CLERK_JWT_ISSUER_DOMAIN` (set in the Convex env, not the repo). `npx convex dev` runs a local backend on 3210 and pushes `convex/` on save.

## Environment variables

`MOM2_API_PORT`, `MOM2_API_HOST`, `MOM2_METRO_PORT`, `MOM2_WEB_ORIGIN`, `MOM2_SI_MODE=rules`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_API_PORT`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CONVEX_URL`, and in the Convex env `CLERK_JWT_ISSUER_DOMAIN`. The QA scripts also read `MOM2_EXPO_QA_URL` and `MOM2_BROWSER` (default `chrome`).
