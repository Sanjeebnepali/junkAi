// Shared config, loaded by both the content script (via manifest.json's
// content_scripts) and the background service worker (via importScripts).
//
// Flip DEV_MODE before loading the unpacked extension, depending on
// whether you're testing against `npm run dev` or the real deployment -
// one obvious switch, no build step required.
const DEV_MODE = true;

const DEV_API_BASE_URL = "http://localhost:3000";
// TODO: replace with the real production URL once JunkAi is deployed, and
// add it to manifest.json's host_permissions alongside localhost:3000.
const PROD_API_BASE_URL = "https://TODO-your-production-domain.example.com";

const API_BASE_URL = DEV_MODE ? DEV_API_BASE_URL : PROD_API_BASE_URL;
