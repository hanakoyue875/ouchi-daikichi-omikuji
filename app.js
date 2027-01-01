(function () {
  "use strict";

  var DATA = window.OMIKUJI || [];
  var KEY = "ouchi-daikichi-2027";
  // data.js の ID → 花札の月（cards/mapping.md）
  var months = { 1:"01", 2:"02", 3:"11", 4:"04", 5:"09", 6:"10",
                 7:"05", 8:"07", 9:"12", 10:"06", 11:"08", 12:"03" };

  var $ = function (id) { return document.getElementById(id); };
  var screens = { top: $("top"), result: $("result") };
  var current = null;
  var busy = false;

  // 履歴（localStorage が使えないときはメモリだけ）
  var memory = { seen: [], last: null };
  function loadHistory() {
    try {
      var h = JSON.parse(localStorage.getItem(KEY) || "null");
      if (h && Array.isArray(h.seen)) return h;
    } catch (e) {}
    return memory;
  }
  function saveHistory(h) {
    memory = h;
    try { localStorage.setItem(KEY, JSON.stringify(h)); } catch (e) {}
  }

  // 出ていないものから選ぶ。全部出たら、直前以外からもう一巡
  function pick() {
    var h = loadHistory();
    var ids = DATA.map(function (d) { return d.id; });
    var pool = ids.filter(function (id) { return h.seen.indexOf(id) === -1; });
    if (pool.length === 0) {
      h.seen = [];
      pool = ids.filter(function (id) { return id !== h.last; });
    }
    var id = pool[Math.floor(Math.random() * pool.length)];
    h.seen.push(id);
    h.last = id;
    saveHistory(h);
    return DATA.filter(function (d) { return d.id === id; })[0];
  }

  function show(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle("is-active", k === name);
    });
    window.scrollTo(0, 0);
  }

  function render(d) {
    $("resultCard").src = "images/cards/" + months[d.id] + ".webp";
    $("resultCard").alt = d.title + "の花札";
    $("resultTitle").textContent = d.title;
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
    $("resultPoint").textContent = d.point;
    $("resultItem").textContent = d.item;
    $("resultColor").textContent = d.color;
    $("resultSwatch").style.background = d.swatch;
    var n = loadHistory().seen.length;
    $("count").textContent = n >= DATA.length
      ? "12種類の大吉をぜんぶ引きました🎉 ここからはもう一巡！"
      : "これまでに引いた大吉：" + n + " / " + DATA.length + " 種類";
    $("toast").textContent = "";
  }

  var wheel = $("wheel");
  var reduced = matchMedia("(prefers-reduced-motion: reduce)");
  var buttons = [$("drawBtn"), $("againBtn"), $("shareBtn")];

  // トップの表示を優先。裏面は画像の準備ができるまで残す。
  function prepareDeck() {
    if (wheel.childElementCount) return;
    Object.values(months).sort().forEach(function (month, i) {
      var slot = document.createElement("div");
      slot.className = "slot";
      slot.dataset.month = month;
      slot.style.setProperty("--angle", i * 30 + "deg");
      slot.style.setProperty("--peek", (i * 137 % 610) + "ms");
      var face = new Image();
      face.alt = "";
      face.fetchPriority = "low";
      face.src = "images/fan/" + month + ".webp";
      slot.appendChild(face);
      wheel.appendChild(slot);
      face.decode().then(function () { slot.classList.add("ready"); }).catch(function () {});
    });
  }
  window.addEventListener("load", function () {
    if (!reduced.matches) setTimeout(prepareDeck, 100);
  });

  function draw() {
    if (busy) return;
    busy = true;
    buttons.forEach(function (button) { button.disabled = true; });
    current = pick();
    var result = screens.result;
    var simple = reduced.matches;
    if (!simple) {
      prepareDeck();
      var winner = wheel.querySelector('[data-month="' + months[current.id] + '"]');
      winner.classList.add("winner");
      winner.firstChild.fetchPriority = "high";
      wheel.style.setProperty("--stop", (1 - Number(months[current.id])) * 30 + "deg");
    }
    result.classList.remove("revealed");
    result.classList.add(simple ? "fading" : "drawing");
    show("result");
    render(current);
    var card = $("resultCard");
    var full = card.src;
    var decoded = false;
    card.decode().then(function () { decoded = true; }).catch(function () {});
    result.focus({ preventScroll: true });

    function finish() {
      clearTimeout(timer);
      result.removeEventListener("animationend", onEnd);
      // 通信が遅いときも、めくった札を表示したまま高解像度版に切り替える。
      if (winner) {
        winner.classList.remove("winner");
        winner.firstChild.fetchPriority = "low";
        if (!decoded && winner.classList.contains("ready")) {
          card.src = winner.firstChild.src;
          var large = new Image();
          large.src = full;
          large.decode().then(function () {
            if (current === drawn) card.src = full;
          }).catch(function () {});
        }
      }
      result.classList.remove("drawing", "fading");
      result.classList.add("revealed");
      buttons.forEach(function (button) { button.disabled = false; });
      busy = false;
    }
    function onEnd(event) {
      if (event.animationName === (simple ? "fade" : "turn")) finish();
    }
    var drawn = current;
    result.addEventListener("animationend", onEnd);
    var timer = setTimeout(finish, simple ? 250 : 3450);
  }

  function siteUrl() {
    var c = document.querySelector('link[rel="canonical"]');
    return c ? c.href : location.origin + location.pathname;
  }

  function shareText(d) {
    var name = d.title.indexOf("大吉") === -1 ? d.title + "大吉" : d.title;
    return "2027年の家づくりおみくじは『" + name + "』でした🎍 #おうち大吉おみくじ";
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
  $("againBtn").addEventListener("click", draw);
  $("shareBtn").addEventListener("click", share);

  // 確認用（画面には出ない）
  window.__omikuji = { pick: pick, shareText: shareText, data: DATA, key: KEY };
})();
