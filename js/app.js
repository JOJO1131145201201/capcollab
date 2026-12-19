/* CapCollab · Hub collaborateur (version réduite : Hub, Service, Échanges, Congés, Demande de ligne) */
(function () {
  "use strict";

  /* ================================================================== *
   *  Helpers
   * ================================================================== */
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem("capcollab:" + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem("capcollab:" + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
    remove: function (key) {
      try { localStorage.removeItem("capcollab:" + key); } catch (e) { /* ignore */ }
    },
    clearAll: function () {
      try {
        Object.keys(localStorage).filter(function (k) { return k.indexOf("capcollab:") === 0; })
          .forEach(function (k) { localStorage.removeItem(k); });
      } catch (e) { /* ignore */ }
    }
  };

  var APP_VERSION = "3.0";

  /* ================================================================== *
   *  Dates
   * ================================================================== */
  function pad2(n) { return String(n).padStart(2, "0"); }
  function dateKey(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function parseKey(k) { var p = String(k).split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function startOfWeek(d) { var x = new Date(d); return addDays(x, -((x.getDay() + 6) % 7)); }
  function fmtFull(d) {
    var txt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(d);
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  }
  function fmtShort(d) { return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" }).format(d); }
  function fmtRange(a, b) {
    var f = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
    return "du " + f.format(a) + " au " + f.format(b);
  }
  function relDate(ts) {
    var minutes = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (minutes < 60) return "il y a " + Math.max(1, minutes) + " min";
    var hours = Math.round(minutes / 60);
    if (hours < 24) return "il y a " + hours + " h";
    return "il y a " + Math.round(hours / 24) + " j";
  }
  function minutesBetween(start, end) {
    function toMin(t) { var p = String(t).split(":").map(Number); return p[0] * 60 + p[1]; }
    var d = toMin(end) - toMin(start);
    return d < 0 ? d + 1440 : d;
  }
  function durationLabel(start, end) {
    var m = minutesBetween(start, end);
    return Math.floor(m / 60) + " h " + (m % 60 ? pad2(m % 60) : "00");
  }
  function fmtKey(k) { return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(parseKey(k)); }
  function countDays(from, to) { return Math.max(1, Math.round((parseKey(to) - parseKey(from)) / 86400000) + 1); }

  /* ================================================================== *
   *  Thème
   * ================================================================== */
  function themeSetting() { return store.get("theme", "auto"); }
  function applyTheme() {
    var setting = themeSetting();
    var dark = setting === "dark" ||
      (setting === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    var use = $("#theme-ico use");
    if (use) use.setAttribute("href", dark ? "#i-sun" : "#i-moon");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0b0e13" : "#0a0182");
  }
  function cycleTheme() {
    var order = ["auto", "light", "dark"];
    var next = order[(order.indexOf(themeSetting()) + 1) % order.length];
    store.set("theme", next);
    applyTheme();
    toast("Thème : " + ({ auto: "automatique", light: "clair", dark: "sombre" })[next]);
    if (S.route.name === "profile") render();
  }

  /* ================================================================== *
   *  Base locale (comptes de démo)
   * ================================================================== */
  var DB_VERSION = 19;
  if (store.get("dbVersion", 0) !== DB_VERSION) {
    var savedTheme = store.get("theme", "auto");
    store.clearAll();
    store.set("theme", savedTheme);
    store.set("dbVersion", DB_VERSION);
  }

  var ROLES = {
    admin: { label: "Administration", badge: "brand" },
    member: { label: "Collaborateur", badge: "" }
  };

  var ABSENCE_TYPES = {
    "Maladie": "Maladie",
    "Motif familial": "Motif familial",
    "Autre": "Autre"
  };
  var ABSENCE_FILTERS = [["all", "Toutes"], ["pending", "En attente"], ["approved", "Validées"], ["rejected", "Refusées"]];

  var ACCOUNTS_SEED = [
    { id: "u1", name: "Nadia Diallo", matricule: "AD-0087", robloxUsername: "Nadia_D", line: "", password: "demo1234", role: "admin" },
    { id: "u2", name: "Claire Moreau", matricule: "MG-1203", robloxUsername: "ClaireM", line: "70", password: "demo1234", role: "member" },
    { id: "u3", name: "Yanis Bensaïd", matricule: "CG-4471", robloxUsername: "Yanis_B", line: "169", password: "demo1234", role: "member" }
  ];
  if (!store.get("accounts", null)) store.set("accounts", ACCOUNTS_SEED);

  function seedLeaves() {
    var now = new Date();
    return CAP_DATA.leavesSeed.filter(function (l) { return l.mine; }).map(function (l) {
      var from = addDays(now, parseInt(String(l.from).replace("+", ""), 10));
      var to = addDays(now, parseInt(String(l.to).replace("+", ""), 10));
      return Object.assign({}, l, { from: dateKey(from), to: dateKey(to), createdAt: Date.now() });
    });
  }

  var S = {
    accounts: store.get("accounts", []),
    sessionId: store.get("session", null),
    leaves: store.get("leaves", null) || (function () { var l = seedLeaves(); store.set("leaves", l); return l; })(),
    swaps: store.get("swaps", null) || (function () {
      var seed = [
        { id: "sw1", offerId: "so3", requesterId: "u2", ownerId: "u3", status: "pending_owner", createdAt: Date.now() - 1800e3 }
      ];
      store.set("swaps", seed);
      return seed;
    })(),
    swapOffers: store.get("swapOffers", null) || (function () {
      var seed = [
        { id: "so1", authorId: "u2", line: "169", date: dateKey(addDays(new Date(), 2)), start: "13:02", end: "21:10", note: "Service de l'après-midi", createdAt: Date.now() - 3600e3 },
        { id: "so2", authorId: "u1", line: "70", date: dateKey(addDays(new Date(), 4)), start: "05:12", end: "13:24", note: "", createdAt: Date.now() - 7200e3 },
        { id: "so3", authorId: "u3", line: "PC1", date: dateKey(addDays(new Date(), 5)), start: "06:05", end: "14:17", note: "Circulaire", createdAt: Date.now() - 10800e3 }
      ];
      store.set("swapOffers", seed);
      return seed;
    })(),
    lineRequests: store.get("lineRequests", []),
    lines: store.get("lines", null) || (function () {
      var seedTerminus = { "169": ["Gare Saint-Lazare", "Porte d'Orléans"], "70": ["Hôtel de Ville", "Mairie du 15e"] };
      var seed = CAP_DATA.lines.map(function (l, i) {
        return { id: "ln" + i, short: l, name: "Ligne " + l, color: lineColor(l), textColor: "#ffffff", terminus: seedTerminus[l] || ["Terminus A", "Terminus B"] };
      });
      store.set("lines", seed);
      return seed;
    })(),
    services: store.get("services", null) || (function () {
      var seed = [
        { id: "s1", code: "S-214", line: "169", start: "05:12", end: "13:24", place: "Dépôt Rive Gauche", decalId: "1234567890", dayTypes: ["weekday"], fiches: [
          { id: "f1", title: "Fiche de service 214", decalId: "1234567890", note: "Consignes de ligne et arrêts.", createdAt: Date.now() - 86400e3 }
        ], legs: [
          { from: "Gare Saint-Lazare", dep: "06:05", to: "Porte d'Orléans", arr: "06:50" },
          { from: "Porte d'Orléans", dep: "08:00", to: "Gare Saint-Lazare", arr: "08:40" },
          { from: "Gare Saint-Lazare", dep: "10:45", to: "Porte d'Orléans", arr: "11:30" }
        ] },
        { id: "s2", code: "S-118", line: "70", start: "13:02", end: "21:10", place: "Dépôt Rive Gauche", decalId: "", dayTypes: ["saturday", "sunday"], fiches: [], legs: [
          { from: "Hôtel de Ville", dep: "13:55", to: "Mairie du 15e", arr: "14:30" },
          { from: "Mairie du 15e", dep: "16:00", to: "Hôtel de Ville", arr: "16:20" }
        ] }
      ];
      store.set("services", seed);
      return seed;
    })(),
    assignments: store.get("assignments", null) || (function () {
      var list = [];
      var ws = startOfWeek(new Date());
      for (var w = 0; w < 2; w++) {
        for (var i = 0; i < 5; i++) {
          list.push({ id: "a" + w + "-" + i, serviceId: "s1", accountId: "u3", date: dateKey(addDays(ws, w * 7 + i)), createdAt: Date.now() });
        }
      }
      list.push({ id: "a-s2", serviceId: "s2", accountId: "u2", date: dateKey(addDays(ws, 5)), createdAt: Date.now() });
      store.set("assignments", list);
      return list;
    })(),
    adminTab: "lines",
    absenceFilter: "all",
    planningOffset: 0,
    selectedDay: dateKey(new Date()),
    route: { name: "hub", param: null }
  };

  function currentUser() { return S.accounts.filter(function (a) { return a.id === S.sessionId; })[0] || null; }
  function isAdmin() { var u = currentUser(); return !!u && u.role === "admin"; }
  function isPrivileged() { var u = currentUser(); return !!u && u.role === "admin"; }
  function accountName(id) { var a = S.accounts.filter(function (x) { return x.id === id; })[0]; return a ? a.name : "Non affecté"; }
  function firstName(name) { return String(name || "Voyageur").split(" ")[0]; }
  function initials(name) {
    return String(name || "?").split(" ").filter(Boolean).map(function (p) { return p.charAt(0); }).slice(0, 2).join("").toUpperCase();
  }

  /* ================================================================== *
   *  Planning
   * ================================================================== */
  /* Services du conducteur, par jour */
  function dayTypeOfDate(d) {
    var w = d.getDay();
    return w === 0 ? "sunday" : (w === 6 ? "saturday" : "weekday");
  }
  function servicesForDate(d, user) {
    if (!user) return [];
    var key = dateKey(d);
    var ids = S.assignments.filter(function (a) { return a.accountId === user.id && a.date === key; })
      .map(function (a) { return a.serviceId; });
    return S.services.filter(function (s) { return ids.indexOf(s.id) !== -1; });
  }
  function assignmentsOf(serviceId) {
    return S.assignments.filter(function (a) { return a.serviceId === serviceId; });
  }

  /* Types de jour d'un service */
  var DAY_TYPES = {
    weekday: { short: "Lun–Ven", label: "Du lundi au vendredi" },
    saturday: { short: "Sam", label: "Samedi" },
    sunday: { short: "Dim & fériés", label: "Dimanche et jours fériés" }
  };
  function dayTypeBadges(dayTypes) {
    var list = dayTypes && dayTypes.length ? dayTypes : ["weekday"];
    return list.map(function (t) {
      var meta = DAY_TYPES[t] || DAY_TYPES.weekday;
      return '<span class="badge">' + esc(meta.short) + "</span>";
    }).join(" ");
  }
  function todayDayType() {
    var d = new Date().getDay();
    if (d === 0) return "sunday";
    if (d === 6) return "saturday";
    return "weekday";
  }

  /* Courses d'un service : départ terminus + heure → arrivée terminus + heure */
  function serviceLegs(svc) {
    if (svc.legs && svc.legs.length) {
      return svc.legs.map(function (l) {
        if (l.from) return l;
        return { from: l.terminus || "", dep: l.time || "", to: "", arr: "" };
      });
    }
    return [];
  }
  function legSens(course, lineShort) {
    var line = S.lines.filter(function (l) { return l.short === lineShort; })[0];
    if (!line || line.terminus.length < 2) return "";
    var a = line.terminus[0], b = line.terminus[1];
    if (course.from === a && course.to === b) return "Aller";
    if (course.from === b && course.to === a) return "Retour";
    return "";
  }
  function legsSummary(svc) {
    return serviceLegs(svc).map(function (l) {
      return esc(l.from) + " " + esc(l.dep) + " → " + esc(l.to) + " " + esc(l.arr);
    }).join(" · ");
  }
  function legsList(svc) {
    return serviceLegs(svc).map(function (l, i) {
      var sens = legSens(l, svc.line);
      return '<div class="request-row" style="background:var(--surface-2);padding:8px 12px">' +
        '<span class="badge brand" style="min-width:24px;justify-content:center">' + (i + 1) + "</span>" +
        '<div class="request-main"><strong>' + esc(l.from) + " → " + esc(l.to) + "</strong><span>Départ " + esc(l.dep) + " · Arrivée " + esc(l.arr) + "</span></div>" +
        (sens ? '<span class="badge ' + (sens === "Aller" ? "brand" : "info") + '">' + sens + "</span>" : "") +
      "</div>";
    }).join("");
  }

  /* ================================================================== *
   *  Composants
   * ================================================================== */
  function lineColor(short) {
    var palette = ["#0a0182", "#00aa90", "#f1aa00", "#be185d", "#4d7c0f", "#6d28d9", "#c2410c", "#1d4ed8"];
    var s = String(short || "");
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  }
  function lineShorts() { return S.lines.length ? S.lines.map(function (l) { return l.short; }) : CAP_DATA.lines; }

  function lineMeta(short) { return S.lines.filter(function (l) { return l.short === short; })[0] || null; }

  function lineBadge(short, opts) {
    opts = opts || {};
    var meta = lineMeta(short);
    var bg = meta ? meta.color : lineColor(short);
    var fg = meta && meta.textColor ? meta.textColor : "#ffffff";
    return '<span class="line-badge' + (opts.size ? " " + opts.size : "") + '" style="--c:' + esc(bg) + ";--tc:" + esc(fg) + '">' + esc(short) + "</span>";
  }
  function emptyState(icon, title, sub) {
    return '<div class="empty"><div class="empty-ico"><svg class="ico"><use href="#' + icon + '"/></svg></div>' +
      "<strong>" + esc(title) + "</strong><span>" + esc(sub || "") + "</span></div>";
  }
  function leaveStatusBadge(status) {
    return ({ pending: '<span class="badge warn">En attente</span>', approved: '<span class="badge ok">Validé</span>', rejected: '<span class="badge danger">Refusé</span>' })[status] || "";
  }
  function swapStatusBadge(status) {
    return ({
      pending_owner: '<span class="badge warn">En attente du collègue</span>',
      accepted: '<span class="badge info">À valider (admin)</span>',
      rejected: '<span class="badge danger">Refusé par le collègue</span>',
      approved: '<span class="badge ok">Validé</span>',
      refused: '<span class="badge danger">Refusé</span>'
    })[status] || "";
  }
  function swapOfferById(id) {
    return S.swapOffers.filter(function (o) { return o.id === id; })[0] || null;
  }
  function swapOfferCard(offer, mine) {
    var author = accountName(offer.authorId);
    var existing = S.swaps.filter(function (s) {
      return s.offerId === offer.id && s.requesterId === S.sessionId &&
        (s.status === "pending_owner" || s.status === "accepted" || s.status === "approved");
    })[0];
    return '<article class="card news-card">' +
      '<div class="news-meta">' +
        '<span class="badge brand">' + esc(fmtShort(parseKey(offer.date))) + "</span>" +
        '<span class="badge">' + esc(offer.start) + " – " + esc(offer.end) + "</span>" +
        '<span style="margin-left:auto">' + esc(mine ? "Moi" : author) + "</span>" +
      "</div>" +
      '<div class="row" style="margin-top:11px;gap:11px">' +
        lineBadge(offer.line) +
        '<div style="flex:1;min-width:0"><strong>Ligne ' + esc(offer.line) + "</strong>" +
          '<div class="muted small">' + (offer.note ? esc(offer.note) : "Aucune note") + "</div></div>" +
        (mine
          ? '<button class="icon-btn" data-del-offer="' + esc(offer.id) + '" aria-label="Supprimer l\'offre" style="color:var(--danger)"><svg class="ico" style="width:17px;height:17px"><use href="#i-trash"/></svg></button>'
          : (existing
            ? '<span class="badge ' + (existing.status === "approved" ? "ok" : "warn") + '">' + (existing.status === "approved" ? "Validé" : "Demandé") + "</span>"
            : '<button class="btn btn-soft" data-request-swap="' + esc(offer.id) + '" style="padding:7px 12px;font-size:12.5px">Proposer</button>')) +
      "</div>" +
    "</article>";
  }

  var toastTimer = null;
  function toast(message, kind) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast"; }, 3400);
  }

  function openSheet(html, onMount) {
    var modalRoot = $("#modal-root");
    modalRoot.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="sheet"><div class="sheet-grab"></div>' + html + "</div></div>";
    var modal = modalRoot.firstElementChild;
    requestAnimationFrame(function () { modal.classList.add("open"); });
    document.body.classList.add("modal-open");
    function close() {
      modal.classList.remove("open");
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
      setTimeout(function () { modalRoot.innerHTML = ""; }, 250);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    modal.addEventListener("click", function (e) { if (e.target === modal) close(); });
    $$("[data-close]", modal).forEach(function (b) { b.addEventListener("click", close); });
    if (onMount) onMount(modal, close);
    return close;
  }

  /* ================================================================== *
   *  Écran : connexion
   * ================================================================== */
  function screenLogin() {
    return {
      title: "Connexion",
      html: '<div class="login-wrap">' +
        '<div class="login-hero">' +
          '<div class="login-logo"><svg class="ico"><use href="#i-team"/></svg></div>' +
          "<h1>CapCollab</h1>" +
          "<p>Espace collaborateurs · Hub</p>" +
        "</div>" +
        '<form class="card card-pad" id="login-form" style="display:flex;flex-direction:column;gap:10px;margin-top:18px">' +
          '<div class="field"><label for="lg-matricule">Matricule</label><input class="input" id="lg-matricule" type="text" placeholder="Ex. CG-4471" autocomplete="username" required></div>' +
          '<div class="field"><label for="lg-pass">Mot de passe</label><input class="input" id="lg-pass" type="password" placeholder="••••••••" autocomplete="current-password" required></div>' +
          '<button class="btn btn-primary" type="submit" style="width:100%;margin-top:2px">Se connecter</button>' +
          '<p class="about-note" style="text-align:center">Pas de compte ? La création se fait via l\'administration de l\'application.</p>' +
        "</form>" +
        '<div class="section"><div class="section-head"><h2>Comptes de démonstration</h2></div>' +
          '<div class="chip-row">' + S.accounts.map(function (a) {
            return '<button class="chip" data-fill="' + esc(a.matricule) + '"><svg class="ico"><use href="#i-user"/></svg>' + esc(firstName(a.name)) + " · " + esc(ROLES[a.role].label) + "</button>";
          }).join("") + "</div>" +
          '<p class="about-note" style="margin-top:8px">Mot de passe commun : <strong>demo1234</strong></p>' +
        "</div>" +
      "</div>",
      mount: function (root) {
        $$("[data-fill]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            $("#lg-matricule", root).value = btn.getAttribute("data-fill");
            $("#lg-pass", root).value = "demo1234";
            $("#lg-pass", root).focus();
          });
        });
        $("#login-form", root).addEventListener("submit", function (e) {
          e.preventDefault();
          var matricule = $("#lg-matricule", root).value.trim().toLowerCase();
          var pass = $("#lg-pass", root).value;
          var account = S.accounts.filter(function (a) { return a.matricule.toLowerCase() === matricule && a.password === pass; })[0];
          if (!account) { toast("Matricule ou mot de passe incorrect", "err"); return; }
          S.sessionId = account.id;
          store.set("session", account.id);
          location.hash = "#/hub";
          render();
          toast("Bienvenue " + firstName(account.name), "ok");
        });
      }
    };
  }

  /* ================================================================== *
   *  Écran : Hub
   * ================================================================== */
  function myRequests() {
    var list = [];
    S.leaves.forEach(function (l) {
      list.push({ kind: "Absence", label: l.type + " · " + fmtKey(l.from), status: l.status, at: l.createdAt || 0 });
    });
    S.swaps.forEach(function (s) {
      var offer = swapOfferById(s.offerId) || {};
      var mapped = (s.status === "pending_owner" || s.status === "accepted") ? "pending"
        : (s.status === "approved" ? "approved" : "rejected");
      list.push({ kind: "Échange", label: "Ligne " + (offer.line || "?") + (offer.date ? " · " + fmtKey(offer.date) : ""), status: mapped, at: s.createdAt || 0 });
    });
    S.lineRequests.forEach(function (r) {
      list.push({ kind: "Ligne", label: r.from + " → " + r.to, status: r.status, at: r.createdAt || 0 });
    });
    return list.sort(function (a, b) { return b.at - a.at; });
  }

  function screenHub() {
    if (!currentUser()) return screenLogin();
    var requests = myRequests();
    var tiles = [
      { href: "#/planning", icon: "i-bus", title: "Service", sub: "Vos services et horaires" },
      { href: "#/swaps", icon: "i-swap", title: "Échange de service", sub: "Échanger avec un collègue" },
      { href: "#/absences", icon: "i-calendar", title: "Absences", sub: "Poser une absence" },
      { href: "#/line-request", icon: "i-route", title: "Demande de ligne", sub: "Changer de ligne" }
    ];

    return {
      title: "Hub",
      html: '' +
        '<div class="page-hero">' +
          '<a href="#/hub" class="ph-back" aria-label="Retour"><svg class="ico"><use href="#i-chevron-left"/></svg></a>' +
          "<h1>Hub</h1>" +
        "</div>" +
        '<div class="hub-grid">' + tiles.map(function (t) {
          return '<a class="hub-card" href="' + t.href + '">' +
            '<span class="hc-ico"><svg class="ico"><use href="#' + t.icon + '"/></svg></span>' +
            "<strong>" + esc(t.title) + "</strong>" +
            "<span>" + esc(t.sub) + "</span>" +
          "</a>";
        }).join("") + "</div>" +
        (isPrivileged()
          ? '<div class="card" style="margin-top:10px"><a class="list-item" href="#/admin">' +
              '<span class="li-ico" style="background:var(--brand-soft);color:var(--brand)"><svg class="ico"><use href="#i-shield"/></svg></span>' +
              '<span class="li-main"><strong>Administration</strong><span>Services, absences, comptes</span></span>' +
              '<span class="li-value"><svg class="ico"><use href="#i-chevron-right"/></svg></span>' +
            "</a></div>"
          : "") +
        '<section class="section">' +
          '<div class="section-head"><h2 style="color:var(--brand)">Mes demandes</h2></div>' +
          '<div class="card">' + (requests.length
            ? requests.slice(0, 5).map(function (r) {
                return '<div class="request-row">' +
                  '<div class="request-main"><strong>' + esc(r.kind) + " · " + esc(r.label) + "</strong><span>" + relDate(r.at) + "</span></div>" +
                  leaveStatusBadge(r.status) +
                "</div>";
              }).join("")
            : '<div class="hub-empty">Aucune demande pour le moment.</div>') +
          "</div>" +
        "</section>",
      mount: function () { /* rien */ }
    };
  }

  /* ================================================================== *
   *  Écran : Service (planning)
   * ================================================================== */
  function screenPlanning() {
    var user = currentUser();
    if (!user) return screenLogin();
    var weekStart = addDays(startOfWeek(new Date()), S.planningOffset * 7);
    var days = Array.from({ length: 7 }, function (_, i) {
      var date = addDays(weekStart, i);
      return { date: date, key: dateKey(date), services: servicesForDate(date, user) };
    });
    var selectedDate = parseKey(S.selectedDay);
    var selectedServices = servicesForDate(selectedDate, user);
    var linePermits = S.lineRequests.filter(function (r) { return r.status === "approved" && r.date === S.selectedDay; });
    var todayK = dateKey(new Date());
    var monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(weekStart);

    var strip = days.map(function (day) {
      var isSel = day.key === S.selectedDay;
      var isToday = day.key === todayK;
      var dots = day.services.length
        ? day.services.slice(0, 3).map(function () { return "<i></i>"; }).join("")
        : '<i class="rest"></i>';
      return '<button class="day-cell' + (isSel ? " sel" : "") + (isToday ? " today" : "") + '" data-day="' + day.key + '">' +
        '<span class="dow">' + fmtShort(day.date).split(" ")[0] + "</span>" +
        '<span class="dom">' + day.date.getDate() + "</span>" +
        '<span class="dots">' + dots + "</span>" +
      "</button>";
    }).join("");

    var dayCard = selectedServices.length
      ? selectedServices.map(function (svc) {
          return '<div class="card service-card" style="margin-bottom:10px">' +
            '<div class="service-top">' + lineBadge(svc.line, { size: "lg" }) +
              "<h2>" + esc(svc.code) + '</h2><div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">' +
                '<span class="badge ok">Affecté</span>' +
                (user.line && svc.line !== user.line ? '<span class="badge warn">Autre ligne</span>' : "") +
              "</div></div>" +
            '<div class="service-times">' +
              '<div class="service-time"><span>Prise de service</span><b>' + esc(svc.start) + "</b></div>" +
              '<div class="service-time"><span>Fin de service</span><b>' + esc(svc.end) + "</b></div>" +
              '<div class="service-time"><span>Durée</span><b>' + durationLabel(svc.start, svc.end) + "</b></div>" +
            "</div>" +
            '<div class="service-route"><svg class="ico" style="width:16px;height:16px"><use href="#i-pin"/></svg>' + esc(svc.place) +
              '<span class="dash"></span><span class="muted small">' + serviceLegs(svc).length + " course" + (serviceLegs(svc).length > 1 ? "s" : "") + "</span></div>" +
            '<div class="section-head" style="margin:14px 0 6px"><h2 style="font-size:13.5px">Courses</h2></div>' +
            legsList(svc) +
            (svc.fiches.length
              ? '<div class="section-head" style="margin:14px 0 6px"><h2 style="font-size:13.5px">Fiches de service</h2></div>' +
                svc.fiches.map(function (f) {
                  return '<div class="request-row" style="background:var(--surface-2)">' +
                    '<span class="doc-ico" style="width:30px;height:30px;border-radius:8px"><svg class="ico" style="width:14px;height:14px"><use href="#i-file"/></svg></span>' +
                    '<div class="request-main"><strong>' + esc(f.title) + "</strong>" + (f.note ? "<span>" + esc(f.note) + "</span>" : "") + "</div>" +
                  "</div>";
                }).join("")
              : "") +
          "</div>";
        }).join("")
      : '<div class="card service-card"><div class="service-top"><h2>Aucun service</h2><span class="badge">Repos</span></div>' +
        '<p class="muted" style="margin-top:8px;font-size:13.5px">Pas de service affecté ce ' + esc(fmtFull(selectedDate).toLowerCase()) + ".</p></div>";

    return {
      title: "Service",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Service</h1><p class="sub">' + esc(monthLabel) + '</p></div>' +
          '<div class="row">' +
            '<button class="icon-btn" data-week="-1" aria-label="Semaine précédente"><svg class="ico"><use href="#i-chevron-left"/></svg></button>' +
            '<button class="icon-btn" data-week="1" aria-label="Semaine suivante"><svg class="ico"><use href="#i-chevron-right"/></svg></button>' +
          "</div>" +
        "</header>" +
        '<div class="row" style="justify-content:space-between;margin:0 2px 8px"><span class="muted small">' + esc(fmtRange(days[0].date, days[6].date)) + "</span>" +
          '<button class="linkish small" data-week="0">Cette semaine</button></div>' +
        '<div class="week-strip">' + strip + "</div>" +
        '<div class="row" style="justify-content:space-between;margin:18px 2px 8px"><h2 style="font-size:16px;font-weight:730">' + esc(fmtFull(selectedDate)) + '</h2>' +
          '<span class="badge">' + selectedServices.length + " service" + (selectedServices.length > 1 ? "s" : "") + "</span></div>" +
        dayCard +
        linePermits.map(function (r) {
          return '<div class="banner brand" style="margin-top:10px"><svg class="ico"><use href="#i-check"/></svg><div><strong>Ligne ' + esc(r.to) + ' autorisée</strong><p>Demande validée pour le ' + fmtKey(r.date) + " : tu peux rouler sur cette ligne en plus de ton roulement.</p></div></div>";
        }).join(""),
      mount: function (root) {
        $$("[data-week]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            var val = parseInt(btn.getAttribute("data-week"), 10);
            S.planningOffset = val === 0 ? 0 : S.planningOffset + val;
            var ws = addDays(startOfWeek(new Date()), S.planningOffset * 7);
            var today = dateKey(new Date());
            var keys = Array.from({ length: 7 }, function (_, i) { return dateKey(addDays(ws, i)); });
            S.selectedDay = keys.indexOf(today) !== -1 ? today : keys[0];
            render();
          });
        });
        $$("[data-day]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            S.selectedDay = btn.getAttribute("data-day");
            var d = parseKey(S.selectedDay);
            S.planningOffset = Math.round((startOfWeek(d) - startOfWeek(new Date())) / (7 * 86400000));
            render();
          });
        });
      }
    };
  }

  /* ================================================================== *
   *  Écran : Congés
   * ================================================================== */
  function requestRow(l, opts) {
    opts = opts || {};
    return '<div class="request-row">' +
      '<div class="request-main"><strong>' + esc(l.type) + " · " + fmtKey(l.from) + (l.from !== l.to ? " → " + fmtKey(l.to) : "") + " · " + l.days + " j</strong>" +
        "<span>" + esc(l.motif || "Demande") + "</span></div>" +
      (l.status === "pending" && opts.cancel
        ? '<button class="icon-btn no" data-cancel-leave="' + esc(l.id) + '" aria-label="Annuler la demande" style="width:30px;height:30px;color:var(--danger)"><svg class="ico" style="width:15px;height:15px"><use href="#i-x"/></svg></button>'
        : leaveStatusBadge(l.status)) +
    "</div>";
  }

  function screenLeaves() {
    var user = currentUser();
    if (!user) return screenLogin();
    return {
      title: "Absences",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Absences</h1><p class="sub">Demandes</p></div></header>' +
        '<section class="section" style="margin-top:0"><div class="section-head"><h2>Nouvelle demande</h2></div>' +
          '<form class="card form-grid" id="leave-form">' +
            '<div class="field full"><label for="lv-type">Type</label><select class="input" id="lv-type">' +
              Object.keys(ABSENCE_TYPES).map(function (t) {
                return '<option value="' + esc(t) + '">' + esc(ABSENCE_TYPES[t]) + "</option>";
              }).join("") +
            "</select></div>" +
            '<div class="field"><label for="lv-from">Du</label><input class="input" id="lv-from" type="date" value="' + dateKey(new Date()) + '"></div>' +
            '<div class="field"><label for="lv-to">Au</label><input class="input" id="lv-to" type="date" value="' + dateKey(new Date()) + '"></div>' +
            '<div class="field full"><label for="lv-motif">Motif (optionnel)</label><input class="input" id="lv-motif" placeholder="Ex. vacances, rendez-vous…" maxlength="60"></div>' +
            '<div class="full about-note" id="lv-count"></div>' +
            '<div class="full"><button class="btn btn-primary" type="submit" style="width:100%"><svg class="ico"><use href="#i-plus"/></svg>Envoyer la demande</button></div>' +
          "</form>" +
        "</section>" +
        '<section class="section"><div class="section-head"><h2>Mes demandes</h2><span class="badge">' + S.leaves.length + "</span></div>" +
          '<div class="card">' + (S.leaves.length ? S.leaves.map(function (l) { return requestRow(l, { cancel: true }); }).join("") : '<div class="empty-mini">Aucune demande pour le moment.</div>') + "</div>" +
        "</section>",
      mount: function (root) {
        function updateCount() {
          var from = $("#lv-from", root).value;
          var to = $("#lv-to", root).value;
          var el = $("#lv-count", root);
          if (!from || !to || to < from) { el.textContent = "Choisis une période valide."; return; }
          var days = countDays(from, to);
          el.textContent = days + " jour" + (days > 1 ? "s" : "") + " d'absence";
        }
        ["#lv-from", "#lv-to", "#lv-type"].forEach(function (sel) {
          $(sel, root).addEventListener("input", updateCount);
          $(sel, root).addEventListener("change", updateCount);
        });
        updateCount();

        $("#leave-form", root).addEventListener("submit", function (e) {
          e.preventDefault();
          var from = $("#lv-from", root).value;
          var to = $("#lv-to", root).value;
          var type = $("#lv-type", root).value;
          if (!from || !to) return toast("Renseigne les dates", "err");
          if (to < from) return toast("La date de fin doit être après le début", "err");
          var days = countDays(from, to);
          var overlap = S.leaves.some(function (l) {
            return l.status !== "rejected" && !(to < l.from || from > l.to);
          });
          if (overlap) return toast("Une demande chevauche déjà ces dates", "err");
          S.leaves.unshift({
            id: "l" + Date.now(),
            who: user.name,
            type: type,
            from: from, to: to, days: days,
            motif: $("#lv-motif", root).value.trim() || "Demande",
            status: "pending", mine: true, createdAt: Date.now()
          });
          store.set("leaves", S.leaves);
          toast("Demande envoyée à l'administration");
          render();
        });

        $$("[data-cancel-leave]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Annuler cette demande ?")) return;
            S.leaves = S.leaves.filter(function (l) { return l.id !== btn.getAttribute("data-cancel-leave"); });
            store.set("leaves", S.leaves);
            toast("Demande annulée");
            render();
          });
        });
      }
    };
  }

  /* ================================================================== *
   *  Écran : Échange de service
   * ================================================================== */
  function openSwapOfferSheet() {
    openSheet(
      '<div class="sheet-head"><h2>Publier une offre</h2><button class="icon-btn" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<form id="so-form" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="field"><label for="so-line">Ligne</label><select class="input" id="so-line">' +
          lineShorts().map(function (l) { return '<option value="' + esc(l) + '">' + esc(l) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label for="so-date">Date</label><input class="input" id="so-date" type="date" value="' + dateKey(addDays(new Date(), 1)) + '"></div>' +
        '<div class="row" style="gap:8px">' +
          '<div class="field" style="flex:1"><label for="so-start">Début</label><input class="input" id="so-start" type="time" value="05:12"></div>' +
          '<div class="field" style="flex:1"><label for="so-end">Fin</label><input class="input" id="so-end" type="time" value="13:24"></div>' +
        "</div>" +
        '<div class="field"><label for="so-note">Note (optionnel)</label><input class="input" id="so-note" maxlength="60" placeholder="Ex. service du matin"></div>' +
        '<button class="btn btn-primary" type="submit" style="width:100%">Publier l\'offre</button>' +
      "</form>",
      function (modal, close) {
        $("#so-form", modal).addEventListener("submit", function (e) {
          e.preventDefault();
          var start = $("#so-start", modal).value, end = $("#so-end", modal).value;
          if (!start || !end) return toast("Renseigne les horaires", "err");
          S.swapOffers.unshift({
            id: "so" + Date.now(),
            authorId: S.sessionId,
            line: $("#so-line", modal).value,
            date: $("#so-date", modal).value,
            start: start, end: end,
            note: $("#so-note", modal).value.trim(),
            createdAt: Date.now()
          });
          store.set("swapOffers", S.swapOffers);
          close(); render(); toast("Offre publiée", "ok");
        });
      }
    );
  }

  function setSwapStatus(id, status) {
    S.swaps = S.swaps.map(function (s) { return s.id === id ? Object.assign({}, s, { status: status }) : s; });
    store.set("swaps", S.swaps);
    var labels = { accepted: "Échange accepté, en attente de l'administration", rejected: "Échange refusé", approved: "Échange validé", refused: "Échange refusé par l'administration" };
    toast(labels[status] || "Échange mis à jour", status === "accepted" || status === "approved" ? "ok" : "err");
    render();
  }

  function screenSwaps() {
    var user = currentUser();
    if (!user) return screenLogin();
    var othersOffers = S.swapOffers.filter(function (o) { return o.authorId !== user.id; });
    var myOffers = S.swapOffers.filter(function (o) { return o.authorId === user.id; });
    var myRequests = S.swaps.filter(function (s) { return s.requesterId === user.id; });
    var received = S.swaps.filter(function (s) { return s.ownerId === user.id; });
    var receivedPending = received.filter(function (s) { return s.status === "pending_owner"; }).length;

    function requestLine(s) {
      var offer = swapOfferById(s.offerId) || {};
      return '<div class="request-row">' +
        lineBadge(offer.line || "?", { size: "sm" }) +
        '<div class="request-main"><strong>' + esc(offer.date ? fmtShort(parseKey(offer.date)) : "?") + " · " + esc(offer.start || "") + " – " + esc(offer.end || "") + "</strong>" +
          "<span>Avec " + esc(accountName(s.requesterId === user.id ? s.ownerId : s.requesterId)) + " · " + relDate(s.createdAt) + "</span></div>" +
        (s.status === "pending_owner" && s.ownerId === user.id
          ? '<div class="req-actions">' +
              '<button class="icon-btn ok" data-accept-swap="' + esc(s.id) + '" aria-label="Accepter"><svg class="ico"><use href="#i-check"/></svg></button>' +
              '<button class="icon-btn no" data-refuse-swap="' + esc(s.id) + '" aria-label="Refuser"><svg class="ico"><use href="#i-x"/></svg></button>' +
            "</div>"
          : swapStatusBadge(s.status)) +
      "</div>";
    }

    return {
      title: "Échanges",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Échange de service</h1><p class="sub">Avec tes collègues</p></div>' +
          '<button class="btn btn-soft" data-new-offer><svg class="ico"><use href="#i-plus"/></svg>Offre</button></header>' +
        '<div class="banner"><svg class="ico"><use href="#i-info"/></svg><div><strong>Règle d\'or</strong><p>Le collègue accepte, puis l\'administration valide : l\'échange n\'est effectif qu\'à la fin.</p></div></div>' +

        (received.length
          ? '<section class="section"><div class="section-head"><h2>Échanges sur mes offres</h2>' +
              (receivedPending ? '<span class="badge warn">' + receivedPending + " à traiter</span>" : '<span class="badge ok">À jour</span>') + "</div>" +
            '<div class="card">' + received.map(requestLine).join("") + "</div></section>"
          : "") +

        '<section class="section"><div class="section-head"><h2>Offres de mes collègues</h2><span class="badge">' + othersOffers.length + "</span></div>" +
          (othersOffers.length ? othersOffers.map(function (o) { return swapOfferCard(o, false); }).join("") : '<div class="card empty-mini">Aucune offre en ce moment.</div>') +
        "</section>" +

        '<section class="section"><div class="section-head"><h2>Mes offres</h2><span class="badge">' + myOffers.length + "</span></div>" +
          (myOffers.length ? myOffers.map(function (o) { return swapOfferCard(o, true); }).join("") : '<div class="card empty-mini">Publie une offre pour proposer ton service.</div>') +
        "</section>" +

        '<section class="section"><div class="section-head"><h2>Mes demandes d\'échange</h2><span class="badge">' + myRequests.length + "</span></div>" +
          '<div class="card">' + (myRequests.length ? myRequests.map(requestLine).join("") : '<div class="empty-mini">Aucune demande envoyée.</div>') + "</div>" +
        "</section>",
      mount: function (root) {
        var nb = $("[data-new-offer]", root);
        if (nb) nb.addEventListener("click", openSwapOfferSheet);
        $$("[data-request-swap]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            var offer = swapOfferById(btn.getAttribute("data-request-swap"));
            if (!offer) return;
            S.swaps.unshift({ id: "sw" + Date.now(), offerId: offer.id, requesterId: S.sessionId, ownerId: offer.authorId, status: "pending_owner", createdAt: Date.now() });
            store.set("swaps", S.swaps);
            toast("Demande envoyée à " + accountName(offer.authorId));
            render();
          });
        });
        $$("[data-del-offer]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Supprimer cette offre et les échanges liés ?")) return;
            var id = btn.getAttribute("data-del-offer");
            S.swapOffers = S.swapOffers.filter(function (o) { return o.id !== id; });
            S.swaps = S.swaps.filter(function (s) { return s.offerId !== id; });
            store.set("swapOffers", S.swapOffers);
            store.set("swaps", S.swaps);
            render(); toast("Offre supprimée");
          });
        });
        $$("[data-accept-swap]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setSwapStatus(btn.getAttribute("data-accept-swap"), "accepted"); });
        });
        $$("[data-refuse-swap]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setSwapStatus(btn.getAttribute("data-refuse-swap"), "rejected"); });
        });
      }
    };
  }

  /* ================================================================== *
   *  Écran : Demande de ligne
   * ================================================================== */
  function screenLineRequest() {
    if (!currentUser()) return screenLogin();
    var lineOptions = lineShorts().map(function (l) { return '<option value="' + esc(l) + '">' + esc(l) + "</option>"; }).join("");
    return {
      title: "Demande de ligne",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Demande de ligne</h1><p class="sub">Rouler sur une autre ligne</p></div></header>' +
        '<div class="banner" style="margin-bottom:12px"><svg class="ico"><use href="#i-info"/></svg><div><strong>Même avec un roulement accepté</strong><p>Tu peux demander à rouler sur une autre ligne : la demande doit être validée par l\'administration.</p></div></div>' +
        '<form class="card form-grid" id="lr-form">' +
          '<div class="field"><label for="lr-from">Ligne actuelle</label><select class="input" id="lr-from">' + lineOptions + "</select></div>" +
          '<div class="field"><label for="lr-to">Ligne souhaitée</label><select class="input" id="lr-to">' + lineOptions + "</select></div>" +
          '<div class="field full"><label for="lr-date">Date concernée</label><input class="input" id="lr-date" type="date" value="' + dateKey(new Date()) + '"></div>' +
          '<div class="field full"><label for="lr-motif">Motif</label><input class="input" id="lr-motif" placeholder="Ex. disponible sur une autre ligne…" maxlength="80"></div>' +
          '<div class="full"><button class="btn btn-primary" type="submit" style="width:100%">Envoyer la demande</button></div>' +
        "</form>" +
        '<section class="section"><div class="section-head"><h2>Mes demandes de ligne</h2><span class="badge">' + S.lineRequests.length + "</span></div>" +
          '<div class="card">' + (S.lineRequests.length
            ? S.lineRequests.map(function (r) {
                return '<div class="request-row">' +
                  '<div class="request-main"><strong>' + esc(r.from) + " → " + esc(r.to) + " · " + fmtKey(r.date) + "</strong>" +
                    "<span>" + esc(r.motif || "Demande") + " · " + relDate(r.createdAt) + "</span></div>" +
                  (r.status === "pending"
                    ? '<button class="icon-btn no" data-cancel-line="' + esc(r.id) + '" aria-label="Annuler" style="width:30px;height:30px;color:var(--danger)"><svg class="ico" style="width:15px;height:15px"><use href="#i-x"/></svg></button>'
                    : leaveStatusBadge(r.status)) +
                "</div>";
              }).join("")
            : '<div class="empty-mini">Aucune demande de ligne.</div>') + "</div>" +
        "</section>",
      mount: function (root) {
        $("#lr-form", root).addEventListener("submit", function (e) {
          e.preventDefault();
          var from = $("#lr-from", root).value;
          var to = $("#lr-to", root).value;
          var date = $("#lr-date", root).value;
          if (!date) return toast("Choisis une date", "err");
          if (from === to) return toast("Choisis une ligne différente", "err");
          S.lineRequests.unshift({ id: "lr" + Date.now(), from: from, to: to, date: date, motif: $("#lr-motif", root).value.trim(), status: "pending", createdAt: Date.now() });
          store.set("lineRequests", S.lineRequests);
          toast("Demande de ligne envoyée");
          render();
        });
        $$("[data-cancel-line]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Annuler cette demande ?")) return;
            S.lineRequests = S.lineRequests.filter(function (r) { return r.id !== btn.getAttribute("data-cancel-line"); });
            store.set("lineRequests", S.lineRequests);
            toast("Demande annulée");
            render();
          });
        });
      }
    };
  }

  function setLineRequestStatus(id, status) {
    S.lineRequests = S.lineRequests.map(function (r) { return r.id === id ? Object.assign({}, r, { status: status }) : r; });
    store.set("lineRequests", S.lineRequests);
    toast(status === "approved" ? "Demande de ligne acceptée" : "Demande de ligne refusée", status === "approved" ? "ok" : "err");
    render();
  }

  /* ================================================================== *
   *  Écran : Administration (services, absences, comptes)
   * ================================================================== */
  function openServiceSheet() {
    openSheet(
      '<div class="sheet-head"><h2>Créer un service</h2><button class="icon-btn" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<form id="svc-form" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="form-grid" style="padding:0">' +
          '<div class="field"><label for="sv-code">Code service</label><input class="input" id="sv-code" placeholder="S-214" required maxlength="12"></div>' +
          '<div class="field"><label for="sv-line">Ligne</label><select class="input" id="sv-line">' +
            (S.lines.length
              ? S.lines.map(function (l) { return '<option value="' + esc(l.short) + '">' + esc(l.short) + " · " + esc(l.name) + "</option>"; }).join("")
              : '<option value="">Aucune ligne (crée-en dans Admin → Lignes)</option>') +
          "</select></div>" +
          '<div class="field"><label for="sv-start">Prise de service</label><input class="input" id="sv-start" type="time" value="05:12" required></div>' +
          '<div class="field"><label for="sv-end">Fin de service</label><input class="input" id="sv-end" type="time" value="13:24" required></div>' +
          '<div class="field full"><label>Passages au terminus</label>' +
            '<div id="sv-legs" style="display:flex;flex-direction:column;gap:8px"></div>' +
            '<button type="button" class="btn btn-soft" id="sv-add-leg" style="margin-top:8px"><svg class="ico"><use href="#i-plus"/></svg>Ajouter un passage</button>' +
          "</div>" +
          '<div class="field full"><label for="sv-place">Lieu / dépôt</label><input class="input" id="sv-place" placeholder="Dépôt Rive Gauche" required maxlength="50"></div>' +
          '<div class="field full"><label for="sv-decal">ID Roblox decal (optionnel)</label><input class="input" id="sv-decal" inputmode="numeric" pattern="[0-9]*" placeholder="1234567890" title="Chiffres uniquement">' +
            '<span class="about-note">Utilisé dans le jeu sous la forme rbxassetid://…</span></div>' +
          '<div class="field full"><label>Jours de circulation</label>' +
            '<div class="chip-row" id="sv-days">' +
              '<label class="chip on"><input type="checkbox" value="weekday" checked style="display:none">Lun – Ven</label>' +
              '<label class="chip"><input type="checkbox" value="saturday" style="display:none">Samedi</label>' +
              '<label class="chip"><input type="checkbox" value="sunday" style="display:none">Dimanche &amp; fériés</label>' +
            "</div></div>" +
        "</div>" +
        '<button class="btn btn-primary" type="submit" style="width:100%">Créer le service</button>' +
      "</form>",
      function (modal, close) {
        var legsBox = $("#sv-legs", modal);
        function currentLine() {
          return S.lines.filter(function (l) { return l.short === $("#sv-line", modal).value; })[0];
        }
        function terminusOptions(selected) {
          var line = currentLine();
          var terms = line ? line.terminus : [];
          if (!terms.length) return '<option value="">Aucun terminus</option>';
          return terms.map(function (t) {
            return '<option value="' + esc(t) + '"' + (t === selected ? " selected" : "") + ">" + esc(t) + "</option>";
          }).join("");
        }
        function addLeg(course) {
          course = course || {};
          var row = document.createElement("div");
          row.className = "leg-row";
          row.style.cssText = "display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--border);border-radius:12px";
          row.innerHTML =
            '<div class="row" style="justify-content:space-between"><span class="tiny strong muted">Course</span>' +
              '<button type="button" class="icon-btn" data-remove-leg aria-label="Retirer" style="width:26px;height:26px"><svg class="ico" style="width:14px;height:14px"><use href="#i-x"/></svg></button></div>' +
            '<div class="row" style="gap:6px">' +
              '<select class="input leg-from" style="flex:1;padding:9px 8px">' + terminusOptions(course.from) + "</select>" +
              '<input class="input leg-dep" type="time" style="width:100px" value="' + esc(course.dep || "") + '">' +
            "</div>" +
            '<div class="row" style="gap:6px">' +
              '<select class="input leg-to" style="flex:1;padding:9px 8px">' + terminusOptions(course.to) + "</select>" +
              '<input class="input leg-arr" type="time" style="width:100px" value="' + esc(course.arr || "") + '">' +
            "</div>";
          legsBox.appendChild(row);
          row.querySelector("[data-remove-leg]").addEventListener("click", function () {
            if (legsBox.children.length > 1) row.remove();
            else toast("Au moins une course est requise", "err");
          });
        }
        addLeg({ dep: "06:05" });
        $("#sv-add-leg", modal).addEventListener("click", function () { addLeg({}); });
        $("#sv-line", modal).addEventListener("change", function () {
          $$(".leg-from, .leg-to", modal).forEach(function (sel) {
            var prev = sel.value;
            sel.innerHTML = terminusOptions(prev);
          });
        });
        $$("#sv-days .chip", modal).forEach(function (chip) {
          chip.addEventListener("click", function (e) {
            e.preventDefault();
            var input = chip.querySelector("input");
            input.checked = !input.checked;
            chip.classList.toggle("on", input.checked);
          });
        });
        $("#svc-form", modal).addEventListener("submit", function (e) {
          e.preventDefault();
          var start = $("#sv-start", modal).value;
          var end = $("#sv-end", modal).value;
          if (start >= end) return toast("La fin doit être après le début", "err");
          var decal = $("#sv-decal", modal).value.trim();
          if (decal && !/^\d+$/.test(decal)) return toast("L'ID decal doit être numérique", "err");
          var dayTypes = $$("#sv-days input:checked", modal).map(function (i) { return i.value; });
          if (!dayTypes.length) return toast("Choisis au moins un jour de circulation", "err");
          var legs = $$(".leg-row", modal).map(function (row) {
            return {
              from: $(".leg-from", row).value,
              dep: $(".leg-dep", row).value,
              to: $(".leg-to", row).value,
              arr: $(".leg-arr", row).value
            };
          }).filter(function (l) { return l.from || l.dep || l.to || l.arr; });
          if (!legs.length) return toast("Ajoute au moins une course", "err");
          if (legs.some(function (l) { return !l.from || !l.dep || !l.to || !l.arr; })) return toast("Chaque course doit avoir départ, heure, arrivée et heure", "err");
          if (legs.some(function (l) { return l.from === l.to; })) return toast("Le départ et l'arrivée d'une course doivent être différents", "err");
          S.services.push({
            id: "s" + Date.now(),
            code: $("#sv-code", modal).value.trim(),
            line: $("#sv-line", modal).value,
            start: start, end: end,
            legs: legs,
            place: $("#sv-place", modal).value.trim(),
            decalId: decal,
            dayTypes: dayTypes,
            assignedTo: null,
            fiches: []
          });
          store.set("services", S.services);
          close(); render(); toast("Service créé", "ok");
        });
      }
    );
  }

  function openFicheSheet(service) {
    openSheet(
      '<div class="sheet-head"><h2>Fiche de service · ' + esc(service.code) + '</h2><button class="icon-btn" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<form id="fiche-form" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="field"><label for="fc-title">Titre</label><input class="input" id="fc-title" placeholder="Fiche de service ' + esc(service.code) + '" required maxlength="60"></div>' +
        '<div class="field"><label for="fc-decal">ID Roblox decal</label><input class="input" id="fc-decal" inputmode="numeric" pattern="[0-9]+" placeholder="1234567890" required title="Chiffres uniquement">' +
          '<span class="about-note">Utilisé dans le jeu sous la forme rbxassetid://…</span></div>' +
        '<div class="field"><label for="fc-note">Note (optionnel)</label><input class="input" id="fc-note" maxlength="80" placeholder="Consignes, arrêts…"></div>' +
        '<button class="btn btn-primary" type="submit" style="width:100%">Ajouter la fiche</button>' +
      "</form>" +
      (service.fiches.length
        ? '<div class="list-card" style="margin-top:14px">' + service.fiches.map(function (f) {
            return '<div class="list-item"><span class="li-ico"><svg class="ico"><use href="#i-file"/></svg></span>' +
              '<div class="li-main"><strong>' + esc(f.title) + '</strong><span>rbxassetid://' + esc(f.decalId) + (f.note ? " · " + esc(f.note) : "") + "</span></div></div>";
          }).join("") + "</div>"
        : ""),
      function (modal, close) {
        $("#fiche-form", modal).addEventListener("submit", function (e) {
          e.preventDefault();
          var decal = $("#fc-decal", modal).value.trim();
          if (!/^\d+$/.test(decal)) return toast("L'ID decal doit être numérique", "err");
          service.fiches.push({ id: "f" + Date.now(), title: $("#fc-title", modal).value.trim(), decalId: decal, note: $("#fc-note", modal).value.trim(), createdAt: Date.now() });
          store.set("services", S.services);
          close(); render(); toast("Fiche ajoutée", "ok");
        });
      }
    );
  }

  function openAccountSheet(account) {
    var isEdit = !!account;
    openSheet(
      '<div class="sheet-head"><h2>' + (isEdit ? "Modifier le compte" : "Créer un compte") + '</h2><button class="icon-btn" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<form id="acc-form" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="field"><label for="ac-name">Nom complet</label><input class="input" id="ac-name" placeholder="Prénom Nom" required maxlength="60" value="' + esc(isEdit ? account.name : "") + '"></div>' +
        '<div class="field"><label for="ac-roblox">Pseudo Roblox</label><input class="input" id="ac-roblox" placeholder="Ex. Yanis_B" maxlength="20" value="' + esc(isEdit ? (account.robloxUsername || "") : "") + '"></div>' +
        '<div class="field"><label for="ac-matricule">Matricule</label><input class="input" id="ac-matricule" type="text" placeholder="Ex. CG-4472" required value="' + esc(isEdit ? account.matricule : "") + '"></div>' +
        '<div class="field"><label for="ac-pass">' + (isEdit ? "Nouveau mot de passe (optionnel)" : "Mot de passe (définitif)") + '</label><input class="input" id="ac-pass" type="text" placeholder="' + (isEdit ? "Laisser vide pour ne pas changer" : "Choisis un mot de passe…") + '"' + (isEdit ? "" : " required") + ' minlength="6">' +
          '<span class="about-note">' + (isEdit ? "Le mot de passe actuel est conservé si le champ reste vide." : "Il reste définitif : aucun changement forcé à la première connexion.") + '</span></div>' +
        '<div class="field"><label for="ac-role">Rôle</label><select class="input" id="ac-role">' +
          Object.keys(ROLES).map(function (r) {
            return '<option value="' + r + '"' + (isEdit && account.role === r ? " selected" : "") + ">" + ROLES[r].label + "</option>";
          }).join("") +
        "</select></div>" +
        '<div class="field"><label for="ac-line">Ligne principale (optionnel)</label><select class="input" id="ac-line">' +
          '<option value="">Aucune</option>' +
          lineShorts().map(function (l) {
            return '<option value="' + esc(l) + '"' + (isEdit && account.line === l ? " selected" : "") + ">" + esc(l) + "</option>";
          }).join("") +
        "</select></div>" +
        '<button class="btn btn-primary" type="submit" style="width:100%">' + (isEdit ? "Enregistrer" : "Créer le compte") + "</button>" +
      "</form>",
      function (modal, close) {
        $("#acc-form", modal).addEventListener("submit", function (e) {
          e.preventDefault();
          var name = $("#ac-name", modal).value.trim();
          var matricule = $("#ac-matricule", modal).value.trim().toUpperCase();
          var roblox = $("#ac-roblox", modal).value.trim().replace(/^@/, "");
          var pass = $("#ac-pass", modal).value;
          var role = $("#ac-role", modal).value;
          var mainLine = $("#ac-line", modal).value || "";
          if (!name || !matricule) return toast("Nom et matricule requis", "err");
          var clash = S.accounts.some(function (a) {
            return a.matricule.toUpperCase() === matricule && (!isEdit || a.id !== account.id);
          });
          if (clash) return toast("Ce matricule existe déjà", "err");
          if (isEdit) {
            account.name = name;
            account.robloxUsername = roblox;
            account.matricule = matricule;
            account.role = role;
            account.line = mainLine;
            if (pass.trim()) {
              if (pass.length < 6) return toast("Mot de passe trop court (6 caractères min.)", "err");
              account.password = pass;
            }
          } else {
            if (!pass || pass.length < 6) return toast("Mot de passe requis (6 caractères min.)", "err");
            S.accounts.push({ id: "u" + Date.now(), name: name, robloxUsername: roblox, matricule: matricule, line: mainLine, password: pass, role: role });
          }
          store.set("accounts", S.accounts);
          close(); render();
          toast(isEdit ? "Compte modifié" : "Compte créé pour " + name, "ok");
        });
      }
    );
  }

  function setLeaveStatus(id, status) {
    var leave = S.leaves.filter(function (l) { return l.id === id; })[0];
    if (!leave || leave.status !== "pending") return;
    S.leaves = S.leaves.map(function (l) { return l.id === id ? Object.assign({}, l, { status: status }) : l; });
    store.set("leaves", S.leaves);
    toast(status === "approved" ? "Absence validée" : "Absence refusée", status === "approved" ? "ok" : "err");
    render();
  }

  function adminLinesHtml() {
    return '<div class="card">' + (S.lines.length ? S.lines.map(function (l) {
      return '<div class="request-row">' +
        lineBadge(l.short, { size: "sm" }) +
        '<div class="request-main"><strong>' + esc(l.name) + "</strong>" +
          "<span>" + (l.terminus.length ? l.terminus.map(esc).join(" ⇄ ") : "Aucun terminus") + "</span></div>" +
        '<div class="req-actions">' +
          '<button class="icon-btn" data-edit-line="' + esc(l.id) + '" aria-label="Modifier"><svg class="ico" style="width:15px;height:15px"><use href="#i-briefcase"/></svg></button>' +
          '<button class="icon-btn no" data-del-line="' + esc(l.id) + '" aria-label="Supprimer" style="color:var(--danger)"><svg class="ico" style="width:15px;height:15px"><use href="#i-trash"/></svg></button>' +
        "</div>" +
      "</div>";
    }).join("") : '<div class="empty-mini">Aucune ligne créée.</div>') +
    '<button class="list-cta" data-new-line><svg class="ico"><use href="#i-plus"/></svg>Créer une ligne</button></div>';
  }

  function openLineSheet(line) {
    var isEdit = !!line;
    openSheet(
      '<div class="sheet-head"><h2>' + (isEdit ? "Modifier la ligne" : "Créer une ligne") + '</h2><button class="icon-btn" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<form id="line-form" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="form-grid" style="padding:0">' +
          '<div class="field"><label for="ln-short">Numéro / code</label><input class="input" id="ln-short" required maxlength="8" value="' + esc(isEdit ? line.short : "") + '" placeholder="169"></div>' +
          '<div class="field"><label for="ln-name">Nom</label><input class="input" id="ln-name" maxlength="40" value="' + esc(isEdit ? line.name : "") + '" placeholder="Ligne 169"></div>' +
          '<div class="field"><label for="ln-bg">Couleur de fond</label><input class="input" id="ln-bg" type="color" value="' + esc(isEdit ? line.color : "#0a0182") + '" style="padding:5px;height:42px"></div>' +
          '<div class="field"><label for="ln-fg">Couleur du texte</label><input class="input" id="ln-fg" type="color" value="' + esc(isEdit ? (line.textColor || "#ffffff") : "#ffffff") + '" style="padding:5px;height:42px"></div>' +
          '<div class="field full"><label>Aperçu</label><div>' +
            '<span class="line-badge" id="ln-preview" style="--c:' + esc(isEdit ? line.color : "#0a0182") + ";--tc:" + esc(isEdit ? (line.textColor || "#ffffff") : "#ffffff") + '">' + esc(isEdit ? line.short : "169") + "</span></div></div>" +
          '<div class="field full"><label for="ln-terminus">Terminus disponibles (un par ligne)</label>' +
            '<textarea class="input" id="ln-terminus" rows="4" style="resize:vertical" placeholder="Gare Saint-Lazare&#10;Porte d\'Orléans">' + esc(isEdit ? line.terminus.join("\n") : "") + "</textarea></div>" +
        "</div>" +
        '<button class="btn btn-primary" type="submit" style="width:100%">' + (isEdit ? "Enregistrer" : "Créer la ligne") + "</button>" +
      "</form>",
      function (modal, close) {
        function updatePreview() {
          var prev = $("#ln-preview", modal);
          if (!prev) return;
          prev.textContent = $("#ln-short", modal).value.trim() || "169";
          prev.style.setProperty("--c", $("#ln-bg", modal).value);
          prev.style.setProperty("--tc", $("#ln-fg", modal).value);
        }
        ["#ln-bg", "#ln-fg", "#ln-short"].forEach(function (sel) {
          var el = $(sel, modal);
          if (el) el.addEventListener("input", updatePreview);
        });
        $("#line-form", modal).addEventListener("submit", function (e) {
          e.preventDefault();
          var short = $("#ln-short", modal).value.trim();
          if (!short) return;
          var name = $("#ln-name", modal).value.trim() || ("Ligne " + short);
          var bg = $("#ln-bg", modal).value;
          var fg = $("#ln-fg", modal).value;
          var terminus = $("#ln-terminus", modal).value.split(/[\n,;]+/)
            .map(function (t) { return t.trim(); })
            .filter(Boolean)
            .filter(function (t, i, arr) { return arr.indexOf(t) === i; });
          if (isEdit) {
            var oldShort = line.short;
            line.short = short; line.name = name; line.terminus = terminus;
            line.color = bg; line.textColor = fg;
            if (oldShort !== short) {
              S.services.forEach(function (svc) { if (svc.line === oldShort) svc.line = short; });
              store.set("services", S.services);
            }
          } else {
            S.lines.push({ id: "ln" + Date.now(), short: short, name: name, color: bg, textColor: fg, terminus: terminus });
          }
          store.set("lines", S.lines);
          close(); render();
          toast(isEdit ? "Ligne modifiée" : "Ligne créée", "ok");
        });
      }
    );
  }

  function adminServicesHtml() {
    return '<div class="card">' + (S.services.length ? S.services.map(function (svc) {
      return '<div class="svc-item"><div class="request-row">' +
        lineBadge(svc.line, { size: "sm" }) +
        '<div class="request-main"><strong>' + esc(svc.code) + " · " + esc(svc.start) + " – " + esc(svc.end) + "</strong>" +
          "<span>" + (legsSummary(svc) ? legsSummary(svc) + " · " : "") + esc(svc.place) + " · " + assignmentsOf(svc.id).length + " affectation" + (assignmentsOf(svc.id).length > 1 ? "s" : "") + "</span>" +
          (svc.decalId ? '<span class="tiny" style="color:var(--brand)">rbxassetid://' + esc(svc.decalId) + "</span>" : "") +
          '<div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap">' + dayTypeBadges(svc.dayTypes) + "</div></div>" +
        '<div class="req-actions">' +
          '<button class="icon-btn" data-fiche="' + svc.id + '" title="Fiches de service" aria-label="Fiches"><svg class="ico" style="width:15px;height:15px"><use href="#i-file"/></svg></button>' +
          '<button class="icon-btn no" data-del-service="' + svc.id + '" title="Supprimer" aria-label="Supprimer" style="color:var(--danger)"><svg class="ico" style="width:15px;height:15px"><use href="#i-trash"/></svg></button>' +
        "</div>" +
      "</div>" +
      (svc.fiches.length ? svc.fiches.map(function (f) {
        return '<div class="request-row" style="background:var(--surface-2)">' +
          '<span class="doc-ico" style="width:30px;height:30px;border-radius:8px"><svg class="ico" style="width:14px;height:14px"><use href="#i-file"/></svg></span>' +
          '<div class="request-main"><strong>' + esc(f.title) + "</strong><span>rbxassetid://" + esc(f.decalId) + "</span></div></div>";
      }).join("") : "") +
    "</div>";
    }).join("") : '<div class="empty-mini">Aucun service créé.</div>') +
    '<button class="list-cta" data-new-service><svg class="ico"><use href="#i-plus"/></svg>Créer un service</button></div>';
  }

  function adminAssignmentsHtml() {
    var sorted = S.assignments.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return '<div class="banner" style="margin-bottom:10px"><svg class="ico"><use href="#i-info"/></svg><div><strong>Affectation des services</strong><p>Choisis un service, un conducteur et une date : le conducteur le retrouvera ce jour-là dans son écran Service.</p></div></div>' +
      (S.services.length && S.accounts.length
        ? '<form class="card form-grid" id="assign-form">' +
            '<div class="field full"><label for="as-service">Service</label><select class="input" id="as-service">' +
              S.services.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.code) + " · ligne " + esc(s.line) + " · " + esc(s.start) + "–" + esc(s.end) + "</option>"; }).join("") +
            "</select></div>" +
            '<div class="field"><label for="as-driver">Conducteur</label><select class="input" id="as-driver">' +
              S.accounts.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name) + "</option>"; }).join("") +
            "</select></div>" +
            '<div class="field"><label for="as-date">Date</label><input class="input" type="date" id="as-date" value="' + dateKey(new Date()) + '"></div>' +
            '<div class="full"><button class="btn btn-primary" type="submit" style="width:100%">Affecter le service</button></div>' +
          "</form>"
        : '<div class="banner warn"><svg class="ico"><use href="#i-info"/></svg><div><strong>Rien à affecter</strong><p>Crée d\'abord un service et un compte.</p></div></div>') +
      '<section class="section"><div class="section-head"><h2>Affectations</h2><span class="badge">' + S.assignments.length + "</span></div>" +
        '<div class="card">' + (sorted.length ? sorted.slice(0, 40).map(function (a) {
          var svc = S.services.filter(function (s) { return s.id === a.serviceId; })[0];
          if (!svc) return "";
          return '<div class="request-row">' +
            lineBadge(svc.line, { size: "sm" }) +
            '<div class="request-main"><strong>' + esc(svc.code) + " · " + esc(fmtShort(parseKey(a.date))) + "</strong>" +
              "<span>" + esc(svc.start) + " – " + esc(svc.end) + " · " + esc(accountName(a.accountId)) + "</span></div>" +
            '<button class="icon-btn no" data-del-assign="' + esc(a.id) + '" aria-label="Supprimer" style="width:32px;height:32px;color:var(--danger)"><svg class="ico" style="width:15px;height:15px"><use href="#i-trash"/></svg></button>' +
          "</div>";
        }).join("") : '<div class="empty-mini">Aucune affectation.</div>') + "</div>" +
      "</section>" +
      '<section class="section"><div class="section-head"><h2>Demandes de ligne</h2><span class="badge">' + S.lineRequests.length + "</span></div>" +
        '<div class="card">' + (S.lineRequests.length ? S.lineRequests.map(function (r) {
          return '<div class="request-row">' +
            '<div class="request-main"><strong>' + esc(r.from) + " → " + esc(r.to) + " · " + (r.date ? fmtKey(r.date) : "?") + "</strong>" +
              "<span>" + esc(r.motif || "") + " · " + relDate(r.createdAt) + "</span></div>" +
            (r.status === "pending"
              ? '<div class="req-actions">' +
                  '<button class="icon-btn ok" data-approve-line="' + esc(r.id) + '" aria-label="Accepter"><svg class="ico"><use href="#i-check"/></svg></button>' +
                  '<button class="icon-btn no" data-reject-line="' + esc(r.id) + '" aria-label="Refuser"><svg class="ico"><use href="#i-x"/></svg></button>' +
                "</div>"
              : leaveStatusBadge(r.status)) +
          "</div>";
        }).join("") : '<div class="empty-mini">Aucune demande de ligne.</div>') + "</div>" +
      "</section>";
  }

  function adminSwapsHtml() {
    var sorted = S.swaps.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    return '<div class="card">' + (sorted.length ? sorted.map(function (s) {
      var offer = swapOfferById(s.offerId) || {};
      return '<div class="request-row">' +
        lineBadge(offer.line || "?", { size: "sm" }) +
        '<div class="request-main"><strong>' + esc(accountName(s.requesterId)) + " ↔ " + esc(accountName(s.ownerId)) + "</strong>" +
          "<span>" + (offer.date ? esc(fmtKey(offer.date)) : "?") + " · " + esc(offer.start || "") + " – " + esc(offer.end || "") + " · " + relDate(s.createdAt) + "</span></div>" +
        (s.status === "accepted"
          ? '<div class="req-actions">' +
              '<button class="icon-btn ok" data-approve-swap="' + esc(s.id) + '" aria-label="Valider"><svg class="ico"><use href="#i-check"/></svg></button>' +
              '<button class="icon-btn no" data-refuse-swap-admin="' + esc(s.id) + '" aria-label="Refuser"><svg class="ico"><use href="#i-x"/></svg></button>' +
            "</div>"
          : swapStatusBadge(s.status)) +
      "</div>";
    }).join("") : '<div class="empty-mini">Aucun échange de service.</div>') + "</div>";
  }

  function adminAbsencesHtml() {
    var filter = S.absenceFilter || "all";
    var counts = {
      all: S.leaves.length,
      pending: S.leaves.filter(function (l) { return l.status === "pending"; }).length,
      approved: S.leaves.filter(function (l) { return l.status === "approved"; }).length,
      rejected: S.leaves.filter(function (l) { return l.status === "rejected"; }).length
    };
    var list = S.leaves.filter(function (l) { return filter === "all" || l.status === filter; })
      .slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

    return '<div class="admin-tabs" style="margin-bottom:10px">' + ABSENCE_FILTERS.map(function (f) {
        return '<button data-absence-filter="' + f[0] + '" class="' + (filter === f[0] ? "on" : "") + '">' + f[1] + " (" + counts[f[0]] + ")</button>";
      }).join("") + "</div>" +
      '<div class="card">' + (list.length ? list.map(function (l) {
        return '<div class="request-row">' +
          '<div class="request-main"><strong>' + esc(l.who || "") + " · " + esc(l.type) + " · " + fmtKey(l.from) + (l.from !== l.to ? " → " + fmtKey(l.to) : "") + " · " + l.days + " j</strong>" +
            "<span>" + esc(l.motif || "") + " · " + relDate(l.createdAt || Date.now()) + "</span></div>" +
          (l.status === "pending"
            ? '<div class="req-actions">' +
                '<button class="icon-btn ok" data-approve="' + esc(l.id) + '" aria-label="Valider"><svg class="ico"><use href="#i-check"/></svg></button>' +
                '<button class="icon-btn no" data-reject="' + esc(l.id) + '" aria-label="Refuser"><svg class="ico"><use href="#i-x"/></svg></button>' +
              "</div>"
            : leaveStatusBadge(l.status)) +
        "</div>";
      }).join("") : '<div class="empty-mini">Aucune demande d\'absence.</div>') + "</div>";
  }

  function adminAccountsHtml() {
    return '<div class="card">' + S.accounts.map(function (a) {
      return '<div class="request-row">' +
        '<span class="team-avatar">' + esc(initials(a.name)) + "</span>" +
        '<div class="request-main"><strong>' + esc(a.name) + (a.id === S.sessionId ? ' <span class="badge">moi</span>' : "") + "</strong>" +
          "<span>" + esc(a.matricule) + " · " + esc(ROLES[a.role].label) + (a.robloxUsername ? " · @" + esc(a.robloxUsername) : "") + (a.line ? " · Ligne " + esc(a.line) : "") + "</span></div>" +
        (a.id !== S.sessionId
          ? '<button class="icon-btn" data-edit-account="' + esc(a.id) + '" aria-label="Modifier" style="width:32px;height:32px"><svg class="ico" style="width:15px;height:15px"><use href="#i-edit"/></svg></button>' +
            '<button class="icon-btn" data-del-account="' + esc(a.id) + '" aria-label="Supprimer" style="color:var(--danger);width:32px;height:32px"><svg class="ico" style="width:15px;height:15px"><use href="#i-trash"/></svg></button>'
          : '<button class="icon-btn" data-edit-account="' + esc(a.id) + '" aria-label="Modifier" style="width:32px;height:32px"><svg class="ico" style="width:15px;height:15px"><use href="#i-edit"/></svg></button>') +
      "</div>";
    }).join("") +
    (isAdmin() ? '<button class="list-cta" data-new-account><svg class="ico"><use href="#i-plus"/></svg>Créer un compte</button>' : "") +
    "</div>";
  }

  function screenAdmin() {
    var user = currentUser();
    if (!user) return screenLogin();
    if (!isAdmin()) {
      return { title: "Administration", html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' + emptyState("i-shield", "Accès réservé", "Connecte-toi en Administration.") };
    }
    var tabs = [["lines", "Lignes"], ["services", "Services"], ["affectations", "Affectations"], ["swaps", "Échanges"], ["absences", "Absences"], ["accounts", "Comptes"]];
    if (!tabs.some(function (t) { return t[0] === S.adminTab; })) S.adminTab = tabs[0][0];
    var content = S.adminTab === "lines" ? adminLinesHtml()
      : S.adminTab === "services" ? adminServicesHtml()
      : S.adminTab === "affectations" ? adminAssignmentsHtml()
      : S.adminTab === "swaps" ? adminSwapsHtml()
      : (S.adminTab === "absences" ? adminAbsencesHtml() : adminAccountsHtml());
    var pending = S.leaves.filter(function (l) { return l.status === "pending"; }).length;

    return {
      title: "Administration",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Administration</h1><p class="sub">' + esc(ROLES[user.role].label) + '</p></div>' +
          '<span class="badge brand">' + esc(user.role) + "</span></header>" +
        '<div class="kpi-row">' +
          '<div class="kpi"><b>' + S.services.length + '</b><span>Services</span></div>' +
          '<div class="kpi"><b>' + pending + '</b><span>Absences à traiter</span></div>' +
          '<div class="kpi"><b>' + S.accounts.length + '</b><span>Comptes</span></div>' +
        "</div>" +
        '<div class="admin-tabs">' + tabs.map(function (t) {
          return '<button data-admin-tab="' + t[0] + '" class="' + (S.adminTab === t[0] ? "on" : "") + '">' + t[1] + "</button>";
        }).join("") + "</div>" +
        content,
      mount: function (root) {
        $$("[data-admin-tab]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { S.adminTab = btn.getAttribute("data-admin-tab"); render(); });
        });
        var nl = $("[data-new-line]", root);
        if (nl) nl.addEventListener("click", function () { openLineSheet(null); });
        $$("[data-edit-line]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            openLineSheet(S.lines.filter(function (l) { return l.id === btn.getAttribute("data-edit-line"); })[0]);
          });
        });
        $$("[data-del-line]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Supprimer cette ligne ? Les services existants la gardent.")) return;
            S.lines = S.lines.filter(function (l) { return l.id !== btn.getAttribute("data-del-line"); });
            store.set("lines", S.lines);
            render(); toast("Ligne supprimée");
          });
        });
        var ns = $("[data-new-service]", root);
        if (ns) ns.addEventListener("click", openServiceSheet);
        var assignForm = $("#assign-form", root);
        if (assignForm) {
          assignForm.addEventListener("submit", function (e) {
            e.preventDefault();
            var serviceId = $("#as-service", root).value;
            var accountId = $("#as-driver", root).value;
            var date = $("#as-date", root).value;
            if (!serviceId || !accountId || !date) return toast("Choisis un service, un conducteur et une date", "err");
            var svc = S.services.filter(function (s) { return s.id === serviceId; })[0];
            var exists = S.assignments.some(function (a) { return a.serviceId === serviceId && a.accountId === accountId && a.date === date; });
            if (exists) return toast("Cette affectation existe déjà", "err");
            var dayType = dayTypeOfDate(parseKey(date));
            var dayLabel = (DAY_TYPES[dayType] || DAY_TYPES.weekday).label;
            if (svc && (svc.dayTypes || ["weekday"]).indexOf(dayType) === -1) {
              if (!window.confirm("Ce service ne circule normalement pas ce jour-là (" + dayLabel + "). Affecter quand même ?")) return;
            }
            S.assignments.unshift({ id: "a" + Date.now(), serviceId: serviceId, accountId: accountId, date: date, createdAt: Date.now() });
            store.set("assignments", S.assignments);
            render();
            toast("Service affecté à " + accountName(accountId) + " le " + fmtShort(parseKey(date)), "ok");
          });
        }
        $$("[data-del-assign]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Supprimer cette affectation ?")) return;
            S.assignments = S.assignments.filter(function (a) { return a.id !== btn.getAttribute("data-del-assign"); });
            store.set("assignments", S.assignments);
            render(); toast("Affectation supprimée");
          });
        });
        $$("[data-approve-line]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setLineRequestStatus(btn.getAttribute("data-approve-line"), "approved"); });
        });
        $$("[data-reject-line]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setLineRequestStatus(btn.getAttribute("data-reject-line"), "rejected"); });
        });
        $$("[data-fiche]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            openFicheSheet(S.services.filter(function (s) { return s.id === btn.getAttribute("data-fiche"); })[0]);
          });
        });
        $$("[data-del-service]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Supprimer ce service ? Les affectations liées seront aussi supprimées.")) return;
            var sid = btn.getAttribute("data-del-service");
            S.services = S.services.filter(function (s) { return s.id !== sid; });
            S.assignments = S.assignments.filter(function (a) { return a.serviceId !== sid; });
            store.set("services", S.services);
            store.set("assignments", S.assignments);
            render(); toast("Service supprimé");
          });
        });
        $$("[data-approve]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setLeaveStatus(btn.getAttribute("data-approve"), "approved"); });
        });
        $$("[data-reject]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setLeaveStatus(btn.getAttribute("data-reject"), "rejected"); });
        });
        $$("[data-absence-filter]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            S.absenceFilter = btn.getAttribute("data-absence-filter");
            render();
          });
        });
        $$("[data-approve-swap]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setSwapStatus(btn.getAttribute("data-approve-swap"), "approved"); });
        });
        $$("[data-refuse-swap-admin]", root).forEach(function (btn) {
          btn.addEventListener("click", function () { setSwapStatus(btn.getAttribute("data-refuse-swap-admin"), "refused"); });
        });
        var na = $("[data-new-account]", root);
        if (na) na.addEventListener("click", function () { openAccountSheet(null); });
        $$("[data-edit-account]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            openAccountSheet(S.accounts.filter(function (a) { return a.id === btn.getAttribute("data-edit-account"); })[0]);
          });
        });
        $$("[data-del-account]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            if (!window.confirm("Supprimer ce compte ? Ses affectations seront aussi supprimées.")) return;
            var uid = btn.getAttribute("data-del-account");
            S.accounts = S.accounts.filter(function (a) { return a.id !== uid; });
            S.assignments = S.assignments.filter(function (a) { return a.accountId !== uid; });
            store.set("accounts", S.accounts);
            store.set("assignments", S.assignments);
            render(); toast("Compte supprimé");
          });
        });
      }
    };
  }

  /* ================================================================== *
   *  Écran : Profil
   * ================================================================== */
  function screenProfile() {
    var user = currentUser();
    if (!user) return screenLogin();
    var perm = !("Notification" in window) ? "unsupported" : Notification.permission;
    return {
      title: "Profil",
      html: '<a class="back" href="#/hub"><svg class="ico"><use href="#i-chevron-left"/></svg>Hub</a>' +
        '<header class="screen-head"><div><h1>Profil</h1><p class="sub">Compte &amp; préférences</p></div></header>' +
        '<div class="card profile-hero">' +
          '<div class="avatar">' + esc(initials(user.name)) + "</div>" +
          '<div style="flex:1;min-width:0"><div class="p-name">' + esc(user.name) + '</div>' +
          '<div class="p-sub">' + esc(ROLES[user.role].label) + " · " + esc(user.matricule) + (user.robloxUsername ? " · @" + esc(user.robloxUsername) : "") + '</div></div>' +
        "</div>" +
        '<div class="list-group"><h3>Apparence</h3><div class="list-card">' +
          '<div class="list-item"><span class="li-ico"><svg class="ico"><use href="#i-sun"/></svg></span><div class="li-main"><strong>Thème</strong><span>Automatique, clair ou sombre</span></div>' +
            '<div class="segmented">' + ["auto", "light", "dark"].map(function (t) {
              return '<button data-set-theme="' + t + '" class="' + (themeSetting() === t ? "on" : "") + '">' + ({ auto: "Auto", light: "Clair", dark: "Sombre" })[t] + "</button>";
            }).join("") + "</div>" +
          "</div>" +
        "</div></div>" +
        '<div class="list-group"><h3>Alertes</h3><div class="list-card">' +
          '<div class="list-item"><span class="li-ico"><svg class="ico"><use href="#i-bell"/></svg></span>' +
            '<div class="li-main"><strong>Notifications</strong><span>Réponses à tes demandes</span></div>' +
            (perm === "granted" ? '<span class="badge ok">Activées</span>'
              : perm === "denied" ? '<span class="badge danger">Bloquées</span>'
              : perm === "unsupported" ? '<span class="badge">Non supporté</span>'
              : '<button class="btn btn-soft" data-enable-notif style="padding:7px 11px;font-size:12.5px">Activer</button>') +
          "</div>" +
        "</div></div>" +
        '<div class="list-group"><h3>Session</h3><div class="list-card">' +
          '<button class="list-item" data-logout><span class="li-ico"><svg class="ico"><use href="#i-logout"/></svg></span><span class="li-main"><strong>Se déconnecter</strong><span>Revenir à l\'écran de connexion</span></span><span class="li-value"><svg class="ico"><use href="#i-chevron-right"/></svg></span></button>' +
          '<button class="list-item danger" data-reset><span class="li-ico"><svg class="ico"><use href="#i-trash"/></svg></span><span class="li-main"><strong>Réinitialiser la démo</strong><span>Effacer toutes les données locales</span></span><span class="li-value"><svg class="ico"><use href="#i-chevron-right"/></svg></span></button>' +
        "</div></div>" +
        '<div class="list-group"><h3>À propos</h3><div class="list-card">' +
          '<div class="list-item"><span class="li-ico"><svg class="ico"><use href="#i-info"/></svg></span><div class="li-main"><strong>CapCollab</strong><span>v' + APP_VERSION + " · Hub collaborateur inspiré d'IciCap</span></div></div>" +
        "</div></div>" +
        '<p class="about-note" style="text-align:center;margin-top:20px">Projet indépendant, non affilié à RATP Cap Île-de-France.</p>',
      mount: function (root) {
        $$("[data-set-theme]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            store.set("theme", btn.getAttribute("data-set-theme"));
            applyTheme();
            render();
          });
        });
        var notifBtn = $("[data-enable-notif]", root);
        if (notifBtn) notifBtn.addEventListener("click", function () {
          Notification.requestPermission().then(function (p) {
            toast(p === "granted" ? "Notifications activées" : "Notifications refusées", p === "granted" ? "ok" : "err");
            render();
          });
        });
        $("[data-logout]", root).addEventListener("click", function () {
          S.sessionId = null;
          store.remove("session");
          location.hash = "#/hub";
          render();
          toast("Déconnecté");
        });
        $("[data-reset]", root).addEventListener("click", function () {
          if (!window.confirm("Réinitialiser toutes les données locales de la démo ?")) return;
          store.clearAll();
          location.reload();
        });
      }
    };
  }

  /* ================================================================== *
   *  Routeur
   * ================================================================== */
  var SCREENS = {
    hub: screenHub,
    planning: screenPlanning,
    leaves: screenLeaves,
    absences: screenLeaves,
    swaps: screenSwaps,
    "line-request": screenLineRequest,
    admin: screenAdmin,
    profile: screenProfile
  };

  function parseHash() {
    var raw = location.hash.replace(/^#\/?/, "");
    var parts = raw.split("/").filter(Boolean);
    return { name: parts[0] || "hub", param: parts[1] ? decodeURIComponent(parts.slice(1).join("/")) : null };
  }

  function render() {
    var route = parseHash();
    S.route = route;
    var screenFn = SCREENS[route.name] || SCREENS.hub;
    var result;
    try {
      result = screenFn(route.param) || {};
    } catch (err) {
      console.error(err);
      result = { title: "Erreur", html: emptyState("i-alert", "Oups", "Cet écran n'a pas pu s'afficher.") };
    }
    var view = $("#view");
    view.innerHTML = '<div class="screen">' + (result.html || "") + "</div>";
    if (result.mount) result.mount(view);
    document.title = (result.title ? result.title + " · " : "") + "CapCollab";
    window.scrollTo(0, 0);
  }

  /* ================================================================== *
   *  Bootstrap
   * ================================================================== */
  function init() {
    applyTheme();
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
        if (themeSetting() === "auto") applyTheme();
      });
    }
    var themeBtn = $("#theme-toggle");
    if (themeBtn) themeBtn.addEventListener("click", cycleTheme);
    var topbar = $(".topbar");
    window.addEventListener("scroll", function () {
      if (topbar) topbar.classList.toggle("scrolled", window.scrollY > 4);
    }, { passive: true });
    window.addEventListener("hashchange", render);
    render();
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(function () { /* ok sans https */ });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
