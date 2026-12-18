// node --test apps/cassette-player/desktop/scripts/set-dev-version.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { devVersionProblem } from "./set-dev-version.mjs";

test("a dev number leads to a release above the current one", () => {
  assert.equal(devVersionProblem("0.5.62-dev.1", "0.5.61"), null);
  assert.equal(devVersionProblem("0.6.0-dev.3", "0.5.61"), null);
  assert.equal(devVersionProblem("1.0.0-dev.1", "0.5.61"), null);
});

test("a dev number that leads nowhere new, or isn't one, is refused", () => {
  assert.match(devVersionProblem("0.5.61-dev.1", "0.5.61"), /isn't above/);
  assert.match(devVersionProblem("0.5.60-dev.9", "0.5.61"), /isn't above/);
  assert.match(devVersionProblem("0.4.99-dev.1", "0.5.61"), /isn't above/);
  assert.match(devVersionProblem("0.5.62", "0.5.61"), /isn't a dev number/);
  assert.match(devVersionProblem("0.5.62-beta.1", "0.5.61"), /isn't a dev number/);
  assert.match(devVersionProblem(undefined, "0.5.61"), /isn't a dev number/);
  assert.match(devVersionProblem("0.5.62-dev.1", "0.5.61-dev.1"), /isn't a plain/);
});

test("main always carries a release number, never a dev one", async () => {
  const fs = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const conf = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../src-tauri/tauri.conf.json", import.meta.url)), "utf8"));
  assert.match(conf.version, /^\d+\.\d+\.\d+$/, `tauri.conf.json carries ${conf.version}: set-dev-version.mjs's change is never committed`);
});
