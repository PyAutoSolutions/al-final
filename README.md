# Al Final

What buying on credit really costs. Paste an installment ad, or take a photo of it, and get the total cost, the yearly rate and a payment-by-payment analysis.

*Pegue un anuncio de pagos, o tómele una foto, y obtenga el costo total, la tasa anual y un análisis pago por pago. La app está en español e inglés.*

`index.html` is a scrolling story that explains the problem with one sample ad. It includes a game ("Which one is cheaper?"), a 3D simulator where every payment is a coin, and a 3D table with objects you can pick up. `app.html` is the tool.

Built for Syntax Hacks 2026, during the event window (December 14, 2026 to January 17, 2027).

## What it does

| Section | What you get |
| --- | --- |
| Input | Reads ads in Spanish or English, as text or from a photo, and highlights what it understood. If something is missing it asks, and never makes up a number |
| Result | Total, extra over the cash price, effective and nominal yearly rate, cost per $100, which facts the ad leaves out, and questions to ask before signing |
| Contradictions | Warns when an "interest-free" claim, a stated rate or a stated total doesn't match the ad's own numbers |
| Amortization | Interactive chart and full table of cost, debt and balance for every payment, with CSV export |
| Scenarios | Paying extra, paying off early, another rate, other terms, saving instead, and the cost in today's money |
| Calendar | Every payment date, exported to your calendar with reminders |
| Budget | Share of your income and hours of work the purchase takes |
| Compare | Saved offers side by side, marking the lowest cost, rate and monthly payment |
| Read aloud | The result spoken by the device's own voice |
| Report | A formal report to print or save as PDF, and a link that carries the offer |

It works offline after the first visit. The photo reader (about 12 MB) is saved the first time you use it. On Android, once installed, you can share an ad to it from another app.

## Run it

You need Python 3 to serve the files and Node 20 or later for the tests. There is nothing to install and no API key.

```bash
npm start      # then open http://localhost:8080
npm test
```

## How it works

| File | Job |
| --- | --- |
| `src/parser.js` | Finds each amount in the ad and uses the closest words to decide what it is |
| `src/finance.js` | Totals and the yearly rate |
| `src/plan.js` | Amortization, scenarios, dates, calendar file, budget, links and CSV |
| `src/warnings.js` | Compares what the ad claims with what its numbers give |
| `src/ocr.js` | Prepares a photo and reads its text with Tesseract |
| `src/charts.js` | The two charts, drawn as SVG |
| `src/engraving.js` | The banknote-style drawing, generated from the offer's own numbers |
| `src/i18n.js` | All texts in Spanish and English |
| `src/app.js` | Connects everything to the page |
| `story/story.js` | The scroll animations of the story |
| `story/play.js` | The game and the simulator, with totals computed by `finance.js` and `plan.js` |
| `story/stage.js` | What the 3D scenes share: table, light, turning, and lowering quality on slow devices |
| `story/tower.js`, `story/desk.js` | The coin piles and the table to touch, loaded only when they are near |
| `sw.js` | Saves the app for offline use |

**The rate.** We look for the rate `r` per period where the payments, valued today, equal the amount lent:

```
amount lent = payment × (1 − (1 + r)^−n) / r
```

There is no direct formula for `r`, so `finance.js` finds it by bisection: try the middle of a range, keep the half that contains the answer, repeat. The effective yearly rate is `(1 + r)^(payments per year) − 1`.

**Checks in the tests.** The amortization ends at zero, the cost of all payments equals the extra in the result, and re-pricing an offer at its own rate gives back its own payment.

## Accessibility and safety

- With "reduce motion" on the device, or with the button on the first screen, everything is shown without animation.
- Without WebGL, or with data saver on, pictures take the place of the 3D scenes.
- Sound only plays after a touch and can be turned off.
- `vercel.json` sets a strict content security policy. There are no keys, accounts or trackers.

## Limits

- The parser follows rules, so unusual wording or a blurry photo can confuse it. That is why every number is shown and can be corrected.
- The rate is an estimate. It is not the official CAT or APR, which can treat taxes and fees differently.
- Scenarios assume interest is charged on the balance. The contract may say otherwise.
- It is not financial or legal advice.

## What we did not create

- **Claude (Anthropic), an AI assistant:** proposed the idea and wrote the code, tests, texts and visual design, directed by Gabriel.
- **Tesseract.js 7** (Apache 2.0) and the Spanish and English **Tesseract** language data: read the text in photos. In `vendor/tesseract/`.
- **Bodoni Moda** and **IBM Plex Sans** fonts, plus **Bowlby One** in the story (SIL Open Font License), packaged by Fontsource. In `fonts/`.
- **GSAP 3 and ScrollTrigger** (GSAP standard no-charge license): scroll animations. **Three.js** (MIT): the 3D table. In `vendor/`.
- **Poly Haven** (CC0): HDRIs for light, and the scanned "Wood Table Worn" and "Painted Plaster Wall" textures. **ambientCG** (CC0): the scanned "Metal035" texture.
- **Blender 5.3** was used to model the objects and render the pictures. They are not photographs.

The full list is in `CREDITS.md`.

No frameworks, templates or external services are used. Playwright was used during development to check the page in a browser; it is not part of the project.

## License

MIT for the code. Third-party files keep their own licenses.
