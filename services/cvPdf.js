// PDF reale del CV mirato, generato localmente con PDFKit.
// Nessun file personale viene scritto nel repository: il PDF è prodotto
// in memoria e scaricato dall'utente.

const PDFDocument = require('pdfkit');

function clean(value) {
  return String(value || '').trim();
}

function addSectionTitle(doc, title) {
  doc.moveDown(0.9);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#225d43')
    .text(title.toUpperCase(), { characterSpacing: 0.6 });
  doc.moveDown(0.25);
  const y = doc.y;
  doc.strokeColor('#b9d6c4').lineWidth(1)
    .moveTo(doc.page.margins.left, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .stroke();
  doc.moveDown(0.45);
  doc.fillColor('#1f2933');
}

function generateCvPdf(master, version) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, bottom: 48, left: 54, right: 54 },
      info: {
        Title: version.title || `CV ${master.full_name}`,
        Author: master.full_name,
        Subject: 'Curriculum vitae mirato generato localmente con LinkedIn Journal'
      }
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(24).fillColor('#173d2c')
      .text(clean(master.full_name) || 'Curriculum vitae');
    doc.moveDown(0.15);
    doc.font('Helvetica').fontSize(13).fillColor('#225d43')
      .text(clean(version.headline || master.headline));

    const contacts = [
      master.email,
      master.phone,
      master.location,
      master.linkedin_url,
      master.github_url,
      master.website
    ].map(clean).filter(Boolean);
    if (contacts.length) {
      doc.moveDown(0.35);
      doc.fontSize(9.5).fillColor('#52606d').text(contacts.join('  ·  '), {
        lineGap: 2
      });
    }

    if (clean(version.summary || master.summary)) {
      addSectionTitle(doc, 'Profilo');
      doc.font('Helvetica').fontSize(10.5).fillColor('#1f2933')
        .text(clean(version.summary || master.summary), { lineGap: 3, align: 'justify' });
    }

    const skills = Array.isArray(version.skills) ? version.skills.filter(Boolean) : [];
    if (skills.length) {
      addSectionTitle(doc, 'Competenze');
      doc.font('Helvetica').fontSize(10.5)
        .text(skills.join('  ·  '), { lineGap: 3 });
    }

    const experiences = Array.isArray(version.experiences) ? version.experiences : [];
    if (experiences.length) {
      addSectionTitle(doc, 'Esperienza professionale');
      for (const experience of experiences) {
        doc.font('Helvetica-Bold').fontSize(11.5).fillColor('#173d2c')
          .text(clean(experience.title));
        const meta = [experience.company, experience.location, experience.period]
          .map(clean).filter(Boolean).join('  ·  ');
        if (meta) {
          doc.font('Helvetica-Oblique').fontSize(9.5).fillColor('#52606d').text(meta);
        }
        doc.moveDown(0.2);
        doc.font('Helvetica').fontSize(10.5).fillColor('#1f2933');
        for (const bullet of (experience.bullets || []).filter(Boolean)) {
          doc.text(`•  ${clean(bullet)}`, {
            indent: 12,
            paragraphGap: 3,
            lineGap: 2
          });
        }
        doc.moveDown(0.55);
      }
    }

    const education = Array.isArray(version.education) ? version.education : [];
    if (education.length) {
      addSectionTitle(doc, 'Istruzione');
      for (const item of education) {
        doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#173d2c')
          .text(clean(item.title));
        const meta = [item.institution, item.period].map(clean).filter(Boolean).join('  ·  ');
        if (meta) {
          doc.font('Helvetica').fontSize(10).fillColor('#52606d').text(meta);
        }
        doc.moveDown(0.35);
      }
    }

    const languages = Array.isArray(version.languages) ? version.languages : [];
    if (languages.length) {
      addSectionTitle(doc, 'Lingue');
      doc.font('Helvetica').fontSize(10.5).fillColor('#1f2933')
        .text(languages
          .map((item) => [clean(item.language), clean(item.level)].filter(Boolean).join(': '))
          .filter(Boolean)
          .join('  ·  '), { lineGap: 3 });
    }

    doc.end();
  });
}

module.exports = { generateCvPdf };
