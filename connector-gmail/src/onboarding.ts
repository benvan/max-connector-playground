/**
 * Gmail onboarding flow — interactive guided setup with branching.
 *
 * Step 1: Do you have a GCP project? (select)
 * Step 2a: If yes → collect project ID
 * Step 2b: If no → walk through project creation, collect project ID
 * Step 3: Configure project + collect client credentials (dynamic URLs)
 * Step 4: OAuth browser flow
 * Step 5: Verify Gmail API access
 */

import { OnboardingFlow } from "@max/connector";
import { GmailClientSecret, GmailAccessToken, GmailRefreshToken } from "./credentials.js";
import { ErrOAuthFailed, ErrValidationFailed } from "./errors.js";
import type { GmailConfig } from "./config.js";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const REDIRECT_URI = "http://localhost:19876/callback";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

// ============================================================================
// Step 1: Do you have a GCP project?
// ============================================================================

const hasProjectSelect = OnboardingFlow.SelectStep.create({
  label: "Do you have a Google Cloud project?",
  field: "hasProject",
  async options() {
    return [
      { label: "Yes, I have a project ID", value: "yes" },
      { label: "No, I need to create one", value: "no" },
    ];
  },
});

// ============================================================================
// Step 2a: Existing project → collect project ID
// ============================================================================

const enterProjectId = OnboardingFlow.InputStep.after(hasProjectSelect, {
  label: "Google Cloud project",
  description: "Enter your GCP project ID (e.g. my-project-489923):",
  when: (acc) => acc.hasProject === "yes",
  fields: {
    projectId: { label: "Project ID", type: "string", required: true },
  },
});

// ============================================================================
// Step 2b: New project → guide creation, collect project ID
// ============================================================================

const createProject = OnboardingFlow.CustomStep.after(hasProjectSelect, {
  label: "Create a Google Cloud project",
  when: (acc) => acc.hasProject === "no",
  async execute(_acc, _ctx, prompter) {
    prompter.write(`
Let's create a Google Cloud project.

1. Go to https://console.cloud.google.com/projectcreate
2. Pick a name and click "Create"
3. Once created, you'll land on the project dashboard.
   Go to https://console.cloud.google.com/auth/overview
   and click "Get Started" to set up the OAuth app:
     - App name: anything (e.g. "max-connector")
     - User support email: your email
     - Audience: External
     - Contact information: your email
     - Agree and click "Create"
`);
    const projectId = await prompter.ask("Enter the project ID (shown in the URL, e.g. my-project-489923): ");
    return { projectId };
  },
});

// ============================================================================
// Step 3: Configure project + collect client credentials
//
// At this point, projectId is set from either step 2a or 2b.
// Dynamic description embeds project-specific URLs.
// ============================================================================

const setupAndCredentials = OnboardingFlow.InputStep.after(enterProjectId, {
  label: "Gmail API setup",
  description: (acc) => {
    const p = acc.projectId;
    return `Complete these steps for project "${p}":

1. Add yourself as a test user:
   https://console.cloud.google.com/auth/audience?project=${p}

2. Enable the Gmail API:
   https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${p}

3. Add the required scope (gmail.readonly):
   https://console.cloud.google.com/auth/scopes?project=${p}

4. Create an OAuth client (type: "Desktop app"):
   https://console.cloud.google.com/auth/clients/create?project=${p}

5. Open your client and copy the credentials:
   https://console.cloud.google.com/auth/clients?project=${p}

If you already have a client, skip steps 4-5 and enter your existing credentials.`;
  },
  fields: {
    clientId: { label: "Client ID", type: "string", required: true },
  },
  credentials: {
    [GmailClientSecret.name]: GmailClientSecret,
  },
});

// ============================================================================
// Step 4: OAuth browser flow
// ============================================================================

const authenticate = OnboardingFlow.CustomStep.after(setupAndCredentials, {
  label: "Authenticate with Google",
  async execute(acc, ctx, prompter) {
    const clientSecret = await ctx.credentialStore.get(GmailClientSecret.name);

    const params = new URLSearchParams({
      client_id: acc.clientId,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      prompt: "consent",
    });
    const consentUrl = `${GOOGLE_AUTH_URL}?${params}`;

    const { promise: codePromise, resolve: resolveCode, reject: rejectCode } =
      Promise.withResolvers<string>();

    const server = Bun.serve({
      port: 19876,
      async fetch(req) {
        const url = new URL(req.url);
        if (url.pathname === "/callback") {
          const code = url.searchParams.get("code");
          const error = url.searchParams.get("error");

          if (error) {
            rejectCode(new Error(`Google OAuth error: ${error}`));
            return new Response(
              "<html><body><h2>Authorization failed.</h2><p>You can close this tab.</p></body></html>",
              { headers: { "Content-Type": "text/html" } },
            );
          }

          if (code) {
            resolveCode(code);
            return new Response(
              "<html><body><h2>Authorization successful!</h2><p>You can close this tab and return to the terminal.</p></body></html>",
              { headers: { "Content-Type": "text/html" } },
            );
          }

          rejectCode(new Error("No authorization code received"));
          return new Response("Missing code", { status: 400 });
        }
        return new Response("Not found", { status: 404 });
      },
    });

    try {
      prompter.write('Opening browser for Google sign-in...\n');
      prompter.write('If you see an "unverified app" warning, click "Advanced" → "Go to <app name> (unsafe)".\n\n');
      Bun.spawn(["open", consentUrl]);

      const code = await codePromise;

      prompter.write("Exchanging authorization code for tokens...\n");

      const tokenBody = new URLSearchParams({
        code,
        client_id: acc.clientId,
        client_secret: clientSecret,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      });

      const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenBody.toString(),
      });

      if (!tokenResponse.ok) {
        const text = await tokenResponse.text();
        throw ErrOAuthFailed.create({ reason: `${tokenResponse.status}: ${text}` });
      }

      const tokens = (await tokenResponse.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      };

      if (!tokens.access_token) {
        throw ErrOAuthFailed.create({ reason: "No access token in response" });
      }

      if (!tokens.refresh_token) {
        throw ErrOAuthFailed.create({
          reason: "No refresh token in response. Make sure prompt=consent is set.",
        });
      }

      await ctx.credentialStore.set(GmailAccessToken.name, tokens.access_token);
      await ctx.credentialStore.set(GmailRefreshToken.name, tokens.refresh_token);
    } finally {
      server.stop();
    }

    return {};
  },
});

// ============================================================================
// Step 5: Validate
// ============================================================================

const verify = OnboardingFlow.ValidationStep.after(authenticate, {
  label: "Verify Gmail access",
  async validate(_acc, { credentialStore }) {
    const token = await credentialStore.get(GmailAccessToken.name);

    const response = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/profile",
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      },
    );

    if (!response.ok) {
      throw ErrValidationFailed.create({
        status: response.status,
        statusText: response.statusText,
      });
    }
  },
});

// ============================================================================
// Flow
// ============================================================================

export const GmailOnboarding = OnboardingFlow.create<GmailConfig>([
  hasProjectSelect,
  enterProjectId,
  createProject,
  setupAndCredentials,
  authenticate,
  verify,
]);
