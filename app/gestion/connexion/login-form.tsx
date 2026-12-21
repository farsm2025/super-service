"use client";
import {useState} from "react";

export function LoginForm({appointmentId,email,invalidLink=false}:{appointmentId?:string;email:string;invalidLink?:boolean}){
  const [state,setState]=useState<"idle"|"sending"|"sent"|"error">("idle");
  const [showInvalid,setShowInvalid]=useState(invalidLink);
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
    {showInvalid&&<p className="login-expired" role="alert">
      <strong>Ce lien n’est plus valable.</strong>
      <span>Demandez-en un nouveau ci-dessous. Chaque lien fonctionne pendant 15 minutes et une seule fois.</span>
    </p>}
    <button type="button" className="admin-primary login-button" onClick={requestLink} disabled={state==="sending"}>
      {state==="sending"?"Envoi du lien…":`Envoyer le lien à ${email}`}
    </button>
    {state==="error"&&<p className="admin-error" role="alert">Le lien n’a pas pu être envoyé. Attendez un instant, puis réessayez.</p>}
  </>;
}
