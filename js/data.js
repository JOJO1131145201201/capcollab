/* CapCollab · données de démonstration (aucun backend) */
window.CAP_DATA = {

  roles: [
    { id: "driver",  label: "Conducteur",     desc: "Planning, services, documents",   icon: "i-bus" },
    { id: "manager", label: "Manager",        desc: "Équipe, congés, échanges",        icon: "i-team" },
    { id: "admin",   label: "Administration", desc: "Annonces, collaborateurs, RH",    icon: "i-shield" }
  ],

  users: {
    driver:  { firstName: "Yanis", lastName: "Bensaïd",  roleLabel: "Conducteur de bus",       unit: "Dépôt Rive Gauche",  matricule: "CG-4471", initials: "YB" },
    manager: { firstName: "Claire", lastName: "Moreau",  roleLabel: "Manager d'exploitation",  unit: "Rive Gauche",        matricule: "MG-1203", initials: "CM" },
    admin:   { firstName: "Nadia", lastName: "Diallo",   roleLabel: "Administration · RH",     unit: "Siège · Saint-Denis", matricule: "AD-0087", initials: "ND" }
  },

  lines: ["169", "171", "260", "70", "82", "PC1"],

  depots: ["Dépôt Rive Gauche", "Dépôt Nord", "Dépôt Sud"],

  // Modèle de semaine : par jour (0 = lundi), un service ou du repos.
  weekPattern: [
    { type: "morning",   start: "05:12", end: "13:24", line: "169", service: "Service 214", place: "Dépôt Rive Gauche" },
    { type: "afternoon", start: "13:02", end: "21:10", line: "70",  service: "Service 118", place: "Dépôt Rive Gauche" },
    { type: "rest" },
    { type: "morning",   start: "05:38", end: "13:50", line: "PC1", service: "Service 302", place: "Dépôt Nord" },
    { type: "morning",   start: "06:05", end: "14:17", line: "171", service: "Service 087", place: "Dépôt Rive Gauche" },
    { type: "rest" },
    { type: "rest" }
  ],

  team: [
    { name: "Yanis Bensaïd",  role: "Conducteur",     unit: "Dépôt Rive Gauche", status: "En service", phone: "06 12 34 56 78", email: "y.bensaid@cap-idf.example" },
    { name: "Claire Moreau",  role: "Manager",        unit: "Rive Gauche",       status: "Au bureau",   phone: "06 23 45 67 89", email: "c.moreau@cap-idf.example" },
    { name: "Nadia Diallo",   role: "Administration", unit: "Siège",             status: "Au bureau",   phone: "06 34 56 78 90", email: "n.diallo@cap-idf.example" },
    { name: "Marc Lefèvre",   role: "Conducteur",     unit: "Dépôt Nord",        status: "Repos",       phone: "06 45 67 89 01", email: "m.lefevre@cap-idf.example" },
    { name: "Sofia Benali",   role: "Conductrice",    unit: "Dépôt Rive Gauche", status: "En service",  phone: "06 56 78 90 12", email: "s.benali@cap-idf.example" },
    { name: "Thomas Girard",  role: "Contrôleur",     unit: "Rive Gauche",       status: "En tournée",  phone: "06 67 89 01 23", email: "t.girard@cap-idf.example" },
    { name: "Aïcha Koné",     role: "Conductrice",    unit: "Dépôt Sud",         status: "Congé",       phone: "06 78 90 12 34", email: "a.kone@cap-idf.example" },
    { name: "Pierre Lambert", role: "Maintenance",    unit: "Dépôt Rive Gauche", status: "Atelier",     phone: "06 89 01 23 45", email: "p.lambert@cap-idf.example" }
  ],

  events: [
    { id: "ev1", title: "Permanence mutuelle", desc: "Un conseiller répond à tes questions. Sans rendez-vous.", dateOffset: 4, time: "14:00 – 17:00", place: "Dépôt Rive Gauche · salle B2", tag: "RH" },
    { id: "ev2", title: "Réunion sécurité mensuelle", desc: "Retour sur les incidents du mois et consignes.", dateOffset: 6, time: "09:00 – 10:30", place: "Dépôt Nord · amphithéâtre", tag: "Sécurité" },
    { id: "ev3", title: "Café des nouveaux arrivants", desc: "Rencontre avec les équipes RH et les managers.", dateOffset: 11, time: "10:00 – 11:30", place: "Siège · hall", tag: "Vie de l'entreprise" },
    { id: "ev4", title: "Formation conduite éco-responsable", desc: "Session pratique, places limitées (12).", dateOffset: 13, time: "08:30 – 16:30", place: "Centre de formation", tag: "Formation" }
  ],

  org: {
    name: "RATP Cap Île-de-France",
    role: "Direction générale",
    children: [
      { name: "Exploitation", role: "Direction exploitation", children: [
        { name: "Dépôt Rive Gauche", role: "Site d'exploitation", children: [] },
        { name: "Dépôt Nord", role: "Site d'exploitation", children: [] },
        { name: "Dépôt Sud", role: "Site d'exploitation", children: [] }
      ] },
      { name: "Ressources humaines", role: "Direction RH", children: [
        { name: "Recrutement & formation", role: "Service", children: [] },
        { name: "Paie & administration", role: "Service", children: [] }
      ] },
      { name: "Maintenance", role: "Direction technique", children: [
        { name: "Atelier bus", role: "Service", children: [] }
      ] },
      { name: "Systèmes d'information", role: "Direction SI", children: [] }
    ]
  },

  swapOffers: [
    { id: "sw1", colleague: "Marc Lefèvre", line: "169", dateOffset: 2, start: "13:02", end: "21:10", service: "Service 118" },
    { id: "sw2", colleague: "Sofia Benali", line: "70",  dateOffset: 4, start: "05:12", end: "13:24", service: "Service 214" },
    { id: "sw3", colleague: "Aïcha Koné",   line: "PC1", dateOffset: 5, start: "06:05", end: "14:17", service: "Service 087" }
  ],

  docCategories: [
    {
      id: "rh", label: "Ressources humaines", docs: [
        { id: "d1", title: "Guide du collaborateur 2026", meta: "PDF · 2,4 Mo · RH" },
        { id: "d2", title: "Demande de congés : mode d'emploi", meta: "PDF · 480 Ko · RH" },
        { id: "d3", title: "Mutuelle & prévoyance", meta: "PDF · 1,2 Mo · RH" }
      ]
    },
    {
      id: "conduite", label: "Conduite & sécurité", docs: [
        { id: "d4", title: "Procédure prise de service", meta: "PDF · 860 Ko · Exploitation" },
        { id: "d5", title: "Consignes sécurité bus", meta: "PDF · 3,1 Mo · Sécurité" },
        { id: "d6", title: "Conduite à tenir en cas d'incident", meta: "PDF · 1,8 Mo · Sécurité" }
      ]
    },
    {
      id: "modeles", label: "Modèles & formulaires", docs: [
        { id: "d7", title: "Formulaire d'échange de service", meta: "DOCX · 120 Ko · Exploitation" },
        { id: "d8", title: "Attestation employeur", meta: "PDF · 240 Ko · RH" },
        { id: "d9", title: "Fiche de signalement", meta: "DOCX · 98 Ko · Sécurité" }
      ]
    }
  ],

  news: [
    { id: "n1", title: "Travaux ligne 169 ce week-end", body: "Le secteur Gare du Nord est en travaux samedi et dimanche. Les services 214 et 118 sont déviés par la rue de Dunkerque. Prenez vos précautions.", tag: "Exploitation", author: "Exploitation Rive Gauche", hoursAgo: 3 },
    { id: "n2", title: "Nouveau guide du collaborateur", body: "La version 2026 du guide est disponible dans la rubrique Documents. Elle couvre les congés, la mobilité interne et les avantages sociaux.", tag: "RH", author: "Direction RH", hoursAgo: 26 },
    { id: "n3", title: "Mutuelle : permanence jeudi", body: "Un conseiller mutuelle tiendra une permanence au dépôt jeudi de 14 h à 17 h, salle B2. Sans rendez-vous.", tag: "RH", author: "Direction RH", hoursAgo: 52 },
    { id: "n4", title: "Félicitations aux lauréats de la conduite !", body: "Bravo aux 6 nouveaux conducteurs diplômés cette semaine. Ils intègrent les dépôts Nord et Sud dès lundi.", tag: "Vie de l'entreprise", author: "Direction", hoursAgo: 78 }
  ],

  leavesSeed: [
    { id: "l1", who: "Yanis Bensaïd", type: "Maladie", from: "+10", to: "+12", days: 3, motif: "Arrêt maladie", status: "approved", mine: true },
    { id: "l2", who: "Marc Lefèvre", type: "RTT", from: "+2", to: "+2", days: 1, motif: "Rendez-vous perso", status: "pending", mine: false },
    { id: "l3", who: "Sofia Benali", type: "CP", from: "+5", to: "+8", days: 4, motif: "Vacances", status: "pending", mine: false }
  ]
};
