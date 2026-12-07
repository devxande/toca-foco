/* ==========================================================================
   Toca Foco — Screenshots, Interactive Diorama, Web Audio Synth, Releases & Stats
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

  const SCREENSHOT_MAP = {
    night: "screenshots/night.png",
    rain: "screenshots/rainy.png",
    morning: "screenshots/morning.png",
    sunset: "screenshots/sunset.png"
  };

  /* ------------------------------------------------------------------------
     1. Internationalization (PT-BR / EN)
     ------------------------------------------------------------------------ */
  const TRANSLATIONS = {
    pt: {
      "brand.sub": "Estudo Lo-Fi 3D",
      "nav.features": "Recursos",
      "nav.faq": "FAQ",
      "nav.download": "Download",
      "nav.privacy": "Privacidade",
      "nav.terms": "Termos",
      "hero.badge": "Beta gratuito para Windows • Cozy Pomodoro 3D",
      "hero.titleHtml": 'Transforme cada sessão de foco em um <span class="accent">cantinho vivo</span>.',
      "hero.lead":
        "Um quarto 3D isométrico na sua área de trabalho. Estude ao vivo com amigos, evolua pets e planta sem punições, anote no bloco acoplável e misture chuva com lo-fi — 100% funcional offline.",
      "download.installerFallback": "Baixar Instalador (.exe)",
      "download.portableFallback": "Versão Portátil (.exe)",
      "download.mobileRemind": "Me lembre no PC",
      "download.mobileShared": "Link enviado! Abra no seu PC quando estiver pronto.",
      "download.mobileCopied": "Link copiado (toca-foco.pages.dev) — abra no seu PC!",
      "download.mobileMail": "Abrindo seu app de e-mail para lembrar no PC...",
      "mobileShare.title": "Toca Foco — Baixar no PC",
      "mobileShare.text": "Meu cantinho lo-fi 3D de estudos para Windows. Baixar no PC:",
      "mobileShare.mailSubject": "Toca Foco — Baixar no PC",
      "mobileShare.mailBody": "Abrir no Windows para baixar o Toca Foco: {url}",
      "download.betaNote": "Download direto do beta para Windows • Veja histórico e notas de atualização:",
      "download.allReleases": "Releases e atualizações →",
      "download.ready": "Versão {version} pronta para download direto (Windows 10/11).",
      "download.shaLabel": "SHA-256 ({file}): {hash}",
      "download.reqOs": "Windows 10/11 (64-bit)",
      "download.reqSize": "~150 MB",
      "download.reqType": "Beta gratuito para Windows",
      "download.smartScreenHtml":
        "O Windows pode mostrar SmartScreen no beta sem assinatura: clique em <strong>Mais informações → Executar assim mesmo</strong>.",
      "diorama.title": "TOCA FOCO • QUARTO 3D",
      "diorama.audioOff": "Lo-Fi Preview: Off",
      "diorama.audioOn": "Lo-Fi Preview: On",
      "preview.realTab": "Quarto 3D Real",
      "preview.interactiveTab": "Prévia Interativa (Lo-Fi)",
      "preview.realCaption":
        "Capturas reais do app desktop • Alterne para Prévia Interativa para testar o timer e o synth lo-fi.",
      "preview.screenshotAlt": "Captura real do quarto 3D no Toca Foco no clima {mood}",
      "mood.night": "Noite",
      "mood.rain": "Chuva",
      "mood.morning": "Manhã",
      "mood.sunset": "Tarde",
      "pomo.focusLabel": "Modo Foco",
      "pomo.breakLabel": "Modo Pausa",
      "pomo.focusBtn": "Foco 25m",
      "pomo.breakBtn": "Pausa 5m",
      "pomo.start": "Iniciar",
      "pomo.pause": "Pausar",
      "pomo.resume": "Continuar",
      "pomo.reset": "Resetar",
      "community.eyebrow": "COMUNIDADE EM FOCO",
      "community.title": "Estudantes focando juntos pelo mundo",
      "community.loading": "Conectando ao cantinho coletivo para buscar horas e estudantes acumulados...",
      "community.live": "Sessões coletivas registradas em salas 3D e cantinhos conectados.",
      "community.fallback": "Cantinho em beta aberto para Windows — acenda a luminária e comece sua sessão hoje.",
      "community.hoursLabel": "horas em foco",
      "community.studentsLabel": "estudantes",
      "community.showBeta": "Ver números atuais do beta",
      "community.hideBeta": "Ocultar números do beta",
      "features.eyebrow": "FEITO PARA ROTINAS CALMAS",
      "features.heading": "Tudo o que você precisa para entrar em fluxo sem distrações",
      "features.subheading":
        "Projetado para ficar discreto no canto da tela enquanto transforma suas horas de estudo em progresso visual real.",
      "bento.f1.tag": "Social ao Vivo",
      "bento.f1.title": "Estude junto ao vivo em salas 3D",
      "bento.f1.desc":
        "Entre em salas compartilhadas com avatares sincronizados, chat moderado em tempo real e Pomodoro guiado pelo host — ideal para sessões em grupo ou visitas ao quarto 3D de amigos.",
      "bento.f1.live": "Avatares + chat + Pomodoro do host",
      "bento.f2.tag": "Zero Punição",
      "bento.f2.title": "Pets & planta que evoluem com seu foco",
      "bento.f2.desc":
        "Seu gato, planta e cachorro evoluem com cada minuto focado — sem punição por pausas, com dias de descanso e modo férias para respeitar seu ritmo.",
      "bento.f2.cat": "Gato",
      "bento.f2.catSub": "Evolui com seu foco",
      "bento.f2.plant": "Planta",
      "bento.f2.plantSub": "Não murcha nas pausas",
      "bento.f2.dog": "Modo Férias",
      "bento.f2.dogSub": "Dias de descanso livres",
      "bento.f3.tag": "Save Local",
      "bento.f3.title": "100% funcional offline sem conta + Bloco de Notas acoplável",
      "bento.f3.desc":
        "Use todo o Pomodoro, progressão de pets e decorações localmente sem criar conta. Anote tarefas e ideias rápidas direto no bloco de notas acoplável ao cantinho.",
      "bento.f3.noteTitle": "Notas da Sessão",
      "bento.f3.noteBadge": "Offline",
      "bento.f3.note1": "Revisar resumo sem distrações",
      "bento.f3.note2": "2 ciclos Pomodoro antes da pausa",
      "bento.f4.tag": "Áudio Integrado",
      "bento.f4.title": "10 Faixas Lo-Fi CC0 + YouTube/Spotify + Mixer Ambiente",
      "bento.f4.desc":
        "Ouça 10 músicas lo-fi livres (CC0) offline ou conecte suas playlists do YouTube e Spotify, combinando camadas independentes de chuva, lareira e cafeteria.",
      "bento.f4.rain": "Chuva",
      "bento.f4.fire": "Lareira",
      "faq.eyebrow": "PERGUNTAS FREQUENTES",
      "faq.heading": "Dúvidas rápidas antes de baixar",
      "faq.q1": "O Toca Foco é gratuito?",
      "faq.a1": "Sim! É um beta gratuito para Windows, sem anúncios, sem assinaturas e sem venda de dados.",
      "faq.q2": "Precisa criar conta para usar?",
      "faq.a2":
        "Não. O app é 100% funcional offline sem conta — seu progresso fica salvo no seu PC. A conta Social é opcional apenas para salas 3D ao vivo e visitas de amigos.",
      "faq.q3": "Funciona no Mac ou Linux?",
      "faq.a3":
        "No momento, os builds oficiais do beta são apenas para Windows 10/11 (64-bit). Você pode acompanhar o código aberto e novidades no GitHub.",
      "faq.q4": "Por que aparece aviso do Windows SmartScreen?",
      "faq.a4Html":
        "Como o beta ainda não possui certificado comercial de assinatura digital, o Windows pode exibir o SmartScreen. Clique em <strong>Mais informações → Executar assim mesmo</strong>.",
      "cta.title": "Pronto para acender a luminária?",
      "cta.desc":
        "Beta gratuito para Windows, leve e feito com carinho para quem estuda, programa ou lê até tarde. Baixe o instalador direto ou a versão portátil.",
      "cta.button": "Baixar Beta para Windows →",
      "footer.copy": "Toca Foco • Beta gratuito para Windows para noites tranquilas de foco.",
      "footer.privacy": "Política de Privacidade (LGPD)",
      "footer.terms": "Termos de Uso"
    },
    en: {
      "brand.sub": "3D Lo-Fi Study",
      "nav.features": "Features",
      "nav.faq": "FAQ",
      "nav.download": "Download",
      "nav.privacy": "Privacy",
      "nav.terms": "Terms",
      "hero.badge": "Free Windows Beta • Cozy 3D Pomodoro",
      "hero.titleHtml": 'Turn every focus session into a <span class="accent">living cozy corner</span>.',
      "hero.lead":
        "An isometric 3D room right on your desktop. Study live with friends, evolve pets and plants with zero punishment, jot notes in the dockable pad, and blend rain with lo-fi — 100% functional offline.",
      "download.installerFallback": "Download Installer (.exe)",
      "download.portableFallback": "Portable Build (.exe)",
      "download.mobileRemind": "Remind me on PC",
      "download.mobileShared": "Link shared! Open it on your PC when you're ready.",
      "download.mobileCopied": "Link copied (toca-foco.pages.dev) — open it on your PC!",
      "download.mobileMail": "Opening your email app as a PC reminder...",
      "mobileShare.title": "Toca Foco — Download on PC",
      "mobileShare.text": "My cozy 3D lo-fi study room for Windows. Download on PC:",
      "mobileShare.mailSubject": "Toca Foco — Download on PC",
      "mobileShare.mailBody": "Open on Windows to download Toca Foco: {url}",
      "download.betaNote": "Direct Windows beta download • Check release history and updates:",
      "download.allReleases": "Releases & updates →",
      "download.ready": "Version {version} ready for direct download (Windows 10/11).",
      "download.shaLabel": "SHA-256 ({file}): {hash}",
      "download.reqOs": "Windows 10/11 (64-bit)",
      "download.reqSize": "~150 MB",
      "download.reqType": "Free Windows Beta",
      "download.smartScreenHtml":
        "Windows may show SmartScreen on the unsigned beta: click <strong>More info → Run anyway</strong>.",
      "diorama.title": "TOCA FOCO • 3D ROOM",
      "diorama.audioOff": "Lo-Fi Preview: Off",
      "diorama.audioOn": "Lo-Fi Preview: On",
      "preview.realTab": "Real 3D Room",
      "preview.interactiveTab": "Interactive Preview (Lo-Fi)",
      "preview.realCaption":
        "Real desktop app captures • Switch to Interactive Preview to try the timer and lo-fi synth.",
      "preview.screenshotAlt": "Real 3D room capture in Toca Foco ({mood} mood)",
      "mood.night": "Night",
      "mood.rain": "Rain",
      "mood.morning": "Morning",
      "mood.sunset": "Sunset",
      "pomo.focusLabel": "Focus Mode",
      "pomo.breakLabel": "Break Mode",
      "pomo.focusBtn": "Focus 25m",
      "pomo.breakBtn": "Break 5m",
      "pomo.start": "Start",
      "pomo.pause": "Pause",
      "pomo.resume": "Resume",
      "pomo.reset": "Reset",
      "community.eyebrow": "COMMUNITY IN FOCUS",
      "community.title": "Students focusing together worldwide",
      "community.loading": "Connecting to the shared corner for accumulated hours and students...",
      "community.live": "Collective sessions logged across 3D study rooms and connected corners.",
      "community.fallback": "Open Windows beta — switch on your desk lamp and start a cozy focus session today.",
      "community.hoursLabel": "hours focused",
      "community.studentsLabel": "students",
      "community.showBeta": "Show current beta stats",
      "community.hideBeta": "Hide beta stats",
      "features.eyebrow": "BUILT FOR CALM ROUTINES",
      "features.heading": "Everything you need to slip into flow without distractions",
      "features.subheading":
        "Designed to sit quietly in the corner of your screen while turning your study hours into tangible visual progress.",
      "bento.f1.tag": "Live Social",
      "bento.f1.title": "Study together live in 3D rooms",
      "bento.f1.desc":
        "Join shared rooms with synced avatars, real-time moderated chat, and host-controlled Pomodoro timers — great for group sessions or visiting friends' 3D rooms.",
      "bento.f1.live": "Avatars + chat + host Pomodoro",
      "bento.f2.tag": "Zero Punishment",
      "bento.f2.title": "Pets & plant that evolve with your focus",
      "bento.f2.desc":
        "Your cat, plant, and dog grow with every focused minute — zero punishment for breaks, with rest days and vacation mode that respect your pace.",
      "bento.f2.cat": "Cat",
      "bento.f2.catSub": "Evolves with focus",
      "bento.f2.plant": "Plant",
      "bento.f2.plantSub": "Never wilts on breaks",
      "bento.f2.dog": "Vacation Mode",
      "bento.f2.dogSub": "Guilt-free rest days",
      "bento.f3.tag": "Local Save",
      "bento.f3.title": "100% functional offline with no account + Dockable Notepad",
      "bento.f3.desc":
        "Use the full Pomodoro, pet progression, and decor locally without creating an account. Jot down quick tasks and notes right in the dockable notepad.",
      "bento.f3.noteTitle": "Session Notes",
      "bento.f3.noteBadge": "Offline",
      "bento.f3.note1": "Review summary distraction-free",
      "bento.f3.note2": "2 Pomodoro cycles before break",
      "bento.f4.tag": "Built-in Audio",
      "bento.f4.title": "10 CC0 Lo-Fi Tracks + YouTube/Spotify + Ambient Mixer",
      "bento.f4.desc":
        "Play 10 royalty-free CC0 lo-fi tracks offline or connect YouTube and Spotify playlists, layered with independent rain, fireplace, and café ambience.",
      "bento.f4.rain": "Rain",
      "bento.f4.fire": "Fireplace",
      "faq.eyebrow": "FREQUENTLY ASKED QUESTIONS",
      "faq.heading": "Quick answers before downloading",
      "faq.q1": "Is Toca Foco free?",
      "faq.a1": "Yes! It is a free Windows beta with no ads, no subscriptions, and no data selling.",
      "faq.q2": "Do I need an account to use it?",
      "faq.a2":
        "No. The app is 100% functional offline without an account — your progress is saved locally on your PC. A Social account is optional only for live 3D rooms and friend visits.",
      "faq.q3": "Does it work on Mac or Linux?",
      "faq.a3":
        "Currently, official beta builds are only available for Windows 10/11 (64-bit). You can follow the open-source code and updates on GitHub.",
      "faq.q4": "Why does Windows SmartScreen show a warning?",
      "faq.a4Html":
        "Because the beta is not yet signed with a paid code-signing certificate, Windows may show SmartScreen. Click <strong>More info → Run anyway</strong>.",
      "cta.title": "Ready to switch on the desk lamp?",
      "cta.desc":
        "Free Windows beta, lightweight, and crafted for late-night studying, coding, and reading. Grab the direct installer or portable build.",
      "cta.button": "Download Windows Beta →",
      "footer.copy": "Toca Foco • Free Windows beta crafted for calm, cozy focus sessions.",
      "footer.privacy": "Privacy Policy (LGPD)",
      "footer.terms": "Terms of Use"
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

    updateAudioButtonLabel();
    updatePomodoroUI();
    updateScreenshotUI();
    renderReleaseStatus();
    renderCommunityStats();
  }

  /* ------------------------------------------------------------------------
     2. Real 3D Screenshots & Interactive Pixel-Art Cozy Room Diorama
     ------------------------------------------------------------------------ */
  const canvas = document.getElementById("diorama-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const dioramaCard = document.getElementById("diorama-card");
  const screenshotImg = document.getElementById("diorama-screenshot");

  let previewMode = "real"; // "real" | "interactive"
  let screenshotFailed = false;
  let currentMood = "night";
  let animTime = 0;
  let lastFrame = 0;
  let rafId = null;
  let isCanvasVisible = true;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const MOOD_PALETTES = {
    morning: {
      skyTop: "#6ea8e5",
      skyBot: "#f6d79c",
      wallTop: "#333958",
      wallBot: "#262b45",
      floorA: "#4a362c",
      floorB: "#3e2c23",
      lampOn: false,
      fairyIntensity: 0.25,
      windowBeam: "rgba(255, 224, 150, 0.16)",
      ambientTint: "rgba(255, 224, 168, 0.05)"
    },
    sunset: {
      skyTop: "#493267",
      skyBot: "#f2856d",
      wallTop: "#28223e",
      wallBot: "#1f1932",
      floorA: "#3c2627",
      floorB: "#311e20",
      lampOn: true,
      fairyIntensity: 0.8,
      windowBeam: "rgba(255, 142, 114, 0.18)",
      ambientTint: "rgba(255, 148, 112, 0.07)"
    },
    night: {
      skyTop: "#090e1d",
      skyBot: "#172342",
      wallTop: "#1a2037",
      wallBot: "#13172a",
      floorA: "#2b2024",
      floorB: "#22191d",
      lampOn: true,
      fairyIntensity: 1.0,
      windowBeam: "rgba(130, 164, 255, 0.08)",
      ambientTint: "rgba(18, 22, 42, 0.16)"
    },
    rain: {
      skyTop: "#121a2d",
      skyBot: "#243550",
      wallTop: "#182135",
      wallBot: "#121829",
      floorA: "#272129",
      floorB: "#1f1a22",
      lampOn: true,
      fairyIntensity: 0.92,
      windowBeam: "rgba(125, 185, 240, 0.10)",
      ambientTint: "rgba(35, 58, 92, 0.14)"
    }
  };

  const stars = [
    [32, 26], [48, 21], [63, 30], [74, 22], [41, 38], [58, 43], [70, 36]
  ];

  const rainDrops = Array.from({ length: 28 }, (_, i) => ({
    x: 26 + ((i * 19) % 58),
    y: 18 + ((i * 23) % 54),
    speed: 0.9 + (i % 3) * 0.35
  }));

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function updateScreenshotUI() {
    if (!screenshotImg) return;
    const nextSrc = SCREENSHOT_MAP[currentMood] || SCREENSHOT_MAP.night;
    if (screenshotImg.getAttribute("src") !== nextSrc) {
      screenshotImg.setAttribute("src", nextSrc);
    }
    const moodLabel = t(`mood.${currentMood}`);
    screenshotImg.alt = t("preview.screenshotAlt", { mood: moodLabel });
  }

  function shouldAnimateCanvas() {
    return Boolean(ctx) && !prefersReducedMotion && previewMode === "interactive" && isCanvasVisible && !document.hidden;
  }

  function startCanvasLoop() {
    if (!shouldAnimateCanvas() || rafId !== null) return;
    lastFrame = 0;
    rafId = requestAnimationFrame(tickDiorama);
  }

  function stopCanvasLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrame = 0;
  }

  function setPreviewMode(mode) {
    const next = mode === "interactive" ? "interactive" : "real";
    previewMode = next;
    if (dioramaCard) {
      dioramaCard.setAttribute("data-view", next);
    }
    document.querySelectorAll(".preview-tab").forEach((tab) => {
      const active = tab.dataset.view === next;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    if (next === "interactive") {
      if (ctx) drawDiorama(animTime);
      startCanvasLoop();
    } else {
      stopCanvasLoop();
    }
  }

  function setMood(mood) {
    if (!MOOD_PALETTES[mood]) return;
    currentMood = mood;
    if (dioramaCard) {
      dioramaCard.setAttribute("data-mood", mood);
    }
    document.querySelectorAll(".mood-btn").forEach((btn) => {
      const active = btn.dataset.mood === mood;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    updateScreenshotUI();
    updateRainSoundForMood();
    if (ctx && (prefersReducedMotion || previewMode === "interactive")) {
      drawDiorama(animTime);
    }
  }

  function drawDiorama(timeSec) {
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const p = MOOD_PALETTES[currentMood];

    // 1. Back Wall & Floor
    px(0, 0, 240, 62, p.wallTop);
    px(0, 62, 240, 48, p.wallBot);
    px(0, 108, 240, 4, "#10121f");

    for (let y = 112; y < 160; y += 8) {
      px(0, y, 240, 8, (y / 8) % 2 === 0 ? p.floorA : p.floorB);
      px(0, y + 7, 240, 1, "rgba(0,0,0,0.22)");
    }

    // 2. Cozy Rug under desk & cat
    px(44, 124, 134, 28, "#3a2b46");
    px(46, 126, 130, 24, "#54385c");
    px(50, 129, 122, 18, "#6a4769");
    for (let y = 126; y <= 148; y += 3) {
      px(42, y, 2, 2, "#c8b39b");
      px(178, y, 2, 2, "#c8b39b");
    }

    // 3. Window (left wall)
    px(22, 16, 66, 62, "#1c1f33");
    px(25, 19, 60, 56, p.skyTop);
    px(25, 48, 60, 27, p.skyBot);

    if (currentMood === "morning") {
      px(66, 26, 10, 10, "#fff0a8");
      px(68, 28, 6, 6, "#ffe066");
      const cloudOffset = Math.floor((timeSec * 3) % 16);
      px(30 + cloudOffset, 32, 16, 5, "#f7f3e9");
      px(33 + cloudOffset, 29, 10, 4, "#ffffff");
    } else if (currentMood === "sunset") {
      px(48, 52, 14, 10, "#ffbe6b");
      px(50, 54, 10, 8, "#ffd98e");
      px(28, 36, 22, 4, "#77477b");
      px(56, 40, 20, 4, "#8f4e79");
    } else if (currentMood === "night") {
      stars.forEach(([sx, sy], idx) => {
        const twinkle = Math.sin(timeSec * 2.2 + idx * 1.4) > 0.25 ? "#fff7df" : "#8998c9";
        px(sx, sy, 1, 1, twinkle);
      });
      px(67, 25, 8, 8, "#ffe7a3");
      px(70, 25, 5, 6, p.skyTop);
    } else if (currentMood === "rain") {
      px(27, 23, 26, 7, "#2d3c57");
      px(46, 26, 32, 8, "#26334a");
      rainDrops.forEach((drop) => {
        const dy = ((drop.y - 19 + timeSec * 36 * drop.speed) % 52) + 20;
        px(drop.x, dy, 1, 4, "#7db6f0");
      });
    }

    px(54, 19, 2, 56, "#252942");
    px(25, 46, 60, 2, "#252942");
    px(20, 77, 70, 4, "#3b2c2d");

    ctx.fillStyle = p.windowBeam;
    ctx.beginPath();
    ctx.moveTo(25, 78);
    ctx.lineTo(85, 78);
    ctx.lineTo(106, 138);
    ctx.lineTo(12, 138);
    ctx.closePath();
    ctx.fill();

    // 4. Fairy Lights Garland
    const bulbPositions = [
      [14, 11], [32, 13], [52, 11], [74, 13], [96, 12],
      [118, 10], [140, 12], [164, 10], [188, 12], [212, 11], [228, 13]
    ];
    px(8, 9, 224, 1, "#2a314d");
    bulbPositions.forEach(([bx, by], idx) => {
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * 2.5 + idx * 0.9);
      const alpha = p.fairyIntensity * pulse;
      px(bx, by - 2, 1, 2, "#353c5c");
      ctx.fillStyle = `rgba(255, 200, 110, ${alpha.toFixed(2)})`;
      ctx.fillRect(bx - 1, by, 3, 3);
      ctx.fillStyle = `rgba(255, 184, 92, ${(alpha * 0.25).toFixed(2)})`;
      ctx.fillRect(bx - 3, by - 2, 7, 7);
    });

    // 5. Bookshelf & Framed Art
    px(178, 24, 46, 62, "#462f28");
    px(181, 27, 40, 56, "#281b1b");
    px(181, 46, 40, 3, "#5a3c32");
    px(181, 65, 40, 3, "#5a3c32");
    const bookColors = ["#e07a5f", "#81b29a", "#f2cc8f", "#9f8eff", "#6d9dc5", "#ffb85c"];
    for (let i = 0; i < 6; i++) {
      px(184 + i * 5, 34 + (i % 2) * 2, 4, 12 - (i % 2) * 2, bookColors[i]);
    }
    for (let i = 0; i < 5; i++) {
      px(
        185 + i * 6,
        53 + ((i + 1) % 2) * 2,
        5,
        12 - ((i + 1) % 2) * 2,
        bookColors[(i + 2) % bookColors.length]
      );
    }
    px(100, 26, 22, 26, "#4a332b");
    px(102, 28, 18, 22, "#202a46");
    px(106, 33, 4, 4, "#ffb85c");
    px(105, 42, 12, 6, "#3a6b5c");

    // 6. Wooden Study Desk
    px(70, 96, 116, 7, "#6c4837");
    px(70, 96, 116, 2, "#855b46");
    px(76, 103, 7, 30, "#4e3327");
    px(174, 103, 7, 30, "#4e3327");
    px(148, 103, 28, 16, "#5a3b2c");
    px(158, 109, 8, 2, "#d8a86b");

    // 7. Monitor on Desk
    px(108, 68, 42, 24, "#1c2238");
    px(110, 70, 38, 20, "#10182b");
    px(126, 92, 6, 4, "#2d3552");
    px(120, 95, 18, 2, "#3a4364");
    px(113, 73, 18, 2, "#7ad8a4");
    px(113, 77, 26, 2, "#9f8eff");
    px(113, 81, 14, 2, "#ffb85c");
    if (pomoRunning) {
      const barW = Math.max(4, Math.round(30 * (1 - pomoRemaining / pomoDuration)));
      px(113, 86, 30, 2, "#222c4a");
      px(113, 86, barW, 2, "#ffb85c");
    } else {
      px(113, 86, 12, 2, "#46557e");
    }

    // 8. Warm Desk Lamp
    px(82, 93, 12, 3, "#3c435e");
    px(86, 80, 2, 13, "#4f5878");
    px(86, 77, 9, 2, "#4f5878");
    px(91, 76, 11, 6, "#d97a4a");
    px(93, 82, 7, 2, p.lampOn || pomoRunning ? "#ffe3a3" : "#6c675e");

    if (p.lampOn || pomoRunning) {
      const lampPulse = 0.92 + 0.08 * Math.sin(timeSec * 3.1);
      ctx.fillStyle = `rgba(255, 184, 92, ${(0.18 * lampPulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(91, 82);
      ctx.lineTo(102, 82);
      ctx.lineTo(128, 124);
      ctx.lineTo(68, 124);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgba(255, 210, 135, ${(0.14 * lampPulse).toFixed(3)})`;
      ctx.fillRect(88, 74, 17, 14);
    }

    // 9. Steaming Ceramic Mug
    px(154, 88, 8, 8, "#f0e5d8");
    px(162, 90, 2, 4, "#f0e5d8");
    px(155, 88, 6, 2, "#7c4c34");
    const steamTick = Math.floor(timeSec * 3) % 6;
    px(156 + (steamTick % 2), 84 - steamTick, 1, 2, "rgba(246, 239, 228, 0.55)");
    px(159 - (steamTick % 2), 82 - ((steamTick + 2) % 5), 1, 2, "rgba(246, 239, 228, 0.42)");

    // 10. Potted Pixel Plant
    px(168, 88, 10, 8, "#b86446");
    px(167, 87, 12, 2, "#cf7555");
    const sway = Math.round(Math.sin(timeSec * 1.6));
    px(172, 81, 2, 6, "#4d9e6d");
    px(169 + sway, 78, 4, 4, "#7ad8a4");
    px(174 + sway, 79, 4, 4, "#5ec289");
    px(171, 75, 4, 4, "#8ee6b4");

    // 11. Cushion & Breathing Pixel Cat
    px(64, 132, 26, 7, "#804e68");
    px(66, 130, 22, 3, "#9c627e");

    const breath = Math.sin(timeSec * 2.2) > 0.25 ? 1 : 0;
    px(69, 125 - breath, 15, 7 + breath, "#f29f58");
    px(68, 121 - breath, 8, 7, "#f7b267");
    px(68, 119 - breath, 2, 2, "#f7b267");
    px(74, 119 - breath, 2, 2, "#f7b267");
    const blink = Math.sin(timeSec * 0.9) > 0.92;
    if (pomoRunning && !blink) {
      px(70, 124 - breath, 1, 1, "#1e1620");
      px(73, 124 - breath, 1, 1, "#1e1620");
    } else {
      px(69, 124 - breath, 2, 1, "#3b2322");
      px(73, 124 - breath, 2, 1, "#3b2322");
    }
    const tailUp = Math.sin(timeSec * 2.6) > 0 ? 1 : 0;
    px(84, 129 - tailUp, 5, 2, "#e58943");

    const floatY = Math.round(Math.sin(timeSec * 2.4) * 2);
    if (pomoRunning) {
      px(72, 111 + floatY, 2, 2, "#ff7b7b");
      px(75, 111 + floatY, 2, 2, "#ff7b7b");
      px(73, 113 + floatY, 3, 2, "#ff7b7b");
    } else {
      ctx.fillStyle = "rgba(210, 220, 255, 0.72)";
      ctx.fillRect(76, 113 + floatY, 3, 1);
      ctx.fillRect(77, 114 + floatY, 1, 1);
      ctx.fillRect(76, 115 + floatY, 3, 1);
    }

    // 12. Ambient tint pass
    px(0, 0, 240, 160, p.ambientTint);
  }

  function tickDiorama(ts) {
    if (!shouldAnimateCanvas()) {
      stopCanvasLoop();
      return;
    }
    if (!lastFrame) lastFrame = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastFrame) / 1000));
    lastFrame = ts;
    animTime += dt;
    drawDiorama(animTime);
    rafId = requestAnimationFrame(tickDiorama);
  }

  if (dioramaCard && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isCanvasVisible = Boolean(entry && entry.isIntersecting);
        if (isCanvasVisible) {
          startCanvasLoop();
        } else {
          stopCanvasLoop();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(dioramaCard);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopCanvasLoop();
    } else {
      startCanvasLoop();
    }
  });

  if (screenshotImg) {
    screenshotImg.addEventListener("error", () => {
      screenshotFailed = true;
      setPreviewMode("interactive");
    });
  }

  document.querySelectorAll(".preview-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.view === "real" && screenshotFailed) {
        screenshotFailed = false;
        updateScreenshotUI();
      }
      setPreviewMode(tab.dataset.view);
    });
  });

  document.querySelectorAll(".mood-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMood(btn.dataset.mood);
    });
  });

  /* ------------------------------------------------------------------------
     3. Pure Web Audio API Lo-Fi Chord + Rain Preview Synthesizer
     ------------------------------------------------------------------------ */
  let audioCtx = null;
  let audioEnabled = false;
  let masterGain = null;
  let rainGain = null;
  let chordIntervalId = null;
  let chordStep = 0;

  const LOFI_CHORDS = [
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 293.66],
    [146.83, 174.61, 220.0, 261.63],
    [130.81, 164.81, 196.0, 246.94]
  ];

  function createNoiseBuffer(context) {
    const bufferSize = context.sampleRate * 2;
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.5;
    }
    return buffer;
  }

  function playWarmChord(notes) {
    if (!audioCtx || !masterGain || !audioEnabled) return;
    const now = audioCtx.currentTime;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 2.3);
    filter.connect(masterGain);

    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = idx % 2 === 0 ? "triangle" : "sine";
      const detune = (idx - 1.5) * 3.5;
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);

      const start = now + idx * 0.035;
      noteGain.gain.setValueAtTime(0.0001, start);
      noteGain.gain.linearRampToValueAtTime(0.065, start + 0.09);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, start + 2.45);

      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(start);
      osc.stop(start + 2.55);
    });
  }

  function playBellChime() {
    if (!audioCtx || !masterGain || !audioEnabled) return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.08, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + i * 0.09 + 1.2);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 1.25);
    });
  }

  function updateRainSoundForMood() {
    if (!audioCtx || !rainGain) return;
    const now = audioCtx.currentTime;
    const target = audioEnabled ? (currentMood === "rain" ? 0.14 : 0.025) : 0.0001;
    rainGain.gain.cancelScheduledValues(now);
    rainGain.gain.setTargetAtTime(target, now, 0.25);
  }

  function startAudioPreview() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtx) {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(audioCtx.destination);

      const noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = createNoiseBuffer(audioCtx);
      noiseSource.loop = true;

      const rainFilter = audioCtx.createBiquadFilter();
      rainFilter.type = "bandpass";
      rainFilter.frequency.value = 950;
      rainFilter.Q.value = 0.7;

      rainGain = audioCtx.createGain();
      rainGain.gain.value = 0.0001;

      noiseSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(masterGain);
      noiseSource.start();
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    audioEnabled = true;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(0.85, now, 0.15);
    updateRainSoundForMood();

    playWarmChord(LOFI_CHORDS[chordStep % LOFI_CHORDS.length]);
    chordStep += 1;

    if (chordIntervalId) clearInterval(chordIntervalId);
    chordIntervalId = setInterval(() => {
      playWarmChord(LOFI_CHORDS[chordStep % LOFI_CHORDS.length]);
      chordStep += 1;
    }, 2400);
  }

  function stopAudioPreview() {
    audioEnabled = false;
    if (chordIntervalId) {
      clearInterval(chordIntervalId);
      chordIntervalId = null;
    }
    if (audioCtx && masterGain) {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
  }

  const audioToggleBtn = document.getElementById("audio-toggle");
  const audioToggleLabel = document.getElementById("audio-toggle-label");

  function updateAudioButtonLabel() {
    if (!audioToggleBtn || !audioToggleLabel) return;
    audioToggleBtn.setAttribute("aria-pressed", String(audioEnabled));
    audioToggleLabel.textContent = audioEnabled ? t("diorama.audioOn") : t("diorama.audioOff");
  }

  if (audioToggleBtn) {
    audioToggleBtn.addEventListener("click", () => {
      if (audioEnabled) {
        stopAudioPreview();
      } else {
        startAudioPreview();
      }
      updateAudioButtonLabel();
    });
  }

  /* ------------------------------------------------------------------------
     4. Working Mini Pomodoro Timer Preview
     ------------------------------------------------------------------------ */
  const POMO_DURATIONS = {
    focus: 25 * 60,
    break: 5 * 60
  };

  let pomoMode = "focus";
  let pomoDuration = POMO_DURATIONS.focus;
  let pomoRemaining = POMO_DURATIONS.focus;
  let pomoRunning = false;
  let pomoHasStarted = false;
  let pomoIntervalId = null;
  let pomoEndTimestamp = 0;

  const pomoTimeEl = document.getElementById("pomo-time");
  const pomoPhaseEl = document.getElementById("pomo-phase-label");
  const pomoToggleBtn = document.getElementById("pomo-toggle");
  const pomoResetBtn = document.getElementById("pomo-reset");

  function formatMMSS(totalSec) {
    const clamped = Math.max(0, Math.ceil(totalSec));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function updatePomodoroUI() {
    if (pomoTimeEl) {
      pomoTimeEl.textContent = formatMMSS(pomoRemaining);
    }
    if (pomoPhaseEl) {
      pomoPhaseEl.textContent = pomoMode === "focus" ? t("pomo.focusLabel") : t("pomo.breakLabel");
    }
    if (pomoToggleBtn) {
      if (pomoRunning) {
        pomoToggleBtn.textContent = t("pomo.pause");
      } else if (pomoHasStarted && pomoRemaining < pomoDuration) {
        pomoToggleBtn.textContent = t("pomo.resume");
      } else {
        pomoToggleBtn.textContent = t("pomo.start");
      }
    }
    document.querySelectorAll(".pomo-mode-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.pomoMode === pomoMode);
    });
  }

  function pausePomodoro() {
    pomoRunning = false;
    if (pomoIntervalId) {
      clearInterval(pomoIntervalId);
      pomoIntervalId = null;
    }
    updatePomodoroUI();
    if (prefersReducedMotion && previewMode === "interactive") drawDiorama(animTime);
  }

  function startPomodoro() {
    if (pomoRunning) return;
    if (pomoRemaining <= 0) {
      pomoRemaining = pomoDuration;
    }
    pomoRunning = true;
    pomoHasStarted = true;
    pomoEndTimestamp = Date.now() + pomoRemaining * 1000;

    pomoIntervalId = setInterval(() => {
      const left = Math.max(0, Math.round((pomoEndTimestamp - Date.now()) / 1000));
      pomoRemaining = left;
      updatePomodoroUI();
      if (left <= 0) {
        pausePomodoro();
        playBellChime();
        pomoHasStarted = false;
        pomoRemaining = pomoDuration;
        updatePomodoroUI();
      }
    }, 250);

    updatePomodoroUI();
    if (prefersReducedMotion && previewMode === "interactive") drawDiorama(animTime);
  }

  function resetPomodoro(nextMode) {
    pausePomodoro();
    if (nextMode && POMO_DURATIONS[nextMode]) {
      pomoMode = nextMode;
    }
    pomoDuration = POMO_DURATIONS[pomoMode];
    pomoRemaining = pomoDuration;
    pomoHasStarted = false;
    updatePomodoroUI();
    if (prefersReducedMotion && previewMode === "interactive") drawDiorama(animTime);
  }

  if (pomoToggleBtn) {
    pomoToggleBtn.addEventListener("click", () => {
      if (pomoRunning) {
        pausePomodoro();
      } else {
        startPomodoro();
      }
    });
  }

  if (pomoResetBtn) {
    pomoResetBtn.addEventListener("click", () => resetPomodoro());
  }

  document.querySelectorAll(".pomo-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      resetPomodoro(btn.dataset.pomoMode);
    });
  });

  /* ------------------------------------------------------------------------
     5. Mobile "Remind me on PC" Action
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

      const subject = encodeURIComponent(t("mobileShare.mailSubject"));
      const body = encodeURIComponent(t("mobileShare.mailBody", { url: SITE_URL }));
      window.location.href = `mailto:?subject=${subject}&body=${body}`;
    });
  }

  /* ------------------------------------------------------------------------
     6. Direct Downloads + Optional GitHub Releases Metadata Enhancement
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
      if (releaseState.status === "ready") {
        releaseStatusEl.textContent = t("download.ready", { version: releaseState.version });
      } else {
        releaseStatusEl.textContent = t("download.betaNote");
      }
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
     7. Community Proof Strip Fetch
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
     8. Initialize Page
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
  setMood("night");
  setPreviewMode("real");
  fetchLatestRelease();
  fetchCommunityStats();
})();
