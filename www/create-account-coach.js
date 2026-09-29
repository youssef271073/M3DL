let coachFlow = null;

function populateCoachGyms() {
  const db = getمعضلDB();
  const gymSelect = document.getElementById("coachGymId");
  if (!gymSelect) return;

  const gyms = Object.values(db.gyms || {});
  gymSelect.innerHTML =
    '<option value="">اختر الجيم</option>' +
    gyms.map(gym => `<option value="${gym.id}">${gym.name}</option>`).join("");
}

function updateCoachFormState() {
  const gymWrapper = document.getElementById("coachGymWrapper");
  const preview = document.getElementById("coachFlowPreview");
  const submitBtn = document.getElementById("createCoachBtn");
  const message = document.getElementById("coachFormMessage");
  const coachGymId = document.getElementById("coachGymId");

  if (gymWrapper) {
    gymWrapper.classList.toggle("hidden-section", coachFlow !== "partner");
  }

  if (coachFlow === "partner") {
    if (preview) {
      preview.innerText =
        "الكوتش التابع لجيم شريك لا ينشئ حسابه بنفسه. المالك هو الذي يضيفه ويحدد له Coach ID ثم يستخدمه في تسجيل الدخول.";
    }

    if (submitBtn) {
      submitBtn.textContent = "إنشاء الحساب";
      submitBtn.disabled = true;
      submitBtn.style.opacity = "0.6";
      submitBtn.style.cursor = "not-allowed";
    }

    if (message) {
      message.textContent =
        "لو أنت تابع لجيم شريك، تواصل مع مالك الجيم ليضيفك ويحدد لك Coach ID.";
      message.classList.remove("success");
    }
  } else if (coachFlow === "volunteer") {
    if (preview) {
      preview.innerText = "سيتم إنشاء حسابك ككوتش متطوع مع التطبيق.";
    }

    if (submitBtn) {
      submitBtn.textContent = "إنشاء الحساب";
      submitBtn.disabled = false;
      submitBtn.style.opacity = "1";
      submitBtn.style.cursor = "pointer";
    }

    if (coachGymId) coachGymId.value = "";

    if (message) {
      message.textContent = "";
      message.classList.remove("success");
    }
  } else {
    if (preview) {
      preview.innerText = "اختر الجيم أو التطوع لتحديد نوع حسابك.";
    }

    if (submitBtn) {
      submitBtn.textContent = "إنشاء الحساب";
      submitBtn.disabled = false;
      submitBtn.style.opacity = "1";
      submitBtn.style.cursor = "pointer";
    }

    if (message) {
      message.textContent = "";
      message.classList.remove("success");
    }
  }
}

function selectCoachFlow(flow) {
  coachFlow = flow;

  const partnerChoice = document.getElementById("coachPartnerChoice");
  const volunteerChoice = document.getElementById("coachVolunteerChoice");

  if (partnerChoice) partnerChoice.classList.toggle("active-choice", flow === "partner");
  if (volunteerChoice) volunteerChoice.classList.toggle("active-choice", flow === "volunteer");

  updateCoachFormState();
}

function createCoachAccount() {
  const name = document.getElementById("coachName")?.value.trim() || "";
  const email = document.getElementById("coachEmail")?.value.trim() || "";
  const phone = document.getElementById("coachPhone")?.value.trim() || "";
  const password = document.getElementById("coachPassword")?.value.trim() || "";
  const confirmPassword = document.getElementById("confirmCoachPassword")?.value.trim() || "";
  const message = document.getElementById("coachFormMessage");

  if (!message) return;

  message.textContent = "";
  message.classList.remove("success");

  if (!coachFlow) {
    message.textContent = "اختر نوع الحساب أولًا.";
    return;
  }

  if (coachFlow === "partner") {
    message.textContent =
      "الكوتش التابع لجيم شريك يتم إضافته من خلال المالك فقط، والمالك هو الذي يحدد Coach ID.";
    return;
  }

  if (!name || !email || !phone || !password || !confirmPassword) {
    message.textContent = "من فضلك أكمل جميع البيانات.";
    return;
  }

  if (!email.includes("@") || !email.includes(".")) {
    message.textContent = "البريد الإلكتروني غير صحيح.";
    return;
  }

  if (!/^\d{11}$/.test(phone)) {
    message.textContent = "رقم الموبايل يجب أن يكون 11 رقمًا.";
    return;
  }

  if (password.length < 6) {
    message.textContent = "كلمة السر لازم تكون 6 أحرف أو أرقام على الأقل.";
    return;
  }

  if (password !== confirmPassword) {
    message.textContent = "تأكيد كلمة السر غير مطابق.";
    return;
  }

  const result = registerCoach({
    name,
    email,
    phone,
    password,
    isPartnerGym: false
  });

  if (!result.ok) {
    message.textContent = result.message;
    return;
  }

  message.textContent = `تم إنشاء الحساب بنجاح. Coach ID الخاص بك هو: ${result.coach.id}`;
  message.classList.add("success");
}

document.addEventListener("DOMContentLoaded", function () {
  initمعضلDB();
  populateCoachGyms();
  updateCoachFormState();

  document.getElementById("coachPartnerChoice")?.addEventListener("click", function () {
    selectCoachFlow("partner");
  });

  document.getElementById("coachVolunteerChoice")?.addEventListener("click", function () {
    selectCoachFlow("volunteer");
  });

  document.getElementById("createCoachBtn")?.addEventListener("click", createCoachAccount);
});