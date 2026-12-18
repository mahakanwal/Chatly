// Run locally only. Nothing is written to disk or sent to a provider.
const crypto = require('node:crypto');
const http = require('node:http');
const email = process.argv[2]?.trim().toLowerCase();
if (process.env.RENDER || !/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(email)) throw Error('Supply the verified owner email locally.');
const password = crypto.randomBytes(24).toString('base64url');
const salt = crypto.randomBytes(16).toString('hex');
const hash = salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
const secret = Array.from(crypto.randomBytes(32), b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[b % 32]).join('');
const path = '/' + crypto.randomBytes(24).toString('hex');
let qr = '';
try {
  const bits = require('toqr').toQR('otpauth://totp/Chatly:Owner-Mobile?secret=' + secret + '&issuer=Chatly');
  const n = Math.sqrt(bits.length);
  const pixels = Array.from(bits, (b, i) => b ? 'M' + i % n + ' ' + Math.floor(i/n) + 'h1v1h-1z' : '').join('');
  qr = '<svg width="220" viewBox="-4 -4 ' + (n+8) + ' ' + (n+8) + '" style="background:white" shape-rendering="crispEdges"><path d="' + pixels + '"/></svg>';
} catch { /* Manual key entry also works. */ }
const head = `<!doctype html><meta charset="utf-8"><title>Chatly owner setup</title>
<style>body{font:16px/1.5 system-ui;background:#10151b;color:white;max-width:570px;margin:4vh auto;padding:18px}h1,b{color:#ff746d}code,pre,input,button{font:16px monospace;padding:12px;border-radius:10px;background:#252f3a;color:white;display:block;overflow-wrap:anywhere;white-space:pre-wrap;border:0}button{background:#ca342f;cursor:pointer;margin-top:12px}summary{cursor:pointer}</style>
<h1>Chatly · Owner setup</h1><p>${email} · Private laptop session</p>`;
const nonce = crypto.randomBytes(16).toString('hex');
const server = http.createServer((req,res) => {
  const host = '127.0.0.1:' + server.address().port;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; script-src 'nonce-" + nonce + "'");
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if (req.headers.host !== host || req.url !== path) return res.writeHead(404).end();
  if (req.method === 'GET') return res.end(head + `
    <b>1 · Save your admin password privately</b>
    <details><summary>Reveal password</summary><code>${password}</code></details>
    <p><b>2 · Google Authenticator</b><br>Tap + and scan this QR code. Keep it private.</p>${qr}
    <details><summary>Manual time-based key</summary><code>${secret}</code></details>
    <p><b>3 · Verify on this laptop</b></p>
    <form><input name="code" placeholder="6-digit code" pattern="[0-9]{6}" required autocomplete="off"><button>Verify setup</button></form>
    <p id="status" role="status">Verification works in this tab even if the local server stops.</p>
    <section hidden><h2>Authenticator verified locally</h2>
    <p>Keep this tab open. Save the following private settings in Render under Chatly → Environment. Never share them in chat.</p>
    <pre>ADMIN_ENABLED=true
ADMIN_WEB_ENABLED=false
ADMIN_OWNER_EMAIL=${email}
ADMIN_HASH=${hash}
ADMIN_TOTP=${secret}</pre></section>
    <script nonce="${nonce}">
    const form = document.querySelector('form');
    const statusText = document.querySelector('#status');
    async function matches(code) {
      const bits = Array.from('${secret}', c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
      const raw = Uint8Array.from(bits.match(/.{8}/g), b => parseInt(b,2));
      const key = await crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-1'},false,['sign']);
      const step = Math.floor(Date.now()/30000);
      for (const n of [step,step-1,step+1]) {
        const counter = new DataView(new ArrayBuffer(8));
        counter.setBigUint64(0,BigInt(n));
        const mac = new DataView(await crypto.subtle.sign('HMAC',key,counter));
        const value = mac.getUint32(mac.getUint8(19)&15) & 0x7fffffff;
        if (String(value%1000000).padStart(6,'0') === code) return true;
      }
      return false;
    }
    form.onsubmit = async event => {
      event.preventDefault();
      try {
        if (!await matches(form.elements.code.value)) {
          statusText.textContent='Use a fresh code from Chatly Owner-Mobile. Check the time on both devices.';
          return;
        }
        form.reset();
        form.hidden=true;
        statusText.textContent='';
        document.querySelector('section').hidden=false;
      } catch { statusText.textContent='Open this link in Chrome on this laptop.'; }
    };
    </script>`);
  res.writeHead(405).end();
});
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:' + server.address().port + path));
setTimeout(() => server.close(), 8 * 3600000).unref();
