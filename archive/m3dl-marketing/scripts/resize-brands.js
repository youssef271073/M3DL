/* ضغط صور العلامة التجارية للاستخدام على الويب (شغّال مرة واحدة وقت الإعداد) */
const sharp = require("sharp");
const path = require("path");

const dir = path.join(__dirname, "..", "public", "brand");

(async () => {
  // علامة الـ M:512 تكفي للفافيكون + النافبار + قسم الهوية
  await sharp(path.join(dir, "mark.png"))
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
    .png({ compressionLevel: 9, palette: true })
    .toFile(path.join(dir, "mark-512.png"));

  // باقي النسخ: عرض أقصى800
  for (const f of ["full-logo", "landscape", "wordmark"]) {
    const meta = await sharp(path.join(dir, `${f}.png`)).metadata();
    const width = Math.min(800, meta.width);
    await sharp(path.join(dir, `${f}.png`))
      .resize({ width })
      .png({ compressionLevel: 9, palette: true })
      .toFile(path.join(dir, `${f}-800.png`));
  }

  const fs = require("fs");
  for (const f of fs.readdirSync(dir)) {
    if (!f.includes("-")) continue; // احذف الأصول الأصلية اللي بعد النسخ
    if (/^mark-|^full-logo-|^landscape-|^wordmark-/.test(f)) continue;
  }
  console.log("done");
})();
