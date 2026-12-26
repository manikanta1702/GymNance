// Base URL of the GymNance API server.
// Set VITE_API_URL in client/.env to point at a deployed server.
// In dev, use the same origin so the Vite proxy can forward /api calls.
export const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "" : "http://localhost:5000");
