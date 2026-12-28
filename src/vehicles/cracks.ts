/** Draws one place where glass was hit: cracks that run outwards, joined by rings like a spider's web. */
export function crackWeb(c: CanvasRenderingContext2D, x: number, y: number, size: number, opacity = 0.85) {
  const arms = 17;
  c.strokeStyle = `rgba(245,250,255,${opacity})`;
  for (let i = 0; i < arms; i++) {
    let a = (i / arms) * 6.28 + Math.sin(i * 5 + x) * 0.15,
      px = x,
      py = y;
    c.lineWidth = (1 + (i % 3)) * Math.min(1.4, size);
    c.beginPath();
    c.moveTo(px, py);
    for (let k = 0, n = 4 + ((i * 7 + Math.round(x)) % 6); k < n; k++) {
      a += Math.sin(i * 3.1 + k * 2.3 + y) * 0.28;
      px += Math.cos(a) * 38 * size;
      py += Math.sin(a) * 38 * size;
      c.lineTo(px, py);
    }
    c.stroke();
  }
  c.lineWidth = 1.5;
  for (const r of [26, 62, 105, 160]) {
    c.beginPath();
    for (let i = 0; i <= arms; i++) {
      const a = ((i % arms) / arms) * 6.28,
        q = r * size * (0.85 + Math.sin((i % arms) * 7 + r) * 0.2);
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.stroke();
  }
  c.fillStyle = `rgba(255,255,255,${opacity * 0.65})`;
  c.beginPath();
  c.arc(x, y, 9 * size, 0, 7);
  c.fill();
}
