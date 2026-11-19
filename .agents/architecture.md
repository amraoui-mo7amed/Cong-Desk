# CongéDesk — System Architecture

## 1. Overview
**CongéDesk** is an Electron desktop application purpose-built for Algerian administration and public bodies (such as CNAS) to manage employee leave entitlements, track historical records, and accurately align and print the official pre-printed **CNAS GRH.22** leave certificate (*Titre de Congé*).

---

## 2. Process Architecture

```
+---------------------------------------------------------------------------------+
|                                 MAIN PROCESS                                    |
|                                  (main.js)                                      |
|  - BrowserWindow Management & App Lifecycle                                     |
|  - Native Silent / Dialog Printing (Chromium webContents.print)                 |
|  - Headless PDF Generation (printToPDF) with custom page dimensions             |
|  - SQLite3 Database Integration (db.js) & Wilaya Seeds                          |
+---------------------------------------------------------------------------------+
                                       ^
                                       | IPC (ipcMain / ipcRenderer via preload.js)
                                       v
+---------------------------------------------------------------------------------+
|                               PRELOAD BRIDGE                                    |
|                                 (preload.js)                                    |
|  - Secure contextBridge exposing window.electronAPI                             |
|  - Channels: getEmployees, saveEmployee, saveLeaveRecord, printDocument, etc.   |
+---------------------------------------------------------------------------------+
                                       ^
                                       | DOM & JavaScript Runtime
                                       v
+---------------------------------------------------------------------------------+
|                               RENDERER PROCESS                                  |
|                         (index.html, app.js, style.css)                         |
|  - UI State Machine & Navigation (Home, Directors, History, Settings)           |
|  - Live Form Editor & Leave Entitlement Calculator                              |
|  - Bilingual i18n Engine (French LTR / Arabic RTL)                              |
|  - Calibration Studio & Interactive Live Preview Engine                         |
+---------------------------------------------------------------------------------+
```

---

## 3. Subsystem Breakdown

### 3.1. Main Process (`main.js`)
- **Lifecycle Management:** Controls application initialization, single-instance enforcement, and window configurations.
- **Print Subsystem:**
  - Evaluates paper feed modes (`official_140x220`, `a4_center`, `a4_left`).
  - Generates hidden offscreen windows to render print-ready HTML documents.
  - Applies Chromium print configurations (`printBackground: true`, exact millimeter page size boundaries).
- **PDF Export:** Converts sheet HTML to high-resolution vector PDF documents saved to the user's local filesystem via native system save dialogs.

### 3.2. Data Persistence Layer (`db.js` & Local Storage)
- **Relational SQLite Database (`db.js`):**
  - Manages structured tables: `directors`, `employees`, `leave_records`.
  - Automatically seeds Algerian Wilayas and regional director metadata on first startup.
- **Client Configuration Storage (`localStorage`):**
  - Stores organization details (company name, default branch, signatory title).
  - Persists language preference (`fr` / `ar`).
  - Stores granular print calibration offsets (`congedesk_print_settings`).

### 3.3. Document Rendering & Print Calibration Engine
- **Geometry & Coordinate Space:**
  - The official physical CNAS GRH.22 form is sized at **140 mm × 220 mm**.
  - Renders coordinates using millimeter units (`mm`) to ensure 1:1 real-world printer accuracy.
- **Dual Output Modes:**
  1. **Full Document:** Renders the pre-printed layout and text together for standard white paper.
  2. **Data-Only Overlay:** Renders data strictly in empty transparent layers positioned to land on pre-printed stationery.
- **Transform Composition:**
  $$\text{Coordinate} = \text{Base CSS Position} + \text{Global Offset }(X, Y) + \text{Granular Field Offset }(X, Y)$$

### 3.4. Internationalization & Bidirectional Layout
- Real-time bilingual dictionary supporting **Français (French)** and **العربية (Arabic)**.
- Dynamic switching of document direction (`dir="ltr"` vs `dir="rtl"`).
- Universal Cartesian alignment guarantees that positive X values consistently move elements rightward and positive Y values move downward regardless of script orientation.
