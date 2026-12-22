"use client";
import {useEffect,useState} from "react";

export function LoginForm({appointmentId,email,invalidLink=false}:{appointmentId?:string;email:string;invalidLink?:boolean}){
  const [state,setState]=useState<"idle"|"sending"|"sent"|"error">("idle");
  const [showInvalid,setShowInvalid]=useState(invalidLink);
  const [linkCheck,setLinkCheck]=useState<"checking"|"expired"|"unavailable">(invalidLink?"checking":"expired");

  useEffect(()=>{
    if(!invalidLink)return;
    let disposed=false;
    let running=false;
    let request:AbortController|null=null;
    let retryTimer:ReturnType<typeof setTimeout>;

    async function recheckSession(){
      if(disposed||running)return;
      running=true;
      const controller=new AbortController();
      request=controller;
      const deadline=setTimeout(()=>controller.abort(),5_000);
      try{
        // A restored page or a parallel navigation may predate the session cookie.
        for(let attempt=0;attempt<3;attempt++){
          const response=await fetch("/api/gestion/auth/session",{
            credentials:"same-origin",cache:"no-store",signal:controller.signal,
          });
          if(disposed)return;
          if(response.ok){
            const result=await response.json() as {authenticated?:boolean};
            if(result.authenticated!==true)throw new Error("Unexpected session response");
            const requestedId=appointmentId&&/^[0-9a-f-]{36}$/i.test(appointmentId)?appointmentId:undefined;
            window.location.replace(`/gestion${requestedId?`?demande=${requestedId}`:""}`);
            return;
          }
          if(response.status!==401)throw new Error("Session verification unavailable");
          if(attempt<2)await new Promise<void>(resolve=>{retryTimer=setTimeout(resolve,350)});
          if(disposed)return;
        }
        setLinkCheck("expired");
      }catch{
        if(!disposed)setLinkCheck("unavailable");
      }finally{
        clearTimeout(deadline);
        running=false;
      }
    }

    const restored=()=>{
      if(disposed||running)return;
      setLinkCheck("checking");
      void recheckSession();
    };
    const visible=()=>{if(document.visibilityState==="visible")restored()};
    void recheckSession();
    window.addEventListener("pageshow",restored);
    window.addEventListener("focus",restored);
    document.addEventListener("visibilitychange",visible);
    return()=>{
      disposed=true;
      request?.abort();
      clearTimeout(retryTimer);
      window.removeEventListener("pageshow",restored);
      window.removeEventListener("focus",restored);
      document.removeEventListener("visibilitychange",visible);
    };
  },[invalidLink,appointmentId]);
  async function requestLink(){
    setShowInvalid(false);
    setState("sending");
    try{
      const response=await fetch("/api/gestion/auth/request-link",{
        method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({appointmentId}),
      });
      setState(response.ok?"sent":"error");
    }catch{setState("error")}
  }
  if(state==="sent")return <div className="login-message success" role="status">
    <strong>✓ Lien envoyé à {email}</strong>
    <span>Ouvrez maintenant cette boîte e-mail, puis l’e-mail intitulé « Connexion à l’application SuperEquipe ».</span>
    <small>Le lien est valable 15 minutes. Vérifiez aussi le dossier des courriers indésirables.</small>
    <button type="button" className="login-resend" onClick={()=>setState("idle")}>Je n’ai rien reçu</button>
  </div>;
  return <>
    {showInvalid&&<p className={linkCheck==="checking"?"login-message":"login-expired"} role={linkCheck==="checking"?"status":"alert"}>
      <strong>{linkCheck==="checking"?"Vérification de votre connexion…":linkCheck==="unavailable"?"La connexion n’a pas pu être vérifiée.":"Ce lien n’est plus valable."}</strong>
      {linkCheck!=="checking"&&<span>{linkCheck==="unavailable"?"Rouvrez cette page pour réessayer, ou demandez un nouveau lien ci-dessous.":"Demandez-en un nouveau ci-dessous. Chaque lien fonctionne pendant 15 minutes et une seule fois."}</span>}
    </p>}
    <button type="button" className="admin-primary login-button" onClick={requestLink} disabled={state==="sending"||(showInvalid&&linkCheck==="checking")}>
      {state==="sending"?"Envoi du lien…":`Envoyer le lien à ${email}`}
    </button>
    {state==="error"&&<p className="admin-error" role="alert">Le lien n’a pas pu être envoyé. Attendez un instant, puis réessayez.</p>}
  </>;
}
