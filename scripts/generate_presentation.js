const PptxGenJS = require('pptxgenjs');
const path = require('path');

// Initialize pptx
let pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_16x9';

// Define Color Scheme Constants (GitHub Dark / Refined SaaS Theme)
const COLOR_BG = '0D1117';          // Very Dark Grey/Blue
const COLOR_CARD = '161B22';        // Slightly Lighter Surface
const COLOR_TEXT_MAIN = 'F0F6FC';   // Off-white main text
const COLOR_TEXT_MUTED = '8B949E';  // Muted subtext
const COLOR_CONFIRMED = '34D399';   // Clean Emerald Green
const COLOR_PARTIAL = 'FBBF24';     // Golden Amber Yellow
const COLOR_UNDEFINED = 'F87171';   // soft Crimson Red
const COLOR_CONFLICT = 'F97316';    // Bright Orange
const COLOR_REFERENCE = '60A5FA';   // Calm Sky Blue

const LOGO_PATH = 'd:\\m3dll\\www\\m3dl-logo.png';

// Helper to add standard slide background and header logo
function setSlideBackground(slide) {
    slide.background = { color: COLOR_BG };
    
    // Top accent border line
    slide.addShape(pptx.ShapeType.rect, {
        x: 0, y: 0, w: 13.33, h: 0.08,
        fill: { color: COLOR_REFERENCE }
    });

    // Add Logo to top right of content slides
    slide.addImage({
        path: LOGO_PATH,
        x: 12.0, y: 0.2, w: 0.9, h: 0.5,
        sizing: { type: 'contain' }
    });

    // Clean footer line
    slide.addShape(pptx.ShapeType.line, {
        x: 0.5, y: 6.9, w: 12.33, h: 0,
        line: { color: '21262D', width: 1 }
    });

    // Footer text
    slide.addText("M3DL — BUSINESS LOGIC MASTER AUDIT & DECISION FRAMEWORK", {
        x: 0.5, y: 7.0, w: 8.0, h: 0.3,
        fontSize: 9, color: COLOR_TEXT_MUTED, fontFace: 'Segoe UI', letterSpacing: 1
    });
}

// Helper to add slide title
function addSlideHeader(slide, title, category) {
    if (category) {
        slide.addText(category.toUpperCase(), {
            x: 0.5, y: 0.3, w: 8.0, h: 0.25,
            fontSize: 10, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1.5
        });
    }
    slide.addText(title, {
        x: 0.5, y: 0.55, w: 11.0, h: 0.5,
        fontSize: 22, bold: true, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI'
    });
}

// ----------------------------------------------------
// SLIDE 1: Title Slide (Sleek Cover Page)
// ----------------------------------------------------
let s1 = pptx.addSlide();
s1.background = { color: COLOR_BG };

// Left decorative strip
s1.addShape(pptx.ShapeType.rect, {
    x: 0, y: 0, w: 0.4, h: 7.5,
    fill: { color: COLOR_REFERENCE }
});

// Large Logo on Cover Page
s1.addImage({
    path: LOGO_PATH,
    x: 1.0, y: 1.0, w: 2.2, h: 1.1,
    sizing: { type: 'contain' }
});

s1.addText("M3DL — CORE PLATFORM AUDIT", {
    x: 1.0, y: 2.4, w: 10.0, h: 0.3,
    fontSize: 14, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 2
});

s1.addText("Business Logic Master Audit\n& Decision Framework", {
    x: 1.0, y: 2.8, w: 11.0, h: 1.5,
    fontSize: 38, bold: true, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 46
});

s1.addText("A Logical Blueprint & Product Owner Decision Registry", {
    x: 1.0, y: 4.4, w: 10.0, h: 0.4,
    fontSize: 16, color: COLOR_TEXT_MUTED, italic: true, fontFace: 'Segoe UI'
});

// Horizontal Divider
s1.addShape(pptx.ShapeType.line, {
    x: 1.0, y: 5.1, w: 11.3, h: 0,
    line: { color: '21262D', width: 2 }
});

// Metadata
s1.addText("PROJECT VERSION: 2.0.0 (Prisma DB Core)   |   TARGET: Product Owner Review   |   DATE: August 2026", {
    x: 1.0, y: 5.4, w: 11.0, h: 0.3,
    fontSize: 10, bold: true, color: COLOR_TEXT_MUTED, fontFace: 'Segoe UI', letterSpacing: 1
});

// ----------------------------------------------------
// SLIDE 2: Part 1 - Executive Overview: Need for Audit
// ----------------------------------------------------
let s2 = pptx.addSlide();
setSlideBackground(s2);
addSlideHeader(s2, "Executive Overview: Logic vs. Implementation", "Executive Summary");

s2.addText("Developing features on developer assumptions creates code debt. Real business requirements must explicitly precede codebase changes.", {
    x: 0.5, y: 1.2, w: 12.33, h: 0.4,
    fontSize: 13, color: COLOR_TEXT_MUTED, fontFace: 'Segoe UI'
});

// Column 1 card (Left)
s2.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.8, w: 5.9, h: 4.6, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s2.addText("BUSINESS LOGIC", {
    x: 0.9, y: 2.1, w: 5.1, h: 0.3,
    fontSize: 16, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s2.addText("\"What should the application do?\"\n\n• Formally owned and verified by the Product Owner.\n• Independent of programming languages or database schemas.\n• Defines user permissions, billing policies, and rules.\n• Example:\n  \"An Owner can only broadcast notifications to users belonging to their gym.\"", {
    x: 0.9, y: 2.6, w: 5.1, h: 3.4,
    fontSize: 13, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// Column 2 card (Right)
s2.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.8, w: 5.9, h: 4.6, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s2.addText("IMPLEMENTATION", {
    x: 7.3, y: 2.1, w: 5.1, h: 0.3,
    fontSize: 16, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s2.addText("\"How does the code currently do it?\"\n\n• Written by developers in JavaScript, Express, and Prisma.\n• Must map 1-to-1 to defined business logic.\n• Example:\n  'owner-chat.controller.js' filters message recipients by their gym identifier in the database.\n• Danger: Coding rules by accident when product behavior is vague.", {
    x: 7.3, y: 2.6, w: 5.1, h: 3.4,
    fontSize: 13, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 3: Part 1 - Audit Outcomes
// ----------------------------------------------------
let s3 = pptx.addSlide();
setSlideBackground(s3);
addSlideHeader(s3, "Four Main Audit Categories", "Executive Summary");

// 4 Grid blocks with proper coordinates (no overlaps)
const outcomeGrid = [
    { name: "A. CONFIRMED", color: COLOR_CONFIRMED, desc: "Formally approved product rules that align with database schema & features. Ready for production implementation." },
    { name: "B. DEFINED BUT INCOMPLETE", color: COLOR_PARTIAL, desc: "Agreed features that are partially built, inconsistent, or lack full workflows (e.g. coach certificates review)." },
    { name: "C. UNDEFINED (CRITICAL GAP)", color: COLOR_UNDEFINED, desc: "Areas where code was written based on developer assumptions without official approval. Requires PO decisions immediately." },
    { name: "D. CONFLICTING LOGIC", color: COLOR_CONFLICT, desc: "Parallel/redundant systems in codebase (e.g. ChatMessage, SystemMessage, and Notification tables overlapping)." }
];

outcomeGrid.forEach((cat, index) => {
    let col = index % 2;
    let row = Math.floor(index / 2);
    let x = 0.5 + col * 6.3;
    let y = 1.6 + row * 2.6;

    s3.addShape(pptx.ShapeType.roundRect, { x: x, y: y, w: 6.0, h: 2.3, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    
    // Side color strip
    s3.addShape(pptx.ShapeType.rect, { x: x, y: y, w: 0.1, h: 2.3, fill: { color: cat.color } });

    s3.addText(cat.name, {
        x: x + 0.3, y: y + 0.2, w: 5.4, h: 0.35,
        fontSize: 15, bold: true, color: cat.color, fontFace: 'Segoe UI'
    });
    s3.addText(cat.desc, {
        x: x + 0.3, y: y + 0.65, w: 5.4, h: 1.4,
        fontSize: 12, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 20
    });
});

// ----------------------------------------------------
// SLIDE 4: Part 2 - Role Profiles
// ----------------------------------------------------
let s4 = pptx.addSlide();
setSlideBackground(s4);
addSlideHeader(s4, "Platform Roles & Target Scope", "Role & Permission Model");

const roleInfo = [
    { title: "SUPER OWNER", desc: "Global Platform Administrator.\n• Approves Owner Applications.\n• Controls global exercises.\n• Configures system settings, legal terms, and feature flags." },
    { title: "OWNER (GYM LEVEL)", desc: "SaaS Tenant Owner.\n• Manages gym branches.\n• Adds/removes gym coaches.\n• Approves trainee access and subscription payment requests." },
    { title: "COACH", desc: "Assigned Trainer.\n• Creates workout logs.\n• Assigns template-based routines.\n• Prescribes diet plans and logs performance metrics." },
    { title: "TRAINEE", desc: "End User.\n• Logs workouts and water intake.\n• Views active diet plans.\n• Submits screenshots for subscription approvals." }
];

roleInfo.forEach((role, i) => {
    let x = 0.5 + i * 3.1;
    s4.addShape(pptx.ShapeType.roundRect, { x: x, y: 1.5, w: 2.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    
    // Header background inside card
    s4.addShape(pptx.ShapeType.rect, { x: x, y: 1.5, w: 2.9, h: 0.6, fill: { color: COLOR_REFERENCE } });
    
    s4.addText(role.title, {
        x: x, y: 1.5, w: 2.9, h: 0.6,
        fontSize: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Segoe UI'
    });
    
    s4.addText(role.desc, {
        x: x + 0.2, y: 2.3, w: 2.5, h: 3.9,
        fontSize: 11.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 20
    });
});

// ----------------------------------------------------
// SLIDE 5: Part 2 - Role Permissions Matrix
// ----------------------------------------------------
let s5 = pptx.addSlide();
setSlideBackground(s5);
addSlideHeader(s5, "Permissions Authorization Matrix", "Role & Permission Model");

const permData = [
    ["Entity / Action", "Super Owner", "Owner", "Coach", "Trainee"],
    ["Gym / Branch details", "Global View", "Manage (Own Gym)", "None", "None"],
    ["Trainee Profiles", "None", "Approve Signup", "Manage Assigned", "Edit Self"],
    ["Payment Requests", "None", "Review & Approve", "None", "Create (Submit)"],
    ["Workout Templates", "Manage Global", "None", "Manage Own", "None"],
    ["Nutrition Plans", "None", "None", "Manage (Assign)", "View / Skip Log"],
    ["Broadcasting", "Global Scope", "Gym Scope Only", "None", "None"],
    ["Financial Records", "Global Analytics", "Gym Analytics", "None", "None"]
];

let matrix = [];
permData.forEach((row, rIdx) => {
    matrix.push(row.map((cell, cIdx) => ({
        text: cell,
        options: {
            fill: rIdx === 0 ? '1F2A38' : COLOR_CARD,
            color: rIdx === 0 ? 'FFFFFF' : (cell === 'None' ? COLOR_TEXT_MUTED : COLOR_TEXT_MAIN),
            bold: rIdx === 0 || cIdx === 0,
            fontSize: 10,
            align: 'center',
            fontFace: 'Segoe UI'
        }
    })));
});

s5.addTable(matrix, {
    x: 0.5, y: 1.5, w: 12.33, h: 4.8,
    border: { type: 'solid', color: '21262D', width: 1 }
});

// ----------------------------------------------------
// SLIDE 6: Part 3 - Tenant Scoping
// ----------------------------------------------------
let s6 = pptx.addSlide();
setSlideBackground(s6);
addSlideHeader(s6, "Tenant Scoping & Gym Boundaries", "Tenant / Gym Scoping");

s6.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s6.addText("CONFIRMED BOUNDARIES", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s6.addText("• Every Owner, Coach, and Trainee must map to a Gym.\n• Gym-specific data (workouts, meals, streaks) must remain completely isolated.\n• Owner-level broadcasts are strictly scoped to the Gym.\n• Observers can only view chats and logs within their specific Gym scoping.\n• Trainees submit Vodafone Cash transactions scoped to their Gym's payment details.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s6.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s6.addText("UNDEFINED SCOPING DECISIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s6.addText("• Multi-Gym Ownership: Can one Owner own multiple gyms?\n• Multi-Gym Coach: Can a Coach belong to multiple Gyms?\n• Gym Transfers: Can a Trainee transfer gyms? If yes, who approves? What happens to historical data (workout/financial logs)?\n• Suspension boundaries: If a Gym is suspended, should all related users be blocked instantly?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 7: Part 4 - Gym Lifecycle
// ----------------------------------------------------
let s7 = pptx.addSlide();
setSlideBackground(s7);
addSlideHeader(s7, "Gym Lifecycle State Transitions", "Gym Lifecycle");

// State box coordinates refined with good spacing
const states = [
    { title: "1. CREATED", x: 0.5, desc: "Initial state. Approved by Super Owner. Awaiting setup." },
    { title: "2. ACTIVE", x: 3.6, desc: "Operational. Coaches log workouts, Trainees pay & check." },
    { title: "3. SUSPENDED", x: 6.7, desc: "Blocked access. Subscriptions freeze. Logs preserved." },
    { title: "4. ARCHIVED / DELETED", x: 9.8, desc: "Soft or hard deleted. Subject to data retention policy." }
];

states.forEach(st => {
    s7.addShape(pptx.ShapeType.roundRect, { x: st.x, y: 1.6, w: 3.0, h: 2.4, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    s7.addShape(pptx.ShapeType.rect, { x: st.x, y: 1.6, w: 3.0, h: 0.5, fill: { color: COLOR_REFERENCE } });
    s7.addText(st.title, {
        x: st.x, y: 1.6, w: 3.0, h: 0.5,
        fontSize: 12, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Segoe UI'
    });
    s7.addText(st.desc, {
        x: st.x + 0.15, y: 2.2, w: 2.7, h: 1.6,
        fontSize: 11.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 20
    });
});

s7.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 4.4, w: 12.33, h: 2.0, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s7.addShape(pptx.ShapeType.rect, { x: 0.5, y: 4.4, w: 0.1, h: 2.0, fill: { color: COLOR_UNDEFINED } });
s7.addText("CRITICAL LIFECYCLE QUESTIONS (PO DECISION REQUIRED)", {
    x: 0.8, y: 4.6, w: 11.8, h: 0.3,
    fontSize: 13, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s7.addText("• Deletion Mechanism: Is Gym deletion a hard-delete (cascading SQL purge) or soft-delete (isActive=false)?\n• Active Logs Retention: If a Gym is deactivated, should financial data still aggregate in Super Owner reports?\n• User Migration: Do Coaches and Trainees lose their accounts automatically if a Gym is deleted?", {
    x: 0.8, y: 5.0, w: 11.8, h: 1.2,
    fontSize: 12, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 8: Part 5 - Owner Lifecycle
// ----------------------------------------------------
let s8 = pptx.addSlide();
setSlideBackground(s8);
addSlideHeader(s8, "Owner Onboarding & Lifecycle", "Owner Lifecycle");

s8.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s8.addText("SCHEMA IMPLEMENTATION FACTS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s8.addText("• Owner applications use `OwnerApplication` table.\n• Super Owner approval updates `ownerApproved` flag in User.\n• Owner maps to multiple gyms (`gyms Gym[]` in schema).\n• Gym table links to owner via `ownerId` foreign key.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s8.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s8.addText("UNCONFIRMED PRODUCT RULES", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s8.addText("• Vetting workflow: Can Owners log in and configure the system prior to Super Owner approval?\n• Gym Ownership limit: Can one Owner manage more than 1 Gym?\n• Blocked Owner side-effects: If an Owner is blocked/suspended, is access revoked for all associated staff and trainees?\n• Pending approvals: What happens to pending requests on Owner block?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 9: Part 6 - Coach Business Logic
// ----------------------------------------------------
let s9 = pptx.addSlide();
setSlideBackground(s9);
addSlideHeader(s9, "Coach Assignment, Verification & Limits", "Coach Business Logic");

s9.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s9.addText("IMPLEMENTED RULES & LIMITS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s9.addText("• Coaches map to `CoachProfile` table (`role='coach'`).\n• Max trainee capacity defaults to 50 (`maxTrainees`).\n• Trainee onboarding to a Coach uses `CoachRequest` workflows.\n• Coach certificates use `CoachCertificate` files with a verification status (`pending`, `reviewed`, `rejected`).", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s9.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s9.addText("UNDEFINED COACH DECISIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s9.addText("• Multi-coach trainee assignments: Can a Trainee link to more than 1 Coach concurrently? (composite unique key exists in schema, but logical constraints are untested).\n• Coach Deletion: If a Coach leaves, who inherits their active trainees? Do historical workout log references remain?\n• Freeze rights: Can a Coach freeze a trainee membership?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 10: Part 7 - Trainee Business Logic
// ----------------------------------------------------
let s10 = pptx.addSlide();
setSlideBackground(s10);
addSlideHeader(s10, "Trainee State Machine & Constraints", "Trainee Business Logic");

// Draw candidate states clearly
const tStates = ["INVITED", "PENDING", "ACTIVE", "SUSPENDED", "FROZEN", "EXPIRED", "DELETED"];
tStates.forEach((st, idx) => {
    let x = 0.5 + idx * 1.77;
    s10.addShape(pptx.ShapeType.roundRect, { x: x, y: 1.5, w: 1.6, h: 0.8, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    s10.addText(st, {
        x: x, y: 1.5, w: 1.6, h: 0.8,
        fontSize: 11, bold: true, color: COLOR_REFERENCE, align: 'center', valign: 'middle', fontFace: 'Segoe UI'
    });
});

s10.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 2.6, w: 5.9, h: 3.8, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s10.addText("IMPLEMENTED RULES", {
    x: 0.9, y: 2.9, w: 5.1, h: 0.3,
    fontSize: 14, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI'
});
s10.addText("• Trainees mapped to `TraineeProfile`.\n• Suspensions update the `isSuspended` flag.\n• Daily streaks track active session completions.", {
    x: 0.9, y: 3.4, w: 5.1, h: 2.7,
    fontSize: 12, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s10.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 2.6, w: 5.9, h: 3.8, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s10.addText("CRITICAL GAP RULES", {
    x: 7.3, y: 2.9, w: 5.1, h: 0.3,
    fontSize: 14, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI'
});
s10.addText("• Grace access: Does an expired membership block workout logging? (Currently allowed in database).\n• App visibility: Can a frozen trainee view active templates?\n• Deletion purge: Does GDPR account deletion erase payment and workout logs, or anonymize user profiles?", {
    x: 7.3, y: 3.4, w: 5.1, h: 2.7,
    fontSize: 12, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 11: Part 8 - Membership & Subscription
// ----------------------------------------------------
let s11 = pptx.addSlide();
setSlideBackground(s11);
addSlideHeader(s11, "Membership Lifecycles & Start/End Dates", "Membership / Subscription");

s11.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s11.addText("START & END DATE CALCULATION RULES", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s11.addText("• Start Date Policy: Does membership activate immediately upon payment approval, or can the Owner specify a future date?\n• End Date Policy: Is expiration calculated precisely by calendar days (e.g. 30 days) or fixed monthly cycles? Does Day 1 start immediately on approval?\n• Timezone rules: Is midnight calculated by GMT, or the Gym's location timezone?\n• Stacking: Can trainees stack multiple packages in advance?", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s11.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s11.addText("FREEZE POLICY & DURATION LIMITS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s11.addText("• Requests: Who can request/approve a freeze (Trainee request, Owner approval)?\n• Extension: Does a freeze extend the membership expiry date by the exact number of frozen days?\n• Limits: Maximum allowed freeze days per year?\n• Access: Can trainees view templates/log water during active freeze periods?\n• Paid freeze: Is there a fee to freeze membership?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 12: Part 9 - Payments & Financial Logic
// ----------------------------------------------------
let s12 = pptx.addSlide();
setSlideBackground(s12);
addSlideHeader(s12, "Payments Processing & Financial Rules", "Payments & Financials");

s12.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s12.addText("IMPLEMENTED SHEMAS (VODAFONE CASH)", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s12.addText("• Payment requests use `PaymentRequest` table.\n• Default payment method: `vodafone_cash`.\n• Status values: `pending`, `approved`, `rejected`.\n• Schema contains `screenshot` and `transactionId` for verification.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s12.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s12.addText("CRITICAL ACCOUNTING QUESTIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s12.addText("• Refund impact: Does a RefundRequest automatically deactivate or shorten the subscription?\n• Partial Refund: Is a partial refund allowed? If yes, does it affect the subscription duration?\n• Revenue calculations: Is monthly revenue calculated from gross approved payments, or does it subtract refunded amounts?\n• Pending payments: Are pending payment requests counted as potential revenue in dashboard charts?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 13: Part 10 - Workout Business Logic
// ----------------------------------------------------
let s13 = pptx.addSlide();
setSlideBackground(s13);
addSlideHeader(s13, "Workout Engine & Assignment Rules", "Workout Business Logic");

s13.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s13.addText("TEMPLATES & ASSIGNMENT RULE GAPS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s13.addText("• Can trainees customize assigned workouts? (Add custom sets, change reps/weight suggestions)?\n• Template Updates: If a Coach updates a Workout Template, does it override active, currently assigned Plans? Or do updates only apply to future assignments?\n• Edit/Delete logs: Can a trainee edit past workout history? If yes, up to how many days retroactively?", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s13.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s13.addText("WORKOUT STATUS & MISSED DAYS RULES", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s13.addText("• Missed Workouts: What happens if a trainee misses a scheduled day? Does the program shift forward, or are missed workouts marked as skipped?\n• Partial Completion: What minimum threshold defines a workout as 'Completed' vs 'Skipped' (e.g. 50% of sets logged)?\n• Expiry: When does a workout session expire? (e.g. automatically close after 12 hours of starting)?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 14: Part 11 - Progress & Performance Logic
// ----------------------------------------------------
let s14 = pptx.addSlide();
setSlideBackground(s14);
addSlideHeader(s14, "Progress, PRs & Measurements", "Progress & Performance");

s14.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s14.addText("DATABASE TRACKED METRICS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s14.addText("• Tracks weight, height, goal, proteinGoal, carbsGoal, fatsGoal in `TraineeProfile`.\n• Tracks weight/reps history in `WorkoutLog`.\n• Progressive Overload suggests weights in `ProgressiveOverloadLog`.\n• Tracks water logs in `WaterLog`.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s14.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s14.addText("UNCONFIRMED PR & PROGRESS RULES", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s14.addText("• PR calculation: Is it based on absolute maximum weight lifted, or calculated 1RM (One Rep Max) values?\n• History immutability: If a trainee changes gyms, does progress history transfer or reset?\n• Edit logs permissions: Can coaches delete incorrect progress photo uploads or logged weights?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 15: Part 12 - Leaderboard Business Logic
// ----------------------------------------------------
let s15 = pptx.addSlide();
setSlideBackground(s15);
addSlideHeader(s15, "Leaderboard Rules & Inactivity", "Leaderboards");

s15.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s15.addText("LEADERBOARD CATEGORIES IN PROJECT", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s15.addText("• Overall Score: Combined index (workout, diet, water logs).\n• Most Consistent: Workout streak metrics.\n• Best Results: Weight loss or muscle gain calculations.\n• Strongest: Max compound weights or 1RM.\n\nNote: Exact math calculations are currently based on developer placeholders.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s15.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s15.addText("INACTIVE & FROZEN MEMBERS RULE", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s15.addText("• Do suspended trainees display on the public leaderboard?\n• Do frozen memberships freeze leaderboard position, or are they removed after N days?\n• Do deleted users immediately vanish from past leaderboard history?\n• Refresh frequency: Are logs aggregated hourly, daily, or on-demand?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 16: Part 13 - Diet / Nutrition Logic
// ----------------------------------------------------
let s16 = pptx.addSlide();
setSlideBackground(s16);
addSlideHeader(s16, "Diet Logging & Compliance Rules", "Diet / Nutrition");

s16.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s16.addText("DIET SCHEMA DETAILS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s16.addText("• `DietPlan` contains `days` (`DietDay`) and `meals` (`DietMeal`).\n• Meal logs are stored in `DietMealLog`.\n• Skips are stored in `DietMealSkip` with a mandatory skip reason.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s16.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s16.addText("WHAT DOES COMPLIANCE MEAN?", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s16.addText("• Macro alignment: Is compliance calculated on macros (+/- 10% range) or count of meals completed?\n• Coach evaluation: Is the rating subjective?\n• Missed meals: Do they count against the trainee's weekly score instantly?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 17: Part 14 - Request / Approval System
// ----------------------------------------------------
let s17 = pptx.addSlide();
setSlideBackground(s17);
addSlideHeader(s17, "Generic Request State Machine", "Request & Approval System");

// Draw states PENDING -> APPROVED/REJECTED/CANCELLED/EXPIRED
const rStatesList = [
    { name: "PENDING", x: 0.5, color: COLOR_PARTIAL },
    { name: "APPROVED", x: 3.6, color: COLOR_CONFIRMED },
    { name: "REJECTED", x: 6.7, color: COLOR_UNDEFINED },
    { name: "CANCELLED", x: 9.8, color: COLOR_CONFLICT }
];

rStatesList.forEach(state => {
    s17.addShape(pptx.ShapeType.roundRect, { x: state.x, y: 1.6, w: 3.0, h: 1.2, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    s17.addShape(pptx.ShapeType.rect, { x: state.x, y: 1.6, w: 3.0, h: 0.35, fill: { color: state.color } });
    s17.addText(state.name, {
        x: state.x, y: 1.6, w: 3.0, h: 0.35,
        fontSize: 11, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Segoe UI'
    });
});

s17.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 3.2, w: 12.33, h: 3.2, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s17.addText("REQUEST TYPE PROPERTIES AUDIT", {
    x: 0.9, y: 3.5, w: 11.5, h: 0.3,
    fontSize: 14, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s17.addText("• Freeze Requests: Requester = Trainee. Approver = Owner. Expiry = auto-cancel if unapproved after 7 days.\n• Coach Link Requests: Requester = Trainee/Coach. Approver = Owner. Side effects = links trainee to coach in schema.\n• Payment Requests: Requester = Trainee. Approver = Owner/Super Owner. Side effects = activates subscription package.\n\n[UNDEFINED — PRODUCT DECISION REQUIRED: Define expiration policies and rejection reasons for all flows.]", {
    x: 0.9, y: 3.9, w: 11.5, h: 2.3,
    fontSize: 12, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 18: Part 15 - Chat Business Logic
// ----------------------------------------------------
let s18 = pptx.addSlide();
setSlideBackground(s18);
addSlideHeader(s18, "Chat Scoping & Permission Boundaries", "Chat Business Logic");

s18.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s18.addText("CONFIRMED CHAT SCHEMAS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s18.addText("• Conversation-based chat is the preferred architecture (`Conversation` and `ConversationParticipant`).\n• Owner-to-Coach/Trainee use conversation-based chats.\n• READ_ONLY observers cannot send messages.\n• Personal Socket.IO userId rooms are used for real-time messaging.\n• Chat messages can optionally sync to Notification Center.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s18.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s18.addText("UNDEFINED CHAT RULES", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s18.addText("• Blocking: Can trainees block their assigned coach or gym owner?\n• Message Editing/Deletion: Is it permitted? Within what timeframe?\n• History Retention: Are message histories deleted after a certain time (e.g. 1 year) to save database space?\n• Media Attachments: What types (images, pdfs, audio) and size limits are supported?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 19: Part 16 - Chat → Notification Logic
// ----------------------------------------------------
let s19 = pptx.addSlide();
setSlideBackground(s19);
addSlideHeader(s19, "WhatsApp-like Notification Integration", "Chat -> Notification");

s19.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s19.addText("CONFIRMED INTEGRATIONS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s19.addText("• New chat messages appear in Notification Center.\n• Contains sender identity, preview text, and timestamp.\n• Multiple unread messages from one conversation are grouped together.\n• Tapping notification opens the exact conversation in chat.\n• Reading conversation marks all related notifications as read.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s19.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s19.addText("UNDEFINED INTEGRATION BEHAVIOR", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s19.addText("• Opt-out: Can users disable chat notifications specifically?\n• Active screen filter: If user is actively reading conversation, should system skip database notification records entirely?\n• Badges: How are unread counts calculated for mobile app icons?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 20: Part 17 - Notification Business Logic
// ----------------------------------------------------
let s20 = pptx.addSlide();
setSlideBackground(s20);
addSlideHeader(s20, "Notification Categories (Sprint 17.9)", "Notifications");

const categoriesList = [
    { title: "System Messages", desc: "Global service announcements, maintenance alerts. Priority: Low-Normal." },
    { title: "Payments", desc: "Vodafone Cash request approvals/rejections, payment due reminders. Priority: High." },
    { title: "Memberships", desc: "Active package expirations, freeze requests. Priority: High." },
    { title: "Chat Messages", desc: "Direct messages from assigned trainer or gym owner. Priority: Normal." },
    { title: "Coach Requests", desc: "Trainee linking requests to coach. Priority: High." },
    { title: "Achievements", desc: "Streaks and workout target unlocks. Priority: Low." }
];

categoriesList.forEach((cat, idx) => {
    let col = idx % 3;
    let row = Math.floor(idx / 3);
    let x = 0.5 + col * 4.15;
    let y = 1.6 + row * 2.5;

    s20.addShape(pptx.ShapeType.roundRect, { x: x, y: y, w: 3.9, h: 2.2, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    
    // Left border strip
    s20.addShape(pptx.ShapeType.rect, { x: x, y: y, w: 0.08, h: 2.2, fill: { color: COLOR_REFERENCE } });

    s20.addText(cat.title, {
        x: x + 0.25, y: y + 0.15, w: 3.5, h: 0.3,
        fontSize: 13, bold: true, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI'
    });
    s20.addText(cat.desc, {
        x: x + 0.25, y: y + 0.55, w: 3.5, h: 1.4,
        fontSize: 11, color: COLOR_TEXT_MUTED, fontFace: 'Segoe UI', lineSpacing: 18
    });
});

// ----------------------------------------------------
// SLIDE 21: Part 18 - Notification Sound Logic
// ----------------------------------------------------
let s21 = pptx.addSlide();
setSlideBackground(s21);
addSlideHeader(s21, "Notification Sound Controls & Autoplay", "Sound Business Logic");

s21.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s21.addText("CONFIRMED DESIGN SCOPES", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s21.addText("• Sound configurations are client preferences.\n• Trainees can toggle sound on/off globally or per-category.\n• Business rule: User determines sound configurations.\n• Technical implementation: Web Audio API / FCM Push triggers sound files.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s21.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s21.addText("UNDEFINED SOUND DECISIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s21.addText("• Custom sounds: Can users upload individual notification audio files?\n• Autoplay bypass: How does system handle browser autoplay restrictions for background web notifications?\n• Force Mute: Should sound play if the trainee is actively typing in the conversation?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 22: Part 19 - System Messages vs Chat
// ----------------------------------------------------
let s22 = pptx.addSlide();
setSlideBackground(s22);
addSlideHeader(s22, "System Messages, Chat & Broadcasts", "System Chat / System Messages");

s22.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s22.addText("REDUNDANT DATABASE PATHS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFLICT, fontFace: 'Segoe UI', letterSpacing: 1
});
s22.addText("• SystemMessage: Custom logs per user.\n• Notification: Per-user notifications (Sprint 17.9).\n• ChatMessage: Standard conversation.\n• NotificationBroadcast: Admin announcement table.\n\nRisk: One system event triggers duplicate records in multiple tables.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s22.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s22.addText("REQUIRED BUSINESS DEFINITIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s22.addText("• Chat vs System logs: Which events should create chat messages vs database alerts?\n• UI Delivery: Should system alerts display inside conversation windows or solely in Notification Center?\n• PO Rules required to prevent duplicate notifications.", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 23: Part 20 - Reporting & Analytics
// ----------------------------------------------------
let s23 = pptx.addSlide();
setSlideBackground(s23);
addSlideHeader(s23, "Dashboard Reports & Metrics Scope", "Reporting & Analytics");

s23.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s23.addText("GYM LEVEL REPORTS (OWNER)", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s23.addText("• Active memberships count: Does it include frozen accounts or expired memberships with active logs?\n• Revenue This Month: Is it calculated on payment request date or verification approval date?\n• Total Coaches: Does it filter out suspended staff?", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s23.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s23.addText("GLOBAL LEVEL REPORTS (SUPER OWNER)", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s23.addText("• Total Revenue: Does it aggregate different currencies (EGP, USD, etc)?\n• System statistics: Are deleted owners or gyms filtered out of historical charts?\n• Active user counts: How is 'Active' defined? Logins within 30 days, or active subscription?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 24: Part 21 - Account & Security
// ----------------------------------------------------
let s24 = pptx.addSlide();
setSlideBackground(s24);
addSlideHeader(s24, "Account Verification & Security Policies", "Account & Security");

s24.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s24.addText("IMPLEMENTED SECURITY SCHEMAS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s24.addText("• supabaseId maps authenticated users to profiles.\n• tokenVersion is incremented on logout/password reset to invalidate old sessions.\n• Email OTP and Password Reset OTP tables verify user identities.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s24.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s24.addText("UNDEFINED SECURITY RULES", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s24.addText("• Unverified accounts grace: Can trainees access workouts before email is verified?\n• GDPR Deletion policy: On trainee deletion, does the system hard delete payment logs (violating tax/audit rules) or anonymize profile details?\n• Password change side-effects: Force logout on all active devices?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 25: Part 22 - Data Retention & Deletion
// ----------------------------------------------------
let s25 = pptx.addSlide();
setSlideBackground(s25);
addSlideHeader(s25, "Data Retention & Deletion Policy", "Data Retention & Deletion");

const retRows = [
    ["Entity / Table", "Deletion Policy", "Retention Period", "Audit/Reporting Impact"],
    ["Trainee Profiles", "Soft Delete", "Permanent (Archived)", "Preserves workout history"],
    ["Gyms & Branches", "Soft Delete", "Permanent (Archived)", "Preserves financial statistics"],
    ["Payment Requests", "Soft Delete / Lock", "Indefinitely (Audit)", "Cannot be deleted due to tax rules"],
    ["Chat Messages", "Hard Delete", "1 Year (Configurable)", "Purged from database to save space"],
    ["Workout Logs", "Immutable", "Indefinitely", "Preserves trajectory/analytics metrics"]
];

let retMatrix = [];
retRows.forEach((row, rIdx) => {
    retMatrix.push(row.map((cell, cIdx) => ({
        text: cell,
        options: {
            fill: rIdx === 0 ? '1F2A38' : COLOR_CARD,
            color: rIdx === 0 ? 'FFFFFF' : COLOR_TEXT_MAIN,
            fontSize: 10,
            align: 'center',
            fontFace: 'Segoe UI'
        }
    })));
});

s25.addTable(retMatrix, {
    x: 0.5, y: 1.5, w: 12.33, h: 3.5,
    border: { type: 'solid', color: '21262D', width: 1 }
});

s25.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 5.2, w: 12.33, h: 1.2, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s25.addText("⚠️ WARNING: The retention periods above represent current implementation defaults. Product Owner must verify if billing/data purge laws mandate shorter/longer periods.\n[UNDEFINED — PRODUCT DECISION REQUIRED]", {
    x: 0.8, y: 5.3, w: 11.8, h: 1.0,
    fontSize: 11, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', lineSpacing: 20
});

// ----------------------------------------------------
// SLIDE 26: Part 23 - Time, Date & Currency Rules
// ----------------------------------------------------
let s26 = pptx.addSlide();
setSlideBackground(s26);
addSlideHeader(s26, "Time Zones & Currency Standards", "Time, Date & Currency");

s26.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s26.addText("CURRENT ASSUMPTIONS", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_PARTIAL, fontFace: 'Segoe UI', letterSpacing: 1
});
s26.addText("• Date values are saved as UTC in database.\n• Currency defaults to Egyptian Pound (EGP) based on Vodafone Cash default.\n• Time zones are calculated via UTC offsets.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s26.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s26.addText("REQUIRED STANDARDS DECISIONS", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s26.addText("• Gym Timezone vs User Timezone: Does the system use the Gym's business timezone to determine membership expiration and daily streaks, or the trainee's local phone timezone?\n• Multi-currency: Can individual gyms customize their currency? If so, how does Super Owner generate aggregate reporting metrics?\n• UTC Offset: How does system handle daylight savings shifts?", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 27: Part 24 - Business Rule Conflicts
// ----------------------------------------------------
let s27 = pptx.addSlide();
setSlideBackground(s27);
addSlideHeader(s27, "Identified Business Logic Conflicts", "Business Rule Conflicts");

const conflictDetails = [
    { title: "Conflict 1: Announcement & Notification Duplication", desc: "Payment approvals register records in SystemMessage, Notification, and push socket alerts, creating redundant user notifications." },
    { title: "Conflict 2: Legacy vs Sprint 17.9 Notifications", desc: "Parallel notification tables in DB run duplicate paths causing inconsistent unread counters in the frontend UI." },
    { title: "Conflict 3: Observers Read-Only Chat Enforcement", desc: "While marked READ_ONLY in schema, websocket routes do not actively block writing, meaning observers could bypass UI restrictions." }
];

conflictDetails.forEach((conf, idx) => {
    let y = 1.5 + idx * 1.75;
    s27.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: y, w: 12.33, h: 1.5, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    s27.addShape(pptx.ShapeType.rect, { x: 0.5, y: y, w: 0.1, h: 1.5, fill: { color: COLOR_CONFLICT } });
    s27.addText(conf.title, {
        x: 0.8, y: y + 0.15, w: 11.5, h: 0.3,
        fontSize: 14, bold: true, color: COLOR_CONFLICT, fontFace: 'Segoe UI'
    });
    s27.addText(conf.desc, {
        x: 0.8, y: y + 0.5, w: 11.5, h: 0.8,
        fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 18
    });
});

// ----------------------------------------------------
// SLIDE 28: Part 25 - Confirmation Matrix
// ----------------------------------------------------
let s28 = pptx.addSlide();
setSlideBackground(s28);
addSlideHeader(s28, "Business Logic Confirmation Matrix", "Confirmation Matrix");

const matrixRowsData = [
    ["Domain", "Business Rule", "Status", "Evidence", "Priority"],
    ["Tenant Scope", "Broadcasts gym isolated", "CONFIRMED", "Schema ownerId in Gym", "P0"],
    ["Gym Lifecycle", "Permanent delete policy", "UNDEFINED", "Prisma delete cascade", "P1"],
    ["Membership", "stacked renewals", "UNDEFINED", "No schema support", "P0"],
    ["Freeze rules", "Extend expiry date", "ASSUMPTION", "Controller resume logic", "P1"],
    ["Payments", "Cash manual validation", "CONFIRMED", "PaymentRequest table", "P0"],
    ["Leaderboard", "Overall calculation formula", "UNDEFINED", "Hardcoded placeholders", "P2"],
    ["Chat", "READ_ONLY observers", "CONFIRMED", "Participant permission key", "P1"]
];

let matrixTableData = [];
matrixRowsData.forEach((row, rIdx) => {
    matrixTableData.push(row.map((cell, cIdx) => ({
        text: cell,
        options: {
            fill: rIdx === 0 ? '1F2A38' : COLOR_CARD,
            color: cell === 'CONFIRMED' ? COLOR_CONFIRMED :
                   cell === 'UNDEFINED' ? COLOR_UNDEFINED :
                   cell === 'ASSUMPTION' ? COLOR_PARTIAL :
                   (rIdx === 0 ? 'FFFFFF' : COLOR_TEXT_MAIN),
            bold: rIdx === 0 || cIdx === 2,
            fontSize: 10.5,
            align: 'center',
            fontFace: 'Segoe UI'
        }
    })));
});

s28.addTable(matrixTableData, {
    x: 0.5, y: 1.5, w: 12.33, h: 4.8,
    border: { type: 'solid', color: '21262D', width: 1 }
});

// ----------------------------------------------------
// SLIDE 29: Part 26 - Decision Backlog (P0 / P1)
// ----------------------------------------------------
let s29 = pptx.addSlide();
setSlideBackground(s29);
addSlideHeader(s29, "Decision Backlog (P0 / P1 Blocks)", "Decision Backlog");

s29.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s29.addText("P0 BLOCKS (CORE ARCHITECTURE)", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s29.addText("1. Multi-gym relationship: Can a Coach belong to multiple Gyms? [Yes/No]\n2. Stacking renewals: Can users stack future memberships? [Yes/No]\n3. Gym Ownership limit: Can an Owner manage more than 1 Gym? [Yes/No]\n\nOwner Decision: ________________________", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s29.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s29.addText("P1 BLOCKS (FEATURE BEHAVIOR)", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s29.addText("1. Expiry extensions: Does an approved 14-day Freeze extend membership end date by exactly 14 days? [Yes/No]\n2. Deletion policy: Is Gym deletion a soft-delete or hard-delete? [Soft/Hard]\n3. Inactive users in Leaderboards: Do frozen/suspended users display? [Yes/No]\n\nOwner Decision: ________________________", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 30: Part 27 - Decision Backlog (P2 / P3)
// ----------------------------------------------------
let s30 = pptx.addSlide();
setSlideBackground(s30);
addSlideHeader(s30, "Decision Backlog (P2 / P3 Blocks)", "Decision Backlog");

s30.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s30.addText("P2 BLOCKS (PRODUCT FEATURES)", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s30.addText("1. Leaderboard formula: What is the exact mathematical model for Overall score? [Formula needed]\n2. Diet Compliance: What exact metrics define compliance? [Macro range / meal check / Coach rating]\n3. Chat Block rules: Can trainees block their Coach? [Yes/No]\n\nOwner Decision: ________________________", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

s30.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s30.addText("P3 BLOCKS (UX & POLISH)", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_REFERENCE, fontFace: 'Segoe UI', letterSpacing: 1
});
s30.addText("1. Chat Sound overrides: Can users upload custom chat alert sounds? [Yes/No]\n2. Custom notifications: Can users disable push while keeping emails? [Yes/No]\n3. Real name display: Can trainees choose nickname in public leaderboards? [Yes/No]\n\nOwner Decision: ________________________", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 22
});

// ----------------------------------------------------
// SLIDE 31: Part 28 - What is Already Decided
// ----------------------------------------------------
let s31 = pptx.addSlide();
setSlideBackground(s31);
addSlideHeader(s31, "Confirmed & Finalized Product Rules", "What is Already Decided");

s31.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 12.33, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s31.addText("The following constraints are confirmed by requirement specifications and database schema realities:\n\n• Tenant Isolation: Owner broadcasts are isolated to their Gym network.\n• Observer Limits: READ_ONLY observers cannot message conversation groups.\n• Preferred Chat: Conversational model (`Conversation` table) is the standard chat system.\n• Notification foundation: The model from Sprint 17.9 is the basis for the Notification Center.\n• Grouped Alerts: Chat notifications group by conversation thread in the notification list.\n• Sound Control: Sound toggles are supported as configurable user preferences.\n• Security foundation: Authentication security and user OTP rules must not be modified.", {
    x: 0.9, y: 1.9, w: 11.5, h: 4.1,
    fontSize: 13, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 24
});

// ----------------------------------------------------
// SLIDE 32: Part 29 - What Must Not Be Assumed
// ----------------------------------------------------
let s32 = pptx.addSlide();
setSlideBackground(s32);
addSlideHeader(s32, "Do Not Assume: Developer Warnings", "What Must Not Be Assumed");

s32.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 12.33, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s32.addShape(pptx.ShapeType.rect, { x: 0.5, y: 1.5, w: 0.1, h: 4.9, fill: { color: COLOR_UNDEFINED } });

s32.addText("⚠️ CRITICAL COMPLIANCE NOTICE FOR THE ENGINEERING TEAM:\n\nDevelopers must not implement defaults for the following parameters until Owner decisions are finalized:\n\n1. Do not assume Freeze durations or maximum extensions.\n2. Do not assume refund side-effects on active memberships.\n3. Do not assume mathematical formulas for leaderboards and diet compliance.\n4. Do not assume database retention periods for deleted owners/gyms.\n5. Do not assume timezone/currency aggregation parameters.\n6. Do not assume user session invalidation policies.\n7. Do not assume push notification priorities and sound triggers.", {
    x: 0.9, y: 1.9, w: 11.5, h: 4.1,
    fontSize: 13, color: COLOR_TEXT_MAIN, fontFace: 'Segoe UI', lineSpacing: 24
});

// ----------------------------------------------------
// SLIDE 33: Part 30 - PO Decision Workflow
// ----------------------------------------------------
let s33 = pptx.addSlide();
setSlideBackground(s33);
addSlideHeader(s33, "Product Owner Decision Workflow", "Decision Workflow");

const stepNames = [
    "1. Audit Code Base",
    "2. Separate Assumptions",
    "3. Identify Gaps",
    "4. Prioritize Questions",
    "5. Owner Approves",
    "6. Update Business Specs",
    "7. Code Implementation",
    "8. QA Verification"
];

stepNames.forEach((step, idx) => {
    let x = 0.5 + idx * 1.55;
    s33.addShape(pptx.ShapeType.roundRect, { x: x, y: 2.2, w: 1.45, h: 2.0, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
    s33.addShape(pptx.ShapeType.rect, { x: x, y: 2.2, w: 1.45, h: 0.45, fill: { color: COLOR_REFERENCE } });
    s33.addText(step, {
        x: x, y: 2.2, w: 1.45, h: 2.0,
        fontSize: 11, bold: true, color: COLOR_TEXT_MAIN, align: 'center', valign: 'middle', fontFace: 'Segoe UI'
    });
});

s33.addText("This systematic process prevents developers from building systems on assumptions, ensuring code precisely aligns with commercial product definitions.", {
    x: 0.5, y: 5.0, w: 12.33, h: 1.0,
    fontSize: 14, italic: true, color: COLOR_TEXT_MUTED, fontFace: 'Segoe UI', align: 'center'
});

// ----------------------------------------------------
// SLIDE 34: Part 30 - Final Master Checklist
// ----------------------------------------------------
let s34 = pptx.addSlide();
setSlideBackground(s34);
addSlideHeader(s34, "Final Business Logic Master Checklist", "Checklist Summary");

s34.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s34.addText("CONFIRMED DOMAINS (✅)", {
    x: 0.9, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', letterSpacing: 1
});
s34.addText("[x] Owner broadcasts are gym-scoped.\n[x] READ_ONLY observers cannot write messages.\n[x] User identity matches Supabase auth schema.\n[x] Conversational chat mapping is standard.\n[x] Notification preference registers in DB.\n[x] Basic Vodafone Cash screenshot submissions.", {
    x: 0.9, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_CONFIRMED, fontFace: 'Segoe UI', lineSpacing: 22
});

s34.addShape(pptx.ShapeType.roundRect, { x: 6.9, y: 1.5, w: 5.9, h: 4.9, fill: { color: COLOR_CARD }, rectRadius: 0.05 });
s34.addText("PENDING PO DECISIONS (🔴)", {
    x: 7.3, y: 1.8, w: 5.1, h: 0.3,
    fontSize: 15, bold: true, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', letterSpacing: 1
});
s34.addText("[ ] Multi-gym Coach relationships.\n[ ] Membership stack and freeze extensions.\n[ ] Mathematical formula for Leaderboards.\n[ ] Diet compliance definition parameters.\n[ ] Timezone rules for expirations.\n[ ] Gym archive & soft delete policies.\n[ ] Global currency aggregation formula.", {
    x: 7.3, y: 2.3, w: 5.1, h: 3.7,
    fontSize: 12.5, color: COLOR_UNDEFINED, fontFace: 'Segoe UI', lineSpacing: 22
});


// Export presentation
const outputFilePath = path.join('d:\\m3dll', 'M3DL_Business_Logic_Master_Audit.pptx');
pptx.writeFile({ fileName: outputFilePath }).then(fileName => {
    console.log(`Presentation generated successfully at: ${outputFilePath}`);
    process.exit(0);
}).catch(err => {
    console.error('Error writing presentation:', err);
    process.exit(1);
});
