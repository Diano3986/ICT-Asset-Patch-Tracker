
const API_URL = '/api';

// ==================================================
// APPLICATION STATE
// ==================================================

let assets = [];
let patches = [];
let assignments = [];
let backups = [];
let maintenanceRecords = [];

// ==================================================
// DOM HELPERS
// ==================================================

const $ = (selector) => document.querySelector(selector);

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

function formatDate(value) {
    if (!value) return '—';

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return escapeHTML(value);

    return date.toLocaleDateString();
}

function showToast(message, type = 'success') {
    const container = $('#toastContainer');
    const toast = document.createElement('div');

    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-visible');
    }, 10);

    setTimeout(() => {
        toast.classList.remove('toast-visible');

        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        },
        ...options
    });

    let data;

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(data.error || 'Something went wrong.');
    }

    return data;
}

function setButtonLoading(button, loading, loadingText = 'Saving...') {
    if (!button) return;

    if (loading) {
        button.dataset.originalText = button.textContent;
        button.disabled = true;
        button.textContent = loadingText;
    } else {
        button.disabled = false;
        button.textContent = button.dataset.originalText || 'Save';
    }
}

function showEmptyRow(element, colspan, message) {
    element.innerHTML = `
        <tr>
            <td colspan="${colspan}" class="empty-state">
                ${escapeHTML(message)}
            </td>
        </tr>
    `;
}

function statusBadge(status) {
    const normalized = String(status || '').toLowerCase();

    const allowed = [
        'active',
        'inactive',
        'under maintenance',
        'retired',
        'pending',
        'installed',
        'failed',
        'successful',
        'overdue',
        'completed',
        'in progress'
    ];

    const safeStatus = allowed.includes(normalized)
        ? normalized.replaceAll(' ', '-')
        : 'unknown';

    return `
        <span class="status-badge status-${safeStatus}">
            ${escapeHTML(status || 'Unknown')}
        </span>
    `;
}

function severityBadge(severity) {
    const normalized = String(severity || '').toLowerCase();
    const allowed = ['critical', 'high', 'medium', 'low'];

    const safeSeverity = allowed.includes(normalized)
        ? normalized
        : 'unknown';

    return `
        <span class="severity-badge severity-${safeSeverity}">
            ${escapeHTML(severity || 'Unknown')}
        </span>
    `;
}

function openModal(id) {
    const modal = document.getElementById(id);

    if (modal) {
        modal.classList.add('show');
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);

    if (modal) {
        modal.classList.remove('show');
    }
}

function closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.classList.remove('show');
    });
}

// ==================================================
// NAVIGATION
// ==================================================

function navigateTo(page) {
    document.querySelectorAll('.page').forEach(section => {
        section.classList.remove('active');
    });

    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.page === page);
    });

    const selectedPage = document.getElementById(`page-${page}`);

    if (!selectedPage) return;

    selectedPage.classList.add('active');

    const headings = {
        overview: 'Overview',
        assets: 'Asset Inventory',
        patches: 'Patch Management',
        backups: 'Backup Monitoring',
        maintenance: 'Maintenance'
    };

    $('#pageHeading').textContent = headings[page] || 'ICT Tracker';

    $('#sidebar').classList.remove('sidebar-open');

    if (page === 'overview') {
        loadDashboard();
    }

    if (page === 'assets') {
        loadAssets();
    }

    if (page === 'patches') {
        loadPatchManagement();
    }

    if (page === 'backups') {
        loadBackupManagement();
    }

    if (page === 'maintenance') {
        loadMaintenanceManagement();
    }
}

document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
        navigateTo(item.dataset.page);
    });
});

document.querySelectorAll('[data-go]').forEach(button => {
    button.addEventListener('click', () => {
        navigateTo(button.dataset.go);
    });
});

$('#menuToggle').addEventListener('click', () => {
    $('#sidebar').classList.toggle('sidebar-open');
});

// ==================================================
// DASHBOARD
// ==================================================

async function loadDashboard() {
    try {
        const [dashboard, patchStats] = await Promise.all([
            apiRequest('/dashboard'),
            apiRequest('/patches/stats')
        ]);

        $('#totalAssets').textContent = dashboard.totalAssets ?? 0;
        $('#activeAssets').textContent = dashboard.activeAssets ?? 0;
        $('#pendingPatches').textContent = dashboard.pendingPatches ?? 0;
        $('#failedBackups').textContent = dashboard.failedBackups ?? 0;

        $('#overviewTotalPatches').textContent = patchStats.totalPatches ?? 0;
        $('#overviewInstalled').textContent = patchStats.installed ?? 0;
        $('#overviewPending').textContent = patchStats.pending ?? 0;
        $('#overviewFailed').textContent = patchStats.failed ?? 0;

        const compliance = Number(patchStats.compliance) || 0;

        $('#overviewCompliance').textContent = `${compliance}%`;
        $('#overviewComplianceBar').style.width =
            `${Math.min(100, Math.max(0, compliance))}%`;

    } catch (error) {
        showToast(`Dashboard error: ${error.message}`, 'error');
    }
}

$('#refreshDashboard').addEventListener('click', loadDashboard);

// ==================================================
// ASSET MANAGEMENT
// ==================================================

async function loadAssets() {
    const tableBody = $('#assetsTableBody');

    try {
        assets = await apiRequest('/assets');

        renderAssets();

    } catch (error) {
        showEmptyRow(tableBody, 7, 'Failed to load assets.');
        showToast(error.message, 'error');
    }
}

function renderAssets() {
    const tableBody = $('#assetsTableBody');

    const search = $('#assetSearch').value.trim().toLowerCase();
    const status = $('#assetStatusFilter').value;

    const filteredAssets = assets.filter(asset => {
        const searchable = [
            asset.asset_tag,
            asset.hostname,
            asset.device_type,
            asset.assigned_user,
            asset.department,
            asset.manufacturer,
            asset.model
        ].join(' ').toLowerCase();

        const matchesSearch = searchable.includes(search);
        const matchesStatus = !status || asset.status === status;

        return matchesSearch && matchesStatus;
    });

    if (!filteredAssets.length) {
        showEmptyRow(tableBody, 7, 'No matching assets found.');
        $('#assetTableFooter').textContent = '0 assets found';
        return;
    }

    tableBody.innerHTML = filteredAssets.map(asset => `
        <tr>
            <td><strong>${escapeHTML(asset.asset_tag)}</strong></td>
            <td>${escapeHTML(asset.hostname)}</td>
            <td>${escapeHTML(asset.device_type)}</td>
            <td>${escapeHTML(asset.assigned_user || '—')}</td>
            <td>${escapeHTML(asset.department || '—')}</td>
            <td>${statusBadge(asset.status)}</td>
            <td>
                <div class="action-buttons">
                    <button class="action-btn edit-btn"
                        data-edit-asset="${asset.id}">Edit</button>
                    <button class="action-btn delete-btn"
                        data-delete-asset="${asset.id}">Delete</button>
                </div>
            </td>
        </tr>
    `).join('');

    $('#assetTableFooter').textContent =
        `Showing ${filteredAssets.length} of ${assets.length} assets`;
}

$('#assetSearch').addEventListener('input', renderAssets);
$('#assetStatusFilter').addEventListener('change', renderAssets);

function resetAssetForm() {
    $('#assetForm').reset();
    $('#assetId').value = '';
    $('#assetStatus').value = 'Active';
}

function openAddAssetModal() {
    resetAssetForm();
    $('#assetModalTitle').textContent = 'Register Asset';
    $('#saveAssetBtn').textContent = 'Save Asset';
    openModal('assetModal');
}

$('#addAssetBtn').addEventListener('click', openAddAssetModal);

document.querySelector('[data-action="add-asset"]')
    .addEventListener('click', openAddAssetModal);

function editAsset(id) {
    const asset = assets.find(item => Number(item.id) === Number(id));

    if (!asset) {
        showToast('Asset not found.', 'error');
        return;
    }

    resetAssetForm();

    $('#assetId').value = asset.id;
    $('#assetTag').value = asset.asset_tag || '';
    $('#hostname').value = asset.hostname || '';
    $('#deviceType').value = asset.device_type || '';
    $('#manufacturer').value = asset.manufacturer || '';
    $('#model').value = asset.model || '';
    $('#serialNumber').value = asset.serial_number || '';
    $('#operatingSystem').value = asset.operating_system || '';
    $('#osVersion').value = asset.os_version || '';
    $('#ipAddress').value = asset.ip_address || '';
    $('#assignedUser').value = asset.assigned_user || '';
    $('#department').value = asset.department || '';
    $('#location').value = asset.location || '';
    $('#purchaseDate').value = asset.purchase_date || '';
    $('#warrantyExpiry').value = asset.warranty_expiry || '';
    $('#assetStatus').value = asset.status || 'Active';
    $('#assetNotes').value = asset.notes || '';

    $('#assetModalTitle').textContent = 'Edit Asset';
    $('#saveAssetBtn').textContent = 'Update Asset';

    openModal('assetModal');
}

async function deleteAsset(id) {
    const asset = assets.find(item => Number(item.id) === Number(id));

    if (!asset) return;

    const confirmed = confirm(
        `Are you sure you want to delete asset ${asset.asset_tag}?\n\nRelated patch assignments may also be deleted.`
    );

    if (!confirmed) return;

    try {
        await apiRequest(`/assets/${id}`, {
            method: 'DELETE'
        });

        showToast('Asset deleted successfully.');

        await Promise.all([
            loadAssets(),
            loadDashboard(),
            loadPatchManagement()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    }
}

$('#assetsTableBody').addEventListener('click', event => {
    const editButton = event.target.closest('[data-edit-asset]');
    const deleteButton = event.target.closest('[data-delete-asset]');

    if (editButton) {
        editAsset(editButton.dataset.editAsset);
    }

    if (deleteButton) {
        deleteAsset(deleteButton.dataset.deleteAsset);
    }
});

$('#assetForm').addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('#assetId').value;

    const formData = new FormData(event.target);
    const body = Object.fromEntries(formData.entries());

    const button = $('#saveAssetBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest(id ? `/assets/${id}` : '/assets', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(body)
        });

        closeModal('assetModal');

        showToast(id ? 'Asset updated successfully.' : 'Asset registered successfully.');

        await Promise.all([
            loadAssets(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

// ==================================================
// PATCH MANAGEMENT
// ==================================================

async function loadPatchManagement() {
    const results = await Promise.allSettled([
        loadPatchStats(),
        loadPatches(),
        loadAssignments()
    ]);

    const failed = results.filter(result => result.status === 'rejected');

    if (failed.length) {
        showToast('Some patch management information could not be loaded.', 'error');
    }
}

async function loadPatchStats() {
    const stats = await apiRequest('/patches/stats');

    $('#patchTotal').textContent = stats.totalPatches ?? 0;
    $('#patchInstalled').textContent = stats.installed ?? 0;
    $('#patchPending').textContent = stats.pending ?? 0;
    $('#patchFailed').textContent = stats.failed ?? 0;

    const compliance = Number(stats.compliance) || 0;

    $('#patchCompliance').textContent = `${compliance}%`;
    $('#patchComplianceBar').style.width =
        `${Math.min(100, Math.max(0, compliance))}%`;
}

async function loadPatches() {
    const tableBody = $('#patchesTableBody');

    try {
        patches = await apiRequest('/patches');
        renderPatches();

    } catch (error) {
        showEmptyRow(tableBody, 9, 'Failed to load patches.');
        throw error;
    }
}

function renderPatches() {
    const tableBody = $('#patchesTableBody');

    const search = $('#patchSearch').value.trim().toLowerCase();
    const severity = $('#patchSeverityFilter').value;

    const filteredPatches = patches.filter(patch => {
        const searchable = [
            patch.patch_code,
            patch.title,
            patch.description
        ].join(' ').toLowerCase();

        return searchable.includes(search) &&
            (!severity || patch.severity === severity);
    });

    if (!filteredPatches.length) {
        showEmptyRow(tableBody, 9, 'No matching patches found.');
        $('#patchTableFooter').textContent = '0 patches found';
        return;
    }

    tableBody.innerHTML = filteredPatches.map(patch => `
        <tr>
            <td><strong>${escapeHTML(patch.patch_code)}</strong></td>
            <td>${escapeHTML(patch.title)}</td>
            <td>${severityBadge(patch.severity)}</td>
            <td>${formatDate(patch.release_date)}</td>
            <td>${Number(patch.total_assigned) || 0}</td>
            <td><span class="count-warning">${Number(patch.pending_count) || 0}</span></td>
            <td><span class="count-success">${Number(patch.installed_count) || 0}</span></td>
            <td><span class="count-danger">${Number(patch.failed_count) || 0}</span></td>
            <td>
                <div class="action-buttons">
                    <button class="action-btn view-btn"
                        data-view-patch="${patch.id}">View</button>
                    <button class="action-btn edit-btn"
                        data-edit-patch="${patch.id}">Edit</button>
                </div>
            </td>
        </tr>
    `).join('');

    $('#patchTableFooter').textContent =
        `Showing ${filteredPatches.length} of ${patches.length} patches`;
}

$('#patchSearch').addEventListener('input', renderPatches);
$('#patchSeverityFilter').addEventListener('change', renderPatches);

function resetPatchForm() {
    $('#patchForm').reset();
    $('#patchId').value = '';
}

function openAddPatchModal() {
    resetPatchForm();

    $('#patchModalTitle').textContent = 'Register Patch';
    $('#savePatchBtn').textContent = 'Save Patch';

    openModal('patchModal');
}

$('#addPatchBtn').addEventListener('click', openAddPatchModal);

document.querySelector('[data-action="add-patch"]')
    .addEventListener('click', () => {
        navigateTo('patches');
        openAddPatchModal();
    });

function editPatch(id) {
    const patch = patches.find(item => Number(item.id) === Number(id));

    if (!patch) {
        showToast('Patch not found.', 'error');
        return;
    }

    resetPatchForm();

    $('#patchId').value = patch.id;
    $('#patchCode').value = patch.patch_code || '';
    $('#patchTitle').value = patch.title || '';
    $('#patchSeverity').value = patch.severity || '';
    $('#patchReleaseDate').value = patch.release_date || '';
    $('#patchDescription').value = patch.description || '';

    $('#patchModalTitle').textContent = 'Edit Patch';
    $('#savePatchBtn').textContent = 'Update Patch';

    openModal('patchModal');
}

$('#patchesTableBody').addEventListener('click', event => {
    const editButton = event.target.closest('[data-edit-patch]');
    const viewButton = event.target.closest('[data-view-patch]');

    if (editButton) {
        editPatch(editButton.dataset.editPatch);
    }

    if (viewButton) {
        viewPatchDetails(viewButton.dataset.viewPatch);
    }
});

$('#patchForm').addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('#patchId').value;

    const body = {
        patch_code: $('#patchCode').value.trim(),
        title: $('#patchTitle').value.trim(),
        severity: $('#patchSeverity').value,
        release_date: $('#patchReleaseDate').value || null,
        description: $('#patchDescription').value.trim() || null
    };

    const button = $('#savePatchBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest(id ? `/patches/${id}` : '/patches', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(body)
        });

        closeModal('patchModal');

        showToast(id ? 'Patch updated successfully.' : 'Patch registered successfully.');

        await Promise.all([
            loadPatchManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

// ==================================================
// PATCH DETAILS
// ==================================================

async function viewPatchDetails(id) {
    const content = $('#patchDetailsContent');

    content.innerHTML = '<p class="empty-state">Loading patch details...</p>';

    openModal('patchDetailsModal');

    try {
        const patch = await apiRequest(`/patches/${id}`);

        $('#patchDetailsTitle').textContent = patch.title;
        $('#patchDetailsSubtitle').textContent =
            `${patch.patch_code} · ${patch.severity} severity`;

        const patchAssignments = patch.assignments || [];

        let assignmentHTML;

        if (!patchAssignments.length) {
            assignmentHTML = `
                <p class="empty-state">
                    This patch has not been assigned to any assets yet.
                </p>
            `;
        } else {
            assignmentHTML = `
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Asset Tag</th>
                                <th>Hostname</th>
                                <th>Device Type</th>
                                <th>Department</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${patchAssignments.map(item => `
                                <tr>
                                    <td><strong>${escapeHTML(item.asset_tag)}</strong></td>
                                    <td>${escapeHTML(item.hostname)}</td>
                                    <td>${escapeHTML(item.device_type)}</td>
                                    <td>${escapeHTML(item.department || '—')}</td>
                                    <td>${statusBadge(item.status)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        content.innerHTML = `
            <div class="patch-detail-summary">
                <div>
                    <span>Patch Code</span>
                    <strong>${escapeHTML(patch.patch_code)}</strong>
                </div>
                <div>
                    <span>Severity</span>
                    ${severityBadge(patch.severity)}
                </div>
                <div>
                    <span>Release Date</span>
                    <strong>${formatDate(patch.release_date)}</strong>
                </div>
            </div>

            <div class="patch-description">
                <h4>Description</h4>
                <p>${escapeHTML(patch.description || 'No description provided.')}</p>
            </div>

            <h3 class="detail-section-heading">
                Assigned Assets (${patchAssignments.length})
            </h3>

            ${assignmentHTML}
        `;

    } catch (error) {
        content.innerHTML = `
            <p class="error-message">${escapeHTML(error.message)}</p>
        `;
    }
}

// ==================================================
// PATCH ASSIGNMENTS
// ==================================================

async function loadAssignments() {
    const tableBody = $('#assignmentsTableBody');

    try {
        assignments = await apiRequest('/asset-patches');
        renderAssignments();

    } catch (error) {
        showEmptyRow(tableBody, 7, 'Failed to load assignments.');
        throw error;
    }
}

function renderAssignments() {
    const tableBody = $('#assignmentsTableBody');

    const search = $('#assignmentSearch').value.trim().toLowerCase();
    const status = $('#assignmentStatusFilter').value;

    const filteredAssignments = assignments.filter(item => {
        const searchable = [
            item.asset_tag,
            item.hostname,
            item.patch_code,
            item.patch_title,
            item.department
        ].join(' ').toLowerCase();

        return searchable.includes(search) &&
            (!status || item.status === status);
    });

    if (!filteredAssignments.length) {
        showEmptyRow(tableBody, 7, 'No matching assignments found.');
        $('#assignmentTableFooter').textContent = '0 assignments found';
        return;
    }

    tableBody.innerHTML = filteredAssignments.map(item => `
        <tr>
            <td>
                <strong>${escapeHTML(item.asset_tag)}</strong>
                <small class="table-subtext">${escapeHTML(item.hostname)}</small>
            </td>
            <td>
                <strong>${escapeHTML(item.patch_code)}</strong>
                <small class="table-subtext">${escapeHTML(item.patch_title)}</small>
            </td>
            <td>${severityBadge(item.severity)}</td>
            <td>${statusBadge(item.status)}</td>
            <td>${formatDate(item.installed_date)}</td>
            <td>${escapeHTML(item.notes || '—')}</td>
            <td>
                <button class="action-btn edit-btn"
                    data-update-assignment="${item.id}">
                    Update
                </button>
            </td>
        </tr>
    `).join('');

    $('#assignmentTableFooter').textContent =
        `Showing ${filteredAssignments.length} of ${assignments.length} assignments`;
}

$('#assignmentSearch').addEventListener('input', renderAssignments);
$('#assignmentStatusFilter').addEventListener('change', renderAssignments);

$('#assignmentsTableBody').addEventListener('click', event => {
    const button = event.target.closest('[data-update-assignment]');

    if (button) {
        openUpdateAssignmentModal(button.dataset.updateAssignment);
    }
});

async function openAssignPatchModal() {
    try {
        const [assetList, patchList] = await Promise.all([
            apiRequest('/assets'),
            apiRequest('/patches')
        ]);

        assets = assetList;
        patches = patchList;

        const assetSelect = $('#assignmentAsset');
        const patchSelect = $('#assignmentPatch');

        assetSelect.innerHTML = `
            <option value="">Choose an asset</option>
            ${assets.map(asset => `
                <option value="${asset.id}">
                    ${escapeHTML(asset.asset_tag)} — ${escapeHTML(asset.hostname)}
                </option>
            `).join('')}
        `;

        patchSelect.innerHTML = `
            <option value="">Choose a patch</option>
            ${patches.map(patch => `
                <option value="${patch.id}">
                    ${escapeHTML(patch.patch_code)} — ${escapeHTML(patch.title)}
                </option>
            `).join('')}
        `;

        if (!assets.length || !patches.length) {
            showToast('Register at least one asset and one patch first.', 'error');
            return;
        }

        $('#assignmentForm').reset();
        openModal('assignmentModal');

    } catch (error) {
        showToast(error.message, 'error');
    }
}

$('#assignPatchBtn').addEventListener('click', openAssignPatchModal);

$('#assignmentForm').addEventListener('submit', async event => {
    event.preventDefault();

    const body = {
        asset_id: Number($('#assignmentAsset').value),
        patch_id: Number($('#assignmentPatch').value),
        notes: $('#assignmentNotes').value.trim() || null
    };

    const button = $('#saveAssignmentBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest('/asset-patches', {
            method: 'POST',
            body: JSON.stringify(body)
        });

        closeModal('assignmentModal');

        showToast('Patch assigned successfully. Initial status: Pending.');

        await Promise.all([
            loadPatchManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

function openUpdateAssignmentModal(id) {
    const assignment = assignments.find(
        item => Number(item.id) === Number(id)
    );

    if (!assignment) {
        showToast('Assignment not found.', 'error');
        return;
    }

    $('#updateAssignmentId').value = assignment.id;
    $('#updateAssignmentStatus').value = assignment.status || 'Pending';
    $('#installationDate').value = assignment.installed_date || '';
    $('#updateAssignmentNotes').value = assignment.notes || '';

    $('#updateAssignmentDescription').textContent =
        `${assignment.patch_code} — ${assignment.asset_tag}`;

    toggleInstallationDateField();

    openModal('updateAssignmentModal');
}

function toggleInstallationDateField() {
    const installed = $('#updateAssignmentStatus').value === 'Installed';

    $('#installationDateGroup').style.display = installed ? 'flex' : 'none';
    $('#installationDate').required = installed;
}

$('#updateAssignmentStatus').addEventListener(
    'change',
    toggleInstallationDateField
);

$('#updateAssignmentForm').addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('#updateAssignmentId').value;
    const status = $('#updateAssignmentStatus').value;

    const body = {
        status,
        installed_date: status === 'Installed'
            ? ($('#installationDate').value || new Date().toISOString().slice(0, 10))
            : null,
        notes: $('#updateAssignmentNotes').value.trim() || null
    };

    const button = $('#updateAssignmentBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest(`/asset-patches/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body)
        });

        closeModal('updateAssignmentModal');

        showToast('Patch assignment updated successfully.');

        await Promise.all([
            loadPatchManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

// ==================================================
// BACKUP MONITORING
// ==================================================

async function loadBackupManagement() {
    const results = await Promise.allSettled([
        loadBackupStats(),
        loadBackups()
    ]);

    if (results.some(result => result.status === 'rejected')) {
        showToast('Some backup information could not be loaded.', 'error');
    }
}

async function loadBackupStats() {
    const stats = await apiRequest('/backups/stats');

    $('#backupTotalChecks').textContent = stats.totalChecks ?? 0;
    $('#backupSuccessful').textContent = stats.successful ?? 0;
    $('#backupFailed').textContent = stats.failed ?? 0;
    $('#backupOverdueAssets').textContent = stats.overdueAssets ?? 0;
}

async function loadBackups() {
    const tableBody = $('#backupsTableBody');

    try {
        backups = await apiRequest('/backups');
        renderBackups();

    } catch (error) {
        showEmptyRow(tableBody, 7, 'Failed to load backup records.');
        throw error;
    }
}

function renderBackups() {
    const tableBody = $('#backupsTableBody');

    const search = $('#backupSearch').value.trim().toLowerCase();
    const status = $('#backupStatusFilter').value;

    const filteredBackups = backups.filter(backup => {
        const searchable = [
            backup.asset_tag,
            backup.hostname,
            backup.device_type,
            backup.department,
            backup.verified_by,
            backup.notes
        ].join(' ').toLowerCase();

        return searchable.includes(search) &&
            (!status || backup.status === status);
    });

    if (!filteredBackups.length) {
        showEmptyRow(tableBody, 7, 'No matching backup records found.');
        $('#backupTableFooter').textContent = '0 backup records found';
        return;
    }

    tableBody.innerHTML = filteredBackups.map(backup => `
        <tr>
            <td>
                <strong>${escapeHTML(backup.asset_tag)}</strong>
                <small class="table-subtext">
                    ${escapeHTML(backup.hostname)}
                </small>
            </td>
            <td>${escapeHTML(backup.device_type)}</td>
            <td>${escapeHTML(backup.department || '—')}</td>
            <td>${formatDate(backup.backup_date)}</td>
            <td>${statusBadge(backup.status)}</td>
            <td>${escapeHTML(backup.verified_by || '—')}</td>
            <td>${escapeHTML(backup.notes || '—')}</td>
        </tr>
    `).join('');

    $('#backupTableFooter').textContent =
        `Showing ${filteredBackups.length} of ${backups.length} backup records`;
}

$('#backupSearch').addEventListener('input', renderBackups);
$('#backupStatusFilter').addEventListener('change', renderBackups);

// --------------------------------------------------
// RECORD A BACKUP CHECK
// --------------------------------------------------

async function openAddBackupModal() {
    try {
        assets = await apiRequest('/assets');

        const assetSelect = $('#backupAsset');

        assetSelect.innerHTML = `
            <option value="">Choose an asset</option>
            ${assets.map(asset => `
                <option value="${asset.id}">
                    ${escapeHTML(asset.asset_tag)} —
                    ${escapeHTML(asset.hostname)}
                </option>
            `).join('')}
        `;

        if (!assets.length) {
            showToast('Register an asset before recording a backup.', 'error');
            return;
        }

        $('#backupForm').reset();

        openModal('backupModal');

    } catch (error) {
        showToast(error.message, 'error');
    }
}

$('#addBackupBtn').addEventListener('click', openAddBackupModal);

$('#backupForm').addEventListener('submit', async event => {
    event.preventDefault();

    const body = {
        asset_id: Number($('#backupAsset').value),
        backup_date: $('#backupDate').value,
        status: $('#backupStatus').value,
        verified_by: $('#backupVerifiedBy').value.trim() || null,
        notes: $('#backupNotes').value.trim() || null
    };

    const button = $('#saveBackupBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest('/backups', {
            method: 'POST',
            body: JSON.stringify(body)
        });

        closeModal('backupModal');

        showToast('Backup check recorded successfully.');

        await Promise.all([
            loadBackupManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

// ==================================================
// MAINTENANCE MANAGEMENT
// ==================================================

async function loadMaintenanceManagement() {
    const results = await Promise.allSettled([
        loadMaintenanceStats(),
        loadMaintenanceRecords()
    ]);

    if (results.some(result => result.status === 'rejected')) {
        showToast('Some maintenance information could not be loaded.', 'error');
    }
}

// --------------------------------------------------
// MAINTENANCE STATISTICS
// --------------------------------------------------

async function loadMaintenanceStats() {
    const stats = await apiRequest('/maintenance/stats');

    $('#maintenanceTotalRecords').textContent = stats.totalRecords ?? 0;
    $('#maintenanceCompleted').textContent = stats.completed ?? 0;
    $('#maintenanceInProgress').textContent = stats.inProgress ?? 0;
    $('#maintenancePending').textContent = stats.pending ?? 0;
}

// --------------------------------------------------
// LOAD MAINTENANCE RECORDS
// --------------------------------------------------

async function loadMaintenanceRecords() {
    const tableBody = $('#maintenanceTableBody');

    try {
        maintenanceRecords = await apiRequest('/maintenance');

        renderMaintenanceRecords();

    } catch (error) {
        showEmptyRow(tableBody, 8, 'Failed to load maintenance records.');
        throw error;
    }
}

// --------------------------------------------------
// RENDER MAINTENANCE RECORDS
// --------------------------------------------------

function renderMaintenanceRecords() {
    const tableBody = $('#maintenanceTableBody');

    const search = $('#maintenanceSearch').value.trim().toLowerCase();
    const status = $('#maintenanceStatusFilter').value;

    const filteredRecords = maintenanceRecords.filter(record => {
        const searchable = [
            record.asset_tag,
            record.hostname,
            record.device_type,
            record.department,
            record.location,
            record.maintenance_type,
            record.description,
            record.technician,
            record.status
        ].join(' ').toLowerCase();

        const matchesSearch = searchable.includes(search);
        const matchesStatus = !status || record.status === status;

        return matchesSearch && matchesStatus;
    });

    if (!filteredRecords.length) {
        showEmptyRow(
            tableBody,
            8,
            'No matching maintenance records found.'
        );

        $('#maintenanceTableFooter').textContent =
            '0 maintenance records found';

        return;
    }

    tableBody.innerHTML = filteredRecords.map(record => `
        <tr>
            <td>
                <strong>${escapeHTML(record.asset_tag)}</strong>
                <small class="table-subtext">
                    ${escapeHTML(record.hostname)}
                </small>
            </td>

            <td>${escapeHTML(record.device_type)}</td>

            <td>${formatDate(record.maintenance_date)}</td>

            <td>${escapeHTML(record.maintenance_type)}</td>

            <td>${escapeHTML(record.description)}</td>

            <td>${escapeHTML(record.technician || '—')}</td>

            <td>${statusBadge(record.status)}</td>

            <td>
                <div class="action-buttons">
                    <button
                        class="action-btn edit-btn"
                        data-edit-maintenance="${record.id}">
                        Edit
                    </button>

                    <button
                        class="action-btn delete-btn"
                        data-delete-maintenance="${record.id}">
                        Delete
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    $('#maintenanceTableFooter').textContent =
        `Showing ${filteredRecords.length} of ${maintenanceRecords.length} maintenance records`;
}

// --------------------------------------------------
// MAINTENANCE SEARCH AND FILTER
// --------------------------------------------------

$('#maintenanceSearch').addEventListener(
    'input',
    renderMaintenanceRecords
);

$('#maintenanceStatusFilter').addEventListener(
    'change',
    renderMaintenanceRecords
);

// --------------------------------------------------
// POPULATE MAINTENANCE ASSET SELECT
// --------------------------------------------------

async function populateMaintenanceAssets(selectedAssetId = '') {
    assets = await apiRequest('/assets');

    const assetSelect = $('#maintenanceAsset');

    assetSelect.innerHTML = `
        <option value="">Choose an asset</option>

        ${assets.map(asset => `
            <option value="${asset.id}">
                ${escapeHTML(asset.asset_tag)} —
                ${escapeHTML(asset.hostname)}
            </option>
        `).join('')}
    `;

    if (selectedAssetId !== '') {
        assetSelect.value = String(selectedAssetId);
    }
}

// --------------------------------------------------
// RESET MAINTENANCE FORM
// --------------------------------------------------

function resetMaintenanceForm() {
    $('#maintenanceForm').reset();

    $('#maintenanceId').value = '';
    $('#maintenanceStatus').value = 'Completed';

    $('#maintenanceDate').value =
        new Date().toISOString().slice(0, 10);
}

// --------------------------------------------------
// ADD MAINTENANCE RECORD
// --------------------------------------------------

async function openAddMaintenanceModal() {
    try {
        await populateMaintenanceAssets();

        if (!assets.length) {
            showToast(
                'Register an asset before recording maintenance.',
                'error'
            );
            return;
        }

        resetMaintenanceForm();

        $('#maintenanceModalTitle').textContent =
            'Add Maintenance Record';

        $('#saveMaintenanceBtn').textContent =
            'Save Maintenance Record';

        openModal('maintenanceModal');

    } catch (error) {
        showToast(error.message, 'error');
    }
}

$('#addMaintenanceBtn').addEventListener(
    'click',
    openAddMaintenanceModal
);

// --------------------------------------------------
// EDIT MAINTENANCE RECORD
// --------------------------------------------------

async function openEditMaintenanceModal(id) {
    const record = maintenanceRecords.find(
        item => Number(item.id) === Number(id)
    );

    if (!record) {
        showToast('Maintenance record not found.', 'error');
        return;
    }

    try {
        await populateMaintenanceAssets(record.asset_id);

        $('#maintenanceId').value = record.id;
        $('#maintenanceAsset').value = String(record.asset_id);
        $('#maintenanceDate').value = record.maintenance_date || '';
        $('#maintenanceType').value = record.maintenance_type || '';
        $('#maintenanceTechnician').value = record.technician || '';
        $('#maintenanceStatus').value = record.status || 'Completed';
        $('#maintenanceDescription').value = record.description || '';

        $('#maintenanceModalTitle').textContent =
            'Edit Maintenance Record';

        $('#saveMaintenanceBtn').textContent =
            'Update Maintenance Record';

        openModal('maintenanceModal');

    } catch (error) {
        showToast(error.message, 'error');
    }
}

// --------------------------------------------------
// DELETE MAINTENANCE RECORD
// --------------------------------------------------

async function deleteMaintenanceRecord(id) {
    const record = maintenanceRecords.find(
        item => Number(item.id) === Number(id)
    );

    if (!record) {
        showToast('Maintenance record not found.', 'error');
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to delete this maintenance record?\n\nAsset: ${record.asset_tag}\nType: ${record.maintenance_type}\nDate: ${record.maintenance_date}\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
        await apiRequest(`/maintenance/${id}`, {
            method: 'DELETE'
        });

        showToast('Maintenance record deleted successfully.');

        await Promise.all([
            loadMaintenanceManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    }
}

// --------------------------------------------------
// MAINTENANCE TABLE ACTIONS
// --------------------------------------------------

$('#maintenanceTableBody').addEventListener('click', event => {
    const editButton = event.target.closest('[data-edit-maintenance]');
    const deleteButton = event.target.closest('[data-delete-maintenance]');

    if (editButton) {
        openEditMaintenanceModal(editButton.dataset.editMaintenance);
    }

    if (deleteButton) {
        deleteMaintenanceRecord(deleteButton.dataset.deleteMaintenance);
    }
});

// --------------------------------------------------
// SAVE OR UPDATE MAINTENANCE RECORD
// --------------------------------------------------

$('#maintenanceForm').addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('#maintenanceId').value;

    const body = {
        asset_id: Number($('#maintenanceAsset').value),
        maintenance_date: $('#maintenanceDate').value,
        maintenance_type: $('#maintenanceType').value,
        description: $('#maintenanceDescription').value.trim(),
        technician: $('#maintenanceTechnician').value.trim() || null,
        status: $('#maintenanceStatus').value
    };

    const button = $('#saveMaintenanceBtn');

    setButtonLoading(button, true);

    try {
        await apiRequest(
            id ? `/maintenance/${id}` : '/maintenance',
            {
                method: id ? 'PUT' : 'POST',
                body: JSON.stringify(body)
            }
        );

        closeModal('maintenanceModal');

        showToast(
            id
                ? 'Maintenance record updated successfully.'
                : 'Maintenance record created successfully.'
        );

        await Promise.all([
            loadMaintenanceManagement(),
            loadDashboard()
        ]);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
});

// ==================================================
// MODAL CONTROLS
// ==================================================

document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => {
        closeModal(button.dataset.close);
    });
});

document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', event => {
        if (event.target === modal) {
            modal.classList.remove('show');
        }
    });
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        closeAllModals();
    }
});

// ==================================================
// INITIAL APPLICATION LOAD
// ==================================================

async function initializeApplication() {
    try {
        await Promise.all([
            loadDashboard(),
            loadAssets()
        ]);

        console.log('ICT Asset & Patch Tracker initialized successfully.');

    } catch (error) {
        console.error('Application initialization error:', error);
        showToast('Some application data could not be loaded.', 'error');
    }
}

initializeApplication();
