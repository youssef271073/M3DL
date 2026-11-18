import type { Metadata } from "next";
import { Mail, MessageCircle, MapPin, Clock, Send, Phone } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "تواصل معنا",
  description: "تواصل مع فريق معضل — دعم، شراكات، أو طلب عرض سعر لجيمك.",
};

const channels = [
  {
    icon: Phone,
    title: "الهاتف / واتساب",
    value: "01279303708",
    href: "tel:01279303708",
    note: "من 9 صباحاً حتى 10 مساءً — طوال أيام الأسبوع",
  },
  {
    icon: Mail,
    title: "البريد الإلكتروني",
    value: "m3dlapp1@gmail.com",
    href: "mailto:m3dlapp1@gmail.com",
    note: "الرد خلال 24 ساعة عمل",
  },
  {
    icon: MessageCircle,
    title: "واتساب مباشر",
    value: "01279303708",
    href: "https://wa.me/201279303708",
    note: "أسرع طريقة توصلنا بيها",
  },
  {
    icon: MapPin,
    title: "المقر",
    value: "مصر 🇪🇬",
    href: null,
    note: "بنشتغل أونلاين مع جيمات في كل المحافظات",
  },
];

const faqs = [
  {
    icon: Clock,
    title: "قد إيه يستغرق التفعيل؟",
    desc: "تواصل معنا لمراجعة بيانات جيمك ومعرفة خطوات إعداد النظام والمدة المتوقعة.",
  },
  {
    icon: Send,
    title: "فيه تدريب على استخدام النظام؟",
    desc: "تواصل معنا لمعرفة خيارات التدريب على استخدام النظام لفريق الجيم.",
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="تواصل معنا"
        title="عندك سؤال أو طلب؟"
        highlight="إحنا هنا"
        subtitle="تواصل معنا للدعم أو للاستفسار عن خيارات النظام وتسعير الجيم."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <RevealGroup className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {channels.map((c) => (
              <RevealItem key={c.title}>
                {c.href ? (
                  <a
                    href={c.href}
                    target={c.href.startsWith("http") ? "_blank" : undefined}
                    rel="noreferrer"
                    className="card card-hover card-sheen block h-full p-7 text-center"
                  >
                    <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-blue-500/15 text-violet-300">
                      <c.icon className="h-5 w-5" />
                    </span>
                    <h2 className="font-display text-base font-extrabold text-white">{c.title}</h2>
                    <p className="mt-1.5 font-display text-lg font-black text-gradient">{c.value}</p>
                    <p className="mt-1 text-xs text-white/55">{c.note}</p>
                  </a>
                ) : (
                  <div className="card h-full p-7 text-center">
                    <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-blue-500/15 text-violet-300">
                      <c.icon className="h-5 w-5" />
                    </span>
                    <h2 className="font-display text-base font-extrabold text-white">{c.title}</h2>
                    <p className="mt-1.5 font-display text-lg font-black text-gradient">{c.value}</p>
                    <p className="mt-1 text-xs text-white/55">{c.note}</p>
                  </div>
                )}
              </RevealItem>
            ))}
          </RevealGroup>

          <Reveal className="mt-10">
            <div className="card p-8 sm:p-10">
              <h2 className="mb-6 text-center font-display text-2xl font-black text-white sm:text-3xl">
                الأسئلة اللي بتوصّلنا كتير
              </h2>
              <RevealGroup className="grid gap-5 sm:grid-cols-2">
                {faqs.map((f) => (
                  <RevealItem key={f.title}>
                    <div className="flex items-start gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-6">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-lime-300">
                        <f.icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-extrabold text-white">{f.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-white/60">{f.desc}</p>
                      </div>
                    </div>
                  </RevealItem>
                ))}
              </RevealGroup>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="https://wa.me/201279303708"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-lime"
                >
                  <MessageCircle className="h-5 w-5" />
                  راسلنا على واتساب
                </a>
                <a href="mailto:m3dlapp1@gmail.com" className="btn btn-ghost">
                  <Mail className="h-5 w-5" />
                  أرسل لنا رسالة
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
