// Tape-measure numbers: one per 50px tick, counting in cm.
document.querySelectorAll(".tape").forEach((t) => {
  for (let x = 0, n = +(t.dataset.start || 0); x < t.offsetWidth; x += 50, n++) {
    const s = document.createElement("span");
    s.style.left = x + "px";
    s.textContent = n;
    t.append(s);
  }
});
