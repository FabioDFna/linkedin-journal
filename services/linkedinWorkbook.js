const ExcelJS = require('exceljs');

class WorkbookImportError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WorkbookImportError';
  }
}

function normalizedText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function cellValue(cell) {
  const value = cell.value;
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object') {
    if (value.hyperlink) {
      return value.hyperlink;
    }
    if (value.text) {
      return value.text;
    }
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text || '').join('');
    }
    if (value.result !== undefined) {
      return value.result;
    }
    return null;
  }
  return value;
}

function cellText(cell) {
  const value = cellValue(cell);
  return value === null ? '' : String(value).trim();
}

function toIsoDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === 'number' && value > 0) {
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
  }

  const text = String(value ?? '').trim();
  let year;
  let month;
  let day;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [, year, month, day] = match;
  } else {
    match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) {
      return null;
    }
    [, day, month, year] = match;
  }

  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function parseMetric(cell, label, rowNumber) {
  const value = cellValue(cell);
  if (value === null || value === '') {
    return null;
  }

  let number;
  if (typeof value === 'number') {
    number = value;
  } else {
    const compact = String(value).replace(/[.,\s\u00a0]/g, '');
    if (!/^\d+$/.test(compact)) {
      throw new WorkbookImportError(`Valore non valido per "${label}" alla riga ${rowNumber}.`);
    }
    number = Number(compact);
  }

  if (!Number.isSafeInteger(number) || number < 0) {
    throw new WorkbookImportError(`Valore non valido per "${label}" alla riga ${rowNumber}.`);
  }
  return number;
}

function parsePercentage(cell, label, rowNumber) {
  const value = cellValue(cell);
  if (value === null || value === '') {
    return null;
  }

  let percentage;
  if (typeof value === 'number') {
    percentage = cell.numFmt && cell.numFmt.includes('%')
      ? value * 100
      : value > 0 && value < 1
        ? value * 100
        : value;
  } else {
    const text = String(value).trim().replace(/%$/, '').replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(text)) {
      throw new WorkbookImportError(`Valore non valido per "${label}" alla riga ${rowNumber}.`);
    }
    percentage = Number(text);
  }

  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new WorkbookImportError(`Valore non valido per "${label}" alla riga ${rowNumber}.`);
  }
  return percentage;
}

function normalizeLinkedInUrl(value) {
  try {
    const url = new URL(String(value).trim());
    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }
    return `${url.origin.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function findWorksheet(workbook, aliases) {
  const accepted = new Set(aliases.map(normalizedText));
  return workbook.worksheets.find((worksheet) => accepted.has(normalizedText(worksheet.name)));
}

function findRecentPostsHeader(worksheet) {
  const aliases = {
    url: ['urldelpost', 'posturl'],
    date: ['datadipubblicazionedelpost', 'datadipubblicazione', 'publisheddate'],
    format: ['tipodipost', 'posttype'],
    impressions: ['impressioni', 'impressions'],
    reactions: ['reazioni', 'reactions'],
    comments: ['commenti', 'comments'],
    networkImpressionsPct: ['impressioninellarete', 'impressionswithinthenetwork'],
    offNetworkImpressionsPct: ['impressionifuoridallarete', 'impressionsoutsidethenetwork'],
    membersReached: ['utentiraggiunti', 'membersreached'],
    followersGained: ['followeracquisiti', 'newfollowers'],
    profileVisitors: ['visitatoridelprofilo', 'profilevisitors'],
    reposts: ['diffusionipost', 'reposts'],
    saves: ['salvataggi', 'saves'],
    sends: ['invii', 'sends'],
    customButtonInteractions: ['interazioniconilpulsantepersonalizzato', 'custombuttoninteractions']
  };

  for (let rowNumber = 1; rowNumber <= Math.min(worksheet.rowCount, 30); rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const columns = {};
    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      const label = normalizedText(cellText(row.getCell(column)));
      for (const [field, values] of Object.entries(aliases)) {
        if (values.includes(label)) {
          columns[field] = column;
        }
      }
    }

    if (columns.url && columns.date && columns.impressions && columns.reactions && columns.comments) {
      return { rowNumber, columns };
    }
  }

  return null;
}

function readRecentPosts(worksheet, records) {
  if (!worksheet) {
    return { importedRows: 0, skippedRows: 0 };
  }

  const header = findRecentPostsHeader(worksheet);
  if (!header) {
    throw new WorkbookImportError('Non trovo le intestazioni attese nel foglio "POST PIÙ RECENTI".');
  }

  let importedRows = 0;
  let skippedRows = 0;
  for (let rowNumber = header.rowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const url = cellText(row.getCell(header.columns.url));
    if (!url) {
      continue;
    }

    const normalizedUrl = normalizeLinkedInUrl(url);
    const publishedAt = toIsoDate(cellValue(row.getCell(header.columns.date)));
    if (!normalizedUrl || !publishedAt) {
      skippedRows += 1;
      continue;
    }

    mergeRecord(records, {
      url,
      normalizedUrl,
      publishedAt,
      format: header.columns.format ? cellText(row.getCell(header.columns.format)) || null : null,
      impressions: parseMetric(row.getCell(header.columns.impressions), 'Impressioni', rowNumber),
      reactions: parseMetric(row.getCell(header.columns.reactions), 'Reazioni', rowNumber),
      comments: parseMetric(row.getCell(header.columns.comments), 'Commenti', rowNumber),
      engagements: null,
      network_impressions_pct: header.columns.networkImpressionsPct
        ? parsePercentage(row.getCell(header.columns.networkImpressionsPct), 'Impressioni nella rete', rowNumber)
        : null,
      off_network_impressions_pct: header.columns.offNetworkImpressionsPct
        ? parsePercentage(row.getCell(header.columns.offNetworkImpressionsPct), 'Impressioni fuori dalla rete', rowNumber)
        : null,
      members_reached: header.columns.membersReached
        ? parseMetric(row.getCell(header.columns.membersReached), 'Utenti raggiunti', rowNumber)
        : null,
      followers_gained: header.columns.followersGained
        ? parseMetric(row.getCell(header.columns.followersGained), 'Follower acquisiti', rowNumber)
        : null,
      profile_visitors: header.columns.profileVisitors
        ? parseMetric(row.getCell(header.columns.profileVisitors), 'Visitatori del profilo', rowNumber)
        : null,
      reposts: header.columns.reposts
        ? parseMetric(row.getCell(header.columns.reposts), 'Diffusioni post', rowNumber)
        : null,
      saves: header.columns.saves
        ? parseMetric(row.getCell(header.columns.saves), 'Salvataggi', rowNumber)
        : null,
      sends: header.columns.sends
        ? parseMetric(row.getCell(header.columns.sends), 'Invii', rowNumber)
        : null,
      custom_button_interactions: header.columns.customButtonInteractions
        ? parseMetric(
          row.getCell(header.columns.customButtonInteractions),
          'Interazioni con il pulsante personalizzato',
          rowNumber
        )
        : null
    });
    importedRows += 1;
  }

  return { importedRows, skippedRows };
}

function findTopPostTables(worksheet) {
  const tables = [];
  for (let rowNumber = 1; rowNumber <= Math.min(worksheet.rowCount, 30); rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const urlColumns = [];
    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      if (['urldelpost', 'posturl'].includes(normalizedText(cellText(row.getCell(column))))) {
        urlColumns.push(column);
      }
    }

    for (let index = 0; index < urlColumns.length; index += 1) {
      const start = urlColumns[index];
      const end = urlColumns[index + 1] ? urlColumns[index + 1] - 1 : worksheet.columnCount;
      let dateColumn = null;
      let engagementColumn = null;
      let impressionsColumn = null;

      for (let column = start + 1; column <= end; column += 1) {
        const label = normalizedText(cellText(row.getCell(column)));
        if (['datadipubblicazionedelpost', 'datadipubblicazione', 'publisheddate'].includes(label)) {
          dateColumn = column;
        } else if (['interazioni', 'coinvolgimenti', 'engagements', 'engagement'].includes(label)) {
          engagementColumn = column;
        } else if (['impressioni', 'impressions'].includes(label)) {
          impressionsColumn = column;
        }
      }

      if (dateColumn && (engagementColumn || impressionsColumn)) {
        tables.push({
          rowNumber,
          urlColumn: start,
          dateColumn,
          engagementColumn,
          impressionsColumn
        });
      }
    }
  }
  return tables;
}

function readTopPosts(worksheet, records) {
  if (!worksheet) {
    return { importedRows: 0, skippedRows: 0 };
  }

  const tables = findTopPostTables(worksheet);
  if (!tables.length) {
    throw new WorkbookImportError('Non trovo le tabelle attese nel foglio "POST PRINCIPALI".');
  }

  let importedRows = 0;
  let skippedRows = 0;
  for (const table of tables) {
    for (let rowNumber = table.rowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const url = cellText(row.getCell(table.urlColumn));
      if (!url) {
        continue;
      }

      const normalizedUrl = normalizeLinkedInUrl(url);
      const publishedAt = toIsoDate(cellValue(row.getCell(table.dateColumn)));
      if (!normalizedUrl || !publishedAt) {
        skippedRows += 1;
        continue;
      }

      mergeRecord(records, {
        url,
        normalizedUrl,
        publishedAt,
        format: null,
        impressions: table.impressionsColumn
          ? parseMetric(row.getCell(table.impressionsColumn), 'Impressioni', rowNumber)
          : null,
        reactions: null,
        comments: null,
        engagements: table.engagementColumn
          ? parseMetric(row.getCell(table.engagementColumn), 'Interazioni', rowNumber)
          : null,
        network_impressions_pct: null,
        off_network_impressions_pct: null,
        members_reached: null,
        followers_gained: null,
        profile_visitors: null,
        reposts: null,
        saves: null,
        sends: null,
        custom_button_interactions: null
      });
      importedRows += 1;
    }
  }

  return { importedRows, skippedRows };
}

function mergeRecord(records, incoming) {
  const current = records.get(incoming.normalizedUrl);
  if (!current) {
    records.set(incoming.normalizedUrl, { ...incoming });
    return;
  }

  current.url = incoming.url || current.url;
  current.publishedAt = current.publishedAt || incoming.publishedAt;
  current.format = incoming.format || current.format;
  for (const metric of [
    'impressions',
    'reactions',
    'comments',
    'engagements',
    'network_impressions_pct',
    'off_network_impressions_pct',
    'members_reached',
    'followers_gained',
    'profile_visitors',
    'reposts',
    'saves',
    'sends',
    'custom_button_interactions'
  ]) {
    if (incoming[metric] !== null && incoming[metric] !== undefined) {
      current[metric] = incoming[metric];
    }
  }
}

function findSnapshotDate(worksheet) {
  if (worksheet) {
    const rangeText = cellText(worksheet.getCell(1, 2));
    const matches = [...rangeText.matchAll(/(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/g)];
    if (matches.length) {
      const snapshotDate = toIsoDate(matches[matches.length - 1][0]);
      if (snapshotDate) {
        return snapshotDate;
      }
    }
  }

  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function findHeader(worksheet, aliases, requiredFields, sheetLabel) {
  for (let rowNumber = 1; rowNumber <= Math.min(worksheet.rowCount, 20); rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const columns = {};
    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      const label = normalizedText(cellText(row.getCell(column)));
      for (const [field, values] of Object.entries(aliases)) {
        if (values.includes(label)) {
          columns[field] = column;
        }
      }
    }

    if (requiredFields.every((field) => columns[field])) {
      return { rowNumber, columns };
    }
  }

  throw new WorkbookImportError(`Non trovo le intestazioni attese nel foglio "${sheetLabel}".`);
}

function readAccountSnapshot(worksheet, snapshotDate) {
  if (!worksheet) {
    return [];
  }

  const snapshot = {
    snapshotDate,
    totalImpressions: null,
    membersReached: null,
    totalFollowers: null
  };
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const label = normalizedText(cellText(row.getCell(1)));
    if (['impressioni', 'impressions'].includes(label)) {
      snapshot.totalImpressions = parseMetric(row.getCell(2), 'Impressioni totali', rowNumber);
    } else if (['utentiraggiunti', 'membersreached'].includes(label)) {
      snapshot.membersReached = parseMetric(row.getCell(2), 'Utenti raggiunti', rowNumber);
    }
  }

  return [snapshot];
}

function readInterestRows(worksheet) {
  if (!worksheet) {
    return [];
  }

  const header = findHeader(
    worksheet,
    {
      date: ['data', 'date'],
      impressions: ['impressioni', 'impressions'],
      interactions: ['interazioni', 'interactions']
    },
    ['date', 'impressions', 'interactions'],
    'INTERESSE'
  );
  const rows = [];
  for (let rowNumber = header.rowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const dateValue = cellValue(row.getCell(header.columns.date));
    if (dateValue === null || dateValue === '') {
      continue;
    }

    const recordedDate = toIsoDate(dateValue);
    if (!recordedDate) {
      throw new WorkbookImportError(`Data non valida nel foglio "INTERESSE", riga ${rowNumber}.`);
    }
    rows.push({
      recordedDate,
      impressions: parseMetric(row.getCell(header.columns.impressions), 'Impressioni giornaliere', rowNumber),
      interactions: parseMetric(row.getCell(header.columns.interactions), 'Interazioni giornaliere', rowNumber),
      newFollowers: null
    });
  }
  return rows;
}

function readFollowerData(worksheet, fallbackSnapshotDate) {
  if (!worksheet) {
    return { snapshot: null, dailyRows: [] };
  }

  const totalLabel = cellText(worksheet.getCell(1, 1));
  const totalDateMatch = totalLabel.match(/(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/);
  const totalFollowers = normalizedText(totalLabel).startsWith('followertotali')
    ? parseMetric(worksheet.getCell(1, 2), 'Follower totali', 1)
    : null;
  const totalDate = totalDateMatch ? toIsoDate(totalDateMatch[0]) : fallbackSnapshotDate;
  const header = findHeader(
    worksheet,
    {
      date: ['data', 'date'],
      newFollowers: ['nuovifollower', 'newfollowers', 'followeracquisiti']
    },
    ['date', 'newFollowers'],
    'FOLLOWER'
  );
  const dailyRows = [];
  for (let rowNumber = header.rowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const dateValue = cellValue(row.getCell(header.columns.date));
    if (dateValue === null || dateValue === '') {
      continue;
    }

    const recordedDate = toIsoDate(dateValue);
    if (!recordedDate) {
      throw new WorkbookImportError(`Data non valida nel foglio "FOLLOWER", riga ${rowNumber}.`);
    }
    dailyRows.push({
      recordedDate,
      impressions: null,
      interactions: null,
      newFollowers: parseMetric(
        row.getCell(header.columns.newFollowers),
        'Nuovi follower',
        rowNumber
      )
    });
  }

  return {
    snapshot: totalFollowers === null
      ? null
      : { snapshotDate: totalDate, totalFollowers },
    dailyRows
  };
}

function parseDemographicPercentage(cell, rowNumber) {
  const value = cellValue(cell);
  if (value === null || value === '') {
    return null;
  }

  if (typeof value === 'string' && /^<\s*1\s*%$/.test(value.trim())) {
    return '< 1%';
  }

  const percentage = parsePercentage(cell, 'Percentuale demografica', rowNumber);
  return `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(percentage)}%`;
}

function readDemographics(worksheet, source, sheetLabel, snapshotDate) {
  if (!worksheet) {
    return [];
  }

  const header = findHeader(
    worksheet,
    {
      category: ['principalidatidemografici', 'category'],
      label: ['valore', 'value'],
      percentage: ['percentuale', 'percentage']
    },
    ['category', 'label', 'percentage'],
    sheetLabel
  );
  const rows = [];
  for (let rowNumber = header.rowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const category = cellText(row.getCell(header.columns.category));
    const label = cellText(row.getCell(header.columns.label));
    const percentageLabel = parseDemographicPercentage(
      row.getCell(header.columns.percentage),
      rowNumber
    );
    if (!category && !label && percentageLabel === null) {
      continue;
    }
    if (!category || !label || percentageLabel === null) {
      throw new WorkbookImportError(`Riga demografica incompleta nel foglio "${sheetLabel}", riga ${rowNumber}.`);
    }
    rows.push({ snapshotDate, source, category, label, percentageLabel });
  }
  return rows;
}

function mergeDailyRows(...groups) {
  const rowsByDate = new Map();
  for (const group of groups) {
    for (const incoming of group) {
      const current = rowsByDate.get(incoming.recordedDate) || {
        recordedDate: incoming.recordedDate,
        impressions: null,
        interactions: null,
        newFollowers: null
      };
      for (const field of ['impressions', 'interactions', 'newFollowers']) {
        if (incoming[field] !== null && incoming[field] !== undefined) {
          current[field] = incoming[field];
        }
      }
      rowsByDate.set(incoming.recordedDate, current);
    }
  }
  return [...rowsByDate.values()].sort((left, right) =>
    left.recordedDate.localeCompare(right.recordedDate)
  );
}

async function parseLinkedInWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new WorkbookImportError('Il file non è un XLSX valido o è danneggiato.');
  }

  const overview = findWorksheet(workbook, ['scoperta', 'overview']);
  const snapshotDate = findSnapshotDate(overview);
  const records = new Map();
  const top = readTopPosts(findWorksheet(workbook, ['post principali', 'top posts']), records);
  const recent = readRecentPosts(findWorksheet(workbook, ['post piu recenti', 'recent posts']), records);
  if (!records.size) {
    throw new WorkbookImportError('Non trovo post importabili nei fogli "POST PIÙ RECENTI" o "POST PRINCIPALI".');
  }

  const followerData = readFollowerData(
    findWorksheet(workbook, ['follower', 'followers']),
    snapshotDate
  );
  const accountSnapshots = readAccountSnapshot(overview, snapshotDate);
  if (followerData.snapshot) {
    const existingSnapshot = accountSnapshots.find(
      (snapshot) => snapshot.snapshotDate === followerData.snapshot.snapshotDate
    );
    if (existingSnapshot) {
      existingSnapshot.totalFollowers = followerData.snapshot.totalFollowers;
    } else {
      accountSnapshots.push({
        snapshotDate: followerData.snapshot.snapshotDate,
        totalImpressions: null,
        membersReached: null,
        totalFollowers: followerData.snapshot.totalFollowers
      });
    }
  }

  const demographics = [
    ...readDemographics(
      findWorksheet(workbook, ['dati demografici dell audience', 'audience demographics']),
      'audience',
      'DATI DEMOGRAFICI DELL’AUDIENCE',
      snapshotDate
    ),
    ...readDemographics(
      findWorksheet(workbook, ['dati demografici dei contenuti', 'content demographics']),
      'content',
      'DATI DEMOGRAFICI DEI CONTENUTI',
      snapshotDate
    )
  ];

  return {
    snapshotDate,
    posts: [...records.values()],
    skippedRows: recent.skippedRows + top.skippedRows,
    accountSnapshots,
    dailyMetrics: mergeDailyRows(
      readInterestRows(findWorksheet(workbook, ['interesse', 'engagement'])),
      followerData.dailyRows
    ),
    demographics
  };
}

module.exports = {
  WorkbookImportError,
  normalizeLinkedInUrl,
  parseLinkedInWorkbook
};
