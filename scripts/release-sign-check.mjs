import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const packageJsonPath = path.join(rootDir, 'package.json');

function isSet(envName) {
  const value = process.env[envName];
  return typeof value === 'string' && value.trim().length > 0;
}

function readPackageJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    console.log(`[error] Unable to read/parse package.json: ${error.message}`);
    return null;
  }
}

function normalizePublishConfig(publish) {
  if (Array.isArray(publish)) return publish;
  if (publish && typeof publish === 'object') return [publish];
  return [];
}

function main() {
  console.log('=== Toca Foco Release & Signing Check ===');

  const pkg = readPackageJson(packageJsonPath);
  if (!pkg) {
    process.exit(0);
  }

  console.log(`App: ${pkg.name ?? '(unknown)'} v${pkg.version ?? '(unknown)'}`);

  const publishEntries = normalizePublishConfig(pkg.build?.publish);
  const githubPublish = publishEntries.find((entry) => entry?.provider === 'github');

  console.log('\n[Publish Config]');
  if (!githubPublish) {
    console.log('- GitHub publish target: MISSING (expected build.publish provider === "github")');
  } else {
    const owner = typeof githubPublish.owner === 'string' ? githubPublish.owner.trim() : '';
    const repo = typeof githubPublish.repo === 'string' ? githubPublish.repo.trim() : '';
    const isPlaceholderOwner = owner === '' || owner === 'SEU_USUARIO_GITHUB';

    console.log(`- provider: ${githubPublish.provider}`);
    console.log(`- owner: ${owner || '(missing)'}${isPlaceholderOwner ? ' [ACTION NEEDED: replace placeholder]' : ''}`);
    console.log(`- repo: ${repo || '(missing)'}`);
  }

  const verifyUpdateSig = pkg.build?.win?.verifyUpdateCodeSignature;
  console.log(`- win.verifyUpdateCodeSignature: ${verifyUpdateSig === undefined ? '(default/true)' : String(verifyUpdateSig)}`);

  const pfxVars = ['WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'];
  const azureVars = [
    'AZURE_TENANT_ID',
    'AZURE_CLIENT_ID',
    'AZURE_CLIENT_SECRET',
    'AZURE_ENDPOINT',
    'AZURE_ACCOUNT_NAME',
    'AZURE_CERT_PROFILE',
  ];

  const pfxSet = pfxVars.filter(isSet);
  const pfxMissing = pfxVars.filter((name) => !isSet(name));
  const azureSet = azureVars.filter(isSet);
  const azureMissing = azureVars.filter((name) => !isSet(name));

  const pfxReady = pfxMissing.length === 0;
  const azureReady = azureMissing.length === 0;

  console.log('\n[Signing Environment]');
  console.log(`- Mode A (Authenticode .pfx): ${pfxReady ? 'CONFIGURED' : pfxSet.length > 0 ? 'PARTIAL' : 'not configured'}`);
  if (!pfxReady && pfxSet.length > 0) {
    console.log(`  set: ${pfxSet.join(', ')} | missing: ${pfxMissing.join(', ')}`);
  }

  console.log(`- Mode B (Azure Trusted Signing): ${azureReady ? 'CONFIGURED' : azureSet.length > 0 ? 'PARTIAL' : 'not configured'}`);
  if (!azureReady && azureSet.length > 0) {
    console.log(`  set: ${azureSet.join(', ')} | missing: ${azureMissing.join(', ')}`);
  }

  let effectiveMode = 'Mode C (Unsigned Beta — Windows SmartScreen warning expected)';
  if (pfxReady) {
    effectiveMode = 'Mode A (Authenticode .pfx)';
  } else if (azureReady) {
    effectiveMode = 'Mode B (Azure Trusted Signing)';
  }

  console.log(`\n[Effective Mode]\n- ${effectiveMode}`);
  process.exit(0);
}

main();
