/**
 * Utility Maps — GD6 interactive distribution map.
 * Standalone map is embedded locally so the rest of the dashboard and Supabase
 * monitoring modules remain untouched.
 */
export function refreshUtilityMaps() {
  const root = document.getElementById("pageView");
  if (!root) return;

  root.innerHTML = `
    <section class="ud-head" style="margin-bottom:12px">
      <div>
        <span class="ud-kicker">ROADMAP UTILITY / DISTRIBUTION MAP</span>
        <h2>Utility Maps — Gedung 6</h2>
        <p>Peta interaktif distribusi listrik, air, nitrogen, dan compressed air khusus Gedung 6.</p>
      </div>
      <div class="ud-count"><strong>GD6</strong><span>Utility Network</span></div>
    </section>
    <section class="card" style="padding:0;overflow:hidden;border-radius:16px">
      <iframe
        src="assets/utility-maps/gd6.html"
        title="KOBE Utility Maps — Gedung 6"
        loading="eager"
        style="display:block;width:100%;height:calc(100vh - 220px);min-height:720px;border:0;background:#071326"
        allowfullscreen>
      </iframe>
    </section>
  `;
}
