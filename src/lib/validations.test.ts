import { VALIDATION_MESSAGES, validateRequired } from "@/lib/validations";

describe("validations", () => {
  it("valida campo obrigatorio", () => {
    expect(validateRequired("algo")).toBeNull();
    expect(validateRequired("   ")).toBe(VALIDATION_MESSAGES.required);
    expect(validateRequired("")).toBe(VALIDATION_MESSAGES.required);
  });
});
