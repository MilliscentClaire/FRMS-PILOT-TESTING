const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.toString()));
  
  await page.goto('http://localhost:5173/login', { waitUntil: 'networkidle0' });
  
  // Fill login form
  await page.type('input[type="email"]', 'student1@example.com');
  await page.type('input[type="password"]', 'password123');
  
  // Wait for and click the 'Sign In to Portal' button
  await page.click('button[type="submit"]');
  
  // Wait for navigation
  await page.waitForNavigation({ waitUntil: 'networkidle0' });
  
  // Go to /request
  await page.goto('http://localhost:5173/request', { waitUntil: 'networkidle0' });
  
  // Wait 2 seconds for any React render errors
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  await browser.close();
})();
