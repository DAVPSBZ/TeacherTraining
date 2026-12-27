const TEMPLATE_ID = '1bq0l1I92Byiv-kRYmYPSxYQtRNPIAaMV2ZgB4Iso-v4';
const FOLDER_ID = '1x2cl8Cf42wpTii5fuFHySgX4f7h5hMFM';
// Set ADMIN_PASS in Project Settings > Script properties (never commit it)
const DECORATE = true;
const LOGO_URL = 'https://davrecruit.davcmc.in/assets/img/logo.png';

function doGet(e) {
  if (e.parameter.verify) {
    const certNoToFind = decodeURIComponent(e.parameter.verify).toString().trim();
    const pinToMatch = e.parameter.pin ? e.parameter.pin.toString().trim() : '';
    
    const logSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Logs');
    const data = logSheet.getDataRange().getValues();
    let certData = null;
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][7].toString().trim() === certNoToFind && data[i][9].toString().trim() === pinToMatch) { 
        certData = { 
          name: data[i][1], school: data[i][2], duration: data[i][3], 
          level: data[i][4], subject: data[i][5], venue: data[i][6], 
          dow: data[i][0], phase: data[i][8], pin: data[i][9] 
        };
        break;
      }
    }
    const template = HtmlService.createTemplateFromFile('Verify');
    template.cert = certData;
    return template.evaluate().setTitle('Verification | DAV Buxar').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return HtmlService.createTemplateFromFile('Cer').evaluate().setTitle('DAV Buxar Portal').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getRawData() {
  const data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Details').getDataRange().getValues();
  data.shift();
  return data
    .filter(r => r[9] && r[9].toString().toUpperCase() === "YES")
    .map((r, index) => ({ 
      id: index, name: r[0], school: r[1], duration: r[2], level: r[3],
      subject: r[4], dow: r[5], venue: r[6], certNo: r[7], phase: r[8] 
    }));
}

function generateBatchCertificates(certNos) {
  const wanted = certNos.map(String);
  const items = getRawData().filter(d => wanted.includes(String(d.certNo))); // trust the sheet, not the browser
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logSheet = ss.getSheetByName('Logs');
  const logs = logSheet.getDataRange().getValues();
  const folder = DriveApp.getFolderById(FOLDER_ID);
  const results = [], todo = [];

  items.forEach(d => {
    const now = [d.name, d.school, d.duration, d.level, d.subject, d.venue, d.certNo, d.phase].join('|');
    const old = logs.filter(r => r[10] && r.slice(1, 9).join('|') === now).pop();
    if (old) try {
      const f = DriveApp.getFileById(old[10]);
      if (!f.isTrashed()) return results.push({ viewUrl: f.getUrl(), name: d.name, phase: d.phase });
    } catch (e) {}
    todo.push(d);
  });
  if (!todo.length) return results;

  const base = ScriptApp.getService().getUrl();
  const pins = todo.map(() => 'DAV-' + Math.floor(100000 + Math.random() * 900000));
  const qrs = UrlFetchApp.fetchAll(todo.map((d, i) => ({
    url: 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=4&ecc=H&format=png&data=' +
      encodeURIComponent(`${base}?verify=${encodeURIComponent(d.certNo)}&pin=${pins[i]}`)
  })));
  let logo = null;
  try { logo = UrlFetchApp.fetch(LOGO_URL).getBlob(); } catch (e) {
    const f = folder.getFilesByName('Logo.png');
    if (f.hasNext()) logo = f.next().getBlob();
  }
  const sigs = ss.getSheetByName('Signatures').getDataRange().getValues();
  const template = DriveApp.getFileById(TEMPLATE_ID);
  const cache = {};

  todo.forEach((d, i) => {
    const copy = template.makeCopy(`${d.name}_${d.phase}`, folder);
    const doc = SlidesApp.openById(copy.getId());
    const slide = doc.getSlides()[0];
    const tags = { NAME: d.name, SCHOOL: d.school, DURATION: d.duration, LEVEL: d.level, SUBJECT: d.subject,
      DOW: d.dow, VENUE: d.venue, CERTNO: d.certNo, PHASE: d.phase, PIN: pins[i] };
    for (const t in tags) slide.replaceAllText(`{{${t}}}`, String(tags[t]));
    if (DECORATE) decorate(slide, doc.getPageWidth(), doc.getPageHeight());
    slide.insertImage(qrs[i].getBlob()).setLeft(327.5).setTop(480).setWidth(80).setHeight(80);
    if (logo) slide.insertImage(logo).setLeft(357.5).setTop(510).setWidth(20).setHeight(20);
    applyDynamicSignatures(slide, d, folder, sigs, cache);
    doc.saveAndClose();
    const pdf = folder.createFile(copy.getAs(MimeType.PDF));
    copy.setTrashed(true);
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      logSheet.appendRow([new Date(), d.name, d.school, d.duration, d.level, d.subject, d.venue, d.certNo, d.phase, pins[i], pdf.getId()]);
    } finally { lock.releaseLock(); }
    results.push({ viewUrl: pdf.getUrl(), name: d.name, phase: d.phase });
  });
  return results;
}

/** Gold double frame and QR caption. Set DECORATE = false if it clashes with your template. */
function decorate(slide, w, h) {
  [[10, 4, '#B8860B'], [18, 1, '#0B2A5B']].forEach(([m, weight, color]) => {
    const box = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, m, m, w - 2 * m, h - 2 * m);
    box.getFill().setTransparent();
    box.getBorder().setWeight(weight).getLineFill().setSolidFill(color);
  });
  const cap = slide.insertTextBox('Scan to verify', 317.5, 558, 100, 18).getText();
  cap.getTextStyle().setFontSize(7).setForegroundColor('#0B2A5B');
  cap.getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
}

/**
 * Dynamic Signature Routing Engine with Proportional Auto-Scaling Controls
 */
function applyDynamicSignatures(slide, data, currentFolder, sigs, cache) {
  let venueCoordFile = "Venue_Coordinator_Signature.png";
  let clusterHeadFile = "Cluster_Head_Signature.png";
  
  for (let i = 1; i < sigs.length; i++) {
    if ((sigs[i][0] == data.phase || sigs[i][0] == "*") && (sigs[i][1] == data.dow || sigs[i][1] == "*") && (sigs[i][2] == data.venue || sigs[i][2] == "*")) {
      // later uploads win; default names never overwrite a custom one
      if (sigs[i][3] && sigs[i][3] !== "Venue_Coordinator_Signature.png") venueCoordFile = sigs[i][3];
      if (sigs[i][4] && sigs[i][4] !== "Cluster_Head_Signature.png") clusterHeadFile = sigs[i][4];
    }
  }

  // Left Side Signature Anchor: 60 | Right Side Signature Anchor: 550
  [[venueCoordFile, 58], [clusterHeadFile, 580]].forEach(s => {
    if (!(s[0] in cache)) {
      let f = currentFolder.getFilesByName(s[0]);
      const parents = currentFolder.getParents();
      if (!f.hasNext() && parents.hasNext()) f = parents.next().getFilesByName(s[0]);
      cache[s[0]] = f.hasNext() ? f.next().getBlob() : null;
    }
    if (cache[s[0]]) {
      const insertedImg = slide.insertImage(cache[s[0]]);
      
      const originalWidth = insertedImg.getWidth();
      const originalHeight = insertedImg.getHeight();
      
      const targetHeight = 50; 
      const scaleFactor = targetHeight / originalHeight;
      const targetWidth = originalWidth * scaleFactor;
      
      // Structural baseline coordinate matching shifted layout profile metrics at 415
      const adjustedTop = 530 - targetHeight; 

      insertedImg.setLeft(s[1])
                 .setTop(adjustedTop)
                 .setWidth(targetWidth)
                 .setHeight(targetHeight);
    } else {
      Logger.log("Signature asset file row reference not found in target directories: " + s[0]);
    }
  });
}

function checkAdmin(pass) {
  const saved = PropertiesService.getScriptProperties().getProperty('ADMIN_PASS');
  return !!saved && pass === saved;
}

function getAdminStats(pass) {
  if (!checkAdmin(pass)) throw new Error('Not authorised');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = n => ss.getSheetByName(n).getDataRange().getDisplayValues().slice(1);
  const active = getRawData(), logs = rows('Logs');
  return {
    records: rows('Details').length, active: active.length, issued: logs.length,
    schools: new Set(active.map(d => d.school)).size, signatures: rows('Signatures').length,
    recent: logs.slice(-5).reverse().map(r => `${r[1]} · ${r[8]} · ${r[7]}`)
  };
}
function getScriptURL() { return ScriptApp.getService().getUrl(); }

function uploadTrainingData(data, pass) {
  if (!checkAdmin(pass)) throw new Error('Not authorised');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Details');
    const existingIds = sheet.getRange("H:H").getValues().flat().map(id => id.toString().trim());
    let added = 0, skipped = 0;
    
    data.forEach(row => {
      if (!row || row.length === 0 || !row[0]) return;
      const newId = row[7] ? row[7].toString().trim() : "";
      if (newId && !existingIds.includes(newId)) { 
        if (row.length < 10) row[9] = "YES"; 
        sheet.appendRow(row); 
        added++; 
      } else if (newId) { 
        skipped++; 
      }
    });
    return `Process Complete: ${added} added, ${skipped} duplicates skipped.`;
  } finally {
    lock.releaseLock();
  }
}

function uploadSignatureFile(fileObj, mapping, pass) {
  if (!checkAdmin(pass)) throw new Error('Not authorised');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(fileObj.data), fileObj.mimeType, fileObj.name));
    const sigSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Signatures');
    
    if (mapping.type === "VENUE") {
      sigSheet.appendRow([mapping.phase, "*", mapping.venue, file.getName(), "Cluster_Head_Signature.png"]);
    } else {
      sigSheet.appendRow([mapping.phase, "*", mapping.venue, "Venue_Coordinator_Signature.png", file.getName()]);
    }
    return `${mapping.type === 'VENUE' ? 'Venue Coordinator' : 'Cluster Head'} Signature configuration matched and uploaded.`;
  } finally {
    lock.releaseLock();
  }
}