# M3DL Command Center

غرفة تحكم السوبر أوفر — تطبيق ويب **مستقل تمامًا** عن منصة M3DL (نشر منفصل،
نطاق خاص، ويعمل حتى لو تطبيق الأساسي وقع) لكنه مدمج في تجربة السوبر أوفر عبر
زر واحد في صفحة «حسابي».

```
[م3dl الأساسي]  زر Command Center ──POST /super-owner/control-handoff──► تذكرة (nonce + HMAC,5د, لمرة واحدة)
                                                                            │
[control app]   ◄──────────────────────────────────────────────────────────┘
   public/  (واجهة SPA: دخول +2FA +5 صفحات)     api/[...slug].js (دالة serverless واحدة توجّه كل /api/*)
   index / dashboard / system / security           lib/handlers/  (auth · overview-health · system-flags
   deployments / logs                                · system-maintenance · security-audit/sessions
                                                     · deployments · logs) + lib/ (db · session · audit …)
```

## التشغيل المحلي (يعالج "failed to fetch")

```bash
cd m3dl-control
npm install
node dev-server.js        # → http://127.0.0.1:8123 (واجهة + API في process واحد)
```

- يقرأ البيئة من `../m3dl-backend/.env` تلقائيًا ويضيف `CONTROL_SESSION_SECRET` افتراضيًا محليًا.
- الدخول: بريد/باسورد **حساب سوبر أوفر حقيقي** → أول دخول يفرض تفعيل2FA (QR) → يعطي10 أكواد استرداد **مرّة واحدة**.
- الاختبارات (كلها تُشغَّل من هذا المجلد وكلها ناجحة): `node test-auth.tmp.js` · `test-modules.tmp.js` · `test-sessions.tmp.js` · `test-deplogs.tmp.js` · `test-handoff.tmp.js` · `test-recovery.tmp.js` · `test-button.tmp.js` · `test-maint-screen.tmp.js` · `switch-test.tmp.js` · `ui-flow.tmp.js`

## النشر على Vercel (خطوات)

1. **مشروع جديد** → Root Directory = `m3dl-control` · Framework = Other · Build = `npm run build` · Output = `public`.
   - ⚠️ خطة Vercel المجانية تسمح بـ**12 دالة لكل نشر** — لذلك كل واجهات الـAPI تمرّ عبر **دالة واحدة** `api/[...slug].js` توجّه إلى `lib/handlers/` (و`lib/` خارج `api/` حتى لا تتحول ملفات مساعدة إلى endpoints).
2. **متغيّرات البيئة** (من `.env.example`) — أهمها:
   - `CONTROL_HANDOFF_SECRET` + `CONTROL_ORIGIN` = **نفس القيم في مشروع الباك إند الأساسي** (m3dl) — بدونها الزر هيرجّع503.
   - `CONTROL_SESSION_SECRET` (مفتاح مختلف تمامًا).
   - `DATABASE_URL` (أو `CONTROL_DATABASE_URL` بعد تشغيل `SQL/control-role.sql` على الإنتاج).
   - `SUPABASE_URL` + `SUPABASE_ANON_KEY` · `APP_WEB_URL`.
   - اختياري: `GLITCHTIP_TOKEN` (وحدة اللوجات) · `VERCEL_TOKEN` (وحدة النشر/Rollback).
3. **DNS**: اربط النطاق (مثلاً `control.m3dl.app`) — أو رابط مؤقت `m3dl-control.vercel.app`.
4. **الباك إند الأساسي**: أضف نفس `CONTROL_HANDOFF_SECRET` و`CONTROL_ORIGIN` في مشروع **m3dl** على Vercel.
5. **تشغيل أول مرة**: سجّل دخول → فعّل2FA → احفظ أكواد الاسترداد → جرّب الزر من «حسابي».

## نموذج الأمان

| الطبقة | التنفيذ |
|---|---|
| الدور | `super_owner` فقط — يُفحص عند الدخول **وأعد فحصه عند كل استبدال تذكرة** |
| الجلسة | JWT منفصل (`CONTROL_SESSION_SECRET`) · كوكي httpOnly ·30 دقيقة · إلغاء فوري (`control:sess_rev`) |
|2FA | TOTP إلزامي قبل أول دخول +10 أكواد استرداد (مُجزّأة) + قفل بعد5 محاولات/15 دقيقة |
| التأكيد المكتوب | الصيانة = `MAINTENANCE` · الإيقاف الكامل = `STOP M3DL` (كل محاولة تُسجَّل) |
| CSRF | هيدر `X-Control-Client` إلزامي على كل تعديل |
|審计 | append-only في AppSettings + **سلسلة hash** (كل سطر مربوط بالسابق) |
| صلاحيات قاعدة البيانات | دور مقيّد (`SQL/control-role.sql`): قراءة عامة + كتابة **على AppSettings فقط** |
| حماية التطبيق الأساسي | middleware في الباك إند يفرض الصيانة/الإيقاف (كاش30 ثانية) — والكونترول **بيركّل عليه مباشرة من الداتابيز** حتى لو الباك إند وقع |

## الحالة (آخر تحديث)

- ✅ P1a مصادقة (TOTP/جلسات/قفل/CSRF) —13/13
- ✅ P1b وحدات (صحة/أعلام/ switches/審计) —18/18 + فرض المفاتيح5/5
- ✅ P1c واجهة (حركة الشعار +4 صفحات) —12/12 + handoff5/5 + الزر4/4
- ✅ P1d ملفات النشر (`.env.example` / `SQL/control-role.sql` / هذا الملف)
- ✅ المستوى1: شاشة الصيانة داخل التطبيق + إدارة أكواد الاسترداد (9/9)
- ✅ المستوى2: جلسات/IP/إلغاء فوري (7/7) · Deployments+Rollback (10/10 مع Logs) · Logs عبر GlitchTip
- ⏳ التفعيل الاختياري بعد النشر: أضف `VERCEL_TOKEN` و`GLITCHTIP_DSN/TOKEN` في بيئة الخروج (الوحدتان تظهران بحالة «أضف المفتاح»)
- ✅ **منشور على الإنتاج**: مشروع `m3dl-control` (متغيّرات البيئة مضبوطة + نفس `CONTROL_HANDOFF_SECRET`/`CONTROL_ORIGIN` في مشروع m3dl الأساسي)
