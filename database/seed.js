const db = require('./database');

const existingAssets = db.prepare(
    'SELECT COUNT(*) AS total FROM assets'
).get();

if (existingAssets.total > 0) {
    console.log('Database already contains data. Seeding skipped.');
    db.close();
    process.exit(0);
}

const insertAsset = db.prepare(`
    INSERT INTO assets (
        asset_tag, hostname, device_type, manufacturer,
        model, serial_number, operating_system, os_version,
        ip_address, assigned_user, department, location,
        purchase_date, warranty_expiry, status, notes
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const assets = [
    ['ICT-001', 'DESKTOP-001', 'Desktop', 'Dell', 'OptiPlex 7090',
        'DEMO-SN-001', 'Windows 11 Pro', '23H2', '192.168.1.101',
        'John Smith', 'Finance', 'Main Office', '2023-02-10',
        '2027-02-10', 'Active', 'Fictional demonstration record'],

    ['ICT-002', 'LAPTOP-002', 'Laptop', 'HP', 'ProBook 450',
        'DEMO-SN-002', 'Windows 11 Pro', '24H2', '192.168.1.102',
        'Mary Jones', 'Human Resources', 'Main Office', '2024-01-15',
        '2027-01-15', 'Active', 'Fictional demonstration record'],

    ['ICT-003', 'DESKTOP-003', 'Desktop', 'Lenovo', 'ThinkCentre M70',
        'DEMO-SN-003', 'Windows 10 Pro', '22H2', '192.168.1.103',
        'Peter Brown', 'Administration', 'Branch Office', '2022-04-20',
        '2026-04-20', 'Active', 'Fictional demonstration record'],

    ['ICT-004', 'LAPTOP-004', 'Laptop', 'Dell', 'Latitude 5420',
        'DEMO-SN-004', 'Windows 11 Pro', '23H2', '192.168.1.104',
        'Sarah Wilson', 'IT', 'Main Office', '2023-08-12',
        '2026-08-12', 'Active', 'Fictional demonstration record'],

    ['ICT-005', 'PRINTER-005', 'Printer', 'HP', 'LaserJet Pro',
        'DEMO-SN-005', null, null, '192.168.1.105',
        'Shared', 'Administration', 'Main Office', '2022-06-01',
        '2025-06-01', 'Maintenance', 'Fictional demonstration record'],

    ['ICT-006', 'SERVER-006', 'Server', 'Dell', 'PowerEdge R550',
        'DEMO-SN-006', 'Windows Server 2022', '21H2', '192.168.1.106',
        'IT Department', 'IT', 'Server Room', '2023-05-10',
        '2028-05-10', 'Active', 'Fictional demonstration record'],

    ['ICT-007', 'LAPTOP-007', 'Laptop', 'HP', 'EliteBook 840',
        'DEMO-SN-007', 'Windows 11 Pro', '24H2', '192.168.1.107',
        'David Green', 'Finance', 'Main Office', '2024-03-11',
        '2027-03-11', 'Active', 'Fictional demonstration record'],

    ['ICT-008', 'DESKTOP-008', 'Desktop', 'Dell', 'OptiPlex 5080',
        'DEMO-SN-008', 'Windows 11 Pro', '23H2', '192.168.1.108',
        'Lisa White', 'Human Resources', 'Branch Office', '2023-01-05',
        '2026-01-05', 'Inactive', 'Fictional demonstration record']
];

for (const asset of assets) {
    insertAsset.run(...asset);
}

const insertPatch = db.prepare(`
    INSERT INTO patches (
        patch_code, title, description, severity, release_date
    )
    VALUES (?, ?, ?, ?, ?)
`);

const patches = [
    ['DEMO-KB001', 'Windows Security Update',
        'Demonstration security update', 'Critical', '2026-10-01'],
    ['DEMO-KB002', 'Windows Cumulative Update',
        'Demonstration cumulative update', 'High', '2026-10-10'],
    ['DEMO-KB003', 'Microsoft Defender Update',
        'Demonstration antivirus update', 'Medium', '2026-10-15'],
    ['DEMO-KB004', 'Windows Servicing Update',
        'Demonstration servicing update', 'Low', '2026-10-20']
];

for (const patch of patches) {
    insertPatch.run(...patch);
}

const insertAssetPatch = db.prepare(`
    INSERT INTO asset_patches (asset_id, patch_id, status, installed_date)
    VALUES (?, ?, ?, ?)
`);

const patchAssignments = [
    [1, 1, 'Installed', '2026-10-05'],
    [1, 2, 'Installed', '2026-10-12'],
    [1, 3, 'Pending', null],
    [2, 1, 'Installed', '2026-10-05'],
    [2, 2, 'Pending', null],
    [3, 1, 'Pending', null],
    [3, 3, 'Installed', '2026-10-17'],
    [4, 1, 'Installed', '2026-10-06'],
    [4, 4, 'Pending', null],
    [6, 1, 'Installed', '2026-10-06'],
    [6, 2, 'Pending', null],
    [7, 1, 'Installed', '2026-10-06'],
    [7, 3, 'Installed', '2026-10-18'],
    [8, 2, 'Pending', null]
];

for (const assignment of patchAssignments) {
    insertAssetPatch.run(...assignment);
}

const insertBackup = db.prepare(`
    INSERT INTO backup_checks (
        asset_id, backup_date, status, verified_by, notes
    )
    VALUES (?, ?, ?, ?, ?)
`);

const backups = [
    [1, '2026-12-08', 'Successful', 'Demo Technician', 'Demo check'],
    [2, '2026-12-07', 'Successful', 'Demo Technician', 'Demo check'],
    [3, '2026-11-01', 'Failed', 'Demo Technician', 'Demo failure'],
    [4, '2026-12-09', 'Successful', 'Demo Technician', 'Demo check'],
    [6, '2026-12-10', 'Successful', 'Demo Technician', 'Demo check'],
    [7, '2026-10-15', 'Overdue', 'Demo Technician', 'Demo overdue record']
];

for (const backup of backups) {
    insertBackup.run(...backup);
}

const insertMaintenance = db.prepare(`
    INSERT INTO maintenance_records (
        asset_id, maintenance_date, maintenance_type,
        description, technician, status
    )
    VALUES (?, ?, ?, ?, ?, ?)
`);

const maintenance = [
    [1, '2026-11-01', 'Software', 'Operating system updates', 'Demo Technician', 'Completed'],
    [2, '2026-11-05', 'Hardware', 'Laptop cleaning and inspection', 'Demo Technician', 'Completed'],
    [5, '2026-11-12', 'Repair', 'Printer maintenance inspection', 'Demo Technician', 'In Progress'],
    [6, '2026-11-15', 'Software', 'Server maintenance review', 'Demo Technician', 'Completed']
];

for (const record of maintenance) {
    insertMaintenance.run(...record);
}

db.prepare(`
    INSERT INTO audit_logs (action, entity_type, description)
    VALUES (?, ?, ?)
`).run('SEED', 'DATABASE', 'Fictional demonstration records loaded');

console.log('Fictional demonstration data successfully loaded.');
console.log('Assets:', db.prepare('SELECT COUNT(*) AS total FROM assets').get().total);
console.log('Patches:', db.prepare('SELECT COUNT(*) AS total FROM patches').get().total);
console.log('Backup checks:', db.prepare('SELECT COUNT(*) AS total FROM backup_checks').get().total);

db.close();