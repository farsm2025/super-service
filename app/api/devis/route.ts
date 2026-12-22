import {NextResponse} from "next/server";
import {createQuoteNote,noteInput,updateQuoteNotificationStatus} from "@/lib/quote-notes";
import {sendQuoteRequest} from "@/lib/reviews";
import {isIsoDate} from "@/lib/validation";
import {RentalPeriodError,rentalPeriodLabel} from "@/lib/truck-rental";
import {rateLimit} from "@/lib/rate-limit";

export const dynamic="force-dynamic";

function field(body:Record<string,unknown>,key:string,max:number){
  return typeof body[key]==="string"?(body[key] as string).trim().slice(0,max):"";
}

export async function POST(req:Request){
  if(!rateLimit(req,"public-quote",6,60*60*1000)){
    return NextResponse.json({ok:false,message:"Trop de demandes. Réessayez plus tard."},{status:429});
  }
  try{
    const body=await req.json() as Record<string,unknown>;
    if(field(body,"website",200)){
      return NextResponse.json({ok:true,honeypot:true});
    }
    const name=field(body,"name",200);
    const phone=field(body,"phone",50);
    const address=field(body,"address",240);
    const email=field(body,"email",180).toLowerCase();
    const service=field(body,"service",100);
    const city=field(body,"city",80);
    const date=field(body,"date",10);
    const message=field(body,"message",6000);
    if(!name||!phone||!address||!email||!service||!city||message.length<15||body.consent!=="yes"){
      return NextResponse.json({ok:false,message:"Informations manquantes ou incomplètes."},{status:400});
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      return NextResponse.json({ok:false,message:"Adresse e-mail invalide."},{status:400});
    }
    if(date&&!isIsoDate(date)){
      return NextResponse.json({ok:false,message:"Date souhaitée invalide."},{status:400});
    }

    const [firstName,...lastNameParts]=name.split(/\s+/);
    const lastName=lastNameParts.join(" ");
    const fullAddress=[address,city].filter(Boolean).join(", ").slice(0,300);
    const description=date?`${message}\n\nDate souhaitée : ${date}`:message;
    const note=await createQuoteNote(noteInput({
      firstName,lastName,phone,email,address:fullAddress,service,description,status:"a_traiter",rentalStartsAt:body.rentalStartsAt,rentalEndsAt:body.rentalEndsAt
    }),"website");
    if(!note)throw new Error("La demande n’a pas été retrouvée après son enregistrement.");
    const reference=`SS-${note.id.replace(/-/g,"").slice(0,8).toUpperCase()}`;
    const notificationStatus=await sendQuoteRequest({
      name,phone,address,email,service,city,date,
      message:[message,rentalPeriodLabel(note.rentalStartsAt,note.rentalEndsAt)].filter(Boolean).join("\n\n")
    },reference);
    try{
      await updateQuoteNotificationStatus(note.id,notificationStatus);
    }catch(error){
      console.error("Quote notification status update failed",error);
    }
    return NextResponse.json({
      ok:true,
      reference,
      customerEmailStatus:notificationStatus.customerEmailStatus
    },{status:201});
  }catch(error){
    if(error instanceof RentalPeriodError)return NextResponse.json({ok:false,message:error.message},{status:400});
    console.error("Quote request failed",error);
    return NextResponse.json({ok:false,message:"La demande n’a pas pu être enregistrée. Réessayez ou appelez-nous."},{status:500});
  }
}
