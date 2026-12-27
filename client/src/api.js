// Base URL of the GymNance API server.
// Set VITE_API_URL in client/.env when the API runs on another address.
// With no value, calls use the same origin. In dev, Vite sends /api to the API server.
export const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
