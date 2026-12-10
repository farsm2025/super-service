import {NextResponse} from "next/server";
import {getAdminSession} from "@/lib/admin-auth";
import {database} from "@/lib/db";
import {sendHoursReport} from "@/lib/hours-email";
import {generateHoursPdf,type HourPdfLine} from "@/lib/hours-pdf";

export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const emailRegex=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function error(message:string,status=400){return NextResponse.json({error:message},{status})}
function validDate(value:unknown):value is string{
  if(typeof value!=="string"||!datePattern.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;
}
function validUuid(v:unknown):v is string{return typeof v==="string"&&uuid.test(v)}
function entryInput(body:Record<string,unknown>){
  const date=body.date,description=typeof body.description==="string"?body.description.trim():"";
  const hours=Number(body.hours),amount=Number(body.amount);
  if(!validDate(date)||!description||description.length>1000||!Number.isFinite(hours)||hours<=0||hours>24||Math.abs(hours*100-Math.round(hours*100))>0.00001||!Number.isFinite(amount)||amount<0||amount>1000000||Math.abs(amount*100-Math.round(amount*100))>0.00001)throw Error("Vérifiez la date, la description, les heures (max. 24) et le montant en CHF.");
  return {date,description,hours,amountCents:Math.round(amount*100)};
}
export async function GET(request:Request){
  if(!await getAdminSession())return error("Non autorisé",401);
  try{
    const sql=database();
    const url=new URL(request.url);
    if(url.searchParams.get("globalReport")==="1"){
      const rows=await sql.query(`SELECT p.id,p.first_name,p.last_name,p.archived_at,
        (SELECT to_char(s.cutoff_date,'YYYY-MM-DD') FROM work_statements s WHERE s.person_id=p.id ORDER BY s.created_at DESC,s.id DESC LIMIT 1) AS last_close,
        to_char(e.work_date,'YYYY-MM-DD') AS date,e.description,e.hours::float8 AS hours,e.amount_cents AS "amountCents"
        FROM work_entries e JOIN work_people p ON p.id=e.person_id WHERE e.statement_id IS NULL
        ORDER BY p.last_name,p.first_name,p.id,e.work_date,e.id`,[]);
      const groups=new Map<string,{name:string;last:string|null;lines:HourPdfLine[]}>();
      for(const row of rows){
        const id=String(row.id);
        if(!groups.has(id))groups.set(id,{name:row.first_name+" "+row.last_name+(row.archived_at?" (archivé)":""),last:row.last_close??null,lines:[]});
        groups.get(id)!.lines.push({date:row.date,description:row.description,hours:Number(row.hours),amountCents:Number(row.amountCents)});
      }
      const globalGroups=Array.from(groups.values());
      const generatedDate=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Zurich"});
      const pdf=generateHoursPdf({name:"",cutoffDate:generatedDate,version:1,lines:globalGroups.flatMap(g=>g.lines),generatedDate,globalGroups});
      return new NextResponse(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="rapport-global-heures-'+generatedDate+'.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }
    const reportId=url.searchParams.get("reportId");
    if(reportId!==null){
      const version=Number(url.searchParams.get("version"));
      if(!validUuid(reportId)||!Number.isSafeInteger(version)||version<1)return error("Décompte ou version invalide.");
      const rows=await sql.query(`SELECT p.first_name,p.last_name,to_char(s.cutoff_date,'YYYY-MM-DD') AS cutoff_date,v.version,v.lines
        FROM work_statements s JOIN work_people p ON p.id=s.person_id
        JOIN work_statement_versions v ON v.statement_id=s.id
        WHERE s.id=$1 AND v.version=$2 AND s.deleted_at IS NULL`,[reportId,version]);
      if(!rows.length)return error("Décompte introuvable.",404);
      const row=rows[0];
      const pdf=generateHoursPdf({name:row.first_name+" "+row.last_name,cutoffDate:row.cutoff_date,
        version:Number(row.version),lines:row.lines as HourPdfLine[],
        generatedDate:new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Zurich"})});
      return new NextResponse(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf",
        "Content-Disposition":'attachment; filename="decompte-heures-'+row.cutoff_date+'-v'+version+'.pdf"',
        "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }
    const people=await sql.query("SELECT id,first_name AS \"firstName\",last_name AS \"lastName\",email,archived_at AS \"archivedAt\" FROM work_people ORDER BY archived_at NULLS FIRST,last_name,first_name",[]);
    const entries=await sql.query("SELECT id,person_id AS \"personId\",to_char(work_date,'YYYY-MM-DD') AS date,description,hours::float8 AS hours,amount_cents AS \"amountCents\" FROM work_entries WHERE statement_id IS NULL ORDER BY work_date DESC,created_at DESC",[]);
    const reports=await sql.query(`SELECT r.id,r.person_id AS "personId",to_char(r.cutoff_date,'YYYY-MM-DD') AS "cutoffDate",r.created_at AS "createdAt",r.deleted_at AS "deletedAt",r.email_status AS "emailStatus",r.email_to AS "emailTo",r.emailed_at AS "emailedAt",r.email_error AS "emailError",v.version,v.lines FROM work_statements r JOIN work_statement_versions v ON v.statement_id=r.id ORDER BY r.created_at DESC,v.version DESC`,[]);
    return NextResponse.json({people,entries,reports},{headers:{"Cache-Control":"no-store"}});
  }catch(err){console.error("Hour register read failed",err);return error("Impossible de charger les décomptes. Vérifiez la migration Neon.",500)}
}
export async function POST(request:Request){
  if(!await getAdminSession())return error("Non autorisé",401);
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return error("Données invalides")}
  try{
    const sql=database();
    if(body.action==="person"){
      const firstName=typeof body.firstName==="string"?body.firstName.trim():"";
      const lastName=typeof body.lastName==="string"?body.lastName.trim():"";
      if(!firstName||!lastName||firstName.length>100||lastName.length>100)return error("Prénom et nom requis.");
      const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
      if(email&&(!emailRegex.test(email)||email.length>254))return error("Adresse e-mail invalide.");
      const rows=await sql.query('INSERT INTO work_people(first_name,last_name,email) VALUES($1,$2,$3) RETURNING id',[firstName,lastName,email]);
      return NextResponse.json({id:rows[0].id},{status:201});
    }
    if(body.action==="update_person_email"){
      if(!validUuid(body.personId))return error("Personne invalide.");
      const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
      if(email&&(!emailRegex.test(email)||email.length>254))return error("Adresse e-mail invalide.");
      const rows=await sql.query("UPDATE work_people SET email=$2 WHERE id=$1 RETURNING id",[body.personId,email]);
      return rows.length?NextResponse.json({ok:true}):error("Personne introuvable.",404);
    }
    if(body.action==="resend_report"){
      if(!validUuid(body.reportId))return error("Décompte invalide.");
      const rows=await sql.query("SELECT id,email_status FROM work_statements WHERE id=$1 AND deleted_at IS NULL",[body.reportId]);
      if(!rows.length)return error("Décompte introuvable.",404);
      if(rows[0].email_status==="sent")return error("Ce décompte a déjà été envoyé.",409);
      const status=await sendHoursReport(body.reportId);
      return NextResponse.json({emailStatus:status.status,message:status.message});
    }
    if(body.action==="archive_person"||body.action==="restore_person"){
      if(!validUuid(body.personId))return error("Personne invalide.");
      const rows=await sql.query(
        "UPDATE work_people SET archived_at="+(body.action==="archive_person"?"now()":"NULL")+" WHERE id=$1 AND archived_at IS "+(body.action==="archive_person"?"NULL":"NOT NULL")+" RETURNING id",
        [body.personId]
      );
      return rows.length?NextResponse.json({ok:true}):error("Personne introuvable ou déjà mise à jour.",409);
    }
    if(body.action==="trash_report"||body.action==="restore_report"){
      if(!validUuid(body.reportId))return error("Décompte invalide.");
      const trash=body.action==="trash_report";
      const rows=await sql.query(`UPDATE work_statements SET deleted_at=${trash?"now()":"NULL"}
        WHERE id=$1 AND deleted_at IS ${trash?"NULL":"NOT NULL"} RETURNING id`,[body.reportId]);
      return rows.length?NextResponse.json({ok:true}):error("Décompte introuvable ou déjà déplacé.",409);
    }
    if(body.action==="permanent_delete_person"){
      if(!validUuid(body.personId)||body.confirmation!=="SUPPRIMER DÉFINITIVEMENT"||typeof body.confirmName!=="string")
        return error("Confirmation de suppression invalide.",400);
      const people=await sql.query("SELECT first_name,last_name FROM work_people WHERE id=$1",[body.personId]);
      if(!people.length)return error("Personne introuvable.",404);
      const fullName=[people[0].first_name,people[0].last_name].join(" ").trim();
      if(body.confirmName.trim()!==fullName)return error("Le nom confirmé ne correspond pas à cette personne.",400);
      const rows=await sql.query("SELECT work_delete_person_permanently($1::uuid) AS deleted",[body.personId]);
      return rows[0]?.deleted===true?NextResponse.json({ok:true}):error("Suppression impossible.",409);
    }
    if(body.action==="permanent_delete_report"){
      if(!validUuid(body.reportId)||!validUuid(body.personId)||body.confirmation!=="SUPPRIMER DÉFINITIVEMENT")
        return error("Confirmation de suppression invalide.",400);
      const statement=await sql.query("SELECT id FROM work_statements WHERE id=$1 AND person_id=$2",[body.reportId,body.personId]);
      if(!statement.length)return error("Décompte introuvable.",404);
      const rows=await sql.query("SELECT work_delete_statement_permanently($1::uuid) AS deleted",[body.reportId]);
      return rows[0]?.deleted===true?NextResponse.json({ok:true}):error("Suppression impossible.",409);
    }
    if(body.action==="entry"){
      if(!validUuid(body.personId))return error("Choisissez une personne.");
      const active=await sql.query("SELECT id FROM work_people WHERE id=$1 AND archived_at IS NULL",[body.personId]);
      if(!active.length)return error("Cette personne est archivée. Réactivez-la avant de saisir des heures.",409);
      const e=entryInput(body);
      if(body.id!==undefined){
        if(!validUuid(body.id))return error("Intervention invalide.");
        const rows=await sql.query("UPDATE work_entries SET work_date=$1,description=$2,hours=$3,amount_cents=$4,updated_at=now() WHERE id=$5 AND person_id=$6 AND statement_id IS NULL RETURNING id",[e.date,e.description,e.hours,e.amountCents,body.id,body.personId]);
        if(!rows.length)return error("Impossible de modifier une intervention clôturée.",409);
      }else{
        await sql.query("INSERT INTO work_entries(person_id,work_date,description,hours,amount_cents) VALUES ($1,$2,$3,$4,$5)",[body.personId,e.date,e.description,e.hours,e.amountCents]);
      }
      return NextResponse.json({ok:true});
    }
    if(body.action==="delete"){
      if(!validUuid(body.id)||!validUuid(body.personId))return error("Intervention invalide.");
      const rows=await sql.query("DELETE FROM work_entries WHERE id=$1 AND person_id=$2 AND statement_id IS NULL RETURNING id",[body.id,body.personId]);
      return rows.length?NextResponse.json({ok:true}):error("Intervention clôturée ou introuvable.",409);
    }
    if(body.action==="close"){
      if(!validUuid(body.personId)||!validDate(body.cutoffDate))return error("Choisissez une personne et une date valide.");
      const active=await sql.query("SELECT id FROM work_people WHERE id=$1 AND archived_at IS NULL",[body.personId]);
      if(!active.length)return error("Cette personne est archivée.",409);
      // Une seule requête SQL atomique : attribution, photographie des lignes et clôture.
      const rows=await sql.query(`WITH available AS (
        SELECT id FROM work_entries WHERE person_id=$1::uuid AND statement_id IS NULL AND work_date<=$2::date FOR UPDATE
      ), report AS (
        INSERT INTO work_statements(person_id,cutoff_date)
        SELECT $1::uuid,$2::date WHERE EXISTS(SELECT 1 FROM available) RETURNING id
      ), assigned AS (
        UPDATE work_entries SET statement_id=(SELECT id FROM report),updated_at=now()
        WHERE id IN (SELECT id FROM available) AND EXISTS(SELECT 1 FROM report)
        RETURNING id,work_date,description,hours,amount_cents
      ), version AS (
        INSERT INTO work_statement_versions(statement_id,version,lines)
        SELECT (SELECT id FROM report),1,jsonb_agg(jsonb_build_object('id',id,'date',to_char(work_date,'YYYY-MM-DD'),'description',description,'hours',hours::float8,'amountCents',amount_cents) ORDER BY work_date,id)
        FROM assigned HAVING count(*)>0 RETURNING statement_id
      )
      SELECT statement_id AS id FROM version`,[body.personId,body.cutoffDate]);
      if(!rows.length)return error("Aucune intervention non clôturée jusqu'à cette date.",409);
      const reportId=String(rows[0].id);
      // La clôture et la remise du décompte sont deux actions indépendantes.
      // Aucun envoi automatique : l'utilisateur choisit la remise après clôture.
      return NextResponse.json({id:reportId,emailStatus:"pending",message:"Décompte clôturé et archivé."});
    }
    if(body.action==="revise"){
      if(!validUuid(body.reportId)||!Number.isInteger(Number(body.expectedVersion))||!Array.isArray(body.lines)||body.lines.length>1000)return error("Décompte incorrect.");
      const latest=await sql.query(`SELECT v.version FROM work_statement_versions v
        JOIN work_statements s ON s.id=v.statement_id
        WHERE v.statement_id=$1 AND s.deleted_at IS NULL ORDER BY v.version DESC LIMIT 1`,[body.reportId]);
      if(!latest.length)return error("Décompte introuvable ou dans la corbeille.",404);
      if(Number(latest[0].version)!==Number(body.expectedVersion))return error("Ce décompte a été modifié depuis son ouverture. Rechargez la dernière version.",409);
      const unique=new Set<string>();
      const lines=body.lines.map(raw=>{
        if(!raw||typeof raw!=="object")throw Error("Ligne invalide.");
        const line=raw as Record<string,unknown>;
        if(!validUuid(line.id)||unique.has(line.id))throw Error("Identifiant de ligne invalide ou en double.");
        unique.add(line.id);
        const validated=entryInput(line);
        return {id:line.id,...validated};
      });
      // Version précédente intouchée ; contrôle de version atomique pour éviter deux mises à jour simultanées.
      const rows=await sql.query(`INSERT INTO work_statement_versions(statement_id,version,lines)
        SELECT s.id,$2::int+1,$3::jsonb FROM work_statements s
        WHERE s.id=$1::uuid AND s.deleted_at IS NULL
        AND (SELECT MAX(version) FROM work_statement_versions WHERE statement_id=s.id)=$2::int
        RETURNING version`,[body.reportId,Number(body.expectedVersion),JSON.stringify(lines)]);
      return rows.length?NextResponse.json({version:rows[0].version}):error("Une autre modification a eu lieu. Rechargez le décompte.",409);
    }
    return error("Action inconnue.");
  }catch(err){console.error("Hour register write failed",err);return error(err instanceof Error&&err.message.startsWith("Vérifiez")?err.message:"Opération impossible. Réessayez.",400)}
}
