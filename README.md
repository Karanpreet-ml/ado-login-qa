# ADO AI login QA fixture

This standalone application is a disposable **non-production** target for testing ADO AI TestOps' requirement/test-case fetch, repository analysis, browser exploration, script generation and execution. It is independent of your ADO AI application. The source uses plain HTML/CSS/JavaScript and a Node.js HTTP backend.

## Requirements and local startup

- Node.js 22 or newer and npm
- No database, API keys, external services or npm runtime dependencies.

```sh
npm ci
npm test
npm start
```

Open http://localhost:3000/ and http://localhost:3000/health.
The health endpoint returns HTTP 200 and {"status":"ok","service":"ado-login-qa"}.

Dedicated public **demo** credentials (not secrets):
- Email: qa@example.test
- Password: DemoPass123!
- Incorrect password for negative cases: WrongPassword!

## Deploy to a public HTTPS URL using Render

1. Extract this ZIP. Create a new GitHub repository called ado-login-qa (public or private, as permitted by your organization). The repo root should contain package.json, server.js, package-lock.json, public/ and test/.
2. From the extracted ado-login-qa directory:

   ```sh
   git init
   git add .
   git commit -m "Add isolated QA login fixture"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/ado-login-qa.git
   git push -u origin main
   ```

3. Go to https://dashboard.render.com/ and sign in.
4. Choose **New > Web Service**. Connect the repository and select main.
5. Enter these settings:
   - Name: ado-login-qa (or another available name)
   - Language/runtime: Node
   - Build command: npm ci
   - Start command: npm start
   - Health check path: /health (advanced settings or service settings)
   - Instance: Free, if available and suitable for your testing
   - Root directory: leave blank if package.json is at the repository root.
   - No credentials or environment variables are needed. The app listens on Render's PORT automatically.
6. Deploy and wait for the service to become live. Copy the actual HTTPS URL shown in the dashboard (e.g. https://YOUR-SERVICE.onrender.com).
7. Open the URL and manually sign in with the demo credentials. Log out afterwards.
8. Check readiness from the ADO execution container, not just your laptop:

   ```sh
   curl -fsS --retry 3 --retry-delay 5 --max-time 90 https://YOUR-SERVICE.onrender.com/health
   ```

Free Render services can sleep after idle time. Warm up the service and confirm HTTP 200 before starting an ADO job. A restart clears in-memory state.

Official docs: https://render.com/docs/deploy-node-express-app , https://render.com/docs/health-checks , https://render.com/docs/free .

## Connect to ADO AI TestOps

Create a Login PBI (or use your existing one if its expected results match the fixture). Link the test cases. Configure the ADO workflow to use the exact Git repository and branch/commit deployed above, together with the actual public URL. Ensure the execution container can access both the repo and the HTTPS URL.

For Phase 0's isolated deployed-QA feasibility check, example values are:

```
BASE_URL=https://YOUR-SERVICE.onrender.com
ENVIRONMENT_TYPE=DEPLOYED_QA
ALLOWED_QA_UAT_ORIGINS=https://YOUR-SERVICE.onrender.com
NON_PRODUCTION_CONFIRMED=true
```

Use the real job ID, PBI ID, linked Test Case IDs, and the actual cloned repository path **inside** the execution container for the other required fields. The Git repository URL is not the same as REPO_PATH. Use /health as readiness check. Map these sample values to your current configuration schema; no changes to your ADO project are required by this fixture.

Login exploration/execution must start with a fresh unauthenticated browser context for each case. Use the dedicated demo credentials as test input (or inject them through the configured test-user fields if required by your implementation). A pre-authenticated storage state must not be reused for login cases. If Phase 0 optionally performs an authentication probe, use a separate disposable browser context.

## PBI and expected test cases

Title: User login and validation
Description: Allow a registered QA user to sign in with email and password. Provide clear validation, mask passwords, reject invalid credentials, lock after 5 consecutive invalid-password attempts, and redirect valid users to the dashboard.

Acceptance criteria:
- A valid email and password are required.
- Password input is masked.
- Valid credentials redirect to /dashboard and display "Dashboard" and "Welcome, QA Tester!".
- Invalid credentials show a general error.
- For the demo account, four consecutive wrong passwords must not lock the browser session. The fifth locks it and disables the sign-in button.
- Missing fields and invalid email format show the relevant field errors.
- POST /api/login with an empty JSON object returns HTTP 400.

| Existing ADO case (if applicable) | Steps | Expected result |
|---|---|---|
| #92 Valid Login Redirect | Enter valid credentials, click Sign in | /dashboard; Dashboard visible |
| #93 Password Masking | Enter password | Input type=password |
| #94 Incorrect Password | Valid demo email, wrong password, Sign in | Invalid email or password.; remains on login page |
| #95 Both Empty | Leave both blank, Sign in | Email is required.; Password is required. |
| #96 Invalid Email Format | Enter bad-email and a nonempty password, Sign in | Enter a valid email address. |
| #97 Locked After 5 | Same context, valid demo email, wrong password five times | First four show general error; fifth shows Account locked after 5 failed login attempts.; button disabled |
| #98 Partial Input | Valid email with blank password (also test reverse separately) | Password is required. (reverse: Email is required.) |
| #99 No Lockout at 4 | Same context, fail four times then use valid password | No lockout at four; valid login succeeds |
| #104 Empty JSON API | POST /api/login with Content-Type application/json and {} | HTTP 400; both field errors |

Stateful attempts must stay in the same browser context (or same cookie jar for API tests). Each separate case gets a fresh context with no inherited cookies. Lockout survives a reload in that context, but is intentionally scoped to the demo browser session, not a globally locked user account. Sessions expire after 30 minutes; no database or production auth is included. Do not use real credentials or data.

## Source and runtime boundaries

- server.js: routes, input validation, fake credential check, session state, lockout and redirect protection.
- public/login.html: login controls, labels and test IDs.
- public/login.js: requests, UI errors, navigation and disabled state.
- public/dashboard.html and dashboard.js: dashboard and logout.
- public/style.css: responsive styles.
- test/server.test.js: native Node HTTP self-tests for the fixture (not generated Playwright scripts).

No pre-written browser automation scripts are included: ADO AI should discover the browser elements and generate its own scripts. If your generator requires an existing browser automation framework in the cloned repository, initialize its supported Playwright test runner separately and deploy the same resulting commit; the fixture itself does not need Playwright as a runtime dependency.

```sh
curl -i -X POST http://localhost:3000/api/login -H 'Content-Type: application/json' -d '{}'
```

## Verification notes

The four local Node HTTP self-tests passed, covering health, served password input markup, validation, authentication, dashboard protection, logout, lockout and fresh-session isolation. Client scripts passed Node syntax checks. Full browser interaction could not be verified in the packaging workspace because its Chromium executable is unavailable; verify live UI steps after deployment. No public deployment has been performed for you.
