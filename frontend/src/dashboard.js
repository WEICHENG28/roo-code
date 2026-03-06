import { renderStatCards } from './components/stat-card.js';

function formatSeconds(totalSeconds) {
  const value = Number(totalSeconds) || 0;
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const s = value % 60;
  return `${h}h ${m}m ${s}s`;
}

function toPercent(rate) {
  const value = Number(rate);
  if (!Number.isFinite(value)) {
    return '0%';
  }
  return `${Math.round(value * 100)}%`;
}

export function aggregateStats(rows) {
  const totalFocusSeconds = rows.reduce(
    (sum, row) => sum + (Number(row.focus_duration_seconds) || 0),
    0
  );

  const totalDistracted = rows.reduce(
    (sum, row) => sum + (Number(row.distracted_count) || 0),
    0
  );

  const avgFocusRate = rows.length
    ? rows.reduce((sum, row) => sum + (Number(row.focus_rate) || 0), 0) / rows.length
    : 0;

  return {
    totalFocusSeconds,
    totalDistracted,
    avgFocusRate,
    sessions: rows.length
  };
}

export function renderDashboard({ rows, health, backendProfile }) {
  const kpiGrid = document.getElementById('kpiGrid');
  const tableBody = document.getElementById('sessionTableBody');
  const systemInfo = document.getElementById('systemInfo');

  const summary = aggregateStats(rows);
  renderStatCards(kpiGrid, [
    { label: '累積專注時間', value: formatSeconds(summary.totalFocusSeconds) },
    { label: '平均專注率', value: toPercent(summary.avgFocusRate) },
    { label: '分心次數', value: String(summary.totalDistracted) },
    { label: '統計樣本數', value: String(summary.sessions) }
  ]);

  tableBody.innerHTML = '';
  if (!rows.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td colspan="5">尚無統計資料</td>';
    tableBody.appendChild(tr);
  } else {
    rows.forEach((row) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${row.session_id || row.id || '-'}</td>
        <td>${formatSeconds(row.focus_duration_seconds || 0)}</td>
        <td>${toPercent(row.focus_rate || 0)}</td>
        <td>${row.distracted_count ?? 0}</td>
        <td>${row.ended_at ? new Date(row.ended_at).toLocaleString() : '-'}</td>
      `;
      tableBody.appendChild(tr);
    });
  }

  systemInfo.textContent = JSON.stringify(
    {
      backend_profile: backendProfile,
      health_status: health?.body?.status || 'unknown',
      health_dependencies: health?.body?.dependencies || null,
      refreshed_at: new Date().toISOString()
    },
    null,
    2
  );
}

