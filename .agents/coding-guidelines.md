# CongéDesk — Coding Guidelines & Engineering Standards

## 1. General Principles
- **Keep Dependencies Lean:** Favor vanilla JavaScript (ES6+), standards-compliant HTML5, and pure CSS over external UI frameworks to minimize footprint and eliminate build bloat.
- **Process Isolation:** Never expose Node.js internal modules directly to the renderer process. All system operations must pass through IPC bridges defined in `preload.js`.
- **Zero-Crash Robustness:** Wrap all JSON deserialization and filesystem/IPC calls in safe try-catch blocks with defensive defaults.

---

## 2. JavaScript Standards

### 2.1. Code Quality & Syntax
- Run `node -c <file.js>` before committing any JavaScript file to guarantee zero syntax errors.
- Prefer explicit function declarations for event handlers and subsystem controllers (`function selectCalibField(...)`).
- Use meaningful, self-describing variable names with clear intent.

### 2.2. HTML Sanitization & Safety
- Never interpolate raw strings into `innerHTML` without escaping untrusted user input.
- Use the built-in sanitization helper for text interpolation:
  ```javascript
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  ```

### 2.3. Dual Environment Resilience
- Always inspect `window.electronAPI` before invoking native desktop features so that views remain inspectable and testable within standard browser environments:
  ```javascript
  if (!window.electronAPI) {
    console.warn("Desktop API not available in browser mode.");
    return;
  }
  ```

---

## 3. Print & Document Layout Geometry

### 3.1. Physical Units
- Coordinates intended for print media must always use physical millimeter units (`mm`), not pixels (`px`), to prevent dpi-dependent scaling drift across different printer drivers.
- Official CNAS sheet boundaries are strictly defined as:
  ```css
  width: 140mm;
  height: 220mm;
  ```

### 3.2. Subgroup Composition & Containing Blocks
- When wrapping elements inside a coordinate group (e.g. date subgroups, tabular balance rows), preserve absolute origin alignment:
  ```css
  .date-subgroup,
  .rights-values {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  ```
- Sub-elements within coordinate wrappers must declare `pointer-events: auto !important;` to allow live preview selection and user interaction.

---

## 4. Internationalization & Bidirectional Layout

### 4.1. Text & Label Attributes
- Use declarative `data-i18n` attributes for static element text:
  ```html
  <span data-i18n="btn_save">Enregistrer</span>
  ```
- Use `data-i18n-placeholder` for form inputs.

### 4.2. Numeric & Directional Isolation
- Telephone numbers, dates, offsets, and numerical nudge controls must always declare explicit left-to-right direction to prevent bidirectional character reversal in Arabic modes:
  ```html
  <div dir="ltr" style="unicode-bidi: isolate;">
    <span>X: +1.5</span>
  </div>
  ```

---

## 5. Version Control & Release Etiquette
- Bump semantic versions in `package.json` sequentially (`1.0.x`).
- Do not push or pull to remote repositories unless explicitly instructed by the user.
- Build targets must produce reproducible release artifacts in the `dist/` directory.
