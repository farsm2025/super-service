import {redirect} from "next/navigation";
import Link from "next/link";
import {getAdminSession} from "@/lib/admin-auth";
import {LoginForm} from "./login-form";
import {ConfirmLoginForm} from "./confirm-login-form";
import {FragmentLogin} from "./fragment-login";

export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false},referrer:"origin" as const};

export default async function LoginPage({searchParams}:{searchParams:Promise<{erreur?:string;demande?:string;token?:string}>}){
  const {erreur,demande,token}=await searchParams;
  const appointmentId=/^[0-9a-f-]{36}$/i.test(demande||"")?demande:undefined;
  if(await getAdminSession())redirect(`/gestion${appointmentId?`?demande=${appointmentId}`:""}`);
  const validToken=typeof token==="string"&&/^[A-Za-z0-9_-]{1,256}$/.test(token)?token:undefined;
  const email=process.env.VERCEL_ENV==="preview"
    ?process.env.PREVIEW_EMAIL_TO||"votre adresse de test"
    :process.env.ADMIN_EMAIL||process.env.EMAIL_TO||"info@superequipe.ch";
  return <main className="login-page"><section className="login-card">
    <div className="login-logo">SUPEREQUIPE</div><p className="eyebrow">Espace sécurisé</p>
    <h1>Ouvrir le planning</h1>
    {validToken?<>
      <p>Confirmez l’ouverture du planning sur cet appareil.</p>
      <ConfirmLoginForm token={validToken} appointmentId={appointmentId}/>
    </>:<FragmentLogin>
      <p>La connexion se fait avec un lien sécurisé envoyé par e-mail. Aucun mot de passe n’est nécessaire.</p>
      <div className="login-destination"><span>Le lien sera envoyé à</span><strong>{email}</strong></div>
      <ol className="login-steps">
        <li><span>1</span><p>Appuyez sur le bouton ci-dessous.</p></li>
        <li><span>2</span><p>Ouvrez la boîte e-mail <strong>{email}</strong>.</p></li>
        <li><span>3</span><p>Ouvrez l’e-mail « Connexion à l’application SuperEquipe », puis confirmez l’ouverture du planning sur la page affichée.</p></li>
      </ol>
      <LoginForm appointmentId={appointmentId} email={email} invalidLink={erreur==="lien"||Boolean(token)}/>
    </FragmentLogin>}
    <Link href="/">Retour au site</Link>
  </section></main>;
}
