import {NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {database} from "@/lib/db";
import {isIsoDate} from "@/lib/validation";
import {rateLimit} from "@/lib/rate-limit";

export const dynamic="force-dynamic";
export const runtime="nodejs";

function authorized(request:Request){
  const expected=process.env.REPORTING_API_TOKEN;
  const supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";
  if(!expected||!supplied)return false;
  const expectedBytes=Buffer.from(expected);
  const suppliedBytes=Buffer.from(supplied);
  return expectedBytes.length===suppliedBytes.length&&timingSafeEqual(expectedBytes,suppliedBytes);
}

export async function GET(request:Request){
  if(!process.env.REPORTING_API_TOKEN){
    return NextResponse.json({error:"Service non configuré"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
  if(!authorized(request)){
    return NextResponse.json({error:"Non autorisé"},{status:401,headers:{"Cache-Control":"no-store"}});
  }
  if(!rateLimit(request,"weekly-report-conversions",60,60*60*1000)){
    return NextResponse.json({error:"Trop de requêtes"},{status:429,headers:{"Cache-Control":"no-store"}});
  }

  const url=new URL(request.url);
  const from=url.searchParams.get("from")||"";
  const to=url.searchParams.get("to")||"";
  if(!isIsoDate(from)||!isIsoDate(to)||from>to){
    return NextResponse.json({error:"Période invalide"},{status:400,headers:{"Cache-Control":"no-store"}});
  }

  try{
    const sql=database();
    const rows=await sql.query(`SELECT
      (SELECT COUNT(*)::int FROM quote_notes
        WHERE source='website'
          AND created_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Zurich')
          AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Europe/Zurich')) AS website_quote_requests,
      (SELECT COUNT(*)::int FROM appointments
        WHERE source='client'
          AND created_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Zurich')
          AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Europe/Zurich')) AS website_appointment_requests,
      (SELECT COUNT(DISTINCT a.id)::int FROM appointment_history h
        JOIN appointments a ON a.id=h.appointment_id
        WHERE a.source='client' AND h.new_status='confirmed'
          AND h.created_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Zurich')
          AND h.created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Europe/Zurich')) AS website_confirmations,
      (SELECT COUNT(*)::int FROM quote_notes
        WHERE source='website' AND appointment_id IS NOT NULL
          AND created_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Zurich')
          AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Europe/Zurich')) AS website_quotes_linked,
      (SELECT COUNT(*)::int FROM quote_notes
        WHERE source='website'
          AND (internal_email_status IN ('pending','failed') OR customer_email_status IN ('pending','failed'))) AS email_follow_up_open`,
      [from,to]) as Array<Record<string,number>>;
    const row=rows[0]||{};
    return NextResponse.json({
      from,to,
      websiteQuoteRequests:Number(row.website_quote_requests||0),
      websiteAppointmentRequests:Number(row.website_appointment_requests||0),
      websiteConfirmedAppointments:Number(row.website_confirmations||0),
      websiteQuotesLinked:Number(row.website_quotes_linked||0),
      emailFollowUpOpen:Number(row.email_follow_up_open||0)
    },{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    console.error("Weekly report conversion aggregate failed",error);
    return NextResponse.json({error:"Lecture des indicateurs impossible"},{status:500,headers:{"Cache-Control":"no-store"}});
  }
}
