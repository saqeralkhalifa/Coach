// Vertical spotlight card for the reels, 9:16, in the Arabian Method Night and sand theme.
// Dr. Saqer AlKhalifa's instruction of 26 December 2026: the closing card of every reel fills the whole
// vertical frame, with the brand and the writing laid out for the reel size instead of the 4:5 post card.
// Paste into the javascript tool on a live saqeralkhalifa.com tab after filling CARD below (the same values
// as card-arabian-method.js). The card is 540 x 960 CSS px and is captured in two halves:
//   1. run this file; it returns the loaded font weights and shows the top half at 0,0
//   2. zoom region [0,0,535,475] at scale 1 with save_to_disk (top half)
//   3. run: document.getElementById('igvcard').style.top='-480px'   then zoom the same region again (bottom half)
//   4. python3 tools/photo_stitch.py TOP.png BOTTOM.png queue/<package>/card-vertical.jpg
//      then python3 -c "from PIL import Image; im=Image.open('queue/<package>/card-vertical.jpg'); im.resize((1080,1920), Image.LANCZOS).save('queue/<package>/card-vertical.jpg', quality=92)"
//   5. document.getElementById('igvcard').remove()
// The Arabian Method logo is not drawn here: make_reel.py lays the logo over every frame at one fixed place in
// the top left corner, and the night band at the top of this card leaves that place free, so the logo never moves.
// Keep text clear of the right edge and the bottom, where Instagram puts its buttons and the caption.
const CARD = {
  photo: 'https://saqeralkhalifa.com/wp-content/uploads/YYYY/MM/FILE.jpg?w=1080',
  pos: '50% 40%',
  team: false,
  en_first: 'Dalia', en_last: 'Mohd',
  en_sum: 'One or two sentence summary.',
  ar_first: 'داليا', ar_last: 'محمد',
  ar_sum: 'ملخص من جملة أو جملتين',
  handle: 'daliasrunway'
};
window.scrollTo(0,0);
if(!document.querySelector('link[href*="Readex+Pro"]')){let lk=document.createElement('link');lk.rel='stylesheet';lk.href='https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&display=swap';document.head.appendChild(lk);}
await new Promise(r=>setTimeout(r,1200));
await Promise.all(['400','500','600','700'].map(w=>document.fonts.load(w+" 20px 'Readex Pro'","Arabian Method المنهج العربي")));
const AR=s=>String(s).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const F="font-family:'Readex Pro',sans-serif !important;";
const NIGHT='#0F1B2D',ONM='#A7B3C6',GOLD='#E2A93B',SAND='#F6F2EB',INK='#111827',TEXT='#374151',MUTED='#5B6472',RULE='#E5DED2',ACC='#8A5A00';
const ph=CARD.team?262:330;
document.getElementById('igvcard')?.remove();
let c=document.createElement('div');c.id='igvcard';
c.style.cssText=`position:fixed;top:0;left:0;width:540px;height:960px;background:${SAND};z-index:2147483647;box-sizing:border-box;color:${INK};display:flex;flex-direction:column;${F}`;
c.innerHTML=
 // night band; the logo is laid over its left side by make_reel.py at 28,115 (56,230 in the 1080 frame)
 `<div style="height:160px;flex:0 0 auto;background:${NIGHT};position:relative">`
 +`<span style="position:absolute;right:30px;top:113px;${F}font-size:15px;font-weight:600;color:${NIGHT};background:${GOLD};border-radius:999px;padding:7px 15px">In the spotlight</span></div>`
 +`<div style="flex:1;min-height:0;display:flex;flex-direction:column;padding:22px 34px 0 30px">`
 +`<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="${F}font-size:15px;font-weight:600;color:${ACC}">Team Bahrain Triathlon</span><span dir="rtl" style="${F}font-size:16px;font-weight:600;color:${ACC}">في دائرة الضوء</span></div>`
 +`<div style="height:1px;background:${RULE};margin:14px 0 18px"></div>`
 +`<img src="${CARD.photo}" style="width:100% !important;height:${ph}px !important;object-fit:cover;object-position:${CARD.pos};border-radius:14px;max-width:none !important;display:block;flex:0 0 auto">`
 +`<div style="${F}font-size:11px;font-weight:500;color:${MUTED};margin-top:7px">Photo @${CARD.handle}</div>`
 +`<div style="${F}font-size:36px;font-weight:700;line-height:1.1;letter-spacing:-0.3px;color:${INK};margin-top:16px">${CARD.en_first} <span style="${F}color:${ACC}">${CARD.en_last}</span></div>`
 +`<div style="${F}font-size:17px;font-weight:400;line-height:1.5;margin-top:8px;color:${TEXT}">${CARD.en_sum}</div>`
 +`<div style="height:1px;background:${RULE};margin:16px 0 10px"></div>`
 +`<div dir="rtl" style="${F}font-size:30px;font-weight:700;line-height:1.4;color:${INK};text-align:right">${AR(CARD.ar_first)} <span style="${F}color:${ACC}">${AR(CARD.ar_last)}</span></div>`
 +`<div dir="rtl" style="${F}font-size:17px;font-weight:400;line-height:1.8;margin-top:4px;color:${TEXT};text-align:right">${AR(CARD.ar_sum)}</div>`
 +`</div>`
 +`<div style="height:90px;flex:0 0 auto;background:${NIGHT};display:flex;align-items:flex-start;justify-content:space-between;padding:22px 30px 0"><span style="${F}font-size:15px;font-weight:500;color:${ONM}">arabianmethod.com/notables</span><span style="${F}font-size:15px;font-weight:500;color:${ONM}">Bahrain</span></div>`;
document.body.appendChild(c);
await document.fonts.ready; await c.querySelector('img').decode().catch(()=>{}); await new Promise(r=>setTimeout(r,1200));
const body=c.children[1]; const over=body.scrollHeight>body.clientHeight;
[...document.fonts].filter(f=>/Readex/.test(f.family)&&f.status==='loaded').map(f=>f.weight).join(',')+(over?' | TEXT TOO LONG: shorten a summary':' | fits')
