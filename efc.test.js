"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = __dirname;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

assert.match(html, /class="ver">v8</);
assert.match(sw, /bingo-fuel-v8/);
assert.doesNotMatch(sw, /bingo-fuel-v7/);

const start = html.indexOf("function parseNum");
const end = html.indexOf("function load()");
assert.ok(start > 0 && end > start, "calc functions not found");
const pureSrc = html.slice(start, end);

const pure = { assert: assert };
vm.createContext(pure);
vm.runInContext(pureSrc + `
  var now = new Date(Date.UTC(2026, 11, 6, 13, 41, 0, 0));
  var fob = klToLb("24.3");
  var bingo = computeBingo(emptyAsZeroLb("8.4"), emptyAsZeroLb("2.2"), emptyAsZeroLb("0.6"), emptyAsZeroLb("7.0"));
  var burn = klToLb("9.5");
  assert.strictEqual(fmtThousands(bingo), "18.2");
  var ttb = timeUntilDivert(fob, bingo, burn);
  assert.strictEqual(ttb.hmm, "0:39");
  assert.strictEqual(divertClock(now, ttb.totalMin).display, "1420Z");
  var at1400 = resolveEfc(now, "1400");
  assert.strictEqual(at1400.display, "1400Z");
  assert.strictEqual(at1400.hmm, "0:19");
  assert.ok(Math.abs(at1400.hours - 19 / 60) < 1e-9);
  var fuel1400 = fuelAtEfcLb(fob, burn, at1400.hours);
  assert.strictEqual(fmtThousands(fuel1400), "21.3");
  var above = efcVerdict(fuel1400, bingo);
  assert.strictEqual(above.level, "ok");
  assert.strictEqual(above.status, "3.1 above bingo at EFC");
  var at1430 = resolveEfc(now, "1430");
  var fuel1430 = fuelAtEfcLb(fob, burn, at1430.hours);
  assert.ok(fuel1430 <= bingo);
  var late = efcVerdict(fuel1430, bingo);
  assert.strictEqual(late.level, "bad");
  assert.strictEqual(late.status, "DIVERT BEFORE EFC");
  assert.strictEqual(divertClock(now, ttb.totalMin).display, "1420Z");
  assert.strictEqual(resolveEfc(now, ""), null);
  assert.strictEqual(resolveEfc(now, "14"), null);
  assert.strictEqual(resolveEfc(now, "1460"), null);
  var passedHours = (now.getTime() - Date.UTC(2026, 11, 6, 1, 0, 0, 0)) / 3600000;
  assert.ok(passedHours > 12);
  var tomorrow = resolveEfc(now, "0100");
  assert.strictEqual(tomorrow.dayDelta, 1);
  assert.strictEqual(tomorrow.display, "0100Z +1");
  assert.strictEqual(new Date(tomorrow.whenMs).getUTCDate(), 7);
  var earlier = resolveEfc(now, "1200");
  assert.strictEqual(earlier.dayDelta, 1);
  assert.strictEqual(earlier.display, "1200Z +1");
`, pure);

function classList() {
  const set = new Set();
  return {
    add() { for (const c of arguments) set.add(c); },
    remove() { for (const c of arguments) set.delete(c); },
    toggle(c, on) {
      if (on === undefined) on = !set.has(c);
      if (on) set.add(c);
      else set.delete(c);
      return on;
    },
    contains(c) { return set.has(c); }
  };
}

function element(attrs) {
  return {
    value: "",
    textContent: "",
    hidden: false,
    className: "",
    classList: classList(),
    attrs: attrs || {},
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
    focus() {}
  };
}

const ids = {};
[
  "fob", "dest", "alt", "cont", "min", "burn", "efc",
  "min-custom-wrap", "fob-full", "dest-full", "alt-full", "cont-full",
  "min-full", "burn-full", "efc-full", "hero-bingo", "hero-divert", "banner",
  "bingo-v", "bingo-u", "bingo-s", "divert-v", "divert-u", "divert-s",
  "hero-efc", "efc-when", "efc-count", "efc-fuel", "efc-fuel-full",
  "efc-status", "efc-divert"
].forEach(function (id) { ids[id] = element(); });

const buttons = [
  element({ "data-min": "7.0" }),
  element({ "data-min": "11.0" }),
  element({ "data-min": "custom" })
];
ids["min-seg"] = element();

const store = {
  "bungo-furl-v2": JSON.stringify({ v: 2, efc: "1400" })
};

const dom = {
  document: {
    documentElement: { classList: classList() },
    activeElement: null,
    getElementById(id) { return ids[id] || null; },
    querySelectorAll(sel) {
      if (sel === "#min-seg button") return buttons;
      return [];
    }
  },
  location: { search: "?shot=1" },
  navigator: {},
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  },
  setInterval() { return 0; },
  URLSearchParams: URLSearchParams,
  console
};

vm.createContext(dom);
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
vm.runInContext(script, dom);

assert.strictEqual(ids["bingo-v"].textContent, "18.2");
assert.strictEqual(ids["divert-v"].textContent, "0:39");
assert.strictEqual(ids["divert-u"].textContent, "Divert at 1420Z");
assert.strictEqual(ids["hero-efc"].hidden, false);
assert.strictEqual(ids["efc-count"].textContent, "0:19");
assert.strictEqual(ids["efc-when"].textContent, "1400Z");
assert.strictEqual(ids["efc-fuel"].textContent, "21.3");
assert.strictEqual(ids["efc-status"].textContent, "3.1 above bingo at EFC");
assert.ok(ids["hero-efc"].className.indexOf("ok") !== -1);
assert.strictEqual(ids["efc-divert"].hidden, true);

ids.efc.listeners.input({ target: { value: "1430" } });
assert.strictEqual(ids["efc-fuel"].textContent, "16.5");
assert.strictEqual(ids["efc-status"].textContent, "DIVERT BEFORE EFC");
assert.strictEqual(ids["efc-divert"].hidden, false);
assert.strictEqual(ids["efc-divert"].textContent, "1420Z");
assert.ok(ids["hero-efc"].className.indexOf("bad") !== -1);
assert.strictEqual(JSON.parse(store["bungo-furl-v2"]).efc, "1430");

ids.efc.listeners.input({ target: { value: "" } });
assert.strictEqual(ids["hero-efc"].hidden, true);
assert.strictEqual(ids["efc-full"].textContent, "—");

console.log("efc.test.js ok");
