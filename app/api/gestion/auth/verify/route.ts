import {NextResponse} from "next/server";
import {exchangeMagicLink,getAdminSession,sessionCookieName} from "@/lib/admin-auth";
import {absoluteUrl,safeSiteOrigin} from "@/lib/site";

export const dynamic="force-dynamic";

export async function GET(request:Request){
  const url=new URL(request.url);
  const origin=safeSiteOrigin(request.url);
  const requestedId=url.searchParams.get("demande")||"";
  const appointmentId=/^[0-9a-f-]{36}$/i.test(requestedId)?requestedId:undefined;
  const params=new URLSearchParams();
  if(appointmentId)params.set("demande",appointmentId);
  let path="/gestion";
  const authenticated=Boolean(await getAdminSession());
  console.info("Admin login landing",{authenticated,hasToken:Boolean(url.searchParams.get("token"))});
  if(!authenticated){
    path="/gestion/connexion";
    const token=url.searchParams.get("token");
    if(token)params.set("token",token);
    else params.set("erreur","lien");
  }
  const response=NextResponse.redirect(absoluteUrl(path+(params.size?`?${params}`:""),origin),303);
  response.headers.set("Cache-Control","private, no-store");
  return response;
}

export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin){
    return new NextResponse("Origine non autorisée",{status:403});
  }
  let data:FormData;
  try{data=await request.formData()}
  catch{return new NextResponse("Données invalides",{status:400})}
  const requestedId=data.get("demande");
  const appointmentId=typeof requestedId==="string"&&/^[0-9a-f-]{36}$/i.test(requestedId)?requestedId:undefined;
  const destination=`/gestion${appointmentId?`?demande=${appointmentId}`:""}`;
  const origin=safeSiteOrigin(request.url);
  if(await getAdminSession()){
    console.info("Admin login confirmation",{outcome:"existing_session"});
    return NextResponse.redirect(absoluteUrl(destination,origin),303);
  }
  const token=data.get("token");
  const session=typeof token==="string"&&/^[A-Za-z0-9_-]{1,256}$/.test(token)
    ?await exchangeMagicLink(token):null;
  console.info("Admin login confirmation",{outcome:session?"accepted":"rejected"});
  const response=NextResponse.redirect(absoluteUrl(session?destination:
    `/gestion/connexion?erreur=lien${appointmentId?`&demande=${appointmentId}`:""}`,origin),303);
  response.headers.set("Cache-Control","private, no-store");
  if(session)response.cookies.set(sessionCookieName,session,{
    httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:60*60*24*365,
  });
  return response;
}
