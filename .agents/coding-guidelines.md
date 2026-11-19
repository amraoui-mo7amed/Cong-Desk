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

## 3. Strict Rules for Translation & RTL Support

### 3.1. Zero Hardcoded Strings
- **Mandatory Dictionary Inclusion:** Every single user-facing label, button title, validation warning, placeholder, alert modal, or tooltip must be registered in both `i18n.fr` and `i18n.ar` in `renderer/app.js`.
- **Sync Checking:** When adding a new translation key, it must exist simultaneously in both French and Arabic objects with identical key names.
- **Dynamic DOM Binding:**
  - `data-i18n="key"`: For standard text content.
  - `data-i18n-placeholder="key"`: For input placeholders.
  - `data-i18n-html="key"`: When safe styled markup is required within a label.
  - Direct JS Alerts: Always query the active language: `const isAr = (currentAppLang === 'ar'); alert(isAr ? '...' : '...');`

### 3.2. Bidirectional (RTL/LTR) Enforcement
- **Document Root Synchronization:**
  - `document.documentElement.setAttribute('dir', isAr ? 'rtl' : 'ltr')`
  - `document.documentElement.setAttribute('lang', currentAppLang)`
- **Arabic Typography:**
  - In Arabic mode, the font family must resolve to `'Tajawal', sans-serif`.
  - Line-height for Arabic text must never drop below `1.5` to prevent diacritic and loop clipping.
- **Strict Bidi Isolation for Numbers & Formats:**
  - Dates, telephone numbers, math expressions, currency values, and offset indicators (`X: +1.5`, `-0.5`) MUST be isolated with explicit LTR direction to prevent glyph inversion:
    ```html
    <div dir="ltr" style="unicode-bidi: isolate;">
      <span>-1</span>
    </div>
    ```
- **Cartesian Coordinate Universality:**
  - Never invert horizontal coordinate arithmetic (`X` axis) when switching to Arabic.
  - Positive $X$ always shifts rightward, negative $X$ always shifts leftward across all languages.

---

## 4. Strict Rules for Dark / Light Theme Support

### 4.1. Semantic CSS Tokens
- **Prohibition of Hardcoded Colors:** Components must consume semantic CSS custom properties defined in `renderer/style.css` (`var(--bg-main)`, `var(--bg-card)`, `var(--border)`, `var(--text-main)`, `var(--text-dim)`, `var(--primary)`).
- Never write hardcoded `#fff` or `#000` directly into component body CSS unless establishing theme-scoped overrides.
- **Theme Root Selector:**
  - Light mode styles are declared under `:root` or `[data-theme="light"]`.
  - Dark mode styles must be scoped strictly under `[data-theme="dark"]`.

### 4.2. Surface Layering & Elevation
- Dark mode must adhere to high-contrast surface hierarchies:
  - Deep app canvas backdrop: `#090d16`
  - Elevated card surfaces: `#0f172a`
  - Sub-elements & hover states: `#1e293b`
  - Borders: `rgba(51, 65, 85, 0.95)` or `rgba(255, 255, 255, 0.08)`
- **Physical Sheet Immunity:** The `.document-page` preview canvas simulating pre-printed stationery must maintain its physical paper background (`#ffffff` or pre-printed watermark) in both Light and Dark modes. Only the surrounding `.calib-preview-viewport` container adapts to the theme.

---

## 5. Strict Rules for Custom Overflowed Dropdowns

### 5.1. Prohibition of Native `<select>`
- Native HTML `<select>` controls are strictly forbidden for primary selection workflows (e.g. Wilaya selector, Paper feed modes, Calibration detail selector).
- All key dropdowns must follow the custom overflowed dropdown component architecture.

### 5.2. Component Contract & Markup Structure
Custom dropdowns must adhere to the standardized DOM hierarchy:
```html
<div class="custom-calib-field-dropdown" id="<name>-dropdown">
  <!-- Trigger Button -->
  <button type="button" class="custom-dropdown-trigger" id="<name>-trigger" onclick="toggleDropdown(event)">
    <div class="trigger-info">
      <i id="<name>-icon" class="ti ti-..."></i>
      <span id="<name>-label">...</span>
    </div>
    <i class="ti ti-chevron-down calib-chevron"></i>
  </button>

  <!-- Floating Overflowed Menu -->
  <div class="calib-field-overflow-menu" id="<name>-menu" style="display: none;">
    <!-- Optional Search Input -->
    <div class="calib-menu-search-wrapper">
      <input type="text" class="calib-menu-search-input" oninput="filterDropdownItems(this.value)">
    </div>
    <!-- Scrollable Items Container -->
    <div class="calib-menu-scroll-container" id="<name>-items">
      <!-- Items generated dynamically -->
    </div>
  </div>
</div>
```

### 5.3. Layout & Z-Index Layering
- **Overflow Confinement:** Outer wrappers must have `position: relative`. The menu must use `position: absolute; top: calc(100% + 6px); left: 0; right: 0;`.
- **Elevation:** Floating menus must define `z-index: 99999;` and `box-shadow: 0 20px 45px rgba(0,0,0,0.28)` to ensure they never clip behind neighboring cards, tables, or scrollable dialog panels.
- **Scroll Limit:** Menus must define `max-height: 380px; overflow-y: auto;` to guarantee full usability regardless of window resolution.

### 5.4. Lifecycle & Outside Click Handling
- Trigger clicks must call `event.stopPropagation()` to avoid immediate dismissal.
- The global `document.addEventListener('click')` handler must verify whether the click occurred outside the dropdown container and automatically dismiss open menus:
  ```javascript
  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('<name>-dropdown');
    if (dropdown && !dropdown.contains(e.target)) {
      closeDropdown();
    }
  });
  ```
- Opening one custom dropdown must immediately invoke `closeAllDropdowns()` to enforce single-menu focus.
- When an integrated search input is present, opening the dropdown must auto-focus the search field after a `50ms` delay.

---

## 6. Print & Document Layout Geometry

### 6.1. Physical Units
- Coordinates intended for print media must always use physical millimeter units (`mm`), not pixels (`px`), to prevent dpi-dependent scaling drift across different printer drivers.
- Official CNAS sheet boundaries are strictly defined as:
  ```css
  width: 140mm;
  height: 220mm;
  ```

### 6.2. Subgroup Composition & Containing Blocks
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

## 7. Version Control & Release Etiquette
- Bump semantic versions in `package.json` sequentially (`1.0.x`).
- Do not push or pull to remote repositories unless explicitly instructed by the user.
- Build targets must produce reproducible release artifacts in the `dist/` directory.
