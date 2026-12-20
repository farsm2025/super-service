import type {Metadata} from "next";

export const metadata:Metadata={
  title:"Avis clients",
  description:"Découvrez les avis des clients de SuperEquipe pour le déménagement, le nettoyage, le montage et le transport à Lausanne.",
  alternates:{canonical:"/avis"},
  openGraph:{title:"Avis clients | SuperEquipe",description:"Les expériences des clients de SuperEquipe à Lausanne et dans le canton de Vaud.",url:"/avis"},
};

export default function Layout({children}:{children:React.ReactNode}){return children;}
