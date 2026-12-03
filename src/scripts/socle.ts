// Comportements communs à toutes les pages, regroupés dans un seul module mis en cache :
// repli command/commandfor, widget « souvenirs restants », mode Confort, menu, jauge mémoire, signalement.
import { mesureRapide, mesurerMemoire } from '../lib/memoire-client';

const racine = document.documentElement;

/** Minuteur répété, mis en pause quand l'onglet est caché */
function minuteur(fn: () => void, ms: number) {
  let id = 0;
  const lancer = () => {
    clearInterval(id);
    fn();
    id = window.setInterval(fn, ms);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? clearInterval(id) : lancer()));
  return lancer;
}

// 1. Repli pour les navigateurs sans attributs command/commandfor sur les boutons
if (!('command' in HTMLButtonElement.prototype)) {
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[commandfor]');
    if (!b) return;
    const d = document.getElementById(b.getAttribute('commandfor') ?? '') as HTMLDialogElement | null;
    const c = b.getAttribute('command');
    if (!d) return;
    if (c === 'show-modal' && !d.open) d.showModal();
    else if (c === 'close') d.close();
  });
}

// 2. Souvenirs restants : -1 % toutes les 2 minutes de session, jamais sous 12 %
{
  const cibles = document.querySelectorAll<HTMLElement>('[data-souvenirs]');
  let debut = Date.now();
  try {
    const s = sessionStorage.getItem('musee-debut');
    if (s) debut = Number(s);
    else sessionStorage.setItem('musee-debut', String(debut));
  } catch {
    /* sans stockage : on compte depuis le chargement de la page */
  }
  if (cibles.length) {
    minuteur(() => {
      const pct = String(Math.max(12, 97 - Math.floor((Date.now() - debut) / 120000)));
      cibles.forEach((c) => (c.textContent = pct));
    }, 30000)();
  }
}

// 3. Mode Confort (classe posée avant l'affichage par un script inline dans le <head>)
{
  const boutons = document.querySelectorAll<HTMLButtonElement>('[data-confort]');
  const sync = () => boutons.forEach((b) => b.setAttribute('aria-pressed', String(racine.classList.contains('confort'))));
  sync();
  boutons.forEach((b) =>
    b.addEventListener('click', () => {
      const actif = racine.classList.toggle('confort');
      try {
        localStorage.setItem('musee-confort', actif ? '1' : '0');
      } catch {
        /* stockage indisponible : le mode reste actif pour cette page */
      }
      sync();
    }),
  );
}

// 4. Menu mobile : se ferme quand on choisit un lien
{
  const menu = document.getElementById('menu-mobile') as HTMLDialogElement | null;
  menu?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) menu.close();
  });
}

// 5. Jauge mémoire du pied de page : toutes les 30 s, en pause onglet caché
{
  const val = document.querySelector<HTMLElement>('[data-jauge-val]');
  const rempli = document.querySelector<HTMLElement>('[data-jauge-rempli]');
  let averti = false;
  const tick = async () => {
    // Première valeur instantanée, remplacée par la mesure précise quand elle arrive
    const rapide = mesureRapide();
    if (rapide && val && !val.dataset.mesure) {
      const r = rapide.octets / 1048576;
      val.textContent = `${r < 10 ? r.toFixed(1).replace('.', ',') : Math.round(r)} Mo`;
    }
    const m = await mesurerMemoire();
    if (val) val.dataset.mesure = '1';
    if (!val || !rempli) return;
    if (m === null) {
      val.textContent = 'mesure disponible sous Chrome';
      return;
    }
    const mo = m.octets / 1048576;
    val.textContent = `${mo < 10 ? mo.toFixed(1).replace('.', ',') : Math.round(mo)} Mo`;
    rempli.style.transform = `scaleX(${Math.min(1, mo / 300).toFixed(3)})`;
    if (mo > 250 && !averti) {
      averti = true;
      window.__musee?.log('warn', `Mémoire élevée côté navigateur : ${Math.round(mo)} Mo`, { mo: Math.round(mo), methode: m.methode });
    }
    document.dispatchEvent(new CustomEvent('musee:memoire', { detail: { mo, methode: m.methode } }));
  };
  if (val) {
    const lancer = minuteur(tick, 30000);
    // Première mesure quand le navigateur est au repos
    if ('requestIdleCallback' in window) requestIdleCallback(lancer, { timeout: 3000 });
    else setTimeout(lancer, 1500);
  }
}

// 6. Signalement : envoi en JSON avec l'URL, l'heure du navigateur, la session et les 10 dernières erreurs
{
  const form = document.querySelector<HTMLFormElement>('[data-signaler]');
  const etat = document.querySelector<HTMLElement>('[data-signaler-etat]');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity() || !etat) return;
    const donnees = new FormData(form);
    const bouton = form.querySelector<HTMLButtonElement>('button[type=submit]');
    if (bouton) bouton.disabled = true;
    etat.textContent = 'Envoi en cours…';
    try {
      const rep = await fetch('/api/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: String(donnees.get('message') ?? ''),
          url: location.href,
          incident: String(donnees.get('incident') ?? ''),
          dateNavigateur: new Date().toString(),
          sessionId: window.__musee?.sid ?? null,
          erreurs: window.__musee?.recent() ?? [],
        }),
      });
      const json = await rep.json().catch(() => ({}));
      if (!rep.ok || !json.reference) throw new Error(json.erreur ?? `statut ${rep.status}`);
      etat.textContent = `Merci. Votre référence : ${json.reference}. Donnez-la à l'équipe si besoin.`;
      const zone = form.querySelector('textarea');
      if (zone) zone.value = '';
    } catch {
      etat.textContent = "L'envoi a échoué. Réessayez dans un instant : votre message est toujours là.";
    } finally {
      if (bouton) bouton.disabled = false;
    }
  });
}
