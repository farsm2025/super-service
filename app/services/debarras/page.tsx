import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../ui/page-shell";
import { Realizations } from "../../ui/realizations";
import { ServiceGallery, type ServicePhoto } from "../../ui/service-gallery";

export const metadata: Metadata = {
  title: "Service de débarras à Lausanne et dans le canton de Vaud",
  description:
    "Débarras d’appartements, maisons et caves, enlèvement de meubles et d’électroménager encombrants, tri et évacuation à Lausanne et dans le canton de Vaud.",
  alternates: { canonical: "/services/debarras" },
  openGraph: {
    title: "Service de débarras à Lausanne | Super-Service",
    description:
      "Tri, chargement, transport et évacuation des encombrants à Lausanne et dans le canton de Vaud.",
    url: "/services/debarras",
    images: [
      {
        url: "/images/debarras/debarras-cave-lausanne.webp",
        width: 1200,
        height: 900,
        alt: "Cave encombrée à débarrasser à Lausanne",
      },
    ],
  },
};

const photos: ServicePhoto[] = [
  {
    src: "/images/debarras/debarras-cave-lausanne.webp",
    alt: "Cave encombrée de meubles et de cartons avant un débarras à Lausanne",
    caption: "Débarras de caves, greniers et espaces de stockage",
  },
  {
    src: "/images/debarras/debarras-maison-lausanne.webp",
    alt: "Meubles et cartons à évacuer lors du débarras d’une maison à Lausanne",
    caption: "Tri et évacuation des meubles et objets encombrants",
  },
];

export default function Page() {
  return (
    <PageShell
      eyebrow="Tri & évacuation"
      breadcrumbLabel="Débarras"
      title="Service de débarras à Lausanne et dans le canton de Vaud"
      intro="Appartement, maison, cave, bureau ou chantier : nous organisons le débarras selon le volume et les accès."
    >
      <section className="content-section">
        <div className="content-lead">
          <h2>Libérez votre espace sans gérer seul la manutention</h2>
          <p>
            Nous évaluons les objets à retirer, préparons le chargement et
            organisons leur évacuation de manière responsable. Une fois les lieux
            vidés, un{" "}
            <Link className="contextual-link" href="/services/nettoyage">
              nettoyage professionnel
            </Link>{" "}
            peut compléter l’intervention.
          </p>
        </div>

        <ServiceGallery
          id="debarras-en-images"
          eyebrow="Une prise en charge complète"
          title="Du tri au transport des encombrants"
          photos={photos}
        />

        <div className="detail-grid">
          <article>
            <h3>Appartements et maisons</h3>
            <p>
              Débarras complet ou partiel après un{" "}
              <Link className="contextual-link" href="/services/demenagement">
                déménagement
              </Link>
              , une succession ou un changement d’aménagement.
            </p>
          </article>
          <article>
            <h3>Caves et locaux</h3>
            <p>
              Retrait des meubles, cartons et objets accumulés dans les caves,
              greniers, bureaux et espaces de stockage.
            </p>
          </article>
          <article>
            <h3>Meubles et électroménager encombrants</h3>
            <p>
              Nous évaluons avec vous les meubles et appareils à enlever, comme
              un réfrigérateur ou un lave-linge, selon leur volume, leur état et
              les conditions d’accès.
            </p>
          </article>
          <article>
            <h3>Tri et chargement</h3>
            <p>
              Les objets sont regroupés, triés puis chargés avec une organisation
              adaptée aux accès et au volume.
            </p>
          </article>
          <article>
            <h3>Transport et évacuation</h3>
            <p>
              Les encombrants sont transportés vers une filière appropriée en
              tenant compte des possibilités de réemploi et de recyclage. Pour
              déplacer les objets que vous souhaitez conserver, découvrez notre{" "}
              <Link
                className="contextual-link"
                href="/services/transport-et-livraison"
              >
                transport et livraison
              </Link>
              .
            </p>
          </article>
        </div>
      </section>

      <section className="content-section" aria-labelledby="deroulement-debarras">
        <div className="content-lead">
          <h2 id="deroulement-debarras">Comment se déroule un débarras ?</h2>
          <p>
            Chaque intervention est organisée selon les objets à retirer, le
            volume et les accès. Ces étapes permettent de préparer une demande
            adaptée à votre situation.
          </p>
        </div>

        <div className="detail-grid">
          <article>
            <h3>1. Vous décrivez les objets</h3>
            <p>
              Indiquez ce qui doit rester et ce qui doit être enlevé, notamment
              les meubles, cartons et appareils électroménagers encombrants.
            </p>
          </article>
          <article>
            <h3>2. Nous évaluons le volume</h3>
            <p>
              Le nombre de pièces et une estimation du volume nous aident à
              prévoir le véhicule et le temps nécessaires.
            </p>
          </article>
          <article>
            <h3>3. Nous vérifions les accès</h3>
            <p>
              L’étage, la présence d’un ascenseur, les escaliers, la distance de
              portage et la possibilité de stationner près du logement sont
              utiles à connaître.
            </p>
          </article>
          <article>
            <h3>4. Nous préparons la proposition</h3>
            <p>
              Avec ces éléments et quelques photos, nous pouvons mieux évaluer
              votre demande et vous répondre avec une proposition adaptée.
            </p>
          </article>
        </div>
      </section>

      <section className="content-section" aria-labelledby="demande-devis-debarras">
        <div className="content-lead">
          <h2 id="demande-devis-debarras">
            Que préciser pour recevoir un devis de débarras ?
          </h2>
          <p>
            Pour préparer votre demande, indiquez la commune, le type de lieu à
            débarrasser, les objets concernés et le volume approximatif.
          </p>
          <p>
            Précisez aussi l’étage, la présence d’un ascenseur, les escaliers,
            les conditions de stationnement et toute difficulté d’accès. Des
            photos d’ensemble et des objets volumineux nous aident à mieux
            comprendre le travail à prévoir.
          </p>
          <p>
            Le formulaire de devis ne permet pas de joindre des fichiers.
            Après l’envoi de votre demande, vous pouvez transmettre vos photos
            par{" "}
            <a className="contextual-link" href="https://wa.me/41783223368">
              WhatsApp
            </a>{" "}
            en rappelant votre nom et la commune concernée.
          </p>
          <p>
            Vous pouvez transmettre les autres informations dans votre{" "}
            <Link className="contextual-link" href="/devis">
              demande de devis gratuite
            </Link>
            . Nous vous recontactons pour préciser les détails si nécessaire.
          </p>
        </div>
      </section>

      <Realizations service="debarras" />
    </PageShell>
  );
}
