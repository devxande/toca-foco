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
    process.exit(1);
  }

  console.log(`App: ${pkg.name ?? '(unknown)'} v${pkg.version ?? '(unknown)'}`);

  let hasIssues = false;

  const publishEntries = normalizePublishConfig(pkg.build?.publish);
  const githubPublish = publishEntries.find((entry) => entry?.provider === 'github');

  console.log('\n[Publish Config]');
  if (!githubPublish) {
    console.log('- GitHub publish target: MISSING (expected build.publish provider === "github")');
    hasIssues = true;
  } else {
    const owner = typeof githubPublish.owner === 'string' ? githubPublish.owner.trim() : '';
    const repo = typeof githubPublish.repo === 'string' ? githubPublish.repo.trim() : '';
    const releaseType = typeof githubPublish.releaseType === 'string' ? githubPublish.releaseType.trim() : '';
    const isPlaceholderOwner = owner === '' || owner === 'SEU_USUARIO_GITHUB';
    const isReleaseTypeOk = releaseType === 'release';

    console.log(`- provider: ${githubPublish.provider}`);
    console.log(`- owner: ${owner || '(missing)'}${isPlaceholderOwner ? ' [ACTION NEEDED: replace placeholder]' : ''}`);
    console.log(`- repo: ${repo || '(missing)'}`);
    console.log(`- releaseType: ${releaseType || '(default/draft)'}${isReleaseTypeOk ? '' : ' [ACTION NEEDED: set "release"]'}`);

    if (isPlaceholderOwner || !repo || !isReleaseTypeOk) {
      hasIssues = true;
    }
  }

  const verifyUpdateSig = pkg.build?.win?.verifyUpdateCodeSignature;
  const nsisArtifactName = typeof pkg.build?.nsis?.artifactName === 'string' ? pkg.build.nsis.artifactName.trim() : '';
  const isNsisArtifactOk = nsisArtifactName === 'Toca-Foco-Setup.${ext}';
  console.log(`- win.verifyUpdateCodeSignature: ${verifyUpdateSig === undefined ? '(default/true)' : String(verifyUpdateSig)}`);
  console.log(`- nsis.artifactName: ${nsisArtifactName || '(default)'}${isNsisArtifactOk ? '' : ' [ACTION NEEDED: set "Toca-Foco-Setup.${ext}"]'}`);
  if (!isNsisArtifactOk) {
    hasIssues = true;
  }

  const pfxVars = ['WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'];
  const azureVars = [
    'AZURE_TENANT_ID',
    'AZURE_CLIENT_ID',
    'AZURE_CLIENT_SECRET',
    'AZURE_ENDPOINT',
    'AZURE_ACCOUNT_NAME',
    'AZURE_CERT_PROFILE',
    'AZURE_PUBLISHER_NAME',
  ];

  const pfxSet = pfxVars.filter(isSet);
  const pfxMissing = pfxVars.filter((name) => !isSet(name));
  const azureSet = azureVars.filter(isSet);
  const azureMissing = azureVars.filter((name) => !isSet(name));

  const pfxReady = pfxMissing.length === 0;
  const pfxPartial = pfxSet.length > 0 && !pfxReady;
  const azureReady = azureMissing.length === 0;
  const azurePartial = azureSet.length > 0 && !azureReady;

  console.log('\n[Signing Environment]');
  console.log(
    `- Mode A (Authenticode .pfx): ${
      pfxReady
        ? 'CONFIGURED (2/2)'
        : pfxPartial
          ? `PARTIAL (${pfxSet.length}/2 — both WIN_CSC_LINK and WIN_CSC_KEY_PASSWORD required)`
          : 'not configured'
    }`,
  );
  if (pfxPartial) {
    console.log(`  set: ${pfxSet.join(', ')} | missing: ${pfxMissing.join(', ')}`);
    hasIssues = true;
  }

  console.log(
    `- Mode B (Azure Trusted Signing): ${
      azureReady
        ? 'CONFIGURED (7/7)'
        : azurePartial
          ? `PARTIAL (${azureSet.length}/7 — all 7 AZURE_* vars required)`
          : 'not configured'
    }`,
  );
  if (azurePartial) {
    console.log(`  set: ${azureSet.join(', ')} | missing: ${azureMissing.join(', ')}`);
    if (!pfxReady) {
      hasIssues = true;
    }
  }

  let effectiveMode = 'Mode C (Unsigned Beta — Windows SmartScreen warning expected)';
  if (pfxReady) {
    effectiveMode = 'Mode A (Authenticode .pfx)';
  } else if (pfxPartial) {
    effectiveMode = 'INVALID (incomplete Mode A .pfx pair — release workflow will fail)';
  } else if (azureReady) {
    effectiveMode = 'Mode B (Azure Trusted Signing)';
  } else if (azurePartial) {
    effectiveMode = 'INVALID (incomplete Mode B Azure Trusted Signing set — release workflow will fail)';
  }

  console.log(`\n[Effective Mode]\n- ${effectiveMode}`);
  process.exit(hasIssues ? 1 : 0);
}

main();
