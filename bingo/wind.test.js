"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = __dirname;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

assert.match(html, /class="ver">v9</);
assert.match(sw, /bingo-fuel-v9/);
assert.doesNotMatch(sw, /bingo-fuel-v8/);
assert.doesNotMatch(html, /EFC \(Zulu\)/);
assert.match(html, />Wind</);
assert.match(html, /Max is VREF \+ 15 or landing flap placard - 5, whichever is lower\. No additive for tailwinds\./);

const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);

const start = html.indexOf("function smallestAngle");
const end = html.indexOf("function load()");
assert.ok(start > 0 && end > start, "wind functions not found");

const pure = { assert: assert };
vm.createContext(pure);
vm.runInContext(html.slice(start, end) + `
  function check(rwy, dir, spd, gust, display, approach) {
    var r = windAdditive(rwy, dir, spd, gust);
    assert.ok(r, "no result for " + dir + "/" + spd + (gust ? "G" + gust : ""));
    assert.strictEqual(r.display, display, dir + "/" + spd + " display");
    assert.strictEqual(r.approach, approach, dir + "/" + spd + " approach");
  }
  check("360", "360", "16", "", "8", "VREF + 8");
  check("360", "360", "", "", "0", "VREF + 5");
  check("360", "360", "0", "", "0", "VREF + 5");
  check("360", "360", "20", "30", "10 + 10", "VREF + 15");
  check("360", "060", "24", "", "6", "VREF + 6");
  check("360", "090", "15", "", "0", "VREF + 5");
  check("360", "090", "15", "25", "0 + 10", "VREF + 10");
  check("360", "120", "10", "20", "0", "VREF + 5");
  check("360", "135", "10", "", "0", "VREF + 5");
  assert.strictEqual(parseRunwayHeading("360"), 360);
  assert.strictEqual(parseRunwayHeading("040"), 40);
  assert.strictEqual(parseRunwayHeading("04"), 40);
  assert.strictEqual(parseRunwayHeading("22"), 220);
  assert.strictEqual(parseRunwayHeading("36"), 360);
  assert.strictEqual(headwindFactor(0), 0.5);
  assert.strictEqual(headwindFactor(45), 0.35);
  assert.strictEqual(headwindFactor(90), 0);
  assert.strictEqual(headwindFactor(120), 0);
  var cross = windAdditive("360", "090", "15", "25");
  assert.strictEqual(cross.angle, 90);
  assert.strictEqual(cross.gust, 10);
  var tail = windAdditive("360", "120", "10", "20");
  assert.ok(tail.angle > 90);
  assert.strictEqual(tail.gust, 0);
`, pure);

console.log("wind.test.js ok");
