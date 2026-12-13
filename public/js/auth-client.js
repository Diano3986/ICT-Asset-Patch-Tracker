
(() => {
    const API_URL = '/api';
    const originalFetch = window.fetch.bind(window);

    let csrfToken = null;
    let currentUser = null;

    function redirectToLogin() {
        if (window.location.pathname !== '/login.html') {
            window.location.replace('/login.html');
        }
    }

    async function initializeAuthentication() {
        const sessionResponse = await originalFetch(`${API_URL}/auth/me`, {
            method: 'GET',
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json'
            }
        });

        if (sessionResponse.status === 401) {
            redirectToLogin();
            throw new Error('Authentication required.');
        }

        if (!sessionResponse.ok) {
            throw new Error('Unable to verify your login session.');
        }

        const sessionData = await sessionResponse.json();
        currentUser = sessionData.user;

        const csrfResponse = await originalFetch(`${API_URL}/auth/csrf`, {
            method: 'GET',
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json'
            }
        });

        if (!csrfResponse.ok) {
            throw new Error('Unable to initialise security protection.');
        }

        const csrfData = await csrfResponse.json();

        if (!csrfData.csrfToken) {
            throw new Error('Security token was not received.');
        }

        csrfToken = csrfData.csrfToken;

        addAccountControls();
    }

    function addAccountControls() {
        const topbarRight = document.querySelector('.topbar-right');

        if (!topbarRight || !currentUser) {
            return;
        }

        const accountContainer = document.createElement('div');
        accountContainer.className = 'account-controls';

        const usernameLabel = document.createElement('span');
        usernameLabel.className = 'account-username';
        usernameLabel.textContent = `Signed in as ${currentUser.username}`;

        const logoutButton = document.createElement('button');
        logoutButton.type = 'button';
        logoutButton.className = 'btn btn-primary';
        logoutButton.textContent = 'Logout';

        logoutButton.addEventListener('click', async () => {
            logoutButton.disabled = true;
            logoutButton.textContent = 'Logging out...';

            try {
                const response = await originalFetch(
                    `${API_URL}/auth/logout`,
                    {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-CSRF-Token': csrfToken,
                            Accept: 'application/json'
                        }
                    }
                );

                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    throw new Error(data.error || 'Unable to log out.');
                }

                redirectToLogin();

            } catch (error) {
                console.error('Logout error:', error);
                logoutButton.disabled = false;
                logoutButton.textContent = 'Logout';
                alert(error.message);
            }
        });

        accountContainer.append(usernameLabel, logoutButton);
        topbarRight.appendChild(accountContainer);
    }

    // Start authentication immediately.
    const authenticationReady = initializeAuthentication();

    // Protect existing application API requests without modifying app.js.
    window.fetch = async (resource, options = {}) => {
        const url = typeof resource === 'string'
            ? resource
            : resource.url;

        const isApiRequest = url.startsWith(API_URL);

        if (!isApiRequest) {
            return originalFetch(resource, options);
        }

        // Authentication endpoints are handled separately.
        if (url.startsWith(`${API_URL}/auth/`)) {
            return originalFetch(resource, options);
        }

        try {
            await authenticationReady;
        } catch (error) {
            throw error;
        }

        const method = (
            options.method ||
            (typeof resource !== 'string' ? resource.method : 'GET')
        ).toUpperCase();

        const headers = new Headers(
            options.headers ||
            (typeof resource !== 'string' ? resource.headers : undefined)
        );

        if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
            headers.set('X-CSRF-Token', csrfToken);
        }

        const response = await originalFetch(resource, {
            ...options,
            method,
            headers,
            credentials: 'same-origin'
        });

        if (response.status === 401) {
            redirectToLogin();
        }

        return response;
    };
})();
