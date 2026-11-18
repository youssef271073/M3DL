import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { FAQ } from "@/components/FAQ";
import { Reveal } from "@/components/Reveal";
import { PricingTabs } from "@/components/PricingTabs";

export const metadata: Metadata = {
  title: "الأسعار",
  description: "أسعار معضل للمتدربين والكباتن والجيمات، مع توضيح مدد الباقات وطريقة احتساب الاشتراكات والخطط.",
};

const pricingFaq = [
  {
    question: "كيف تُحسب رسوم الجيم؟",
    answer:
      "أول 200 متدرب مجانًا. تُحسب الرسوم شهريًا على كل متدرب إضافي فقط: 20 جنيهًا للفرع الواحد، و15 جنيهًا لكل متدرب عند وجود فرعين، و10 جنيهات لكل متدرب عند وجود 3 فروع.",
  },
  {
    question: "كم كابتنًا يحصل عليه الجيم دون رسوم؟",
    answer: "أربعة كباتن مجانًا لكل فرع. وكل كابتن إضافي يُحتسب بـ300 جنيه شهريًا لكل فرع.",
  },
  {
    question: "ما الفرق بين الكابتن التابع للجيم والكابتن المستقل؟",
    answer:
      "الكابتن التابع لجيم يستخدم النظام مجانًا ضمن حساب الجيم. أما الكابتن المستقل، فأول 3 متدربيين لديه مجانًا، ثم 50 جنيهًا شهريًا لكل متدرب إضافي.",
  },
  {
    question: "كيف تعمل نسبة الكابتن المتطوع؟",
    answer: "في نموذج الكابتن المتطوع، يحصل الكابتن على 70% من سعر الاشتراك ويحصل معضل على 30%.",
  },
  {
    question: "ماذا تشمل باقات المتدربين وكم مدتها؟",
    answer:
      "باقات المتدربين الخمس: استخدام مستقل بـ100 جنيه شهريًا (بدون متابعة)، دايت وتمرين بـ750 جنيهًا لمدة 3 أشهر (بدون متابعة)، متابعة شهرية بـ3,000 جنيه لمدة 3 أشهر، متابعة أسبوعية بـ6,000 جنيه لمدة 3 أشهر، وباقة الهرمونات والمنشطات بـ4,000 جنيه شهريًا مع كابتن متخصص ودعم من دكاترة موثوقين. الاستشارات المجانية والخصومات على المكملات والملابس ضمن باقات المتابعة الثلاث.",
  },
  {
    question: "ما هي باقة الهرمونات والمنشطات وكم سعرها؟",
    answer:
      "باقة بـ4,000 جنيه شهريًا تمنحك متابعة مع كابتن متخصص في الهرمونات والمنشطات، مع دعم من دكاترة موثوقين، خطة دايت وتمرين مخصصة، ومتابعة شهرية بتعديل الخطة عند الحاجة.",
  },
  {
    question: "هل في رسوم تفعيل أو تجديد مخفية؟",
    answer:
      "لا. كل الأسعار والمدد موضّحة قبل الدفع، وأي تعديل على الباقة أو تجديدها يظهر لك قبل تنفيذه. تواصل معنا أو مع جيمك لمعرفة تفاصيل الاشتراك.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="الأسعار"
        title="خطط بسيطة"
        highlight="من غير تعقيد"
        subtitle="أسعار واضحة للمتدربين والكباتن والجيمات، مع مدة كل باقة موضّحة قبل الدفع."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PricingTabs />

          <Reveal className="mt-8 text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2.5 text-sm text-white/55">
              <Sparkles className="h-4 w-4 text-lime-300" />
              خصومات خاصة على المكملات والملابس لمتدربي الجيم — تواصل معنا لمعرفة العروض المتاحة
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-12 text-center">
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              أسئلة <span className="text-gradient">الأسعار</span>
            </h2>
          </Reveal>
          <Reveal>
            <FAQ items={pricingFaq} />
          </Reveal>
        </div>
      </section>
    </>
  );
}
