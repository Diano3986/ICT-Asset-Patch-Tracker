
const express = require('express');
const path = require('path');
const db = require('./database/database');

const {
    sessionMiddleware,
    authRouter,
    requireAuth,
    verifyCsrf
} = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize sessions before authentication routes.
app.use(sessionMiddleware);

// Serve public resources without automatically serving index.html.
app.use(express.static(path.join(__dirname, 'public'), {
    index: false
}));

// --------------------------------------------------
// AUTHENTICATION ROUTES
// --------------------------------------------------

app.use('/api/auth', authRouter);

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

function validId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function validDate(value) {
    if (!value) return true;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function errorResponse(res, error, message) {
    console.error(message, error);
    return res.status(500).json({ error: message });
}

// --------------------------------------------------
// HOMEPAGE
// --------------------------------------------------

app.get('/', (req, res) => {
    if (!req.session?.user) {
        return res.redirect('/login.html');
    }

    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Protect direct requests for index.html as well.
app.get('/index.html', (req, res) => {
    if (!req.session?.user) {
        return res.redirect('/login.html');
    }

    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'ICT Asset & Patch Tracker API is running'
    });
});

// --------------------------------------------------
// MANAGEMENT API SECURITY
// --------------------------------------------------

// All management API routes require authentication.
// Requests that modify data must also provide a valid CSRF token.
app.use('/api', requireAuth, verifyCsrf);

// --------------------------------------------------
// DASHBOARD STATISTICS
// --------------------------------------------------

app.get('/api/dashboard', (req, res) => {
    try {
        const totalAssets = db.prepare(
            'SELECT COUNT(*) AS total FROM assets'
        ).get().total;

        const activeAssets = db.prepare(
            "SELECT COUNT(*) AS total FROM assets WHERE status = 'Active'"
        ).get().total;

        const pendingPatches = db.prepare(
            "SELECT COUNT(*) AS total FROM asset_patches WHERE status = 'Pending'"
        ).get().total;

        const failedBackups = db.prepare(
            "SELECT COUNT(*) AS total FROM backup_checks WHERE status = 'Failed'"
        ).get().total;

        res.json({
            totalAssets,
            activeAssets,
            pendingPatches,
            failedBackups
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to load dashboard statistics');
    }
});

// ==================================================
// ASSET MANAGEMENT
// ==================================================

// GET all assets
app.get('/api/assets', (req, res) => {
    try {
        const assets = db.prepare(
            'SELECT * FROM assets ORDER BY id DESC'
        ).all();

        res.json(assets);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve assets');
    }
});

// GET one asset
app.get('/api/assets/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({ error: 'Invalid asset ID' });
    }

    try {
        const asset = db.prepare(
            'SELECT * FROM assets WHERE id = ?'
        ).get(id);

        if (!asset) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        res.json(asset);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve asset');
    }
});

// CREATE asset
app.post('/api/assets', (req, res) => {
    const fields = [
        'asset_tag', 'hostname', 'device_type', 'manufacturer',
        'model', 'serial_number', 'operating_system', 'os_version',
        'ip_address', 'assigned_user', 'department', 'location',
        'purchase_date', 'warranty_expiry', 'status', 'notes'
    ];

    const { asset_tag, hostname, device_type } = req.body;

    if (!asset_tag?.trim() || !hostname?.trim() || !device_type?.trim()) {
        return res.status(400).json({
            error: 'Asset tag, hostname and device type are required'
        });
    }

    if (!validDate(req.body.purchase_date) ||
        !validDate(req.body.warranty_expiry)) {
        return res.status(400).json({
            error: 'Dates must be valid dates in YYYY-MM-DD format'
        });
    }

    try {
        const values = fields.map(field => {
            const value = req.body[field];

            if (field === 'status') {
                return value || 'Active';
            }

            return typeof value === 'string' && value.trim() !== ''
                ? value.trim()
                : null;
        });

        const result = db.prepare(`
            INSERT INTO assets (${fields.join(', ')})
            VALUES (${fields.map(() => '?').join(', ')})
        `).run(...values);

        res.status(201).json({
            message: 'Asset created successfully',
            id: Number(result.lastInsertRowid)
        });
    } catch (error) {
        console.error('Create asset error:', error);

        res.status(400).json({
            error: 'Could not create asset. Check duplicate asset tags or serial numbers.'
        });
    }
});

// UPDATE asset
app.put('/api/assets/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({ error: 'Invalid asset ID' });
    }

    const fields = [
        'asset_tag', 'hostname', 'device_type', 'manufacturer',
        'model', 'serial_number', 'operating_system', 'os_version',
        'ip_address', 'assigned_user', 'department', 'location',
        'purchase_date', 'warranty_expiry', 'status', 'notes'
    ];

    const { asset_tag, hostname, device_type } = req.body;

    if (!asset_tag?.trim() || !hostname?.trim() || !device_type?.trim()) {
        return res.status(400).json({
            error: 'Asset tag, hostname and device type are required'
        });
    }

    if (!validDate(req.body.purchase_date) ||
        !validDate(req.body.warranty_expiry)) {
        return res.status(400).json({
            error: 'Dates must be valid dates in YYYY-MM-DD format'
        });
    }

    try {
        const values = fields.map(field => {
            const value = req.body[field];

            if (field === 'status') {
                return value || 'Active';
            }

            return typeof value === 'string' && value.trim() !== ''
                ? value.trim()
                : null;
        });

        const result = db.prepare(`
            UPDATE assets SET
                ${fields.map(field => `${field} = ?`).join(', ')},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(...values, id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        res.json({ message: 'Asset updated successfully' });
    } catch (error) {
        console.error('Update asset error:', error);

        res.status(400).json({
            error: 'Could not update asset. Check duplicate values.'
        });
    }
});

// DELETE asset
app.delete('/api/assets/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({ error: 'Invalid asset ID' });
    }

    try {
        const result = db.prepare(
            'DELETE FROM assets WHERE id = ?'
        ).run(id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        res.json({ message: 'Asset deleted successfully' });
    } catch (error) {
        errorResponse(res, error, 'Failed to delete asset');
    }
});

// ==================================================
// PATCH MANAGEMENT
// ==================================================

// GET patch statistics
// Keep this route before /api/patches/:id.
app.get('/api/patches/stats', (req, res) => {
    try {
        const totalPatches = db.prepare(
            'SELECT COUNT(*) AS total FROM patches'
        ).get().total;

        const totalAssignments = db.prepare(
            'SELECT COUNT(*) AS total FROM asset_patches'
        ).get().total;

        const pending = db.prepare(
            "SELECT COUNT(*) AS total FROM asset_patches WHERE status = 'Pending'"
        ).get().total;

        const installed = db.prepare(
            "SELECT COUNT(*) AS total FROM asset_patches WHERE status = 'Installed'"
        ).get().total;

        const failed = db.prepare(
            "SELECT COUNT(*) AS total FROM asset_patches WHERE status = 'Failed'"
        ).get().total;

        const compliance = totalAssignments > 0
            ? Number(((installed / totalAssignments) * 100).toFixed(1))
            : 0;

        res.json({
            totalPatches,
            totalAssignments,
            pending,
            installed,
            failed,
            compliance
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve patch statistics');
    }
});

// GET all patches with assignment counts
app.get('/api/patches', (req, res) => {
    try {
        const patches = db.prepare(`
            SELECT
                p.*,
                COUNT(ap.id) AS total_assigned,
                SUM(CASE WHEN ap.status = 'Pending' THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN ap.status = 'Installed' THEN 1 ELSE 0 END) AS installed_count,
                SUM(CASE WHEN ap.status = 'Failed' THEN 1 ELSE 0 END) AS failed_count
            FROM patches p
            LEFT JOIN asset_patches ap ON ap.patch_id = p.id
            GROUP BY p.id
            ORDER BY p.id DESC
        `).all();

        res.json(patches);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve patches');
    }
});

// GET one patch
app.get('/api/patches/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({ error: 'Invalid patch ID' });
    }

    try {
        const patch = db.prepare(
            'SELECT * FROM patches WHERE id = ?'
        ).get(id);

        if (!patch) {
            return res.status(404).json({ error: 'Patch not found' });
        }

        const assignments = db.prepare(`
            SELECT
                ap.*,
                a.asset_tag,
                a.hostname,
                a.device_type,
                a.department
            FROM asset_patches ap
            JOIN assets a ON a.id = ap.asset_id
            WHERE ap.patch_id = ?
            ORDER BY ap.id DESC
        `).all(id);

        res.json({ ...patch, assignments });
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve patch');
    }
});

// CREATE patch
app.post('/api/patches', (req, res) => {
    const patchCode = req.body.patch_code?.trim();
    const title = req.body.title?.trim();
    const severity = req.body.severity;
    const description = req.body.description?.trim() || null;
    const releaseDate = req.body.release_date || null;

    const allowedSeverities = ['Critical', 'High', 'Medium', 'Low'];

    if (!patchCode || !title || !severity) {
        return res.status(400).json({
            error: 'Patch code, title and severity are required'
        });
    }

    if (!allowedSeverities.includes(severity)) {
        return res.status(400).json({
            error: 'Severity must be Critical, High, Medium or Low'
        });
    }

    if (!validDate(releaseDate)) {
        return res.status(400).json({
            error: 'Release date must be a valid YYYY-MM-DD date'
        });
    }

    try {
        const result = db.prepare(`
            INSERT INTO patches (
                patch_code, title, description, severity, release_date
            )
            VALUES (?, ?, ?, ?, ?)
        `).run(patchCode, title, description, severity, releaseDate);

        res.status(201).json({
            message: 'Patch created successfully',
            id: Number(result.lastInsertRowid)
        });
    } catch (error) {
        console.error('Create patch error:', error);

        res.status(400).json({
            error: 'Could not create patch. Check whether the patch code already exists.'
        });
    }
});

// UPDATE patch details
app.put('/api/patches/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({ error: 'Invalid patch ID' });
    }

    const patchCode = req.body.patch_code?.trim();
    const title = req.body.title?.trim();
    const severity = req.body.severity;
    const description = req.body.description?.trim() || null;
    const releaseDate = req.body.release_date || null;

    const allowedSeverities = ['Critical', 'High', 'Medium', 'Low'];

    if (!patchCode || !title || !severity) {
        return res.status(400).json({
            error: 'Patch code, title and severity are required'
        });
    }

    if (!allowedSeverities.includes(severity)) {
        return res.status(400).json({
            error: 'Invalid patch severity'
        });
    }

    if (!validDate(releaseDate)) {
        return res.status(400).json({
            error: 'Release date must be a valid YYYY-MM-DD date'
        });
    }

    try {
        const result = db.prepare(`
            UPDATE patches SET
                patch_code = ?,
                title = ?,
                description = ?,
                severity = ?,
                release_date = ?
            WHERE id = ?
        `).run(patchCode, title, description, severity, releaseDate, id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Patch not found' });
        }

        res.json({ message: 'Patch updated successfully' });
    } catch (error) {
        console.error('Update patch error:', error);

        res.status(400).json({
            error: 'Could not update patch. Check whether the patch code already exists.'
        });
    }
});

// GET all asset-patch assignments
app.get('/api/asset-patches', (req, res) => {
    try {
        const assignments = db.prepare(`
            SELECT
                ap.*,
                a.asset_tag,
                a.hostname,
                a.device_type,
                a.department,
                p.patch_code,
                p.title AS patch_title,
                p.severity,
                p.release_date
            FROM asset_patches ap
            JOIN assets a ON a.id = ap.asset_id
            JOIN patches p ON p.id = ap.patch_id
            ORDER BY ap.id DESC
        `).all();

        res.json(assignments);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve patch assignments');
    }
});

// ASSIGN a patch to an asset
app.post('/api/asset-patches', (req, res) => {
    const assetId = validId(req.body.asset_id);
    const patchId = validId(req.body.patch_id);
    const notes = req.body.notes?.trim() || null;

    if (!assetId || !patchId) {
        return res.status(400).json({
            error: 'Valid asset ID and patch ID are required'
        });
    }

    try {
        const asset = db.prepare(
            'SELECT id FROM assets WHERE id = ?'
        ).get(assetId);

        if (!asset) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        const patch = db.prepare(
            'SELECT id FROM patches WHERE id = ?'
        ).get(patchId);

        if (!patch) {
            return res.status(404).json({ error: 'Patch not found' });
        }

        const result = db.prepare(`
            INSERT INTO asset_patches (asset_id, patch_id, status, notes)
            VALUES (?, ?, 'Pending', ?)
        `).run(assetId, patchId, notes);

        res.status(201).json({
            message: 'Patch assigned successfully',
            id: Number(result.lastInsertRowid),
            status: 'Pending'
        });
    } catch (error) {
        console.error('Assign patch error:', error);

        res.status(400).json({
            error: 'Could not assign patch. This patch may already be assigned to this asset.'
        });
    }
});

// UPDATE assignment status
app.put('/api/asset-patches/:id', (req, res) => {
    const id = validId(req.params.id);
    const status = req.body.status;
    const notes = req.body.notes?.trim() || null;

    const allowedStatuses = ['Pending', 'Installed', 'Failed'];

    if (!id) {
        return res.status(400).json({
            error: 'Invalid assignment ID'
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            error: 'Status must be Pending, Installed or Failed'
        });
    }

    let installedDate = null;

    if (status === 'Installed') {
        installedDate = req.body.installed_date ||
            new Date().toISOString().slice(0, 10);

        if (!validDate(installedDate)) {
            return res.status(400).json({
                error: 'Installation date must be a valid YYYY-MM-DD date'
            });
        }
    }

    try {
        const result = db.prepare(`
            UPDATE asset_patches
            SET status = ?, installed_date = ?, notes = ?
            WHERE id = ?
        `).run(status, installedDate, notes, id);

        if (result.changes === 0) {
            return res.status(404).json({
                error: 'Patch assignment not found'
            });
        }

        res.json({
            message: 'Patch assignment updated successfully',
            status,
            installed_date: installedDate
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to update patch assignment');
    }
});

// ==================================================
// BACKUP MONITORING
// ==================================================

// GET backup statistics
app.get('/api/backups/stats', (req, res) => {
    try {
        const totalChecks = db.prepare(
            'SELECT COUNT(*) AS total FROM backup_checks'
        ).get().total;

        const successful = db.prepare(
            "SELECT COUNT(*) AS total FROM backup_checks WHERE status = 'Successful'"
        ).get().total;

        const failed = db.prepare(
            "SELECT COUNT(*) AS total FROM backup_checks WHERE status = 'Failed'"
        ).get().total;

        // Calculate the date seven days ago.
        const cutoffDate = new Date();
        cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 7);
        const cutoff = cutoffDate.toISOString().slice(0, 10);

        // Active assets without a successful backup in the last seven days.
        const overdueAssets = db.prepare(`
            SELECT COUNT(*) AS total
            FROM assets a
            WHERE a.status = 'Active'
            AND NOT EXISTS (
                SELECT 1
                FROM backup_checks bc
                WHERE bc.asset_id = a.id
                AND bc.status = 'Successful'
                AND bc.backup_date >= ?
            )
        `).get(cutoff).total;

        res.json({
            totalChecks,
            successful,
            failed,
            overdueAssets
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve backup statistics');
    }
});

// GET all backup records
app.get('/api/backups', (req, res) => {
    try {
        const backups = db.prepare(`
            SELECT
                bc.*,
                a.asset_tag,
                a.hostname,
                a.device_type,
                a.department,
                a.location
            FROM backup_checks bc
            JOIN assets a ON a.id = bc.asset_id
            ORDER BY bc.backup_date DESC, bc.id DESC
        `).all();

        res.json(backups);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve backup records');
    }
});

// CREATE a backup record
app.post('/api/backups', (req, res) => {
    const assetId = validId(req.body.asset_id);
    const backupDate = req.body.backup_date;
    const status = req.body.status;
    const verifiedBy = req.body.verified_by?.trim() || null;
    const notes = req.body.notes?.trim() || null;

    const allowedStatuses = ['Successful', 'Failed'];

    if (!assetId) {
        return res.status(400).json({
            error: 'A valid asset ID is required'
        });
    }

    if (!backupDate || !validDate(backupDate)) {
        return res.status(400).json({
            error: 'A valid backup date in YYYY-MM-DD format is required'
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            error: 'Status must be Successful or Failed'
        });
    }

    try {
        const asset = db.prepare(
            'SELECT id FROM assets WHERE id = ?'
        ).get(assetId);

        if (!asset) {
            return res.status(404).json({
                error: 'Asset not found'
            });
        }

        const result = db.prepare(`
            INSERT INTO backup_checks (
                asset_id,
                backup_date,
                status,
                verified_by,
                notes
            )
            VALUES (?, ?, ?, ?, ?)
        `).run(
            assetId,
            backupDate,
            status,
            verifiedBy,
            notes
        );

        res.status(201).json({
            message: 'Backup record created successfully',
            id: Number(result.lastInsertRowid),
            status
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to create backup record');
    }
});

// ==================================================
// MAINTENANCE MANAGEMENT
// ==================================================

// GET maintenance statistics
// Keep this route before /api/maintenance/:id.
app.get('/api/maintenance/stats', (req, res) => {
    try {
        const totalRecords = db.prepare(
            'SELECT COUNT(*) AS total FROM maintenance_records'
        ).get().total;

        const completed = db.prepare(`
            SELECT COUNT(*) AS total
            FROM maintenance_records
            WHERE status = 'Completed'
        `).get().total;

        const inProgress = db.prepare(`
            SELECT COUNT(*) AS total
            FROM maintenance_records
            WHERE status = 'In Progress'
        `).get().total;

        const pending = db.prepare(`
            SELECT COUNT(*) AS total
            FROM maintenance_records
            WHERE status = 'Pending'
        `).get().total;

        res.json({
            totalRecords,
            completed,
            inProgress,
            pending
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve maintenance statistics');
    }
});

// GET all maintenance records with asset information
app.get('/api/maintenance', (req, res) => {
    try {
        const records = db.prepare(`
            SELECT
                mr.*,
                a.asset_tag,
                a.hostname,
                a.device_type,
                a.department,
                a.location
            FROM maintenance_records mr
            JOIN assets a ON a.id = mr.asset_id
            ORDER BY mr.maintenance_date DESC, mr.id DESC
        `).all();

        res.json(records);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve maintenance records');
    }
});

// GET one maintenance record
app.get('/api/maintenance/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({
            error: 'Invalid maintenance record ID'
        });
    }

    try {
        const record = db.prepare(`
            SELECT
                mr.*,
                a.asset_tag,
                a.hostname,
                a.device_type,
                a.department,
                a.location
            FROM maintenance_records mr
            JOIN assets a ON a.id = mr.asset_id
            WHERE mr.id = ?
        `).get(id);

        if (!record) {
            return res.status(404).json({
                error: 'Maintenance record not found'
            });
        }

        res.json(record);
    } catch (error) {
        errorResponse(res, error, 'Failed to retrieve maintenance record');
    }
});

// CREATE maintenance record
app.post('/api/maintenance', (req, res) => {
    const assetId = validId(req.body.asset_id);
    const maintenanceDate = req.body.maintenance_date;
    const maintenanceType = req.body.maintenance_type?.trim();
    const description = req.body.description?.trim();
    const technician = req.body.technician?.trim() || null;
    const status = req.body.status || 'Completed';

    const allowedStatuses = [
        'Completed',
        'In Progress',
        'Pending'
    ];

    if (!assetId) {
        return res.status(400).json({
            error: 'A valid asset ID is required'
        });
    }

    if (!maintenanceDate || !validDate(maintenanceDate)) {
        return res.status(400).json({
            error: 'A valid maintenance date in YYYY-MM-DD format is required'
        });
    }

    if (!maintenanceType || !description) {
        return res.status(400).json({
            error: 'Maintenance type and description are required'
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            error: 'Status must be Completed, In Progress or Pending'
        });
    }

    try {
        const asset = db.prepare(
            'SELECT id FROM assets WHERE id = ?'
        ).get(assetId);

        if (!asset) {
            return res.status(404).json({
                error: 'Asset not found'
            });
        }

        const result = db.prepare(`
            INSERT INTO maintenance_records (
                asset_id,
                maintenance_date,
                maintenance_type,
                description,
                technician,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            assetId,
            maintenanceDate,
            maintenanceType,
            description,
            technician,
            status
        );

        res.status(201).json({
            message: 'Maintenance record created successfully',
            id: Number(result.lastInsertRowid),
            status
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to create maintenance record');
    }
});

// UPDATE maintenance record
app.put('/api/maintenance/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({
            error: 'Invalid maintenance record ID'
        });
    }

    const assetId = validId(req.body.asset_id);
    const maintenanceDate = req.body.maintenance_date;
    const maintenanceType = req.body.maintenance_type?.trim();
    const description = req.body.description?.trim();
    const technician = req.body.technician?.trim() || null;
    const status = req.body.status;

    const allowedStatuses = [
        'Completed',
        'In Progress',
        'Pending'
    ];

    if (!assetId) {
        return res.status(400).json({
            error: 'A valid asset ID is required'
        });
    }

    if (!maintenanceDate || !validDate(maintenanceDate)) {
        return res.status(400).json({
            error: 'A valid maintenance date in YYYY-MM-DD format is required'
        });
    }

    if (!maintenanceType || !description) {
        return res.status(400).json({
            error: 'Maintenance type and description are required'
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            error: 'Status must be Completed, In Progress or Pending'
        });
    }

    try {
        const existingRecord = db.prepare(
            'SELECT id FROM maintenance_records WHERE id = ?'
        ).get(id);

        if (!existingRecord) {
            return res.status(404).json({
                error: 'Maintenance record not found'
            });
        }

        const asset = db.prepare(
            'SELECT id FROM assets WHERE id = ?'
        ).get(assetId);

        if (!asset) {
            return res.status(404).json({
                error: 'Asset not found'
            });
        }

        db.prepare(`
            UPDATE maintenance_records
            SET
                asset_id = ?,
                maintenance_date = ?,
                maintenance_type = ?,
                description = ?,
                technician = ?,
                status = ?
            WHERE id = ?
        `).run(
            assetId,
            maintenanceDate,
            maintenanceType,
            description,
            technician,
            status,
            id
        );

        res.json({
            message: 'Maintenance record updated successfully',
            id,
            status
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to update maintenance record');
    }
});

// DELETE maintenance record
app.delete('/api/maintenance/:id', (req, res) => {
    const id = validId(req.params.id);

    if (!id) {
        return res.status(400).json({
            error: 'Invalid maintenance record ID'
        });
    }

    try {
        const result = db.prepare(
            'DELETE FROM maintenance_records WHERE id = ?'
        ).run(id);

        if (result.changes === 0) {
            return res.status(404).json({
                error: 'Maintenance record not found'
            });
        }

        res.json({
            message: 'Maintenance record deleted successfully'
        });
    } catch (error) {
        errorResponse(res, error, 'Failed to delete maintenance record');
    }
});

// ==================================================
// UNKNOWN API ROUTES
// ==================================================

app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
});

// ==================================================
// GENERAL ERROR HANDLER
// ==================================================

app.use((err, req, res, next) => {
    console.error('Application error:', err);

    res.status(500).json({
        error: 'Internal server error'
    });
});

// ==================================================
// START SERVER
// ==================================================

const server = app.listen(PORT, () => {
    console.log('========================================');
    console.log(' ICT ASSET & PATCH TRACKER');
    console.log('========================================');
    console.log(` Server running: http://localhost:${PORT}`);
    console.log(` Login:          http://localhost:${PORT}/login.html`);
    console.log(` Dashboard:      http://localhost:${PORT}/`);
    console.log(` API Health:     http://localhost:${PORT}/api/health`);
    console.log('========================================');
});

// ==================================================
// GRACEFUL SHUTDOWN
// ==================================================

function shutdown() {
    console.log('\nShutting down server...');

    server.close(() => {
        db.close();
        console.log('Database connection closed.');
        process.exit(0);
    });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
