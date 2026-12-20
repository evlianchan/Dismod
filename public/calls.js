/* مكالمات صوتية للمحادثات الخاصة فقط (WebRTC). الإشارات تمر عبر socket.io والصوت مباشرة بين الطرفين. */
(function () {
  const PHONE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z"/></svg>';
  const MIC_OFF = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 11h-2a5 5 0 0 1-.6 2.4l1.5 1.5A7 7 0 0 0 19 11zM15 11V5a3 3 0 0 0-5.9-.8L15 10.1zM4.3 3 3 4.3l6 6V11a3 3 0 0 0 4.4 2.6l1.5 1.5a5 5 0 0 1-7.9-4.1H5a7 7 0 0 0 6 6.92V21h2v-3.08a7 7 0 0 0 2.6-.9l4.1 4.1 1.3-1.3z"/></svg>';

  const SPK = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>';
  const SPK_OFF = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12a9 9 0 0 0-7-8.77v2.06A7 7 0 0 1 19 12zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/></svg>';
  const MON = 'M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6H4z';
  const SCREEN = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="' + MON + 'm8 1.5 4 3.5h-2.5V14h-3v-3H8z"/></svg>';
  const SCREEN_STOP = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="' + MON + 'M9 8h6v5H9z"/></svg>';
  const FULL = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
  const canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && window.isSecureContext !== false;
  let sock = null, call = null, iceServers = null, panel = null, tick = null, ringTimer = null, audioCtx = null;
  const $ = id => document.getElementById(id);

  // ---------- أصوات الرنين (بدون ملفات) ----------
  function beep(freq, dur) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = freq; o.connect(g); g.connect(audioCtx.destination);
      const t = audioCtx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function startRing(kind) {
    stopRing();
    const play = () => kind === "in" ? (beep(880, 0.28), setTimeout(() => beep(660, 0.28), 340)) : beep(440, 0.9);
    play(); ringTimer = setInterval(play, kind === "in" ? 2000 : 3000);
  }
  function stopRing() { clearInterval(ringTimer); ringTimer = null; }

  // ---------- الواجهة ----------
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement("div");
    panel.className = "call-panel hidden"; panel.setAttribute("role", "dialog");
    panel.innerHTML = '<div class="avatar avatar-md call-avatar"></div><div class="call-info"><b></b><span></span></div><div class="call-actions"></div>';
    document.body.appendChild(panel);
    return panel;
  }
  function btn(cls, html, label, fn) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "call-btn " + cls; b.innerHTML = html; b.title = label; b.setAttribute("aria-label", label); b.onclick = fn;
    return b;
  }
  function render(status, buttons, ringing) {
    const p = ensurePanel();
    p.classList.remove("hidden"); p.classList.toggle("ringing", !!ringing);
    renderAvatar(p.querySelector(".call-avatar"), call.peer);
    p.querySelector("b").textContent = call.peer.displayName || call.peer.username;
    p.querySelector("span").textContent = status;
    const box = p.querySelector(".call-actions"); box.textContent = "";
    buttons.forEach(b => box.appendChild(b));
  }
  function hidePanel() { if (panel) panel.classList.add("hidden"); }
  const fmt = s => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

  function showActive() {
    const mute = btn(call.muted ? "muted" : "", call.muted ? MIC_OFF : MIC, call.muted ? "إلغاء كتم الميكروفون" : "كتم الميكروفون", toggleMute);
    mute.id = "callMuteBtn";
    const deaf = btn(call.deafened ? "muted" : "", call.deafened ? SPK_OFF : SPK, call.deafened ? "إلغاء كتم صوت الطرف الآخر" : "كتم صوت الطرف الآخر", toggleDeafen);
    deaf.id = "callDeafBtn";
    const list = [mute, deaf];
    if (canShare) {
      const sc = btn(call.screen ? "sharing" : "", call.screen ? SCREEN_STOP : SCREEN, call.screen ? "إيقاف مشاركة الشاشة" : "مشاركة الشاشة والصوت", toggleScreen);
      sc.id = "callScreenBtn"; list.push(sc);
    }
    list.push(btn("hang", PHONE, "إنهاء المكالمة", () => hangup()));
    render("", list);
    if (call.remoteScreenStream) attachScreen(call.remoteScreenStream);
    clearInterval(tick);
    const upd = () => {
      if (!call || !panel) return;
      let t = call.startedAt ? "🎙️ " + fmt(Math.floor((Date.now() - call.startedAt) / 1000)) : "⏳ جارٍ الاتصال بالصوت…";
      if (call.muted) t += " · مايكك مكتوم (اضغط زر المايك لتفعيله)";
      if (call.screen) t += " · 🖥️ تشارك شاشتك";
      if (call.remoteScreenStream) t += " · 🖥️ يشارك شاشته";
      if (call.deafened) t += " · صوته مكتوم عندك";
      if (call.peerMuted) t += " · مايكه مكتوم";
      panel.querySelector("span").textContent = t;
    };
    call.refresh = upd;
    upd(); tick = setInterval(upd, 1000);
  }

  // ---------- WebRTC ----------
  async function getIce() {
    if (iceServers) return iceServers;
    try { const d = await api("/api/call-config"); iceServers = d.iceServers; } catch (e) { iceServers = [{ urls: "stun:stun.l.google.com:19302" }]; }
    return iceServers;
  }
  async function getMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      miniToast("المكالمات تحتاج اتصالاً آمناً (HTTPS) ومتصفحاً يدعم الميكروفون.", 3600); return null;
    }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      st.getAudioTracks().forEach(t => { t.enabled = false; }); // يبدأ مكتوماً حتى يفعّله المستخدم
      return st;
    }
    catch (e) { miniToast("تعذّر الوصول للميكروفون. اسمح للموقع باستخدامه من إعدادات المتصفح.", 3600); return null; }
  }
  async function makePc() {
    const pc = new RTCPeerConnection({ iceServers: await getIce() });
    call.pc = pc; call.pendingIce = []; call.remoteSet = false;
    call.stream.getTracks().forEach(t => pc.addTrack(t, call.stream));
    pc.onicecandidate = e => { if (e.candidate) sendSignal({ type: "ice", candidate: e.candidate }); };
    pc.ontrack = e => {
      const rs = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === "video" || (call.remoteScreenId && rs.id === call.remoteScreenId)) {
        call.remoteScreenStream = rs; attachScreen(rs);
        e.track.onunmute = () => { if (call && call.pc === pc) { call.remoteScreenStream = rs; attachScreen(rs); } };
        return;
      }
      let a = $("callRemoteAudio");
      if (!a) { a = document.createElement("audio"); a.id = "callRemoteAudio"; a.autoplay = true; a.playsInline = true; document.body.appendChild(a); }
      a.srcObject = e.streams[0]; a.muted = !!call.deafened; a.play().catch(() => {});
    };
    let dropTimer = null;
    const markConnected = () => {
      if (!call || call.pc !== pc || call.startedAt) return;
      call.startedAt = Date.now(); stopRing();
      sendSignal({ type: "mute", muted: !!call.muted });
      if (call.refresh) call.refresh(); else showActive();
    };
    const onState = state => {
      if (!call || call.pc !== pc) return;
      clearTimeout(dropTimer);
      if (state === "connected" || state === "completed") markConnected();
      else if (state === "failed") { miniToast("تعذّر الاتصال بالصوت. قد تحتاج الشبكة إلى خادم TURN.", 4200); hangup(); }
      else if (state === "disconnected") dropTimer = setTimeout(() => { if (call && call.pc === pc && !["connected", "completed"].includes(pc.iceConnectionState)) { miniToast("انقطع الاتصال."); hangup(); } }, 8000);
    };
    pc.onconnectionstatechange = () => onState(pc.connectionState);
    pc.oniceconnectionstatechange = () => onState(pc.iceConnectionState); // احتياط للمتصفحات التي لا تُبلّغ بـ connectionState (بعض إصدارات iOS)
    return pc;
  }
  function sendSignal(data) { if (sock && call) sock.emit("call-signal", { id: call.id, data }); }

  async function onNegotiationNeeded(pc) {
    if (!call || call.pc !== pc) return;
    try {
      call.makingOffer = true;
      const offer = await pc.createOffer();
      if (pc.signalingState !== "stable") return;
      await pc.setLocalDescription(offer);
      sendSignal({ type: "offer", sdp: pc.localDescription.sdp });
    } catch (e) { console.error("renegotiate:", e); }
    finally { if (call) call.makingOffer = false; }
  }
  function enableReneg(pc) { if (!pc.onnegotiationneeded) pc.onnegotiationneeded = () => onNegotiationNeeded(pc); }

  async function onSignal({ id, data }) {
    if (!call || call.id !== id) return;
    // حالات لا تحتاج اتصالاً جاهزاً
    if (data.type === "mute") { call.peerMuted = !!data.muted; if (call.refresh) call.refresh(); return; }
    if (data.type === "screen") {
      if (data.on) call.remoteScreenId = data.streamId || null;
      else { call.remoteScreenId = null; call.remoteScreenStream = null; detachScreen(); if (call.refresh) call.refresh(); }
      return;
    }
    if (!call.pc) return;
    const pc = call.pc;
    try {
      if (data.type === "offer") {
        const polite = call.role === "callee";
        const collision = call.makingOffer || pc.signalingState !== "stable";
        if (!polite && collision) return; // المتصل يتجاهل العرض المتصادم
        if (collision) await Promise.all([pc.setLocalDescription({ type: "rollback" }), pc.setRemoteDescription({ type: "offer", sdp: data.sdp })]);
        else await pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
        call.remoteSet = true;
        const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
        sendSignal({ type: "answer", sdp: ans.sdp }); flushIce(); enableReneg(pc);
      } else if (data.type === "answer") {
        if (pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription({ type: "answer", sdp: data.sdp }); call.remoteSet = true; flushIce(); enableReneg(pc);
      } else if (data.type === "ice") {
        if (call.remoteSet) await pc.addIceCandidate(data.candidate).catch(() => {}); else call.pendingIce.push(data.candidate);
      }
    } catch (e) { console.error("call signal:", e); }
  }
  function flushIce() { const q = call.pendingIce || []; call.pendingIce = []; q.forEach(c => call.pc.addIceCandidate(c).catch(() => {})); }

  // ---------- الإجراءات ----------
  function cleanup() {
    stopRing(); clearInterval(tick); tick = null; hidePanel();
    if (call) {
      try { call.pc && call.pc.close(); } catch (e) {}
      try { call.stream && call.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { call.screen && call.screen.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); } catch (e) {}
    }
    detachScreen();
    const a = $("callRemoteAudio"); if (a) { a.srcObject = null; a.remove(); }
    call = null;
  }
  function hangup() { if (call && sock) sock.emit("call-end", { id: call.id }); cleanup(); }

  function toggleMute() {
    if (!call || !call.stream) return;
    call.muted = !call.muted;
    call.stream.getAudioTracks().forEach(t => { t.enabled = !call.muted; });
    sendSignal({ type: "mute", muted: call.muted });
    const b = $("callMuteBtn");
    if (b) { b.classList.toggle("muted", call.muted); b.innerHTML = call.muted ? MIC_OFF : MIC; b.title = call.muted ? "إلغاء كتم الميكروفون" : "كتم الميكروفون"; }
    if (call.refresh) call.refresh();
  }

  // كتم صوت الطرف الآخر عندي فقط (هو لا يعرف ولا يتأثر)
  function toggleDeafen() {
    if (!call) return;
    call.deafened = !call.deafened;
    const a = $("callRemoteAudio"); if (a) a.muted = call.deafened;
    const sv = $("callScreenVideo"); if (sv) sv.muted = !!call.deafened;
    const b = $("callDeafBtn");
    if (b) { b.classList.toggle("muted", call.deafened); b.innerHTML = call.deafened ? SPK_OFF : SPK; b.title = call.deafened ? "إلغاء كتم صوت الطرف الآخر" : "كتم صوت الطرف الآخر"; }
    if (call.refresh) call.refresh();
  }

  // ---------- مشاركة الشاشة (+ صوت الجهاز) ----------
  async function toggleScreen() {
    if (!call || !call.pc) return;
    if (call.screen) { stopScreen(); return; }
    if (call.sharingBusy) return;
    call.sharingBusy = true;
    const cid = call.id;
    let st = null;
    try {
      try {
        st = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true },
          systemAudio: "include", selfBrowserSurface: "exclude"
        });
      } catch (e) {
        if (e && (e.name === "NotAllowedError" || e.name === "AbortError")) throw e;
        st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      }
    } catch (e) {
      if (call) call.sharingBusy = false;
      if (e && e.name !== "NotAllowedError" && e.name !== "AbortError") miniToast("تعذّرت مشاركة الشاشة على هذا المتصفح.", 3200);
      return;
    }
    if (!call || call.id !== cid || !call.pc) { st.getTracks().forEach(t => t.stop()); return; }
    call.sharingBusy = false;
    const vt = st.getVideoTracks()[0];
    if (!vt) { st.getTracks().forEach(t => t.stop()); return; }
    try { vt.contentHint = "detail"; } catch (e) {}
    const senders = [];
    sendSignal({ type: "screen", on: true, streamId: st.id }); // قبل العرض ليفرّق الطرف الآخر بين المايك والشاشة
    st.getTracks().forEach(t => {
      const sd = call.pc.addTrack(t, st); senders.push(sd);
      if (t.kind === "video") {
        try { const pr = sd.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}]; pr.encodings[0].maxBitrate = 2500000; sd.setParameters(pr).catch(() => {}); } catch (e) {}
      }
    });
    call.screen = { stream: st, senders };
    vt.onended = () => { if (call && call.screen && call.screen.stream === st) stopScreen(); };
    if (!st.getAudioTracks().length) miniToast("تمت مشاركة الشاشة بدون صوت الجهاز. لمشاركة الصوت اختر «مشاركة صوت النظام/التبويب» (متصفح Chrome/Edge).", 5200);
    updateScreenBtn();
  }
  function stopScreen() {
    if (!call || !call.screen) return;
    const sc = call.screen; call.screen = null;
    sc.stream.getTracks().forEach(t => { t.onended = null; try { t.stop(); } catch (e) {} });
    if (call.pc && call.pc.signalingState !== "closed") sc.senders.forEach(sd => { try { call.pc.removeTrack(sd); } catch (e) {} });
    sendSignal({ type: "screen", on: false });
    updateScreenBtn();
  }
  function updateScreenBtn() {
    const b = $("callScreenBtn");
    if (b && call) { b.classList.toggle("sharing", !!call.screen); b.innerHTML = call.screen ? SCREEN_STOP : SCREEN; b.title = call.screen ? "إيقاف مشاركة الشاشة" : "مشاركة الشاشة والصوت"; }
    if (call && call.refresh) call.refresh();
  }

  // عارض شاشة الطرف الآخر (داخل لوحة المكالمة)
  function attachScreen(stream) {
    if (!call) return;
    const p = ensurePanel();
    let box = p.querySelector(".call-screen");
    if (!box) {
      box = document.createElement("div"); box.className = "call-screen";
      box.innerHTML = '<div class="call-screen-bar"><span></span><div><button type="button" class="call-screen-btn" data-act="full" title="ملء الشاشة" aria-label="ملء الشاشة">' + FULL + '</button><button type="button" class="call-screen-btn" data-act="fold" title="طيّ/عرض" aria-label="طيّ أو عرض الشاشة">▾</button></div></div><video id="callScreenVideo" autoplay playsinline></video>';
      p.appendChild(box);
      const v = box.querySelector("video");
      v.onclick = () => { v.muted = !!(call && call.deafened); v.play().catch(() => {}); };
      box.querySelector('[data-act="full"]').onclick = () => {
        const f = v.requestFullscreen || v.webkitRequestFullscreen || v.webkitEnterFullscreen;
        if (f) try { f.call(v); } catch (e) {}
      };
      box.querySelector('[data-act="fold"]').onclick = () => box.classList.toggle("folded");
    }
    box.querySelector(".call-screen-bar span").textContent = "🖥️ شاشة " + (call.peer.displayName || call.peer.username);
    const v = box.querySelector("video");
    if (v.srcObject !== stream) v.srcObject = stream;
    v.muted = !!call.deafened;
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    p.classList.add("has-screen");
    if (call.refresh) call.refresh();
  }
  function detachScreen() {
    if (!panel) return;
    const box = panel.querySelector(".call-screen");
    if (box) { const v = box.querySelector("video"); if (v) v.srcObject = null; box.remove(); }
    panel.classList.remove("has-screen");
  }

  async function startCall() {
    if (!sock || !activeFriend) return;
    if (call) { miniToast("أنت في مكالمة بالفعل."); return; }
    const friend = activeFriend;
    const stream = await getMic(); if (!stream) return;
    if (call) { stream.getTracks().forEach(t => t.stop()); return; }
    call = { id: null, peerId: friend.id, peer: friend, role: "caller", stream, muted: true, peerMuted: true };
    render("جارٍ الاتصال…", [btn("hang", PHONE, "إلغاء", () => hangup())], true);
    startRing("out");
    sock.emit("call-invite", { to: friend.id }, res => {
      if (!call || call.role !== "caller" || call.id) return;
      if (res && res.ok) { call.id = res.id; return; }
      const msg = { offline: "لا يمكن الاتصال: الصديق غير متصل الآن.", busy: "الصديق في مكالمة أخرى.", "self-busy": "أنت في مكالمة بالفعل.", "not-allowed": "لا يمكنك الاتصال بهذا الحساب." }[res && res.error] || "تعذّر بدء المكالمة.";
      miniToast(msg, 3200); cleanup();
    });
  }

  function onIncoming({ id, from }) {
    if (call) return; // السيرفر يرفض أصلاً إن كنت في مكالمة
    call = { id, peerId: from.id, peer: from, role: "callee", muted: true, peerMuted: true };
    render("مكالمة صوتية واردة", [
      btn("accept", PHONE, "رد", acceptCall),
      btn("hang", PHONE, "رفض", () => hangup())
    ], true);
    startRing("in");
  }

  async function acceptCall() {
    if (!call || call.role !== "callee" || call.state === "accepting") return;
    call.state = "accepting"; stopRing();
    const id = call.id;
    const stream = await getMic();
    if (!call || call.id !== id) { if (stream) stream.getTracks().forEach(t => t.stop()); return; }
    if (!stream) { hangup(); return; }
    call.stream = stream;
    try { await makePc(); } catch (e) { console.error(e); miniToast("تعذّر بدء المكالمة."); hangup(); return; }
    showActive();
    sock.emit("call-accept", { id });
  }

  async function onAccepted({ id }) {
    if (!call || call.id !== id || call.role !== "caller") return;
    stopRing();
    try {
      await makePc();
      showActive();
      const offer = await call.pc.createOffer(); await call.pc.setLocalDescription(offer);
      sendSignal({ type: "offer", sdp: offer.sdp });
    } catch (e) { console.error(e); miniToast("تعذّر بدء المكالمة."); hangup(); }
  }

  function onEnded({ id, reason, by }) {
    if (!call || (call.id && call.id !== id)) return;
    const mine = by === (typeof me !== "undefined" && me ? me.id : null);
    const name = call.peer.displayName || call.peer.username;
    const wasActive = !!call.startedAt;
    if (!mine) {
      if (reason === "declined") miniToast(name + " رفض المكالمة.");
      else if (reason === "missed") miniToast(call.role === "caller" ? name + " لم يرد." : "مكالمة فائتة من " + name + ".");
      else if (reason === "cancelled") miniToast("مكالمة فائتة من " + name + ".");
      else if (reason === "disconnected" || reason === "hangup") miniToast(wasActive ? "انتهت المكالمة." : name + " أنهى المكالمة.");
    } else if (reason === "missed") miniToast("لم يتم الرد.");
    cleanup();
  }

  function attach(socket) {
    if (call) cleanup();
    sock = socket;
    socket.on("call-incoming", onIncoming);
    socket.on("call-accepted", onAccepted);
    socket.on("call-signal", onSignal);
    socket.on("call-ended", onEnded);
    socket.on("call-taken", ({ id }) => { if (call && call.id === id && call.role === "callee" && call.state !== "accepting") cleanup(); });
    socket.on("disconnect", () => { if (call) { miniToast("انقطع الاتصال بالخادم."); cleanup(); } });
  }

  const callBtn = $("callBtn");
  if (callBtn) callBtn.onclick = startCall;
  window.DismodCalls = { attach };
})();
