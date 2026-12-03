// Visite guidée avec Ada, guide temporelle venue de 2046 (qui oublie un peu)
export interface Arret {
  oeuvre: string;
  texte: string;
}

export const ADA_INTRO =
  'Bienvenue. Je m\'appelle Ada, et je suis — j\'étais ? — guide au Musée 2046. Suivez-moi et marchez vite : ma mémoire a des trous.';

export const ADA_EPILOGUE =
  'Fin de la visite. Le reste n\'est plus un souvenir : c\'est un chantier. Et vous en faites partie.';

export const ARRETS: Arret[] = [
  {
    oeuvre: 'cellules-ips',
    texte:
      "Commençons par le commencement : Kyoto, 2006. Une équipe apprend à faire remonter le temps à des cellules adultes. J'aimerais bien qu'on fasse pareil avec ma mémoire. Regardez l'artefact : il a l'air hésitant, comme une cellule qui n'a pas encore choisi son métier.",
  },
  {
    oeuvre: 'smartphone',
    texte:
      "2007. Ou 2008 ? Non, 2007 : le téléphone devient un ordinateur que l'on glisse dans sa poche. En 2046, on en retrouve encore au fond des tiroirs, avec des chargeurs que plus personne ne sait brancher. Avancez, mais ne regardez pas votre écran en marchant.",
  },
  {
    oeuvre: 'foldit',
    texte:
      "Ici, des joueurs en ligne ont résolu en quelques semaines une énigme qui bloquait les chercheurs depuis des années. Comme quoi, jouer aux jeux vidéo, ce n'est pas toujours perdre son temps. Ne le répétez pas trop fort.",
  },
  {
    oeuvre: 'crispr',
    texte:
      "2012 : deux chercheuses mettent au point des ciseaux pour couper l'ADN. Des ciseaux très, très petits. Je les ai cherchés partout dans le musée, impossible de les retrouver. Ce n'est pas grave : l'important, c'est l'idée, et le débat qu'elle a ouvert.",
  },
  {
    oeuvre: 'accord-paris',
    texte:
      "Le Bourget, décembre 2015. C'était en 2015… ou 2051 ? Non, 2015. Presque tous les pays du monde se mettent d'accord sur un cap : un degré et demi. Croyez-moi, en 2046, tout le monde connaît ce chiffre par cœur.",
  },
  {
    oeuvre: 'ondes-gravitationnelles',
    texte:
      "Toujours 2015 : pour la première fois, on entend l'espace vibrer. Deux trous noirs ont fusionné très loin d'ici, et nous avons capté leur écho. Tendez l'oreille… Rien ? Moi non plus. Il faut un détecteur géant, et beaucoup de patience.",
  },
  {
    oeuvre: 'vaccins-arnm',
    texte:
      "2020, une année que personne n'a oubliée, pas même moi. Des vaccins d'un genre nouveau sont prêts en moins d'un an, grâce à des années de recherche que presque personne ne remarquait. Retenez ceci : la science patiente finit par payer.",
  },
  {
    oeuvre: 'nuit-info-2026',
    texte: 'Ici, la ligne du présent. Ce qui suit n\'est pas encore arrivé. Faites attention où vous marchez.',
  },
  {
    oeuvre: 'web-leger',
    texte:
      "Nous voici dans les souvenirs du futur. En 2031, le web a enfin maigri : des pages légères, qui s'affichent tout de suite. On raconte que l'idée est née pendant une nuit de programmation. Une nuit comme celle-ci, peut-être.",
  },
  {
    oeuvre: 'station-shackleton',
    texte:
      "2035, au pôle Sud… de la Lune. Une base où l'on vit toute l'année, avec de l'eau tirée de la glace des cratères. J'y ai passé des vacances, je crois. Ou alors je l'ai rêvé : les deux sont possibles.",
  },
  {
    oeuvre: 'fin-paludisme',
    texte:
      "2041. Une maladie très ancienne disparaît, grâce à des vaccins, mais surtout grâce à des soignants de village. Ce sont mes héros préférés, et personne ne connaît leurs noms. Retenez au moins ceci : on peut changer le monde village par village.",
  },
  {
    oeuvre: 'mars-premiers-pas',
    texte:
      "Dernier arrêt : 2042, des pas rouges sur Mars. Six personnes, plusieurs pays, un seul équipage. Je me souviens de la poussière et des applaudissements. Pour la suite… il faudra que vous l'écriviez vous-mêmes.",
  },
];

export const numeroArret = (i: number) => String(i + 1).padStart(2, '0');
