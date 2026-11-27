// Gráfico de linha leve em canvas para telemetria (sem dependências).
export function drawSeries(canvas, points, { color = '#38bdf8', unit = '' } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h);
  const vals = points.filter((p) => typeof p.v === 'number');
  ctx.strokeStyle = 'rgba(148,163,184,.18)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, (h * i) / 4); ctx.lineTo(w, (h * i) / 4); ctx.stroke(); }
  if (vals.length < 2) { ctx.fillStyle = '#64748b'; ctx.font = '12px system-ui'; ctx.fillText('aguardando amostras…', 8, h / 2); return; }
  let min = Math.min(...vals.map((p) => p.v)), max = Math.max(...vals.map((p) => p.v));
  if (min === max) { min -= 1; max += 1; }
  const t0 = vals[0].t, t1 = vals[vals.length - 1].t || t0 + 1;
  const X = (t) => ((t - t0) / (t1 - t0 || 1)) * (w - 4) + 2, Y = (v) => h - 14 - ((v - min) / (max - min)) * (h - 24);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
  vals.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p.v)) : ctx.moveTo(X(p.t), Y(p.v)))); ctx.stroke();
  ctx.fillStyle = '#94a3b8'; ctx.font = '10px ui-monospace,monospace';
  ctx.fillText(`${+max.toFixed(2)} ${unit}`, 4, 10); ctx.fillText(`${+min.toFixed(2)} ${unit}`, 4, h - 3);
}
