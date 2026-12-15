// Garde-fous : limite les essais et les envois répétés.
// Aucune adresse n'est conservée : seulement une empreinte illisible, effacée en moins d'un jour.
let ready = false;
async function init(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS rl(k TEXT PRIMARY KEY, n INTEGER, fin INTEGER)').run();
  ready = true;
}

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function empreinte(req, env) {
  let ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':'); // IPv6 : une box = un même préfixe
  const jour = Math.floor(Date.now() / 864e5);
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(jour + '|' + (env.DASH_KEY || '') + '|' + ip))).slice(0, 16);
}

// Ajoute `plus` au compteur et dit si on reste sous la limite.
export async function permis(env, nom, max, dureeMs, plus = 1) {
  await init(env.DB);
  const now = Date.now(), tranche = Math.floor(now / dureeMs);
  const r = await env.DB.prepare('INSERT INTO rl(k, n, fin) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=n+excluded.n RETURNING n')
    .bind(nom + '|' + tranche, plus, (tranche + 1) * dureeMs).first();
  return !!r && r.n <= max;
}
// Lit le compteur sans y toucher.
export async function sature(env, nom, max, dureeMs) {
  await init(env.DB);
  const r = await env.DB.prepare('SELECT n FROM rl WHERE k=?').bind(nom + '|' + Math.floor(Date.now() / dureeMs)).first();
  return !!r && r.n >= max;
}
export async function menage(env) { await init(env.DB); await env.DB.prepare('DELETE FROM rl WHERE fin<?').bind(Date.now()).run(); }

// Frein rapide en mémoire, sans écrire dans la base. Large : toute une classe peut partager le même wifi.
const vus = new Map();
export function frein(req, nom, max) {
  const now = Date.now();
  if (vus.size > 5000) for (const [k, v] of vus) if (v.fin < now) vus.delete(k);
  const k = nom + '|' + (req.headers.get('CF-Connecting-IP') || 'local');
  let v = vus.get(k);
  if (!v || v.fin < now) { v = { n: 0, fin: now + 6e4 }; vus.set(k, v); }
  return ++v.n <= max;
}

// Progression reçue : aucune balise, aucune structure démesurée.
export function propre(v, niveau = 0) {
  if (niveau > 8) return null;
  if (typeof v === 'string') return v.replace(/[<>]/g, '').replace(/"/g, '”').slice(0, 5000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 5000).map((x) => propre(x, niveau + 1));
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).slice(0, 10000)) if (k !== '__proto__' && k.length <= 120 && !/[<>"]/.test(k)) o[k] = propre(v[k], niveau + 1);
    return o;
  }
  return null;
}
