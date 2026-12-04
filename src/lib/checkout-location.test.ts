import { describe, expect, it } from "vitest";
import { isValidCheckoutLocation } from "./checkout-location";

describe("isValidCheckoutLocation", () => {
  it("accepts a consented GPS fix within coordinate and accuracy limits", () => {
    expect(isValidCheckoutLocation(true, 33.7681, 72.3607, 24)).toBe(true);
  });

  it("rejects missing consent", () => {
    expect(isValidCheckoutLocation(false, 33.7681, 72.3607, 24)).toBe(false);
  });

  it.each([
    [91, 72, 20],
    [33, 181, 20],
    [33, 72, 0],
    [33, 72, 1001],
    [Number.NaN, 72, 20],
    [33, Number.POSITIVE_INFINITY, 20],
  ])("rejects invalid GPS values %s", (latitude, longitude, accuracy) => {
    expect(isValidCheckoutLocation(true, latitude, longitude, accuracy)).toBe(false);
  });
});
