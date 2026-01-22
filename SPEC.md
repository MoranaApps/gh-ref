# Technical Specification: GitHub Reference Extension (gh-ref)

**Version**: 1.0  
**Last Updated**: 2026-01-21  
**Status**: Draft

---

## 1. Overview & Scope

### 1.1 Purpose
The `gh-ref` VS Code extension enables developers to quickly open GitHub URLs from text references in their editor. It parses common GitHub reference formats (e.g., `org/repo#123`, `#123`, `org/repo@branch`) and opens the corresponding GitHub page in the user's default browser.

### 1.2 Goals
- **Primary**: Provide a single command (`githubRef.open`) that parses GitHub references from the current selection or word under cursor and opens the corresponding URL
- **Secondary**: Support common GitHub reference formats including issues, PRs, branches, commits, and repository URLs
- **Tertiary**: Enable configuration for GitHub Enterprise instances
- **Quality**: Maintain fast, non-blocking operation with proper error handling

### 1.3 Non-Goals
- Full GitHub API integration (no network calls for metadata)
- Inline editing or manipulation of GitHub issues/PRs
- Authentication or private repository access
- GitHub Gist support (out of scope for v1)
- Multi-platform git providers (GitLab, Bitbucket, etc.)

### 1.4 Scope Boundaries
This specification covers:
- ✅ Parsing logic for GitHub references
- ✅ Git remote URL resolution
- ✅ VS Code command registration and activation
- ✅ Configuration settings for GitHub host
- ✅ Unit and integration testing
- ✅ CI/CD pipeline requirements

Out of scope:
- ❌ Network requests to GitHub API
- ❌ Custom UI panels or webviews
- ❌ Git operations beyond reading remote URL
- ❌ Multi-repository workspace orchestration

---

## 2. Glossary & Invariants

### 2.1 Terms
- **GitHub Reference**: A text pattern representing a GitHub resource (issue, PR, commit, branch, repository)
- **Remote URL**: The git remote origin URL for the current workspace folder
- **Workspace Folder**: A VS Code workspace folder containing a git repository
- **Base Host**: The GitHub server hostname (default: `github.com`, configurable for GitHub Enterprise)
- **Selection**: The currently selected text in the active editor, or the word range under cursor if selection is empty

### 2.2 Invariants
1. **Non-blocking**: No synchronous shell execution; all git operations must be async
2. **Workspace-scoped**: Git remote resolution always uses the workspace folder of the active document
3. **Fail-safe**: Invalid references show a warning message but never throw unhandled errors
4. **Deterministic**: Same input text + same git remote → same output URL
5. **Backward Compatible**: Command ID `githubRef.open` and keybinding behavior remain stable

---

## 3. Interfaces & Contracts

### 3.1 Supported Reference Formats

All patterns are case-sensitive for org/repo names (GitHub standard). Surrounding punctuation (`()[]{},.;:!?"'`) should be trimmed before parsing.

| Format | Example | Output URL | Notes |
|--------|---------|------------|-------|
| Full issue reference | `owner/repo#123` | `https://github.com/owner/repo/issues/123` | Most explicit form |
| Shorthand issue | `#123` | `https://github.com/{remote-owner}/{remote-repo}/issues/123` | Requires git remote resolution |
| Pull request | `owner/repo!123` | `https://github.com/owner/repo/pull/123` | Alternative shorthand |
| Branch/tag reference | `owner/repo@branch-name` | `https://github.com/owner/repo/tree/branch-name` | @ indicates ref |
| Commit SHA (7-40 hex) | `owner/repo@a1b2c3d` | `https://github.com/owner/repo/commit/a1b2c3d` | If SHA-like pattern |
| Repository only | `owner/repo` | `https://github.com/owner/repo` | Repo landing page |
| Full GitHub URL | `https://github.com/owner/repo/issues/123` | (pass-through) | No transformation needed |

**Regex Patterns** (implementation reference):
```
Full issue:   ^([\w.-]+)/([\w.-]+)#(\d+)$
Shorthand:    ^#(\d+)$
Pull request: ^([\w.-]+)/([\w.-]+)!(\d+)$
Branch/tag:   ^([\w.-]+)/([\w.-]+)@([^@]+)$
Commit SHA:   ^([\w.-]+)/([\w.-]+)@([a-f0-9]{7,40})$  (must check hex length)
Repository:   ^([\w.-]+)/([\w.-]+)$
```

### 3.2 Git Remote URL Parsing

Supported remote URL formats:
```
SSH (git@):         git@github.com:owner/repo.git          → owner/repo
HTTPS:              https://github.com/owner/repo.git      → owner/repo
SSH (ssh://):       ssh://git@github.com/owner/repo.git    → owner/repo
GitHub Enterprise:  git@github.mycorp.com:owner/repo.git   → owner/repo
                    https://github.mycorp.com/owner/repo.git → owner/repo
```

**Extraction Rules**:
1. Match known patterns (SSH, HTTPS, ssh://)
2. Extract `owner/repo` path segment
3. Strip `.git` suffix if present
4. For enterprise: extract host separately for base URL construction

**Error Cases**:
- No git remote configured → return `null`, show: "No git remote found in workspace folder"
- Unsupported remote format → return `null`, show: "Unsupported git remote URL format"

### 3.3 VS Code Commands

#### Command: `githubRef.open`
**Title**: "Open GitHub Reference"  
**Keybinding**: `Ctrl+Alt+G` (Windows/Linux), `Cmd+Alt+G` (macOS)  
**When**: `editorTextFocus`

**Behavior**:
1. Get active text editor
2. If selection is empty, expand to word range matching: `/[\w.-]+\/[\w.-]+(?:[@#!][^\s]+)?/`
3. Extract text from selection/range
4. Trim surrounding punctuation
5. Parse text using reference format rules
6. If `#123` shorthand, resolve git remote asynchronously
7. If URL found, open via `vscode.env.openExternal()`
8. If not found, show warning: "No GitHub reference found"

**Error Messages**:
- `"No GitHub reference found"` - Text doesn't match any supported format
- `"No git remote found in workspace folder"` - `#123` used but no git remote configured
- `"Unsupported git remote URL format"` - Git remote exists but can't be parsed

#### Command: `githubRef.copyUrl` (Optional Enhancement)
**Title**: "Copy GitHub Reference URL"  
**Behavior**: Same as `open` but copies URL to clipboard instead of opening browser

### 3.4 Configuration Settings

#### `githubRef.baseUrl` (string)
**Default**: `"https://github.com"`  
**Description**: "Base URL for GitHub server (use custom URL for GitHub Enterprise)"  
**Example**: `"https://github.mycorp.com"`  
**Validation**: Must be a valid HTTPS URL

#### `githubRef.enableCaching` (boolean) (Optional)
**Default**: `true`  
**Description**: "Cache git remote URLs per workspace folder to improve performance"

#### `githubRef.timeout` (number) (Enterprise)
**Default**: `5000`  
**Description**: "Timeout in milliseconds for git command execution (prevents hanging on slow/unavailable git)"  
**Range**: 1000-30000  
**Example**: `10000` (10 seconds for slow enterprise networks)

#### `githubRef.proxySupport` (boolean) (Enterprise)
**Default**: `true`  
**Description**: "Respect VS Code's http.proxy settings when validating URLs (enterprise proxy environments)"

#### `githubRef.telemetry.enabled` (boolean) (Enterprise)
**Default**: `false`  
**Description**: "Enable anonymous usage telemetry for diagnostics (respects global telemetry settings)"

#### `githubRef.security.allowedHosts` (array) (Enterprise)
**Default**: `[]` (all hosts allowed)  
**Description**: "Whitelist of allowed GitHub hosts (e.g., ['github.com', 'github.mycorp.com']). Empty array allows all hosts."  
**Example**: `["github.com", "github.enterprise.local"]`  
**Use Case**: Restrict extension to only open URLs from approved enterprise GitHub instances

### 3.5 Activation Events

**Required**: `"activationEvents": ["onCommand:githubRef.open"]`

Without activation events, the extension may not be loaded when the command is invoked, causing the command to fail silently or show "command not found" error.

---

## 4. Data & Storage Schemas

### 4.1 Git Remote Cache (In-Memory)
If caching is enabled, maintain a map:
```typescript
Map<string, { remote: string, timestamp: number }>
// Key: workspace folder URI (fsPath)
// Value: { remote: parsed owner/repo, timestamp: Date.now() }
```

**Cache Invalidation**:
- Clear cache on workspace folder change
- Optional: TTL of 5 minutes (configurable)

### 4.2 Telemetry Data (Optional, Enterprise)
If telemetry is enabled (`githubRef.telemetry.enabled: true`):
```typescript
{
  event: "referenceOpened",
  properties: {
    referenceType: "issue" | "pr" | "commit" | "branch" | "repo",
    wasShorthand: boolean,
    hadPunctuation: boolean,
    executionTimeMs: number,
    // NO user data, repo names, or URLs included
  }
}
```

**Privacy Guarantee**: Telemetry never includes:
- Repository names or URLs
- User identifiers
- File paths or content
- IP addresses or location data

**Compliance**: Respects VS Code global telemetry setting (`telemetry.telemetryLevel`)

### 4.3 No Persistent Storage
Extension does not write to disk or maintain state between sessions (cache is in-memory only).

---

## 5. Algorithms & Rules

### 5.1 Git Remote Resolution (Async)

**Input**: Workspace folder URI  
**Output**: `{ owner: string, repo: string, host?: string } | null`

**Algorithm**:
```
1. Check cache for workspace folder
2. If cache hit and not expired, return cached value
3. Determine workspace folder from active document URI
4. If no workspace folder, return null
5. Execute `git config --get remote.origin.url` with cwd = workspace folder path (async)
   - Apply timeout from githubRef.timeout setting (default 5s)
   - If timeout exceeded, log warning and return null
6. Parse remote URL using regex patterns
7. Extract owner/repo and optionally host
8. Validate host against allowedHosts whitelist (if configured)
9. Cache result with timestamp
10. Return { owner, repo, host }
```

**Performance Budget**: 
- < 50ms for cached lookups
- < 500ms for fresh git command execution (normal networks)
- < 5000ms timeout for slow/unavailable git (enterprise networks)

**Enterprise Considerations**:
- Timeout prevents indefinite hangs on network-mounted git repos
- Host validation ensures only approved enterprise GitHub instances are accessed
- Graceful degradation when git is slow or unavailable

### 5.2 Reference Parsing (Synchronous)

**Input**: Trimmed text string  
**Output**: GitHub URL string | null

**Algorithm**:
```
1. Trim surrounding punctuation: /^[()[\]{},.;:!?"']+|[()[\]{},.;:!?"']+$/g
2. Try full issue pattern: owner/repo#123
3. Try pull request pattern: owner/repo!123
4. Try commit/branch pattern: owner/repo@ref
   - If ref matches /^[a-f0-9]{7,40}$/, use /commit/ endpoint
   - Else use /tree/ endpoint
5. Try shorthand issue: #123
   - Requires async git remote resolution
6. Try repository pattern: owner/repo
7. If all fail, return null
```

**Determinism**: Pure function for all patterns except `#123` (depends on git remote)

### 5.3 Multi-Match Handling (Future Enhancement)

If multiple patterns found in selection:
1. Detect all matches via regex `/[\w.-]+\/[\w.-]+(?:[@#!]\S+)?/g`
2. If > 1 match, show QuickPick with URL previews
3. User selects desired reference
4. Open selected URL

---

## 5A. Enterprise Security & Compliance

### 5A.1 Security Model

**Threat Model**:
- **Untrusted Input**: User selections may contain malicious patterns designed to open unauthorized URLs
- **Git Command Injection**: Git remote URLs could contain shell metacharacters
- **Information Disclosure**: Git remotes may expose internal network topology or repository structure

**Mitigations**:
1. **URL Validation**: All constructed URLs validated against HTTPS scheme and allowed hosts whitelist
2. **Input Sanitization**: Git command uses safe shell escaping (exec with array args)
3. **Host Whitelisting**: `githubRef.security.allowedHosts` restricts which domains can be opened
4. **No Network Calls**: Extension never makes HTTP requests (only opens browser URLs via OS)
5. **Read-Only Git Access**: Only reads git config, never modifies repository state

**Compliance Features**:
- **SOC 2 Alignment**: Audit logging via telemetry (when enabled, respects user privacy)
- **GDPR Compliance**: No PII collected, telemetry respects global settings, transparent data handling
- **Zero Trust**: No authentication tokens stored, no credential handling
- **Air-Gapped Support**: Extension works fully offline (no internet connectivity required)

### 5A.2 Data Privacy & Retention

**Data Collection** (when telemetry enabled):
- ✅ Anonymous usage metrics (reference types, execution times)
- ❌ No repository names, URLs, file paths, or user identifiers

**Data Storage**:
- In-memory cache only (cleared on VS Code restart)
- No persistent storage or file system writes
- No data transmitted to external services

**User Control**:
- Respects VS Code global telemetry setting
- Per-extension telemetry toggle (`githubRef.telemetry.enabled`)
- Cache can be disabled (`githubRef.enableCaching: false`)

### 5A.3 Enterprise Network Requirements

**Proxy Support**:
- Respects VS Code `http.proxy` and `http.proxyAuthorization` settings
- No direct internet access required (extension only opens URLs via browser)
- Works behind corporate firewalls and air-gapped networks

**Timeout Handling**:
- Configurable timeout prevents hangs on slow networks
- Graceful degradation when git is unavailable
- User feedback for timeout errors

**Certificate Validation**:
- Defers to VS Code's certificate settings (`http.proxyStrictSSL`)
- Supports corporate CA certificates

---

## 6. VS Code Integration Details

### 6.1 Extension Entry Point
**File**: `src/extension.ts`  
**Export**: `activate(context: vscode.ExtensionContext)`

**Activation Lifecycle**:
1. VS Code loads extension on `onCommand:githubRef.open`
2. `activate()` registers command handler
3. Command handler executes on user invocation
4. No background tasks or persistent listeners

### 6.2 Commands Registration
```typescript
context.subscriptions.push(
  vscode.commands.registerCommand('githubRef.open', async () => {
    // Implementation
  })
);
```

### 6.3 Keybindings
```json
{
  "command": "githubRef.open",
  "key": "ctrl+alt+g",
  "mac": "cmd+alt+g",
  "when": "editorTextFocus"
}
```

### 6.4 Settings Contribution
```json
{
  "contributes": {
    "configuration": {
      "title": "GitHub Reference",
      "properties": {
        "githubRef.baseUrl": {
          "type": "string",
          "default": "https://github.com",
          "description": "Base URL for GitHub server"
        }
      }
    }
  }
}
```

### 6.5 Providers (Optional Enhancements)

#### DocumentLinkProvider
Automatically detect GitHub references in text and make them clickable.

**Implementation**:
```typescript
vscode.languages.registerDocumentLinkProvider(
  { scheme: 'file' },
  new GitHubLinkProvider()
);
```

#### HoverProvider (Future)
Show URL preview on hover over detected reference.

### 6.6 Workspace Trust
Extension does not require workspace trust (no arbitrary code execution, only read-only git operations).

---

## 7. QA & CI Pipeline Requirements

### 7.1 Unit Tests

**Test Coverage Targets**: ≥ 80% for parsing logic

**Test Cases** (minimum):
1. **Parsing Tests** (`src/parser.test.ts`):
   - Each supported reference format → expected URL
   - Invalid formats → null
   - Punctuation trimming edge cases
   - Empty/whitespace inputs
   - Malformed patterns (e.g., `owner/repo#abc`, `#`, `owner/`)

2. **Remote Parsing Tests**:
   - SSH format: `git@github.com:owner/repo.git`
   - HTTPS format: `https://github.com/owner/repo.git`
   - SSH URL format: `ssh://git@github.com/owner/repo.git`
   - Enterprise hosts
   - Invalid/unsupported formats
   - Missing `.git` suffix

3. **Edge Cases**:
   - Unicode in org/repo names (if supported by GitHub)
   - Very long reference strings
   - Nested references: `"check out owner/repo#123 and owner/repo!456"`

### 7.2 Integration Tests

**Test Cases**:
1. Command registration and invocation
2. Selection extraction (empty vs non-empty)
3. Word range detection at cursor
4. Configuration setting read/write
5. Mock git command execution (async)

**Test Framework**: `@vscode/test-cli` + Mocha (existing setup)

### 7.3 Linting & Type Checking

**Linter**: ESLint with `typescript-eslint`  
**Config**: `eslint.config.mjs`  
**Command**: `npm run lint`

**Type Checker**: TypeScript strict mode  
**Config**: `tsconfig.json`  
**Command**: `npm run compile`

**Pre-commit Requirements**:
- Zero lint errors
- Zero TypeScript errors
- All tests passing

### 7.4 CI Workflow (GitHub Actions)

**Triggers**: Push to `main`, Pull Requests

**Jobs**:
1. **Build & Lint**
   - Install dependencies (`npm ci`)
   - Compile TypeScript (`npm run compile`)
   - Run linter (`npm run lint`)
   - Fail on warnings

2. **Test**
   - Run unit tests (`npm test`)
   - Generate coverage report (optional: upload to Codecov)
   - Require ≥ 80% coverage

3. **Package**
   - Run `vsce package` (requires `@vscode/vsce`)
   - Upload `.vsix` artifact
   - Validate package size < 1MB
   - Sign package with enterprise certificate (optional)

4. **Security Scanning**
   - Run dependency vulnerability scan (`npm audit`)
   - Fail on high/critical vulnerabilities
   - SBOM generation (Software Bill of Materials)

5. **CodeQL** (Enterprise Security)
   - Run CodeQL analysis for JavaScript/TypeScript
   - Fail on high/critical vulnerabilities
   - SARIF upload to GitHub Security tab

**Enterprise CI Requirements**:
- **Reproducible Builds**: Lock dependencies with `package-lock.json`
- **Supply Chain Security**: Verify package signatures, scan dependencies
- **Compliance Artifacts**: Generate SBOM, vulnerability reports, test coverage
- **Air-Gapped CI**: Support for private npm registries and offline builds

4. **CodeQL** (Optional Security Scan)
   - Run CodeQL analysis for JavaScript/TypeScript
   - Fail on high/critical vulnerabilities

**Artifacts**:
- `github-ref-{version}.vsix` (extension package)
- Test coverage report (HTML)

### 7.5 Enterprise Deployment & Distribution

**Deployment Options**:
1. **VS Code Marketplace** (Public)
   - Standard deployment for open-source version
   - Automatic updates via VS Code

2. **Private Extension Marketplace** (Enterprise)
   - Self-hosted marketplace for air-gapped environments
   - Controlled update cycles (quarterly/monthly)
   - Internal approval workflow

3. **VSIX Direct Install** (Enterprise)
   - Manual installation via IT department
   - Group Policy deployment for Windows domains
   - Puppet/Ansible automation for Linux/macOS

**Version Management**:
- **Semantic Versioning**: MAJOR.MINOR.PATCH
- **LTS Branches**: Long-term support for enterprise versions (1.x, 2.x)
- **Deprecation Policy**: 6-month notice for breaking changes
- **Migration Guides**: Documentation for major version upgrades

**Release Cadence**:
- **Regular Releases**: Monthly feature releases (1.1.0, 1.2.0, ...)
- **Patch Releases**: Weekly security/bug fixes (1.1.1, 1.1.2, ...)
- **LTS Releases**: Quarterly stable releases for enterprises

### 7.6 Operational Monitoring & Support

**Diagnostics & Logging**:
- Extension output channel: `GitHub Reference`
- Log levels: ERROR, WARN, INFO, DEBUG (configurable)
- Structured logging for enterprise log aggregation (JSON format option)

**Health Checks**:
- Command palette: "GitHub Reference: Check Configuration"
- Validates settings, tests git access, verifies host connectivity
- Outputs diagnostic report for support tickets

**Support Channels**:
- GitHub Issues (public bugs/features)
- Enterprise support portal (SLA-backed)
- Internal documentation wiki (troubleshooting, FAQs)

**Telemetry Dashboard** (Enterprise):
- Aggregated usage metrics (no PII)
- Error rates and performance trends
- Adoption tracking across organization

### 7.7 Manual Testing Checklist

Before release:
- [ ] Install `.vsix` in clean VS Code instance
- [ ] Test all reference formats in test file
- [ ] Test in workspace without git remote
- [ ] Test in multi-root workspace
- [ ] Test with GitHub Enterprise URL configured
- [ ] Test keybinding: `Ctrl+Alt+G` / `Cmd+Alt+G`
- [ ] Verify no console errors in VS Code Developer Tools

**Enterprise Pre-Release Checklist**:
- [ ] Test with corporate proxy configuration
- [ ] Test with allowed hosts whitelist enabled
- [ ] Test timeout handling with slow git access
- [ ] Verify telemetry respects global settings
- [ ] Test in air-gapped environment (no internet)
- [ ] Review security scan results (CodeQL, npm audit)
- [ ] Validate SBOM completeness
- [ ] Test deployment via Group Policy / Ansible
- [ ] Run diagnostic health check command
- [ ] Verify structured logging output

---

## 8. Acceptance Criteria & Definition of Done

### 8.1 Phase 1: Critical Fixes (MVP)

**Must Have**:
- [x] `activationEvents` includes `onCommand:githubRef.open`
- [ ] Git remote resolution is async (no `execSync`)
- [ ] Git command runs in correct workspace folder path
- [ ] Git command has configurable timeout (default 5s)
- [ ] All existing reference formats still work
- [ ] Unit tests for parsing logic (≥ 10 test cases)
- [ ] No regression in existing behavior

**Success Metrics**:
- Extension activates reliably on command invocation
- No blocking operations on extension host
- Tests pass on CI

### 8.2 Phase 2: Enhanced Parsing (Recommended)

**Should Have**:
- [ ] Support for PR references: `owner/repo!123`
- [ ] Commit SHA detection: `owner/repo@a1b2c3d` → `/commit/`
- [ ] Punctuation trimming before parsing
- [ ] Stricter regex patterns (anchored with `^...$`)
- [ ] Unit tests for all new formats (≥ 20 test cases total)
- [ ] Integration tests for command execution

**Success Metrics**:
- All formats in spec table work correctly
- No false positives from loose regex
- Test coverage ≥ 80%

### 8.3 Phase 3: Configuration & Enterprise Support (Recommended)

**Should Have**:
- [ ] Configuration setting: `githubRef.baseUrl`
- [ ] Configuration setting: `githubRef.timeout` (enterprise networks)
- [ ] Configuration setting: `githubRef.security.allowedHosts` (host whitelist)
- [ ] Auto-detect host from git remote for `#123` references
- [ ] Settings validation (must be valid HTTPS URL)
- [ ] Tests for enterprise URL scenarios
- [ ] Proxy support documentation
- [ ] Air-gapped environment testing

**Success Metrics**:
- Enterprise users can configure custom host
- `#123` references respect custom host
- Configuration changes take effect immediately
- Extension works behind corporate proxies
- Host whitelist prevents unauthorized URL opens

### 8.4 Phase 4: Security & Compliance (Enterprise)

**Should Have**:
- [ ] Telemetry implementation (respects global settings)
- [ ] Privacy-preserving telemetry (no PII)
- [ ] Security scan in CI (CodeQL + npm audit)
- [ ] SBOM generation
- [ ] Structured logging for enterprise log aggregation
- [ ] Health check diagnostic command
- [ ] Documentation: security model, threat analysis, compliance features

**Success Metrics**:
- Zero high/critical vulnerabilities in dependencies
- CodeQL passes with no security issues
- Telemetry complies with GDPR/privacy regulations
- Diagnostic command helps troubleshoot 80% of issues
- SBOM available for security audits

### 8.5 Phase 5: UX Enhancements (Optional)

**Nice to Have**:
- [ ] Command: `githubRef.copyUrl` (copy instead of open)
- [ ] Multi-match detection with QuickPick
- [ ] DocumentLinkProvider for clickable references
- [ ] Hover preview showing resolved URL
- [ ] Status bar indicator for detected references

**Success Metrics**:
- User satisfaction (GitHub issues, reviews)
- Reduced time to open references
- Increased adoption

### 8.6 Phase 6: CI/CD & Automation (Recommended)

**Should Have**:
- [ ] GitHub Actions workflow for build/test/lint
- [ ] Automated package generation on release
- [ ] Code coverage reporting
- [ ] Dependency vulnerability scanning (npm audit)
- [ ] CodeQL security scanning
- [ ] SBOM artifact generation

**Enterprise CI/CD**:
- [ ] Reproducible builds with locked dependencies
- [ ] Package signing for enterprise distribution
- [ ] Private registry support (air-gapped builds)
- [ ] Automated deployment to private marketplace

**Success Metrics**:
- CI passes on all PRs
- Automated releases reduce manual work
- Security vulnerabilities detected early
- Supply chain security validated

### 8.7 Definition of Done (All Phases)

A task is complete when:
1. ✅ Code changes are committed and pushed
2. ✅ All unit tests pass locally and on CI
3. ✅ Linter and type checker report zero errors
4. ✅ Manual testing confirms expected behavior
5. ✅ Documentation updated (README, CHANGELOG)
6. ✅ Code review approved (if applicable)
7. ✅ No new console errors or warnings in VS Code

**Enterprise Definition of Done** (additional criteria):
8. ✅ Security scan passes (no high/critical vulnerabilities)
9. ✅ Privacy review completed (telemetry, data handling)
10. ✅ Performance benchmarks met (timeout handling, cache performance)
11. ✅ Operational testing (proxy, air-gapped, enterprise hosts)
12. ✅ SBOM updated and validated
13. ✅ Release notes include security/compliance changes
14. ✅ Migration guide provided for breaking changes

---

## 9. Implementation Options

### 9.1 Minimal (Quick Fix)
**Effort**: ~2 hours  
**Changes**:
- Add `activationEvents`
- Make git remote async with basic caching
- Add 5-10 unit tests for existing behavior

**Trade-offs**: Doesn't address parsing weaknesses or enterprise support

### 9.2 Proper Refactor (Recommended)
**Effort**: ~1-2 days  
**Changes**:
- Extract parsing to `src/parser.ts` module
- Async git remote with workspace-scoped caching
- Support PR syntax and commit SHAs
- Configuration for base URL
- Comprehensive unit tests (≥ 20 cases)
- Integration tests

**Trade-offs**: More effort, but production-ready quality

### 9.3 Enterprise-Ready (Recommended for Organizations)
**Effort**: ~3-5 days  
**Changes**:
- All of "Proper Refactor" plus:
- Enterprise configuration options (timeout, allowed hosts, proxy support)
- Security features (host whitelisting, URL validation)
- Privacy-compliant telemetry (optional, respects global settings)
- Structured logging for enterprise log aggregation
- Health check diagnostic command
- CI/CD with security scanning (CodeQL, npm audit, SBOM)
- Documentation: security model, deployment guides, troubleshooting

**Trade-offs**: Higher initial effort, but meets enterprise security, compliance, and operational requirements

**Enterprise Value**:
- Reduced security review time (built-in compliance)
- Lower support burden (diagnostics, logging)
- Faster enterprise adoption (IT-approved deployment options)
- Risk mitigation (host whitelisting, timeout handling)

### 9.4 Feature-Rich (Future)
**Effort**: ~3-5 days  
**Changes**:
- All of "Enterprise-Ready" plus:
- DocumentLinkProvider for clickable links
- QuickPick for multi-match selection
- Copy URL command
- Hover preview
- Status bar integration
- Advanced telemetry dashboard

**Trade-offs**: Significant effort, high maintenance

---

## 10. Open Questions & Ambiguities

1. **Issue vs PR Handling**: Should `#123` open as issue or PR by default? Or attempt to detect context?
   - **Recommendation**: Always use `/issues/` endpoint; GitHub redirects if it's actually a PR

2. **Host Precedence**: If both `githubRef.baseUrl` setting and git remote host are available, which takes precedence?
   - **Recommendation**: Git remote host (more specific) > setting (fallback)

3. **Link Provider Default**: Should DocumentLinkProvider be enabled by default or opt-in?
   - **Recommendation**: Opt-in initially (setting `githubRef.enableLinkProvider: false` by default)

4. **Workspace Trust**: Does extension need to request workspace trust for git operations?
   - **Recommendation**: No, read-only git config is safe

5. **Multi-Root Workspace**: If document is not in any workspace folder, should we search all folders or fail gracefully?
   - **Recommendation**: Fail gracefully with message "Open a file within a git repository to use shorthand references"

6. **URL Validation**: Should we validate that the constructed URL is reachable before opening?
   - **Recommendation**: No, keep extension lightweight and offline-friendly

---

## 11. Change Control

### 11.1 Breaking Changes (Require Major Version Bump)
- Changing command ID `githubRef.open`
- Removing support for existing reference formats
- Changing default keybinding

### 11.2 Non-Breaking Changes (Minor/Patch)
- Adding new reference formats
- Adding configuration settings (with sensible defaults)
- Performance improvements
- Bug fixes in parsing logic
- New optional commands

### 11.3 Approval Requirements
- **Code Changes**: PR review by repo maintainer
- **Contract Changes**: Update this SPEC.md and notify in CHANGELOG
- **Test Plan Changes**: Review with QA/SDET (if applicable)

---

## 12. Verification Scripts & Test References

### 12.1 Test Files
- `src/test/parser.test.ts` - Unit tests for parsing functions
- `src/test/extension.test.ts` - Integration tests for command execution
- `src/test/remote.test.ts` - Unit tests for remote URL parsing

### 12.2 Manual Verification
Create test file `test-references.md` with:
```markdown
# GitHub Reference Test Cases

1. Full issue: MoranaApps/gh-ref#123
2. Shorthand: #456
3. Pull request: MoranaApps/gh-ref!789
4. Branch: MoranaApps/gh-ref@main
5. Commit: MoranaApps/gh-ref@a1b2c3d4e5f
6. Repository: MoranaApps/gh-ref
7. With punctuation: (see MoranaApps/gh-ref#999)
```

**Verification Steps**:
1. Open file in VS Code with extension installed
2. Place cursor on each reference
3. Press `Ctrl+Alt+G` (or `Cmd+Alt+G`)
4. Verify correct URL opens in browser

### 12.3 CI Verification
- GitHub Actions workflow: `.github/workflows/ci.yml`
- Status badge in README: `![CI](https://github.com/MoranaApps/gh-ref/workflows/CI/badge.svg)`

---

## Appendix A: Copilot Chat Conversation Export (Source Material)

The following is the complete Copilot Chat conversation that served as the source material for this specification:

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

## Appendix B: Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-01-21 | Specification Master | Initial specification based on Copilot chat export |

---

**End of Specification**
