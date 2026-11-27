// Gerador PDF mínimo (texto, multi-página, Helvetica/WinAnsi). Sem dependências.
const MAP = { '—': '-', '–': '-', '→': '->', '←': '<-', 'λ': 'lambda', '≥': '>=', '≤': '<=', '…': '...', '·': '.', '“': '"', '”': '"', '‘': "'", '’': "'", 'Ω': 'ohm', '•': '-', '×': 'x', '−': '-' };
function latin1(s) { return [...String(s)].map((ch) => MAP[ch] ?? (ch.charCodeAt(0) < 256 ? ch : '?')).join(''); }
function esc(s) { return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

function wrap(text, max) {
  const out = [];
  for (const para of latin1(text).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); line = w; while (line.length > max) { out.push(line.slice(0, max)); line = line.slice(max); } }
      else line = (line + ' ' + w).trim();
    }
    out.push(line);
  }
  return out;
}

/** blocks: [{text, size?, bold?}] → Uint8Array PDF */
export function buildPdf(blocks, { title = 'ORAKION' } = {}) {
  const W = 595, H = 842, M = 50;
  const pages = [];
  let cur = []; let y = H - M;
  const newPage = () => { pages.push(cur); cur = []; y = H - M; };
  for (const b of blocks) {
    const size = b.size || 10; const lh = size * 1.35; const max = Math.floor((W - 2 * M) / (size * 0.5));
    if (b.space) { y -= b.space; continue; }
    for (const l of wrap(b.text, max)) {
      if (y < M + lh) newPage();
      cur.push(`BT /${b.bold ? 'F2' : 'F1'} ${size} Tf ${M} ${y.toFixed(1)} Td (${esc(l)}) Tj ET`);
      y -= lh;
    }
  }
  pages.push(cur);
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add(null); const pagesId = add(null);
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  pages.forEach((p, i) => {
    const content = p.join('\n') + `\nBT /F1 8 Tf ${M} 25 Td (${esc(latin1(`${title} - pagina ${i + 1}/${pages.length}`))}) Tj ET`;
    const cid = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`));
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info << /Title (${esc(latin1(title))}) /Producer (ORAKION AUTO DIAGNOSTIC) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
