
/**
 * FRONTEND JS - V4
 *
 * Pega aquí la URL de implementación de tu Apps Script.
 *
 * Ejemplo:
 * const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxxxxxxx/exec';
 */

const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyl0FRUHcUuE0NAXBgBqDKb_CtEVDUPwj7Qafla8VoY6VIGynhbMtZzyjjS1dzhwwsHdQ/exec';

const OZ_TO_ML = 29.5735;

const state = {
  today: toDateInput(new Date()),
  selectedDate: toDateInput(new Date()),
  current: new Date(),
  monthData: {},
  records: [],
  babyName: 'Mi bebé',
  loadingCount: 0,
  autoRefreshTimer: null
};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  setDefaultDateTime();
  showLoading('Cargando app...', 'Conectando con Google Sheet');

  try {
    const res = await apiGet('config');

    if (res?.baby?.nombre) {
      state.babyName = res.baby.nombre;
      document.getElementById('babyTitle').textContent = `👶 ${state.babyName}`;
    }

    await loadMonth();
    await loadDay(state.selectedDate);
    await loadStats();
    showToast('App sincronizada.');
  } catch (error) {
    showError(error);
  } finally {
    hideLoading();
  }
}

/* =========================
   API CLIENT
========================= */

function assertApiUrl() {
  if (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL.includes('PEGA_AQUI')) {
    throw new Error('Falta configurar GOOGLE_SCRIPT_URL en app.js');
  }
}

async function apiGet(action, params = {}) {
  assertApiUrl();

  const url = new URL(GOOGLE_SCRIPT_URL);
  url.searchParams.set('action', action);

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url.toString(), {
    method: 'GET'
  });

  const data = await response.json();

  if (!data.ok) {
    throw new Error(data.error || 'Error en la API');
  }

  return data;
}

async function apiPost(action, body = {}) {
  assertApiUrl();

  const response = await fetch(GOOGLE_SCRIPT_URL, {
    method: 'POST',
    body: JSON.stringify({
      action,
      ...body
    })
  });

  const data = await response.json();

  if (!data.ok) {
    throw new Error(data.error || 'Error en la API');
  }

  return data;
}

/* =========================
   CALENDARIO
========================= */

function renderCalendar() {
  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = '';

  const formatter = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' });
  document.getElementById('monthTitle').textContent = formatter.format(state.current);

  ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(d => {
    const el = document.createElement('div');
    el.className = 'py-2 text-center text-[11px] font-black text-slate-400';
    el.textContent = d;
    grid.appendChild(el);
  });

  const year = state.current.getFullYear();
  const month = state.current.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - startOffset);

  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);

    const dateStr = toDateInput(d);
    const data = state.monthData[dateStr];

    const day = document.createElement('button');
    const isSelected = dateStr === state.selectedDate;
    const isToday = dateStr === state.today;
    const isOther = d.getMonth() !== month;

    day.className = [
      'aspect-square rounded-2xl border text-sm font-black transition active:scale-95',
      isSelected ? 'border-orange-500 bg-orange-500 text-white shadow-lg shadow-orange-200' : 'border-orange-100 bg-orange-50 text-slate-700',
      isToday && !isSelected ? 'ring-2 ring-rose-300' : '',
      isOther ? 'opacity-25' : ''
    ].join(' ');

    day.onclick = async () => {
      showLoading('Actualizando día...', 'Consultando registros del día');

      try {
        state.selectedDate = dateStr;
        document.getElementById('fecha').value = dateStr;
        renderCalendar();
        await loadDay(dateStr);
        showView('Calendar');
      } catch (error) {
        showError(error);
      } finally {
        hideLoading();
      }
    };

    day.innerHTML = `
      <span>${d.getDate()}</span>
      <span class="mt-1 flex h-2 items-center justify-center gap-0.5">
        ${data ? '<i class="h-1.5 w-1.5 rounded-full bg-current opacity-70"></i>'.repeat(Math.min(3, data.total)) : ''}
      </span>
    `;

    grid.appendChild(day);
  }
}

async function loadMonth() {
  const res = await apiGet('month', {
    year: state.current.getFullYear(),
    month: state.current.getMonth()
  });

  state.monthData = res.days || {};
  renderCalendar();
}

async function loadDay(dateStr) {
  const res = await apiGet('day', { date: dateStr });

  state.records = res.records || [];
  renderRecords();
  updateHero(res.summary, res.lastRecord);
}

function renderRecords() {
  const list = document.getElementById('recordsList');
  document.getElementById('selectedDateTitle').textContent = `Registros: ${formatDate(state.selectedDate)}`;

  if (!state.records.length) {
    list.innerHTML = `
      <div class="rounded-3xl border border-dashed border-orange-200 bg-orange-50 p-6 text-center">
        <div class="text-4xl">🍼</div>
        <p class="mt-2 text-sm font-bold text-slate-500">Todavía no hay registros para este día.</p>
      </div>
    `;
    return;
  }

  list.innerHTML = state.records.map(r => `
    <div class="mb-3 rounded-3xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-base font-black">${escapeHtml(r.hora)} · ${iconType(r.tipo_alimentacion)} ${escapeHtml(r.tipo_alimentacion)}</p>
          <div class="mt-1 flex flex-wrap gap-1.5">
            ${detailBadges(r)}
          </div>
        </div>
        <button class="rounded-2xl bg-white px-3 py-2 text-xs font-black text-orange-700 shadow" onclick='editRecord(${JSON.stringify(r)})'>Editar</button>
      </div>
      <p class="mt-2 text-xs font-bold leading-relaxed text-slate-500">
        Tolerancia: ${escapeHtml(r.tolerancia || 'No registrado')} ·
        Regurgitó: ${escapeHtml(r.regurgito || 'No')} ·
        Pañal: ${escapeHtml(r.panal || 'No registrado')}
        ${r.observaciones ? '<br>Nota: ' + escapeHtml(r.observaciones) : ''}
      </p>
    </div>
  `).join('');
}

function updateHero(summary, last) {
  document.getElementById('statTotal').textContent = summary?.total || 0;
  document.getElementById('statOz').textContent = summary?.oz || 0;
  document.getElementById('statDuration').textContent = summary?.duracion || 0;

  if (last) {
    const detail = Number(last.cantidad_oz || 0) ? ` · ${last.cantidad_oz} oz` : '';

    document.getElementById('lastFeedText').textContent =
      `Último registro: ${formatDate(last.fecha)} ${last.hora} · ${last.tipo_alimentacion}${detail}`;
  } else {
    document.getElementById('lastFeedText').textContent = 'Aún no hay registros guardados.';
  }
}

/* =========================
   FORMULARIO
========================= */

async function saveFeeding(event) {
  event.preventDefault();

  setSavingState(true);
  showLoading('Guardando registro...', 'Sincronizando con Google Sheet');

  try {
    const payload = {
      fecha: val('fecha'),
      hora: val('hora'),
      tipo_alimentacion: val('tipo_alimentacion'),
      pecho: val('pecho'),
      duracion_min: val('duracion_min'),
      cantidad_oz: val('cantidad_oz'),
      formula_marca: val('formula_marca'),
      formula_preparacion: val('formula_preparacion'),
      tolerancia: val('tolerancia'),
      regurgito: val('regurgito'),
      panal: val('panal'),
      observaciones: val('observaciones'),
      cuidador: val('cuidador')
    };

    const id = val('recordId');

    if (id) {
      await apiPost('update', { id, payload });
    } else {
      await apiPost('save', { payload });
    }

    showToast(id ? 'Registro actualizado.' : 'Registro guardado.');

    state.selectedDate = payload.fecha;

    resetForm();

    await loadMonth();
    await loadDay(state.selectedDate);
    await loadStats();

    showView('Calendar');
    scheduleAutoRefresh();
  } catch (error) {
    showError(error);
  } finally {
    setSavingState(false);
    hideLoading();
  }
}

function editRecord(r) {
  document.getElementById('recordId').value = r.id;
  document.getElementById('fecha').value = r.fecha;
  document.getElementById('hora').value = r.hora;

  setType(r.tipo_alimentacion);

  document.getElementById('pecho').value = r.pecho || '';
  document.getElementById('duracion_min').value = r.duracion_min || '';
  document.getElementById('cantidad_oz').value = r.cantidad_oz || '';
  document.getElementById('formula_marca').value = r.formula_marca || '';
  document.getElementById('formula_preparacion').value = r.formula_preparacion || '';
  document.getElementById('tolerancia').value = r.tolerancia || 'Normal';
  document.getElementById('regurgito').value = r.regurgito || 'No';
  document.getElementById('panal').value = r.panal || 'No registrado';
  document.getElementById('observaciones').value = r.observaciones || '';
  document.getElementById('cuidador').value = r.cuidador || '';

  document.getElementById('saveBtn').textContent = 'Actualizar registro';
  document.getElementById('deleteBtn').classList.remove('hidden');

  updateMlPreview();
  showView('Form');
}

async function deleteCurrent() {
  showLoading('Eliminando registro...', 'Actualizando Google Sheet');

  try {
    const id = val('recordId');

    if (!id) return;
    if (!confirm('¿Eliminar este registro?')) return;

    await apiPost('delete', { id });

    showToast('Registro eliminado.');

    resetForm();

    await loadMonth();
    await loadDay(state.selectedDate);
    await loadStats();

    showView('Calendar');
    scheduleAutoRefresh();
  } catch (error) {
    showError(error);
  } finally {
    hideLoading();
  }
}

function setType(type) {
  document.getElementById('tipo_alimentacion').value = type;

  document.querySelectorAll('#typeChips .chip').forEach(btn => {
    const isActive =
      (type === 'Lactancia materna' && btn.textContent.includes('Lactancia')) ||
      (type === 'Fórmula' && btn.textContent.includes('Fórmula')) ||
      (type === 'Mixta' && btn.textContent.includes('Mixta')) ||
      (type === 'Leche extraída' && btn.textContent.includes('Extraída'));

    btn.className = isActive
      ? 'chip active shrink-0 rounded-full bg-orange-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-orange-200'
      : 'chip shrink-0 rounded-full border border-orange-100 bg-orange-50 px-4 py-3 text-sm font-black text-orange-800';
  });

  const isBreast = type === 'Lactancia materna' || type === 'Mixta';
  const isBottle = type === 'Fórmula' || type === 'Mixta' || type === 'Leche extraída';

  document.getElementById('breastFields').classList.toggle('hidden', !isBreast);
  document.getElementById('formulaFields').classList.toggle('hidden', !isBottle);
}

function updateMlPreview() {
  const oz = Number(val('cantidad_oz') || 0);
  document.getElementById('mlPreview').textContent = `Equivalencia aproximada: ${Math.round(oz * OZ_TO_ML)} ml`;
}

function resetForm() {
  document.getElementById('feedingForm').reset();
  document.getElementById('recordId').value = '';
  document.getElementById('fecha').value = state.selectedDate;
  document.getElementById('hora').value = currentTime();
  document.getElementById('saveBtn').textContent = 'Guardar registro';
  document.getElementById('deleteBtn').classList.add('hidden');

  setType('Lactancia materna');
  updateMlPreview();
}

function newRecord() {
  resetForm();
  showView('Form');
}

/* =========================
   GRÁFICO
========================= */

async function loadStats() {
  const days = Number(document.getElementById('rangeSelect')?.value || 14);
  const res = await apiGet('stats', { days });
  const rows = res.days || [];

  renderChart(rows);
  renderStatsCards(rows);
  renderStatsTable(rows);
}

function renderChart(rows) {
  const canvas = document.getElementById('feedingChart');
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 320;
  const height = 180;

  canvas.width = width * ratio;
  canvas.height = height * ratio;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const pad = { top: 18, right: 14, bottom: 34, left: 34 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;
  const maxOz = Math.max(1, ...rows.map(r => Number(r.oz || 0)));
  const stepX = rows.length > 1 ? chartW / (rows.length - 1) : chartW;

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#fed7aa';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px system-ui';

  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (chartH / 4) * i;

    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();

    const label = Math.round(maxOz - (maxOz / 4) * i);
    ctx.fillText(label + ' oz', 2, y + 3);
  }

  const points = rows.map((r, i) => {
    const x = pad.left + i * stepX;
    const y = pad.top + chartH - (Number(r.oz || 0) / maxOz) * chartH;
    return { x, y, value: Number(r.oz || 0), fecha: r.fecha };
  });

  ctx.beginPath();

  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fb7185';
  ctx.stroke();

  points.forEach(p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '10px system-ui';

  const labelEvery = rows.length > 14 ? 5 : rows.length > 7 ? 3 : 1;

  rows.forEach((r, i) => {
    if (i % labelEvery === 0 || i === rows.length - 1) {
      const p = points[i];

      ctx.save();
      ctx.translate(p.x, height - 14);
      ctx.rotate(-Math.PI / 5);
      ctx.fillText(shortDate(r.fecha), -12, 0);
      ctx.restore();
    }
  });
}

function renderStatsCards(rows) {
  const totalOz = rows.reduce((s, r) => s + Number(r.oz || 0), 0);
  const totalTomas = rows.reduce((s, r) => s + Number(r.total || 0), 0);
  const avgOz = rows.length ? totalOz / rows.length : 0;
  const maxDay = rows.slice().sort((a, b) => Number(b.oz || 0) - Number(a.oz || 0))[0];

  document.getElementById('statsCards').innerHTML = `
    <div class="rounded-3xl bg-rose-50 p-4">
      <p class="text-xs font-black text-rose-700">Total período</p>
      <p class="mt-1 text-2xl font-black">${round1(totalOz)} oz</p>
    </div>
    <div class="rounded-3xl bg-orange-50 p-4">
      <p class="text-xs font-black text-orange-700">Promedio diario</p>
      <p class="mt-1 text-2xl font-black">${round1(avgOz)} oz</p>
    </div>
    <div class="rounded-3xl bg-amber-50 p-4">
      <p class="text-xs font-black text-amber-700">Total tomas</p>
      <p class="mt-1 text-2xl font-black">${totalTomas}</p>
    </div>
    <div class="rounded-3xl bg-emerald-50 p-4">
      <p class="text-xs font-black text-emerald-700">Día más alto</p>
      <p class="mt-1 text-xl font-black">${maxDay ? round1(maxDay.oz) + ' oz' : '0 oz'}</p>
    </div>
  `;
}

function renderStatsTable(rows) {
  document.getElementById('statsTable').innerHTML = `
    <div class="overflow-hidden rounded-3xl border border-orange-100">
      <table class="w-full border-collapse bg-white text-sm">
        <thead class="bg-orange-50 text-xs font-black uppercase tracking-wide text-slate-500">
          <tr>
            <th class="px-3 py-3 text-left">Fecha</th>
            <th class="px-3 py-3 text-left">Tomas</th>
            <th class="px-3 py-3 text-left">Oz</th>
            <th class="px-3 py-3 text-left">Min</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr class="border-t border-orange-50">
              <td class="px-3 py-3 font-bold">${shortDate(r.fecha)}</td>
              <td class="px-3 py-3">${r.total}</td>
              <td class="px-3 py-3 font-black text-orange-700">${r.oz}</td>
              <td class="px-3 py-3">${r.duracion}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/* =========================
   UI Y HELPERS
========================= */

function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view${name}`).classList.add('active');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.className = 'nav-btn rounded-2xl px-2 py-3 text-xs font-black text-slate-500';
  });

  const index = name === 'Calendar' ? 0 : name === 'Form' ? 1 : 2;

  document.querySelectorAll('.nav-btn')[index].className =
    'nav-btn active rounded-2xl bg-orange-50 px-2 py-3 text-xs font-black text-orange-800';

  if (name === 'Stats') {
    showLoading('Actualizando gráfico...', 'Consultando evolución de alimentación');
    loadStats().catch(showError).finally(hideLoading);
  }
}

async function changeMonth(delta) {
  showLoading('Actualizando calendario...', 'Consultando registros del mes');

  try {
    state.current.setMonth(state.current.getMonth() + delta);
    await loadMonth();
  } catch (error) {
    showError(error);
  } finally {
    hideLoading();
  }
}

async function goToday() {
  showLoading('Actualizando día...', 'Consultando registros de hoy');

  try {
    state.selectedDate = state.today;
    state.current = new Date();
    document.getElementById('fecha').value = state.today;

    await loadMonth();
    await loadDay(state.today);
  } catch (error) {
    showError(error);
  } finally {
    hideLoading();
  }
}

function setDefaultDateTime() {
  document.getElementById('fecha').value = state.selectedDate;
  document.getElementById('hora').value = currentTime();
}

function detailBadges(r) {
  const badges = [];

  if (Number(r.cantidad_oz || 0)) badges.push(`${r.cantidad_oz} oz`);
  if (Number(r.cantidad_ml || 0)) badges.push(`≈ ${r.cantidad_ml} ml`);
  if (Number(r.duracion_min || 0)) badges.push(`${r.duracion_min} min`);
  if (r.pecho) badges.push(r.pecho);

  return (badges.length ? badges : ['Sin detalle'])
    .map(b => `<span class="rounded-full bg-orange-100 px-2 py-1 text-[11px] font-black text-orange-800">${escapeHtml(b)}</span>`)
    .join('');
}

function iconType(type) {
  if (type === 'Lactancia materna') return '🤱';
  if (type === 'Fórmula') return '🍼';
  if (type === 'Mixta') return '🤱🍼';
  if (type === 'Leche extraída') return '🥛';
  return '🍼';
}

function val(id) {
  return document.getElementById(id).value;
}

function currentTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function toDateInput(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseSafeDate(dateValue) {
  if (!dateValue) return new Date();

  if (dateValue instanceof Date && !isNaN(dateValue.getTime())) {
    return dateValue;
  }

  const value = String(dateValue).trim();

  // Soporta formato yyyy-MM-dd
  const isoDateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDateOnly) {
    const [, y, m, d] = isoDateOnly;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }

  // Soporta formato ISO completo: 2026-04-30T00:00:00.000Z
  const parsed = new Date(value);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  // Si viene un valor extraño, no rompe la app
  return new Date();
}

function formatDate(dateValue) {
  const date = parseSafeDate(dateValue);

  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: 'short'
  }).format(date);
}

function shortDate(dateValue) {
  const date = parseSafeDate(dateValue);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function round1(n) {
  return Math.round(Number(n || 0) * 10) / 10;
}

function showToast(msg) {
  const el = document.getElementById('toast');

  el.textContent = msg;
  el.classList.remove('opacity-0');
  el.classList.add('opacity-100');

  setTimeout(() => {
    el.classList.add('opacity-0');
    el.classList.remove('opacity-100');
  }, 2500);
}

function showError(err) {
  showToast(err?.message || String(err));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}


function showLoading(title = 'Actualizando...', subtitle = '') {
  console.log('[LOADING]', title);

  const el = document.getElementById('miniSync');
  const text = document.getElementById('miniSyncText');

  if (el) el.classList.remove('hidden');
  if (text) text.textContent = title;
}

function hideLoading() {
  const el = document.getElementById('miniSync');
  if (el) el.classList.add('hidden');
}