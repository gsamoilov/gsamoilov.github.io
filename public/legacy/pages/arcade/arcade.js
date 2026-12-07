/* tiny helpers shared by the legacy arcade games */
window.Arcade = {
  best(key, score, lowerIsBetter) {
    var k = 'legacy-arcade:' + key, old = Number(localStorage.getItem(k));
    var has = localStorage.getItem(k) !== null;
    if (score !== undefined && (!has || (lowerIsBetter ? score < old : score > old))) {
      localStorage.setItem(k, String(score));
      return { best: score, isNew: true };
    }
    return { best: has ? old : null, isNew: false };
  },
  /** full-screen canvas sized for the device's pixel ratio; returns the 2D context (drawn in CSS pixels) */
  canvas(el, onResize) {
    var ctx = el.getContext('2d');
    function fit() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(innerWidth * dpr);
      el.height = Math.round(innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (onResize) onResize(innerWidth, innerHeight);
    }
    addEventListener('resize', fit);
    fit();
    return ctx;
  },
  pop(text, x, y) {
    var d = document.createElement('div');
    d.className = 'pop';
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 900);
  },
  /** short synth blips (off until the first tap, as browsers require) */
  beep(freq, ms, type, vol) {
    try {
      var A = Arcade._ac || (Arcade._ac = new (window.AudioContext || window.webkitAudioContext)());
      var o = A.createOscillator(), g = A.createGain();
      o.type = type || 'square';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.05, A.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + (ms || 80) / 1000);
      o.connect(g).connect(A.destination);
      o.start();
      o.stop(A.currentTime + (ms || 80) / 1000);
    } catch (e) { /* no audio, no problem */ }
  },
};
