
'use strict';

// ==========================================
// CAMPUS MARKETPLACE - AUTHENTICATION
// ==========================================

// Get HTML elements
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const accountSection = document.getElementById('account-section');

const messageBox = document.getElementById('auth-message');

const showRegisterLink = document.getElementById('show-register');
const showLoginLink = document.getElementById('show-login');

const accountUsername = document.getElementById('account-username');
const accountRole = document.getElementById('account-role');

const logoutButton = document.getElementById('logout-button');


// ==========================================
// API REQUEST HELPER
// ==========================================

async function authRequest(endpoint, method = 'GET', data = null) {
    const options = {
        method,
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json'
        }
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch('/api/auth' + endpoint, options);

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error('Invalid server response.');
    }

    return {
        ok: response.ok,
        status: response.status,
        data: result
    };
}


// ==========================================
// MESSAGE DISPLAY
// ==========================================

function showMessage(message, type = 'error') {
    messageBox.textContent = message;
    messageBox.className = 'auth-message ' + type;
    messageBox.hidden = false;
}

function clearMessage() {
    messageBox.textContent = '';
    messageBox.hidden = true;
}


// ==========================================
// SWITCH BETWEEN FORMS
// ==========================================

function showLoginForm() {
    clearMessage();

    loginForm.hidden = false;
    registerForm.hidden = true;
    accountSection.hidden = true;
}

function showRegisterForm() {
    clearMessage();

    loginForm.hidden = true;
    registerForm.hidden = false;
    accountSection.hidden = true;
}

showRegisterLink.addEventListener('click', function (event) {
    event.preventDefault();
    showRegisterForm();
});

showLoginLink.addEventListener('click', function (event) {
    event.preventDefault();
    showLoginForm();
});


// ==========================================
// REGISTER NEW USER
// ==========================================

registerForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    clearMessage();

    const username = document
        .getElementById('register-username')
        .value.trim();

    const password = document
        .getElementById('register-password')
        .value;

    const confirmPassword = document
        .getElementById('confirm-password')
        .value;

    const button = document.getElementById('register-button');

    // Check password confirmation
    if (password !== confirmPassword) {
        showMessage('Passwords do not match.');
        return;
    }

    button.disabled = true;
    button.textContent = 'Creating account...';

    try {
        const response = await authRequest(
            '/register',
            'POST',
            {
                username,
                password
            }
        );

        if (response.status === 201) {
            showLoginForm();

            document.getElementById('login-username').value = username;
            document.getElementById('login-password').value = '';

            showMessage(
                'Account created successfully! You can now sign in.',
                'success'
            );

            return;
        }

        if (response.data.error === 'USERNAME_TAKEN') {
            showMessage('This username is already taken.');
            return;
        }

        if (response.data.error === 'VALIDATION') {
            showMessage('Please enter a username and password.');
            return;
        }

        showMessage('Registration failed. Please try again.');

    } catch (error) {
        showMessage('Unable to connect to the server. Please try again.');

    } finally {
        button.disabled = false;
        button.textContent = 'Create Account';
    }
});


// ==========================================
// LOGIN EXISTING USER
// ==========================================

loginForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    clearMessage();

    const username = document
        .getElementById('login-username')
        .value.trim();

    const password = document
        .getElementById('login-password')
        .value;

    const button = document.getElementById('login-button');

    button.disabled = true;
    button.textContent = 'Signing in...';

    try {
        const response = await authRequest(
            '/login',
            'POST',
            {
                username,
                password
            }
        );

        if (response.ok) {
    window.location.href = '/';
    return;
}

        if (response.status === 401) {
            showMessage('Incorrect username or password.');
            return;
        }

        showMessage('Login failed. Please try again.');

    } catch (error) {
        showMessage('Unable to connect to the server. Please try again.');

    } finally {
        button.disabled = false;
        button.textContent = 'Sign In';
    }
});


// ==========================================
// DISPLAY LOGGED-IN ACCOUNT
// ==========================================

function displayAccount(user) {
    clearMessage();

    loginForm.hidden = true;
    registerForm.hidden = true;
    accountSection.hidden = false;

    accountUsername.textContent = user.username;

    accountRole.textContent = Number(user.is_admin) === 1
        ? 'Administrator'
        : 'Regular User';
}


// ==========================================
// CHECK CURRENT SESSION
// ==========================================

async function checkCurrentUser() {
    try {
        const response = await authRequest('/me');

        if (response.ok) {
            // Already logged in: return to the marketplace.
            window.location.href = '/';
        } else if (response.status === 401) {
            showLoginForm();
        } else {
            showMessage('Unable to check your account.');
        }

    } catch (error) {
        showLoginForm();
        showMessage('Unable to connect to the server.');
    }
}

// ==========================================
// LOGOUT
// ==========================================

logoutButton.addEventListener('click', async function () {
    logoutButton.disabled = true;
    logoutButton.textContent = 'Signing out...';

    try {
        const response = await authRequest('/logout', 'POST');

       if (response.ok) {
    window.location.href = '/';
} else {
            showMessage('Logout failed. Please try again.');
        }

    } catch (error) {
        showMessage('Unable to connect to the server.');

    } finally {
        logoutButton.disabled = false;
        logoutButton.textContent = 'Log Out';
    }
});


// ==========================================
// INITIALIZE AUTHENTICATION
// ==========================================

document.addEventListener('DOMContentLoaded', function () {
    checkCurrentUser();
});
