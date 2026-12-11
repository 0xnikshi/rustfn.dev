/* Dithered crab mascot: shapes drawn to a tiny offscreen canvas, then ordered-dithered into dots. */
(function () {
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((x) => (x + 0.5) / 16);

  function Crab(canvas, opts = {}) {
    const W = 110, H = 96;
    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    const o = off.getContext("2d", { willReadFrequently: true });
    const ctx = canvas.getContext("2d");
    let t0 = performance.now(), raf = 0, paused = !!opts.paused, hover = false, snap = 0, blink = 0, lastBlink = 0;

    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const css = canvas.clientWidth || 360;
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * (H / W) * dpr);
      canvas.style.height = css * (H / W) + "px";
    }

    function claw(x, y, rot, open) {
      o.save();
      o.translate(x, y);
      o.rotate(rot);
      const g = o.createRadialGradient(-3, -4, 1, 0, 0, 13);
      g.addColorStop(0, "#fff"); g.addColorStop(1, "#7a7a7a");
      o.fillStyle = g;
      // lower pincer
      o.beginPath(); o.ellipse(0, 2, 11, 7, 0, 0, Math.PI * 2); o.fill();
      // upper pincer (opens)
      o.save(); o.rotate(-open);
      o.beginPath(); o.ellipse(2, -6, 10, 5.5, -0.15, 0, Math.PI * 2); o.fill();
      o.restore();
      // gap
      o.strokeStyle = "#000"; o.lineWidth = 1.6;
      o.beginPath(); o.moveTo(-2, -1); o.lineTo(12, -2 - open * 12); o.stroke();
      o.restore();
    }

    function draw(t) {
      o.clearRect(0, 0, W, H);
      const s = t / 1000;
      const bob = Math.sin(s * 2.2) * 1.6 - (snap > 0 ? Math.sin((1 - snap) * Math.PI) * 6 : 0);
      const wave = Math.sin(s * 2.2);
      const openL = 0.25 + 0.2 * Math.max(0, Math.sin(s * 3.1)) + (snap > 0 ? 0.45 * Math.abs(Math.sin(snap * 18)) : 0);
      const openR = 0.25 + 0.2 * Math.max(0, Math.sin(s * 3.1 + 1.4)) + (snap > 0 ? 0.45 * Math.abs(Math.sin(snap * 18 + 1)) : 0);
      const cx = W / 2, cy = 60 + bob;

      // legs
      o.strokeStyle = "#9a9a9a"; o.lineCap = "round"; o.lineWidth = 3.2;
      for (let i = 0; i < 3; i++) {
        const k = Math.sin(s * 6 + i) * 1.5;
        for (const side of [-1, 1]) {
          o.beginPath();
          o.moveTo(cx + side * (20 + i * 4), cy + 8 + i * 2);
          o.quadraticCurveTo(cx + side * (34 + i * 6), cy + 6 + i * 3 + k, cx + side * (38 + i * 5), cy + 20 + i * 3 + k);
          o.stroke();
        }
      }
      // arms
      o.lineWidth = 4;
      o.strokeStyle = "#a8a8a8";
      o.beginPath(); o.moveTo(cx - 26, cy - 2); o.quadraticCurveTo(cx - 40, cy - 12, cx - 38, cy - 26 - wave * 2); o.stroke();
      o.beginPath(); o.moveTo(cx + 26, cy - 2); o.quadraticCurveTo(cx + 40, cy - 12, cx + 38, cy - 26 + wave * 2); o.stroke();
      claw(cx - 38, cy - 32 - wave * 2, -0.5 + wave * 0.08, openL);
      o.save(); o.translate(cx + 38, cy - 32 + wave * 2); o.scale(-1, 1); claw(0, 0, -0.5 - wave * 0.08, openR); o.restore();

      // body
      const g = o.createRadialGradient(cx - 10, cy - 12, 3, cx, cy, 38);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#c4c4c4"); g.addColorStop(1, "#5c5c5c");
      o.fillStyle = g;
      o.beginPath(); o.ellipse(cx, cy, 33, 19, 0, 0, Math.PI * 2); o.fill();
      // shell ridge
      o.strokeStyle = "rgba(0,0,0,.55)"; o.lineWidth = 1.4;
      o.beginPath(); o.ellipse(cx, cy + 2, 26, 12, 0, Math.PI * 1.1, Math.PI * 1.9); o.stroke();

      // eye stalks + eyes
      if (t - lastBlink > 2600 + Math.random() * 3000) { blink = 1; lastBlink = t; }
      const eyeH = blink > 0 ? Math.max(0.12, 1 - Math.sin(blink * Math.PI)) : 1;
      for (const side of [-1, 1]) {
        const ex = cx + side * 10, ey = cy - 27;
        o.strokeStyle = "#b8b8b8"; o.lineWidth = 2.6;
        o.beginPath(); o.moveTo(cx + side * 7, cy - 14); o.lineTo(ex, ey + 4); o.stroke();
        o.fillStyle = "#f4f4f4";
        o.beginPath(); o.ellipse(ex, ey, 6.2, 6.2 * eyeH, 0, 0, Math.PI * 2); o.fill();
        if (eyeH > 0.3) {
          o.fillStyle = "#000";
          const look = hover ? 0.8 : Math.sin(s * 0.7) * 1.5;
          o.beginPath(); o.ellipse(ex + look, ey + 0.6, 2.6, 2.6 * eyeH, 0, 0, Math.PI * 2); o.fill();
        }
      }
      // smile
      o.strokeStyle = "#000"; o.lineWidth = 1.6;
      o.beginPath(); o.arc(cx, cy - 4, 6, 0.15 * Math.PI, 0.85 * Math.PI); o.stroke();

      // dither to dots
      const img = o.getImageData(0, 0, W, H).data;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cell = canvas.width / W;
      const dotSize = cell * 0.78;
      const style = getComputedStyle(canvas);
      ctx.fillStyle = hover ? style.getPropertyValue("--accent").trim() || "#f46a2a" : style.getPropertyValue("--dot").trim() || "#eee";
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const a = img[i + 3] / 255;
          if (a < 0.05) continue;
          const lum = ((img[i] * 0.3 + img[i + 1] * 0.59 + img[i + 2] * 0.11) / 255) * a;
          if (lum > BAYER[(y & 3) * 4 + (x & 3)]) ctx.fillRect(x * cell, y * cell, dotSize, dotSize);
        }
      }
    }

    function frame(now) {
      const t = now - t0;
      if (snap > 0) snap = Math.max(0, snap - 0.016);
      if (blink > 0) blink = Math.max(0, blink - 0.08);
      draw(t);
      if (!paused || snap > 0) raf = requestAnimationFrame(frame);
      else raf = 0;
    }

    size();
    window.addEventListener("resize", () => { size(); draw(performance.now() - t0); });
    raf = requestAnimationFrame(frame);

    return {
      setHover(h) { hover = h; if (paused) draw(performance.now() - t0); },
      snap() { snap = 1; if (!raf) raf = requestAnimationFrame(frame); },
      toggle() { paused = !paused; if (!paused && !raf) raf = requestAnimationFrame(frame); return paused; },
      redraw() { draw(performance.now() - t0); },
      destroy() { cancelAnimationFrame(raf); paused = true; },
    };
  }

  window.Crab = Crab;
})();
