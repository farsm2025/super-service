import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import {PrivacyBanner} from "./ui/privacy-banner";
import {AnalyticsTracker} from "./ui/analytics-tracker";
import {SITE_LAUNCHED, SITE_URL, absoluteUrl} from "../lib/site";

const inter = Inter({subsets:["latin"], variable:"--font-inter", display:"swap"});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "SuperEquipe Lausanne | Déménagement et multiservices", template: "%s | SuperEquipe" },
  description: "Entreprise de déménagement et multiservices à Lausanne : nettoyage de fin de bail, location de camions avec ou sans chauffeur de 17 m³ et 20 m³, transport et débarras. Devis gratuit sous 24 h.",
  keywords: ["déménagement Lausanne", "nettoyage fin de bail Lausanne", "location camion Lausanne", "location camion avec chauffeur Lausanne", "location camion sans chauffeur Vaud", "entreprise multiservices Vaud", "débarras Lausanne"],
  openGraph: { type: "website", locale: "fr_CH", siteName: "SuperEquipe Lausanne", title: "SuperEquipe Lausanne | Déménagement et multiservices", description: "Déménagement, nettoyage et multiservices. Devis gratuit sous 24 h.", url: "/", images: [{ url: "/images/superequipe/logo-site-1320.webp", width: 1320, height: 668, alt: "SUPEREQUIPE.ch — Déménagement et multiservices" }] },
  twitter: { card: "summary_large_image", title: "SuperEquipe Lausanne", description: "Déménagement, nettoyage et multiservices dans le canton de Vaud.", images: ["/images/superequipe/logo-site-1320.webp"] },
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/superequipe-favicon.png", type: "image/png", sizes: "96x96" }],
    shortcut: "/superequipe-favicon.png",
    apple: [{url:"/superequipe-icon.png",sizes:"192x192",type:"image/png"}],
  },
  appleWebApp: {capable:true,title:process.env.VERCEL_ENV==="preview"?"SuperEquipe Test":"SuperEquipe"},
  robots: {
    index: SITE_LAUNCHED,
    follow: SITE_LAUNCHED,
    noarchive: !SITE_LAUNCHED,
    googleBot: {
      index: SITE_LAUNCHED,
      follow: SITE_LAUNCHED,
      noimageindex: !SITE_LAUNCHED,
    },
  },
};
const schema = { "@context":"https://schema.org", "@type":"MovingCompany", "@id":`${SITE_URL}/#organization`, name:"SuperEquipe", alternateName:"SuperEquipe Lausanne", url:SITE_URL, image:absoluteUrl("/images/superequipe/logo-site-1320.webp"), logo:absoluteUrl("/images/superequipe/logo-site-1320.webp"), telephone:"+41783223368", email:"info@superequipe.ch", areaServed:{"@type":"AdministrativeArea",name:"Canton de Vaud"}, openingHoursSpecification:[{"@type":"OpeningHoursSpecification",dayOfWeek:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],opens:"07:30",closes:"17:00"}], priceRange:"CHF" };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="fr" className={inter.variable}><body><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema)}} />{children}<AnalyticsTracker/><PrivacyBanner/></body></html>; }
