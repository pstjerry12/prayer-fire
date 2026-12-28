const { chromium } = require('playwright');
const slides = [
  ['01-pray-3-times-a-day','Pray 3 times a day','A daily habit of prayer:<br>a cure for prayerlessness','c32.jpg'],
  ['02-guided-prayer','Guided 7-step<br>prayer','Mercy, thanks and more,<br>each step timed for you','c30.jpg'],
  ['03-write-prayer-points','Write your<br>prayer points','For your family, your needs, healing and more','c31.jpg'],
  ['04-prayer-alarms','Never miss<br>prayer time','Real alarms at midnight, noon and 4 AM','c27.jpg'],
  ['05-bible-offline','The whole Bible,<br>offline','Six translations, saved on your phone','c26.jpg'],
  ['06-listen-to-the-bible','Read and listen','Tap Listen to hear any chapter read aloud','c25.jpg'],
  ['07-prayer-verses','Pray with<br>Scripture','Verses by topic: faith, healing, peace and more','c24.jpg'],
  ['08-fasting-tracker','Fasting tracker','Choose a 3, 7, 21 or 40-day fast','c28.jpg'],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const [name, h, s, img] of slides) {
    const u = 'file://' + process.argv[2] + '/slide.html?' + new URLSearchParams({ h, s, img });
    await p.goto(u); await p.waitForTimeout(400);
    await p.evaluate(async () => { await document.fonts.ready; const i = document.getElementById('shot'); if (!i.complete) await new Promise(r => i.onload = r); });
    // fit the phone between the subtitle and the bottom
    await p.evaluate(() => {
      const sub = document.getElementById('s').getBoundingClientRect().bottom;
      const avail = 1920 - 52 - (sub + 50) - 32;
      const i = document.getElementById('shot');
      const ratio = i.naturalWidth / i.naturalHeight;
      document.body.style.setProperty('--w', Math.min(700, Math.floor(avail * ratio)) + 'px');
    });
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${process.argv[3]}/${name}.png` });
  }
  await b.close();
})();
