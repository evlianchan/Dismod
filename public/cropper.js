/* أداة قص الصور بأسلوب Discord: اسحب الصورة لتحديد الجزء المناسب وكبّر/صغّر بالشريط أو بعجلة الماوس أو بإصبعين.
   الاستخدام: const file = await openImageCropper({file, aspect:1, outW:512, outH:512, shape:'circle', title:'...'});
   تُرجع File جديداً مقصوصاً، أو null عند الإلغاء. ملفات GIF المتحركة تُرجَع كما هي حتى لا تفقد حركتها. */
(function () {
  function openImageCropper(opts) {
    const { file, aspect = 1, outW = 512, outH = 512, shape = 'rect', title = 'قص الصورة' } = opts || {};
    if (!file) return Promise.resolve(null);
    if (file.type === 'image/gif') return Promise.resolve(file);

    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.onload = () => start(img);
      img.src = url;

      function start(img) {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        const back = document.createElement('div');
        back.className = 'crp-backdrop';
        back.innerHTML =
          '<div class="crp-card" role="dialog" aria-modal="true">' +
          '<h3></h3><p class="crp-hint">اسحب الصورة لتحديد الجزء الذي سيظهر، وكبّر أو صغّر بالشريط.</p>' +
          '<div class="crp-stage"><img class="crp-img" alt="" draggable="false"><div class="crp-frame' + (shape === 'circle' ? ' circle' : '') + '"></div></div>' +
          '<div class="crp-zoom"><span>−</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="التكبير"><span>＋</span></div>' +
          '<div class="crp-actions"><button type="button" class="crp-cancel">إلغاء</button><button type="button" class="crp-reset">إعادة ضبط</button><button type="button" class="crp-ok">قص وحفظ</button></div>' +
          '</div>';
        back.querySelector('h3').textContent = title;
        document.body.appendChild(back);

        const stage = back.querySelector('.crp-stage'), im = back.querySelector('.crp-img'),
          frame = back.querySelector('.crp-frame'), slider = back.querySelector('input'),
          okBtn = back.querySelector('.crp-ok');
        im.src = img.src; im.style.width = iw + 'px'; im.style.height = ih + 'px';

        let fw = 0, fh = 0, minS = 1, zoom = 1, ox = 0, oy = 0;

        function layout() {
          const sw = stage.clientWidth, sh = stage.clientHeight, pad = 18;
          const maxW = sw - pad * 2, maxH = sh - pad * 2;
          fw = maxW; fh = fw / aspect;
          if (fh > maxH) { fh = maxH; fw = fh * aspect; }
          frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
          minS = Math.max(fw / iw, fh / ih);
          apply();
        }
        function apply() {
          const s = minS * zoom;
          const mx = Math.max(0, (iw * s - fw) / 2), my = Math.max(0, (ih * s - fh) / 2);
          ox = Math.min(mx, Math.max(-mx, ox)); oy = Math.min(my, Math.max(-my, oy));
          im.style.transform = 'translate(-50%,-50%) translate(' + ox + 'px,' + oy + 'px) scale(' + s + ')';
          slider.value = zoom;
        }
        function setZoom(z) { zoom = Math.min(4, Math.max(1, z)); apply(); }

        // سحب بإصبع/ماوس + قرص بإصبعين
        const ptrs = new Map(); let lastDist = 0;
        stage.addEventListener('pointerdown', e => {
          stage.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
          stage.classList.add('dragging'); lastDist = 0;
        });
        stage.addEventListener('pointermove', e => {
          const p = ptrs.get(e.pointerId); if (!p) return;
          if (ptrs.size === 1) { ox += e.clientX - p.x; oy += e.clientY - p.y; }
          p.x = e.clientX; p.y = e.clientY;
          if (ptrs.size === 2) {
            const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
            if (lastDist) zoom = Math.min(4, Math.max(1, zoom * d / lastDist));
            lastDist = d;
          }
          apply();
        });
        const up = e => { ptrs.delete(e.pointerId); lastDist = 0; if (!ptrs.size) stage.classList.remove('dragging'); };
        stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
        stage.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
        slider.addEventListener('input', () => setZoom(parseFloat(slider.value)));

        function close(result) {
          document.removeEventListener('keydown', onKey, true);
          window.removeEventListener('resize', layout);
          back.remove(); URL.revokeObjectURL(url); resolve(result);
        }
        function onKey(e) {
          if (e.key === 'Escape') { e.stopPropagation(); close(null); }
          else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); save(); }
        }
        function save() {
          if (okBtn.disabled) return; okBtn.disabled = true;
          const s = minS * zoom;
          const sx = (-fw / 2 - ox) / s + iw / 2, sy = (-fh / 2 - oy) / s + ih / 2;
          const cv = document.createElement('canvas'); cv.width = outW; cv.height = outH;
          const ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, fw / s, fh / s, 0, 0, outW, outH);
          cv.toBlob(blob => {
            if (!blob) { close(file); return; }
            const ext = blob.type === 'image/webp' ? 'webp' : 'png';
            const base = (file.name || 'image').replace(/\.[^.]+$/, '');
            close(new File([blob], base + '-crop.' + ext, { type: blob.type }));
          }, 'image/webp', 0.92);
        }

        back.querySelector('.crp-cancel').onclick = () => close(null);
        back.querySelector('.crp-reset').onclick = () => { zoom = 1; ox = 0; oy = 0; apply(); };
        okBtn.onclick = save;
        back.addEventListener('pointerdown', e => { if (e.target === back) close(null); });
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', layout);
        layout();
      }
    });
  }
  window.openImageCropper = openImageCropper;
})();
