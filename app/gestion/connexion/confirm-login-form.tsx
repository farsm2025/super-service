"use client";
import {useState} from "react";

export function ConfirmLoginForm({token,appointmentId}:{token:string;appointmentId?:string}){
  const [submitting,setSubmitting]=useState(false);
  return <form action="/api/gestion/auth/verify" method="post" onSubmit={()=>setSubmitting(true)}>
    <input type="hidden" name="token" value={token}/>
    {appointmentId&&<input type="hidden" name="demande" value={appointmentId}/>}
    <button type="submit" className="admin-primary login-button" disabled={submitting}>
      {submitting?"Connexion en cours…":"Confirmer et ouvrir mon planning"}
    </button>
  </form>;
}
