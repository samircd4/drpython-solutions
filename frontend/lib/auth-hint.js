// "Probably signed in" hint on <html data-auth="in">, so the navbar can show an avatar
// placeholder instead of flashing "Sign in" before the user loads.
//
// The server can't know (tokens live in localStorage), so AUTH_HINT_SCRIPT runs inline in
// <head> before the first paint. CSS reads the attribute through the `signed-in:` variant
// (app/globals.css). Token writes and clears in lib/api.js keep it in sync afterwards.

export const AUTH_HINT_ATTR = 'data-auth';

/** Inline <head> script: set the hint when an access token is stored. Never throws. */
export const AUTH_HINT_SCRIPT = `try{if(localStorage.getItem('access_token'))document.documentElement.setAttribute('${AUTH_HINT_ATTR}','in')}catch(e){}`;

export function markSignedIn() {
    if (typeof document !== 'undefined') document.documentElement.setAttribute(AUTH_HINT_ATTR, 'in');
}

export function markSignedOut() {
    if (typeof document !== 'undefined') document.documentElement.removeAttribute(AUTH_HINT_ATTR);
}
