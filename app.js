(() => {
  const form = document.getElementById("search-form");
  const input = document.getElementById("query-input");
  const resultsEl = document.getElementById("results");

  document.querySelectorAll(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.dataset.q;
      runSearch(btn.dataset.q);
    });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) runSearch(q);
  });

  async function runSearch(query) {
    resultsEl.innerHTML = `<div class="status-msg">Querying OpenAlex &amp; Crossref for "${escapeHtml(query)}"...</div>`;
    try {
      const isDoi = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(query);
      const url = isDoi
        ? `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(query)}`
        : `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=8`;

      const res = await fetch(url);
      if (!res.ok) throw new Error(`API returned ${res.status}`);
      const data = await res.json();
      const works = isDoi ? [data] : (data.results || []);

      if (!works.length) {
        resultsEl.innerHTML = `<div class="status-msg">No matching papers found. Try a DOI or broader keywords.</div>`;
        return;
      }

      resultsEl.innerHTML = "";
      works.forEach((w) => resultsEl.appendChild(renderCard(w)));
    } catch (err) {
      resultsEl.innerHTML = `<div class="status-msg">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  function renderCard(w) {
    const card = document.createElement("article");
    card.className = "card";

    const title = w.title || "Untitled Work";
    const year = w.publication_year || "n.d.";
    const venue = w.primary_location?.source?.display_name || "Preprint / Repository";
    const authors = (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name).filter(Boolean).join(", ");
    const doi = w.doi ? w.doi.replace("https://doi.org/", "") : null;
    const isRetracted = Boolean(w.is_retracted);
    const rawOaUrl = w.open_access?.oa_url || w.primary_location?.pdf_url || null;
    const oaUrl = sanitizeHttpUrl(rawOaUrl);
    const cites = w.cited_by_count ?? 0;

    const bibtex = buildBibtex(w, doi, year, venue);

    card.innerHTML = `
      <div class="card-top">
        <div class="card-title">${escapeHtml(title)}</div>
        <div class="badges">
          <span class="badge ${isRetracted ? "retracted" : "clean"}">
            ${isRetracted ? "RETRACTED" : "NOT RETRACTED"}
          </span>
          ${oaUrl ? `<span class="badge oa">OPEN ACCESS</span>` : ""}
        </div>
      </div>
      <div class="meta">
        ${authors ? `<strong>${escapeHtml(authors)}</strong> &middot; ` : ""}
        ${escapeHtml(venue)} (${escapeHtml(year)}) &middot; Citations: <strong>${cites.toLocaleString()}</strong>
        ${doi ? ` &middot; DOI: <code>${escapeHtml(doi)}</code>` : ""}
      </div>
      <div class="actions">
        ${doi ? `<a class="btn-sm" href="https://doi.org/${encodeURIComponent(doi)}" target="_blank" rel="noopener">Open DOI</a>` : ""}
        ${oaUrl ? `<a class="btn-sm" href="${escapeHtml(oaUrl)}" target="_blank" rel="noopener">Full Text / PDF</a>` : ""}
        <button class="btn-sm toggle-bib">BibTeX</button>
      </div>
      <pre class="bibtex-box">${escapeHtml(bibtex)}</pre>
    `;

    card.querySelector(".toggle-bib").addEventListener("click", () => {
      card.querySelector(".bibtex-box").classList.toggle("open");
    });

    return card;
  }

  function buildBibtex(w, doi, year, venue) {
    const firstAuthor = w.authorships?.[0]?.author?.display_name?.split(" ").pop()?.toLowerCase() || "unknown";
    const key = `${firstAuthor}${year}`;
    const authors = (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean).join(" and ");
    return `@article{${key},\n  title={${w.title || ""}},\n  author={${authors}},\n  journal={${venue}},\n  year={${year}}${doi ? `,\n  doi={${doi}}` : ""}\n}`;
  }

  function sanitizeHttpUrl(raw) {
    if (!raw) return null;
    try {
      const u = new URL(String(raw));
      return (u.protocol === "https:" || u.protocol === "http:") ? u.href : null;
    } catch {
      return null;
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
})();
