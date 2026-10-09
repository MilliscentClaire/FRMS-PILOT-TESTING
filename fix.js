const fs = require('fs');

const replaceOpen = (file) => {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/window\.open\(payment\.receiptPhotoUrl, "_blank"\)/g, "{ const w = window.open(); if(w) w.document.write(`<img src=\"${payment.receiptPhotoUrl}\" style=\"max-width:100%;\" />`); }");
  fs.writeFileSync(file, content, 'utf8');
};

replaceOpen('components/AdminApprovals.tsx');
replaceOpen('components/PaymentManagement.tsx');
