import { initNavigation } from './core/navigation.js';
import { initDateFilter } from './core/date-filter.js';
import { refreshOverview } from './modules/overview.js';
import { refreshCompressor } from './modules/compressor.js';

const pageView = document.getElementById('pageView');
const overviewHTML = pageView.innerHTML;
let getPeriod;
let currentPage = 'overview';

function placeholder(key, title) {
    pageView.innerHTML = `<section class="card placeholder"><div class="placeholder-icon">▤</div><h2>${title}</h2><p>Kerangka halaman telah disiapkan. Implementasi tabel, grafik, filter khusus, dan form yang terhubung ke tabel <code>${key}</code> dikerjakan pada tahap modul berikutnya.</p><span class="tag">UI SCAFFOLD · BELUM LIVE</span></section>`;
}

function refreshCurrentPage() {
    if (currentPage === 'overview') refreshOverview(getPeriod);
    else if (currentPage === 'kompresor') refreshCompressor(getPeriod);
}

function navigate(key, meta) {
    currentPage = key;
    if (key === 'overview') {
        pageView.innerHTML = overviewHTML;
        refreshOverview(getPeriod);
    } else if (key === 'kompresor') {
        refreshCompressor(getPeriod);
    } else {
        placeholder(key, meta[0]);
    }
}

getPeriod = initDateFilter(refreshCurrentPage);
initNavigation({ onNavigate: navigate });
document.getElementById('refreshButton').addEventListener('click', refreshCurrentPage);
refreshOverview(getPeriod);
