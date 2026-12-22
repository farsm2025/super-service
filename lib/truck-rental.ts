import {zurichDateTimeToIso} from "./validation";

export const rentalVehicles = [
  {id: "iveco", label: "Iveco Daily 17 m³"},
  {id: "citroen", label: "Citroën Jumper 20 m³"},
  {id: "renault", label: "Renault Maxity 20 m³"},
  {id: "ford", label: "Ford Transit 20 m³"},
] as const;

export type RentalVehicleId = typeof rentalVehicles[number]["id"];
export const rentalServices = rentalVehicles.flatMap(vehicle => [
  {vehicleId: vehicle.id, label: `Location ${vehicle.label} sans chauffeur`},
  {vehicleId: vehicle.id, label: `Location ${vehicle.label} avec chauffeur`},
]);

export function rentalVehicleId(service: string): RentalVehicleId | null {
  return rentalServices.find(option => option.label === service)?.vehicleId ?? null;
}

export class RentalPeriodError extends Error {}

export function rentalLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date).replace(" ", "T");
}

function rentalInstant(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new RentalPeriodError("Choisissez une date et une heure de location valides.");
  }
  try {
    const iso = zurichDateTimeToIso(value);
    // Reject impossible calendar dates and the missing hour at the spring clock change.
    if (rentalLocalInput(iso) !== value) throw new Error("Invalid local time");
    return iso;
  } catch {
    throw new RentalPeriodError("Choisissez une date et une heure de location valides (heure suisse).");
  }
}

export function rentalPeriodInput(service: string, start: unknown, end: unknown) {
  if (!rentalVehicleId(service) || (!start && !end)) {
    return {rentalStartsAt: null, rentalEndsAt: null};
  }
  if (!start || !end) {
    throw new RentalPeriodError("Renseignez le départ et le retour, ou laissez les deux champs vides.");
  }
  const rentalStartsAt = rentalInstant(start);
  const rentalEndsAt = rentalInstant(end);
  if (rentalEndsAt <= rentalStartsAt) {
    throw new RentalPeriodError("Le retour doit être après le départ.");
  }
  return {rentalStartsAt, rentalEndsAt};
}

export function rentalPeriodLabel(start: string | null | undefined, end: string | null | undefined) {
  if (!start || !end) return "";
  const formatter = new Intl.DateTimeFormat("fr-CH", {
    timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short",
  });
  return `Départ : ${formatter.format(new Date(start))} — Retour : ${formatter.format(new Date(end))}`;
}

type RentalBooking = {
  requestType: string;
  status: string;
  rentalStartsAt: string | null;
  rentalEndsAt: string | null;
};
export type TruckAvailability = {vehicleId: RentalVehicleId; reservedUntil: string | null};

export function truckAvailability(bookings: RentalBooking[], now: number): TruckAvailability[] {
  return rentalVehicles.map(vehicle => {
    const periods = bookings
      .filter(booking => ["confirmed", "modified"].includes(booking.status)
        && rentalVehicleId(booking.requestType) === vehicle.id)
      .map(booking => ({
        start: booking.rentalStartsAt ? Date.parse(booking.rentalStartsAt) : NaN,
        end: booking.rentalEndsAt ? Date.parse(booking.rentalEndsAt) : NaN,
      }))
      .filter(period => Number.isFinite(period.start) && Number.isFinite(period.end)
        && period.start < period.end && period.end > now)
      .sort((a, b) => a.start - b.start);
    let reservedUntil: number | null = null;
    for (const period of periods) {
      if (period.start > (reservedUntil ?? now)) break;
      reservedUntil = Math.max(reservedUntil ?? now, period.end);
    }
    return {vehicleId: vehicle.id, reservedUntil: reservedUntil === null ? null : new Date(reservedUntil).toISOString()};
  });
}
