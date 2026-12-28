const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const engine = require("./js/engine.js");

const sample = fs.readFileSync(path.join(__dirname, "docs/sample.md"), "utf8");
const index = engine.buildIndex(sample);

test("indexes the sample into searchable sections", () => {
  assert.ok(index.chunks.length >= 6);
  assert.ok(index.sections.some((section) => section.title === "Study rooms"));
});

test("finds late-fee passages for a plain question", () => {
  const hits = engine.search(index, "late book fee", 3);
  assert.ok(hits.length > 0);
  assert.match(hits[0].text, /20 cents|late/i);
});

test("answers a how-to question from the study room section", () => {
  const result = engine.answer(index, "How do I reserve a study room?");
  assert.equal(result.found, true);
  assert.match(result.answer + " " + result.details.join(" "), /study room|sign-up|library card|2 hours/i);
  assert.equal(result.sources[0].section, "Study rooms");
});

test("answers hours in plain language", () => {
  const result = engine.answer(index, "When is the library open?");
  assert.equal(result.found, true);
  assert.match(result.answer + " " + result.details.join(" "), /Monday|10|Sunday|closed/i);
});

test("defines a library card from the matching passage", () => {
  const result = engine.answer(index, "What is a library card?");
  assert.equal(result.found, true);
  assert.match(result.answer, /library card is free/i);
});

test("includes the reservation steps", () => {
  const result = engine.answer(index, "How do I reserve a study room?");
  assert.match(result.answer + " " + result.details.join(" "), /sign-up sheet|call the library/i);
});

test("says when the document does not cover a question", () => {
  const result = engine.answer(index, "What is the capital of France?");
  assert.equal(result.found, false);
});

test("answers a yes-or-no rule directly", () => {
  const result = engine.answer(index, "Can I bring food into a study room?");
  assert.equal(result.found, true);
  assert.match(result.answer, /not allowed/i);
});

test("keeps unrelated sections out of a late-fee answer", () => {
  const result = engine.answer(index, "What happens if I return a book late?");
  const blob = result.answer + " " + result.details.join(" ");
  assert.match(blob, /20 cents/);
  assert.doesNotMatch(blob, /replacement cost is refunded/);
});

test("can restate an answer more simply", () => {
  const result = engine.answer(index, "What happens if I lose a book?", { simpler: true });
  assert.equal(result.found, true);
  assert.ok(result.answer.length > 20);
});
