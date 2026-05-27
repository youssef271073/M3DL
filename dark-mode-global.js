// dark-mode-global.js

(function() {
    function initDarkMode() {
        // Read from localStorage instead of sessionStorage for persistence
        var savedMode = localStorage.getItem('darkMode');
        
        if (savedMode === 'true') {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
        
        // Dynamically inject theme toggle into all owner and super owner navbars
        ensureToggleExists();
        
        // Sync states across toggle elements (checkboxes in settings, navbar buttons)
        updateToggleStates();
    }

    function ensureToggleExists() {
        var navbar = document.querySelector('.owner-navbar, .trainee-navbar, .coach-navbar');
        if (!navbar) return;
        
        // Prevent duplicate toggles
        if (document.getElementById('navThemeToggle')) return;
        
        var toggleBtn = document.createElement('button');
        toggleBtn.id = 'navThemeToggle';
        toggleBtn.className = 'nav-theme-toggle';
        toggleBtn.setAttribute('aria-label', 'تغيير المظهر');
        
        var isDark = document.body.classList.contains('dark-mode');
        toggleBtn.innerHTML = isDark ? '☀️' : '🌙';
        
        toggleBtn.addEventListener('click', function(e) {
            e.preventDefault();
            window.toggleDarkMode();
        });
        
        // Append toggle inside navbar
        navbar.appendChild(toggleBtn);
    }

    function updateToggleStates() {
        var isDark = document.body.classList.contains('dark-mode');
        
        // Update checkbox toggles (e.g., settings panels)
        document.querySelectorAll('#darkModeToggle').forEach(function(toggle) {
            toggle.checked = isDark;
        });
        
        // Update header toggle icon
        var headerToggle = document.getElementById('navThemeToggle');
        if (headerToggle) {
            headerToggle.innerHTML = isDark ? '☀️' : '🌙';
        }
    }

    window.toggleDarkMode = function() {
        document.body.classList.toggle('dark-mode');
        var isDark = document.body.classList.contains('dark-mode');
        
        // Persist theme choice in localStorage
        localStorage.setItem('darkMode', isDark);
        
        // Sync all indicators
        updateToggleStates();
        
        if (typeof showToast === 'function') {
            showToast(isDark ? '🌙 الوضع الليلي مفعل' : '☀️ الوضع النهاري مفعل', 'success');
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDarkMode);
    } else {
        initDarkMode();
    }
})();