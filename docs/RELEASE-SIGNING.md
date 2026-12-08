# Distribuição, Auto-Updater e Assinatura Digital (Windows)

O **Toca Foco** já vem configurado com `electron-builder` + `electron-updater` via **GitHub Releases** e automação via GitHub Actions (`.github/workflows/release.yml`).

---

## 1. Configurar o Auto-Updater (GitHub Releases — `devxande/toca-foco`)

1. No `package.json`, garanta que `build.publish` aponta para o repositório real no GitHub com `"releaseType": "release"` (para que a release seja publicada imediatamente e fique visível ao `electron-updater`, em vez de permanecer como rascunho) e que `build.nsis.artifactName` está definido como `"Toca-Foco-Setup.${ext}"`:
   ```json
   "publish": [
     {
       "provider": "github",
       "owner": "devxande",
       "repo": "toca-foco",
       "releaseType": "release"
     }
   ],
   "nsis": {
     "artifactName": "Toca-Foco-Setup.${ext}"
   }
   ```
2. Antes de publicar uma nova versão, incremente `"version"` no `package.json` (ex.: `"0.3.2"`), faça commit das alterações e publique a tag no GitHub para disparar o workflow `.github/workflows/release.yml` (desde a `v0.3.0`, o workflow dispara exclusivamente por tag `v*.*.*` e valida que a tag coincide exatamente com `"version"` no `package.json`):
   ```powershell
   git tag v0.3.2
   git push origin v0.3.2
   ```
3. **Publicação local manual (opcional):** caso precise publicar direto da sua máquina Windows:
   ```powershell
   $env:GH_TOKEN = "ghp_seu_token_com_repo"
   npm.cmd run dist:win:publish
   ```
4. O `electron-builder` envia automaticamente o instalador `Toca-Foco-Setup.exe`, o executável portátil `Toca-Foco-Portable.exe`, `.blockmap` e o manifesto `latest.yml` para a Release no GitHub.
5. Os usuários com versões instaladas (`Toca-Foco-Setup.exe`) passam a receber atualizações direto nas **Configurações → Atualizações** (ou automaticamente ao iniciar). *(Nota: a versão portátil `Toca-Foco-Portable.exe` detecta execução portátil e desativa o auto-updater automático.)*

---

## 2. Assinatura Digital de Código (Remover alerta do Windows SmartScreen)

Por padrão (**Modo C — Beta Não Assinado**), quando nenhum segredo de assinatura está configurado no GitHub, o workflow compila e publica com `-c.win.verifyUpdateCodeSignature=false` e exibe um aviso no resumo da execução. Em PCs de terceiros, o Windows SmartScreen pode exibir *"O Windows protegeu o computador"* até o binário ganhar reputação ou ser assinado.

Para publicar builds assinados via GitHub Actions, configure os segredos em **Settings → Secrets and variables → Actions → Repository secrets**:

### Segredos do GitHub Actions por Modo

| Modo | Secret no GitHub | Obrigatório | Descrição |
| --- | --- | --- | --- |
| **Modo A** (`.pfx` Authenticode) | `WIN_CSC_LINK` | Sim (par completo) | Conteúdo Base64 do arquivo `.pfx` (ou caminho/URL do certificado) |
| **Modo A** (`.pfx` Authenticode) | `WIN_CSC_KEY_PASSWORD` | Sim (par completo) | Senha do certificado `.pfx` |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_TENANT_ID` | Sim (todos os 7) | Directory (tenant) ID do Microsoft Entra ID |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CLIENT_ID` | Sim (todos os 7) | Application (client) ID do Service Principal / App Registration |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CLIENT_SECRET` | Sim (todos os 7) | Client secret do App Registration com permissão de assinatura |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_ENDPOINT` | Sim (todos os 7) | Endpoint da conta Azure Trusted Signing (ex.: `https://eus.codesigning.azure.net`) |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_ACCOUNT_NAME` | Sim (todos os 7) | Nome da conta no Azure Trusted Signing (`codeSigningAccountName`) |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CERT_PROFILE` | Sim (todos os 7) | Nome do perfil de certificado (`certificateProfileName`) |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_PUBLISHER_NAME` | Sim (todos os 7) | Nome exato do publicador/Subject (`publisherName`, ex.: `CN=Sua Empresa, O=Sua Empresa, C=BR`) |

> **Recomendação:** Use o **Modo B (Azure Trusted Signing)** para distribuir publicamente sem token USB físico e eliminar os alertas do **Windows SmartScreen**.
>
> **Validação estrita de pares/conjuntos:** No CI (`.github/workflows/release.yml`), o **Modo A** exige que **ambos** `WIN_CSC_LINK` e `WIN_CSC_KEY_PASSWORD` estejam preenchidos — se apenas um for fornecido, o workflow falha com erro (`exit 1`) em vez de publicar um build sem assinatura. Da mesma forma, o **Modo B** exige todos os **7** segredos `AZURE_*` (incluindo `AZURE_PUBLISHER_NAME`). Somente quando **nenhum** segredo de assinatura está configurado é que o workflow entra no **Modo C** (beta não assinado).

> **AVISO CRÍTICO — Nunca troque o Publisher / Certificado após a primeira release assinada:**
> Quando `verifyUpdateCodeSignature` está ativo (`true`), o `electron-updater` exige que o campo `publisherName` / Subject do certificado Authenticode da nova versão corresponda exatamente ao certificado usado na versão já instalada no computador do usuário. **Se você trocar de publicador** (por exemplo, migrar de um `.pfx` de um titular para Azure Trusted Signing com outro `AZURE_PUBLISHER_NAME`, ou alterar a razão social/Subject do certificado após a primeira release assinada), todas as instalações existentes irão **rejeitar as atualizações automáticas** com falha de verificação de assinatura, exigindo reinstalação manual via `Toca-Foco-Setup.exe`. Defina o publicador definitivo antes da primeira release assinada.

### Passo a passo rápido — Ativando o Azure Trusted Signing (SmartScreen)

1. No portal Azure, crie uma conta **Trusted Signing** (Artifact Signing) na mesma região do endpoint escolhido (ex.: `https://eus.codesigning.azure.net`).
2. Conclua a **Identity Validation** (pessoa física ou jurídica / empresa) exigida pela Microsoft.
3. Dentro da conta Trusted Signing, crie um **Certificate Profile** do tipo **Public Trust** e anote o `publisherName` exato exibido no perfil (ex.: `CN=..., O=..., C=BR`).
4. No **Microsoft Entra ID**, crie um **App Registration** + **Client Secret** e atribua a esse aplicativo o papel **Trusted Signing Certificate Profile Signer** no recurso Trusted Signing.
5. Cadastre os **7 segredos** (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_ENDPOINT`, `AZURE_ACCOUNT_NAME`, `AZURE_CERT_PROFILE`, `AZURE_PUBLISHER_NAME`) em **Settings → Secrets and variables → Actions** do repositório e publique uma nova tag `vX.Y.Z`. O [release.yml](../.github/workflows/release.yml) detecta os 7 segredos automaticamente e habilita `verifyUpdateCodeSignature=true`.

### Uso local (PowerShell)

#### Opção A — Certificado Authenticode `.pfx` (OV / EV)
```powershell
$env:WIN_CSC_LINK = "C:\caminho\seu-certificado.pfx"
$env:WIN_CSC_KEY_PASSWORD = "senha_do_certificado"
npm.cmd run dist:win:publish
```

#### Opção B — Azure Trusted Signing
Defina `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` no ambiente e passe os parâmetros `azureSignOptions` (`endpoint`, `certificateProfileName`, `codeSigningAccountName`, `publisherName`) via `package.json` ou argumentos `-c.win.azureSignOptions.*` do `electron-builder`:
```powershell
npx electron-builder --win --publish always `
  "-c.win.azureSignOptions.endpoint=$env:AZURE_ENDPOINT" `
  "-c.win.azureSignOptions.certificateProfileName=$env:AZURE_CERT_PROFILE" `
  "-c.win.azureSignOptions.codeSigningAccountName=$env:AZURE_ACCOUNT_NAME" `
  "-c.win.azureSignOptions.publisherName=$env:AZURE_PUBLISHER_NAME"
```

---

## 3. Verificação pré-release e `verifyUpdateCodeSignature`

- **`verifyUpdateCodeSignature: false` no `package.json`**:
  - Mantenha `"verifyUpdateCodeSignature": false` em `build.win` enquanto distribuir builds **não assinados** (Modo C), para que o `electron-updater` consiga aplicar atualizações sem certificado.
  - Assim que passar a publicar builds **assinados** (Modo A ou Modo B), **remova** `"verifyUpdateCodeSignature": false` (ou defina como `true`) em `package.json` para que o auto-updater valide criptograficamente cada atualização baixada. *(No CI, `.github/workflows/release.yml` também força `-c.win.verifyUpdateCodeSignature=true` nos Modos A e B e `false` no Modo C.)*
- **Verificação rápida antes da release**:
  Execute:
  ```powershell
  npm.cmd run check:signing
  ```
  Esse comando inspeciona `build.publish` (incluindo `releaseType: "release"`), `build.nsis.artifactName` (`Toca-Foco-Setup.${ext}`) e valida se as variáveis de ambiente de assinatura estão completas (par completo do Modo A ou todos os 7 segredos do Modo B, incluindo `AZURE_PUBLISHER_NAME`, sem exibir valores secretos).
