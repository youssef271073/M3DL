// dark-mode-global.js

(function() {
    function initDarkMode() {
        // Read from localStorage instead of sessionStorage for persistence
        var savedMode = localStorage.getItem('darkMode');
        var savedTheme = localStorage.getItem('m3dl_theme');
        var isDark = savedMode === 'true' || savedTheme === 'dark';
        
        if (isDark) {
            document.body.classList.add('dark-mode');
            // Ensure both keys are set consistently
            localStorage.setItem('darkMode', 'true');
            localStorage.setItem('m3dl_theme', 'dark');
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
        // Add transition class for smooth color animation
        document.body.classList.add('theme-transitioning');
        
        document.body.classList.toggle('dark-mode');
        var isDark = document.body.classList.contains('dark-mode');
        
        // Persist theme choice in both keys for cross-compatibility
        localStorage.setItem('darkMode', isDark ? 'true' : 'false');
        localStorage.setItem('m3dl_theme', isDark ? 'dark' : 'light');
        
        // Sync all indicators
        updateToggleStates();
        
        // Sync with navigation.js theme toggle button if it exists
        var navToggle = document.querySelector('.theme-toggle-btn');
        if (navToggle) {
            // Trigger icon crossfade animation (CSS handles the icon visibility)
            navToggle.classList.remove('animating');
            void navToggle.offsetWidth; // force reflow to restart animation
            navToggle.classList.add('animating');
        }
        
        if (typeof showToast === 'function') {
            showToast(isDark ? '🌙 الوضع الليلي مفعل' : '☀️ الوضع النهاري مفعل', 'success');
        }
        
        // Remove transition class after animation completes
        setTimeout(function() {
            document.body.classList.remove('theme-transitioning');
        }, 240);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDarkMode);
    } else {
        initDarkMode();
    }
})();