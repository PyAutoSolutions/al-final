import test from "node:test";
import assert from "node:assert/strict";
import { parseAd, parseNumber } from "../src/parser.js";

// Each case: the ad, and the fields that must come out of it.
// Fields not listed must be null, so inventing a number also fails.
const ADS = [
  ["$199 semanales por 104 semanas, de contado $8,999", { payment: 199, frequency: "weekly", count: 104, cash: 8999 }],
  ["Pantalla 55 pulgadas 4K. De contado $8,999 o llévatela con $199 a la semana x 104 semanas", { payment: 199, frequency: "weekly", count: 104, cash: 8999 }],
  ["¡Llévatela por solo $349 a la quincena! 24 quincenas. Precio de contado $5,499. Enganche $500", { payment: 349, frequency: "quincenal", count: 24, cash: 5499, down: 500 }],
  ["12 MSI de $1,250. Precio: $15,000", { payment: 1250, frequency: "monthly", count: 12, cash: 15000 }],
  ["12 meses sin intereses de $1,400, contado $15,000", { payment: 1400, frequency: "monthly", count: 12, cash: 15000 }],
  ["18 pagos quincenales de $450. Precio de contado: $5,900", { payment: 450, frequency: "quincenal", count: 18, cash: 5900 }],
  ["Refrigerador: antes $12,999, ahora $9,999. 52 pagos semanales de $299 sin enganche", { payment: 299, frequency: "weekly", count: 52, cash: 9999 }],
  ["Moto: contado $24,999\nEnganche: $2,500\nPagos de $389 semanales\nPlazo: 2 años", { payment: 389, frequency: "weekly", count: 104, cash: 24999, down: 2500 }],
  ["pagos semanales de 199 durante 100 semanas, contado 8999", { payment: 199, frequency: "weekly", count: 100, cash: 8999 }],
  ["Celular $6,000 pesos de contado, 12 mensualidades de $720 y $300 de comisión por apertura", { payment: 720, frequency: "monthly", count: 12, cash: 6000, fees: 300 }],
  ["Lavadora $7,500 de contado. 52 semanas de $210 más seguro de $15 semanales", { payment: 210, frequency: "weekly", count: 52, cash: 7500, extraPerPayment: 15 }],
  ["$300 semanales a 6 meses", { payment: 300, frequency: "weekly", count: 26 }],
  ["Garantía de 12 meses. $150 semanales por 40 semanas. Contado $4,200", { payment: 150, frequency: "weekly", count: 40, cash: 4200 }],
  ["Only $29.99/week for 78 weeks. Cash price $999", { payment: 29.99, frequency: "weekly", count: 78, cash: 999 }],
  ["24 monthly payments of $89, $199 down. Retail price $1,499", { payment: 89, frequency: "monthly", count: 24, cash: 1499, down: 199 }],
  ["Sofa: was $1,299, now $899. Pay $25 weekly for 60 weeks, no down payment", { payment: 25, frequency: "weekly", count: 60, cash: 899 }],
  ["Laptop $1,200 cash or $75 every two weeks for 1 year", { payment: 75, frequency: "biweekly", count: 26, cash: 1200 }],
  ["36 payments of $45 per month. 1-year warranty. $30 processing fee. Price: $1,100", { payment: 45, frequency: "monthly", count: 36, cash: 1100, fees: 30 }],
  ["4 interest-free payments of $25. Price $100", { payment: 25, count: 4, cash: 100 }],
  ["Bicicleta 12 x $450 al mes, contado $4,300", { payment: 450, frequency: "monthly", count: 12, cash: 4300 }],
  ["iPhone $14,999 de contado o 24 pagos de $899", { payment: 899, count: 24, cash: 14999 }],
  ["$1,200 MXN mensuales por 18 meses, enganche del 10%, precio $18,000", { payment: 1200, frequency: "monthly", count: 18, cash: 18000, down: 1800 }],
  ["iPhone 17 de $19,999 a 18 MSI de $1,111.05", { payment: 1111.05, frequency: "monthly", count: 18, cash: 19999 }],
  ["PS5 $10,499 a 6 meses sin intereses", { payment: 1749.83, frequency: "monthly", count: 6, cash: 10499 }],
  ["Crédito $5,000 a 12 meses", { frequency: "monthly", count: 12, cash: 5000 }],
  ["$149 a 40 semanas. Contado $4,200", { payment: 149, frequency: "weekly", count: 40, cash: 4200 }],
  ["Pagos de $1,250.50 mensuales durante 1 año y medio, contado $15,000", { payment: 1250.5, frequency: "monthly", count: 18, cash: 15000 }],
  ["$210 quincenales por dos años, de contado $6,400", { payment: 210, frequency: "quincenal", count: 48, cash: 6400 }],
  ["TV $900 cash or $60 a month for one year and a half", { payment: 60, frequency: "monthly", count: 18, cash: 900 }],
  ["$50 semanales por 99 años", { payment: 50, frequency: "weekly", count: 520 }],
  ["Colchón $3,499 de contado o 13 pagos de $339 catorcenales", { payment: 339, frequency: "biweekly", count: 13, cash: 3499 }],
  ["Tel. 55 1234 5678. Tablet $2,999 contado, $69 semanales 60 semanas", { payment: 69, frequency: "weekly", count: 60, cash: 2999 }],
  ["Hola, ¿a qué hora abren?", {}],
  ["", {}],
];

for (const [ad, expected] of ADS) {
  test(ad.replace(/\n/g, " / ") || "(empty text)", () => {
    const blank = { cash: null, payment: null, count: null, frequency: null, down: null, fees: null, extraPerPayment: null };
    assert.deepEqual(parseAd(ad).offer, { ...blank, ...expected });
  });
}

test("numbers with commas, dots and cents", () => {
  assert.equal(parseNumber("8,999"), 8999);
  assert.equal(parseNumber("8,999.50"), 8999.5);
  assert.equal(parseNumber("1.250"), 1250);
  assert.equal(parseNumber("29.99"), 29.99);
  assert.equal(parseNumber("1,234,567"), 1234567);
});

test("an unlabeled price is used but marked as a guess", () => {
  const { offer, guessed } = parseAd("Tele nueva $8,999 y $199 semanales por 104 semanas");
  assert.equal(offer.cash, 8999);
  assert.deepEqual(guessed, ["cash"]);
});

test("reads the claims made by the ad", () => {
  assert.equal(parseAd("12 meses sin intereses de $100").claims.noInterest, true);
  assert.equal(parseAd("$100 mensuales por 12 meses").claims.noInterest, false);
  assert.deepEqual(parseAd("CAT promedio 45.5% sin IVA").claims.statedRate, { type: "cat", value: 0.455 });
  assert.deepEqual(parseAd("19.9% APR").claims.statedRate, { type: "apr", value: 0.199 });
  assert.equal(parseAd("$100 mensuales por 12 meses, total a pagar $1,200").claims.statedTotal, 1200);
});

test("highlighted pieces point at the right part of the original text", () => {
  const ad = "Edición ñandú: $199 semanales por 104 semanas, contado $8,999";
  const pieces = Object.fromEntries(parseAd(ad).spans.map((x) => [x.field, ad.slice(x.start, x.end)]));
  assert.deepEqual(pieces, { payment: "$199", count: "104 semanas", cash: "$8,999" });
});
