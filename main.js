const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1050,
    minHeight: 700,
    title: 'CongéDesk - Titre de Congé CNAS GRH.22',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Completely remove menu bar
  mainWindow.setMenuBarVisibility(false);
  mainWindow.removeMenu();

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('dz.cnas.congedesk');
  }
  Menu.setApplicationMenu(null);
  createWindow();

  // Start LAN Sync Service
  syncService.start().catch(err => {
    console.error('Error starting sync service:', err);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  syncService.stop();
});

// SQLite Database Module (data/congedesk.sqlite)
const db = require('./db.js');
const syncService = require('./sync.js');

// IPC Handlers - Backed by SQLite
ipcMain.handle('get-employees', async () => {
  try {
    return db.getEmployees();
  } catch (err) {
    console.error('Error reading employees from SQLite:', err);
    return [];
  }
});
ipcMain.handle('get-directors', async () => {
  try {
    return db.getEmployees();
  } catch (err) {
    console.error('Error reading directors from SQLite:', err);
    return [];
  }
});

ipcMain.handle('save-employee', async (event, employee) => {
  try {
    const saved = db.saveEmployee(employee);
    return { success: true, employee: saved };
  } catch (err) {
    console.error('Error saving employee to SQLite:', err);
    return { success: false, error: err.message };
  }
});
ipcMain.handle('save-director', async (event, director) => {
  try {
    const saved = db.saveEmployee(director);
    return { success: true, employee: saved };
  } catch (err) {
    console.error('Error saving director to SQLite:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-employee', async (event, id) => {
  try {
    return db.deleteEmployee(id);
  } catch (err) {
    console.error('Error deleting employee from SQLite:', err);
    return { success: false, error: err.message };
  }
});
ipcMain.handle('delete-director', async (event, id) => {
  try {
    return db.deleteEmployee(id);
  } catch (err) {
    console.error('Error deleting director from SQLite:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-leave-history', async () => {
  try {
    return db.getLeaveHistory();
  } catch (err) {
    console.error('Error reading history from SQLite:', err);
    return [];
  }
});

ipcMain.handle('save-leave-record', async (event, record) => {
  try {
    return db.saveLeaveRecord(record);
  } catch (err) {
    console.error('Error saving leave record to SQLite:', err);
    return { success: false, error: err.message };
  }
});

// Seed random realistic sample data
ipcMain.handle('seed-sample-data', async () => {
  try {
    return db.seedSampleData(true);
  } catch (err) {
    console.error('Error seeding sample data:', err);
    return { success: false, error: err.message };
  }
});

// Clear all data
ipcMain.handle('clear-all-data', async () => {
  try {
    db.db.exec('DELETE FROM leave_records; DELETE FROM employees;');
    return { success: true };
  } catch (err) {
    console.error('Error clearing data:', err);
    return { success: false, error: err.message };
  }
});

// Print Document (Direct system printer)
ipcMain.handle('print-document', async (event, { htmlContent, dataOnly = false, pageSize, printRecord }) => {
  try {
    const printWindow = new BrowserWindow({
      show: false,
      transparent: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);

    return new Promise((resolve) => {
      const printOpts = {
        silent: false,
        printBackground: true,
        margins: { marginType: 'none' }
      };

      // Only override pageSize if explicitly supplied, otherwise Chromium honors CSS @page
      if (pageSize) {
        printOpts.pageSize = pageSize;
      }

      printWindow.webContents.print(printOpts, (success, failureReason) => {
        printWindow.close();
        if (printRecord) {
          try {
            db.savePrintRecord({
              ...printRecord,
              output_target: 'Imprimante Système',
              status: success ? 'success' : 'failed'
            });
          } catch (e) {
            console.error('Error auto-saving print record:', e);
          }
        }
        if (success) {
          resolve({ success: true });
        } else {
          resolve({ success: false, error: failureReason });
        }
      });
    });
  } catch (err) {
    console.error('Print error:', err);
    return { success: false, error: err.message };
  }
});

// Save to PDF using printToPDF
ipcMain.handle('save-pdf', async (event, { htmlContent, defaultName, dataOnly = false, pageSize, printRecord }) => {
  try {
    const printWindow = new BrowserWindow({
      show: false,
      transparent: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);

    const pdfOpts = {
      printBackground: true,
      margins: { marginType: 'none' }
    };

    // Only override pageSize if explicitly supplied, otherwise Chromium honors CSS @page
    if (pageSize) {
      pdfOpts.pageSize = pageSize;
    }

    const pdfBuffer = await printWindow.webContents.printToPDF(pdfOpts);

    printWindow.close();

    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: dataOnly ? 'Enregistrer le PDF Transparent (Données Seules)' : 'Enregistrer le Titre de Congé en PDF',
      defaultPath: defaultName || (dataOnly ? 'Titre_Conge_Donnees_Seules.pdf' : 'Titre_Conge_GRH22.pdf'),
      filters: [{ name: 'Fichiers PDF', extensions: ['pdf'] }]
    });

    if (canceled || !filePath) {
      return { success: false, canceled: true };
    }

    fs.writeFileSync(filePath, pdfBuffer);

    if (printRecord) {
      try {
        db.savePrintRecord({
          ...printRecord,
          output_target: `Fichier PDF (${filePath})`,
          status: 'success'
        });
      } catch (e) {
        console.error('Error auto-saving print record in save-pdf:', e);
      }
    }

    return { success: true, filePath };
  } catch (err) {
    console.error('Save PDF error:', err);
    return { success: false, error: err.message };
  }
});

// Fill PDF Direct with pdf-lib onto official template (TDC_fr.pdf / TDC_ar.pdf)
ipcMain.handle('fill-pdf-direct', async (event, formData) => {
  try {
    const isAr = (formData.lang === 'ar' || formData.isAr);
    const templateName = isAr ? 'TDC_ar.pdf' : 'TDC_fr.pdf';
    const pdfPath = path.join(__dirname, 'resources', templateName);
    if (!fs.existsSync(pdfPath)) {
      throw new Error(`Le fichier resources/${templateName} est introuvable.`);
    }

    const existingPdfBytes = fs.readFileSync(pdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const page = pdfDoc.getPages()[0];
    const { width, height } = page.getSize();

    // Map percentage to points: y goes bottom-to-top in PDF points
    const ptX = (pct) => width * pct;
    const ptY = (pct) => height * (1.0 - pct);

    if (!isAr) {
      page.drawText(formData.agent_name || '', { x: ptX(0.400), y: ptY(0.312), size: 10.5, font });
      page.drawText(formData.grade || '', { x: ptX(0.340), y: ptY(0.344), size: 9.5, font });
      page.drawText(formData.service || '', { x: ptX(0.255), y: ptY(0.375), size: 9.5, font });
      page.drawText(formData.address_line_1 || '', { x: ptX(0.260), y: ptY(0.406), size: 9, font });
      if (formData.address_line_2) {
        page.drawText(formData.address_line_2, { x: ptX(0.135), y: ptY(0.437), size: 9, font });
      }
      page.drawText(String(formData.leave_days || ''), { x: ptX(0.410), y: ptY(0.468), size: 10.5, font });

      if (formData.dep) {
        page.drawText(formData.dep.d1 || '', { x: ptX(0.302), y: ptY(0.500), size: 9.5, font });
        page.drawText(formData.dep.d2 || '', { x: ptX(0.336), y: ptY(0.500), size: 9.5, font });
        page.drawText(formData.dep.m1 || '', { x: ptX(0.370), y: ptY(0.500), size: 9.5, font });
        page.drawText(formData.dep.m2 || '', { x: ptX(0.404), y: ptY(0.500), size: 9.5, font });
        page.drawText(formData.dep.y1 || '', { x: ptX(0.439), y: ptY(0.500), size: 9.5, font });
        page.drawText(formData.dep.y2 || '', { x: ptX(0.473), y: ptY(0.500), size: 9.5, font });
      }

      if (formData.ret) {
        page.drawText(formData.ret.d1 || '', { x: ptX(0.302), y: ptY(0.531), size: 9.5, font });
        page.drawText(formData.ret.d2 || '', { x: ptX(0.336), y: ptY(0.531), size: 9.5, font });
        page.drawText(formData.ret.m1 || '', { x: ptX(0.370), y: ptY(0.531), size: 9.5, font });
        page.drawText(formData.ret.m2 || '', { x: ptX(0.404), y: ptY(0.531), size: 9.5, font });
        page.drawText(formData.ret.y1 || '', { x: ptX(0.439), y: ptY(0.531), size: 9.5, font });
        page.drawText(formData.ret.y2 || '', { x: ptX(0.473), y: ptY(0.531), size: 9.5, font });
      }

      page.drawText(formData.leave_address || '', { x: ptX(0.360), y: ptY(0.562), size: 9, font });
      page.drawText(formData.location || '', { x: ptX(0.525), y: ptY(0.642), size: 9.5, font });
      page.drawText(formData.date || '', { x: ptX(0.720), y: ptY(0.642), size: 9.5, font });
      page.drawText(formData.director || '', { x: ptX(0.660), y: ptY(0.678), size: 9.5, font: fontRegular });

      page.drawText(String(formData.prev_balance ?? '0'), { x: ptX(0.440), y: ptY(0.774), size: 10, font });
      page.drawText(String(formData.cur_entitlement ?? '30'), { x: ptX(0.440), y: ptY(0.805), size: 10, font });
      page.drawText(String(formData.tot_entitlement ?? '0'), { x: ptX(0.440), y: ptY(0.836), size: 10, font });
      page.drawText(String(formData.leave_granted ?? '0'), { x: ptX(0.440), y: ptY(0.867), size: 10, font });
      page.drawText(String(formData.new_balance ?? '0'), { x: ptX(0.440), y: ptY(0.922), size: 11, font });
    }

    const filledPdfBytes = await pdfDoc.save();

    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Enregistrer le PDF Rempli (pdf-lib)',
      defaultPath: `Titre_Conge_${formData.agent_name ? formData.agent_name.replace(/\s+/g, '_') : 'Agent'}.pdf`,
      filters: [{ name: 'Fichiers PDF', extensions: ['pdf'] }]
    });

    if (canceled || !filePath) return { success: false, canceled: true };

    fs.writeFileSync(filePath, filledPdfBytes);

    try {
      db.savePrintRecord({
        document_type: 'Titre Officiel Rempli (pdf-lib)',
        employee_id: formData.employeeId || null,
        agent_name: formData.agent_name || '',
        agency: formData.agency || '',
        code_wilaya: formData.code_wilaya || '',
        grade: formData.grade || '',
        service: formData.service || '',
        leave_days: Number(formData.leave_days || 0),
        dep_date: formData.dep ? `${formData.dep.d1 || ''}${formData.dep.d2 || ''}/${formData.dep.m1 || ''}${formData.dep.m2 || ''}/20${formData.dep.y1 || ''}${formData.dep.y2 || ''}` : '',
        ret_date: formData.ret ? `${formData.ret.d1 || ''}${formData.ret.d2 || ''}/${formData.ret.m1 || ''}${formData.ret.m2 || ''}/20${formData.ret.y1 || ''}${formData.ret.y2 || ''}` : '',
        leave_address: formData.leave_address || '',
        location: formData.location || '',
        sign_date: formData.date || '',
        director: formData.director || '',
        prev_balance: Number(formData.prev_balance || 0),
        cur_entitlement: Number(formData.cur_entitlement || 0),
        tot_entitlement: Number(formData.tot_entitlement || 0),
        leave_granted: Number(formData.leave_granted || 0),
        new_balance: Number(formData.new_balance || 0),
        paper_feed: 'official_140x220',
        page_size: '140x220',
        data_only: 0,
        output_target: `Fichier PDF (${filePath})`,
        status: 'success'
      });
    } catch (e) {
      console.error('Error auto-saving print record in fill-pdf-direct:', e);
    }

    return { success: true, filePath };
  } catch (err) {
    console.error('Fill PDF Direct error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('open-file-folder', async (event, targetPath) => {
  if (fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
    return { success: true };
  }
  return { success: false };
});

// ====================================================
// SECURITY & PASSWORD IPC HANDLERS
// ====================================================
ipcMain.handle('get-security-settings', async () => {
  try {
    return db.getSecuritySettings();
  } catch (err) {
    console.error('get-security-settings error:', err);
    return { passwordEnabled: false, hasPassword: false };
  }
});

ipcMain.handle('verify-password', async (event, password) => {
  try {
    return db.verifyPassword(password);
  } catch (err) {
    console.error('verify-password error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('set-password', async (event, password) => {
  try {
    return db.setPassword(password);
  } catch (err) {
    console.error('set-password error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('change-password', async (event, { oldPassword, newPassword }) => {
  try {
    return db.changePassword(oldPassword, newPassword);
  } catch (err) {
    console.error('change-password error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('toggle-password', async (event, { enabled, password }) => {
  try {
    return db.togglePassword(enabled, password);
  } catch (err) {
    console.error('toggle-password error:', err);
    return { success: false, error: err.message };
  }
});

// ====================================================
// PRINT RECORDS IPC HANDLERS
// ====================================================
ipcMain.handle('get-print-records', async () => {
  try {
    return db.getPrintRecords();
  } catch (err) {
    console.error('get-print-records error:', err);
    return [];
  }
});

ipcMain.handle('save-print-record', async (event, record) => {
  try {
    return db.savePrintRecord(record);
  } catch (err) {
    console.error('save-print-record error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-print-record', async (event, id) => {
  try {
    return db.deletePrintRecord(id);
  } catch (err) {
    console.error('delete-print-record error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('clear-print-records', async () => {
  try {
    return db.clearPrintRecords();
  } catch (err) {
    console.error('clear-print-records error:', err);
    return { success: false, error: err.message };
  }
});

// ====================================================
// LAN DATABASE SYNC IPC HANDLERS
// ====================================================
ipcMain.handle('sync-get-my-info', async () => {
  try {
    return {
      deviceId: syncService.deviceId,
      deviceName: syncService.deviceName,
      httpPort: syncService.httpPort,
      ips: syncService.getLocalIPs(),
      stats: db.getDatabaseStats()
    };
  } catch (err) {
    console.error('sync-get-my-info error:', err);
    return null;
  }
});

ipcMain.handle('sync-get-peers', async () => {
  try {
    return await syncService.getDiscoveredPeers();
  } catch (err) {
    console.error('sync-get-peers error:', err);
    return [];
  }
});

ipcMain.handle('sync-check-peer', async (event, { ip, port }) => {
  try {
    return await syncService.checkManualPeer(ip, port);
  } catch (err) {
    console.error('sync-check-peer error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('sync-with-peer', async (event, { ip, port }) => {
  try {
    return await syncService.syncWithPeer(ip, port);
  } catch (err) {
    console.error('sync-with-peer error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('sync-pull-peer', async (event, { ip, port }) => {
  try {
    return await syncService.pullFromPeer(ip, port);
  } catch (err) {
    console.error('sync-pull-peer error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('sync-push-peer', async (event, { ip, port }) => {
  try {
    return await syncService.pushToPeer(ip, port);
  } catch (err) {
    console.error('sync-push-peer error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('sync-refresh-broadcast', async () => {
  try {
    syncService.sendBroadcast('DISCOVER');
    return { success: true };
  } catch (err) {
    console.error('sync-refresh-broadcast error:', err);
    return { success: false, error: err.message };
  }
});

// Re-request / configure Windows Firewall network access
ipcMain.handle('sync-request-firewall-access', async () => {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      if (syncService && syncService.restartNetwork) syncService.restartNetwork();
      return resolve({ success: true, message: 'Non-Windows platform' });
    }

    const execPath = process.execPath;
    // Elevated PowerShell command using netsh advfirewall:
    // 1. Remove any old or blocking CongéDesk rules
    // 2. Add rule allowing CongéDesk.exe (or current electron binary)
    // 3. Add explicit rules allowing TCP 41235 and UDP 41234
    const netshScript = [
      `netsh advfirewall firewall delete rule name='CongéDesk Local Sync'`,
      `netsh advfirewall firewall delete rule name='CongéDesk Discovery'`,
      `netsh advfirewall firewall add rule name='CongéDesk Local Sync' dir=in action=allow program='${execPath}' enable=yes profile=any`,
      `netsh advfirewall firewall add rule name='CongéDesk Local Sync' dir=in action=allow protocol=TCP localport=41235 enable=yes profile=any`,
      `netsh advfirewall firewall add rule name='CongéDesk Discovery' dir=in action=allow protocol=UDP localport=41234 enable=yes profile=any`
    ].join('; ');

    const psCommand = `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell -Verb RunAs -WindowStyle Hidden -ArgumentList \\"-NoProfile -Command ${netshScript}\\""`;

    exec(psCommand, (err) => {
      // Restart network discovery beacon immediately
      if (syncService && syncService.restartNetwork) {
        syncService.restartNetwork();
      }
      if (err) {
        console.warn('Firewall request error:', err);
        // Fallback: open Windows Firewall Control Panel
        exec('control.exe /name Microsoft.WindowsFirewall');
        resolve({ success: false, error: err.message });
      } else {
        resolve({ success: true });
      }
    });
  });
});

ipcMain.handle('sync-open-firewall-settings', async () => {
  try {
    if (process.platform === 'win32') {
      exec('control.exe /name Microsoft.WindowsFirewall');
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});
