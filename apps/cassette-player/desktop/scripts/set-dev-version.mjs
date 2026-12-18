#!/usr/bin/env node
// Number this checkout's computer app as a dev build (docs/DESKTOP_DEV_CHANNEL.md, 2026-12-16).
//
//   node apps/cassette-player/desktop/scripts/set-dev-version.mjs 0.5.62-dev.1
//
// Writes the number into src-tauri/tauri.conf.json, where every build reads it (bundle-macos.sh,
// bundle-windows.sh, bundle-linux.sh, and the app itself when it asks the update feed). A dev number is the next
// release's number with -dev.N after it, and the release must be above the one tauri.conf.json carries now: that
// way the release that follows is always newer than the dev build and moves the dev install back onto the public
// channel by itself (apps/cassette/src/lib/desktop-channel.ts devVersionProblem says the same, and the test holds
// the two together). Run it in a throwaway checkout or worktree, or in the workflow (its dev_version input): the
// change is never committed, so main always carries a release number.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEV = /^(\d+)\.(\d+)\.(\d+)-dev\.(\d+)$/;
const RELEASE = /^(\d+)\.(\d+)\.(\d+)$/;

/** Why `next` can't follow the release `current`, or null when it can. */
export function devVersionProblem(next, current) {
  const d = DEV.exec(next ?? "");
  if (!d) return `${next} isn't a dev number: use the next release's number with -dev.N after it, e.g. 0.5.62-dev.1`;
  const r = RELEASE.exec(current ?? "");
  if (!r) return `the current release number ${current} isn't a plain x.y.z`;
  for (let i = 1; i <= 3; i++) {
    if (Number(d[i]) !== Number(r[i])) return Number(d[i]) > Number(r[i]) ? null : above(next, current);
  }
  return above(next, current);
}
const above = (next, current) =>
  `${next} is on the way to ${next.split("-")[0]}, which isn't above the current release ${current}: a dev build must lead to the next release, so that release moves it back`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const next = process.argv[2];
  const conf = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src-tauri/tauri.conf.json");
  const text = fs.readFileSync(conf, "utf8");
  const current = JSON.parse(text).version;
  const problem = devVersionProblem(next, current);
  if (problem) {
    console.error(`set-dev-version: ${problem}`);
    process.exit(1);
  }
  // Only the version line changes, so the file's layout stays as it was.
  const out = text.replace(/("version"\s*:\s*")[^"]+(")/, `$1${next}$2`);
  if (JSON.parse(out).version !== next) {
    console.error("set-dev-version: couldn't write the version into tauri.conf.json");
    process.exit(1);
  }
  fs.writeFileSync(conf, out);
  console.log(`==> The computer app is numbered ${next} (was ${current}): a dev build, for the dev channel only. Don't commit this.`);
}
