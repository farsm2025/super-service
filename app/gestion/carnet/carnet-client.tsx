"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import type {ChangeEvent,FormEvent} from "react";
import type {QuoteNote,QuoteStatus,QuoteConversionSummary,QuoteEmailStatus} from "@/lib/quote-types";
import {quoteStatusLabels} from "@/lib/quote-types";

import {RentalPeriodFields} from "../../ui/rental-period-fields";
import {rentalServices,rentalVehicleId,rentalLocalInput} from "@/lib/truck-rental";

type FormState={firstName:string;lastName:string;phone:string;email:string;address:string;service:string;description:string;status:QuoteStatus;reminderAt:string;rentalStartsAt:string;rentalEndsAt:string};
const blank:FormState={firstName:"",lastName:"",phone:"",email:"",address:"",service:"",description:"",status:"a_traiter",reminderAt:"",rentalStartsAt:"",rentalEndsAt:""};
const services=["Déménagement","Nettoyage","Transport et livraison","Débarras","Montage de meubles","Petits travaux et jardinage","Location de camion",...rentalServices.map(service=>service.label),"Autre"];
type ExistingAppointment={id:string;customerName:string;preferredDate:string;status:string};
const emptyConversionSummary:QuoteConversionSummary={websiteQuoteRequests:0,websiteAppointmentRequests:0,websiteConfirmedAppointments:0,quoteLinkedAppointments:0,notificationFollowUp:0};
const emailStatusText:Record<QuoteEmailStatus,string>={not_applicable:"Non concerné",pending:"À vérifier",accepted:"Accepté par Resend",failed:"Échec d’envoi"};
function quoteReference(id:string){return "SS-"+id.replace(/-/g,"").slice(0,8).toUpperCase()}
type NewAppointmentForm={name:string;email:string;phone:string;address:string;requestType:string;reason:string;startsAt:string;adminNotes:string;rentalStartsAt:string;rentalEndsAt:string};
function appointmentFromNote(note:QuoteNote):NewAppointmentForm{
  const service=note.service.toLowerCase();
  const requestType=rentalVehicleId(note.service)?note.service:service.includes("déménag")?"demenagement":service.includes("nettoy")?"nettoyage":service.includes("livraison")||service.includes("transport")?"livraison":service.includes("débarras")?"debarras":service.includes("travaux")||service.includes("montage")||service.includes("jardinage")?"travaux":"visite";
  return {name:[note.firstName,note.lastName].filter(Boolean).join(" "),email:note.email,phone:note.phone,address:note.address,requestType,
    reason:(note.description.trim()||("Visite pour devis : "+(note.service||"prestation à définir"))).slice(0,2000),startsAt:rentalLocalInput(note.rentalStartsAt),adminNotes:"",rentalStartsAt:rentalLocalInput(note.rentalStartsAt),rentalEndsAt:rentalLocalInput(note.rentalEndsAt)};
}

function editForm(note:QuoteNote):FormState{
  return {firstName:note.firstName,lastName:note.lastName,phone:note.phone,email:note.email,address:note.address,
    service:note.service,description:note.description,status:note.status,
    rentalStartsAt:rentalLocalInput(note.rentalStartsAt),rentalEndsAt:rentalLocalInput(note.rentalEndsAt),
    reminderAt:note.reminderAt?new Date(note.reminderAt).toLocaleString("sv-SE").replace(" ","T").slice(0,16):""};
}
async function responseMessage(response:Response){
  const body=await response.json().catch(()=>({error:"Une erreur est survenue"}));
  if(!response.ok)throw new Error(body.error||"Une erreur est survenue");
  return body;
}
async function compressImage(file:File):Promise<File>{
  if(file.type!=="image/jpeg"&&file.type!=="image/png"&&file.type!=="image/webp")throw new Error("Utilisez une image JPG, PNG ou WebP.");
  // Re-encode locally to remove EXIF metadata and keep upload size below Vercel's limit.
  const bitmap=await createImageBitmap(file);
  try{
    const ratio=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const context=canvas.getContext("2d");
    if(!context)throw new Error("Impossible de préparer la photo");
    context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const output=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Compression impossible")),"image/jpeg",.68));
    if(output.size>450_000)throw new Error("Photo encore trop volumineuse après compression (450 Ko maximum).");
    return new File([output],(file.name.replace(/\.[^.]+$/,"")||"photo")+".jpg",{type:"image/jpeg"});
  }finally{bitmap.close()}
}
export function CarnetClient(){
  const [notes,setNotes]=useState<QuoteNote[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [form,setForm]=useState<FormState>(blank);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(true);
  const [appointments,setAppointments]=useState<ExistingAppointment[]>([]);
  const [conversionSummary,setConversionSummary]=useState<QuoteConversionSummary>(emptyConversionSummary);
  const [uploading,setUploading]=useState(false);
  const [newAppointment,setNewAppointment]=useState<NewAppointmentForm|null>(null);
  const [creatingAppointment,setCreatingAppointment]=useState(false);
  const [emailStatus,setEmailStatus]=useState<"unknown"|"checking"|"sent"|"failed"|"skipped">("unknown");
  const [resendingEmail,setResendingEmail]=useState(false);

  const camera=useRef<HTMLInputElement>(null);
  const files=useRef<HTMLInputElement>(null);
  const selected=notes.find(n=>n.id===selectedId)||null;
  const selectedAppointment=selected?.appointmentId?appointments.find(a=>a.id===selected.appointmentId)||null:null;
  useEffect(()=>{
    const id=selected?.appointmentId;
    if(!id){setEmailStatus("unknown");return}
    let cancelled=false;setEmailStatus("checking");
    fetch("/api/gestion/rendez-vous/"+id+"/confirmation",{cache:"no-store"})
      .then(async response=>response.ok?response.json():{emailStatus:"unknown"})
      .then(data=>{if(!cancelled)setEmailStatus(["sent","failed","skipped"].includes(data.emailStatus)?data.emailStatus:"unknown")})
      .catch(()=>{if(!cancelled)setEmailStatus("unknown")});
    return ()=>{cancelled=true};
  },[selected?.appointmentId]);

  async function refresh(){
    try{
      const data=await responseMessage(await fetch("/api/gestion/carnet",{cache:"no-store"}));
      setNotes(data.notes||[]);
      setConversionSummary(data.conversionSummary||emptyConversionSummary);
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Chargement impossible")}
    finally{setLoading(false)}
  }
  useEffect(()=>{void refresh();fetch("/api/gestion/rendez-vous",{cache:"no-store"})
    .then(r=>r.ok?r.json():{appointments:[]}).then(d=>setAppointments((d.appointments||[]).map((a:ExistingAppointment)=>({id:a.id,customerName:a.customerName,preferredDate:a.preferredDate,status:a.status}))))
    .catch(()=>{});},[]);
  const filtered=useMemo(()=>notes.filter(note=>{
    const text=[note.firstName,note.lastName,note.phone,note.address,note.service,note.description].join(" ").toLowerCase();
    return text.includes(search.trim().toLowerCase())&&(!filter||note.status===filter);
  }),[notes,search,filter]);
  function select(note:QuoteNote){setNewAppointment(null);setSelectedId(note.id);setForm(editForm(note));setError("");setMessage("")}
  function createNew(){setNewAppointment(null);setSelectedId(null);setForm(blank);setError("");setMessage("");window.scrollTo({top:0,behavior:"smooth"})}
  function setField<K extends keyof FormState>(key:K,value:FormState[K]){setForm(old=>({...old,[key]:value}))}
  async function save(e:FormEvent){
    e.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      const body={...form,reminderAt:form.reminderAt?new Date(form.reminderAt).toISOString():null};
      const url=selected?"/api/gestion/carnet/"+selected.id:"/api/gestion/carnet";
      const data=await responseMessage(await fetch(url,{method:selected?"PATCH":"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}));
      await refresh();setSelectedId(data.note.id);setForm(editForm(data.note));setMessage("Fiche enregistrée.");
    }catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible")}finally{setBusy(false)}
  }
  async function uploadFiles(e:ChangeEvent<HTMLInputElement>){
    if(!selected)return;
    const incoming=Array.from(e.target.files||[]);
    if(incoming.length>10){setError("Maximum 10 photos à la fois.");return}
    setUploading(true);setError("");setMessage("");
    let successes=0;
    try{
      for(const file of incoming){
        const converted=await compressImage(file);
        const formData=new FormData();formData.append("photo",converted);
        await responseMessage(await fetch("/api/gestion/carnet/"+selected.id+"/photos",{method:"POST",body:formData}));
        successes++;
      }
      await refresh();setMessage(successes+" photo(s) enregistrée(s).");
    }catch(err){await refresh();setError((err instanceof Error?err.message:"Photo non enregistrée")+" ("+successes+" enregistrée(s)).")}
    finally{setUploading(false);e.target.value=""}
  }
  async function caption(id:string,caption:string){
    try{
      await responseMessage(await fetch("/api/gestion/carnet/photos/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({caption})}));
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Légende non enregistrée")}
  }
  async function linkAppointment(id:string){
    if(!selected)return;
    setBusy(true);setError("");
    try{
      const data=await responseMessage(await fetch("/api/gestion/carnet/"+selected.id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"link_appointment",appointmentId:id||null})}));
      await refresh();setMessage(data.note?.appointmentId?"Rendez-vous associé.":"Rendez-vous dissocié.");
    }catch(e){setError(e instanceof Error?e.message:"Association impossible")}finally{setBusy(false)}
  }
  async function deleteSelectedQuote(){
    if(!selected||busy||uploading||creatingAppointment||resendingEmail)return;
    const name=[selected.firstName,selected.lastName].filter(Boolean).join(" ")||"cette fiche";
    if(!window.confirm("Supprimer définitivement le devis de "+name+" et toutes ses photos ?"+(selected.appointmentId?"\\n\\nSon rendez-vous restera dans le calendrier.":"")))return;
    setBusy(true);setError("");setMessage("");
    try{
      await responseMessage(await fetch("/api/gestion/carnet/"+selected.id,{method:"DELETE"}));
      setSelectedId(null);setForm(blank);setNewAppointment(null);
      await refresh();
      setMessage("Devis et photos supprimés. Les rendez-vous du calendrier sont conservés.");
    }catch(e){setError(e instanceof Error?e.message:"Suppression impossible")}finally{setBusy(false)}
  }
  async function resendConfirmation(){
    if(!selected?.appointmentId||resendingEmail||emailStatus!=="failed")return;
    if(!window.confirm("Renvoyer la confirmation de rendez-vous à l'adresse e-mail du calendrier ?"))return;
    setResendingEmail(true);setError("");setMessage("");
    try{
      const data=await responseMessage(await fetch("/api/gestion/rendez-vous/"+selected.appointmentId+"/confirmation",{method:"POST"}));
      setEmailStatus(data.emailStatus==="sent"?"sent":data.emailStatus==="skipped"?"skipped":"failed");
      if(data.emailStatus==="sent")setMessage("Confirmation acceptée par le service d'envoi.");
      else if(data.emailStatus==="skipped")setMessage("Aucun e-mail envoyé en prévisualisation.");
      else setError("Le renvoi a échoué. Vérifiez les paramètres Resend.");
    }catch(e){setError(e instanceof Error?e.message:"Renvoi impossible")}finally{setResendingEmail(false)}
  }
  async function createAppointmentFromNote(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!selected||!newAppointment||creatingAppointment)return;
    if(selected.appointmentId){setError("Cette fiche possède déjà un rendez-vous associé. Vérifiez-le avant d'en créer un autre.");return}
    if(!window.confirm("Confirmer la création du rendez-vous ? En production, un e-mail sera envoyé au client."))return;
    setCreatingAppointment(true);setError("");setMessage("");
    let createdId:string|null=null;
    try{
      const data=await responseMessage(await fetch("/api/gestion/rendez-vous",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(newAppointment)}));
      const appointment=data.appointment as {id?:string;customerName?:string;preferredDate?:string;status?:string};
      if(!appointment?.id)throw new Error("Création non confirmée par le calendrier.");
      createdId=appointment.id;
      setAppointments(old=>[...old,{id:appointment.id!,customerName:appointment.customerName||newAppointment.name,preferredDate:appointment.preferredDate||newAppointment.startsAt.slice(0,10),status:appointment.status||"confirmed"}]);
      const association=await responseMessage(await fetch("/api/gestion/carnet/"+selected.id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"link_appointment",appointmentId:appointment.id})}));
      if(!association.note?.appointmentId)throw new Error("Association non confirmée.");
      await refresh();setNewAppointment(null);
      setEmailStatus(data.emailStatus==="sent"?"sent":data.emailStatus==="failed"?"failed":data.emailStatus==="skipped"?"skipped":"unknown");
      setMessage(data.emailStatus==="sent"?"Rendez-vous créé et lié. Confirmation acceptée par le service d'envoi.":data.emailStatus==="skipped"?"Rendez-vous de test créé et lié ; aucun e-mail envoyé.":"Rendez-vous créé et lié, mais l'envoi de l'e-mail client a échoué.");
    }catch(err){
      const reason=err instanceof Error?err.message:"Création impossible";
      setError(createdId?"Le rendez-vous a été créé dans le calendrier mais son association à la fiche a échoué. Ne le recréez pas : associez-le depuis la liste. Détail : "+reason:reason);
      if(createdId)await refresh();
    }finally{setCreatingAppointment(false)}
  }
  return <div className="carnet-layout">
    <div className="carnet-heading"><div><p className="admin-kicker">Gestion des demandes</p><h1>Carnet de devis</h1><p>Demandes web, devis et rendez-vous suivis dans une fiche.</p></div><button type="button" className="admin-primary" onClick={createNew}>+ Nouvelle note</button></div>
    <section className="carnet-conversion-summary" aria-label="Suivi des demandes reçues par le site">
      <div><span>Total devis reçus par le site</span><strong>{conversionSummary.websiteQuoteRequests}</strong></div>
      <div><span>Demandes de rendez-vous du site</span><strong>{conversionSummary.websiteAppointmentRequests}</strong></div>
      <div><span>Rendez-vous du site confirmés</span><strong>{conversionSummary.websiteConfirmedAppointments}</strong></div>
      <div><span>Devis du site liés à un rendez-vous</span><strong>{conversionSummary.quoteLinkedAppointments}</strong></div>
      <div><span>E-mails à vérifier</span><strong>{conversionSummary.notificationFollowUp}</strong></div>
    </section>
    {error&&<p className="carnet-alert" role="alert">{error}</p>}
    {message&&<p className="carnet-success" role="status">{message}</p>}
    <div className="carnet-columns">
      <aside className="carnet-sidebar">
        <label htmlFor="carnet-search">Rechercher une fiche</label>
        <input id="carnet-search" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nom, téléphone, travaux…"/>
        <select aria-label="Filtrer par statut" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">Tous les statuts</option>
          {Object.entries(quoteStatusLabels).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
        <div className="carnet-list">{loading?<p>Chargement…</p>:filtered.length===0?<p>Aucune demande trouvée.</p>:filtered.map(note=>
          <button type="button" key={note.id} className={"carnet-entry"+(note.id===selectedId?" selected":"")} onClick={()=>select(note)}>
            <strong>{[note.firstName,note.lastName].filter(Boolean).join(" ")}</strong>
            <small>{note.service||"Prestation à préciser"} · {note.phone}</small>
            {note.source==="website"&&<small className="carnet-origin">Formulaire du site · {quoteReference(note.id)}</small>}
            <span>{quoteStatusLabels[note.status]}</span>
            <small>{note.photos.length} photo(s)</small>
          </button>)}</div>
      </aside>
      <section className="carnet-editor">
        <h2>{selected?"Modifier la fiche":"Nouvelle demande"}</h2>
        {selected?.source==="website"&&<div className="carnet-provenance" role="status">
          <p><strong>Origine :</strong> Formulaire de devis du site · Référence {quoteReference(selected.id)}</p>
          <p><strong>Notification interne :</strong> {emailStatusText[selected.internalEmailStatus]} · <strong>Confirmation demandeur :</strong> {emailStatusText[selected.customerEmailStatus]}</p>
          {selected.appointmentId&&<p><strong>Rendez-vous lié :</strong> {selectedAppointment?selectedAppointment.preferredDate+" · "+selectedAppointment.status:"lié au calendrier"}</p>}
          {!selected.appointmentId&&<p>Aucun rendez-vous n’est encore associé à cette demande.</p>}
        </div>}
        <form onSubmit={save}>
          <div className="carnet-two">
            <label>Prénom<input value={form.firstName} maxLength={100} onChange={e=>setField("firstName",e.target.value)} placeholder="Prénom"/></label>
            <label>Nom<input value={form.lastName} maxLength={100} onChange={e=>setField("lastName",e.target.value)} placeholder="Nom"/></label>
          </div>
          <div className="carnet-two">
            <label>Téléphone *<input type="tel" required maxLength={50} value={form.phone} onChange={e=>setField("phone",e.target.value)} placeholder="+41…"/></label>
            <label>E-mail (facultatif)<input type="email" maxLength={180} value={form.email} onChange={e=>setField("email",e.target.value)}/></label>
          </div>
          <label>Adresse des travaux<input maxLength={300} value={form.address} onChange={e=>setField("address",e.target.value)} placeholder="Rue, NPA, ville"/></label>
          <label>Type de prestation<select value={form.service} onChange={e=>setField("service",e.target.value)}>
            <option value="">Choisir…</option>{services.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
          {rentalVehicleId(form.service)&&<RentalPeriodFields start={form.rentalStartsAt} end={form.rentalEndsAt} onStartChange={value=>setField("rentalStartsAt",value)} onEndChange={value=>setField("rentalEndsAt",value)}/>}
          <label>Description des travaux<textarea rows={7} maxLength={12000} value={form.description} onChange={e=>setField("description",e.target.value)} placeholder="Travaux à prévoir, mesures, accès, matériel nécessaire…"/></label>
          <div className="carnet-two">
            <label>Suivi<select value={form.status} onChange={e=>setField("status",e.target.value as QuoteStatus)}>{Object.entries(quoteStatusLabels).map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label>
            <label>Rappel (facultatif)<input type="datetime-local" value={form.reminderAt} onChange={e=>setField("reminderAt",e.target.value)}/></label>
          </div>
          <button type="submit" className="admin-primary" disabled={busy}>{busy?"Enregistrement…":selected?"Enregistrer les modifications":"Créer la fiche"}</button>
        </form>
        <div className="carnet-photo-section">
          <h3>Photos du chantier</h3>
          {!selected?<p>Enregistre d’abord la fiche, puis ajoute les photos.</p>:<>
            <div className="carnet-photo-actions">
              <button type="button" disabled={uploading} onClick={()=>camera.current?.click()}>📷 Prendre une photo</button>
              <button type="button" disabled={uploading} onClick={()=>files.current?.click()}>+ Ajouter des photos</button>
            </div>
            <input ref={camera} className="carnet-hidden" type="file" accept="image/*" capture="environment" onChange={uploadFiles}/>
            <input ref={files} className="carnet-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={uploadFiles}/>
            {uploading&&<p role="status">Envoi des photos…</p>}
            <div className="carnet-photos">{selected.photos.map(photo=><div className="carnet-photo" key={photo.id}>
              <a href={"/api/gestion/carnet/photos/"+photo.id} target="_blank" rel="noreferrer" title="Agrandir la photo">
                {/* private URL through authenticated server-side proxy */}
                <img loading="lazy" alt={photo.caption||photo.filename||"Photo du chantier"} src={"/api/gestion/carnet/photos/"+photo.id}/>
              </a>
              <input aria-label={"Légende de "+photo.filename} maxLength={200} key={photo.id+photo.caption} defaultValue={photo.caption} placeholder="Ajouter une légende…" onBlur={e=>{if(e.target.value!==photo.caption)void caption(photo.id,e.target.value)}}/>
            </div>)}</div>
          </>}
        </div>
        {selected&&<div className="carnet-related">
          <h3>Rendez-vous associé (facultatif)</h3>
          <select aria-label="Associer un rendez-vous existant" value={selected.appointmentId||""} disabled={busy} onChange={e=>void linkAppointment(e.target.value)}>
            <option value="">Aucun rendez-vous associé</option>
            {appointments.map(a=><option key={a.id} value={a.id}>{a.customerName} · {a.preferredDate} · {a.status}</option>)}
          </select>
          {!newAppointment?<button type="button" className="carnet-add-appointment" disabled={busy||creatingAppointment||!!selected.appointmentId} onClick={()=>{setError("");setMessage("");setNewAppointment(appointmentFromNote(selected));}}>＋ Créer un rendez-vous depuis cette fiche</button>:<form className="carnet-new-appointment" onSubmit={createAppointmentFromNote}>
            <h4>Nouveau rendez-vous pour cette fiche</h4>
            <p>Vérifiez les coordonnées préremplies. Un e-mail valide est obligatoire pour créer un rendez-vous.</p>
            <label>Nom et prénom *<input required maxLength={120} value={newAppointment.name} onChange={e=>setNewAppointment(v=>v?{...v,name:e.target.value}:v)}/></label>
            <label>E-mail *<input required type="email" maxLength={180} value={newAppointment.email} onChange={e=>setNewAppointment(v=>v?{...v,email:e.target.value}:v)}/></label>
            <div className="carnet-two">
              <label>Téléphone *<input required maxLength={50} type="tel" value={newAppointment.phone} onChange={e=>setNewAppointment(v=>v?{...v,phone:e.target.value}:v)}/></label>
              <label>Date et heure *<input required type="datetime-local" value={newAppointment.startsAt} onChange={e=>setNewAppointment(v=>v?{...v,startsAt:e.target.value}:v)}/></label>
            </div>
            <label>Adresse *<input required maxLength={300} value={newAppointment.address} onChange={e=>setNewAppointment(v=>v?{...v,address:e.target.value}:v)}/></label>
            <label>Type *<select value={newAppointment.requestType} onChange={e=>setNewAppointment(v=>v?{...v,requestType:e.target.value}:v)}><option value="visite">Visite</option><option value="demenagement">Déménagement</option><option value="nettoyage">Nettoyage</option><option value="travaux">Travaux</option><option value="livraison">Livraison</option><option value="debarras">Débarras</option><option value="autre">Autre</option><optgroup label="Location de camion">{rentalServices.map(service=><option key={service.label} value={service.label}>{service.label}</option>)}</optgroup></select></label>
            {rentalVehicleId(newAppointment.requestType)&&<RentalPeriodFields start={newAppointment.rentalStartsAt} end={newAppointment.rentalEndsAt} onStartChange={value=>setNewAppointment(v=>v?{...v,rentalStartsAt:value}:v)} onEndChange={value=>setNewAppointment(v=>v?{...v,rentalEndsAt:value}:v)}/>}
            <label>Motif *<textarea required rows={3} maxLength={2000} value={newAppointment.reason} onChange={e=>setNewAppointment(v=>v?{...v,reason:e.target.value}:v)}/></label>
            <label>Notes internes<textarea rows={2} maxLength={2000} value={newAppointment.adminNotes} onChange={e=>setNewAppointment(v=>v?{...v,adminNotes:e.target.value}:v)}/></label>
            <div className="carnet-appointment-actions"><button type="submit" className="admin-primary" disabled={creatingAppointment}>{creatingAppointment?"Création…":"Confirmer le rendez-vous"}</button><button type="button" disabled={creatingAppointment} onClick={()=>setNewAppointment(null)}>Annuler</button></div>
          </form>}
          {selected.appointmentId&&<div className="carnet-email-status" role="status">
            {emailStatus==="checking"?<p>Vérification de la confirmation e-mail…</p>:emailStatus==="sent"?<p>✓ Confirmation acceptée par le service d'envoi (réception non garantie).</p>:emailStatus==="failed"?<><p>⚠ Le rendez-vous est créé, mais l'e-mail client n'a pas été envoyé.</p><button type="button" disabled={resendingEmail||busy} onClick={()=>void resendConfirmation()}>{resendingEmail?"Renvoi…":"Renvoyer la confirmation"}</button></>:emailStatus==="skipped"?<p>Environnement de test : aucun e-mail client envoyé.</p>:<p>Statut d'envoi non disponible pour ce rendez-vous.</p>}
          </div>}
          {selected.appointmentId&&<p>Un rendez-vous est déjà associé à cette fiche. Pour éviter un doublon, dissociez-le uniquement si vous devez en créer un nouveau.</p>}
          <p><a href="/gestion">Voir le calendrier</a></p>
        </div>}
        {selected&&<div className="carnet-delete-section">
          <button type="button" className="carnet-delete-btn" disabled={busy||uploading||creatingAppointment||resendingEmail} onClick={()=>void deleteSelectedQuote()}>Supprimer définitivement ce devis</button>
          <p>La fiche et ses photos seront supprimées. Le rendez-vous associé restera dans le calendrier.</p>
        </div>}
      </section>
    </div>
  </div>;
}
