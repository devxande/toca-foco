# Distribuição, Auto-Updater e Assinatura Digital (Windows)

O **Rumm Foco** já vem configurado com `electron-builder` + `electron-updater` via **GitHub Releases**.

---

## 1. Configurar o Auto-Updater (GitHub Releases)

1. Crie um repositório no GitHub (ex.: `seu-usuario/rumm-foco`).
2. Abra o arquivo `package.json` e substitua:
   ```json
   "publish": [
     {
       "provider": "github",
       "owner": "SEU_USUARIO_GITHUB",
       "repo": "rumm-foco"
     }
   ]
   ```
   pelo seu usuário e nome de repositório reais.
3. Gere e publique uma nova versão (lembre de incrementar `"version"` no `package.json`, ex.: `0.2.0`):
   ```powershell
   $env:GH_TOKEN = "ghp_seu_token_com_repo"
   npm.cmd run dist:win:publish
   ```
4. O `electron-builder` envia automaticamente o instalador `.exe`, `.blockmap` e o manifesto `latest.yml` para a Release no GitHub.
5. Os usuários com versões instaladas passam a receber atualizações direto nas **Configurações → Atualizações** (ou automaticamente ao iniciar).

---

## 2. Assinatura Digital de Código (Remover alerta do Windows SmartScreen)

Por padrão, compilamos sem certificado pago (o build continua funcionando normalmente, mas em PCs de terceiros o Windows SmartScreen exibe "Windows protegeu o computador" até ganhar reputação ou ser assinado).

Quando decidir distribuir publicamente:

### Opção A — Certificado Authenticode `.pfx` (OV / EV)
Sem precisar alterar uma linha de código, basta definir as variáveis de ambiente antes do build:
```powershell
$env:WIN_CSC_LINK = "C:\caminho\seu-certificado.pfx"
$env:WIN_CSC_KEY_PASSWORD = "senha_do_certificado"
npm.cmd run dist:win:publish
```

### Opção B — Azure Trusted Signing (recomendado para devs independentes)
Para assinatura em nuvem sem token USB físico:
1. Configure a conta no Azure Trusted Signing (`Code Signing Certificate Profile`).
2. Configure o bloco `azureSignOptions` em `build.win` no `package.json` e defina `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` e `AZURE_CLIENT_SECRET` no ambiente/CI (GitHub Actions).

> **Dica:** Ao passar a publicar builds assinados, remova `"verifyUpdateCodeSignature": false` de `build.win` no `package.json` para validar criptograficamente cada atualização baixada.
