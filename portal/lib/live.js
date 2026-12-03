// Live Supabase + Stripe test mode. Used only when demo is off and keys are set.

import { ASSISTANT_MONTHLY_LIMIT } from "./plans.js";
import { PortalError } from "./demo.js";

const SESSION_KEY = "ap-portal-session";
const VERIFIER_KEY = "ap-pkce-verifier";

export function createLiveBackend(config) {
  let session = readSession();

  async function authHeaders() {
    session = await freshSession(config, session);
    if (!session?.access_token) throw new PortalError("Sign in again.", 401);
    return {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${session.access_token}`,
    };
  }

  return {
    mode: "live",
    async restore() {
      session = await completeRedirect(config, session);
      if (!session?.access_token) return false;
      session = await freshSession(config, session);
      return Boolean(session?.access_token);
    },
    async requestMagicLink(email, businessName) {
      const clean = normalizeEmail(email);
      const verifier = randomString(64);
      sessionStorage.setItem(VERIFIER_KEY, verifier);
      sessionStorage.setItem("ap-business-draft", businessName || "");
      const challenge = await codeChallenge(verifier);
      const redirect = portalUrl();
      const res = await fetch(`${config.supabaseUrl}/auth/v1/otp?redirect_to=${encodeURIComponent(redirect)}`, {
        method: "POST",
        headers: { apikey: config.supabaseAnonKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: clean,
          create_user: true,
          code_challenge: challenge,
          code_challenge_method: "s256",
        }),
      });
      if (!res.ok) throw new PortalError(await errorMessage(res, "The sign-in email could not be sent."));
    },
    async signInWithGoogle() {
      const verifier = randomString(64);
      sessionStorage.setItem(VERIFIER_KEY, verifier);
      const challenge = await codeChallenge(verifier);
      const redirect = portalUrl();
      const url = new URL(`${config.supabaseUrl}/auth/v1/authorize`);
      url.searchParams.set("provider", "google");
      url.searchParams.set("redirect_to", redirect);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "s256");
      url.searchParams.set("apikey", config.supabaseAnonKey);
      window.location.assign(url.toString());
    },
    async signOut() {
      if (session?.access_token) {
        await fetch(`${config.supabaseUrl}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: config.supabaseAnonKey,
            Authorization: `Bearer ${session.access_token}`,
          },
        }).catch(() => {});
      }
      session = null;
      localStorage.removeItem(SESSION_KEY);
    },
    async load() {
      const headers = await authHeaders();
      const userId = jwtSubject(session.access_token);
      const [profile, plans, audits, checks, deliverables, requests, messages, usage] = await Promise.all([
        rest(config, `profiles?id=eq.${userId}&select=email,business_name`, headers),
        rest(config, `plans?select=tier,status,current_period_end,created_at&order=created_at.asc`, headers),
        rest(config, `audits?select=status,summary`, headers),
        rest(config, `audit_checks?select=check_key,label,status,weight,note`, headers),
        rest(config, `deliverables?select=id,title,kind,url,created_at&order=created_at.desc`, headers),
        rest(config, `requests?select=id,body,author_role,status,created_at&order=created_at.asc`, headers),
        rest(config, `assistant_messages?select=role,content,created_at&order=created_at.asc`, headers),
        rest(config, `assistant_usage?period_start=eq.${monthStart()}&select=message_count`, headers),
      ]);
      const row = profile[0] || {};
      return {
        email: row.email || emailFromJwt(session.access_token),
        businessName: row.business_name || sessionStorage.getItem("ap-business-draft") || "",
        plans: plans || [],
        audit: audits[0] || { status: "pending", summary: null },
        checks: checks || [],
        deliverables: deliverables || [],
        requests: requests || [],
        messages: messages || [],
        usage: {
          used: usage[0]?.message_count || 0,
          limit: ASSISTANT_MONTHLY_LIMIT,
          period: monthStart(),
        },
      };
    },
    async saveBusiness(name) {
      const headers = await authHeaders();
      const userId = jwtSubject(session.access_token);
      await rest(config, `profiles?id=eq.${userId}`, headers, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: { business_name: String(name || "").trim().slice(0, 160) },
      });
    },
    async chooseAudit() {
      const headers = await authHeaders();
      const userId = jwtSubject(session.access_token);
      const res = await fetch(`${config.supabaseUrl}/rest/v1/plans`, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ user_id: userId, tier: "audit", status: "active" }),
      });
      if (res.ok || res.status === 409) return;
      throw new PortalError(await errorMessage(res, "The free audit could not be started."));
    },
    async startCheckout(tier) {
      if (config.stripePublishableKey && config.stripePublishableKey.startsWith("pk_live_")) {
        throw new PortalError("This portal is limited to Stripe test mode.");
      }
      const headers = await authHeaders();
      const res = await fetch(`${config.supabaseUrl}/functions/v1/create-checkout-session`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new PortalError(data.error || "Checkout could not be started.");
      window.location.assign(data.url);
    },
    async addRequest(body) {
      const text = String(body || "").trim();
      if (!text) throw new PortalError("Write the change you want first.");
      const headers = await authHeaders();
      const userId = jwtSubject(session.access_token);
      await rest(config, "requests", headers, {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: { user_id: userId, body: text, author_role: "client", status: "open" },
      });
    },
    async ask(message) {
      const headers = await authHeaders();
      const res = await fetch(`${config.supabaseUrl}/functions/v1/assistant`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new PortalError(data.error || "The assistant could not answer just now.", res.status);
      return data;
    },
  };
}

async function rest(config, path, headers, init = {}) {
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method: init.method || "GET",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401) throw new PortalError("Sign in again.", 401);
  if (!res.ok) throw new PortalError(await errorMessage(res, "That could not be saved."));
  const text = await res.text();
  if (!text) return [];
  const data = JSON.parse(text);
  return Array.isArray(data) ? data : [data];
}

async function completeRedirect(config, session) {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) throw new PortalError(error);
  if (code) {
    const verifier = sessionStorage.getItem(VERIFIER_KEY) || "";
    const res = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=pkce`, {
      method: "POST",
      headers: { apikey: config.supabaseAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    if (!res.ok) throw new PortalError(await errorMessage(res, "That sign-in link has expired. Request a new one."));
    session = saveTokenResponse(await res.json());
    url.searchParams.delete("code");
    history.replaceState({}, "", `${url.pathname}${url.search}#/dashboard`);
    return session;
  }
  const hash = new URLSearchParams(url.hash.replace(/^#\/?/, "").includes("access_token") ? url.hash.slice(1) : "");
  if (hash.get("access_token")) {
    session = saveTokenResponse({
      access_token: hash.get("access_token"),
      refresh_token: hash.get("refresh_token"),
      expires_in: hash.get("expires_in") || 3600,
    });
    history.replaceState({}, "", `${url.pathname}${url.search}#/dashboard`);
  }
  return session;
}

async function freshSession(config, session) {
  if (!session?.access_token) return session;
  const expires = Number(session.expires_at || 0);
  if (expires * 1000 - Date.now() > 60_000) return session;
  if (!session.refresh_token) return session;
  const res = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!res.ok) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  return saveTokenResponse(await res.json());
}

function saveTokenResponse(data) {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function portalUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function jwtSubject(token) {
  const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  if (!payload.sub) throw new PortalError("Sign in again.", 401);
  return payload.sub;
}

function emailFromJwt(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.email || "";
  } catch {
    return "";
  }
}

function monthStart() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function normalizeEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new PortalError("Enter a valid email address.");
  return clean;
}

function randomString(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function codeChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

function base64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function errorMessage(res, fallback) {
  const data = await res.json().catch(() => ({}));
  return data.msg || data.error_description || data.message || data.error || fallback;
}
