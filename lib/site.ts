// Where the system and the public website live. The system has its own domain, so it is served from the root;
// set NEXT_PUBLIC_BASE_PATH=/admin at build time to serve it from a folder of another site instead.
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const SITE_URL = "https://ambrandstudio.ct.ws";
