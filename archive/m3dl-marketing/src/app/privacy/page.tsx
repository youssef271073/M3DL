import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description: "كيف يجمع معضل بياناتك ويستخدمها ويحميها.",
};

const sections = [
  {
    title: "1. البيانات اللي بنجمعها",
    body: [
      "البيانات الأساسية: الاسم، البريد الإلكتروني، رقم الهاتف، وبيانات الحساب (الدور: متدرب/كابتن/مالك).",
      "بيانات المتابعة: الوزن والقياسات والصور اللي تسجّلها طوعاً لبرنامجك.",
      "بيانات الاشتراك: الباقات والعمليات الدفع (بما فيها معرّف العملية من مزوّد الدفع — بدون تخزين بيانات البطاقة).",
      "بيانات الاستخدام: سجل تفاعل مع الميزات (تسجيل وجبات، تمارين، دردشة) لغرض تحسين التجربة.",
    ],
  },
  {
    title: "2. إزاي بنستخدم البيانات",
    body: [
      "تشغيل الخدمة: عرض خطتك، إرسال تنبيهات كابتنك، تجديد اشتراكك.",
      "التواصل: إشعارات ورسائل من فريق الجيم أو كابتنك فقط — بدون رسائل تسويقية غير مرغوبة.",
      "التحسين: إحصائيات مجمّعة (غير معرّفة) لفهم الميزات الأكثر استخداماً.",
    ],
  },
  {
    title: "3. مين بيشف البيانات",
    body: [
      "كابتنك: يشوف التزامك بالوجبات وقياساتك — بالقدر اللي يخدم برنامجك.",
      "مالك الجيم: يشوف بيانات اشتراكك وحضورك — بدون محتوى محادثاتك الخاصة.",
      "بنية الاستضافة: بياناتك مخزّنة على خوادم مؤمّنة (Supabase) مع تشفير أثناء النقل.",
      "مش بنشتر بيانات مع أي طرف تالت لأي غرض تسويقي — أبداً.",
    ],
  },
  {
    title: "4. حقوقك",
    body: [
      "تعدّل بياناتك من إعدادات حسابك في أي وقت.",
      "تطلب حذف حسابك وبياناتك — وننفّذها خلال30 يوم عمل.",
      "تصدّر نسخة من بياناتك عند الطلب.",
    ],
  },
  {
    title: "5. التواصل",
    body: [
      "لأي سؤال عن الخصوصية: m3dlapp1@gmail.com أو 01279303708 — وهرد عليك خلال24 ساعة عمل.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="الخصوصية"
        title="بياناتك —"
        highlight="أمانة مش منتج"
        subtitle="بنكتب الكلام ده ببساطة عشان تعرف بالظبط بيحصل لإييك."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6">
          {sections.map((s) => (
            <Reveal key={s.title}>
              <div className="card p-7 sm:p-8">
                <h2 className="mb-4 font-display text-xl font-black text-white">{s.title}</h2>
                <ul className="space-y-3">
                  {s.body.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[0.95rem] leading-relaxed text-white/65">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
          <Reveal>
            <p className="pb-4 text-center text-xs text-white/35">
              آخر تحديث: {new Date().getFullYear()} — معضل (M3DL)
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
