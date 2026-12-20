(function () {
  var HASH = "9dfc5a72e9eb16ea41fd94facb827045947176051556cedcd3d5328459e087c0";
  var STORAGE_KEY = "cslab_internal_unlocked";

  var I18N = {
    ja: {
      placeholder: "パスワード",
      submit: "開く",
      cancel: "キャンセル",
      error: "パスワードが正しくありません．",
    },
    en: {
      placeholder: "Password",
      submit: "Unlock",
      cancel: "Cancel",
      error: "Incorrect password.",
    },
  };

  function currentLang() {
    var lang = (document.documentElement.lang || "ja").slice(0, 2);
    return I18N[lang] ? lang : "ja";
  }

  function sha256Hex(text) {
    var data = new TextEncoder().encode(text);
    return crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.prototype.map
        .call(new Uint8Array(buf), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        })
        .join("");
    });
  }

  function isInternalLink(link) {
    var path = link.pathname.replace(/\/$/, "");
    return /\/internal$/.test(path);
  }

  function buildModal(t) {
    var overlay = document.createElement("div");
    overlay.id = "internal-gate-modal";
    overlay.className = "internal-gate-modal";
    overlay.innerHTML =
      '<div class="internal-gate-modal-box">' +
      '<input type="password" id="internal-gate-modal-password" autocomplete="off" placeholder="' + t.placeholder + '">' +
      '<p id="internal-gate-modal-error" class="internal-error" hidden>' + t.error + "</p>" +
      '<div class="internal-gate-modal-actions">' +
      '<button type="button" id="internal-gate-modal-cancel">' + t.cancel + "</button>" +
      '<button type="button" id="internal-gate-modal-submit">' + t.submit + "</button>" +
      "</div>" +
      "</div>";
    document.body.appendChild(overlay);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) {
        overlay.hidden = true;
      }
    });
    return overlay;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var t = I18N[currentLang()];
    var overlay = null;

    document.querySelectorAll("a[href]").forEach(function (link) {
      if (!isInternalLink(link)) return;

      link.addEventListener("click", function (e) {
        if (sessionStorage.getItem(STORAGE_KEY) === "1") {
          return;
        }
        e.preventDefault();

        var targetHref = link.href;
        overlay = overlay || buildModal(t);
        overlay.hidden = false;

        var input = document.getElementById("internal-gate-modal-password");
        var errorEl = document.getElementById("internal-gate-modal-error");
        errorEl.hidden = true;
        input.value = "";
        input.focus();

        function submit() {
          sha256Hex(input.value).then(function (hex) {
            if (hex === HASH) {
              sessionStorage.setItem(STORAGE_KEY, "1");
              window.location.href = targetHref;
            } else {
              errorEl.hidden = false;
            }
          });
        }

        document.getElementById("internal-gate-modal-submit").onclick = submit;
        document.getElementById("internal-gate-modal-cancel").onclick = function () {
          overlay.hidden = true;
        };
        input.onkeydown = function (ev) {
          if (ev.key === "Enter") submit();
        };
      });
    });
  });
})();

/* =========================================================
   雑記帳の写真ギャラリー（.notes-gallery）用の拡大表示
   テーマの medium-zoom はタイルの切り抜き枠の比率のまま拡大するため、
   縦横比が崩れる。ギャラリー内の写真だけクリックを横取りし、
   元の比率のまま画面いっぱいに表示する。
   - ピンチ（2 本指）で拡大縮小、拡大中は 1 本指で移動
   - ダブルタップ（PC はダブルクリック）で 2.5 倍 ⇔ 等倍
   - PC はマウスホイールでも拡大縮小
   - 写真の外側か × で閉じる。PC は Esc でも閉じる
   ========================================================= */
(function () {
  var MAX_SCALE = 5;

  // srcset のうち一番大きい画像の URL を返す
  function largestSrc(img) {
    var best = img.currentSrc || img.src;
    var bestW = 0;
    (img.getAttribute("srcset") || "").split(",").forEach(function (part) {
      var m = part.trim().match(/^(\S+)\s+(\d+)w$/);
      if (m && +m[2] > bestW) {
        bestW = +m[2];
        best = m[1];
      }
    });
    return best;
  }

  function open(thumb) {
    var overlay = document.createElement("div");
    overlay.className = "notes-lightbox";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "notes-lightbox-close";
    closeBtn.setAttribute("aria-label", "閉じる");
    closeBtn.textContent = "×";
    var img = document.createElement("img");
    img.alt = thumb.alt || "";
    img.draggable = false;
    overlay.appendChild(img);
    overlay.appendChild(closeBtn);

    // 画面に収まる大きさを、写真の縦横比から計算して px で与える。
    // （% 指定の max-width / max-height は iOS Safari で比率が崩れることがあるため）
    function fit() {
      var w = img.naturalWidth || thumb.naturalWidth;
      var h = img.naturalHeight || thumb.naturalHeight;
      if (!w || !h) return;
      var vw = window.innerWidth - 24;
      var vh = window.innerHeight - 24;
      var r = Math.min(vw / w, vh / h);
      img.style.width = Math.round(w * r) + "px";
      img.style.height = Math.round(h * r) + "px";
    }
    img.addEventListener("load", fit);
    img.src = largestSrc(thumb);
    fit();

    var scale = 1, tx = 0, ty = 0;
    function apply() {
      img.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
    }
    function clampPan() {
      var maxX = (img.offsetWidth * (scale - 1)) / 2;
      var maxY = (img.offsetHeight * (scale - 1)) / 2;
      tx = Math.max(-maxX, Math.min(maxX, tx));
      ty = Math.max(-maxY, Math.min(maxY, ty));
    }
    // 画面上の点 (cx, cy) を中心に倍率を newScale にする
    function zoomAt(newScale, cx, cy) {
      newScale = Math.max(1, Math.min(MAX_SCALE, newScale));
      var rect = img.getBoundingClientRect();
      var ox = cx - (rect.left + rect.width / 2);
      var oy = cy - (rect.top + rect.height / 2);
      var k = newScale / scale;
      tx -= ox * (k - 1);
      ty -= oy * (k - 1);
      scale = newScale;
      if (scale === 1) { tx = 0; ty = 0; }
      clampPan();
      apply();
    }

    // ポインタ（指・マウス）の追跡
    var pointers = {};
    var startDist = 0, startScale = 1, lastMid = null, lastPan = null;
    var lastTap = 0;
    function ptList() {
      return Object.keys(pointers).map(function (k) { return pointers[k]; });
    }
    img.addEventListener("pointerdown", function (e) {
      img.setPointerCapture(e.pointerId);
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = ptList();
      if (p.length === 2) {
        startDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        startScale = scale;
        lastMid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
      } else if (p.length === 1) {
        lastPan = { x: e.clientX, y: e.clientY };
        var now = Date.now();
        if (now - lastTap < 300) {
          zoomAt(scale > 1 ? 1 : 2.5, e.clientX, e.clientY);
          lastTap = 0;
        } else {
          lastTap = now;
        }
      }
    });
    img.addEventListener("pointermove", function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = ptList();
      if (p.length === 2 && startDist) {
        var mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
        var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        tx += mid.x - lastMid.x;
        ty += mid.y - lastMid.y;
        lastMid = mid;
        zoomAt(startScale * (dist / startDist), mid.x, mid.y);
      } else if (p.length === 1 && scale > 1 && lastPan) {
        tx += e.clientX - lastPan.x;
        ty += e.clientY - lastPan.y;
        lastPan = { x: e.clientX, y: e.clientY };
        clampPan();
        apply();
      }
    });
    function up(e) {
      delete pointers[e.pointerId];
      var p = ptList();
      startDist = 0;
      lastPan = p.length === 1 ? { x: p[0].x, y: p[0].y } : null;
      if (scale < 1.05) { scale = 1; tx = 0; ty = 0; apply(); }
    }
    img.addEventListener("pointerup", up);
    img.addEventListener("pointercancel", up);

    overlay.addEventListener(
      "wheel",
      function (e) {
        e.preventDefault();
        zoomAt(scale * Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY);
      },
      { passive: false }
    );

    function close() {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.body.style.overflow = "";
    }
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    function onResize() {
      scale = 1; tx = 0; ty = 0;
      apply();
      fit();
    }
    // 写真の外側（暗い部分）のタップで閉じる
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });
    closeBtn.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    document.body.style.overflow = "hidden";
    document.body.appendChild(overlay);
  }

  // キャプチャ段階で受け取り、medium-zoom に届く前に止める
  document.addEventListener(
    "click",
    function (e) {
      var img = e.target.closest && e.target.closest(".notes-gallery img");
      if (!img) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      open(img);
    },
    true
  );
})();
