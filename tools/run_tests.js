// Banque de tests de Tea Time English : vérifie que l'appli corrige JUSTE.
// Usage : node tools/run_tests.js [dossier du site]   (code de sortie 1 si un test échoue)
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const OUT = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8').replace(/<link[^>]*>/g, '');
const errs = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://tests.local/', pretendToBeVisual: true, beforeParse(w) {
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.HTMLMediaElement.prototype.play = () => Promise.reject(new Error('test')); w.HTMLMediaElement.prototype.pause = () => {};
  w.addEventListener('error', (e) => errs.push(e.message));
} });
const A = dom.window.__app;
const fails = [], strip = (x) => String(x || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const fail = (m) => fails.push(m);
if (!A) { console.log('ERREUR : l\'appli ne démarre pas.', errs); process.exit(1); }
if (errs.length) fail('Erreurs JavaScript au démarrage : ' + errs.join(' | '));

const ALL = [...A.Q]; for (const k in A.TEACH) A.TEACH[k].forEach((c) => { if (c.q) ALL.push(c.q); });
const label = (q) => `[${q.skill}/${q.type}] ${strip(q.prompt || q.word || q.title).slice(0, 80)}`;
let n = 0;

/* 1. Tests automatiques sur TOUTES les questions */
for (const q of ALL) {
  if (q.type === 'gap' || q.type === 'dict') {
    for (const a of q.acc) { n++; if (!A.judge(q, a).ok) fail(`Réponse officielle refusée : ${label(q)} → « ${a} »`); }
    const fancy = q.acc[0].charAt(0).toUpperCase() + q.acc[0].slice(1) + (/[.!?]$/.test(q.acc[0]) ? '' : '.');
    n++; if (!A.judge(q, fancy).ok) fail(`Majuscule/point refusés : ${label(q)} → « ${fancy} »`);
    n++; if (A.judge(q, 'zzz qqq').ok) fail(`Réponse absurde acceptée : ${label(q)}`);
  }
  if (q.type === 'free') { n++; if (!A.judge(q, q.acc[0]).ok) fail(`Exemple refusé : ${label(q)} → « ${q.acc[0]} »`); }
  if (q.type === 'ord') { n++; if (!A.judge(q, q.sentence).ok) fail(`Phrase à remettre en ordre refusée : ${label(q)}`); }
  if (q.type === 'mcq') {
    n++; const o = q.opts.map((x) => A.norm(x));
    if (q.opts.length < 2) fail(`QCM avec moins de 2 choix : ${label(q)}`);
    if (new Set(q.opts).size !== q.opts.length) fail(`QCM avec deux choix identiques : ${label(q)}`);
  }
  if (q.type === 'match') { n++; const L = q.pairs.map((p) => A.norm(p[0])), R = q.pairs.map((p) => A.norm(p[1])); if (new Set(L).size !== L.length || new Set(R).size !== R.length) fail(`Paires en double : ${label(q)}`); }
  /* relecture automatique du texte */
  const txt = [q.prompt, q.why, q.word, q.sentence, ...(q.opts || [])].map(strip).join(' ¦ ');
  n++;
  [[/\bundefined\b|\bNaN\b/, 'texte cassé (undefined/NaN)'], [/\b1 years\b/, '« 1 years »'], [/[a-z>]\.\.(?!\.)/, 'double point'],
   [/\bton (tante|nièce|grand-mère|petite-fille|sœur|mère|cousine)\b/, 'genre français (ton/ta)'], [/\ba (seven|eight|nine|ten|eleven|twelve|one|two|three|four|five|six) o'clock/, '« a … o\'clock »']]
    .forEach(([re, m]) => { if (re.test(txt)) fail(`${m} : ${label(q)}`); });
}

/* 2. La banque de réponses réalistes */
const bank = JSON.parse(fs.readFileSync(path.join(__dirname, 'tests', 'bank.json'), 'utf8')).cases;
for (const c of bank) {
  n++;
  const q = ALL.find((x) => x.skill === c.q.skill && x.type === c.q.type && strip(x.prompt || x.word || '').includes(c.q.has));
  if (!q) { fail(`Question introuvable pour le test : ${JSON.stringify(c.q)}`); continue; }
  const j = A.judge(q, c.a);
  const msg = strip((j.fe || '') + ' ' + (j.ok ? '' : A.diagnose({ q, given: c.a, ok: false })));
  if (j.ok !== c.ok) fail(`${c.ok ? 'Réponse JUSTE refusée' : 'Réponse FAUSSE acceptée'} : ${label(q)} → « ${c.a} »`);
  if (c.msg && !msg.toLowerCase().includes(c.msg.toLowerCase())) fail(`Explication sans « ${c.msg} » : ${label(q)} → « ${c.a} » (reçu : ${msg.slice(0, 120)})`);
  if (c.notmsg && msg.toLowerCase().includes(c.notmsg.toLowerCase())) fail(`Explication hors sujet (« ${c.notmsg} ») : ${label(q)} → « ${c.a} »`);
}

/* 2 bis. Le test blanc : questions, rédaction notée, fautes repérées */
if (A.MOCK) {
  const ckQ = (q, where) => { n++;
    if (q.k === 'mcq') { if (!q.opts.includes(q.ok)) fail(`Test blanc ${where} : bonne réponse absente des choix : ${q.q}`); if (new Set(q.opts).size !== q.opts.length) fail(`Test blanc ${where} : choix en double : ${q.q}`); if (!A.mkJudge(q, q.ok)) fail(`Test blanc ${where} : bonne réponse refusée : ${q.q}`); }
    else { if (!A.mkJudge(q, q.acc[0]) || !A.mkJudge(q, q.acc[0].charAt(0).toUpperCase() + q.acc[0].slice(1) + '.')) fail(`Test blanc ${where} : réponse officielle refusée : ${q.q} → ${q.acc[0]}`); if (A.mkJudge(q, 'zzz qqq')) fail(`Test blanc ${where} : réponse absurde acceptée : ${q.q}`); }
    if (/undefined|NaN|  /.test(q.q + (q.opts || []).join('|'))) fail(`Test blanc ${where} : texte cassé : ${q.q}`); };
  A.MOCK.read.forEach(R => { n++; if (R.qs.length < 10) fail(`Lecture ${R.id} : moins de 10 questions`); R.qs.forEach((r, i) => ckQ(A.mkQ(r, 'r' + i), 'lecture ' + R.id)); });
  A.MOCK.listen.forEach(L => { n++; if (L.qs.length < 8) fail(`Audition ${L.id} : moins de 8 questions`); L.qs.forEach((r, i) => ckQ(A.mkQ(r, 'l' + i), 'audition ' + L.id)); });
  for (let k = 0; k < 300; k++) { const L = A.mkLang(); n++; if (L.length < 16) fail('Partie Langue : moins de 16 questions'); L.forEach(q => ckQ(q, 'langue')); }
  A.MOCK.write.forEach(W => { const r = A.mkWrite(W.model, W); n++;
    if (r.errs.length) fail(`Rédaction ${W.id} : fausse faute dans le modèle : ${r.errs.map(e => strip(e.msg)).join(' | ')} « ${r.errs[0].s} »`);
    if (r.tot !== 6) fail(`Rédaction ${W.id} : le modèle n'a pas 6/6 (${r.tot}) : ${r.bl.filter(b => !b.ok).map(b => b.l).concat(r.st.filter(b => !b.ok).map(b => b.l)).join(', ')} · ${r.wc} mots`); });
  const W0 = A.MOCK.write[0];
  JSON.parse(fs.readFileSync(path.join(__dirname, 'tests', 'writing.json'), 'utf8')).cases.forEach(c => { n++;
    const e = A.mkErrors(c.text).map(x => strip(x.msg)).join(' | ');
    if (c.ok && e) fail(`Rédaction juste, faute inventée : « ${c.text} » → ${e}`);
    if (c.msg && !e.toLowerCase().includes(c.msg.toLowerCase())) fail(`Rédaction : faute non repérée (« ${c.msg} ») : « ${c.text} » → ${e || 'rien'}`); });
}

/* 2 ter. Le micro : répéter UNE des formes d'une carte doit suffire */
if (!A.sayScore) fail("sayScore n'est pas exporté : le micro n'est pas testé.");
else {
  const SEUIL = 0.75;
  JSON.parse(fs.readFileSync(path.join(__dirname, 'tests', 'say.json'), 'utf8')).cases.forEach((c) => { n++;
    const sc = A.sayScore(c.target, c.heard);
    if ((sc >= SEUIL) !== c.ok) fail(`Micro : ${c.ok ? 'répétition JUSTE refusée' : 'répétition FAUSSE acceptée'} (score ${sc.toFixed(2)}) : « ${c.target} » → « ${c.heard} »`);
  });
  /* garde-fou : sur CHAQUE carte de leçon à plusieurs formes, dire n'importe laquelle doit passer */
  for (const k in A.TEACH) A.TEACH[k].forEach((c) => {
    if (!(c.learn && c.learn.en)) return;
    const formes = String(c.learn.en).split(/\s+[—–]\s+|\s+\/\s+/).map((x) => x.trim()).filter((x) => x.length > 1);
    if (formes.length < 2) return;
    formes.forEach((f) => { n++;
      const sc = A.sayScore(c.learn.en, f);
      if (sc < SEUIL) fail(`Micro : répéter « ${f} » (score ${sc.toFixed(2)}) est refusé sur la carte « ${c.learn.en} »`);
    });
  });
}

/* 3. Les voix : toute phrase lue par l'appli doit être dans la liste du serveur */
try {
  const L = new Set(JSON.parse(fs.readFileSync(path.join(OUT, 'tts.json'), 'utf8')));
  for (const k in A.TEACH) A.TEACH[k].forEach((c) => { if (c.learn && c.learn.en) { n++; if (!L.has(c.learn.en)) fail(`Phrase sans voix : « ${c.learn.en} »`); } });
  (A.MOCK ? A.MOCK.listen : []).forEach((x) => x.lines.forEach((l) => { n++; const t = A.voiceOf(l[0]) === 'pandora' ? 'pandora|' + l[1] : l[1]; if (!L.has(t)) fail(`Audition sans voix : « ${l[1]} »`); }));
} catch (e) { fail('tts.json illisible : ' + e.message); }

console.log(`${n} vérifications, ${fails.length} échec${fails.length > 1 ? 's' : ''}.`);
if (fails.length) { console.log(fails.slice(0, 80).map((f) => ' ✗ ' + f).join('\n')); process.exit(1); }
