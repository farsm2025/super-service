import {NextResponse} from "next/server";
import {database} from "@/lib/db";
import {truckAvailability} from "@/lib/truck-rental";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = {"Cache-Control": "no-store"};
  try {
    const rows = await database().query(`
      SELECT request_type, status, rental_starts_at, rental_ends_at
      FROM appointments
      WHERE status IN ('confirmed', 'modified')
        AND rental_starts_at IS NOT NULL AND rental_ends_at > now()
      ORDER BY rental_starts_at
    `, []) as Array<{request_type: string; status: string; rental_starts_at: string; rental_ends_at: string}>;
    const checkedAt = new Date();
    const vehicles = truckAvailability(rows.map(row => ({
      requestType: row.request_type, status: row.status,
      rentalStartsAt: new Date(row.rental_starts_at).toISOString(),
      rentalEndsAt: new Date(row.rental_ends_at).toISOString(),
    })), checkedAt.getTime());
    return NextResponse.json({vehicles, checkedAt: checkedAt.toISOString()}, {headers});
  } catch (error) {
    console.error("Truck availability unavailable", error);
    return NextResponse.json({error: "Disponibilité temporairement indisponible."}, {status: 503, headers});
  }
}
