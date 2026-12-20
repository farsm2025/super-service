import {neon} from "@neondatabase/serverless";

export function database(){
  const preview=process.env.VERCEL_ENV==="preview";
  const connectionString=preview
    ? process.env.TEST_DATABASE_URL||process.env.QUOTE_NOTES_TEST_DATABASE_URL
    : process.env.DATABASE_URL;
  if(preview&&!connectionString){
    throw new Error("Gestion indisponible en prévisualisation sans base Neon de test.");
  }
  if(!connectionString)throw new Error("DATABASE_URL is missing");
  return neon(connectionString);
}
