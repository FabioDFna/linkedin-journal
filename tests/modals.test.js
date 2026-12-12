const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const modalsJs = fs.readFileSync(path.join(root, 'public/modals.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const jobsJs = fs.readFileSync(path.join(root, 'public/jobs.js'), 'utf8');

test('form lunghi in modal aperti da bottoni, non pannelli a schermo', () => {
  const modalIds = [
    'ideas-quiz-modal', 'ideas-profile-modal', 'jobs-settings-modal',
    'jobs-search-modal', 'jobs-parse-modal', 'jobs-filters-modal',
    'jobs-listing-modal', 'jobs-detail-panel', 'jobs-cv-master-modal',
    'jobs-company-modal', 'jobs-contact-modal', 'jobs-offer-modal',
    'edit-metrics-dialog'
  ];
  for (const id of modalIds) {
    assert.match(html, new RegExp(`<dialog id="${id}"[^>]*class="[^"]*app-modal`));
  }
  for (const id of modalIds.filter((item) => item !== 'jobs-detail-panel' && item !== 'edit-metrics-dialog')) {
    assert.ok(
      html.includes(`data-open-modal="${id}"`) || jobsJs.includes(`openAppModal('${id}'`),
      `manca un bottone o handler di apertura per ${id}`
    );
  }
  assert.match(html, /id="ideas-generate-toolbar"[^>]*>Genera 3 bozze/);
  assert.match(html, /id="ideas-quiz-summary"/);
  assert.match(html, /id="jobs-filters-summary"/);
  assert.doesNotMatch(html, /id="jobs-listing-editor"/);
  assert.doesNotMatch(html, /ideas-profile-details/);
});

test('modal accessibili: focus, escape/backdrop, dirty confirm ed errori interni', () => {
  assert.match(modalsJs, /showModal\(\)/);
  assert.match(modalsJs, /addEventListener\('cancel'/);
  assert.match(modalsJs, /event\.target === dialog/);
  assert.match(modalsJs, /modifiche non salvate/);
  assert.match(modalsJs, /opener\.focus/);
  assert.match(modalsJs, /showModalError/);
  assert.match(appJs, /closeAppModal\('ideas-quiz-modal', \{ force: true \}\)/);
  assert.match(jobsJs, /closeAppModal\('jobs-listing-modal', \{ force: true \}\)/);
  assert.match(jobsJs, /openAppModal\(jobsDetailPanel, button\)/);
});
