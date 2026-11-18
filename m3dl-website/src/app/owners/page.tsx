import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Wallet,
  RefreshCcw,
  Building2,
  ShoppingBag,
  BarChart3,
  ShieldCheck,
  Users,
  Check,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DashboardMock } from "@/components/DashboardMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للملاك",
  description: "معضل لملاك الجيم — أدوات لإدارة الاشتراكات والمتدربين والتقارير من مكان واحد.",
};

const benefits = [
  {
    icon: Wallet,
    title: "تابع حسابات الجيم",
    desc: "راجع بيانات الاشتراكات والمدفوعات المسجلة في نظام الجيم.",
  },
  {
    icon: RefreshCcw,
    title: "تابع مواعيد التجديد",
    desc: "اطّلع على مواعيد انتهاء الاشتراكات وتابعها مع المتدربين.",
  },
  {
    icon: Users,
    title: "كباتنك تحت ضبطك",
    desc: "راجع بيانات الكباتن ومتابعة المتدربين لدعم إدارة الجيم.",
  },
  {
    icon: ShoppingBag,
    title: "متجر يزوّد دخلك",
    desc: "اعرض المنتجات المتاحة وتابع الطلبات المسجلة في المتجر.",
  },
  {
    icon: BarChart3,
    title: "تقارير تفهمها من غير محاسب",
    desc: "راجع التقارير والبيانات المسجلة لمتابعة أداء الجيم.",
  },
  {
    icon: Building2,
    title: "إدارة تناسب احتياجاتك",
    desc: "تواصل معنا لمعرفة خيارات إدارة الفروع المتاحة لجيمك.",
  },
];

const ownerPlans = [
  {
    name: "جيم بفرع واحد",
    price: "20 جنيهًا",
    period: "شهريًا لكل متدرب",
    desc: "الرسوم تُحتسب بعد أول 200 متدرب مجانًا.",
    features: [
      "أول 200 متدرب مجانًا",
      "مثال: 5 متدربيين إضافيين = 100 جنيه شهريًا",
      "4 كباتن مجانًا لكل فرع",
      "كل كابتن إضافي: 300 جنيه شهريًا",
    ],
    featured: false,
  },
  {
    name: "جيم بفرعين",
    price: "15 جنيهًا",
    period: "شهريًا لكل متدرب",
    desc: "الرسوم تُحتسب بعد أول 200 متدرب في كل فرع.",
    features: [
      "أول 200 متدرب مجانًا",
      "4 كباتن مجانًا لكل فرع",
      "كل كابتن إضافي: 300 جنيه شهريًا لكل فرع",
    ],
    featured: true,
  },
  {
    name: "جيم بـ3 فروع",
    price: "10 جنيهات",
    period: "شهريًا لكل متدرب",
    desc: "أقل سعر للمتدرب الإضافي بعد أول 200 متدرب.",
    features: [
      "أول 200 متدرب مجانًا",
      "4 كباتن مجانًا لكل فرع",
      "كل كابتن إضافي: 300 جنيه شهريًا لكل فرع",
    ],
    featured: false,
  },
  {
    name: "المميزات المشتركة",
    price: "مجانًا",
    period: "ضمن اشتراك الجيم",
    desc: "كل ما يحتاجه جيمك لإدارة متدربيه وكباتنه.",
    features: [
      "لوحة إدارة الاشتراكات والمتدربين",
      "تقارير تطّلع عليها بسهولة",
      "متجر إلكتروني لزيادة دخلك",
      "خصومات خاصة على المكملات والملابس",
    ],
    featured: false,
  },
];

export default function OwnersPage() {
  return (
    <>
      <PageHeader
        eyebrow="للملاك"
        title="أدِر جيمك —"
        highlight="وتابع التفاصيل من مكان واحد"
        subtitle="نظّم بيانات الاشتراكات والمتدربين والكباتن، واطّلع على التقارير من خلال معضل."
      />

      <section className="section pt-0">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:px-8">
          <Reveal className="order-2 flex justify-center lg:order-1">
            <DashboardMock />
          </Reveal>

          <RevealGroup className="order-1 space-y-5 lg:order-2">
            {benefits.map((b) => (
              <RevealItem key={b.title}>
                <div className="card card-hover flex items-start gap-4 p-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-blue-500/15 text-cyan-300">
                    <b.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="mb-1.5 font-display text-lg font-extrabold text-white">{b.title}</h2>
                    <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                  </div>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-10 text-center">
            <span className="eyebrow mb-5">التسعير</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              أسعار <span className="text-gradient">الجيم</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              أول 200 متدرب مجانًا — وبعدها رسوم شهرية واضحة على كل متدرب إضافي حسب عدد فروعك.
            </p>
          </Reveal>
          <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ownerPlans.map((p) => (
              <RevealItem key={p.name}>
                <div
                  className={`card h-full p-7 ${
                    p.featured ? "card-topline border-violet-400/40" : "card-hover"
                  }`}
                >
                  <h3 className="font-display text-lg font-black text-white">{p.name}</h3>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-display text-2xl font-black text-white">{p.price}</span>
                    <span className="text-xs font-bold text-white/55">{p.period}</span>
                  </div>
                  <p className="mt-2 text-sm text-white/55">{p.desc}</p>
                  <ul className="mt-5 space-y-2.5 border-t border-white/[0.06] pt-5">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-sm text-white/70">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-lime-300">
                          <Check className="h-3 w-3" />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
          <Reveal className="mt-8 text-center">
            <Link href="/pricing" className="btn btn-ghost">
              شوف كل الأسعار والتفاصيل
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <Reveal>
            <div className="card card-topline p-10 sm:p-14">
              <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-lg shadow-blue-900/40">
                <ShieldCheck className="h-7 w-7" />
              </span>
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                تعرّف على أدوات
                <br />
                <span className="text-gradient-strong">إدارة الجيم في معضل</span>
              </h2>
              <p className="mx-auto mt-5 max-w-lg text-white/60">
                تواصل معنا لشرح احتياجات جيمك ومعرفة خيارات النظام والتسعير المتاحة.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Link href="/contact" className="btn btn-lime">
                  تواصل معنا
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Link href="/pricing" className="btn btn-ghost">
                  شوف الخطط
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
