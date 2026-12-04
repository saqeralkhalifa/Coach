// Instagram spotlight card in the Arabian Method theme, Night and sand (arabianmethod.com refresh of 25 November 2026).
// Paste into the javascript tool on a live saqeralkhalifa.com tab after filling CARD below.
// Then: zoom region 0,0,535,669 at scale 1 with save_to_disk, resize to 1080x1350 with PIL, then run: document.getElementById('igcard').remove()
// Theme tokens from arabianmethod.com: night #0F1B2D, night line #2C3E5A, on night #EEE7DB, on night muted #A7B3C6, gold #E2A93B (on night only),
// sand #F6F2EB, ink #111827, text #374151, muted #5B6472, line #E5DED2, gold text on sand #8A5A00. Font: Readex Pro for English and Arabic.
// The card repeats the site: a night header bar with the gold star, a sand body, and a night footer bar.
// The surname (last word) of each name is set in the gold text color. For a team, set wide:true to put the photo across the full width.
// Arabic text is shown with Arabic-Indic digits, as on the Arabic pages of the site.
const CARD = {
  photo: 'https://saqeralkhalifa.com/wp-content/uploads/YYYY/MM/FILE.jpg?w=640',
  pos: '50% 40%',
  wide: false,
  en_first: 'Dalia', en_last: 'Mohd',
  en_sum: 'One or two sentence summary.',
  ar_first: 'داليا', ar_last: 'محمد',
  ar_sum: 'ملخص من جملة أو جملتين',
  handle: 'daliasrunway'
};
window.scrollTo(0,0);
let lk=document.createElement('link');lk.rel='stylesheet';lk.href='https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&display=swap';document.head.appendChild(lk);
await new Promise(r=>setTimeout(r,1200));
await Promise.all(['400','600','700'].map(w=>document.fonts.load(w+" 20px 'Readex Pro'","Arabian Method المنهج العربي")));
const AR=s=>String(s).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const F="font-family:'Readex Pro',sans-serif !important;";
const NIGHT='#0F1B2D',LINE='#2C3E5A',ON='#EEE7DB',ONM='#A7B3C6',GOLD='#E2A93B',SAND='#F6F2EB',INK='#111827',TEXT='#374151',MUTED='#5B6472',RULE='#E5DED2',ACC='#8A5A00';
const star=`<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><g transform="translate(16 16)" fill="none" stroke="${GOLD}" stroke-width="2" stroke-linejoin="round"><rect x="-10" y="-10" width="20" height="20"/><rect x="-10" y="-10" width="20" height="20" transform="rotate(45)"/></g></svg>`;
const photo=`<img src="${CARD.photo}" style="${CARD.wide?'width:100% !important;height:250px !important;':'width:226px !important;height:100% !important;'}object-fit:cover;object-position:${CARD.pos};border-radius:12px;max-width:none !important;box-shadow:none;display:block">`;
const textEn=`<div style="${F}font-size:30px;font-weight:700;line-height:1.1;letter-spacing:-0.3px;color:${INK}">${CARD.en_first} <span style="${F}color:${ACC}">${CARD.en_last}</span></div><div style="${F}font-size:15px;font-weight:400;line-height:1.5;margin-top:10px;color:${TEXT}">${CARD.en_sum}</div>`;
const textAr=`<div dir="rtl" style="${F}font-size:25px;font-weight:700;line-height:1.4;color:${INK};text-align:right">${AR(CARD.ar_first)} <span style="${F}color:${ACC}">${AR(CARD.ar_last)}</span></div><div dir="rtl" style="${F}font-size:15px;font-weight:400;line-height:1.8;margin-top:6px;color:${TEXT};text-align:right">${AR(CARD.ar_sum)}</div>`;
const credit=`<div style="${F}font-size:11px;font-weight:500;color:${MUTED};margin-top:10px">Photo @${CARD.handle}</div>`;
const middle=CARD.wide
 ? `<div style="display:flex;flex-direction:column;flex:1;min-height:0">${photo}<div style="display:flex;gap:20px;margin-top:16px;flex:1"><div style="flex:1">${textEn}</div><div style="flex:1">${textAr}</div></div>${credit}</div>`
 : `<div style="display:flex;gap:20px;flex:1;min-height:0">${photo}<div style="flex:1;display:flex;flex-direction:column">${textEn}<div style="height:1px;background:${RULE};margin:16px 0"></div>${textAr}<div style="flex:1"></div>${credit}</div></div>`;
let c=document.createElement('div');c.id='igcard';
c.style.cssText=`position:fixed;top:0;left:0;width:540px;height:675px;background:${SAND};z-index:2147483647;box-sizing:border-box;color:${INK};display:flex;flex-direction:column;${F}`;
c.innerHTML=`<div style="height:60px;flex:0 0 auto;background:${NIGHT};display:flex;align-items:center;justify-content:space-between;padding:0 26px">`
 +`<span style="display:flex;align-items:center;gap:10px;${F}font-size:16px;font-weight:600;color:${ON}">${star}Arabian Method</span>`
 +`<span style="${F}font-size:12px;font-weight:600;color:${NIGHT};background:${GOLD};border-radius:999px;padding:5px 12px">In the spotlight</span></div>`
 +`<div style="flex:1;min-height:0;display:flex;flex-direction:column;padding:18px 26px 18px">`
 +`<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="${F}font-size:13px;font-weight:600;color:${ACC}">Team Bahrain Triathlon</span><span dir="rtl" style="${F}font-size:14px;font-weight:600;color:${ACC}">في دائرة الضوء</span></div>`
 +`<div style="height:1px;background:${RULE};margin:12px 0 16px"></div>${middle}</div>`
 +`<div style="height:44px;flex:0 0 auto;background:${NIGHT};display:flex;align-items:center;justify-content:space-between;padding:0 26px"><span style="${F}font-size:12px;font-weight:500;color:${ONM}">arabianmethod.com/notables</span><span style="${F}font-size:12px;font-weight:500;color:${ONM}">Bahrain</span></div>`;
document.body.appendChild(c);
await document.fonts.ready;await new Promise(r=>setTimeout(r,1500));
[...document.fonts].filter(f=>/Readex/.test(f.family)&&f.status==='loaded').map(f=>f.family+' '+f.weight).join('; ')
