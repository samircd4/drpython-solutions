"""
Standalone login page for the Swagger UI docs.

Why this exists:
  Swagger UI's built-in OAuth2 "password" flow sends credentials as
  application/x-www-form-urlencoded, but SimpleJWT's TokenObtainPairView
  only accepts application/json.  They are incompatible out of the box.

  This view serves a self-contained HTML page that:
    1. Accepts username + password via a form.
    2. POSTs them as JSON to /auth/token/.
    3. On success, writes the access token into localStorage under the key
       Swagger UI reads when `persistAuthorization: true` is set.
    4. Redirects the browser to /docs/ where Swagger UI picks it up
       automatically and shows all lock icons as "Authorized".
"""

from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt


@csrf_exempt
def docs_login(request):
    html = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>API Login — Dr. Python Solutions</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg:        #0f1117;
      --surface:   #1a1d27;
      --border:    #2a2d3e;
      --accent:    #7c3aed;
      --accent-h:  #6d28d9;
      --text:      #e2e8f0;
      --muted:     #94a3b8;
      --err:       #f87171;
      --ok:        #34d399;
      --radius:    12px;
    }

    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg);
      font-family: 'Inter', sans-serif;
      color: var(--text);
    }

    .card {
      width: 100%;
      max-width: 420px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 2.5rem 2rem;
      box-shadow: 0 25px 60px rgba(0,0,0,.5);
    }

    .logo {
      display: flex;
      align-items: center;
      gap: .75rem;
      margin-bottom: 2rem;
    }

    .logo-icon {
      width: 44px; height: 44px;
      background: linear-gradient(135deg, var(--accent), #a855f7);
      border-radius: 10px;
      display: grid; place-items: center;
      font-size: 1.4rem;
    }

    .logo-text { line-height: 1.2; }
    .logo-text strong { font-size: 1rem; font-weight: 700; }
    .logo-text span { font-size: .75rem; color: var(--muted); }

    h1 {
      font-size: 1.4rem;
      font-weight: 700;
      margin-bottom: .35rem;
    }

    .subtitle {
      font-size: .875rem;
      color: var(--muted);
      margin-bottom: 2rem;
    }

    label {
      display: block;
      font-size: .8rem;
      font-weight: 600;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: .05em;
      margin-bottom: .4rem;
    }

    .field { margin-bottom: 1.25rem; }

    input[type=text], input[type=password] {
      width: 100%;
      padding: .75rem 1rem;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: .95rem;
      font-family: inherit;
      outline: none;
      transition: border-color .2s;
    }

    input:focus { border-color: var(--accent); }

    button[type=submit] {
      width: 100%;
      padding: .85rem;
      background: var(--accent);
      border: none;
      border-radius: 8px;
      color: #fff;
      font-size: 1rem;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: background .2s, transform .1s;
      margin-top: .5rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: .5rem;
    }

    button[type=submit]:hover  { background: var(--accent-h); }
    button[type=submit]:active { transform: scale(.98); }
    button[type=submit]:disabled { opacity: .6; cursor: not-allowed; }

    .alert {
      padding: .75rem 1rem;
      border-radius: 8px;
      font-size: .875rem;
      margin-bottom: 1.25rem;
      display: none;
    }

    .alert.error   { background: rgba(248,113,113,.12); border: 1px solid var(--err); color: var(--err); }
    .alert.success { background: rgba(52,211,153,.12);  border: 1px solid var(--ok);  color: var(--ok);  }
    .alert.show    { display: block; }

    .back-link {
      display: block;
      text-align: center;
      margin-top: 1.5rem;
      font-size: .82rem;
      color: var(--muted);
      text-decoration: none;
    }

    .back-link:hover { color: var(--accent); }

    .spinner {
      width: 18px; height: 18px;
      border: 2px solid rgba(255,255,255,.3);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin .6s linear infinite;
      display: none;
    }

    button[type=submit].loading .spinner { display: block; }
    button[type=submit].loading .btn-label { display: none; }

    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">
      <div class="logo-icon">🐍</div>
      <div class="logo-text">
        <strong>Dr. Python Solutions</strong>
        <span>API Documentation</span>
      </div>
    </div>

    <h1>Sign in to test the API</h1>
    <p class="subtitle">Your JWT token will be applied to all Swagger UI requests automatically.</p>

    <div class="alert error" id="errBox"></div>
    <div class="alert success" id="okBox"></div>

    <form id="loginForm" novalidate>
      <div class="field">
        <label for="username">Username</label>
        <input id="username" type="text" name="username" autocomplete="username" placeholder="admin" required />
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input id="password" type="password" name="password" autocomplete="current-password" placeholder="••••••••" required />
      </div>
      <button type="submit" id="submitBtn">
        <div class="spinner"></div>
        <span class="btn-label">Sign in &amp; Open Docs</span>
      </button>
    </form>

    <a class="back-link" href="/docs/">← Back to docs (unauthenticated)</a>
  </div>

  <script>
    const form    = document.getElementById('loginForm');
    const btn     = document.getElementById('submitBtn');
    const errBox  = document.getElementById('errBox');
    const okBox   = document.getElementById('okBox');

    function showErr(msg) {
      errBox.textContent = msg;
      errBox.classList.add('show');
      okBox.classList.remove('show');
    }

    function showOk(msg) {
      okBox.textContent = msg;
      okBox.classList.add('show');
      errBox.classList.remove('show');
    }

    function setLoading(on) {
      btn.disabled = on;
      btn.classList.toggle('loading', on);
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setLoading(true);
      errBox.classList.remove('show');
      okBox.classList.remove('show');

      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;

      try {
        const res  = await fetch('/auth/token/', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ username, password }),
        });

        const data = await res.json();

        if (!res.ok) {
          const msg = data?.detail || data?.non_field_errors?.[0] || 'Invalid credentials.';
          showErr('Login failed: ' + msg);
          setLoading(false);
          return;
        }

        const token = data.access;

        // ── Write token into Swagger UI's persistAuthorization localStorage key ──
        // Swagger UI reads this key on startup when persistAuthorization: true.
        const swaggerAuth = {
          BearerAuth: {
            name:   'BearerAuth',
            schema: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            value:  token,
          },
        };
        localStorage.setItem('authorized', JSON.stringify(swaggerAuth));

        // Also keep the token accessible to the frontend app.
        localStorage.setItem('access_token',  token);
        localStorage.setItem('refresh_token', data.refresh);

        showOk('✓ Authenticated! Redirecting to docs…');
        setTimeout(() => { window.location.href = '/docs/'; }, 800);

      } catch (err) {
        showErr('Network error — is the API server running?');
        setLoading(false);
      }
    });
  </script>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html; charset=utf-8")
