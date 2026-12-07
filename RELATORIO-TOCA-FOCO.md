# Toca Foco — Relatório Técnico e de Produto (`v0.1.0` · Pronto para Beta & Lançamento)

> **Resumo executivo:** O **Toca Foco** é um app desktop Windows que combina um **quarto 3D isométrico em pixel-art vivo**, **música lo-fi + mixer de ambiente**, **Pomodoro**, **economia/companheiros sem punição** e **recursos sociais em tempo real** (visita 3D a quartos de amigos e Salas de Estudo compartilhadas). O **Sprint 2 completo**, a **Landing Page no Cloudflare Pages** (`https://toca-foco.pages.dev`), a **sincronização determinística da Sala 3D** e a **infraestrutura de GitHub Releases/CI/CD + Assinatura Digital** estão concluídos e validados com **16 testes automatizados passando**.

---

## 1. Visão geral

- **Identidade:** 100% autoral (**Toca Foco**), voltado inicialmente a estudantes (vestibular/concurso) e trabalhadores remotos.
- **Idiomas:** PT-BR e EN (paridade completa de chaves em [pt-BR.js](file:///e:/Projetos/Toca%20Foco/src/locales/pt-BR.js) e [en.js](file:///e:/Projetos/Toca%20Foco/src/locales/en.js)).
- **Plataforma atual:** Windows (`nsis` + `portable` via `electron-builder`), com `electron-updater` conectado a `DevXande/toca-foco` e workflow GitHub Actions em [release.yml](file:///e:/Projetos/Toca%20Foco/.github/workflows/release.yml).
- **Site oficial & LGPD:** [https://toca-foco.pages.dev](https://toca-foco.pages.dev) (`/privacy.html`, `/terms.html`), além de `/privacy` e `/terms` servidos diretamente pela API.

---

## 2. Stack técnica atual

| Camada | Tecnologia / Decisão | Detalhes principais |
|---|---|---|
| Desktop | **Electron** (`main.js`, `preload.js`, `renderer.js`) | Janela sem moldura, sempre no topo, bandeja do sistema, atalhos globais (`Ctrl+Alt+P`, `Ctrl+Alt+R`), auto-start configurável, onboarding de 3 passos e agendamento de fim de ciclo do Pomodoro no processo principal (`pomo:schedule` + `powerMonitor` resume). |
| Renderização 3D | **Three.js** (`src/scene3d.js`, `src/study-sync.js`, `src/textures3d.js`) | Diorama 3D isométrico com pós-processamento de contorno pixel-art `1px` (*sel-out* shader), modo Pixel `320×180` (12/24 fps) e HD, modo Reduzir Animações (`6 fps`), pausa automática ao ocultar a janela e coreografia determinística sincronizada na Sala de Estudo (`computeStudyRoomChoreography`). |
| Persistência local | **JSON atômico** (`src/storage.js`) | Salvo em `userData\toca-foco-save.json` (com backup `.bak`). Inclui histórico de sessões, inventário, marco inicial de 1h (+50 moedas), lista de bloqueio local, companheiros e `vacationRanges`. |
| Clima & Estações | **Open-Meteo** (`src/weather.js`) | Geocoding + clima ao vivo sem API key + cálculo astronômico por hemisfério. |
| Áudio | **Web Audio API + Loopback HTTP** (`src/audio.js`, `src/embed.js`, `main.js`) | 10 faixas Lo-Fi locais CC0 + 5 canais ambientais com presets + player embutido YouTube/Spotify com login opcional do Spotify. |
| Backend Social | **Cloudflare Workers + D1 + Durable Objects** (`server/`) | API REST (`router.js`, `auth.js`, `email.js`), banco D1 `toca-foco-db` (`0001` a `0004`, 8 tabelas, 119 kB) e WebSockets em tempo real via `StudyRoomDO` (`room-do.js`, `room-core.js`). Deploy ativo (`Version ID: e145b28d-6068-4b50-86b2-ede601dee80d`). |
| Landing Page | **Cloudflare Pages** (`site/`) | Site responsivo estático com diorama interativo em Canvas + Web Audio Lo-Fi preview, seletor PT-BR/EN, leitura dinâmica do GitHub Releases e páginas `/privacy.html` e `/terms.html` em `https://toca-foco.pages.dev`. |

---

## 3. Funcionalidades implementadas e medições

### 3.1 Quarto vivo, Onboarding & Companheiros
- **Onboarding de 3 passos:** escolha de idioma, ritmo inicial + opt-in visível de *Iniciar com o Windows*, e barra do marco inicial de **1h de foco (+50 moedas bônus)**.
- **Clima, estações & Pets sem punição:** gato e planta em 4 estágios; cachorro desbloqueável com **10h de foco**; sequência gentil respeitando `restDays` e `vacationRanges`.

### 3.2 Social & Sala de Estudo 3D Sincronizada
- **Presença em tempo real corrigida:** desconexão/erro no `StudyRoomDO` remove imediatamente o socket encerrado do broadcast (`broadcastPresence(ws)`), e `setGuestAvatars` preserva rigs existentes sem resetar posições.
- **Coreografia sincronizada sem teleporte:** `computeStudyRoomChoreography()` em [study-sync.js](file:///e:/Projetos/Toca%20Foco/src/study-sync.js) usa código da sala + janela de tempo sincronizada (`serverNowMs`) e `guestIds` ordenados para mover Host e convidados em uníssono entre clientes, caminhando suavemente para a mesa/estações de foco quando o Pomodoro inicia.
- **Ciclo de conta & Segurança:**
  - Amizade em 2 passos (`friend_requests` + `DB.batch()`), visitas restritas a amigos aceitos e códigos de sala `SALA-XXXXXXXX`.
  - Tickets curtos WebSocket (`aud: 'ws'`, 60s), rate limiting no D1 (`rate_limits`), `DELETE /api/me` e **recuperação de senha por e-mail** (`/api/auth/forgot-password` + `/api/auth/reset-password` via Resend ou Cloudflare Email Service).
  - **Moderação no chat:** denunciar (`POST /api/reports` → tabela `chat_reports`) e bloquear/desbloquear usuários localmente.

### 3.3 Medições observadas (Workers / PBKDF2 / D1)
- **PBKDF2 (100.000 iterações WebCrypto):** `19,29–29,08 ms` em Node WebCrypto local (`auth_timing` instrumentado em `/api/auth/register` e `/api/auth/login`).
- **Latência ponta a ponta `/api/auth/login` em produção:** `880 ms` (`HTTP 401`, Workers Startup Time `2 ms`).
- **Banco D1 (`toca-foco-db`, 24h):** `1.414` leituras, `1.242` escritas, `1.295` linhas gravadas, `119 kB`; além disso `POST /api/me/presence` agora pula escritas redundantes no D1 dentro de `45s` quando `isFocusing` não muda.

---

## 4. Roadmap

### Concluído (`Sprints 1 e 2 + Web + CI/CD`)
- [x] Pomodoro na bandeja (`main.js` + `powerMonitor`), bloqueio de `dev:action` e `Ctrl+Shift+D` em builds empacotados e botão **Copiar diagnóstico**.
- [x] Sincronização determinística dos avatares na Sala de Estudo, remoção imediata ao desconectar e fim do teleporte do Host.
- [x] Amizade em 2 passos, visitas restritas a amigos, tickets WS curtos, rate limiting no D1, `DELETE /api/me`, modo silencioso no foco e mensagens de sistema traduzidas.
- [x] Recuperação de senha por e-mail (`/api/auth/forgot-password` + `/api/auth/reset-password` + UI), moderação no chat (`POST /api/reports` + bloqueio) e páginas públicas `/privacy` e `/terms`.
- [x] Onboarding de 3 passos + opt-in *Iniciar com o Windows* + marco inicial de 1h (`+50` moedas).
- [x] Landing Page publicada no Cloudflare Pages (`https://toca-foco.pages.dev`) + pipelines `.github/workflows/ci.yml` e `release.yml` + script `check:signing` + guia `docs/RELEASE-SIGNING.md`.
- [x] Repositório `https://github.com/devxande/toca-foco.git` conectado, branch `master` enviada e tag `v0.1.0` disparada para o GitHub Releases.

### Pendências atuais
- [ ] **Refinar o site / Landing Page (`site/`):** lapidar design, textos, assets reais (screenshots/GIFs 3D do app) e UX após revisão inicial.
- [ ] **Validar build final no uso real:** testar Sala de Estudo com 2 clientes (caminhada síncrona, foco sem teleporte, saída imediata), onboarding de 3 passos, marco de 1h (`+50` moedas) e denúncia/bloqueio no chat.
- [ ] **Assinatura digital Windows (remover alerta SmartScreen):** cadastrar os secrets do **Azure Trusted Signing** (ou certificado `.pfx`) no GitHub (`https://github.com/devxande/toca-foco/settings/secrets/actions`) para ativar `verifyUpdateCodeSignature=true` automaticamente no workflow de release.
- [ ] **E-mail transacional em produção:** configurar `RESEND_API_KEY` via `wrangler secret put RESEND_API_KEY` ou conectar domínio próprio ao Cloudflare Email Sending para disparos reais de recuperação de senha.
- [ ] **Conectar domínio próprio e endurecer produção:** registrar domínio (ex.: `tocafoco.com` / `.com.br`) na conta Cloudflare (`Tocafoco@gmail.com`), apontar `api.<dominio>` + atualizar `DEFAULT_SOCIAL_API_URL`, configurar backup do D1 e regras de WAF.
