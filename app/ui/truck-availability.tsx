"use client";

import {createContext, useContext, useEffect, useState, type ReactNode} from "react";
import {type RentalVehicleId, type TruckAvailability} from "@/lib/truck-rental";

const AvailabilityContext = createContext<TruckAvailability[] | null>(null);

export function TruckAvailabilityProvider({children}: {children: ReactNode}) {
  const [vehicles, setVehicles] = useState<TruckAvailability[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout>;
    let loading = false;
    async function refresh() {
      if (loading || controller.signal.aborted) return;
      loading = true;
      clearTimeout(timeout);
      const request = new AbortController();
      const abortRequest = () => request.abort();
      controller.signal.addEventListener("abort", abortRequest, {once: true});
      const deadline = setTimeout(abortRequest, 10_000);
      try {
        const response = await fetch("/api/camions/disponibilite", {cache: "no-store", signal: request.signal});
        if (!response.ok) throw new Error("Availability unavailable");
        const result = await response.json() as {vehicles: TruckAvailability[]; checkedAt: string};
        if (controller.signal.aborted) return;
        setVehicles(result.vehicles);
        const nextReturn = Math.min(...result.vehicles.flatMap(vehicle => vehicle.reservedUntil
          ? [Date.parse(vehicle.reservedUntil) - Date.parse(result.checkedAt)] : []));
        timeout = setTimeout(refresh, Math.min(60_000, Math.max(1_000, nextReturn + 100)));
      } catch {
        if (!controller.signal.aborted) {
          setVehicles(null);
          timeout = setTimeout(refresh, 60_000);
        }
      } finally {
        clearTimeout(deadline);
        controller.signal.removeEventListener("abort", abortRequest);
        loading = false;
      }
    }
    const resume = () => {if (document.visibilityState === "visible") void refresh();};
    void refresh();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    return () => {
      controller.abort();
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
    };
  }, []);
  return <AvailabilityContext.Provider value={vehicles}>{children}</AvailabilityContext.Provider>;
}

export function TruckAvailabilityBadge({vehicleId}: {vehicleId: RentalVehicleId}) {
  const availability = useContext(AvailabilityContext)?.find(vehicle => vehicle.vehicleId === vehicleId);
  const end = availability?.reservedUntil;
  const state = availability ? end ? "reserved" : "available" : "unknown";
  const label = availability
    ? end ? `Réservé jusqu’au ${new Intl.DateTimeFormat("fr-CH", {
      timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", year: "numeric",
    }).format(new Date(end))} à ${new Intl.DateTimeFormat("fr-CH", {
      timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit",
    }).format(new Date(end))}` : "Disponible"
    : "Disponibilité à confirmer";
  return <p className={`truck-availability ${state}`} role="status" aria-label={`Disponibilité : ${label}`}>
    <span className="truck-availability-dot" aria-hidden="true"/>{label}
  </p>;
}
