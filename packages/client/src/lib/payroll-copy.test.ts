import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "./i18n";
import { payrollError, PayrollValidationError } from "./payroll-copy";

vi.mock("./i18n", () => ({
  default: { language: "es", resolvedLanguage: "es", exists: vi.fn(), t: vi.fn() },
}));

describe("Payroll error message provenance", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    i18n.language = "es";
    i18n.resolvedLanguage = "es";
    vi.mocked(i18n.exists).mockReturnValue(false);
  });

  it("preserves an already-translated application validation message", () => {
    const message = "Introduce la razón social del empleador para los recibos de nómina.";
    expect(payrollError(new PayrollValidationError(message), "No se pudo crear la nómina")).toBe(
      message,
    );
    expect(i18n.exists).not.toHaveBeenCalled();
  });

  it("does not mistake an arbitrary client error for trusted translated validation", () => {
    expect(payrollError(new Error("Internal transport failure"), "Error localizado")).toBe(
      "Error localizado",
    );
  });

  it("keeps the localized fallback for unknown service errors", () => {
    const error = {
      response: { data: { error: { message: "Internal English service failure" } } },
    };
    expect(payrollError(error, "Error localizado")).toBe("Error localizado");
  });

  it("still translates known service messages", () => {
    vi.mocked(i18n.exists).mockReturnValue(true);
    vi.mocked(i18n.t).mockReturnValue("Traducción del servicio");
    const error = { response: { data: { error: { message: "Known service error" } } } };
    expect(payrollError(error, "Error localizado")).toBe("Traducción del servicio");
  });

  it("uses the fallback for an empty local validation message", () => {
    expect(payrollError(new PayrollValidationError(""), "Error localizado")).toBe(
      "Error localizado",
    );
  });

  it("retains the original service explanation in English", () => {
    i18n.resolvedLanguage = "en";
    expect(payrollError(new Error("Original explanation"), "Fallback")).toBe(
      "Original explanation",
    );
  });
});
