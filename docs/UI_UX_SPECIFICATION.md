# M3DL — Complete UI/UX Specification Document

> **Version:** 1.0  
> **Purpose:** Visual blueprint for Figma design phase  
> **DO NOT** implement components from this document — design first, code later.  
> **Scope:** Mobile App (iOS/Android) + Website (Desktop/Tablet)

---

# 1. Brand Identity

## Design Philosophy

M3DL follows a **premium minimalism** approach — Apple-inspired simplicity fused with a modern gym aesthetic. Every screen communicates three core feelings: **trust**, **motivation**, and **performance**.

The interface must feel like a premium fitness device, not a generic app. Think the clarity of Apple Health paired with the energy of Nike Training Club. Nothing decorative. Everything purposeful.

## Core Personality Traits

- **Confident** — Bold typography, generous whitespace, decisive color choices
- **Energetic** — Subtle motion, vibrant accent moments, dynamic layouts
- **Trustworthy** — Clean alignment, predictable patterns, consistent spacing
- **Premium** — Refined corners, deliberate elevation, no visual clutter
- **Human** — Warm when needed, motivational without being aggressive

## Emotional Tone

| Context | Feeling |
|---------|---------|
| Onboarding | Welcoming, exciting, personal |
| Workout view | Focused, clear, powerful |
| Progress | Rewarding, informative, encouraging |
| Social/Coach | Warm, connected, supportive |
| Settings | Calm, controlled, clear |
| Errors | Forgiving, helpful, never punishing |

---

# 2. Theme

## Light Theme

**Background:** Pure white (`#FFFFFF`) as foundation. Off-white (`~#F5F5F7`) for secondary backgrounds. The overall feel should be bright, airian, and clean — like standing in a well-lit modern gym at sunrise.

**Surfaces and Cards:** White cards with subtle separation from background. Cards should feel tangible but lightweight. Use very faint grey dividers and spacing rather than heavy borders.

**Elevation and Shadows:** Light shadow system. Cards at rest cast a barely perceptible shadow — roughly 0–2 Y offset, subtle blur, low opacity. Raised elements (modals, action sheets) cast more pronounced but still soft shadows.

**Borders:** Use borders sparingly. When needed, use hairline (`0.5px–1px`) strokes in a very light grey. Prefer spacing and elevation over borders for separation.

**Rounded Corners:** Consistent 12px radius for cards. 16px for modal sheets. 8px for small elements (buttons, chips, inputs). 24px for large containers like bottom sheets. Full-round for avatars and icon containers.

**Glass Effects:** Reserve for overlay contexts only — bottom sheets, modals, and paused states. A very subtle frosted glass (backdrop blur 10–20px, semi-transparent white/gray tint) that reveals motion behind without distracting.

**Blur Usage:** Applied sparingly. Only for overlays, tab bars in certain contexts, and image backgrounds. Never decorative.

**Gradients:** No full-screen gradients. Small accent gradients only — progress bars, achievement badges, and the primary CTA button. The direction should feel energetic (e.g., top-left to bottom-right, or bottom-up for progress fills).

## Dark Theme

**Background:** Deep charcoal (`~#1C1C1E`) as foundation. Slightly lighter surfaces (`~#2C2C2E`) for cards. The dark theme should feel like a nighttime gym — focused, intimate, intense.

**Surfaces and Cards:** Cards in dark mode gain a subtle border (`1px` at very low opacity) to define their edges against the background, since shadows are less visible.

**Elevation and Shadows:** In dark mode, elevation is communicated through brightness rather than shadows. Higher surfaces should be slightly lighter. The difference is subtle — 3–5% brightness increments.

**Borders:** Hairline borders work well in dark mode to separate elements. Use very subtle light grey at low opacity.

**Rounded Corners:** Maintain identical radius values between themes. Never change shape based on theme.

**Glass Effects:** Dark mode glass effects are more dramatic — deep charcoal backgrounds with subtle light tint, blur 20–30px. Use for modals and action sheets primarily.

**Blur Usage:** More visible in dark mode. Tab bars and navigation elements benefit from blur to suggest layering.

**Gradients:** Brighter, more saturated in dark mode to maintain visual energy against dark backgrounds.

## Theme Switching

Animate transitions smoothly between themes (300–400ms). Crossfade background, cards shift brightness, text adjusts contrast. No jarring instant swaps.

---

# 3. Color Philosophy

## Primary Color

A single primary color that defines M3DL. It should feel like the brand's heartbeat — energetic but not aggressive. This color appears on:

- Primary action buttons
- Selected tab bar items
- Active slider/switch states
- Key accent text (headlines, stats)
- Progress indicators
- Brand icon elements

The primary color must work on both white and dark backgrounds. Two variants exist: a standard version for light mode, and a slightly brighter/saturated version for dark mode.

Do NOT overuse the primary color. It loses impact when everywhere. Reserve it for moments that matter — calls to action, completed states, active elements.

## Secondary/Accent Color

A supporting accent used sparingly for:

- Secondary actions (outline buttons)
- Certain stat highlights
- Coach/community contexts
- Alternative action states

This color should be distinctly different from primary — think complementary on the color wheel, not a lighter shade of the same hue.

## Success

Used for:

- Completed workouts
- Goal achievements
- Verified badges
- Confirmation states
- Progress at 100%

Should feel rewarding. Slightly muted, never neon.

## Warning/Neutral

Used for:

- Approaching limits
- Skip/rest day states
- Moderate progress
- Info banners

Should feel informative, not alarming.

## Error

Used for:

- Failed actions
- Missed workouts
- Form validation errors
- Critical alerts

Should be noticeable but not anxiety-inducing. More of a gentle correction than an alarm.

## Semantic Mapping

| Element | Color Role |
|---------|-----------|
| Navigate forward | Primary |
| Confirm action | Primary |
| Delete/Remove | Error |
| Skip/Snooze | Warning/Neutral |
| Complete | Success |
| In Progress | Primary |
| Pending | Warning/Neutral |
| Cancel | Ghost/Neutral |
| Edit | Accent/Secondary |

---

# 4. Typography

## System Font Stack

Use the platform's native San Francisco (iOS) or Roboto (Android) for optimal readability. For branding moments, a premium sans-serif like Inter or Plus Jakarta Sans can be used for headlines only.

## Type Scale

**Hero Title (Onboarding, Brand Pages)**
- 36–44px (mobile) / 52–64px (desktop)
- Extra bold weight (800–900)
- Tight tracking (-0.5px)
- Leading: 1.1

**Screen Title (Page Headers)**
- 28–32px (mobile) / 36–42px (desktop)
- Bold weight (700)
- Leading: 1.2

**Section Title**
- 20–24px (mobile) / 24–28px (desktop)
- Semi-bold weight (600)
- Leading: 1.3

**Card Title**
- 16–18px
- Semi-bold weight (600)
- Used for workout names, coach names, plan titles

**Subtitle / Body Large**
- 15–17px
- Regular weight (400)
- Leading: 1.5
- Used for descriptions, exercise names, stat labels

**Body / Paragraph**
- 14–15px
- Regular weight (400)
- Leading: 1.6
- Used for secondary information, instructions, form labels

**Caption / Meta**
- 12–13px
- Regular or Medium weight (400–500)
- Used for timestamps, badges, secondary stats

**Button Text**
- 15–17px
- Semi-bold weight (600)
- All label cases (never all-caps)
- Slightly tighter tracking

**Statistic Numbers**
- 28–40px (featured)
- 18–24px (inline)
- Bold weight (700)
- Monospaced digits preferred for alignment in tables

## Typography Rules

- Maximum line length for body text: 60–70 characters
- Minimum contrast ratio: 4.5:1 for body, 3:1 for large text
- Never use all-caps for body content (OK for very short labels)
- Never justify text on mobile
- Status labels and badges can use slightly tighter tracking

---

# 5. Icon Style

## Icon Family

Use a single consistent icon set throughout. Options: SF Symbols (iOS), Material Icons (Android), or a custom outlined set. The set must exist in both outlined and filled variants.

## Default State: Outlined

All icons default to **outlined** with 1.5–2px stroke weight. They should feel crisp and modern. Consistent corner rounding across all icons.

## Active/Selected State: Filled

When an icon represents an active state (tab bar selected, filter applied, toggled on), it transitions to **filled**. The fill uses the primary color.

## Size System

| Context | Size (px) |
|---------|-----------|
| Tab bar icons | 24×24 |
| Navigation bar icons | 24×24 |
| Card icons | 20×20 |
| Inline with text | 16×16 |
| Stat/feature icons | 28×32 |
| Large empty state icons | 48–64 |

## Style Consistency

- All icons must share the same visual weight
- No mixed icon families (outlined + filled is OK, but not line + duotone + filled)
- SF Symbols style (rounded terminals, consistent curves) is preferred
- Avoid brand-specific icons for generic actions (use standard icons for share, search, settings, etc.)

## Animation

- Tab bar icon transitions: subtle scale (1.0 → 1.1) + fill transition (200ms)
- Like/favorite: gentle pop animation (spring)
- Loading/refreshing: smooth rotation without jerkiness
- Completion: checkmark draw animation or subtle pulse
- Navigation chevrons: never animate by default

---

# 6. Card System

## Card Principles

- Every card is a tappable/clickable container
- Cards never overlap
- Cards within a list maintain identical width
- Cards use consistent internal padding (16px)
- Cards have a single action per tap (if multiple actions needed, use buttons within)

---

### Workout Card

**Purpose:** Display a single workout day's summary in a workout plan.

**Layout:**
- Top: Day name (e.g., "Day 1 — Upper A") + exercise count badge
- Middle: Scrollable horizontal list of exercise mini-cards (or vertical list for compact view)
- Bottom: Total volume stat + estimated duration

**States:**
- Default: Shows preview of exercises
- Completed: Subtle success accent, checkmark overlay or tint
- In Progress: Primary color accent, progress indicator
- Locked (future): Greyed out, subtle lock icon
- Expanded: Exercises visible inline
- Collapsed: Compact with count only

**Interaction:**
- Tap → Navigate to workout day detail
- Long press → Quick actions (mark complete, skip, view notes)
- Swipe (on own workout) → Options to rearrange

---

### Coach Card

**Purpose:** Display a coach profile in lists/search results.

**Layout:**
- Round avatar (48–56px) on left
- Name + specialization on right
- Rating stars + review count below name
- Badge (verified, featured) at top-right

**States:**
- Default: Full information
- Compact: Avatar + name only (for horizontal scroll lists)
- Connected: Subtle connected indicator (green dot)
- Requested: Pending indicator (yellow dot)

**Interaction:**
- Tap → Navigate to coach detail profile
- Bookmark/Follow icon at bottom-right

---

### Statistic Card

**Purpose:** Display a single metric prominently.

**Layout:**
- Large number/value (top, bold)
- Metric label below (smaller, subdued)
- Optional: Trend arrow (up/down) + percentage change
- Optional: Mini sparkline chart at bottom

**Variants:**
- Featured: Larger, primary color accent, elevated shadow — used for main dashboard stat
- Standard: Regular size, neutral — used for secondary metrics
- Inline: Compact, left-aligned with icon — used in lists

---

### Progress Card

**Purpose:** Show progress toward a goal or weekly target.

**Layout:**
- Title: Goal name or period (e.g., "This Week")
- Progress bar: Thin (4–6px), rounded caps, animated fill
- Label: "6 of 10 workouts completed" or "67%"
- Optional: Circular ring variant for completion percentage

**States:**
- Empty: Grey bar at 0%, motivational message
- In progress: Primary color fill, partial
- Near complete: Warning color as approach 90%+
- Complete: Success color, subtle celebration (gentle scale animation on completion)

---

### Subscription Card

**Purpose:** Display plan/pricing information.

**Layout:**
- Top: Plan name (e.g., "Premium Monthly")
- Price: Large, prominent ("$19.99/mo")
- Features list: Bulleted or checkmark list
- CTA button: Primary style for upgrade, ghost for current plan

**States:**
- Active: Green/primary border, "Current Plan" badge
- Available: Default presentation
- Locked (super-owner only): Greyed out with lock

---

### Achievement Card

**Purpose:** Show a badge or accomplishment.

**Layout:**
- Icon/Badge: Circular container with achievement icon (48–56px)
- Achievement name: Bold, below icon
- Description: Smaller, subdued
- Unlock date: Caption style at bottom
- XP/reward label: Small badge at top-right

**States:**
- Unlocked: Full color, complete
- Locked: Greyscale or faded with subtle lock overlay
- In Progress: Partial fill ring around icon, progress text

---

### Notification Card

**Purpose:** Display a system or user notification.

**Layout:**
- Icon (left): Contextual — achievement, reminder, system, message
- Title (bold): Notification title
- Body: One line of message text
- Timestamp: Caption style, right-aligned or bottom-right
- Unread indicator: Small dot (left of icon) — uses primary color

**States:**
- Unread: Bold title, dot visible
- Read: Normal weight, dot hidden
- Actionable: Right chevron or action button

---

### Settings Card

**Purpose:** Group related settings items.

**Layout:**
- Section header: Group title (all caps recommended, subdued)
- Items: Label + control (toggle, chevron, value) on opposite ends
- Dividers: Hairline between items, no border on last item
- Icon: Leading icon for each row (optional, keep consistent)

**Interaction:**
- Tap row with chevron → Navigate to detail settings
- Toggle → Instant state change with smooth toggle animation
- Value display → Tap to edit inline or navigate to picker

---

# 7. Buttons

## Button Principles

- Every button communicates its importance through visual weight
- Buttons have a minimum height of 48px (mobile) for touch targets
- Buttons maintain consistent internal padding (16px horizontal, 12px vertical minimum)
- Buttons use rounded corners: 12px for full-width, 8px for inline

---

### Primary Button

**Purpose:** Main call to action. One per screen.

**Visual:**
- Fill: Primary gradient
- Text: White, semi-bold, 16px
- Corner radius: 12px
- Height: 52–56px
- Full-width preferred on mobile

**States:**
- Default: Full gradient
- Pressed: Slightly darker, subtle scale-down (0.97)
- Hover (desktop): Slight lift (shadow increase)
- Cannot coexist with another primary on same screen

---

### Secondary Button

**Purpose:** Important but not primary action.

**Visual:**
- Fill: Secondary/surface color (light mode: off-white, dark mode: lighter surface)
- Text: Primary or body color
- Same height and radius as primary
- Less visual weight

---

### Outline Button

**Purpose:** Alternative to primary. Used for "Sign Up" alongside "Log In" etc.

**Visual:**
- Background: Transparent
- Border: 1.5–2px, primary color
- Text: Primary color
- Same dimensions as primary

**States:**
- Default: Transparent with border
- Pressed: Light fill (10% primary opacity)
- Hover (desktop): Slightly heavier border

---

### Ghost Button

**Purpose:** Least visually intrusive action. For dismiss, cancel, or secondary options.

**Visual:**
- No background, no border
- Text only, body color or subdued
- Text turns primary on press

**Usage:**
- Cancel buttons
- "Skip" on onboarding
- "See all" links
- Dismiss actions

---

### Danger Button

**Purpose:** Destructive actions — delete, remove, cancel subscription.

**Visual:**
- Same as primary but uses error/semantic red
- Full fill for confirm delete dialogs
- Outline variant for less severe destructive actions

---

### FAB (Floating Action Button)

**Purpose:** Single primary action that floats above content.

**Visual:**
- Circular (56px diameter)
- Primary gradient fill
- White icon (24px)
- Shadow: Elevated, soft (8 Y offset, 24 blur)
- Position: Bottom-right, 16px inset from edges

**States:**
- Default: Elevated
- Pressed: Slight scale-down
- Contextual: Changes icon based on screen context (e.g., + for workouts, pencil for notes)

---

### Icon Button

**Purpose:** Compact action without text label.

**Visual:**
- 40×40px touch target minimum
- Icon fills available space (20–24px icon)
- Transparent background
- Optional subtle circle background on hover/press

**Usage:**
- Favorites, bookmarks
- Info/help toggles
- Close/dismiss (X icon)

---

### Loading Button

**Purpose:** Indicate action is processing.

**Visual:**
- Standard button shape
- Text fades out or shifts to accommodate spinner
- Spinner (18–20px) centered in button
- Button remains at same width to prevent layout shift

**States:**
- Loading: Spinner visible, disabled interaction
- Complete: Brief success checkmark (500ms) → return to default
- Error: Brief error indicator (500ms) → return to default

---

### Disabled State

**Visual:**
- Reduced opacity (40–50%)
- No hover/press effects
- Cursor: not-allowed (desktop)
- No shadow/elevation

**Usage:**
- Form incomplete
- Action not yet available
- Maximum reached

---

# 8. Inputs

## Input Principles

- Every input has a clear label (floating or top-positioned)
- Minimum touch height: 48px
- Clear visual distinction between active, inactive, error, and disabled states
- Consistent internal padding (12–16px horizontal, 12px vertical)

---

### Text Input

**Visual:**
- Background: Surface color (light mode: white/off-white, dark mode: slightly lighter surface)
- Border: Hairline (1px), subdued grey
- Corner radius: 10px
- Label: Floating (moves up on focus/fill) OR top-positioned
- Placeholder: Subdued text color

**States:**
- Default: Subtle border, no shadow
- Active/Focused: Primary color border, subtle glow/shadow
- Filled: Border returns to subdued, label remains raised
- Error: Error color border, error message below (12px, error color)
- Disabled: 40% opacity, no interaction

---

### Password Input

Same as text input with:

- Visibility toggle icon (eye) at right edge
- Toggle between text and secure dots
- Optional strength indicator below (for registration)

---

### OTP Input

**Visual:**
- Series of individual boxes (typically 4–6)
- Each box: 44–48px square
- Rounded corners: 10px
- Border: Subdued when empty, primary when active
- Focus: Automatically advances to next box on digit entry

**States:**
- Empty: Dashed or subdued border
- Filled: Solid border, digit centered
- Active: Primary border, blinking cursor simulation
- Error: Error border, shake animation (gentle)
- Complete: Success border, checkmark

---

### Phone Input

**Visual:**
- Country code picker (left, flag + code)
- Phone number input (right)
- Separated by subtle divider or spacing
- Same visual style as text input

---

### Search Input

**Visual:**
- Rounded pill shape (20px corner radius)
- Search icon (left, 16px)
- Clear button (right, appears on text entry)
- Background: Light grey surface (light mode), slightly lighter surface (dark mode)
- No border or very subtle

**States:**
- Default: Placeholder text ("Search exercises, coaches...")
- Active/Focused: Primary cursor, full keyboard
- Filled: Clear button visible

---

### Dropdown / Picker

**Visual:**
- Same as text input appearance
- Chevron icon (right)
- On tap: Bottom sheet (mobile) or dropdown (desktop)
- Selected value displayed in input area

**Behavior:**
- Bottom sheet: 40–60% screen height
- Scrollable list with search at top (if 8+ items)
- Selected item: Primary color checkmark

---

### Date Input

**Visual:**
- Same as text input
- Calendar icon (right)
- Displays formatted date (e.g., "May 15, 2026")

**Behavior:**
- iOS: Native date picker wheel
- Android: Native date picker dialog
- Desktop: Calendar dropdown
- Min/max date constraints applied

---

### Number Input

**Visual:**
- Same as text input
- Stepper buttons (- / +) at right for adjustable values
- Alternately: plain numeric keyboard on tap

**Usage:**
- Age, weight, height, sets, reps
- Validation: min/max enforced

---

### Textarea

**Visual:**
- Same as text input but taller (min 3 lines, 80px)
- Resizable only on desktop (bottom-right handle)
- Character count at bottom-right (optional)

---

# 9. Animations

## Animation Principles

- 60fps target on all animations
- Duration range: 200-500ms
- Easing: smooth, natural curves (ease-in-out for transitions, spring for feedback)
- Never animate for decoration — every animation serves purpose
- Respect `prefers-reduced-motion` (OS-level accessibility setting)

---

### Page Transitions

**Forward navigation** (list → detail, deeper into app):
- Slide left: Current page slides out left, new page slides in from right
- Duration: 300–350ms
- Easing: ease-in-out

**Back navigation:**
- Slide right: Reverse of forward
- Same duration and easing

**Modal presentation:**
- Bottom sheet: Slides up from bottom (300ms, spring)
- Full screen: Fade + slight scale up (300ms)

**Tab switching:**
- Instant (no crossfade or slide between tabs)
- Content within tab can fade or stagger in (200ms)

---

### Button Press

- Scale: 1.0 → 0.97 (on press) → 1.0 (on release)
- Duration: 100ms press, 150ms release
- Easing: spring for release
- Only for filled/outline buttons — not for ghost or icon buttons

---

### Card Hover (Desktop)

- Slight elevation increase (shadow deepens)
- Subtle Y translation: 0 → -2px
- Duration: 200ms
- Easing: ease-out

---

### Theme Switching

- Crossfade: 300–400ms
- Backgrounds fade between colors
- Text adjusts with slight delay (staggered, 50ms per layer)
- Smooth, non-jarring — no flickering

---

### Loading States

**Skeleton screens:**
- Animated shimmer: Gradient sweep across grey placeholder shapes
- Duration: 1.5s per cycle, infinite loop
- Shapes match final content layout (rectangles for text, circles for avatars)

**Spinners:**
- Smooth rotation (360° over 1s, linear)
- Non-jerky — use continuous rotation, not stepped
- Size: 20–40px depending on context

**Progress bars:**
- Smooth fill animation (300–500ms)
- Continuous for indeterminate states
- Ease-in-out for determinate progress

---

### Navigation Animations

**Bottom tab bar:**
- Icon transition: Outlined → Filled (200ms crossfade)
- Active indicator: Subtle slide or scale between tabs

**Top app bar:**
- Title can shrink/expand on scroll (collapsing header effect)
- Background gains elevation shadow on scroll

---

### Pull to Refresh

- Icon: Standard platform refresh indicator
- Pull threshold: ~80px
- Release triggers refresh with spinner
- Smooth resistance curve (increasing tension as pulled further)

---

### Success Animations

- Checkmark: Draw animation (300ms, stroke-dashoffset technique)
- Gentle pulse on completion elements (scale 1.0 → 1.05 → 1.0, 400ms)
- No confetti or celebration overload — subtle and rewarding

---

### Empty State Animations

- Illustration fades in (300ms)
- Text fades in with slight delay (400ms)
- CTA button fades in last (500ms)
- Gentle — never draws attention to emptiness

---

### Micro Interactions

**Toggle switch:**
- Thumb slides between positions (200ms)
- Track color changes in sync

**Slider:**
- Thumb follows touch precisely
- Value label appears above thumb during drag
- Snap to nearest step on release

**Like/Favorite:**
- Heart icon: Gentle pop animation (spring, 300ms)
- Filled state transition

**List item swipe:**
- Action buttons reveal behind (delete, archive)
- Resistance before threshold, commit past threshold

---

# 10. Navigation

## Mobile Navigation

### Bottom Navigation

**Structure:** 4–5 tabs maximum.

**Tabs (Trainee):**
1. Home (dashboard icon)
2. Workout (dumbbell/barbell icon)
3. Progress (chart icon)
4. Profile (person icon)

**Tabs (Coach):**
1. Dashboard
2. Trainees
3. Plans
4. Profile

**Tabs (Owner):**
1. Dashboard
2. Coaches
3. Trainees
4. Settings

**Visual:**
- Icon + label (label visible at all times — no "icon only until active")
- Active: Filled icon + primary color
- Inactive: Outlined icon + subdued color
- Background: Subtle blur effect (or solid in non-glass contexts)
- Height: ~56px (iOS safe area included)

---

### Top App Bar

**Structure:**
- Back button (left, when applicable)
- Screen title (centered or left-aligned for drill-down views)
- Action icons (right, 1–2 max)

**Visual:**
- Background: Matches page background (or subtle blur for scroll-through)
- Title: Bold, 18–20px
- Bottom border: Appears on scroll (hairline, subtle)

**Scroll behavior:**
- Title can collapse to smaller size on scroll (large title → small title pattern)
- Background gains shadow/border on scroll

---

### Drawer (Menu)

**Used:** Only for settings-heavy sections or super-owner admin views.

**Visual:**
- Slides from left (280–320px width)
- Semi-transparent backdrop (tap to dismiss)
- User info at top (avatar + name + role)
- Menu items with icons
- Logout at bottom (separated)

---

### Back Navigation

- Always show back button when navigating to a detail/sub view
- First screen in a tab stack has no back button
- Swipe back gesture supported (iOS)
- Hardware back button supported (Android)

---

## Website Navigation

### Desktop Header

- Logo (left)
- Navigation links (center): Home, Features, Pricing, Coaches, About
- CTA buttons (right): Log In, Get Started (primary)
- Sticky on scroll
- Height: ~72px
- Background: Slight blur or solid white

### Mobile Website Header

- Logo (left)
- Hamburger menu (right)
- Toggle expands full-screen menu overlay
- Menu items: Large, bold, full-width
- CTA buttons at bottom of overlay

### Breadcrumbs (Website)

- Used on: Info pages, coach details, content pages
- Separator: ">" or "/"
- Current page: Bold, not linked
- Mobile: Hide or collapse to "Back"

---

# 11. Website Structure

## Pages and Purpose

### Home (Landing)
**Purpose:** First impression. Convey M3DL's value proposition — intelligent fitness without complexity. Hero section with app preview or brand statement. Feature highlights. CTA to download or register.

### About
**Purpose:** Tell M3DL's story. Mission, vision, team (if applicable). What makes M3DL different. Build trust with potential users.

### Features
**Purpose:** Detailed breakdown of all features. Chunked into sections: Smart Workouts, Progress Tracking, Coach Connection, Nutrition, Community. Use icon + heading + description pattern. Screenshots or mockups alongside each feature.

### Pricing
**Purpose:** Display subscription plans. Clean pricing cards (monthly, yearly, coach packages). Feature comparison table below. FAQ about billing below cards.

### Coaches
**Purpose:** Browse available coaches. Search + filter (specialization, rating, availability). Grid of coach cards. Each card: name, specialization, rating, badge, brief bio. Pagination or infinite scroll.

### Coach Details
**Purpose:** Full coach profile. Photo, bio, specialization, experience, certifications, reviews from trainees. CTA to request coach or view plans.

### Download
**Purpose:** App store links. iOS App Store badge. Google Play badge. QR code for direct download. Device mockups showing the app.

### FAQ
**Purpose:** Answer common questions. Accordion-style expandable sections. Categories: Account, Workouts, Payments, Coaching, Technical. Search within FAQ (optional).

### Contact
**Purpose:** Support contact form. Subject dropdown. Message textarea. Email alternative. Response time indicator.

### Gym Owner Request
**Purpose:** Owner application form. Company details, gym name, location, branches, size. Submit for review. Status tracking after submission.

### Terms of Service
**Purpose:** Legal document. Clear section headers. Version + last updated date at top.

### Privacy Policy
**Purpose:** Privacy document. Same structure as Terms.

### Login
**Purpose:** Email/password sign in. Social login options (optional). "Forgot password" link. Link to register at bottom.

### Register
**Purpose:** Create account. Role selection first (Trainee, Coach, Owner). Then role-specific form fields. Progress indicator for multi-step registration.

### Forgot Password
**Purpose:** Password reset flow. Step 1: Enter email. Step 2: Verify OTP. Step 3: Set new password. Clean, focused, minimal.

---

# 12. Mobile App Structure

## Trainee Pages

### Home / Dashboard
**Purpose:** Daily overview. Greeting + streak counter. Today's scheduled workout (card). Next workout preview. Quick stats (workouts this week, volume, calories). Motivational quote or tip (optional bottom card).

### Workout Plan View
**Purpose:** Current week's workout plan. Horizontal day selector (scrollable). Selected day expands to show exercise list. Each exercise: name, sets, reps, rest timer. Tap exercise → detail view.

### Workout Session (Active)
**Purpose:** In-workout experience. Current exercise prominently at top. Set tracker (set 1, 2, 3...). Weight input + rep input. Rest timer between sets. Progress bar across top for session completion. End workout button.

### Exercise Detail
**Purpose:** Show exercise information. Video/gif demonstration. Instructions list. Primary + secondary muscles highlighted. Equipment needed. Alternative exercises listed below.

### Progress
**Purpose:** Visual progress tracking. Weekly volume chart (bar). Muscle group development. Personal records section. Workout consistency calendar (heat map style). Trend lines for key metrics.

### Profile
**Purpose:** User profile and settings. Avatar + name + goal. Personal stats (age, height, weight). Experience level. Goal re-selection. App settings (theme, notifications, units).

### Diet (if subscribed)
**Purpose:** Daily meal plan. Meal list by time. Log meals as completed. Track water intake. Macros summary (protein, carbs, fats).

### Achievements
**Purpose:** Achievement gallery. Grid of badges. Filter: unlocked, locked, in progress. Tap badge → detail with unlock criteria.

### Chat / Messages
**Purpose:** Conversations with coach. Message list. Thread view. Typing indicator. Message types: text, image, system note.

### Subscription
**Purpose:** Current plan details. Renewal date. Features list. Upgrade/downgrade options. Payment history.

### Notifications
**Purpose:** Notification history. Grouped by date. Swipe dismiss. Tap → navigate to context.

### Settings
**Purpose:** App configuration. Theme toggle (light/dark/system). Notification settings. Units (metric/imperial). Privacy controls. Account management. Logout.

---

## Coach Pages

### Dashboard
**Purpose:** Overview of coach activities. Total trainees count. New requests badge. Today's interactions. Weekly stats (trainees active, messages sent).

### Trainees List
**Purpose:** Manage all trainees. Search + filter. List: avatar + name + status (active, inactive, pending). Tap → trainee detail.

### Trainee Detail
**Purpose:** Individual trainee view. Profile info. Assigned plan. Progress charts. Exercise history. Notes section (coach-only). Message button.

### Plans Library
**Purpose:** Coach-created workout plans. Create new plan. Edit existing. Duplicate template. Assign to trainee(s).

### Plan Builder
**Purpose:** Create/edit workout plan. Name + description. Days configuration. Exercise selection per day. Sets/reps/rest editing. Save as template.

### Requests
**Purpose:** Incoming trainee requests. Accept/decline. Reason/note. Request list sorted by date.

### Messages
**Purpose:** All conversations. Unified inbox (all trainees). Quick reply. Filter by trainee.

### Profile
**Purpose:** Coach profile settings. Bio, specialization, experience. Certifications. Working hours. Max trainees setting.

---

## Owner Pages

### Dashboard
**Purpose:** Gym/business overview. Total trainees + coaches. Revenue stats (if applicable). Active subscriptions. Recent activity log.

### Coaches Management
**Purpose:** List of coaches at gym. Add coach. Remove coach. View coach profiles. Track coach performance (trainee count, reviews).

### Trainees Management
**Purpose:** All trainees at gym. Search, filter, export. View trainee details. Monitor engagement (last active, subscription status).

### Subscription Management
**Purpose:** Package configuration. Create/Edit packages. Pricing. Feature toggles. Discount code management.

### Financial / Payments
**Purpose:** Payment requests review. Approve/reject payments. Transaction history. Revenue reports. Refund management.

### Branches (if multi-branch)
**Purpose:** Branch list. Add/edit branches. Link coaches and trainees to branch. Branch-level stats.

### Settings
**Purpose:** Gym profile settings. Name, address, logo. Notification preferences. Team management.

---

## Super Owner Pages (Admin)

### Dashboard
**Purpose:** Platform-wide overview. Total users, gyms, revenue. Key metrics. Recent registrations. System health.

### Owners Management
**Purpose:** List of all gym owners. Approve/reject applications. View owner details. Suspend/reactivate.

### Users Overview
**Purpose:** All platform users (owners, coaches, trainees). Global search. Filter by role. View any user details.

### Content Management
**Purpose:** Manage tips, articles, exercise library. Add/edit content. Preview before publish.

### System Settings
**Purpose:** Platform configuration. Feature flags. Global announcement broadcast. Achievement definitions. Legal content management (terms, privacy).

### Reports
**Purpose:** Platform analytics. Growth charts. Revenue reports. User acquisition. Engagement metrics.

---

# 13. Onboarding Flow

## Splash Screen

- Logo centered
- Subtle fade-in animation (600ms)
- Auto-transitions to welcome after 1–2 seconds
- Dark background option for premium feel

## Welcome Screen

- Full-screen illustration or brand visual
- Headline: "Your Intelligent Fitness Journey"
- Subheadline: One sentence value proposition
- CTA: "Get Started" (primary button)
- "Already have an account? Log In" (ghost link)

## Choose Role

- Three large cards: **Trainee**, **Coach**, **Owner**
- Each card: Icon + role name + brief one-line description
- Cards are horizontally centered, stack vertically
- Selected card: Primary border, subtle lift
- Continue button appears after selection

## Registration Flow (Role-Specific)

### Trainee Registration

**Step 1 — Basic Info**
- Name
- Email
- Phone (optional)
- Password + confirm
- Continue button

**Step 2 — Physical Profile**
- Age (number picker)
- Gender (segmented control)
- Height (number + unit)
- Weight (number + unit)
- These appear as a vertical form, one field at a time or scrollable

**Step 3 — Goals & Experience**
- Goal selection (cards, single select): Muscle Gain, Fat Loss, General Fitness, Strength
- Experience level (cards, single select): Beginner, Intermediate, Advanced
- Training days per week (stepper: 2–6)

**Step 4 — Gym Setup**
- Gym type (cards): Basic, Standard, Premium
- Available equipment (multi-select chips/tags)
- Injuries/limitations (optional, multi-select chips)

**Step 5 — Priority Muscle (Optional)**
- Single-select: Chest, Back, Shoulders, Arms, Legs, No Preference
- Brief explanation: "We can prioritize one muscle group"
- Skip option

**Step 6 — Confirm & Finish**
- Profile summary card
- "Generate My Workout" primary button
- Post-registration: Generate starter workout → Show workout ready screen → Navigate to home

### Coach Registration

**Step 1 — Account**
- Name, email, phone, password

**Step 2 — Professional Profile**
- Specialization (multi-select or dropdown)
- Years of experience (number)
- Bio (textarea)
- Certifications (upload images)

**Step 3 — Work Setup**
- Employment type (full-time, part-time, freelance)
- Working days (multi-select: days of week)
- Max trainees (number)

**Step 4 — Confirm**
- Summary + submit for review
- "Profile submitted for verification" confirmation screen

### Owner Registration

**Step 1 — Account**
- Name, email, phone, password

**Step 2 — Gym Details**
- Gym name
- Address
- Country/City
- Number of branches

**Step 3 — Additional Info (Optional)**
- Gym size (dropdown)
- Expected members (number)

**Step 4 — Submit**
- Summary + submit for review
- "Application submitted" confirmation

---

## Login Flow

- Email + password fields
- "Log In" primary button
- "Forgot Password?" ghost link
- Social login options (optional, below primary CTA)
- "Don't have an account? Register" link

## Forgot Password Flow

**Step 1:** Enter email → Send OTP
**Step 2:** Verify OTP (check inbox, enter code)
**Step 3:** New password + confirm
**Step 4:** Success → Redirect to login

---

# 14. UX Rules

## Spacing System

Use a consistent 4px grid system. All spacing values fall on multiples of 4.

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Between icon and text in same row |
| sm | 8px | Between related elements (label + input) |
| md | 12px | Between elements in a card |
| lg | 16px | Card padding, between form fields |
| xl | 24px | Between sections, card margins |
| 2xl | 32px | Between major sections |
| 3xl | 48px | Page section spacing |

## Consistency

- Same element types use same visual style everywhere
- Cards use same padding across entire app
- Buttons same height across all contexts
- Icons same stroke weight across entire app
- Error messages same position and style across all forms
- Loading states same pattern across all data fetching

## Empty States

Every list that can be empty MUST have an empty state:

- Centered illustration (simple, subtle — 64px max)
- Brief message explaining why it's empty
- Actionable CTA to fill it (e.g., "Generate your first workout plan")

**Never show:** Blank white screen, broken layout, just a spinner that never resolves.

## Error States

- Inline errors below the relevant field (form validation)
- Toast/banner for transient errors (network failure, save failed)
- Full-screen error for catastrophic failure (with retry CTA)
- Error messages are helpful, never technical:
  - ❌ "Error 500: Internal Server Error"
  - ✅ "Something went wrong. Please try again."

## Loading States

- Skeleton screens for page-level content loading
- Button spinners for action-level loading
- Pull-to-refresh for list refresh
- Never show a generic loading spinner on a page without context

## Accessibility

- All touch targets minimum 44×44pt (platform minimum)
- Color contrast: 4.5:1 minimum for body text, 3:1 for large text
- All tappable elements must have accessible labels
- Support Dynamic Type / font scaling (iOS) / accessibility font sizes (Android)
- Support `prefers-reduced-motion` (disable non-essential animations)
- Form inputs must have associated labels (not placeholder-only)
- Role and state announced for custom controls (toggles, sliders, pickers)
- Keyboard navigation support for web (tab order, focus indicators)

## Touch Targets

- Buttons: Minimum 44×44pt
- Cards: Entire card is tappable (minimum 44pt height)
- Icon buttons: 40×40pt minimum, but pad to 44×44pt hit area
- Slider thumbs: 44×44pt minimum
- Bottom sheet handles: 44×28pt minimum (30pt wide preferred)
- Close/X buttons: 44×44pt hit area

## Responsive Behavior

### Mobile (320–428px)
- Single column layout
- Bottom navigation
- Full-width cards
- Collapsible sections

### Tablet (768–1024px)
- Two-column layouts possible
- Sidebar navigation optional
- Split view for list + detail
- Cards in 2-column grid

### Desktop (1024px+)
- Wider max content width (800–1200px)
- Multi-column grids (3-column card grids)
- Hover states active
- Keyboard shortcuts
- Breadcrumbs visible

### Breakpoints
- Mobile: < 768px
- Tablet: 768–1024px
- Desktop: > 1024px

---

# 15. Overall Experience

## How the User Should Feel

When a user opens M3DL for the first time, they should feel like they've stepped into a premium fitness studio — not a generic app. Everything is where they expect it. Nothing requires searching. The interface breathes. There is no clutter.

**During Onboarding:** The user feels guided, not interrogated. Each step feels like a natural conversation. The progress indicator shows them how far they've come and how much remains. The process is over before it feels long.

**On Their First Workout:** The user feels confident. The workout plan is clearly laid out. Exercises have videos. Sets and reps are unambiguous. The rest timer runs silently in the background. They never ask "what do I do next?"

**Tracking Progress:** The user feels rewarded. Charts and stats show improvement over time. Achievements unlock at meaningful moments. The consistency calendar shows their streak — a visual reminder of their commitment.

**Interacting with a Coach:** The user feels supported. Messages feel like a conversation, not a ticket system. The coach sees their progress. Private notes add a personal touch.

**Browsing the App:** The user feels in control. Navigation is predictable. Back buttons always go where expected. Settings are where they should be. Theme switching is seamless.

**After a Workout:** The user feels accomplished. The completion state is satisfying. Stats are updated immediately. The streak counter ticks up. They're already looking forward to the next session.

**When Something Goes Wrong:** The user feels understood. Error messages are human. Network failures offer retry. Form errors point to the exact field. Nothing is ever lost permanently.

**Overall:** M3DL should feel like a personal trainer, a progress journal, and a supportive community — all wrapped in an interface that never gets in the way. The design disappears. The motivation remains.

---

*End of UI/UX Specification Document v1.0*