# GitHub Reference Extension - Task Breakdown

**Project**: gh-ref VS Code Extension Improvements  
**Last Updated**: 2026-01-21  
**Status**: Planning

---

## Overview

This document breaks down the improvement work for the `gh-ref` extension into actionable tasks, organized by phases and priority. Each task includes acceptance criteria and estimated effort.

**Source**: Based on Copilot Chat review (see Appendix) and `SPEC.md`

---

## Phase 1: Critical Fixes (MVP) - HIGH PRIORITY

**Goal**: Fix blocking issues and ensure extension works reliably  
**Estimated Effort**: 4-6 hours  
**Target Completion**: Sprint 1

### Task 1.1: Fix Activation Events
**Priority**: CRITICAL  
**Effort**: 15 minutes  
**Owner**: TBD

**Description**:  
Add `activationEvents` to `package.json` so the extension activates when the command is invoked.

**Changes**:
- [ ] Edit `package.json`:
  ```json
  "activationEvents": ["onCommand:githubRef.open"]
  ```
- [ ] Test: Install `.vsix` in clean VS Code, verify command appears in Command Palette
- [ ] Test: Invoke command via keybinding, verify it executes

**Acceptance Criteria**:
- ✅ Extension activates on first command invocation
- ✅ No "command not found" errors
- ✅ Keybinding works immediately after VS Code start

**Verification**:
```bash
# Build and test
npm run compile
npm test
# Package and manually install
npx @vscode/vsce package
code --install-extension github-ref-*.vsix
```

---

### Task 1.2: Make Git Remote Resolution Async
**Priority**: CRITICAL  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Replace blocking `execSync` with async `exec` to prevent freezing the extension host.

**Changes**:
- [ ] Refactor `getGitRemote()` to return `Promise<string | null>`
- [ ] Use `child_process.exec` instead of `execSync`
- [ ] Update `parseGithub()` to be async when handling `#123` pattern
- [ ] Update command handler to use `await`
- [ ] Add error handling for git command failures

**Implementation Sketch**:
```typescript
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

async function getGitRemote(cwd: string): Promise<string | null> {
  try {
    const { stdout } = await execAsync('git config --get remote.origin.url', { cwd });
    return stdout.trim();
  } catch {
    return null;
  }
}
```

**Acceptance Criteria**:
- ✅ No `execSync` calls in codebase
- ✅ Command execution is non-blocking (test with slow git repo)
- ✅ Error handling prevents unhandled promise rejections
- ✅ Existing behavior unchanged (all ref formats still work)

**Verification**:
- Test in repo with slow filesystem
- Monitor VS Code Extension Host console for blocking warnings
- Verify async stack traces in error cases

---

### Task 1.3: Fix Workspace Folder Scoping for Git Commands
**Priority**: HIGH  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Ensure git commands run in the correct workspace folder (where the active file is located), not process cwd.

**Changes**:
- [ ] Get workspace folder from active document: `vscode.workspace.getWorkspaceFolder(editor.document.uri)`
- [ ] Pass workspace folder path as `cwd` to git command
- [ ] If no workspace folder, show graceful error: "Open a file within a git repository to use shorthand references"
- [ ] Update `getGitRemote()` signature to accept `cwd: string` parameter

**Implementation Sketch**:
```typescript
const workspaceFolder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
if (!workspaceFolder) {
  vscode.window.showWarningMessage('Open a file within a git repository to use shorthand references');
  return;
}

const remote = await getGitRemote(workspaceFolder.uri.fsPath);
```

**Acceptance Criteria**:
- ✅ Git command runs in workspace folder containing active file
- ✅ Multi-root workspace: each file resolves to its own folder's remote
- ✅ Files outside workspace show helpful error message
- ✅ No false positives from wrong repository

**Verification**:
- Test in multi-root workspace with different git repos
- Test with file open outside any workspace folder
- Test in non-git directory

---

### Task 1.4: Add Basic Unit Tests for Parsing
**Priority**: HIGH  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Add unit tests for existing parsing behavior to prevent regressions.

**Changes**:
- [ ] Create `src/test/parser.test.ts`
- [ ] Test cases for existing formats:
  - `owner/repo#123` → issue URL
  - `owner/repo@branch` → tree URL
  - `owner/repo` → repo URL
  - Invalid inputs → null
- [ ] Test remote URL parsing:
  - SSH: `git@github.com:owner/repo.git`
  - HTTPS: `https://github.com/owner/repo.git`
  - SSH URL: `ssh://git@github.com/owner/repo.git`
- [ ] Minimum 10 test cases

**Test Template**:
```typescript
import * as assert from 'assert';
import { parseGithub, parseRemote } from '../parser';

suite('Parser Test Suite', () => {
  test('Full issue reference', () => {
    const url = parseGithub('owner/repo#123');
    assert.strictEqual(url, 'https://github.com/owner/repo/issues/123');
  });

  test('Repository only', () => {
    const url = parseGithub('owner/repo');
    assert.strictEqual(url, 'https://github.com/owner/repo');
  });

  // ... more tests
});
```

**Acceptance Criteria**:
- ✅ ≥ 10 test cases passing
- ✅ Tests run on CI via `npm test`
- ✅ Coverage includes happy paths and error cases
- ✅ All tests deterministic (no flakiness)

**Verification**:
```bash
npm test
# Should show passing tests in parser.test.ts
```

---

## Phase 2: Enhanced Parsing (RECOMMENDED)

**Goal**: Support more reference formats and improve parsing robustness  
**Estimated Effort**: 1-2 days  
**Target Completion**: Sprint 2

### Task 2.1: Extract Parsing Logic to Separate Module
**Priority**: MEDIUM  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Refactor parsing functions into a dedicated module for better testability and maintainability.

**Changes**:
- [ ] Create `src/parser.ts`
- [ ] Move `parseGithub()`, `parseRemote()` to new module
- [ ] Export functions with clear type signatures
- [ ] Update `src/extension.ts` to import from `parser.ts`
- [ ] Update tests to import from `parser.ts`

**Module Structure**:
```typescript
// src/parser.ts
export interface ParsedRemote {
  owner: string;
  repo: string;
  host?: string;
}

export function parseGithub(text: string, baseUrl?: string): string | null { ... }
export function parseRemote(remoteUrl: string): ParsedRemote | null { ... }
export function trimPunctuation(text: string): string { ... }
```

**Acceptance Criteria**:
- ✅ All parsing logic in `src/parser.ts`
- ✅ No parsing logic in `extension.ts`
- ✅ All existing tests still pass
- ✅ TypeScript compilation succeeds

---

### Task 2.2: Add Support for Pull Request Syntax
**Priority**: MEDIUM  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Support `owner/repo!123` syntax for pull requests (common in some tools).

**Changes**:
- [ ] Add regex pattern: `^([\w.-]+)\/([\w.-]+)!(\d+)$`
- [ ] Generate URL: `https://github.com/owner/repo/pull/123`
- [ ] Add tests for PR syntax
- [ ] Update word range regex to include `!`: `/[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/`

**Test Cases**:
```typescript
test('Pull request reference', () => {
  const url = parseGithub('owner/repo!456');
  assert.strictEqual(url, 'https://github.com/owner/repo/pull/456');
});
```

**Acceptance Criteria**:
- ✅ `owner/repo!123` opens PR page
- ✅ ≥ 3 test cases for PR syntax
- ✅ Existing issue syntax still works

---

### Task 2.3: Add Commit SHA Detection
**Priority**: MEDIUM  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Detect commit SHAs in `owner/repo@<ref>` syntax and use `/commit/` endpoint instead of `/tree/`.

**Changes**:
- [ ] Add SHA detection: `/^[a-f0-9]{7,40}$/i`
- [ ] If `@<ref>` matches SHA pattern, use `/commit/` endpoint
- [ ] Otherwise, use `/tree/` endpoint (branch/tag)
- [ ] Add tests for both commit and branch cases

**Logic**:
```typescript
const refPattern = /^([\w.-]+)\/([\w.-]+)@(.+)$/;
const match = text.match(refPattern);
if (match) {
  const [, owner, repo, ref] = match;
  const isSha = /^[a-f0-9]{7,40}$/i.test(ref);
  const endpoint = isSha ? 'commit' : 'tree';
  return `${baseUrl}/${owner}/${repo}/${endpoint}/${ref}`;
}
```

**Test Cases**:
```typescript
test('Commit SHA reference', () => {
  const url = parseGithub('owner/repo@a1b2c3d');
  assert.strictEqual(url, 'https://github.com/owner/repo/commit/a1b2c3d');
});

test('Branch reference', () => {
  const url = parseGithub('owner/repo@feature-branch');
  assert.strictEqual(url, 'https://github.com/owner/repo/tree/feature-branch');
});
```

**Acceptance Criteria**:
- ✅ 7-40 hex characters after `@` → `/commit/`
- ✅ Non-hex characters after `@` → `/tree/`
- ✅ ≥ 5 test cases (short SHA, long SHA, branch, tag, edge cases)

---

### Task 2.4: Implement Punctuation Trimming
**Priority**: MEDIUM  
**Effort**: 1 hour  
**Owner**: TBD

**Description**:  
Strip surrounding punctuation from selected text before parsing to handle cases like `(owner/repo#123)` or `"owner/repo"`.

**Changes**:
- [ ] Add `trimPunctuation()` function
- [ ] Trim regex: `/^[()[\]{},.;:!?"']+|[()[\]{},.;:!?"']+$/g`
- [ ] Call before parsing in `parseGithub()`
- [ ] Add tests for punctuation edge cases

**Implementation**:
```typescript
export function trimPunctuation(text: string): string {
  return text.replace(/^[()[\]{},.;:!?"']+|[()[\]{},.;:!?"']+$/g, '');
}
```

**Test Cases**:
```typescript
test('Trim surrounding parentheses', () => {
  const url = parseGithub('(owner/repo#123)');
  assert.strictEqual(url, 'https://github.com/owner/repo/issues/123');
});

test('Trim quotes', () => {
  const url = parseGithub('"owner/repo"');
  assert.strictEqual(url, 'https://github.com/owner/repo');
});
```

**Acceptance Criteria**:
- ✅ Common punctuation stripped: `()[]{},.;:!?"'`
- ✅ ≥ 5 test cases
- ✅ No breaking changes to existing behavior

---

### Task 2.5: Tighten Regex Patterns with Anchors
**Priority**: MEDIUM  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Anchor regex patterns with `^...$` to prevent false positives from partial matches.

**Changes**:
- [ ] Update all patterns in `parseGithub()` to use anchors
- [ ] Example: `/^([\w.-]+)\/([\w.-]+)#(\d+)$/` instead of `/([\w.-]+)\/([\w.-]+)#(\d+)/`
- [ ] Test edge cases: `foo/bar#123baz` should NOT match

**Before/After**:
```typescript
// Before
if ((m = text.match(/([\w.-]+)\/([\w.-]+)#(\d+)/)))

// After
if ((m = text.match(/^([\w.-]+)\/([\w.-]+)#(\d+)$/)))
```

**Test Cases**:
```typescript
test('Reject invalid issue number', () => {
  const url = parseGithub('owner/repo#123abc');
  assert.strictEqual(url, null);
});

test('Reject partial matches', () => {
  const url = parseGithub('prefix-owner/repo#123-suffix');
  assert.strictEqual(url, null);
});
```

**Acceptance Criteria**:
- ✅ All regex patterns anchored
- ✅ No false positives in tests
- ✅ ≥ 3 negative test cases

---

### Task 2.6: Expand Unit Test Coverage
**Priority**: HIGH  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Add comprehensive test coverage for all parsing scenarios (≥ 80% coverage target).

**Changes**:
- [ ] Add tests for all reference formats (see SPEC.md table)
- [ ] Add edge case tests:
  - Empty string
  - Whitespace only
  - Very long strings
  - Unicode characters
  - Invalid formats
- [ ] Add tests for remote parsing:
  - Enterprise hosts
  - Missing `.git` suffix
  - Unsupported formats
- [ ] Target: ≥ 20 total test cases

**Test Categories**:
1. **Valid Formats** (happy paths): 8 tests
2. **Invalid Formats** (null cases): 5 tests
3. **Remote Parsing**: 5 tests
4. **Edge Cases**: 5+ tests

**Acceptance Criteria**:
- ✅ ≥ 20 test cases passing
- ✅ Code coverage ≥ 80% for `parser.ts`
- ✅ All edge cases documented in tests

**Verification**:
```bash
npm test -- --coverage
# Check coverage report
```

---

## Phase 3: Configuration & Enterprise Support

**Goal**: Enable GitHub Enterprise usage and user customization  
**Estimated Effort**: 4-6 hours  
**Target Completion**: Sprint 3

### Task 3.1: Add Configuration Setting for Base URL
**Priority**: MEDIUM  
**Effort**: 2 hours  
**Owner**: TBD

**Description**:  
Add `githubRef.baseUrl` setting to support GitHub Enterprise instances.

**Changes**:
- [ ] Add configuration in `package.json`:
  ```json
  "contributes": {
    "configuration": {
      "title": "GitHub Reference",
      "properties": {
        "githubRef.baseUrl": {
          "type": "string",
          "default": "https://github.com",
          "description": "Base URL for GitHub server (use custom URL for GitHub Enterprise)",
          "pattern": "^https://[^/]+$"
        }
      }
    }
  }
  ```
- [ ] Read setting in command handler:
  ```typescript
  const config = vscode.workspace.getConfiguration('githubRef');
  const baseUrl = config.get<string>('baseUrl', 'https://github.com');
  ```
- [ ] Pass `baseUrl` to `parseGithub()`
- [ ] Add tests with custom base URL

**Acceptance Criteria**:
- ✅ Setting appears in VS Code settings UI
- ✅ Default value is `https://github.com`
- ✅ Custom URLs work for all reference formats
- ✅ URL validation prevents invalid values

---

### Task 3.2: Auto-Detect Host from Git Remote
**Priority**: MEDIUM  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
For `#123` references, extract the GitHub host from the git remote URL (for enterprise support).

**Changes**:
- [ ] Update `parseRemote()` to return `{ owner, repo, host }`
- [ ] Extract host from remote URL:
  - SSH: `git@github.mycorp.com:...` → `github.mycorp.com`
  - HTTPS: `https://github.mycorp.com/...` → `github.mycorp.com`
- [ ] Use remote host for `#123` URLs if available
- [ ] Fallback to `baseUrl` setting if host not extractable
- [ ] Add tests for enterprise remote URLs

**Host Extraction Logic**:
```typescript
export interface ParsedRemote {
  owner: string;
  repo: string;
  host?: string;
}

export function parseRemote(remote: string): ParsedRemote | null {
  let m;
  if ((m = remote.match(/^git@([^:]+):(.+?)(\.git)?$/))) {
    return { host: m[1], owner: m[2].split('/')[0], repo: m[2].split('/')[1] };
  }
  // ... other patterns
}
```

**Test Cases**:
```typescript
test('Extract host from SSH remote', () => {
  const result = parseRemote('git@github.mycorp.com:owner/repo.git');
  assert.deepStrictEqual(result, {
    host: 'github.mycorp.com',
    owner: 'owner',
    repo: 'repo'
  });
});
```

**Acceptance Criteria**:
- ✅ Host extracted from all remote URL formats
- ✅ `#123` uses remote host if available
- ✅ Falls back to setting if host not found
- ✅ ≥ 5 tests for enterprise scenarios

---

### Task 3.3: Add Timeout Configuration for Git Commands
**Priority**: HIGH (Enterprise)  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Add configurable timeout for git command execution to prevent hangs on slow/unavailable git in enterprise environments.

**Changes**:
- [ ] Add `githubRef.timeout` setting (default: 5000ms)
- [ ] Apply timeout to async git exec calls
- [ ] Show warning message if timeout exceeded
- [ ] Add tests for timeout scenarios

**Implementation**:
```typescript
const timeout = config.get<number>('timeout', 5000);
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), timeout);

try {
  const { stdout } = await execAsync('git config --get remote.origin.url', { 
    cwd, 
    signal: controller.signal 
  });
  clearTimeout(timeoutId);
  return stdout.trim();
} catch (error) {
  if (error.name === 'AbortError') {
    vscode.window.showWarningMessage('Git command timed out');
  }
  return null;
}
```

**Acceptance Criteria**:
- ✅ Timeout configurable via setting
- ✅ Default timeout is 5 seconds
- ✅ Graceful handling when timeout exceeded
- ✅ Warning message shown to user
- ✅ Tests cover timeout scenarios

---

### Task 3.4: Implement Host Whitelist Security Feature
**Priority**: HIGH (Enterprise)  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Add `allowedHosts` whitelist to restrict which GitHub hosts can be opened (enterprise security requirement).

**Changes**:
- [ ] Add `githubRef.security.allowedHosts` setting (array of strings)
- [ ] Validate constructed URLs against whitelist before opening
- [ ] Show error if host not in whitelist
- [ ] Empty array = allow all hosts (default)
- [ ] Add tests for whitelist validation

**Implementation**:
```typescript
const allowedHosts = config.get<string[]>('security.allowedHosts', []);

function validateUrl(url: string, allowedHosts: string[]): boolean {
  if (allowedHosts.length === 0) return true; // Allow all
  
  const hostname = new URL(url).hostname;
  return allowedHosts.includes(hostname);
}

// In command handler
if (!validateUrl(url, allowedHosts)) {
  vscode.window.showErrorMessage(
    `Host ${new URL(url).hostname} is not in allowed hosts list`
  );
  return;
}
```

**Acceptance Criteria**:
- ✅ Whitelist configurable via setting
- ✅ Empty array allows all hosts
- ✅ Non-whitelisted hosts blocked with error message
- ✅ Tests cover whitelist scenarios
- ✅ Documentation includes enterprise use case

---

### Task 3.5: Add Settings Validation
**Priority**: LOW  
**Effort**: 1 hour  
**Owner**: TBD

**Description**:  
Validate `baseUrl` setting to ensure it's a valid HTTPS URL.

**Changes**:
- [ ] Add JSON schema pattern: `"pattern": "^https://[^/]+$"`
- [ ] Show error message if invalid URL entered
- [ ] Test with various invalid inputs

**Acceptance Criteria**:
- ✅ Only HTTPS URLs accepted (not HTTP)
- ✅ No trailing slashes allowed
- ✅ Invalid URLs show validation error in settings UI

---

## Phase 4: Security & Compliance (ENTERPRISE)

**Goal**: Implement enterprise security, compliance, and operational features  
**Estimated Effort**: 2-3 days  
**Target Completion**: Sprint 4

### Task 4.1: Implement Privacy-Compliant Telemetry
**Priority**: MEDIUM (Enterprise)  
**Effort**: 3-4 hours  
**Owner**: TBD

**Description**:  
Add optional, privacy-preserving telemetry for enterprise diagnostics and usage tracking.

**Changes**:
- [ ] Add `githubRef.telemetry.enabled` setting (default: false)
- [ ] Respect VS Code global telemetry setting (`telemetry.telemetryLevel`)
- [ ] Collect only anonymous, aggregated metrics
- [ ] Never include PII, repo names, URLs, or file paths
- [ ] Add documentation on data collection

**Telemetry Events**:
```typescript
{
  event: "referenceOpened",
  properties: {
    referenceType: "issue" | "pr" | "commit" | "branch" | "repo",
    wasShorthand: boolean,
    executionTimeMs: number
  }
}
```

**Acceptance Criteria**:
- ✅ Telemetry disabled by default
- ✅ Respects global VS Code telemetry settings
- ✅ No PII collected (GDPR compliant)
- ✅ Documentation clearly explains data collection
- ✅ Tests verify no sensitive data in events

---

### Task 4.2: Add Structured Logging for Enterprise
**Priority**: MEDIUM (Enterprise)  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Implement structured logging for enterprise log aggregation and troubleshooting.

**Changes**:
- [ ] Create extension output channel: "GitHub Reference"
- [ ] Implement log levels: ERROR, WARN, INFO, DEBUG
- [ ] Add configuration: `githubRef.logging.level`
- [ ] Optional JSON format for log aggregation tools
- [ ] Log key events: command invocation, git errors, parsing failures

**Implementation**:
```typescript
const logger = vscode.window.createOutputChannel('GitHub Reference');

function log(level: string, message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logEntry = { timestamp, level, message, ...data };
  logger.appendLine(JSON.stringify(logEntry));
}

// Usage
log('INFO', 'Opening GitHub reference', { type: 'issue' });
log('ERROR', 'Git command failed', { error: error.message });
```

**Acceptance Criteria**:
- ✅ Output channel appears in VS Code Output panel
- ✅ Log levels configurable
- ✅ JSON format option for enterprise tools
- ✅ Sensitive data excluded from logs

---

### Task 4.3: Implement Health Check Diagnostic Command
**Priority**: HIGH (Enterprise)  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Add diagnostic command to help troubleshoot configuration and connectivity issues.

**Changes**:
- [ ] Register command: `githubRef.checkHealth`
- [ ] Validate configuration settings
- [ ] Test git access and remote resolution
- [ ] Test URL construction for each reference type
- [ ] Output diagnostic report to Output panel
- [ ] Option to copy report for support tickets

**Diagnostic Checks**:
1. Extension activation status
2. Configuration validation (baseUrl, timeout, allowedHosts)
3. Git availability and version
4. Workspace folder detection
5. Git remote resolution (if in repo)
6. Sample URL construction for each reference type
7. Proxy configuration (from VS Code settings)

**Output Example**:
```
GitHub Reference Extension - Diagnostic Report
================================================
Extension Version: 1.0.0
VS Code Version: 1.85.0

Configuration:
  ✓ Base URL: https://github.mycorp.com
  ✓ Timeout: 5000ms
  ✓ Allowed Hosts: github.com, github.mycorp.com
  ✓ Telemetry: disabled

Git Status:
  ✓ Git found: /usr/bin/git (v2.39.0)
  ✓ Workspace folder: /home/user/project
  ✓ Remote origin: git@github.mycorp.com:org/repo.git
  ✓ Parsed as: org/repo (host: github.mycorp.com)

Reference Tests:
  ✓ org/repo#123 → https://github.mycorp.com/org/repo/issues/123
  ✓ #123 → https://github.mycorp.com/org/repo/issues/123
  ✓ org/repo!456 → https://github.mycorp.com/org/repo/pull/456

Network:
  ✓ Proxy: http://proxy.mycorp.com:8080
  ✓ Proxy SSL: strict

All checks passed ✓
```

**Acceptance Criteria**:
- ✅ Command available in Command Palette
- ✅ Comprehensive diagnostic checks
- ✅ Clear output format
- ✅ Option to copy report to clipboard
- ✅ Helps resolve 80% of support issues

---

### Task 4.4: Add Dependency Security Scanning to CI
**Priority**: HIGH (Enterprise)  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Add automated dependency vulnerability scanning to CI pipeline.

**Changes**:
- [ ] Add `npm audit` step to CI workflow
- [ ] Fail build on high/critical vulnerabilities
- [ ] Generate vulnerability report
- [ ] Upload report as CI artifact

**CI Workflow Addition**:
```yaml
- name: Security Audit
  run: npm audit --audit-level=high

- name: Generate Audit Report
  run: npm audit --json > audit-report.json
  continue-on-error: true

- name: Upload Audit Report
  uses: actions/upload-artifact@v3
  with:
    name: security-audit
    path: audit-report.json
```

**Acceptance Criteria**:
- ✅ npm audit runs on every CI build
- ✅ Build fails on high/critical vulnerabilities
- ✅ Vulnerability report available as artifact

---

### Task 4.5: Generate Software Bill of Materials (SBOM)
**Priority**: MEDIUM (Enterprise)  
**Effort**: 2 hours  
**Owner**: TBD

**Description**:  
Generate SBOM for enterprise security audits and compliance.

**Changes**:
- [ ] Add SBOM generation to CI workflow
- [ ] Use `@cyclonedx/bom` or similar tool
- [ ] Generate both JSON and XML formats
- [ ] Upload SBOM as release artifact
- [ ] Include SBOM in package distribution

**CI Workflow Addition**:
```yaml
- name: Generate SBOM
  run: |
    npm install -g @cyclonedx/cyclonedx-npm
    cyclonedx-npm --output-file sbom.json
    
- name: Upload SBOM
  uses: actions/upload-artifact@v3
  with:
    name: sbom
    path: sbom.json
```

**Acceptance Criteria**:
- ✅ SBOM generated on every release
- ✅ SBOM includes all dependencies
- ✅ SBOM available in multiple formats
- ✅ SBOM included in release artifacts

---

### Task 4.6: Add CodeQL Security Scanning
**Priority**: MEDIUM (Enterprise)  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Add CodeQL static analysis for security vulnerability detection.

**Changes**:
- [ ] Create `.github/workflows/codeql.yml`
- [ ] Configure for JavaScript/TypeScript
- [ ] Run on PRs and weekly schedule
- [ ] Upload SARIF results to GitHub Security tab

**Workflow**:
```yaml
name: CodeQL

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  schedule:
    - cron: '0 0 * * 0' # Weekly

jobs:
  analyze:
    runs-on: ubuntu-latest
    permissions:
      security-events: write
    steps:
      - uses: actions/checkout@v3
      - uses: github/codeql-action/init@v2
        with:
          languages: javascript
      - uses: github/codeql-action/autobuild@v2
      - uses: github/codeql-action/analyze@v2
```

**Acceptance Criteria**:
- ✅ CodeQL runs on all PRs
- ✅ Weekly scheduled scans
- ✅ Results visible in Security tab
- ✅ High/critical issues block merge

---

## Phase 5: UX Enhancements (OPTIONAL)

**Goal**: Improve user experience with additional commands and features  
**Estimated Effort**: 2-4 days  
**Target Completion**: Sprint 5-6

### Task 5.1: Add "Copy URL" Command
**Priority**: LOW  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Add a secondary command to copy the GitHub URL to clipboard instead of opening browser.

**Changes**:
- [ ] Register command `githubRef.copyUrl`
- [ ] Extract URL parsing logic to shared function
- [ ] Use `vscode.env.clipboard.writeText(url)`
- [ ] Show info message: "GitHub URL copied to clipboard"
- [ ] Add keybinding (e.g., `Ctrl+Alt+Shift+G`)
- [ ] Add command to `package.json`

**Implementation**:
```typescript
vscode.commands.registerCommand('githubRef.copyUrl', async () => {
  const url = await getGitHubUrl(); // shared logic
  if (url) {
    await vscode.env.clipboard.writeText(url);
    vscode.window.showInformationMessage('GitHub URL copied to clipboard');
  } else {
    vscode.window.showWarningMessage('No GitHub reference found');
  }
});
```

**Acceptance Criteria**:
- ✅ Command appears in Command Palette
- ✅ URL copied to clipboard successfully
- ✅ User feedback via info message
- ✅ Same parsing logic as `open` command

---

### Task 4.2: Implement Multi-Match Selection (QuickPick)
**Priority**: LOW  
**Effort**: 3-4 hours  
**Owner**: TBD

**Description**:  
If multiple GitHub references found in selection, show QuickPick for user to choose.

**Changes**:
- [ ] Detect all matches in selection using `/[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/g`
- [ ] If > 1 match, parse all to URLs
- [ ] Show `vscode.window.showQuickPick()` with URL previews
- [ ] Open selected URL
- [ ] If only 1 match, open directly (existing behavior)

**Implementation**:
```typescript
const matches = text.matchAll(/[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/g);
const urls = Array.from(matches).map(m => parseGithub(m[0])).filter(u => u !== null);

if (urls.length > 1) {
  const selected = await vscode.window.showQuickPick(urls, {
    placeHolder: 'Select GitHub reference to open'
  });
  if (selected) {
    vscode.env.openExternal(vscode.Uri.parse(selected));
  }
} else if (urls.length === 1) {
  vscode.env.openExternal(vscode.Uri.parse(urls[0]));
}
```

**Acceptance Criteria**:
- ✅ Multiple matches show QuickPick
- ✅ Single match opens directly
- ✅ User can cancel QuickPick (no action)

---

### Task 4.3: Implement DocumentLinkProvider
**Priority**: LOW  
**Effort**: 4-6 hours  
**Owner**: TBD

**Description**:  
Make GitHub references clickable in the editor (like URLs).

**Changes**:
- [ ] Create `src/linkProvider.ts`
- [ ] Implement `vscode.DocumentLinkProvider` interface
- [ ] Detect references in document: `/[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/g`
- [ ] Return `DocumentLink` objects with target URLs
- [ ] Register provider for all file schemes
- [ ] Add setting to enable/disable: `githubRef.enableLinkProvider` (default: `false`)

**Implementation**:
```typescript
export class GitHubLinkProvider implements vscode.DocumentLinkProvider {
  provideDocumentLinks(document: vscode.TextDocument): vscode.DocumentLink[] {
    const links: vscode.DocumentLink[] = [];
    const text = document.getText();
    const regex = /[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/g;
    
    let match;
    while ((match = regex.exec(text))) {
      const url = parseGithub(match[0]);
      if (url) {
        const start = document.positionAt(match.index);
        const end = document.positionAt(match.index + match[0].length);
        const link = new vscode.DocumentLink(
          new vscode.Range(start, end),
          vscode.Uri.parse(url)
        );
        links.push(link);
      }
    }
    
    return links;
  }
}
```

**Acceptance Criteria**:
- ✅ References are underlined/clickable in editor
- ✅ Ctrl+Click opens GitHub URL
- ✅ Disabled by default (opt-in via setting)
- ✅ Works in all file types

---

### Task 4.4: Add Hover Preview
**Priority**: LOW  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Show resolved URL in hover tooltip when hovering over a reference.

**Changes**:
- [ ] Implement `vscode.HoverProvider`
- [ ] Detect reference at hover position
- [ ] Show URL in hover markdown
- [ ] Register hover provider

**Implementation**:
```typescript
export class GitHubHoverProvider implements vscode.HoverProvider {
  provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | null {
    const range = document.getWordRangeAtPosition(position, /[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/);
    if (!range) return null;
    
    const text = document.getText(range);
    const url = parseGithub(text);
    
    if (url) {
      return new vscode.Hover(`[Open on GitHub](${url})`);
    }
    return null;
  }
}
```

**Acceptance Criteria**:
- ✅ Hover shows clickable URL
- ✅ URL is correct for hovered reference
- ✅ No hover for non-references

---

### Task 4.5: Add Status Bar Integration
**Priority**: LOW  
**Effort**: 2 hours  
**Owner**: TBD

**Description**:  
Show status bar item when cursor is on a GitHub reference.

**Changes**:
- [ ] Create status bar item on activation
- [ ] Update on cursor position change
- [ ] Show reference text and click to open
- [ ] Hide when cursor not on reference

**Acceptance Criteria**:
- ✅ Status bar shows current reference
- ✅ Click opens URL
- ✅ Hides when not on reference

---

## Phase 6: CI/CD & Automation

**Goal**: Automate build, test, and release processes  
**Estimated Effort**: 1-2 days  
**Target Completion**: Sprint 5

### Task 7.1: Create GitHub Actions CI Workflow
**Priority**: MEDIUM  
**Effort**: 3-4 hours  
**Owner**: TBD

**Description**:  
Set up automated CI pipeline for build, lint, and test on every push/PR.

**Changes**:
- [ ] Create `.github/workflows/ci.yml`
- [ ] Jobs: Build, Lint, Test
- [ ] Run on: push to `main`, all PRs
- [ ] Cache `node_modules` for faster builds
- [ ] Upload test results as artifacts

**Workflow Template**:
```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
      - run: npm ci
      - run: npm run compile
      - run: npm run lint
      - run: npm test
```

**Acceptance Criteria**:
- ✅ CI runs on every PR
- ✅ Fails if lint, compile, or test fails
- ✅ < 5 minute build time

---

### Task 7.2: Add Code Coverage Reporting
**Priority**: LOW  
**Effort**: 2 hours  
**Owner**: TBD

**Description**:  
Generate and upload code coverage reports to track test quality.

**Changes**:
- [ ] Install coverage tool: `npm install -D nyc` or use built-in
- [ ] Configure coverage thresholds in `package.json`
- [ ] Upload coverage to Codecov/Coveralls (optional)
- [ ] Add coverage badge to README

**Acceptance Criteria**:
- ✅ Coverage report generated on CI
- ✅ Fail if coverage < 80%
- ✅ Badge shows current coverage

---

### Task 6.3: Automate VSIX Packaging on Release
**Priority**: MEDIUM  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Automatically build and upload `.vsix` package on GitHub releases.

**Changes**:
- [ ] Install `@vscode/vsce` as dev dependency
- [ ] Create `.github/workflows/release.yml`
- [ ] Trigger on: tag push (`v*`)
- [ ] Steps:
  - Build extension
  - Run tests
  - Package with `vsce package`
  - Upload `.vsix` to release assets
  - Optionally: publish to VS Code Marketplace

**Workflow Template**:
```yaml
name: Release

on:
  push:
    tags:
      - 'v*'

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm ci
      - run: npm test
      - run: npx @vscode/vsce package
      - uses: softprops/action-gh-release@v1
        with:
          files: '*.vsix'
```

**Acceptance Criteria**:
- ✅ Tag push triggers release workflow
- ✅ `.vsix` uploaded to GitHub release
- ✅ Version number matches tag

---

### Task 6.4: Add CodeQL Security Scanning (Optional)
**Priority**: LOW  
**Effort**: 1-2 hours  
**Owner**: TBD

**Description**:  
Enable CodeQL for automated security vulnerability detection.

**Changes**:
- [ ] Create `.github/workflows/codeql.yml`
- [ ] Configure for JavaScript/TypeScript
- [ ] Run on schedule (weekly) + PRs
- [ ] Alert on high/critical issues

**Acceptance Criteria**:
- ✅ CodeQL scans run weekly
- ✅ No critical vulnerabilities detected
- ✅ Alerts visible in Security tab

---

## Phase 7: Git Remote Caching (OPTIONAL)

**Goal**: Improve performance with smart caching  
**Estimated Effort**: 3-4 hours  
**Target Completion**: Sprint 5

### Task 7.1: Implement Workspace-Scoped Cache
**Priority**: LOW  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Cache git remote URLs per workspace folder to avoid repeated git command execution.

**Changes**:
- [ ] Create in-memory cache: `Map<string, { remote: ParsedRemote, timestamp: number }>`
- [ ] Key: workspace folder `uri.fsPath`
- [ ] Value: parsed remote + timestamp
- [ ] TTL: 5 minutes (configurable)
- [ ] Clear cache on workspace folder change

**Implementation**:
```typescript
const remoteCache = new Map<string, { remote: ParsedRemote, timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getCachedRemote(cwd: string): Promise<ParsedRemote | null> {
  const cached = remoteCache.get(cwd);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.remote;
  }
  
  const remoteUrl = await getGitRemote(cwd);
  const remote = remoteUrl ? parseRemote(remoteUrl) : null;
  
  if (remote) {
    remoteCache.set(cwd, { remote, timestamp: Date.now() });
  }
  
  return remote;
}
```

**Acceptance Criteria**:
- ✅ Second invocation uses cache (no git command)
- ✅ Cache expires after 5 minutes
- ✅ Cache invalidated on workspace change
- ✅ Performance: < 10ms for cached lookups

---

### Task 7.2: Add Cache Configuration Setting
**Priority**: LOW  
**Effort**: 1 hour  
**Owner**: TBD

**Description**:  
Allow users to enable/disable caching and configure TTL.

**Changes**:
- [ ] Add setting `githubRef.enableCaching` (boolean, default: `true`)
- [ ] Add setting `githubRef.cacheTtlMinutes` (number, default: `5`)
- [ ] Respect settings in cache logic

**Acceptance Criteria**:
- ✅ Caching can be disabled
- ✅ TTL configurable via setting
- ✅ Settings changes take effect immediately

---

## Testing & Validation Tasks

### Task T.1: Integration Tests for Command Execution
**Priority**: MEDIUM  
**Effort**: 3-4 hours  
**Owner**: TBD

**Description**:  
Add integration tests for the full command flow (selection → parse → URL).

**Changes**:
- [ ] Update `src/test/extension.test.ts`
- [ ] Mock `vscode.env.openExternal`
- [ ] Test command with different selections
- [ ] Test with/without workspace folder
- [ ] Test error cases

**Acceptance Criteria**:
- ✅ ≥ 5 integration tests
- ✅ All command paths covered
- ✅ Tests run on CI

---

### Task T.2: Manual Testing Checklist
**Priority**: HIGH  
**Effort**: 1-2 hours per release  
**Owner**: QA / Reviewer

**Checklist**:
- [ ] Install `.vsix` in clean VS Code
- [ ] Test each reference format (see SPEC.md table)
- [ ] Test in workspace without git repo
- [ ] Test in multi-root workspace
- [ ] Test with custom `baseUrl` setting
- [ ] Test keybinding (`Ctrl+Alt+G`)
- [ ] Test command from Command Palette
- [ ] Check for console errors in Extension Host
- [ ] Test on Windows, macOS, Linux (if applicable)

---

## Documentation Tasks

### Task D.1: Update README with New Features
**Priority**: MEDIUM  
**Effort**: 1-2 hours  
**Owner**: TBD

**Changes**:
- [ ] Document all supported reference formats
- [ ] Add configuration section
- [ ] Add usage examples with screenshots
- [ ] Update installation instructions
- [ ] Add troubleshooting section

---

### Task D.2: Update CHANGELOG
**Priority**: HIGH  
**Effort**: 30 minutes per release  
**Owner**: TBD

**Changes**:
- [ ] Add version section for each release
- [ ] List new features, bug fixes, breaking changes
- [ ] Follow Keep a Changelog format

---

### Task D.3: Create Test Reference Document
**Priority**: LOW  
**Effort**: 30 minutes  
**Owner**: TBD

**Description**:  
Create `test-references.md` with examples of all supported formats for manual testing.

**Content**:
```markdown
# GitHub Reference Test Cases

Test each reference by placing cursor and pressing Ctrl+Alt+G:

1. Full issue: MoranaApps/gh-ref#123
2. Pull request: MoranaApps/gh-ref!456
3. Shorthand issue: #789
4. Branch: MoranaApps/gh-ref@main
5. Commit: MoranaApps/gh-ref@a1b2c3d
6. Repository: MoranaApps/gh-ref
7. With punctuation: (MoranaApps/gh-ref#999)
```

---

### Task D.4: Create Enterprise Deployment Guide
**Priority**: HIGH (Enterprise)  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Create comprehensive deployment documentation for enterprise IT departments.

**Changes**:
- [ ] Create `docs/ENTERPRISE.md`
- [ ] Document deployment options (marketplace, private registry, VSIX)
- [ ] Group Policy deployment instructions (Windows)
- [ ] Puppet/Ansible automation examples (Linux/macOS)
- [ ] Configuration management (settings.json templates)
- [ ] Security review checklist
- [ ] Compliance features documentation
- [ ] Troubleshooting guide

**Content Structure**:
```markdown
# Enterprise Deployment Guide

## Deployment Options
1. VS Code Marketplace
2. Private Extension Marketplace
3. Direct VSIX Installation
4. Automated Deployment

## Security & Compliance
- Host whitelisting
- Timeout configuration
- Telemetry controls
- Data privacy guarantees

## Configuration Templates
- settings.json examples
- Group Policy templates
- Ansible playbook
- Puppet manifest

## Support & Troubleshooting
- Health check diagnostic
- Log collection
- Common issues
```

**Acceptance Criteria**:
- ✅ Complete deployment instructions for all methods
- ✅ Security features documented
- ✅ Configuration templates provided
- ✅ Troubleshooting guide included

---

### Task D.5: Document Security Model and Threat Analysis
**Priority**: HIGH (Enterprise)  
**Effort**: 2-3 hours  
**Owner**: TBD

**Description**:  
Create security documentation for enterprise security reviews.

**Changes**:
- [ ] Create `docs/SECURITY.md`
- [ ] Document threat model
- [ ] List security mitigations
- [ ] Explain data handling and privacy
- [ ] Compliance features (GDPR, SOC 2 alignment)
- [ ] Vulnerability disclosure process

**Content Structure**:
```markdown
# Security Model

## Threat Model
- Untrusted user input
- Git command injection risks
- Information disclosure
- Unauthorized URL opens

## Security Mitigations
- URL validation and sanitization
- Host whitelisting
- Input validation
- Read-only git access
- No network calls

## Data Privacy
- No PII collection
- Optional telemetry (disabled by default)
- In-memory cache only
- GDPR compliance

## Compliance Features
- SOC 2 alignment
- Audit logging
- Zero trust model
- Air-gapped support

## Vulnerability Disclosure
- Contact: security@example.com
- Response SLA: 48 hours
- Security advisories
```

**Acceptance Criteria**:
- ✅ Threat model documented
- ✅ All mitigations explained
- ✅ Privacy guarantees clear
- ✅ Compliance features listed

---

## Summary & Priorities

### Critical Path (Must Do) - Foundation
1. ✅ Task 1.1: Fix activation events
2. Task 1.2: Make git async
3. Task 1.3: Fix workspace scoping
4. Task 1.4: Add basic tests

**Estimated Total**: 4-6 hours

### Recommended (Should Do) - Production Ready
1. All Phase 2 tasks (enhanced parsing): 1-2 days
2. Phase 3 tasks (configuration & enterprise support): 8-12 hours
   - Task 3.1: Base URL setting
   - Task 3.2: Auto-detect host
   - Task 3.3: Timeout configuration
   - Task 3.4: Host whitelist security
3. Phase 6 tasks (CI automation): 5-7 hours

**Estimated Total**: 3-4 days

### Enterprise Priority (Should Do) - Enterprise Ready
1. Phase 4 tasks (security & compliance): 2-3 days
   - Task 4.1: Privacy-compliant telemetry
   - Task 4.2: Structured logging
   - Task 4.3: Health check diagnostics
   - Task 4.4: Dependency security scanning
   - Task 4.5: SBOM generation
   - Task 4.6: CodeQL scanning
2. Enterprise configuration (Phase 3.3, 3.4): 4-6 hours
3. Enterprise CI/CD enhancements: 3-4 hours

**Estimated Total**: 3-4 days

**Enterprise Value Proposition**:
- Reduced security review time (built-in compliance)
- Lower support burden (diagnostics, structured logging)
- Faster enterprise adoption (IT-approved features)
- Risk mitigation (timeout, host whitelist)

### Optional (Nice to Have) - Enhanced UX
1. Phase 5 tasks: UX enhancements: 2-4 days
2. Phase 7 tasks: Caching optimization: 3-4 hours

**Estimated Total**: 2-5 days

---

## Recommended Implementation Path

### Path A: Open Source (Minimal)
**Timeline**: 1-2 weeks  
**Phases**: 1 → 2 → 3 (basic) → 6 (basic CI)  
**Result**: Solid open-source extension with good test coverage

### Path B: Enterprise Ready (Recommended)
**Timeline**: 3-4 weeks  
**Phases**: 1 → 2 → 3 (full) → 4 (full) → 6 (full)  
**Result**: Enterprise-grade extension ready for organizational deployment with security, compliance, and operational features

### Path C: Feature Complete
**Timeline**: 5-6 weeks  
**Phases**: All phases  
**Result**: Full-featured extension with all UX enhancements and optimizations

---

## Task Assignment Template

When picking up a task:
1. Update status in this file (e.g., `[IN PROGRESS]`, `[DONE]`)
2. Create a feature branch: `feature/task-X.Y-description`
3. Implement changes following acceptance criteria
4. Run tests: `npm test`
5. Open PR with link to this task
6. After merge, update task status to `[DONE]`

---

## Appendix: Copilot Chat Conversation Export (Source Material)

The following is the complete Copilot Chat conversation that served as the source material for this task breakdown:

```markdown
## Quick repo review (MoranaApps/gh-ref)

A minimal VS Code extension: one command (`githubRef.open`) that tries to parse a "GitHub reference" from the current selection (or word under cursor) and opens a browser URL.

Key implementation:  
- `src/extension.ts` (all logic lives here)  
  https://github.com/MoranaApps/gh-ref/blob/ee7fe104dda4516b3a936c1debf7ab7f558b435f/src/extension.ts  
- `package.json` defines the command + keybinding but has **no activationEvents**  
  https://github.com/MoranaApps/gh-ref/blob/ee7fe104dda4516b3a936c1debf7ab7f558b435f/package.json  

---

## Weak points / risks (most important first)

### 1) `activationEvents` is empty → extension may never activate
`package.json` has:
- `"activationEvents": []`

In VS Code extensions, if you contribute a command, you typically also declare:
- `onCommand:githubRef.open`

Without activation events, the command may not be available/working reliably (depends on VS Code behavior and packaging, but it's a red flag).

**Improvement**
Add:
- `activationEvents: ["onCommand:githubRef.open"]`

---

### 2) Blocking call: `execSync('git config ...')` on the extension host
`getGitRemote()` uses `execSync`, which blocks the Node event loop. Even though it only runs when parsing `#123`, it can still freeze the extension host briefly, especially on slow repos / when git is busy / when PATH resolution is slow.

  ts:
  return execSync('git config --get remote.origin.url', { encoding: 'utf8' }).trim();

**Improvements**
- Prefer VS Code API: read workspace folder and use `vscode.git` extension API when available.
- Or at least use async `exec` and cache the result per-workspace.
- Also: run git in the workspace folder, not whatever current process cwd happens to be.

---

### 3) Git remote resolution is fragile in multi-root workspaces & non-repo files
Current behavior:
- Uses `git config --get remote.origin.url` with no explicit cwd.
- If the active file isn't in a git repo or you have multiple folders open, results can be wrong or null.

**Improvements**
- Determine which workspace folder the active document belongs to (`vscode.workspace.getWorkspaceFolder(uri)`).
- Run git in that folder.
- If no workspace folder, skip `#123` resolution gracefully with a helpful message.

---

### 4) Parsing rules are too permissive and can generate wrong URLs
`parseGithub(text)` uses loose regexes like:
- `([\w.-]+)\/([\w.-]+)` matches many things that aren't GitHub repos (e.g. `foo/bar` in many contexts).
- `@(.+)` will capture too much (spaces, punctuation) if selected text includes trailing characters.
- No support for common refs: PRs, commits, compare, file paths, issue comments, full URLs.

Also, selection detection regex in `getWordRangeAtPosition`:
ts:
/[\w.-]+\/[\w.-]+(?:[@#][^\s]+)?/

This will happily include `#something` beyond issue numbers; then `parseGithub` may mis-handle.

**Improvements**
- Tighten patterns and anchor them (`^...$`) when parsing selection text.
- Explicitly support common forms:
  - `org/repo` → repo
  - `org/repo#123` → issue
  - `org/repo!123` → PR (common shorthand in some tools)
  - `org/repo@<branch|tag>` → tree
  - `org/repo@<sha>` → commit (if sha length looks like 7-40 hex)
  - `#123` → issue in remote repo
- Consider stripping surrounding punctuation: `()[]{}<>,.` before parsing.

---

### 5) Hard-coded base URL to github.com (no GitHub Enterprise support)
ts:
const base = 'https://github.com';

If someone uses GHE (e.g. `https://github.mycorp.com`), this extension won't work for `#123` or shorthand.

**Improvements**
- Allow configuration setting for base host.
- Or infer host from remote URL when using `#123` (remote parsing already extracts path; extend it to extract host too).

---

### 6) No tests for core parsing behavior
There is only the default "Sample test" scaffold:
- `src/test/extension.test.ts` is not testing `parseGithub`, remote parsing, or selection extraction.

**Improvements**
- Extract parsing into pure functions in a separate module (e.g. `src/parser.ts`) and add unit tests for many cases.
- Add tests for remote URL variants:
  - `git@github.com:org/repo.git`
  - `https://github.com/org/repo.git`
  - `ssh://git@github.com/org/repo.git`
  - enterprise hosts
- Add tests for edge cases (punctuation, trailing slashes, `org/repo#notANumber`, etc.)

---

### 7) UX: minimal feedback and no "copy URL" / preview / multi-match handling
Current UX:
- If selection is empty, it only considers one "word range".
- If not found: "No GitHub reference found".

**Improvements**
- If multiple matches exist on the line (or selection), show a quick pick list.
- Provide a secondary command: "Copy GitHub Reference URL".
- Optionally show a hover/link provider (detect patterns in text and make them clickable).

---

## Concrete improvement plan (practical, high-impact)

1) **Fix activation**
- Add `activationEvents: ["onCommand:githubRef.open"]`.

2) **Refactor parsing**
- Move `parseGithub`, `parseRemote` into `src/parser.ts`.
- Make parsing stricter and add support for PRs and commit SHAs.
- Trim surrounding punctuation before parsing.

3) **Make git remote lookup non-blocking + correct cwd**
- Use async `exec` with `{ cwd: workspaceFolder.uri.fsPath }`.
- Cache remote per workspace folder.

4) **Add unit tests**
- Test parser with a matrix of inputs → expected URLs.

---

is possible to migrate the project to use python instead of typescript and javascipts or the solution is stronly connected to these languages?

It's possible, but it's not a "migration" in the usual sense—VS Code extensions run on Node.js and are authored primarily in **TypeScript/JavaScript**. So the extension **host side** (activation, commands, `vscode` API calls like `openExternal`) is strongly tied to TS/JS.

## Option A (recommended): Keep extension in TS/JS, delegate parsing/logic to Python
- The extension stays TypeScript (thin wrapper).
- When invoked, it calls a Python script (via `child_process`) to parse the reference and return a URL.
- Pros: you can write most logic in Python.
- Cons: users must have Python installed; you must manage interpreter discovery, performance, and error handling.

For this particular project, calling Python just to do regex parsing is usually not worth it.

---

## Conclusion for **this repo**
This extension is very small and mostly VS Code API glue + a few regexes. The solution is **strongly connected** to TS/JS because of VS Code's extension model, and rewriting it to Python-only isn't realistic.

```

---

**End of Task Breakdown**
