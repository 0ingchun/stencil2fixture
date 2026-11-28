import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests', testMatch:'browser.spec.js', workers:1,
  outputDir:'tmp/browser-results', timeout:45000,
  use:{baseURL:'http://127.0.0.1:4173/fixture/', locale:'zh-CN', viewport:{width:1440,height:1100},
    launchOptions:process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{},
  },
  webServer:{command:'node scripts/serve-test.mjs',url:'http://127.0.0.1:4173/fixture/',reuseExistingServer:false},
});
