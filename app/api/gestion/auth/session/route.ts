import {NextResponse} from "next/server";
import {getAdminSession} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = {"Cache-Control": "private, no-store"};
  try {
    const authenticated = Boolean(await getAdminSession());
    return NextResponse.json({authenticated}, {status: authenticated ? 200 : 401, headers});
  } catch (error) {
    console.error("Admin session verification unavailable", error);
    return NextResponse.json({error: "Vérification indisponible"}, {status: 503, headers});
  }
}
