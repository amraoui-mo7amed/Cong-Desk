const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getEmployees: () => ipcRenderer.invoke('get-employees'),
  saveEmployee: (emp) => ipcRenderer.invoke('save-employee', emp),
  deleteEmployee: (id) => ipcRenderer.invoke('delete-employee', id),
  getDirectors: () => ipcRenderer.invoke('get-employees'),
  saveDirector: (dir) => ipcRenderer.invoke('save-employee', dir),
  deleteDirector: (id) => ipcRenderer.invoke('delete-employee', id),
  getLeaveHistory: () => ipcRenderer.invoke('get-leave-history'),
  saveLeaveRecord: (record) => ipcRenderer.invoke('save-leave-record', record),
  printDocument: (options) => ipcRenderer.invoke('print-document', options),
  savePDF: (data) => ipcRenderer.invoke('save-pdf', data),
  fillPdfDirect: (data) => ipcRenderer.invoke('fill-pdf-direct', data),
  openFileFolder: (path) => ipcRenderer.invoke('open-file-folder', path),
  seedSampleData: () => ipcRenderer.invoke('seed-sample-data'),
  seedDirectorsData: () => ipcRenderer.invoke('seed-sample-data'),
  clearAllData: () => ipcRenderer.invoke('clear-all-data'),

  // Security & Password Protection
  getSecuritySettings: () => ipcRenderer.invoke('get-security-settings'),
  verifyPassword: (password) => ipcRenderer.invoke('verify-password', password),
  setPassword: (password) => ipcRenderer.invoke('set-password', password),
  changePassword: (data) => ipcRenderer.invoke('change-password', data),
  togglePassword: (data) => ipcRenderer.invoke('toggle-password', data),

  // Print Records
  getPrintRecords: () => ipcRenderer.invoke('get-print-records'),
  savePrintRecord: (record) => ipcRenderer.invoke('save-print-record', record),
  deletePrintRecord: (id) => ipcRenderer.invoke('delete-print-record', id),
  clearPrintRecords: () => ipcRenderer.invoke('clear-print-records'),

  // Local Network Sync
  syncGetMyInfo: () => ipcRenderer.invoke('sync-get-my-info'),
  syncGetPeers: () => ipcRenderer.invoke('sync-get-peers'),
  syncCheckPeer: (options) => ipcRenderer.invoke('sync-check-peer', options),
  syncWithPeer: (options) => ipcRenderer.invoke('sync-with-peer', options),
  syncPullPeer: (options) => ipcRenderer.invoke('sync-pull-peer', options),
  syncPushPeer: (options) => ipcRenderer.invoke('sync-push-peer', options),
  syncRefreshBroadcast: () => ipcRenderer.invoke('sync-refresh-broadcast'),
  syncRequestFirewallAccess: () => ipcRenderer.invoke('sync-request-firewall-access'),
  syncOpenFirewallSettings: () => ipcRenderer.invoke('sync-open-firewall-settings')
});

