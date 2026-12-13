
const API_URL = '/api';

const loginForm = document.querySelector('#loginForm');
const usernameInput = document.querySelector('#username');
const passwordInput = document.querySelector('#password');
const loginButton = document.querySelector('#loginButton');
const loginError = document.querySelector('#loginError');

let csrfToken = null;

function showLoginError(message) {
    loginError.textContent = message;
}

function setLoginLoading(loading) {
    loginButton.disabled = loading;
    loginButton.textContent = loading ? 'Signing in...' : 'Sign In';
}

async function getCsrfToken() {
    const response = await fetch(`${API_URL}/auth/csrf`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json'
        }
    });

    const data = await response.json();

    if (!response.ok || !data.csrfToken) {
        throw new Error('Unable to initialise the secure login session.');
    }

    csrfToken = data.csrfToken;
}

async function checkExistingSession() {
    const response = await fetch(`${API_URL}/auth/me`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json'
        }
    });

    if (response.ok) {
        window.location.replace('/');
        return true;
    }

    if (response.status !== 401) {
        throw new Error('Unable to verify your login session.');
    }

    return false;
}

async function initializeLoginPage() {
    try {
        const alreadyAuthenticated = await checkExistingSession();

        if (alreadyAuthenticated) return;

        await getCsrfToken();

    } catch (error) {
        showLoginError(error.message);
        loginButton.disabled = true;
    }
}

loginForm.addEventListener('submit', async event => {
    event.preventDefault();

    showLoginError('');

    if (!csrfToken) {
        showLoginError('Secure login is not ready. Refresh the page and try again.');
        return;
    }

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
        showLoginError('Enter your username and password.');
        return;
    }

    setLoginLoading(true);

    try {
        const response = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken,
                Accept: 'application/json'
            },
            body: JSON.stringify({
                username,
                password
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Unable to sign in.');
        }

        if (!data.csrfToken) {
            throw new Error('Login succeeded, but the security token was not returned.');
        }

        window.location.replace('/');

    } catch (error) {
        showLoginError(error.message);
        passwordInput.value = '';
        passwordInput.focus();
    } finally {
        setLoginLoading(false);
    }
});

initializeLoginPage();
