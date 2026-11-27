const MAX_VALIDITY_DAYS = 180;
const mexicoDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" });

type ValiditySelection = {
  validUntil: string;
  captureMethod: "SYSTEM" | "EXCEL_IMPORT";
  originalQuoteDate: string;
};

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function mexicoQuoteDate(now = new Date()): string {
  const parts = mexicoDate.formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

function addDays(base: string, days: number): string {
  const date = parseDateOnly(base);
  if (!date) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getQuoteValidityRange(selection: Pick<ValiditySelection, "captureMethod" | "originalQuoteDate">, now = new Date()) {
  const base = selection.captureMethod === "EXCEL_IMPORT" ? selection.originalQuoteDate : mexicoQuoteDate(now);
  const min = parseDateOnly(base) ? base : "";
  return { min, max: addDays(min, MAX_VALIDITY_DAYS) };
}

export function getQuoteValidityError(
  selection: ValiditySelection & { savedValidity?: ValiditySelection | null },
  submitting = false,
  now = new Date(),
): string | undefined {
  if (!parseDateOnly(selection.validUntil)) return "Selecciona una fecha de vigencia válida.";
  const imported = selection.captureMethod === "EXCEL_IMPORT";
  const { min, max } = getQuoteValidityRange(selection, now);
  if (!min) return "Indica la fecha original de la cotización importada.";
  const saved = selection.savedValidity;
  const unchanged = selection.validUntil === saved?.validUntil && selection.captureMethod === saved.captureMethod
    && (!imported || selection.originalQuoteDate === saved.originalQuoteDate);
  if (unchanged && submitting && !imported && selection.validUntil < min) {
    return "La cotización está vencida. Selecciona una nueva fecha de vigencia antes de generarla.";
  }
  if (!unchanged && (selection.validUntil < min || selection.validUntil > max)) {
    return imported
      ? "La vigencia debe estar entre la fecha original de la cotización y 180 días después."
      : "La vigencia debe estar entre hoy y 180 días después.";
  }
  return undefined;
}

export function legacyQuoteValidityDate(exchangeRateDate: string, validityDays?: number): string {
  return typeof validityDays === "number" && Number.isInteger(validityDays) && validityDays > 0 && validityDays <= MAX_VALIDITY_DAYS
    ? addDays(exchangeRateDate, validityDays) : "";
}

export function formatQuoteValidityDate(value: string): string {
  if (!parseDateOnly(value)) return "Sin fecha";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
