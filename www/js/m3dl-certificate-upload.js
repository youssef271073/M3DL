/**
 * M3DL Certificate Upload Component — Shared, reusable.
 * Usage: M3DLCertUpload.create({ containerId: 'el-id', maxSize: 5*1024*1024, initialUrl: '...' })
 * Returns uploader with getFile(), getUploadedUrl(), reset(), showLoading(), hideLoading()
 */
(function (global) {
  'use strict';

  var TEMPLATE =
    '<div class="cert-upload-area" role="button" tabindex="0" aria-label="اضغط لرفع صورة الشهادة" style="border:2px dashed var(--border);border-radius:12px;padding:20px;text-align:center;cursor:pointer;transition:all 0.2s;background:var(--bg);outline:none;">' +
      '<input type="file" class="cert-file-input" accept="image/jpeg,image/png,image/webp" style="display:none" aria-hidden="true" />' +
      '<div class="cert-placeholder">' +
        '<span style="font-size:32px;display:block;line-height:1;">📄</span>' +
        '<p style="margin:8px 0 4px;font-weight:700;color:var(--text);font-size:14px;">اضغط لرفع صورة الشهادة</p>' +
        '<p style="font-size:12px;color:var(--muted);margin:0;">JPG, PNG, WEBP • حد أقصى 5MB</p>' +
      '</div>' +
      '<div class="cert-preview" style="display:none;position:relative;">' +
        '<img class="cert-preview-img" style="max-width:100%;max-height:160px;border-radius:8px;object-fit:contain;display:block;margin:0 auto;" alt="معاينة الشهادة" />' +
        '<div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap;">' +
          '<button type="button" class="coach-btn coach-btn-sm coach-btn-outline-dark cert-replace-btn" tabindex="0">تبديل</button>' +
          '<button type="button" class="coach-btn coach-btn-sm coach-btn-outline-dark cert-remove-btn" style="color:var(--danger);border-color:var(--danger);" tabindex="0">إزالة</button>' +
        '</div>' +
      '</div>' +
      '<div class="cert-loading" style="display:none;">' +
        '<div class="spinner" style="margin:0 auto 8px;width:24px;height:24px;border-width:3px;"></div>' +
        '<p style="font-size:12px;color:var(--muted);margin:0;">جاري الرفع...</p>' +
      '</div>' +
      '<div class="cert-error" style="display:none;color:var(--danger);font-size:12px;margin-top:8px;" role="alert"></div>' +
    '</div>';

  var instances = {};

  function generateId() {
    return 'cert-upload-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  }

  function createUploader(options) {
    var id = options.id || generateId();
    var container = document.getElementById(options.containerId);
    if (!container) { console.error('Container not found:', options.containerId); return null; }

    container.innerHTML = TEMPLATE;
    container.querySelector('.cert-upload-area').id = id + '-area';

    var state = { file: null, dataUrl: null, uploading: false, uploadedUrl: options.initialUrl || null };

    var area = container.querySelector('.cert-upload-area');
    var fileInput = container.querySelector('.cert-file-input');
    var placeholder = container.querySelector('.cert-placeholder');
    var preview = container.querySelector('.cert-preview');
    var previewImg = container.querySelector('.cert-preview-img');
    var loadingDiv = container.querySelector('.cert-loading');
    var errorDiv = container.querySelector('.cert-error');
    var replaceBtn = container.querySelector('.cert-replace-btn');
    var removeBtn = container.querySelector('.cert-remove-btn');

    function validateFile(file) {
      var maxSize = options.maxSize || 5 * 1024 * 1024;
      var allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.type)) { showError('صيغة الملف غير مدعومة. استخدم JPG, PNG, WEBP'); return false; }
      if (file.size > maxSize) { showError('حجم الملف كبير جداً. الحد الأقصى 5MB'); return false; }
      return true;
    }

    function showError(msg) { errorDiv.textContent = msg; errorDiv.style.display = 'block'; }
    function hideError() { errorDiv.style.display = 'none'; }

    function showPreview(url) {
      previewImg.src = url;
      placeholder.style.display = 'none';
      preview.style.display = 'block';
      loadingDiv.style.display = 'none';
      hideError();
    }

    function resetUpload() {
      state.file = null;
      state.dataUrl = null;
      state.uploadedUrl = null;
      state.uploading = false;
      placeholder.style.display = 'block';
      preview.style.display = 'none';
      loadingDiv.style.display = 'none';
      hideError();
      if (fileInput) fileInput.value = '';
      if (options.onChange) options.onChange(null);
    }

    // Click + keyboard to open file picker
    function triggerFilePicker(e) {
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.type === 'keydown') e.preventDefault();
      fileInput.click();
    }

    area.addEventListener('click', triggerFilePicker);
    area.addEventListener('keydown', triggerFilePicker);

    // Focus styles
    area.addEventListener('focus', function () { this.style.borderColor = 'var(--primary)'; this.style.background = 'var(--border-light)'; });
    area.addEventListener('blur', function () { this.style.borderColor = 'var(--border)'; this.style.background = 'var(--bg)'; });

    fileInput.addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      if (!validateFile(file)) { fileInput.value = ''; return; }
      state.file = file;
      state.uploading = false;

      var reader = new FileReader();
      reader.onload = function (ev) {
        state.dataUrl = ev.target.result;
        showPreview(ev.target.result);
        if (options.onChange) options.onChange({ file: file, dataUrl: ev.target.result, id: id });
      };
      reader.readAsDataURL(file);
    });

    replaceBtn.addEventListener('click', function (e) { e.stopPropagation(); fileInput.click(); });
    removeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (options.onRemove) options.onRemove(id);
      resetUpload();
    });

    // If initial URL, show it
    if (options.initialUrl) {
      state.uploadedUrl = options.initialUrl;
      showPreview(options.initialUrl);
      previewImg.style.opacity = '0.7';
      var lbl = document.createElement('p');
      lbl.style.cssText = 'font-size:11px;color:var(--muted);margin-top:4px;margin-bottom:0;';
      lbl.textContent = 'الشهادة الحالية (اضغط للتبديل)';
      preview.insertBefore(lbl, preview.firstChild);
    }

    var uploader = {
      id: id,
      getFile: function () { return state.file; },
      getDataUrl: function () { return state.dataUrl; },
      getUploadedUrl: function () { return state.uploadedUrl; },
      setUploadedUrl: function (url) { state.uploadedUrl = url; },
      isUploading: function () { return state.uploading; },
      setUploading: function (v) { state.uploading = v; },
      reset: resetUpload,
      showLoading: function () { placeholder.style.display = 'none'; preview.style.display = 'none'; loadingDiv.style.display = 'block'; },
      hideLoading: function () { loadingDiv.style.display = 'none'; },
      showError: showError,
      getState: function () { return state; },
    };

    instances[id] = uploader;
    return uploader;
  }

  global.M3DLCertUpload = {
    create: createUploader,
    get: function (id) { return instances[id]; },
    destroy: function (id) { delete instances[id]; },
  };
})(typeof window !== 'undefined' ? window : global);