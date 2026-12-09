    /* Period compare slider toggle (6.2) */
    window._cmpSliderMode = false;
    function toggleCmpSlider() {
      window._cmpSliderMode = !window._cmpSliderMode;
      const a = document.getElementById('cmpA'), b = document.getElementById('cmpB');
      const sliderWrap = document.getElementById('cmp-slider-wrap');
      if (sliderWrap) {
        sliderWrap.style.display = window._cmpSliderMode ? 'flex' : 'none';
        a.style.display = window._cmpSliderMode ? 'none' : '';
        b.style.display = window._cmpSliderMode ? 'none' : '';
      }
      if (window._cmpSliderMode && typeof renderCompare === 'function') renderCompare();
    }
    function onCmpSliderChange() {
      const a = parseInt(document.getElementById('cmp-range-a').value);
      const b = parseInt(document.getElementById('cmp-range-b').value);
      if (a >= b) { document.getElementById('cmp-range-b').value = Math.min(a + 1, 100); }
      const months = [...new Set(S.filter(x => x.ts).map(x => x.ts.slice(0, 7)))].sort();
      if (months.length) {
        const iA = Math.floor(a / 100 * (months.length - 1));
        const iB = Math.floor(b / 100 * (months.length - 1));
        document.getElementById('cmpA').value = months[iA];
        document.getElementById('cmpB').value = months[Math.min(iB + 1, months.length - 1)];
        document.getElementById('cmp-slider-labels').textContent = `${months[iA]} → ${months[Math.min(iB + 1, months.length - 1)]}`;
        if (typeof renderCompare === 'function') renderCompare();
      }
    }
