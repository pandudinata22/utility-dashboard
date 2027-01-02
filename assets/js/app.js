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
import { refreshDataInput } from './modules/data-input.js';
import { refreshDataExplorer } from './modules/data-explorer.js';
import { refreshMasterBatas } from './modules/master-batas.js';
import { refreshUtilityMaps } from './modules/utility-maps.js';
import { refreshChemicalStock } from './modules/chemical-stock.js';
import { refreshWorkOrder } from './modules/work-order.js';
import { refreshProjectManagement } from './modules/project-management.js';
import { refreshPmTaskManagement } from './modules/pm_task_management.js';
import { refreshPmSchedule } from './modules/pm_schedule.js';

const pageView = document.getElementById('pageView');
const overviewHTML = pageView.innerHTML;
const workOrderMount = document.getElementById('workOrderMount');
let getPeriod;
let currentPage = 'overview';
const refreshers = {
  overview: refreshOverview,
  kompresor: refreshCompressor,
  n2_generator: refresh_n2_generator,
  boiler: refresh_boiler,
  wtp: refresh_wtp,
  lvmdp: refresh_lvmdp,
  energi: refresh_energy,
  gas: refresh_gas,
  air: refresh_water,
  kebersihan: refresh_cleanliness,
  input: refreshDataInput,
  explorer: refreshDataExplorer,
  master_batas: refreshMasterBatas,
  utility_maps: refreshUtilityMaps,
  'chemical-stock': refreshChemicalStock,
  'work-order': refreshWorkOrder,
  'project-management': refreshProjectManagement,
  'preventive-maintenance': refreshPmSchedule
};
function refreshCurrentPage() {
  const fn = refreshers[currentPage];
  if (!fn) return;

  try {
    const result = fn(getPeriod);
    if (result && typeof result.catch === 'function') {
      result.catch(error => {
        console.error(`Gagal memuat halaman ${currentPage}:`, error);
        const dbStatus = document.getElementById('databaseStatus');
        if (dbStatus) {
          dbStatus.className = 'connection error';
          dbStatus.textContent = `Gagal memuat ${currentPage}: ${error?.message || error}`;
        }
      });
    }
  } catch (error) {
    console.error(`Gagal memuat halaman ${currentPage}:`, error);
  }
}
function navigate(key) {
  currentPage = key;
  if (key === 'overview') pageView.innerHTML = overviewHTML;

  const isWorkOrder = key === 'work-order';
  pageView.hidden = isWorkOrder;
  workOrderMount.hidden = !isWorkOrder;
  document.querySelector('.page-heading').hidden = isWorkOrder;

  // Filter periode hanya digunakan pada halaman monitoring dan overview.
  const periodFilter = document.querySelector('.filter-bar');
  if (periodFilter) {
    const hidePeriod = ['master_batas', 'utility_maps', 'work-order', 'project-management', 'preventive-maintenance'].includes(key);
    periodFilter.style.display = hidePeriod ? 'none' : '';
    periodFilter.hidden = hidePeriod;
  }

  refreshCurrentPage();
}
getPeriod = initDateFilter(refreshCurrentPage);
initNavigation({ onNavigate: navigate });
document.getElementById('refreshButton').addEventListener('click', refreshCurrentPage);
refreshOverview(getPeriod);
