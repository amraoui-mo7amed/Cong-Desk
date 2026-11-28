// CongéDesk - SQLite Database Module using native node:sqlite
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

// Determine data directory (userData for packaged app, local folder for dev)
let DATA_DIR;
try {
  const { app } = require('electron');
  if (app && app.isPackaged) {
    DATA_DIR = path.join(app.getPath('userData'), 'data');
  } else {
    DATA_DIR = path.join(__dirname, 'data');
  }
} catch (e) {
  DATA_DIR = path.join(__dirname, 'data');
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'congedesk.sqlite');
const db = new DatabaseSync(DB_PATH);

// Initialize Tables
function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      code_wilaya TEXT,
      agency TEXT,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      grade_fr TEXT,
      grade_ar TEXT,
      service_fr TEXT,
      service_ar TEXT,
      address_fr TEXT,
      address_ar TEXT,
      observations TEXT,
      prev_balance REAL DEFAULT 0,
      annual_entitlement REAL DEFAULT 30,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leave_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT,
      agent_name TEXT,
      grade TEXT,
      service TEXT,
      leave_days REAL,
      dep_date TEXT,
      ret_date TEXT,
      leave_address TEXT,
      location TEXT,
      date TEXT,
      director TEXT,
      prev_balance REAL,
      cur_entitlement REAL,
      tot_entitlement REAL,
      leave_granted REAL,
      new_balance REAL,
      timestamp TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_security (
      id TEXT PRIMARY KEY,
      password_enabled INTEGER DEFAULT 0,
      password_hash TEXT,
      salt TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS print_records (
      id TEXT PRIMARY KEY,
      printed_at TEXT DEFAULT (datetime('now')),
      document_type TEXT NOT NULL,
      employee_id TEXT,
      agent_name TEXT,
      agency TEXT,
      code_wilaya TEXT,
      grade TEXT,
      service TEXT,
      leave_days REAL,
      dep_date TEXT,
      ret_date TEXT,
      leave_address TEXT,
      location TEXT,
      sign_date TEXT,
      director TEXT,
      prev_balance REAL,
      cur_entitlement REAL,
      tot_entitlement REAL,
      leave_granted REAL,
      new_balance REAL,
      paper_feed TEXT,
      page_size TEXT,
      data_only INTEGER DEFAULT 0,
      output_target TEXT,
      status TEXT DEFAULT 'success',
      details_json TEXT
    );
  `);

  // Initialize default security config if not present
  try {
    const sec = db.prepare("SELECT * FROM app_security WHERE id = 'default'").get();
    if (!sec) {
      db.prepare("INSERT INTO app_security (id, password_enabled, password_hash, salt) VALUES ('default', 0, '', '')").run();
    }
  } catch (e) {
    console.error('Error initializing app_security:', e);
  }

  // Ensure new columns exist if upgraded from older version
  const cols = db.prepare("PRAGMA table_info(employees)").all().map(c => c.name);
  if (!cols.includes('code_wilaya')) {
    db.exec("ALTER TABLE employees ADD COLUMN code_wilaya TEXT;");
  }
  if (!cols.includes('agency')) {
    db.exec("ALTER TABLE employees ADD COLUMN agency TEXT;");
  }
  if (!cols.includes('observations')) {
    db.exec("ALTER TABLE employees ADD COLUMN observations TEXT;");
  }

  // Auto-populate with CNAS directors from data.xlsx if empty or holding old dummy test data
  const countRow = db.prepare("SELECT COUNT(*) as c FROM employees").get();
  if (countRow.c < 50) {
    seedDirectorsData(true);
  }
}

// Queries
function getEmployees() {
  // Order by numerical Wilaya code, then name
  const stmt = db.prepare(`
    SELECT * FROM employees 
    ORDER BY 
      CASE WHEN code_wilaya IS NOT NULL AND code_wilaya != '' THEN CAST(code_wilaya AS INTEGER) ELSE 999 END ASC,
      name_fr ASC
  `);
  const rows = stmt.all();
  return rows.map(r => ({ ...r }));
}

function getEmployee(id) {
  const stmt = db.prepare('SELECT * FROM employees WHERE id = ?');
  const row = stmt.get(id);
  return row ? { ...row } : null;
}

function saveEmployee(emp) {
  const id = emp.id || ('dir_' + Date.now());
  const existing = getEmployee(id);
  
  if (existing) {
    const stmt = db.prepare(`
      UPDATE employees SET
        code_wilaya = ?,
        agency = ?,
        name_fr = ?,
        name_ar = ?,
        grade_fr = ?,
        grade_ar = ?,
        service_fr = ?,
        service_ar = ?,
        address_fr = ?,
        address_ar = ?,
        observations = ?,
        prev_balance = ?,
        annual_entitlement = ?
      WHERE id = ?
    `);
    stmt.run(
      emp.code_wilaya || '',
      emp.agency || '',
      emp.name_fr || '',
      emp.name_ar || '',
      emp.grade_fr || '',
      emp.grade_ar || '',
      emp.service_fr || '',
      emp.service_ar || '',
      emp.address_fr || '',
      emp.address_ar || '',
      emp.observations || '',
      Number(emp.prev_balance || 0),
      Number(emp.annual_entitlement || 30),
      id
    );
  } else {
    const stmt = db.prepare(`
      INSERT INTO employees (
        id, code_wilaya, agency, name_fr, name_ar, grade_fr, grade_ar,
        service_fr, service_ar, address_fr, address_ar, observations,
        prev_balance, annual_entitlement
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      emp.code_wilaya || '',
      emp.agency || '',
      emp.name_fr || '',
      emp.name_ar || '',
      emp.grade_fr || '',
      emp.grade_ar || '',
      emp.service_fr || '',
      emp.service_ar || '',
      emp.address_fr || '',
      emp.address_ar || '',
      emp.observations || '',
      Number(emp.prev_balance || 0),
      Number(emp.annual_entitlement || 30)
    );
  }
  return getEmployee(id);
}

function deleteEmployee(id) {
  const stmt = db.prepare('DELETE FROM employees WHERE id = ?');
  stmt.run(id);
  return { success: true };
}

function getLeaveHistory() {
  const stmt = db.prepare('SELECT * FROM leave_records ORDER BY timestamp DESC');
  const rows = stmt.all();
  return rows.map(r => ({ ...r }));
}

function saveLeaveRecord(record) {
  const id = record.id || ('rec-' + Date.now());
  const timestamp = record.timestamp || new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO leave_records (
      id, employee_id, agent_name, grade, service,
      leave_days, dep_date, ret_date, leave_address,
      location, date, director, prev_balance,
      cur_entitlement, tot_entitlement, leave_granted,
      new_balance, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    record.employeeId || null,
    record.agent_name || '',
    record.grade || '',
    record.service || '',
    Number(record.leave_days || 0),
    record.dep_date || '',
    record.ret_date || '',
    record.leave_address || '',
    record.location || '',
    record.date || '',
    record.director || '',
    Number(record.prev_balance || 0),
    Number(record.cur_entitlement || 0),
    Number(record.tot_entitlement || 0),
    Number(record.leave_granted || 0),
    Number(record.new_balance || 0),
    timestamp
  );

  // Update employee remaining balance in SQLite
  if (record.employeeId) {
    const updateEmp = db.prepare('UPDATE employees SET prev_balance = ? WHERE id = ?');
    updateEmp.run(Number(record.new_balance || 0), record.employeeId);
  }

  return { success: true, id };
}

// Seed CNAS Directors directly from data.xlsx seed file
function seedDirectorsData(clearFirst = false) {
  if (clearFirst) {
    db.exec('DELETE FROM leave_records; DELETE FROM employees;');
  }

  const seedPath = path.join(__dirname, 'data', 'directors_seed.json');
  if (!fs.existsSync(seedPath)) {
    console.error('Seed file not found:', seedPath);
    return { success: false, error: 'Seed file missing' };
  }

  const directors = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO employees (
      id, code_wilaya, agency, name_fr, name_ar, grade_fr, grade_ar,
      service_fr, service_ar, address_fr, address_ar, observations,
      prev_balance, annual_entitlement
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const d of directors) {
    insertStmt.run(
      d.id,
      d.code_wilaya || '',
      d.agency || '',
      d.name_fr || '',
      d.name_ar || '',
      d.grade_fr || '',
      d.grade_ar || '',
      d.service_fr || '',
      d.service_ar || '',
      d.address_fr || '',
      d.address_ar || '',
      d.observations || '',
      Number(d.prev_balance || 0),
      Number(d.annual_entitlement || 30)
    );
  }

  return { success: true, count: directors.length };
}

// Keep backward compatibility
function seedSampleData(clearFirst = false) {
  return seedDirectorsData(clearFirst);
}

// ----------------------------------------------------
// SECURITY / PASSWORD PROTECTION
// ----------------------------------------------------
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

function getSecuritySettings() {
  const row = db.prepare("SELECT password_enabled, password_hash FROM app_security WHERE id = 'default'").get();
  return {
    passwordEnabled: Boolean(row && row.password_enabled === 1),
    hasPassword: Boolean(row && row.password_hash && row.password_hash.length > 0)
  };
}

function verifyPassword(password) {
  const row = db.prepare("SELECT password_enabled, password_hash, salt FROM app_security WHERE id = 'default'").get();
  if (!row || !row.password_hash) {
    return { success: true, authorized: true }; // No password set
  }
  const computed = hashPassword(password || '', row.salt || '');
  const authorized = (computed === row.password_hash);
  return { success: true, authorized };
}

function setPassword(newPassword) {
  if (!newPassword || newPassword.trim().length === 0) {
    return { success: false, error: 'Le mot de passe ne peut pas être vide.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPassword.trim(), salt);
  db.prepare(`
    UPDATE app_security SET
      password_enabled = 1,
      password_hash = ?,
      salt = ?,
      updated_at = datetime('now')
    WHERE id = 'default'
  `).run(hash, salt);
  return { success: true, enabled: true };
}

function changePassword(oldPassword, newPassword) {
  const check = verifyPassword(oldPassword);
  if (!check.authorized) {
    return { success: false, error: 'Mot de passe actuel incorrect.' };
  }
  return setPassword(newPassword);
}

function togglePassword(enabled, password = '') {
  const row = db.prepare("SELECT password_enabled, password_hash, salt FROM app_security WHERE id = 'default'").get();
  if (!enabled) {
    // If turning off and a password exists, verify current password
    if (row && row.password_hash) {
      const check = verifyPassword(password);
      if (!check.authorized) {
        return { success: false, error: 'Mot de passe actuel incorrect pour désactiver la protection.' };
      }
    }
    db.prepare("UPDATE app_security SET password_enabled = 0, updated_at = datetime('now') WHERE id = 'default'").run();
    return { success: true, enabled: false };
  } else {
    // Turning ON
    if (password && password.trim().length > 0) {
      return setPassword(password);
    } else if (row && row.password_hash) {
      db.prepare("UPDATE app_security SET password_enabled = 1, updated_at = datetime('now') WHERE id = 'default'").run();
      return { success: true, enabled: true };
    } else {
      return { success: false, error: 'Veuillez saisir un mot de passe.' };
    }
  }
}

// ----------------------------------------------------
// PRINT RECORDS / DETAILS
// ----------------------------------------------------
function savePrintRecord(record) {
  const id = record.id || ('prt-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7));
  const printedAt = record.printed_at || new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO print_records (
      id, printed_at, document_type, employee_id, agent_name, agency,
      code_wilaya, grade, service, leave_days, dep_date, ret_date,
      leave_address, location, sign_date, director, prev_balance,
      cur_entitlement, tot_entitlement, leave_granted, new_balance,
      paper_feed, page_size, data_only, output_target, status, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    printedAt,
    record.document_type || 'Titre de Congé GRH.22',
    record.employee_id || record.employeeId || null,
    record.agent_name || '',
    record.agency || '',
    record.code_wilaya || '',
    record.grade || '',
    record.service || '',
    Number(record.leave_days || 0),
    record.dep_date || '',
    record.ret_date || '',
    record.leave_address || '',
    record.location || '',
    record.sign_date || record.date || '',
    record.director || '',
    Number(record.prev_balance || 0),
    Number(record.cur_entitlement || 0),
    Number(record.tot_entitlement || 0),
    Number(record.leave_granted || 0),
    Number(record.new_balance || 0),
    record.paper_feed || 'official_140x220',
    record.page_size || 'A4',
    record.data_only ? 1 : 0,
    record.output_target || 'Imprimante Système',
    record.status || 'success',
    record.details_json || (record.details ? JSON.stringify(record.details) : '')
  );

  return { success: true, id };
}

function getPrintRecords() {
  const stmt = db.prepare('SELECT * FROM print_records ORDER BY printed_at DESC');
  return stmt.all().map(r => ({ ...r }));
}

function deletePrintRecord(id) {
  const stmt = db.prepare('DELETE FROM print_records WHERE id = ?');
  stmt.run(id);
  return { success: true };
}

function clearPrintRecords() {
  db.exec('DELETE FROM print_records;');
  return { success: true };
}

// ----------------------------------------------------
// DATABASE STATS & SYNC PAYLOAD OPERATIONS
// ----------------------------------------------------
function getDatabaseStats() {
  const empCount = db.prepare('SELECT COUNT(*) as c FROM employees').get().c;
  const leaveCount = db.prepare('SELECT COUNT(*) as c FROM leave_records').get().c;
  const printCount = db.prepare('SELECT COUNT(*) as c FROM print_records').get().c;
  return {
    employees: empCount,
    leaves: leaveCount,
    prints: printCount,
    lastUpdated: new Date().toISOString()
  };
}

function exportDatabasePayload() {
  return {
    appName: 'CongéDesk',
    version: '1.0.3',
    exportedAt: new Date().toISOString(),
    employees: getEmployees(),
    leaveRecords: getLeaveHistory(),
    printRecords: getPrintRecords()
  };
}

function mergeDatabasePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { success: false, error: 'Données de synchronisation invalides' };
  }

  let mergedEmpCount = 0;
  let mergedLeaveCount = 0;
  let mergedPrintCount = 0;

  // 1. Merge employees
  if (Array.isArray(payload.employees)) {
    const upsertStmt = db.prepare(`
      INSERT INTO employees (
        id, code_wilaya, agency, name_fr, name_ar, grade_fr, grade_ar,
        service_fr, service_ar, address_fr, address_ar, observations,
        prev_balance, annual_entitlement
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code_wilaya = COALESCE(excluded.code_wilaya, employees.code_wilaya),
        agency = COALESCE(excluded.agency, employees.agency),
        name_fr = COALESCE(excluded.name_fr, employees.name_fr),
        name_ar = COALESCE(excluded.name_ar, employees.name_ar),
        grade_fr = COALESCE(excluded.grade_fr, employees.grade_fr),
        grade_ar = COALESCE(excluded.grade_ar, employees.grade_ar),
        service_fr = COALESCE(excluded.service_fr, employees.service_fr),
        service_ar = COALESCE(excluded.service_ar, employees.service_ar),
        address_fr = COALESCE(excluded.address_fr, employees.address_fr),
        address_ar = COALESCE(excluded.address_ar, employees.address_ar),
        observations = COALESCE(excluded.observations, employees.observations),
        prev_balance = excluded.prev_balance,
        annual_entitlement = excluded.annual_entitlement
    `);

    for (const emp of payload.employees) {
      if (!emp.id) continue;
      upsertStmt.run(
        emp.id,
        emp.code_wilaya || '',
        emp.agency || '',
        emp.name_fr || '',
        emp.name_ar || '',
        emp.grade_fr || '',
        emp.grade_ar || '',
        emp.service_fr || '',
        emp.service_ar || '',
        emp.address_fr || '',
        emp.address_ar || '',
        emp.observations || '',
        Number(emp.prev_balance || 0),
        Number(emp.annual_entitlement || 30)
      );
      mergedEmpCount++;
    }
  }

  // 2. Merge leave records
  if (Array.isArray(payload.leaveRecords)) {
    const insertLeave = db.prepare(`
      INSERT OR IGNORE INTO leave_records (
        id, employee_id, agent_name, grade, service,
        leave_days, dep_date, ret_date, leave_address,
        location, date, director, prev_balance,
        cur_entitlement, tot_entitlement, leave_granted,
        new_balance, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of payload.leaveRecords) {
      if (!r.id) continue;
      insertLeave.run(
        r.id,
        r.employee_id || r.employeeId || null,
        r.agent_name || '',
        r.grade || '',
        r.service || '',
        Number(r.leave_days || 0),
        r.dep_date || '',
        r.ret_date || '',
        r.leave_address || '',
        r.location || '',
        r.date || '',
        r.director || '',
        Number(r.prev_balance || 0),
        Number(r.cur_entitlement || 0),
        Number(r.tot_entitlement || 0),
        Number(r.leave_granted || 0),
        Number(r.new_balance || 0),
        r.timestamp || new Date().toISOString()
      );
      mergedLeaveCount++;
    }
  }

  // 3. Merge print records
  if (Array.isArray(payload.printRecords)) {
    const insertPrint = db.prepare(`
      INSERT OR IGNORE INTO print_records (
        id, printed_at, document_type, employee_id, agent_name, agency,
        code_wilaya, grade, service, leave_days, dep_date, ret_date,
        leave_address, location, sign_date, director, prev_balance,
        cur_entitlement, tot_entitlement, leave_granted, new_balance,
        paper_feed, page_size, data_only, output_target, status, details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of payload.printRecords) {
      if (!p.id) continue;
      insertPrint.run(
        p.id,
        p.printed_at || new Date().toISOString(),
        p.document_type || 'Titre de Congé GRH.22',
        p.employee_id || null,
        p.agent_name || '',
        p.agency || '',
        p.code_wilaya || '',
        p.grade || '',
        p.service || '',
        Number(p.leave_days || 0),
        p.dep_date || '',
        p.ret_date || '',
        p.leave_address || '',
        p.location || '',
        p.sign_date || '',
        p.director || '',
        Number(p.prev_balance || 0),
        Number(p.cur_entitlement || 0),
        Number(p.tot_entitlement || 0),
        Number(p.leave_granted || 0),
        Number(p.new_balance || 0),
        p.paper_feed || 'official_140x220',
        p.page_size || 'A4',
        p.data_only ? 1 : 0,
        p.output_target || 'Imprimante',
        p.status || 'success',
        p.details_json || ''
      );
      mergedPrintCount++;
    }
  }

  return {
    success: true,
    employeesCount: mergedEmpCount,
    leaveCount: mergedLeaveCount,
    printsCount: mergedPrintCount
  };
}

function replaceDatabasePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { success: false, error: 'Données de remplacement invalides' };
  }

  // Backup current DB
  try {
    const backupName = `congedesk_backup_${Date.now()}.sqlite`;
    const backupPath = path.join(DATA_DIR, backupName);
    fs.copyFileSync(DB_PATH, backupPath);
  } catch (e) {
    console.warn('Backup before replace failed:', e);
  }

  // Clear tables
  db.exec('DELETE FROM print_records; DELETE FROM leave_records; DELETE FROM employees;');

  // Insert from payload
  return mergeDatabasePayload(payload);
}

// Auto-initialize on load
initDatabase();

module.exports = {
  db,
  DATA_DIR,
  DB_PATH,
  initDatabase,
  getEmployees,
  getEmployee,
  saveEmployee,
  deleteEmployee,
  getDirectors: getEmployees,
  getDirector: getEmployee,
  saveDirector: saveEmployee,
  deleteDirector: deleteEmployee,
  getLeaveHistory,
  saveLeaveRecord,
  seedDirectorsData,
  seedSampleData,
  // Security
  getSecuritySettings,
  verifyPassword,
  setPassword,
  changePassword,
  togglePassword,
  // Print records
  savePrintRecord,
  getPrintRecords,
  deletePrintRecord,
  clearPrintRecords,
  // Sync
  getDatabaseStats,
  exportDatabasePayload,
  mergeDatabasePayload,
  replaceDatabasePayload
};
