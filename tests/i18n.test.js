import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES, TEXT } from "../src/i18n.js";
import { parseAd } from "../src/parser.js";

const keys = (o, path = "") => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === "object" && !Array.isArray(v) ? keys(v, path + k + ".") : [path + k]);

test("both languages have exactly the same texts", () => {
  assert.deepEqual(keys(TEXT.es).sort(), keys(TEXT.en).sort());
});

test("every example is read completely, except the last one, incomplete on purpose", () => {
  for (const lang of ["es", "en"]) {
    EXAMPLES[lang].forEach(([name, ad], i) => {
      const { payment, frequency, count, cash } = parseAd(ad).offer;
      assert.ok(payment && frequency, name);
      assert.equal(Boolean(count && cash), i < EXAMPLES[lang].length - 1, name);
    });
  }
});
