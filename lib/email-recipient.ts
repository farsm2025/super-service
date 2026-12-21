export function emailRecipient(recipient:string){
  if(process.env.VERCEL_ENV!=="preview")return recipient;
  const testRecipient=process.env.PREVIEW_EMAIL_TO?.trim();
  if(!testRecipient||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testRecipient)){
    throw new Error("Envoi en prévisualisation bloqué : PREVIEW_EMAIL_TO manquant ou invalide.");
  }
  return testRecipient;
}
