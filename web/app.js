import {
  api,
  bind,
  modal,
  close,
  el,
  icon as I,
  esc as E,
  notify,
} from "./ui.js";
let state,
  tab = "Reviews",
  source = "",
  score = "",
  search = "",
  sort = "Newest",
  limit = 8;
const stars = (n) =>
  '<span class="stars" aria-label="' +
  n +
  ' out of 5">' +
  [1, 2, 3, 4, 5]
    .map((i) =>
      I(n >= i ? "star-fill" : n >= i - 0.5 ? "star-half-fill" : "star"),
    )
    .join("") +
  "</span>";
const date = (s) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
function mark(s) {
  const info = {
    Market: ["storefront-fill", "violet"],
    Storefront: ["shopping-bag-fill", "mint"],
    Survey: ["chat-teardrop-text-fill", "blue"],
  }[s];
  const [icon, cls] = Array.isArray(info) ? info : ["files", "gray"];
  return '<span class="mark ' + cls + '">' + I(icon) + E(s) + "</span>";
}
function insight(rows) {
  if (!rows.length) return "";
  const avg = rows.reduce((n, r) => n + r.rating, 0) / rows.length;
  const counts = [5, 4, 3, 2, 1].map(
    (i) => rows.filter((r) => r.rating === i).length,
  );
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(
      rows
        .map((r) => r.date)
        .sort()
        .at(-1) + "T00:00:00Z",
    );
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 5 + i);
    return {
      name: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      value: rows.filter((r) => r.date.startsWith(d.toISOString().slice(0, 7)))
        .length,
    };
  });
  const max = Math.max(...months.map((m) => m.value), 1);
  const points = months.map((m, i) => [i * 76 + 4, 84 - (72 * m.value) / max]);
  const line = points
    .map(([x, y], i) =>
      i
        ? "C" +
          (x - 38) +
          " " +
          points[i - 1][1] +
          " " +
          (x - 38) +
          " " +
          y +
          " " +
          x +
          " " +
          y
        : "M" + x + " " + y,
    )
    .join(" ");
  return `<section class="insight"><div class="average"><p>Average rating</p><div class="flex"><b>${avg.toFixed(1)}</b>${stars(avg)}</div><p>Based on ${rows.length} reviews</p></div>
 <div class="hist">${counts.map((n, i) => `<div>${5 - i}${I("star-fill")}<span><b style="width:${(100 * n) / rows.length}%"></b></span><small>${n}</small></div>`).join("")}</div>
 <div class="trend"><div class="row"><strong>Review volume</strong><small>Last 6 months in feed</small></div>
 <svg viewBox="0 0 388 92" role="img" aria-label="${months.map((m) => m.name + " " + m.value).join(", ")}"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#8665ff" stop-opacity=".32"/><stop offset="1" stop-color="#8665ff" stop-opacity=".02"/></linearGradient></defs>
 <path d="M4 12H384 M4 48H384 M4 84H384" stroke="#e7e4f0" stroke-dasharray="4 4"/><path d="${line}L384 90H4Z" fill="url(#area)"/><path d="${line}" stroke="#7552ed" fill="none" stroke-width="3"/>
 ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#7552ed"><title>${months[i].value} reviews</title></circle>`).join("")}</svg>
 <div class="row">${months.map((m) => "<small>" + m.name + " · " + m.value + "</small>").join("")}</div></div></section>`;
}
function card(r) {
  const initials = r.author
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return `<article><div class="row"><div class="flex"><span class="avatar tone${r.key % 5}">${E(initials)}</span><div><strong>${E(r.author)}</strong><small>${date(r.date)}</small></div></div>
 <button class="pin" data-act="feature" data-id="${r.key}" aria-label="Feature ${E(r.author)}" title="Toggle showcase" aria-pressed="${!!r.featured}">${I(r.featured ? "bookmark-simple-fill" : "bookmark-simple")}</button></div>
 <div class="rating">${stars(r.rating)}<span>·</span>${E(r.product)}</div><p>${E(r.text)}</p><div class="bottom">${mark(r.source)}</div></article>`;
}
let matches = [];
function list() {
  const rows = state.reviews.filter(
    (r) =>
      (!source || source === r.source) &&
      (!score || r.rating === +score) &&
      [r.author, r.text, r.product]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  if (sort === "Oldest") rows.reverse();
  if (sort === "Highest rating") rows.sort((a, b) => b.rating - a.rating);
  if (sort === "Lowest rating") rows.sort((a, b) => a.rating - b.rating);
  matches = rows;
  el("summary").innerHTML = insight(rows);
  el("digest").disabled = !rows.length;
  el("results").textContent = rows.length + " reviews";
  el("list").innerHTML = rows.length
    ? rows.slice(0, limit).map(card).join("")
    : '<div class="empty">No reviews match these filters. <button data-act="clear">Clear filters</button></div>';
  el("more").hidden = limit >= rows.length;
}
function select(id, choices, current, label) {
  return `<select id="${id}" aria-label="${label}">${choices.map(([v, name]) => `<option value="${E(v)}" ${v === current ? "selected" : ""}>${E(name)}</option>`).join("")}</select>`;
}
function render() {
  const featured = state.reviews.filter((r) => r.featured);
  const titles = {
    Reviews: ["Review inbox", "Explore feedback across all your storefronts."],
    Sources: [
      "Data sources",
      "Manage simulated feeds or import your own JSON.",
    ],
    Showcase: [
      "Review showcase",
      "Bookmark reviews in your inbox to build a standalone customer page.",
    ],
  };
  el("app").innerHTML =
    `<div class="bar"><header class="wrap"><div class="brand">${I("seal-check-fill")}Review Hub</div><nav>${["Reviews", "Sources", "Showcase"].map((name, i) => `<button data-act="tab" data-id="${name}" aria-pressed="${name === tab}">${I(["squares-four", "plugs", "browser"][i])}${name}</button>`).join("")}</nav><div class="profile">Willow Goods <b>WG</b></div></header></div>
 <main class="wrap"><div class="row hero"><div><h1>${titles[tab][0]}</h1><p>${titles[tab][1]}</p></div>
 ${tab === "Showcase" ? `<button class="primary" data-act="download" ${featured.length ? "" : "disabled"}>${I("download-simple")}Export HTML</button>` : `<div class="flex actions">${tab === "Reviews" ? `<button class="outline" id="digest" data-act="digest">${I("sparkle")}Digest</button>` : ""}<button class="outline" data-act="import">${I("upload-simple")}Import</button><button class="primary" data-act="sync">${I("arrows-clockwise")}Sync reviews</button></div>`}</div>
 ${
   tab === "Reviews"
     ? `<div id="summary"></div><div class="filters"><strong id="results"></strong><label class="search">${I("magnifying-glass")}<input type="search" id="search" aria-label="Search reviews" placeholder="Search reviews" value="${E(search)}"></label>
 ${select("source", [["", "All sources"], ...[...new Set(state.reviews.map((r) => r.source))].map((s) => [s, s])], source, "Source")}
 ${select("score", [["", "All ratings"], ...[5, 4, 3, 2, 1].map((n) => [String(n), n + " stars"])], score, "Rating")}
 ${select(
   "sort",
   ["Newest", "Oldest", "Highest rating", "Lowest rating"].map((v) => [v, v]),
   sort,
   "Sort",
 )}</div><div id="list" class="grid"></div><div class="center" id="more"><button class="outline" data-act="more">Show more reviews</button></div>`
     : tab === "Sources"
       ? `<div class="panel">${state.feeds.map((f) => `<div class="row feed"><div>${mark(f.source)} <strong>${state.reviews.filter((r) => r.source === f.source).length} reviews</strong><p>Last sync · ${new Date(f.lastSync).toLocaleString()}</p></div><button class="outline" data-act="toggle" data-id="${f.source}">${f.online ? "Simulate outage" : "Reconnect"}</button></div>`).join("")}</div><p class="help">Sync adds each new review once. An offline source keeps its last successful snapshot. ${state.interval ? "Automatic sync every " + state.interval + " min. Reload to see changes." : "Automatic sync is off."}</p>`
       : `<div class="grid">${featured.map(card).join("") || '<p class="empty">No featured reviews. Bookmark one in Reviews.</p>'}</div>`
 }
 <footer>Synthetic demo feeds · Local storage<button data-act="reset">Reset demo</button></footer></main>`;
  if (tab === "Reviews") {
    list();
    el("search").oninput = (e) => {
      search = e.target.value;
      limit = 8;
      list();
    };
    el("source").onchange = (e) => {
      source = e.target.value;
      list();
    };
    el("score").onchange = (e) => {
      score = e.target.value;
      list();
    };
    el("sort").onchange = (e) => {
      sort = e.target.value;
      list();
    };
  }
}
function download() {
  const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Selected reviews</title><style>body{max-width:760px;margin:60px auto;padding:0 20px;font:18px/1.6 system-ui;color:#27213a;overflow-wrap:anywhere}article{padding:28px 0;border-bottom:1px solid #ddd}b{color:#6941cd}small{color:#686373}</style><h1>Selected reviews</h1><p>Demo collection · Includes sample or imported feedback.</p>' +
    state.reviews
      .filter((r) => r.featured)
      .map(
        (r) =>
          `<article><b>${"★".repeat(r.rating)} · ${E(r.product)}</b><p>${E(r.text)}</p><small>${E(r.author)} · ${date(r.date)} · ${E(r.source)}</small></article>`,
      )
      .join("") +
    "</html>";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.download = "selected-reviews.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function clear() {
  score = source = search = "";
  limit = 8;
  sort = "Newest";
}
bind(async (act, id) => {
  if (act === "digest") {
    const positive = matches.filter((r) => r.rating >= 4).length,
      critical = matches.filter((r) => r.rating < 3).length;
    return modal(`<h2>Feedback digest</h2><p>Rating mix across ${matches.length} matching reviews</p>
 ${[
   ["Positive · 4–5 stars", positive],
   ["Neutral · 3 stars", matches.length - positive - critical],
   ["Critical · 1–2 stars", critical],
 ]
   .map(
     ([key, n]) =>
       `<div class="row"><span>${key}</span><strong>${n}</strong></div>`,
   )
   .join("")}
 <hr><h3>Local AI summary</h3>
 ${state.ai ? `<p>Send the first ${Math.min(8, matches.length)} filtered review texts and ratings to your local model. Verify its interpretation against the original reviews.</p><button data-act="summarize" class="primary">Generate summary</button><p id="answer"></p><p role="alert"></p>` : "<p>To summarize review text, enable a local model in the environment settings. See the README for setup.</p>"}`);
  }
  if (act === "summarize") {
    const answer = el("answer");
    answer.textContent = "Reading feedback…";
    try {
      answer.textContent = (
        await api("summarize", { keys: matches.slice(0, 8).map((r) => r.key) })
      ).text;
    } catch (e) {
      answer.textContent = e.message;
    }
    return;
  }
  if (act === "tab") {
    tab = id;
    render();
    return;
  }
  if (act === "clear") {
    clear();
    render();
    return;
  }
  if (act === "more") {
    limit += 8;
    list();
    return;
  }
  if (act === "download") return download();
  if (act === "import")
    return modal(
      `<h2>Import reviews</h2><p>Paste a JSON array with up to 100 reviews. A source and ID pair identifies each review. Duplicate pairs are skipped.</p><label>JSON reviews<textarea id="json" rows="12">${E(JSON.stringify([state.sample], null, 2))}</textarea></label><p role="alert"></p><button data-act="submit" class="primary">Import reviews</button>`,
    );
  if (
    act === "reset" &&
    !confirm(
      "Replace all data, including imported reviews and bookmarks, with the demo?",
    )
  )
    return;
  if (act === "submit") {
    let rows;
    try {
      rows = JSON.parse(el("json").value);
    } catch {
      throw Error("Check the JSON syntax.");
    }
    state = await api("import", { rows });
    tab = "Reviews";
    clear();
    close();
  } else {
    state = await api(
      act,
      act === "feature" ? { key: +id } : act === "toggle" ? { source: id } : {},
    );
  }
  if (act === "reset") clear();
  render();
  if (state.message) notify(state.message);
});
state = await api("state");
render();
