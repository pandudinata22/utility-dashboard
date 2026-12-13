import { initNavigation } from './core/navigation.js';
import { initDateFilter } from './core/date-filter.js';
import { refreshOverview } from './modules/overview.js';
import { refreshCompressor } from './modules/compressor.js';
import { refresh_n2_generator } from './modules/n2-generator.js';
import { refresh_boiler } from './modules/boiler.js';
import { refresh_wtp } from './modules/wtp.js';
import { refresh_lvmdp } from './modules/lvmdp.js';
import { refresh_energy } from './modules/energy.js';
import { refresh_gas } from './modules/gas.js';
import { refresh_water } from './modules/water.js';
import { refresh_cleanliness } from './modules/cleanliness.js';

const pageView = document.getElementById('pageView');
const overviewHTML = pageView.innerHTML;
let getPeriod;
let currentPage = 'overview';
const refreshers = {
  overview: () => refreshOverview(getPeriod),
  kompresor: () => refreshCompressor(getPeriod),
  n2_generator: () => refresh_n2_generator(getPeriod),
  boiler: () => refresh_boiler(getPeriod),
  wtp: () => refresh_wtp(getPeriod),
  lvmdp: () => refresh_lvmdp(getPeriod),
  energi: () => refresh_energy(getPeriod),
  gas: () => refresh_gas(getPeriod),
  air: () => refresh_water(getPeriod),
  kebersihan: () => refresh_cleanliness(getPeriod)
};
function refreshCurrentPage() { (refreshers[currentPage] || (() => {}))(); }
function navigate(key) {
  currentPage = key;
  if (key === 'overview') pageView.innerHTML = overviewHTML;
  if (refreshers[key]) refreshCurrentPage();
  else pageView.innerHTML = `<section class="card placeholder"><div class="placeholder-icon">▤</div><h2>Halaman ${key}</h2><p>Modul ini belum termasuk dalam paket monitoring equipment.</p></section>`;
}
getPeriod = initDateFilter(refreshCurrentPage);
initNavigation({ onNavigate: navigate });
document.getElementById('refreshButton').addEventListener('click', refreshCurrentPage);
refreshOverview(getPeriod);
