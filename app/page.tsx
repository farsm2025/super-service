import Image from "next/image";
import Link from "next/link";
import { HeroVideoCarousel } from "./ui/hero-video-carousel";
import { Testimonials } from "./ui/testimonials";
import { Header } from "./ui/header";
import { MobileActions } from "./ui/mobile-actions";
import { Realizations } from "./ui/realizations";
import { Footer } from "./ui/footer";
import { getPublishedTestimonials } from "../lib/sanity";
import { testimonials } from "./data/testimonials";
import { SITE_URL } from "../lib/site";

const services = [
  { icon: "moving" as const, title: "Déménagement", text: "Déménagements privés et professionnels à Lausanne et dans tout le canton de Vaud, avec protection soignée de vos biens.", href: "/services/demenagement", image: "/images/demenagement/equipe-demenagement-lausanne.webp", alt: "Équipe de déménagement à Lausanne" },
  { icon: "cleaning" as const, title: "Nettoyage", text: "Nettoyage de fin de bail, bureaux et fin de chantier. Une remise en état complète, prête pour votre état des lieux.", href: "/services/nettoyage", image: "/images/nettoyage/nettoyage-vitres-lausanne.webp", alt: "Nettoyage professionnel de vitres" },
  { icon: "truck" as const, title: "Location de camions", text: "Quatre camions au choix : Iveco Daily 17 m³, Citroën Jumper, Renault Maxity et Ford Transit 20 m³, avec ou sans chauffeur.", href: "/services/location-camion", image: "/images/location-camion/citroen-jumper-exterieur.webp", alt: "Camion Citroën Jumper de location" },
  { icon: "delivery" as const, title: "Transport & livraison", text: "Transport de meubles et objets volumineux, livraison à domicile et solutions ponctuelles avec véhicule adapté.", href: "/services/transport-et-livraison", image: "/images/transport-debarras/transport-livraison-lausanne.webp", alt: "Transport et livraison de meubles" },
  { icon: "assembly" as const, title: "Montage de meubles", text: "Démontage, transport et remontage d’armoires, lits, étagères et autres meubles, avec fixation si nécessaire.", href: "/services/montage-de-meubles", image: "/images/montage-meubles/montage-meuble-lausanne.webp", alt: "Montage professionnel de meubles" },
  { icon: "recycling" as const, title: "Débarras", text: "Débarras de caves, appartements, bureaux et chantiers avec tri et évacuation responsable des encombrants.", href: "/services/debarras", image: "/images/debarras/debarras-cave-lausanne.webp", alt: "Débarras de cave" },
  { icon: "tools" as const, title: "Petits travaux", text: "Bricolage, petites interventions électriques, fixation d’éléments au mur, jardinage et taille de haies.", href: "/services/petits-travaux-jardinage", image: "/images/petits-travaux-jardinage/entretien-jardin-lausanne.webp", alt: "Entretien de jardin" },
];

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: "SuperEquipe Lausanne",
  alternateName: "SuperEquipe",
  inLanguage: "fr-CH",
  publisher: { "@id": `${SITE_URL}/#organization` },
};

const steps = [
  ["01", "Vous nous contactez", "Par téléphone, WhatsApp ou formulaire. Expliquez-nous simplement votre besoin."],
  ["02", "Nous préparons le devis", "Vous recevez une réponse claire et un devis gratuit sous 24 h."],
  ["03", "Nous intervenons", "Notre équipe arrive à l’heure, équipée et organisée pour réaliser la prestation."],
  ["04", "Vous contrôlez", "Nous vérifions le résultat avec vous avant de terminer l’intervention."],
];

type SearchParams=Promise<Record<string,string|string[]|undefined>>;

export default async function Home({searchParams}:{searchParams:SearchParams}) {
  const params=await searchParams;
  const publishedTestimonials=await getPublishedTestimonials();
  const reviewItems=[...publishedTestimonials,...testimonials.map((item,index)=>({...item,_id:`legacy-${index}`,rating:5}))];
  const reviewSent=params.avis==="envoye";
  return <main>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(websiteSchema).replace(/</g, "\\u003c")}} />
    <Header reviewCount={reviewItems.length}/>
    <div className="hero-with-cartons">
      <HeroVideoCarousel />
      <Link className="cartons-home-card" href="/services/cartons-demenagement" aria-label="Découvrir les cartons de déménagement">
        <span className="cartons-home-badge">Bientôt disponible</span>
        <strong>Commande de cartons pour déménagement</strong>
        <span className="cartons-home-link">Découvrir les formats <span>→</span></span>
      </Link>
    </div>
    <section className="trust-strip" aria-label="Nos engagements">
      <div><strong>24 h</strong><span>pour votre devis gratuit</span></div><div><strong>Vaud</strong><span>Lausanne et tout le canton</span></div><div><strong>6j/7</strong><span>du lundi au samedi</span></div><div><strong>5★</strong><span>des clients satisfaits</span></div>
    </section>
    <section className="section intro" id="services">
      <div className="section-heading"><p className="eyebrow">Un seul partenaire, plusieurs solutions</p><h2>Déménagement, nettoyage et location de camion</h2><p>Particuliers, entreprises et régies : pour un <Link className="contextual-link" href="/services/demenagement">déménagement à Lausanne</Link>, un <Link className="contextual-link" href="/services/nettoyage">nettoyage de fin de bail</Link> ou un <Link className="contextual-link" href="/services/transport-et-livraison">transport de meubles</Link> ou une <Link className="contextual-link" href="/services/location-camion">location de camion avec ou sans chauffeur</Link>, SuperEquipe coordonne vos prestations sans multiplier les interlocuteurs.</p></div>
      <div className="service-grid">{services.map((s, i) => <article className={`service-card ${i < 3 ? "featured" : ""}`} key={s.title}><div className="home-service-photo"><Image src={s.image} alt={s.alt} fill sizes="(max-width:680px) 90vw, (max-width:1000px) 45vw, 350px"/></div><h3>{s.title}</h3><p>{s.text}</p><Link href={s.href}>Découvrir le service <span>→</span></Link></article>)}</div>
      <div className="services-overview-action"><Link className="button button-outline" href="/services">Voir tous nos services</Link></div>
      <aside className="truck-highlight"><div className="truck-highlight-image"><Image src="/images/location-camion/citroen-jumper-exterieur.webp" alt="Camion Citroën Jumper de la flotte de quatre véhicules à louer à Lausanne" fill sizes="(max-width:900px) 100vw,50vw"/></div><div><p className="eyebrow light">Avec ou sans chauffeur</p><h3>Quatre camions de 17 à 20 m³</h3><p>Choisissez l’Iveco Daily 17 m³ ou l’un de nos trois camions de 20 m³, avec ou sans chauffeur.</p><Link className="button button-white" href="/services/location-camion">Comparer les véhicules</Link></div></aside>
    </section>
    <section className="split-section" id="a-propos">
      <div className="split-visual"><Image src="/images/superequipe/logo-site-1320.webp" alt="Équipe SuperEquipe pour le déménagement, le nettoyage et les petits travaux" width={1320} height={666} sizes="(max-width: 900px) 100vw, 50vw" /></div>
      <div className="split-copy"><p className="eyebrow light">Notre différence</p><h2>Une équipe polyvalente, un service simple et soigné</h2><p>Basée à Lausanne, notre équipe intervient pour vos déménagements, nettoyages et besoins multiservices dans tout le canton de Vaud.</p><ul className="check-list"><li>Un interlocuteur unique pour organiser votre intervention</li><li>Des prestations adaptées aux particuliers et aux entreprises</li><li>Une réponse rapide et un devis gratuit sous 24 h</li><li>Un travail contrôlé avec vous avant notre départ</li></ul><Link className="button button-white" href="/devis">Parler de mon projet</Link></div>
    </section>
    <Realizations featuredOnly />
    <Testimonials items={reviewItems} reviewSent={reviewSent}/>
    <section className="section process"><div className="section-heading compact"><p className="eyebrow">Comment ça marche ?</p><h2>Votre intervention en quatre étapes</h2></div><div className="steps">{steps.map(([n,t,x]) => <article key={n}><span>{n}</span><h3>{t}</h3><p>{x}</p></article>)}</div></section>
    <section className="service-area"><div><p className="eyebrow light">Zone d’intervention</p><h2>Lausanne et tout le canton de Vaud</h2><p>Lausanne, Prilly, Renens, Pully, Morges, Nyon, Yverdon-les-Bains, Vevey, Montreux et les communes environnantes.</p></div><Link className="button button-white" href="/devis">Demander un devis dans ma région</Link></section>
    <section className="cta-section" id="contact"><p className="eyebrow">Besoin d’un coup de main ?</p><h2>Planifiez votre visite ou votre intervention</h2><p>Choisissez vos disponibilités en ligne. SuperEquipe vous confirme ensuite la date définitive.</p><div className="hero-actions center"><Link className="button button-primary" href="/rendez-vous">Prenez rendez-vous</Link><Link className="button button-outline" href="/devis">Demander un devis</Link><a className="button button-whatsapp" href="https://wa.me/41783223368">WhatsApp</a></div></section>
    <Footer />
    <MobileActions />
  </main>;
}
