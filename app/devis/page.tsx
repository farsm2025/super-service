"use client";
import {useState} from "react";
import {Header} from "../ui/header";
import {MobileActions} from "../ui/mobile-actions";
import {trackPublicConversion} from "../ui/analytics-tracker";

import {RentalPeriodFields} from "../ui/rental-period-fields";
import {rentalVehicleId} from "@/lib/truck-rental";

export default function DevisPage(){
  const[service,setService]=useState("");
  const[status,setStatus]=useState("");
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    setStatus("Envoi en cours…");
    const data=Object.fromEntries(new FormData(form));
    try{
      const response=await fetch("/api/devis",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
      const result=await response.json().catch(()=>({})) as {ok?:boolean;message?:string;reference?:string;customerEmailStatus?:string;honeypot?:boolean};
      if(!response.ok||!result.ok){
        setStatus(result.message||"Une erreur est survenue. Appelez-nous au +41 78 322 33 68.");
        return;
      }
      if(result.honeypot){
        setStatus("Merci. Votre demande est bien enregistrée.");
      }else{
        const reference=result.reference?" Référence : "+result.reference+".":"";
        const emailMessage=result.customerEmailStatus==="accepted"
          ?"Un accusé de réception a été accepté par le service d’envoi."
          :"L’accusé de réception par e-mail n’a pas pu être envoyé. Gardez votre référence et appelez-nous si nécessaire.";
        setStatus("Votre demande est enregistrée."+reference+" "+emailMessage+" Nous vous répondrons sous 24 h.");
        if(result.reference)trackPublicConversion("generate_lead",{lead_type:"quote",service_type:String(data.service||"").slice(0,100)});
      }
      form.reset();
      setService("");
    }catch{
      setStatus("La connexion a échoué. Appelez-nous au +41 78 322 33 68.");
    }
  }
  return <main><Header/><section className="quote-layout"><div className="quote-intro"><p className="eyebrow light">Devis gratuit sous 24 h</p><h1>Parlez-nous de votre besoin</h1><p>Déménagement, nettoyage, location de camion, transport, débarras ou petits travaux : quelques informations suffisent pour préparer une première réponse.</p><div className="quote-contact"><a href="tel:+41783223368"><strong>Appelez-nous</strong><span>+41 78 322 33 68</span></a><a href="https://wa.me/41783223368"><strong>Écrivez sur WhatsApp</strong><span>Réponse rapide</span></a></div></div><form className="quote-form" onSubmit={submit}><div className="two-fields"><label>Nom complet<input required name="name" autoComplete="name"/></label><label>Téléphone<input required name="phone" autoComplete="tel"/></label></div><label>Adresse complète<input required name="address" autoComplete="street-address" placeholder="Rue, numéro, NPA et localité"/></label><label>Adresse e-mail<input required type="email" name="email" autoComplete="email"/></label><label>Service demandé<select required name="service" value={service} onChange={event=>setService(event.target.value)}><option value="" disabled>Choisir un service</option><option>Déménagement</option><option>Nettoyage de fin de bail</option><option>Nettoyage de bureaux</option><option>Nettoyage de fin de chantier</option><option>Location Iveco Daily 17 m³ sans chauffeur</option><option>Location Iveco Daily 17 m³ avec chauffeur</option><option>Location Citroën Jumper 20 m³ sans chauffeur</option><option>Location Citroën Jumper 20 m³ avec chauffeur</option><option>Location Renault Maxity 20 m³ sans chauffeur</option><option>Location Renault Maxity 20 m³ avec chauffeur</option><option>Location Ford Transit 20 m³ sans chauffeur</option><option>Location Ford Transit 20 m³ avec chauffeur</option><option>Transport ou livraison</option><option>Montage de meubles</option><option>Débarras</option><option>Petits travaux ou jardinage</option><option>Cartons de déménagement</option></select></label>{rentalVehicleId(service)&&<RentalPeriodFields key={service}/>}<div className="two-fields"><label>Commune<input required name="city" placeholder="Lausanne"/></label><label>Date souhaitée<input type="date" name="date"/></label></div><label>Décrivez votre demande<textarea required minLength={15} name="message" rows={6} placeholder="Décrivez en détail votre demande : location de camion, déménagement ou autre."/></label><label className="consent"><input required type="checkbox" name="consent" value="yes"/> J’accepte d’être contacté au sujet de cette demande.</label><input className="honeypot" name="website" tabIndex={-1}/><button className="button button-primary" type="submit">Envoyer ma demande</button><p className="form-status" aria-live="polite">{status}</p></form></section><MobileActions/></main>;
}
