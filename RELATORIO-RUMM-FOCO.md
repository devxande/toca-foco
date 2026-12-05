# Rumm Foco — Relatório de Projeto para Validação

> **Instrução para o revisor (Gemini):**
> Você é um revisor sênior de produto e engenharia. Analise o projeto abaixo e responda:
> 1. **Lacunas:** o que está faltando ou foi assumido sem decisão?
> 2. **Riscos:** técnicos, legais (licenças de música/arte), de UX e de escopo.
> 3. **Melhorias:** ideias que aumentem valor sem inflar o escopo do MVP.
> 4. **Ordem das fases:** está correta? Algo deveria subir ou descer?
> 5. **Contradições:** decisões que conflitam entre si.
> Seja direto, priorize por impacto (alto/médio/baixo) e justifique cada ponto em 1–2 linhas.

---

## 1. Visão geral

**Rumm Foco** é um app desktop para Windows que combina um **quarto aconchegante em pixel art animado**, **música lo-fi** e **ferramentas de foco** (Pomodoro, estatísticas). O diferencial é um quarto **vivo**: reage ao horário, ao clima real e às estações, e evolui conforme o usuário se concentra (pets crescem, decoração é conquistada).

- **Gênero de referência:** apps "cozy lo-fi room" (ambiente + música + produtividade). O projeto deve ter identidade própria — sem copiar nome, arte, música ou visual de produtos existentes.
- **Objetivo:** uso pessoal inicialmente, mas com qualidade de produto (possível distribuição futura).
- **Público-alvo:** estudantes (vestibular/concurso) e trabalhadores remotos brasileiros. O "cozy" é o gancho; o foco é a função.
- **Idiomas:** PT-BR e EN.
- **Plataforma:** apenas Windows por enquanto.
- **Equipe:** o dono da ideia atua como orquestrador; toda a produção (código, arte, integração) é feita por IA (Claude).

## 2. Stack técnica

| Item | Decisão | Motivo |
|---|---|---|
| Framework desktop | **Electron** + HTML/CSS/JS | Node já instalado; Rust (exigido pelo Tauri) não está. Tamanho do .exe (~100 MB) irrelevante para uso pessoal. Migração para Tauri possível depois. |
| Renderização | **Canvas 2D**, resolução lógica ~320×180, escalado com pixels nítidos | Estilo pixel art consistente e leve. |
| Arte | **Pixel art desenhada em código** (sprites como mapas de pixels + paleta) | Custo zero, consistência, edição instantânea, 100% autoral. |
| Persistência | **JSON local** (sem conta, sem servidor) até a fase social | Simplicidade e privacidade. |
| Clima | **API Open-Meteo** (gratuita, sem chave), cidade digitada nas configurações | Sem coleta automática de localização. |
| Áudio | `<audio>` / Web Audio API nativos | Sem dependências extras. |

**Alternativa de arte avaliada e adiada:** ferramenta *open-generative-ai* (app gerador de imagens por IA). Descartada no momento porque exige chave paga (Muapi.ai) ou GPU local com downloads de 6–7 GB, e não suporta pixel art/sprites com fundo transparente nativamente. Pode voltar numa fase de "upgrade visual".

## 3. Funcionalidades

### 3.1 Quarto vivo
- **Dia/noite** conforme o relógio do sistema (iluminação e janela mudam).
- **Clima real:** chuva, nublado, sol, neve conforme a cidade configurada (Open-Meteo).
- **Estações do ano:** a paisagem da janela e detalhes do quarto mudam.

### 3.2 Avatar humano
- **Pomodoro ativo:** sentado na mesa, estudando/trabalhando (body doubling — sensação de "alguém focando junto").
- **Sem Pomodoro:** faz ações aleatórias pelo quarto (ler no puff, regar a planta, se espreguiçar, olhar pela janela, deitar na cama).

### 3.3 Pets e planta
- **Início:** gato + planta. **Cachorro** é desbloqueado com **10h de foco acumulado**.
- Pets fazem apenas **ações aleatórias** (dormir, andar, brincar) — independentes do Pomodoro.
- **Crescimento em 4 estágios** (ex.: filhote → jovem → adulto → "gordinho feliz"), alimentado por sessões de foco concluídas.
- **Sem uso por dias:** pet fica entediado/triste, planta murcha. **Nunca morrem, nada é perdido** — motivação sem punição.

### 3.4 Foco (Pomodoro)
- Padrão **25 min foco / 5 min pausa**, personalizável.
- Sessão **interrompida não conta** para progresso nem moedas.

### 3.5 Economia e decoração
- **1 moeda por minuto focado.**
- **Loja de móveis** (abajur, tapete, estante, pôsteres, luzinhas etc.).
- Itens posicionados em **slots fixos** do quarto (sem arrastar livre no MVP).

### 3.6 Áudio
- **~10 faixas lo-fi** embutidas, licença Pixabay/CC0 (uso comercial permitido, sem atribuição obrigatória).
- **Mixer de ambiente** com ~5 sons (chuva, lareira, café, teclado, pássaros), sliders individuais e **presets** (ex.: "Noite chuvosa", "Café em Lisboa").
- **Player embutido** por link de playlist (YouTube ou Spotify embed), sem login — fase 3.
- Música por IA (Suno/Udio): opção futura, apenas com plano pago que garanta direitos comerciais.
- Todo download de asset é listado (nome, fonte, tamanho, licença) e aprovado pelo dono antes.

### 3.7 Janela / modo widget
- Janela compacta (~400×250), **sem moldura, sempre no topo, arrastável**.
- **Ícone na bandeja do sistema.**
- **Iniciar com o Windows: LIGADO por padrão** (desativável).
- Papel de parede animado: adiado (complexo no Windows).

### 3.8 Estatísticas
- **Calendário de foco** estilo "heatmap" (dias produtivos), totais diários/semanais.

## 4. Fases de entrega

| Fase | Escopo |
|---|---|
| **1 — MVP** | Quarto pixel art, dia/noite, avatar (sentado vs. ações aleatórias), Pomodoro, gato + planta crescendo, músicas lo-fi, mixer de ambiente, widget (sem moldura, topo, bandeja, iniciar com Windows). |
| **2** | Clima real, estações, loja de decoração + moedas, estatísticas (calendário), cachorro desbloqueável. |
| **3** | Player embutido YouTube/Spotify, polimento geral. |
| **4 — Social** | Visitar quarto de amigos, sala de estudo compartilhada (Pomodoro sincronizado), chat. Exigirá backend e contas. |

## 5. Restrições e premissas
- Sem copiar nome, arte, música ou visual de apps existentes do gênero.
- Todos os assets com licença que permita uso comercial (pensando em distribuição futura).
- Sem coleta de dados; tudo local até a fase 4.
- Sem dependências desnecessárias; preferir recursos nativos do navegador/Electron.

## 6. Pontos em aberto conhecidos (para o revisor considerar)
- Paleta de cores e direção de arte exata ainda não definidas.
- Lista final de móveis da loja e preços.
- Comportamento de notificações ao fim do Pomodoro (som? notificação do Windows?).
- Atalhos de teclado globais (ex.: iniciar/pausar Pomodoro).
- Backup/exportação dos dados locais.
- Acessibilidade (tamanho de fonte, modo de alto contraste, redução de movimento).
- Consumo de CPU/GPU com animação contínua (pausar quando minimizado?).
- Atualização automática do app.
