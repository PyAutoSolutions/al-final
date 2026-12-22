import test from "node:test";
import assert from "node:assert/strict";
import { cleanUp } from "../src/ocr.js";
import { parseAd } from "../src/parser.js";
test("repairs common photo reading mistakes", () => {
  assert.equal(cleanUp("Contado S8,999\n\n\nPago $ 199"), "Contado $8,999\nPago $199");
  assert.equal(cleanUp("TVS 55 Samsung 8 ,999"), "TVS 55 Samsung 8,999");
});

test("joins a no-interest claim that the photo reader split", () => {
  assert.equal(cleanUp("SOFA SALE\nINTEREST-F REE\n12 monthly payments of $65"), "SOFA SALE\nINTEREST-FREE\n12 monthly payments of $65");
  assert.equal(cleanUp("interest -f ree"), "interest-free");
  assert.equal(cleanUp("NO INT EREST"), "NO INTEREST");
  assert.equal(cleanUp("SIN INTERE SES"), "SIN INTERESES");
});

test("leaves other text alone when joining claims", () => {
  for (const text of ["Interest rate 30%\nFree delivery", "Interest\nfree delivery", "Con intereses de 40%", "interest-free"]) {
    assert.equal(cleanUp(text), text);
  }
});

test("a split claim read from a photo still triggers the warning", () => {
  const offer = parseAd(cleanUp("SOFA SALE\nINTEREST-F REE\n12 monthly payments of $65\nCash price $600"));
  assert.equal(offer.claims.noInterest, true);
});
