# CongéDesk — Design System

## 1. Design Philosophy
CongéDesk is designed as an ergonomic administrative workspace for enterprise HR and operations teams. It balances high-density tabular data management with visual clarity, fluid interactions, and precise physical document reproduction.

---

## 2. Typography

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

---

## 3. Color Tokens

### 3.1. Primary Brand Palette
- `--primary`: `#2563eb` (Vibrant Royal Blue)
- `--primary-hover`: `#1d4ed8`
- `--primary-active`: `#1e40af`
- `--primary-subtle`: `rgba(37, 99, 235, 0.12)`

### 3.2. Semantic Feedback
- **Success:** `#059669` / `rgba(16, 185, 129, 0.15)` (Active status, confirmed balances)
- **Warning:** `#d97706` / `rgba(245, 158, 11, 0.15)` (Pending leaves, thresholds)
- **Danger:** `#dc2626` / `rgba(239, 68, 68, 0.15)` (Insufficient balance, deletion)
- **Info:** `#0284c7` / `rgba(14, 165, 233, 0.15)` (Help notes, hints)

---

## 4. Spacing & Border Radii

### 4.1. Radii Hierarchy
- `--radius-xs`: `4px` (Small badges, inline tags)
- `--radius-sm`: `6px` (Buttons, form inputs, tooltips)
- `--radius-md`: `10px` (Cards, dialog headers, content blocks)
- `--radius-lg`: `16px` (Main cards, modal windows, floating panels)
- `--radius-pill`: `9999px` (Pill badges, counter tags, status indicators)

### 4.2. Spacing Scale
- `xs`: `4px`
- `sm`: `8px`
- `md`: `12px`
- `lg`: `16px`
- `xl`: `24px`
- `2xl`: `32px`

---

## 5. Component Patterns

### 5.1. Metric & Status Badges
- Compact indicators combining a dot or icon with bold text.
- Styled with transparent background tints and matching border accents for high legibility.

### 5.2. Split-Screen Calibration Workspace
- Left Pane: Granular control panel with axis step controls (`-1`, `-0.5`, input, `+0.5`, `+1`), active selection summary, and bulk reset actions.
- Right Pane: Centered, proportionally scaled document canvas representing the `140 mm × 220 mm` physical page with interactive field highlights.

### 5.3. Slide-over Action Drawer
- Smoothly animated drawer sliding in from the end of the viewport (right in LTR, left in RTL).
- Houses multi-step forms with live calculation badges that react to user keystrokes in real time.
