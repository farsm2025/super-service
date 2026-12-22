import {database} from "./db";
import {rentalPeriodInput,rentalVehicleId} from "./truck-rental";

import {quoteStatuses,type QuoteNote,type QuoteStatus,type QuoteSource,type QuoteEmailStatus,type QuoteConversionSummary} from "./quote-types";
type QuoteRow={id:string;first_name:string;last_name:string;phone:string;email:string;address:string;
 service:string;description:string;status:QuoteStatus;appointment_id:string|null;reminder_at:string|null;
 source:QuoteSource;internal_email_status:QuoteEmailStatus;customer_email_status:QuoteEmailStatus;
 created_at:string;updated_at:string;rental_starts_at:string|null;rental_ends_at:string|null};
type PhotoRow={id:string;quote_id:string;filename:string;caption:string;created_at:string};
function mapped(row:QuoteRow,photos:PhotoRow[]):QuoteNote{
  return {id:row.id,firstName:row.first_name,lastName:row.last_name,phone:row.phone,
    email:row.email,address:row.address,service:row.service,description:row.description,
    status:row.status,source:row.source,internalEmailStatus:row.internal_email_status,
    customerEmailStatus:row.customer_email_status,appointmentId:row.appointment_id,reminderAt:row.reminder_at,
    rentalStartsAt:row.rental_starts_at?new Date(row.rental_starts_at).toISOString():null,
    rentalEndsAt:row.rental_ends_at?new Date(row.rental_ends_at).toISOString():null,
    createdAt:row.created_at,updatedAt:row.updated_at,
    photos:photos.filter(p=>p.quote_id===row.id).map(p=>({
      id:p.id,filename:p.filename,caption:p.caption,createdAt:p.created_at
    }))};
}
const columns="id,first_name,last_name,phone,email,address,service,description,status,source,internal_email_status,customer_email_status,appointment_id,reminder_at,created_at,updated_at,rental_starts_at,rental_ends_at";
export async function listQuoteNotes():Promise<QuoteNote[]>{
  const sql=database();
  const notes=await sql.query(`SELECT ${columns} FROM quote_notes ORDER BY updated_at DESC LIMIT 500`,[]) as QuoteRow[];
  const photos=await sql.query("SELECT id,quote_id,filename,caption,created_at FROM quote_photos ORDER BY created_at",[]) as PhotoRow[];
  return notes.map(row=>mapped(row,photos));
}
export async function getQuoteNote(id:string):Promise<QuoteNote|null>{
  const sql=database();
  const notes=await sql.query(`SELECT ${columns} FROM quote_notes WHERE id=$1`,[id]) as QuoteRow[];
  if(!notes.length)return null;
  const photos=await sql.query("SELECT id,quote_id,filename,caption,created_at FROM quote_photos WHERE quote_id=$1 ORDER BY created_at",[id]) as PhotoRow[];
  return mapped(notes[0],photos);
}
export function noteInput(body:Record<string,unknown>){
  const field=(key:string,max:number)=>typeof body[key]==="string"?(body[key] as string).trim().slice(0,max):"";
  const status=field("status",30);
  const rawReminder=field("reminderAt",40);
  const parsedReminder=rawReminder?new Date(rawReminder):null;
  const reminderAt=parsedReminder&&!Number.isNaN(parsedReminder.getTime())?parsedReminder.toISOString():null;
  const rental = body.rentalStartsAt !== undefined || body.rentalEndsAt !== undefined
    ? rentalPeriodInput(field("service",100), body.rentalStartsAt, body.rentalEndsAt)
    : {rentalStartsAt:undefined,rentalEndsAt:undefined};
  return {firstName:field("firstName",100),lastName:field("lastName",100),
    phone:field("phone",50),email:field("email",180),address:field("address",300),
    service:field("service",100),description:field("description",12000),
    status:quoteStatuses.includes(status as QuoteStatus)?status as QuoteStatus:"a_traiter" as QuoteStatus,
    appointmentId:field("appointmentId",40)||null,reminderAt,...rental};
}
export async function createQuoteNote(input:ReturnType<typeof noteInput>,source:QuoteSource="manual"){
  const sql=database();
  const emailStatus:QuoteEmailStatus=source==="website"?"pending":"not_applicable";
  const rows=await sql.query(
    `INSERT INTO quote_notes(first_name,last_name,phone,email,address,service,description,status,reminder_at,source,internal_email_status,customer_email_status,rental_starts_at,rental_ends_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13) RETURNING id`,
    [input.firstName,input.lastName,input.phone,input.email,input.address,input.service,input.description,input.status,input.reminderAt,source,emailStatus,input.rentalStartsAt??null,input.rentalEndsAt??null]);
  return getQuoteNote(String(rows[0].id));
}
export async function updateQuoteNotificationStatus(id:string,status:{internalEmailStatus:Extract<QuoteEmailStatus,"accepted"|"failed">;customerEmailStatus:Extract<QuoteEmailStatus,"accepted"|"failed">}){
  const sql=database();
  await sql.query("UPDATE quote_notes SET internal_email_status=$2,customer_email_status=$3,updated_at=now() WHERE id=$1 AND source='website'",[id,status.internalEmailStatus,status.customerEmailStatus]);
}
export async function getQuoteConversionSummary():Promise<QuoteConversionSummary>{
  const sql=database();
  const rows=await sql.query(`SELECT
    (SELECT COUNT(*)::int FROM quote_notes WHERE source='website') AS website_quote_requests,
    (SELECT COUNT(*)::int FROM appointments WHERE source='client') AS website_appointment_requests,
    (SELECT COUNT(*)::int FROM appointments WHERE source='client' AND status='confirmed') AS website_confirmed_appointments,
    (SELECT COUNT(*)::int FROM quote_notes WHERE source='website' AND appointment_id IS NOT NULL) AS quote_linked_appointments,
    (SELECT COUNT(*)::int FROM quote_notes WHERE source='website' AND (internal_email_status IN ('pending','failed') OR customer_email_status IN ('pending','failed'))) AS notification_follow_up`,[]) as Array<{website_quote_requests:number;website_appointment_requests:number;website_confirmed_appointments:number;quote_linked_appointments:number;notification_follow_up:number}>;
  const row=rows[0];
  return {websiteQuoteRequests:Number(row?.website_quote_requests||0),websiteAppointmentRequests:Number(row?.website_appointment_requests||0),websiteConfirmedAppointments:Number(row?.website_confirmed_appointments||0),quoteLinkedAppointments:Number(row?.quote_linked_appointments||0),notificationFollowUp:Number(row?.notification_follow_up||0)};
}
export async function updateQuoteNote(id:string,input:ReturnType<typeof noteInput>){
  const sql=database();
  const preserveRental = rentalVehicleId(input.service) !== null && input.rentalStartsAt === undefined;
  const rows=await sql.query(
    `UPDATE quote_notes SET first_name=$2,last_name=$3,phone=$4,email=$5,address=$6,
     service=$7,description=$8,status=$9,reminder_at=$10,
     rental_starts_at=CASE WHEN $13 THEN rental_starts_at ELSE $11::timestamptz END,
     rental_ends_at=CASE WHEN $13 THEN rental_ends_at ELSE $12::timestamptz END,updated_at=now()
     WHERE id=$1 RETURNING id`,
     [id,input.firstName,input.lastName,input.phone,input.email,input.address,input.service,
      input.description,input.status,input.reminderAt,input.rentalStartsAt??null,input.rentalEndsAt??null,preserveRental]);
  return rows.length?getQuoteNote(id):null;
}
export async function linkQuoteAppointment(id:string,appointmentId:string|null){
  const sql=database();
  if(appointmentId){
    const matches=await sql.query(`SELECT q.phone AS quote_phone,q.email AS quote_email,a.customer_phone,a.customer_email
      FROM quote_notes q JOIN appointments a ON a.id=$2 WHERE q.id=$1 LIMIT 1`,[id,appointmentId]) as Array<{quote_phone:string|null;quote_email:string|null;customer_phone:string|null;customer_email:string|null}>;
    if(!matches.length)return null;
    const row=matches[0];
    const digits=(value:string|null|undefined)=>(value||"").replace(/\D/g,"");
    const samePhone=digits(row.quote_phone)===digits(row.customer_phone)&&digits(row.quote_phone).length>=7;
    const quoteEmail=(row.quote_email||"").trim().toLowerCase(); 
    const customerEmail=(row.customer_email||"").trim().toLowerCase(); 
    const sameEmail=Boolean(quoteEmail)&&quoteEmail===customerEmail;
    if(!samePhone&&!sameEmail)throw new Error("Le rendez-vous ne correspond pas au téléphone ou à l’e-mail de cette fiche.");
    const alreadyLinked=await sql.query("SELECT 1 FROM quote_notes WHERE appointment_id=$1 AND id<>$2 LIMIT 1",[appointmentId,id]);
    if(alreadyLinked.length)throw new Error("Ce rendez-vous est déjà associé à une autre fiche de devis.");
  }
  const rows=await sql.query("UPDATE quote_notes SET appointment_id=$2,updated_at=now() WHERE id=$1 RETURNING id",[id,appointmentId]);
  return rows.length?getQuoteNote(id):null;
}
export async function getPhotoRecord(photoId:string){
  const sql=database();
  const rows=await sql.query("SELECT id,quote_id,filename,caption,mime_type FROM quote_photos WHERE id=$1",[photoId]) as Array<{id:string;quote_id:string;filename:string;caption:string;mime_type:string}>;
  return rows[0]||null;
}
export async function readQuotePhoto(photoId:string){
  const sql=database();
  const rows=await sql.query("SELECT encode(photo_data,'base64') AS base64,mime_type FROM quote_photos WHERE id=$1",[photoId]) as Array<{base64:string;mime_type:string}>;
  return rows[0]||null;
}
export async function addQuotePhoto(quoteId:string,data:ArrayBuffer,mimeType:string,filename:string){
  const sql=database();
  // A deliberately strict shared limit guards the existing Neon calendar project.
  if(data.byteLength===0||data.byteLength>450_000)throw new Error("Photo compressée trop volumineuse (450 Ko maximum)");
  const base64=Buffer.from(data).toString("base64");
  const rows=await sql.query(`INSERT INTO quote_photos(quote_id,photo_data,mime_type,filename)
    SELECT $1,decode($2,'base64'),$3,$4
    WHERE (SELECT count(*) FROM quote_photos WHERE quote_id=$1)<15
      AND (SELECT coalesce(sum(octet_length(photo_data)),0) FROM quote_photos)+$5 <= 60000000
      AND EXISTS(SELECT 1 FROM quote_notes WHERE id=$1)
    RETURNING id`,[quoteId,base64,mimeType,filename.slice(0,180),data.byteLength]);
  if(!rows.length)throw new Error("Limite de 15 photos par fiche ou 60 Mo pour le carnet atteinte");
  return String(rows[0].id);
}
export async function updateQuotePhotoCaption(id:string,caption:string){
  const sql=database();
  const rows=await sql.query("UPDATE quote_photos SET caption=$2 WHERE id=$1 RETURNING id",[id,caption.slice(0,200)]);
  return rows.length>0;
}

/** Supprime uniquement la fiche de devis ; la contrainte ON DELETE CASCADE retire ses photos.
 * Le rendez-vous référencé reste dans appointments. */
export async function deleteQuoteNote(id:string){
  const sql=database();
  const rows=await sql.query("DELETE FROM quote_notes WHERE id=$1 RETURNING id",[id]);
  return rows.length>0;
}
