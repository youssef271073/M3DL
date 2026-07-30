/**
 * M3DL Website - Main Application
 * Single Page Application with Hash Router
 */
import API from './api.js';

// ============================================
// STATE
// ============================================
const state = {
  currentPage: 'home',
  user: JSON.parse(localStorage.getItem('m3dl_user') || 'null'),
  token: localStorage.getItem('m3dl_token') || null,
  demoRole: 'trainee',
  isYearly: false,
};

// ============================================
// UTILITY FUNCTIONS
// ============================================
const $ = (sel, parent = document) => parent.querySelector(sel);
const $$ = (sel, parent = document) => [...parent.querySelectorAll(sel)];

function html(strings, ...values) {
  return strings.reduce((acc, str, i) => acc + str + (values[i] || ''), '');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
}

// ============================================
// ROUTER
// ============================================
const routes = {
  '': 'home',
  'home': 'home',
  'features': 'features',
  'problems': 'problems',
  'how-it-works': 'howItWorks',
  'success-stories': 'successStories',
  'why-m3dl': 'whyM3dl',
  'coaches': 'coaches',
  'coach-profile': 'coachProfile',
  'gyms': 'gyms',
  'super-owner-gyms': 'superOwnerGyms',
  'gym-profile': 'gymProfile',
  'pricing': 'pricing',
  'download': 'download',
  'faq': 'faq',
  'updates': 'updates',
  'about': 'about',
  'contact': 'contact',
  'register': 'register',
  'account': 'account',
  'owner-financial': 'ownerFinancial',
  'demo': 'demo',
  'privacy': 'privacy',
  'terms': 'terms',
};

function getRoute() {
  const hash = window.location.hash.replace('#', '');
  const parts = hash.split('/');
  const route = parts[0];
  const params = parts.slice(1);
  return { route: routes[route] || 'home', params };
}

function navigate(path) {
  window.location.hash = path;
}

window.addEventListener('hashchange', render);
window.addEventListener('load', render);

// ============================================
// RENDER ENGINE
// ============================================
function render() {
  const { route, params } = getRoute();
  state.currentPage = route;
  const app = document.getElementById('app');
  
  const pages = {
    home: renderHome,
    features: renderFeatures,
    problems: renderProblems,
    howItWorks: renderHowItWorks,
    successStories: renderSuccessStories,
    whyM3dl: renderWhyM3dl,
    coaches: renderCoaches,
    coachProfile: () => renderCoachProfile(params[0]),
    gyms: renderGyms,
    superOwnerGyms: renderSuperOwnerGyms,
    gymProfile: () => renderGymProfile(params[0]),
    pricing: renderPricing,
    download: renderDownload,
    faq: renderFaq,
    updates: renderUpdates,
    about: renderAbout,
    contact: renderContact,
    register: renderRegister,
    account: renderAccount,
    ownerFinancial: renderOwnerFinancial,
    demo: renderDemo,
    privacy: renderPrivacy,
    terms: renderTerms,
  };

  const pageFn = pages[route] || renderHome;
  app.innerHTML = renderLayout(pageFn());
  scrollToTop();
  initPage();
}

function renderLayout(content) {
  return html`
    ${renderHeader()}
    <main>${content}</main>
    ${renderStickyActions()}
    ${renderFooter()}
  `;
}

// ============================================
// HEADER
// ============================================
function renderHeader() {
  const links = [
    { href: '', label: 'الرئيسية' },
    { href: 'features', label: 'المميزات' },
    { href: 'coaches', label: 'المدربون' },
    { href: 'gyms', label: 'الصالات' },
    { href: 'pricing', label: 'الباقات' },
    { href: 'download', label: 'تحميل' },
    { href: 'faq', label: 'الأسئلة' },
    { href: 'contact', label: 'اتصل بنا' },
  ];

  return html`
    <header class="header" id="header">
      <div class="header-inner">
        <a href="#" onclick="event.preventDefault(); navigate('')" class="logo">
          <span class="logo-text">M3DL</span>
        </a>
        <nav class="nav-links" id="navLinks">
          ${links.map(l => html`
            <a href="#${l.href}" class="${state.currentPage === l.href ? 'active' : ''}">${l.label}</a>
          `).join('')}
          ${state.user ? html`
            <a href="#account" class="nav-account-btn">حسابي</a>
          ` : ''}
        </nav>
        <div class="nav-buttons">
          <a href="#download" class="btn btn-primary btn-sm">حمّل التطبيق</a>
          <a href="#register" class="btn btn-ghost btn-sm">إنشاء حساب</a>
        </div>
        <button class="mobile-toggle" id="mobileToggle" aria-label="فتح القائمة">
          <span></span><span></span><span></span>
        </button>
      </div>
    </header>
  `;
}

// ============================================
// FOOTER
// ============================================
function renderFooter() {
  return html`
    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div class="footer-brand">
            <div class="logo"><span class="logo-text">M3DL</span></div>
            <p>منصتك الذكية للتدريب واللياقة البدنية. نوصل المتدربين بالمدربين وأصحاب الصالات الرياضية.</p>
            <div class="social-links">
              <a href="#" class="social-link" aria-label="فيسبوك"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></a>
              <a href="#" class="social-link" aria-label="انستغرام"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg></a>
              <a href="#" class="social-link" aria-label="واتساب"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg></a>
            </div>
          </div>
          <div>
            <h4>التطبيق</h4>
            <a href="#features">المميزات</a>
            <a href="#how-it-works">كيف يعمل</a>
            <a href="#download">تحميل التطبيق</a>
            <a href="#pricing">الباقات</a>
            <a href="#faq">الأسئلة الشائعة</a>
            <a href="#updates">التحديثات</a>
          </div>
          <div>
            <h4>المنصة</h4>
            <a href="#about">عن M3DL</a>
            <a href="#coaches">المدربون</a>
            <a href="#gyms">الصالات الرياضية</a>
            <a href="#success-stories">قصص النجاح</a>
            <a href="#contact">اتصل بنا</a>
          </div>
          <div>
            <h4>القانوني</h4>
            <a href="#privacy">سياسة الخصوصية</a>
            <a href="#terms">شروط الاستخدام</a>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} M3DL. جميع الحقوق محفوظة.</span>
          <div class="footer-bottom-links">
            <a href="#privacy">الخصوصية</a>
            <a href="#terms">الشروط</a>
          </div>
        </div>
      </div>
    </footer>
  `;
}

// ============================================
// STICKY ACTIONS
// ============================================
function renderStickyActions() {
  return html`
    <div class="sticky-actions" id="stickyActions">
      <a href="#download" class="btn btn-primary">حمّل التطبيق</a>
      <a href="#register" class="btn btn-ghost">إنشاء حساب</a>
      <a href="#demo" class="btn btn-secondary">تجربة تفاعلية</a>
    </div>
  `;
}

// ============================================
// PAGE: HOME
// ============================================
function renderHome() {
  return html`
    <!-- Hero -->
    <section class="hero" id="home">
      <div class="hero-bg">
        <div class="hero-bg-gradient"></div>
        <div class="hero-bg-gradient-2"></div>
      </div>
      <div class="container">
        <div class="hero-content">
          <span class="section-label reveal">تطبيق اللياقة الأول في الشرق الأوسط</span>
          <h1 class="reveal" style="transition-delay:0.1s">
            مشكلتك مش إنك بتتمرن...<br />
            <span class="highlight">مشكلتك إن محدش بيتابعك.</span>
          </h1>
          <p class="reveal" style="transition-delay:0.2s">
            M3DL مش مجرد تطبيق تمارين. هو منصة متكاملة تخليك متواصل مع مدربك ٢٤ ساعة، 
            تتابع نظامك الغذائي، وتعرف تطورك الحقيقي يوم بيوم.
          </p>
          <div class="hero-buttons reveal" style="transition-delay:0.3s">
            <a href="#download" class="btn btn-primary btn-lg">حمّل التطبيق مجاناً</a>
            <a href="#register" class="btn btn-secondary btn-lg">إنشاء حساب</a>
            <a href="#demo" class="btn btn-ghost btn-lg">تجربة تفاعلية</a>
          </div>
        </div>
        <div class="hero-visual reveal" style="transition-delay:0.4s">
          <div class="hero-screenshots">
            <div class="hero-screenshot-placeholder">
              <div class="mockup-phone">
                <div class="mockup-screen">
                  <div class="mockup-header">M3DL</div>
                  <div class="mockup-content">
                    <div class="mockup-stat"><span class="mockup-label">تمرين اليوم</span><span class="mockup-value">صدر - ٤ تمارين</span></div>
                    <div class="mockup-stat"><span class="mockup-label">الوزن</span><span class="mockup-value">٨٠ كجم</span></div>
                    <div class="mockup-stat"><span class="mockup-label">السعرات</span><span class="mockup-value">٢٬١٠٠</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Problems We Solve -->
    <section class="section" id="problems-section">
      <div class="container">
        <div class="section-header reveal">
          <span class="section-label">المشاكل اللي بنحلها</span>
          <h2>ليه M3DL هو الحل الوحيد اللي محتاجه؟</h2>
          <p>عشان التمرين من غير متابعة مبيعملش نتيجة. بنحل مشاكلك الحقيقية.</p>
        </div>
        <div class="problems-grid">
          ${[
            { icon: '📋', title: 'بتضيع خطط التمارين', desc: 'كل تمرين بتعمله بيتسجل تلقائياً. تقدر ترجع لأي تاريخ وتعرف كنت بتتمرن إزاي.', solution: 'M3DL بيحفظ كل حاجة' },
            { icon: '🍽️', title: 'بتنسى وجباتك', desc: 'جدول وجباتك اليومي قدامك. مدربك يتابع أكلك ويعدل عليه.', solution: 'M3DL بينظم أكلتك' },
            { icon: '📈', title: 'مفيش تطور حقيقي', desc: 'بتتمرن من غير نظام. M3DL بيخطط تطورك أسبوع بأسبوع.', solution: 'M3DL بيخطط تطورك' },
            { icon: '👤', title: 'مفيش حد يتابعك', desc: 'بتتمرن لوحدك ومحدش يقولك صح ولا غلط.', solution: 'المدرب بيشوف كل حاجة' },
            { icon: '🔔', title: 'مفيش تذكير', desc: 'تنسى التمرين والأكل. M3DL يذكرك قبل كل حاجة.', solution: 'التطبيق يذكرك بكل حاجة' },
            { icon: '💬', title: 'تواصل ضعيف مع المدرب', desc: 'مفيش طريقة سهلة تتكلم فيها مع مدربك.', solution: 'شات مفتوح ٢٤ ساعة' },
            { icon: '📝', title: 'أنظمة ورقية', desc: 'لسه بتكتب تمارينك في ورق؟ M3DL بيوفرلك وقت وجهد.', solution: 'كل حاجة رقمية' },
            { icon: '🏋️', title: 'فوضى إدارة الصالة', desc: 'مدربينك مش متابعين بشكل صحيح. الإيرادات مش واضحة.', solution: 'M3DL بيدير صالتك' },
          ].map((p, i) => html`
            <div class="problem-card reveal" style="transition-delay:${i * 0.07}s">
              <div class="problem-icon">${p.icon}</div>
              <h3>${p.title}</h3>
              <p>${p.desc}</p>
              <span class="problem-solution">${p.solution} →</span>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- How It Works -->
    <section class="section">
      <div class="container">
        <div class="section-header reveal">
          <span class="section-label">كيف يعمل</span>
          <h2>أربع خطوات بس وتبدأ</h2>
        </div>
        <div class="steps-grid">
          ${[
            { num: '١', title: 'إنشاء حساب', desc: 'سجل ببريدك الإلكتروني ورقم هاتفك. اختار دورك: متدرب، مدرب، أو صاحب صالة.' },
            { num: '٢', title: 'تحميل التطبيق', desc: 'حمّل M3DL على موبايلك من الرابط اللي هينوصلك.' },
            { num: '٣', title: 'تسجيل الدخول', desc: 'استخدم نفس الحساب اللي أنشأته عشان تدخل التطبيق.' },
            { num: '٤', title: 'ابدأ رحلتك', desc: 'اختار مدرب، ابدأ أول تمرين، واتابع تقدمك يوم بيوم.' },
          ].map(s => html`
            <div class="step-card reveal">
              <div class="step-number">${s.num}</div>
              <h3>${s.title}</h3>
              <p>${s.desc}</p>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Statistics -->
    <section class="section">
      <div class="container">
        <div class="stats-grid reveal">
          ${[
            { target: '15000', label: 'مستخدم نشط', suffix: '+' },
            { target: '500', label: 'مدرب معتمد', suffix: '+' },
            { target: '200', label: 'صالة رياضية', suffix: '+' },
            { target: '50', label: 'ألف تمرين مسجل', suffix: 'k+' },
            { target: '2', label: 'مليون وجبة متتبعة', suffix: 'M+' },
            { target: '100', label: 'ألف رسالة', suffix: 'k+' },
            { target: '5000', label: 'تحول ناجح', suffix: '+' },
            { target: '4.8', label: 'تقييم المستخدمين', suffix: ' ⭐' },
          ].map(s => html`
            <div class="stat-card reveal-scale">
              <div class="stat-number" data-target="${s.target}">0${s.suffix}</div>
              <div class="stat-label">${s.label}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Why Choose M3DL -->
    <section class="section">
      <div class="container">
        <div class="section-header reveal">
          <span class="section-label">لماذا M3DL</span>
          <h2>التدريب التقليدي vs M3DL</h2>
        </div>
        <div class="comparison-table reveal">
          <div class="comparison-row comparison-header">
            <div class="comparison-feature">الميزة</div>
            <div class="comparison-traditional">التدريب التقليدي</div>
            <div class="comparison-m3dl">M3DL</div>
          </div>
          ${[
            { feature: 'تسجيل التمارين', traditional: 'ورقة وقلم', m3dl: 'تلقائي بالكامل' },
            { feature: 'متابعة المدرب', traditional: 'مرة في الأسبوع', m3dl: 'على مدار الساعة' },
            { feature: 'النظام الغذائي', traditional: 'مطبوع على ورق', m3dl: 'رقمي ومتجدد' },
            { feature: 'تقارير التقدم', traditional: 'مفيش', m3dl: 'يومي وأسبوعي' },
            { feature: 'التذكيرات', traditional: 'مفيش', m3dl: 'قابلة للتخصيص' },
            { feature: 'التواصل', traditional: 'مكالمة أو واتساب', m3dl: 'شات مدمج' },
            { feature: 'إدارة الصالة', traditional: 'دفتر وسجل يدوي', m3dl: 'لوحة تحكم ذكية' },
            { feature: 'المدفوعات', traditional: 'كاش', m3dl: 'رقمي ومنظم' },
            { feature: 'التحفيز', traditional: 'كلام', m3dl: 'نقاط ومسابقات' },
          ].map(r => html`
            <div class="comparison-row">
              <div class="comparison-feature">${r.feature}</div>
              <div class="comparison-traditional">${r.traditional}</div>
              <div class="comparison-m3dl">${r.m3dl}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Testimonials -->
    <section class="section">
      <div class="container">
        <div class="section-header reveal">
          <span class="section-label">قصص نجاح</span>
          <h2>ماذا يقول مستخدمونا؟</h2>
        </div>
        <div class="testimonials-carousel reveal">
          <div class="testimonials-track" id="testimonialsTrack">
            ${[
              { text: '"من ساعة ما بدأت استخدم M3DL وأنا ملتزم بالتمارين. التذكير اليومي خلاني ما أقطعش تمرينة."', name: 'أحمد السيد', role: 'متدرب - ٨ شهور' },
              { text: '"M3DL خلاني أشوف تقدم كل واحد في لوحة تحكم واحدة. وفر علي مجهود كبير في متابعة عملائي."', name: 'محمد فؤاد', role: 'مدرب - ١٢ سنة' },
              { text: '"الصالة بتاعتي كانت من غير نظام. M3DL ساعدني أدير كل حاجة من مكان واحد."', name: 'خالد العيسوي', role: 'صاحب صالة' },
              { text: '"في ٦ شهور غيرت جسمي بالكامل. المدرب شايف كل حاجة وبيظبط النظام باستمرار."', name: 'عمر هاني', role: 'متدرب - ٦ شهور' },
              { text: '"بقيت أعرف بالضبط كل متدرب بياكل كام وبيتمرن إزاي. التطبيق وفر علي وقت كبير."', name: 'سارة محمد', role: 'مدربة - ٨ سنوات' },
            ].map(t => html`
              <div class="testimonial-card">
                <p class="testimonial-text">${t.text}</p>
                <div class="testimonial-author">
                  <div class="testimonial-avatar">${t.name[0]}</div>
                  <div>
                    <div class="testimonial-name">${t.name}</div>
                    <div class="testimonial-role">${t.role}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
          <div class="testimonials-nav">
            <button class="testimonial-nav-btn" onclick="document.getElementById('testimonialsTrack').scrollBy({left: -350, behavior:'smooth'})">‹</button>
            <button class="testimonial-nav-btn" onclick="document.getElementById('testimonialsTrack').scrollBy({left: 350, behavior:'smooth'})">›</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Trusted By -->
    <section class="trusted-section reveal">
      <div class="container">
        <span class="section-label">موثوق من</span>
        <div class="trusted-logos">
          ${['GYM ONE', 'IRON CLUB', 'FIT EGYPT', 'POWER HOUSE', 'BEAST MODE', 'ELITE FIT'].map(l => html`
            <span class="trusted-logo">${l}</span>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Newsletter -->
    <section class="container">
      <div class="newsletter reveal">
        <h3>تابع آخر أخبار M3DL</h3>
        <p>اشترك في النشرة البريدية ليصلك كل جديد عن التطبيق والتحديثات والعروض.</p>
        <form class="newsletter-form" onsubmit="event.preventDefault(); alert('شكراً لاشتراكك!'); this.reset();">
          <input type="email" placeholder="بريدك الإلكتروني" required />
          <button type="submit" class="btn btn-primary">اشترك</button>
        </form>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: FEATURES
// ============================================
function renderFeatures() {
  const featureCategories = [
    {
      title: 'إدارة التمارين',
      icon: '💪',
      items: [
        'تسجيل تلقائي لكل تمرينة ووزن وعدة',
        'مكتبة تمارين متكاملة بالصور والفيديو',
        'تايمر راحة ذكي بين المجموعات',
        'حساب الإحماء التلقائي',
        'نظام التحميل التدريجي (Progressive Overload)',
      ]
    },
    {
      title: 'تتبع التغذية',
      icon: '🍽️',
      items: [
        'جدول وجبات يومي منظم',
        'حساب السعرات والبروتين والكارب والدهون',
        'تسجيل الوجبات المكتملة',
        'تتبع شرب المياه',
        'تعديل فوري من المدرب',
      ]
    },
    {
      title: 'التذكيرات',
      icon: '🔔',
      items: [
        'تذكير بموعد التمرين',
        'تذكير بمواعيد الوجبات',
        'تذكير بتسجيل التقدم',
        'إشعارات فورية',
        'تخصيص أوقات التذكير',
      ]
    },
    {
      title: 'التقارير الأسبوعية',
      icon: '📊',
      items: [
        'ملخص أداء أسبوعي كامل',
        'نسبة الالتزام بالتمارين',
        'نسبة الالتزام بالتغذية',
        'تطور الأوزان والتكرارات',
        'توصيات من المدرب',
      ]
    },
    {
      title: 'تتبع التقدم',
      icon: '📈',
      items: [
        'رسوم بيانية لتطور الوزن',
        'تطور أداء التمارين',
        'مقارنة بالأسابيع السابقة',
        'تسجيل القياسات البدنية',
        'نقاط الأداء العام (Overall Score)',
      ]
    },
    {
      title: 'لوحة المتصدرين',
      icon: '🏆',
      items: [
        'مسابقات أسبوعية بين المتدربين',
        'نقاط الالتزام والأداء',
        'جوائز تحفيزية',
        'تصنيف حسب الصالة',
        'تصنيف عام',
      ]
    },
    {
      title: 'الإشعارات',
      icon: '🔔',
      items: [
        'إشعارات من المدرب',
        'تنبيهات التحديثات',
        'إشعارات المدفوعات',
        'إشعارات المسابقات',
        'إشعارات مخصصة من صاحب الصالة',
      ]
    },
    {
      title: 'المحادثة',
      icon: '💬',
      items: [
        'شات مباشر مع المدرب',
        'مشاركة الصور والفيديو',
        'إرسال تعديلات سريعة',
        'محادثات جماعية (للمجموعات)',
        'إشعارات القراءة',
      ]
    },
    {
      title: 'لوحة تحكم المدرب',
      icon: '👥',
      items: [
        'إدارة كل المتدربين من مكان واحد',
        'تصميم برامج تمارين مخصصة',
        'تصميم خطط تغذية',
        'تقارير أداء كل متدرب',
        'تقييمات المتدربين',
      ]
    },
    {
      title: 'لوحة تحكم الصالة',
      icon: '🏋️',
      items: [
        'إدارة المدربين والمتدربين',
        'تقارير الإيرادات المالية',
        'إحصائيات الحضور',
        'إدارة المعدات والأجهزة',
        'تقارير مخصصة',
      ]
    },
    {
      title: 'لوحة تحكم المالك',
      icon: '👑',
      items: [
        'نظرة شاملة على كل الصالات',
        'إدارة الفروع',
        'تقارير مالية موحدة',
        'إدارة الاشتراكات',
        'تحليلات متقدمة',
      ]
    },
    {
      title: 'المدفوعات والاشتراكات',
      icon: '💳',
      items: [
        'مدفوعات رقمية منظمة',
        'فودافون كاش وإنستاباي',
        'اشتراكات شهرية وسنوية',
        'تقارير مالية دقيقة',
        'إدارة طلبات الاسترداد',
      ]
    },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">المميزات</span>
        <h1 class="reveal">كل المميزات اللي محتاجها</h1>
        <p class="reveal">صممنا M3DL عشان يخدم كل الأطراف. اكتشف كل إمكانيات المنصة.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="features-grid">
          ${featureCategories.map((cat, i) => html`
            <div class="feature-card reveal" style="transition-delay:${i * 0.05}s">
              <div class="feature-icon">${cat.icon}</div>
              <h3>${cat.title}</h3>
              <ul class="feature-list">
                ${cat.items.map(item => html`<li>${item}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: PROBLEMS
// ============================================
function renderProblems() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">المشاكل</span>
        <h1 class="reveal">المشاكل اللي بنحلها</h1>
        <p class="reveal">كل مشكلة في عالم اللياقة والتدريب، M3DL عندها حل.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="problems-grid">
          ${[
            { icon: '📋', title: 'بتضيع خطط التمارين', problem: 'بتكتب تمارينك في ورق أو نوتس وبتضيع. مش فاكر كنت بتتمرن إزاي من شهر.', solution: 'كل تمرين بيتسجل تلقائياً في التطبيق. تقدر ترجع لأي تاريخ وتشوف بالضبط كنت بتتمرن إزاي - الوزن، العدات، المجهود.' },
            { icon: '🍽️', title: 'بتنسى وجباتك', problem: 'مش فاكر أكلت إيه النهاردة. مش عارف كملت البروتين المطلوب ولا لسه.', solution: 'جدول وجباتك اليومي في التطبيق. كل وجبة بوقتها ومكوناتها. مدربك يشوف التزامك ويعدل حسب احتياجك.' },
            { icon: '📈', title: 'مفيش تطور حقيقي', problem: 'بتتمرن شهور ومش شايف نتيجة. مش عارف بتتقدم ولا واقف مكانك.', solution: 'M3DL بيقيس تطورك بالارقام. رسوم بيانية للوزن والتكرارات والأداء. تقارير أسبوعية تقارنك بنفسك.' },
            { icon: '👤', title: 'محدش يتابعك', problem: 'بتتمرن لوحدك. محدش يصححلك خطأ. محدش يحفزك.', solution: 'مدربك الشخصي شايف كل حاجة. يعدل على التمارين، يظبط الأكل، ويحفزك باستمرار.' },
            { icon: '🔔', title: 'مفيش تذكير', problem: 'تنسى التمرين. تنسى الأكل. تنسى موعدك مع المدرب.', solution: 'تذكيرات مخصصة للتمارين، الوجبات، المكملات، وأي حاجة تحددها. التطبيق يذكرك قبل كل حاجة.' },
            { icon: '💬', title: 'تواصل ضعيف', problem: 'عايز تسأل مدربك على حاجة بس مش عارف توصل له بسرعة.', solution: 'شات مدمج في التطبيق. تكلم مدربك في أي وقت. يرد عليك فوراً.' },
            { icon: '📝', title: 'أنظمة ورقية', problem: 'لسه بتكتب تمارينك في ورق. بتضيع وقت في تنظيم جداول.', solution: 'كل حاجة رقمية. التمارين، الأكل، التقارير، المدفوعات - من غير ورق ولا مجهود.' },
            { icon: '🏋️', title: 'فوضى إدارة الصالة', problem: 'مدربينك مش متابعين. الإيرادات مش واضحة. التقارير يدوية.', solution: 'لوحة تحكم واحدة تدير منها صالتك بالكامل. تقارير دقيقة، إيرادات منظمة، وكل حاجة تحت السيطرة.' },
          ].map((p, i) => html`
            <div class="problem-card problem-card-detailed reveal" style="transition-delay:${i * 0.07}s">
              <div class="problem-icon">${p.icon}</div>
              <h3>${p.title}</h3>
              <div class="problem-text">
                <p><strong>المشكلة:</strong> ${p.problem}</p>
              </div>
              <div class="problem-solution-box">
                <span class="problem-solution-label">الحل:</span>
                <p>${p.solution}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: HOW IT WORKS
// ============================================
function renderHowItWorks() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">كيف يعمل</span>
        <h1 class="reveal">أربع خطوات فقط</h1>
        <p class="reveal">من أول ما تقرر تبدأ لحد أول تمرين.</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow">
        <div class="steps-vertical">
          ${[
            { num: '١', title: 'إنشاء حساب', desc: 'سجل في الموقع أو التطبيق ببريدك الإلكتروني. اختار دورك: متدرب، مدرب، أو صاحب صالة. كل دور عنده مميزاته اللي تناسبه.', icon: '📝' },
            { num: '٢', title: 'تحميل التطبيق', desc: 'حمّل M3DL من موقعنا أو من الرابط اللي هينوصلك على إيميلك. التطبيق متاح لأندرويد حالياً وقريباً على iOS.', icon: '📱' },
            { num: '٣', title: 'تسجيل الدخول', desc: 'استخدم نفس البريد الإلكتروني وكلمة السر اللي سجلت بيهم. كل بياناتك واشتراكك هتكون موجودة.', icon: '🔑' },
            { num: '٤', title: 'ابدأ رحلتك', desc: 'اختار مدرب من قائمة المدربين المتاحين، أو ابدأ تمارينك المخصصة. التطبيق هيرشدك خطوة بخطوة.', icon: '🚀' },
          ].map(s => html`
            <div class="step-vertical reveal">
              <div class="step-vertical-icon">${s.icon}</div>
              <div class="step-vertical-content">
                <div class="step-vertical-num">الخطوة ${s.num}</div>
                <h3>${s.title}</h3>
                <p>${s.desc}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: SUCCESS STORIES
// ============================================
function renderSuccessStories() {
  const stories = [
    { name: 'أحمد السيد', before: '٩٥ كجم', after: '٧٨ كجم', duration: '٨ شهور', coach: 'أحمد عبد الله', change: '-١٧ كجم', story: 'كان وزنه ٩٥ كجم وبيواجه صعوبة في الالتزام. بعد ٨ شهور مع مدربه على M3DL، وصل لوزن ٧٨ كجم وغير جسمه بالكامل.' },
    { name: 'مريم عادل', before: '٧٢ كجم', after: '٥٨ كجم', duration: '٦ شهور', coach: 'سارة محمد', change: '-١٤ كجم', story: 'كانت عايزة تخس بطريقة صحية من غير حرمان. مع متابعة مدربة التغذية اليومية عبر التطبيق، حققت هدفها في ٦ شهور.' },
    { name: 'محمد فؤاد', before: '٨٢ كجم', after: '٩٥ كجم', duration: '١٠ شهور', coach: 'محمود عادل', change: '+١٣ كجم', story: 'كان عايز يزود وزنه ويبني عضل. مدربه صممله برنامج تضخيم متكامل مع نظام غذائي عالي السعرات. النتيجة ١٣ كجم عضل.' },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">قصص نجاح</span>
        <h1 class="reveal">تحولات حقيقية</h1>
        <p class="reveal">ناس زيك كده قرروا يغيروا حياتهم مع M3DL.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="stories-grid">
          ${stories.map((s, i) => html`
            <div class="story-card reveal" style="transition-delay:${i * 0.1}s">
              <div class="story-header">
                <div class="story-avatar">${s.name[0]}</div>
                <div>
                  <div class="story-name">${s.name}</div>
                  <div class="story-coach">مع ${s.coach}</div>
                </div>
              </div>
              <div class="story-stats">
                <div class="story-stat">
                  <span class="story-stat-label">قبل</span>
                  <span class="story-stat-value">${s.before}</span>
                </div>
                <div class="story-stat">
                  <span class="story-stat-label">بعد</span>
                  <span class="story-stat-value story-stat-value-green">${s.after}</span>
                </div>
                <div class="story-stat">
                  <span class="story-stat-label">التغيير</span>
                  <span class="story-stat-value story-stat-value-accent">${s.change}</span>
                </div>
                <div class="story-stat">
                  <span class="story-stat-label">المدة</span>
                  <span class="story-stat-value">${s.duration}</span>
                </div>
              </div>
              <p class="story-text">${s.story}</p>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: WHY M3DL
// ============================================
function renderWhyM3dl() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">لماذا M3DL</span>
        <h1 class="reveal">ليه M3DL مش أي تطبيق تاني؟</h1>
        <p class="reveal">مش مجرد تطبيق تمارين. منصة متكاملة بتغير مفهوم التدريب.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="comparison-table reveal">
          <div class="comparison-row comparison-header">
            <div class="comparison-feature">الميزة</div>
            <div class="comparison-traditional">التدريب التقليدي</div>
            <div class="comparison-m3dl">M3DL</div>
          </div>
          ${[
            { feature: 'تسجيل التمارين', traditional: 'ورقة وقلم', m3dl: 'تلقائي بالكامل' },
            { feature: 'متابعة المدرب', traditional: 'مرة في الأسبوع', m3dl: 'على مدار الساعة' },
            { feature: 'النظام الغذائي', traditional: 'مطبوع على ورق', m3dl: 'رقمي ومتجدد' },
            { feature: 'تقارير التقدم', traditional: 'مفيش', m3dl: 'يومي وأسبوعي' },
            { feature: 'التذكيرات', traditional: 'مفيش', m3dl: 'قابلة للتخصيص' },
            { feature: 'التواصل', traditional: 'مكالمة أو واتساب', m3dl: 'شات مدمج' },
            { feature: 'إدارة الصالة', traditional: 'دفتر وسجل يدوي', m3dl: 'لوحة تحكم ذكية' },
            { feature: 'المدفوعات', traditional: 'كاش', m3dl: 'رقمي ومنظم' },
            { feature: 'التحفيز', traditional: 'كلام', m3dl: 'نقاط ومسابقات' },
            { feature: 'الوصول للتمارين', traditional: 'في الجيم بس', m3dl: 'في أي مكان' },
            { feature: 'تحديث البرامج', traditional: 'كل شهر', m3dl: 'أسبوعي حسب التطور' },
            { feature: 'تحليل الأداء', traditional: 'مفيش', m3dl: 'رسوم بيانية وتقارير' },
          ].map(r => html`
            <div class="comparison-row">
              <div class="comparison-feature">${r.feature}</div>
              <div class="comparison-traditional">${r.traditional}</div>
              <div class="comparison-m3dl">${r.m3dl}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: COACHES
// ============================================
function renderCoaches() {
  const coaches = [
    { id: 1, name: 'أحمد عبد الله', spec: 'مدرب كمال أجسام محترف', rating: '٤.٩', exp: '١٢ سنة', transformations: '٨٠+', bio: 'مدرب معتمد من الاتحاد المصري لكمال الأجسام. متخصص في بناء الكتلة العضلية.' },
    { id: 2, name: 'سارة محمد', spec: 'مدربة لياقة وتخسيس', rating: '٤.٨', exp: '٨ سنوات', transformations: '١٢٠+', bio: 'أخصائية تغذية رياضية. متخصصة في إنقاص الوزن وشد الجسم.' },
    { id: 3, name: 'محمود عادل', spec: 'مدرب قوة وأداء رياضي', rating: '٤.٩', exp: '١٠ سنوات', transformations: '٦٠+', bio: 'خبير في تدريبات القوة ورفع الأثقال. مدرب معتمد دولياً.' },
    { id: 4, name: 'نورا خالد', spec: 'مدربة تغذية رياضية', rating: '٤.٧', exp: '٦ سنوات', transformations: '٩٠+', bio: 'أخصائية تغذية علاجية ورياضية. تصمم أنظمة غذائية مخصصة.' },
    { id: 5, name: 'خالد يوسف', spec: 'مدرب كروس فيت', rating: '٤.٨', exp: '٩ سنوات', transformations: '٧٠+', bio: 'مدرب كروس فيت محترف. متخصص في تحسين الأداء الوظيفي.' },
    { id: 6, name: 'دينا سامي', spec: 'مدربة تأهيل رياضي', rating: '٤.٩', exp: '٧ سنوات', transformations: '٥٠+', bio: 'أخصائية علاج طبيعي وتأهيل رياضي. تساعد في التعافي من الإصابات.' },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">المدربون</span>
        <h1 class="reveal">نخبة المدربين المحترفين</h1>
        <p class="reveal">اختر مدربك الشخصي من أفضل المدربين المعتمدين في الشرق الأوسط.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="coaches-grid">
          ${coaches.map((c, i) => html`
            <div class="coach-card reveal" style="transition-delay:${i * 0.07}s">
              <div class="coach-card-image">
                <div class="coach-avatar-placeholder">${c.name[0]}</div>
              </div>
              <div class="coach-card-body">
                <div class="coach-card-name">${c.name}</div>
                <div class="coach-card-spec">${c.spec}</div>
                <div class="coach-card-stats">
                  <span>⭐ ${c.rating}</span>
                  <span>🏋️ ${c.exp}</span>
                  <span>🔄 ${c.transformations}</span>
                </div>
                <p class="coach-card-bio">${c.bio}</p>
                <a href="#coach-profile/${c.id}" class="btn btn-ghost btn-sm">عرض البروفايل</a>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="newsletter reveal" style="margin:0;">
          <h3>مدرب محترف؟ انضم لنا</h3>
          <p>عندك خبرة وشغف بالتدريب؟ انضم لمنصة M3DL وابدأ في بناء قاعدة عملائك.</p>
          <div style="margin-top: var(--space-lg);">
            <a href="#register" class="btn btn-primary btn-lg">قدم كمدرب الآن</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: COACH PROFILE
// ============================================
function renderCoachProfile(id) {
  const coach = {
    id: 1, name: 'أحمد عبد الله', spec: 'مدرب كمال أجسام محترف', rating: '٤.٩', exp: '١٢ سنة', transformations: '٨٠+',
    bio: 'مدرب كمال أجسام معتمد من الاتحاد المصري لكمال الأجسام والاتحاد الدولي للياقة البدنية. متخصص في بناء الكتلة العضلية وتحسين الأداء الرياضي لجميع المستويات.',
    certs: ['شهادة تدريب دولية - IFBB', 'شهادة تغذية رياضية - ISSA', 'شهادة إسعافات أولية', 'شهادة الاتحاد المصري لكمال الأجسام'],
    specializations: ['بناء كتلة عضلية', 'حرق دهون', 'تضخيم', 'تنشيف', 'برامج قوة', 'تغذية رياضية'],
    reviews: [
      { text: '"مدرب رائع ومتابعة ممتازة. في ٦ شهور غيرت جسمي بالكامل."', author: 'محمد عادل' },
      { text: '"أحسن مدرب تعاملت معاه. عنده صبر وشرحه واضح جداً."', author: 'عمر هاني' },
    ]
  };

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">بروفايل المدرب</span>
        <div class="profile-header reveal">
          <div class="profile-avatar">${coach.name[0]}</div>
          <div class="profile-meta">
            <h1>${coach.name}</h1>
            <div class="spec">${coach.spec}</div>
            <div class="profile-stats">
              <div class="profile-stat"><div class="profile-stat-num">⭐ ${coach.rating}</div><div class="profile-stat-label">التقييم</div></div>
              <div class="profile-stat"><div class="profile-stat-num">${coach.exp.replace(' سنة', '')}</div><div class="profile-stat-label">سنوات خبرة</div></div>
              <div class="profile-stat"><div class="profile-stat-num">${coach.transformations}</div><div class="profile-stat-label">متحول</div></div>
            </div>
            <a href="#register" class="btn btn-primary" style="margin-top:var(--space-md)">تواصل مع المدرب</a>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="grid-2">
          <div>
            <div class="reveal">
              <h2 class="section-title">عن المدرب</h2>
              <p>${coach.bio}</p>
              <p style="margin-top:var(--space-md)">عنده خبرة أكثر من ${coach.exp} في تدريب مختلف الفئات العمرية والمستويات. ساعد أكثر من ${coach.transformations} متدرب في تحقيق أهدافهم.</p>
            </div>
            <div class="reveal" style="margin-top:var(--space-2xl)">
              <h2 class="section-title">الشهادات</h2>
              <ul>${coach.certs.map(c => html`<li style="padding:0.5rem 0;color:var(--text-secondary)">✓ ${c}</li>`).join('')}</ul>
            </div>
            <div class="reveal" style="margin-top:var(--space-2xl)">
              <h2 class="section-title">التخصصات</h2>
              <div style="display:flex;flex-wrap:wrap;gap:var(--space-sm)">
                ${coach.specializations.map(s => html`<span class="badge badge-green">${s}</span>`).join('')}
              </div>
            </div>
          </div>
          <div>
            <div class="reveal-left">
              <h2 class="section-title">التقييمات</h2>
              ${coach.reviews.map(r => html`
                <div class="glass-card" style="margin-bottom:var(--space-md)">
                  <p style="font-style:italic;font-size:0.9rem">${r.text}</p>
                  <div style="margin-top:var(--space-sm);color:var(--text-muted);font-size:0.85rem">- ${r.author}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: GYMS
// ============================================
function renderGyms() {
  const gyms = [
    { id: 1, name: 'GYM ONE', location: 'القاهرة الجديدة', branches: '٣ فروع', members: '١٢٠٠+', facilities: '٦', coaches: '١٢' },
    { id: 2, name: 'IRON CLUB', location: 'مدينة نصر', branches: 'فرعان', members: '٨٠٠+', facilities: '٤', coaches: '٨' },
    { id: 3, name: 'FIT EGYPT', location: 'الشيخ زايد', branches: 'فرع واحد', members: '٥٠٠+', facilities: '٥', coaches: '٦' },
    { id: 4, name: 'POWER HOUSE', location: 'المعادي', branches: '٤ فروع', members: '٢٠٠٠+', facilities: '٨', coaches: '٢٠' },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">الصالات الرياضية</span>
        <h1 class="reveal">الصالات الشريكة</h1>
        <p class="reveal">صالات رياضية محترفة بتستخدم M3DL لإدارة تدريباتها.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="gyms-grid">
          ${gyms.map((g, i) => html`
            <div class="gym-card reveal" style="transition-delay:${i * 0.1}s">
              <div class="gym-card-logo">${g.name[0]}</div>
              <div class="gym-card-body">
                <div class="gym-card-name">${g.name}</div>
                <div class="gym-card-location">📍 ${g.location}</div>
                <div class="gym-card-stats">
                  <span>🏢 ${g.branches}</span>
                  <span>👥 ${g.members}</span>
                  <span>🏋️ ${g.coaches} مدرب</span>
                </div>
                <a href="#gym-profile/${g.id}" class="btn btn-ghost btn-sm">عرض الصالة</a>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="newsletter reveal" style="margin:0;">
          <h3>صالتك مش مسجلة؟</h3>
          <p>سجّل صالتك الرياضية في M3DL وابدأ في إدارة كل حاجة بذكاء.</p>
          <div style="margin-top:var(--space-lg)">
            <a href="#register" class="btn btn-primary btn-lg">سجّل صالتك الآن</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: SUPER OWNER GYMS
// ============================================
function renderSuperOwnerGyms() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">لوحة تحكم المالك العام</span>
        <h1 class="reveal">إدارة الصالات الرياضية</h1>
        <p class="reveal">منصة تحكم كاملة لمراقبة وإدارة جميع الصالات المسجلة في M3DL.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="sog-kpis-grid" id="sogKpis">
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">إجمالي الصالات</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">الصالات النشطة</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">الصالات المعلقة</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">إجمالي الإيرادات</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">إجمالي المدربين</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">مدربين متطوعين</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">مدربين صالات</div></div>
          <div class="sog-kpi-card skeleton"><div class="sog-kpi-value">...</div><div class="sog-kpi-label">إجمالي المتدربين</div></div>
        </div>

        <div class="sog-bulk-bar" id="sogBulkBar" style="display:none">
          <span class="sog-bulk-count" id="sogBulkCount">0</span>
          <button class="btn btn-sm btn-ghost" onclick="selectAllGyms()">تحديد الكل</button>
          <button class="btn btn-sm btn-ghost" onclick="clearBulkSelection()">إلغاء التحديد</button>
          <button class="btn btn-sm btn-secondary" onclick="bulkSuspendGyms()">تعليق</button>
          <button class="btn btn-sm btn-secondary" onclick="bulkReactivateGyms()">تفعيل</button>
        </div>

        <div class="sog-search-section reveal">
          <div class="sog-search-row">
            <input type="text" class="sog-search-input" id="sogSearch" placeholder="ابحث باسم الصالة، المالك، البريد، أو الهاتف..." />
            <select class="sog-filter-select" id="sogStatusFilter">
              <option value="">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">معلق</option>
            </select>
            <input type="text" class="sog-search-input sog-filter-sm" id="sogCityFilter" placeholder="المدينة" />
            <input type="text" class="sog-search-input sog-filter-sm" id="sogGovFilter" placeholder="المحافظة" />
            <input type="text" class="sog-search-input sog-filter-sm" id="sogOwnerFilter" placeholder="اسم المالك" />
            <button class="btn btn-primary" onclick="loadSuperOwnerGyms()">بحث</button>
          </div>
          <div class="sog-search-row">
            <div class="sog-sort-group">
              <label>ترتيب:</label>
              <select class="sog-filter-select" id="sogSortBy">
                <option value="createdAt">تاريخ الإنشاء</option>
                <option value="name">الاسم</option>
                <option value="revenue">الإيرادات</option>
                <option value="trainees">المتدربين</option>
                <option value="coaches">المدربين</option>
              </select>
              <select class="sog-filter-select" id="sogSortOrder">
                <option value="desc">الأحدث</option>
                <option value="asc">الأقدم</option>
              </select>
            </div>
          </div>
        </div>

        <div class="sog-gyms-grid" id="sogGymsGrid">
          <div class="sog-loading">جاري تحميل الصالات...</div>
        </div>

        <div class="sog-pagination" id="sogPagination"></div>
      </div>
    </section>
  `;
}

window.loadSuperOwnerGyms = async function(page = 1) {
  const grid = document.getElementById('sogGymsGrid');
  if (!grid) return;

  grid.innerHTML = '<div class="sog-loading">جاري تحميل الصالات...</div>';

  const search = document.getElementById('sogSearch')?.value || '';
  const status = document.getElementById('sogStatusFilter')?.value || '';
  const city = document.getElementById('sogCityFilter')?.value || '';
  const governorate = document.getElementById('sogGovFilter')?.value || '';
  const owner = document.getElementById('sogOwnerFilter')?.value || '';
  const sortBy = document.getElementById('sogSortBy')?.value || 'createdAt';
  const sortOrder = document.getElementById('sogSortOrder')?.value || 'desc';

  const params = new URLSearchParams({ page, limit: '20', sortBy, sortOrder });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (city) params.set('city', city);
  if (governorate) params.set('governorate', governorate);
  if (owner) params.set('owner', owner);

  try {
    const res = await fetch('http://localhost:5000/api/super-owner/gyms/list?' + params.toString(), {
      headers: { Authorization: 'Bearer ' + localStorage.getItem('m3dl_token') },
    });
    const json = await res.json();

    if (!json.success) {
      grid.innerHTML = '<div class="sog-empty">فشل تحميل الصالات</div>';
      return;
    }

    const gyms = json.data;
    if (!gyms || gyms.length === 0) {
      grid.innerHTML = '<div class="sog-empty">لا توجد صالات مطابقة للبحث</div>';
      return;
    }

    grid.innerHTML = gyms.map(g => {
      const statusClass = g.isActive ? 'active' : 'inactive';
      const statusText = g.isActive ? 'نشط' : 'معلق';
      const visText = g.websiteVisible !== false ? 'ظاهر' : 'مخفي';
      return '<div class="sog-gym-card" data-id="' + g.id + '">' +
        '<div class="sog-gym-check"><input type="checkbox" class="sog-checkbox" value="' + g.id + '" onchange="updateBulkBar()" /></div>' +
        '<div class="sog-gym-header">' +
          '<div class="sog-gym-avatar">' + (g.name ? g.name[0] : '?') + '</div>' +
          '<div class="sog-gym-info">' +
            '<div class="sog-gym-name">' + escapeHtml(g.name) + '</div>' +
            '<div class="sog-gym-owner">👤 ' + escapeHtml(g.owner?.name || '--') + '</div>' +
            (g.city ? '<div class="sog-gym-location">📍 ' + escapeHtml(g.city) + (g.governorate ? ' - ' + escapeHtml(g.governorate) : '') + '</div>' : '') +
          '</div>' +
          '<span class="sog-gym-status ' + statusClass + '">' + statusText + '</span>' +
        '</div>' +
        '<div class="sog-gym-stats">' +
          '<span>🏋️ ' + (g.coachCount || 0) + '</span>' +
          '<span>👥 ' + (g.traineeCount || 0) + '</span>' +
          '<span>💰 ' + (g.revenue || 0).toLocaleString() + '</span>' +
        '</div>' +
        '<div class="sog-gym-footer">' +
          '<span class="sog-gym-date">📅 ' + formatDate(g.createdAt) + '</span>' +
          '<div class="sog-gym-actions">' +
            '<a href="#gym-profile/' + g.id + '" class="btn btn-ghost btn-sm">عرض</a>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    const meta = json.meta;
    const pagination = document.getElementById('sogPagination');
    if (pagination && meta) {
      const totalPages = meta.pages || 1;
      pagination.innerHTML =
        '<button class="btn btn-sm ' + (meta.page <= 1 ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadSuperOwnerGyms(' + (meta.page - 1) + ')" ' + (meta.page <= 1 ? 'disabled' : '') + '>السابق</button>' +
        '<span class="sog-page-info">صفحة ' + meta.page + ' من ' + totalPages + ' (' + meta.total + ')</span>' +
        '<button class="btn btn-sm ' + (meta.page >= totalPages ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadSuperOwnerGyms(' + (meta.page + 1) + ')" ' + (meta.page >= totalPages ? 'disabled' : '') + '>التالي</button>';
    }

    if (page === 1) loadSuperOwnerKpis();
  } catch (err) {
    grid.innerHTML = '<div class="sog-empty">حدث خطأ في تحميل الصالات</div>';
  }
};

window.loadSuperOwnerKpis = async function() {
  const kpisContainer = document.getElementById('sogKpis');
  if (!kpisContainer) return;
  try {
    const res = await fetch('http://localhost:5000/api/super-owner/gyms/dashboard', {
      headers: { Authorization: 'Bearer ' + localStorage.getItem('m3dl_token') },
    });
    const json = await res.json();
    if (!json.success || !json.data?.kpis) return;
    const k = json.data.kpis;
    kpisContainer.innerHTML =
      '<div class="sog-kpi-card" onclick="filterByKpi(\'total\')"><div class="sog-kpi-value">' + k.totalGyms + '</div><div class="sog-kpi-label">إجمالي الصالات</div></div>' +
      '<div class="sog-kpi-card" onclick="filterByKpi(\'active\')"><div class="sog-kpi-value sog-kpi-green">' + k.activeGyms + '</div><div class="sog-kpi-label">الصالات النشطة</div></div>' +
      '<div class="sog-kpi-card" onclick="filterByKpi(\'inactive\')"><div class="sog-kpi-value sog-kpi-red">' + k.suspendedGyms + '</div><div class="sog-kpi-label">الصالات المعلقة</div></div>' +
      '<div class="sog-kpi-card"><div class="sog-kpi-value">💰 ' + (k.totalRevenue || 0).toLocaleString() + '</div><div class="sog-kpi-label">إجمالي الإيرادات</div></div>' +
      '<div class="sog-kpi-card"><div class="sog-kpi-value">' + k.totalCoaches + '</div><div class="sog-kpi-label">إجمالي المدربين</div></div>' +
      '<div class="sog-kpi-card"><div class="sog-kpi-value">' + k.volunteerCoaches + '</div><div class="sog-kpi-label">مدربين متطوعين</div></div>' +
      '<div class="sog-kpi-card"><div class="sog-kpi-value">' + k.gymCoaches + '</div><div class="sog-kpi-label">مدربين صالات</div></div>' +
      '<div class="sog-kpi-card"><div class="sog-kpi-value">' + k.totalTrainees + '</div><div class="sog-kpi-label">إجمالي المتدربين</div></div>';
  } catch (err) {}
};

window.filterByKpi = function(filter) {
  const sf = document.getElementById('sogStatusFilter');
  if (sf) sf.value = filter === 'total' ? '' : filter;
  loadSuperOwnerGyms();
};

window.updateBulkBar = function() {
  const checked = document.querySelectorAll('.sog-checkbox:checked');
  const bar = document.getElementById('sogBulkBar');
  const count = document.getElementById('sogBulkCount');
  if (checked.length > 0) {
    bar.style.display = 'flex';
    count.textContent = checked.length + ' صالة محددة';
  } else {
    bar.style.display = 'none';
  }
};

window.selectAllGyms = function() {
  document.querySelectorAll('.sog-checkbox').forEach(c => c.checked = true);
  updateBulkBar();
};

window.clearBulkSelection = function() {
  document.querySelectorAll('.sog-checkbox').forEach(c => c.checked = false);
  updateBulkBar();
};

window.bulkSuspendGyms = async function() {
  const ids = Array.from(document.querySelectorAll('.sog-checkbox:checked')).map(c => c.value);
  if (ids.length === 0) return;
  try {
    await fetch('http://localhost:5000/api/super-owner/gyms/bulk/suspend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('m3dl_token') },
      body: JSON.stringify({ ids }),
    });
    clearBulkSelection();
    loadSuperOwnerGyms();
  } catch (err) {}
};

window.bulkReactivateGyms = async function() {
  const ids = Array.from(document.querySelectorAll('.sog-checkbox:checked')).map(c => c.value);
  if (ids.length === 0) return;
  try {
    await fetch('http://localhost:5000/api/super-owner/gyms/bulk/reactivate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('m3dl_token') },
      body: JSON.stringify({ ids }),
    });
    clearBulkSelection();
    loadSuperOwnerGyms();
  } catch (err) {}
};

window.addEventListener('load', () => {
  if (window.location.hash.includes('super-owner-gyms')) {
    setTimeout(() => { loadSuperOwnerGyms(); }, 100);
  }
});

// ============================================
// PAGE: GYM PROFILE
// ============================================
function renderGymProfile(id) {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">الصالة</span>
        <h1 class="reveal">GYM ONE</h1>
        <p class="reveal">القاهرة الجديدة | ٣ فروع | ١٢٠٠+ عضو</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="grid-2">
          <div class="reveal">
            <h2 class="section-title">عن الصالة</h2>
            <p>GYM ONE من أكبر الصالات الرياضية في القاهرة الجديدة. بتقدم أحدث الأجهزة والمدربين المعتمدين.</p>
            <ul style="margin-top:var(--space-lg)">
              <li style="padding:0.5rem 0;color:var(--text-secondary)">✓ أحدث أجهزة الكارديو والأوزان</li>
              <li style="padding:0.5rem 0;color:var(--text-secondary)">✓ مدربين معتمدين دولياً</li>
              <li style="padding:0.5rem 0;color:var(--text-secondary)">✓ منطقة كروس فيت</li>
              <li style="padding:0.5rem 0;color:var(--text-secondary)">✓ سبا وجاكوزي</li>
            </ul>
          </div>
          <div class="reveal-left">
            <h2 class="section-title">المدربون المتاحون</h2>
            <div class="glass-card" style="margin-bottom:var(--space-md);padding:var(--space-md)">
              <div style="display:flex;align-items:center;gap:var(--space-md)">
                <div class="coach-avatar-placeholder" style="width:44px;height:44px;font-size:1.1rem">أ</div>
                <div><div style="font-weight:600">أحمد عبد الله</div><div style="font-size:0.85rem;color:var(--text-muted)">مدرب كمال أجسام</div></div>
              </div>
            </div>
            <div class="glass-card" style="margin-bottom:var(--space-md);padding:var(--space-md)">
              <div style="display:flex;align-items:center;gap:var(--space-md)">
                <div class="coach-avatar-placeholder" style="width:44px;height:44px;font-size:1.1rem">م</div>
                <div><div style="font-weight:600">محمود عادل</div><div style="font-size:0.85rem;color:var(--text-muted)">مدرب قوة</div></div>
              </div>
            </div>
            <a href="#register" class="btn btn-primary" style="width:100%;margin-top:var(--space-md)">طلب انضمام للصالة</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: PRICING
// ============================================
function renderPricing() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">الباقات</span>
        <h1 class="reveal">اختار الباقة اللي تناسبك</h1>
        <p class="reveal">ابدأ مجاناً ورقّي خطتك لما تحتاج مميزات أكتر.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="pricing-toggle reveal">
          <span class="toggle-label monthly active" id="monthlyLabel">شهري</span>
          <div class="toggle-switch" id="pricingToggle"></div>
          <span class="toggle-label yearly" id="yearlyLabel">سنوي</span>
        </div>
        <div class="pricing-grid">
          ${[
            { name: 'متدرب', desc: 'كل اللي محتاجه عشان تبدأ رحلتك الرياضية.', monthly: '١٩٩', yearly: '١٩٩٠', features: ['برنامج تمارين مخصص', 'نظام غذائي أسبوعي', 'تسجيل تلقائي للتمارين', 'تايمر راحة ذكي', 'تذكيرات يومية', 'شات مع المدرب', 'تقارير تقدم أسبوعية', 'لوحة المتصدرين'], cta: 'ابدأ مجاناً', link: '#register' },
            { name: 'مدرب', desc: 'أدوات احترافية لإدارة متدربيك.', monthly: '٣٩٩', yearly: '٣٩٩٠', featured: true, features: ['كل مميزات المتدرب', 'إدارة حتى ٥٠ متدرب', 'تصميم برامج تمارين', 'تصميم خطط تغذية', 'تقارير أداء متقدمة', 'تطبيق مخصص للمدرب', 'تقييمات المتدربين', 'نظام مدفوعات منظم', 'بروفايل احترافي'], cta: 'انضم كمدرب', link: '#register' },
            { name: 'صاحب صالة', desc: 'حل متكامل لإدارة صالتك الرياضية.', monthly: '٥٩٩', yearly: '٥٩٩٠', features: ['كل مميزات المدرب', 'إدارة غير محدودة للمدربين', 'إدارة غير محدودة للمتدربين', 'تقارير إيرادات مالية', 'إحصائيات الصالة', 'لوحة تحكم شاملة', 'إدارة المعدات', 'تطبيق مخصص للمالك', 'دعم فني ٢٤ ساعة'], cta: 'طلب عرض توضيحي', link: '#contact' },
          ].map((p, i) => html`
            <div class="pricing-card ${p.featured ? 'featured' : ''} reveal" style="transition-delay:${i * 0.1}s">
              ${p.featured ? '<div class="pricing-badge">الأكثر طلباً</div>' : ''}
              <div class="pricing-name">${p.name}</div>
              <div class="pricing-desc">${p.desc}</div>
              <div class="pricing-amount">
                <span class="price price-monthly">${p.monthly}</span>
                <span class="price price-yearly" style="display:none">${p.yearly}</span>
                <span class="period"> ج.م / <span class="period-monthly">شهر</span><span class="period-yearly" style="display:none">سنة</span></span>
              </div>
              <ul class="pricing-features">
                ${p.features.map(f => html`<li>${f}</li>`).join('')}
              </ul>
              <a href="${p.link}" class="btn ${p.featured ? 'btn-primary' : 'btn-ghost'}" style="width:100%">${p.cta}</a>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: DOWNLOAD
// ============================================
function renderDownload() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">تحميل التطبيق</span>
        <h1 class="reveal">حمّل M3DL الآن</h1>
        <p class="reveal">أحدث إصدار مع كل المميزات الجديدة. ابدأ رحلتك الرياضية النهاردة.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="download-options">
          <div class="download-card reveal">
            <div class="download-icon">📱</div>
            <h3>Android APK</h3>
            <div class="version">الإصدار v2.4.0</div>
            <p>حمّل التطبيق مباشرة لأجهزة الأندرويد.</p>
            <div class="version" style="margin-top:var(--space-sm)">🟢 أندرويد ٨.٠ فأحدث</div>
            <a href="#" class="btn btn-primary">تحميل APK</a>
            <div class="note" style="margin-top:var(--space-md)">حجم الملف: ٤٥ ميجابايت</div>
          </div>
          <div class="download-card reveal" style="transition-delay:0.1s">
            <div class="download-icon">🛍️</div>
            <h3>Google Play</h3>
            <div class="version">قريباً</div>
            <p>قريباً على متجر Google Play.</p>
            <button class="btn btn-secondary" disabled style="opacity:0.5;cursor:not-allowed">قريباً</button>
          </div>
          <div class="download-card reveal" style="transition-delay:0.2s">
            <div class="download-icon">🍎</div>
            <h3>App Store</h3>
            <div class="version">قريباً</div>
            <p>نسخة iPhone قيد التطوير.</p>
            <button class="btn btn-secondary" disabled style="opacity:0.5;cursor:not-allowed">قريباً</button>
          </div>
        </div>
        <div class="download-info reveal" style="margin-top:var(--space-2xl)">
          <h3>ملاحظات الإصدار v2.4.0</h3>
          <div class="glass-card" style="text-align:right;margin-top:var(--space-lg)">
            <ul style="padding-right:var(--space-lg)">
              <li style="list-style:disc;color:var(--text-secondary);margin-bottom:0.5rem">واجهة مستخدم محسّنة بالكامل</li>
              <li style="list-style:disc;color:var(--text-secondary);margin-bottom:0.5rem">إضافة تايمر الراحة الذكي</li>
              <li style="list-style:disc;color:var(--text-secondary);margin-bottom:0.5rem">تحسين أداء تسجيل التمارين</li>
              <li style="list-style:disc;color:var(--text-secondary);margin-bottom:0.5rem">دعم كامل للغة العربية</li>
              <li style="list-style:disc;color:var(--text-secondary);margin-bottom:0.5rem">إضافة خاصية عرض التمارين بالفيديو</li>
            </ul>
            <div style="margin-top:var(--space-md);color:var(--text-muted);font-size:0.85rem">
              <p>متطلبات النظام: أندرويد ٨.٠ فأحدث | ذاكرة ٣ جيجابايت فأكثر</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: FAQ
// ============================================
function renderFaq() {
  const faqs = [
    { q: 'أقدر أستخدم M3DL من غير مدرب؟', a: 'أكيد. التطبيق شغال بالكامل من غير مدرب. تقدر تسجل تمارينك وتتابع أكلك بنفسك. لكن مع مدرب النتائج أسرع.' },
    { q: 'أقدر أضيف مدرب بعد ما أبدأ؟', a: 'أي وقت. تقدر تتصفح المدربين وتبعت طلب مدرب من جوة التطبيق.' },
    { q: 'هل التطبيق يشتغل من غير نت؟', a: 'حالياً بيحتاج نت. لكن بنشتغل على خاصية أوفلاين في الإصدارات الجاية.' },
    { q: 'هل هيكون في دعم لـ iPhone؟', a: 'قريباً جداً. الفريق شغال على نسخة iOS.' },
    { q: 'التذكيرات بتشتغل إزاي؟', a: 'التطبيق بيبعتلك تذكيرات للتمارين والأكل والمكملات. تقدر تظبط مواعيدها بنفسك.' },
    { q: 'بياناتي الشخصية آمنة؟', a: 'نعم. كل البيانات مشفرة ومخزنة بشكل آمن. مش بنشارك بياناتك مع أي طرف تالت.' },
    { q: 'أقدر ألغي الاشتراك في أي وقت؟', a: 'أكيد. تقدر تلغي في أي وقت بدون مصاريف إضافية.' },
    { q: 'أقدر أجرب قبل ما أشتري؟', a: 'أكيد. أول أسبوع مجاني بالكامل.' },
    { q: 'التطبيق متاح في كل الدول العربية؟', a: 'حالياً متاح في مصر والشرق الأوسط. قريباً في باقي الدول.' },
    { q: 'كيف أتواصل مع الدعم الفني؟', a: 'من صفحة اتصل بنا، أو عبر الإيميل، أو صفحات السوشيال ميديا.' },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">الأسئلة الشائعة</span>
        <h1 class="reveal">إيه اللي عايز تعرفه؟</h1>
        <div class="faq-search reveal">
          <input type="text" id="faqSearch" placeholder="ابحث عن سؤال..." oninput="filterFaq(this.value)" />
        </div>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow">
        <div class="faq-list" id="faqList">
          ${faqs.map((f, i) => html`
            <div class="faq-item" data-search="${f.q} ${f.a}">
              <button class="faq-question" onclick="toggleFaq(this)" aria-expanded="false">
                ${f.q}
                <span class="icon">+</span>
              </button>
              <div class="faq-answer"><p>${f.a}</p></div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: UPDATES
// ============================================
function renderUpdates() {
  const updates = [
    { version: 'v2.4.0', date: '١٥ يونيو ٢٠٢٦', features: ['واجهة مستخدم محسّنة بالكامل', 'تايمر الراحة الذكي', 'عرض التمارين بالفيديو'], improvements: ['أداء أسرع في تسجيل التمارين', 'تحسين شاشة التقارير'], fixes: ['إصلاح مشكلة تزامن البيانات', 'إصلاح مشكلة الإشعارات'] },
    { version: 'v2.3.0', date: '١ مايو ٢٠٢٦', features: ['نظام التحميل التدريجي', 'لوحة المتصدرين'], improvements: ['تحسين شاشة النظام الغذائي', 'إضافة رسوم بيانية'], fixes: ['إصلاح مشكلة تسجيل الخروج'] },
    { version: 'v2.2.0', date: '١٥ مارس ٢٠٢٦', features: ['دعم كامل للغة العربية', 'شات مع المدرب'], improvements: ['تحسين أداء التطبيق'], fixes: ['إصلاح مشاكل واجهة المستخدم'] },
  ];

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">التحديثات</span>
        <h1 class="reveal">آخر تحديثات M3DL</h1>
        <p class="reveal">تابع كل جديد في التطبيق.</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow">
        ${updates.map((u, i) => html`
          <div class="update-card reveal" style="transition-delay:${i * 0.1}s">
            <div class="update-header">
              <div class="update-version">${u.version}</div>
              <div class="update-date">${u.date}</div>
            </div>
            ${u.features.length ? html`
              <div class="update-section">
                <h4>✨ ميزات جديدة</h4>
                <ul>${u.features.map(f => html`<li>${f}</li>`).join('')}</ul>
              </div>
            ` : ''}
            ${u.improvements.length ? html`
              <div class="update-section">
                <h4>🔧 تحسينات</h4>
                <ul>${u.improvements.map(f => html`<li>${f}</li>`).join('')}</ul>
              </div>
            ` : ''}
            ${u.fixes.length ? html`
              <div class="update-section">
                <h4>🐛 إصلاحات</h4>
                <ul>${u.fixes.map(f => html`<li>${f}</li>`).join('')}</ul>
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

// ============================================
// PAGE: ABOUT
// ============================================
function renderAbout() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">قصتنا</span>
        <h1 class="reveal">عن M3DL</h1>
        <p class="reveal">منصة واحدة تجمع المتدرب، المدرب، وصاحب الصالة في تجربة رياضية متكاملة.</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow page-content">
        <div class="reveal">
          <h2>قصة M3DL</h2>
          <p>بدأت فكرة M3DL من مشكلة حقيقية: في الشرق الأوسط، مفيش منصة واحدة بتجمع المتدربين والمدربين وأصحاب الصالات بشكل احترافي. كل واحد شغال لوحده، والمتدرب هو اللي بيدفع الثمن.</p>
          <p>لقينا ناس بتتمرن سنين من غير تطور حقيقي. مدربين عظماء مش قادرين يوصلوا لكل الناس. وصالات رياضية بتشتغل بنظام قديم من غير تحليلات ولا تقارير.</p>
          <p>قررنا نعمل حاجة مختلفة. منصة ذكية تخلي كل حاجة في مكان واحد: التمرين، الأكل، المتابعة، التقارير، الدفع.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>رؤيتنا</h2>
          <p>نكون المنصة الأولى في الشرق الأوسط والعالم العربي للتدريب واللياقة البدنية. نخلي كل شخص عنده إمكانية الوصول لمدرب محترف ونظام تدريب متكامل.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>رسالتنا</h2>
          <p>نبني جيلاً واعياً باللياقة البدنية من خلال توفير أدوات ذكية تسهل الوصول للمدربين المحترفين، وتنظيم التمارين والتغذية، وتحقيق نتائج حقيقية.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>القيم</h2>
          <ul>
            <li><strong>الشفافية:</strong> كل حاجة واضحة - التمارين، التغذية، التطور، الدفع.</li>
            <li><strong>الاحترافية:</strong> بنشتغل مع مدربين معتمدين وبنتائج مثبتة.</li>
            <li><strong>المجتمع:</strong> بنبني مجتمع رياضي متكامل مش مجرد تطبيق.</li>
            <li><strong>الاستمرارية:</strong> مش هنخليك توقف. التذكيرات والتحفيز جزء من تجربتك.</li>
          </ul>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: CONTACT
// ============================================
function renderContact() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">تواصل معنا</span>
        <h1 class="reveal">دلوقتي تقدر تكلمنا</h1>
        <p class="reveal">فريق M3DL موجود عشان يساعدك.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="contact-grid">
          <div class="contact-info reveal">
            <h3>معلومات التواصل</h3>
            <p>تقدر تتواصل معانا بأي طريقة.</p>
            <div class="contact-item"><div class="contact-item-icon">📧</div><div><div class="contact-item-label">البريد الإلكتروني</div><div class="contact-item-text">support@m3dl.com</div></div></div>
            <div class="contact-item"><div class="contact-item-icon">💬</div><div><div class="contact-item-label">واتساب</div><div class="contact-item-text">+20 100 000 0000</div></div></div>
            <div class="contact-item"><div class="contact-item-icon">📘</div><div><div class="contact-item-label">فيسبوك</div><div class="contact-item-text">/M3DL.app</div></div></div>
            <div class="contact-item"><div class="contact-item-icon">📸</div><div><div class="contact-item-label">انستغرام</div><div class="contact-item-text">@m3dl.app</div></div></div>
            <div class="contact-item"><div class="contact-item-icon">📍</div><div><div class="contact-item-label">الموقع</div><div class="contact-item-text">القاهرة، مصر</div></div></div>
          </div>
          <div class="reveal-left">
            <h3>أرسل لنا رسالة</h3>
            <form class="contact-form" onsubmit="event.preventDefault(); alert('تم إرسال رسالتك! سنتواصل معك قريباً.'); this.reset();">
              <div class="form-group"><label>الاسم</label><input type="text" placeholder="اسمك" required /></div>
              <div class="form-group"><label>البريد الإلكتروني</label><input type="email" placeholder="بريدك" required /></div>
              <div class="form-group"><label>الموضوع</label>
                <select><option>استفسار عام</option><option>دعم فني</option><option>انضمام كمدرب</option><option>استفسار صالة</option><option>اقتراح</option></select>
              </div>
              <div class="form-group"><label>الرسالة</label><textarea placeholder="رسالتك..." required></textarea></div>
              <button type="submit" class="btn btn-primary" style="width:100%">إرسال</button>
            </form>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: REGISTER
// ============================================
function renderRegister() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">إنشاء حساب</span>
        <h1 class="reveal">أنشئ حسابك مجاناً</h1>
        <p class="reveal">اختر دورك وابدأ رحلتك مع M3DL.</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow">
        <div class="register-card reveal">
          <div class="register-role-selector" id="registerRoleSelector">
            <button class="role-tab active" data-role="trainee" onclick="selectRegisterRole('trainee')">متدرب</button>
            <button class="role-tab" data-role="coach" onclick="selectRegisterRole('coach')">مدرب</button>
            <button class="role-tab" data-role="owner" onclick="selectRegisterRole('owner')">صاحب صالة</button>
          </div>
          <form id="registerForm" onsubmit="handleRegister(event)">
            <div class="form-group">
              <label>الاسم الكامل</label>
              <input type="text" id="regName" placeholder="الاسم كما تريده في التطبيق" required />
            </div>
            <div class="form-group">
              <label>البريد الإلكتروني</label>
              <input type="email" id="regEmail" placeholder="بريدك الإلكتروني" required />
            </div>
            <div class="form-group">
              <label>كلمة السر</label>
              <input type="password" id="regPassword" placeholder="٦ أحرف أو أكثر" minlength="6" required />
            </div>
            <div class="form-group">
              <label>كود الدعوة (اختياري)</label>
              <input type="text" id="regPromo" placeholder="أدخل كود الدعوة إن وجد" />
              <small style="color:var(--text-muted);font-size:0.8rem">إذا كان عندك كود خصم أو دعوة من مدرب</small>
            </div>
            <input type="hidden" id="regRole" value="trainee" />
            <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:var(--space-md)" id="registerBtn">
              إنشاء الحساب
            </button>
          </form>
          <div style="text-align:center;margin-top:var(--space-lg);font-size:0.9rem;color:var(--text-secondary)">
            عندك حساب؟ <a href="#" style="color:var(--m3dl-primary)">تسجيل الدخول</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: ACCOUNT CENTER
// ============================================
function renderAccount() {
  if (!state.user) {
    return html`
      <section class="page-header">
        <div class="container">
          <h1 class="reveal">حسابي</h1>
          <p class="reveal">يرجى تسجيل الدخول أولاً.</p>
          <a href="#register" class="btn btn-primary btn-lg" style="margin-top:var(--space-lg)">إنشاء حساب</a>
        </div>
      </section>
    `;
  }

  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">حسابي</span>
        <h1 class="reveal">مرحباً، ${state.user.name}</h1>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="account-cards-grid">
          <div class="account-card reveal">
            <div class="account-card-icon">💳</div>
            <h3>حالة الاشتراك</h3>
            <div class="account-card-status" id="subStatus">جاري التحميل...</div>
          </div>
          <div class="account-card reveal" style="transition-delay:0.1s">
            <div class="account-card-icon">✅</div>
            <h3>حالة التحقق</h3>
            <div class="account-card-status" id="verifyStatus">${state.user.isEmailVerified ? '✅ تم التحقق' : '⏳ لم يتم التحقق'}</div>
          </div>
          <div class="account-card reveal" style="transition-delay:0.2s">
            <div class="account-card-icon">📱</div>
            <h3>إصدار التطبيق</h3>
            <div class="account-card-status">الإصدار الحالي: v2.4.0<br />آخر إصدار: v2.4.0</div>
          </div>
          <div class="account-card reveal" style="transition-delay:0.3s">
            <div class="account-card-icon">👤</div>
            <h3>الدور</h3>
            <div class="account-card-status">${state.user.role === 'trainee' ? 'متدرب' : state.user.role === 'coach' ? 'مدرب' : 'صاحب صالة'}</div>
          </div>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl);text-align:center">
          <p style="margin-bottom:var(--space-md)">كل التفاصيل والتحكم الكامل في حسابك من داخل التطبيق.</p>
          <a href="#download" class="btn btn-primary">فتح التطبيق</a>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: DEMO
// ============================================
function renderDemo() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">تجربة تفاعلية</span>
        <h1 class="reveal">جرب M3DL بنفسك</h1>
        <p class="reveal">اختر دورك واستكشف التطبيق بدون تحميل.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="role-tabs reveal">
          <button class="role-tab active" onclick="switchDemo('trainee', this)">متدرب</button>
          <button class="role-tab" onclick="switchDemo('coach', this)">مدرب</button>
          <button class="role-tab" onclick="switchDemo('owner', this)">صاحب صالة</button>
        </div>
        <div class="demo-container reveal" id="demoContainer">
          <div class="demo-mockup">
            <div class="demo-mockup-header">
              <div class="demo-mockup-dots"><span></span><span></span><span></span></div>
              <div class="demo-mockup-title">M3DL - <span id="demoRoleTitle">المتدرب</span></div>
            </div>
            <div class="demo-mockup-body" id="demoBody">
              ${renderDemoTrainee()}
            </div>
          </div>
        </div>
        <div class="reveal" style="text-align:center;margin-top:var(--space-2xl)">
          <p style="margin-bottom:var(--space-md)">عجبك؟ حمّل التطبيق وابدأ رحلتك الحقيقية.</p>
          <a href="#download" class="btn btn-primary btn-lg">حمّل M3DL الآن</a>
        </div>
      </div>
    </section>
  `;
}

function renderDemoTrainee() {
  return html`
    <div class="demo-tabs">
      <button class="demo-tab active" onclick="switchDemoTab('home', this)">الرئيسية</button>
      <button class="demo-tab" onclick="switchDemoTab('workout', this)">التمرين</button>
      <button class="demo-tab" onclick="switchDemoTab('diet', this)">التغذية</button>
      <button class="demo-tab" onclick="switchDemoTab('progress', this)">التقدم</button>
    </div>
    <div class="demo-content" id="demoContent">
      <div class="demo-home">
        <div class="demo-greeting">صباح الخير! ☀️</div>
        <div class="demo-cards">
          <div class="demo-card"><div class="demo-card-label">تمرين اليوم</div><div class="demo-card-value">صدر - ٤ تمارين</div><div class="demo-card-sub">الساعة ٨:٣٠ م</div></div>
          <div class="demo-card"><div class="demo-card-label">السعرات</div><div class="demo-card-value">١٬٨٥٠ / ٢٬١٠٠</div><div class="demo-card-sub">٨٨٪ مكتمل</div></div>
          <div class="demo-card"><div class="demo-card-label">البروتين</div><div class="demo-card-value">١٢٠ / ١٥٠ جم</div><div class="demo-card-sub">٨٠٪ مكتمل</div></div>
          <div class="demo-card"><div class="demo-card-label">التزام الأسبوع</div><div class="demo-card-value">٤ / ٥ أيام</div><div class="demo-card-sub">🔥 استمر!</div></div>
        </div>
        <div class="demo-section-title">آخر التمارين</div>
        <div class="demo-exercise-list">
          <div class="demo-exercise"><span>بنش برس</span><span>٨٠ كجم × ١٠</span></div>
          <div class="demo-exercise"><span>دامبل فلاي</span><span>٢٠ كجم × ١٢</span></div>
          <div class="demo-exercise"><span>كابل كروس</span><span>١٥ كجم × ١٢</span></div>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// PAGE: PRIVACY
// ============================================
function renderPrivacy() {
  return html`
    <section class="page-header">
      <div class="container">
        <h1 class="reveal">سياسة الخصوصية</h1>
        <p class="reveal">آخر تحديث: يونيو ٢٠٢٦</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow page-content">
        <div class="reveal">
          <h2>مقدمة</h2>
          <p>نحن في M3DL نلتزم بحماية خصوصيتك وبياناتك الشخصية. توضح سياسة الخصوصية هذه كيفية جمع واستخدام وحماية معلوماتك.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>المعلومات التي نجمعها</h2>
          <ul>
            <li>معلومات الحساب: الاسم، البريد الإلكتروني، رقم الهاتف</li>
            <li>معلومات اللياقة: الوزن، الطول، القياسات، الأهداف</li>
            <li>معلومات التمرين: سجل التمارين، الأوزان، التكرارات</li>
            <li>معلومات التغذية: سجل الوجبات، السعرات، الماكروز</li>
            <li>معلومات الدفع: عبر بوابات دفع آمنة (لا نخزن بيانات البطاقة)</li>
          </ul>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>كيف نستخدم معلوماتك</h2>
          <ul>
            <li>تقديم خدمات التطبيق وتحسينها</li>
            <li>تمكين المدرب من متابعة تقدمك</li>
            <li>إرسال تذكيرات التمرين والتغذية</li>
            <li>تحليل أدائك وتقديم تقارير</li>
          </ul>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>مشاركة المعلومات</h2>
          <p>نحن لا نبيع أو نشارك معلوماتك الشخصية مع أطراف ثالثة، باستثناء مدربك الشخصي ومزودي الخدمة الأساسيين.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>اتصل بنا</h2>
          <p>للاستفسار: support@m3dl.com</p>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: TERMS
// ============================================
function renderTerms() {
  return html`
    <section class="page-header">
      <div class="container">
        <h1 class="reveal">شروط الاستخدام</h1>
        <p class="reveal">آخر تحديث: يونيو ٢٠٢٦</p>
      </div>
    </section>
    <section class="section">
      <div class="container-narrow page-content">
        <div class="reveal">
          <h2>قبول الشروط</h2>
          <p>باستخدامك لـ M3DL، فإنك توافق على هذه الشروط والأحكام.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>وصف الخدمة</h2>
          <p>M3DL هي منصة رقمية تربط المتدربين بالمدربين وأصحاب الصالات الرياضية.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>حساب المستخدم</h2>
          <p>أنت مسؤول عن الحفاظ على سرية معلومات حسابك.</p>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>الاشتراكات والمدفوعات</h2>
          <ul>
            <li>الأسعار بالجنيه المصري</li>
            <li>الاشتراكات تتجدد تلقائياً</li>
            <li>يمكنك الإلغاء في أي وقت</li>
            <li>أول أسبوع مجاني</li>
          </ul>
        </div>
        <div class="reveal" style="margin-top:var(--space-2xl)">
          <h2>إخلاء مسؤولية</h2>
          <p>M3DL تقدم محتوى توجيهياً فقط. ننصح باستشارة طبيب قبل البدء في أي برنامج رياضي.</p>
        </div>
      </div>
    </section>
  `;
}

// ============================================
// PAGE: OWNER FINANCIAL (Sprint 17.5 + 17.6)
// ============================================
function renderOwnerFinancial() {
  return html`
    <section class="page-header">
      <div class="container">
        <span class="section-label reveal">المالية</span>
        <h1 class="reveal">التقارير المالية</h1>
        <p class="reveal">إيرادات الصالة، العمولات، والاشتراكات.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <!-- Date Range Filter -->
        <div class="of-date-range" id="ofDateRange">
          <div class="of-date-presets">
            <button class="of-date-btn active" data-range="thisMonth" onclick="setDateRange('thisMonth', this)">هذا الشهر</button>
            <button class="of-date-btn" data-range="today" onclick="setDateRange('today', this)">اليوم</button>
            <button class="of-date-btn" data-range="last7" onclick="setDateRange('last7', this)">آخر 7 أيام</button>
            <button class="of-date-btn" data-range="lastMonth" onclick="setDateRange('lastMonth', this)">الشهر الماضي</button>
            <button class="of-date-btn" data-range="quarter" onclick="setDateRange('quarter', this)">الربع الحالي</button>
            <button class="of-date-btn" data-range="thisYear" onclick="setDateRange('thisYear', this)">هذه السنة</button>
          </div>
          <div class="of-date-custom">
            <input type="date" class="of-date-input" id="ofDateFrom" />
            <span class="of-date-sep">إلى</span>
            <input type="date" class="of-date-input" id="ofDateTo" />
            <button class="btn btn-sm btn-primary" onclick="applyCustomDateRange()">تطبيق</button>
          </div>
        </div>

        <!-- A) Monthly Summary -->
        <div class="of-kpis-grid" id="ofKpis">
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">إيرادات الفترة</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">صافي الربح</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">حصة المنصة</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">حصة المدربين</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">مصروفات الفترة</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">رسوم الاشتراك</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">إجمالي الإيرادات</div></div>
          <div class="of-kpi-card skeleton"><div class="of-kpi-value">...</div><div class="of-kpi-label">مدفوعات معلقة</div></div>
        </div>

        <!-- B) Charts Row -->
        <div class="of-charts-row">
          <div class="of-chart-card">
            <h3 class="of-chart-title">الإيرادات الشهرية</h3>
            <canvas id="ofLineChart" class="of-chart-canvas"></canvas>
          </div>
          <div class="of-chart-card">
            <h3 class="of-chart-title">مصادر الإيرادات</h3>
            <canvas id="ofDoughnutChart" class="of-chart-canvas"></canvas>
          </div>
        </div>
        <div class="of-charts-row">
          <div class="of-chart-card of-chart-card-full">
            <h3 class="of-chart-title">الإيرادات vs المصروفات</h3>
            <canvas id="ofStackedChart" class="of-chart-canvas"></canvas>
          </div>
        </div>

        <!-- B) Revenue Breakdown -->
        <div class="of-section">
          <h2 class="of-section-title">توزيع الإيرادات</h2>
          <div class="of-breakdown-grid" id="ofBreakdown">
            <div class="of-breakdown-card skeleton"><div class="of-breakdown-value">...</div><div class="of-breakdown-label">اشتراكات الصالة</div></div>
            <div class="of-breakdown-card skeleton"><div class="of-breakdown-value">...</div><div class="of-breakdown-label">الخدمات الرقمية</div></div>
            <div class="of-breakdown-card skeleton"><div class="of-breakdown-value">...</div><div class="of-breakdown-label">إيرادات أخرى</div></div>
            <div class="of-breakdown-card skeleton"><div class="of-breakdown-value">...</div><div class="of-breakdown-label">أرباح المدربين</div></div>
            <div class="of-breakdown-card skeleton"><div class="of-breakdown-value">...</div><div class="of-breakdown-label">أرباح المنصة</div></div>
          </div>
        </div>

        <!-- C) Transactions -->
        <div class="of-section">
          <h2 class="of-section-title">المعاملات المالية</h2>
          <div class="of-search-bar">
            <input type="text" class="of-search-input" id="ofSearch" placeholder="ابحث عن معاملة..." />
            <select class="of-filter-select" id="ofCategoryFilter">
              <option value="">كل الفئات</option>
              <option value="gym_membership">اشتراكات الصالة</option>
              <option value="digital_service">خدمات رقمية</option>
              <option value="other">أخرى</option>
            </select>
            <button class="btn btn-primary btn-sm" onclick="loadOwnerFinancialTransactions()">بحث</button>
            <button class="btn btn-ghost btn-sm" onclick="loadOwnerFinancialDashboard()">إعادة تحميل</button>
          </div>
          <div class="of-table-container" id="ofTransactions">
            <div class="of-loading">جاري تحميل المعاملات...</div>
          </div>
          <div class="of-pagination" id="ofPagination"></div>
        </div>

        <!-- E) Subscription Fee -->
        <div class="of-section">
          <h2 class="of-section-title">رسوم الاشتراك الشهري</h2>
          <div class="of-subscription-card" id="ofSubscription">
            <div class="of-loading">جاري التحميل...</div>
          </div>
        </div>
      </div>
    </section>
  `;
}

// Load Owner Financial Dashboard data
window.loadOwnerFinancialDashboard = async function() {
  const kpisContainer = document.getElementById('ofKpis');
  const breakdownContainer = document.getElementById('ofBreakdown');
  const trendContainer = document.getElementById('ofTrend');
  const subContainer = document.getElementById('ofSubscription');

  if (!kpisContainer) return;

  try {
    const res = await API.getOwnerFinancialDashboard();
    if (!res.success || !res.data) return;
    const d = res.data;

    // KPIs
    kpisContainer.innerHTML =
      '<div class="of-kpi-card"><div class="of-kpi-value">' + formatCurrency(d.monthlyRevenue) + '</div><div class="of-kpi-label">إيرادات هذا الشهر</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value of-kpi-green">' + formatCurrency(d.ownerRevenue) + '</div><div class="of-kpi-label">حصتك (Net)</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value">' + formatCurrency(d.platformRevenue) + '</div><div class="of-kpi-label">حصة المنصة</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value">' + formatCurrency(d.coachRevenue) + '</div><div class="of-kpi-label">حصة المدربين</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value">' + formatCurrency(d.subscriptionFee.monthlyFee) + '</div><div class="of-kpi-label">رسوم الاشتراك الشهري</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value of-kpi-green">' + formatCurrency(d.ownerRevenue) + '</div><div class="of-kpi-label">المبلغ الصافي المدفوع</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value">' + formatCurrency(d.lifetimeRevenue) + '</div><div class="of-kpi-label">إجمالي الإيرادات (كل الوقت)</div></div>' +
      '<div class="of-kpi-card"><div class="of-kpi-value' + (d.pendingPayout > 0 ? ' of-kpi-amber' : '') + '">' + formatCurrency(d.pendingPayout) + '</div><div class="of-kpi-label">المدفوعات المعلقة</div></div>';

    // Revenue Breakdown
    if (breakdownContainer) {
      breakdownContainer.innerHTML =
        '<div class="of-breakdown-card"><div class="of-breakdown-value">' + formatCurrency(d.revenueBreakdown.gymMemberships) + '</div><div class="of-breakdown-label">اشتراكات الصالة</div></div>' +
        '<div class="of-breakdown-card"><div class="of-breakdown-value">' + formatCurrency(d.revenueBreakdown.digitalServices) + '</div><div class="of-breakdown-label">الخدمات الرقمية</div></div>' +
        '<div class="of-breakdown-card"><div class="of-breakdown-value">' + formatCurrency(d.revenueBreakdown.other) + '</div><div class="of-breakdown-label">إيرادات أخرى</div></div>' +
        '<div class="of-breakdown-card"><div class="of-breakdown-value">' + formatCurrency(d.coachEarnings) + '</div><div class="of-breakdown-label">أرباح المدربين</div></div>' +
        '<div class="of-breakdown-card"><div class="of-breakdown-value">' + formatCurrency(d.platformEarnings) + '</div><div class="of-breakdown-label">أرباح المنصة</div></div>';
    }

    // Monthly Trend (simple bar chart)
    if (trendContainer && d.monthlyTrend) {
      const maxRevenue = Math.max(...d.monthlyTrend.map(t => t.revenue), 1);
      trendContainer.innerHTML = '<div class="of-trend-chart">' +
        d.monthlyTrend.map(t => {
          const pct = (t.revenue / maxRevenue) * 100;
          return '<div class="of-trend-bar-item" title="' + t.month + ' ' + t.year + ': ' + formatCurrency(t.revenue) + '">' +
            '<div class="of-trend-bar" style="height:' + Math.max(pct, 2) + '%"></div>' +
            '<div class="of-trend-label">' + t.month.slice(0, 3) + '</div>' +
          '</div>';
        }).join('') +
      '</div>';
    }

    // Subscription Fee
    if (subContainer) {
      const sf = d.subscriptionFee;
      const statusText = sf.paymentStatus === 'free' ? 'مجاني' : sf.paymentStatus === 'paid' ? 'تم الدفع' : 'معلق';
      const statusClass = sf.paymentStatus === 'free' ? 'of-status-free' : sf.paymentStatus === 'paid' ? 'of-status-paid' : 'of-status-pending';
      subContainer.innerHTML =
        '<div class="of-sub-info"><div class="of-sub-row"><span class="of-sub-label">عدد الفروع</span><span class="of-sub-value">' + sf.branchCount + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">الرسوم الشهرية</span><span class="of-sub-value">' + formatCurrency(sf.monthlyFee) + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">الفروع المجانية</span><span class="of-sub-value">' + sf.freeBranches + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">الفروع المدفوعة</span><span class="of-sub-value">' + sf.paidBranches + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">دورة الفوترة الحالية</span><span class="of-sub-value">' + sf.currentBillingCycle + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">تاريخ الفوترة القادم</span><span class="of-sub-value">' + formatDate(sf.nextBillingDate) + '</span></div>' +
        '<div class="of-sub-row"><span class="of-sub-label">حالة الدفع</span><span class="of-sub-value ' + statusClass + '">' + statusText + '</span></div></div>';
    }

    // Load transactions
    loadOwnerFinancialTransactions();
  } catch (err) {
    kpisContainer.innerHTML = '<div class="of-empty">حدث خطأ في تحميل البيانات المالية</div>';
  }
};

// Load Owner Financial Transactions
window.loadOwnerFinancialTransactions = async function(page = 1) {
  const container = document.getElementById('ofTransactions');
  const pagination = document.getElementById('ofPagination');
  if (!container) return;

  container.innerHTML = '<div class="of-loading">جاري تحميل المعاملات...</div>';

  const search = document.getElementById('ofSearch')?.value || '';
  const category = document.getElementById('ofCategoryFilter')?.value || '';

  try {
    const params = { page, limit: 20 };
    if (search) params.search = search;
    if (category) params.category = category;

    const res = await API.getOwnerFinancialTransactions(params);
    if (!res.success || !res.data || res.data.length === 0) {
      container.innerHTML = '<div class="of-empty">لا توجد معاملات مالية</div>';
      if (pagination) pagination.innerHTML = '';
      return;
    }

    container.innerHTML = '<table class="of-table"><thead><tr>' +
      '<th>التاريخ</th><th>المتدرب</th><th>الخدمة</th><th>المبلغ</th><th>حصة المدرب</th><th>حصة المنصة</th><th>الحالة</th>' +
      '</tr></thead><tbody>' +
      res.data.map(t => {
        const statusClass = t.status === 'completed' ? 'of-status-paid' : 'of-status-pending';
        const statusText = t.status === 'completed' ? 'مكتمل' : 'معلق';
        return '<tr>' +
          '<td>' + formatDate(t.date) + '</td>' +
          '<td>' + escapeHtml(t.trainee) + '</td>' +
          '<td>' + escapeHtml(t.service) + '</td>' +
          '<td>' + formatCurrency(t.amount) + '</td>' +
          '<td>' + formatCurrency(t.coachShare) + '</td>' +
          '<td>' + formatCurrency(t.platformShare) + '</td>' +
          '<td><span class="' + statusClass + '">' + statusText + '</span></td>' +
        '</tr>';
      }).join('') +
      '</tbody></table>';

    // Pagination
    if (pagination && res.meta) {
      const totalPages = res.meta.pages || 1;
      pagination.innerHTML =
        '<button class="btn btn-sm ' + (res.meta.page <= 1 ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadOwnerFinancialTransactions(' + (res.meta.page - 1) + ')" ' + (res.meta.page <= 1 ? 'disabled' : '') + '>السابق</button>' +
        '<span class="of-page-info">صفحة ' + res.meta.page + ' من ' + totalPages + ' (' + res.meta.total + ')</span>' +
        '<button class="btn btn-sm ' + (res.meta.page >= totalPages ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadOwnerFinancialTransactions(' + (res.meta.page + 1) + ')" ' + (res.meta.page >= totalPages ? 'disabled' : '') + '>التالي</button>';
    }
  } catch (err) {
    container.innerHTML = '<div class="of-empty">حدث خطأ في تحميل المعاملات</div>';
  }
};

function formatCurrency(amount) {
  const num = typeof amount === 'number' ? amount : 0;
  return num.toLocaleString('ar-EG', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' ج.م';
}

// ============================================
// DATE RANGE FILTER
// ============================================
window.__dateRange = { from: '', to: '' };

window.setDateRange = function(range, btn) {
  const now = new Date();
  let from, to;

  switch (range) {
    case 'today':
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      to = new Date(from);
      break;
    case 'last7':
      from = new Date(now.getTime() - 7 * 86400000);
      to = now;
      break;
    case 'lastMonth':
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      break;
    case 'quarter':
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      from = new Date(now.getFullYear(), qStart, 1);
      to = now;
      break;
    case 'thisYear':
      from = new Date(now.getFullYear(), 0, 1);
      to = now;
      break;
    default: // thisMonth
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = now;
      break;
  }

  window.__dateRange.from = from.toISOString().split('T')[0];
  window.__dateRange.to = to.toISOString().split('T')[0];

  // Update button states
  document.querySelectorAll('.of-date-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');

  loadOwnerFinancialDashboard();
};

window.applyCustomDateRange = function() {
  const from = document.getElementById('ofDateFrom')?.value;
  const to = document.getElementById('ofDateTo')?.value;
  if (!from || !to) return;
  window.__dateRange.from = from;
  window.__dateRange.to = to;
  document.querySelectorAll('.of-date-btn').forEach(b => b.classList.remove('active'));
  loadOwnerFinancialDashboard();
};

// ============================================
// TRANSACTION DETAILS MODAL
// ============================================
window.openTransactionModal = async function(transactionId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card of-modal">
      <div class="of-modal-loading">جاري تحميل التفاصيل...</div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  try {
    const res = await API.getOwnerFinancialTransaction(transactionId);
    if (!res.success || !res.data) {
      overlay.querySelector('.of-modal-loading').innerHTML = 'حدث خطأ في تحميل التفاصيل';
      return;
    }
    const d = res.data;
    overlay.querySelector('.modal-card').innerHTML = `
      <div class="of-modal-header">
        <h2>تفاصيل المعاملة</h2>
        <button class="of-modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
      </div>
      <div class="of-modal-body">
        <div class="of-modal-section">
          <h4>عام</h4>
          <div class="of-modal-row"><span class="of-modal-label">رقم المعاملة</span><span class="of-modal-value">${d.id.slice(0, 8)}...</span></div>
          <div class="of-modal-row"><span class="of-modal-label">الحالة</span><span class="of-modal-value of-status-paid">مكتمل</span></div>
          <div class="of-modal-row"><span class="of-modal-label">الفئة</span><span class="of-modal-value">${d.category}</span></div>
          <div class="of-modal-row"><span class="of-modal-label">المبلغ</span><span class="of-modal-value">${formatCurrency(d.amount)}</span></div>
          <div class="of-modal-row"><span class="of-modal-label">تاريخ الإنشاء</span><span class="of-modal-value">${formatDate(d.createdAt)}</span></div>
          <div class="of-modal-row"><span class="of-modal-label">آخر تحديث</span><span class="of-modal-value">${formatDate(d.updatedAt)}</span></div>
        </div>
        <div class="of-modal-section">
          <h4>العضو</h4>
          <div class="of-modal-row"><span class="of-modal-label">الاسم</span><span class="of-modal-value">${d.member.name}</span></div>
          <div class="of-modal-row"><span class="of-modal-label">البريد</span><span class="of-modal-value">${d.member.email}</span></div>
        </div>
        <div class="of-modal-section">
          <h4>الصالة</h4>
          <div class="of-modal-row"><span class="of-modal-label">اسم الصالة</span><span class="of-modal-value">${d.gym.name}</span></div>
          <div class="of-modal-row"><span class="of-modal-label">الفرع</span><span class="of-modal-value">${d.branch.name}</span></div>
        </div>
        <div class="of-modal-section">
          <h4>الدفع</h4>
          <div class="of-modal-row"><span class="of-modal-label">المرجع</span><span class="of-modal-value">${d.payment.reference}</span></div>
        </div>
        <div class="of-modal-section">
          <h4>ملاحظات</h4>
          <div class="of-modal-row"><span class="of-modal-label">الوصف</span><span class="of-modal-value">${d.notes.description}</span></div>
        </div>
      </div>
    `;
  } catch (err) {
    overlay.querySelector('.of-modal-loading').innerHTML = 'حدث خطأ في تحميل التفاصيل';
  }
};

// ============================================
// GLOBAL FUNCTIONS (exposed to HTML onclick)
// ============================================
window.selectRegisterRole = function(role) {
  document.querySelectorAll('#registerRoleSelector .role-tab').forEach(t => t.classList.remove('active'));
  document.querySelector(`#registerRoleSelector [data-role="${role}"]`).classList.add('active');
  document.getElementById('regRole').value = role;
};

window.handleRegister = async function(e) {
  e.preventDefault();
  const btn = document.getElementById('registerBtn');
  btn.disabled = true;
  btn.textContent = 'جاري إنشاء الحساب...';

  const data = {
    name: document.getElementById('regName').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value,
    role: document.getElementById('regRole').value,
    promoCode: document.getElementById('regPromo').value || undefined,
  };

  try {
    const res = await API.register(data);
    state.user = res.data.user;
    localStorage.setItem('m3dl_user', JSON.stringify(res.data.user));
    
    // Show OTP verification
    showOtpModal(data.email);
  } catch (err) {
    alert(err.message || 'حدث خطأ. حاول مرة أخرى.');
    btn.disabled = false;
    btn.textContent = 'إنشاء الحساب';
  }
};

window.showOtpModal = function(email) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = html`
    <div class="modal-card">
      <div class="modal-icon">📧</div>
      <h2>تحقق من بريدك الإلكتروني</h2>
      <p>أرسلنا رمز التحقق إلى</p>
      <div class="modal-email">${escapeHtml(email)}</div>
      <div class="otp-row" id="otpRow">
        ${[1,2,3,4,5,6].map(i => html`<input type="text" class="otp-input" maxlength="1" oninput="otpInput(this, ${i})" />`).join('')}
      </div>
      <button class="btn btn-primary" onclick="verifyOtp('${email}')" id="verifyBtn">تحقق</button>
      <button class="btn btn-ghost btn-sm" style="margin-top:var(--space-sm)" onclick="resendOtp('${email}')">إعادة إرسال الرمز</button>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => modal.querySelector('.otp-input').focus(), 100);
};

window.otpInput = function(input, index) {
  if (input.value) {
    const next = input.parentElement.querySelectorAll('.otp-input')[index];
    if (next) next.focus();
  }
};

window.verifyOtp = async function(email) {
  const inputs = document.querySelectorAll('.otp-input');
  const otp = Array.from(inputs).map(i => i.value).join('');
  if (otp.length !== 6) { alert('أدخل رمز التحقق كاملاً'); return; }

  const btn = document.getElementById('verifyBtn');
  btn.disabled = true;
  btn.textContent = 'جاري التحقق...';

  try {
    const res = await API.verifyEmail({ email, otp });
    if (res.data.token) {
      localStorage.setItem('m3dl_token', res.data.token);
      state.token = res.data.token;
    }
    document.querySelector('.modal-overlay').remove();
    showSuccessWizard();
  } catch (err) {
    alert(err.message || 'رمز خاطئ. حاول مرة أخرى.');
    btn.disabled = false;
    btn.textContent = 'تحقق';
  }
};

window.resendOtp = async function(email) {
  try {
    await API.sendVerification({ email });
    alert('تم إعادة إرسال الرمز.');
  } catch (err) {
    alert(err.message);
  }
};

window.showSuccessWizard = function() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = html`
    <div class="modal-card success-wizard">
      <div class="wizard-check">✓</div>
      <h2>تم إنشاء الحساب بنجاح! 🎉</h2>
      <div class="wizard-steps">
        <div class="wizard-step done"><span>١</span> إنشاء الحساب</div>
        <div class="wizard-step active"><span>٢</span> تحميل M3DL</div>
        <div class="wizard-step"><span>٣</span> تسجيل الدخول</div>
        <div class="wizard-step"><span>٤</span> إكمال البروفايل</div>
        <div class="wizard-step"><span>٥</span> طلب مدرب (اختياري)</div>
        <div class="wizard-step"><span>٦</span> أول تمرين</div>
      </div>
      <p style="margin:var(--space-lg) 0;color:var(--text-secondary)">
        الخطوة التالية: حمّل التطبيق وسجل الدخول بنفس الحساب.
      </p>
      <a href="#download" class="btn btn-primary btn-lg" onclick="this.closest('.modal-overlay').remove()">
        تحميل M3DL
      </a>
    </div>
  `;
  document.body.appendChild(overlay);
};

window.switchDemo = function(role, btn) {
  document.querySelectorAll('.role-tabs .role-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('demoRoleTitle').textContent = 
    role === 'trainee' ? 'المتدرب' : role === 'coach' ? 'المدرب' : 'صاحب الصالة';
  
  const body = document.getElementById('demoBody');
  if (role === 'trainee') body.innerHTML = renderDemoTrainee();
  else if (role === 'coach') body.innerHTML = renderDemoCoach();
  else body.innerHTML = renderDemoOwner();
};

window.switchDemoTab = function(tab, btn) {
  document.querySelectorAll('.demo-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
};

window.toggleFaq = function(btn) {
  const item = btn.closest('.faq-item');
  const isOpen = item.classList.toggle('open');
  btn.setAttribute('aria-expanded', isOpen);
};

window.filterFaq = function(value) {
  const items = document.querySelectorAll('.faq-item');
  const search = value.toLowerCase();
  items.forEach(item => {
    const text = (item.getAttribute('data-search') || '').toLowerCase();
    item.style.display = text.includes(search) ? '' : 'none';
  });
};

// ============================================
// DEMO RENDERERS
// ============================================
function renderDemoCoach() {
  return html`
    <div class="demo-tabs">
      <button class="demo-tab active" onclick="switchDemoTab('dashboard', this)">لوحة التحكم</button>
      <button class="demo-tab" onclick="switchDemoTab('trainees', this)">المتدربون</button>
    </div>
    <div class="demo-content">
      <div class="demo-greeting">مرحباً، مدرب! 👋</div>
      <div class="demo-cards">
        <div class="demo-card"><div class="demo-card-label">المتدربون</div><div class="demo-card-value">٢٤</div></div>
        <div class="demo-card"><div class="demo-card-label">تمارين اليوم</div><div class="demo-card-value">١٢</div></div>
        <div class="demo-card"><div class="demo-card-label">تقييمي</div><div class="demo-card-value">⭐ ٤.٩</div></div>
      </div>
      <div class="demo-section-title">آخر نشاط للمتدربين</div>
      <div class="demo-exercise-list">
        <div class="demo-exercise"><span>أحمد السيد</span><span>✅ أكمل التمرين</span></div>
        <div class="demo-exercise"><span>عمر هاني</span><span>⏳ لم يبدأ</span></div>
        <div class="demo-exercise"><span>مريم عادل</span><span>✅ أكملت الأكل</span></div>
      </div>
    </div>
  `;
}

function renderDemoOwner() {
  return html`
    <div class="demo-tabs">
      <button class="demo-tab active" onclick="switchDemoTab('overview', this)">نظرة عامة</button>
      <button class="demo-tab" onclick="switchDemoTab('finance', this)">المالية</button>
    </div>
    <div class="demo-content">
      <div class="demo-greeting">مرحباً، مالك الصالة! 🏋️</div>
      <div class="demo-cards">
        <div class="demo-card"><div class="demo-card-label">المتدربون</div><div class="demo-card-value">٣٥٠</div></div>
        <div class="demo-card"><div class="demo-card-label">المدربون</div><div class="demo-card-value">١٢</div></div>
        <div class="demo-card"><div class="demo-card-label">إيرادات الشهر</div><div class="demo-card-value">١٢٠٬٠٠٠ ج.م</div></div>
      </div>
      <div class="demo-section-title">آخر الإحصائيات</div>
      <div class="demo-exercise-list">
        <div class="demo-exercise"><span>مترددون اليوم</span><span>٨٥</span></div>
        <div class="demo-exercise"><span>اشتراكات جديدة</span><span>١٢ هذا الأسبوع</span></div>
        <div class="demo-exercise"><span>أكثر وقت ازدحام</span><span>٦-٨ م</span></div>
      </div>
    </div>
  `;
}

// ============================================
// INIT
// ============================================
function initPage() {
  // Mobile toggle
  const toggle = document.getElementById('mobileToggle');
  const nav = document.getElementById('navLinks');
  if (toggle && nav) {
    toggle.onclick = () => nav.classList.toggle('open');
  }

  // Header scroll - use addEventListener to avoid overwriting
  const header = document.getElementById('header');
  if (header) {
    const handleScroll = () => header.classList.toggle('scrolled', window.scrollY > 50);
    window.addEventListener('scroll', handleScroll, { passive: true });
  }

  // Close mobile nav on link click
  if (nav) {
    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => nav.classList.remove('open'));
    });
  }

  // Pricing toggle
  const pricingToggle = document.getElementById('pricingToggle');
  if (pricingToggle) {
    pricingToggle.onclick = () => {
      const isYearly = pricingToggle.classList.toggle('active');
      document.getElementById('monthlyLabel')?.classList.toggle('active', !isYearly);
      document.getElementById('yearlyLabel')?.classList.toggle('active', isYearly);
      document.querySelectorAll('.price-monthly').forEach(p => p.style.display = isYearly ? 'none' : '');
      document.querySelectorAll('.price-yearly').forEach(p => p.style.display = isYearly ? '' : 'none');
      document.querySelectorAll('.period-monthly').forEach(p => p.style.display = isYearly ? 'none' : '');
      document.querySelectorAll('.period-yearly').forEach(p => p.style.display = isYearly ? '' : 'none');
    };
  }

  // Scroll reveal
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale').forEach(el => observer.observe(el));

  // Counter animation
  document.querySelectorAll('.stat-number').forEach(counter => {
    const targetObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const target = parseInt(entry.target.getAttribute('data-target') || '0');
          const suffix = entry.target.textContent.replace(/[0-9]/g, '');
          let current = 0;
          const increment = Math.ceil(target / 60);
          const interval = setInterval(() => {
            current += increment;
            if (current >= target) { current = target; clearInterval(interval); }
            entry.target.textContent = current.toLocaleString() + suffix;
          }, 30);
          targetObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    targetObserver.observe(counter);
  });

  // Load account data if logged in
  if (state.token && state.currentPage === 'account') {
    loadAccountData();
  }

  // Load owner financial dashboard
  if (state.token && state.currentPage === 'ownerFinancial') {
    setTimeout(() => { loadOwnerFinancialDashboard(); }, 100);
  }
}

async function loadAccountData() {
  try {
    const res = await API.getMe();
    state.user = res.data.user;
    localStorage.setItem('m3dl_user', JSON.stringify(res.data.user));
    
    const subEl = document.getElementById('subStatus');
    if (subEl) {
      try {
        const sub = await API.getCurrentSubscription();
        subEl.textContent = sub.data?.active ? '✅ نشط' : '⏳ غير نشط';
      } catch {
        subEl.textContent = 'غير متاح حالياً';
      }
    }
  } catch (err) {
    console.error('Failed to load account data:', err);
  }
}

// Initial render
render();