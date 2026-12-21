const SESSION_TTL_SECONDS = 8 * 60 * 60;
const OAUTH_STATE_TTL_SECONDS = 5 * 60;
const ALLOWED_STATUSES = new Set(["abandonat", "llegint", "llegit", "pendent"]);
const GITHUB_API_VERSION = "2026-03-10";
const loginAttempts = new Map();
let installationTokenCache = null;
let installationTokenRequest = null;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin(origin, env)) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin),
      });
    }

    if (url.pathname === "/auth/login" && request.method === "GET") {
      return startLogin(request, env);
    }

    if (url.pathname === "/auth/callback" && request.method === "GET") {
      return finishLogin(request, env);
    }

    if (!isAllowedOrigin(origin, env)) {
      return json({ error: "Origen no autoritzat." }, 403);
    }

    if (url.pathname === "/api/session" && request.method === "GET") {
      const session = await getSession(request, env);
      return apiJson(
        origin,
        session
          ? { authenticated: true, login: session.login }
          : { authenticated: false },
      );
    }

    if (url.pathname === "/api/logout" && request.method === "POST") {
      const sessionToken = bearerToken(request);
      if (sessionToken) await env.SESSIONS.delete(await sessionStorageKey(sessionToken));
      return apiJson(origin, { authenticated: false });
    }

    const bookMatch = url.pathname.match(/^\/api\/books\/([a-z0-9][a-z0-9-]*)$/);
    if (bookMatch && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session || session.login.toLowerCase() !== env.ALLOWED_GITHUB_LOGIN.toLowerCase()) {
        return apiJson(origin, { error: "Cal iniciar sessió amb el compte autoritzat." }, 401);
      }

      return updateBook(request, env, origin, bookMatch[1]);
    }

    return apiJson(origin, { error: "No s'ha trobat aquesta ruta." }, 404);
  },
};

async function startLogin(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const rate = loginAttempts.get(ip);
  if (rate && now - rate.startedAt < 60_000 && rate.count >= 10) {
    return new Response("Massa intents. Torna-ho a provar d'aquí a un minut.", {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
  if (loginAttempts.size > 2_000) {
    for (const [key, attempt] of loginAttempts) {
      if (now - attempt.startedAt >= 60_000) loginAttempts.delete(key);
    }
  }
  loginAttempts.set(
    ip,
    rate && now - rate.startedAt < 60_000
      ? { startedAt: rate.startedAt, count: rate.count + 1 }
      : { startedAt: now, count: 1 },
  );
  const state = randomToken();
  const verifier = randomToken();
  const challenge = await createCodeChallenge(verifier);
  await env.SESSIONS.put(`oauth-state:${state}`, verifier, {
    expirationTtl: OAUTH_STATE_TTL_SECONDS,
  });

  const callback = new URL("/auth/callback", request.url).toString();
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", env.GITHUB_APP_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", callback);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");

  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": `oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/auth; Max-Age=${OAUTH_STATE_TTL_SECONDS}`,
    },
  });
}

async function finishLogin(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const cookieState = readCookie(request.headers.get("Cookie"), "oauth_state");
  const stateKey = state ? `oauth-state:${state}` : "";
  const verifier = stateKey ? await env.SESSIONS.get(stateKey) : null;

  const clearStateCookie =
    "oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/auth; Max-Age=0";

  if (!state || !code || !cookieState || state !== cookieState || !verifier) {
    return redirectToSite(env, "auth_error=invalid_state", clearStateCookie);
  }
  await env.SESSIONS.delete(stateKey);

  const callback = new URL("/auth/callback", request.url).toString();
  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: env.GITHUB_APP_CLIENT_ID,
      client_secret: env.GITHUB_APP_CLIENT_SECRET,
      code,
      redirect_uri: callback,
      code_verifier: verifier,
    }),
  });
  if (!tokenResponse.ok) {
    return redirectToSite(env, "auth_error=github_exchange", clearStateCookie);
  }

  const tokenData = await tokenResponse.json();
  if (!tokenData.access_token) {
    return redirectToSite(env, "auth_error=github_exchange", clearStateCookie);
  }

  const userResponse = await fetch("https://api.github.com/user", {
    headers: githubHeaders(`Bearer ${tokenData.access_token}`),
  });
  if (!userResponse.ok) {
    return redirectToSite(env, "auth_error=github_identity", clearStateCookie);
  }

  const user = await userResponse.json();
  if (
    typeof user.login !== "string" ||
    user.login.toLowerCase() !== env.ALLOWED_GITHUB_LOGIN.toLowerCase()
  ) {
    return redirectToSite(env, "auth_error=not_authorized", clearStateCookie);
  }

  const sessionToken = randomToken();
  await env.SESSIONS.put(
    await sessionStorageKey(sessionToken),
    JSON.stringify({ login: user.login, createdAt: Date.now() }),
    { expirationTtl: SESSION_TTL_SECONDS },
  );

  return redirectToSite(env, `auth_token=${encodeURIComponent(sessionToken)}`, clearStateCookie);
}

async function updateBook(request, env, origin, slug) {
  if (slug === "prova") {
    return apiJson(origin, { error: "La fitxa de prova no es pot editar des del web." }, 404);
  }

  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return apiJson(origin, { error: "El cos de la petició ha de ser JSON." }, 415);
  }

  const bodyText = await request.text();
  if (new TextEncoder().encode(bodyText).byteLength > 1024) {
    return apiJson(origin, { error: "La petició és massa gran." }, 413);
  }

  let body;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return apiJson(origin, { error: "El JSON no és vàlid." }, 400);
  }

  const updates =
    body && body.fields && typeof body.fields === "object" && !Array.isArray(body.fields)
      ? body.fields
      : body && ["estat", "valoracio"].includes(body.field)
        ? { [body.field]: body.value }
        : null;
  if (!updates || !Object.keys(updates).length || Object.keys(updates).length > 2) {
    return apiJson(origin, { error: "Només es poden editar estat i valoració." }, 400);
  }
  for (const [field, value] of Object.entries(updates)) {
    if (!["estat", "valoracio"].includes(field) || !isAllowedValue(field, value)) {
      return apiJson(origin, { error: "El valor no és vàlid." }, 400);
    }
  }

  try {
    const installationToken = await createInstallationToken(env);
    const path = `content/llibres/${slug}.md`;
    const apiUrl = githubContentsUrl(env, path);
    const headers = githubHeaders(`Bearer ${installationToken}`);

    const currentResponse = await fetch(`${apiUrl}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`, {
      headers,
    });
    if (currentResponse.status === 404) {
      return apiJson(origin, { error: "No s'ha trobat la fitxa del llibre." }, 404);
    }
    if (!currentResponse.ok) throw new Error(`GitHub contents read failed: ${currentResponse.status}`);

    const currentFile = await currentResponse.json();
    const markdown = decodeBase64(currentFile.content);
    const frontMatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/)?.[1];
    if (!frontMatter || !/^publicar:\s*(?:true|"true"|'true')\s*$/m.test(frontMatter)) {
      return apiJson(origin, { error: "Només es poden editar llibres publicats." }, 404);
    }

    let updatedMarkdown = markdown;
    for (const [field, value] of Object.entries(updates)) {
      updatedMarkdown = replaceFrontMatterValue(updatedMarkdown, field, value);
      if (!updatedMarkdown) {
        return apiJson(origin, { error: "No s'ha pogut validar el front matter de la fitxa." }, 422);
      }
    }
    if (updatedMarkdown === markdown) {
      return apiJson(origin, { saved: true, unchanged: true });
    }

    const commitResponse = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: `Actualitza ${Object.keys(updates).join(" i ")} de ${slug}`,
        content: encodeBase64(updatedMarkdown),
        sha: currentFile.sha,
        branch: env.GITHUB_BRANCH,
      }),
    });
    if (commitResponse.status === 409 || commitResponse.status === 422) {
      return apiJson(
        origin,
        { error: "La fitxa ha canviat a GitHub. Sincronitza Obsidian i torna-ho a provar." },
        409,
      );
    }
    if (!commitResponse.ok) {
      throw new Error(`GitHub contents write failed: ${commitResponse.status}`);
    }

    const saved = await commitResponse.json();
    return apiJson(origin, {
      saved: true,
      commit: saved.commit?.sha || null,
      fields: updates,
    });
  } catch (error) {
    console.error("Book update failed", error);
    return apiJson(origin, { error: "No s'ha pogut desar el canvi a GitHub." }, 502);
  }
}

async function getSession(request, env) {
  const token = bearerToken(request);
  if (!token) return null;

  const key = await sessionStorageKey(token);
  const rawSession = await env.SESSIONS.get(key);
  if (!rawSession) return null;
  try {
    return JSON.parse(rawSession);
  } catch {
    await env.SESSIONS.delete(key);
    return null;
  }
}

async function createInstallationToken(env) {
  if (installationTokenCache && installationTokenCache.expiresAt > Date.now() + 5 * 60_000) {
    return installationTokenCache.token;
  }
  if (installationTokenRequest) return installationTokenRequest;

  installationTokenRequest = (async () => {
    const appJwt = await createAppJwt(env);
    const response = await fetch(
      `https://api.github.com/app/installations/${encodeURIComponent(env.GITHUB_APP_INSTALLATION_ID)}/access_tokens`,
      {
        method: "POST",
        headers: githubHeaders(`Bearer ${appJwt}`),
        body: JSON.stringify({
          permissions: { contents: "write" },
        }),
      },
    );
    if (!response.ok) throw new Error(`GitHub installation token failed: ${response.status}`);
    const data = await response.json();
    if (!data.token) throw new Error("GitHub installation token missing");
    const parsedExpiry = Date.parse(data.expires_at);
    installationTokenCache = {
      token: data.token,
      expiresAt: Number.isFinite(parsedExpiry) ? parsedExpiry : Date.now() + 50 * 60_000,
    };
    return data.token;
  })();

  try {
    return await installationTokenRequest;
  } finally {
    installationTokenRequest = null;
  }
}

async function createAppJwt(env) {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 8 * 60,
      iss: env.GITHUB_APP_ID,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.GITHUB_APP_PRIVATE_KEY),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${encodeBase64UrlBytes(new Uint8Array(signature))}`;
}

function githubContentsUrl(env, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${encodeURIComponent(env.GITHUB_OWNER)}/${encodeURIComponent(env.GITHUB_REPO)}/contents/${encodedPath}`;
}

function githubHeaders(authorization) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: authorization,
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
    "User-Agent": "biblioteca-modal-editor",
  };
}

export function isAllowedValue(field, value) {
  if (field === "valoracio") {
    return (
      (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 5) ||
      (typeof value === "string" && /^[0-5]$/.test(value))
    );
  }
  return field === "estat" && typeof value === "string" && ALLOWED_STATUSES.has(value);
}

export function replaceFrontMatterValue(markdown, field, value) {
  if (!["estat", "valoracio"].includes(field) || !isAllowedValue(field, value)) return null;

  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/);
  if (!match) return null;

  const lines = match[1].split(/\r?\n/);
  const matchingLines = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => new RegExp(`^${field}:\\s*`).test(line));
  if (matchingLines.length !== 1) return null;

  const { line, index } = matchingLines[0];
  const valueMatch = line.match(/^([ \t]*[A-Za-z_][A-Za-z0-9_]*:[ \t]*)(?:"[^"]*"|'[^']*'|[^#\r\n]*?)([ \t]*(?:#.*)?)$/);
  if (!valueMatch) return null;

  const oldValue = line.slice(valueMatch[1].length, line.length - valueMatch[2].length).trim();
  const formattedValue = /^["']/.test(oldValue) ? `"${String(value)}"` : String(value);
  lines[index] = `${valueMatch[1]}${formattedValue}${valueMatch[2]}`;

  const frontMatter = lines.join("\n");
  const lineEnding = markdown.includes("\r\n") ? "\r\n" : "\n";
  const replacement = `---${lineEnding}${frontMatter}${lineEnding}---`;
  return markdown.replace(match[0], replacement);
}

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  try {
    return new URL(env.SITE_URL).origin === origin;
  } catch {
    return false;
  }
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

function apiJson(origin, value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function redirectToSite(env, fragment, extraCookie) {
  const target = new URL(env.SITE_URL);
  target.hash = fragment;
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": extraCookie,
      "Referrer-Policy": "no-referrer",
    },
  });
}

function bearerToken(request) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer ([A-Za-z0-9_-]{40,})$/);
  return match ? match[1] : null;
}

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) return valueParts.join("=");
  }
  return null;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return encodeBase64UrlBytes(bytes);
}

async function createCodeChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return encodeBase64UrlBytes(new Uint8Array(digest));
}

async function sessionStorageKey(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return `session:${encodeBase64UrlBytes(new Uint8Array(digest))}`;
}

function encodeBase64Url(value) {
  return encodeBase64UrlBytes(new TextEncoder().encode(value));
}

function encodeBase64UrlBytes(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function pemToArrayBuffer(pem) {
  const isPkcs1 = pem.includes("-----BEGIN RSA PRIVATE KEY-----");
  const base64 = pem
    .replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/-----END (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const binary = atob(base64);
  const decoded = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return isPkcs1 ? wrapPkcs1AsPkcs8(decoded).buffer : decoded.buffer;
}

function wrapPkcs1AsPkcs8(pkcs1) {
  const version = Uint8Array.from([0x02, 0x01, 0x00]);
  const algorithmIdentifier = Uint8Array.from([
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
  ]);
  const privateKeyOctets = encodeDer(0x04, pkcs1);
  const contents = concatenateBytes([version, algorithmIdentifier, privateKeyOctets]);
  return encodeDer(0x30, contents);
}

function encodeDer(tag, value) {
  const length = value.length;
  let encodedLength;
  if (length < 0x80) {
    encodedLength = Uint8Array.from([length]);
  } else {
    const lengthBytes = [];
    let remaining = length;
    while (remaining > 0) {
      lengthBytes.unshift(remaining & 0xff);
      remaining >>>= 8;
    }
    encodedLength = Uint8Array.from([0x80 | lengthBytes.length, ...lengthBytes]);
  }
  return concatenateBytes([Uint8Array.from([tag]), encodedLength, value]);
}

function concatenateBytes(chunks) {
  const output = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}
