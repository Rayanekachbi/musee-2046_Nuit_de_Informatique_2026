// Expositions éphémères : quatre tranches de 6 heures, heure de Paris
export interface Exposition {
  slug: string;
  titre: string;
  creneau: string;
  debut: number; // heure de début (0, 6, 12, 18)
  texte: string;
  oeuvres: string[];
}

export const EXPOSITIONS: Exposition[] = [
  {
    slug: 'pionnieres',
    titre: 'Pionnières',
    creneau: '00h – 06h',
    debut: 0,
    texte:
      "La nuit appartient à celles qui veillent. Cette exposition rassemble des pionnières : deux chercheuses qui ont appris à couper et réécrire l'ADN, une biochimiste qui a cru très tôt à l'ARN messager, une neurochirurgienne qui a aidé un homme paralysé à remarcher, une enseignante qui a repéré un objet céleste inconnu. Et, pour finir, une administratrice système imaginaire, gardienne des logs. Toutes ont osé regarder là où personne ne regardait encore. Prenez votre temps : la nuit est longue.",
    oeuvres: ['crispr', 'vaccins-arnm', 'remarcher', 'hannys-voorwerp', 'tasse-diagnostic'],
  },
  {
    slug: 'hasards-heureux',
    titre: 'Hasards heureux',
    creneau: '06h – 12h',
    debut: 6,
    texte:
      "Le matin, on croit que tout est planifié. Cette exposition prouve le contraire. Une enzyme rendue plus efficace par accident, un objet céleste repéré par une bénévole qui classait des galaxies, un coup de go d'abord pris pour une erreur, une toile qui boit le brouillard, inspirée par une toile d'araignée couverte de rosée : les grandes avancées ressemblent parfois à des maladresses. Encore faut-il les remarquer, les noter et oser les prendre au sérieux. C'est tout l'art du hasard heureux.",
    oeuvres: ['enzyme-plastique', 'hannys-voorwerp', 'alphago', 'parapluie-brouillard'],
  },
  {
    slug: 'force-du-collectif',
    titre: 'La force du collectif',
    creneau: '12h – 18h',
    debut: 12,
    texte:
      "Aucune de ces œuvres n'a de héros solitaire. Des joueurs en ligne qui résolvent une énigme de biologie, une autorité de certification gratuite qui protège le web de tout le monde, des pays qui signent ensemble un accord pour le climat, des collaborations scientifiques qui entendent l'espace vibrer, des étudiants qui codent toute une nuit. L'après-midi est le bon moment pour s'en souvenir : seul, on va plus vite ; ensemble, on va plus loin. Parfois même jusqu'aux étoiles, et retour.",
    oeuvres: ['foldit', 'lets-encrypt', 'accord-paris', 'ondes-gravitationnelles', 'nuit-info-2026'],
  },
  {
    slug: 'fabrique-en-europe',
    titre: 'Fabriqué en Europe',
    creneau: '18h – 24h',
    debut: 18,
    texte:
      "Le soir, l'exposition traverse l'Europe. Un atterrisseur posé sur une comète par l'Agence spatiale européenne, une interface née à Lausanne qui relie le cerveau à la moelle épinière, un vaccin à ARN messager développé par une entreprise de Mayence, un petit ordinateur conçu à Cambridge pour apprendre à programmer, un télescope lancé depuis la Guyane par une fusée européenne. Ces réussites rappellent que la coopération entre voisins, et bien au-delà, porte des projets que personne n'aurait menés seul.",
    oeuvres: ['philae', 'remarcher', 'vaccins-arnm', 'raspberry-pi', 'james-webb'],
  },
];
