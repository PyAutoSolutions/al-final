// Reads the text of a photo with Tesseract, on this device.
// The files (about 8 MB) are only downloaded the first time it is used.
const BASE = new URL("../vendor/tesseract/", import.meta.url).href;
let current = null; // { language, worker }
let report = () => {};

// Bigger letters, no color and more contrast help the reader.
async function prepare(file) {
  const image = await createImageBitmap(file);
  const longest = Math.max(image.width, image.height);
  const scale = Math.min(3, Math.max(0.2, 1800 / longest));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  let low = 255;
  let high = 0;
  for (let i = 0; i < px.length; i += 4) {
    const gray = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    px[i] = gray;
    if (gray < low) low = gray;
    if (gray > high) high = gray;
  }
  const stretch = 255 / Math.max(1, high - low);
  for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = (px[i] - low) * stretch;
  ctx.putImageData(data, 0, 0);
  return canvas;
}

// In big letters the reader sometimes adds a space: "INTEREST-F REE". Only
// these phrases are joined again, so the rest of the ad is never changed.
const CLAIMS = ["interest-free", "no interest", "sin intereses"];

function joinClaims(text) {
  for (const claim of CLAIMS) {
    const withSpaces = new RegExp("\\b" + claim.split("").join(" ?") + "\\b", "gi");
    text = text.replace(withSpaces, (found) => {
      if (found.toLowerCase() === claim) return found;
      return found === found.toUpperCase() ? claim.toUpperCase() : claim;
    });
  }
  return text;
}

// Fixes the mistakes that matter here: a "$" read as "S", "$ 199" and split claims.
export function cleanUp(text) {
  return joinClaims(text)
    .replace(/(^|[\s(])[S§](?=\s?\d)/gm, "$1$")
    .replace(/\$\s+(?=\d)/g, "$")
    .replace(/(\d)\s+,\s*(?=\d{3}\b)/g, "$1,")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export async function readPhoto(file, language, onProgress) {
  report = onProgress || (() => {});
  const canvas = await prepare(file);
  if (!current || current.language !== language) {
    if (current) await current.worker.terminate();
    current = null;
    const { default: Tesseract } = await import(BASE + "tesseract.esm.min.js");
    const worker = await Tesseract.createWorker(language, 1, {
      workerPath: BASE + "worker.min.js",
      corePath: BASE + "tesseract-core-simd-lstm.wasm.js",
      langPath: BASE.replace(/\/$/, ""),
      gzip: false,
      workerBlobURL: false,
      logger: (m) => report(m.status === "recognizing text" ? 0.4 + m.progress * 0.6 : m.progress * 0.4),
    });
    current = { language, worker };
  }
  const { data } = await current.worker.recognize(canvas);
  return cleanUp(data.text);
}
