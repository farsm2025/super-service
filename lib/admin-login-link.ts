export function magicLinkPath(token:string,appointmentId?:string){
  const fragment=new URLSearchParams({connexion:token});
  if(appointmentId)fragment.set("demande",appointmentId);
  return `/gestion/connexion#${fragment}`;
}

export function parseMagicLinkFragment(fragment:string){
  const params=new URLSearchParams(fragment.replace(/^#/,""));
  const token=params.get("connexion");
  if(!token||!/^[-A-Za-z0-9_]{1,256}$/.test(token))return null;
  const requestedId=params.get("demande");
  const appointmentId=requestedId&&/^[0-9a-f-]{36}$/i.test(requestedId)?requestedId:undefined;
  return {token,appointmentId};
}
