# Authentication

## Overview

The app uses [better-auth](https://www.better-auth.com/) with Google OAuth for authentication. Only the site owner, project members and people invited to a project can sign in with their Google account.

## How It Works

1. User clicks "Sign in with Google"
2. Google authenticates the user and redirects back to the app
3. The server refuses anyone who is not the site owner, a project member or invited, and sends them back to `/login` with an explanation. The email must be verified by Google
4. better-auth creates a session and stores user info in the database
5. Invitations for the user's email become project memberships
6. After sign-in, user is redirected to the original page (or `/admin` by default)

## Environment Variables

Copy `.env.example` to `.env` and fill in:

| Variable                         | Description                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `NUXT_AUTH_SECRET`               | Random 32+ char string for signing tokens, e.g. from `openssl rand -base64 32` |
| `NUXT_PUBLIC_AUTH_URL`           | App base URL (e.g., `http://localhost:3000`)                                   |
| `NUXT_AUTH_GOOGLE_CLIENT_ID`     | From Google Cloud Console                                                      |
| `NUXT_AUTH_GOOGLE_CLIENT_SECRET` | From Google Cloud Console                                                      |
| `NUXT_PUBLIC_MOCK_AUTH`          | Set to `true` to bypass auth (dev only)                                        |
| `NUXT_OWNER_EMAIL`               | Google email of the site owner; when empty, nobody can create projects         |
| `NUXT_MCP_TOKEN`                 | Bearer token for the MCP server, e.g. from `openssl rand -base64 32`           |
| `NUXT_MCP_USER_EMAIL`            | Email of the user the MCP server acts as                                       |

## Google OAuth Setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/)
2. Configure OAuth consent screen (External, add email/profile scopes)
3. Create OAuth 2.0 credentials (Web application type)
4. Add authorized origins and redirect URIs for each environment:
   - Origin: `https://your-app.com`
   - Redirect: `https://your-app.com/api/auth/callback/google`
   - For local development, the same two with `http://localhost:3000`

## Login Rate Limit

In production, better-auth allows each IP address 3 requests in 10 seconds to a login path. [Production Deployment](production-deployment.md#visitor-ip-address) describes how it gets the visitor's address behind Cloudflare and Traefik.

## Mock Auth Mode

For local development without Google OAuth setup, set `NUXT_PUBLIC_MOCK_AUTH=true`. This bypasses real authentication and uses a predefined mock user.

## MCP Server

The MCP server at `/mcp` doesn't use sessions. A client sends `Authorization: Bearer <NUXT_MCP_TOKEN>` and then acts as the user with `NUXT_MCP_USER_EMAIL`, with that user's project roles. Requests get 401 when the token is wrong or not configured, and when no such user has signed in yet. In mock auth mode the client acts as the mock user, but still needs the token.

## Key Design Decision

**Signing in requires an invitation** - The site owner, set by `NUXT_OWNER_EMAIL`, is the only one who gets in without one and the only one who can create projects. A project owner can invite an email before that person has ever signed in. The app sends no email about it. The check is `canSignIn` in `server/utils/siteAccess.ts`. Removing a user from their last project also ends their sessions.
