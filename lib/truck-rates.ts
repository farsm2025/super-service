/** Tarifs publics de location Super-Service (hors chauffeur).
 * Mis à jour le 30 novembre 2026. Source de vérité partagée par la page et le blog.
 * Conditions conservées : demi-journée 6 h / 300 km, journée 12 h / 600 km.
 */
export const truckRates={
  iveco:{halfDay:75,fullDay:150},
  citroen:{halfDay:85,fullDay:170},
  renault:{halfDay:85,fullDay:170},
  ford:{halfDay:85,fullDay:170},
} as const;

export type TruckRateVehicle=keyof typeof truckRates;

export function formatTruckRate(amount:number){
  return `CHF ${amount}.–`;
}
