import { errorKey } from "@/lib/session";

type T = (key: string, values?: Record<string, string | number>) => string;

/** Translates an error raised by our database functions. NUMBERS_TAKEN lists the numbers with leading zeros. */
export function dbErrorMessage(t: T, error: { message?: string; details?: string | null } | null | undefined, digits?: number) {
  if (error?.message === "NUMBERS_TAKEN" && error.details) {
    const labels = error.details
      .split(",")
      .filter(Boolean)
      .map((n) => (digits ? n.trim().padStart(digits, "0") : n.trim()))
      .join(", ");
    return t("errors.numbersTakenList", { numbers: labels });
  }
  if (error?.message === "TOO_MANY_NUMBERS" && error.details) {
    return t("errors.tooManyNumbersMax", { max: error.details });
  }
  return t(errorKey(error?.message));
}
