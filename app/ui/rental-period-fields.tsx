"use client";

type Props = {
  start?: string;
  end?: string;
  onStartChange?: (value: string) => void;
  onEndChange?: (value: string) => void;
};

export function RentalPeriodFields({start, end, onStartChange, onEndChange}: Props) {
  return <fieldset className="rental-period-fields">
    <legend>Période de location (facultatif)</legend>
    <div className="rental-period-grid">
      <label>Départ<input type="datetime-local" name="rentalStartsAt" step="60"
        value={start} onChange={onStartChange ? event => onStartChange(event.target.value) : undefined}/></label>
      <label>Retour<input type="datetime-local" name="rentalEndsAt" step="60" min={start || undefined}
        value={end} onChange={onEndChange ? event => onEndChange(event.target.value) : undefined}/></label>
    </div>
    <small>Dates et heures suisses. Vous pouvez laisser les deux champs vides.</small>
  </fieldset>;
}
