// يُحمَّل في <head> بشكل متزامن لتطبيق الثيم المحفوظ قبل أول رسم للصفحة (يمنع وميض الألوان).
(function () {
  var THEMES = {
    discord:  { dark: true,  color: "#1e1f22" },
    light:    { dark: false, color: "#ffffff" },
    midnight: { dark: true,  color: "#0b1329" },
    graphite: { dark: true,  color: "#16181d" },
    amethyst: { dark: true,  color: "#16102b" },
    rose:     { dark: true,  color: "#1f0f19" },
    emerald:  { dark: true,  color: "#08181a" },
    ember:    { dark: true,  color: "#1d130c" },
    amoled:   { dark: true,  color: "#000000" },
    ocean: { dark: true, color: "#06171f" },
    crimson: { dark: true, color: "#1c0a0d" },
    gold: { dark: true, color: "#19150a" },
    lavender: { dark: true, color: "#19162a" },
    mint: { dark: true, color: "#0a1a15" },
    sunset: { dark: true, color: "#1f0e17" },
    sakura: { dark: true, color: "#241318" },
    cyber: { dark: true, color: "#0a0a18" },
    coffee: { dark: true, color: "#17110e" },
    slate: { dark: true, color: "#0f141b" },
    aurora: { dark: true, color: "#0a1220" },
    winter: { dark: true, color: "#0a1626" },
    anime: { dark: true, color: "#140f2e" },
    cyberneon: { dark: true, color: "#120a26" },
    midcrimson: { dark: true, color: "#17070a" },
    deepocean: { dark: true, color: "#04202e" },
    solarflare: { dark: true, color: "#2a1006" },
    amethystvoid: { dark: true, color: "#150a2b" },
    frozenaurora: { dark: true, color: "#0d2b36" },
    steampunk: { dark: true, color: "#241708" },
    arcade: { dark: true, color: "#1b0b3a" },
    sakuradusk: { dark: true, color: "#2b1422" },
    sandstorm: { dark: true, color: "#2e2210" }
  };
  // الثيمات القديمة: dark → midnight، وبقية الثيمات الفاتحة الملونة تصبح light
  var LEGACY = { dark: "midnight", blue: "light", purple: "light", pink: "light", green: "light", orange: "light" };
  function normalize(t) { if (!t) return "discord"; t = LEGACY[t] || t; return THEMES[t] ? t : "discord"; }
  function apply(t) {
    t = normalize(t);
    var r = document.documentElement;
    r.dataset.theme = t;
    r.dataset.mode = THEMES[t].dark ? "dark" : "light";
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", THEMES[t].color);
    return t;
  }
  var saved = null;
  try { saved = localStorage.getItem("dismod_theme"); } catch (e) {}
  apply(saved);
  window.DismodTheme = {
    list: Object.keys(THEMES),
    current: function () { return document.documentElement.dataset.theme; },
    preview: function (t) { return apply(t); }, // معاينة مؤقتة بدون حفظ
    set: function (t) { t = apply(t); try { localStorage.setItem("dismod_theme", t); } catch (e) {} return t; }
  };
})();
