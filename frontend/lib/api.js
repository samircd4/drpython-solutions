/**
 * API client to communicate with the Django REST Framework backend.
 */
import { markSignedIn, markSignedOut } from './auth-hint';
import { loginHref } from './schemas/auth';

/** The session is gone: go to sign-in, coming back to this page afterwards. */
function sendToLogin() {
    const { pathname, search } = window.location;
    if (pathname === "/login" || pathname === "/admin/login" || pathname === "/admin/register") return;
    window.location.href = loginHref(pathname + search);
}

export const getApiBaseUrl = () => {
    if (typeof window !== "undefined") {
        const host = window.location.hostname;
        if (host === "localhost" || host === "127.0.0.1") {
            return "http://localhost:8000";
        }
        return "https://api.drpythonsolutions.com";
    }
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    return process.env.NODE_ENV === "production" ? "https://api.drpythonsolutions.com" : "http://localhost:8000";
};
export const API_BASE_URL = getApiBaseUrl().replace(/\/$/, "");

// ─── Token helpers ─────────────────────────────────────────────────────────

export function getCookie(name) {
    if (typeof window === "undefined") return null;
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(";").shift();
    return null;
}

export function getAuthHeaders() {
    if (typeof window === "undefined") return {};

    const token =
        localStorage.getItem("access_token") || getCookie("admin_session");

    const looksLikeJwt = typeof token === "string" && token.split(".").length === 3;
    if (token && !token.startsWith("mock-") && looksLikeJwt) {
        return { Authorization: `Bearer ${token}` };
    }
    return {};
}

export function isAuthenticated() {
    if (typeof window === "undefined") return false;
    const token =
        localStorage.getItem("access_token") || getCookie("admin_session");
    return !!token && !token.startsWith("mock-");
}

function clearTokens() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("chat_thread_id");
    document.cookie =
        "admin_session=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;";
    markSignedOut();
}

// ─── Refresh lock ──────────────────────────────────────────────────────────

let _refreshPromise = null;

async function refreshAccessToken() {
    if (_refreshPromise) return _refreshPromise;

    _refreshPromise = _doRefresh().finally(() => {
        _refreshPromise = null;
    });

    return _refreshPromise;
}

async function _doRefresh() {
    try {
        const refresh = localStorage.getItem("refresh_token");
        if (!refresh || refresh.startsWith("mock-")) return null;

        let res;
        try {
            res = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ refresh }),
            });
        } catch {
            // The server can't be reached (offline, or restarting): that says nothing about the
            // session, so keep the tokens and let the caller try again later.
            return null;
        }

        if (!res.ok) {
            clearTokens();
            if (typeof window !== "undefined") sendToLogin();
            return null;
        }

        const data = await res.json();
        if (!data?.access) return null;

        localStorage.setItem("access_token", data.access);
        document.cookie = `admin_session=${data.access}; path=/; max-age=86400; SameSite=Lax; Secure`;
        return data.access;
    } catch {
        clearTokens();
        return null;
    }
}

// ─── Core request wrapper ──────────────────────────────────────────────────

async function request(url, options = {}) {
    // responseType: 'blob' returns the body as a Blob (PDFs) instead of parsing JSON.
    const { _retried, skipAuth, responseType, ...restOptions } = options;

    const isFormDataBody =
        typeof FormData !== "undefined" && options.body instanceof FormData;

    const headers = {
        ...(isFormDataBody ? {} : { "Content-Type": "application/json" }),
        ...(skipAuth ? {} : getAuthHeaders()),
        ...options.headers,
    };

    const config = {
        ...restOptions,
        headers,
    };

    const finalUrl = url.startsWith("/") ? `${API_BASE_URL}${url}` : url;

    let response;
    try {
        response = await fetch(finalUrl, config);
    } catch (networkError) {
        const message =
            networkError instanceof TypeError
                ? `Cannot reach server — is the backend running? (${finalUrl})`
                : networkError.message || "Network error";

        if (typeof window !== "undefined") {
            console.error("Network error", {
                url: finalUrl,
                error: networkError.message,
            });
        }

        const error = new Error(message);
        error.status = 0;
        error.data = null;
        throw error;
    }

    if (!response.ok) {
        let errorData = null;
        try {
            errorData = await response.json();
        } catch {
            errorData = { detail: response.statusText };
        }

        // ── 401 handling ────────────────────────────────────────────────────────
        if (response.status === 401 && typeof window !== "undefined") {
            const detail = String(errorData?.detail || "").toLowerCase();
            const code = errorData?.code || "";

            const isExpiredToken =
                code === "token_not_valid" || detail.includes("token not valid");

            const isNoCredentials =
                detail.includes("authentication credentials were not provided") ||
                detail.includes("not provided");

            if (isExpiredToken && !_retried) {
                const refreshed = await refreshAccessToken();
                if (refreshed) {
                    return request(url, { ...restOptions, responseType, _retried: true });
                }
            } else if (isNoCredentials) {
                clearTokens();
                const path = window.location.pathname;
                if (path.startsWith("/admin") && path !== "/admin/login" && path !== "/admin/register") {
                    sendToLogin();
                }
                return;
            }
        }

        const message =
            errorData?.detail ||
            errorData?.message ||
            response.statusText ||
            `API request failed (HTTP ${response.status})`;

        const error = new Error(message);
        error.status = response.status;
        error.data = errorData;

        if (typeof window !== "undefined") {
            // 401 = wrong credentials / unauthenticated (expected, caller shows UI message)
            // 404 = resource doesn't exist (expected, caller handles it)
            // 405 = method not allowed (expected during partial backend rollouts)
            // 409 = conflict the caller explains (e.g. checkout email already registered)
            // Don't flood the console with these — only log unexpected server errors
            const silentStatuses = [401, 404, 405, 409];
            if (!silentStatuses.includes(response.status)) {
                console.error("API error:", message, {
                    url: finalUrl,
                    status: response.status,
                    data: errorData,
                });
            }
        }


        throw error;
    }

    if (response.status === 204) {
        return null;
    }

    if (responseType === "blob") return response.blob();

    return response.json();
}

// ─── Helper Functions ─────────────────────────────────────────────────────

export function getFullMediaUrl(url) {
    if (!url) return '';
    const s = String(url).trim();
    // Chat attachments: a signed API path (/chat/files/<id>/?u=&exp=&sig=), never /media/.
    if (s.startsWith("/chat/files/")) {
        return `${getApiBaseUrl().replace(/\/$/, "")}${s}`;
    }
    if (s.includes("/media/")) {
        const idx = s.indexOf("/media/");
        const rel = s.substring(idx);
        const base = getApiBaseUrl().replace(/\/$/, "");
        return `${base}${rel}`;
    }
    return s;
}

/** PATCH body for completing a project: JSON, or multipart when an image goes with it. */
function completionBody(image) {
    if (!image) return JSON.stringify({ status: "completed" });
    const body = new FormData();
    body.append("status", "completed");
    body.append("portfolio_image", image);
    return body;
}

export function getFullAvatarUrl(avatarUrl) {
    if (!avatarUrl) return null;
    const s = String(avatarUrl).trim();
    if (s.includes("/media/")) {
        const idx = s.indexOf("/media/");
        const rel = s.substring(idx);
        return `${API_BASE_URL}${rel}`;
    }
    if (s.startsWith("http://") || s.startsWith("https://")) {
        return s;
    }
    return `${API_BASE_URL}${s.startsWith("/") ? "" : "/"}${s}`;
}

/**
 * Build a WebSocket URL for a given chat thread ID.
 * Derives the host from API_BASE_URL so it works correctly in all
 * environments (localhost, staging, production) without any hardcoded ports.
 *
 * Example:
 *   API_BASE_URL = "http://localhost:8000"  → "ws://localhost:8000/ws/chat/3/"
 *   API_BASE_URL = "https://api.drpythonsolutions.com" → "wss://api.drpythonsolutions.com/ws/chat/3/"
 */
/** The URL prefix for a dashboard mode: 'seller' → seller, anything else → client. */
function chatPrefix(mode) {
    return mode === "seller" ? "seller" : "client";
}

/** `{ text, file?, replyTo? }` as the body of a chat send: multipart with a file, else JSON. */
function chatMessageBody({ text = "", file = null, replyTo = null }) {
    if (file) {
        const body = new FormData();
        if (text) body.append("text", text);
        body.append("attachment", file);
        if (replyTo != null) body.append("reply_to", String(replyTo));
        return body;
    }
    return JSON.stringify(replyTo != null ? { text, reply_to: replyTo } : { text });
}

export function getWebSocketUrl(threadId) {
    // Replace http(s):// with ws(s):// — preserves host, port, and path prefix.
    const wsBase = API_BASE_URL
        .replace(/^https:\/\//i, 'wss://')
        .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws/chat/${threadId}/`;
}

/**
 * The signed-in user's own socket: every conversation they take part in (ws/me/). Add
 * `?token=` with an access token from getFreshAccessToken().
 */
export function getUserSocketUrl() {
    const wsBase = API_BASE_URL
        .replace(/^https:\/\//i, 'wss://')
        .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws/me/`;
}

const SOCKET_TOKEN_MIN_LIFE_MS = 30_000;

/** When a JWT expires (ms since epoch), or null if it can't be read. */
function tokenExpiresAt(token) {
    try {
        const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const { exp } = JSON.parse(atob(part));
        return typeof exp === "number" ? exp * 1000 : null;
    } catch {
        return null;
    }
}

/**
 * An access token for a WebSocket URL. The server checks it only when the socket connects, so
 * one that expires within 30 s is refreshed first. Null when signed out or the refresh fails.
 */
export async function getFreshAccessToken() {
    if (typeof window === "undefined") return null;
    const token = localStorage.getItem("access_token");
    if (!token || token.startsWith("mock-")) return null;
    const expiresAt = tokenExpiresAt(token);
    if (expiresAt != null && expiresAt - Date.now() > SOCKET_TOKEN_MIN_LIFE_MS) return token;
    return (await refreshAccessToken()) || null;
}

/**
 * Build a WebSocket URL for the public guest chat endpoint.
 * Uses a UUID session_id from localStorage to authenticate the connection.
 * Example: "ws://localhost:8000/ws/guest/?session_id=<uuid>"
 */
export function getGuestWebSocketUrl(sessionId) {
    const wsBase = API_BASE_URL
        .replace(/^https:\/\//i, 'wss://')
        .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws/guest/?session_id=${sessionId}`;
}

/**
 * Build a WebSocket URL for the admin guest watch endpoint.
 * Example: "ws://localhost:8000/ws/guest-watch/"
 */
export function getGuestWatchWebSocketUrl() {
    const wsBase = API_BASE_URL
        .replace(/^https:\/\//i, 'wss://')
        .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws/guest-watch/`;
}


// ─── Public API surface ────────────────────────────────────────────────────

export const api = {
    // ─── Auth ────────────────────────────────────────────────────────────────

    async login(username, password, otp) {
        const body = { username, password };
        if (otp) body.otp = otp;

        const res = await request("/auth/token/", {
            method: "POST",
            body: JSON.stringify(body),
            skipAuth: true,
        });
        if (res.access) {
            localStorage.setItem("access_token", res.access);
            localStorage.setItem("refresh_token", res.refresh);
            document.cookie = `admin_session=${res.access}; path=/; max-age=86400; SameSite=Lax; Secure`;
            markSignedIn();
        }
        return res;
    },

    /**
     * 1-click demo sign-in (POST /auth/demo-login/, only while the server has ENABLE_DEMO_LOGIN on).
     * role: "admin" | "client" | "seller". TODO: Remove before production launch.
     */
    async demoLogin(role) {
        const res = await request("/auth/demo-login/", {
            method: "POST",
            body: JSON.stringify({ role }),
            skipAuth: true,
        });
        if (res.access) {
            localStorage.setItem("access_token", res.access);
            localStorage.setItem("refresh_token", res.refresh);
            document.cookie = `admin_session=${res.access}; path=/; max-age=86400; SameSite=Lax; Secure`;
            markSignedIn();
        }
        return res;
    },

    async googleLogin(credential) {
        const res = await request("/auth/google/", {
            method: "POST",
            body: JSON.stringify({ credential }),
            skipAuth: true,
        });
        if (res.access) {
            localStorage.setItem("access_token", res.access);
            localStorage.setItem("refresh_token", res.refresh);
            document.cookie = `admin_session=${res.access}; path=/; max-age=86400; SameSite=Lax; Secure`;
            markSignedIn();
        }
        return res;
    },

    async register(registrationData) {
        const res = await request("/auth/register/", {
            method: "POST",
            body: JSON.stringify(registrationData),
            skipAuth: true,
        });
        if (res.access) {
            localStorage.setItem("access_token", res.access);
            localStorage.setItem("refresh_token", res.refresh);
            document.cookie = `admin_session=${res.access}; path=/; max-age=86400; SameSite=Lax; Secure`;
            markSignedIn();
        }
        return res;
    },

    async logout() {
        const refreshToken = localStorage.getItem('refresh_token');
        try {
            if (refreshToken && !refreshToken.startsWith("mock-")) {
                await request("/auth/logout/", {
                    method: "POST",
                    body: JSON.stringify({ refresh: refreshToken }),
                });
            }
        } catch (error) {
            console.error('Logout API call failed:', error);
        } finally {
            clearTokens();
        }
    },

    async getMe() {
        return request("/auth/me/");
    },

    async switchRole(activeRole) {
        return request("/auth/switch-role/", {
            method: "POST",
            body: JSON.stringify({ active_role: activeRole }),
        });
    },

    async becomeSeller(data = {}) {
        return request("/auth/become-seller/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async becomeBuyer(data = {}) {
        return request("/auth/become-buyer/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    // ─── Seller API Methods ──────────────────────────────────────────
    async getSellerStats() {
        return request("/seller/stats/");
    },
    async getSellerProjects() {
        return request("/seller/projects/");
    },
    async getSellerProjectDetail(id) {
        return request(`/seller/projects/${id}/`);
    },
    /** Save the browser's IANA timezone (e.g. "Asia/Dhaka") on the signed-in user's client/seller profiles. */
    async updateMyTimezone(timezone) {
        return request("/auth/timezone/", { method: "POST", body: JSON.stringify({ timezone }) });
    },

    /** { client_reviewed, review } for the assigned seller's review of the client. */
    async getSellerProjectReview(id) {
        return request(`/seller/projects/${id}/review/`);
    },

    async submitSellerProjectReview(id, data) {
        return request(`/seller/projects/${id}/review/`, { method: "POST", body: JSON.stringify(data) });
    },

    async updateSellerProject(id, data) {
        const isFormData = data instanceof FormData;
        return request(`/seller/projects/${id}/`, {
            method: "PATCH",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async addSellerMilestone(projectId, data) {
        return request(`/seller/projects/${projectId}/milestones/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    async updateSellerMilestone(projectId, milestoneId, data) {
        return request(`/seller/projects/${projectId}/milestones/${milestoneId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    async deleteSellerMilestone(projectId, milestoneId) {
        return request(`/seller/projects/${projectId}/milestones/${milestoneId}/`, {
            method: "DELETE",
        });
    },
    async uploadSellerProjectFile(projectId, formData) {
        return request(`/seller/projects/${projectId}/files/`, {
            method: "POST",
            body: formData,
        });
    },
    async deleteSellerProjectFile(projectId, fileId) {
        return request(`/seller/projects/${projectId}/files/${fileId}/`, {
            method: "DELETE",
        });
    },
    async sendSellerProposal(projectId, data) {
        return request(`/seller/projects/${projectId}/proposals/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    async updateSellerProposal(projectId, proposalId, data) {
        return request(`/seller/projects/${projectId}/proposals/${proposalId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    async sendExistingSellerProposal(projectId, proposalId) {
        return request(`/seller/projects/${projectId}/proposals/${proposalId}/send/`, {
            method: "POST",
        });
    },
    async sendSellerInvoice(projectId, data) {
        return request(`/seller/projects/${projectId}/invoices/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    async updateSellerInvoice(projectId, invoiceId, data) {
        return request(`/seller/projects/${projectId}/invoices/${invoiceId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    async sendExistingSellerInvoice(projectId, invoiceId) {
        return request(`/seller/projects/${projectId}/invoices/${invoiceId}/send/`, {
            method: "POST",
        });
    },
    async createSellerInvoiceItem(projectId, invoiceId, data) {
        return request(`/seller/projects/${projectId}/invoices/${invoiceId}/items/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    async updateSellerInvoiceItem(projectId, invoiceId, itemId, data) {
        return request(`/seller/projects/${projectId}/invoices/${invoiceId}/items/${itemId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    async deleteSellerInvoiceItem(projectId, invoiceId, itemId) {
        return request(`/seller/projects/${projectId}/invoices/${invoiceId}/items/${itemId}/`, {
            method: "DELETE",
        });
    },
    async getSellerServices() {
        return request("/seller/services/");
    },
    async createSellerService(data) {
        const isFormData = data instanceof FormData;
        return request("/seller/services/", {
            method: "POST",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async updateSellerService(id, data) {
        const isFormData = data instanceof FormData;
        return request(`/seller/services/${id}/`, {
            method: "PATCH",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async deleteSellerService(id) {
        return request(`/seller/services/${id}/`, {
            method: "DELETE",
        });
    },
    async getSellerServiceDetail(id) {
        return request(`/seller/services/${id}/`);
    },

    async getSellerPortfolio() {
        return request("/seller/portfolio/");
    },
    async getSellerPortfolioItem(id) {
        return request(`/seller/portfolio/${encodeURIComponent(id)}/`);
    },
    async createSellerPortfolio(data) {
        const isFormData = data instanceof FormData;
        return request("/seller/portfolio/", {
            method: "POST",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async updateSellerPortfolio(id, data) {
        const isFormData = data instanceof FormData;
        return request(`/seller/portfolio/${id}/`, {
            method: "PATCH",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async deleteSellerPortfolio(id) {
        return request(`/seller/portfolio/${id}/`, {
            method: "DELETE",
        });
    },
    async getSellerBlog() {
        return request("/seller/blog/");
    },
    async getSellerBlogPost(id) {
        return request(`/seller/blog/${encodeURIComponent(id)}/`);
    },
    /** Every tag name, for the seller blog editor's suggestions. New names on a post become tags. */
    async getSellerTags() {
        return request("/seller/tags/");
    },
    async createSellerBlog(data) {
        const isFormData = data instanceof FormData;
        return request("/seller/blog/", {
            method: "POST",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async updateSellerBlog(id, data) {
        const isFormData = data instanceof FormData;
        return request(`/seller/blog/${id}/`, {
            method: "PATCH",
            body: isFormData ? data : JSON.stringify(data),
        });
    },
    async deleteSellerBlog(id) {
        return request(`/seller/blog/${id}/`, {
            method: "DELETE",
        });
    },
    /** The signed-in seller's public-profile fields, plus is_visible / hidden_reason. */
    async getSellerProfile() {
        return request("/seller/profile/");
    },
    async updateSellerProfile(data) {
        return request("/seller/profile/", { method: "PATCH", body: JSON.stringify(data) });
    },
    /** Leads sent through "Contact seller" on this seller's public profile (newest first). */
    async getSellerLeads() {
        return request("/seller/leads/");
    },


    async updateMe(data) {
        const formData = new FormData();
        for (const key in data) {
            if (data[key] !== undefined && data[key] !== null) {
                formData.append(key, data[key]);
            }
        }
        return request("/auth/me/", { method: "PATCH", body: formData });
    },


    async checkUsername(username) {
        return request(`/auth/check-username/?username=${encodeURIComponent(username)}`, { skipAuth: true });
    },

    /**
     * Marketplace order → Stripe Checkout. The server prices the order from
     * `service` (id or slug) + `tier` (basic|standard|premium); never send a price.
     */
    async createCheckoutSession({ service, tier }) {
        // Signed-in buyers only; returns { url, project_id }.
        return request("/payments/create-session/", {
            method: "POST",
            body: JSON.stringify({ service, tier }),
        });
    },

    async changePassword(data) {
        return request("/auth/change-password/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async otpGenerate() {
        return request("/auth/otp/generate/", { method: "POST" });
    },

    async otpVerify(data) {
        return request("/auth/otp/verify/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async otpDisable(data) {
        // The refresh token tells the server which session to keep when it signs out the others.
        const refreshToken = localStorage.getItem("refresh_token");
        return request("/auth/otp/disable/", {
            method: "POST",
            body: JSON.stringify({ ...data, refresh_token: refreshToken }),
        });
    },

    async getActiveSessions() {
        const refreshToken = localStorage.getItem("refresh_token");
        return request("/auth/sessions/", {
            method: "POST",
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
    },

    async revokeSession(id) {
        const refreshToken = localStorage.getItem("refresh_token");
        return request(`/auth/sessions/${id}/revoke/`, {
            method: "POST",
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
    },

    async revokeAllSessions() {
        const refreshToken = localStorage.getItem("refresh_token");
        return request("/auth/sessions/revoke-all/", {
            method: "POST",
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
    },

    // ─── Public CMS ──────────────────────────────────────────────────────────

    async getBlogPosts(params = {}) {
        let url = "/public/blog/";
        const query = new URLSearchParams();
        if (typeof params === 'string' && params) {
            query.append('tags__name', params);
        } else if (typeof params === 'object' && params !== null) {
            if (params.tag && params.tag !== 'All') query.append('tags__name', params.tag);
            if (params.search) query.append('search', params.search);
            if (params.seller) query.append('seller', params.seller);
        }
        const str = query.toString();
        if (str) url += `?${str}`;
        return request(url, { skipAuth: true });
    },

    async getBlogPostDetail(identifier) {
        return request(`/public/blog/${encodeURIComponent(identifier)}/`, { skipAuth: true });
    },

    async likeBlogPost(identifier, action = "like") {
        return request(`/public/blog/${encodeURIComponent(identifier)}/like/`, {
            method: "POST",
            body: JSON.stringify({ action }),
            skipAuth: true,
        });
    },

    async getBlogComments(identifier) {
        return request(`/public/blog/${encodeURIComponent(identifier)}/comments/`, { skipAuth: true });
    },

    async createBlogComment(identifier, commentData) {
        // Signed in: send the token so the comment is linked to the member and shows their avatar.
        return request(`/public/blog/${encodeURIComponent(identifier)}/comments/`, {
            method: "POST",
            body: JSON.stringify(commentData),
            skipAuth: !isAuthenticated(),
        });
    },

    async getCategories(type = '') {
        const url = type ? `/public/categories/?type=${encodeURIComponent(type)}` : '/public/categories/';
        return request(url, { skipAuth: true });
    },

    async getPortfolioItems(params = {}) {
        let url = "/public/portfolio/";
        const query = new URLSearchParams();
        if (typeof params === 'string' && params) {
            if (params !== 'All') query.append('category', params);
        } else if (typeof params === 'object' && params !== null) {
            if (params.category && params.category !== 'All') query.append('category', params.category);
            if (params.tag) query.append('tags__name', params.tag);
            if (params.search) query.append('search', params.search);
            if (params.seller) query.append('seller', params.seller);
        }
        const str = query.toString();
        if (str) url += `?${str}`;
        return request(url, { skipAuth: true });
    },

    async getPortfolioItemDetail(identifier) {
        return request(`/public/portfolio/${encodeURIComponent(identifier)}/`, { skipAuth: true });
    },

    // ─── Public Lead Submission ───────────────────────────────────────────────

    async createLead(leadData) {
        return request("/public/leads/", {
            method: "POST",
            body: JSON.stringify(leadData),
            skipAuth: true,
        });
    },

    // ─── Notifications (client and seller dashboards) ─────────────────────────
    // `audience` is "client" (buyer dashboard) or "seller"; each has its own notices.

    /** GET /{audience}/notifications/ → { count, next, previous, results: [newest first] } */
    async getNotifications(audience, { page = 1 } = {}) {
        return request(`/${audience}/notifications/?page=${page}`);
    },

    /** GET /{audience}/notifications/unread-count/ → { unread } */
    async getUnreadNotificationCount(audience) {
        return request(`/${audience}/notifications/unread-count/`);
    },

    async markNotificationRead(audience, id) {
        return request(`/${audience}/notifications/${id}/read/`, { method: "POST" });
    },

    async markAllNotificationsRead(audience) {
        return request(`/${audience}/notifications/read-all/`, { method: "POST" });
    },

    // ─── Client Dashboard ─────────────────────────────────────────────────────

    async getClientProjects() {
        return request("/client/projects/");
    },

    async getClientProjectDetail(id) {
        return request(`/client/projects/${id}/`);
    },

    async getClientProjectProposals(projectId) {
        return request(`/client/projects/${projectId}/proposals/`);
    },

    async getClientProposalDetail(projectId, proposalId) {
        return request(`/client/projects/${projectId}/proposals/${proposalId}/`);
    },

    async respondToProposal(projectId, proposalId, action) {
        return request(`/client/projects/${projectId}/proposals/${proposalId}/respond/`, {
            method: "POST",
            body: JSON.stringify({ action }),
        });
    },

    async getClientProjectInvoices(projectId) {
        return request(`/client/projects/${projectId}/invoices/`);
    },

    async getClientInvoiceDetail(projectId, invoiceId) {
        return request(`/client/projects/${projectId}/invoices/${invoiceId}/`);
    },

    /** GET /client/invoices/{id}/pdf/ → Blob (application/pdf), with the normal Bearer header. */
    async getClientInvoicePdf(invoiceId) {
        return request(`/client/invoices/${encodeURIComponent(invoiceId)}/pdf/`, { responseType: "blob" });
    },

    async createClientInvoiceCheckout(projectId, invoiceId) {
        return request(`/client/projects/${projectId}/invoices/${invoiceId}/checkout/`, {
            method: "POST"
        });
    },

    async syncClientInvoiceStripe(projectId, invoiceId) {
        return request(`/client/projects/${projectId}/invoices/${invoiceId}/sync-stripe/`, {
            method: "POST"
        });
    },

    async cancelClientProject(id) {
        return request(`/client/projects/${id}/`, {
            method: "PATCH",
            body: JSON.stringify({ status: "cancelled" }),
        });
    },

    /** A signed-in client's /start-project request: { kind, description, budget?, timeline? }. */
    async createClientProjectRequest(body) {
        return request("/client/projects/", { method: "POST", body: JSON.stringify(body) });
    },

    /** While the project needs approval: { description?, deadline? }. */
    async updateClientProjectBrief(id, body) {
        return request(`/client/projects/${id}/`, { method: "PATCH", body: JSON.stringify(body) });
    },

    async acceptProjectDelivery(id) {
        return request(`/client/projects/${id}/accept-delivery/`, { method: "POST" });
    },

    // ─── Admin Dashboard ──────────────────────────────────────────────────────

    async getAdminStats() {
        return request("/admin/stats/");
    },

    async getAdminActivity() {
        return request("/admin/activity/");
    },

    async getAdminLeads() {
        return request("/admin/leads/");
    },

    async updateLeadStatus(id, status) {
        return request(`/admin/leads/${id}/`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
        });
    },

    async convertLead(id, data = {}) {
        return request(`/admin/leads/${id}/convert/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async getAdminProjects(params = {}) {
        const qs = new URLSearchParams();
        if (params.stage) qs.set("stage", params.stage);
        if (params.priority) qs.set("priority", params.priority);
        if (params.search) qs.set("search", params.search);
        if (params.client) qs.set("client", params.client);
        if (params.assigned_to) qs.set("assigned_to", params.assigned_to);
        const url = qs.toString() ? `/admin/projects/?${qs.toString()}` : "/admin/projects/";
        return request(url);
    },

    async getAdminProjectDetail(id) {
        return request(`/admin/projects/${id}/`);
    },

    async updateAdminProject(id, data) {
        return request(`/admin/projects/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async patchAdminProject(id, data) {
        return request(`/admin/projects/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    /** Cancel = PATCH status "cancelled" (ProjectAdminWriteSerializer accepts status). */
    async cancelAdminProject(id) {
        return request(`/admin/projects/${id}/`, {
            method: "PATCH",
            body: JSON.stringify({ status: "cancelled" }),
        });
    },

    /** Mark complete. `image` (optional File) is stored as the project's portfolio_image in the same request. */
    async completeAdminProject(id, image) {
        return request(`/admin/projects/${id}/`, { method: "PATCH", body: completionBody(image) });
    },

    /** Seller: hand the work over (→ delivered), uploading the optional deliverable image first. */
    async deliverSellerProject(id, image) {
        if (image) {
            const body = new FormData();
            body.append("portfolio_image", image);
            await request(`/seller/projects/${id}/`, { method: "PATCH", body });
        }
        return request(`/seller/projects/${id}/deliver/`, { method: "POST" });
    },

    async approveSellerProject(id) {
        return request(`/seller/projects/${id}/approve/`, { method: "POST" });
    },

    async declineSellerProject(id, reason) {
        return request(`/seller/projects/${id}/decline/`, { method: "POST", body: JSON.stringify({ reason }) });
    },

    /** Staff: needs_approval → active, assigning `assignedTo` (a user id) when given. */
    async approveAdminProject(id, assignedTo) {
        return request(`/admin/projects/${id}/approve/`, {
            method: "POST",
            body: JSON.stringify(assignedTo ? { assigned_to: assignedTo } : {}),
        });
    },

    async declineAdminProject(id, reason) {
        return request(`/admin/projects/${id}/decline/`, { method: "POST", body: JSON.stringify({ reason }) });
    },

    async acceptProjectCompletionImage(projectId) {
        // Client calls this to accept the admin-attached completion image
        return request(`/client/projects/${projectId}/accept-image/`, {
            method: "POST",
        });
    },

    async updateMilestone(projectId, milestoneId, data) {
        return request(`/admin/projects/${projectId}/milestones/${milestoneId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteMilestone(projectId, milestoneId) {
        return request(`/admin/projects/${projectId}/milestones/${milestoneId}/`, {
            method: "DELETE"
        });
    },

    async createMilestone(projectId, label, order_index = 0) {
        return request(`/admin/projects/${projectId}/milestones/`, {
            method: "POST",
            body: JSON.stringify({ label, done: false, order_index }),
        });
    },

    async addProjectNote(projectId, text) {
        return request(`/admin/projects/${projectId}/notes/`, {
            method: "POST",
            body: JSON.stringify({ action_text: text }),
        });
    },

    async deleteProjectNote(projectId, noteId) {
        return request(`/admin/projects/${projectId}/notes/${noteId}/`, {
            method: "DELETE",
        });
    },

    async uploadAdminProjectFile(projectId, file, name = "") {
        const body = new FormData();
        body.append("file", file);
        body.append("name", name || file?.name || "file");
        return request(`/admin/projects/${projectId}/files/`, {
            method: "POST",
            body,
        });
    },

    async deleteAdminProjectFile(projectId, fileId) {
        return request(`/admin/projects/${projectId}/files/${fileId}/`, {
            method: "DELETE",
        });
    },

    // ─── Admin Billing (per-project) ──────────────────────────────────────────

    async getAdminProjectProposals(projectId) {
        return request(`/admin/projects/${projectId}/proposals/`);
    },

    async createAdminProjectProposal(projectId, data) {
        return request(`/admin/projects/${projectId}/proposals/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async updateAdminProposal(id, data) {
        return request(`/admin/proposals/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminProposal(id) {
        return request(`/admin/proposals/${id}/`, { method: "DELETE" });
    },

    async sendAdminProposal(id) {
        return request(`/admin/proposals/${id}/send/`, { method: "POST" });
    },

    async getAdminProjectInvoices(projectId) {
        return request(`/admin/projects/${projectId}/invoices/`);
    },

    async createAdminProjectInvoice(projectId, data) {
        return request(`/admin/projects/${projectId}/invoices/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async updateAdminInvoice(projectId, invoiceId, data) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminInvoice(projectId, invoiceId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/`, {
            method: "DELETE",
        });
    },

    async markAdminInvoicePaid(projectId, invoiceId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/mark-paid/`, {
            method: "POST"
        });
    },

    async markAdminInvoiceUnpaid(projectId, invoiceId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/mark-unpaid/`, {
            method: "POST"
        });
    },

    async sendAdminInvoice(projectId, invoiceId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/send/`, {
            method: "POST"
        });
    },

    async getAdminInvoiceItems(projectId, invoiceId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/items/`);
    },

    async createAdminInvoiceItem(projectId, invoiceId, data) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/items/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminInvoiceItem(projectId, invoiceId, itemId) {
        return request(`/admin/projects/${projectId}/invoices/${invoiceId}/items/${itemId}/`, {
            method: "DELETE"
        });
    },

    async getAdminClients() {
        return request("/admin/clients/");
    },

    async getAdminSellers() {
        return request("/admin/sellers/");
    },
    /** Staff edit a seller's public profile, level and status, and can force-hide it. */
    async updateAdminSeller(id, data) {
        return request(`/admin/sellers/${encodeURIComponent(id)}/`, { method: "PATCH", body: JSON.stringify(data) });
    },

    // ─── Chat: Client & Admin Communications ─────────────────────────────────

    /**
     * [Admin] One page of a client's or seller's thread, newest first by page.
     * GET /admin/communications/{threadId}/messages/?limit=&before=
     * → { results: [oldest … newest], has_more }. Pass the oldest loaded id as `before`
     * to get the page before it. Loading any page marks the client's messages read.
     */
    async getAdminChatMessagesPage(threadId, { limit = 50, before = null } = {}) {
        const params = new URLSearchParams({ limit: String(limit) });
        if (before != null) params.set('before', String(before));
        return request(`/admin/communications/${encodeURIComponent(threadId)}/messages/?${params}`);
    },

    /**
     * Send a chat message via the REST fallback endpoint.
     * The WebSocket path is preferred for real-time delivery; this is a fallback.
     *
     * - Staff: POST /admin/communications/{threadId}/send_message/
     * - Client: POST /client/communications/send_message/
     */
    async sendChatMessage(threadId, text, isStaff = false, replyTo = null) {
        const payload = replyTo != null ? { text, reply_to: replyTo } : { text };
        if (isStaff) {
            return request(`/admin/communications/${encodeURIComponent(threadId)}/send_message/`, {
                method: "POST",
                body: JSON.stringify(payload),
            });
        }
        return request('/client/communications/send_message/', {
            method: "POST",
            body: JSON.stringify(payload),
        });
    },

    /**
     * [Admin] Stats for the info card beside a conversation: the person's projects, orders,
     * money (cents) and timezone. `lookup` is a thread id, CLT-/SLR- id or username.
     * GET /admin/communications/{lookup}/peer-stats/
     */
    /**
     * [Staff] Client↔seller conversations, read-only (disputes).
     * GET /admin/direct-conversations/ → [{ id, client, seller, message_count, last_message, … }]
     */
    async getAdminDirectConversations() {
        return request('/admin/direct-conversations/');
    },

    /**
     * [Staff] One page of a client↔seller conversation, newest first page. Marks nothing read.
     * GET /admin/direct-conversations/{id}/messages/?limit=&before= → { results, has_more }
     */
    async getAdminDirectMessagesPage(threadId, { limit = 50, before = null } = {}) {
        const params = new URLSearchParams({ limit: String(limit) });
        if (before != null) params.set('before', String(before));
        return request(`/admin/direct-conversations/${encodeURIComponent(threadId)}/messages/?${params}`);
    },

    /** [Staff] Join a client↔seller conversation whose client or seller asked for support → { support }. */
    async joinAdminDirectConversation(threadId) {
        return request(`/admin/direct-conversations/${encodeURIComponent(threadId)}/join/`, { method: "POST" });
    },

    /** [Staff] Close the support request: staff are read-only in the conversation again → { support: null }. */
    async resolveAdminDirectConversation(threadId) {
        return request(`/admin/direct-conversations/${encodeURIComponent(threadId)}/resolve/`, { method: "POST" });
    },

    /**
     * [Staff] Write in a client↔seller conversation, only after joining it (403 otherwise).
     * POST /admin/direct-conversations/{id}/send_message/ (multipart) → the saved message.
     */
    async sendAdminDirectMessage(threadId, { text, file, replyTo = null }) {
        const body = new FormData();
        if (text) body.append("text", text);
        if (file) body.append("attachment", file);
        if (replyTo != null) body.append("reply_to", String(replyTo));
        return request(`/admin/direct-conversations/${encodeURIComponent(threadId)}/send_message/`, {
            method: "POST",
            body,
        });
    },

    async getChatPeerStats(lookup) {
        return request(`/admin/communications/${encodeURIComponent(lookup)}/peer-stats/`);
    },

    /**
     * [Client/Seller] The caller's own totals with us and the team's timezone.
     * GET /client/communications/team-stats/
     */
    async getChatTeamStats() {
        return request('/client/communications/team-stats/');
    },

    /**
     * [Admin] Send a message, optionally with one file, into a client's or seller's thread.
     * POST /admin/communications/{threadId}/send_message/ (multipart). Same file rules as the
     * client side; the server broadcasts the saved message to the thread's WebSocket.
     * `threadId` may also be a username, which starts the thread if there isn't one yet.
     */
    async sendAdminChatMessageWithAttachment(threadId, text, file, replyTo = null) {
        const body = new FormData();
        if (text) body.append("text", text);
        if (file) body.append("attachment", file);
        if (replyTo != null) body.append("reply_to", String(replyTo));
        return request(`/admin/communications/${encodeURIComponent(threadId)}/send_message/`, {
            method: "POST",
            body,
        });
    },

    // ─── Chat: client and seller conversations (/client/chat/, /seller/chat/) ──
    // `mode` is the dashboard mode, 'client' or 'seller': it picks the prefix, and a
    // message to the team is sent in that role. Payloads: docs/09-api.md.

    /** The support thread: { thread_id (null until the first message), unread_count, last_message, staff_online }. */
    async getMemberChatSupport(mode) {
        return request(`/${chatPrefix(mode)}/chat/support/`);
    },

    /** Conversations with sellers (client mode) or clients (seller mode) that have messages, newest first. */
    async getMemberChatThreads(mode) {
        return request(`/${chatPrefix(mode)}/chat/threads/`);
    },

    /** One page of a thread's history → { results: [oldest … newest], has_more }. Marks nothing read. */
    async getMemberChatMessagesPage(mode, threadId, { limit = 50, before = null } = {}) {
        const params = new URLSearchParams({ limit: String(limit) });
        if (before != null) params.set('before', String(before));
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/messages/?${params}`);
    },

    /** Write in an existing thread → the saved message. */
    async sendMemberChatMessage(mode, threadId, message) {
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/messages/`, {
            method: "POST",
            body: chatMessageBody(message),
        });
    },

    /** Write to the team, creating the support thread with the first message → { thread_id, message }. */
    async sendMemberSupportMessage(mode, message) {
        return request(`/${chatPrefix(mode)}/chat/support/messages/`, {
            method: "POST",
            body: chatMessageBody(message),
        });
    },

    /** The conversation is on screen: mark the other side's messages read → { marked_read }. */
    async markMemberChatRead(mode, threadId) {
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/read/`, { method: "POST" });
    },

    /**
     * Ask Dr Python Support to join a client↔seller conversation → { support: { status: 'pending', … } }.
     * POST …/chat/threads/{id}/support-request/ { reason? } (up to 500 characters).
     */
    async requestChatSupport(mode, threadId, reason = '') {
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/support-request/`, {
            method: "POST",
            body: JSON.stringify({ reason }),
        });
    },

    /** Withdraw your own pending support request. DELETE …/chat/threads/{id}/support-request/ → { support: null }. */
    async cancelChatSupport(mode, threadId) {
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/support-request/`, {
            method: "DELETE",
        });
    },

    /** [Client] A seller to message, by SLR- id or slug → { seller: {…}, thread_id }. 404 if out of reach. */
    /**
     * GET …/chat/threads/{id}/peer/ → { role, name, avatar, country, timezone, joined_at, seller?,
     * orders: { active: [], past: [] } }: the other side of a client↔seller conversation.
     */
    async getChatPeer(mode, threadId) {
        return request(`/${chatPrefix(mode)}/chat/threads/${encodeURIComponent(threadId)}/peer/`);
    },

    async getChatSeller(ref) {
        return request(`/client/chat/sellers/${encodeURIComponent(ref)}/`);
    },

    /** [Client] Write to a seller, starting the conversation if needed → { thread_id, message }. */
    async sendChatSellerMessage(ref, message) {
        return request(`/client/chat/sellers/${encodeURIComponent(ref)}/messages/`, {
            method: "POST",
            body: chatMessageBody(message),
        });
    },

    // ─── Guest / Visitor Chat (Public Landing Page) ───────────────────────────

    /**
     * [Admin] List all guest chat sessions from landing-page visitors.
     * GET /admin/guest-communications/
     */
    async getGuestSessions() {
        return request('/admin/guest-communications/');
    },

    /**
     * [Admin] Get a single guest session with full message history.
     * GET /admin/guest-communications/{id}/
     */
    async getGuestSessionDetail(sessionId) {
        return request(`/admin/guest-communications/${sessionId}/`);
    },

    /**
     * [Admin] Send a reply to a guest session. Pushes via WebSocket in real time.
     * POST /admin/guest-communications/{id}/reply/
     */
    async sendGuestReply(sessionId, text) {
        return request(`/admin/guest-communications/${sessionId}/reply/`, {
            method: "POST",
            body: JSON.stringify({ text }),
        });
    },

    /**
     * [Admin] Mark all guest messages in a session as read.
     * POST /admin/guest-communications/{id}/mark_read/
     */
    async markGuestSessionRead(sessionId) {
        return request(`/admin/guest-communications/${sessionId}/mark_read/`, {
            method: "POST",
        });
    },

    /**
     * [Admin] Permanently delete a client chat thread and all its messages.
     * DELETE /admin/communications/{id}/delete_thread/
     */
    async deleteAdminChatThread(threadId) {
        return request(`/admin/communications/${threadId}/delete_thread/`, {
            method: "DELETE",
        });
    },

    /**
     * [Admin] Permanently delete a guest chat session and all its messages.
     * DELETE /admin/guest-communications/{id}/
     */
    async deleteGuestSession(sessionId) {
        return request(`/admin/guest-communications/${sessionId}/`, {
            method: "DELETE",
        });
    },

    // ─── Admin CMS ────────────────────────────────────────────────────────────


    async getAdminPortfolioItems() {
        return request("/admin/cms/portfolio/");
    },

    async getAdminPortfolioItem(id) {
        return request(`/admin/cms/portfolio/${encodeURIComponent(id)}/`);
    },

    async createAdminPortfolioItem(data) {
        return request("/admin/cms/portfolio/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async updateAdminPortfolioItem(id, data) {
        return request(`/admin/cms/portfolio/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminPortfolioItem(id) {
        return request(`/admin/cms/portfolio/${id}/`, { method: "DELETE" });
    },

    async getAdminBlogPosts() {
        return request("/admin/cms/blog/");
    },

    async getAdminBlogPost(id) {
        return request(`/admin/cms/blog/${encodeURIComponent(id)}/`);
    },

    async createAdminBlogPost(data) {
        return request("/admin/cms/blog/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async updateAdminBlogPost(id, data) {
        return request(`/admin/cms/blog/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminBlogPost(id) {
        return request(`/admin/cms/blog/${id}/`, { method: "DELETE" });
    },

    async getAdminTags() {
        return request("/admin/cms/tags/");
    },

    async createAdminTag(name) {
        return request("/admin/cms/tags/", {
            method: "POST",
            body: JSON.stringify({ name }),
        });
    },

    async updateAdminTag(id, data) {
        return request(`/admin/cms/tags/${id}/`, { method: "PATCH", body: JSON.stringify(data) });
    },

    async deleteAdminTag(id) {
        return request(`/admin/cms/tags/${id}/`, { method: "DELETE" });
    },

    /** Retag everything from tag `id` onto `intoId`, then delete `id`. Returns the target tag. */
    async mergeAdminTag(id, intoId) {
        return request(`/admin/cms/tags/${id}/merge/`, { method: "POST", body: JSON.stringify({ into: intoId }) });
    },

    /** Every comment on a post, hidden ones included (flat, newest first). */
    async getAdminBlogComments(postId) {
        return request(`/admin/cms/blog/${encodeURIComponent(postId)}/comments/`);
    },

    /** Moderation: only `is_approved` is accepted. */
    async updateAdminComment(id, data) {
        return request(`/admin/cms/comments/${id}/`, { method: "PATCH", body: JSON.stringify(data) });
    },

    async deleteAdminComment(id) {
        return request(`/admin/cms/comments/${id}/`, { method: "DELETE" });
    },

    // ─── Global Admin Billing ─────────────────────────────────────────────────

    /** GET /admin/invoices/{id}/pdf/ → Blob (application/pdf). Staff only. */
    async getAdminInvoicePdf(invoiceId) {
        return request(`/admin/invoices/${encodeURIComponent(invoiceId)}/pdf/`, { responseType: "blob" });
    },

    async getAdminInvoicesGlobal() {
        return request("/admin/invoices/");
    },

    async createAdminInvoiceGlobal(data) {
        return request("/admin/invoices/", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async getAdminInvoiceDetailGlobal(id) {
        return request(`/admin/invoices/${id}/`);
    },

    async updateAdminInvoiceGlobal(id, data) {
        return request(`/admin/invoices/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminInvoiceGlobal(id) {
        return request(`/admin/invoices/${id}/`, { method: "DELETE" });
    },

    async markAdminInvoicePaidGlobal(id) {
        return request(`/admin/invoices/${id}/mark-paid/`, { method: "POST" });
    },

    async markAdminInvoiceUnpaidGlobal(id) {
        return request(`/admin/invoices/${id}/mark-unpaid/`, { method: "POST" });
    },

    async sendAdminInvoiceGlobal(id) {
        return request(`/admin/invoices/${id}/send/`, { method: "POST" });
    },

    async getAdminInvoiceItemsGlobal(invoiceId) {
        return request(`/admin/invoices/${invoiceId}/items/`);
    },

    async createAdminInvoiceItemGlobal(invoiceId, data) {
        return request(`/admin/invoices/${invoiceId}/items/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async deleteAdminInvoiceItemGlobal(invoiceId, itemId) {
        return request(`/admin/invoices/${invoiceId}/items/${itemId}/`, {
            method: "DELETE"
        });
    },

    async getAdminServices() {
        return request("/admin/services/");
    },

    async createAdminService(data) {
        return request("/admin/services/", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },

    async updateAdminService(id, data) {
        return request(`/admin/services/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(data)
        });
    },

    async deleteAdminService(id) {
        return request(`/admin/services/${id}/`, {
            method: "DELETE"
        });
    },

    async getAdminServiceDetail(id) {
        return request(`/admin/services/${id}/`);
    },

    /** Staff review of a seller's listing: {decision: "approve" | "reject", note}. Approve also publishes. */
    async reviewAdminService(id, { decision, note = "" }) {
        return request(`/admin/services/${id}/review/`, {
            method: "POST",
            body: JSON.stringify({ decision, note }),
        });
    },

    /** Service categories for the editor's category picker. */
    async getServiceCategories() {
        return request("/public/services/categories/", { skipAuth: true });
    },

    async getAdminProposalsGlobal() {
        return request("/admin/proposals/");
    },

    async getAdminPaymentsGlobal() {
        return request("/admin/payments/");
    },

    async getAdminBillingStatsGlobal() {
        return request("/admin/billing/stats/");
    },

    // ─── Client Reviews ───────────────────────────────────────────────────────

    async submitProjectReview(projectId, data) {
        // data: { rating_communication, rating_quality, rating_timeliness, comment, accept_portfolio_image }.
        // 400 = not completed yet or already reviewed; 404 = not this client's project.
        return request(`/client/projects/${projectId}/review/`, {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    async getProjectReview(projectId) {
        // Returns existing review or 404 if not yet reviewed
        return request(`/client/projects/${projectId}/review/`);
    },

    // ─── Public Reviews ───────────────────────────────────────────────────────

    async getPublicReviews(params = {}) {
        const qs = new URLSearchParams();
        if (params.service_id) qs.set("service_id", params.service_id);
        if (params.limit) qs.set("limit", params.limit);
        const url = qs.toString() ? `/public/reviews/?${qs.toString()}` : "/public/reviews/";
        return request(url, { skipAuth: true });
    },

    // ─── Public service marketplace ───────────────────────────────────────────

    /** Published services. Optional `category`, `search`, `featured`. */
    async getPublicServices(params = {}) {
        const qs = new URLSearchParams();
        if (params.category && params.category !== "All") qs.set("category", params.category);
        if (params.search) qs.set("search", params.search);
        if (params.featured) qs.set("featured", "true");
        if (params.seller) qs.set("seller", params.seller);
        const url = qs.toString() ? `/public/services/?${qs.toString()}` : "/public/services/";
        return request(url, { skipAuth: true });
    },

    // ─── Public seller profiles ───────────────────────────────────────────────

    /** Public sellers (an array). Optional `search`, `skill`, `level`, `ordering`. */
    async getPublicSellers(params = {}) {
        const qs = new URLSearchParams();
        for (const key of ["search", "skill", "level", "ordering"]) {
            if (params[key]) qs.set(key, params[key]);
        }
        const url = qs.toString() ? `/public/sellers/?${qs.toString()}` : "/public/sellers/";
        return request(url, { skipAuth: true });
    },

    /** `{ skills: [{ name, count }], levels: [] }` for the directory filters. */
    async getPublicSellerFacets() {
        return request("/public/sellers/facets/", { skipAuth: true });
    },

    /** One public seller profile by slug. */
    async getPublicSeller(slug) {
        return request(`/public/sellers/${encodeURIComponent(slug)}/`, { skipAuth: true });
    },

    /** `{ count, next, previous, results }` of client reviews of this seller's work. */
    async getPublicSellerReviews(slug, { page = 1 } = {}) {
        return request(`/public/sellers/${encodeURIComponent(slug)}/reviews/?page=${page}`, { skipAuth: true });
    },

    /** POST /public/sellers/<slug>/contact/: a lead tagged to this seller. */
    async contactSeller(slug, data) {
        return request(`/public/sellers/${encodeURIComponent(slug)}/contact/`, {
            method: "POST",
            body: JSON.stringify(data),
            skipAuth: true,
        });
    },

    /** One published service by id or slug. */
    async getPublicService(idOrSlug) {
        return request(`/public/services/${encodeURIComponent(idOrSlug)}/`, { skipAuth: true });
    },

    /** Toggle a favorite for the signed-in user (anonymous callers keep it local only). */
    async toggleServiceFavorite(serviceId) {
        return request(`/public/services/${encodeURIComponent(serviceId)}/favorite/`, {
            method: "POST",
            skipAuth: !isAuthenticated(),
        });
    },

    /** Signed-in user's favorite service ids: `{ favorites: [...] }`. */
    async getFavoriteServices() {
        return request("/client/services/favorites/");
    },

    // ─── Admin Reviews ────────────────────────────────────────────────────────

    async getAdminReviews() {
        return request("/admin/reviews/");
    },

    async deleteAdminReview(id) {
        return request(`/admin/reviews/${id}/`, { method: "DELETE" });
    },

    // ─── CMS Image Upload ─────────────────────────────────────────────────────

    async uploadCMSImage(file) {
        const body = new FormData();
        body.append("file", file);
        return request("/admin/cms/upload-image/", { method: "POST", body });
    },

    /** Staff: set the project's portfolio image (JPEG/PNG/WebP/GIF, 5 MB; R17). Errors are thrown, never faked. */
    async uploadProjectPortfolioImage(projectId, file) {
        const body = new FormData();
        body.append("portfolio_image", file);
        return request(`/admin/projects/${projectId}/`, { method: "PATCH", body });
    },

    /** Seller: the same upload on an assigned project (SellerProjectWriteSerializer accepts portfolio_image). */
    async uploadSellerPortfolioImage(projectId, file) {
        const body = new FormData();
        body.append("portfolio_image", file);
        return request(`/seller/projects/${projectId}/`, { method: "PATCH", body });
    },

    /** Staff: cover or gallery image for a service. JPEG/PNG/WebP/GIF up to 5 MB. */
    async uploadServiceImage(file) {
        const body = new FormData();
        body.append("file", file);
        return request("/admin/services/upload-image/", { method: "POST", body });
    },

    /** Seller: the same upload for the seller's own listings (and their portfolio and blog). */
    async uploadSellerServiceImage(file) {
        const body = new FormData();
        body.append("file", file);
        return request("/seller/services/upload-image/", { method: "POST", body });
    },
};