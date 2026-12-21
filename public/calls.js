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
  const MINI = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
  let sock = null, call = null, iceServers = null, panel = null, stage = null, tick = null, meterTimer = null, ringTimer = null, audioCtx = null;
  const $ = id => document.getElementById(id);
  const PROTO = 3; // نسخة بروتوكول المكالمة (تدعم الشاشة)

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

  // ---------- مقياس الصوت (حلقة المتحدث الخضراء مثل ديسكورد) ----------
  function mkMeter(stream) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const src = audioCtx.createMediaStreamSource(stream), an = audioCtx.createAnalyser();
      an.fftSize = 512; src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      return {
        read() { an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const d = (buf[i] - 128) / 128; s += d * d; } return Math.sqrt(s / buf.length); },
        close() { try { src.disconnect(); } catch (e) {} }
      };
    } catch (e) { return null; }
  }
  function startMeters() {
    clearInterval(meterTimer);
    meterTimer = setInterval(() => {
      if (!call || !stage) return;
      if (call.stream && !call.meMeter) call.meMeter = mkMeter(call.stream);
      if (call.remoteMic && !call.peerMeter) call.peerMeter = mkMeter(call.remoteMic);
      const set = (who, m, off) => {
        const el = stage.querySelector('[data-who="' + who + '"]'); if (!el) return;
        const lv = m && !off ? m.read() : 0;
        const was = el.classList.contains("speaking");
        el.classList.toggle("speaking", lv > (was ? 0.012 : 0.03));
      };
      set("me", call.meMeter, call.muted); set("peer", call.peerMeter, false);
    }, 140);
  }

  // ---------- الواجهة: البطاقة المصغّرة (الرنين + وضع التصغير) ----------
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
  const fmt = s => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

  // أزرار التحكم (نفس الأزرار في البطاقة المصغّرة وفي منصة المكالمة)
  const HANDLERS = { mute: () => toggleMute(), deaf: () => toggleDeafen(), screen: () => toggleScreen(), hang: () => hangup() };
  function ctl(k) { const b = document.createElement("button"); b.type = "button"; b.dataset.ck = k; b.onclick = HANDLERS[k]; return b; }
  function ctlList() { const l = [ctl("mute"), ctl("deaf")]; if (canShare) l.push(ctl("screen")); l.push(ctl("hang")); return l; }
  function syncButtons() {
    if (!call) return;
    document.querySelectorAll("[data-ck]").forEach(b => {
      const k = b.dataset.ck; let cls = "", ico = "", t = "";
      if (k === "mute") { cls = call.muted ? "muted" : ""; ico = call.muted ? MIC_OFF : MIC; t = call.muted ? "Unmute microphone" : "Mute microphone"; }
      else if (k === "deaf") { cls = call.deafened ? "muted" : ""; ico = call.deafened ? SPK_OFF : SPK; t = call.deafened ? "Unmute the other person" : "Mute the other person"; }
      else if (k === "screen") { cls = call.screen ? "sharing" : ""; ico = call.screen ? SCREEN_STOP : SCREEN; t = call.screen ? "Stop screen sharing" : "Share screen and audio"; }
      else { cls = "hang"; ico = PHONE; t = "End call"; }
      b.className = "call-btn " + cls; if (b.innerHTML !== ico) b.innerHTML = ico; b.title = t; b.setAttribute("aria-label", t);
    });
  }

  // ---------- منصة المكالمة (داخل المحادثة، مثل ديسكورد) ----------
  function ensureStage() {
    if (stage) return stage;
    stage = document.createElement("section");
    stage.className = "call-stage cs-off";
    stage.innerHTML =
      '<div class="cs-top"><span class="cs-title"></span><span class="cs-time"></span><button type="button" class="cs-icon cs-chat-toggle" data-act="chatToggle" title="Show/hide chat" aria-label="Show/hide chat">💬</button><button type="button" class="cs-icon" data-act="min" title="Minimize call" aria-label="Minimize call">' + MINI + '</button></div>' +
      '<div class="cs-body">' +
        '<div class="cs-stream hidden"><video id="callScreenVideo" autoplay playsinline></video>' +
          '<div class="cs-badge"><i></i>Live</div>' +
          '<div class="cs-sbar"><span></span><div><button type="button" class="cs-icon" data-act="full" title="Full screen" aria-label="Full screen">' + FULL + '</button><button type="button" class="cs-icon" data-act="unwatch" title="Stop watching" aria-label="Stop watching">✕</button></div></div></div>' +
        '<div class="cs-selfshare hidden"><span class="cs-ss-ico">' + SCREEN + '</span><b>You are sharing your screen <em class="cs-qlabel"></em></b><button type="button" class="cs-q" data-act="quality">Quality</button><button type="button" data-act="stopshare">Stop stream</button></div>' +
        '<div class="cs-tiles">' +
          '<div class="cs-tile" data-who="me"><div class="cs-ava"><div class="avatar avatar-xl"></div></div><div class="cs-name"><span class="cs-mic"></span><b></b></div></div>' +
          '<div class="cs-tile" data-who="peer"><div class="cs-ava"><div class="avatar avatar-xl"></div></div><div class="cs-live hidden">Live</div><button type="button" class="cs-watch hidden" data-act="watch">Watch stream</button><div class="cs-name"><span class="cs-mic"></span><b></b></div></div>' +
        '</div>' +
      '</div>' +
      '<div class="cs-bar"></div>';
    const bar = stage.querySelector(".cs-bar"); ctlList().forEach(b => bar.appendChild(b));
    const v = stage.querySelector("video");
    v.onclick = () => { v.muted = !!(call && call.deafened); v.play().catch(() => {}); };
    stage.addEventListener("click", e => {
      const a = e.target.closest("[data-act]"); if (!a || !call) return;
      const act = a.dataset.act;
      if (act === "full") { const f = v.requestFullscreen || v.webkitRequestFullscreen || v.webkitEnterFullscreen; if (f) try { f.call(v); } catch (er) {} }
      else if (act === "unwatch") { call.watching = false; updateStage(); }
      else if (act === "watch") { call.watching = true; updateStage(); v.play().catch(() => {}); }
      else if (act === "stopshare") stopScreen();
      else if (act === "quality") openQuality("apply");
      else if (act === "min") { call.minimized = true; place(); }
      else if (act === "chatToggle") { call.wide = !call.wide; syncSplit(); }
    });
    document.body.appendChild(stage);
    renderAvatar(stage.querySelector('[data-who="me"] .avatar'), me);
    renderAvatar(stage.querySelector('[data-who="peer"] .avatar'), call.peer);
    stage.querySelector('[data-who="me"] .cs-name b').textContent = (me && (me.displayName || me.username)) || "Me";
    stage.querySelector('[data-who="peer"] .cs-name b').textContent = call.peer.displayName || call.peer.username;
    return stage;
  }
  function updateStage() {
    if (!call || !stage) return;
    const name = call.peer.displayName || call.peer.username;
    stage.querySelector(".cs-title").textContent = "🔊 " + name;
    stage.querySelector(".cs-time").textContent = call.startedAt ? fmt(Math.floor((Date.now() - call.startedAt) / 1000)) : "Connecting voice…";
    const mic = (who, off) => { const e = stage.querySelector('[data-who="' + who + '"] .cs-mic'); e.innerHTML = off ? MIC_OFF : ""; e.classList.toggle("on", !!off); };
    mic("me", call.muted); mic("peer", call.peerMuted);
    const rs = !!call.remoteScreenStream, watching = rs && call.watching !== false, ls = !!call.screen;
    stage.classList.toggle("streaming", watching);
    stage.querySelector(".cs-stream").classList.toggle("hidden", !watching);
    stage.querySelector(".cs-sbar span").textContent = "🖥️ Screen " + name;
    stage.querySelector(".cs-selfshare").classList.toggle("hidden", !ls);
    if (ls && call.screen.q) stage.querySelector(".cs-qlabel").textContent = "(" + qText(call.screen.q) + ")";
    stage.querySelector('[data-who="peer"] .cs-live').classList.toggle("hidden", !rs);
    stage.querySelector('[data-who="peer"] .cs-watch').classList.toggle("hidden", !(rs && !watching));
    syncSplit();
  }
  // وضع البث + الدردشة جنباً إلى جنب (على الشاشات العريضة)
  function syncSplit() {
    const chat = $("activeChat"); if (!chat) return;
    const on = !!(stage && stage.parentNode === chat && stage.classList.contains("streaming") && !stage.classList.contains("cs-off"));
    chat.classList.toggle("cs-split", on);
    chat.classList.toggle("cs-wide", on && !!(call && call.wide));
  }
  // أين تُعرض المكالمة: داخل محادثة الطرف الآخر (منصة) أو بطاقة مصغّرة فوق الصفحة
  function place() {
    if (!call || !call.active) return;
    const st = ensureStage(), p = ensurePanel();
    const chat = $("activeChat"), head = chat && chat.querySelector(".chat-head");
    const docked = !call.minimized && head && !chat.classList.contains("hidden") && typeof activeFriend !== "undefined" && activeFriend && activeFriend.id === call.peerId;
    if (docked) {
      if (st.parentNode !== chat || st.previousElementSibling !== head) {
        chat.insertBefore(st, head.nextSibling);
        const v = st.querySelector("video"); if (v && v.srcObject) v.play().catch(() => {});
      }
      st.classList.remove("cs-off"); p.classList.add("hidden");
    } else {
      if (st.parentNode !== document.body) document.body.appendChild(st); // يبقى في الصفحة (مخفياً) ليستمر صوت البث
      st.classList.add("cs-off"); p.classList.remove("hidden");
    }
    syncSplit();
  }
  function openCallChat() {
    if (!call) return;
    call.minimized = false;
    const f = (typeof friends !== "undefined" && friends.find(x => x.id === call.peerId)) || call.peer;
    if (typeof activeFriend !== "undefined" && activeFriend && activeFriend.id === call.peerId) place();
    else if (typeof selectFriend === "function") Promise.resolve(selectFriend(f)).then(place, place);
  }

  function showActive() {
    call.active = true; if (call.watching === undefined) call.watching = true;
    const p = ensurePanel();
    p.classList.toggle("ringing", false);
    renderAvatar(p.querySelector(".call-avatar"), call.peer);
    p.querySelector("b").textContent = call.peer.displayName || call.peer.username;
    const box = p.querySelector(".call-actions"); box.textContent = ""; ctlList().forEach(b => box.appendChild(b));
    const info = p.querySelector(".call-info"); info.style.cursor = "pointer"; info.title = "Open call"; info.onclick = openCallChat;
    ensureStage();
    clearInterval(tick);
    call.refresh = () => {
      if (!call || !panel) return;
      let t = call.startedAt ? "🎙️ " + fmt(Math.floor((Date.now() - call.startedAt) / 1000)) : "⏳ Connecting voice…";
      if (call.muted) t += " · Your mic is muted";
      if (call.deafened) t += " · Muted on your side";
      if (call.peerMuted) t += " · Their mic is muted";
      if (call.screen) t += " · 🖥️ You are sharing your screen";
      if (call.remoteScreenStream) t += " · 🔴 Sharing their screen";
      panel.querySelector(".call-info span").textContent = t;
      place(); updateStage(); syncButtons();
    };
    call.refresh(); tick = setInterval(() => call && call.refresh && call.refresh(), 1000);
    startMeters();
  }

  // ---------- WebRTC ----------
  async function getIce() {
    if (iceServers) return iceServers;
    try { const d = await api("/api/call-config"); iceServers = d.iceServers; } catch (e) { iceServers = [{ urls: "stun:stun.l.google.com:19302" }]; }
    return iceServers;
  }
  async function getMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      miniToast("Calls require a secure connection (HTTPS) and a browser with microphone support.", 3600); return null;
    }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      st.getAudioTracks().forEach(t => { t.enabled = false; }); // يبدأ مكتوماً حتى يفعّله المستخدم
      return st;
    }
    catch (e) { miniToast("Couldn’t access the microphone. Allow it in your browser settings.", 3600); return null; }
  }
  async function makePc() {
    const pc = new RTCPeerConnection({ iceServers: await getIce(), iceCandidatePoolSize: 4 });
    call.pc = pc; call.pendingIce = []; call.remoteSet = false;
    call.stream.getTracks().forEach(t => pc.addTrack(t, call.stream));
    pc.onicecandidate = e => { if (e.candidate) sendSignal({ type: "ice", candidate: e.candidate }); };
    pc.ontrack = e => {
      const rs = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === "video" || (call.remoteScreenId && rs.id === call.remoteScreenId)) {
        attachScreen(rs);
        e.track.onunmute = () => { if (call && call.pc === pc) attachScreen(rs); };
        return;
      }
      call.remoteMic = rs; call.peerMeter && call.peerMeter.close(); call.peerMeter = null;
      let a = $("callRemoteAudio");
      if (!a) { a = document.createElement("audio"); a.id = "callRemoteAudio"; a.autoplay = true; a.playsInline = true; document.body.appendChild(a); }
      a.srcObject = rs; a.muted = !!call.deafened; a.play().catch(() => {});
    };
    let dropTimer = null, restarts = 0, failTimer = null;
    const markConnected = () => {
      if (!call || call.pc !== pc || call.startedAt) return;
      call.startedAt = Date.now(); stopRing();
      sendState();
      if (call.refresh) call.refresh(); else showActive();
    };
    // إعادة محاولة الاتصال (ICE restart) بدل إغلاق المكالمة فوراً
    const tryRestart = (why, force, quiet) => {
      if (!call || call.pc !== pc || pc.signalingState === "closed") return false;
      if (restarts >= 3 && !force) return false;
      restarts++;
      if (call.startedAt && !quiet) miniToast("Weak connection, retrying…", 2500);
      try {
        if (pc.restartIce) pc.restartIce();
        else if (pc.signalingState === "stable") { call.makingOffer = true; pc.createOffer({ iceRestart: true }).then(o => pc.setLocalDescription(o)).then(() => sendSignal({ type: "offer", sdp: pc.localDescription.sdp })).catch(() => {}).finally(() => { if (call) call.makingOffer = false; }); }
      } catch (e) { console.warn("restartIce:", e); return false; }
      return true;
    };
    const giveUp = () => { miniToast("Couldn’t connect the audio. Your network may need a TURN server.", 4200); hangup(); };
    // ---- مكالمة جارية: لا نغلقها عند ضعف الإنترنت، بل نعيد المحاولة حتى تعود الشبكة ----
    const OUTAGE_MS = 5 * 60 * 1000; // أقصى مدة انتظار لعودة الشبكة قبل الإغلاق
    let outageSince = 0, retryTimer = null;
    const connectedNow = () => ["connected", "completed"].includes(pc.iceConnectionState) || pc.connectionState === "connected";
    const scheduleRetry = () => {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        if (!call || call.pc !== pc || pc.signalingState === "closed" || connectedNow()) return;
        if (Date.now() - outageSince > OUTAGE_MS) { miniToast("Disconnected for too long."); hangup(); return; }
        tryRestart("outage", true, true);
        scheduleRetry();
      }, 8000);
    };
    const beginOutage = delay => {
      if (!outageSince) { outageSince = Date.now(); miniToast("Weak connection, reconnecting…", 3000); }
      clearTimeout(dropTimer);
      dropTimer = setTimeout(() => { if (call && call.pc === pc && !connectedNow()) { tryRestart("outage", true, true); scheduleRetry(); } }, delay);
    };
    call.resumeIce = () => { // يُستدعى بعد عودة الاتصال بالخادم
      if (!call || call.pc !== pc || !call.startedAt || connectedNow()) return;
      outageSince = outageSince || Date.now();
      tryRestart("resume", true, true); scheduleRetry();
    };
    const onState = state => {
      if (!call || call.pc !== pc) return;
      clearTimeout(dropTimer);
      if (state === "connected" || state === "completed") {
        clearTimeout(failTimer); clearTimeout(retryTimer);
        if (outageSince) { outageSince = 0; restarts = 0; if (call.startedAt) miniToast("Connection restored.", 1800); }
        markConnected();
      }
      else if (call.startedAt && (state === "failed" || state === "disconnected")) beginOutage(state === "failed" ? 0 : 3000);
      else if (state === "failed") { if (!tryRestart("failed")) giveUp(); else { clearTimeout(failTimer); failTimer = setTimeout(() => { if (call && call.pc === pc && ![ "connected", "completed" ].includes(pc.iceConnectionState)) { if (!tryRestart("timeout")) giveUp(); } }, 12000); } }
      else if (state === "disconnected") dropTimer = setTimeout(() => { if (call && call.pc === pc && ![ "connected", "completed" ].includes(pc.iceConnectionState)) { if (!tryRestart("disconnected")) { miniToast("Connection lost."); hangup(); } } }, 4000);
    };
    pc.onconnectionstatechange = () => onState(pc.connectionState);
    pc.oniceconnectionstatechange = () => onState(pc.iceConnectionState); // احتياط للمتصفحات التي لا تُبلّغ بـ connectionState (بعض إصدارات iOS)
    return pc;
  }
  function sendSignal(data) { if (sock && call) sock.emit("call-signal", { id: call.id, data }); }
  // حالة المايك + نسخة البروتوكول + حالة بث الشاشة، كلها داخل رسالة "mute" ليعمل ذلك حتى مع سيرفر قديم
  function sendState(screen) {
    const d = { type: "mute", muted: !!(call && call.muted), v: PROTO };
    if (screen) d.screen = screen;
    sendSignal(d);
  }
  function handleScreenSignal(sc) {
    if (!call) return;
    if (sc.on) { call.remoteScreenId = sc.streamId || null; call.watching = true; }
    else { call.remoteScreenId = null; call.remoteScreenStream = null; detachScreen(); }
    if (call.refresh) call.refresh();
  }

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
    if (data.type === "mute") {
      if (data.v) call.peerV = data.v;
      call.peerMuted = !!data.muted;
      if (data.screen) handleScreenSignal(data.screen);
      else if (call.refresh) call.refresh();
      return;
    }
    if (data.type === "screen") { handleScreenSignal(data); return; } // توافق مع نسخة سابقة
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
    closeQuality(); stopRing(); clearInterval(tick); tick = null; clearInterval(meterTimer); meterTimer = null;
    if (panel) panel.classList.add("hidden");
    if (call) {
      try { call.pc && call.pc.close(); } catch (e) {}
      try { call.stream && call.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { call.screen && call.screen.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); } catch (e) {}
      try { call.meMeter && call.meMeter.close(); call.peerMeter && call.peerMeter.close(); } catch (e) {}
    }
    if (stage) { const v = stage.querySelector("video"); if (v) v.srcObject = null; stage.remove(); stage = null; }
    { const ch = $("activeChat"); if (ch) ch.classList.remove("cs-split", "cs-wide"); }
    const a = $("callRemoteAudio"); if (a) { a.srcObject = null; a.remove(); }
    call = null;
  }
  function hangup() { if (call && sock) sock.emit("call-end", { id: call.id }); cleanup(); }

  function toggleMute() {
    if (!call || !call.stream) return;
    call.muted = !call.muted;
    call.stream.getAudioTracks().forEach(t => { t.enabled = !call.muted; });
    sendState();
    if (call.refresh) call.refresh(); else syncButtons();
  }

  // كتم صوت الطرف الآخر عندي فقط (هو لا يعرف ولا يتأثر)؛ يشمل صوت بثّه أيضاً
  function toggleDeafen() {
    if (!call) return;
    call.deafened = !call.deafened;
    const a = $("callRemoteAudio"); if (a) a.muted = call.deafened;
    const sv = $("callScreenVideo"); if (sv) sv.muted = !!call.deafened;
    if (call.refresh) call.refresh(); else syncButtons();
  }

  // ---------- مشاركة الشاشة (+ صوت الجهاز) ----------
  // ---------- جودة البث (مثل ديسكورد): الدقة + معدل الإطارات ----------
  const Q_KEY = "dismod_stream_q";
  function loadQ() {
    try { const q = JSON.parse(localStorage.getItem(Q_KEY) || "null"); if (q && [0, 480, 720, 1080].includes(q.h) && [15, 30, 60].includes(q.fps)) return q; } catch (e) {}
    return { h: 720, fps: 30 };
  }
  function saveQ(q) { try { localStorage.setItem(Q_KEY, JSON.stringify(q)); } catch (e) {} }
  const qText = q => (q.h ? q.h + "p" : "Source resolution") + " · " + q.fps + "fps";
  function qBitrate(q, w, h) { return Math.round(Math.min(8e6, Math.max(4e5, w * h * q.fps * 0.07))); }
  function qEstimate(q) { const h = q.h || 1080; return (qBitrate(q, Math.round(h * 16 / 9), h) / 1e6).toFixed(1); }

  function openQuality(mode) {
    closeQuality();
    let q = (call && call.screen && call.screen.q) || loadQ();
    const back = document.createElement("div"); back.className = "cq-back"; back.id = "callQuality";
    back.innerHTML =
      '<div class="cq" role="dialog" aria-label="Stream quality">' +
        '<h3>Stream quality</h3>' +
        '<div class="cq-presets"><button type="button" data-p="480,15">Data saver</button><button type="button" data-p="720,30">Balanced</button><button type="button" data-p="1080,60">Very high</button></div>' +
        '<label>Resolution</label><div class="cq-seg" data-k="h"><button type="button" data-v="480">480p</button><button type="button" data-v="720">720p</button><button type="button" data-v="1080">1080p</button><button type="button" data-v="0">Source</button></div>' +
        '<label>Frame rate</label><div class="cq-seg" data-k="fps"><button type="button" data-v="15">15</button><button type="button" data-v="30">30</button><button type="button" data-v="60">60</button></div>' +
        '<p class="cq-hint"></p>' +
        '<div class="cq-actions"><button type="button" class="cq-cancel">Cancel</button><button type="button" class="cq-ok"></button></div>' +
      '</div>';
    document.body.appendChild(back);
    const paint = () => {
      back.querySelectorAll(".cq-seg").forEach(g => g.querySelectorAll("button").forEach(b => b.classList.toggle("on", Number(b.dataset.v) === q[g.dataset.k])));
      back.querySelectorAll(".cq-presets button").forEach(b => { const [h, f] = b.dataset.p.split(",").map(Number); b.classList.toggle("on", q.h === h && q.fps === f); });
      back.querySelector(".cq-hint").textContent = "Approximate data usage: " + qEstimate(q) + " Mbps. Lower quality means less load on your device and internet.";
    };
    back.querySelector(".cq-ok").textContent = mode === "start" ? "Start stream" : "Apply";
    back.addEventListener("click", e => {
      if (e.target === back || e.target.closest(".cq-cancel")) { closeQuality(); return; }
      const seg = e.target.closest(".cq-seg button");
      if (seg) { q = { ...q, [seg.parentNode.dataset.k]: Number(seg.dataset.v) }; paint(); return; }
      const pr = e.target.closest(".cq-presets button");
      if (pr) { const [h, f] = pr.dataset.p.split(",").map(Number); q = { h, fps: f }; paint(); return; }
      if (e.target.closest(".cq-ok")) {
        closeQuality(); saveQ(q);
        if (mode === "start") startScreen(q); else applyQuality(q);
      }
    });
    paint();
  }
  function closeQuality() { const e = $("callQuality"); if (e) e.remove(); }

  async function applyQuality(q) {
    if (!call || !call.screen) return;
    const sc = call.screen; sc.q = q;
    const vt = sc.stream.getVideoTracks()[0], sd = sc.senders.find(x => x.track && x.track.kind === "video");
    if (!vt || !sd) return;
    try { vt.contentHint = q.fps >= 60 ? "motion" : "detail"; } catch (e) {}
    try { await vt.applyConstraints({ frameRate: { ideal: q.fps, max: q.fps }, ...(q.h ? { height: { max: q.h } } : {}) }); } catch (e) {}
    const st = vt.getSettings ? vt.getSettings() : {}, sw = st.width || 1280, sh = st.height || 720;
    const scale = q.h && sh > q.h ? sh / q.h : 1;
    try {
      const pr = sd.getParameters();
      if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}];
      const en = pr.encodings[0];
      en.maxBitrate = qBitrate(q, Math.round(sw / scale), Math.round(sh / scale)); en.maxFramerate = q.fps; en.scaleResolutionDownBy = scale;
      await sd.setParameters(pr);
    } catch (e) { console.warn("quality:", e); }
    if (call && call.refresh) call.refresh();
  }

  // ---------- مشاركة الشاشة (+ صوت الجهاز) ----------
  function toggleScreen() {
    if (!call || !call.pc) return;
    if (call.screen) { stopScreen(); return; }
    if (call.sharingBusy) return;
    openQuality("start");
  }
  async function startScreen(q) {
    if (!call || !call.pc || call.screen || call.sharingBusy) return;
    call.sharingBusy = true;
    const cid = call.id;
    const vc = { frameRate: { ideal: q.fps, max: q.fps } };
    if (q.h) vc.height = { ideal: q.h, max: q.h };
    let st = null;
    try {
      try {
        st = await navigator.mediaDevices.getDisplayMedia({
          video: vc,
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true },
          systemAudio: "include", selfBrowserSurface: "exclude"
        });
      } catch (e) {
        if (e && (e.name === "NotAllowedError" || e.name === "AbortError")) throw e;
        st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      }
    } catch (e) {
      if (call) call.sharingBusy = false;
      if (e && e.name !== "NotAllowedError" && e.name !== "AbortError") miniToast("Screen sharing failed on this browser.", 3200);
      return;
    }
    if (call) call.sharingBusy = false;
    if (!call || call.id !== cid || !call.pc) { st.getTracks().forEach(t => t.stop()); return; }
    const vt = st.getVideoTracks()[0];
    if (!vt) { st.getTracks().forEach(t => t.stop()); return; }
    const senders = [];
    sendState({ on: true, streamId: st.id }); // قبل العرض ليفرّق الطرف الآخر بين المايك والبث
    st.getTracks().forEach(t => { senders.push(call.pc.addTrack(t, st)); });
    call.screen = { stream: st, senders, q };
    applyQuality(q);
    setTimeout(() => call && call.screen && call.screen.stream === st && applyQuality(call.screen.q), 1500); // بعد اكتمال التفاوض
    setTimeout(() => call && call.screen && call.screen.stream === st && applyQuality(call.screen.q), 4500);
    vt.onended = () => { if (call && call.screen && call.screen.stream === st) stopScreen(); };
    if (!call.peerV) miniToast("If your screen doesn’t appear for the other person, ask them to refresh (Ctrl+F5).", 5200);
    if (!st.getAudioTracks().length) miniToast("Screen shared without device audio. To share audio, choose “Share system/tab audio” (Chrome/Edge).", 5200);
    if (call.refresh) call.refresh();
  }
  function stopScreen() {
    if (!call || !call.screen) return;
    const sc = call.screen; call.screen = null;
    sc.stream.getTracks().forEach(t => { t.onended = null; try { t.stop(); } catch (e) {} });
    if (call.pc && call.pc.signalingState !== "closed") sc.senders.forEach(sd => { try { call.pc.removeTrack(sd); } catch (e) {} });
    sendState({ on: false });
    if (call.refresh) call.refresh();
  }

  // عرض بث الطرف الآخر
  function attachScreen(stream) {
    if (!call) return;
    call.remoteScreenStream = stream;
    const st = ensureStage(), v = st.querySelector("video");
    if (v.srcObject !== stream) v.srcObject = stream;
    v.muted = !!call.deafened;
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    if (call.watching === undefined) call.watching = true;
    if (call.refresh) call.refresh();
  }
  function detachScreen() {
    if (!stage) return;
    const v = stage.querySelector("video"); if (v) v.srcObject = null;
  }

  async function startCall() {
    if (!sock || !activeFriend) return;
    if (call) { miniToast("You are already in a call."); return; }
    const friend = activeFriend;
    const stream = await getMic(); if (!stream) return;
    if (call) { stream.getTracks().forEach(t => t.stop()); return; }
    call = { id: null, peerId: friend.id, peer: friend, role: "caller", stream, muted: true, peerMuted: true };
    render("Calling…", [btn("hang", PHONE, "Cancel", () => hangup())], true);
    startRing("out");
    sock.emit("call-invite", { to: friend.id }, res => {
      if (!call || call.role !== "caller" || call.id) return;
      if (res && res.ok) { call.id = res.id; return; }
      const msg = { offline: "Can’t call: your friend is offline.", busy: "Your friend is in another call.", "self-busy": "You are already in a call.", "not-allowed": "You can’t call this account." }[res && res.error] || "Couldn’t start the call.";
      miniToast(msg, 3200); cleanup();
    });
  }

  function onIncoming({ id, from }) {
    if (call) return; // السيرفر يرفض أصلاً إن كنت في مكالمة
    call = { id, peerId: from.id, peer: from, role: "callee", muted: true, peerMuted: true };
    render("Incoming voice call", [
      btn("accept", PHONE, "Answer", acceptCall),
      btn("hang", PHONE, "Decline", () => hangup())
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
    try { await makePc(); } catch (e) { console.error(e); miniToast("Couldn’t start the call."); hangup(); return; }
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
    } catch (e) { console.error(e); miniToast("Couldn’t start the call."); hangup(); }
  }

  function onEnded({ id, reason, by }) {
    if (!call || (call.id && call.id !== id)) return;
    const mine = by === (typeof me !== "undefined" && me ? me.id : null);
    const name = call.peer.displayName || call.peer.username;
    const wasActive = !!call.startedAt;
    if (!mine) {
      if (reason === "declined") miniToast(name + " declined the call.");
      else if (reason === "missed") miniToast(call.role === "caller" ? name + " didn’t answer." : "Missed call from " + name + ".");
      else if (reason === "cancelled") miniToast("Missed call from " + name + ".");
      else if (reason === "disconnected" || reason === "hangup") miniToast(wasActive ? "The call ended." : name + " ended the call.");
    } else if (reason === "missed") miniToast("No answer.");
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
    socket.on("disconnect", () => {
      if (!call) return;
      if (call.startedAt) { call.serverLost = true; miniToast("Internet lost, reconnecting…", 3000); return; } // نبقي المكالمة حيّة أثناء إعادة الاتصال
      miniToast("Lost connection to the server."); cleanup();
    });
    socket.on("call-resume", ({ id }) => { if (call && call.id === id) { call.serverLost = false; if (call.resumeIce) call.resumeIce(); } });
    socket.on("call-peer-status", ({ id, status }) => {
      if (!call || call.id !== id) return;
      const n = call.peer.displayName || call.peer.username;
      if (status === "reconnecting") miniToast("Connection of " + n + " is weak, waiting for them…", 3000);
      else if (status === "reconnected") miniToast(" " + n + " is back in the call.", 2000);
    });
  }

  const callBtn = $("callBtn");
  if (callBtn) callBtn.onclick = startCall;
  window.DismodCalls = { attach };
})();
