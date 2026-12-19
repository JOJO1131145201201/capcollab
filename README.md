# CapCollab · Hub collaborateur (PWA)

Version **réduite au Hub**, inspirée d'IciCap (l'app interne des collaborateurs
de RATP Cap Île-de-France) : une connexion, un Hub avec 4 accès, et « Mes demandes ».

## Ce que contient l'app

```
Connexion (email + mot de passe)
   │
   └─ Hub
        ├─ Service ............... planning de la semaine, prise/fin de service
        ├─ Échange de service .... services proposés par les collègues
        ├─ Congés ................ soldes CP/RTT, demande, suivi
        ├─ Demande de ligne ...... changement de ligne, suivi
        └─ Mes demandes .......... congés + échanges + lignes, avec statuts
```

- Écran **Profil** accessible depuis la barre du haut : thème, notifications,
  déconnexion, réinitialisation.
- Données locales (`localStorage`), aucun backend.
- PWA installable (manifest + service worker).

## Comptes de démonstration

| Compte | Matricule | Mot de passe |
|---|---|---|
| Nadia Diallo (admin) | `AD-0087` | `demo1234` |
| Claire Moreau (collaboratrice) | `MG-1203` | `demo1234` |
| Yanis Bensaïd (collaborateur) | `CG-4471` | `demo1234` |

## Lancer

```bash
python -m http.server 8080
# puis http://localhost:8080
```

Ou simplement ouvrir `index.html`.

## Déploiement 24/24

Le site est 100 % statique : une fois hébergé, il tourne en continu sans serveur
à maintenir. Des fichiers de configuration sont déjà prêts
(`netlify.toml`, `vercel.json`, `.github/workflows/pages.yml`, `CNAME.example`).

### Option A · Netlify (le plus simple)
1. <https://app.netlify.com> → **Add new site** → **Deploy manually**.
2. Glisse-dépose le dossier `capcollab/`.
3. En ligne immédiatement sur `https://<nom>.netlify.app`.
4. Pour ton domaine : **Domain management** → **Add a domain**.

### Option B · Vercel
1. <https://vercel.com/new> → importe le dossier (ou `vercel` en CLI).
2. Aucune configuration : le site est statique.
3. **Settings → Domains** pour brancher le domaine.

### Option C · GitHub Pages
1. Pousse le dossier dans un dépôt GitHub (branche `main`).
2. **Settings → Pages** → Source : **GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` déploie automatiquement à chaque push.
4. Domaine perso : renomme `CNAME.example` en `CNAME` avec ton domaine.

### Nom de domaine
- `capcollab.com` est **déjà enregistré** (il affiche une page de parking) : il
  faudrait le racheter à son propriétaire, ou choisir un autre nom.
- Sans réponse DNS (donc probablement libres, à confirmer chez un registrar) :
  `capcollab.fr`, `capcollab.app`, `capcollab.io`, `capcollab.dev`,
  `moncapcollab.com`. `capcollab.net` semble pris.
- Une fois le domaine acheté (OVH, Gandi, Namecheap…), ajoute-le chez
  l'hébergeur puis crée les enregistrements DNS indiqués. Le **HTTPS est
  automatique** sur Netlify, Vercel et GitHub Pages.

## Fichiers

```
capcollab/
├─ index.html            # coquille + sprite d'icônes SVG
├─ css/app.css           # design system (navy #0A0182, orange #F1AA00, teal #00AA90)
├─ js/
│  ├─ data.js            # données de démo (lignes, planning type, services à échanger)
│  └─ app.js             # routeur + Hub + Service + Congés + Échanges + Demande de ligne + Profil
├─ icons/                # SVG + PNG (192, 512, maskable)
├─ manifest.webmanifest
└─ sw.js
```

## Limites

- Démo locale : pas de backend, pas de vraie authentification sécurisée.
- Données fictives (services, soldes, collègues).
- Projet indépendant, non affilié à RATP Cap Île-de-France ni à Blink.
