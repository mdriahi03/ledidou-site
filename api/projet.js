// Reçoit la fiche projet remplie sur /projet (le PDF est créé dans le navigateur)
// et l'envoie par e-mail à Nasr-Designer via Resend (https://resend.com).
// Variables d'environnement (Vercel > Settings > Environment Variables) :
//   RESEND_API_KEY  (obligatoire) clé API Resend
//   MAIL_TO         (conseillé)   adresse qui reçoit les fiches
//   MAIL_FROM       (facultatif)  expéditeur, par défaut « Fiche projet Nasr-Designer <onboarding@resend.dev> »
// Avec l'expéditeur de test onboarding@resend.dev, Resend n'envoie qu'à l'adresse du compte Resend.

const MAX_BODY = 3 * 1024 * 1024;      // octets (le PDF fait en général moins de 50 Ko)
const MAX_PDF = 2 * 1024 * 1024;
const MIN_DUREE_MS = 20000;            // un humain met plus de 20 s à remplir la fiche
const LIMITE = { max: 5, fenetre: 60 * 60 * 1000 };
const TYPES = ['Artiste ou musique', 'Entreprise de services', 'Club ou association', 'Coach ou indépendant', 'Commerce ou restaurant', 'Autre projet'];
// adresse publique du site, écrite à l'envers comme sur les pages pour gêner les robots
const DEST_PAR_DEFAUT = 'moc.liamg@10rengisedrsan'.split('').reverse().join('');

const envois = new Map();
const ipDe = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'inconnue';
function tropDEnvois(ip) {
  const now = Date.now();
  const liste = (envois.get(ip) || []).filter(t => now - t < LIMITE.fenetre);
  if (liste.length >= LIMITE.max) { envois.set(ip, liste); return true; }
  liste.push(now); envois.set(ip, liste); return false;
}
async function lisCorps(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let s = '';
  for await (const morceau of req) { s += morceau; if (s.length > MAX_BODY) throw new Error('trop gros'); }
  return JSON.parse(s || '{}');
}
const repond = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
const txt = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim().slice(0, max);
const html = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return repond(res, 405, { ok: false, erreur: 'methode' }); }
  const origine = req.headers.origin;
  if (origine) {
    let hote = '';
    try { hote = new URL(origine).host; } catch (e) { /* invalide */ }
    if (hote !== req.headers.host) return repond(res, 403, { ok: false, erreur: 'origine' });
  }
  if (!String(req.headers['content-type'] || '').includes('application/json')) return repond(res, 415, { ok: false, erreur: 'format' });
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) return repond(res, 413, { ok: false, erreur: 'taille' });

  let b;
  try { b = await lisCorps(req); } catch (e) { return repond(res, 400, { ok: false, erreur: 'json' }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return repond(res, 400, { ok: false, erreur: 'json' });

  // Pièges à robots : champ caché rempli, ou fiche envoyée trop vite. On répond « ok » sans rien envoyer.
  const debut = Number(b._debut);
  if (b.site_web || !debut || Date.now() - debut < MIN_DUREE_MS) return repond(res, 200, { ok: true });

  const r = {
    prenom: txt(b.prenom, 80), nom: txt(b.nom, 120), type: TYPES.includes(b.type) ? b.type : 'Autre projet',
    tel: txt(b.tel, 40), email: txt(b.email, 160), delai: txt(b.delai, 60), budget: txt(b.budget, 60)
  };
  if (!r.prenom || !r.nom) return repond(res, 400, { ok: false, erreur: 'champs' });
  if (!r.tel && !r.email) return repond(res, 400, { ok: false, erreur: 'champs' });
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return repond(res, 400, { ok: false, erreur: 'champs' });

  const pdf = Buffer.from(String(b.pdf || ''), 'base64');
  if (pdf.length < 200 || pdf.length > MAX_PDF || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') return repond(res, 400, { ok: false, erreur: 'pdf' });

  if (tropDEnvois(ipDe(req))) return repond(res, 429, { ok: false, erreur: 'limite' });

  const cle = process.env.RESEND_API_KEY;
  if (!cle) { console.error('RESEND_API_KEY manquante'); return repond(res, 503, { ok: false, erreur: 'config' }); }

  const fichier = `Fiche-projet-${r.nom}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '-').slice(0, 80) + '.pdf';
  const lignes = [['Projet', r.nom], ['Type', r.type], ['Prénom', r.prenom], ['Téléphone', r.tel], ['E-mail', r.email], ['Délai', r.delai], ['Budget', r.budget]].filter(([, v]) => v);
  const message = {
    from: process.env.MAIL_FROM || 'Fiche projet Nasr-Designer <onboarding@resend.dev>',
    to: [process.env.MAIL_TO || DEST_PAR_DEFAUT],
    subject: `Nouvelle fiche projet (${r.type}) : ${r.nom}`.replace(/[\r\n]+/g, ' '),
    html: `<p>Nouvelle fiche projet reçue depuis nasr-designer.com/projet. Toutes les réponses sont dans le PDF joint.</p><table cellpadding="4">${lignes.map(([k, v]) => `<tr><td><strong>${html(k)}</strong></td><td>${html(v)}</td></tr>`).join('')}</table>`,
    attachments: [{ filename: fichier, content: pdf.toString('base64') }]
  };
  if (r.email) message.reply_to = r.email;

  try {
    const rep = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message)
    });
    if (!rep.ok) { console.error('Resend', rep.status, await rep.text()); return repond(res, 502, { ok: false, erreur: 'envoi' }); }
  } catch (e) { console.error('Resend', e); return repond(res, 502, { ok: false, erreur: 'envoi' }); }

  return repond(res, 200, { ok: true });
}

module.exports = handler;
