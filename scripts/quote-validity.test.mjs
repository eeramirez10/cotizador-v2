import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../src/modules/quotes/utils/quote-validity.ts", import.meta.url))],
  bundle: true, platform: "node", format: "esm", write: false,
});
const { getQuoteValidityRange, getQuoteValidityError, formatQuoteValidityDate, legacyQuoteValidityDate } =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

const now = new Date("2026-11-28T02:00:00Z");
const selection = { validUntil: "2026-11-27", captureMethod: "SYSTEM", originalQuoteDate: "" };

test("validity follows the Mexico City calendar, inclusive on both ends", () => {
  const { min, max } = getQuoteValidityRange(selection, now);
  assert.equal(min, "2026-11-27");
  assert.equal(max, "2027-05-26");
  for (const validUntil of [min, max]) assert.equal(getQuoteValidityError({ ...selection, validUntil }, true, now), undefined);
  for (const validUntil of ["", "2026-11-26", "2027-05-27", "2027-02-30"]) {
    assert.ok(getQuoteValidityError({ ...selection, validUntil }, false, now));
  }
});

test("a saved expired date can be retained in the draft but not used to generate", () => {
  const expired = { ...selection, validUntil: "2026-11-26" };
  assert.equal(getQuoteValidityError({ ...expired, savedValidity: expired }, false, now), undefined);
  assert.match(getQuoteValidityError({ ...expired, savedValidity: expired }, true, now), /vencida/);
  assert.match(getQuoteValidityError(expired, false, now), /entre hoy/);
});

test("historical Excel dates are independent of today and of the exchange rate", () => {
  const historical = { ...selection, captureMethod: "EXCEL_IMPORT", originalQuoteDate: "2025-09-20", validUntil: "2025-09-20" };
  assert.equal(getQuoteValidityError(historical, true, now), undefined);
  assert.match(getQuoteValidityError({ ...historical, originalQuoteDate: "2025-09-21", savedValidity: historical }, true, now), /fecha original/);
  assert.match(getQuoteValidityError({ ...historical, originalQuoteDate: "" }, true, now), /fecha original/);
});

test("PDF date labels do not shift days and old working drafts retain their chosen duration", () => {
  assert.equal(formatQuoteValidityDate("2026-11-27"), "27/11/2026");
  assert.equal(formatQuoteValidityDate("2028-02-29"), "29/02/2028");
  assert.equal(legacyQuoteValidityDate("2026-11-27", 0), "");
  assert.equal(legacyQuoteValidityDate("2026-12-31", 2), "2027-01-02");
});
