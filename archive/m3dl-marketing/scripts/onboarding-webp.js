/* تحويل صور onboarding إلى WebP خفيف (من مجلد marketing عشان sharp موجودة فيه) */
const sharp = require("sharp");
const path = require("path");

const dir = "D:/m3dll/www/assets/onboarding";

// الصور المستخدمة فعلاً في الكود + نسخ الموبايل المتاحة
const desktop = [
  "slide-1", "slide-2", "slide-3", "slide-4",
  "slide-2-dashboard", "slide-3-workouts", "slide-5-store",
  "role-coach-manage", "role-coach-progress", "role-coach-messages",
  "slide-10-owner", "role-owner-charts", "role-owner-team",
];
const mobile = [
  "slide-1-login-mobile", "slide-2-dashboard-mobile", "slide-3-workouts-mobile",
  "slide-5-store-mobile", "slide-10-owner-mobile",
];

(async () => {
  let inTotal = 0, outTotal = 0;
  for (const name of desktop) {
    try {
      const inp = path.join(dir, name + ".png");
      const out = path.join(dir, name + ".webp");
      const before = require("fs").statSync(inp).size;
      await sharp(inp).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 72 }).toFile(out);
      const after = require("fs").statSync(out).size;
      inTotal += before; outTotal += after;
      console.log(`desk ${name}: ${(before/1024)|0}KB -> ${(after/1024)|0}KB`);
    } catch (e) { console.log("SKIP desk " + name + ": " + e.message); }
  }
  for (const name of mobile) {
    try {
      const inp = path.join(dir, name + ".png");
      const out = path.join(dir, name + ".webp");
      const before = require("fs").statSync(inp).size;
      await sharp(inp).resize({ width: 720, withoutEnlargement: true }).webp({ quality: 72 }).toFile(out);
      const after = require("fs").statSync(out).size;
      inTotal += before; outTotal += after;
      console.log(`mob  ${name}: ${(before/1024)|0}KB -> ${(after/1024)|0}KB`);
    } catch (e) { console.log("SKIP mob " + name + ": " + e.message); }
  }
  console.log(`TOTAL: ${(inTotal/1024)|0}KB -> ${(outTotal/1024)|0}KB (${Math.round(100 - outTotal/inTotal*100)}% أخف)`);
})();
