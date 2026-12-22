'use dom';

import React, { useEffect, useRef } from 'react';
import { Chart, CategoryScale, LinearScale, LineController, LineElement, PointElement, Filler, Tooltip } from 'chart.js';

Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Filler, Tooltip);

function drawActivity(canvas, days, palette) {
  const { active, joins, grid, muted } = palette;
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const series = (key, label, color) => ({
    label, data: days.map(day => day[key]), borderColor: color, borderWidth: 2.5,
    cubicInterpolationMode: 'monotone', pointRadius: days.length <= 7 ? 3 : 0,
    pointBackgroundColor: color, pointBorderWidth: 0, pointHoverRadius: 5,
    fill: key === 'active', backgroundColor: ({ chart }) => {
      const gradient = chart.ctx.createLinearGradient(0, 0, 0, chart.height);
      gradient.addColorStop(0, color + '55');
      gradient.addColorStop(1, color + '00');
      return gradient;
    },
  });
  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: days.map(day => date.format(new Date(day.date + 'T00:00:00Z'))),
      datasets: [series('active', 'Active senders', active), series('joins', 'New users', joins)],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 6, right: 3 } },
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: '#101827', padding: 11, cornerRadius: 10, displayColors: false },
      },
      scales: {
        x: {
          grid: { display: false }, border: { display: false },
          ticks: { color: muted, maxRotation: 0, autoSkip: false, font: { size: 11 }, padding: 6,
            callback: function(value, i) {
              const end = days.length - 1;
              return [0, Math.round(end / 3), Math.round(2 * end / 3), end].includes(i) ? this.getLabelForValue(value) : '';
            },
          },
        },
        y: {
          beginAtZero: true, suggestedMax: 3, border: { display: false, dash: [3, 4] },
          grid: { color: grid, drawTicks: false },
          ticks: { color: muted, precision: 0, maxTicksLimit: 5, padding: 7, font: { size: 11 } },
        },
      },
    },
  });
}

export default function OwnerChart({ days, palette, embedded }) {
  const canvas = useRef(null);
  useEffect(() => {
    const chart = drawActivity(canvas.current, days, palette);
    return () => chart.destroy();
  }, [days, palette]);
  return (
    <div style={{ position: embedded ? 'fixed' : 'relative', inset: 0, height: 166, width: '100%' }}>
      <canvas ref={canvas} role="img" aria-label={days.map(d => d.date + ': ' + d.active + ' active senders, ' + d.joins + ' new users').join('. ')} />
    </div>
  );
}
