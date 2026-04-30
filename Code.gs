
/**
 * BACKEND API - GOOGLE APPS SCRIPT
 * Alimentación del bebé V4
 *
 * Este archivo va en Apps Script.
 *
 * 1. Pega aquí el ID de tu Google Sheet.
 * 2. Ejecuta setupBabyApp().
 * 3. Implementa como Aplicación Web.
 * 4. Copia la URL de implementación y pégala en app.js:
 *    const GOOGLE_SCRIPT_URL = '...';
 */

const SPREADSHEET_ID = 'PEGA_AQUI_EL_ID_DE_TU_GOOGLE_SHEET';

const SHEET_NAMES = {
  FEEDING: 'Alimentacion',
  CONFIG: 'Config',
  BABY: 'Bebe'
};

const OZ_TO_ML = 29.5735;

const FEEDING_HEADERS = [
  'id',
  'fecha',
  'hora',
  'timestamp',
  'tipo_alimentacion',
  'pecho',
  'duracion_min',
  'cantidad_oz',
  'cantidad_ml',
  'formula_marca',
  'formula_preparacion',
  'tolerancia',
  'regurgito',
  'panal',
  'observaciones',
  'cuidador',
  'created_at',
  'updated_at'
];

function getDB_() {
  if (!SPREADSHEET_ID || SPREADSHEET_ID === 'PEGA_AQUI_EL_ID_DE_TU_GOOGLE_SHEET') {
    throw new Error('Debes pegar el SPREADSHEET_ID en Code.gs');
  }
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function setupBabyApp() {
  const ss = getDB_();

  const feeding = getOrCreateSheet_(ss, SHEET_NAMES.FEEDING);
  setupHeaderPreservingData_(feeding, FEEDING_HEADERS);
  feeding.setFrozenRows(1);
  feeding.getRange('B:C').setNumberFormat('@'); // fecha y hora como texto para evitar conversiones raras
  feeding.autoResizeColumns(1, FEEDING_HEADERS.length);

  const config = getOrCreateSheet_(ss, SHEET_NAMES.CONFIG);
  if (config.getLastRow() === 0) {
    config.getRange(1, 1, 9, 2).setValues([
      ['app_nombre', 'Mi Bebé - Alimentación'],
      ['bebe_nombre', 'Mi bebé'],
      ['unidad_principal', 'oz'],
      ['conversion_oz_ml', OZ_TO_ML],
      ['recordatorio_min_formula', 180],
      ['recordatorio_min_lactancia', 120],
      ['alerta_max_horas_sin_registro', 4],
      ['zona_horaria', Session.getScriptTimeZone()],
      ['version', '4.0.0']
    ]);
  }

  const baby = getOrCreateSheet_(ss, SHEET_NAMES.BABY);
  if (baby.getLastRow() === 0) {
    baby.getRange(1, 1, 6, 2).setValues([
      ['nombre', 'Mi bebé'],
      ['fecha_nacimiento', ''],
      ['peso_nacimiento_kg', ''],
      ['notas_medicas', ''],
      ['pediatra', ''],
      ['telefono_pediatra', '']
    ]);
  }

  return {
    ok: true,
    message: 'Base creada correctamente.',
    spreadsheetUrl: ss.getUrl()
  };
}

/**
 * GET API
 * Ejemplos:
 * ?action=config
 * ?action=day&date=2026-04-30
 * ?action=month&year=2026&month=3
 * ?action=stats&days=14
 */
function doGet(e) {
  try {
    const action = (e.parameter.action || '').toLowerCase();
    let result;

    if (action === 'config') {
      result = apiGetConfig_();
    } else if (action === 'day') {
      result = apiGetDay_(e.parameter.date);
    } else if (action === 'month') {
      result = apiGetMonth_(Number(e.parameter.year), Number(e.parameter.month));
    } else if (action === 'stats') {
      result = apiGetLastDays_(Number(e.parameter.days || 14));
    } else if (action === 'setup') {
      result = setupBabyApp();
    } else {
      result = { ok: true, message: 'API activa', actions: ['config', 'day', 'month', 'stats', 'setup'] };
    }

    return json_(result);
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}

/**
 * POST API
 * Body JSON:
 * { "action": "save", "payload": {...} }
 * { "action": "update", "id": "...", "payload": {...} }
 * { "action": "delete", "id": "..." }
 */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = String(body.action || '').toLowerCase();
    let result;

    if (action === 'save') {
      result = apiSaveFeeding_(body.payload);
    } else if (action === 'update') {
      result = apiUpdateFeeding_(body.id, body.payload);
    } else if (action === 'delete') {
      result = apiDeleteFeeding_(body.id);
    } else {
      throw new Error('Acción POST no válida.');
    }

    return json_(result);
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}

function apiGetConfig_() {
  setupBabyApp();
  const ss = getDB_();

  return {
    ok: true,
    config: sheetKeyValueToObject_(ss.getSheetByName(SHEET_NAMES.CONFIG)),
    baby: sheetKeyValueToObject_(ss.getSheetByName(SHEET_NAMES.BABY)),
    spreadsheetUrl: ss.getUrl()
  };
}

function apiGetDay_(dateStr) {
  setupBabyApp();

  const rows = getFeedingObjects_();
  const normalizedDate = normalizeDate_(dateStr);

  const selected = rows
    .filter(r => normalizeDate_(r.fecha) === normalizedDate)
    .sort((a, b) => String(a.hora).localeCompare(String(b.hora)));

  return {
    ok: true,
    date: dateStr,
    records: selected,
    summary: buildDaySummary_(selected),
    lastRecord: getLastRecord_(rows)
  };
}

function apiGetMonth_(year, monthIndexZeroBased) {
  setupBabyApp();

  const rows = getFeedingObjects_();
  const month = Number(monthIndexZeroBased) + 1;
  const prefix = `${year}-${String(month).padStart(2, '0')}`;

  const grouped = {};
  rows
    .filter(r => String(normalizeDate_(r.fecha)).startsWith(prefix))
    .forEach(r => {
      if (!grouped[r.fecha]) {
        grouped[r.fecha] = { total: 0, oz: 0, ml: 0, lactancia: 0, formula: 0, mixta: 0 };
      }

      grouped[r.fecha].total++;
      grouped[r.fecha].oz += Number(r.cantidad_oz || 0);
      grouped[r.fecha].ml += Number(r.cantidad_ml || 0);

      if (r.tipo_alimentacion === 'Lactancia materna') grouped[r.fecha].lactancia++;
      if (r.tipo_alimentacion === 'Fórmula') grouped[r.fecha].formula++;
      if (r.tipo_alimentacion === 'Mixta') grouped[r.fecha].mixta++;
    });

  return { ok: true, days: grouped };
}

function apiGetLastDays_(days) {
  setupBabyApp();

  const n = Math.max(1, Number(days || 14));
  const rows = getFeedingObjects_();
  const today = new Date();
  const tz = Session.getScriptTimeZone();

  const result = [];

  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);

    const dateStr = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    const dayRows = rows.filter(r => normalizeDate_(r.fecha) === dateStr);

    result.push({
      fecha: dateStr,
      ...buildDaySummary_(dayRows)
    });
  }

  return { ok: true, days: result };
}

function apiSaveFeeding_(payload) {
  setupBabyApp();
  validatePayload_(payload);

  const sheet = getDB_().getSheetByName(SHEET_NAMES.FEEDING);
  const now = new Date();

  const cantidadOz = Number(payload.cantidad_oz || 0);
  const cantidadMl = Math.round(cantidadOz * OZ_TO_ML);

  const record = {
    id: Utilities.getUuid(),
    fecha: normalizeDate_(payload.fecha),
    hora: normalizeTime_(payload.hora),
    timestamp: `${normalizeDate_(payload.fecha)}T${normalizeTime_(payload.hora)}:00`,
    tipo_alimentacion: payload.tipo_alimentacion,
    pecho: payload.pecho || '',
    duracion_min: Number(payload.duracion_min || 0),
    cantidad_oz: cantidadOz,
    cantidad_ml: cantidadMl,
    formula_marca: payload.formula_marca || '',
    formula_preparacion: payload.formula_preparacion || '',
    tolerancia: payload.tolerancia || 'Normal',
    regurgito: payload.regurgito || 'No',
    panal: payload.panal || 'No registrado',
    observaciones: payload.observaciones || '',
    cuidador: payload.cuidador || '',
    created_at: now,
    updated_at: now
  };

  sheet.appendRow(FEEDING_HEADERS.map(h => record[h]));

  return { ok: true, record };
}

function apiUpdateFeeding_(id, payload) {
  setupBabyApp();
  validatePayload_(payload);

  const sheet = getDB_().getSheetByName(SHEET_NAMES.FEEDING);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');

  for (let i = 1; i < data.length; i++) {
    if (data[i][idCol] === id) {
      const cantidadOz = Number(payload.cantidad_oz || 0);
      const cantidadMl = Math.round(cantidadOz * OZ_TO_ML);

      const updated = {
        id,
        fecha: normalizeDate_(payload.fecha),
        hora: normalizeTime_(payload.hora),
        timestamp: `${normalizeDate_(payload.fecha)}T${normalizeTime_(payload.hora)}:00`,
        tipo_alimentacion: payload.tipo_alimentacion,
        pecho: payload.pecho || '',
        duracion_min: Number(payload.duracion_min || 0),
        cantidad_oz: cantidadOz,
        cantidad_ml: cantidadMl,
        formula_marca: payload.formula_marca || '',
        formula_preparacion: payload.formula_preparacion || '',
        tolerancia: payload.tolerancia || 'Normal',
        regurgito: payload.regurgito || 'No',
        panal: payload.panal || 'No registrado',
        observaciones: payload.observaciones || '',
        cuidador: payload.cuidador || '',
        created_at: data[i][headers.indexOf('created_at')] || new Date(),
        updated_at: new Date()
      };

      sheet.getRange(i + 1, 1, 1, FEEDING_HEADERS.length).setValues([FEEDING_HEADERS.map(h => updated[h])]);

      return { ok: true, record: updated };
    }
  }

  throw new Error('No se encontró el registro.');
}

function apiDeleteFeeding_(id) {
  setupBabyApp();

  const sheet = getDB_().getSheetByName(SHEET_NAMES.FEEDING);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');

  for (let i = 1; i < data.length; i++) {
    if (data[i][idCol] === id) {
      sheet.deleteRow(i + 1);
      return { ok: true };
    }
  }

  throw new Error('No se encontró el registro.');
}

function getFeedingObjects_() {
  const sheet = getDB_().getSheetByName(SHEET_NAMES.FEEDING);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) return [];

  const headers = values[0];

  return values.slice(1).filter(row => row[0]).map(row => {
    const obj = {};

    headers.forEach((h, idx) => {
      let value = row[idx];

      if (h === 'fecha') {
        value = normalizeDate_(value);
      }

      if (h === 'hora') {
        value = normalizeTime_(value);
      }

      obj[h] = value;
    });

    return obj;
  });
}

function buildDaySummary_(records) {
  const total = records.length;
  const oz = round1_(records.reduce((sum, r) => sum + Number(r.cantidad_oz || 0), 0));
  const ml = Math.round(records.reduce((sum, r) => sum + Number(r.cantidad_ml || 0), 0));
  const lactancia = records.filter(r => r.tipo_alimentacion === 'Lactancia materna').length;
  const formula = records.filter(r => r.tipo_alimentacion === 'Fórmula').length;
  const mixta = records.filter(r => r.tipo_alimentacion === 'Mixta').length;
  const extraida = records.filter(r => r.tipo_alimentacion === 'Leche extraída').length;
  const duracion = records.reduce((sum, r) => sum + Number(r.duracion_min || 0), 0);
  const regurgitos = records.filter(r => r.regurgito === 'Sí' || r.regurgito === 'Leve').length;

  return { total, oz, ml, lactancia, formula, mixta, extraida, duracion, regurgitos };
}

function getLastRecord_(rows) {
  if (!rows.length) return null;

  return rows
    .slice()
    .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))[0];
}

function validatePayload_(payload) {
  if (!payload) throw new Error('No se recibió información.');
  if (!payload.fecha) throw new Error('Debe indicar la fecha.');
  if (!payload.hora) throw new Error('Debe indicar la hora.');
  if (!payload.tipo_alimentacion) throw new Error('Debe indicar el tipo de alimentación.');

  const type = payload.tipo_alimentacion;

  if ((type === 'Fórmula' || type === 'Mixta' || type === 'Leche extraída') && Number(payload.cantidad_oz || 0) <= 0) {
    throw new Error('Debes registrar la cantidad en onzas.');
  }

  if ((type === 'Lactancia materna' || type === 'Mixta') && Number(payload.duracion_min || 0) <= 0) {
    throw new Error('Debes registrar la duración aproximada de lactancia.');
  }
}

function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function setupHeaderPreservingData_(sheet, desiredHeaders) {
  const lastRow = sheet.getLastRow();

  if (lastRow === 0) {
    sheet.getRange(1, 1, 1, desiredHeaders.length).setValues([desiredHeaders]);
    styleHeader_(sheet, desiredHeaders.length);
    return;
  }

  const lastCol = Math.max(sheet.getLastColumn(), desiredHeaders.length);
  const oldHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].filter(String);

  if (oldHeaders.join('|') === desiredHeaders.join('|')) {
    styleHeader_(sheet, desiredHeaders.length);
    return;
  }

  const data = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, oldHeaders.length).getValues() : [];
  const migrated = data.map(row => {
    const oldObj = {};
    oldHeaders.forEach((h, idx) => oldObj[h] = row[idx]);

    const cantidadOz = oldObj.cantidad_oz
      ? Number(oldObj.cantidad_oz)
      : oldObj.cantidad_ml
        ? Math.round((Number(oldObj.cantidad_ml) / OZ_TO_ML) * 2) / 2
        : 0;

    const cantidadMl = oldObj.cantidad_ml
      ? Number(oldObj.cantidad_ml)
      : Math.round(cantidadOz * OZ_TO_ML);

    const newObj = {
      ...oldObj,
      cantidad_oz: cantidadOz,
      cantidad_ml: cantidadMl
    };

    return desiredHeaders.map(h => newObj[h] || '');
  });

  sheet.clear();
  sheet.getRange(1, 1, 1, desiredHeaders.length).setValues([desiredHeaders]);

  if (migrated.length) {
    sheet.getRange(2, 1, migrated.length, desiredHeaders.length).setValues(migrated);
  }

  styleHeader_(sheet, desiredHeaders.length);
}

function styleHeader_(sheet, width) {
  sheet.getRange(1, 1, 1, width)
    .setFontWeight('bold')
    .setBackground('#fef3c7')
    .setFontColor('#111827');
}

function sheetKeyValueToObject_(sheet) {
  const values = sheet.getDataRange().getValues();
  const obj = {};

  values.forEach(row => {
    if (row[0]) obj[row[0]] = row[1];
  });

  return obj;
}

function round1_(n) {
  return Math.round(Number(n || 0) * 10) / 10;
}


function normalizeDate_(value) {
  if (!value) {
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }

  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }

  const text = String(value).trim();

  // yyyy-MM-dd
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }

  // dd/MM/yyyy o dd-MM-yyyy
  const local = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (local) {
    const d = String(local[1]).padStart(2, '0');
    const m = String(local[2]).padStart(2, '0');
    const y = local[3];
    return `${y}-${m}-${d}`;
  }

  const parsed = new Date(text);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }

  return text;
}

function normalizeTime_(value) {
  if (!value) {
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm');
  }

  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'HH:mm');
  }

  const text = String(value).trim();

  // HH:mm o HH:mm:ss
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    return `${String(match[1]).padStart(2, '0')}:${match[2]}`;
  }

  const parsed = new Date(text);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone(), 'HH:mm');
  }

  return text;
}

function json_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
