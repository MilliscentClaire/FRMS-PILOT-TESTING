// lib/apiClient.ts
// -----------------------------------------------------------
// Centralized fetch wrapper for F.R.E.A.S. frontend.
// Automatically attaches the JWT Authorization header to
// every outgoing API request, and handles 401 auto-logout.
// -----------------------------------------------------------
// Usage (replaces raw fetch everywhere in components):
//   import { apiFetch } from '../lib/apiClient';
//   const data = await apiFetch('/api/bookings');
//   const res  = await apiFetch('/api/approve', { method: 'POST', body: { ... } });
// -----------------------------------------------------------

const TOKEN_KEY = 'freas_token';

// Store the logout callback so apiClient can trigger it on 401
let _onUnauthorized: (() => void) | null = null;

/**
 * Register a callback to be called when any API returns 401.
 * Call this once in App.tsx when the app mounts.
 */
export function registerUnauthorizedHandler(cb: () => void) {
  _onUnauthorized = cb;
}

/** Read the stored JWT from localStorage */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/** Save token (called after successful login) */
export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

/** Remove token (called on logout) */
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Decode the JWT payload WITHOUT verifying signature.
 * Used on the frontend to restore the user object on page refresh.
 * Verification happens on the server — we trust it if it's in localStorage.
 */
export function decodeToken(token: string): any | null {
  try {
    const base64Payload = token.split('.')[1];
    if (!base64Payload) return null;
    const jsonPayload = atob(base64Payload.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(jsonPayload);

    // Check expiry
    if (payload.exp && Date.now() / 1000 > payload.exp) {
      clearToken(); // Token expired — remove it
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * apiFetch — drop-in replacement for fetch() in all components.
 * Automatically:
 *   1. Adds Authorization: Bearer <token> header
 *   2. Sets Content-Type: application/json for non-GET requests
 *   3. Serialises body objects to JSON
 *   4. Triggers logout if server returns 401
 */
export async function apiFetch(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, any>;
    params?: Record<string, string>;
  } = {}
): Promise<Response> {
  const { method = 'GET', body, params } = options;

  // Append query params if provided (for GET requests)
  let fullUrl = url;
  if (params && Object.keys(params).length > 0) {
    const qs = new URLSearchParams(params).toString();
    fullUrl = `${url}?${qs}`;
  }

  const token = getToken();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const fetchOptions: RequestInit = {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  const response = await fetch(fullUrl, fetchOptions);

  // If the server says the token is invalid/expired, log the user out
  if (response.status === 401) {
    clearToken();
    if (_onUnauthorized) _onUnauthorized();
  }

  return response;
}

/**
 * Drop-in replacement for native fetch that adds the Authorization header.
 * Use this for simple requests that already stringify their body or don't match apiFetch's signature.
 */
export async function fetchWithAuth(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const token = getToken();
  
  const headers = new Headers(init?.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearToken();
    if (_onUnauthorized) _onUnauthorized();
  }

  return response;
}
