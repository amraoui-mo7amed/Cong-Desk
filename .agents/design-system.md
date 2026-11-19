# CongéDesk — Design System & Component Specifications

## 1. Design Philosophy
CongéDesk is designed as an ergonomic administrative workspace for enterprise HR and operations teams. It balances high-density tabular data management with visual clarity, fluid interactions, and precise physical document reproduction.

---

## 2. Typography & RTL Linguistic Rules

### 2.1. Font Families
- **User Interface (Latin / French):**
  - Primary: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
  - Body copy size: `13px` to `14px`
  - Headings: `18px` to `24px` with font weight `700`–`800`
- **User Interface (Arabic):**
  - Primary: `'Tajawal', sans-serif`
  - Weights: `400` (Regular), `500` (Medium), `700` (Bold), `800` (Extra-Bold), `900` (Black)
  - Adjusted line height (`1.5` to `1.6`) for optimal Arabic glyph rendering.
- **Official Form Preview:**
  - French Form: `'Times New Roman', Times, serif` for authentic official form imitation.
  - Arabic Form: `'Tajawal', sans-serif` with exact cell alignment.

### 2.2. Strict RTL Layout Rules
- **Horizontal Mirroring:**
  - Flexbox and CSS grid alignments must adapt dynamically with `[dir="rtl"]`.
  - Margins and borders (`border-left` active indicators in LTR) must flip to `border-right` in RTL:
    ```css
    .calib-menu-item.active {
      border-left: 3px solid var(--primary);
    }
    [dir="rtl"] .calib-menu-item.active {
      border-left: none;
      border-right: 3px solid var(--primary);
    }
    ```
- **Icon Orientation:**
  - Directional icons (e.g. chevrons, arrows, back/forward buttons) must mirror horizontally via `transform: scaleX(-1)` or switch icons in RTL mode.
  - Static non-directional icons (e.g. calendar, printer, user) remain unmirrored.
- **Bidi Isolation:**
  - All numerical values, dates, phone numbers, and coordinate steps (`-1`, `+0.5`) must be enclosed in `<div dir="ltr" style="unicode-bidi: isolate;">` to preserve mathematical signs.

---

## 3. Dark & Light Theme System

### 3.1. Theme Tokens Matrix

| CSS Token | Light Mode Value | Dark Mode Value (`[data-theme="dark"]`) | Description |
| :--- | :--- | :--- | :--- |
| `--bg-main` | `#f8fafc` | `#090d16` | Main window background canvas |
| `--bg-card` | `#ffffff` | `#0f172a` | Card & panel surface background |
| `--bg-subtle` | `rgba(241, 245, 249, 0.7)` | `rgba(30, 41, 59, 0.5)` | Inset headers, summary cards, pills |
| `--border` | `#cbd5e1` | `rgba(51, 65, 85, 0.95)` | Card, input, and container borders |
| `--border-subtle` | `rgba(226, 232, 240, 0.7)` | `rgba(51, 65, 85, 0.4)` | Table row dividers, menu separators |
| `--text-main` | `#0f172a` | `#f8fafc` | Primary titles, active values, headers |
| `--text-muted` | `#334155` | `#cbd5e1` | Standard copy, table cell text |
| `--text-dim` | `#64748b` | `#94a3b8` | Subtitles, field hints, secondary tags |
| `--primary` | `#2563eb` | `#3b82f6` | Brand accent, active buttons, selection |
| `--primary-hover`| `#1d4ed8` | `#60a5fa` | Hover state for primary controls |
| `--primary-subtle`| `rgba(37, 99, 235, 0.12)`| `rgba(59, 130, 246, 0.2)` | Active menu highlights, focus rings |

### 3.2. Semantic Feedback Palette
- **Success:** `#059669` (Light) / `#34d399` (Dark) with `15%` background tint.
- **Warning:** `#d97706` (Light) / `#fbbf24` (Dark) with `15%` background tint.
- **Danger:** `#dc2626` (Light) / `#f87171` (Dark) with `15%` background tint.
- **Info:** `#0284c7` (Light) / `#38bdf8` (Dark) with `15%` background tint.

### 3.3. Document Canvas Immunity
- The pre-printed form preview canvas (`.document-page`) must always maintain an authentic paper surface (`#ffffff` or official watermark) regardless of theme.
- The outer viewport (`.calib-preview-viewport`) darkens in dark mode (`#090d16`) to provide a high-contrast workbench backdrop.

---

## 4. Spacing, Radii & Depth

### 4.1. Radii Hierarchy
- `--radius-xs`: `4px` (Small badges, inline tags)
- `--radius-sm`: `6px` (Buttons, form inputs, tooltips)
- `--radius-md`: `10px` (Cards, dialog headers, content blocks)
- `--radius-lg`: `16px` (Main cards, modal windows, floating panels)
- `--radius-pill`: `9999px` (Pill badges, counter tags, status indicators)

### 4.2. Depth & Shadows
- **Card Rest:** `0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03)`
- **Card Hover:** `0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)`
- **Floating Overflows & Modals:** `0 20px 45px rgba(15, 23, 42, 0.22), 0 4px 14px rgba(15, 23, 42, 0.10)`
  - In Dark Mode: `0 24px 60px rgba(0, 0, 0, 0.85), 0 6px 18px rgba(0, 0, 0, 0.60)`

---

## 5. Custom Overflowed Dropdown Component

### 5.1. Overview & Ban on Native Select
Native `<select>` elements are strictly prohibited for primary data selection due to clipping issues in modal frames, lack of bidirectional search, and inability to format rich item metadata. All primary selectors must implement the custom overflowed dropdown pattern.

### 5.2. Anatomy & State Design
```
+-------------------------------------------------------------------------------+
| TRIGGER BUTTON (.calib-field-trigger-btn)                                      |
|  [ ICON ]  Title Label                                      [ OFFSET ]  [ v ] |
|            Category Subtitle                                                  |
+-------------------------------------------------------------------------------+
       |
       v (Opens Floating Popover via z-index: 99999)
+-------------------------------------------------------------------------------+
| FLOATING MENU (.calib-field-overflow-menu)                                    |
| +---------------------------------------------------------------------------+ |
| | [ Search Icon ]  Filter items & numbers in real-time...                   | |
| +---------------------------------------------------------------------------+ |
| | GENERAL (CATEGORY HEADER)                                                 | |
| |   [ Icon ]  Tout le document (Global)                      [ 0, 0 ]   [ v ]| |
| | AGENT IDENTITY (CATEGORY HEADER)                                          | |
| |   [ Icon ]  Nom et prénom de l'agent                       [X:+2|Y:0] [ v ]| |
| |   [ Icon ]  Grade ou fonction                              [ 0, 0 ]        | |
| | DATES & DURATION (CATEGORY HEADER)                                        | |
| |   [ Icon ]  Départ - Jour (Cases JJ)                       [X:-1|Y:+2]     | |
| |   ...                                                                     | |
+-------------------------------------------------------------------------------+
```

### 5.3. Design Specifications
1. **Trigger Box:**
   - Minimum height: `48px`, padding: `8px 12px`.
   - Displays active icon box (`32px × 32px`), active name, category pill, and current `X, Y` offset pill.
   - Chevron rotates `180deg` on expansion (`transform: rotate(180deg)`).
2. **Floating Popover:**
   - `position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 99999;`
   - `max-height: 380px; overflow-y: auto;`
   - Glassmorphism backdrop filter: `backdrop-filter: blur(12px);`
   - Border: `1px solid var(--border)` with dark-mode slate tinting.
3. **Integrated Search Header:**
   - Pinned search bar with instant substring filtering in Arabic and French.
   - Disables autocomplete, automatically focuses upon popover display.
4. **Item Rows & Selection:**
   - Active row displays primary background tint (`rgba(37, 99, 235, 0.12)`) and side accent border.
   - Includes real-time offset pill with conditional highlight if non-zero.
