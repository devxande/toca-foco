# Distribuição, Auto-Updater e Assinatura Digital (Windows)

O **Toca Foco** já vem configurado com `electron-builder` + `electron-updater` via **GitHub Releases** e automação via GitHub Actions (`.github/workflows/release.yml`).

---

## 1. Configurar o Auto-Updater (GitHub Releases — `DevXande/toca-foco`)

1. No `package.json`, garanta que `build.publish` aponta para o repositório real no GitHub:
   ```json
   "publish": [
     {
       "provider": "github",
       "owner": "DevXande",
       "repo": "toca-foco"
     }
   ]
   ```
2. Antes de publicar uma nova versão, incremente `"version"` no `package.json` (ex.: `"0.2.0"`), faça commit das alterações e publique a tag no GitHub para disparar o workflow `.github/workflows/release.yml`:
   ```powershell
   git tag v0.2.0
   git push origin v0.2.0
   ```
   *(Também é possível disparar manualmente pela aba **Actions → Release (Windows) → Run workflow** via `workflow_dispatch`.)*
3. **Publicação local manual (opcional):** caso precise publicar direto da sua máquina Windows:
   ```powershell
   $env:GH_TOKEN = "ghp_seu_token_com_repo"
   npm.cmd run dist:win:publish
   ```
4. O `electron-builder` envia automaticamente o instalador `.exe`, `.blockmap` e o manifesto `latest.yml` para a Release no GitHub.
5. Os usuários com versões instaladas passam a receber atualizações direto nas **Configurações → Atualizações** (ou automaticamente ao iniciar).

---

## 2. Assinatura Digital de Código (Remover alerta do Windows SmartScreen)

Por padrão (**Modo C — Beta Não Assinado**), quando nenhum segredo de assinatura está configurado no GitHub, o workflow compila e publica com `-c.win.verifyUpdateCodeSignature=false` e exibe um aviso no resumo da execução. Em PCs de terceiros, o Windows SmartScreen pode exibir *"O Windows protegeu o computador"* até o binário ganhar reputação ou ser assinado.

Para publicar builds assinados via GitHub Actions, configure os segredos em **Settings → Secrets and variables → Actions → Repository secrets**:

### Segredos do GitHub Actions por Modo

| Modo | Secret no GitHub | Obrigatório | Descrição |
| --- | --- | --- | --- |
| **Modo A** (`.pfx` Authenticode) | `WIN_CSC_LINK` | Sim | Conteúdo Base64 do arquivo `.pfx` (ou caminho/URL do certificado) |
| **Modo A** (`.pfx` Authenticode) | `WIN_CSC_KEY_PASSWORD` | Sim | Senha do certificado `.pfx` |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_TENANT_ID` | Sim | Directory (tenant) ID do Microsoft Entra ID |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CLIENT_ID` | Sim | Application (client) ID do Service Principal / App Registration |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CLIENT_SECRET` | Sim | Client secret do App Registration com permissão de assinatura |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_ENDPOINT` | Sim | Endpoint da conta Azure Trusted Signing (ex.: `https://eus.codesigning.azure.net`) |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_ACCOUNT_NAME` | Sim | Nome da conta no Azure Trusted Signing (`codeSigningAccountName`) |
| **Modo B** (Azure Trusted Signing — **recomendado**) | `AZURE_CERT_PROFILE` | Sim | Nome do perfil de certificado (`certificateProfileName`) |

> **Recomendação:** Use o **Modo B (Azure Trusted Signing)** para distribuir publicamente sem token USB físico e eliminar os alertas do **Windows SmartScreen**. Se `WIN_CSC_LINK` estiver definido, o workflow prioriza o **Modo A**; caso contrário, usa o **Modo B** se os segredos do Azure estiverem presentes; senão, executa o **Modo C** (beta não assinado).

### Uso local (PowerShell)

#### Opção A — Certificado Authenticode `.pfx` (OV / EV)
```powershell
$env:WIN_CSC_LINK = "C:\caminho\seu-certificado.pfx"
$env:WIN_CSC_KEY_PASSWORD = "senha_do_certificado"
npm.cmd run dist:win:publish
```

#### Opção B — Azure Trusted Signing
Defina `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` no ambiente e passe os parâmetros `azureSignOptions` (`endpoint`, `certificateProfileName`, `codeSigningAccountName`) via `package.json` ou argumentos `-c.win.azureSignOptions.*` do `electron-builder`.

---

## 3. Verificação pré-release e `verifyUpdateCodeSignature`

- **`verifyUpdateCodeSignature: false` no `package.json`**:
  - Mantenha `"verifyUpdateCodeSignature": false` em `build.win` enquanto distribuir builds **não assinados** (Modo C), para que o `electron-updater` consiga aplicar atualizações sem certificado.
  - Assim que passar a publicar builds **assinados** (Modo A ou Modo B), **remova** `"verifyUpdateCodeSignature": false` (ou defina como `true`) em `package.json` para que o auto-updater valide criptograficamente cada atualização baixada. *(No CI, `.github/workflows/release.yml` também força `-c.win.verifyUpdateCodeSignature=true` nos Modos A e B e `false` no Modo C.)*
- **Verificação rápida antes da release**:
  Execute:
  ```powershell
  npm run check:signing
  ```
  Esse comando inspeciona `build.publish` no `package.json` e verifica quais variáveis de ambiente de assinatura estão configuradas (sem exibir valores secretos).
