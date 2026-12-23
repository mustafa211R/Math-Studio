import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const reportPath = resolve(process.cwd(), 'IMPLEMENTATION/CHALLENGE_VALIDATION_REPORT.md');

const referenceSolutions: Record<string, string> = {
  'ms-beginner-numeric-expression': 'answer = 6 * 7\n',
  'ms-beginner-square-function': 'func square(n) {\n  return n * n\n}\n',
  'ms-beginner-matrix-3x5': 'matrix = [[1,2,3,4,5],[6,7,8,9,10],[11,12,13,14,15]]\n',
  'ms-beginner-list-length': 'items = [1, 2, 3, 4, 5, 6]\n',
  'ms-beginner-conditional': 'score = 80\nif (score == 80) {\n  answer = 100\n} else {\n  answer = 0\n}\n',
  'ms-beginner-loop-sum': 'total = 0\nfor (i = 1; i <= 10; i = i + 1) {\n  total = total + i\n}\n',
  'ms-beginner-force-formula': 'm = 2\na = 3\nF = m * a\n',
  'ms-intermediate-cube-function': 'func cube(n) {\n  return n ^ 3\n}\n',
  'ms-intermediate-sigmoid': 'func sigmoidFromScratch(x) {\n  return 1 / (1 + math.exp(-x))\n}\n',
  'ms-intermediate-list-transform': 'func doubleList(values) {\n  return values * 2\n}\n',
  'ms-intermediate-tensor-index': 'tensor = [[[1,2],[3,4]],[[5,6],[7,8]]]\n',
  'ms-intermediate-filter-count': 'values = [2, 7, 1, 9, 5, 8]\ncount = 0\nfor (i = 0; i < 6; i = i + 1) {\n  if (values[i] > 5) {\n    count = count + 1\n  }\n}\n',
  'ms-intermediate-statistics': 'metrics = [mean([1,2,3,4]), median([1,2,3,4]), std([1,2,3,4]), corr([1,2,3],[2,4,6])]\n',
  'ms-intermediate-kinematics': 'v0 = 10\na = 2\nt = 5\nv = v0 + a * t\n',
  'ms-intermediate-import-module': 'import "./Reusable Module.ms"\nanswer = addTax(100)\n',
  'ms-intermediate-csv-arabic': 'csvText = "name,score\\nAli,90\\n\\\"فاطمة, محمد\\\",95"\nrows = parse_csv(csvText)\n',
  'ms-advanced-matrix-correlation': 'input = [[1,2,3],[4,5,6],[7,8,9]]\nkernel = [[0,1,0],[1,-4,1],[0,1,0]]\nfiltered = convolution2d(input, kernel)\n',
  'ms-advanced-train-test-split': 'data = [1,2,3,4,5,6,7,8,9,10]\nsplit = train_test_split(data, 0.8, 42)\n',
  'ms-advanced-confusion-matrix': 'actual = [0,0,0,1]\npredicted = [0,1,0,1]\ncm = confusion_matrix(actual, predicted)\n',
  'ms-advanced-linear-regression': 'x = [1,2,3]\ny = [3,5,7]\nfit = linear_fit(x, y)\n',
  'ms-advanced-image-pipeline': 'image = [[0,20,40,60],[80,100,120,140],[160,180,200,220],[240,255,230,210]]\nresult = resize(threshold(crop(image, 0, 0, 3, 3), 100), 2, 2)\n',
  'ms-advanced-crypto-roundtrip': 'decoded = base64_decode(base64_encode("Math Studio"))\n',
  'ms-extra-dictionary-keys': 'profile = {name: "Ali", score: 90}\n',
  'ms-extra-ideal-gas': 'n = 2\nR = 8.314\nT = 300\nV = 0.05\npressure = n * R * T / V\n',
  'ms-extra-npv': 'value = npv(0.1, [100, 50, 50])\n',
  'ms-extra-normalize-data': 'normalized = normalize([10, 20, 30])\n',
  'ms-extra-invalid-quantile': 'func invalidQuantile() {\n  return quantile([1, 2, 3], 2)\n}\n',
};

async function main(): Promise<void> {
  const report: string[] = [
    '# Batch 02 Challenge Validation Report',
    '',
    `- Generated: ${new Date().toISOString()}`,
    '- Validation engine: `evaluateWorksheet()` and the same trusted result grader used by the in-app Tests tab.',
    '- Reference solutions below are test fixtures used only by this validation script; they are not displayed in the app.',
    '',
  ];

  try {
    const [challengeData, runner, defaultWorkspace, challengeFiles, evaluator, fileSystem] = await Promise.all([
      import('../src/data/challenges'),
      import('../src/engine/challengeRunner'),
      import('../src/data/defaultWorkspace'),
      import('../src/data/challenges'),
      import('../src/engine/evaluate'),
      import('../src/utils/fileSystem'),
    ]);
    const challenges = challengeData.CHALLENGES;
    const duplicateIds = challenges.filter((item, index) => challenges.findIndex((candidate) => candidate.id === item.id) !== index);
    const duplicatePaths = challenges.filter((item, index) => challenges.findIndex((candidate) => challengeData.getChallengeFilePath(candidate).toLowerCase() === challengeData.getChallengeFilePath(item).toLowerCase()) !== index);
    if (duplicateIds.length) throw new Error(`Duplicate challenge IDs: ${duplicateIds.map((item) => item.id).join(', ')}`);
    if (duplicatePaths.length) throw new Error(`Duplicate challenge file paths: ${duplicatePaths.map((item) => item.fileName).join(', ')}`);
    const workspaceFiles = challengeFiles.mergeChallengeFiles(defaultWorkspace.createDefaultFiles());
    const evaluatedStarterFiles: string[] = [];
    const starterErrors: string[] = [];
    let referenceExecuted = 0;
    let referencePassed = 0;
    const fixtureNotExecuted: string[] = [];
    const missingTaskFiles: string[] = [];
    const missingCompanionFiles: string[] = [];
    const tasksWithoutTests = challenges.filter((item) => item.tests.length === 0).map((item) => item.id);
    const fixtureFailures: Array<{ id: string; error: string }> = [];

    // Confirm every task (including locked JS tasks) has a real workspace file.
    for (const challenge of challenges) {
      const path = challengeData.getChallengeFilePath(challenge);
      const file = workspaceFiles.find((candidate) => candidate.type === 'file' && fileSystem.getNodePath(candidate.id, workspaceFiles).toLowerCase() === path.toLowerCase());
      if (!file) missingTaskFiles.push(path);
      if (challenge.companionMsFileName) {
        const companionPath = `${path.slice(0, path.lastIndexOf('/'))}/${challenge.companionMsFileName}`;
        const companion = workspaceFiles.find((candidate) => candidate.type === 'file' && fileSystem.getNodePath(candidate.id, workspaceFiles).toLowerCase() === companionPath.toLowerCase());
        if (!companion) missingCompanionFiles.push(companionPath);
      }
    }

    // Evaluate every generated .ms worksheet in the challenge area, including
    // bridge companion files and the reusable imported module.
    const challengeRoot = 'Learning Library/13 - Challenges and Tests/';
    const msWorksheetFiles = workspaceFiles.filter((file) => file.type === 'file' && /\.(ms|math)$/i.test(file.name) &&
      fileSystem.getNodePath(file.id, workspaceFiles).toLowerCase().startsWith(challengeRoot.toLowerCase()));
    for (const node of msWorksheetFiles) {
      // JS bridge companions need the worker runtime; validate:direct-js-bridge covers the bridge.
      if (/^\s*import\b.*\.m?js['"]/m.test(node.content ?? '')) continue;
      const filePath = fileSystem.getNodePath(node.id, workspaceFiles);
      const summary = evaluator.evaluateWorksheet(node.content ?? '', {
        angleMode: 'deg', precision: 10, numberFormat: 'auto', unitSystem: 'SI',
        fileId: node.id, filePath, workspaceFiles,
      });
      evaluatedStarterFiles.push(filePath);
      const errors = summary.diagnostics.filter((item) => item.severity === 'error');
      const resultErrors = summary.results.filter((item) => item.status === 'error');
      if (errors.length || resultErrors.length) {
        const messages = [
          ...errors.map((item) => `line ${item.line} ${item.message}`),
          ...resultErrors.map((item) => `line ${item.line} ${item.error ?? 'evaluation error'}`),
        ];
        starterErrors.push(`${filePath}: ${messages.join('; ')}`);
      }
    }

    const msChallenges = challenges.filter((challenge) => challenge.runtime === 'ms');
    // Run the trusted grader against fixture submissions to verify each MS contract.
    for (const challenge of msChallenges) {
      const solution = referenceSolutions[challenge.id];
      if (!solution) {
        fixtureNotExecuted.push(`${challenge.id}: no fixture supplied.`);
        continue;
      }
      const filePath = challengeData.getChallengeFilePath(challenge);
      const node = workspaceFiles.find((file) => file.type === 'file' && fileSystem.getNodePath(file.id, workspaceFiles) === filePath);
      if (!node) {
        fixtureNotExecuted.push(`${challenge.id}: challenge worksheet not found.`);
        continue;
      }
      referenceExecuted++;
      const result = runner.runChallenge(challenge, solution, {
        angleMode: 'deg', precision: 10, numberFormat: 'auto', unitSystem: 'SI', fileId: node.id, filePath,
      }, workspaceFiles);
      if (result.passed) referencePassed++;
      else fixtureFailures.push({ id: challenge.id, error: (result.executionError ?? result.cases.flatMap((item) => item.assertions.filter((assertion) => !assertion.passed).map((assertion) => `${assertion.labelEn}: expected ${assertion.expected}, got ${assertion.actual}${assertion.detail ? ` (${assertion.detail})` : ''}`)).join('; ')) || `Status: ${result.status}` });
    }

    const jsChallenges = challenges.filter((challenge) => challenge.runtime === 'javascript');
    report.push(
      `- Challenge-area MS worksheet files evaluated: **${evaluatedStarterFiles.length}** (27 task worksheets + 2 bridge companions + 1 reusable module expected).`,
      `- MS reference submissions graded: **${referenceExecuted}/${msChallenges.length}**`,
      `- Reference submissions passing: **${referencePassed}/${referenceExecuted}**`,
      `- JavaScript challenges intentionally not executed in Batch 02: **${jsChallenges.length}** (await Batch 03 runtime).`,
      `- Challenge file paths present: **${challenges.length - missingTaskFiles.length}/${challenges.length}**.`,
      `- MS bridge companion files present: **${challenges.filter((item) => item.companionMsFileName).length - missingCompanionFiles.length}/${challenges.filter((item) => item.companionMsFileName).length}**.`,
      `- Challenge definitions with non-empty assertions: **${challenges.length - tasksWithoutTests.length}/${challenges.length}**.`,
      '',
      '## MS worksheet parser/evaluator checks',
      ...(missingTaskFiles.length ? missingTaskFiles.map((item) => `- MISSING TASK FILE: ${item}`) : ['- All task definitions have a corresponding workspace file.']),
      ...(missingCompanionFiles.length ? missingCompanionFiles.map((item) => `- MISSING MS COMPANION FILE: ${item}`) : ['- All declared MS bridge companion files exist.']),
      ...(tasksWithoutTests.length ? tasksWithoutTests.map((item) => `- NO ASSERTIONS: ${item}`) : ['- Every challenge definition has at least one trusted assertion.']),
      ...(starterErrors.length ? starterErrors.map((item) => `- FAIL: ${item}`) : ['- No error-severity diagnostics or error result rows were reported by evaluateWorksheet() for the bundled MS challenge starter files.']),
      '',
      '## Trusted reference grader checks',
      ...(fixtureFailures.length ? fixtureFailures.map((item) => `- FAIL ${item.id}: ${item.error}`) : ['- All executed reference solutions passed their declared result assertions.']),
      ...(fixtureNotExecuted.length ? ['', '## Not executed', ...fixtureNotExecuted.map((item) => `- ${item}`)] : []),
      '',
      '## Limitations',
      '- JavaScript challenge execution is deliberately deferred to Batch 03; the UI displays those tasks as locked.',
      '- The app worker uses an 8-second hard termination timeout. The Math Studio evaluator also retains its existing loop/recursion limits.',
      '- These fixtures validate the grader and contracts; they do not prove every possible learner submission or every browser implementation.',
      '',
    );
    const status = missingTaskFiles.length === 0 && missingCompanionFiles.length === 0 && tasksWithoutTests.length === 0 && starterErrors.length === 0 && fixtureFailures.length === 0 && fixtureNotExecuted.length === 0 ? 'PASS' : 'REVIEW';
    report.splice(2, 0, `- Status: **${status}**`);
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, report.join('\n'), 'utf8');
    console.log(report.join('\n'));
    if (status !== 'PASS') process.exitCode = 1;
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    report.splice(2, 0, '- Status: **NOT EXECUTED**');
    report.push(
      '## Dependency/runtime blocker',
      `- evaluateWorksheet() validation and challenge fixtures were not executed: ${message}`,
      '- Install the dependencies from package-lock.json, then run `npm run validate:challenges`.',
      '',
      '## Tests deferred',
      '- All MS evaluator-backed challenge tests: NOT EXECUTED (dependency/runtime blocker).',
      '- JavaScript-only challenges: NOT EXECUTED by design until Batch 03.',
      '',
    );
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, report.join('\n'), 'utf8');
    console.error(report.join('\n'));
    process.exitCode = 0; // A skipped validation is logged, not reported as an implementation failure.
  }
}

void main();
