export type CheckoutLocation = {
  latitude: number;
  longitude: number;
  accuracyM: number;
};

export function isValidCheckoutLocation(
  consented: boolean,
  latitude: number,
  longitude: number,
  accuracyM: number
): boolean {
  return consented &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Number.isFinite(accuracyM) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180 &&
    accuracyM > 0 && accuracyM <= 1000;
}
