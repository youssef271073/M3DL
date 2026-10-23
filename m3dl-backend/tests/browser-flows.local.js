// Load in the fixture origin only. Tests actual DOM handlers against fake API.
window.runRecoveryBrowserTests = async function () {
  const results = [];
  const $ = id => document.getElementById(id);
  const check = (name, ok) => results.push({ name, passed: Boolean(ok) });
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async predicate => {
    const end = Date.now() + 4000;
    while (!predicate()) { if (Date.now() > end) throw Error('UI wait timed out'); await delay(20); }
  };
  const control = mode => fetch('/__test/control', { method: 'POST', body: JSON.stringify({ mode }) });
  const state = async () => (await fetch('/__test/state')).json();
  const start = async mode => {
    await control(mode);
    $('step1').hidden = false; $('step2').hidden = true; $('step3').hidden = true;
    $('email').value = 'browser@example.test'; $('otp').value = '';
    $('sendOtpBtn').click(); await wait(() => !$('sendOtpBtn').disabled);
  };
  await start('send-failure');
  check('Send failure keeps email step visible and shows error', !$('step1').hidden && $('step2').hidden && $('message').textContent.includes('تعذر'));
  await start('rate-limit');
  check('429 is shown without advancing to code entry', !$('step1').hidden && $('message').textContent.includes('دقيقة'));
  await start('ok');
  check('Successful send advances to empty OTP input', !$('step2').hidden && $('otp').value === '');
  check('Initial resend cooldown is enforced in UI', $('resendOtpBtn').disabled);
  $('otp').value = '000000'; $('verifyOtpBtn').click(); await wait(() => !$('verifyOtpBtn').disabled);
  check('Incorrect OTP stays on verification step', !$('step2').hidden && $('step3').hidden && $('message').textContent.includes('الكود'));
  await control('expired');
  $('otp').value = '123456'; $('verifyOtpBtn').click(); await wait(() => !$('verifyOtpBtn').disabled);
  check('Expired OTP cannot open password step', $('step3').hidden);
  await control('ok');
  // Simulate the cooldown having elapsed, then test the newly-started cooldown.
  $('resendOtpBtn').disabled = false; $('resendOtpBtn').click(); await delay(150);
  const resent = (await state()).requests.some(r => r.path.endsWith('/forgot-password'));
  check('Resend actually reaches the API', resent);
  // A disabled button alone is not proof of a successful resend: a thrown
  // exception also leaves it disabled. Check cooldown only after actual send.
  if (resent) check('Successful resend disables button for its new cooldown', $('resendOtpBtn').disabled);
  $('otp').value = '123456'; $('verifyOtpBtn').click(); await wait(() => !$('verifyOtpBtn').disabled);
  check('Valid OTP opens password step', !$('step3').hidden);
  $('newPassword').value = 'fixture-password'; $('confirmPassword').value = 'different';
  $('resetPasswordBtn').click(); await delay(50);
  check('Password mismatch is blocked before API call', !(await state()).requests.some(r => r.path.endsWith('/reset-password')));
  await control('reset-failure');
  $('confirmPassword').value = 'fixture-password'; $('resetPasswordBtn').click(); await wait(() => !$('resetPasswordBtn').disabled);
  check('Auth failure returns to request-code step and clears passwords', !$('step1').hidden && $('step3').hidden && !$('newPassword').value && !$('confirmPassword').value);
  check('Nested resetToken was sent as the correct bearer token', (await state()).requests.some(r => r.path.endsWith('/reset-password') && r.resetAuthorizationCorrect));
  await start('ok');
  $('otp').value = '123456'; $('verifyOtpBtn').click(); await wait(() => !$('verifyOtpBtn').disabled);
  $('newPassword').value = 'fixture-password'; $('confirmPassword').value = 'fixture-password';
  $('resetPasswordBtn').click(); await wait(() => !$('resetPasswordBtn').disabled);
  check('Full recovery flow completes exactly one password change', (await state()).changes === 1);
  check('No password persisted in localStorage', !Object.values(localStorage).some(v => v.includes('fixture-password')));
  return results;
};

window.runVerificationBrowserTests = async function () {
  const results = [];
  const $ = id => document.getElementById(id);
  const check = (name, ok) => results.push({ name, passed: Boolean(ok) });
  const control = mode => fetch('/__test/control', { method: 'POST', body: JSON.stringify({ mode }) });
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const submit = async code => {
    $('otp').value = code; $('verifyBtn').click();
    const until = Date.now() + 4000;
    while ($('verifyBtn').disabled) { if (Date.now() > until) throw Error('UI wait timed out'); await delay(20); }
  };
  check('Verification link works without a saved email', Boolean($('email').value) || !$('email').readOnly);
  // For subsequent checks simulate arriving from registration with known email.
  $('email').value = 'browser@example.test';
  await control('send-failure'); $('resendBtn').click(); await delay(150);
  check('Verification resend failure is shown', $('toast').textContent.includes('تعذر'));
  await control('ok'); $('resendBtn').disabled = false; $('resendBtn').click(); await delay(150);
  check('Verification resend succeeds without autofilling code', $('otp').value === '' && $('toast').textContent.includes('بريدك'));
  await submit('000000');
  check('Wrong confirmation code is rejected', $('verifyMessage').textContent.includes('الكود'));
  await control('confirm-failure'); await submit('123456');
  check('Confirmation failure is not presented as success', $('verifyMessage').classList.contains('error') && !localStorage.getItem('token'));
  await control('ok'); await submit('123456');
  const state = await (await fetch('/__test/state')).json();
  check('Standalone confirmation sends no stored password', state.requests.some(r => r.path.endsWith('/verify-email') && !r.hasPassword));
  check('Successful confirmation shown without persisting a password', $('verifyMessage').classList.contains('success') && !localStorage.getItem('m3dl_pending_password'));
  return results;
};

window.runRegistrationBrowserTests = async function (mode = 'ok') {
  const results = [];
  const $ = id => document.getElementById(id);
  const check = (name, ok) => results.push({ name, passed: Boolean(ok) });
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async predicate => {
    const until = Date.now() + 5000;
    while (!predicate()) { if (Date.now() > until) throw Error('Registration UI wait timed out'); await delay(20); }
  };
  localStorage.clear();
  await fetch('/__test/control', { method: 'POST', body: JSON.stringify({ mode }) });
  document.querySelector('[data-type="advanced"]').click();
  const values = { regName: 'Browser Test', regEmail: 'browser@example.test', regPhone: '01012345678', regPassword: 'fixture-password', aWeight: '80', aHeight: '180' };
  for (const [id, value] of Object.entries(values)) { $(id).value = value; $(id).dispatchEvent(new Event('input', { bubbles: true })); }
  $('termsCheckbox').checked = true; $('termsCheckbox').dispatchEvent(new Event('change', { bubbles: true }));
  $('createBtn').click();
  await wait(() => $('verifyOverlay').classList.contains('show'));
  const state = await (await fetch('/__test/state')).json();
  check('Registration sends one request and then requests email verification', state.requests.filter(r => r.path.endsWith('/register')).length === 1 && state.requests.some(r => r.path.endsWith('/send-verification')));
  check('Unverified registration never stores a session', !localStorage.getItem('token'));
  check('Password never persisted during registration', !Object.values(localStorage).some(v => v.includes('fixture-password')));
  check('Registration modal never autofills OTP', [...document.querySelectorAll('.otp-input')].every(x => x.value === ''));
  if (mode === 'send-failure') {
    check('Failed delivery leaves retry modal and shows failure', $('verifyError').classList.contains('show') && $('verifyError').textContent.includes('تعذر'));
    return results;
  }
  const fillCode = code => document.querySelectorAll('.otp-input').forEach((input, index) => { input.value = code[index]; input.dispatchEvent(new Event('input', { bubbles: true })); });
  fillCode('000000'); $('verifyBtn').click(); await wait(() => !$('verifyBtn').disabled);
  check('Wrong registration code shows error without session', $('verifyError').classList.contains('show') && !localStorage.getItem('token'));
  fillCode('123456'); $('verifyBtn').click(); await wait(() => !$('verifyBtn').disabled);
  check('Correct registration code stores returned session', localStorage.getItem('token') === 'fixture-session');
  check('Successful verification still does not persist password', !Object.values(localStorage).some(v => v.includes('fixture-password')));
  return results;
};
