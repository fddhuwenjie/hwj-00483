const fs = require('fs');
const path = require('path');
const { create } = require('xmlbuilder2');

function generateJUnitXML(results, options = {}) {
  const root = create({ version: '1.0', encoding: 'UTF-8' })
    .ele('testsuites', {
      name: options.suiteName || 'API Contract Tests',
      tests: results.totalTests,
      failures: results.failed,
      errors: 0,
      skipped: results.skipped,
      time: (results.duration / 1000).toFixed(3)
    });

  const testSuites = {};
  
  for (const testResult of results.testResults) {
    const tag = testResult.endpoint.tags && testResult.endpoint.tags.length > 0 
      ? testResult.endpoint.tags[0] 
      : 'default';
    
    if (!testSuites[tag]) {
      testSuites[tag] = {
        tests: 0,
        failures: 0,
        skipped: 0,
        time: 0,
        cases: []
      };
    }
    
    testSuites[tag].tests++;
    if (testResult.status === 'fail') {
      testSuites[tag].failures++;
    }
    if (testResult.status === 'skipped') {
      testSuites[tag].skipped++;
    }
    testSuites[tag].time += testResult.duration;
    testSuites[tag].cases.push(testResult);
  }

  for (const [suiteName, suiteData] of Object.entries(testSuites)) {
    const testSuite = root.ele('testsuite', {
      name: suiteName,
      tests: suiteData.tests,
      failures: suiteData.failures,
      errors: 0,
      skipped: suiteData.skipped,
      time: (suiteData.time / 1000).toFixed(3),
      timestamp: new Date(results.startTime).toISOString()
    });

    for (const testCase of suiteData.cases) {
      const tc = testSuite.ele('testcase', {
        classname: `${testCase.endpoint.method} ${testCase.endpoint.path}`,
        name: testCase.description,
        time: (testCase.duration / 1000).toFixed(3)
      });

      if (testCase.status === 'fail') {
        for (const error of testCase.errors) {
          tc.ele('failure', {
            type: error.type || 'assertion_failed',
            message: error.message || 'Test failed'
          }).txt(formatErrorMessage(error));
        }
      }

      if (testCase.status === 'skipped') {
        tc.ele('skipped').txt('Dry run - test not executed');
      }

      if (testCase.request) {
        const systemOut = tc.ele('system-out');
        systemOut.txt(`Request: ${JSON.stringify(testCase.request, null, 2)}`);
      }

      if (testCase.response) {
        const systemErr = tc.ele('system-err');
        systemErr.txt(`Response Status: ${testCase.response.status}\nResponse Body: ${JSON.stringify(testCase.response.data, null, 2)}`);
      }
    }
  }

  return root.end({ prettyPrint: true });
}

function formatErrorMessage(error) {
  let msg = error.message || 'Unknown error';
  if (error.path) {
    msg += `\nPath: ${error.path}`;
  }
  if (error.expected !== undefined) {
    msg += `\nExpected: ${JSON.stringify(error.expected)}`;
  }
  if (error.actual !== undefined) {
    msg += `\nActual: ${JSON.stringify(error.actual)}`;
  }
  if (error.details && typeof error.details === 'string') {
    msg += `\nDetails: ${error.details}`;
  }
  return msg;
}

function generateMarkdownReport(results, options = {}) {
  const lines = [];
  
  lines.push('# API Contract Test Report');
  lines.push('');
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push(`**API:** ${results.apiInfo?.title || 'Unknown'} (${results.apiInfo?.version || 'N/A'})`);
  lines.push(`**Base URL:** ${results.baseUrl}`);
  lines.push(`**Duration:** ${formatDuration(results.duration)}`);
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('|--------|-------|');
  lines.push(`| Total Endpoints | ${results.totalEndpoints} |`);
  lines.push(`| Tested Endpoints | ${results.endpointCoverage?.tested || 0} (${calculatePercentage(results.endpointCoverage?.tested || 0, results.totalEndpoints)}%) |`);
  lines.push(`| Total Tests | ${results.totalTests} |`);
  lines.push(`| ✅ Passed | ${results.passed} |`);
  lines.push(`| ❌ Failed | ${results.failed} |`);
  lines.push(`| ⏭️ Skipped | ${results.skipped} |`);
  lines.push(`| **Pass Rate** | **${calculatePercentage(results.passed, results.totalTests)}%** |`);
  lines.push('');

  lines.push('## Endpoint Coverage');
  lines.push('');
  lines.push(`| Status | Method | Path | Tests | Passed | Failed |`);
  lines.push('|--------|--------|------|-------|--------|--------|');
  
  for (const ep of results.endpointCoverage?.details || []) {
    const statusIcon = ep.status === 'pass' ? '✅' : '❌';
    lines.push(`| ${statusIcon} | ${ep.method} | \`${ep.path}\` | ${ep.testsTotal} | ${ep.testsPassed} | ${ep.testsFailed} |`);
  }
  lines.push('');

  if (results.endpointCoverage?.notTested?.length > 0) {
    lines.push('### Endpoints Not Tested');
    lines.push('');
    for (const ep of results.endpointCoverage.notTested) {
      lines.push(`- ${ep.method} \`${ep.path}\` (${ep.operationId || 'N/A'})`);
    }
    lines.push('');
  }

  lines.push('## Test Results');
  lines.push('');

  const passedTests = results.testResults.filter(t => t.status === 'pass');
  const failedTests = results.testResults.filter(t => t.status === 'fail');
  const skippedTests = results.testResults.filter(t => t.status === 'skipped');

  if (failedTests.length > 0) {
    lines.push('### ❌ Failed Tests');
    lines.push('');
    for (const test of failedTests) {
      lines.push(`#### ${test.description}`);
      lines.push(`- **Endpoint:** ${test.endpoint.method} \`${test.endpoint.path}\``);
      lines.push(`- **Type:** ${test.type}`);
      lines.push(`- **Duration:** ${formatDuration(test.duration)}`);
      lines.push(`- **Expected Status:** ${test.expectedStatus}`);
      lines.push(`- **Actual Status:** ${test.actualStatus}`);
      lines.push('');
      lines.push('**Errors:**');
      for (const error of test.errors) {
        lines.push(`1. **${error.type}:** ${error.message}`);
        if (error.path) lines.push(`   - Path: \`${error.path}\``);
        if (error.expected !== undefined) lines.push(`   - Expected: \`${JSON.stringify(error.expected)}\``);
        if (error.actual !== undefined) lines.push(`   - Actual: \`${JSON.stringify(error.actual)}\``);
      }
      lines.push('');
      lines.push('<details>');
      lines.push('<summary>Show Request/Response</summary>');
      lines.push('');
      lines.push('**Request:**');
      lines.push('```json');
      lines.push(JSON.stringify(test.request, null, 2));
      lines.push('```');
      lines.push('');
      lines.push('**Response:**');
      lines.push('```json');
      lines.push(JSON.stringify(test.response?.data || null, null, 2));
      lines.push('```');
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }
  }

  if (passedTests.length > 0) {
    lines.push('### ✅ Passed Tests');
    lines.push('');
    for (const test of passedTests) {
      const statusMatch = test.expectedStatus === test.actualStatus ? '✅' : '⚠️';
      lines.push(`- ${statusMatch} **${test.description}** (${formatDuration(test.duration)})`);
    }
    lines.push('');
  }

  if (skippedTests.length > 0) {
    lines.push('### ⏭️ Skipped Tests');
    lines.push('');
    for (const test of skippedTests) {
      lines.push(`- **${test.description}**`);
    }
    lines.push('');
  }

  lines.push('## Schema Validation Details');
  lines.push('');
  lines.push('### Failed Schema Validations');
  lines.push('');

  const schemaFailures = results.testResults.filter(
    t => t.schemaValidation && !t.schemaValidation.passed && t.schemaValidation.errors.length > 0
  );

  if (schemaFailures.length === 0) {
    lines.push('*No schema validation failures*');
  } else {
    for (const test of schemaFailures) {
      lines.push(`#### ${test.description}`);
      for (const error of test.schemaValidation.errors) {
        lines.push(`- **Path:** \`${error.instancePath || '/'}\``);
        lines.push(`  **Issue:** ${error.message}`);
        lines.push(`  **Keyword:** \`${error.keyword}\``);
        if (error.params) {
          lines.push(`  **Params:** \`${JSON.stringify(error.params)}\``);
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

function generateConsoleReport(results, options = {}) {
  const lines = [];
  const width = 80;
  const separator = '═'.repeat(width);
  const thinSeparator = '─'.repeat(width);

  lines.push('');
  lines.push(separator);
  lines.push(centerText(' API CONTRACT TEST RESULTS ', width, '═'));
  lines.push(separator);
  lines.push('');

  lines.push(`API: ${results.apiInfo?.title || 'Unknown'} v${results.apiInfo?.version || 'N/A'}`);
  lines.push(`Base URL: ${results.baseUrl}`);
  lines.push(`Duration: ${formatDuration(results.duration)}`);
  lines.push('');
  lines.push(thinSeparator);
  lines.push('');

  const passRate = calculatePercentage(results.passed, results.totalTests);
  const statusColor = passRate >= 80 ? '\x1b[32m' : passRate >= 50 ? '\x1b[33m' : '\x1b[31m';
  const resetColor = '\x1b[0m';

  lines.push('📊 SUMMARY');
  lines.push('');
  lines.push(`  Total Endpoints: ${results.totalEndpoints}`);
  lines.push(`  Tested Endpoints: ${results.endpointCoverage?.tested || 0} / ${results.totalEndpoints} (${calculatePercentage(results.endpointCoverage?.tested || 0, results.totalEndpoints)}%)`);
  lines.push(`  Total Tests: ${results.totalTests}`);
  lines.push(`  ✅ Passed: ${results.passed}`);
  lines.push(`  ❌ Failed: ${results.failed}`);
  lines.push(`  ⏭️ Skipped: ${results.skipped}`);
  lines.push(`  ${statusColor}📈 Pass Rate: ${passRate}%${resetColor}`);
  lines.push('');

  lines.push('📋 ENDPOINT STATUS');
  lines.push('');
  
  for (const ep of results.endpointCoverage?.details || []) {
    const statusIcon = ep.status === 'pass' ? '✅' : '❌';
    const methodPad = ep.method.padEnd(7);
    const passFail = `${ep.testsPassed}/${ep.testsTotal}`.padStart(7);
    lines.push(`  ${statusIcon} ${methodPad} ${ep.path.padEnd(30)} [${passFail}]`);
  }
  lines.push('');

  const failedTests = results.testResults.filter(t => t.status === 'fail');
  if (failedTests.length > 0) {
    lines.push(thinSeparator);
    lines.push('');
    lines.push('❌ FAILED TESTS');
    lines.push('');

    for (let i = 0; i < Math.min(failedTests.length, 10); i++) {
      const test = failedTests[i];
      lines.push(`  ${i + 1}. ${test.description}`);
      lines.push(`     ${test.endpoint.method} ${test.endpoint.path}`);
      for (const error of test.errors.slice(0, 2)) {
        lines.push(`        • ${error.message}`);
      }
      lines.push('');
    }

    if (failedTests.length > 10) {
      lines.push(`  ... and ${failedTests.length - 10} more failures`);
      lines.push('');
    }
  }

  lines.push(separator);
  
  if (results.failed === 0 && results.skipped === 0) {
    lines.push(centerText('🎉 ALL TESTS PASSED! ', width, ' '));
  } else if (results.failed === 0) {
    lines.push(centerText('✅ ALL EXECUTED TESTS PASSED ', width, ' '));
  } else {
    lines.push(centerText(` ${results.failed} TEST(S) FAILED `, width, ' '));
  }
  lines.push(separator);
  lines.push('');

  return lines.join('\n');
}

function centerText(text, width, char = ' ') {
  const padLeft = Math.floor((width - text.length) / 2);
  const padRight = width - text.length - padLeft;
  return char.repeat(padLeft) + text + char.repeat(padRight);
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(2);
  return `${minutes}m ${seconds}s`;
}

function calculatePercentage(part, total) {
  if (total === 0) return 0;
  return Math.round((part / total) * 100 * 100) / 100;
}

function writeReports(results, outputDir, options = {}) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  
  const reports = [];

  if (options.junit !== false) {
    const junitContent = generateJUnitXML(results, options);
    const junitPath = path.join(outputDir, `test-results-${timestamp}.xml`);
    fs.writeFileSync(junitPath, junitContent);
    reports.push({ type: 'junit', path: junitPath });
  }

  if (options.markdown !== false) {
    const mdContent = generateMarkdownReport(results, options);
    const mdPath = path.join(outputDir, `test-report-${timestamp}.md`);
    fs.writeFileSync(mdPath, mdContent);
    reports.push({ type: 'markdown', path: mdPath });
  }

  if (options.json !== false) {
    const jsonContent = JSON.stringify(results, null, 2);
    const jsonPath = path.join(outputDir, `test-results-${timestamp}.json`);
    fs.writeFileSync(jsonPath, jsonContent);
    reports.push({ type: 'json', path: jsonPath });
  }

  return reports;
}

function saveTestSuite(testSuite, outputDir, options = {}) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(outputDir, `test-suite-${timestamp}.json`);
  
  fs.writeFileSync(outputPath, JSON.stringify(testSuite, null, 2));
  
  return outputPath;
}

function generateStandaloneTestScript(testSuite, baseUrl, outputPath) {
  const scriptContent = `#!/usr/bin/env node
const axios = require('axios');
const Ajv = require('ajv');

const ajv = new Ajv({
  allErrors: true,
  strict: false,
  strictSchema: false,
  formats: {
    email: /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/,
    url: /^https?:\\/\\/.+/,
    date: /^\\d{4}-\\d{2}-\\d{2}$/,
    'date-time': /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z$/,
    uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    int32: true,
    int64: true,
    float: true,
    double: true
  }
});
const BASE_URL = '${baseUrl}';

const testSuite = ${JSON.stringify(testSuite, null, 2)};

async function runTests() {
  console.log('\\n=== API Contract Tests ===\\n');
  
  let passed = 0;
  let failed = 0;
  
  for (const testCase of testSuite.testCases) {
    console.log(\`Testing: \${testCase.description}\`);
    
    try {
      const url = buildUrl(BASE_URL, testCase.request.path, testCase.request.queryParams);
      
      const response = await axios({
        method: testCase.request.method.toLowerCase(),
        url: url,
        data: testCase.request.body,
        headers: { 'Content-Type': 'application/json' },
        validateStatus: () => true,
        timeout: 10000
      });
      
      let testPassed = true;
      
      if (testCase.validation.checkStatus && response.status !== testCase.expectedStatus) {
        console.log(\`  ❌ Status mismatch: expected \${testCase.expectedStatus}, got \${response.status}\`);
        testPassed = false;
      }
      
      if (testCase.validation.checkSchema && testCase.expectedSchema) {
        const validate = ajv.compile(testCase.expectedSchema);
        if (!validate(response.data)) {
          console.log('  ❌ Schema validation failed:');
          for (const error of validate.errors || []) {
            console.log(\`    - \${error.instancePath || 'root'}: \${error.message}\`);
          }
          testPassed = false;
        }
      }
      
      if (testPassed) {
        console.log('  ✅ PASSED');
        passed++;
      } else {
        failed++;
      }
      
    } catch (error) {
      console.log(\`  ❌ Error: \${error.message}\`);
      failed++;
    }
    
    console.log('');
  }
  
  console.log('=== Summary ===');
  console.log(\`Total: \${testSuite.totalTests}, Passed: \${passed}, Failed: \${failed}\`);
  console.log(\`Pass Rate: \${Math.round((passed / testSuite.totalTests) * 100)}%\\n\`);
  
  process.exit(failed > 0 ? 1 : 0);
}

function buildUrl(baseUrl, path, queryParams) {
  let url = baseUrl.replace(/\\/$/, '') + path;
  if (queryParams && Object.keys(queryParams).length > 0) {
    const searchParams = new URLSearchParams();
    for (const key in queryParams) {
      if (queryParams[key] !== undefined) {
        searchParams.append(key, String(queryParams[key]));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += '?' + qs;
  }
  return url;
}

runTests().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
`;

  fs.writeFileSync(outputPath, scriptContent);
  fs.chmodSync(outputPath, 0o755);
  
  return outputPath;
}

module.exports = {
  generateJUnitXML,
  generateMarkdownReport,
  generateConsoleReport,
  writeReports,
  saveTestSuite,
  generateStandaloneTestScript,
  formatDuration,
  calculatePercentage
};
