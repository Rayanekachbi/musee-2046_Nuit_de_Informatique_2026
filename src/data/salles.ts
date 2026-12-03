// Les six salles thématiques du musée
export const SALLE_SLUGS = ['reseaux', 'vivant', 'planete', 'cosmos', 'communs', 'insolites'] as const;
export type SalleSlug = (typeof SALLE_SLUGS)[number];

export interface Salle {
  slug: SalleSlug;
  numero: string;
  nom: string;
  nomCourt: string;
  accroche: string;
  intro: string;
}

export const SALLES: Salle[] = [
  {
    slug: 'reseaux',
    numero: '01',
    nom: 'Réseaux & savoirs',
    nomCourt: 'Réseaux',
    accroche: 'Le jour où le savoir a tenu dans une poche.',
    intro:
      "En quarante ans, l'information a changé de nature. Elle dormait dans des bibliothèques ; elle a fini par tenir dans une poche, puis dans des réseaux que tout le monde partage. Des téléphones aux intelligences artificielles, cette salle raconte comment le savoir est devenu un bien commun, disponible presque partout. Et comment il a fallu apprendre à le trier, à le traduire et à le conserver, sans s'y noyer ni le gaspiller.",
  },
  {
    slug: 'vivant',
    numero: '02',
    nom: 'Le vivant',
    nomCourt: 'Vivant',
    accroche: 'Réparer, soigner, comprendre.',
    intro:
      "Ici, l'humanité a appris à lire le vivant, puis à le corriger avec délicatesse. Des cellules qui remontent le temps, des ciseaux moléculaires, des vaccins écrits comme des messages, des protéines enfin dépliées : la biologie est devenue une science de la réparation. Cette salle célèbre les chercheuses et les chercheurs qui ont changé des intuitions fragiles en soins, et toutes les personnes qui les ont portés jusqu'aux patients.",
  },
  {
    slug: 'planete',
    numero: '03',
    nom: 'La planète',
    nomCourt: 'Planète',
    accroche: 'Réparer la maison commune.',
    intro:
      "Il a fallu admettre que la Terre n'était pas un décor mais une maison, la seule. Cette salle rassemble les moments où l'humanité a choisi de la réparer : un accord signé par presque tous les pays, un soleil devenu bon marché, une couche d'ozone qui se referme. Puis viennent les souvenirs du futur : des villes qui boivent la pluie, un béton qui respire, des récifs qui renaissent. Rien n'était gagné d'avance.",
  },
  {
    slug: 'cosmos',
    numero: '04',
    nom: 'Le cosmos',
    nomCourt: 'Cosmos',
    accroche: 'Regarder plus loin pour se comprendre.',
    intro:
      "Chaque fois que nous avons regardé plus loin, nous avons appris quelque chose sur nous-mêmes. Des robots posés sur Mars et sur une comète, l'espace qui vibre, le portrait d'un trou noir, un astéroïde poussé de côté : cette salle suit la curiosité humaine jusqu'aux confins. Elle se termine sur des pas rouges, ceux d'un équipage qui a rappelé que les grandes aventures sont toujours collectives.",
  },
  {
    slug: 'communs',
    numero: '05',
    nom: 'Les communs',
    nomCourt: 'Communs',
    accroche: 'Ce qui appartient à tout le monde.',
    intro:
      "Certaines réussites n'ont pas de propriétaire. Une règle d'accessibilité, un cadenas gratuit pour le web, un ordinateur à petit prix, une banque dans un simple SMS : ces outils ont agrandi le cercle des personnes qui comptent. Cette salle rend hommage à celles et ceux qui ont construit pour tout le monde, et à une idée toute simple : un progrès réservé à quelques-uns n'est qu'un demi-progrès.",
  },
  {
    slug: 'insolites',
    numero: '06',
    nom: 'Hasards heureux & inventions insolites',
    nomCourt: 'Insolites',
    accroche: 'Collectifs passionnés, accidents géniaux et inventeurs un peu fous.',
    intro:
      "Toutes les découvertes ne naissent pas dans un laboratoire bien rangé. Certaines viennent d'une enseignante qui classe des galaxies sur son temps libre, de joueurs en ligne, d'une expérience qui tourne autrement que prévu, ou d'une nuit blanche entre étudiants. Cette salle célèbre l'imprévu, la bidouille et l'humour : la preuve que l'on peut changer le monde en s'amusant, et parfois en cherchant tout autre chose.",
  },
];

export const salleParSlug = (slug: string): Salle | undefined => SALLES.find((s) => s.slug === slug);
