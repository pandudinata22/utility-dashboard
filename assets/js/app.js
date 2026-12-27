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
import { refresh_pm_dashboard } from './modules/preventive-maintenance/pm_dashboard.js';
import { refresh_pm_task } from './modules/preventive-maintenance/pm_task.js';
import { refresh_pm_schedule } from './modules/preventive-maintenance/pm_schedule.js';
import { refresh_pm_execution } from './modules/preventive-maintenance/pm_execution.js';
import { refresh_pm_history } from './modules/preventive-maintenance/pm_history.js';
import { refresh_pm_analytics } from './modules/preventive-maintenance/pm_analytics.js';
import { refresh_pm_notifications } from './modules/preventive-maintenance/pm_notifications.js';
import { refresh_pm_inventory } from './modules/preventive-maintenance/pm_inventory.js';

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
  'pm-dashboard': refresh_pm_dashboard,
  'pm-task': refresh_pm_task,
  'pm-schedule': refresh_pm_schedule,
  'pm-execution': refresh_pm_execution,
  'pm-history': refresh_pm_history,
  'pm-analytics': refresh_pm_analytics,
  'pm-notifications': refresh_pm_notifications,
  'pm-inventory': refresh_pm_inventory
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
  if (key.startsWith('pm-')) location.hash = key;
  if (key === 'overview') pageView.innerHTML = overviewHTML;

  const isWorkOrder = key === 'work-order';
  pageView.hidden = isWorkOrder;
  workOrderMount.hidden = !isWorkOrder;
  document.querySelector('.page-heading').hidden = isWorkOrder;

  // Filter periode hanya digunakan pada halaman monitoring dan overview.
  const periodFilter = document.querySelector('.filter-bar');
  if (periodFilter) {
    const hidePeriod = ['master_batas', 'utility_maps', 'work-order', 'project-management', 'pm-dashboard', 'pm-task', 'pm-schedule', 'pm-execution', 'pm-history', 'pm-analytics', 'pm-inventory', 'pm-notifications'].includes(key);
    periodFilter.style.display = hidePeriod ? 'none' : '';
    periodFilter.hidden = hidePeriod;
  }

  refreshCurrentPage();
}
getPeriod = initDateFilter(refreshCurrentPage);
window.addEventListener('pm:navigate', e => { location.hash = e.detail; navigate(e.detail); });
window.addEventListener('pm:refresh', () => refreshCurrentPage());
initNavigation({ onNavigate: navigate });
document.getElementById('refreshButton').addEventListener('click', refreshCurrentPage);
refreshOverview(getPeriod);
