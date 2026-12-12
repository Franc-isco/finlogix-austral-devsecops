
"use strict";

// Configuracion de la API
const API = {
    health: "/health",
    login: "/api/v1/auth/login",
    liquidaciones: "/api/v1/liquidaciones"
};

// Estado de la sesion
let accessToken = null;
let currentUser = null;

// Elementos del DOM
const elements = {
    loginSection: document.getElementById("login-section"),
    dashboardSection: document.getElementById("dashboard-section"),
    loginForm: document.getElementById("login-form"),
    username: document.getElementById("username"),
    password: document.getElementById("password"),
    loginButton: document.getElementById("login-button"),
    loginMessage: document.getElementById("login-message"),
    logoutButton: document.getElementById("logout-button"),
    refreshButton: document.getElementById("refresh-button"),
    statusDot: document.getElementById("status-dot"),
    apiStatus: document.getElementById("api-status"),
    welcomeMessage: document.getElementById("welcome-message"),
    dashboardMessage: document.getElementById("dashboard-message"),
    tableBody: document.getElementById("liquidaciones-body"),
    totalLiquidaciones: document.getElementById("total-liquidaciones"),
    montoTotal: document.getElementById("monto-total"),
    pagosPendientes: document.getElementById("pagos-pendientes")
};

// Formato de moneda chilena
const currencyFormatter = new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0
});

// Mostrar mensajes
function showMessage(element, message, type = "") {
    element.textContent = message;
    element.className = `message ${type}`;
}

// Verificar disponibilidad del Backend
async function checkHealth() {
    try {
        const response = await fetch(API.health, {
            method: "GET",
            cache: "no-store",
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            throw new Error("Servicio no disponible");
        }

        elements.statusDot.className = "status-dot online";
        elements.apiStatus.textContent = "API operativa";

    } catch {
        elements.statusDot.className = "status-dot offline";
        elements.apiStatus.textContent = "API no disponible";
    }
}

// Autenticacion
async function login(event) {
    event.preventDefault();

    const username = elements.username.value.trim();
    const password = elements.password.value;

    if (!username || !password) {
        showMessage(
            elements.loginMessage,
            "Completa todos los campos.",
            "error"
        );
        return;
    }

    elements.loginButton.disabled = true;
    elements.loginButton.textContent = "Verificando...";
    showMessage(elements.loginMessage, "");

    try {
        const response = await fetch(API.login, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                username: username,
                password: password
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(10000)
        });

        if (response.status === 401) {
            throw new Error("Usuario o contraseña incorrectos.");
        }

        if (!response.ok) {
            throw new Error("No fue posible iniciar sesión.");
        }

        const data = await response.json();

        if (typeof data.access_token !== "string" ||
            !data.access_token) {
            throw new Error("Respuesta de autenticación inválida.");
        }

        // Mantener el token exclusivamente en memoria
        accessToken = data.access_token;
        currentUser = username;

        elements.loginForm.reset();

        showDashboard();

        await loadLiquidaciones();

    } catch (error) {
        showMessage(
            elements.loginMessage,
            error.name === "TimeoutError" ||
            error instanceof TypeError
                ? "No se pudo conectar con el servicio."
                : error.message,
            "error"
        );

    } finally {
        elements.password.value = "";
        elements.loginButton.disabled = false;
        elements.loginButton.textContent = "Iniciar sesión";
    }
}

// Mostrar panel de liquidaciones
function showDashboard() {
    elements.loginSection.hidden = true;
    elements.dashboardSection.hidden = false;

    elements.welcomeMessage.textContent =
        `Bienvenido, ${currentUser}.`;
}

// Consultar liquidaciones protegidas
async function loadLiquidaciones() {
    if (!accessToken) {
        logout();
        return;
    }

    const requestToken = accessToken;

    elements.refreshButton.disabled = true;

    showMessage(
        elements.dashboardMessage,
        "Consultando liquidaciones..."
    );

    try {
        const response = await fetch(API.liquidaciones, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${requestToken}`
            },
            cache: "no-store",
            signal: AbortSignal.timeout(10000)
        });

        // Ignorar respuestas de sesiones anteriores
        if (requestToken !== accessToken) {
            return;
        }

        if (response.status === 401) {
            logout();

            showMessage(
                elements.loginMessage,
                "Tu sesión ha expirado. Ingresa nuevamente.",
                "error"
            );

            return;
        }

        if (response.status === 403) {
            throw new Error(
                "No tienes permisos para consultar esta información."
            );
        }

        if (!response.ok) {
            throw new Error("No se pudieron obtener las liquidaciones.");
        }

        const data = await response.json();

        if (requestToken !== accessToken) {
            return;
        }

        if (!Array.isArray(data.liquidaciones)) {
            throw new Error("Formato de respuesta inválido.");
        }

        renderLiquidaciones(data.liquidaciones);

        showMessage(
            elements.dashboardMessage,
            "Liquidaciones actualizadas correctamente.",
            "success"
        );

    } catch (error) {
        if (requestToken !== accessToken) {
            return;
        }

        clearDashboard();

        showMessage(
            elements.dashboardMessage,
            error.name === "TimeoutError" ||
            error instanceof TypeError
                ? "No se pudo conectar con el servicio."
                : error.message,
            "error"
        );

    } finally {
        elements.refreshButton.disabled = false;
    }
}

// Crear celdas sin interpretar contenido HTML
function createCell(value) {
    const cell = document.createElement("td");
    cell.textContent = String(value ?? "-");
    return cell;
}

// Mostrar liquidaciones
function renderLiquidaciones(liquidaciones) {
    elements.tableBody.replaceChildren();

    let montoTotal = 0;
    let pagosPendientes = 0;

    for (const item of liquidaciones) {
        const row = document.createElement("tr");

        const monto = Number(item.monto);
        const montoValido = Number.isFinite(monto) ? monto : 0;

        montoTotal += montoValido;

        row.appendChild(createCell(item.id));
        row.appendChild(createCell(item.transportista));
        row.appendChild(createCell(item.fecha));

        row.appendChild(
            createCell(currencyFormatter.format(montoValido))
        );

        const statusCell = document.createElement("td");
        const statusBadge = document.createElement("span");

        const estado = String(item.estado ?? "").toLowerCase();

        statusBadge.className = "payment-status";

        if (estado === "pagado") {
            statusBadge.classList.add("paid");
            statusBadge.textContent = "Pagado";

        } else if (estado === "pendiente") {
            statusBadge.classList.add("pending");
            statusBadge.textContent = "Pendiente";
            pagosPendientes++;

        } else {
            statusBadge.textContent = "Sin clasificar";
        }

        statusCell.appendChild(statusBadge);
        row.appendChild(statusCell);

        elements.tableBody.appendChild(row);
    }

    elements.totalLiquidaciones.textContent =
        liquidaciones.length;

    elements.montoTotal.textContent =
        currencyFormatter.format(montoTotal);

    elements.pagosPendientes.textContent =
        pagosPendientes;
}

// Limpiar informacion del panel
function clearDashboard() {
    elements.tableBody.replaceChildren();
    elements.totalLiquidaciones.textContent = "0";
    elements.montoTotal.textContent = "$0";
    elements.pagosPendientes.textContent = "0";
}

// Cerrar sesion local
function logout() {
    accessToken = null;
    currentUser = null;

    clearDashboard();

    elements.dashboardSection.hidden = true;
    elements.loginSection.hidden = false;

    elements.loginForm.reset();

    showMessage(elements.loginMessage, "");
    showMessage(elements.dashboardMessage, "");

    elements.username.focus();
}

// Eventos
elements.loginForm.addEventListener("submit", login);

elements.logoutButton.addEventListener("click", logout);

elements.refreshButton.addEventListener(
    "click",
    loadLiquidaciones
);

// Comprobacion inicial y periodica de disponibilidad
checkHealth();

setInterval(checkHealth, 30000);
