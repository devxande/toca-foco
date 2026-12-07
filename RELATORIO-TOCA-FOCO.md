# Toca Foco — Relatório Técnico e de Produto (`v0.2.0`)

> **Resumo executivo:** O **Toca Foco** é um app desktop Windows que combina um **quarto 3D isométrico em pixel-art vivo**, **música lo-fi + mixer de ambiente**, **Pomodoro**, **economia/companheiros sem punição**, **bloco de notas e chat acopláveis** e **recursos sociais em tempo real** (visita 3D a quartos de amigos e Salas de Estudo compartilhadas). O **Sprint 3 completo** — corrigindo todos os apontamentos Críticos (`C1`–`C5`), Altos (`A1`–`A8`), Médios, melhorias de UX/1×/Mini/Dock e refinamento completo da Landing Page & LGPD — foi concluído, validado com **20 testes automatizados passando** e implantado no Cloudflare + GitHub Releases (`v0.2.0`).

---

## 1. Visão geral

- **Identidade & Licença:** **Toca Foco** sob licença MIT ([LICENSE](file:///e:/Projetos/Toca%20Foco/LICENSE)).
- **Idiomas:** PT-BR e EN com 100% de paridade de chaves em [pt-BR.js](file:///e:/Projetos/Toca%20Foco/src/locales/pt-BR.js) e [en.js](file:///e:/Projetos/Toca%20Foco/src/locales/en.js).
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

## 3. Pendências externas restantes
- [ ] **Validar o novo build `v0.2.0` no uso real:** conferir modos `1×`/`Mini`/Dock Notas+Chat em sala com 2 clientes, Tutorial e download direto via GitHub Releases.
- [ ] **Assinatura digital Windows (SmartScreen):** cadastrar os secrets do **Azure Trusted Signing** (incluindo `AZURE_PUBLISHER_NAME`) ou `.pfx` em `https://github.com/devxande/toca-foco/settings/secrets/actions` após definir um único publisher.
- [ ] **E-mail transacional real & Domínio próprio:** definir `RESEND_API_KEY` ou conectar domínio próprio no Cloudflare (`Tocafoco@gmail.com`) para envio real de e-mails de reset, rota `api.<dominio>`, backup do D1 e WAF.
