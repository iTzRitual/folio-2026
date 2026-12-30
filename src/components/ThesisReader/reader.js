import { acquireRootScrollLock } from "@/lib/rootScrollLock";
import "./reader.css";

const markup = `<dialog data-lenis-prevent class="font-karla font-light" id="thesis" aria-labelledby="thesis-title">
 <div class="reader-ground"></div>
 <header>
  <div><h2 id="thesis-title"></h2><p id="thesis-meta"></p></div>
  <a id="pdf-link" download aria-label="Download PDF"><span>Download PDF</span><svg viewBox="0 0 24 24"><path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></a>
  <button id="leave-page" aria-label="Close thesis" autofocus><svg viewBox="0 0 24 24"><path d="M5 5l14 14m0-14L5 19"/></svg></button>
 </header>
 <section class="page-view" aria-label="Thesis page" tabindex="0">
  <div id="print" lang="pl"></div>
 </section>
 <div id="chapters"><button aria-controls="sections" aria-expanded="false">Contents <svg viewBox="0 0 20 20"><path d="m5 7 5 5 5-5"/></svg></button><nav id="sections" aria-label="Thesis contents"></nav></div>
 <footer>
  <div class="page-turn">
   <button id="previous-page" aria-label="Previous page"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
   <form id="pagination"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" aria-label="Page number" autocomplete="off"><span id="total"></span></form>
   <button id="next-page" aria-label="Next page"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
  </div>
  <div class="page-zoom">
   <button id="smaller" aria-label="Zoom out"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
   <button id="fit" aria-label="Fit page">Fit</button>
   <button id="bigger" aria-label="Zoom in"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
  </div>
  <input id="seek-page" type="range" min="1" value="1" aria-label="Browse pages">
 </footer>
 <div role="status" id="reading-status"></div>
</dialog>`;
const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

export function openThesis(thesis, caller, sourceLeaf) {
  if (document.querySelector("#thesis")) return;
  const template = document.createElement("template");
  template.innerHTML = markup;
  const reader = template.content.firstElementChild;
  document.body.append(reader);
  const get = (selector, parent = reader) => parent.querySelector(selector);
  const lock = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
  const key = thesis.id;
  const view = get(".page-view", reader),
    sheet = get("#print"),
    status = get("#reading-status");
  const section = get("#sections"),
    menu = get("#chapters>button");
  const pageInput = get("#pagination input"),
    seek = get("#seek-page");
  const download = get("#pdf-link"),
    prev = get("#previous-page"),
    next = get("#next-page");
  const zoomOut = get("#smaller"),
    zoomIn = get("#bigger"),
    fit = get("#fit");

  let api,
    task,
    active,
    flight,
    closing = false;
  const total = thesis.pages;
  const ratio = 595 / 842;
  let index = thesis.entry,
    zoom = 1,
    paintId = 0,
    timer = 0,
    resizeTimer = 0,
    pan = null,
    lastWheel = 0,
    wheel = 0;
  const isOpen = () => reader.open && !closing;
  const menuOpen = (v) => menu.setAttribute("aria-expanded", v ? "true" : "false");
  const offset = () =>
    Math.min((view.clientWidth - (view.clientWidth < 630 ? 22 : 54)) / ratio, view.clientHeight - 7);
  function size() {
    reader.toggleAttribute(
      "data-fold",
      view.clientWidth < 850 ||
        (view.clientWidth - offset() * zoom * ratio) * 0.5 < view.clientWidth * 0.04 + 227,
    );
    const h = offset() * zoom,
      w = h * ratio;
    sheet.style.width = w + "px";
    sheet.style.height = h + "px";
    if (zoom === 1) {
      view.scrollTop = 0;
      view.scrollLeft = 0;
    }
    view.style.touchAction = zoom === 1 ? "pan-y pinch-zoom" : "pan-x pan-y pinch-zoom";
    fit.textContent = zoom === 1 ? "Fit" : Math.round(zoom * 100) + "%";
    zoomOut.disabled = zoom <= 1;
    zoomIn.disabled = zoom >= 3;
  }
  function controls() {
    const current = thesis.chapters.filter(([p]) => p <= index).at(-1)[0];
    for (const a of section.querySelectorAll("button")) {
      if (+a.dataset.goto === current) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    pageInput.value = index;
    seek.value = index;
    seek.style.setProperty("--progress", ((index - 1) / (total - 1)) * 100 + "%");
    prev.disabled = index === 1;
    next.disabled = index === total;
    reader.dataset.page = index;
  }
  function transition(from, to, back = false) {
    if (!motion() || !from || !from.width || from.bottom < 0 || from.top > innerHeight) return;
    const dx = from.x + from.width / 2 - to.x - to.width / 2;
    const dy = from.y + from.height / 2 - to.y - to.height / 2;
    const frames = [
      {
        transform:
          "translate(" +
          dx +
          "px," +
          dy +
          "px) rotate(-5deg) scale(" +
          from.width / to.width +
          "," +
          from.height / to.height +
          ")",
        borderRadius: "4%",
      },
      {
        transform:
          "translate(" +
          dx * 0.54 +
          "px," +
          (dy * 0.55 - 28) +
          "px) perspective(1200px) rotateX(5deg) rotateY(-12deg) rotate(-4deg) scale(.6)",
        offset: 0.44,
      },
      { transform: "none", borderRadius: "2px" },
    ];
    reader.setAttribute("data-lift", "");
    const a = sheet.animate(frames, {
      duration: back ? 435 : 665,
      easing: back ? "cubic-bezier(.49,0,.4,1)" : "cubic-bezier(.19,.62,.18,1)",
      direction: back ? "reverse" : "normal",
    });
    flight = a;
    a.finished
      .catch(() => {})
      .then(() => {
        if (flight === a) reader.removeAttribute("data-lift");
      });
    return a;
  }
  const face = () => {
    const el = document.createElement("div");
    el.className = "sheet-face";
    return el;
  };
  function cover() {
    const el = face(),
      page = new Image();
    page.src = "/theses/" + key + ".webp";
    page.alt = "Page " + thesis.entry;
    el.append(page);
    sheet.replaceChildren(el);
  }
  async function paint(direction = 0) {
    const key = ++paintId;
    active?.cancel();
    clearTimeout(timer);
    status.textContent = "";
    if (!task) return;
    const n = index;
    timer = setTimeout(() => {
      if (key === paintId && isOpen() && (!get("img", sheet) || n !== thesis.entry))
        status.textContent = "Loading page " + n + "…";
    }, 650);
    try {
      const pdf = await task.promise;
      if (key !== paintId || !isOpen()) return;
      const page = await pdf.getPage(n);
      if (key !== paintId || !isOpen()) return;
      const w = sheet.clientWidth,
        h = sheet.clientHeight;
      const scale = w / page.getViewport({ scale: 1 }).width;
      const vp = page.getViewport({ scale });
      const dpi = Math.min(Math.max(1.7, devicePixelRatio), Math.sqrt(7700000 / (w * h)), 4096 / h);
      const el = face(),
        canvas = document.createElement("canvas"),
        layer = document.createElement("div");
      canvas.width = Math.ceil(vp.width * dpi);
      canvas.height = Math.ceil(vp.height * dpi);
      canvas.setAttribute("aria-hidden", "true");
      layer.className = "live-type";
      layer.style.setProperty("--total-scale-factor", scale);
      el.append(canvas, layer);
      active = page.render({
        canvasContext: canvas.getContext("2d", { alpha: false }),
        viewport: vp,
        transform: [dpi, 0, 0, dpi, 0, 0],
      });
      await active.promise;
      if (key !== paintId || !isOpen()) return;
      active = null;
      clearTimeout(timer);
      status.textContent = "";
      const old = sheet.firstElementChild;
      sheet.replaceChildren(el);
      if (direction && motion() && old) {
        old.inert = true;
        sheet.prepend(old);
        const anim = el.animate(
          [
            {
              transform: "translateX(" + direction * 6 + "%) rotateY(" + direction * 9 + "deg)",
              opacity: 0.12,
            },
            { transform: "none", opacity: 1 },
          ],
          { duration: 285, easing: "cubic-bezier(.16,.7,.25,1)" },
        );
        anim.finished.then(
          () => old.remove(),
          () => old.remove(),
        );
      }
      reader.dataset.drawn = n;
      const selectable = new api.TextLayer({
        textContentSource: page.streamTextContent(),
        container: layer,
        viewport: vp,
      });
      selectable.render().catch(() => layer.remove());
    } catch (err) {
      if (key !== paintId || !isOpen() || err.name === "RenderingCancelledException") return;
      clearTimeout(timer);
      status.textContent = "Page unavailable. Download the PDF to read it.";
    }
  }
  function change(n, drag = false) {
    menuOpen(false);
    const target = Math.min(total, Math.max(1, Math.round(n)));
    if (!Number.isFinite(target) || target === index) {
      pageInput.value = index;
      return;
    }
    if (!isOpen()) return;
    const dir = Math.sign(target - index);
    index = target;
    controls();
    view.scrollTop = 0;
    if (drag) {
      ++paintId;
      active?.cancel();
      clearTimeout(timer);
      timer = setTimeout(() => paint(0), 85);
    } else paint(dir);
  }
  function magnify(level, point) {
    const old = zoom;
    zoom = Math.min(3, Math.max(1, level));
    if (zoom === old) return;
    const r = sheet.getBoundingClientRect(),
      v = view.getBoundingClientRect();
    const x = point?.x ?? v.x + v.width * 0.5,
      y = point?.y ?? v.y + v.height * 0.5;
    size();
    view.scrollLeft = ((x - r.x) * zoom) / old - (x - v.x);
    view.scrollTop = ((y - r.y) * zoom) / old - (y - v.y);
    paint();
  }
  async function open() {
    const rect = sourceLeaf.getBoundingClientRect();
    reader.dataset.subject = key;
    get("#thesis-title").textContent = thesis.field;
    get("#thesis-meta").textContent =
      (key === "master" ? "Master’s thesis" : "Engineering thesis") + " · " + thesis.year + " · PL";
    get("#total").textContent = total;
    seek.max = total;
    download.href = "/theses/" + thesis.file + ".pdf";
    download.download = "Natan-Mokrzycki-" + thesis.file + "-" + thesis.year + ".pdf";
    for (const [page, title] of thesis.chapters) {
      const button = document.createElement("button");
      const number = document.createElement("span");
      number.textContent = String(page).padStart(2, "0");
      button.dataset.goto = String(page);
      button.append(number, title);
      section.append(button);
    }
    status.textContent = "";
    menuOpen(false);
    cover();
    controls();
    reader.showModal();
    view.focus({ preventScroll: true });
    size();
    const dst = sheet.getBoundingClientRect();
    reader.setAttribute("data-in", "");
    if (motion()) {
      get(".reader-ground").animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 480,
        easing: "ease-in-out",
      });
      transition(rect, dst);
    }
    try {
      api = await import("pdfjs-dist/legacy/build/pdf.mjs");
      if (!isOpen()) return;
      api.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        import.meta.url,
      ).href;
      task = api.getDocument({
        url: download.href,
        isEvalSupported: false,
        useWasm: false,
        disableAutoFetch: true,
        disableStream: true,
        rangeChunkSize: 262144,
      });
      await paint();
    } catch {
      if (isOpen()) status.textContent = "Reader unavailable. Download the PDF to read it.";
    }
  }
  function close(instant = false) {
    if (!reader.open || closing) return;
    closing = true;
    ++paintId;
    clearTimeout(timer);
    clearTimeout(resizeTimer);
    active?.cancel();
    active = null;
    task?.destroy().catch(() => {});
    task = null;
    flight?.cancel();
    menuOpen(false);
    status.textContent = "";
    const dest = sourceLeaf.getBoundingClientRect();
    if (zoom !== 1) {
      zoom = 1;
      size();
    }
    if (index !== thesis.entry && !instant) {
      const last = sheet.firstElementChild;
      cover();
      if (last && motion()) {
        sheet.append(last);
        last.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 270, fill: "forwards" });
      }
    }
    reader.removeAttribute("data-in");
    if (!instant && motion())
      get(".reader-ground").animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 430,
        easing: "ease-in-out",
        fill: "forwards",
      });
    const end = () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pagehide", unmount);
      reader.close();
      reader.remove();
      lock.release();
      if (caller.isConnected) caller.focus({ preventScroll: true });
    };
    const animation = !instant && transition(dest, sheet.getBoundingClientRect(), true);
    if (animation) animation.finished.then(end, end);
    else end();
  }
  get("#leave-page").onclick = () => close();
  reader.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  reader.onclick = (e) => {
    if (!e.target.closest("#chapters")) menuOpen(false);
    if (e.target === view) close();
  };
  section.onclick = (e) => {
    const button = e.target.closest("button");
    if (button) {
      change(+button.dataset.goto);
      view.focus({ preventScroll: true });
    }
  };
  menu.onclick = () => menuOpen(menu.getAttribute("aria-expanded") !== "true");
  prev.onclick = () => change(index - 1);
  next.onclick = () => change(index + 1);
  zoomOut.onclick = () => magnify(zoom - 0.5);
  zoomIn.onclick = () => magnify(zoom + 0.5);
  fit.onclick = () => magnify(1);
  sheet.ondblclick = (e) => magnify(zoom === 1 ? 2 : 1, { x: e.clientX, y: e.clientY });
  seek.oninput = () => change(+seek.value, true);
  get("#pagination").onsubmit = (e) => {
    e.preventDefault();
    change(+pageInput.value);
    pageInput.blur();
  };
  pageInput.onfocus = () => pageInput.select();
  pageInput.onblur = () => {
    if (pageInput.value.trim()) change(+pageInput.value);
    pageInput.value = index;
  };
  reader.onkeydown = (e) => {
    e.stopPropagation();
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (menu.getAttribute("aria-expanded") === "true") menuOpen(false);
      else close();
      return;
    }
    if (e.target.matches("input")) return;
    const keys = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      PageDown: index + 1,
      PageUp: index - 1,
      Home: 1,
      End: total,
    };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      change(keys[e.key]);
    }
    if (e.key === "+" || e.key === "=") magnify(zoom + 0.5);
    if (e.key === "-") magnify(zoom - 0.5);
    if (e.key === "0") magnify(1);
  };
  view.addEventListener(
    "wheel",
    (e) => {
      if (zoom > 1 || e.ctrlKey || !isOpen()) return;
      e.preventDefault();
      const now = performance.now(),
        dt = now - lastWheel;
      lastWheel = now;
      const d =
        (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 24 : 1);
      if (dt > 140 || wheel * d < 0) wheel = 0;
      if (wheel === null && dt < 105) return;
      wheel += d;
      if (Math.abs(wheel) >= 36) {
        change(index + Math.sign(wheel));
        wheel = null;
      }
    },
    { passive: false },
  );
  sheet.addEventListener(
    "touchstart",
    (e) => {
      pan = e.touches.length === 1 && zoom === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );
  sheet.addEventListener(
    "touchcancel",
    () => {
      pan = null;
    },
    { passive: true },
  );
  sheet.addEventListener(
    "touchend",
    (e) => {
      if (!pan) return;
      const dx = pan.clientX - e.changedTouches[0].clientX,
        dy = pan.clientY - e.changedTouches[0].clientY;
      pan = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) change(index + Math.sign(dx));
    },
    { passive: true },
  );
  function resize() {
    if (!isOpen()) return;
    size();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (isOpen()) paint();
    }, 120);
  }
  const unmount = () => close(true);
  window.addEventListener("resize", resize);
  window.addEventListener("pagehide", unmount);
  open();
  return unmount;
}
