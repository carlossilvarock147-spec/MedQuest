const KEY = "medquest_v1";
const DAYS = [0, 1, 3, 7, 15, 30];
let bossTimer = null;
let boss = null;

function freshState() {
  return {
    p: { lvl: 1, xp: 0, hp: 100, maxHp: 100, coins: 20, streak: 1, day: new Date().toISOString().slice(0, 10) },
    notes: [
      { id: "1", title: "Facies hipocrática", sub: "Semiología", txt: "Ojos hundidos, nariz afilada y palidez terrosa en deshidratación grave o peritonitis.", q: "¿Qué caracteriza a la facies hipocrática?", ans: "Ojos hundidos, nariz afilada y aspecto terroso", w: ["Cara en luna llena", "Edema palpebral matutino", "Exoftalmos bilateral"], step: 0, due: Date.now() },
      { id: "2", title: "Escala CURB-65", sub: "Medicina Interna", txt: "Confusión, urea > 42 mg/dL, FR >= 30, TA < 90/60 y edad >= 65.", q: "¿Qué frecuencia respiratoria suma 1 punto en CURB-65?", ans: "Mayor o igual a 30 rpm", w: ["Mayor o igual a 16 rpm", "Mayor o igual a 20 rpm", "Menor de 12 rpm"], step: 0, due: Date.now() },
      { id: "3", title: "Tos por IECA", sub: "Farmacología", txt: "Enalapril y captopril elevan bradicinina y causan tos seca.", q: "¿Por qué los IECA provocan tos seca?", ans: "Acumulación de bradicinina", w: ["Bloqueo beta-2", "Baja de potasio", "Aumento de cortisol"], step: 0, due: Date.now() }
    ]
  };
}

let db = loadDb();

function loadDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshState();
    const d = JSON.parse(raw);
    return (d && d.p && Array.isArray(d.notes)) ? d : freshState();
  } catch (e) {
    return freshState();
  }
}

function saveDb() {
  localStorage.setItem(KEY, JSON.stringify(db));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function shuf(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(t._id);
  t._id = setTimeout(() => t.classList.add("hidden"), 2500);
}

function rankName(lvl) {
  if (lvl >= 15) return "Jefe de Servicio";
  if (lvl >= 10) return "Especialista";
  if (lvl >= 5) return "Residente";
  return "Interno";
}

function bumpStreak() {
  const today = new Date().toISOString().slice(0, 10);
  if (db.p.day === today) return;
  const diff = Math.round((new Date(today) - new Date(db.p.day)) / 86400000);
  db.p.streak = diff === 1 ? db.p.streak + 1 : 1;
  db.p.day = today;
}

function reward(xp, coins) {
  bumpStreak();
  db.p.xp += xp;
  db.p.coins += coins;
  while (db.p.xp >= db.p.lvl * 100) {
    db.p.xp -= db.p.lvl * 100;
    db.p.lvl += 1;
    db.p.hp = db.p.maxHp;
    toast("Nivel " + db.p.lvl + " (" + rankName(db.p.lvl) + ")!");
  }
  saveDb();
  hud();
}

function hurt(dmg) {
  db.p.hp = Math.max(0, db.p.hp - dmg);
  if (db.p.hp === 0) {
    db.p.hp = 50;
    db.p.streak = 0;
    toast("Sin HP: racha en 0 y recuperas 50 HP.");
  }
  saveDb();
  hud();
}

function dueList() {
  return db.notes.filter(n => n.due <= Date.now());
}

function hud() {
  const need = db.p.lvl * 100;
  document.getElementById("player-rank").innerHTML = rankName(db.p.lvl) + ' · Nivel <strong id="player-level">' + db.p.lvl + "</strong>";
  document.getElementById("hp-text").textContent = db.p.hp + " / " + db.p.maxHp;
  document.getElementById("hp-bar").style.width = ((db.p.hp / db.p.maxHp) * 100) + "%";
  document.getElementById("xp-text").textContent = db.p.xp + " / " + need;
  document.getElementById("xp-bar").style.width = Math.min(100, (db.p.xp / need) * 100) + "%";
  document.getElementById("coins-text").textContent = db.p.coins;
  document.getElementById("streak-text").textContent = db.p.streak;
  document.getElementById("due-count").textContent = dueList().length;
}

function renderNotes() {
  const f = document.getElementById("filter-subject").value;
  const box = document.getElementById("notes-list");
  const list = f === "Todas" ? db.notes : db.notes.filter(n => n.sub === f);
  if (!list.length) {
    box.innerHTML = '<p class="muted">No hay notas en esta materia.</p>';
    return;
  }
  box.innerHTML = list.map(n => {
    const st = n.due <= Date.now() ? "Pendiente de repaso" : "Dominio " + n.step + "/5";
    return '<article class="note-card"><span class="note-tag">' + esc(n.sub) + '</span><strong>' + esc(n.title) + '</strong><p class="muted">' + esc(n.txt) + '</p><small class="muted">' + st + '</small><button class="btn-small" onclick="delNote(\'' + esc(n.id) + '\')">Eliminar</button></article>';
  }).join("");
}

window.delNote = function(id) {
  db.notes = db.notes.filter(n => n.id !== id);
  saveDb();
  renderNotes();
  hud();
  toast("Nota eliminada.");
};

document.getElementById("note-form").addEventListener("submit", function(e) {
  e.preventDefault();
  const w = [
    document.getElementById("note-wrong1").value.trim(),
    document.getElementById("note-wrong2").value.trim(),
    document.getElementById("note-wrong3").value.trim()
  ].filter(Boolean);

  db.notes.unshift({
    id: String(Date.now()),
    title: document.getElementById("note-title").value.trim(),
    sub: document.getElementById("note-subject").value,
    txt: document.getElementById("note-content").value.trim(),
    q: document.getElementById("note-question").value.trim(),
    ans: document.getElementById("note-answer").value.trim(),
    w: w,
    step: 0,
    due: Date.now()
  });

  e.target.reset();
  reward(10, 5);
  renderNotes();
  toast("Nota guardada (+10 XP, +5 monedas).");
});

document.getElementById("filter-subject").addEventListener("change", renderNotes);

function renderReview() {
  const area = document.getElementById("review-area");
  const due = dueList();
  if (!due.length) {
    area.innerHTML = '<h2>Guardia despejada</h2><p class="muted">Sin misiones vencidas por ahora.</p><button class="btn-secondary" onclick="bonusCard()">Repasar una al azar</button>';
    return;
  }
  showCard(due[0], false);
}

window.bonusCard = function() {
  if (!db.notes.length) return toast("Agrega una nota primero.");
  showCard(db.notes[Math.floor(Math.random() * db.notes.length)], true);
};

function showCard(n, bonus) {
  const area = document.getElementById("review-area");
  const hasOpts = n.w && n.w.length > 0;
  let body = "";
  if (hasOpts) {
    const opts = shuf([n.ans].concat(n.w));
    body = '<div class="options-list">' + opts.map(o => '<button class="option-btn" data-a="' + esc(o) + '">' + esc(o) + "</button>").join("") + "</div>";
  } else {
    body = '<button id="rev-btn" class="btn-primary">Ver Respuesta</button><div id="rev-box" class="hidden"><div class="answer-box"><strong>Respuesta:</strong> ' + esc(n.ans) + '<p class="muted">' + esc(n.txt) + '</p></div><div class="row-2"><button id="ok-btn" class="btn-success">La recordé (+25 XP)</button><button id="no-btn" class="btn-danger">Fallé (-15 HP)</button></div></div>';
  }
  area.innerHTML = '<span class="note-tag">' + esc(n.sub) + "</span><h2>" + esc(n.q) + '</h2><p class="muted">Tema: ' + esc(n.title) + "</p>" + body;

  if (hasOpts) {
    area.querySelectorAll(".option-btn").forEach(btn => {
      btn.addEventListener("click", () => ansCard(n, btn.getAttribute("data-a") === n.ans, bonus));
    });
  } else {
    document.getElementById("rev-btn").addEventListener("click", ev => {
      ev.target.classList.add("hidden");
      document.getElementById("rev-box").classList.remove("hidden");
    });
    document.getElementById("ok-btn").addEventListener("click", () => ansCard(n, true, bonus));
    document.getElementById("no-btn").addEventListener("click", () => ansCard(n, false, bonus));
  }
}

function ansCard(n, ok, bonus) {
  if (ok) {
    if (!bonus) {
      n.step = Math.min(DAYS.length - 1, n.step + 1);
      n.due = Date.now() + DAYS[n.step] * 86400000;
    }
    reward(25, 10);
    toast("Correcto! +25 XP y +10 monedas.");
  } else {
    n.step = 0;
    n.due = Date.now();
    hurt(15);
    toast("Era: " + n.ans + " (-15 HP).");
  }
  saveDb();
  renderNotes();
  renderReview();
}

function stopBoss() {
  if (bossTimer) {
    clearInterval(bossTimer);
    bossTimer = null;
  }
}

document.getElementById("start-boss-btn").addEventListener("click", () => {
  const sub = document.getElementById("boss-subject").value;
  const pool = sub === "Todas" ? db.notes : db.notes.filter(n => n.sub === sub);
  if (pool.length < 2) return toast("Necesitas al menos 2 notas en esa materia.");
  stopBoss();
  boss = { sub: sub, hp: 100, t: 60, q: shuf(pool), i: 0 };
  document.getElementById("boss-arena").classList.remove("hidden");
  bossTurn();
  bossTimer = setInterval(() => {
    boss.t -= 1;
    const el = document.getElementById("boss-timer");
    if (el) el.textContent = boss.t + "s";
    if (boss.t <= 0) endBoss(false, "Tiempo agotado.");
  }, 1000);
});

function bossTurn() {
  const arena = document.getElementById("boss-arena");
  const n = boss.q[boss.i % boss.q.length];
  const dist = (n.w && n.w.length) ? n.w : db.notes.filter(x => x.id !== n.id).map(x => x.ans).slice(0, 3);
  const opts = shuf([n.ans].concat(dist));
  arena.innerHTML = '<div class="hud-top"><strong>Jefe: ' + esc(boss.sub) + '</strong><strong id="boss-timer">' + boss.t + 's</strong></div><div class="bar-group" style="margin:0.75rem 0"><div class="bar-label"><span>HP Jefe</span><span>' + boss.hp + ' / 100</span></div><div class="bar-track"><div class="bar-fill boss" style="width:' + boss.hp + '%"></div></div></div><h3>' + esc(n.q) + '</h3><div class="options-list">' + opts.map(o => '<button class="option-btn" data-a="' + esc(o) + '">' + esc(o) + "</button>").join("") + "</div>";
  arena.querySelectorAll(".option-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.getAttribute("data-a") === n.ans) {
        boss.hp = Math.max(0, boss.hp - 35);
        toast("Golpe crítico (-35 HP al jefe).");
        if (boss.hp <= 0) return endBoss(true, "Jefe derrotado!");
      } else {
        hurt(20);
        toast("Contraataque (-20 HP). Era: " + n.ans);
      }
      boss.i += 1;
      bossTurn();
    });
  });
}

function endBoss(win, msg) {
  stopBoss();
  if (win) reward(150, 50);
  document.getElementById("boss-arena").innerHTML = "<h2>" + esc(msg) + '</h2><p class="muted">' + (win ? "+150 XP y +50 monedas." : "Inténtalo de nuevo.") + "</p>";
}

document.getElementById("heal-btn").addEventListener("click", () => {
  if (db.p.hp >= db.p.maxHp) return toast("HP al máximo.");
  if (db.p.coins < 30) return toast("Necesitas 30 monedas.");
  db.p.coins -= 30;
  db.p.hp = Math.min(db.p.maxHp, db.p.hp + 30);
  saveDb();
  hud();
  toast("+30 HP.");
});

document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    stopBoss();
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("tab-" + btn.getAttribute("data-tab")).classList.add("active");
    if (btn.getAttribute("data-tab") === "review") renderReview();
  });
});

document.getElementById("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "medquest-respaldo.json";
  a.click();
});

document.getElementById("import-file").addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d.p || !Array.isArray(d.notes)) throw 0;
      db = d;
      saveDb();
      hud();
      renderNotes();
      toast("Respaldo cargado.");
    } catch (err) {
      toast("JSON inválido.");
    }
  };
  r.readAsText(f);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  if (!confirm("¿Reiniciar todo el progreso?")) return;
  db = freshState();
  saveDb();
  hud();
  renderNotes();
  toast("Reiniciado.");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

hud();
renderNotes();
