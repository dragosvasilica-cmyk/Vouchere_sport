const { spawn } = require('node:child_process');
const path = require('node:path');

const scripts = [
  'flow_step14_e2e.js',
  'flow_step15_beneficiary_wizard_e2e.js',
  'flow_step16_full_api_e2e.js',
  'flow_step17b_commission_e2e.js',
];

function runScript(scriptName) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, scriptName);
    const startedAt = Date.now();

    const child = spawn(process.execPath, [scriptPath], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text);
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });

    child.on('error', reject);
    child.on('close', (code) => {
      const durationMs = Date.now() - startedAt;
      if (code === 0) {
        resolve({ scriptName, durationMs, stdout });
        return;
      }
      reject(
        new Error(
          `Script failed (${scriptName}) with code ${code} after ${durationMs}ms.\n${stderr || stdout}`,
        ),
      );
    });
  });
}

async function run() {
  const summary = [];
  const startedAt = Date.now();

  for (const scriptName of scripts) {
    const result = await runScript(scriptName);
    summary.push({
      script: scriptName,
      durationMs: result.durationMs,
    });
  }

  const totalDurationMs = Date.now() - startedAt;
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        totalDurationMs,
        summary,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
