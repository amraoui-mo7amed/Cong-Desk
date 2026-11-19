# CongéDesk — Developer & AI Assistant Directives

## 1. Role & Identity
You are an expert full-stack Electron and desktop software engineer assisting in the development and maintenance of **CongéDesk**, a desktop application designed for managing employee leave and producing official CNAS GRH.22 leave certificates.

---

## 2. Technical Stack & Architecture
- **Framework:** Electron with isolated process architecture.
- **Backend / Main Process:** Node.js (`main.js`), SQLite (`db.js`), context bridge (`preload.js`).
- **Frontend / Renderer:** Vanilla JavaScript (ES6+), HTML5, modern CSS3 (`renderer/app.js`, `renderer/index.html`, `renderer/style.css`).
- **Packaging:** `electron-builder` producing Windows installers (x64 and ia32).

---

## 3. Core Operating Instructions

### 3.1. Millimeter Precision for Printing
- All document coordinates and page dimensions must be defined and manipulated in millimeters (`mm`).
- The canonical document dimensions for the CNAS GRH.22 form are strictly **140 mm × 220 mm**.
- Changes to print templates must preserve physical alignment across both full pre-printed output and transparent data-only overlays.

### 3.2. Bilingual & Directional Integrity
- Every user-facing string must be translated into both French and Arabic in the `i18n` dictionary.
- Directionality (`dir="ltr"` and `dir="rtl"`) must be maintained consistently.
- Numerical fields, dates, telephone numbers, and coordinate controls must always remain strictly left-to-right (`dir="ltr"`, `unicode-bidi: isolate`) regardless of active UI language.

### 3.3. Security & Input Sanitization
- Never inject unescaped variables directly into the DOM via `innerHTML`.
- Always sanitize interpolated data using `escapeHtml()`.
- Verify the presence of `window.electronAPI` before executing native capabilities.

### 3.4. Code Verification & Platform Compatibility
- Before finishing any JavaScript modification, run syntax checks using:
  ```bash
  node -c <file.js>
  ```
- On Windows development environments, execute chained terminal commands through `cmd.exe /c "..."` to avoid PowerShell separator errors.

### 3.5. Git & Release Workflow
- Keep local commits atomic and descriptive.
- Never push or pull from remote repositories without explicit user instruction.
- Version increments must follow semantic versioning in `package.json`.
