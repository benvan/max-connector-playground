/**
 * Gmail onboarding flow — interactive guided setup.
 *
 * Step 1: Collect GCP project ID
 * Step 2: Guide through GCP setup with tailored URLs, collect client credentials
 * Step 3: OAuth browser flow (consent → local callback → token exchange)
 * Step 4: Verify Gmail API access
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
// Step 1: Collect GCP project ID
// ============================================================================

const getProject = OnboardingFlow.InputStep.create({
  label: "Google Cloud project",
  description: `You need a Google Cloud project to use the Gmail API.

If you already have one, enter its project ID below (e.g. my-project-489923).

If you need to create one:
  1. Go to https://console.cloud.google.com/projectcreate
  2. Create the project, then click "Get Started" to set up the OAuth app:
     - App name: anything (e.g. "max-connector")
     - User support email: your email
     - Audience: External
     - Contact information: your email
     - Agree and click "Create"
  3. Enter the project ID below`,
  fields: {
    projectId: { label: "GCP Project ID", type: "string", required: true },
  },
});

// ============================================================================
// Step 2: Guide GCP setup, collect client credentials
// ============================================================================

const getCredentials = OnboardingFlow.InputStep.after(getProject, {
  label: "Gmail API setup",
  description: (acc) => {
    const p = acc.projectId;
    return `Complete these steps in the Google Cloud Console:

1. Add yourself as a test user:
   https://console.cloud.google.com/auth/audience?project=${p}

2. Enable the Gmail API:
   https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${p}

3. Add the required scope (https://www.googleapis.com/auth/gmail.readonly):
   https://console.cloud.google.com/auth/scopes?project=${p}

4. Create an OAuth client (type: "Desktop app"):
   https://console.cloud.google.com/auth/clients/create?project=${p}

5. Open your client and copy the Client ID and Client Secret:
   https://console.cloud.google.com/auth/clients?project=${p}`;
  },
  fields: {
    clientId: { label: "Client ID", type: "string", required: true },
  },
  credentials: {
    [GmailClientSecret.name]: GmailClientSecret,
  },
});

// ============================================================================
// Step 3: OAuth browser flow
// ============================================================================

const authenticate = OnboardingFlow.CustomStep.after(getCredentials, {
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
      prompter.write("Opening browser for Google sign-in...\n");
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
// Step 4: Validate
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
  getProject, getCredentials, authenticate, verify,
]);
