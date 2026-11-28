const STORAGE_KEY = "medquest_v1";
const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 15, 30];

function getInitialState() {
  return {
    player: {
      level: 1,
      xp: 0,
      hp: 100,
      maxHp: 100,
      coins: 20,
      streak: 1,
      lastStudyDate: new Date().toISOString().slice(0, 10)
    },
    notes: [
      {
        id: "n1",
        title: "Examen Físico General: Facies",
        subject: "Semiología",
        content: "La facies hipocrática refleja deshidratación grave o peritonitis: ojos hundidos, nariz afilada, pómulos salientes y palidez terrosa.",
        question: "¿Cuál de los siguientes hallazgos es característico de la facies hipocrática?",
        answer: "Ojos hundidos, nariz afilada y aspecto terroso",
        wrongs: [
          "Edema palpebral matutino y cara abotagada",
          "Exoftalmos bilateral y mirada brillante",
          "Cara en luna llena y giba dorsal"
        ],
        srsStep: 0,
        nextReview: Date.now()
      },
      {
        id: "n2",
        title: "Neumonía Adquirida en la Comunidad",
        subject: "Medicina Interna",
        content: "La escala CURB-65 evalúa confusión, urea > 42 mg/dL (BUN > 19), frecuencia respiratoria >= 30, TA < 90/60 y edad >= 65 años.",
        question: "En la escala CURB-65, ¿qué umbral de frecuencia respiratoria suma 1 punto?",
        answer: "Mayor o igual a 30 respiraciones por minuto",
        wrongs: [
          "Mayor o igual a 20 respiraciones por minuto",
          "Mayor o igual a 24 respiraciones por minuto",
          "Menor de 12 respiraciones por minuto"
        ],
        srsStep: 0,
        nextReview: Date.now()
      },
      {
        id: "n3",
        title: "Antihipertensivos: IECA",
        subject: "Farmacología",
        content: "Los IECA (enalapril, captopril) inhiben la enzima convertidora de angiotensina y acumulan bradicinina, causando tos seca característica.",
        question: "¿Por qué mecanismo los IECA producen tos seca persistente como efecto adverso?",
        answer: "Acumulación de bradicinina en las vías respiratorias",
        wrongs: [
          "Bloqueo directo de receptores beta-2 bronquiales",
          "Aumento de aldosterona plasmática",
          "Depleción aguda de calcio intracelular"
        ],
        srsStep: 0,
        nextReview: Date.now()
      }
    ]
  };
}

let state = loadState();
let bossTimer = null;
let bossSession = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.player || !Array.isArray(parsed.notes)) {
      return getInitialState();
    }
    return parsed;
  } catch {
    return getInitialState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[m]);
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function getRank(level) {
  if (level >= 15) return "Jefe de Servicio";
  if (level >= 10) return "Especialista";
  if (level >= 5) return "Residente";
  return "Interno";
}

function xpForNextLevel(level) {
  return level * 100;
}

function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  if (state.player.lastStudyDate === today) return;
  const prev = new Date(state.player.lastStudyDate);
  const curr = new Date(today);
  const diffDays = Math.round((curr - prev) / 86400000);
  state.player.streak = diffDays === 1 ? state.player.streak + 1 : 1;
  state.player.lastStudyDate = today;
}

function addRewards(xp, coins = 0) {
  updateStreak();
  state.player.xp += xp;
  state.player.coins += coins;
  while (state.player.xp >= xpForNextLevel(state.player.level)) {
    state.player.xp -= xpForNextLevel(state.player.level);
    state.player.level += 1;
    state.player.hp = state.player.maxHp;
    showToast(`🎉 ¡Subiste a Nivel ${state.player.level} (${getRank(state.player.level)})! HP restaurado.`);
  }
  saveState();
  renderHud();
}

function damagePlayer(amount) {
  state.player.hp = Math.max(0, state.player.hp - amount);
  if (state.player.hp === 0) {
    state.player.hp = 50;
    state.player.streak = 0;
    showToast("🩺 Caíste en guardia. Pierdes la racha, pero recuperas 50 HP para continuar.");
  }
  saveState();
  renderHud();
}

function getDueNotes() {
  const now = Date.now();
  return state.notes.filter((n) => n.nextReview <= now);
}

function renderHud() {
  const p = state.player;
  const needed = xpForNextLevel(p.level);
  document.getElementById("player-rank").innerHTML =
    `${getRank(p.level)} · Nivel <strong id="player-level">${p.level}</strong>`;
  document.getElementById("hp-text").textContent = `${p.hp} / ${p.maxHp}`;
  document.getElementById("hp-bar").style.width = `${(p.hp / p.maxHp) * 100}%`;
  document.getElementById("xp-text").textContent = `${p.xp} / ${needed}`;
  document.getElementById("xp-bar").style.width = `${Math.min(100, (p.xp / needed) * 100)}%`;
  document.getElementById("coins-text").textContent = p.coins;
  document.getElementById("streak-text").textContent = p.streak;
  document.getElementById("due-count").textContent = getDueNotes().length;
}

function renderNotes() {
  const filter = document.getElementById("filter-subject").value;
  const list = document.getElementById("notes-list");
  const filtered = filter === "Todas"
    ? state.notes
    : state.notes.filter((n) => n.subject === filter);

  if (!filtered.length) {
    list.innerHTML = `<p class="muted">No hay notas en esta materia todavía.</p>`;
    return;
  }

  list.innerHTML = filtered.map((n) => {
    const dueLabel = n.nextReview <= Date.now()
      ? "🔴 Pendiente de repaso"
      : `🟢 Dominio nivel ${n.srsStep}/5`;
    return `
      <article class="note-card">
        <span class="note-tag">${escapeHtml(n.subject)}</span>
        <strong>${escapeHtml(n.title)}</strong>
        <p class="muted">${escapeHtml(n.content)}</p>
        <small class="muted">${dueLabel}</small>
        <button class="btn-small" onclick="deleteNote('${n.id}')">Eliminar</button>
      </article>
    `;
  }).join("");
}

window.deleteNote = function(id) {
  state.notes = state.notes.filter((n) => n.id !== id);
  saveState();
  renderNotes();
  renderHud();
  showToast("Nota eliminada.");
};

document.getElementById("note-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const wrongs = [
    document.getElementById("note-wrong1").value.trim(),
    document.getElementById("note-wrong2").value.trim(),
    document.getElementById("note-wrong3").value.trim()
  ].filter(Boolean);

  const note = {
    id: "n" + Date.now(),
    title: document.getElementById("note-title").value.trim(),
    subject: document.getElementById("note-subject").value,
    content: document.getElementById("note-content").value.trim(),
    question: document.getElementById("note-question").value.trim(),
    answer: document.getElementById("note-answer").value.trim(),
    wrongs,
    srsStep: 0,
    nextReview: Date.now()
  };

  state.notes.unshift(note);
  e.target.reset();
  addRewards(10, 5);
  renderNotes();
  showToast("Nota guardada (+10 XP, +5 🪙)");
});

document.getElementById("filter-subject").addEventListener("change", renderNotes);

function renderReview() {
  const area = document.getElementById("review-area");
  const due = getDueNotes();

  if (!due.length) {
    area.innerHTML = `
      <h2>✅ Guardia despejada</h2>
      <p class="muted">No tienes misiones vencidas ahora mismo. Agrega más notas o reta al Jefe de Unidad.</p>
      <button class="btn-secondary" onclick="forcePractice()">Repasar una nota al azar igualmente</button>
    `;
    return;
  }

  renderReviewCard(due[0], false);
}

window.forcePractice = function() {
  if (!state.notes.length) return showToast("Crea al menos una nota primero.");
  const randomNote = state.notes[Math.floor(Math.random() * state.notes.length)];
  renderReviewCard(randomNote, true);
};

function renderReviewCard(note, isBonus) {
  const area = document.getElementById("review-area");
  const hasOptions = note.wrongs && note.wrongs.length > 0;

  let interactionHtml = "";
  if (hasOptions) {
    const options = shuffle([note.answer, ...note.wrongs]);
    interactionHtml = `
      <div class="options-list">
        ${options.map((opt) => `
          <button class="option-btn" data-answer="${escapeHtml(opt)}">${escapeHtml(opt)}</button>
        `).join("")}
      </div>
    `;
  } else {
    interactionHtml = `
      <button id="reveal-btn" class="btn-primary">Ver Respuesta</button>
      <div id="flashcard-answer" class="hidden">
        <div class="answer-box">
          <strong>Respuesta:</strong> ${escapeHtml(note.answer)}
          <p class="muted">${escapeHtml(note.content)}</p>
        </div>
        <div class="row-2">
          <button id="fc-ok" class="btn-success">✅ La recordé (+25 XP)</button>
          <button id="fc-fail" class="btn-danger">❌ Fallé (-15 HP)</button>
        </div>
      </div>
    `;
  }

  area.innerHTML = `
    <span class="note-tag">${escapeHtml(note.subject)}</span>
    <h2>${escapeHtml(note.question)}</h2>
    <p class="muted">Tema: ${escapeHtml(note.title)}</p>
    ${interactionHtml}
  `;

  if (hasOptions) {
    area.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const correct = btn.dataset.answer === note.answer;
        handleReviewResult(note, correct, isBonus);
      });
    });
  } else {
    document.getElementById("reveal-btn").addEventListener("click", (e) => {
      e.target.classList.add("hidden");
      document.getElementById("flashcard-answer").classList.remove("hidden");
    });
    document.getElementById("fc-ok").addEventListener("click", () => handleReviewResult(note, true, isBonus));
    document.getElementById("fc-fail").addEventListener("click", () => handleReviewResult(note, false, isBonus));
  }
}

function handleReviewResult(note, isCorrect, isBonus) {
  if (isCorrect) {
    if (!isBonus) {
      note.srsStep = Math.min(SRS_INTERVALS_DAYS.length - 1, note.srsStep + 1);
      note.nextReview = Date.now() + SRS_INTERVALS_DAYS[note.srsStep] * 86400000;
    }
    addRewards(25, 10);
    showToast("✅ ¡Correcto! +25 XP y +10 🪙");
  } else {
    note.srsStep = 0;
    note.nextReview = Date.now();
    damagePlayer(15);
    showToast(`❌ Era: ${note.answer} (-15 HP)`);
  }
  saveState();
  renderNotes();
  renderReview();
}

function stopBossTimer() {
  if (bossTimer) {
    clearInterval(bossTimer);
    bossTimer = null;
  }
}

document.getElementById("start-boss-btn").addEventListener("click", () => {
  const subject = document.getElementById("boss-subject").value;
  const pool = subject === "Todas"
    ? state.notes
    : state.notes.filter((n) => n.subject === subject);

  if (pool.length < 2) {
    return showToast("Necesitas al menos 2 notas en esa materia para enfrentar al Jefe.");
  }

  stopBossTimer();
  bossSession = {
    subject,
    bossHp: 100,
    timeLeft: 60,
    queue: shuffle(pool),
    index: 0
  };

  document.getElementById("boss-arena").classList.remove("hidden");
  renderBossTurn();

  bossTimer = setInterval(() => {
    bossSession.timeLeft -= 1;
    const tEl = document.getElementById("boss-timer");
    if (tEl) tEl.textContent = `${bossSession.timeLeft}s`;
    if (bossSession.timeLeft <= 0) {
      finishBoss(false, "⏱️ Se acabó el tiempo.");
    }
  }, 1000);
});

function renderBossTurn() {
  const arena = document.getElementById("boss-arena");
  const note = bossSession.queue[bossSession.index % bossSession.queue.length];
  const distractors = note.wrongs.length
    ? note.wrongs
    : state.notes.filter((n) => n.id !== note.id).map((n) => n.answer).slice(0, 3);
  const options = shuffle([note.answer, ...distractors]);

  arena.innerHTML = `
    <div class="hud-top">
      <strong>💀 Jefe: Maestro de ${escapeHtml(bossSession.subject)}</strong>
      <strong id="boss-timer">${bossSession.timeLeft}s</strong>
    </div>
    <div class="bar-group" style="margin: 0.75rem 0;">
      <div class="bar-label"><span>HP del Jefe</span><span>${bossSession.bossHp} / 100</span></div>
      <div class="bar-track"><div class="bar-fill boss" style="width:${bossSession.bossHp}%"></div></div>
    </div>
    <h3>${escapeHtml(note.question)}</h3>
    <div class="options-list">
      ${options.map((opt) => `
        <button class="option-btn" data-answer="${escapeHtml(opt)}">${escapeHtml(opt)}</button>
      `).join("")}
    </div>
  `;

  arena.querySelectorAll(".option-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.answer === note.answer) {
        bossSession.bossHp = Math.max(0, bossSession.bossHp - 35);
        showToast("💥 ¡Golpe crítico al Jefe! (-35 HP)");
        if (bossSession.bossHp <= 0) return finishBoss(true, "🏆 ¡Derrotaste al Jefe de Unidad!");
      } else {
        damagePlayer(20);
        showToast(`🩸 El Jefe contraataca (-20 HP). Era: ${note.answer}`);
      }
      bossSession.index += 1;
      renderBossTurn();
    });
  });
}

function finishBoss(won, message) {
  stopBossTimer();
  const arena = document.getElementById("boss-arena");
  if (won) addRewards(150, 50);
  arena.innerHTML = `
    <h2>${message}</h2>
    <p class="muted">${won ? "Ganaste +150 XP y +50 monedas." : "Repasa tus notas e inténtalo de nuevo."}</p>
  `;
}

document.getElementById("heal-btn").addEventListener("click", () => {
  if (state.player.hp >= state.player.maxHp) return showToast("Tu HP ya está al máximo.");
  if (state.player.coins < 30) return showToast("Necesitas 30 monedas para curarte.");
  state.player.coins -= 30;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 30);
  saveState();
  renderHud();
  showToast("💊 Recuperaste +30 HP.");
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    stopBossTimer();
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    if (btn.dataset.tab === "review") renderReview();
  });
});

document.getElementById("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `medquest-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

document.getElementById("import-file").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed.player || !Array.isArray(parsed.notes)) throw new Error();
      state = parsed;
      saveState();
      renderHud();
      renderNotes();
      showToast("Respaldo importado con éxito.");
    } catch {
      showToast("Archivo JSON inválido.");
    }
  };
  reader.readAsText(file);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  if (!confirm("¿Seguro que quieres borrar todas tus notas y reiniciar tu nivel?")) return;
  state = getInitialState();
  saveState();
  renderHud();
  renderNotes();
  showToast("Progreso reiniciado.");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

renderHud();
renderNotes();
