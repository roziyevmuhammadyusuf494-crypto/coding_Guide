(() => {
    const USERS_KEY = 'coding_guide_users_v1';
    const SESSION_KEY = 'coding_guide_session_v1';

    function loadUsers() {
        try {
            const raw = localStorage.getItem(USERS_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    function saveUsers(users) {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    function getSession() {
        try {
            const localRaw = localStorage.getItem(SESSION_KEY);
            if (localRaw) return JSON.parse(localRaw);
            const tempRaw = sessionStorage.getItem(SESSION_KEY);
            return tempRaw ? JSON.parse(tempRaw) : null;
        } catch {
            return null;
        }
    }

    function setSession(user, remember) {
        const payload = JSON.stringify({
            id: user.id,
            username: user.username,
            email: user.email,
            loggedInAt: new Date().toISOString()
        });
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        if (remember) {
            localStorage.setItem(SESSION_KEY, payload);
        } else {
            sessionStorage.setItem(SESSION_KEY, payload);
        }
    }

    function clearSession() {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
    }

    // Deterministic fallback hash when Web Crypto is unavailable (e.g., non-secure file:// origins)
    function fallbackHash(str) {
        let h1 = 0xdeadbeef ^ str.length;
        let h2 = 0x41c6ce57 ^ str.length;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 'fb:' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
    }

    async function hashPassword(password, salt) {
        const input = `${salt}:${password}`;
        if (window.crypto && window.crypto.subtle) {
            try {
                const bytes = new TextEncoder().encode(input);
                const digest = await window.crypto.subtle.digest('SHA-256', bytes);
                const hex = Array.from(new Uint8Array(digest))
                    .map(b => b.toString(16).padStart(2, '0'))
                    .join('');
                return `sha256:${hex}`;
            } catch {
                return fallbackHash(input);
            }
        }
        return fallbackHash(input);
    }

    async function verifyPassword(password, salt, storedHash) {
        if (storedHash.startsWith('fb:')) {
            return fallbackHash(`${salt}:${password}`) === storedHash;
        }
        const computed = await hashPassword(password, salt);
        return computed === storedHash;
    }

    function generateSalt() {
        if (window.crypto && window.crypto.getRandomValues) {
            const arr = new Uint8Array(12);
            window.crypto.getRandomValues(arr);
            return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
        }
        return Math.random().toString(36).slice(2) + Date.now().toString(36);
    }

    function navigateWithTransition(href) {
        const hasTransition = Array.from(document.styleSheets).some(
            sheet => sheet.href && sheet.href.includes('transition.css')
        );
        if (hasTransition) {
            document.body.classList.add('page-exit');
            setTimeout(() => {
                window.location.href = href;
            }, 330);
        } else {
            window.location.href = href;
        }
    }

    // Render Log In / Sign Up or User Pill + Log Out in the page header
    function renderHeaderAuth() {
        const headerContainer = document.querySelector('.container_header');
        if (!headerContainer) return;

        let authNav = headerContainer.querySelector('.auth-nav');
        if (!authNav) {
            authNav = document.createElement('div');
            authNav.className = 'auth-nav';
            headerContainer.appendChild(authNav);
        }

        const session = getSession();
        const currentFile = window.location.pathname.split('/').pop().toLowerCase();

        if (session) {
            const initial = (session.username || session.email || '?').charAt(0);
            authNav.innerHTML = '';

            const pill = document.createElement('span');
            pill.className = 'auth-user-pill';
            pill.title = session.email;

            const avatar = document.createElement('span');
            avatar.className = 'auth-user-avatar';
            avatar.textContent = initial;

            const nameSpan = document.createElement('span');
            nameSpan.textContent = session.username;

            pill.appendChild(avatar);
            pill.appendChild(nameSpan);

            const logoutBtn = document.createElement('button');
            logoutBtn.type = 'button';
            logoutBtn.className = 'auth-logout-btn';
            logoutBtn.textContent = 'Log out';
            logoutBtn.addEventListener('click', () => {
                clearSession();
                renderHeaderAuth();
                updateAuthPageSessionUI();
            });

            authNav.appendChild(pill);
            authNav.appendChild(logoutBtn);
        } else {
            authNav.innerHTML = '';

            const loginLink = document.createElement('a');
            loginLink.href = 'login.html';
            loginLink.className = 'auth-nav-link' + (currentFile === 'login.html' ? ' active-auth' : '');
            loginLink.textContent = 'Log in';

            const signupLink = document.createElement('a');
            signupLink.href = 'signup.html';
            signupLink.className = 'auth-nav-link primary' + (currentFile === 'signup.html' ? ' active-auth' : '');
            signupLink.textContent = 'Sign up';

            [loginLink, signupLink].forEach(link => {
                link.addEventListener('click', e => {
                    if (currentFile === link.getAttribute('href')) {
                        e.preventDefault();
                        return;
                    }
                    const hasTransition = Array.from(document.styleSheets).some(
                        s => s.href && s.href.includes('transition.css')
                    );
                    if (hasTransition) {
                        e.preventDefault();
                        navigateWithTransition(link.getAttribute('href'));
                    }
                });
            });

            authNav.appendChild(loginLink);
            authNav.appendChild(signupLink);
        }
    }

    function showAlert(alertEl, type, message) {
        if (!alertEl) return;
        alertEl.className = `auth-alert visible ${type}`;
        alertEl.textContent = message;
    }

    function clearAlert(alertEl) {
        if (!alertEl) return;
        alertEl.className = 'auth-alert';
        alertEl.textContent = '';
    }

    function initPasswordToggles() {
        document.querySelectorAll('.toggle-password').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-target');
                const input = document.getElementById(targetId);
                if (!input) return;
                const isHidden = input.type === 'password';
                input.type = isHidden ? 'text' : 'password';
                btn.textContent = isHidden ? 'Hide' : 'Show';
                btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
            });
        });
    }

    function updateAuthPageSessionUI() {
        const sessionBox = document.getElementById('authSessionBox');
        const formEl = document.querySelector('.auth-form');
        const switchEl = document.querySelector('.auth-switch');
        const sessionText = document.getElementById('authSessionText');
        if (!sessionBox || !formEl) return;

        const session = getSession();
        if (session) {
            sessionText.textContent = `You are currently signed in as ${session.username} (${session.email}).`;
            sessionBox.classList.add('visible');
            formEl.style.display = 'none';
            if (switchEl) switchEl.style.display = 'none';
        } else {
            sessionBox.classList.remove('visible');
            formEl.style.display = 'flex';
            if (switchEl) switchEl.style.display = 'block';
        }
    }

    function evaluateStrength(password) {
        if (!password) return { score: 0, label: 'Password strength: enter at least 6 characters', color: 'transparent' };
        let score = 0;
        if (password.length >= 6) score++;
        if (password.length >= 10) score++;
        if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
        if (/\d/.test(password)) score++;
        if (/[^A-Za-z0-9]/.test(password)) score++;

        if (score <= 1) return { score: 25, label: 'Password strength: Weak', color: '#ff4d4f' };
        if (score === 2) return { score: 50, label: 'Password strength: Fair', color: '#faad14' };
        if (score === 3 || score === 4) return { score: 78, label: 'Password strength: Good', color: '#4da3ff' };
        return { score: 100, label: 'Password strength: Strong', color: '#28c76f' };
    }

    function initSignupForm() {
        const form = document.getElementById('signupForm');
        if (!form) return;

        const usernameInput = document.getElementById('signupUsername');
        const emailInput = document.getElementById('signupEmail');
        const passwordInput = document.getElementById('signupPassword');
        const confirmInput = document.getElementById('signupConfirmPassword');
        const rememberInput = document.getElementById('signupRemember');
        const alertEl = document.getElementById('authAlert');
        const strengthFill = document.getElementById('strengthFill');
        const strengthText = document.getElementById('strengthText');

        passwordInput.addEventListener('input', () => {
            const { score, label, color } = evaluateStrength(passwordInput.value);
            if (strengthFill) {
                strengthFill.style.width = `${score}%`;
                strengthFill.style.backgroundColor = color;
            }
            if (strengthText) {
                strengthText.textContent = label;
            }
        });

        form.addEventListener('submit', async e => {
            e.preventDefault();
            clearAlert(alertEl);
            [usernameInput, emailInput, passwordInput, confirmInput].forEach(el => el.classList.remove('input-error'));

            const username = usernameInput.value.trim();
            const email = emailInput.value.trim().toLowerCase();
            const password = passwordInput.value;
            const confirmPassword = confirmInput.value;

            if (username.length < 3 || !/^[A-Za-z0-9_.-]+$/.test(username)) {
                usernameInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Username must be at least 3 characters (letters, numbers, _, ., -).');
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                emailInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Please enter a valid email address.');
                return;
            }

            if (password.length < 6) {
                passwordInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Password must be at least 6 characters long.');
                return;
            }

            if (password !== confirmPassword) {
                confirmInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Passwords do not match.');
                return;
            }

            const users = loadUsers();
            if (users.some(u => u.email === email)) {
                emailInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'An account with this email already exists. Try logging in.');
                return;
            }
            if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
                usernameInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'This username is already taken. Please choose another.');
                return;
            }

            const salt = generateSalt();
            const passwordHash = await hashPassword(password, salt);
            const newUser = {
                id: 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
                username,
                email,
                salt,
                passwordHash,
                createdAt: new Date().toISOString()
            };

            users.push(newUser);
            saveUsers(users);
            setSession(newUser, rememberInput ? rememberInput.checked : true);
            renderHeaderAuth();

            showAlert(alertEl, 'success', `Account created! Welcome, ${username}. Redirecting to home...`);
            setTimeout(() => {
                navigateWithTransition('index.html');
            }, 900);
        });
    }

    function initLoginForm() {
        const form = document.getElementById('loginForm');
        if (!form) return;

        const identifierInput = document.getElementById('loginIdentifier');
        const passwordInput = document.getElementById('loginPassword');
        const rememberInput = document.getElementById('loginRemember');
        const alertEl = document.getElementById('authAlert');

        form.addEventListener('submit', async e => {
            e.preventDefault();
            clearAlert(alertEl);
            [identifierInput, passwordInput].forEach(el => el.classList.remove('input-error'));

            const identifier = identifierInput.value.trim().toLowerCase();
            const password = passwordInput.value;

            if (!identifier) {
                identifierInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Please enter your username or email.');
                return;
            }

            if (!password) {
                passwordInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Please enter your password.');
                return;
            }

            const users = loadUsers();
            const user = users.find(
                u => u.email === identifier || u.username.toLowerCase() === identifier
            );

            if (!user) {
                identifierInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'No account found with that username or email.');
                return;
            }

            const valid = await verifyPassword(password, user.salt, user.passwordHash);
            if (!valid) {
                passwordInput.classList.add('input-error');
                showAlert(alertEl, 'error', 'Incorrect password. Please try again.');
                return;
            }

            setSession(user, rememberInput ? rememberInput.checked : true);
            renderHeaderAuth();

            showAlert(alertEl, 'success', `Welcome back, ${user.username}! Redirecting...`);
            setTimeout(() => {
                navigateWithTransition('index.html');
            }, 800);
        });
    }

    function initSessionBoxLogout() {
        const btn = document.getElementById('sessionLogoutBtn');
        if (!btn) return;
        btn.addEventListener('click', () => {
            clearSession();
            renderHeaderAuth();
            updateAuthPageSessionUI();
        });
    }

    function initPageTransitionsOnAuthPages() {
        if (!document.body.classList.contains('auth-page')) return;

        window.addEventListener('pageshow', () => {
            document.body.classList.remove('page-exit', 'page-exit-back');
        });

        document.querySelectorAll('a[href]').forEach(link => {
            if (link.classList.contains('auth-nav-link')) return;
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || link.target === '_blank' || href.startsWith('http')) return;
            link.addEventListener('click', e => {
                e.preventDefault();
                navigateWithTransition(href);
            });
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        renderHeaderAuth();
        initPasswordToggles();
        initSignupForm();
        initLoginForm();
        initSessionBoxLogout();
        updateAuthPageSessionUI();
        initPageTransitionsOnAuthPages();
    });
})();
