/* ==========================================================================
   Toca Foco — landing page: i18n, live 3D room demo, releases, community stats
   Copyright (c) 2026 Toca Foco / DevXande. All rights reserved. Site copy: see ASSET-LICENSE.md.
   ========================================================================== */

(function () {
  "use strict";

  const REPO_API = "https://api.github.com/repos/devxande/toca-foco/releases/latest";
  const RELEASES_LIST_URL = "https://github.com/devxande/toca-foco/releases";
  const DIRECT_INSTALLER_URL =
    "https://github.com/devxande/toca-foco/releases/latest/download/Toca-Foco-Setup.exe";
  const DIRECT_PORTABLE_URL =
    "https://github.com/devxande/toca-foco/releases/latest/download/Toca-Foco-Portable.exe";
  const COMMUNITY_STATS_API = "https://toca-foco-api.tocafoco.workers.dev/api/stats/community";
  const SITE_URL = "https://toca-foco.pages.dev";
  const DEMO_SECONDS = 25;

  const POSTERS = {
    night: "screenshots/night.png",
    rainy: "screenshots/rainy.png",
    morning: "screenshots/morning.png",
    sunset: "screenshots/sunset.png"
  };

  /* ------------------------------------------------------------------------
     1. Texts (PT-BR / EN)
     ------------------------------------------------------------------------ */
  const TRANSLATIONS = {
    pt: {
      "nav.skip": "Pular para o conteúdo",
      "nav.room": "O quarto",
      "nav.faq": "Dúvidas",
      "room.alt": "O quarto do Toca Foco à noite: cama, sofá, planta e a mesa com o notebook aceso",
      "hero.lead": "Um timer Pomodoro com um quarto inteiro dentro. Quando você começa a focar, o seu boneco senta no computador. Grátis para Windows.",
      "menu.download": "Baixar para Windows",
      "menu.downloadHint": "instalador",
      "menu.portable": "Versão portátil",
      "menu.portableHint": "sem instalar",
      "menu.remind": "Me lembre no PC",
      "menu.remindHint": "é só para Windows",
      "menu.try": "Testar o quarto aqui",
      "menu.tryHint": "25 segundos",
      "download.req": "Windows 10 ou 11, 64 bits, uns 150 MB. Não precisa de conta e funciona offline.",
      "download.notes": "Notas da versão",
      "download.ready": "Notas da {version}",
      "download.shaLabel": "SHA-256 ({file}): {hash}",
      "download.smartScreenHtml": "É um beta sem assinatura digital, então o Windows pode mostrar o aviso do SmartScreen. Clique em <strong>Mais informações</strong> e depois em <strong>Executar assim mesmo</strong>.",
      "download.mobileShared": "Pronto. Abra o link no PC quando puder.",
      "download.mobileCopied": "Link copiado. Abra no PC para baixar.",
      "download.mobileMail": "Abrindo o seu e-mail para mandar o link para você mesmo.",
      "mobileShare.title": "Toca Foco para Windows",
      "mobileShare.text": "Abrir no PC para baixar o Toca Foco:",
      "mobileShare.mailSubject": "Baixar o Toca Foco no PC",
      "mobileShare.mailBody": "Abra este link no Windows para baixar o Toca Foco: {url}",
      "pomo.idle": "Foco 1 de 4",
      "pomo.focusing": "Focando",
      "pomo.paused": "Pausado",
      "pomo.start": "Focar",
      "pomo.pause": "Pausar",
      "pomo.reset": "Zerar",
      "view.label": "Visual",
      "mood.label": "Clima",
      "audio.off": "Som",
      "audio.on": "Som ligado",
      "mood.night": "Noite",
      "mood.rain": "Chuva",
      "mood.morning": "Manhã",
      "mood.sunset": "Tarde",
      "mood.sunsetLong": "Fim de tarde",
      "dialog.tip": "Dica",
      "demo.poster": "Aperte Focar: ele levanta do sofá, vai até a mesa e liga o notebook.",
      "demo.loading": "Arrumando o quarto…",
      "demo.ready": "Esse é o quarto de verdade, rodando aqui. Aperte Focar ou arraste para girar.",
      "demo.focus": "Pronto, ele está focado. No app, cada minuto assim faz o gato e a planta crescerem.",
      "demo.pause": "Pausa. Ele volta para o sofá, e ninguém perde nada por isso.",
      "demo.reset": "Timer zerado. Aperte Focar de novo quando quiser.",
      "demo.error": "Não deu para abrir o 3D neste navegador. As imagens são do app de verdade.",
      "lock.title": "Continuar?",
      "lock.text": "O teste acabou. No app o quarto é seu: timer de verdade, bichos que crescem, notas e música. E é de graça.",
      "moods.title": "Quatro horas do dia",
      "moods.lead": "O quarto acompanha o relógio. Ou fica no clima que você escolher.",
      "room.title": "O que tem no quarto",
      "f1.title": "Você foca, ele trabalha",
      "f1.text": "O timer fica no canto da tela. Começou o foco, o boneco vai para a mesa. Deu pausa, volta para o sofá. Tem um bloco de notas preso ao quarto para anotar o que você está fazendo.",
      "f1.alt": "O app aberto: timer de foco embaixo, botões de notas e som, o quarto no meio",
      "f2.title": "Um gato, um cachorro e uma planta",
      "f2.text": "Eles crescem com os minutos que você passa focado. Faltou um dia? Nada murcha. Dá para marcar dias de descanso e até tirar férias.",
      "f2.alt": "O quarto de manhã, com a planta perto da janela",
      "f3.title": "Salas de estudo ao vivo",
      "f3.text": "Crie uma sala, mande o código e estudem no mesmo quarto. Os bonecos aparecem juntos, o chat tem moderação e quem criou a sala comanda o Pomodoro. É opcional, e é a única parte que pede conta.",
      "f3.alt": "O quarto no fim de tarde",
      "f4.title": "Música e barulho de chuva",
      "player.meta": "Uma das 10 faixas que vêm no app. Licença CC0 (open-lofi).",
      "player.play": "Ouvir a faixa",
      "player.pause": "Pausar a faixa",
      "f4.text": "Vem com 10 faixas lo-fi livres (CC0) que tocam offline. Se preferir, cole uma playlist do YouTube ou do Spotify. Chuva, lareira e cafeteria têm volume separado.",
      "f5.title": "Cabe num canto da tela",
      "f5.text": "São quatro tamanhos de janela. No Mini sobram só o gato e o relógio, numa tirinha que fica por cima das outras janelas.",
      "f5.alt": "O modo Mini: só o gato, o relógio e três botões",
      "community.title": "O beta está aberto",
      "community.loading": "Contando as horas de foco…",
      "community.live": "Horas de foco somadas por quem usa o beta, nas salas e sozinho.",
      "community.fallback": "O contador está fora do ar agora. O app funciona normalmente.",
      "community.hoursLabel": "horas de foco",
      "community.studentsLabel": "pessoas",
      "community.showBeta": "Ver os números do beta",
      "community.hideBeta": "Esconder os números",
      "faq.title": "Perguntas",
      "faq.q1": "É de graça mesmo?",
      "faq.a1": "É. O beta é gratuito, sem anúncio e sem assinatura. E ninguém vende os seus dados.",
      "faq.q2": "Preciso criar conta?",
      "faq.a2": "Não. Tudo funciona offline e o progresso fica salvo no seu PC. A conta só serve para as salas de estudo com amigos.",
      "faq.q3": "Instalador ou versão portátil?",
      "faq.a3": "O instalador cria o atalho e se atualiza quando sai versão nova. A portátil é um .exe só: roda de qualquer pasta, sem instalar, mas você baixa as atualizações na mão.",
      "faq.q4": "Por que o Windows mostra um aviso ao abrir?",
      "faq.a4Html": "O beta ainda não tem certificado de assinatura digital, e o SmartScreen avisa sobre isso. Clique em <strong>Mais informações</strong> e depois em <strong>Executar assim mesmo</strong>.",
      "faq.q5": "Tem para Mac ou Linux?",
      "faq.a5": "Ainda não. Por enquanto é só Windows 10 e 11 (64 bits). O código está no GitHub, se você quiser acompanhar.",
      "end.title": "Continuar?",
      "end.text": "Baixe, abra e aperte Focar.",
      "footer.privacy": "Privacidade (LGPD)",
      "footer.terms": "Termos de uso"
    },
    en: {
      "nav.skip": "Skip to content",
      "nav.room": "The room",
      "nav.faq": "FAQ",
      "room.alt": "The Toca Foco room at night: bed, sofa, plant and the desk with the laptop on",
      "hero.lead": "A Pomodoro timer with a whole room inside. When you start focusing, your little character sits down at the computer. Free for Windows.",
      "menu.download": "Download for Windows",
      "menu.downloadHint": "installer",
      "menu.portable": "Portable version",
      "menu.portableHint": "no install",
      "menu.remind": "Remind me on my PC",
      "menu.remindHint": "Windows only",
      "menu.try": "Try the room here",
      "menu.tryHint": "25 seconds",
      "download.req": "Windows 10 or 11, 64-bit, about 150 MB. No account needed, works offline.",
      "download.notes": "Release notes",
      "download.ready": "{version} release notes",
      "download.shaLabel": "SHA-256 ({file}): {hash}",
      "download.smartScreenHtml": "This beta isn't code-signed yet, so Windows may show a SmartScreen warning. Click <strong>More info</strong>, then <strong>Run anyway</strong>.",
      "download.mobileShared": "Done. Open the link on your PC when you can.",
      "download.mobileCopied": "Link copied. Open it on your PC to download.",
      "download.mobileMail": "Opening your email so you can send yourself the link.",
      "mobileShare.title": "Toca Foco for Windows",
      "mobileShare.text": "Open on your PC to download Toca Foco:",
      "mobileShare.mailSubject": "Download Toca Foco on my PC",
      "mobileShare.mailBody": "Open this link on Windows to download Toca Foco: {url}",
      "pomo.idle": "Focus 1 of 4",
      "pomo.focusing": "Focusing",
      "pomo.paused": "Paused",
      "pomo.start": "Focus",
      "pomo.pause": "Pause",
      "pomo.reset": "Reset",
      "view.label": "View",
      "mood.label": "Weather",
      "audio.off": "Sound",
      "audio.on": "Sound on",
      "mood.night": "Night",
      "mood.rain": "Rain",
      "mood.morning": "Morning",
      "mood.sunset": "Sunset",
      "mood.sunsetLong": "Late afternoon",
      "dialog.tip": "Tip",
      "demo.poster": "Press Focus: they get up from the sofa, walk to the desk and open the laptop.",
      "demo.loading": "Tidying up the room…",
      "demo.ready": "This is the real room, running right here. Press Focus or drag to turn it.",
      "demo.focus": "There, they're focused. In the app, every minute like this helps the cat and the plant grow.",
      "demo.pause": "Break time. Back to the sofa, and nobody loses anything for it.",
      "demo.reset": "Timer reset. Press Focus again whenever you like.",
      "demo.error": "This browser couldn't open the 3D view. The pictures are from the real app.",
      "lock.title": "Continue?",
      "lock.text": "The demo is over. In the app the room is yours: a real timer, pets that grow, notes and music. And it's free.",
      "moods.title": "Four times of day",
      "moods.lead": "The room follows the clock. Or stays in whatever weather you pick.",
      "room.title": "What's in the room",
      "f1.title": "You focus, they work",
      "f1.text": "The timer sits in a corner of your screen. Start a focus session and the character goes to the desk. Take a break and they head back to the sofa. There's a notepad docked to the room for whatever you're working on.",
      "f1.alt": "The app open: focus timer at the bottom, notes and sound buttons, the room in the middle",
      "f2.title": "A cat, a dog and a plant",
      "f2.text": "They grow with the minutes you spend focused. Missed a day? Nothing wilts. You can mark rest days and even go on vacation.",
      "f2.alt": "The room in the morning, with the plant by the window",
      "f3.title": "Live study rooms",
      "f3.text": "Create a room, share the code and study in the same room. Everyone's characters show up together, chat is moderated and the host runs the Pomodoro. It's optional, and the only part that needs an account.",
      "f3.alt": "The room at sunset",
      "f4.title": "Music and rain sounds",
      "player.meta": "One of the 10 tracks that come with the app. CC0 license (open-lofi).",
      "player.play": "Play the track",
      "player.pause": "Pause the track",
      "f4.text": "It comes with 10 free lo-fi tracks (CC0) that play offline. Or paste a YouTube or Spotify playlist. Rain, fireplace and café each get their own volume.",
      "f5.title": "Fits in a corner",
      "f5.text": "There are four window sizes. Mini keeps just the cat and the clock, in a small strip that stays on top of your other windows.",
      "f5.alt": "Mini mode: just the cat, the clock and three buttons",
      "community.title": "The beta is open",
      "community.loading": "Counting focus hours…",
      "community.live": "Focus hours added up by everyone using the beta, in study rooms and on their own.",
      "community.fallback": "The counter is offline right now. The app works as usual.",
      "community.hoursLabel": "focus hours",
      "community.studentsLabel": "people",
      "community.showBeta": "See the beta numbers",
      "community.hideBeta": "Hide the numbers",
      "faq.title": "Questions",
      "faq.q1": "Is it really free?",
      "faq.a1": "Yes. The beta is free, with no ads and no subscription. Nobody sells your data either.",
      "faq.q2": "Do I need an account?",
      "faq.a2": "No. Everything works offline and your progress is saved on your PC. You only need an account for study rooms with friends.",
      "faq.q3": "Installer or portable?",
      "faq.a3": "The installer adds a shortcut and updates itself when a new version is out. The portable one is a single .exe that runs from any folder without installing, but you download updates yourself.",
      "faq.q4": "Why does Windows show a warning when I open it?",
      "faq.a4Html": "The beta doesn't have a code-signing certificate yet, and SmartScreen warns about that. Click <strong>More info</strong>, then <strong>Run anyway</strong>.",
      "faq.q5": "Is there a Mac or Linux version?",
      "faq.a5": "Not yet. For now it's Windows 10 and 11 (64-bit) only. The code is on GitHub if you want to follow along.",
      "end.title": "Continue?",
      "end.text": "Download it, open it and press Focus.",
      "footer.privacy": "Privacy (LGPD)",
      "footer.terms": "Terms of use"
    }
  };

  let currentLang = "pt";
  let releaseState = { status: "fallback", version: "Beta", sha256: "", shaFile: "", releaseUrl: RELEASES_LIST_URL };
  let communityState = { status: "loading", hours: 0, students: 0 };
  let communityExpanded = false;

  function t(key, vars) {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.pt;
    let str = dict[key] || TRANSLATIONS.pt[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.replace(`{${k}}`, vars[k]);
      });
    }
    return str;
  }

  function applyLanguage(lang) {
    currentLang = lang === "en" ? "en" : "pt";
    document.documentElement.lang = currentLang === "en" ? "en" : "pt-BR";

    try {
      localStorage.setItem("toca-foco-lang", currentLang);
    } catch (_) {
      // Ignore storage access errors in restricted contexts
    }

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      const active = btn.dataset.lang === currentLang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (!key) return;
      if (key.endsWith("Html")) {
        el.innerHTML = t(key);
      } else {
        el.textContent = t(key);
      }
    });
    document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
      el.setAttribute("alt", t(el.getAttribute("data-i18n-alt")));
    });
    document.querySelectorAll("[data-i18n-label]").forEach((el) => {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-label")));
    });

    renderDemoText();
    renderTimer();
    renderAudio();
    renderReleaseStatus();
    renderCommunityStats();
  }

  /* ------------------------------------------------------------------------
     2. Live 3D room demo (the app's real scene, limited to DEMO_SECONDS)
     ------------------------------------------------------------------------ */
  const body = document.body;
  const stageEl = document.getElementById("stage");
  const posterEl = document.getElementById("room-poster");
  const canvasEl = document.getElementById("room-canvas");
  const demoTextEl = document.getElementById("demo-text");
  const lockEl = document.getElementById("demo-lock");
  const timeEl = document.getElementById("pomo-time");
  const phaseEl = document.getElementById("pomo-phase");
  const toggleBtn = document.getElementById("pomo-toggle");
  const resetBtn = document.getElementById("pomo-reset");
  const audioBtn = document.getElementById("audio-toggle");
  const audioLabel = document.getElementById("audio-label");
  const audioEl = document.getElementById("demo-audio");
  const tryBtn = document.getElementById("btn-try");
  const playerBtn = document.getElementById("player-toggle");
  const playerLabel = document.getElementById("player-label");

  const reducedMotion =
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const demo = {
    state: "poster", // poster | loading | running | locked | error
    scene: null,
    loading: null,
    mood: "night",
    pixel: true,
    focusing: false,
    remaining: 25 * 60,
    used: 0, // seconds of demo time spent
    raf: 0,
    last: 0,
    lastFrame: 0,
    text: "demo.poster"
  };

  function say(key) {
    demo.text = key;
    renderDemoText();
  }

  function renderDemoText() {
    if (!demoTextEl) return;
    demoTextEl.textContent = t(demo.text);
  }

  function renderTimer() {
    if (timeEl) {
      const s = Math.max(0, Math.ceil(demo.remaining));
      timeEl.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    }
    if (phaseEl) {
      const touched = demo.remaining < 25 * 60;
      phaseEl.textContent = t(demo.focusing ? "pomo.focusing" : touched ? "pomo.paused" : "pomo.idle");
    }
    if (toggleBtn) toggleBtn.textContent = t(demo.focusing ? "pomo.pause" : "pomo.start");
  }

  function renderAudio() {
    if (!audioBtn || !audioEl) return;
    const on = !audioEl.paused;
    audioBtn.setAttribute("aria-pressed", String(on));
    audioBtn.classList.toggle("is-on", on);
    if (audioLabel) audioLabel.textContent = t(on ? "audio.on" : "audio.off");
    if (playerBtn) playerBtn.setAttribute("aria-pressed", String(on));
    if (playerLabel) playerLabel.textContent = t(on ? "player.pause" : "player.play");
  }

  function applyMood(mood) {
    demo.mood = POSTERS[mood] ? mood : "night";
    body.dataset.mood = demo.mood;
    document.querySelectorAll("[data-mood].key").forEach((btn) => {
      const on = btn.dataset.mood === demo.mood;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    if (posterEl) posterEl.src = POSTERS[demo.mood];
    if (demo.scene) {
      demo.scene.setWeather(demo.mood === "rainy" ? "rain" : "clear");
      demo.scene.setMood(demo.mood);
    }
  }

  function applyView(pixel) {
    demo.pixel = pixel;
    document.querySelectorAll("[data-view]").forEach((btn) => {
      const on = (btn.dataset.view === "pixel") === pixel;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    if (stageEl) stageEl.classList.toggle("is-hd", !pixel);
    if (demo.scene) {
      sizeScene();
      demo.scene.setPixelMode(pixel);
    }
  }

  function sizeScene() {
    if (!demo.scene || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    demo.scene.setSize(Math.round(rect.width), Math.round(rect.height));
  }

  // Loads three.js + the room only when someone asks to try it (~2 MB, cached afterwards).
  function ensureDemo() {
    if (demo.state === "running" || demo.state === "locked" || demo.state === "error") {
      return Promise.resolve(demo.state === "running");
    }
    if (demo.loading) return demo.loading;
    if (!canvasEl) {
      demo.state = "error";
      say("demo.error");
      return Promise.resolve(false);
    }
    demo.state = "loading";
    say("demo.loading");
    if (stageEl && stageEl.parentElement) stageEl.parentElement.classList.add("is-live");
    demo.loading = import("./room/scene3d.js")
      .then((mod) => {
        canvasEl.hidden = false;
        const scene = new mod.RoomScene3D(canvasEl);
        demo.scene = scene;
        scene.setReducedMotion(reducedMotion);
        scene.setPixelMode(demo.pixel);
        sizeScene();
        applyMood(demo.mood);
        scene.setAudioPlaying(Boolean(audioEl && !audioEl.paused));
        if (!reducedMotion) scene.idleSwitchTimer = 3; // show a walk early in the short demo
        scene.update(0);
        scene.render();
        if (posterEl) posterEl.hidden = true;
        demo.state = "running";
        say("demo.ready");
        startLoop();
        return true;
      })
      .catch(() => {
        canvasEl.hidden = true;
        demo.state = "error";
        say("demo.error");
        return false;
      });
    return demo.loading;
  }

  function frameInterval() {
    const walking = demo.scene && demo.scene.isWalking();
    if (reducedMotion && !walking) return 1000 / 6;
    return 1000 / (walking || !demo.pixel ? 24 : 12);
  }

  function tick(now) {
    demo.raf = 0;
    if (demo.state !== "running" || document.hidden) return;
    const dt = Math.min(0.25, (now - demo.last) / 1000);
    demo.last = now;
    demo.used += dt;
    if (demo.focusing) demo.remaining = Math.max(0, demo.remaining - dt);

    if (now - demo.lastFrame >= frameInterval()) {
      demo.lastFrame = now;
      demo.scene.update(now / 1000);
      demo.scene.render();
      renderTimer();
    }

    if (demo.used >= DEMO_SECONDS) {
      lockDemo();
      return;
    }
    demo.raf = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (demo.raf || demo.state !== "running" || document.hidden) return;
    demo.last = performance.now();
    demo.raf = requestAnimationFrame(tick);
  }

  function lockDemo() {
    demo.state = "locked";
    demo.focusing = false;
    if (audioEl) audioEl.pause();
    renderAudio();
    renderTimer();
    document.querySelectorAll(".hud-timer button").forEach((btn) => {
      btn.disabled = true;
    });
    if (tryBtn) tryBtn.disabled = true;
    if (lockEl) {
      lockEl.hidden = false;
      const first = lockEl.querySelector("a");
      if (first) first.focus({ preventScroll: true });
    }
  }

  function setFocus(on) {
    demo.focusing = on;
    if (demo.scene) demo.scene.setFocusActive(on);
    say(on ? "demo.focus" : "demo.pause");
    renderTimer();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      ensureDemo().then((ok) => {
        if (ok) setFocus(!demo.focusing);
      });
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      demo.remaining = 25 * 60;
      if (demo.focusing && demo.scene) demo.scene.setFocusActive(false);
      demo.focusing = false;
      if (demo.state === "running") say("demo.reset");
      renderTimer();
    });
  }

  if (tryBtn) {
    tryBtn.addEventListener("click", () => {
      ensureDemo();
      if (stageEl && typeof stageEl.scrollIntoView === "function" && window.innerWidth <= 900) {
        stageEl.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    });
  }

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pixel = btn.dataset.view === "pixel";
      applyView(pixel);
      if (!pixel) ensureDemo(); // the smooth 3D view only exists live
    });
  });

  document.querySelectorAll("[data-mood].key").forEach((btn) => {
    btn.addEventListener("click", () => applyMood(btn.dataset.mood));
  });

  function toggleAudio() {
    if (audioEl.paused) {
      const played = audioEl.play();
      if (played && typeof played.catch === "function") played.catch(() => renderAudio());
    } else {
      audioEl.pause();
    }
  }

  if (audioEl) {
    if (audioBtn) audioBtn.addEventListener("click", toggleAudio);
    if (playerBtn) playerBtn.addEventListener("click", toggleAudio);
    audioEl.addEventListener("play", () => {
      if (demo.scene) demo.scene.setAudioPlaying(true);
      renderAudio();
    });
    audioEl.addEventListener("pause", () => {
      if (demo.scene) demo.scene.setAudioPlaying(false);
      renderAudio();
    });
  }

  if (canvasEl) {
    let drag = null;
    canvasEl.addEventListener("pointerdown", (e) => {
      if (!demo.scene) return;
      drag = { x: e.clientX, y: e.clientY };
      canvasEl.setPointerCapture(e.pointerId);
    });
    canvasEl.addEventListener("pointermove", (e) => {
      if (!drag || !demo.scene) return;
      demo.scene.addOrbit(e.clientX - drag.x, e.clientY - drag.y);
      drag = { x: e.clientX, y: e.clientY };
    });
    const endDrag = () => {
      drag = null;
    };
    canvasEl.addEventListener("pointerup", endDrag);
    canvasEl.addEventListener("pointercancel", endDrag);
    canvasEl.addEventListener("dblclick", () => demo.scene && demo.scene.resetOrbit());
  }

  if (typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) startLoop();
    });
  }
  window.addEventListener("resize", sizeScene);

  /* ------------------------------------------------------------------------
     3. Mobile "Remind me on PC"
     ------------------------------------------------------------------------ */
  const mobileRemindBtn = document.getElementById("btn-mobile-remind");
  const mobileRemindFeedback = document.getElementById("mobile-remind-feedback");

  if (mobileRemindBtn) {
    mobileRemindBtn.addEventListener("click", async () => {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: t("mobileShare.title"),
            text: t("mobileShare.text"),
            url: SITE_URL
          });
          if (mobileRemindFeedback) {
            mobileRemindFeedback.textContent = t("download.mobileShared");
          }
          return;
        } catch (err) {
          if (err && err.name === "AbortError") {
            return;
          }
        }
      }

      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        try {
          await navigator.clipboard.writeText(SITE_URL);
          copied = true;
        } catch (_) {
          copied = false;
        }
      }

      if (mobileRemindFeedback) {
        mobileRemindFeedback.textContent = copied ? t("download.mobileCopied") : t("download.mobileMail");
      }
      if (copied) return;

      const subject = encodeURIComponent(t("mobileShare.mailSubject"));
      const mailBody = encodeURIComponent(t("mobileShare.mailBody", { url: SITE_URL }));
      window.location.href = `mailto:?subject=${subject}&body=${mailBody}`;
    });
  }

  /* ------------------------------------------------------------------------
     4. Direct downloads + optional GitHub Releases metadata
     ------------------------------------------------------------------------ */
  const versionChip = document.getElementById("version-chip");
  const installerBtn = document.getElementById("btn-download-installer");
  const portableBtn = document.getElementById("btn-download-portable");
  const releaseStatusEl = document.getElementById("release-status-text");
  const releaseLinkEl = document.getElementById("release-link");
  const releaseShaEl = document.getElementById("release-sha");

  function extractSha256(asset, releaseBody) {
    if (asset && typeof asset.digest === "string" && asset.digest.trim()) {
      return asset.digest.replace(/^sha256:/i, "").trim();
    }
    if (typeof releaseBody === "string" && asset && asset.name) {
      const escaped = asset.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match =
        releaseBody.match(new RegExp(`([a-f0-9]{64})\\s+\\*?${escaped}`, "i")) ||
        releaseBody.match(new RegExp(`${escaped}[^a-f0-9]{0,24}([a-f0-9]{64})`, "i"));
      if (match && match[1]) return match[1].toLowerCase();
    }
    return "";
  }

  function renderReleaseStatus() {
    if (releaseLinkEl) {
      releaseLinkEl.href = releaseState.releaseUrl || RELEASES_LIST_URL;
    }
    if (releaseStatusEl) {
      releaseStatusEl.textContent =
        releaseState.status === "ready" ? t("download.ready", { version: releaseState.version }) : t("download.notes");
    }
    if (releaseShaEl) {
      if (releaseState.sha256) {
        releaseShaEl.hidden = false;
        releaseShaEl.textContent = t("download.shaLabel", {
          file: releaseState.shaFile || "Toca-Foco-Setup.exe",
          hash: releaseState.sha256
        });
      } else {
        releaseShaEl.hidden = true;
        releaseShaEl.textContent = "";
      }
    }
  }

  async function fetchLatestRelease() {
    // Keep direct download URLs intact regardless of GitHub API availability
    if (installerBtn) installerBtn.href = DIRECT_INSTALLER_URL;
    if (portableBtn) portableBtn.href = DIRECT_PORTABLE_URL;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    try {
      const response = await fetch(REPO_API, {
        headers: { Accept: "application/vnd.github+json" },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const tag = data && data.tag_name ? String(data.tag_name) : "";
      const assets = Array.isArray(data && data.assets) ? data.assets : [];
      const exeAssets = assets.filter(
        (asset) => asset && typeof asset.name === "string" && /\.exe$/i.test(asset.name)
      );

      const portableAsset = exeAssets.find((a) => /portable/i.test(a.name));
      const installerAsset =
        exeAssets.find((a) => /(setup|installer|nsis)/i.test(a.name)) ||
        exeAssets.find((a) => !/portable/i.test(a.name));

      if (tag && versionChip) {
        versionChip.textContent = tag;
      }

      const primaryAsset = installerAsset || portableAsset;
      const sha256 = extractSha256(primaryAsset, data && data.body);

      releaseState = {
        status: tag ? "ready" : "fallback",
        version: tag || "Beta",
        sha256,
        shaFile: primaryAsset ? primaryAsset.name : "",
        releaseUrl: (data && data.html_url) || RELEASES_LIST_URL
      };
      renderReleaseStatus();
    } catch (_) {
      clearTimeout(timeoutId);
      releaseState = {
        status: "fallback",
        version: "Beta",
        sha256: "",
        shaFile: "",
        releaseUrl: RELEASES_LIST_URL
      };
      renderReleaseStatus();
    }
  }

  /* ------------------------------------------------------------------------
     5. Community stats
     ------------------------------------------------------------------------ */
  const MIN_AUTO_MEMBERS = 100;
  const MIN_AUTO_HOURS = 500;

  function parseCommunityStatsPayload(data) {
    if (!data || typeof data !== "object") {
      return null;
    }

    const rawHours =
      data?.totalFocusHours ??
      (typeof data?.totalFocusMinutes === "number" ? Math.floor(data.totalFocusMinutes / 60) : undefined) ??
      data?.totalHours ??
      data?.total_hours ??
      data?.hours ??
      data?.focusHours ??
      (typeof data?.totalMinutes === "number" ? Math.floor(data.totalMinutes / 60) : undefined) ??
      (typeof data?.total_minutes === "number" ? Math.floor(data.total_minutes / 60) : undefined);

    const rawStudents =
      data?.members ??
      data?.totalStudents ??
      data?.total_students ??
      data?.students ??
      data?.totalUsers ??
      data?.total_users ??
      data?.users ??
      data?.accounts;

    if (rawHours === null || rawHours === undefined || rawStudents === null || rawStudents === undefined) {
      return null;
    }

    const hoursNum = Number(rawHours);
    const studentsNum = Number(rawStudents);

    if (
      !Number.isFinite(hoursNum) ||
      !Number.isFinite(studentsNum) ||
      hoursNum < 0 ||
      studentsNum < 0 ||
      (hoursNum <= 0 && studentsNum <= 0)
    ) {
      return null;
    }

    return { hours: hoursNum, students: studentsNum };
  }

  function shouldAutoShowCommunity(stats) {
    if (!stats || typeof stats !== "object") {
      return false;
    }
    return Number(stats.students) >= MIN_AUTO_MEMBERS || Number(stats.hours) >= MIN_AUTO_HOURS;
  }

  const api = {
    parseCommunityStatsPayload,
    shouldAutoShowCommunity,
    MIN_AUTO_MEMBERS,
    MIN_AUTO_HOURS
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  globalThis.__tocaSite = api;

  const communitySubEl = document.getElementById("community-sub");
  const communityToggleBtn = document.getElementById("community-toggle-btn");
  const communityMetricsEl = document.getElementById("community-metrics");
  const communityHoursEl = document.getElementById("community-hours");
  const communityStudentsEl = document.getElementById("community-students");

  function renderCommunityStats() {
    if (!communitySubEl || !communityMetricsEl) return;
    if (communityState.status === "ready") {
      const locale = currentLang === "en" ? "en-US" : "pt-BR";
      if (communityHoursEl) {
        communityHoursEl.textContent = Math.round(communityState.hours).toLocaleString(locale);
      }
      if (communityStudentsEl) {
        communityStudentsEl.textContent = Math.round(communityState.students).toLocaleString(locale);
      }

      const autoShow = shouldAutoShowCommunity(communityState);
      if (autoShow) {
        communityMetricsEl.hidden = false;
        if (communityToggleBtn) {
          communityToggleBtn.hidden = true;
          communityToggleBtn.setAttribute("aria-expanded", "true");
        }
      } else {
        communityMetricsEl.hidden = !communityExpanded;
        if (communityToggleBtn) {
          communityToggleBtn.hidden = false;
          communityToggleBtn.setAttribute("aria-expanded", String(communityExpanded));
          communityToggleBtn.textContent = t(communityExpanded ? "community.hideBeta" : "community.showBeta");
        }
      }
      communitySubEl.textContent = t("community.live");
    } else if (communityState.status === "fallback") {
      communityMetricsEl.hidden = true;
      if (communityToggleBtn) {
        communityToggleBtn.hidden = true;
        communityToggleBtn.setAttribute("aria-expanded", "false");
      }
      communitySubEl.textContent = t("community.fallback");
    } else {
      communityMetricsEl.hidden = true;
      if (communityToggleBtn) {
        communityToggleBtn.hidden = true;
        communityToggleBtn.setAttribute("aria-expanded", "false");
      }
      communitySubEl.textContent = t("community.loading");
    }
  }

  if (communityToggleBtn) {
    communityToggleBtn.addEventListener("click", () => {
      communityExpanded = !communityExpanded;
      renderCommunityStats();
    });
  }

  async function fetchCommunityStats() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    try {
      const response = await fetch(COMMUNITY_STATS_API, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      const parsed = parseCommunityStatsPayload(data);

      if (!parsed) {
        throw new Error("Unavailable community metrics");
      }

      communityState = {
        status: "ready",
        hours: parsed.hours,
        students: parsed.students
      };
      renderCommunityStats();
    } catch (_) {
      clearTimeout(timeoutId);
      communityState = { status: "fallback", hours: 0, students: 0 };
      renderCommunityStats();
    }
  }

  /* ------------------------------------------------------------------------
     6. Scroll reveals (content stays visible without JS or IntersectionObserver)
     ------------------------------------------------------------------------ */
  if (typeof IntersectionObserver === "function" && document.documentElement.classList) {
    document.documentElement.classList.add("js");
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -15% 0px" }
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------------------------------
     7. Init
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
  });

  let savedLang = "pt";
  try {
    const stored = localStorage.getItem("toca-foco-lang");
    if (stored === "en" || stored === "pt") savedLang = stored;
  } catch (_) {
    // Default to pt
  }

  applyLanguage(savedLang);
  fetchLatestRelease();
  fetchCommunityStats();
})();
