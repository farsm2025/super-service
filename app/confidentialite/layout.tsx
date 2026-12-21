import type {Metadata} from "next";

export const metadata:Metadata={title:"Politique de confidentialité",description:"Informations sur la collecte, l’utilisation et la protection des données personnelles par SuperEquipe.",alternates:{canonical:"/confidentialite"},openGraph:{title:"Politique de confidentialité | SuperEquipe",description:"Informations sur la collecte, l’utilisation et la protection des données personnelles par SuperEquipe.",url:"/confidentialite"}};

export default function Layout({children}:{children:React.ReactNode}){return children;}
