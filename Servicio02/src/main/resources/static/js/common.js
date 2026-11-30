/**
 * FútbolStats - JavaScript Común
 * Gestión de tema (Dark/Light), Sidebar responsive, Toasts, Modales y Utilidades API
 */

const API_BASE = '/api';

// 1. Inicialización de tema inmediato
(function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
})();

// 2. Toggle de tema
function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    updateThemeIcons();
}

function updateThemeIcons() {
    const isDark = document.documentElement.classList.contains('dark');
    const sunIcons = document.querySelectorAll('.icon-sun');
    const moonIcons = document.querySelectorAll('.icon-moon');

    sunIcons.forEach(icon => icon.classList.toggle('hidden', !isDark));
    moonIcons.forEach(icon => icon.classList.toggle('hidden', isDark));
}

// 3. Manejo del Sidebar Móvil
function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const openBtn = document.getElementById('sidebarOpenBtn');
    const closeBtn = document.getElementById('sidebarCloseBtn');

    function open() {
        if (sidebar) sidebar.classList.remove('-translate-x-full');
        if (backdrop) {
            backdrop.classList.remove('hidden');
            setTimeout(() => backdrop.classList.add('opacity-100'), 10);
        }
    }

    function close() {
        if (sidebar) sidebar.classList.add('-translate-x-full');
        if (backdrop) {
            backdrop.classList.remove('opacity-100');
            setTimeout(() => backdrop.classList.add('hidden'), 200);
        }
    }

    if (openBtn) openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (backdrop) backdrop.addEventListener('click', close);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    });
}

// 4. Resaltado automático de módulo activo
function highlightActiveNav() {
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    const navLinks = document.querySelectorAll('[data-nav-link]');

    navLinks.forEach(link => {
        const href = link.getAttribute('href');
        const isCurrent = (currentPath === href) ||
                          (currentPath === '' && href === 'index.html') ||
                          (currentPath === '/' && href === 'index.html');

        if (isCurrent) {
            link.classList.remove('text-slate-600', 'dark:text-slate-300', 'hover:bg-slate-100', 'dark:hover:bg-slate-800');
            link.classList.add('bg-emerald-600', 'text-white', 'shadow-sm', 'font-semibold');

            const icon = link.querySelector('svg');
            if (icon) {
                icon.classList.remove('text-slate-500', 'dark:text-slate-400');
                icon.classList.add('text-white');
            }
        }
    });
}

// 5. Utilidades de seguridad y formato
function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getTeamInitials(name) {
    if (!name) return 'EQ';
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].substring(0, 2).toUpperCase();
}

function setButtonLoading(button, isLoading, loadingText = 'Procesando...') {
    if (!button) return;
    if (isLoading) {
        if (!button.dataset.originalHtml) {
            button.dataset.originalHtml = button.innerHTML;
        }
        button.disabled = true;
        button.classList.add('opacity-70', 'cursor-not-allowed');
        button.innerHTML = `
            <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
            <span>${escapeHtml(loadingText)}</span>
        `;
    } else {
        button.disabled = false;
        button.classList.remove('opacity-70', 'cursor-not-allowed');
        if (button.dataset.originalHtml) {
            button.innerHTML = button.dataset.originalHtml;
            delete button.dataset.originalHtml;
        }
    }
}

// 6. Modal de confirmación accesible (reemplaza confirm() nativo)
function confirmAction({
    title = 'Confirmar acción',
    message = '¿Deseas continuar?',
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    danger = true
} = {}) {
    return new Promise((resolve) => {
        const existing = document.getElementById('globalConfirmModal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'globalConfirmModal';
        modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in';
        modal.innerHTML = `
            <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5">
                <div class="flex items-start gap-3">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400' : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'}">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <div>
                        <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
                        <p class="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">${escapeHtml(message)}</p>
                    </div>
                </div>
                <div class="flex items-center justify-end gap-2.5 pt-2">
                    <button type="button" data-confirm-cancel class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                        ${escapeHtml(cancelText)}
                    </button>
                    <button type="button" data-confirm-ok class="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}">
                        ${escapeHtml(confirmText)}
                    </button>
                </div>
            </div>
        `;

        const cleanup = (result) => {
            document.removeEventListener('keydown', onKeyDown);
            modal.remove();
            resolve(result);
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape') cleanup(false);
        };

        modal.addEventListener('click', (e) => {
            if (e.target === modal) cleanup(false);
        });
        modal.querySelector('[data-confirm-cancel]').addEventListener('click', () => cleanup(false));
        modal.querySelector('[data-confirm-ok]').addEventListener('click', () => cleanup(true));

        document.addEventListener('keydown', onKeyDown);
        document.body.appendChild(modal);
        modal.querySelector('[data-confirm-ok]').focus();
    });
}

// 7. Notificaciones Toast globales
function showToast(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full px-4 pointer-events-none';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `pointer-events-auto transform transition-all duration-300 translate-y-4 opacity-0 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
        type === 'success'
            ? 'bg-emerald-500 text-white border-emerald-600'
            : type === 'error'
                ? 'bg-rose-500 text-white border-rose-600'
                : 'bg-slate-800 text-white border-slate-700'
    }`;

    const iconSvg = type === 'success'
        ? '<svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>'
        : '<svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';

    toast.innerHTML = `
        ${iconSvg}
        <span class="flex-1">${escapeHtml(message)}</span>
        <button class="text-white/80 hover:text-white" onclick="this.parentElement.remove()" aria-label="Cerrar notificación">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
    `;

    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-4', 'opacity-0');
    });

    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// 8. Formateo de fechas a formato amigable
function formatearFecha(fechaStr) {
    if (!fechaStr) return '-';
    try {
        const [year, month, day] = fechaStr.split('-');
        if (!year || !month || !day) return fechaStr;
        return `${day}/${month}/${year}`;
    } catch {
        return fechaStr;
    }
}

// 9. Verificación de estado de los 3 microservicios vía Gateway
async function checkApiHealth() {
    const statusDot = document.getElementById('apiStatusDot');
    const statusText = document.getElementById('apiStatusText');
    if (!statusDot) return;

    const endpoints = [
        { name: 'Equipos', url: `${API_BASE}/equipos` },
        { name: 'Partidos', url: `${API_BASE}/partidos` },
        { name: 'Tabla', url: `${API_BASE}/tabla-posiciones` }
    ];

    try {
        const results = await Promise.all(
            endpoints.map(async (ep) => {
                try {
                    const res = await fetch(ep.url, { cache: 'no-store' });
                    return {
                        name: ep.name,
                        ok: res.ok,
                        instancia: res.headers.get('X-Instancia')
                    };
                } catch {
                    return { name: ep.name, ok: false, instancia: null };
                }
            })
        );

        const okCount = results.filter(r => r.ok).length;
        const replica = results[0] && results[0].instancia ? ` · ${results[0].instancia}` : '';
        const statusSummary = results.map(r => `${r.name}: ${r.ok ? 'OK' : 'Error'}`).join(' | ');

        if (statusDot.parentElement) {
            statusDot.parentElement.title = statusSummary + (replica ? ` (${results[0].instancia})` : '');
        }

        if (okCount === endpoints.length) {
            statusDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
            if (statusText) statusText.textContent = `Sistema OK (3/3)${replica}`;
        } else if (okCount > 0) {
            statusDot.className = 'w-2.5 h-2.5 rounded-full bg-amber-500';
            if (statusText) statusText.textContent = `Parcial (${okCount}/3)`;
        } else {
            statusDot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
            if (statusText) statusText.textContent = 'API Desconectada';
        }
    } catch {
        statusDot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
        if (statusText) statusText.textContent = 'API Desconectada';
    }
}

// Inicializar al cargar DOM
document.addEventListener('DOMContentLoaded', () => {
    updateThemeIcons();
    initSidebar();
    highlightActiveNav();
    checkApiHealth();
});
