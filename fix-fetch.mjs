import fs from 'fs';
import path from 'path';

const componentsDir = 'c:/Users/milliscent claire/Downloads/FREAS PROTOTYPE 1-20260416T191519Z-3-001/FREAS PROTOTYPE 1/components';
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx'));

for (const file of files) {
  const filePath = path.join(componentsDir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  // Skip if no fetch('/api/'
  if (!content.includes("fetch('/api/")) continue;
  
  // Add import if missing
  if (!content.includes('import { fetchWithAuth }')) {
     content = `import { fetchWithAuth } from '../lib/apiClient';\n` + content;
  }
  
  // Replace all fetch('/api/xxx') with fetchWithAuth('/api/xxx')
  content = content.replace(/fetch\('\/api\/(?!login)(?!users)([^']+)'\)/g, "fetchWithAuth('/api/$1')");
  content = content.replace(/fetch\('\/api\/(?!login)(?!users)([^']+)',/g, "fetchWithAuth('/api/$1',");

  // Also catch double quotes just in case
  content = content.replace(/fetch\("\/api\/(?!login)(?!users)([^"]+)"\)/g, "fetchWithAuth(\"/api/$1\")");
  content = content.replace(/fetch\("\/api\/(?!login)(?!users)([^"]+)",/g, "fetchWithAuth(\"/api/$1\",");

  // Note: /api/users is used for sign up (POST) which shouldn't require auth.
  // Wait, UserManagement.tsx uses GET /api/users which DOES require auth.
  // So we should replace /api/users too, EXCEPT in SignUp.tsx!
  
  if (file !== 'SignUp.tsx' && file !== 'SignIn.tsx') {
    content = content.replace(/fetch\('\/api\/users'\)/g, "fetchWithAuth('/api/users')");
    content = content.replace(/fetch\('\/api\/users',/g, "fetchWithAuth('/api/users',");
    content = content.replace(/fetch\('\/api\/login',/g, "fetchWithAuth('/api/login',");
  }
  
  fs.writeFileSync(filePath, content);
}
console.log('Done!');
