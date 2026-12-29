/**
 * TigaTales™ Private Google Drive Receipt Bridge (Google Apps Script Web App)
 * ---------------------------------------------------------------------------
 * Deploy ONCE under your personal Google account so the TigaTales™ Admin
 * Console can upload receipts (images & PDFs) straight into neatly organised
 * Google Drive folders for Malaysian LHDN tax filing — RM 0 cost, 100% Private.
 *
 * PRIVACY & SECURITY:
 * - Every uploaded file stays strictly PRIVATE ("Only Me" — never calls setSharing).
 * - Requires a matching UPLOAD_SECRET token on every POST request.
 * - This file lives under /scripts/ and is excluded from GitHub Pages.
 *
 * SETUP (2 MINUTES):
 * 1. Open https://script.google.com → New Project → name it "TigaTales Receipt Bridge".
 * 2. Paste this script and set UPLOAD_SECRET to the secret generated in Admin Console.
 * 3. Click Deploy → New deployment → Type: Web app
 *    - Execute as: Me (your Google account)
 *    - Who has access: Anyone (required for browser CORS; protected by UPLOAD_SECRET)
 * 4. Copy the Web app URL (starts with https://script.google.com/macros/s/...)
 *    into Admin Console → Expenses & Tax → Google Drive Setup → Save & Test.
 */

const UPLOAD_SECRET = 'PASTE_YOUR_ADMIN_SECRET_HERE';
const DEFAULT_ROOT_FOLDER = 'TigaTales Tax & Receipts';

function doGet() {
  return jsonOut({
    ok: true,
    service: 'TigaTales Google Drive Receipt Bridge',
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    if (!UPLOAD_SECRET || UPLOAD_SECRET === 'PASTE_YOUR_ADMIN_SECRET_HERE' || data.token !== UPLOAD_SECRET) {
      return jsonOut({ ok: false, error: 'Unauthorized: invalid upload secret.' });
    }

    const rootName = sanitizeFolderName(data.rootFolderName || DEFAULT_ROOT_FOLDER);
    const rootFolder = getOrCreateSubfolder(DriveApp.getRootFolder(), rootName);
    const action = String(data.action || 'upload');

    if (action === 'ping') {
      return jsonOut({
        ok: true,
        message: 'Connected to Google Drive!',
        rootFolderName: rootFolder.getName(),
        rootFolderUrl: rootFolder.getUrl(),
      });
    }

    if (action !== 'upload') {
      return jsonOut({ ok: false, error: 'Unknown action: ' + action });
    }

    const base64 = String(data.base64 || '');
    const mimeType = String(data.mimeType || 'application/octet-stream');
    const safeFilename = sanitizeFilename(data.filename || ('receipt_' + Date.now() + '.jpg'));
    if (!base64) {
      return jsonOut({ ok: false, error: 'Missing file payload (base64).' });
    }

    const expenseDate = String(data.expenseDate || '');
    const yearMatch = expenseDate.match(/^(\d{4})/);
    const monthMatch = expenseDate.match(/^(\d{4}-\d{2})/);
    const now = new Date();
    const year = yearMatch ? yearMatch[1] : Utilities.formatDate(now, 'Asia/Kuala_Lumpur', 'yyyy');
    const yearMonth = monthMatch ? monthMatch[1] : Utilities.formatDate(now, 'Asia/Kuala_Lumpur', 'yyyy-MM');

    const yearFolder = getOrCreateSubfolder(rootFolder, year);
    let targetFolder;
    let folderPath;

    if (data.scope === 'personal_relief') {
      const reliefRoot = getOrCreateSubfolder(yearFolder, 'Personal Tax Relief');
      const catFolderName = sanitizeFolderName(data.categoryFolder || 'Other Relief');
      targetFolder = getOrCreateSubfolder(reliefRoot, catFolderName);
      folderPath = rootName + ' / ' + year + ' / Personal Tax Relief / ' + catFolderName;
    } else {
      const bizRoot = getOrCreateSubfolder(yearFolder, 'Business Expenses');
      targetFolder = getOrCreateSubfolder(bizRoot, yearMonth);
      folderPath = rootName + ' / ' + year + ' / Business Expenses / ' + yearMonth;
    }

    const bytes = Utilities.base64Decode(base64);
    const blob = Utilities.newBlob(bytes, mimeType, safeFilename);
    const file = targetFolder.createFile(blob);
    // Strictly stays Private ("Only Me") — never call setSharing here.

    return jsonOut({
      ok: true,
      fileId: file.getId(),
      fileName: file.getName(),
      webViewLink: file.getUrl(),
      folderPath: folderPath,
    });
  } catch (err) {
    return jsonOut({
      ok: false,
      error: (err && err.message) ? err.message : String(err),
    });
  }
}

function getOrCreateSubfolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function sanitizeFolderName(str) {
  return String(str || 'Receipts')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Receipts';
}

function sanitizeFilename(str) {
  return String(str || 'receipt.jpg')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, 140) || 'receipt.jpg';
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
