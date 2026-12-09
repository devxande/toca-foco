# Toca Foco — Relatório Técnico e de Produto (`v0.3.3`)

> **Resumo executivo:** O **Toca Foco** é um app desktop Windows que combina um **quarto 3D isométrico em pixel-art vivo**, **música lo-fi + mixer de ambiente**, **Pomodoro**, **economia/companheiros sem punição**, **bloco de notas e chat acopláveis** e **recursos sociais em tempo real** (visita 3D a quartos de amigos e Salas de Estudo compartilhadas). Após a `v0.3.2`, a versão **v0.3.3** corrige os dois apontamentos Altos e os Médios da auditoria (crescimento híbrido do dock no canto inferior direito, término definitivo de salas vazias no Durable Object sem alarme zumbi, arraste limitado à área útil, teto de dock em telas baixas, proteção de `room_presence` em troca `4000`, `rAF` + teclado/ARIA no resize e comparação de `termsVersion` no cliente), com **31/31 testes automatizados** passando.

---

## 1. Visão geral

- **Identidade & Licença (`C5` / `C2` Opção 1):** **Toca Foco** com código-fonte sob licença MIT ([LICENSE](file:///e:/Projetos/Toca%20Foco/LICENSE)), excluindo explicitamente arte 3D, sprites, texturas, paletas e textos em [scene3d.js](file:///e:/Projetos/Toca%20Foco/src/scene3d.js), [sprites.js](file:///e:/Projetos/Toca%20Foco/src/sprites.js), [textures3d.js](file:///e:/Projetos/Toca%20Foco/src/textures3d.js), [palettes.js](file:///e:/Projetos/Toca%20Foco/src/palettes.js), `src/locales/**`, `assets/**` e `site/**` sob [ASSET-LICENSE.md](file:///e:/Projetos/Toca%20Foco/ASSET-LICENSE.md) e §7 de [terms.html](file:///e:/Projetos/Toca%20Foco/site/terms.html); 10 faixas lo-fi seguem em CC0 1.0.
- **Idiomas:** PT-BR e EN com 100% de paridade (`360` chaves) em [pt-BR.js](file:///e:/Projetos/Toca%20Foco/src/locales/pt-BR.js) e [en.js](file:///e:/Projetos/Toca%20Foco/src/locales/en.js).
- **Plataforma atual:** Windows (`nsis` `Toca-Foco-Setup.exe` + `portable` `Toca-Foco-Portable.exe`), com `electron-updater` em `devxande/toca-foco` (`releaseType: "release"`) e workflows em [ci.yml](file:///e:/Projetos/Toca%20Foco/.github/workflows/ci.yml) e [release.yml](file:///e:/Projetos/Toca%20Foco/.github/workflows/release.yml).
- **Site oficial & LGPD:** [https://toca-foco.pages.dev](https://toca-foco.pages.dev) (`/privacy.html`, `/terms.html`), com `/privacy` e `/terms` da API redirecionando (`301`) para a fonte única no site.

---

## 2. Melhorias do Sprint 3, Interface & Hardening (`v0.2.0`)

### 2.1 UX Desktop, Correções Visuais & Bloco de Notas/Chat Acoplável
- **Pino "Sempre no topo" visível:** destaque em âmbar (`box-shadow` + borda) quando ativo, opacidade reduzida quando desligado, `aria-pressed`, tooltip dinâmico e toast ao alternar.
- **Pop-over de Atmosfera colapsável:** os 5 botões de horário/clima foram substituídos por um botão compacto com dropdown, liberando a barra superior.
- **Correções em `1×` (320×180) e `Mini` (256×48):** ocultado `#render-pill-group` por completo no `1×` (removendo cápsula vazia), compactados os botões para caber tudo sem corte em 320 px, `#visit-banner` reduzido para 1 linha com reticências no `1×` e oculto (`!important`) no modo `Mini`.
- **Dock inferior expansível (`main.js` + `index.html` + `renderer.js`):** painel acoplável logo abaixo do quarto (`DOCK_HEIGHTS` por escala) com abas **Notas** (checklist `+ Tarefa`, copiar, auto-save em `toca-foco-save.json`), **Chat da sala** (badge de não lidas + auto-scroll inteligente) e **Lado a lado**, além do novo drawer **Tutorial & Guia Rápido**.

### 2.2 Segurança Electron, Backend, Escala DO & CI/CD
- **Electron (`A1`, `A3`, `before-quit`):** `sandbox: true`, bloqueio `will-navigate` fora de `localServerUrl`, `<meta>` CSP em [index.html](file:///e:/Projetos/Toca%20Foco/index.html), detecção de `PORTABLE_EXECUTABLE_DIR` em [updater.js](file:///e:/Projetos/Toca%20Foco/src/updater.js) e `onBeforeInstall` evitando travamento no `before-quit` ao aplicar update.
- **Backend & D1 (`0005_sprint3_security.sql`):**
  - **C4 / A8:** `token_version` (`tv` no JWT incrementado no reset de senha) e `suspended_at` (`403 account_suspended`) checados em `requireUser`, login e `/ws`.
  - **C5 / A4 / A5 / A6:** rate limits atômicos em SQL único com limpeza de expirados, e-mails hasheados com SHA-256 nos buckets, limpeza de buckets em `DELETE /api/me`, invalidar código de reset após 5 erros (`attempts`) e proteção contra travamento de login por terceiros (`ip + hash(email)`).
  - **A7 & Escala DO:** `POST /api/reports` verifica a mensagem real no `StudyRoomDO` (`/internal/message/:id`); `StudyRoomDO` usa `setWebSocketAutoResponse('ping', 'pong')`, teto de 50 membros, rate limit de `1s` em `pomo:*` e broadcasts delta `{ type: 'pomo' }`.
  - **3D & Comunidade:** estabilidade de estações ao entrar membro no meio do slot (`prevGuestStations`), código de amigo com 6 caracteres (`TOCA-XXXXXX`) e endpoint público `GET /api/stats/community`.
- **Landing Page (`site/`) & LGPD:** capturas reais 3D + alternância para prévia interativa 2D/Lo-Fi, links diretos de download sem depender da API do GitHub, aviso SmartScreen, prova social comunitária, FAQ, remoção do Google Fonts externo, `IntersectionObserver` + clamp `dt` no Canvas e política LGPD completa (Cloudflare, Resend art. 33, Open-Meteo, idade mínima 13+ art. 14 e prazos de retenção).

---

## 3. Hardening Pré-Sprint 4 (`v0.3.0`)

### 3.1 Segurança Backend, Purges LGPD & Escala Durable Object (`server/`)
- **Migração `0006_terms_and_stats.sql`:** adicionadas `users.terms_accepted_at`, `study_rooms.last_active_at` e tabela `community_stats_cache`.
- **Contagem anti-spoofing & Cache (`C2`):** `computeCommunityStats` exclui contas suspensas e limita `totalFocusMinutes` por usuário a `16 h/dia` conforme `created_at`, com cache de 5 minutos em `community_stats_cache`.
- **Purges Reais & Cron Trigger (`C4`):** `StudyRoomCore` expira mensagens > 30 dias e agenda `deleteAll()` após 30 dias vazia; `StudyRoomDO` expõe `/internal/kick/:userId` e `/internal/purge`; Cron diário (`0 4 * * *` em [wrangler.jsonc](file:///e:/Projetos/Toca%20Foco/server/wrangler.jsonc)) limpa `chat_reports` (> 180 dias), `password_resets`, `rate_limits` e salas ociosas > 30 dias; `DELETE /api/me` purga salas hospedadas antes da remoção do usuário.
- **WebSocket & Moderação (`C3`, `A1`–`A5`, Médios):** 1 socket/usuário com encerramento `4000 'replaced'`, `room_full` via close `4001`, rate limit `30/15m` em `/ticket`, HTTP `426` em `/ws` sem `Upgrade`, revalidação de `token_version`/`suspended_at` a cada mensagem no DO (`4002`), login suspenso retornando `401` genérico, aceite obrigatório 13+ no registro (`terms_required`), e `/api/reports` verificando apenas `msg.kind === 'chat'`.

### 3.2 Desktop App, CSP, 3D & Landing Page (`v0.3.0`)
- **Electron & Dock ([window-utils.js](file:///e:/Projetos/Toca%20Foco/src/window-utils.js), [main.js](file:///e:/Projetos/Toca%20Foco/main.js), [index.html](file:///e:/Projetos/Toca%20Foco/index.html)):** `will-navigate` validado por `URL.origin`, dock ancorado pela borda inferior para não derivar para cima ao abrir/fechar, CSP restrita aos domínios usados + `base-uri 'none'; form-action 'none'`, flush imediato de notas em `beforeunload`/`visibilitychange`, e guarda de geração (`this.generation`) contra corrida na reconexão WS ([social.js](file:///e:/Projetos/Toca%20Foco/src/social.js)).
- **3D em Salas Cheias ([study-sync.js](file:///e:/Projetos/Toca%20Foco/src/study-sync.js), [scene3d.js](file:///e:/Projetos/Toca%20Foco/src/scene3d.js)):** máximo de 12 convidados renderizados simultaneamente com selo `+N` e uso consistente de `overflowRing` com distribuição angular áurea.
- **Landing Page & Release (`site/`, `.github/workflows/release.yml`):** [app.js](file:///e:/Projetos/Toca%20Foco/site/app.js) lê `totalFocusHours`/`members` reais da API com expansão por clique enquanto abaixo de `100` estudantes e `500 h` (`C1`), botão mobile usa `navigator.share` com fallback `mailto:` i18n, card real `1200×630` ([og-card.png](file:///e:/Projetos/Toca%20Foco/site/og-card.png)), [privacy.html](file:///e:/Projetos/Toca%20Foco/site/privacy.html) alinhada aos purges reais e Cloudflare Email, `workflow_dispatch` removido do release e verificação/upload de `Toca-Foco-Setup.exe.blockmap`.

---

## 4. Patch de Estabilização (`v0.3.1`)

- **Revogação completa, DO seguro & Cron limitado ([room-core.js](file:///e:/Projetos/Toca%20Foco/server/src/room-core.js), [room-do-handler.js](file:///e:/Projetos/Toca%20Foco/server/src/room-do-handler.js), [router.js](file:///e:/Projetos/Toca%20Foco/server/src/router.js)):** migração `0007_presence_and_terms_version.sql` cria `room_presence(user_id, room_code)` e `users.terms_version`; `reset-password`, `DELETE /api/me` e `suspendUser` encerram sockets em qualquer sala hospedada ou visitada; DO roda `ensureSchema()` após `deleteAll()`, revalida ouvintes silenciosos em alarm de 5 min e tem cache de 60 s tolerante a falhas do D1; `/internal/purge` responde `409` enquanto houver sockets abertos; cron processa `LIMIT 200` com `DB.batch` após atualizar estatísticas.
- **Desktop, CSP dinâmica, 3D & Termos Legados ([main.js](file:///e:/Projetos/Toca%20Foco/main.js), [window-utils.js](file:///e:/Projetos/Toca%20Foco/src/window-utils.js), [renderer.js](file:///e:/Projetos/Toca%20Foco/renderer.js), [study-sync.js](file:///e:/Projetos/Toca%20Foco/src/study-sync.js), [scene3d.js](file:///e:/Projetos/Toca%20Foco/src/scene3d.js)):** `app.requestSingleInstanceLock()`, CSP por header HTTP adaptada ao `apiUrl` e modo dev/empacotado, limpeza automática de sessão revogada (`4002` / `unauthorized`), restauração de `preDockBounds` perto do topo, `notes:flush` síncrono no `beforeunload`, `OVERFLOW_FLOOR_SPOTS` sem flutuação/colisão, cap determinístico de 12 core + 13º `isExtraSelf`, banner para aceite de termos de contas antigas (`POST /api/me/accept-terms`) e links legais no checkbox.
- **LGPD & Cobertura de Testes:** [privacy.html](file:///e:/Projetos/Toca%20Foco/site/privacy.html) §5 corrigida para **Resend (se configurado) -> Cloudflare Email**, `aria-live="polite"` em `#community-sub`, e nova suíte [room-do.test.mjs](file:///e:/Projetos/Toca%20Foco/tests/room-do.test.mjs) totalizando **28/28 testes passando**.

---

## 5. UX Notas/Mini & Assinatura (`v0.3.2`)

- **Bloco de Notas redimensionável & `Mini` (`v0.3.2` + `v0.3.3`):** alça inferior `#dock-resize-handle` (`rAF`, altura inicial sincronizada via `window:get-bounds`, setas do teclado e `aria-valuenow`), `computeDockResizeBounds` híbrido (cresce para baixo com folga e empurra `y` para cima ao encostar no rodapé da tela), teto por monitor em `1366×768`, `window:drag-to` contido no `workArea` e suporte completo no modo `Mini` (`#mini-dock-toggle` + `overflow-wrap: anywhere`).
- **Durable Object & LGPD (`v0.3.3`):** salas vazias executam `deleteAlarm()` + `deleteAll()` sem recriar tabelas nem reagendar alarmes eternos (`this.purged = true`), `_handleDisconnect` preserva `room_presence` durante troca `4000 'replaced'`, e o cliente verifica `termsVersion !== requiredTermsVersion` (**31/31 testes** passando).
- **Assinatura Digital Windows ([RELEASE-SIGNING.md](file:///e:/Projetos/Toca%20Foco/docs/RELEASE-SIGNING.md)):** documentação limpa e passo a passo do **Azure Trusted Signing** pronto para receber os secrets externos do titular.

## 6. Pendências externas restantes
- [x] **Validar a `v0.3.1` no uso real:** modos `1×`/`Mini`/Dock Notas+Chat com 2 clientes, aceite de Termos, contador expansível e `.blockmap` validados.
- [ ] **Validar a `v0.3.3` no uso real:** conferir redimensionamento do dock no canto inferior direito e botão `📝` no modo `Mini`.
- [ ] **Assinatura digital Windows (SmartScreen — credenciais externas):** concluir validação de identidade no Azure Trusted Signing (ou `.pfx`) e cadastrar os secrets no GitHub Actions (`devxande/toca-foco`).
- [ ] **Assinatura digital Windows (SmartScreen):** cadastrar os secrets do **Azure Trusted Signing** (incluindo `AZURE_PUBLISHER_NAME`) ou `.pfx` em `https://github.com/devxande/toca-foco/settings/secrets/actions` após definir um único publisher.
- [ ] **E-mail transacional real & Domínio próprio:** definir `RESEND_API_KEY` ou conectar domínio próprio no Cloudflare (`Tocafoco@gmail.com`) para envio real de e-mails de reset, rota `api.<dominio>`, backup do D1 e WAF.
