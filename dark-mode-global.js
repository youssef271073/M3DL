// dark-mode-global.js

(function() {
    function initDarkMode() {
        // Read from sessionStorage
        var savedMode = sessionStorage.getItem('darkMode');
        if (savedMode === 'true') {
            document.body.classList.add('dark-mode');
        }
        
        // Update toggles
        var isDark = document.body.classList.contains('dark-mode');
        document.querySelectorAll('#darkModeToggle').forEach(function(toggle) {
            toggle.checked = isDark;
        });
    }

    window.toggleDarkMode = function() {
        document.body.classList.toggle('dark-mode');
        var isDark = document.body.classList.contains('dark-mode');
        
        // Save to sessionStorage
        sessionStorage.setItem('darkMode', isDark);
        
        // Update toggles
        document.querySelectorAll('#darkModeToggle').forEach(function(toggle) {
            toggle.checked = isDark;
        });
        
        if (typeof showToast === 'function') {
            showToast(isDark ? '🌙 الوضع الليلي مفعل' : '☀️ الوضع النهاري مفعل', 'info');
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDarkMode);
    } else {
        initDarkMode();
    }
})();