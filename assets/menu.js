// Builds the start menu from apps.json. No dependencies, no build step.
const list = document.getElementById("appList");
const empty = document.getElementById("empty");
const search = document.getElementById("search");
const tpl = document.getElementById("cardTpl");

let apps = [];

function render(filter = "") {
  const q = filter.trim().toLowerCase();
  const shown = apps.filter(
    (a) => !q || a.name.toLowerCase().includes(q) || (a.description || "").toLowerCase().includes(q)
  );

  list.replaceChildren(
    ...shown.map((app) => {
      const node = tpl.content.cloneNode(true);
      const link = node.querySelector("a");
      link.href = app.path;
      link.style.setProperty("--app-color", app.color || "#38bdf8");
      node.querySelector("img").src = app.icon;
      node.querySelector(".name").textContent = app.name;
      node.querySelector(".desc").textContent = app.description || "";
      return node;
    })
  );
  empty.hidden = shown.length > 0;
}

async function load() {
  try {
    const res = await fetch("apps.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    apps = await res.json();
    render();
  } catch (err) {
    empty.hidden = false;
    empty.textContent = "Impossibile caricare apps.json: " + err.message;
  }
}

search.addEventListener("input", () => render(search.value));
load();

// Offline cache of the menu. Each app registers its own service worker.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("SW non registrato:", err));
}
