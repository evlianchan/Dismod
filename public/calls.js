/* مكالمات صوتية للمحادثات الخاصة فقط (WebRTC). الإشارات تمر عبر socket.io والصوت مباشرة بين الطرفين. */
(function () {
  const PHONE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z"/></svg>';
  const MIC_OFF = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 11h-2a5 5 0 0 1-.6 2.4l1.5 1.5A7 7 0 0 0 19 11zM15 11V5a3 3 0 0 0-5.9-.8L15 10.1zM4.3 3 3 4.3l6 6V11a3 3 0 0 0 4.4 2.6l1.5 1.5a5 5 0 0 1-7.9-4.1H5a7 7 0 0 0 6 6.92V21h2v-3.08a7 7 0 0 0 2.6-.9l4.1 4.1 1.3-1.3z"/></svg>';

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
    const mute = btn(call.muted ? "muted" : "", call.muted ? MIC_OFF : MIC, "كتم الميكروفون", toggleMute);
    mute.id = "callMuteBtn";
    render("", [mute, btn("hang", PHONE, "إنهاء المكالمة", () => hangup())]);
    clearInterval(tick);
    const upd = () => {
      if (!call) return;
      const sec = Math.floor((Date.now() - call.startedAt) / 1000);
      panel.querySelector("span").textContent = (call.peerMuted ? "🔇 " : "🎙️ ") + fmt(sec);
    };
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
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
    catch (e) { miniToast("تعذّر الوصول للميكروفون. اسمح للموقع باستخدامه من إعدادات المتصفح.", 3600); return null; }
  }
  async function makePc() {
    const pc = new RTCPeerConnection({ iceServers: await getIce() });
    call.pc = pc; call.pendingIce = []; call.remoteSet = false;
    call.stream.getTracks().forEach(t => pc.addTrack(t, call.stream));
    pc.onicecandidate = e => { if (e.candidate) sendSignal({ type: "ice", candidate: e.candidate }); };
    pc.ontrack = e => {
      let a = $("callRemoteAudio");
      if (!a) { a = document.createElement("audio"); a.id = "callRemoteAudio"; a.autoplay = true; a.playsInline = true; document.body.appendChild(a); }
      a.srcObject = e.streams[0]; a.play().catch(() => {});
    };
    let dropTimer = null;
    pc.onconnectionstatechange = () => {
      if (!call || call.pc !== pc) return;
      clearTimeout(dropTimer);
      if (pc.connectionState === "connected" && !call.startedAt) { call.startedAt = Date.now(); stopRing(); showActive(); }
      else if (pc.connectionState === "failed") { miniToast("تعذّر الاتصال بالصوت. قد تحتاج الشبكة إلى خادم TURN.", 4200); hangup(); }
      else if (pc.connectionState === "disconnected") dropTimer = setTimeout(() => { if (call && call.pc === pc && pc.connectionState !== "connected") { miniToast("انقطع الاتصال."); hangup(); } }, 8000);
    };
    return pc;
  }
  function sendSignal(data) { if (sock && call) sock.emit("call-signal", { id: call.id, data }); }

  async function onSignal({ id, data }) {
    if (!call || call.id !== id || !call.pc) return;
    const pc = call.pc;
    try {
      if (data.type === "offer") {
        await pc.setRemoteDescription({ type: "offer", sdp: data.sdp }); call.remoteSet = true;
        const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
        sendSignal({ type: "answer", sdp: ans.sdp }); flushIce();
      } else if (data.type === "answer") {
        await pc.setRemoteDescription({ type: "answer", sdp: data.sdp }); call.remoteSet = true; flushIce();
      } else if (data.type === "ice") {
        if (call.remoteSet) await pc.addIceCandidate(data.candidate).catch(() => {}); else call.pendingIce.push(data.candidate);
      } else if (data.type === "mute") {
        call.peerMuted = !!data.muted;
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
    }
    const a = $("callRemoteAudio"); if (a) { a.srcObject = null; a.remove(); }
    call = null;
  }
  function hangup() { if (call && sock) sock.emit("call-end", { id: call.id }); cleanup(); }

  function toggleMute() {
    if (!call || !call.stream) return;
    call.muted = !call.muted;
    call.stream.getAudioTracks().forEach(t => { t.enabled = !call.muted; });
    sendSignal({ type: "mute", muted: call.muted });
    const b = $("callMuteBtn"); if (b) { b.classList.toggle("muted", call.muted); b.innerHTML = call.muted ? MIC_OFF : MIC; }
  }

  async function startCall() {
    if (!sock || !activeFriend) return;
    if (call) { miniToast("أنت في مكالمة بالفعل."); return; }
    const friend = activeFriend;
    const stream = await getMic(); if (!stream) return;
    if (call) { stream.getTracks().forEach(t => t.stop()); return; }
    call = { id: null, peerId: friend.id, peer: friend, role: "caller", stream, muted: false };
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
    call = { id, peerId: from.id, peer: from, role: "callee", muted: false };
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
    render("جارٍ الاتصال بالصوت…", [btn("hang", PHONE, "إنهاء", () => hangup())]);
    sock.emit("call-accept", { id });
  }

  async function onAccepted({ id }) {
    if (!call || call.id !== id || call.role !== "caller") return;
    stopRing();
    try {
      await makePc();
      render("جارٍ الاتصال بالصوت…", [btn("hang", PHONE, "إنهاء", () => hangup())]);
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
