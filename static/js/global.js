window.pendingMailDeleteMode = null;
window.pendingMailDeleteId = null;

window.cleanupPageListeners = function () {
  if (window.viewOnlyKeydownHandler) {
    document.removeEventListener("keydown", window.viewOnlyKeydownHandler);
    window.viewOnlyKeydownHandler = null;
  }
  if (window.rosterKeydownHandler) {
    document.removeEventListener("keydown", window.rosterKeydownHandler);
    window.rosterKeydownHandler = null;
  }
  if (window.compareKeydownHandler) {
    document.removeEventListener("keydown", window.compareKeydownHandler);
    window.compareKeydownHandler = null;
  }
  if (window.quizKeydownHandler) {
    document.removeEventListener("keydown", window.quizKeydownHandler);
    window.quizKeydownHandler = null;
  }
  if (window.rateFriendKeydownHandler) {
    document.removeEventListener("keydown", window.rateFriendKeydownHandler);
    window.rateFriendKeydownHandler = null;
  }
  if (window.profileKeydownHandler) {
    document.removeEventListener("keydown", window.profileKeydownHandler);
    window.profileKeydownHandler = null;
  }
  if (window.homeKeydownHandler) {
    document.removeEventListener("keydown", window.homeKeydownHandler);
    window.homeKeydownHandler = null;
  }
  if (window.gatewayKeydownHandler) {
    document.removeEventListener("keydown", window.gatewayKeydownHandler);
    window.gatewayKeydownHandler = null;
  }
  if (window.dashboardKeydownHandler) {
    document.removeEventListener("keydown", window.dashboardKeydownHandler);
    window.dashboardKeydownHandler = null;
  }
};

window.isTranscendentalScore = function (score) {
  const num = parseFloat(score);
  return !isNaN(num) && num > 10.0;
};

window.openMailModal = function () {
  if (typeof playModalOpenSfx === "function") playModalOpenSfx();
  else if (typeof playNavSfx === "function") playNavSfx();

  const overlays = document.querySelectorAll("#mailOverlay");
  if (overlays.length > 1) {
    for (let i = 1; i < overlays.length; i++) {
      overlays[i].remove();
    }
  }

  let overlay = document.getElementById("mailOverlay");
  if (!overlay) return;

  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  overlay.style.zIndex = "var(--z-modal)";
  overlay.style.display = "flex";

  fetch("/api/mail")
    .then((res) => res.json())
    .then((data) => {
      if (data.status === "success") {
        renderMailModalList(data.notifications);
        updateMailDotUI(data.unread_count);
      }
    });
};

window.closeMailModal = function () {
  if (typeof playCloseSfx === "function") playCloseSfx();
  const overlays = document.querySelectorAll("#mailOverlay");
  if (!overlays.length) return;

  overlays.forEach((overlay) => {
    overlay.classList.add("modal-closing");
  });

  setTimeout(() => {
    overlays.forEach((overlay) => {
      overlay.style.display = "none";
      overlay.classList.remove("modal-closing");
    });
    document.body.style.overflow = "";
  }, 180);
};

window.markAllMailRead = function () {
  if (typeof playClickSfx === "function") playClickSfx();
  fetch("/api/mail/read_all", { method: "POST" })
    .then((res) => res.json())
    .then((data) => {
      if (data.status === "success") {
        updateMailDotUI(0);
        document.querySelectorAll(".mail-item-card.unread").forEach((el) => {
          el.classList.remove("unread");
        });
        if (typeof showToast === "function") showToast("All mail marked read.");
      }
    });
};

window.promptMailDeleteSingle = function (mailId) {
  if (typeof playTrashSfx === "function") playTrashSfx();
  window.pendingMailDeleteMode = "single";
  window.pendingMailDeleteId = mailId;
  const msgEl = document.getElementById("mail-confirm-msg");
  if (msgEl) {
    msgEl.textContent =
      "Throwing this letter in the trash? Out of sight, out of mind.";
  }
  const modal = document.getElementById("mailConfirmOverlay");
  if (modal) {
    document.body.appendChild(modal);
    modal.style.zIndex = "var(--z-confirm)";
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  }
};

window.promptMailDeleteAll = function () {
  if (typeof playTrashSfx === "function") playTrashSfx();
  window.pendingMailDeleteMode = "all";
  window.pendingMailDeleteId = null;
  const msgEl = document.getElementById("mail-confirm-msg");
  if (msgEl) {
    msgEl.textContent =
      "Wiping your entire mailbox? Erasing the evidence will not change what happened.";
  }
  const modal = document.getElementById("mailConfirmOverlay");
  if (modal) {
    document.body.appendChild(modal);
    modal.style.zIndex = "var(--z-confirm)";
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  }
};

window.closeMailConfirmModal = function () {
  if (typeof playCloseSfx === "function") playCloseSfx();
  const modal = document.getElementById("mailConfirmOverlay");
  if (!modal) return;
  modal.classList.add("modal-closing");
  setTimeout(() => {
    modal.style.display = "none";
    modal.classList.remove("modal-closing");

    const mailOverlay = document.getElementById("mailOverlay");
    const isMailOpen =
      mailOverlay && window.getComputedStyle(mailOverlay).display !== "none";
    if (!isMailOpen) {
      document.body.style.overflow = "";
    }
  }, 180);
};

window.confirmMailDeleteAction = function () {
  if (typeof playClickSfx === "function") playClickSfx();
  window.closeMailConfirmModal();

  if (window.pendingMailDeleteMode === "single" && window.pendingMailDeleteId) {
    fetch(`/api/mail/delete/${window.pendingMailDeleteId}`, { method: "POST" })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          updateMailDotUI(data.unread_count);
          fetch("/api/mail")
            .then((res) => res.json())
            .then((resData) => {
              if (resData.status === "success")
                renderMailModalList(resData.notifications);
            });
          if (typeof showToast === "function") showToast("Mail deleted.");
        }
      });
  } else if (window.pendingMailDeleteMode === "all") {
    fetch("/api/mail/delete_all", { method: "POST" })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          updateMailDotUI(0);
          renderMailModalList([]);
          if (typeof showToast === "function") showToast("Mailbox cleared.");
        }
      });
  }
};

function updateMailDotUI(unreadCount) {
  const dot = document.getElementById("home-mail-dot");
  if (dot) {
    if (unreadCount > 0) dot.classList.add("show");
    else dot.classList.remove("show");
  }
}

function renderMailModalList(notifications) {
  const listContainer = document.getElementById("mail-list-box");
  if (!listContainer) return;

  if (!notifications || notifications.length === 0) {
    listContainer.classList.add("has-empty-state");
    listContainer.innerHTML = `
      <div class="mail-empty-state">
        <div class="sleepy-pigeon-svg-wrapper">
          <svg class="sleepy-pigeon-svg" viewBox="0 0 120 100">
            <ellipse cx="60" cy="82" rx="35" ry="8" fill="var(--accent-light)" opacity="0.5"/>
            <path d="M 30 65 C 20 45 40 30 65 32 C 85 32 95 48 90 68 C 85 80 40 82 30 65 Z" fill="var(--card-bg)" stroke="var(--accent)" stroke-width="3.5" stroke-linejoin="round"/>
            <path d="M 45 52 Q 62 50 72 66 Q 52 75 40 62 Z" fill="var(--accent-light)" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>
            <path d="M 34 46 Q 39 51 44 46" fill="none" stroke="var(--text-main)" stroke-width="3.5" stroke-linecap="round"/>
            <path d="M 28 50 L 20 53 L 27 57 Z" fill="var(--accent)" stroke="var(--accent)" stroke-width="1.5" stroke-linejoin="round"/>
            <rect x="52" y="58" width="22" height="15" rx="3" fill="var(--bg-main)" stroke="var(--accent)" stroke-width="2" transform="rotate(-10 63 65)"/>
            <path d="M 52 58 L 63 66 L 74 58" fill="none" stroke="var(--accent)" stroke-width="2" transform="rotate(-10 63 65)"/>
            <text x="65" y="40" font-size="14" class="zzz z1" fill="var(--accent)">z</text>
            <text x="65" y="40" font-size="18" class="zzz z2" fill="var(--accent)">Z</text>
            <text x="65" y="40" font-size="22" class="zzz z3" fill="var(--accent)">Z</text>
          </svg>
        </div>
        <div class="sleepy-pigeon-desc">Nobody sent you anything. Go touch grass or bother a friend.</div>
      </div>
    `;
    return;
  }

  listContainer.classList.remove("has-empty-state");
  let html = "";
  notifications.forEach((item) => {
    const unreadClass = item.is_read ? "" : "unread";
    const formattedDate = item.created_at ? item.created_at.slice(0, 16) : "";
    html += `
      <div class="mail-item-card ${unreadClass}">
        <div class="mail-item-content">
          <div class="mail-item-title">${item.title}</div>
          <div class="mail-item-msg">${item.message}</div>
          <div class="mail-item-date">${formattedDate}</div>
        </div>
        <div class="mail-card-actions">
          <div class="mail-action-delete-btn" onclick="window.promptMailDeleteSingle(${item.id})">✕</div>
          <div class="mail-action-arrow-btn" onclick="window.handleMailAction('${item.link}')"><span>→</span></div>
        </div>
      </div>
    `;
  });
  listContainer.innerHTML = html;
}

window.handleMailAction = function (targetUrl) {
  if (typeof playNextSfx === "function") playNextSfx();
  sessionStorage.setItem("returnToMail", "true");
  sessionStorage.setItem("resetToAlbumOne", "true");
  window.closeMailModal();
  setTimeout(() => {
    navigateTo(targetUrl);
  }, 100);
};

const quizMatrix = [
  {
    q: "1. How Much Do You Actually Talk?",
    a: {
      0: "Once in a blue moon",
      2.5: "Only when we need a favor",
      5: "I know what they ate for lunch",
      7.5: "We take pictures of our poop and send it to each other",
      10.5: "We communicate telepathically",
    },
  },
  {
    q: "2. How Do You Handle Awkward Silences?",
    a: {
      0: "Leave the room immediately",
      2.5: "Force terrible small talk",
      5: "Sit in painful, prolonged silence",
      7.5: "Make weird noises at each other",
      10.5: "Silence with them is a luxury",
    },
  },
  {
    q: "3. Trapped In A Bunker Together?",
    a: {
      0: "We wouldn't communicate",
      2.5: "Basic hand signals only",
      5: "Stare at each other until someone snaps",
      7.5: "Pass handwritten insults back and forth",
      10.5: "We would invent a new language",
    },
  },
  {
    q: "4. How Much Do You Trust Them?",
    a: {
      0: "They'd sell me for a dollar",
      2.5: "I can barely leave my food alone around them",
      5: "I'd trust them with my bank password",
      7.5: "They know where the bodies are buried",
      10.5: "They inherit everything after I die",
    },
  },
  {
    q: "5. You Leave Your Phone Unlocked Near Them?",
    a: {
      0: "My life is officially over",
      2.5: "They will look at my search history",
      5: "They will just close it out of respect",
      7.5: "They will take fifty ugly selfies",
      10.5: "They treat my phone as their phone",
    },
  },
  {
    q: "6. They Find A Letter With Your Darkest Secret?",
    a: {
      0: "They will use it to blackmail me",
      2.5: "They will gossip about it immediately",
      5: "They will act weird around me forever",
      7.5: "They will destroy the evidence for me",
      10.5: "They were already in on the secret",
    },
  },
  {
    q: "7. You Are Hanging Off A Cliff?",
    a: {
      0: "They will call a professional for help",
      2.5: "They will lecture me on safety first",
      5: "They will try their best to pull me up",
      7.5: "They will record it to humiliate me later",
      10.5: "They will jump down with me",
    },
  },
  {
    q: "8. You Are At Your Absolute Lowest?",
    a: {
      0: "They offer incredibly shallow comfort",
      2.5: "They ignore my texts for three hours",
      5: "They send a dumb reel to distract me",
      7.5: "They will come over and rot in bed with me",
      10.5: "They are the exact reason I am not at my lowest",
    },
  },
  {
    q: "9. You Go To Jail?",
    a: {
      0: "They act like they don't know me",
      2.5: "They visit me once a year",
      5: "They empty their savings to pay my bail",
      7.5: "They immediately plan a prison breakout",
      10.5: "They are in the cell right next to mine",
    },
  },
  {
    q: "10. How Much Do You Have In Common?",
    a: {
      0: "We are legally obligated to hang out",
      2.5: "We agree on absolutely nothing",
      5: "I can talk about nerdy stuff with them",
      7.5: "We always say the exact same thing at the same time",
      10.5: "We are actually the exact same person",
    },
  },
  {
    q: "11. How Do You Handle Fighting?",
    a: {
      0: "We apologize immediately and move on",
      2.5: "It turns into a miserable, silent war",
      5: "We say incredibly hurtful things to each other",
      7.5: "We roast each other until we fall asleep exhausted",
      10.5: "We are quite literally always fighting",
    },
  },
  {
    q: "12. Describe Your Dynamic?",
    a: {
      0: "Healthy and well-adjusted",
      2.5: "Productive associates",
      5: "Aggressively competitive",
      7.5: "Severely trauma-bonded",
      10.5: "A single, completely malfunctioning unit",
    },
  },
  {
    q: "13. Do You Actually Like Them?",
    a: {
      0: "Their parents just paid me to be here",
      2.5: "An acquaintance... maybe",
      5: "I like them enough to tolerate their existence",
      7.5: "I would be completely lost without them",
      10.5: "I actually like them more than I like myself",
    },
  },
  {
    q: "14. What Happens When You Hang Out?",
    a: {
      0: "We have deep, meaningful conversations",
      2.5: "We make polite small talk",
      5: "We just sort of exist in the same room",
      7.5: "We actively enable each other's worst impulses",
      10.5: "It usually triggers a world-ending event",
    },
  },
  {
    q: "15. If They Suddenly Vanished?",
    a: {
      0: "I would continue my productive life",
      2.5: "I would replace them within a week",
      5: "It would be a mild inconvenience",
      7.5: "I would look for their face in every single crowd",
      10.5: "I would just die",
    },
  },
];

let themeCooldown = false;
function toggleTheme() {
  if (themeCooldown) return;
  themeCooldown = true;
  playToggleSfx();
  setTimeout(() => {
    themeCooldown = false;
  }, 1000);
  const currentTheme = document.documentElement.getAttribute("data-theme");
  const newTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", newTheme);
  localStorage.setItem("theme", newTheme);
  syncBgmWithTheme(newTheme);
  window.dispatchEvent(
    new CustomEvent("themeChanged", { detail: { theme: newTheme } }),
  );
}

let toastTimer = null;
function showToast(message) {
  let toast = document.getElementById("toast");
  if (!toast) return;
  playToastSfx();
  toast.textContent = message;
  toast.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
    toastTimer = null;
  }, 2500);
}

function sanitizeString(str) {
  if (!str) return "";
  const temp = document.createElement("div");
  temp.textContent = str;
  return temp.innerHTML;
}

function getCookieUserId() {
  let cookieArr = document.cookie.split(";");
  for (let i = 0; i < cookieArr.length; i++) {
    let cookiePair = cookieArr[i].split("=");
    if (cookiePair[0].trim() === "user_id") {
      return cookiePair[1].trim();
    }
  }
  return null;
}

let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

let masterVol = parseFloat(localStorage.getItem("vol_master") || "0.8");
let bgmVol = parseFloat(localStorage.getItem("vol_bgm") || "0.5");
let sfxVol = parseFloat(localStorage.getItem("vol_sfx") || "0.8");
let prevVols = { master: 0.8, bgm: 0.5, sfx: 0.8 };
const sfxCooldowns = {};

function checkSfxCooldown(key, time = 50) {
  let now = Date.now();
  if (sfxCooldowns[key] && now - sfxCooldowns[key] < time) return false;
  sfxCooldowns[key] = now;
  return true;
}

function playSquishSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("squish", 60))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(450, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.05);
  osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.09);
  gain.gain.setValueAtTime(0.18 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.09);
}

function playBurstPopSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("burstPop", 40))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(320, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.035);
  gain.gain.setValueAtTime(0.09 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.035);
}

function playPaperFlipSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("paper")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const bufferSize = ctx.sampleRate * 0.12;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 750;
  filter.Q.value = 1.2;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start();
}

function playClickSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("click")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(550, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.04);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.04);
}

function playTabSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("tab")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(280, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.07);
  gain.gain.setValueAtTime(0.1 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.07);
}

function playToggleSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("toggle")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(400, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.05);
  gain.gain.setValueAtTime(0.15 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.05);
}

function playNavSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("nav")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  osc1.type = "sine";
  osc2.type = "triangle";
  osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
  osc2.frequency.setValueAtTime(659.25, ctx.currentTime + 0.04);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);
  osc1.start(ctx.currentTime);
  osc1.stop(ctx.currentTime + 0.04);
  osc2.start(ctx.currentTime + 0.04);
  osc2.stop(ctx.currentTime + 0.12);
}

function playNextSfx() {
  playNavSfx();
}

function playPrevSfx() {
  playPaperFlipSfx();
}

function playDisabledSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("disabled")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(140, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.1 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.08);
}

function playToastSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("toast", 150))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(783.99, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.14 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.08);
}

function playCloseSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("close")) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(600, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(250, ctx.currentTime + 0.06);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.06);
}

function playSubmitSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("submit", 150))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  osc1.type = "sine";
  osc2.type = "triangle";
  osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
  osc1.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.08);
  osc2.frequency.setValueAtTime(783.99, ctx.currentTime + 0.08);
  osc2.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.2);
  gain.gain.setValueAtTime(0.15 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);
  osc1.start(ctx.currentTime);
  osc1.stop(ctx.currentTime + 0.08);
  osc2.start(ctx.currentTime + 0.08);
  osc2.stop(ctx.currentTime + 0.25);
}

function playWhooshSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("whoosh", 200))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const bufferSize = ctx.sampleRate * 0.35;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1200, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.35);
  filter.Q.value = 3.0;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.25 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start();
}

function playSliderStepSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("slider", 35))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(800, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.02);
  gain.gain.setValueAtTime(0.08 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.02);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.02);
}

function playModalOpenSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("modal", 100))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(320, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.08);
}

function playShutterSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("shutter", 100))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(1200, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.03);
  gain.gain.setValueAtTime(0.15 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.03);
  setTimeout(() => {
    if (masterVol === 0 || sfxVol === 0) return;
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(800, ctx.currentTime);
    osc2.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.04);
    gain2.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start();
    osc2.stop(ctx.currentTime + 0.04);
  }, 40);
}

function playTrashSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("trash", 200))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const bufferSize = ctx.sampleRate * 0.25;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(600, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.25);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.3 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start();
}

function playCopySfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("copy", 100)) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(987.77, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(1318.51, ctx.currentTime + 0.06);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.06);
}

function playMaxScoreSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("maxscore", 200))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    const st = ctx.currentTime + idx * 0.03;
    gain.gain.setValueAtTime(0.1 * masterVol * sfxVol, st);
    gain.gain.exponentialRampToValueAtTime(0.001, st + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(st);
    osc.stop(st + 0.12);
  });
}

function playErrorSfx() {
  if (masterVol === 0 || sfxVol === 0 || !checkSfxCooldown("error", 150))
    return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, ctx.currentTime);
  osc.frequency.setValueAtTime(140, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.12 * masterVol * sfxVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.16);
}

let humOsc1 = null;
let humOsc2 = null;
let humGain = null;

function startTranscendentalHum() {
  if (masterVol === 0 || sfxVol === 0 || humOsc1) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  humOsc1 = ctx.createOscillator();
  humOsc2 = ctx.createOscillator();
  humGain = ctx.createGain();
  humOsc1.type = "sine";
  humOsc2.type = "sine";
  humOsc1.frequency.value = 220.0;
  humOsc2.frequency.value = 222.5;
  humGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  humGain.gain.exponentialRampToValueAtTime(
    0.03 * masterVol * sfxVol,
    ctx.currentTime + 0.8,
  );
  humOsc1.connect(humGain);
  humOsc2.connect(humGain);
  humGain.connect(ctx.destination);
  humOsc1.start();
  humOsc2.start();
}

function stopTranscendentalHum() {
  if (humGain && humOsc1) {
    const ctx = getAudioCtx();
    const osc1 = humOsc1;
    const osc2 = humOsc2;
    const gain = humGain;
    humOsc1 = null;
    humOsc2 = null;
    humGain = null;
    if (ctx) {
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
      setTimeout(() => {
        try {
          osc1.stop();
          osc1.disconnect();
        } catch (e) {}
        try {
          osc2.stop();
          osc2.disconnect();
        } catch (e) {}
        try {
          gain.disconnect();
        } catch (e) {}
      }, 60);
    } else {
      try {
        osc1.disconnect();
        osc2.disconnect();
        gain.disconnect();
      } catch (e) {}
    }
  }
}

let bgmInterval = null;
const lightNotes = [
  523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 523.25, 392.0,
];
const darkNotes = [220.0, 261.63, 329.63, 440.0, 329.63, 261.63];
let bgmStep = parseInt(sessionStorage.getItem("bgmStep") || "0");
window.addEventListener("storage", (e) => {
  if (e.key === "bgmStep") bgmStep = parseInt(e.newValue || "0");
});

function startBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
  sessionStorage.setItem("bgmActive", "true");
  const theme = document.documentElement.getAttribute("data-theme") || "light";
  const speed = theme === "dark" ? 1600 : 520;
  bgmInterval = setInterval(() => {
    if (masterVol === 0 || bgmVol === 0) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const currentTheme =
      document.documentElement.getAttribute("data-theme") || "light";
    const notes = currentTheme === "dark" ? darkNotes : lightNotes;
    const freq = notes[bgmStep % notes.length];
    bgmStep++;
    sessionStorage.setItem("bgmStep", bgmStep);
    localStorage.setItem("bgmStep", bgmStep);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = currentTheme === "dark" ? "triangle" : "sine";
    osc.frequency.value = freq;
    const duration = currentTheme === "dark" ? 1.6 : 0.35;
    const targetVol =
      (currentTheme === "dark" ? 0.075 : 0.035) * masterVol * bgmVol;
    gain.gain.setValueAtTime(targetVol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    if (bgmStep % 2 === 0) spawnMusicNoteFx();
  }, speed);
  updateTurntableUI(true);
}

function stopBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
  sessionStorage.setItem("bgmActive", "false");
  updateTurntableUI(false);
}

function syncBgmWithTheme(newTheme) {
  if (sessionStorage.getItem("bgmActive") === "true") {
    stopBgm();
    startBgm();
  }
}

function updateTurntableUI(isPlaying) {
  const record = document.getElementById("turntable-record");
  const widget = document.getElementById("turntable-widget");
  if (record && widget) {
    if (isPlaying && masterVol > 0 && bgmVol > 0) {
      record.classList.add("spinning");
      widget.classList.add("playing");
    } else {
      record.classList.remove("spinning");
      widget.classList.remove("playing");
    }
  }
}

function spawnMusicNoteFx() {
  const widget = document.getElementById("turntable-widget");
  if (!widget || masterVol === 0 || bgmVol === 0) return;
  const notes = ["♪", "♫", "✦"];
  const note = document.createElement("div");
  note.className = "music-note-fx";
  note.textContent = notes[Math.floor(Math.random() * notes.length)];
  const rect = widget.getBoundingClientRect();
  note.style.left = rect.left + 15 + Math.random() * 15 + "px";
  note.style.top = rect.top - 10 + "px";
  document.body.appendChild(note);
  setTimeout(() => note.remove(), 1600);
}

function openSoundModal() {
  if (typeof playModalOpenSfx === "function") playModalOpenSfx();
  else playNavSfx();
  const overlay = document.getElementById("soundOverlay");
  if (overlay) {
    document.body.appendChild(overlay);
    overlay.style.zIndex = "var(--z-modal)";
    overlay.style.display = "flex";
    renderSoundModalUI();
  }
}

function closeSoundModal() {
  playCloseSfx();
  const overlay = document.getElementById("soundOverlay");
  if (!overlay) return;
  overlay.classList.add("modal-closing");
  setTimeout(() => {
    overlay.style.display = "none";
    overlay.classList.remove("modal-closing");
  }, 180);
}

function getSpeakerSvg(vol) {
  if (vol > 0) {
    return `<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
  } else {
    return `<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;
  }
}

function toggleMute(type) {
  let cur = type === "master" ? masterVol : type === "bgm" ? bgmVol : sfxVol;
  if (cur > 0) {
    prevVols[type] = cur;
    updateVolume(type, 0);
  } else {
    let target = prevVols[type] > 0 ? prevVols[type] : 0.8;
    updateVolume(type, target);
  }
}

function renderSoundModalUI() {
  const overlay = document.getElementById("soundOverlay");
  if (!overlay) return;
  overlay.innerHTML = `<div class="edit-modal" style="width:360px;"><div class="close-modal-btn" onclick="closeSoundModal()">✕</div><h3 style="color:var(--accent);margin-top:0;margin-bottom:20px;font-weight:900;font-size:24px;text-align:center;">AUDIO CONTROLS</h3><div class="sound-modal-row"><span class="sound-modal-label">MASTER</span><button class="vol-icon-btn" id="icon-vmaster" onclick="toggleMute('master')">${getSpeakerSvg(masterVol)}</button><div class="slider-wrapper sub-wrapper ${masterVol === 1.0 ? "glow-active" : ""}"><div id="aura-vmaster" class="horizontal-aura ${masterVol === 1.0 ? "active" : ""}"></div><input type="range" class="sub-slider" id="slider-vmaster" min="0" max="1" step="0.05" value="${masterVol}" oninput="updateVolume('master',this.value)"></div></div><div class="sound-modal-row"><span class="sound-modal-label">BGM</span><button class="vol-icon-btn" id="icon-vbgm" onclick="toggleMute('bgm')">${getSpeakerSvg(bgmVol)}</button><div class="slider-wrapper sub-wrapper ${bgmVol === 1.0 ? "glow-active" : ""}"><div id="aura-vbgm" class="horizontal-aura ${bgmVol === 1.0 ? "active" : ""}"></div><input type="range" class="sub-slider" id="slider-vbgm" min="0" max="1" step="0.05" value="${bgmVol}" oninput="updateVolume('bgm',this.value)"></div></div><div class="sound-modal-row"><span class="sound-modal-label">SFX</span><button class="vol-icon-btn" id="icon-vsfx" onclick="toggleMute('sfx')">${getSpeakerSvg(sfxVol)}</button><div class="slider-wrapper sub-wrapper ${sfxVol === 1.0 ? "glow-active" : ""}"><div id="aura-vsfx" class="horizontal-aura ${sfxVol === 1.0 ? "active" : ""}"></div><input type="range" class="sub-slider" id="slider-vsfx" min="0" max="1" step="0.05" value="${sfxVol}" oninput="updateVolume('sfx',this.value)"></div></div></div>`;
  syncSliderAura("vmaster", masterVol);
  syncSliderAura("vbgm", bgmVol);
  syncSliderAura("vsfx", sfxVol);
}

function syncSliderAura(metric, val) {
  const aura = document.getElementById(`aura-${metric}`);
  if (!aura) return;
  const percentage = (val / 1.0) * 100;
  aura.parentElement.style.setProperty("--value", percentage + "%");
  if (parseFloat(val) === 1.0) {
    aura.classList.add("active");
    aura.parentElement.classList.add("glow-active");
  } else {
    aura.classList.remove("active");
    aura.parentElement.classList.remove("glow-active");
  }
}

function updateVolume(type, val) {
  const parsedVal = parseFloat(val);
  getAudioCtx();
  if (typeof playSliderStepSfx === "function") playSliderStepSfx();
  if (type === "master") {
    masterVol = parsedVal;
    localStorage.setItem("vol_master", masterVol);
  } else if (type === "bgm") {
    bgmVol = parsedVal;
    localStorage.setItem("vol_bgm", bgmVol);
  } else if (type === "sfx") {
    sfxVol = parsedVal;
    localStorage.setItem("vol_sfx", sfxVol);
  }
  if (parsedVal > 0) prevVols[type] = parsedVal;
  syncSliderAura(`v${type}`, parsedVal);
  const iconBtn = document.getElementById(`icon-v${type}`);
  if (iconBtn) iconBtn.innerHTML = getSpeakerSvg(parsedVal);
  const sliderInput = document.getElementById(`slider-v${type}`);
  if (sliderInput) sliderInput.value = parsedVal;

  if (
    masterVol > 0 &&
    bgmVol > 0 &&
    sessionStorage.getItem("bgmActive") === "true"
  ) {
    startBgm();
  } else if (masterVol === 0 || bgmVol === 0) {
    if (bgmInterval) {
      clearInterval(bgmInterval);
      bgmInterval = null;
    }
    updateTurntableUI(false);
  }
}

function globalWakeAudio() {
  const ctx = getAudioCtx();
  if (
    masterVol > 0 &&
    bgmVol > 0 &&
    sessionStorage.getItem("bgmActive") === "true"
  ) {
    startBgm();
  }
  if (ctx && ctx.state === "running") {
    ["pointerdown", "keydown", "click", "touchstart"].forEach((e) =>
      window.removeEventListener(e, globalWakeAudio),
    );
  }
}
["pointerdown", "keydown", "click", "touchstart"].forEach((e) =>
  window.addEventListener(e, globalWakeAudio, { passive: true }),
);

if (window.globalEscapeHandler) {
  document.removeEventListener("keydown", window.globalEscapeHandler);
}

window.globalEscapeHandler = function (e) {
  if (e.key === "Escape") {
    const overlays = document.querySelectorAll(
      ".modal-overlay, .zoom-overlay, .full-screen-quiz-modal",
    );
    overlays.forEach((overlay) => {
      const style = window.getComputedStyle(overlay);
      if (
        style.display !== "none" &&
        style.opacity !== "0" &&
        style.pointerEvents !== "none"
      ) {
        const closeBtn = overlay.querySelector(
          ".close-modal-btn, .modal-close, .close-btn",
        );
        if (closeBtn) closeBtn.click();
      }
    });
  }
};
document.addEventListener("keydown", window.globalEscapeHandler);

if (window.globalClickHandler) {
  document.removeEventListener("click", window.globalClickHandler);
}

window.globalClickHandler = function (e) {
  const exitBtn = e.target.closest(".main-exit-btn");
  if (exitBtn) {
    if (sessionStorage.getItem("returnToMail") === "true") {
      sessionStorage.removeItem("returnToMail");
      sessionStorage.setItem("openMailOnLoad", "true");
    }
  }

  const link = e.target.closest("a");
  if (
    link &&
    link.origin === window.location.origin &&
    !link.hasAttribute("download") &&
    link.getAttribute("target") !== "_blank"
  ) {
    e.preventDefault();
    playNavSfx();
    navigateTo(link.href);
  }
};
document.addEventListener("click", window.globalClickHandler);

if (window.globalPopstateHandler) {
  window.removeEventListener("popstate", window.globalPopstateHandler);
}

window.globalPopstateHandler = function (e) {
  navigateTo(window.location.href, false);
};
window.addEventListener("popstate", window.globalPopstateHandler);

function syncTitleAnimations() {
  const stickers = document.querySelectorAll(".title-sticker");
  if (stickers.length === 0) return;
  const loopDuration = 3.0;
  const currentPhase = (Date.now() / 1000) % loopDuration;
  stickers.forEach((sticker) => {
    sticker.style.animationDelay = `-${currentPhase}s`;
  });
}

function createPreloaderOverlay() {
  let preloader = document.getElementById("app-preloader");
  if (preloader) return preloader;
  preloader = document.createElement("div");
  preloader.id = "app-preloader";
  preloader.className = "app-preloader-overlay";
  preloader.innerHTML = `<svg style="width:0;height:0;position:absolute;" aria-hidden="true"><defs><linearGradient id="stamp-grad-1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff6b8b" /><stop offset="100%" stop-color="#ff9ebd" /></linearGradient><linearGradient id="stamp-grad-2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff85a2" /><stop offset="100%" stop-color="#ffd6e7" /></linearGradient><linearGradient id="stamp-grad-3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#a1c4fd" /><stop offset="100%" stop-color="#c2e9fb" /></linearGradient><linearGradient id="stamp-grad-4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff758c" /><stop offset="100%" stop-color="#ff7eb3" /></linearGradient><linearGradient id="stamp-grad-5" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#c266ff" /><stop offset="100%" stop-color="#ff9ebd" /></linearGradient></defs></svg><div class="preloader-card"><div class="preloader-stamps-row"><div class="stamp-slot" id="stamp-1"><svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 13H5V5h14v11zM7 7h10v7H7z"/><circle cx="12" cy="18.25" r="1"/></svg></div><div class="stamp-slot" id="stamp-2"><svg viewBox="0 0 24 24"><path d="M19 3l-6 6 1.41 1.41L21 3.41V3h-2zM6 3.5C4.07 3.5 2.5 5.07 2.5 7s1.57 3.5 3.5 3.5c.85 0 1.63-.31 2.24-.82l3.17 3.17-3.17 3.17C7.63 15.51 6.85 15.2 6 15.2 4.07 15.2 2.5 16.77 2.5 18.7s1.57 3.5 3.5 3.5 3.5-1.57 3.5-3.5c0-.85-.31-1.63-.82-2.24l3.57-3.57 3.57 3.57c-.51.61-.82 1.39-.82 2.24 0 1.93 1.57 3.5 3.5 3.5s3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5c-.85 0-1.63.31-2.24.82l-3.17-3.17 9.42-9.42V3h-2.59L9.74 12.26 7.74 10.26c.51-.61.82-1.39.82-2.26C8.5 5.07 6.93 3.5 6 3.5zm0 2c.83 0 1.5.67 1.5 1.5S6.83 8.5 6 8.5 4.5 7.83 4.5 7 5.17 5.5 6 5.5zm0 11.7c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5.67-1.5 1.5-1.5z"/></svg></div><div class="stamp-slot" id="stamp-3"><svg viewBox="0 0 24 24"><path d="M3 8.5l1.5-1 1.5 1 1.5-1 1.5 1 1.5-1 1.5 1 1.5-1 1.5 1 1.5-1 1.5 1 1.5-1 1.5 1V15.5l-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1V8.5z"/></svg></div><div class="stamp-slot" id="stamp-4"><svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></div><div class="stamp-slot" id="stamp-5"><svg viewBox="0 0 24 24"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm6 11l.9 2.6L21.5 16.5 18.9 17.4 18 20l-.9-2.6-2.6-.9 2.6-.9.9-2.6zm-12-1l.9 2.6L8.5 13.5 5.9 14.4 5 17l-.9-2.6-2.6-.9 2.6-.9.9-2.6z"/></svg></div></div><div class="preloader-percent" id="preloader-percent">0%</div><div class="preloader-subtitle" id="preloader-subtitle">Checking if you actually have friends...</div></div>`;
  document.body.appendChild(preloader);
  return preloader;
}

let activePreloaderAnim = null;
function updatePreloaderProgress(percent) {
  const rounded = Math.min(100, Math.max(0, Math.round(percent)));
  const percentEl = document.getElementById("preloader-percent");
  const subEl = document.getElementById("preloader-subtitle");
  if (percentEl) percentEl.textContent = `${rounded}%`;
  const subtitles = [
    { max: 20, text: "Checking if you actually have friends...", stamp: 1 },
    { max: 40, text: "Developing questionable polaroids...", stamp: 2 },
    { max: 60, text: "Applying unnecessary washi tape...", stamp: 3 },
    { max: 80, text: "Calculating emotional damage...", stamp: 4 },
    { max: 100, text: "Opening scrapbook. Prepare yourself.", stamp: 5 },
  ];
  let currentSub = subtitles[subtitles.length - 1];
  for (let i = 0; i < subtitles.length; i++) {
    if (rounded <= subtitles[i].max) {
      currentSub = subtitles[i];
      break;
    }
  }
  if (subEl) subEl.textContent = currentSub.text;
  subtitles.forEach((item) => {
    const slot = document.getElementById(`stamp-${item.stamp}`);
    if (slot) {
      if (rounded >= item.max - 19) {
        if (!slot.classList.contains("stamped")) {
          slot.classList.add("stamped");
          if (typeof playClickSfx === "function") playClickSfx();
        }
      } else {
        slot.classList.remove("stamped");
      }
    }
  });
}

function runProgressSimulation(container, callback) {
  const images = Array.from(container.querySelectorAll("img"));
  const pendingImages = images.filter((img) => !img.complete);
  if (pendingImages.length === 0) {
    if (callback) callback();
    return;
  }
  const preloader = createPreloaderOverlay();
  preloader.classList.remove("fade-out");
  preloader.style.display = "flex";
  let loadedCount = images.length - pendingImages.length;
  let currentDisplayPercent = 0;
  if (activePreloaderAnim) cancelAnimationFrame(activePreloaderAnim);
  let startTime = null;
  const duration = 450;
  let hasFinished = false;

  function finish() {
    if (hasFinished) return;
    hasFinished = true;
    updatePreloaderProgress(100);
    preloader.classList.add("fade-out");
    setTimeout(() => {
      preloader.style.display = "none";
      if (callback) callback();
    }, 200);
  }

  function step(timestamp) {
    if (!startTime) startTime = timestamp;
    const elapsed = timestamp - startTime;
    const targetPercent = Math.round((loadedCount / images.length) * 100);
    const progress = Math.min(elapsed / duration, 1);
    currentDisplayPercent = Math.min(targetPercent, Math.round(progress * 100));
    updatePreloaderProgress(currentDisplayPercent);
    if (progress < 1 && currentDisplayPercent < 100) {
      activePreloaderAnim = requestAnimationFrame(step);
    } else {
      finish();
    }
  }

  pendingImages.forEach((img) => {
    img.onload = img.onerror = () => {
      loadedCount++;
    };
  });
  activePreloaderAnim = requestAnimationFrame(step);
  setTimeout(finish, 600);
}

async function navigateTo(url, push = true) {
  if (typeof stopTranscendentalHum === "function") {
    stopTranscendentalHum();
  }

  if (typeof window.cleanupPageListeners === "function") {
    window.cleanupPageListeners();
  }

  document
    .querySelectorAll("body > .modal-overlay, body > .full-screen-quiz-modal")
    .forEach((el) => {
      if (el.id !== "soundOverlay" && el.id !== "app-preloader") {
        el.remove();
      }
    });

  document.body.style.overflow = "";

  const container = document.querySelector("#app-content") || document.body;
  container.classList.add("page-blur-out");
  await new Promise((res) => setTimeout(res, 200));
  try {
    const response = await fetch(url);
    const html = await response.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const finalUrl = response.redirected ? response.url : url;
    if (push) window.history.pushState({}, "", finalUrl);
    document.title = doc.title;
    const currentCenter = document.querySelector("#topbar-center");
    const newCenter = doc.querySelector("#topbar-center");
    if (currentCenter) {
      currentCenter.innerHTML = newCenter ? newCenter.innerHTML : "";
    }
    const currentRight = document.querySelector("#topbar-right");
    const newRight = doc.querySelector("#topbar-right");
    if (currentRight) {
      currentRight.innerHTML = newRight ? newRight.innerHTML : "";
    }
    const currentExtra = document.querySelector("#topbar-extra");
    const newExtra = doc.querySelector("#topbar-extra");
    if (currentExtra) {
      currentExtra.innerHTML = newExtra ? newExtra.innerHTML : "";
    }
    const newContent = doc.querySelector("#app-content");
    const currentContainer = document.querySelector("#app-content");
    if (newContent && currentContainer) {
      const existingTitle = currentContainer.querySelector("#title-wrapper");
      const newTitle = newContent.querySelector("#title-wrapper");
      if (existingTitle && newTitle) {
        let nextSibling = existingTitle.nextElementSibling;
        while (nextSibling) {
          const toRemove = nextSibling;
          nextSibling = nextSibling.nextElementSibling;
          toRemove.remove();
        }
        let newNextSibling = newTitle.nextElementSibling;
        while (newNextSibling) {
          currentContainer.appendChild(newNextSibling.cloneNode(true));
          newNextSibling = newNextSibling.nextElementSibling;
        }
      } else {
        currentContainer.replaceChildren(...newContent.childNodes);
      }
    } else {
      document.body.innerHTML = doc.body.innerHTML;
    }
    const existingPageStyle = document.head.querySelector(
      "style[data-page-style]",
    );
    let newPageStyle =
      doc.head.querySelector("style[data-page-style]") ||
      doc.head.querySelector("style");
    if (newPageStyle) {
      if (!newPageStyle.hasAttribute("data-page-style")) {
        newPageStyle.setAttribute("data-page-style", "true");
      }
      if (existingPageStyle) {
        if (existingPageStyle.textContent !== newPageStyle.textContent) {
          existingPageStyle.textContent = newPageStyle.textContent;
        }
      } else {
        const clone = newPageStyle.cloneNode(true);
        document.head.appendChild(clone);
      }
    } else if (existingPageStyle) {
      existingPageStyle.remove();
    }
    if (!newContent || !currentContainer) {
      updateTurntableUI(!!bgmInterval);
    }
    syncTitleAnimations();
    initPageEffects();
    const fetchedScripts = doc.querySelectorAll("script");
    fetchedScripts.forEach((oldScript) => {
      if (oldScript.src && oldScript.src.includes("global.js")) return;
      if (oldScript.textContent.includes("savedTheme")) return;
      if (
        oldScript.type &&
        oldScript.type !== "text/javascript" &&
        oldScript.type !== "module"
      ) {
        if (oldScript.id) {
          let existingDataElem = document.getElementById(oldScript.id);
          if (existingDataElem) {
            existingDataElem.textContent = oldScript.textContent;
          } else {
            const newDataScript = document.createElement("script");
            newDataScript.id = oldScript.id;
            newDataScript.type = oldScript.type;
            newDataScript.textContent = oldScript.textContent;
            document.body.appendChild(newDataScript);
          }
        }
        return;
      }
      const newScript = document.createElement("script");
      if (oldScript.type) newScript.type = oldScript.type;
      newScript.textContent = oldScript.textContent;
      document.body.appendChild(newScript);
      newScript.remove();
    });
    const targetElem = currentContainer || document.body;
    const pendingImages = Array.from(targetElem.querySelectorAll("img")).filter(
      (img) => !img.complete,
    );
    const finishNavigation = () => {
      if (sessionStorage.getItem("resetToAlbumOne") === "true") {
        sessionStorage.removeItem("resetToAlbumOne");
        sessionStorage.setItem("activeAlbumIndex", "1");
      }

      if (
        document.getElementById("quiz-step-container") &&
        typeof window.initQuizPage === "function"
      ) {
        window.initQuizPage();
      }
      if (
        document.getElementById("roster-search-input") &&
        typeof window.initRosterPage === "function"
      ) {
        window.initRosterPage();
      }
      if (
        document.getElementById("scrapbook-container") &&
        typeof window.initViewOnlyPage === "function"
      ) {
        window.initViewOnlyPage();
      }
      if (
        document.getElementById("bars-container") &&
        typeof window.initComparePage === "function"
      ) {
        window.initComparePage();
      }

      if (
        window.location.pathname === "/" &&
        sessionStorage.getItem("openMailOnLoad") === "true"
      ) {
        sessionStorage.removeItem("openMailOnLoad");
        setTimeout(() => window.openMailModal(), 150);
      }

      setTimeout(() => {
        if (typeof window.onload === "function")
          window.onload(new Event("load"));
        window.dispatchEvent(new Event("DOMContentLoaded"));
        window.dispatchEvent(new Event("load"));
      }, 50);
      window.scrollTo(0, 0);
      setTimeout(() => {
        container.classList.remove("page-blur-out");
      }, 50);
    };
    if (pendingImages.length > 0) {
      container.classList.remove("page-blur-out");
      runProgressSimulation(targetElem, finishNavigation);
    } else {
      finishNavigation();
    }
  } catch (err) {
    window.location.href = url;
  }
}

let lastFxX = 0;
let lastFxY = 0;
let rafPending = false;
let effectsInitialized = false;

function spawnTrailParticle(x, y) {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const lightSymbols = ["🌸", "💖", "✨"];
  const darkSymbols = ["💜", "✦", "✨"];
  const pool = isDark ? darkSymbols : lightSymbols;

  const p = document.createElement("div");
  p.className = "cursor-fx-particle trail-fx";
  p.textContent = pool[Math.floor(Math.random() * pool.length)];
  p.style.left = `${x}px`;
  p.style.top = `${y}px`;

  document.body.appendChild(p);
  setTimeout(() => p.remove(), 400);
}

function spawnCustomClickBurst(x, y, symbolPool) {
  const pool =
    symbolPool && symbolPool.length > 0 ? symbolPool : ["✨", "✦", "🌸"];
  const count = 6;

  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    p.className = "cursor-fx-particle burst-fx";
    p.textContent = pool[Math.floor(Math.random() * pool.length)];
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;

    const angle = (i / count) * Math.PI * 2 + (Math.random() * 0.4 - 0.2);
    const dist = 36 + Math.random() * 28;
    const vx = `${Math.cos(angle) * dist}px`;
    const vy = `${Math.sin(angle) * dist}px`;

    p.style.setProperty("--vx", vx);
    p.style.setProperty("--vy", vy);

    document.body.appendChild(p);
    setTimeout(() => p.remove(), 550);
  }
}

function spawnClickBurst(x, y) {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const lightSymbols = ["♥", "🌸", "✦", "✨"];
  const darkSymbols = ["♥", "🌸", "✦", "✨"];
  const pool = isDark ? darkSymbols : lightSymbols;
  spawnCustomClickBurst(x, y, pool);
}

function handlePointerMove(x, y) {
  if (lastFxX === 0 && lastFxY === 0) {
    lastFxX = x;
    lastFxY = y;
    return;
  }

  const dist = Math.hypot(x - lastFxX, y - lastFxY);
  const spacing = 34;

  if (dist >= spacing) {
    const steps = Math.min(Math.floor(dist / spacing), 3);
    const dx = (x - lastFxX) / dist;
    const dy = (y - lastFxY) / dist;

    for (let i = 1; i <= steps; i++) {
      const interpX = lastFxX + dx * (spacing * i);
      const interpY = lastFxY + dy * (spacing * i);
      spawnTrailParticle(interpX, interpY);
    }

    lastFxX = lastFxX + dx * (spacing * steps);
    lastFxY = lastFxY + dy * (spacing * steps);
  }
}

if (window.boundPointerMoveHandler) {
  window.removeEventListener("mousemove", window.boundPointerMoveHandler);
}
if (window.boundTouchMoveHandler) {
  window.removeEventListener("touchmove", window.boundTouchMoveHandler);
}
if (window.boundClickHandler) {
  window.removeEventListener("click", window.boundClickHandler);
}
if (window.boundTouchStartHandler) {
  window.removeEventListener("touchstart", window.boundTouchStartHandler);
}

window.boundPointerMoveHandler = function (e) {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    handlePointerMove(e.clientX, e.clientY);
    rafPending = false;
  });
};

window.boundTouchMoveHandler = function (e) {
  if (e.touches.length > 0) {
    const t = e.touches[0];
    handlePointerMove(t.clientX, t.clientY);
  }
};

window.boundClickHandler = function (e) {
  const decoEl = e.target.closest("[data-deco]");
  if (!decoEl) {
    spawnClickBurst(e.clientX, e.clientY);
  }
  const isInteractive = e.target.closest(
    'button, a, input, textarea, select, .primary-btn, .secondary-btn, .turntable-widget, [role="button"], .topbar-nav-pill, .collection-picker-btn, .theme-switch-wrapper, .slider-wrapper, .close-modal-btn, .adjust-btn, .vol-icon-btn, .theme-switch, .switch-thumb, [data-deco]',
  );
  if (!isInteractive) {
    playBurstPopSfx();
  }
};

window.boundTouchStartHandler = function (e) {
  if (e.touches.length > 0) {
    const t = e.touches[0];
    const decoEl = e.target.closest("[data-deco]");
    if (!decoEl) {
      spawnClickBurst(t.clientX, t.clientY);
    }
    const isInteractive = e.target.closest(
      'button, a, input, textarea, select, .primary-btn, .secondary-btn, .turntable-widget, [role="button"], .topbar-nav-pill, .collection-picker-btn, .theme-switch-wrapper, .slider-wrapper, .close-modal-btn, .adjust-btn, .vol-icon-btn, .theme-switch, .switch-thumb, [data-deco]',
    );
    if (!isInteractive) {
      playBurstPopSfx();
    }
  }
};

function initPageEffects() {
  if (effectsInitialized) return;
  effectsInitialized = true;

  window.addEventListener("mousemove", window.boundPointerMoveHandler, {
    passive: true,
  });
  window.addEventListener("touchmove", window.boundTouchMoveHandler, {
    passive: true,
  });
  window.addEventListener("click", window.boundClickHandler, {
    passive: true,
  });
  window.addEventListener("touchstart", window.boundTouchStartHandler, {
    passive: true,
  });
}

document.addEventListener("DOMContentLoaded", () => {
  syncTitleAnimations();
  initPageEffects();
  runProgressSimulation(document.body);
});
