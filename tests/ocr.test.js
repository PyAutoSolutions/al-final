import test from "node:test";
import assert from "node:assert/strict";
import { cleanUp } from "../src/ocr.js";
test("repairs common photo reading mistakes", () => {
  assert.equal(cleanUp("Contado S8,999\n\n\nPago $ 199"), "Contado $8,999\nPago $199");
  assert.equal(cleanUp("TVS 55 Samsung 8 ,999"), "TVS 55 Samsung 8,999");
});
