(function () {
  "use strict";

  var DATA = window.OMIKUJI || [];
  var KEY = "kaiun-ouchi-2027-v5";
  // data.js の ID → 花札の月（cards/mapping.md）
  var months = { 1:"01", 2:"02", 3:"11", 4:"04", 5:"09", 6:"10",
                 7:"05", 8:"07", 9:"12", 10:"06", 11:"08", 12:"03" };

  var $ = function (id) { return document.getElementById(id); };
  var screens = { top: $("top"), result: $("result") };
  var current = null;
  var busy = false;

  var tokyo = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" });
  var memory = { seen: [] };
  var memoryOnly = false;
  var midnightTimer;

  function loadHistory() {
    if (memoryOnly) return memory;
    try {
      var h = JSON.parse(localStorage.getItem(KEY));
      if (h && Array.isArray(h.seen) && DATA.some(function (d) { return d.id === h.last; })) {
        return h;
      }
    } catch (e) {}
    return memory;
  }

  function pick(h, date) {
    var pool = DATA.filter(function (d) { return !h.seen.includes(d.id); });
    if (!pool.length) {
      h.seen = [];
      pool = DATA.filter(function (d) { return d.id !== h.last; });
    }
    var d = pool[Math.floor(Math.random() * pool.length)];
    memory = { date: date, last: d.id, seen: h.seen.concat(d.id) };
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
    } catch (e) {
      memoryOnly = true;
    }
    return d;
  }

  // 日付変更・タブ復帰・別タブでの抽選時にも、保存済みの札を優先する。
  function syncDay() {
    if (busy) return;
    var now = Date.now();
    var date = tokyo.format(now);
    clearTimeout(midnightTimer);
    midnightTimer = setTimeout(syncDay, Date.parse(date + "T00:00:00+09:00") + 86400000 - now);
    var h = loadHistory();
    var saved = h.date === date && DATA.find(function (d) { return d.id === h.last; });
    if (saved && saved !== current) {
      current = saved;
      screens.result.classList.remove("revealed");
      $("daily").hidden = false;
      render(saved);
      show("result");
    } else if (!saved && current) {
      current = null;
      show("top");
    }
    return { history: h, date: date };
  }

  function show(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle("is-active", k === name);
    });
    window.scrollTo(0, 0);
  }

  function list(ul, items) {
    ul.textContent = "";
    items.forEach(function (t) {
      var li = document.createElement("li");
      li.textContent = t;
      ul.appendChild(li);
    });
  }

  function render(d) {
    $("resultCard").src = "images/cards/" + months[d.id] + ".webp?v=8";
    $("resultCard").alt = d.title + "の花札";
    $("resultTitle").textContent = "✨ " + d.title;
    $("resultMessage").textContent = d.message;
    var ul = $("resultFortune");
    ul.textContent = "";
    d.fortune.forEach(function (f) {
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.className = "f-label";
      label.textContent = f.label;
      var text = document.createElement("span");
      text.textContent = f.text;
      li.appendChild(label);
      li.appendChild(text);
      ul.appendChild(li);
    });
    $("resultAction").textContent = d.action;
    list($("resultPoint"), d.point);
    list($("resultCheck"), d.check);
    $("resultRegretFail").textContent = d.regret.fail;
    $("resultRegretFix").textContent = d.regret.fix;
    $("resultItem").textContent = d.item;
    $("resultColor").textContent = d.color;
    $("resultSwatch").style.background = d.swatch;
    $("toast").textContent = "";
  }

  var wheel = $("wheel");
  var buttons = [$("drawBtn"), $("shareBtn")];

  // トップの表示を優先。裏面は画像の準備ができるまで残す。
  function prepareDeck() {
    if (wheel.childElementCount) return;
    Object.values(months).sort().forEach(function (month, i) {
      var slot = document.createElement("div");
      slot.className = "slot";
      slot.dataset.month = month;
      slot.style.setProperty("--peek", (i * 137 % 610) + "ms");
      var face = new Image();
      face.alt = "";
      face.fetchPriority = "low";
      face.src = "images/fan/" + month + ".webp?v=8";
      slot.appendChild(face);
      wheel.appendChild(slot);
      face.decode().then(function () { slot.classList.add("ready"); }).catch(function () {});
    });
  }
  window.addEventListener("load", function () {
    setTimeout(prepareDeck, 100);
  });

  function orbit(angle, lift, width) {
    var size = 0.21 + 0.79 * lift;
    return "rotate(" + angle + "deg) translateY(" + (-33 * (1 - lift)) +
      "%) scale(" + size * width + "," + size + ")";
  }

  function animateDraw(winner, gentle, finish) {
    var result = screens.result;
    var duration = gentle ? 3200 : 2000;
    var turns = gentle ? 360 : 720;
    var elapsed = 0;
    var last;
    // 当たり札を真上に配置し、輪全体を整数回転させる。
    Array.from(wheel.children).forEach(function (slot) {
      slot.style.transform = orbit((slot.dataset.month - winner.dataset.month) * 30, 0, 1);
    });
    wheel.style.transform = "rotate(0deg)";

    function frame(now) {
      // 描画待ちやアプリ復帰時に、演出が一気に終わらないようにする。
      if (last !== undefined) elapsed += Math.min(now - last, 80);
      last = now;
      if (elapsed < duration) {
        var t = elapsed / duration;
        // 前半は等速、後半は速度を連続的にゼロまで落とす。
        var progress = t < 0.5 ? 4 * t / 3 : 1 - 4 * (1 - t) * (1 - t) / 3;
        wheel.style.transform = "rotate(" + (turns * progress) + "deg)";
      } else {
        var stopped = elapsed - duration;
        if (!result.classList.contains("stopped")) {
          wheel.style.transform = "rotate(0deg)";
          result.classList.add("stopped");
        }
        if (stopped >= 250) {
          winner.classList.add("lifting");
          var lift = Math.min(1, (stopped - 250) / 550);
          var flip = Math.max(0, (stopped - 800) / 500);
          if (flip >= 1) return finish();
          // 通常は幅が最小になる瞬間に表裏を交換。軽減時はフェードで開く。
          if (flip >= (gentle ? 0.01 : 0.5)) winner.classList.add("open");
          var width = gentle ? 1 : Math.abs(Math.cos(Math.PI * flip));
          winner.style.transform = orbit(0, lift * lift * (3 - 2 * lift), width);
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function draw() {
    if (busy) return;
    var today = syncDay();
    if (current) return;
    busy = true;
    $("daily").hidden = true;
    buttons.forEach(function (button) { button.disabled = true; });
    var drawn = pick(today.history, today.date);
    current = drawn;
    var result = screens.result;
    var gentle = matchMedia("(prefers-reduced-motion: reduce)").matches;
    prepareDeck();
    var winner = wheel.querySelector('[data-month="' + months[drawn.id] + '"]');
    winner.classList.add("winner");
    winner.firstChild.fetchPriority = "high";
    result.classList.remove("revealed");
    result.classList.toggle("gentle", gentle);
    result.classList.add("drawing");
    result.parentNode.classList.add("drawing-wheel");
    show("result");
    render(drawn);
    var card = $("resultCard");
    var full = card.src;
    var decoded = false;
    card.decode().then(function () { decoded = true; }).catch(function () {});
    result.focus({ preventScroll: true });

    animateDraw(winner, gentle, function () {
      // 通信が遅いときも、めくった札を表示したまま高解像度版に切り替える。
      winner.classList.remove("winner", "lifting", "open");
      winner.firstChild.fetchPriority = "low";
      if (!decoded && winner.classList.contains("ready")) {
        card.src = winner.firstChild.src;
        var large = new Image();
        large.src = full;
        large.decode().then(function () {
          if (current === drawn) card.src = full;
        }).catch(function () {});
      }
      result.parentNode.classList.remove("drawing-wheel");
      result.classList.remove("drawing", "stopped", "gentle");
      result.classList.add("revealed");
      buttons.forEach(function (button) { button.disabled = false; });
      busy = false;
      syncDay();
    });
  }

  function siteUrl() {
    var c = document.querySelector('link[rel="canonical"]');
    return c ? c.href : location.origin + location.pathname;
  }

  function shareText(d) {
    return "今日の開運おうちみくじは『" + d.title + "』でした🎍 #開運おうちみくじ";
  }

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.textContent = ""; }, 3000);
  }

  function copy(str) {
    // execCommand を先に試す（clipboard API が止まる端末があるため）
    var ok = false;
    try {
      var ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, str.length);
      ok = document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) {}
    if (ok) return Promise.resolve();
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(str);
    return Promise.reject(new Error("copy failed"));
  }

  function share() {
    if (!current) return;
    var text = shareText(current);
    var url = siteUrl();
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: url }).catch(function (e) {
        if (e && e.name === "AbortError") return;
        fallback();
      });
      return;
    }
    fallback();
    function fallback() {
      copy(text + "\n" + url).then(
        function () { toast("コピーしました"); },
        function () { toast("コピーできませんでした。お手数ですが画面を長押ししてコピーしてね"); }
      );
    }
  }

  $("drawBtn").addEventListener("click", draw);
  $("shareBtn").addEventListener("click", share);

  window.addEventListener("pageshow", syncDay);
  window.addEventListener("storage", syncDay);
  document.addEventListener("visibilitychange", syncDay);
  syncDay();
})();
