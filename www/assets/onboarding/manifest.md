# M3DL Onboarding — سجل لقطات الشاشات (Screenshots Manifest)

> تم الالتقاط بتاريخ 2026-10-09 عبر متصفح Edge headless (Playwright) — حسابات اختبار فقط، لا بيانات حقيقية.
> **الدقة:** Desktop = 1920×1080 PNG · Mobile = 780×1688 PNG (390×844 @2x)

## اللقطات المطلوبة (10 صفحات × 2 وضع)

| # | اسم الصفحة | URL | الملف (Desktop / Mobile) | الوصف المختصر |
|---|-----------|-----|---------------------------|----------------|
| 1 | Login / تسجيل الدخول | `/login-trainee.html` | slide-1-login.png · slide-1-login-mobile.png | صفحة تسجيل دخول المتدرب (بدون جلسة) — نموذج البريد/كلمة المرور مع روابط التسجيل |
| 2 | Trainee Dashboard / لوحة المتدرب | `/trainee-home.html` | slide-2-dashboard.png · slide-2-dashboard-mobile.png | لوحة تحكم المتدرب: ترحيب، إحصائيات اليوم (سعرات/ماء/تمرين)، الاشتراك والاستمرارية |
| 3 | Workout Tracker / تتبع التمارين | `/trainee-workout.html` | slide-3-workouts.png · slide-3-workouts-mobile.png | صفحة "التمرين" — سجل وبناء وتنفيذ التمارين |
| 4 | Nutrition Plan / خطة التغذية | `/trainee-diet.html` | slide-4-nutrition.png · slide-4-nutrition-mobile.png | صفحة "النظام الغذائي" — الخطط الغذائية والوجبات اليومية |
| 5 | Store Home / المتجر | `/trainee-store.html` | slide-5-store.png · slide-5-store-mobile.png | صفحة "متجري" — شبكة المنتجات (Test Product M3DL) مع إضافة للسلة |
| 6 | Product Details / تفاصيل منتج | `/trainee-store-product.html?id=dd0bf81c-ce55-45f7-8087-ae2aaf21b0d5` | slide-6-product.png · slide-6-product-mobile.png | صفحة تفاصيل منتج: السعر، المخزون، الكمية، إضافة للسلة |
| 7 | Cart / السلة | `/trainee-store-checkout.html` (أعلى الصفحة) | slide-7-cart.png · slide-7-cart-mobile.png | مراجعة السلة: منتج × 1، المجامعي، التوصيل، الإجمالي النهائي |
| 8 | Checkout / الدفع | `/trainee-store-checkout.html` (أسفل الصفحة) | slide-8-checkout.png · slide-8-checkout-mobile.png | نموذج الدفع: المحافظة، عنوان التوصيل، الهاتف، كود الخصم، تأكيد الطلب |
| 9 | Coach Dashboard / لوحة الكابتن | `/coach-home.html` | slide-9-coach.png · slide-9-coach-mobile.png | لوحة الكابتن: إحصائيات اللعبين، تنبيهات الدخول، خطة الأسبوع، مركز الأداء |
| 10 | Owner Dashboard / لوحة المالك | `/owner-home.html` | slide-10-owner.png · slide-10-owner-mobile.png | لوحة مالك الجيم: إضافة كوتش/مدرب، إحصائيات المشتركين، نظرة عامة على الجيم، أفضل المدربين |

## صور شاشة الـ Intro (تُستخدم في onboarding.html)

| الملف | المصدر | شريحة العنوان |
|-------|--------|---------------|
| slide-1.png | نسخة من slide-1-login.png | مرحباً بك في M3DL |
| slide-2.png | نسخة من slide-2-dashboard.png | تتبع تقدمك |
| slide-3.png | نسخة من slide-4-nutrition.png | تغذية صحية |
| slide-4.png | نسخة من slide-9-coach.png | تواصل مع مدربك |

## لقطات إضافية (لشرائح الـ Role-Based Onboarding)

| الملف | URL | الوصف |
|-------|-----|-------|
| role-coach-manage.png | `/coach-trainees.html` | إدارة المتدربين (قائمة اللاعبين) |
| role-coach-progress.png | `/coach-progress.html` | متابعة تقدم اللاعبين |
| role-coach-messages.png | `/coach-messages.html` | محادثات وتواصل مباشر |
| role-owner-charts.png | `/owner-charts.html` | التقارير والإحصائيات (التحليلات) |
| role-owner-team.png | `/owner-coaches.html` | إدارة فريق الكوتشز |

## ملاحظات

- ✅ حسابات test فقط: `store.trainee.lina@m3dl.com` / `ahmed.samir@m3dl.com` / `owner.test@m3dl.com`
- ✅ لا توجد بيانات شخصية حساسة في أي لقطة
- ✅ كل الصفحات محمّلة بمحتوى حقيقي (20/20 نجحت بدون redirect لتسجيل الدخول)
- 📁 المجلد: `www/assets/onboarding/`
- 🤖 سكربت الالتقاط: `C:\Users\youssef271073\AppData\Local\Temp\m3dl-shots\capture.js` و `capture-extra.js`
- ⚠️ ملاحظة: لا توجد صفحة سلة مستقلة في التطبيق — السلة تظهر داخل صفحة الدفع (أعلى الصفحة)، لذلك شريحة #7 التقطت من أعلى صفحة الدفع و#8 من أسفلها

## PENDING - NOT APPROVED 100% YET (added 2026-10-13)
- The slideshow/intro screenshots used inside index/onboarding are NOT final: the navbar is still being redesigned (phase 4).
- MUST re-capture every PNG in www/assets/onboarding/ AFTER the navbar redesign and get user re-approval.
- Do NOT treat the current screenshots as final.

## تحديثات 2026-10-16 — نظام الوجبات (المرحلة الثانية) + المورد الذهبي
- `slide-4-nutrition*` (النظام الغذائي): الصفحة بقت تعرض الوجبات بالجرامات + مجموع كل وجبة بالسعرات/المكروز + شارة "منتج مميز" الذهبية للمتجر — **يُعاد الالتقاط بعد الموافقة النهائية**.
- `slide-5-store*` (المتجر): المنتجات اللي ليها مورد (شركة مصنعة/مورد) بقت بتظهر بكارت ذهبي متدرج (premium-vendor) — لو صورنا أي منتج بمورد هيتغير شكله.
- لقطات نظام الوجبات الكاملة (قبل/بعد) موجودة في: `C:\Users\youssef271073\AppData\Local\Temp\m3dl-shots\shots-foodsys\`
