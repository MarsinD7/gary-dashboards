(() => {
  "use strict";
  const slug = location.pathname.split("/").filter(x => x && x !== "index.html").at(-1);
  const key = "gary.resume." + slug;
  const resume = new URLSearchParams(location.search).has("resume");
  const anchor = () => /^#[\w-]+$/.test(location.hash) ? location.hash : "";
  let open, interacted = false;
  function remember(detail = "") {
    try {
      const json = JSON.stringify({anchor:anchor(), detail});
      localStorage.setItem(window.GaryNotionSync?.storageKey(key) || key, json);
    } catch {}
  }
  function restore() {
    if (!resume || interacted) return;
    try {
      const raw = window.GaryNotionSync ? window.GaryNotionSync.readStored(key) : localStorage.getItem(key);
      const task = JSON.parse(raw);
      if (!task) return;
      if (/^#[\w-]+$/.test(task.anchor) && task.anchor !== location.hash) location.hash = task.anchor;
      if (task.detail && open && !document.querySelector("dialog[open]")) open(task.detail);
    } catch {}
  }
  window.GaryNav = { remember, connect(fn) { open = fn; }, restore };
  addEventListener("hashchange", () => {
    if (!resume || interacted) remember();
  });
  addEventListener("pointerdown", () => { interacted = true; }, {once:true});
  addEventListener("keydown", () => { interacted = true; }, {once:true});
  addEventListener("DOMContentLoaded", () => {
    if (!document.querySelector('a[href="../"]')) {
      const link = document.createElement("a");
      link.href = "../";
      link.textContent = "← 看板首页";
      link.style.cssText = "display:inline-flex;align-items:center;min-height:42px;padding:0 14px;font:600 13px system-ui;color:inherit";
      const host = document.querySelector(".hero-kicker, #fixtureNote, #hero-title, .image-credit, main");
      if (host) host.before(link);
    }
    restore();
  });
})();
