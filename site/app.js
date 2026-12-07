/* ==========================================================================
   Toca Foco — Interactive Diorama, Web Audio Lo-Fi Synth, Pomodoro & Releases
   ========================================================================== */

(function () {
  "use strict";

  const REPO_API = "https://api.github.com/repos/DevXande/toca-foco/releases/latest";
  const RELEASES_URL = "https://github.com/DevXande/toca-foco/releases/latest";

  /* ------------------------------------------------------------------------
     1. Internationalization (PT-BR / EN)
     ------------------------------------------------------------------------ */
  const TRANSLATIONS = {
    pt: {
      "brand.sub": "Estudo Lo-Fi 3D",
      "nav.features": "Recursos",
      "nav.download": "Download",
      "nav.privacy": "Privacidade",
      "nav.terms": "Termos",
      "hero.badge": "Desktop Windows • Cozy Pomodoro 3D",
      "hero.titleHtml": 'Transforme cada sessão de foco em um <span class="accent">cantinho vivo</span>.',
      "hero.lead":
        "Um quarto 3D isométrico em pixel-art na sua área de trabalho. Complete ciclos Pomodoro, evolua seu gato, planta e cachorro, misture som de chuva com lo-fi e estude junto com amigos.",
      "download.installerFallback": "Baixar para Windows (.exe)",
      "download.portableFallback": "Versão Portátil / Releases",
      "download.checking": "Verificando última versão no GitHub Releases...",
      "download.allReleases": "Ver todas as versões →",
      "download.ready": "Versão {version} pronta para Windows 10/11.",
      "download.fallbackNote": "Build oficial disponível via GitHub Releases (Windows 10/11).",
      "diorama.title": "TOCA FOCO • DIORAMA AO VIVO",
      "diorama.audioOff": "Lo-Fi Preview: Off",
      "diorama.audioOn": "Lo-Fi Preview: On",
      "mood.morning": "Manhã",
      "mood.sunset": "Pôr do Sol",
      "mood.night": "Noite",
      "mood.rain": "Chuva",
      "pomo.focusLabel": "Modo Foco",
      "pomo.breakLabel": "Modo Pausa",
      "pomo.focusBtn": "Foco 25m",
      "pomo.breakBtn": "Pausa 5m",
      "pomo.start": "Iniciar",
      "pomo.pause": "Pausar",
      "pomo.resume": "Continuar",
      "pomo.reset": "Resetar",
      "features.eyebrow": "FEITO PARA ROTINAS CALMAS",
      "features.heading": "Tudo o que você precisa para entrar em fluxo sem distrações",
      "features.subheading":
        "Projetado para ficar discreto no canto da tela enquanto transforma suas horas de estudo em progresso visual real.",
      "bento.f1.tag": "3D Isométrico + Evolução",
      "bento.f1.title": "Quarto 3D Isométrico & Companheiros que Evoluem",
      "bento.f1.desc":
        "Cada minuto focado alimenta seu cantinho. Desbloqueie decorações e veja seu gato, sua planta e seu cachorro passarem por novos estágios conforme sua constância cresce.",
      "bento.f1.cat": "Gato Soneca",
      "bento.f1.catSub": "Ronrona durante ciclos ativos",
      "bento.f1.plant": "Planta Broto",
      "bento.f1.plantSub": "Cresce a cada Pomodoro",
      "bento.f1.dog": "Cachorro Fiel",
      "bento.f1.dogSub": "Comemora suas metas",
      "bento.f2.tag": "Áudio Integrado",
      "bento.f2.title": "10 Faixas Lo-Fi CC0 + YouTube/Spotify + Mixer Ambiente",
      "bento.f2.desc":
        "Ouça 10 músicas lo-fi livres (CC0) offline ou conecte suas playlists do YouTube e Spotify, combinando camadas independentes de chuva, lareira e cafeteria.",
      "bento.f2.rain": "Chuva",
      "bento.f2.fire": "Lareira",
      "bento.f3.tag": "Social Opcional",
      "bento.f3.title": "Salas Compartilhadas & Visitas em 3D",
      "bento.f3.desc":
        "Prefere estudar acompanhado? Visite o quarto 3D de amigos ou entre em salas compartilhadas com avatares sincronizados e sessões de foco em grupo — sem perder a privacidade do save local.",
      "bento.f3.live": "3 focando agora",
      "bento.f4.tag": "Sempre Discreto",
      "bento.f4.title": "Widget Compacto (1x / 2x / 3x / Mini) & Modo Bandeja",
      "bento.f4.desc":
        "Redimensione o cantinho com um clique entre os modos 1x, 2x, 3x ou barra Mini sempre no topo, ou recolha direto para a bandeja do sistema (tray) mantendo o timer e a música rodando.",
      "bento.f4.desc1x": "1x • Compacto no canto sem atrapalhar",
      "bento.f4.desc2x": "2x • Ideal ao lado do editor ou navegador",
      "bento.f4.desc3x": "3x • Visão aconchegante para segunda tela",
      "bento.f4.descMini": "Mini • Barra minimalista sempre no topo",
      "cta.title": "Pronto para acender a luminária?",
      "cta.desc":
        "Gratuito, leve e feito com carinho para quem estuda, programa ou lê até tarde. Baixe o instalador ou a versão portátil no GitHub Releases.",
      "cta.button": "Ir para GitHub Releases →",
      "footer.copy": "Toca Foco • Feito para noites tranquilas de foco.",
      "footer.privacy": "Política de Privacidade (LGPD)",
      "footer.terms": "Termos de Uso"
    },
    en: {
      "brand.sub": "3D Lo-Fi Study",
      "nav.features": "Features",
      "nav.download": "Download",
      "nav.privacy": "Privacy",
      "nav.terms": "Terms",
      "hero.badge": "Windows Desktop • Cozy 3D Pomodoro",
      "hero.titleHtml": 'Turn every focus session into a <span class="accent">living cozy corner</span>.',
      "hero.lead":
        "An isometric 3D pixel-art room right on your desktop. Finish Pomodoro cycles, evolve your cat, plant, and dog, blend rain with lo-fi beats, and study alongside friends.",
      "download.installerFallback": "Download for Windows (.exe)",
      "download.portableFallback": "Portable / GitHub Releases",
      "download.checking": "Checking latest release on GitHub Releases...",
      "download.allReleases": "View all releases →",
      "download.ready": "Version {version} ready for Windows 10/11.",
      "download.fallbackNote": "Official builds hosted on GitHub Releases (Windows 10/11).",
      "diorama.title": "TOCA FOCO • LIVE DIORAMA",
      "diorama.audioOff": "Lo-Fi Preview: Off",
      "diorama.audioOn": "Lo-Fi Preview: On",
      "mood.morning": "Morning",
      "mood.sunset": "Sunset",
      "mood.night": "Night",
      "mood.rain": "Rain",
      "pomo.focusLabel": "Focus Mode",
      "pomo.breakLabel": "Break Mode",
      "pomo.focusBtn": "Focus 25m",
      "pomo.breakBtn": "Break 5m",
      "pomo.start": "Start",
      "pomo.pause": "Pause",
      "pomo.resume": "Resume",
      "pomo.reset": "Reset",
      "features.eyebrow": "BUILT FOR CALM ROUTINES",
      "features.heading": "Everything you need to slip into flow without distractions",
      "features.subheading":
        "Designed to sit quietly in the corner of your screen while turning your study hours into tangible visual progress.",
      "bento.f1.tag": "3D Isometric + Growth",
      "bento.f1.title": "3D Isometric Room & Evolving Companions",
      "bento.f1.desc":
        "Every focused minute nurtures your space. Unlock cozy decor and watch your cat, plant, and dog evolve through new stages as your streak grows.",
      "bento.f1.cat": "Sleepy Cat",
      "bento.f1.catSub": "Purrs during active cycles",
      "bento.f1.plant": "Sprout Plant",
      "bento.f1.plantSub": "Grows with every Pomodoro",
      "bento.f1.dog": "Loyal Dog",
      "bento.f1.dogSub": "Celebrates your milestones",
      "bento.f2.tag": "Built-in Audio",
      "bento.f2.title": "10 CC0 Lo-Fi Tracks + YouTube/Spotify + Ambient Mixer",
      "bento.f2.desc":
        "Play 10 royalty-free CC0 lo-fi tracks offline or connect YouTube and Spotify playlists, layered with independent rain, fireplace, and café ambience.",
      "bento.f2.rain": "Rain",
      "bento.f2.fire": "Fireplace",
      "bento.f3.tag": "Optional Social",
      "bento.f3.title": "Shared Study Rooms & 3D Friend Visits",
      "bento.f3.desc":
        "Prefer studying together? Visit friends' 3D rooms or join shared study spaces with synced avatars and group focus timers — while keeping local saves private.",
      "bento.f3.live": "3 focusing now",
      "bento.f4.tag": "Always Unobtrusive",
      "bento.f4.title": "Compact Desktop Widget (1x / 2x / 3x / Mini) & Tray Mode",
      "bento.f4.desc":
        "Resize your room in one click across 1x, 2x, 3x, or an always-on-top Mini bar, or minimize straight to the system tray while keeping timer and audio running.",
      "bento.f4.desc1x": "1x • Compact corner companion",
      "bento.f4.desc2x": "2x • Great beside your editor or browser",
      "bento.f4.desc3x": "3x • Cozy showcase for a second display",
      "bento.f4.descMini": "Mini • Slim always-on-top timer bar",
      "cta.title": "Ready to switch on the desk lamp?",
      "cta.desc":
        "Free, lightweight, and crafted for late-night studying, coding, and reading. Grab the installer or portable build from GitHub Releases.",
      "cta.button": "Go to GitHub Releases →",
      "footer.copy": "Toca Foco • Crafted for calm, cozy focus sessions.",
      "footer.privacy": "Privacy Policy (LGPD)",
      "footer.terms": "Terms of Use"
    }
  };

  let currentLang = "pt";
  let releaseState = { status: "checking", version: "v0.1.0", hasAssets: false };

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
      if (key === "hero.titleHtml") {
        el.innerHTML = t(key);
      } else {
        el.textContent = t(key);
      }
    });

    updateAudioButtonLabel();
    updatePomodoroUI();
    updateWidgetSizeUI(currentWidgetSize);
    renderReleaseStatus();
  }

  /* ------------------------------------------------------------------------
     2. Interactive Pixel-Art Cozy Room Diorama (240x160 HTML5 Canvas)
     ------------------------------------------------------------------------ */
  const canvas = document.getElementById("diorama-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const dioramaCard = document.getElementById("diorama-card");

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

  let currentMood = "night";
  let animTime = 0;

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
    updateRainSoundForMood();
  }

  function drawDiorama(timeSec) {
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const p = MOOD_PALETTES[currentMood];

    // 1. Back Wall & Floor
    px(0, 0, 240, 62, p.wallTop);
    px(0, 62, 240, 48, p.wallBot);
    px(0, 108, 240, 4, "#10121f"); // baseboard

    // Wooden floor planks
    for (let y = 112; y < 160; y += 8) {
      px(0, y, 240, 8, (y / 8) % 2 === 0 ? p.floorA : p.floorB);
      px(0, y + 7, 240, 1, "rgba(0,0,0,0.22)");
    }

    // 2. Cozy Rug under desk & cat
    px(44, 124, 134, 28, "#3a2b46");
    px(46, 126, 130, 24, "#54385c");
    px(50, 129, 122, 18, "#6a4769");
    // Rug tassels
    for (let y = 126; y <= 148; y += 3) {
      px(42, y, 2, 2, "#c8b39b");
      px(178, y, 2, 2, "#c8b39b");
    }

    // 3. Window (left wall)
    px(22, 16, 66, 62, "#1c1f33"); // outer frame
    px(25, 19, 60, 56, p.skyTop);
    px(25, 48, 60, 27, p.skyBot);

    if (currentMood === "morning") {
      // Sun + drifting fluffy pixel cloud
      px(66, 26, 10, 10, "#fff0a8");
      px(68, 28, 6, 6, "#ffe066");
      const cloudOffset = Math.floor((timeSec * 3) % 16);
      px(30 + cloudOffset, 32, 16, 5, "#f7f3e9");
      px(33 + cloudOffset, 29, 10, 4, "#ffffff");
    } else if (currentMood === "sunset") {
      // Low glowing sun & purple cloud band
      px(48, 52, 14, 10, "#ffbe6b");
      px(50, 54, 10, 8, "#ffd98e");
      px(28, 36, 22, 4, "#77477b");
      px(56, 40, 20, 4, "#8f4e79");
    } else if (currentMood === "night") {
      // Twinkling stars + crescent moon
      stars.forEach(([sx, sy], idx) => {
        const twinkle = Math.sin(timeSec * 2.2 + idx * 1.4) > 0.25 ? "#fff7df" : "#8998c9";
        px(sx, sy, 1, 1, twinkle);
      });
      px(67, 25, 8, 8, "#ffe7a3");
      px(70, 25, 5, 6, p.skyTop);
    } else if (currentMood === "rain") {
      // Overcast clouds + falling rain streaks
      px(27, 23, 26, 7, "#2d3c57");
      px(46, 26, 32, 8, "#26334a");
      rainDrops.forEach((drop) => {
        const dy = ((drop.y - 19 + timeSec * 36 * drop.speed) % 52) + 20;
        px(drop.x, dy, 1, 4, "#7db6f0");
      });
    }

    // Window panes & sill
    px(54, 19, 2, 56, "#252942");
    px(25, 46, 60, 2, "#252942");
    px(20, 77, 70, 4, "#3b2c2d");

    // Soft light cast from window onto floor/wall
    ctx.fillStyle = p.windowBeam;
    ctx.beginPath();
    ctx.moveTo(25, 78);
    ctx.lineTo(85, 78);
    ctx.lineTo(106, 138);
    ctx.lineTo(12, 138);
    ctx.closePath();
    ctx.fill();

    // 4. Fairy Lights Garland across top wall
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

    // 5. Bookshelf on right wall
    px(178, 24, 46, 62, "#462f28");
    px(181, 27, 40, 56, "#281b1b");
    px(181, 46, 40, 3, "#5a3c32");
    px(181, 65, 40, 3, "#5a3c32");
    // Books
    const bookColors = ["#e07a5f", "#81b29a", "#f2cc8f", "#9f8eff", "#6d9dc5", "#ffb85c"];
    for (let i = 0; i < 6; i++) {
      px(184 + i * 5, 34 + (i % 2) * 2, 4, 12 - (i % 2) * 2, bookColors[i]);
    }
    for (let i = 0; i < 5; i++) {
      px(185 + i * 6, 53 + ((i + 1) % 2) * 2, 5, 12 - ((i + 1) % 2) * 2, bookColors[(i + 2) % bookColors.length]);
    }
    // Small framed art next to window
    px(100, 26, 22, 26, "#4a332b");
    px(102, 28, 18, 22, "#202a46");
    px(106, 33, 4, 4, "#ffb85c");
    px(105, 42, 12, 6, "#3a6b5c");

    // 6. Wooden Study Desk
    px(70, 96, 116, 7, "#6c4837"); // tabletop
    px(70, 96, 116, 2, "#855b46"); // highlight edge
    px(76, 103, 7, 30, "#4e3327"); // left leg
    px(174, 103, 7, 30, "#4e3327"); // right leg
    px(148, 103, 28, 16, "#5a3b2c"); // drawer block
    px(158, 109, 8, 2, "#d8a86b"); // drawer handle

    // 7. Monitor on Desk
    px(108, 68, 42, 24, "#1c2238"); // bezel
    px(110, 70, 38, 20, "#10182b"); // screen
    px(126, 92, 6, 4, "#2d3552"); // stand
    px(120, 95, 18, 2, "#3a4364"); // base
    // Monitor content (responds to Pomodoro running!)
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

    // 8. Warm Desk Lamp (left side of desk)
    px(82, 93, 12, 3, "#3c435e"); // base
    px(86, 80, 2, 13, "#4f5878"); // stem
    px(86, 77, 9, 2, "#4f5878"); // arm
    px(91, 76, 11, 6, "#d97a4a"); // shade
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
    px(155, 88, 6, 2, "#7c4c34"); // coffee
    // Animated steam wisps
    const steamTick = Math.floor(timeSec * 3) % 6;
    ctx.fillStyle = "rgba(246, 239, 228, 0.55)";
    px(156 + (steamTick % 2), 84 - steamTick, 1, 2, "rgba(246, 239, 228, 0.55)");
    px(159 - (steamTick % 2), 82 - ((steamTick + 2) % 5), 1, 2, "rgba(246, 239, 228, 0.42)");

    // 10. Potted Pixel Plant on right corner of desk
    px(168, 88, 10, 8, "#b86446"); // terracotta pot
    px(167, 87, 12, 2, "#cf7555");
    const sway = Math.round(Math.sin(timeSec * 1.6));
    px(172, 81, 2, 6, "#4d9e6d");
    px(169 + sway, 78, 4, 4, "#7ad8a4");
    px(174 + sway, 79, 4, 4, "#5ec289");
    px(171, 75, 4, 4, "#8ee6b4");

    // 11. Chair & Breathing Pixel Cat on Cushion
    // Cozy cushion on floor right-of-center
    px(64, 132, 26, 7, "#804e68");
    px(66, 130, 22, 3, "#9c627e");

    // Cat body (orange tabby) breathing smoothly
    const breath = Math.sin(timeSec * 2.2) > 0.25 ? 1 : 0;
    px(69, 125 - breath, 15, 7 + breath, "#f29f58"); // body
    px(68, 121 - breath, 8, 7, "#f7b267"); // head
    px(68, 119 - breath, 2, 2, "#f7b267"); // left ear
    px(74, 119 - breath, 2, 2, "#f7b267"); // right ear
    // Blinking or sleeping eyes
    const blink = Math.sin(timeSec * 0.9) > 0.92;
    if (pomoRunning && !blink) {
      px(70, 124 - breath, 1, 1, "#1e1620");
      px(73, 124 - breath, 1, 1, "#1e1620");
    } else {
      px(69, 124 - breath, 2, 1, "#3b2322");
      px(73, 124 - breath, 2, 1, "#3b2322");
    }
    // Tail gentle wag
    const tailUp = Math.sin(timeSec * 2.6) > 0 ? 1 : 0;
    px(84, 129 - tailUp, 5, 2, "#e58943");

    // Floating status pixel (heart when focusing, zZz when idle)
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

    // 12. Subtle ambient tint pass
    px(0, 0, 240, 160, p.ambientTint);
  }

  let lastFrame = 0;
  const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function tickDiorama(ts) {
    if (!lastFrame) lastFrame = ts;
    const dt = (ts - lastFrame) / 1000;
    lastFrame = ts;
    animTime += dt;
    drawDiorama(animTime);
    if (!prefersReducedMotion) {
      requestAnimationFrame(tickDiorama);
    }
  }

  if (ctx) {
    drawDiorama(0);
    if (!prefersReducedMotion) {
      requestAnimationFrame(tickDiorama);
    }
  }

  document.querySelectorAll(".mood-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMood(btn.dataset.mood);
      if (prefersReducedMotion) drawDiorama(animTime);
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

  // Warm lo-fi progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
  const LOFI_CHORDS = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [164.81, 196.0, 246.94, 293.66], // Em7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [130.81, 164.81, 196.0, 246.94]  // Cmaj7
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
      // Slight lo-fi tape detune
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

      // Gentle ambient rain layer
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
    if (prefersReducedMotion) drawDiorama(animTime);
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
    if (prefersReducedMotion) drawDiorama(animTime);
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
    if (prefersReducedMotion) drawDiorama(animTime);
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
     5. Interactive Widget Size Preview (1x / 2x / 3x / Mini)
     ------------------------------------------------------------------------ */
  let currentWidgetSize = "2x";
  const widgetMockup = document.getElementById("widget-mockup");
  const widgetSizeDesc = document.getElementById("widget-size-desc");

  function updateWidgetSizeUI(size) {
    currentWidgetSize = size || "2x";
    if (widgetMockup) {
      widgetMockup.setAttribute("data-size", currentWidgetSize);
    }
    document.querySelectorAll(".size-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.size === currentWidgetSize);
    });
    if (widgetSizeDesc) {
      const keyMap = {
        "1x": "bento.f4.desc1x",
        "2x": "bento.f4.desc2x",
        "3x": "bento.f4.desc3x",
        mini: "bento.f4.descMini"
      };
      widgetSizeDesc.textContent = t(keyMap[currentWidgetSize] || "bento.f4.desc2x");
    }
  }

  document.querySelectorAll(".size-pill").forEach((btn) => {
    btn.addEventListener("click", () => updateWidgetSizeUI(btn.dataset.size));
  });

  /* ------------------------------------------------------------------------
     6. Dynamic GitHub Releases Fetch (4s Timeout + Graceful Fallback)
     ------------------------------------------------------------------------ */
  const versionChip = document.getElementById("version-chip");
  const installerBtn = document.getElementById("btn-download-installer");
  const installerLabel = document.getElementById("installer-label");
  const portableBtn = document.getElementById("btn-download-portable");
  const portableLabel = document.getElementById("portable-label");
  const releaseStatusEl = document.getElementById("release-status-text");

  function renderReleaseStatus() {
    if (!releaseStatusEl) return;
    if (releaseState.status === "ready") {
      releaseStatusEl.textContent = t("download.ready", { version: releaseState.version });
    } else if (releaseState.status === "fallback") {
      releaseStatusEl.textContent = t("download.fallbackNote");
    } else {
      releaseStatusEl.textContent = t("download.checking");
    }
  }

  async function fetchLatestRelease() {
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
      const tag = data && data.tag_name ? String(data.tag_name) : "v0.1.0";
      const assets = Array.isArray(data && data.assets) ? data.assets : [];
      const exeAssets = assets.filter(
        (asset) => asset && typeof asset.name === "string" && /\.exe$/i.test(asset.name)
      );

      const portableAsset = exeAssets.find((a) => /portable/i.test(a.name));
      const installerAsset =
        exeAssets.find((a) => /(setup|installer|nsis)/i.test(a.name)) ||
        exeAssets.find((a) => !/portable/i.test(a.name));

      if (versionChip) {
        versionChip.textContent = tag;
      }

      if (installerAsset && installerBtn && installerLabel) {
        installerBtn.href = installerAsset.browser_download_url || RELEASES_URL;
        installerLabel.textContent = `Windows Installer (${tag})`;
        installerLabel.removeAttribute("data-i18n");
      }

      if (portableAsset && portableBtn && portableLabel) {
        portableBtn.href = portableAsset.browser_download_url || RELEASES_URL;
        portableLabel.textContent = `Portable .exe (${tag})`;
        portableLabel.removeAttribute("data-i18n");
      }

      releaseState = {
        status: exeAssets.length > 0 ? "ready" : "fallback",
        version: tag,
        hasAssets: exeAssets.length > 0
      };
      renderReleaseStatus();
    } catch (_) {
      clearTimeout(timeoutId);
      releaseState = { status: "fallback", version: "v0.1.0", hasAssets: false };
      renderReleaseStatus();
    }
  }

  /* ------------------------------------------------------------------------
     7. Initialize Page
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
  fetchLatestRelease();
})();
