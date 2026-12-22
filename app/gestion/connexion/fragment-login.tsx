"use client";
import {useSyncExternalStore,type ReactNode} from "react";
import {parseMagicLinkFragment} from "@/lib/admin-login-link";
import {ConfirmLoginForm} from "./confirm-login-form";

function subscribe(listener:()=>void){
  window.addEventListener("hashchange",listener);
  window.addEventListener("pageshow",listener);
  return()=>{
    window.removeEventListener("hashchange",listener);
    window.removeEventListener("pageshow",listener);
  };
}
const clientSnapshot=()=>window.location.hash;
const serverSnapshot=():string|null=>null;

export function FragmentLogin({children}:{children:ReactNode}){
  // The fragment survives query-parameter filtering and is never sent in HTTP URLs.
  // Reading it only prepares the explicit confirmation; it never consumes the link.
  const fragment=useSyncExternalStore(subscribe,clientSnapshot,serverSnapshot);
  if(fragment===null)return <p role="status">Vérification du lien de connexion…</p>;
  const link=parseMagicLinkFragment(fragment);
  if(!link)return children;
  return <>
    <p>Confirmez l’ouverture du planning sur cet appareil.</p>
    <ConfirmLoginForm token={link.token} appointmentId={link.appointmentId}/>
  </>;
}
