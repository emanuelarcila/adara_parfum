import { existsSync, readdirSync, rmSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { buildSync } from 'esbuild';

const ROOT = process.cwd();
const TMP_DIR = mkdtempSync(join(tmpdir(), 'adara-tests-'));

function collectTestFiles() {
  const dirs = [
    join(ROOT, 'src', 'services', '__tests__'),
    join(ROOT, 'src', 'engine', 'adaptive', '__tests__'),
    join(ROOT, 'src', 'components', 'store', 'showroom', '__tests__')
  ];
  const files = [];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (entry.endsWith('.test.ts')) {
        files.push(join(dir, entry));
      }
    }
  }
  files.push(join(ROOT, 'scripts', 'test-catalog-resilience.ts'));
  return files.sort();
}

const testFiles = collectTestFiles();
let passedSuites = 0;
let failedSuites = 0;

console.log(`ADARA PARFUM — Ejecutando ${testFiles.length} suites de pruebas...\n`);

try {
  for (let i = 0; i < testFiles.length; i++) {
    const file = testFiles[i];
    const relPath = file.replace(`${ROOT}/`, '');
    const outFile = join(TMP_DIR, `suite-${i}.mjs`);

    try {
      buildSync({
        entryPoints: [resolve(file)],
        outfile: outFile,
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node20',
        banner: {
          js: "import { createRequire as __adaraCreateRequire } from 'node:module'; const require = __adaraCreateRequire(import.meta.url);"
        },
        logLevel: 'silent'
      });

      execFileSync(process.execPath, [outFile], { stdio: 'inherit' });
      passedSuites++;
    } catch {
      failedSuites++;
      console.error(`\n❌ Falló la suite: ${relPath}\n`);
    }
  }
} finally {
  rmSync(TMP_DIR, { recursive: true, force: true });
}

console.log('================================================================');
console.log(`SUITES TOTALES: ${testFiles.length} | EXITOSAS: ${passedSuites} | FALLIDAS: ${failedSuites}`);
console.log('================================================================');

if (failedSuites > 0) {
  process.exit(1);
}
