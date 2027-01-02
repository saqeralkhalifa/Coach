/* Arabian Method (formerly AI Coach), arabianmethod.com. Accounts, plans and check-ins live in Supabase.
   Until CONFIG.supabaseUrl is filled in, the page runs as a preview and saves nothing. */
(function(){
"use strict";

var CONFIG = {
  supabaseUrl: "https://rptntnofsuozxnmtzulk.supabase.co",          // e.g. https://abcdefgh.supabase.co
  supabaseKey: "sb_publishable_NqCGnIBcjy5WXwI77eKdFg_JvnwPT4o",          // publishable (anon) key from Settings > API
  intervalsClientId: "1650",    // from the Intervals.icu app page
  consentVersion: "2026-12-22",
  build: "20270102a", // must match /version.json; a different published build shows the reload prompt
  g2: true, // step G2 (10 December 2026): code ready; it shows only while the database row feature_flags g2 is on, so the switch is in the database.
  g4: true,              // kill switch for step G4; the live switch is the database row feature_flags g4 (off until the privacy wording is approved)
  g3: true,              // kill switch for step G3; the live switch is the database row feature_flags g3
  t1: true, // step T1 (10 December 2026): the setup screen opens a conversation with the coach first; false shows only the short form.
  g1: true, // step G1 of the game layer (10 December 2026): the week star, Done, the coach's line, founding numbers. false hides it all.
  googleSignIn: true, // Google provider saved in Supabase on 13 Nov 2026
  benefitPay: { name: "[NAME ON BENEFITPAY]", number: "[BENEFITPAY NUMBER OR IBAN]" },
  bank: { holder: "[ACCOUNT HOLDER]", bank: "[BANK NAME]", iban: "[IBAN]", swift: "[SWIFT CODE]" },
  fee: 20
};
var LIVE = /^https:\/\//.test(CONFIG.supabaseUrl) && CONFIG.supabaseKey.length > 20;
/* Repair links that arrive as #signin#access_token=... so the auth library can read the tokens. */
(function(){
  var h = location.hash, i = h.search(/(access_token|error|error_code)=/);
  if(i > 1){ var j = h.lastIndexOf("#", i); if(j > 0) history.replaceState(null, "", location.pathname + location.search + h.slice(j)); }
})();
var LINK_ERR = /error_code=otp_expired|error=access_denied/.test(location.hash);
var SIGNUP_LINK = /type=signup/.test(location.hash); // the link in the confirmation email, read before the auth library clears the address
var RECOVERY_TOKENS = (function(){
  var q = new URLSearchParams(location.hash.replace(/^#/, ""));
  return q.get("access_token") && q.get("refresh_token") ? { access_token:q.get("access_token"), refresh_token:q.get("refresh_token") } : null;
})();
var sb = LIVE && window.supabase ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey) : null;
var FLAGS = { city:false, g2:false, g3:false, g4:false, g4_open:false }; // read from the table feature_flags at start (step G2, 10 December 2026)
var PROG = null;       // progress_summary of the signed in athlete while G2 is on

/* ---------- language ---------- */
function initLang(){
  try{
    var q = (location.search.match(/[?&]lang=(ar|en)\b/) || [])[1]; if(q) return q;
    var s = localStorage.getItem("mc-lang"); if(s === "ar" || s === "en") return s;
    var n = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    if(/^ar/i.test(n)) return "ar";
  }catch(e){}
  return "en";
}
var LANG = initLang();

var DAYS = ["Fri","Sat","Sun","Mon","Tue","Wed","Thu"];
var T = {
en:{
  previewBar:"<b>Preview</b>This page is not yet connected to its database. The forms check what you enter, but nothing is saved or sent.",
  register:"Register", signin:"Sign in", signout:"Sign out", save:"Save",
  tabOverview:"Overview", tabWeek:"My week", tabCoach:"Coach", tabConnect:"Watch and devices", tabProfile:"Profile", tabMembership:"Membership", tabAdmin:"Admin",
  regH:"Create your account", regLead:"You will receive an email to confirm your address before your account opens.",
  fName:"Full name", fEmail:"Email", fPass:"Password", fPassH:"At least 10 characters", fPass2:"Repeat password", fPass2H:"Must match", fPassNew:"New password",
  fCountry:"Country of residence", fYear:"Year of birth", fYearH:"Used to set recovery rules for athletes aged 45 and over",
  consentsH:"Consents", consentsHint:"Each box is required. You can withdraw any consent later from your profile, which pauses your plan.",
  cAge:"I am 18 years old or older.",
  cTerms:'I have read and accept the <a href="#terms" data-go="terms">terms and medical disclaimer</a>. I understand the coach does not give medical advice, and I will get clearance from a doctor before starting.',
  cHealth:'I give my explicit consent to the collection and processing of my health data (heart rate, sleep, workouts, and reports of pain, illness or symptoms) to write and adjust my training plans, as set out in the <a href="#privacy" data-go="privacy">privacy notice</a>.',
  cTransfer:"I consent to my data being stored and processed in the European Union (Germany and Ireland) and the United States, by the service providers named in the privacy notice, and exchanged with Intervals.icu if I connect it.",
  cAi:"I understand that my plans are proposed by an AI system, checked against fixed training rules and supervised by the Arabian Method team, and that I can ask for any plan to be reviewed by the team.",
  regBtn:"Create account", regOk:"Check your email and open the confirmation link. Your account opens once your address is confirmed, and your coach then asks a few short questions and writes your first week straight away.",
  eName:"Enter your full name.", eEmail:"Enter a valid email address.", ePass:"The password needs at least 10 characters.", eLeaked:"This password has appeared in a known data leak elsewhere, so it is easy to guess. Please choose a different one.", ePass2:"The two passwords do not match.",
  eYear:"Enter your year of birth.", eAge:"Registration is open to adults aged 18 and over.", eConsent:"Every consent box is required to register.",
  eNet:"Something went wrong. Check your connection and try again.", eSession:"Your sign-in has expired. Please sign in again, then try once more.", ePreview:"This is a preview, so nothing was saved.",
  signinH:"Sign in to your account", forgot:"Forgot password", resetH:"Choose a new password",
  eSignin:"The email or password is not correct, or the email address has not been confirmed yet.",
  forgotSent:"If an account exists for that address, an email with a link to set a new password has been sent.", resetDone:"Your password has been changed.", eLinkOld:"This reset link has expired or was already used. Go back, choose Forgot password, and open the newest email in this same browser.", eSamePass:"Choose a password that is different from your old one.",
  connH:"Connect your watch", connLead:"Connect once, and your workouts, sleep and resting heart rate come in by themselves. The daily check-in is on My week.",
  ciH:"Today's check-in", ciNot:"Not sent", ciSent:"Sent", ciPausedBadge:"Plan paused",
  ciSleep:"Hours slept last night", ciRhr:"Resting heart rate this morning", ciFeel:"How you feel",
  ciPain:"I have pain or an injury", ciIll:"I feel unwell or have cold or flu symptoms", ciFever:"I have a fever",
  ciWarn:"I have had chest pain, fainting, dizziness, palpitations or unusual breathlessness",
  ciNote:"Anything else the coach should know", ciSend:"Send check-in",
  ciPaused:"Your plan is paused. Please see a doctor before training again. The Arabian Method team has been told and will contact you.",
  ciUrgent:"Stop training now. If you have chest pain, have fainted or feel very unwell, call your local emergency number or go to the nearest emergency department. The Arabian Method team has been told.",
  eSleep:"Enter how many hours you slept.", eFeel:"Choose how you feel today.",
  gH:"Garmin through Intervals.icu", gNot:"Not connected", gOk:"Connected",
  gP:"Intervals.icu links to Garmin Connect. Sessions from your plan go to your watch, and finished workouts, sleep and resting heart rate come back.",
  g1:"Create a free account at intervals.icu.", g2:"In its settings, connect Garmin Connect and turn on upload of planned workouts.", g3:"Press the button below and approve access.",
  gBtn:"Connect Intervals.icu", gAgain:"Connect again",
  gDone:"Intervals.icu is connected.", gFail:"The connection did not complete. Please try again.",
  uH:"Upload workout files", uNone:"No files", uP:"For Coros, Suunto, Polar, Apple Watch or any other device. Export the file from your watch app and add it here.",
  uDrag:"Drag files here, or", uChoose:"Choose files", uOk:"Received", uBad:"Not a workout file", uErr:"Could not be read",
  planned:"Planned", notYet:"Not yet available", notSupported:"Not supported",
  tpP:"Partner access will be requested from TrainingPeaks. If it is approved, your sessions will also appear in your TrainingPeaks calendar.",
  stravaP:"Strava's API terms do not allow its data to be used by AI systems, so it cannot be connected. If your watch also syncs to Strava, connect the watch here directly.",
  clearH:"Restarting your plan", clearP:"Your plan was paused after a report of pain, illness or symptoms. Once a doctor has cleared you to train, confirm it below and the Arabian Method team will restart your plan.",
  clearCheck:"A doctor has examined me and cleared me to return to training.", clearBtn:"Send confirmation", clearOk:"Thank you. The Arabian Method team will review this and restart your plan.", eClear:"Tick the box to confirm.",
  profH:"Your race and your week", profLead:"The plan is built from these answers. You can change them at any time, and next week's plan adjusts.",
  pRace:"Target race", pDate:"Race date", pDist:"Distance", pYears:"Years of endurance training", pHours:"Hours you train now, per week",
  pDays:"Days you can train", pSwim:"Preferred swim days", pSwimH:"Choose the days you have pool or open water access",
  pLong:"Day for your long session", pTime:"Usual training time", pEquip:"Equipment you use",
  pHr:"Heart rate monitor (watch or chest strap)", pPower:"Power meter on the bike", pTrainer:"Indoor trainer",
  pInj:"Injuries or health conditions the coach should know about", pInjH:"Leave blank if none. This is kept for the Arabian Method team and is not sent to the AI system.",
  profOk:"Profile saved.", eDate:"Enter a race date in the future.", eDist:"Choose a race distance.", eDays:"Choose at least three days you can train.", eYears:"Choose your years of training.",
  rightsEyebrow:"Your data", rightsH:"Download, withdraw or delete", rightsLead:"These are your rights under the data protection law that applies to you, and you can use them here at any time.",
  dlH:"Download your data", dlP:"A file with everything held about you: profile, consents, check-ins, workouts, plans and payments, if any.", dlBtn:"Download",
  consH:"Your consents", consP:"Withdrawing a consent pauses your plan, because the service cannot run without it.", withdraw:"Withdraw", withdrawn:"Withdrawn", given:"Given",
  kAge:"Age 18 or over", kTerms:"Terms", kMedical:"Medical disclaimer", kHealth:"Health data", kTransfer:"International data transfer", kAi:"AI processing", kEmail:"Email",
  confirmWithdraw:"Withdraw this consent? Your plan will pause.",
  delH:"Delete your account", delP:"Deletes your account and all your data, and disconnects Intervals.icu. Payment records, if any, are kept without health data, as the law requires.",
  delLabel:"Type DELETE to confirm", delBtn:"Delete account", eDel:"Type DELETE in capital letters to confirm.", delDone:"Your account has been deleted.",
  outH:"Sign out", outP:"Sign out of this browser.",
  memH:"Membership", memLead:"Membership is free, and no payment details are needed.",
  memFee:"Monthly fee", memPrice:"US$20 a month, first month free",
  memIncl:"Weekly plans, daily sessions sent to your watch, the daily check-in, and review of any flagged report by the Arabian Method team.",
  bpH:"BenefitPay", bpP:"Send US$20, or the equivalent, for each month by BenefitPay to:", bankMicro:"Bank transfer", bankH:"From any bank", bankP:"Send US$20 for each month, or the equivalent, by bank transfer. Bank charges are paid by the sender.",
  dName:"Name", dNumber:"BenefitPay", dHolder:"Account holder", dBank:"Bank", dIban:"IBAN", dSwift:"SWIFT", dRef:"Reference",
  reportMicro:"After paying", reportH:"Report your payment", payMethod:"Method", payMonths:"Months paid", payRef:"Payment reference",
  paySend:"Report payment", payOk:"Payment reported. You will see it confirmed here once it has been checked.", eRef:"Enter the payment reference from your receipt.",
  pReported:"Reported", pConfirmed:"Confirmed", pRejected:"Not found",
  memTerms:'Membership terms are in the <a href="#terms" data-go="terms">terms and medical disclaimer</a>.',
  stPending:"Your account is being set up. Membership is free, and no payment is needed.", stTrialWait:"Your membership is free. It starts when your first plan is approved.", stFree:"Your membership is active and free. No payment is needed.", stTrial:function(d){return "Your membership is active until "+d+".";}, payLater:"Membership is free, and no payment is needed.", stActive:function(d){return "Your membership is active until "+d+".";}, stPaused:"Your plan is paused.", stClosed:"Your account is closed.",
  signedOutMem:"Register or sign in to see your membership.",
  wkEyebrow:"My week", wkNone:"Your first plan is being prepared", wkNoneP:"Your plan arrives every Friday and covers Saturday to the following Saturday. Every plan is checked against the safety rules before it is sent, and a plan the checker cannot correct is reviewed by the Arabian Method team. Complete your profile, connect your watch and send your daily check-in.",
  wkPending:"Your account is being set up", wkPendingP:"Membership is free, and no payment is needed. Your first plan will follow once your account is ready.",
  wkPaused:"Your plan is paused", wkPausedP:"Your plan was paused after a report of pain, illness or symptoms, or a withdrawn consent. The Arabian Method team has been told.",
  wkH:function(i,ph){return "Week "+i+", "+ph+" phase";}, wkLead:function(r,d,w){var n = Number(w), s = (w === "" || w === null || w === undefined || isNaN(n)) ? "" : n === 0 ? " Race week." : n === 1 ? " 1 week to go." : " " + n + " weeks to go."; var nm = String(r || "").replace(/[\u2068\u2069]/g, "").trim(); return nm && d ? "Target race: "+r+", "+d+"."+s : nm ? "Target race: "+r+". No race date yet, so this is base training." : d ? "Race day: "+d+"."+s : "";},
  todayL:"Today", rest:"Rest day", min:"min", sentGarmin:"Sent to Intervals.icu and Garmin Connect. It appears on your watch after the next sync.", notSent:"It is sent to your watch early on the morning of the session.",
  easy:"Easy", moderate:"Moderate", hard:"Hard", zone:"zone", made_easier:"Made easier",
  chH:"Talk to your coach", chLead:"Ask about a session, travel or how you feel.",
  chDo:"Your coach can move, shorten or change sessions within the safety rules, and changes go to your watch and calendar.",
  chAi:"Your coach is an AI that follows a scientifically designed algorithm, built on published research. Anything it flags is reviewed by the Arabian Method team, who can reply here. Report pain or illness here or in the daily check-in, and your plan will pause until a doctor clears you.",
  chLabel:"Your message", chSend:"Send", chEmpty:"Write a message first.", chYou:"You", chCoach:"Coach", chDr:"Arabian Method team", chThinking:"Your coach is replying.", chHello:"Your conversation with your coach will appear here.",
  chMic:"Speak", chMicStop:"Stop", chMicHint:"Speak now. Check the words before you send them.", chMicNo:"Voice input is not available in this browser. On an iPhone it works in Safari, and on a computer or Android phone it works in Chrome. You can also type your message.", chListen:"Listen", chMicErr:"Voice input stopped. Check that the site may use your microphone, or type your message.",
  pHeatH:"Heat", pHeat:"I am new to hot weather, or just back from a cooler climate. Your coach takes extra care with heat for the next two weeks.",
  pRamH:"Ramadan", pRamHint:"Optional. If you fast in Ramadan, your coach plans sessions around iftar and suhoor during the month. This choice is used only for your training plan.",
  pRamCons:"I agree that my Ramadan setting, which may indicate my religion, is used only to plan my training. I can withdraw this consent on this page at any time.", eRamCons:"Please tick the consent for the Ramadan setting, or choose \"Not set\".", kReligion:"Ramadan setting",
  pRamStart:"First day of Ramadan for you (change it if your country starts on a different day)", pRamDays:"The days you plan to fast",
  condL:function(w, a){ return "Forecast heat (WBGT estimate) " + w + "°C" + (a ? ", " + a : ""); }, condA:{indoors:"moved indoors", easy:"made easy for the heat", shorter:"shortened for the heat", coolest_hour:"train at the coolest hour", watch:"warm, drink well"},
  dyH:"Plan around my calendar", dyP:"Paste the private address of your work or personal calendar and your coach will place sessions around your busy hours and travel. Only the start and end times of busy periods are kept, never titles, places, people or notes. You can disconnect at any time, which deletes them at once.",
  dyHowH:"Where to find your calendar's private address", dyHowG:"Google Calendar on a computer: Settings, choose the calendar on the left, then copy \"Secret address in iCal format\".", dyHowO:"Outlook.com or Microsoft 365: Settings, Calendar, Shared calendars, Publish a calendar, choose \"Can view when I'm busy\", Publish, then copy the ICS link.", dyHowA:"iCloud on a Mac or iPhone: open the calendar's settings, turn on Public Calendar, and copy the link.",
  dyLabel:"Calendar address (ends in .ics)", dyConnect:"Connect calendar", dyDisconnect:"Disconnect and delete busy times", dyBad:"Paste a calendar address from Google Calendar, Outlook or iCloud. It starts with https or webcal.",
  dyWaiting:"Connected. Your calendar will be read within the hour.", dyOk:function(n, at){ return "Connected. " + n + " busy period(s) in the next three weeks, last read " + at + "."; }, dyFail:function(m){ return "Your calendar could not be read: " + m; }, dyGone:"Disconnected. Your busy times have been deleted.",
  pNudgeH:"Messages from your coach", pNudge:"Let my coach message me first when it notices something useful, such as short sleep, a missed key session or a race coming up.",
  puH:"Notifications", puOff:"Turn on notifications to know when your coach replies or has something for you.", puOn:"Notifications are on for this device.", puIos:"On iPhone, first add Arabian Method to your Home Screen (Share, then Add to Home Screen), open it from there, and turn on notifications on this page.", puBtn:"Turn on notifications", puDenied:"Notifications are blocked for this site in your settings. You can allow them in your browser or phone settings.", puDone:"Notifications are on. You will hear from your coach on this device.",
  admChats:"Coach conversations", admReply:"Reply as Dr. Saqer AlKhalifa", admWaiting:"waiting for a reply",
  calH:"Your sessions in your own calendar", calP:"Subscribe once and every session appears in your phone or computer calendar, with the time, the duration and what to do. When your coach changes the plan, your calendar changes too.",
  calApple:"Apple Calendar", calGoogle:"Google Calendar", calOutlook:"Outlook", calCopy:"Copy link", calCopied:"Link copied. Paste it into your calendar app as a subscribed calendar.",
  calNote:"Google Calendar refreshes subscribed calendars on its own schedule, so a change can take a few hours to show there. Keep this link private, because anyone who has it can see your sessions.",
  calReset:"Reset my calendar link", calResetQ:"Reset your calendar link? The old link will stop working, and you will need to subscribe again with the new one.", calResetDone:"Your calendar link has been reset. Subscribe again with one of the buttons above.",
  coachNoteH:"Coach's note for this week", chartH:"Planned training, last 8 weeks", chartNote:"The lighter bars are recovery weeks.",
  sPlanned:"Planned this week", sLow:"Time at low intensity", sSleep:"Average sleep, last 7 nights", sRhr:"Resting heart rate, 7 day average",
  recentH:"Recent workouts", garminAttr:"Garmin",
  fitH:"Fitness, fatigue and form", fitL:"Fitness", fatL:"Fatigue", formL:"Form",
  fitNote:"Fitness is your average daily training load over the last six weeks, and fatigue is the same average over the last seven days. Form is fitness minus fatigue, so it falls after hard weeks and rises when you rest.",
  fitEarly:"These lines settle once six weeks of workouts from your watch have arrived.",
  fitSrc:"Based on the training load model of Banister and colleagues (1975), which coaches use widely. It describes the training you have done and does not predict a race result.",
  hrsH:"Training done, last 8 weeks", hrsNote:"Hours recorded by your watch in each training week, Saturday to Friday (Friday to Thursday before 9 January 2027).", hrsUnit:"h",
  hrsH2:"Planned and done, last 8 weeks", hrsPlan:"Planned", hrsNote2:"The bars are the hours your watch recorded in each training week, Saturday to Friday (Friday to Thursday before 9 January 2027), and the line across each bar is the time your plan set.",
  znH:"Time by intensity, last 8 weeks", znLow:"Low", znMod:"Moderate", znHigh:"High", znNote:"Each bar divides a week of training into low, moderate and high intensity, from the heart rate zones recorded with each workout. The number is the share at low intensity.",
  bestH:"Your longest so far", bestRun:"Longest run", bestBike:"Longest ride", bestSwim:"Longest swim",
  wdPace:"Pace", wdSpeed:"Speed", wdHr:"Average heart rate", wdMore:"Show details",
  moH:"Your calendar", moPrev:"Previous month", moNext:"Next month", moDone:"Done", moPlan:"Planned", moNone:"Nothing recorded or planned on this day.", moKey:"A filled dot is a workout from your watch or a session you marked Done. A ring is a session still to come.",
  dupH:"Workouts recorded twice", dupLead:function(n){ return n === 1 ? "One of your workouts looks like it was recorded twice, for example by a watch and a bike computer. Choose which records count. Until you choose, your charts count each effort once." : n + " of your workouts look like they were recorded twice, for example by a watch and a bike computer. Choose which records count. Until you choose, your charts count each effort once."; },
  dupUse:function(n){ return n === 1 ? "Use the suggested choice" : "Use the suggested choice for all " + n + " days"; }, dupMore:function(n){ return n === 1 ? "Check that day myself" : "Check the " + n + " days myself"; },
  dupSave:"Save my choice", dupAll:"They are all separate workouts", dupCount:"Count this one", dupSaved:"Saved. Your charts now follow your choice.", dupErr:"That could not be saved. Please try again.", dupOne:"Choose at least one record to count.",
  dupOut:function(n){ return n === 1 ? "You left out one record as a duplicate. Review it" : "You left out " + n + " records as duplicates. Review them"; },
  coachT:"For coaches: join Arabian Method as a coach | Arabian Method",
  fitOk:"Done as planned", fitNear:"Done, somewhat different from the plan", fitFar:"Done, very different from the plan", fitPl:"Planned", fitDn:"done",
  phases:{base:"base",build:"build",peak:"peak",taper:"taper",race:"race",finish_safely:"finish safely",recovery:"recovery"},
  admH:"Items that need you", admFlags:"Open flags", admPlans:"Plans awaiting approval", admPays:"Payments to confirm", admClear:"Clearance confirmations", admAth:"Athletes",
  approve:"Approve and send", reject:"Reject", confirm:"Confirm", notFound:"Not found", resolve:"Resolve", reactivate:"Restart plan", none:"Nothing here.",
  ruleNotes:"Rule checks", fixed:"fixed automatically", unresolved:"needs your decision",
  footer:'Arabian Method AI Coaching, <a href="https://arabianmethod.com/">arabianmethod.com</a>, <a href="guide.html?lang=en">How to use your coaching</a>, <a href="#privacy" data-go="privacy">Privacy notice</a>, <a href="#terms" data-go="terms">Terms and medical disclaimer</a>',
  opts:{
    countries:[["#","Middle East and North Africa"],["Bahrain","Bahrain"],["Saudi Arabia","Saudi Arabia"],["United Arab Emirates","United Arab Emirates"],["Kuwait","Kuwait"],["Qatar","Qatar"],["Oman","Oman"],["Algeria","Algeria"],["Egypt","Egypt"],["Iran","Iran"],["Iraq","Iraq"],["Jordan","Jordan"],["Lebanon","Lebanon"],["Libya","Libya"],["Mauritania","Mauritania"],["Morocco","Morocco"],["Palestine","Palestine"],["Sudan","Sudan"],["Syria","Syria"],["Tunisia","Tunisia"],["Turkey","Turkey"],["Yemen","Yemen"],["#","Europe, Asia and the Americas"],["Afghanistan","Afghanistan"],["Albania","Albania"],["Andorra","Andorra"],["Antigua and Barbuda","Antigua and Barbuda"],["Argentina","Argentina"],["Armenia","Armenia"],["Austria","Austria"],["Azerbaijan","Azerbaijan"],["Bahamas","Bahamas"],["Bangladesh","Bangladesh"],["Barbados","Barbados"],["Belarus","Belarus"],["Belgium","Belgium"],["Belize","Belize"],["Bhutan","Bhutan"],["Bolivia","Bolivia"],["Bosnia and Herzegovina","Bosnia and Herzegovina"],["Brazil","Brazil"],["Brunei","Brunei"],["Bulgaria","Bulgaria"],["Cambodia","Cambodia"],["Canada","Canada"],["Chile","Chile"],["China","China"],["Colombia","Colombia"],["Costa Rica","Costa Rica"],["Croatia","Croatia"],["Cuba","Cuba"],["Cyprus","Cyprus"],["Czech Republic","Czech Republic"],["Denmark","Denmark"],["Dominica","Dominica"],["Dominican Republic","Dominican Republic"],["Ecuador","Ecuador"],["El Salvador","El Salvador"],["Estonia","Estonia"],["Finland","Finland"],["France","France"],["Georgia","Georgia"],["Germany","Germany"],["Greece","Greece"],["Grenada","Grenada"],["Guatemala","Guatemala"],["Guyana","Guyana"],["Haiti","Haiti"],["Honduras","Honduras"],["Hungary","Hungary"],["Iceland","Iceland"],["India","India"],["Indonesia","Indonesia"],["Ireland","Ireland"],["Italy","Italy"],["Jamaica","Jamaica"],["Japan","Japan"],["Kazakhstan","Kazakhstan"],["Kosovo","Kosovo"],["Kyrgyzstan","Kyrgyzstan"],["Laos","Laos"],["Latvia","Latvia"],["Liechtenstein","Liechtenstein"],["Lithuania","Lithuania"],["Luxembourg","Luxembourg"],["Malaysia","Malaysia"],["Maldives","Maldives"],["Malta","Malta"],["Mexico","Mexico"],["Moldova","Moldova"],["Monaco","Monaco"],["Mongolia","Mongolia"],["Montenegro","Montenegro"],["Myanmar","Myanmar"],["Nepal","Nepal"],["Netherlands","Netherlands"],["Nicaragua","Nicaragua"],["North Korea","North Korea"],["North Macedonia","North Macedonia"],["Norway","Norway"],["Pakistan","Pakistan"],["Panama","Panama"],["Paraguay","Paraguay"],["Peru","Peru"],["Philippines","Philippines"],["Poland","Poland"],["Portugal","Portugal"],["Romania","Romania"],["Russia","Russia"],["Saint Kitts and Nevis","Saint Kitts and Nevis"],["Saint Lucia","Saint Lucia"],["Saint Vincent and the Grenadines","Saint Vincent and the Grenadines"],["San Marino","San Marino"],["Serbia","Serbia"],["Singapore","Singapore"],["Slovakia","Slovakia"],["Slovenia","Slovenia"],["South Korea","South Korea"],["Spain","Spain"],["Sri Lanka","Sri Lanka"],["Suriname","Suriname"],["Sweden","Sweden"],["Switzerland","Switzerland"],["Tajikistan","Tajikistan"],["Thailand","Thailand"],["Timor-Leste","Timor-Leste"],["Trinidad and Tobago","Trinidad and Tobago"],["Turkmenistan","Turkmenistan"],["Ukraine","Ukraine"],["United Kingdom","United Kingdom"],["United States","United States"],["Uruguay","Uruguay"],["Uzbekistan","Uzbekistan"],["Vatican City","Vatican City"],["Venezuela","Venezuela"],["Vietnam","Vietnam"],["#",""],["Other","Other"]],
    feel:[["","Choose one"],["fresh","Fresh"],["normal","Normal"],["tired","Tired"],["very_tired","Very tired"]],
    dist:[["","Choose a distance"],["sprint","Triathlon, sprint"],["olympic","Triathlon, Olympic"],["70.3","Triathlon, half distance (70.3)"],["ironman","Triathlon, full distance (Ironman)"],["3k","Running, 3 km"],["5k","Running, 5 km"],["10k","Running, 10 km"],["15k","Running, 15 km"],["half_marathon","Running, half marathon"],["marathon","Running, marathon"],["ultra","Running, ultramarathon"]],
    years:[["","Choose one"],["lt1","Less than 1"],["1to2","1 to 2"],["3to5","3 to 5"],["gt5","More than 5"]],
    days:[["Fri","Friday"],["Sat","Saturday"],["Sun","Sunday"],["Mon","Monday"],["Tue","Tuesday"],["Wed","Wednesday"],["Thu","Thursday"]],
    time:[["early","Early morning"],["midday","Midday"],["evening","Evening"],["varies","It varies"]],
    paymethod:[["benefitpay","BenefitPay"],["bank_transfer","Bank transfer"]],
    ramadan:[["","Not set"],["not_fasting","I am not fasting"],["fasting","I am fasting"],["partly","I am fasting on some days"]],
    months:[["1","1 month"],["2","2 months"],["3","3 months"],["6","6 months"],["12","12 months"]],
    strength:[["none","No strength sessions"],["gym","Gym"],["home","At home, no equipment"]],
    recovery:[["standard","Standard"],["extra","Extra recovery"]],
    summer:[["auto","Automatic, from the heat forecast"],["always","Always on"],["never","Never"]],
    role:[["A","A race: peak and taper for it"],["B","B race: race it well inside training"],["controlled","Controlled day: a long supported training day at a fixed cap"],["rehearsal","Rehearsal: a short race to practice pacing, fueling and transitions"]],
    roleShort:[["A","A race"],["B","B race"],["controlled","Controlled day"],["rehearsal","Rehearsal"]],
    racecond:[["","Not sure"],["hot","Hot"],["mild","Mild"],["cool","Cool"],["altitude","At altitude (above 1,500 m)"]],
    fitkind:[["run_test","Running 30 minute test"],["race","Race result"],["bike_power_test","Cycling 20 minute power test"],["bike_hr_test","Cycling 30 minute heart rate test"],["swim_css","Swim 400 m and 200 m test"]]
  },
  dayShort:{Sat:"Sat",Sun:"Sun",Mon:"Mon",Tue:"Tue",Wed:"Wed",Thu:"Thu",Fri:"Fri"}
},
ar:{
  previewBar:"<b>معاينة</b>هذه الصفحة غير متصلة بقاعدة بياناتها بعد. تتحقق النماذج مما تدخله، لكن لا يُحفظ شيء ولا يُرسل.",
  register:"التسجيل", signin:"تسجيل الدخول", signout:"تسجيل الخروج", save:"حفظ",
  tabOverview:"نظرة عامة", tabWeek:"أسبوعي", tabCoach:"المدرب", tabConnect:"الساعة والأجهزة", tabProfile:"الملف", tabMembership:"الاشتراك", tabAdmin:"الإدارة",
  regH:"أنشئ حسابك", regLead:"ستصلك رسالة بالبريد الإلكتروني لتأكيد عنوانك قبل تفعيل حسابك.",
  fName:"الاسم الكامل", fEmail:"البريد الإلكتروني", fPass:"كلمة المرور", fPassH:"10 أحرف على الأقل", fPass2:"أعد كتابة كلمة المرور", fPass2H:"يجب أن تتطابق", fPassNew:"كلمة المرور الجديدة",
  fCountry:"بلد الإقامة", fYear:"سنة الميلاد", fYearH:"تُستخدم لتطبيق قواعد الاستشفاء الخاصة بمن أتموا 45 عاما",
  consentsH:"الموافقات", consentsHint:"كل خانة مطلوبة. ويمكنك سحب أي موافقة لاحقا من صفحة ملفك، وسيؤدي ذلك إلى إيقاف خطتك.",
  cAge:"أقر بأنني أتممت 18 عاما.",
  cTerms:'قرأت <a href="#terms" data-go="terms">الشروط وإخلاء المسؤولية الطبية</a> وأقبلها، وأدرك أن المدرب لا يقدم مشورة طبية، وسأحصل على إذن من طبيب قبل البدء.',
  cHealth:'أوافق صراحة على جمع بياناتي الصحية (نبض القلب والنوم والتمارين وبلاغات الألم أو المرض أو الأعراض) ومعالجتها لإعداد خططي التدريبية وتعديلها، على النحو المبين في <a href="#privacy" data-go="privacy">إشعار الخصوصية</a>.',
  cTransfer:"أوافق على حفظ بياناتي ومعالجتها في الاتحاد الأوروبي (ألمانيا وأيرلندا) والولايات المتحدة، لدى مزودي الخدمات المذكورين في إشعار الخصوصية، وعلى تبادلها مع Intervals.icu إذا ربطته.",
  cAi:"أدرك أن خططي يقترحها نظام ذكاء اصطناعي، ويُتحقق منها وفق قواعد تدريب ثابتة، تحت إشراف فريق المنهج العربي، وأن لي أن أطلب من الفريق مراجعة أي خطة.",
  regBtn:"إنشاء الحساب", regOk:"افتح بريدك الإلكتروني واضغط رابط التأكيد. يُفعّل حسابك بعد تأكيد عنوانك، ثم تظهر خمسة أسئلة قصيرة للإعداد ليكتب مدربك خطتك الأولى.",
  eName:"اكتب اسمك الكامل.", eEmail:"اكتب بريدا إلكترونيا صحيحا.", ePass:"يجب ألا تقل كلمة المرور عن 10 أحرف.", eLeaked:"ظهرت كلمة المرور هذه في تسريب بيانات معروف في مكان آخر، لذلك يسهل تخمينها. يرجى اختيار كلمة مرور أخرى.", ePass2:"كلمتا المرور غير متطابقتين.",
  eYear:"اكتب سنة ميلادك.", eAge:"التسجيل متاح للبالغين الذين أتموا 18 عاما.", eConsent:"جميع خانات الموافقة مطلوبة للتسجيل.",
  eNet:"حدث خطأ. تحقق من اتصالك وحاول مرة أخرى.", eSession:"انتهت صلاحية تسجيل دخولك. يرجى تسجيل الدخول مرة أخرى ثم المحاولة من جديد.", ePreview:"هذه معاينة، لذلك لم يُحفظ شيء.",
  signinH:"سجّل الدخول إلى حسابك", forgot:"نسيت كلمة المرور", resetH:"اختر كلمة مرور جديدة",
  eSignin:"البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم يُؤكد البريد الإلكتروني بعد.",
  forgotSent:"إذا كان هناك حساب بهذا العنوان، فقد أُرسل إليه بريد يتضمن رابطا لتعيين كلمة مرور جديدة.", resetDone:"تم تغيير كلمة المرور.", eLinkOld:"انتهت صلاحية رابط إعادة التعيين أو استُخدم من قبل. ارجع واختر نسيت كلمة المرور، ثم افتح أحدث رسالة في المتصفح نفسه.", eSamePass:"اختر كلمة مرور مختلفة عن كلمة المرور القديمة.",
  connH:"اربط ساعتك", connLead:"اربطها مرة واحدة، فتصل تمارينك ونومك ونبضك في الراحة من تلقاء نفسها. والتسجيل اليومي في صفحة أسبوعي.",
  ciH:"تسجيل اليوم", ciNot:"لم يُرسل", ciSent:"أُرسل", ciPausedBadge:"الخطة متوقفة",
  ciSleep:"عدد ساعات النوم الليلة الماضية", ciRhr:"نبض الراحة هذا الصباح", ciFeel:"كيف تشعر",
  ciPain:"أشعر بألم أو لدي إصابة", ciIll:"أشعر بتوعك أو لدي أعراض زكام أو إنفلونزا", ciFever:"لدي حمى",
  ciWarn:"شعرت بألم في الصدر أو إغماء أو دوار أو خفقان أو ضيق غير معتاد في التنفس",
  ciNote:"أي أمر آخر ينبغي أن يعرفه المدرب", ciSend:"إرسال التسجيل",
  ciPaused:"توقفت خطتك. يُرجى مراجعة طبيب قبل العودة إلى التدريب. أُبلغ فريق المنهج العربي وسيتواصل معك.",
  ciUrgent:"توقف عن التدريب الآن. إذا كنت تشعر بألم في الصدر أو أصابك إغماء أو تشعر بتوعك شديد، فاتصل برقم الطوارئ في بلدك أو توجه إلى أقرب قسم طوارئ. أُبلغ فريق المنهج العربي.",
  eSleep:"اكتب عدد ساعات نومك.", eFeel:"اختر كيف تشعر اليوم.",
  gH:"Garmin عبر Intervals.icu", gNot:"غير مرتبط", gOk:"مرتبط",
  gP:"يرتبط Intervals.icu بخدمة Garmin Connect، فتصل حصص خطتك إلى ساعتك وتعود التمارين المكتملة وبيانات النوم ونبض الراحة.",
  g1:"أنشئ حسابا مجانيا على intervals.icu.", g2:"في إعداداته، اربط Garmin Connect وفعّل رفع التمارين المخططة.", g3:"اضغط الزر أدناه ووافق على منح الوصول.",
  gBtn:"ربط Intervals.icu", gAgain:"الربط من جديد",
  gDone:"تم ربط Intervals.icu.", gFail:"لم يكتمل الربط. يُرجى المحاولة مرة أخرى.",
  uH:"رفع ملفات التمارين", uNone:"لا توجد ملفات", uP:"لساعات Coros وSuunto وPolar وApple Watch وغيرها. صدّر الملف من تطبيق ساعتك وأضفه هنا.",
  uDrag:"اسحب الملفات إلى هنا، أو", uChoose:"اختر الملفات", uOk:"استُلم", uBad:"ليس ملف تمرين", uErr:"تعذرت قراءته",
  planned:"مخطط له", notYet:"غير متاح بعد", notSupported:"غير مدعوم",
  tpP:"سيُطلب الوصول بصفة شريك من TrainingPeaks، وإذا وافقت عليه ستظهر حصصك في تقويمك على TrainingPeaks أيضا.",
  stravaP:"لا تسمح شروط الواجهة البرمجية لخدمة Strava باستخدام بياناتها في أنظمة الذكاء الاصطناعي، لذلك لا يمكن ربطها. وإذا كانت ساعتك تتزامن مع Strava أيضا، فاربط الساعة هنا مباشرة.",
  clearH:"استئناف خطتك", clearP:"توقفت خطتك بعد بلاغ عن ألم أو مرض أو أعراض. بعد أن يأذن لك طبيب بالتدريب، أكد ذلك أدناه وسيستأنف فريق المنهج العربي خطتك.",
  clearCheck:"فحصني طبيب وأذن لي بالعودة إلى التدريب.", clearBtn:"إرسال التأكيد", clearOk:"شكرا لك. سيراجع فريق المنهج العربي التأكيد ويستأنف خطتك.", eClear:"ضع علامة في الخانة للتأكيد.",
  profH:"سباقك وأسبوعك", profLead:"تُبنى الخطة على هذه الإجابات، ويمكنك تعديلها في أي وقت فتتكيف خطة الأسبوع التالي.",
  pRace:"السباق المستهدف", pDate:"تاريخ السباق", pDist:"المسافة", pYears:"سنوات التدريب على رياضات التحمل", pHours:"ساعات تدريبك الحالية أسبوعيا",
  pDays:"الأيام التي تستطيع التدرب فيها", pSwim:"أيام السباحة المفضلة", pSwimH:"اختر الأيام التي يتاح لك فيها مسبح أو مياه مفتوحة",
  pLong:"يوم الحصة الطويلة", pTime:"وقت التدريب المعتاد", pEquip:"المعدات التي تستخدمها",
  pHr:"جهاز قياس نبض القلب (ساعة أو حزام صدر)", pPower:"مقياس القدرة على الدراجة", pTrainer:"جهاز تدريب منزلي للدراجة",
  pInj:"الإصابات أو الحالات الصحية التي ينبغي أن يعرفها المدرب", pInjH:"اتركها فارغة إن لم يكن هناك شيء. تُحفظ لاطلاع فريق المنهج العربي ولا تُرسل إلى نظام الذكاء الاصطناعي.",
  profOk:"حُفظ الملف.", eDate:"اكتب تاريخا قادما للسباق.", eDist:"اختر مسافة السباق.", eDays:"اختر ثلاثة أيام على الأقل للتدريب.", eYears:"اختر سنوات تدريبك.",
  rightsEyebrow:"بياناتك", rightsH:"التنزيل أو سحب الموافقة أو الحذف", rightsLead:"هذه حقوقك بموجب قانون حماية البيانات الذي ينطبق عليك، ويمكنك ممارستها هنا في أي وقت.",
  dlH:"تنزيل بياناتك", dlP:"ملف يتضمن كل ما يُحفظ عنك: الملف والموافقات والتسجيلات اليومية والتمارين والخطط والمدفوعات إن وجدت.", dlBtn:"تنزيل",
  consH:"موافقاتك", consP:"يؤدي سحب أي موافقة إلى إيقاف خطتك، لأن الخدمة لا تعمل بدونها.", withdraw:"سحب", withdrawn:"مسحوبة", given:"ممنوحة",
  kAge:"إتمام 18 عاما", kTerms:"الشروط", kMedical:"إخلاء المسؤولية الطبية", kHealth:"البيانات الصحية", kTransfer:"نقل البيانات دوليا", kAi:"المعالجة بالذكاء الاصطناعي", kEmail:"البريد الإلكتروني",
  confirmWithdraw:"هل تريد سحب هذه الموافقة؟ ستتوقف خطتك.",
  delH:"حذف حسابك", delP:"يحذف حسابك وجميع بياناتك ويلغي ربط Intervals.icu. وتُحفظ سجلات المدفوعات، إن وجدت، دون بيانات صحية، وفقا لما يقتضيه القانون.",
  delLabel:"اكتب DELETE للتأكيد", delBtn:"حذف الحساب", eDel:"اكتب DELETE بالأحرف الإنجليزية الكبيرة للتأكيد.", delDone:"حُذف حسابك.",
  outH:"تسجيل الخروج", outP:"تسجيل الخروج من هذا المتصفح.",
  memH:"الاشتراك", memLead:"الاشتراك مجاني، ولا حاجة إلى أي بيانات دفع.",
  memFee:"الرسوم الشهرية", memPrice:"20 دولارا أمريكيا شهريا، والشهر الأول مجاني",
  memIncl:"خطط أسبوعية، وحصص يومية تُرسل إلى ساعتك، والتسجيل اليومي، ومراجعة فريق المنهج العربي لأي بلاغ يُرفع إليه.",
  bpH:"BenefitPay", bpP:"أرسل 20 دولارا أو ما يعادلها عن كل شهر عبر BenefitPay إلى:", bankMicro:"التحويل البنكي", bankH:"من أي بنك", bankP:"أرسل 20 دولارا عن كل شهر أو ما يعادلها بالتحويل البنكي، ويتحمل المرسل الرسوم البنكية.",
  dName:"الاسم", dNumber:"BenefitPay", dHolder:"صاحب الحساب", dBank:"البنك", dIban:"IBAN", dSwift:"SWIFT", dRef:"المرجع",
  reportMicro:"بعد الدفع", reportH:"أبلغ عن دفعتك", payMethod:"طريقة الدفع", payMonths:"عدد الأشهر المدفوعة", payRef:"الرقم المرجعي للدفعة",
  paySend:"إبلاغ عن الدفعة", payOk:"تم الإبلاغ عن الدفعة، وسترى تأكيدها هنا بعد التحقق منها.", eRef:"اكتب الرقم المرجعي من إيصال الدفع.",
  pReported:"مُبلغ عنها", pConfirmed:"مؤكدة", pRejected:"لم يُعثر عليها",
  memTerms:'شروط الاشتراك واردة في <a href="#terms" data-go="terms">الشروط وإخلاء المسؤولية الطبية</a>.',
  stPending:"حسابك قيد الإعداد. الاشتراك مجاني، ولا يلزم أي دفع.", stTrialWait:"اشتراكك مجاني، ويبدأ عند اعتماد أول خطة لك.", stFree:"اشتراكك ساري ومجاني، ولا يلزم أي دفع.", stTrial:function(d){return "اشتراكك ساري حتى "+d+".";}, payLater:"الاشتراك مجاني، ولا يلزم أي دفع.", stActive:function(d){return "اشتراكك ساري حتى "+d+".";}, stPaused:"خطتك متوقفة.", stClosed:"حسابك مغلق.",
  signedOutMem:"سجّل أو سجّل الدخول لترى اشتراكك.",
  wkEyebrow:"أسبوعي", wkNone:"يجري إعداد خطتك الأولى", wkNoneP:"تصل خطتك كل يوم جمعة وتغطي من السبت إلى السبت الذي يليه. ويُتحقق من كل خطة وفق قواعد السلامة قبل إرسالها، وإذا لم يستطع المدقق تصحيح خطة راجعها فريق المنهج العربي. أكمل ملفك واربط ساعتك وأرسل تسجيلك اليومي.",
  wkPending:"حسابك قيد الإعداد", wkPendingP:"الاشتراك مجاني، ولا يلزم أي دفع. وتصلك خطتك الأولى عندما يصبح حسابك جاهزا.",
  wkPaused:"خطتك متوقفة", wkPausedP:"توقفت خطتك بعد بلاغ عن ألم أو مرض أو أعراض، أو سحب موافقة. وقد أُبلغ فريق المنهج العربي.",
  wkH:function(i,ph){return "الأسبوع "+i+"، مرحلة "+ph;}, wkLead:function(r,d,w){var n = Number(w), s = (w === "" || w === null || w === undefined || isNaN(n)) ? "" : n === 0 ? " أسبوع السباق." : n === 1 ? " بقي أسبوع واحد." : n === 2 ? " بقي أسبوعان." : n <= 10 ? " بقيت " + n + " أسابيع." : " بقي " + n + " أسبوعا."; var nm = String(r || "").replace(/[\u2068\u2069]/g, "").trim(); return nm && d ? "السباق المستهدف: "+r+"، "+d+"."+s : nm ? "السباق المستهدف: "+r+". لم تحدد تاريخ السباق بعد، لذلك فهذا تدريب لبناء القاعدة." : d ? "يوم السباق: "+d+"."+s : "";},
  todayL:"اليوم", rest:"يوم راحة", min:"دقيقة", sentGarmin:"أُرسلت إلى \u2068Intervals.icu\u2069 وإلى \u2068Garmin Connect\u2069، وتظهر على ساعتك بعد المزامنة التالية.", notSent:"تُرسل إلى ساعتك في الصباح الباكر من يوم الحصة.",
  easy:"سهلة", moderate:"متوسطة", hard:"شاقة", zone:"منطقة", made_easier:"خُففت",
  chH:"تحدث مع مدربك", chLead:"اسأل عن حصة أو سفر، أو صف شعورك.",
  chDo:"يستطيع مدربك نقل الحصص أو تقصيرها أو تغييرها ضمن قواعد السلامة، وتصل التغييرات إلى ساعتك وتقويمك.",
  chAi:"مدربك نظام ذكاء اصطناعي يعمل وفق خوارزمية مصممة علميا ومبنية على أبحاث منشورة. ويراجع فريق المنهج العربي أي حالة ينبه إليها النظام ويستطيع الرد هنا. أبلغ عن أي ألم أو مرض هنا أو في التسجيل اليومي، وستتوقف خطتك مؤقتا حتى يأذن لك الطبيب.",
  chLabel:"رسالتك", chSend:"إرسال", chEmpty:"اكتب رسالة أولا.", chYou:"أنت", chCoach:"المدرب", chDr:"فريق المنهج العربي", chThinking:"مدربك يكتب الرد.", chHello:"ستظهر هنا محادثتك مع مدربك.",
  chMic:"تحدث", chMicStop:"إيقاف", chMicHint:"تحدث الآن، وراجع الكلمات قبل الإرسال.", chMicNo:"الإدخال الصوتي غير متاح في هذا المتصفح. يعمل في Safari على iPhone، وفي Chrome على الحاسوب وهواتف Android، ويمكنك أيضا كتابة رسالتك.", chListen:"استمع", chMicErr:"توقف الإدخال الصوتي. تأكد من السماح للموقع باستخدام الميكروفون، أو اكتب رسالتك.",
  pHeatH:"الحرارة", pHeat:"أنا جديد على الطقس الحار، أو عدت للتو من مناخ أبرد. سيأخذ مدربك الحرارة بحذر إضافي خلال الأسبوعين القادمين.",
  pRamH:"رمضان", pRamHint:"اختياري. إذا كنت تصوم رمضان فسيخطط مدربك حصصك حول الإفطار والسحور خلال الشهر. ويُستخدم هذا الاختيار لخطتك التدريبية فقط.",
  pRamCons:"أوافق على استخدام إعداد رمضان، الذي قد يدل على ديانتي، لتخطيط تدريبي فقط، ويمكنني سحب هذه الموافقة من هذه الصفحة في أي وقت.", eRamCons:"يرجى تأكيد الموافقة على إعداد رمضان، أو اختيار \"غير محدد\".", kReligion:"إعداد رمضان",
  pRamStart:"أول أيام رمضان بالنسبة لك (غيّره إذا بدأ في بلدك في يوم مختلف)", pRamDays:"الأيام التي تنوي صيامها",
  condL:function(w, a){ return "الحرارة المتوقعة (تقدير WBGT) " + w + "°م" + (a ? "، " + a : ""); }, condA:{indoors:"نُقلت إلى الداخل", easy:"خُففت بسبب الحرارة", shorter:"قُصّرت بسبب الحرارة", coolest_hour:"تدرّب في أبرد وقت", watch:"جو دافئ، اشرب جيدا"},
  dyH:"التخطيط حول تقويمي", dyP:"الصق العنوان الخاص لتقويم عملك أو تقويمك الشخصي، وسيضع مدربك الحصص حول ساعات انشغالك وسفرك. لا يُحفظ إلا وقت بداية ونهاية فترات الانشغال، ولا تُحفظ العناوين أو الأماكن أو الأشخاص أو الملاحظات. ويمكنك قطع الربط في أي وقت، فتُحذف فورا.",
  dyHowH:"أين تجد العنوان الخاص لتقويمك", dyHowG:"تقويم Google على الحاسوب: الإعدادات، اختر التقويم من القائمة، ثم انسخ \"العنوان السري بتنسيق iCal\".", dyHowO:"Outlook.com أو Microsoft 365: الإعدادات، التقويم، التقاويم المشتركة، نشر تقويم، اختر \"يمكن العرض عندما أكون مشغولا\"، نشر، ثم انسخ رابط ICS.", dyHowA:"iCloud على Mac أو iPhone: افتح إعدادات التقويم، فعّل التقويم العام، وانسخ الرابط.",
  dyLabel:"عنوان التقويم (ينتهي بـ .ics)", dyConnect:"ربط التقويم", dyDisconnect:"قطع الربط وحذف أوقات الانشغال", dyBad:"الصق عنوان تقويم من Google أو Outlook أو iCloud، يبدأ بـ https أو webcal.",
  dyWaiting:"تم الربط. ستُقرأ بيانات تقويمك خلال ساعة.", dyOk:function(n, at){ return "تم الربط. " + n + " فترة انشغال خلال الأسابيع الثلاثة القادمة، وآخر قراءة في " + at + "."; }, dyFail:function(m){ return "تعذرت قراءة تقويمك: " + m; }, dyGone:"تم قطع الربط وحُذفت أوقات انشغالك.",
  pNudgeH:"رسائل من مدربك", pNudge:"اسمح لمدربي بمراسلتي أولا عندما يلاحظ أمرا مفيدا، مثل قلة النوم أو تفويت حصة أساسية أو اقتراب السباق.",
  puH:"الإشعارات", puOff:"فعّل الإشعارات لتعرف متى يرد مدربك أو متى لديه ما يخبرك به.", puOn:"الإشعارات مفعلة على هذا الجهاز.", puIos:"على iPhone، أضف المنهج العربي أولا إلى الشاشة الرئيسية (مشاركة، ثم إضافة إلى الشاشة الرئيسية)، وافتحه من هناك، ثم فعّل الإشعارات من هذه الصفحة.", puBtn:"تفعيل الإشعارات", puDenied:"الإشعارات محظورة لهذا الموقع في إعداداتك. يمكنك السماح بها من إعدادات المتصفح أو الهاتف.", puDone:"تم تفعيل الإشعارات. ستصلك رسائل مدربك على هذا الجهاز.",
  admChats:"محادثات المدرب", admReply:"الرد باسم د. صقر بن سلمان آل خليفة", admWaiting:"بانتظار الرد",
  calH:"حصصك في تقويمك الخاص", calP:"اشترك مرة واحدة وستظهر كل حصة في تقويم هاتفك أو حاسوبك، مع الوقت والمدة وما عليك فعله. وعندما يغيّر مدربك الخطة يتغير تقويمك أيضا.",
  calApple:"تقويم Apple", calGoogle:"تقويم Google", calOutlook:"Outlook", calCopy:"نسخ الرابط", calCopied:"تم نسخ الرابط. الصقه في تطبيق التقويم كتقويم مشترك.",
  calNote:"يحدّث تقويم Google التقاويم المشتركة وفق جدوله الخاص، لذلك قد يستغرق ظهور التغيير فيه بضع ساعات. احتفظ بهذا الرابط لنفسك، لأن أي شخص يملكه يستطيع رؤية حصصك.",
  calReset:"إعادة تعيين رابط التقويم", calResetQ:"هل تريد إعادة تعيين رابط التقويم؟ سيتوقف الرابط القديم عن العمل، وستحتاج إلى الاشتراك من جديد بالرابط الجديد.", calResetDone:"تمت إعادة تعيين رابط التقويم. اشترك من جديد بأحد الأزرار أعلاه.",
  coachNoteH:"ملاحظة المدرب لهذا الأسبوع", chartH:"التدريب المخطط خلال آخر 8 أسابيع", chartNote:"الأعمدة الفاتحة أسابيع استشفاء.",
  sPlanned:"المخطط لهذا الأسبوع", sLow:"الوقت بشدة منخفضة", sSleep:"متوسط النوم، آخر 7 ليال", sRhr:"نبض الراحة، متوسط 7 أيام",
  recentH:"آخر التمارين", garminAttr:"Garmin",
  fitH:"اللياقة والتعب والجاهزية", fitL:"اللياقة", fatL:"التعب", formL:"الجاهزية",
  fitNote:"اللياقة هي متوسط حمل تدريبك اليومي خلال آخر ستة أسابيع، والتعب هو المتوسط نفسه خلال آخر سبعة أيام. الجاهزية هي اللياقة ناقص التعب، فتنخفض بعد الأسابيع الشاقة وترتفع عندما ترتاح.",
  fitEarly:"تستقر هذه الخطوط بعد وصول ستة أسابيع من التمارين من ساعتك.",
  fitSrc:"مبني على نموذج حمل التدريب الذي وضعه بانيستر وزملاؤه (1975) ويستخدمه المدربون على نطاق واسع. يصف التدريب الذي أنجزته ولا يتنبأ بنتيجة السباق.",
  hrsH:"التدريب المنجز خلال آخر 8 أسابيع", hrsNote:"الساعات التي سجلتها ساعتك في كل أسبوع تدريبي، من السبت إلى الجمعة (ومن الجمعة إلى الخميس قبل 9 يناير 2027).", hrsUnit:"س",
  hrsH2:"المخطط والمنجز خلال آخر 8 أسابيع", hrsPlan:"المخطط", hrsNote2:"الأعمدة هي الساعات التي سجلتها ساعتك في كل أسبوع تدريبي، من السبت إلى الجمعة (ومن الجمعة إلى الخميس قبل 9 يناير 2027)، والخط فوق كل عمود هو الوقت الذي حددته خطتك.",
  znH:"الوقت حسب الشدة خلال آخر 8 أسابيع", znLow:"منخفضة", znMod:"متوسطة", znHigh:"عالية", znNote:"يقسم كل عمود أسبوعا من التدريب إلى شدة منخفضة ومتوسطة وعالية، بحسب مناطق النبض المسجلة مع كل تمرين. والرقم هو نسبة الشدة المنخفضة.",
  bestH:"أطول ما أنجزته حتى الآن", bestRun:"أطول جري", bestBike:"أطول ركوب دراجة", bestSwim:"أطول سباحة",
  wdPace:"الوتيرة", wdSpeed:"السرعة", wdHr:"متوسط النبض", wdMore:"عرض التفاصيل",
  moH:"تقويمك", moPrev:"الشهر السابق", moNext:"الشهر التالي", moDone:"تم", moPlan:"مخططة", moNone:"لا شيء مسجل أو مخطط في هذا اليوم.", moKey:"النقطة الممتلئة تمرين من ساعتك أو حصة ضغطت لها تم. والحلقة حصة لم يحن وقتها بعد.",
  dupH:"تمارين مسجلة مرتين", dupLead:function(n){ return n === 1 ? "يبدو أن أحد تمارينك سُجل مرتين، مثلا بالساعة وبحاسوب الدراجة. اختر السجلات التي تُحتسب. وإلى أن تختار، تحتسب رسومك كل مجهود مرة واحدة." : "يبدو أن " + n + " من تمارينك سُجلت مرتين، مثلا بالساعة وبحاسوب الدراجة. اختر السجلات التي تُحتسب. وإلى أن تختار، تحتسب رسومك كل مجهود مرة واحدة."; },
  dupUse:function(n){ return n === 1 ? "استخدم الاختيار المقترح" : "استخدم الاختيار المقترح لكل الأيام وعددها " + n; }, dupMore:function(n){ return n === 1 ? "أراجع ذلك اليوم بنفسي" : "أراجع الأيام بنفسي وعددها " + n; },
  dupSave:"احفظ اختياري", dupAll:"كلها تمارين مختلفة", dupCount:"احتسب هذا السجل", dupSaved:"تم الحفظ. رسومك الآن تتبع اختيارك.", dupErr:"تعذر الحفظ. يرجى المحاولة من جديد.", dupOne:"اختر سجلا واحدا على الأقل ليُحتسب.",
  dupOut:function(n){ return n === 1 ? "استبعدت سجلا واحدا لأنه مكرر. راجعه" : n === 2 ? "استبعدت سجلين لأنهما مكرران. راجعهما" : "استبعدت " + n + (n <= 10 ? " سجلات" : " سجلا") + " لأنها مكررة. راجعها"; },
  coachT:"للمدربين: انضم إلى المنهج العربي مدربا | المنهج العربي",
  fitOk:"تم كما في الخطة", fitNear:"تم مع اختلاف بسيط عن الخطة", fitFar:"تم مع اختلاف كبير عن الخطة", fitPl:"المخطط", fitDn:"المنجز",
  phases:{base:"الأساس",build:"البناء",peak:"الذروة",taper:"التخفيف",race:"السباق",finish_safely:"الإنهاء الآمن",recovery:"التعافي"},
  admH:"ما يحتاج إليك", admFlags:"البلاغات المفتوحة", admPlans:"خطط بانتظار الاعتماد", admPays:"مدفوعات بانتظار التأكيد", admClear:"تأكيدات الإذن الطبي", admAth:"الرياضيون",
  approve:"اعتماد وإرسال", reject:"رفض", confirm:"تأكيد", notFound:"لم يُعثر عليها", resolve:"إغلاق", reactivate:"استئناف الخطة", none:"لا شيء هنا.",
  ruleNotes:"فحوص القواعد", fixed:"صُححت آليا", unresolved:"تحتاج إلى قرارك",
  footer:'المنهج العربي للتدريب بالذكاء الاصطناعي، <a href="https://arabianmethod.com/">arabianmethod.com</a>، <a href="guide.html?lang=ar">كيف تستخدم تدريبك</a>، <a href="#privacy" data-go="privacy">إشعار الخصوصية</a>، <a href="#terms" data-go="terms">الشروط وإخلاء المسؤولية الطبية</a>',
  opts:{
    countries:[["#","الشرق الأوسط وشمال أفريقيا"],["Bahrain","البحرين"],["Saudi Arabia","السعودية"],["United Arab Emirates","الإمارات"],["Kuwait","الكويت"],["Qatar","قطر"],["Oman","عُمان"],["Jordan","الأردن"],["Iran","إيران"],["Turkey","تركيا"],["Tunisia","تونس"],["Algeria","الجزائر"],["Sudan","السودان"],["Syria","سوريا"],["Iraq","العراق"],["Palestine","فلسطين"],["Lebanon","لبنان"],["Libya","ليبيا"],["Egypt","مصر"],["Morocco","المغرب"],["Mauritania","موريتانيا"],["Yemen","اليمن"],["#","أوروبا وآسيا والأمريكتان"],["Iceland","آيسلندا"],["Azerbaijan","أذربيجان"],["Argentina","الأرجنتين"],["Armenia","أرمينيا"],["Spain","إسبانيا"],["Estonia","إستونيا"],["Afghanistan","أفغانستان"],["Ecuador","الإكوادور"],["Albania","ألبانيا"],["Germany","ألمانيا"],["Antigua and Barbuda","أنتيغوا وبربودا"],["Andorra","أندورا"],["Indonesia","إندونيسيا"],["Uruguay","الأوروغواي"],["Uzbekistan","أوزبكستان"],["Ukraine","أوكرانيا"],["Ireland","أيرلندا"],["Italy","إيطاليا"],["Paraguay","باراغواي"],["Barbados","باربادوس"],["Pakistan","باكستان"],["Brazil","البرازيل"],["Portugal","البرتغال"],["Brunei","بروناي"],["Belgium","بلجيكا"],["Bulgaria","بلغاريا"],["Belize","بليز"],["Bangladesh","بنغلاديش"],["Panama","بنما"],["Bhutan","بوتان"],["Bosnia and Herzegovina","البوسنة والهرسك"],["Poland","بولندا"],["Bolivia","بوليفيا"],["Peru","بيرو"],["Belarus","بيلاروس"],["Thailand","تايلاند"],["Turkmenistan","تركمانستان"],["Trinidad and Tobago","ترينيداد وتوباغو"],["Czech Republic","التشيك"],["Chile","تشيلي"],["Timor-Leste","تيمور الشرقية"],["Jamaica","جامايكا"],["Montenegro","الجبل الأسود"],["Bahamas","جزر البهاما"],["Maldives","جزر المالديف"],["Dominican Republic","جمهورية الدومينيكان"],["Georgia","جورجيا"],["Denmark","الدنمارك"],["Dominica","دومينيكا"],["Russia","روسيا"],["Romania","رومانيا"],["San Marino","سان مارينو"],["Saint Vincent and the Grenadines","سانت فنسنت والغرينادين"],["Saint Kitts and Nevis","سانت كيتس ونيفيس"],["Saint Lucia","سانت لوسيا"],["Sri Lanka","سريلانكا"],["El Salvador","السلفادور"],["Slovakia","سلوفاكيا"],["Slovenia","سلوفينيا"],["Singapore","سنغافورة"],["Suriname","سورينام"],["Sweden","السويد"],["Switzerland","سويسرا"],["Serbia","صربيا"],["China","الصين"],["Tajikistan","طاجيكستان"],["Grenada","غرينادا"],["Guatemala","غواتيمالا"],["Guyana","غيانا"],["Vatican City","الفاتيكان"],["France","فرنسا"],["Philippines","الفلبين"],["Venezuela","فنزويلا"],["Finland","فنلندا"],["Vietnam","فيتنام"],["Cyprus","قبرص"],["Kyrgyzstan","قيرغيزستان"],["Kazakhstan","كازاخستان"],["Croatia","كرواتيا"],["Cambodia","كمبوديا"],["Canada","كندا"],["Cuba","كوبا"],["South Korea","كوريا الجنوبية"],["North Korea","كوريا الشمالية"],["Costa Rica","كوستاريكا"],["Kosovo","كوسوفو"],["Colombia","كولومبيا"],["Latvia","لاتفيا"],["Laos","لاوس"],["Luxembourg","لوكسمبورغ"],["Lithuania","ليتوانيا"],["Liechtenstein","ليختنشتاين"],["Malta","مالطا"],["Malaysia","ماليزيا"],["Hungary","المجر"],["North Macedonia","مقدونيا الشمالية"],["Mexico","المكسيك"],["United Kingdom","المملكة المتحدة"],["Mongolia","منغوليا"],["Moldova","مولدوفا"],["Monaco","موناكو"],["Myanmar","ميانمار"],["Norway","النرويج"],["Austria","النمسا"],["Nepal","نيبال"],["Nicaragua","نيكاراغوا"],["Haiti","هايتي"],["India","الهند"],["Honduras","هندوراس"],["Netherlands","هولندا"],["United States","الولايات المتحدة"],["Japan","اليابان"],["Greece","اليونان"],["#",""],["Other","أخرى"]],
    feel:[["","اختر"],["fresh","نشيط"],["normal","طبيعي"],["tired","متعب"],["very_tired","متعب جدا"]],
    dist:[["","اختر المسافة"],["sprint","ترايثلون، سبرنت"],["olympic","ترايثلون، أولمبي"],["70.3","ترايثلون، نصف المسافة (70.3)"],["ironman","ترايثلون، المسافة الكاملة (آيرونمان)"],["3k","جري، 3 كم"],["5k","جري، 5 كم"],["10k","جري، 10 كم"],["15k","جري، 15 كم"],["half_marathon","جري، نصف ماراثون"],["marathon","جري، ماراثون"],["ultra","جري، ألترا ماراثون"]],
    years:[["","اختر"],["lt1","أقل من سنة"],["1to2","من سنة إلى سنتين"],["3to5","من ٣ إلى ٥ سنوات"],["gt5","أكثر من ٥ سنوات"]],
    days:[["Fri","الجمعة"],["Sat","السبت"],["Sun","الأحد"],["Mon","الاثنين"],["Tue","الثلاثاء"],["Wed","الأربعاء"],["Thu","الخميس"]],
    time:[["early","الصباح الباكر"],["midday","منتصف النهار"],["evening","المساء"],["varies","يختلف"]],
    paymethod:[["benefitpay","BenefitPay"],["bank_transfer","تحويل بنكي"]],
    ramadan:[["","غير محدد"],["not_fasting","لن أصوم"],["fasting","سأصوم"],["partly","سأصوم بعض الأيام"]],
    months:[["1","شهر واحد"],["2","شهران"],["3","3 أشهر"],["6","6 أشهر"],["12","12 شهرا"]],
    strength:[["none","بدون تمارين قوة"],["gym","في النادي الرياضي"],["home","في المنزل بدون معدات"]],
    recovery:[["standard","عادي"],["extra","استشفاء إضافي"]],
    summer:[["auto","تلقائي حسب توقعات الحرارة"],["always","مفعل دائما"],["never","غير مفعل"]],
    role:[["A","سباق رئيسي: ذروة وتخفيف قبله"],["B","سباق ثانوي: تسابق فيه جيدا ضمن التدريب"],["controlled","يوم مضبوط: يوم تدريب طويل بسقف جهد ثابت"],["rehearsal","تجربة: سباق قصير لتجربة الإيقاع والتغذية والانتقالات"]],
    roleShort:[["A","سباق رئيسي"],["B","سباق ثانوي"],["controlled","يوم مضبوط"],["rehearsal","تجربة"]],
    racecond:[["","غير متأكد"],["hot","حار"],["mild","معتدل"],["cool","بارد"],["altitude","على ارتفاع (أكثر من 1500 م)"]],
    fitkind:[["run_test","اختبار الجري 30 دقيقة"],["race","نتيجة سباق"],["bike_power_test","اختبار القدرة على الدراجة 20 دقيقة"],["bike_hr_test","اختبار النبض على الدراجة 30 دقيقة"],["swim_css","اختبار السباحة 400 م و200 م"]]
  },
  dayShort:{Sat:"السبت",Sun:"الأحد",Mon:"الاثنين",Tue:"الثلاثاء",Wed:"الأربعاء",Thu:"الخميس",Fri:"الجمعة"}
}};
function t(k){ var v = T[LANG][k]; return v === undefined ? T.en[k] : v; }

/* ---------- helpers ---------- */
function $(id){ return document.getElementById(id); }
function el(tag, attrs, kids){
  var e = document.createElement(tag);
  for(var k in (attrs || {})){ if(k === "text") e.textContent = attrs[k]; else if(k === "cls") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
  (kids || []).forEach(function(c){ if(c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
  return e;
}
function err(id, msg){ var e = $(id); if(!e) return; e.textContent = msg || ""; e.classList.toggle("on", !!msg); }
function ok(id, on){ var e = $(id); if(e) e.classList.toggle("on", on !== false); }
function banner(msg, bad){ var b = $("banner"); b.textContent = msg || ""; b.classList.toggle("on", !!msg); b.classList.toggle("alert", !!bad); }
function iso(d){ return d.toISOString().slice(0,10); }
function todayStr(){ return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bahrain",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()); }
function addDays(s, n){ var d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
// A race the athlete entered (target race or one of profiles.other_races) on a day no plan covers yet.
// The race entered for a day, with the name the race question uses, so a saved result answers that question too.
function raceEntry(day){
  var p = STATE.profile || {};
  if(p.race_date === day) return { name:p.race_name || distName(p.race_distance), distance:p.race_distance || null };
  var r = (Array.isArray(p.other_races) ? p.other_races : []).filter(function(x){ return x && x.day === day; })[0];
  return r ? { name:r.name || distName(r.distance), distance:r.distance || null } : null;
}
function hmsFull(sec){ sec = Math.max(0, Math.round(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60; return h + ":" + (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }
function raceOn(day){
  var p = STATE.profile || {};
  if(p.race_date === day) return p.race_name || L("Your target race", "سباقك المستهدف");
  var r = (p.other_races || []).filter(function(x){ return x && x.day === day; })[0];
  return r ? (r.name || L("Race", "سباق")) : "";
}
// True when the latest race of the plan week is over (its day has passed, or a result is saved) and the coach note was not rewritten for it.
async function raceOverUnnoted(plan, today){
  var p = STATE.profile || {}, end = weekEndOf(plan.week_start), days = [];
  var add = function(d){ if(d && d >= plan.week_start && d <= end) days.push(d); };
  if(p.race_distance || p.race_name) add(p.race_date);
  (Array.isArray(p.other_races) ? p.other_races : []).forEach(function(r){ if(r) add(r.day); });
  add(p.last_race_date);
  if(!days.length) return false;
  var res = []; try{ res = (await sb.from("race_results").select("race_day").eq("user_id", STATE.user.id).gte("race_day", plan.week_start).lte("race_day", end)).data || []; }catch(e){}
  var over = days.filter(function(d){ return d < today || res.some(function(x){ return x.race_day === d; }); }).sort().pop();
  return !!over && !(plan.post_race && plan.post_race.day >= over);
}
function sundayOf(s){ var day = new Date(s + "T00:00:00Z").getUTCDay(); return addDays(s, -day); }
// Friday plan cycle (Dr. Saqer AlKhalifa's decision of 19 December 2026, schedule approved 22 December 2026). Until Thursday
// 31 December 2026 a training week runs Friday to Thursday. The changeover week starts Friday 1 January 2027 and also holds
// Friday 8 January. From Saturday 9 January 2027 a week runs Saturday to Friday. A plan also holds the first day of the next
// week (the changeover plan holds Friday 8 and Saturday 9 January), which the next plan rewrites. Weeks counted before the
// change keep their Friday start. The same rules are in the edge functions (week block) and the database (am_week_start).
var CYCLE_CHANGE = "2027-01-01", CYCLE_START = "2027-01-09";
function weekStartOf(s){
  var day = new Date(s + "T00:00:00Z").getUTCDay();
  if(s >= CYCLE_START) return addDays(s, -((day + 1) % 7));
  if(s > addDays(CYCLE_CHANGE, 6)) return CYCLE_CHANGE;
  return addDays(s, -((day + 2) % 7));
}
function weekEndOf(ws){ return addDays(ws, ws === CYCLE_CHANGE ? 7 : 6); }
function nextWeekStart(ws){ return addDays(weekEndOf(ws), 1); }
function prevWeekStart(ws){ return weekStartOf(addDays(ws, -1)); }
function planEndOf(ws){ return ws === CYCLE_CHANGE ? addDays(ws, 8) : ws >= CYCLE_START ? addDays(ws, 7) : addDays(ws, 6); }
function dowKey(s){ return ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][new Date(s + "T00:00:00Z").getUTCDay()]; }
function fmtDate(s){ try{ return new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(s + "T00:00:00Z")); }catch(e){ return s; } }
function hm(min){
  min = Math.round(min); // whole minutes first, so 119.6 minutes reads 2 h 00 and never 1 h 60
  var h = Math.floor(min/60), m = Math.round(min%60), mm = (m < 10 ? "0" : "") + m;
  if(LANG === "ar"){
    // Arabic durations in words with number agreement: ساعة، ساعتان، ٣ ساعات، ١١ ساعة, and the same for minutes; a zero part is left out.
    var tot = Math.round(min), ah = Math.floor(tot / 60), am = tot % 60, parts = [];
    var cnt = function(n, one, two, few, many){ if(n === 1) return one; if(n === 2) return two; return String(n).replace(/\d/g, function(d){ return "٠١٢٣٤٥٦٧٨٩"[d]; }) + " " + (n >= 3 && n <= 10 ? few : many); };
    if(ah) parts.push(cnt(ah, "ساعة", "ساعتان", "ساعات", "ساعة"));
    if(am || !ah) parts.push(cnt(am, "دقيقة", "دقيقتان", "دقائق", "دقيقة"));
    return parts.join(" و");
  }
  return h ? (h + " h " + mm) : (m + " " + t("min"));
}
function sep(){ return LANG === "ar" ? "، " : ", "; }
// A day and month such as 4 Dec (Arabic: ٤ ديسمبر, digits converted by the page's Arabic digit pass), for chart labels.
function dayMonth(s){
  try{
    var mo = new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{month: LANG === "ar" ? "long" : "short", timeZone:"UTC"}).format(new Date(s + "T00:00:00Z"));
    return Number(s.slice(8,10)) + " " + mo;
  }catch(e){ return s.slice(5); }
}
// A short date such as Mon 7 Dec (Arabic: الاثنين ٧ ديسمبر, digits converted by the page's Arabic digit pass).
function shortDate(s){
  try{
    var mo = new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{month: LANG === "ar" ? "long" : "short", timeZone:"UTC"}).format(new Date(s + "T00:00:00Z"));
    return t("dayShort")[dowKey(s)] + " " + Number(s.slice(8,10)) + " " + mo;
  }catch(e){ return s; }
}

/* ---------- i18n ---------- */
function setTitle(){
  var base = L("Arabian Method: AI coaching for running and triathlon", "المنهج العربي: تدريب ذكي للجري والترايثلون");
  document.title = STATE.view === "rules" ? L("The rules every plan follows and their sources | Arabian Method", "القواعد التي تلتزم بها كل خطة ومصادرها | المنهج العربي") : STATE.view === "coaches" ? t("coachT") : base;
}
function applyI18n(){
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr"; // the whole page mirrors in Arabic, header included
  document.querySelectorAll("[data-t]").forEach(function(n){ var v = t(n.dataset.t); if(typeof v === "string") n.textContent = v; });
  document.querySelectorAll("[data-th]").forEach(function(n){ var v = t(n.dataset.th); if(typeof v === "string") n.innerHTML = v; });
  document.querySelectorAll("select[data-opts]").forEach(function(s){
    var cur = s.value, list = t("opts")[s.dataset.opts]; s.innerHTML = "";
    var box = s; // an entry ["#", label] starts an option group, and ["#", ""] ends it
    list.forEach(function(o){ if(o[0] === "#"){ box = o[1] ? s.appendChild(el("optgroup", {label:o[1]})) : s; return; } box.appendChild(el("option", {value:o[0], text:o[1]})); });
    if(cur) s.value = cur;
  });
  ["p-days","p-swim","p-ram-days"].forEach(function(id){
    var box = $(id), checked = Array.prototype.map.call(box.querySelectorAll("input:checked"), function(i){ return i.value; });
    if(!box.children.length) checked = id === "p-days" ? ["Sat","Sun","Mon","Wed","Thu","Fri"] : id === "p-swim" ? ["Sun","Wed"] : [];
    box.innerHTML = "";
    DAYS.forEach(function(d){ var inp = el("input",{type:"checkbox",value:d}); inp.checked = checked.indexOf(d) > -1; box.appendChild(el("label",{cls:"day"},[inp, el("span",{text:t("dayShort")[d]})])); });
  });
  setTitle(); pvDraw();
  var md = document.querySelector('meta[name="description"]'); if(md) md.setAttribute("content", LANG === "ar" ? "تدريب للجري والترايثلون بخطة تتكيف كل يوم مع نومك وتمارينك والحرارة وجدولك، وتصل مباشرة إلى ساعتك." : "Running and triathlon coaching with a plan that adjusts every day to your sleep, your workouts, the heat and your calendar, and goes straight to your watch.");
  if(STATE.view) render(STATE.view);
}
var lt = $("langToggle");
function flipLang(e){ if(e && e.preventDefault) e.preventDefault(); LANG = LANG === "ar" ? "en" : "ar"; try{ localStorage.setItem("mc-lang", LANG); }catch(err){} applyI18n(); syncLangLink(); tocSoon(); if(STATE.view === "coach") renderCoach(); }
function syncLangLink(){ var a = $("langToggle2"); if(!a || a.tagName !== "A") return; var o = LANG === "ar" ? "en" : "ar"; a.setAttribute("href", "?lang=" + o + "#" + (STATE.shown || STATE.view || "overview")); a.setAttribute("hreflang", o); }
if(lt) lt.addEventListener("click", flipLang);
if($("langToggle2")) $("langToggle2").addEventListener("click", flipLang);

/* ---------- measurement (am-analytics.js): event name, view and page language only ---------- */
var TRACKED = {}, LAST_PV = "";
function track(ev, view){
  try{
    var v = view || STATE.view || "";
    if(window.amTrack) window.amTrack(ev, v); else (window.amQ = window.amQ || []).push([ev, v]);
  }catch(e){}
}
function trackOnce(ev, view){ if(TRACKED[ev]) return; TRACKED[ev] = 1; track(ev, view); }
function pageView(hash){
  var v = {privacy:"legal", terms:"legal"}[hash] || hash;
  if(["overview","register","signin","setup","week","coach","raceplan","connect","profile","membership","app","legal","new","rules","coaches","about"].indexOf(v) < 0 || v === LAST_PV) return;
  LAST_PV = v; track("page_view", v);
}

/* ---------- What is new (extra item 6, 10 December 2026) ----------
   WHATSNEW is the one list of updates, newest first. Every weekly build step adds its entry at the top and updates WN_PLAN.
   Keep the part between the two markers strict JSON (double quotes, no trailing commas): the coach functions read the two newest
   entries from this file at https://arabianmethod.com/coach.js, so a broken list only leaves the coach without them. */
var WHATSNEW = /*WHATSNEW-START*/[
 {
  "id": "2027-01-02-notice",
  "date": "2027-01-02",
  "title_en": "Read the whole notification in the app",
  "title_ar": "اقرأ الإشعار كاملا في التطبيق",
  "en": [
   "A phone shows only the first lines of a long notification. When you tap one, the app now opens with its whole text on the screen.",
   "If you open the app without tapping, a notification about a session you finished shows there once within 12 hours."
  ],
  "ar": [
   "يعرض الهاتف الأسطر الأولى فقط من الإشعار الطويل. عندما تضغط عليه يفتح التطبيق الآن ونص الإشعار كاملا على الشاشة.",
   "وإذا فتحت التطبيق دون الضغط على الإشعار، يظهر لك فيه مرة واحدة خلال 12 ساعة إشعار الحصة التي أنهيتها."
  ]
 },
 {
  "id": "2027-01-01-watch",
  "date": "2027-01-01",
  "title_en": "Your watch follows each session as it is written",
  "title_ar": "ساعتك تتبع كل حصة كما كُتبت",
  "en": [
   "Ask your coach for a distance, such as \"make Monday's run 9 km\", and the session goes to a connected watch in kilometers. Ask for minutes and it goes by time.",
   "Intervals and their recoveries now alternate on the watch, round by round, and so do the running and walking parts of a run-walk. My week, the emails and the calendar show them the same way.",
   "A pace written in a step, such as marathon pace, is now the target the watch holds you to.",
   "The guide shows how to set kilometers in place of miles and an alert at every kilometer."
  ],
  "ar": [
   "اطلب من مدربك مسافة، مثل «اجعل جري الاثنين ٩ كم»، فتصل الحصة إلى ساعتك المربوطة بالكيلومترات. واطلب دقائق فتصل بالزمن.",
   "تتناوب الآن الفترات واستراحاتها على الساعة جولة بعد جولة، وكذلك الجري والمشي في حصص الجري والمشي. وتعرضها صفحة أسبوعي والرسائل والتقويم بالطريقة نفسها.",
   "الإيقاع المكتوب في خطوة من الحصة، مثل إيقاع الماراثون، هو الآن الهدف الذي تتبعه الساعة.",
   "يشرح الدليل كيف تضبط الكيلومتر بدلا من الميل وتنبيها عند كل كيلومتر."
  ]
 },
 {
  "id": "2026-12-31-results",
  "date": "2026-12-31",
  "title_en": "Race results for the whole Gulf in one place",
  "title_ar": "نتائج سباقات الخليج كلها في مكان واحد",
  "en": [
   "The new Results page lists the running races and triathlons held in Bahrain, Saudi Arabia, the UAE, Qatar, Kuwait and Oman since January 2026, each with a button to its official results.",
   "You can search by race or city and narrow the list by country, sport, distance, month and city.",
   "After each race on the calendar is held, its results are looked up and added. Races whose organizers share their full list can be searched by name on the page itself.",
   "If a race you took part in is not listed, fill in \"Is your result missing?\" on that page with the race, its date and its place, and we look for its results."
  ],
  "ar": [
   "صفحة النتائج الجديدة تعرض سباقات الجري والترايثلون التي أقيمت في البحرين والسعودية والإمارات وقطر والكويت وعُمان منذ يناير 2026، ومع كل سباق زر يفتح نتائجه الرسمية.",
   "يمكنك البحث باسم السباق أو المدينة، وتحديد القائمة بحسب الدولة والرياضة والمسافة والشهر والمدينة.",
   "بعد إقامة كل سباق في التقويم نبحث عن نتائجه ونضيفها. والسباقات التي يشاركنا منظموها قائمتها الكاملة يمكن البحث فيها بالاسم داخل الصفحة نفسها.",
   "إذا لم تجد سباقا شاركت فيه، املأ نموذج «هل نتيجتك ناقصة؟» في تلك الصفحة باسم السباق وتاريخه ومكانه، وسنبحث عن نتائجه."
  ]
 },
 {
  "id": "2026-12-31-checkin",
  "date": "2026-12-31",
  "title_en": "Your check-in on My week, filled in from your watch",
  "title_ar": "تسجيلك اليومي في صفحة أسبوعي، مكتوب مسبقا من ساعتك",
  "en": [
   "You can now send the daily check-in from the card at the top of My week. With a watch connected, last night's sleep and this morning's resting heart rate are already filled in, so you only choose how you feel.",
   "You can change a value that looks wrong, and your own value then counts in place of the watch value.",
   "The boxes for pain, illness, fever and worrying symptoms sit behind Something is wrong, and they pause your plan as before. The page for connecting your watch is now called Watch and devices."
  ],
  "ar": [
   "يمكنك الآن إرسال التسجيل اليومي من البطاقة في أعلى صفحة أسبوعي. وإذا كانت ساعتك مربوطة، يكون نوم الليلة الماضية ونبض الراحة هذا الصباح مكتوبين مسبقا، فلا تختار إلا شعورك.",
   "يمكنك تغيير قيمة تبدو غير صحيحة، فتُحتسب قيمتك أنت بدلا من قيمة الساعة.",
   "خانات الألم والمرض والحمى والأعراض المقلقة موجودة تحت «هناك ما يقلقني»، وتوقف خطتك مؤقتا كما كانت. وصار اسم صفحة ربط الساعة: الساعة والأجهزة."
  ]
 },
 {
  "id": "2026-12-30-calendar",
  "date": "2026-12-30",
  "title_en": "Gulf sports calendar",
  "title_ar": "تقويم الخليج الرياضي",
  "en": [
   "The new calendar shows events with their registration links and group training open to the public in Bahrain, Saudi Arabia, the UAE, Qatar, Kuwait and Oman.",
   "Choose a country, a sport or a day, and check the time with the organizer or the group before you go. It is in the menu and is updated every week."
  ],
  "ar": [
   "يعرض التقويم الجديد فعاليات مع روابط التسجيل وتدريبات جماعية مفتوحة للجمهور في البحرين والسعودية والإمارات وقطر والكويت وعُمان.",
   "اختر دولة أو رياضة أو يوما، وتأكد من الوقت مع المنظم أو المجموعة قبل أن تذهب. تجده في القائمة، ويُحدّث كل أسبوع."
  ]
 },
 {
  "id": "2026-12-28-remove",
  "date": "2026-12-28",
  "title_en": "Delete a workout from My week",
  "title_ar": "احذف تمرينا من صفحة أسبوعي",
  "en": [
   "A workout your watch recorded by mistake can now be deleted on My week. Open the session of that day, tap Edit next to the workout, then Delete workout.",
   "If it was the only workout behind a Done mark that came from your watch, the mark goes with it."
  ],
  "ar": [
   "يمكنك الآن حذف تمرين سجلته ساعتك بالخطأ من صفحة أسبوعي. افتح حصة ذلك اليوم، واضغط تعديل بجانب التمرين، ثم حذف التمرين.",
   "إذا كان هو التمرين الوحيد وراء علامة تم التي جاءت من ساعتك، تُزال العلامة معه."
  ]
 },
 {
  "id": "2026-12-24-friday",
  "date": "2026-12-24",
  "title_en": "From January your plan arrives every Friday",
  "title_ar": "ابتداء من يناير تصل خطتك كل يوم جمعة",
  "en": [
   "From 8 January 2027 your plan arrives every Friday and covers Saturday to the following Saturday, so My week always shows the whole coming week, the Friday long session included.",
   "The training week for the week star and your weeks in a row runs Saturday to Friday from 9 January. Weeks you already kept stay as they are.",
   "The plan sent on Thursday 31 December covers nine days, Friday 1 to Saturday 9 January, so no day is left without a plan."
  ],
  "ar": [
   "ابتداء من 8 يناير 2027 تصل خطتك كل يوم جمعة وتغطي من السبت إلى السبت الذي يليه، فتعرض صفحة أسبوعي دائما الأسبوع القادم كاملا، ومنه الحصة الطويلة يوم الجمعة.",
   "الأسبوع التدريبي لنجمة الأسبوع وللأسابيع المتتالية يبدأ يوم السبت وينتهي يوم الجمعة ابتداء من 9 يناير. والأسابيع التي أكملتها تبقى كما هي.",
   "الخطة المرسلة يوم الخميس 31 ديسمبر تغطي تسعة أيام، من الجمعة 1 يناير إلى السبت 9 يناير، فلا يبقى يوم بلا خطة."
  ]
 },
 {
  "id": "2026-12-24-plans",
  "date": "2026-12-24",
  "title_en": "Training plan pages for every distance and race, and your own invitation link",
  "title_ar": "صفحات خطط تدريب لكل مسافة وسباق، ورابط دعوة خاص بك",
  "en": [
   "You can now read what a plan looks like for each distance from 5 km to the full distance triathlon, and for each upcoming race in our list, with every rule and its source, in English and Arabic.",
   "Each page opens the plan preview already set to its distance or race, so a friend can see a first week before registering.",
   "Your Profile page has your own invitation link to copy or share, with a count of the athletes who joined through it."
  ],
  "ar": [
   "يمكنك الآن أن تقرأ كيف تبدو الخطة لكل مسافة من ٥ كم حتى الترايثلون بالمسافة الكاملة، ولكل سباق قادم في قائمتنا، مع كل قاعدة ومصدرها، بالعربية والإنجليزية.",
   "تفتح كل صفحة معاينة الخطة مضبوطة على مسافتها أو سباقها، فيستطيع صديقك أن يرى أسبوعا أول قبل التسجيل.",
   "في صفحة ملفك رابط دعوة خاص بك تنسخه أو تشاركه، مع عدد الرياضيين الذين انضموا عبره."
  ]
 },
 {
  "id": "2026-12-24-notice",
  "date": "2026-12-24",
  "title_en": "A notification about your session now opens that session",
  "title_ar": "الإشعار عن حصتك يفتح الآن تلك الحصة",
  "en": [
   "When you tap a notification about a session your watch recorded, My week opens on that session, and the coach's line from the notification is shown there.",
   "Every session done from your watch now has Open the full workout, which shows the chart, the route, the splits and the laps without going through Progress."
  ],
  "ar": [
   "عند الضغط على إشعار عن حصة سجلتها ساعتك، تفتح صفحة أسبوعي على تلك الحصة، ويظهر فيها سطر المدرب الذي ورد في الإشعار.",
   "في كل حصة أُنجزت من ساعتك الآن زر افتح التمرين كاملا، ويعرض الرسم والمسار والمقاطع والأشواط دون المرور بصفحة التقدم."
  ]
 },
 {
  "id": "2026-12-22-ache",
  "date": "2026-12-22",
  "title_en": "A mild ache no longer pauses your plan",
  "title_ar": "الوجع الخفيف لم يعد يوقف خطتك",
  "en": [
   "Tell your coach about a mild ache and it asks how strong it is out of 10 and whether it changes how you walk or run.",
   "At 3 or below with a normal stride, the coach eases or skips the sessions you ask for and your plan keeps running.",
   "Illness, an injury, sharp pain, swelling or pain above 3 still pauses the plan until a doctor has cleared you."
  ],
  "ar": [
   "أخبر مدربك بوجع خفيف فيسألك عن شدته من ١٠ وهل يغيّر طريقة مشيك أو جريك.",
   "عند ٣ أو أقل مع مشية طبيعية، يخفف المدرب الحصص التي تطلبها أو يتخطاها وتستمر خطتك.",
   "المرض أو الإصابة أو الألم الحاد أو التورم أو الألم فوق ٣ ما زال يوقف الخطة إلى أن يأذن لك الطبيب."
  ]
 },
 {
  "id": "2026-12-21-agreement",
  "date": "2026-12-21",
  "title_en": "A signed agreement protects each coach's work",
  "title_ar": "اتفاقية موقعة تحمي عمل كل مدرب",
  "en": [
   "A coach now signs the Coach Data and Coaching Method Protection Agreement when they start, under the laws of the Kingdom of Bahrain.",
   "It states that the coach's method, plans, notes, messages and files stay the coach's property and are never sold, given, published, reused or used to train AI.",
   "A signed copy can be downloaded at any time from Profile and pricing."
  ],
  "ar": [
   "يوقّع المدرب الآن اتفاقية حماية بيانات المدرب ومنهجه التدريبي عند البدء، وفق قوانين مملكة البحرين.",
   "تنص على أن منهج المدرب وخططه وملاحظاته ورسائله وملفاته تبقى ملكه، ولا تُباع ولا تُعطى لأحد ولا تُنشر ولا يُعاد استخدامها ولا تُستخدم في تدريب الذكاء الاصطناعي.",
   "يمكن تنزيل نسخة موقعة في أي وقت من الملف والسعر."
  ]
 },
 {
  "id": "2026-12-21-coachrecords",
  "date": "2026-12-21",
  "title_en": "Coaches can download their records",
  "title_ar": "يستطيع المدربون تنزيل سجلاتهم",
  "en": [
   "A coach can download their own coaching records at any time from Profile and pricing, and keep them after they leave.",
   "A new password is now checked against passwords known from data leaks, and a leaked one is refused."
  ],
  "ar": [
   "يستطيع المدرب تنزيل سجلات تدريبه متى شاء من الملف والسعر، والاحتفاظ بها بعد أن يغادر.",
   "تُفحص كلمة المرور الجديدة الآن مقابل كلمات المرور المعروفة من تسريبات البيانات، وتُرفض المسربة."
  ]
 },
 {
  "id": "2026-12-21-coachig",
  "date": "2026-12-21",
  "title_en": "Coaches can add their Instagram",
  "title_ar": "يستطيع المدربون إضافة حسابهم في إنستغرام",
  "en": [
   "A coach can now apply without uploading a certificate; the certificate is optional.",
   "A coach can add an Instagram name, and athletes see it as a link on the coach's card."
  ],
  "ar": [
   "يستطيع المدرب الآن التقدم دون رفع شهادة، فالشهادة اختيارية.",
   "يستطيع المدرب إضافة اسم حسابه في إنستغرام، ويراه الرياضيون رابطا في بطاقته."
  ]
 },
 {
  "id": "2026-12-21-front",
  "date": "2026-12-21",
  "title_en": "Three ways to train, shown on the front page",
  "title_ar": "ثلاث طرق للتدريب على الصفحة الأولى",
  "en": [
   "The front page now shows the three ways to train: the Arabian Method, a published training method, or your own coach.",
   "You can open the list of the 29 published methods from the front page.",
   "Coaches have their own link at the top of the front page and in the menu."
  ],
  "ar": [
   "تعرض الصفحة الأولى الآن طرق التدريب الثلاث: المنهج العربي، أو منهج تدريبي منشور، أو مدربك الخاص.",
   "يمكنك فتح قائمة المناهج المنشورة الـ٢٩ من الصفحة الأولى.",
   "وللمدربين رابط خاص بهم في أعلى الصفحة الأولى وفي القائمة."
  ]
 },
 {
  "id": "2026-12-21-coaches",
  "date": "2026-12-21",
  "title_en": "Choose how you are coached",
  "title_ar": "اختر طريقة تدريبك",
  "en": [
   "Training settings has a new card, How I am coached: stay with the Arabian Method, choose one of 29 published training methods, or work with your own coach.",
   "Coaches can now join, invite their athletes and adjust their weeks inside the safety rules. A coach sees only what you agree to, and you can end the coaching at any time.",
   "Find a checked coach under My coach on your Profile page."
  ],
  "ar": [
   "في إعدادات التدريب بطاقة جديدة باسم كيف أتدرب: ابقَ مع المنهج العربي، أو اختر واحدا من ٢٩ منهجا تدريبيا منشورا، أو تدرّب مع مدربك الخاص.",
   "يستطيع المدربون الآن الانضمام ودعوة رياضييهم وتعديل أسابيعهم ضمن قواعد السلامة. ولا يرى المدرب إلا ما توافق عليه، ويمكنك إنهاء التدريب متى شئت.",
   "ابحث عن مدرب تم التحقق منه في قسم مدربي في صفحة ملفك."
  ]
 },
 {
  "id": "2026-12-21-name",
  "date": "2026-12-21",
  "title_en": "Why it is called Arabian Method",
  "title_ar": "لماذا سُمّي المنهج العربي",
  "en": [
   "The name now stands for Arabian hospitality: you are our guest and you receive a royal Arabian treatment, with your training arranged around you.",
   "Read the full story on the About and contact page."
  ],
  "ar": [
   "أصبح الاسم يعني الكرم العربي: أنت ضيفنا وتحظى بضيافة عربية ملكية، ويُرتَّب تدريبك حولك.",
   "اقرأ القصة كاملة في صفحة عن المنهج العربي والتواصل."
  ]
 },
 {
  "id": "2026-12-20-tidy",
  "date": "2026-12-20",
  "title_en": "A cleaner Coach page and tidier pages",
  "title_ar": "صفحة مدرب أنظف وصفحات أكثر ترتيبا",
  "en": [
   "Coach opens on a clean page: ask a question or tap an option, and your conversation opens when you send.",
   "Show our conversation opens the whole history whenever you want it.",
   "Profile and Check-in and watch now open with the same dark blue heading as the other pages.",
   "Training settings and Profile show what you saved, section by section, with Edit to change one section at a time."
  ],
  "ar": [
   "صفحة المدرب تفتح نظيفة: اطرح سؤالا أو اختر خيارا، وتظهر محادثتك عندما ترسل.",
   "زر اعرض محادثتنا يفتح السجل كله متى أردت.",
   "صفحتا الملف والتسجيل والساعة تفتحان الآن بالعنوان الأزرق الداكن نفسه كبقية الصفحات.",
   "إعدادات التدريب والملف تعرض ما حفظته قسما قسما، مع زر تعديل لتغيير قسم واحد في كل مرة."
  ]
 },
 {
  "id": "2026-12-20-calendar",
  "date": "2026-12-20",
  "title_en": "Your calendar shows a month, a week or a day",
  "title_ar": "تقويمك يعرض شهرا أو أسبوعا أو يوما",
  "en": [
   "On Progress, open Workouts: your calendar now comes first.",
   "Choose Month, Week or Day, and move back or forward with the arrows.",
   "Workouts recorded twice now sit below your recent workouts.",
   "On Profile, your city now shows under your country once saved, with Edit to change it."
  ],
  "ar": [
   "في صفحة التقدم افتح التمارين: تقويمك يأتي الآن أولا.",
   "اختر شهرا أو أسبوعا أو يوما، وتنقل بالأسهم إلى الخلف أو الأمام.",
   "التمارين المسجلة مرتين صارت تحت تمارينك الأخيرة.",
   "في ملفك تظهر مدينتك الآن تحت بلدك بعد حفظها، مع زر تعديل لتغييرها."
  ]
 },
 {
  "id": "2026-12-20-workout",
  "date": "2026-12-20",
  "title_en": "Every workout has its own page",
  "title_ar": "لكل تمرين صفحته",
  "en": [
   "Tap any workout on Progress to open its own page, with distance, time, pace, heart rate, climbing, power, cadence and calories.",
   "See the chart, the route, splits every kilometer (every 100 m in the pool) and the laps from your watch."
  ],
  "ar": [
   "اضغط على أي تمرين في صفحة التقدم لتفتح صفحته، مع المسافة والوقت والوتيرة والنبض والصعود والقدرة والإيقاع والسعرات.",
   "شاهد الرسم والمسار والتقسيم لكل كيلومتر (كل ١٠٠ م في المسبح) والأشواط من ساعتك."
  ]
 },
 {
  "id": "2026-12-20-coach",
  "date": "2026-12-20",
  "title_en": "A new Coach page",
  "title_ar": "صفحة المدرب الجديدة",
  "en": [
   "The conversation now fills the page and opens on the newest message, with the date and time of every message.",
   "The typing bar stays at the bottom of the screen, and quick buttons help you start, such as Explain today's session.",
   "Today's session shows at the top, and you can search the conversation."
  ],
  "ar": [
   "تملأ المحادثة الصفحة الآن وتفتح على أحدث رسالة، مع تاريخ كل رسالة ووقتها.",
   "يبقى شريط الكتابة أسفل الشاشة، وتساعدك أزرار سريعة على البدء، مثل: اشرح حصة اليوم.",
   "تظهر حصة اليوم في الأعلى، ويمكنك البحث في المحادثة."
  ]
 },
 {
  "id": "2026-12-20-effort",
  "date": "2026-12-20",
  "title_en": "Your effort rating now shows that it saved",
  "title_ar": "تقييم الجهد يظهر الآن أنه حُفظ",
  "en": [
   "After you choose how hard a session felt, it reads as one line, for example Effort 5 of 10, moderate, saved.",
   "Change opens the list again, and a new choice replaces the old one."
  ],
  "ar": [
   "بعد أن تختار مدى صعوبة الحصة يظهر سطر واحد، مثل: الجهد ٥ من ١٠، متوسطة، تم الحفظ.",
   "يفتح زر تغيير القائمة من جديد، ويحل اختيارك الجديد محل السابق."
  ]
 },
 {
  "id": "2026-12-19-weeks",
  "date": "2026-12-19",
  "title_en": "See next week and earlier weeks on My week",
  "title_ar": "شاهد الأسبوع القادم والأسابيع السابقة في صفحة أسبوعي",
  "en": [
   "My week now has Previous and Next, so you can see the coming days of your plan and look back at earlier weeks.",
   "The page opens on the whole week again. Tap a day to see that day alone."
  ],
  "ar": [
   "في صفحة أسبوعي الآن زرّا السابق والتالي، لترى الأيام القادمة من خطتك وتعود إلى الأسابيع السابقة.",
   "تفتح الصفحة على الأسبوع كاملا من جديد. اضغط على يوم لتراه وحده."
  ]
 },
 {
  "id": "2026-12-18-estimate",
  "date": "2026-12-18",
  "title_en": "A marathon estimate from your own marathons",
  "title_ar": "تقدير الماراثون من ماراثوناتك أنت",
  "en": [
   "If you ran a marathon in the last 12 months, your estimate now starts from it, adjusted for the weather that day and for your fitness since.",
   "Your threshold is now worked out from your recorded runs by one published method, once a week."
  ],
  "ar": [
   "إذا خضت ماراثونا خلال آخر 12 شهرا فإن تقديرك ينطلق منه الآن، بعد تعديله بحسب طقس ذلك اليوم ولياقتك منذ ذلك الحين.",
   "تُحسب عتبتك الآن من تمارينك المسجلة بطريقة منشورة واحدة، مرة كل أسبوع."
  ]
 },
 {
  "id": "2026-12-18-history",
  "date": "2026-12-18",
  "title_en": "Bring in one to two years of your training history",
  "title_ar": "أحضر سنة إلى سنتين من سجل تدريبك",
  "en": [
   "You can bring your older workouts in from the Check-in and watch page, so your coach knows your past races and best efforts.",
   "The guide lists the four steps for bringing old Garmin data in through Intervals.icu."
  ],
  "ar": [
   "يمكنك إحضار تمارينك الأقدم من صفحة التسجيل اليومي والساعة ليعرف مدربك سباقاتك السابقة وأفضل نتائجك.",
   "يسرد الدليل الخطوات الأربع لإحضار بيانات Garmin القديمة عبر Intervals.icu."
  ]
 },
 {
  "id": "2026-12-18-heart",
  "date": "2026-12-18",
  "title_en": "Heart rate, pace, power, elevation and the route of every workout",
  "title_ar": "النبض والوتيرة والقدرة والارتفاع ومسار كل تمرين",
  "en": [
   "Open a workout under Recent workouts on Progress, or a workout from your watch on My week, to see it from start to finish.",
   "Choose heart rate, pace or speed, power or elevation, then drag across the chart or move the slider to read every value at any moment, while a dot follows your route, with a street map behind it when you choose Show the street map.",
   "On a race day, open the workout from your watch and choose This was my race to save your result with the time your watch recorded.",
   "A race of about an hour now sets your training zones by itself, and any all out workout can be your fitness test from its chart."
  ],
  "ar": [
   "افتح تمرينا في آخر التمارين بصفحة التقدم، أو تمرينا من ساعتك في صفحة أسبوعي، لتراه من البداية إلى النهاية.",
   "اختر النبض أو الوتيرة أو السرعة أو القدرة أو الارتفاع، ثم اسحب على الرسم أو حرك المؤشر لقراءة كل القيم في أي لحظة، بينما تتبع نقطة مسارك، ومع خريطة شوارع خلفه إذا اخترت إظهار خريطة الشوارع.",
   "في يوم السباق، افتح التمرين القادم من ساعتك واختر هذا كان سباقي لحفظ نتيجتك بالزمن الذي سجلته ساعتك.",
   "السباق الذي مدته نحو ساعة يحدد الآن مناطق تدريبك تلقائيا، وأي تمرين بأقصى جهد يمكن أن يكون اختبار لياقتك من رسمه."
  ]
 },
 {
  "id": "2026-12-18-remove",
  "date": "2026-12-18",
  "title_en": "You can remove a workout that should not count",
  "title_ar": "يمكنك حذف تمرين لا ينبغي احتسابه",
  "en": [
   "Open a workout under Recent workouts on Progress, or a workout from your watch on My week, tap Edit, then Delete workout.",
   "A removed workout leaves your week, your charts and what your coach reads, and a later sync from your watch does not bring it back.",
   "Removal cannot be undone, so the page asks you to confirm first."
  ],
  "ar": [
   "افتح تمرينا في آخر التمارين بصفحة التقدم، أو تمرينا من ساعتك في صفحة أسبوعي، واضغط تعديل ثم حذف التمرين.",
   "التمرين المحذوف يختفي من أسبوعك ومن الرسوم ومما يقرؤه مدربك، ولا تعيده مزامنة لاحقة من ساعتك.",
   "لا يمكن التراجع عن الحذف، لذلك تطلب الصفحة تأكيدك أولا."
  ]
 },
 {
  "id": "2026-12-17-settings",
  "date": "2026-12-17",
  "title_en": "Profile is now about you, and Training settings holds your plan answers",
  "title_ar": "صفحة الملف صارت عنك، وإعدادات التدريب تضم إجابات خطتك",
  "en": [
   "Profile shows your name, email, country, city, notifications and your data.",
   "Your race, training days, equipment, heat settings and fitness tests moved to Training settings, which you open from My week, from Profile or from the menu.",
   "Long pages now have a menu at the top that shows one part at a time, so there is less scrolling."
  ],
  "ar": [
   "صفحة الملف تعرض اسمك وبريدك وبلدك ومدينتك وإشعاراتك وبياناتك.",
   "سباقك وأيام تدريبك ومعداتك وإعدادات الحرارة واختبارات اللياقة انتقلت إلى إعدادات التدريب، وتفتحها من صفحة أسبوعي أو من الملف أو من القائمة.",
   "الصفحات الطويلة فيها الآن قائمة في الأعلى تعرض جزءا واحدا في كل مرة، فيقل التمرير."
  ]
 },
 {
  "id": "2026-12-17-week",
  "date": "2026-12-17",
  "title_en": "A tidier My week",
  "title_ar": "صفحة أسبوعي أكثر ترتيبا",
  "en": [
   "Today's session now sits higher on the page, and once it is done its steps fold away until you ask for them.",
   "A day with a race shows the race, and a day when you trained outside the plan shows that workout in place of Rest day."
  ],
  "ar": [
   "حصة اليوم صارت أعلى في الصفحة، وبعد إنجازها تُطوى خطواتها إلى أن تطلب عرضها.",
   "اليوم الذي فيه سباق يعرض السباق، واليوم الذي تدربت فيه خارج الخطة يعرض ذلك التمرين بدلا من يوم راحة."
  ]
 },
 {
  "id": "2026-12-17-pages",
  "date": "2026-12-17",
  "title_en": "Find things faster on the long pages",
  "title_ar": "اعثر على ما تريد أسرع في الصفحات الطويلة",
  "en": [
   "Profile, Progress, Check-in and watch, the rules, the privacy notice and the terms now open with a list of what is on the page, and one tap takes you to that part.",
   "Your Profile answers are grouped under five headings: your race, your training week, equipment and strength, heat and recovery, and your coach.",
   "The guide is in a new order, with one card for each watch showing how it connects."
  ],
  "ar": [
   "صفحات الملف والتقدم والتسجيل اليومي والساعة والقواعد وإشعار الخصوصية والشروط تبدأ الآن بقائمة بما في الصفحة، وبضغطة واحدة تنتقل إلى ذلك الجزء.",
   "إجاباتك في صفحة الملف مرتبة تحت خمسة عناوين: سباقك، وأسبوعك التدريبي، والمعدات وتمارين القوة، والحرارة والتعافي، ومدربك.",
   "الدليل بترتيب جديد، وفيه بطاقة لكل ساعة توضح طريقة ربطها."
  ]
 },
 {
  "id": "2026-12-17-twice",
  "date": "2026-12-17",
  "title_en": "Choose which record counts when a workout was recorded twice",
  "title_ar": "اختر السجل الذي يُحتسب عندما يُسجل التمرين مرتين",
  "en": [
   "If a workout reached us twice, for example from your watch and your bike computer, Progress now shows both records and lets you choose which ones count.",
   "Until you choose, your charts count each effort once, and you can change your choice later."
  ],
  "ar": [
   "إذا وصلنا تمرين مرتين، مثلا من ساعتك ومن حاسوب دراجتك، تعرض صفحة التقدم الآن السجلين وتدعك تختار ما يُحتسب.",
   "وإلى أن تختار، تحتسب رسومك كل مجهود مرة واحدة، ويمكنك تغيير اختيارك لاحقا."
  ]
 },
 {
  "id": "2026-12-17-progress",
  "date": "2026-12-17",
  "title_en": "More of your training on Progress, and a plan check on My week",
  "title_ar": "المزيد من تدريبك في صفحة التقدم، ومقارنة مع الخطة في صفحة أسبوعي",
  "en": [
   "You can now see each week's planned time beside the time you trained, and how each week divided into low, moderate and high intensity.",
   "Tap a recent workout to see its pace or speed, your average heart rate and the time at each intensity.",
   "Progress now has a month view with your workouts and the sessions still to come, and it lists your longest run, ride and swim.",
   "On My week, a session done with your watch shows whether its time matched the plan."
  ],
  "ar": [
   "يمكنك الآن أن ترى الوقت المخطط لكل أسبوع بجانب الوقت الذي تدربته، وكيف توزع كل أسبوع بين الشدة المنخفضة والمتوسطة والعالية.",
   "اضغط على تمرين حديث لترى وتيرته أو سرعته ومتوسط نبضك والوقت في كل شدة.",
   "في صفحة التقدم الآن عرض شهري لتمارينك والحصص القادمة، وقائمة بأطول جري وركوب دراجة وسباحة أنجزتها.",
   "وفي صفحة أسبوعي تبين الحصة المنجزة بساعتك هل طابق وقتها الخطة."
  ]
 },
 {
  "id": "2026-12-17-charts",
  "date": "2026-12-17",
  "title_en": "Two new charts on Progress",
  "title_ar": "رسمان بيانيان جديدان في صفحة التقدم",
  "en": [
   "If your watch is connected, Progress now shows your fitness, fatigue and form over the last twelve weeks, with one plain sentence that explains them.",
   "A second chart shows the hours you trained in each of the last eight weeks, divided into swim, bike and run."
  ],
  "ar": [
   "إذا كانت ساعتك موصولة، تعرض صفحة التقدم الآن لياقتك وتعبك وجاهزيتك خلال آخر اثني عشر أسبوعا، مع جملة واضحة تشرحها.",
   "ويعرض رسم ثان الساعات التي تدربتها في كل أسبوع من آخر ثمانية أسابيع، مقسمة إلى سباحة ودراجة وجري."
  ]
 },
 {
  "id": "2026-12-17-preview",
  "date": "2026-12-17",
  "title_en": "See a first week before you register, and a coach note that knows your race is over",
  "title_ar": "شاهد أسبوعا أول قبل التسجيل، وملاحظة مدرب تعرف أن سباقك انتهى",
  "en": [
   "Anyone can now see a first training week on the front page by choosing a race, the days they can train and their weekly hours, with no account. You can send the page to a friend who is thinking of starting.",
   "After a race, the coach note on My week names the race, shows your result if you saved one, and gives the dates when easy running and hard sessions return.",
   "You can read all the training rules with their sources on their own page, linked from the bottom of the site."
  ],
  "ar": [
   "يمكن لأي شخص الآن أن يرى أسبوعا أول من التدريب في الصفحة الرئيسية باختيار السباق والأيام المتاحة وساعات التدريب الأسبوعية، دون حساب. ويمكنك إرسال الصفحة إلى صديق يفكر في البدء.",
   "بعد السباق، تذكر ملاحظة المدرب في صفحة أسبوعي اسم السباق ونتيجتك إن حفظتها، وتحدد موعد عودة الجري السهل والحصص الشاقة.",
   "يمكنك قراءة قواعد التدريب كلها مع مصادرها في صفحة خاصة بها، ورابطها في أسفل الموقع."
  ]
 },
 {
  "id": "2026-12-15-shell",
  "date": "2026-12-15",
  "title_en": "One clear opening for the app pages",
  "title_ar": "بداية واضحة لصفحات التطبيق",
  "en": [
   "You can now tell at a glance where you are, because Coach and What is new open with the same dark blue heading as My week and Progress.",
   "On a phone, your training pages end with one small line in place of the long footer. It holds the version number and the links to the privacy notice and the terms, and the full footer stays on the public pages such as Overview."
  ],
  "ar": [
   "يمكنك الآن معرفة الصفحة التي أنت فيها من النظرة الأولى، لأن صفحتي المدرب وما الجديد تبدآن بالعنوان الأزرق الداكن نفسه الموجود في أسبوعي والتقدم.",
   "على الهاتف، تنتهي صفحات تدريبك بسطر صغير واحد بدل التذييل الطويل، وفيه رقم الإصدار ورابطا إشعار الخصوصية والشروط، ويبقى التذييل الكامل في الصفحات العامة مثل نظرة عامة."
  ]
 },
 {
  "id": "2026-12-12-look",
  "date": "2026-12-12",
  "title_en": "Easier reading on Progress and My week",
  "title_ar": "قراءة أسهل في صفحتي التقدم وأسبوعي",
  "en": [
   "You can now read the full name of every badge and medal on Progress, and each part of the page opens with the same kind of heading.",
   "You can choose what to share from a labeled list, with the same buttons as the rest of the page.",
   "In Arabic, an English race name keeps its place in the target race line on My week, and session titles take less room in the week list."
  ],
  "ar": [
   "يمكنك الآن قراءة الاسم الكامل لكل شارة وميدالية في صفحة التقدم، ويبدأ كل قسم من الصفحة بعنوان من النوع نفسه.",
   "يمكنك اختيار ما تشاركه من قائمة لها عنوان، بأزرار مثل بقية أزرار الصفحة.",
   "في العربية، يبقى اسم السباق المكتوب بالإنجليزية في مكانه في سطر السباق المستهدف في صفحة أسبوعي، وتأخذ عناوين الحصص مساحة أقل في قائمة الأسبوع."
  ]
 },
 {
  "id": "2026-12-10-t1",
  "date": "2026-12-10",
  "title_en": "Your first plan from a short conversation",
  "title_ar": "خطتك الأولى من محادثة قصيرة",
  "en": [
   "After you confirm your email, your coach asks a few short questions and you answer in your own words, in English or Arabic.",
   "Your coach shows a short summary for you to confirm, and your first week is written straight away, without waiting for Wednesday or for a watch.",
   "If you prefer a form, the same screen offers a short form with the same questions, and you can change any answer later on your Profile page."
  ],
  "ar": [
   "بعد تأكيد بريدك الإلكتروني، يطرح عليك مدربك أسئلة قصيرة وتجيب بكلماتك، بالعربية أو الإنجليزية.",
   "يعرض مدربك ملخصا قصيرا لتؤكده، ويُكتب أسبوعك الأول مباشرة دون انتظار يوم الأربعاء أو ربط ساعة.",
   "وإن كنت تفضل نموذجا، فالشاشة نفسها تعرض نموذجا قصيرا بالأسئلة نفسها، ويمكنك تغيير أي إجابة لاحقا من صفحة ملفك."
  ]
 },
 {
  "id": "2026-12-10",
  "date": "2026-12-10",
  "title_en": "Done, the week star, Progress and groups",
  "title_ar": "زر تم ونجمة الأسبوع وصفحة التقدم والمجموعات",
  "en": [
   "You can mark each session on My week with Done, and a session from your watch counts on its own.",
   "The star on My week lights a point for each day you keep, and your week is kept at four in five planned sessions. A rest day or an eased session counts the same as any other.",
   "Your Progress page shows your weeks in a row, your level, your badges and medals and the road to your race, and you can join a group through its invitation link.",
   "You can add your city on your Profile page so the plan reads the forecast where you live, and the Overview page now explains why it is called Arabian Method."
  ],
  "ar": [
   "يمكنك تسجيل كل حصة في صفحة أسبوعي بزر تم، والحصة القادمة من ساعتك تُحسب وحدها.",
   "تضيء نجمة أسبوعي نقطة عن كل يوم تكمله، ويكتمل أسبوعك عند أربع من كل خمس حصص مخططة. ويوم الراحة والحصة المخففة يُحسبان مثل أي حصة أخرى.",
   "تعرض صفحة التقدم أسابيعك المتتالية ومستواك وشاراتك وميدالياتك والطريق إلى سباقك، ويمكنك الانضمام إلى مجموعة عبر رابط دعوتها.",
   "يمكنك إضافة مدينتك في صفحة ملفك لتقرأ الخطة توقعات الطقس حيث تعيش، وتشرح صفحة نظرة عامة الآن سبب تسمية المنهج العربي."
  ]
 },
 {
  "id": "2026-12-08",
  "date": "2026-12-08",
  "title_en": "A quicker setup and an easier day when you are unwell",
  "title_ar": "إعداد أسرع ويوم أخف عندما لا تكون بخير",
  "en": [
   "After you confirm your email, five short questions set up your plan, and you can answer them later from My week.",
   "The Not feeling 100% button on My week tells your coach in one tap, so a tired day makes your next sessions easier.",
   "You can choose an ultramarathon as your race and give its length, and the race date is now optional.",
   "When a newer version of the site is ready, a prompt at the bottom of the screen asks you to reload."
  ],
  "ar": [
   "بعد تأكيد بريدك الإلكتروني، تُعدّ خمسة أسئلة قصيرة خطتك، ويمكنك الإجابة عنها لاحقا من صفحة أسبوعي.",
   "يُبلغ زر «لست في أفضل حالاتك؟» في صفحة أسبوعي مدربك بلمسة واحدة، فيجعل اليوم المتعب حصصك التالية أسهل.",
   "يمكنك اختيار سباق ألترا ماراثون وتحديد طوله، وصار تاريخ السباق اختياريا.",
   "عندما يصبح إصدار أحدث من الموقع جاهزا، تطلب منك رسالة أسفل الشاشة إعادة التحميل."
  ]
 }
]/*WHATSNEW-END*/;
var WN_PLAN = {
  now:{en:["Your daily check-in on My week, filled in from your watch","A calendar of Gulf events and public group training","Training plan pages for each distance and race","Your own invitation link","My week with Done and the week star","Progress with weeks in a row, levels, badges and medals","The road to your race","Your city for the forecast","Groups by invitation","Your first plan from a short conversation with the coach","A preview of a first week before registration","Charts of fitness, fatigue and form, planned and done time, and intensity","A month view and the details of each workout","Choose how you are coached: the Arabian Method, a published method or your own coach"],
       ar:["تسجيلك اليومي في صفحة أسبوعي، مكتوبا مسبقا من ساعتك","تقويم لفعاليات الخليج والتدريبات الجماعية المفتوحة","صفحات خطط تدريب لكل مسافة وسباق","رابط دعوة خاص بك","صفحة أسبوعي مع زر تم ونجمة الأسبوع","صفحة التقدم مع الأسابيع المتتالية والمستويات والشارات والميداليات","الطريق إلى سباقك","مدينتك لتوقعات الطقس","المجموعات بالدعوة","خطتك الأولى من محادثة قصيرة مع المدرب","معاينة الأسبوع الأول قبل التسجيل","رسوم اللياقة والتعب والجاهزية والوقت المخطط والمنجز والشدة","عرض شهري وتفاصيل كل تمرين","اختر طريقة تدريبك: المنهج العربي أو منهج منشور أو مدربك الخاص"]},
  next:{en:["A shorter Profile page","The first day of the week set by your country"],
        ar:["صفحة ملف شخصي أقصر","أول يوم في الأسبوع بحسب بلدك"]},
  later:{en:["Creating your own group","Seasonal group challenges"],
         ar:["إنشاء مجموعتك الخاصة","تحديات موسمية للمجموعات"]}
};
var WN_FRESH_DAYS = 14; // the notice offers an entry only while it is this many days old or newer
function wnSeen(){ try{ return localStorage.getItem("am-new-seen") || ""; }catch(e){ return ""; } }
function wnMarkSeen(){ try{ localStorage.setItem("am-new-seen", WHATSNEW[0].id); }catch(e){} var c = $("newCard"); if(c) c.hidden = true; }
function renderNew(){
  var ar = LANG === "ar", plan = $("wnPlan"), list = $("wnList"); if(!plan || !list) return;
  plan.innerHTML = ""; list.innerHTML = "";
  [["now","Now","الآن"],["next","Next","التالي"],["later","Later","لاحقا"]].forEach(function(k){
    plan.appendChild(el("div",{},[el("h3",{text: ar ? k[2] : k[1]}), el("ul",{}, WN_PLAN[k[0]][ar ? "ar" : "en"].map(function(x){ return el("li",{text:x}); }))]));
  });
  var wnMore = null;
  WHATSNEW.forEach(function(w, n){
    if(n === 3){ // the three newest entries show; the earlier ones are one tap away (17 December 2026)
      wnMore = el("div",{id:"wnOlder", hidden:"hidden"});
      var mb = el("button",{type:"button", cls:"btn ghost small", text:L("Show the " + (WHATSNEW.length - 3) + " earlier updates", "عرض التحديثات السابقة وعددها " + (WHATSNEW.length - 3))});
      mb.addEventListener("click", function(){ wnMore.hidden = false; mb.parentNode.hidden = true; });
      list.appendChild(el("p",{cls:"wn-more"},[mb])); list.appendChild(wnMore);
    }
    (wnMore || list).appendChild(el("article",{cls:"wn-entry"},[
      el("h3",{text: ar ? w.title_ar : w.title_en}),
      el("time",{datetime:w.date, text: arD(fmtDate(w.date))}),
      el("ul",{}, (ar ? w.ar : w.en).map(function(x){ return el("li",{text:x}); }))]));
  });
  wnMarkSeen();
}
function drawNewCard(){
  var c = $("newCard"); if(!c) return; c.hidden = true; c.innerHTML = "";
  var w = WHATSNEW[0]; if(!w || SLOT_DISMISSED.newCard || wnSeen() === w.id) return;
  if(daysTo(w.date, todayStr()) > WN_FRESH_DAYS) return;
  c.appendChild(el("p",{text: L("New this week: ", "جديد هذا الأسبوع: ") + L(w.title_en, w.title_ar) + L(".", ".")}));
  var b1 = el("a",{cls:"btn small", href:"#new", text:L("See what is new", "اطّلع على الجديد")}), b2 = el("button",{cls:"btn ghost small slotx", type:"button", text:L("Close", "إغلاق")});
  b1.setAttribute("data-go", "new");
  b2.addEventListener("click", function(){ SLOT_DISMISSED.newCard = true; wnMarkSeen(); });
  c.appendChild(el("div",{cls:"ck-cta", style:"margin-top:10px"},[b1, b2])); c.hidden = false;
}

/* ---------- state and routing ---------- */
var STATE = { view:null, user:null, profile:null, admin:false };
var VIEWS = ["overview","register","signin","setup","week","raceplan","coach","connect","profile","membership","sponsor","admin","privacy","terms","app","new","rules","coaches","about"];
var NEEDS_IN = {setup:1, week:1, raceplan:1, coach:1, connect:1, profile:1, admin:1};

function setTabs(){
  var signed = !!STATE.user || !sb; // the preview shows every athlete page
  document.querySelectorAll("#tabs a, #apptabs a").forEach(function(a){
    var w = a.dataset.when; a.hidden = (w === "out" && !!STATE.user) || (w === "in" && !signed) || (w === "admin" && !STATE.admin) ||
      (w === "new" && !!STATE.user && (STATE.admin || !isBasicProfile())); // Start here: hidden once the setup is done (8 December 2026)
  });
  if($("apptabs")) $("apptabs").hidden = !signed;
  document.documentElement.classList.toggle("tabsbar", signed); // phones: the four tabs sit at the bottom of the screen (step G1)
  ["navCta","memCta","closeCta","pvSave"].forEach(function(id){ var x = $(id); if(x) x.hidden = !!STATE.user; });
}
/* Contents list on long pages (17 December 2026): every [data-toc] slot lists the headings of its page (h3 and data-toch)
   or of its language block. On reading pages (class ptoc) a button scrolls to its heading. On app pages (class ptoc row) the
   list is a menu that stays at the top: a button shows its part of the page alone, and the last button shows everything. */
var tocTimer = null, tocObs = null, TOCSEL = {};
function tocText(h){ var c = h.cloneNode(true); c.querySelectorAll(".seted").forEach(function(x){ x.remove(); }); c.querySelectorAll("[data-lang]").forEach(function(x){ if(x.getAttribute("data-lang") !== LANG) x.remove(); }); return (c.textContent || "").replace(/\s+/g, " ").trim(); } // the text in the language on screen, also while the heading is hidden
function areaApply(v){
  if(v.id !== "v-profile") return;
  var area = STATE.area === "training" ? "training" : "you", all = [];
  v.querySelectorAll("h3, [data-toch]").forEach(function(h){
    if(h.closest("[data-toc]") || h.closest("[data-notoc]") || h.closest("[hidden]")) return;
    var lg = h.closest("[data-lang]"); if(lg && lg.getAttribute("data-lang") !== LANG && !h.matches("[data-lang]")) return;
    if(tocLabel(h)) all.push(h);
  });
  tocParts(v, all).forEach(function(els, n){ var a = all[n].getAttribute("data-area"); els.forEach(function(e){ e.classList.toggle("areahide", !!a && a !== area); }); });
  var seenFirst = false; v.querySelectorAll("#profForm h3.fgroup").forEach(function(h){ var f = !seenFirst && !h.classList.contains("areahide"); h.classList.toggle("first", f); if(f) seenFirst = true; });
  var tr = area === "training";
  $("prEyebrow").textContent = tr ? L("Training settings", "إعدادات التدريب") : t("tabProfile");
  $("prH").textContent = tr ? t("profH") : L("Your profile", "ملفك الشخصي");
  $("prLead").textContent = tr ? t("profLead") : L("Your details, your notifications and your data.", "بياناتك وإشعاراتك ومعلوماتك.");
  var sw = $("prSwitch"); sw.textContent = "";
  sw.appendChild(document.createTextNode(tr ? L("Your details, notifications and data are in ", "بياناتك وإشعاراتك ومعلوماتك في ") : L("Your race, training days, equipment and tests are in ", "سباقك وأيام تدريبك ومعداتك واختباراتك في ")));
  var lk = el("a",{href: tr ? "#profile" : "#training", "data-go": tr ? "profile" : "training", text: tr ? t("tabProfile") : L("Training settings", "إعدادات التدريب")}); sw.appendChild(lk); sw.appendChild(document.createTextNode("."));
}
function tocSeen(h){ // a heading counts when it shows, or when only the menu itself is hiding its part
  if(h.closest(".areahide")) return false;
  if(h.getClientRects().length) return true;
  if(!h.closest(".tochide") || h.closest("[hidden]")) return false;
  var lg = h.closest("[data-lang]"); return !lg || lg.getAttribute("data-lang") === LANG;
}
function tocLabel(h){ var nm = h.getAttribute(LANG === "ar" ? "data-tocname-ar" : "data-tocname"); if(nm) return nm; var x = tocText(h); if(x) return x; var k = h.getAttribute("data-t"); try{ return k && typeof t(k) === "string" ? t(k) : (h.textContent || "").trim(); }catch(e){ return ""; } }
/* Menu groups (18 December 2026): a page with many sections shows a few tabs, each holding several sections, so the menu is one
   short row. A section joins a group through the id of the element that holds its heading; a section in no group keeps a tab of
   its own. Progress went from fifteen buttons in three rows to five tabs. */
var TOC_GROUPS = { "v-raceplan": [
  { en:"Race", ar:"السباق", ids:["pgRoad", "rpH", "predCard"] },
  { en:"Charts", ar:"الرسوم", ids:["loadChart", "fitChart", "hoursChart", "zonesChart"] },
  { en:"Workouts", ar:"التمارين", ids:["pgMonth", "recentFold", "pgDups", "pgBests"] },
  { en:"Goals and medals", ar:"الأهداف والميداليات", ids:["pgGoals", "pgMarks", "pgShare"] },
  { en:"Groups", ar:"المجموعات", ids:["pgGroups"] }
] };
function tocKey(v, h){ // the tab a heading belongs to: its group, or its own name
  var gs = TOC_GROUPS[v.id];
  if(gs) for(var i = 0; i < gs.length; i++){ var g = gs[i]; if(g.ids.some(function(id){ return h.id === id || !!h.closest("#" + id); })) return LANG === "ar" ? g.ar : g.en; }
  return tocLabel(h);
}
function tocKeys(v, hs){ // the tabs in order: groups as the table lists them, then any section outside a group in page order
  var seen = [], gs = TOC_GROUPS[v.id] || [], ks = hs.map(function(h){ return tocKey(v, h); });
  gs.forEach(function(g){ var k = LANG === "ar" ? g.ar : g.en; if(ks.indexOf(k) > -1) seen.push(k); });
  ks.forEach(function(k){ if(seen.indexOf(k) < 0) seen.push(k); });
  return seen;
}
function tocParts(v, hs){ // the elements that belong to each heading: its own block and what follows it up to the next heading
  return hs.map(function(h){
    var A = h;
    while(A.parentElement && A.parentElement !== v && !hs.some(function(x){ return x !== h && A.parentElement.contains(x); })) A = A.parentElement;
    var els = [A], sib = A.nextElementSibling;
    while(sib && !hs.some(function(x){ return sib === x || sib.contains(x); })){ if(!sib.hasAttribute("data-toc") && !sib.hasAttribute("data-tockeep") && !sib.hasAttribute("data-tocall")) els.push(sib); sib = sib.nextElementSibling; }
    return els;
  });
}
function tocShow(v, slot, hs){
  var parts = tocParts(v, hs), labels = hs.map(function(h){ return tocKey(v, h); }), sel = TOCSEL[v.id];
  if(sel !== "all" && labels.indexOf(sel) < 0) sel = TOCSEL[v.id] = window.innerWidth >= 1024 ? "all" : labels[0]; // a computer screen opens on the whole page, a phone on the first part
  var mine = []; parts.forEach(function(els){ els.forEach(function(e){ mine.push(e); }); });
  (slot.closest("[data-lang]") || v).querySelectorAll(".tochide").forEach(function(e){ if(mine.indexOf(e) < 0 && !e.hasAttribute("data-tocall")) e.classList.remove("tochide"); }); // a block hidden under an earlier list of headings, such as the charts group before its charts were drawn, must not stay hidden once it belongs to no part
  parts.forEach(function(els, n){ els.forEach(function(e){ e.classList.toggle("tochide", sel !== "all" && labels[n] !== sel); }); });
  v.querySelectorAll("[data-tocall]").forEach(function(e){ e.classList.toggle("tochide", sel !== "all"); });
  var i = labels.indexOf(sel);
  if(i > -1 && labels.lastIndexOf(sel) === i) parts[i].forEach(function(e){ var d = e.matches && e.matches("details.fold:not([data-shut])") ? [e] : e.querySelectorAll ? e.querySelectorAll("details.fold:not([data-shut])") : []; if(d.length === 1) d[0].open = true; });
  slot.querySelectorAll(".toc button").forEach(function(b){ var on = b.getAttribute("data-k") === sel; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
  var now = slot.querySelector(".tocnow"); if(now) now.textContent = sel === "all" ? L("The whole page", "الصفحة كاملة") : sel;
}
function tocBuild(){
  var v = $("v-" + STATE.view); if(!v) return;
  areaApply(v);
  v.querySelectorAll("[data-toc]").forEach(function(slot){
    var scope = slot.closest("[data-lang]") || v, hs = [], menu = slot.classList.contains("row");
    if(scope.getClientRects().length) scope.querySelectorAll("h3, [data-toch]").forEach(function(h){
      if(h.closest("[data-toc]") || h.closest("[data-notoc]")) return;
      if(tocLabel(h) && tocSeen(h)) hs.push(h);
    });
    var sig = hs.length < 4 ? "" : LANG + "|" + hs.map(function(h){ return menu ? tocKey(v, h) : tocLabel(h); }).join("|");
    slot._hs = hs;
    if(slot.dataset.sig === sig){ if(sig && menu) tocShow(v, slot, hs); return; }
    slot.dataset.sig = sig; slot.textContent = ""; slot.hidden = !sig;
    if(!sig){ v.querySelectorAll(".tochide").forEach(function(e){ e.classList.remove("tochide"); }); return; }
    slot.setAttribute("aria-label", L("On this page", "في هذه الصفحة"));
    if(!menu) slot.appendChild(el("p",{cls:"tocl", text:L("On this page", "في هذه الصفحة")}));
    var ul = el("ul",{cls:"toc"}), nav = $("pnav");
    function shut(){ slot.classList.remove("open"); var tb = slot.querySelector(".tocbtn"); if(tb) tb.setAttribute("aria-expanded", "false"); }
    if(menu){ // on phones the menu is one bar that names the part on screen and opens the full list, so nothing is off to the side
      var tb = el("button",{type:"button", cls:"tocbtn", "aria-expanded":"false"},[el("span",{cls:"tocnow"}), el("span",{cls:"tocall", text:L("All sections", "كل الأقسام")})]);
      tb.addEventListener("click", function(){ var o = !slot.classList.contains("open"); slot.classList.toggle("open", o); tb.setAttribute("aria-expanded", o ? "true" : "false"); });
      slot.appendChild(tb);
      if(!slot.getAttribute("data-wired")){ slot.setAttribute("data-wired", "1"); document.addEventListener("click", function(e){ if(!slot.contains(e.target)) shut(); }); }
    }
    function top(e){ return e.getBoundingClientRect().top + window.pageYOffset - (nav && getComputedStyle(nav).position !== "static" ? nav.offsetHeight : 0); }
    if(menu){
      var allB = el("button",{type:"button", text:L("Whole page", "الصفحة كاملة"), "data-k":"all"});
      allB.addEventListener("click", function(){ TOCSEL[v.id] = "all"; tocShow(v, slot, hs); shut(); });
      ul.appendChild(el("li", null, [allB]));
      tocKeys(v, hs).forEach(function(k){
        var b = el("button",{type:"button", text:k, "data-k":k});
        b.addEventListener("click", function(){
          TOCSEL[v.id] = k; tocShow(v, slot, hs); shut();
          if(window.pageYOffset > top(slot)) window.scrollTo({ top: top(slot), behavior:"auto" }); // the chosen part starts right under the menu
        });
        ul.appendChild(el("li", null, [b]));
      });
      slot.style.top = (nav && getComputedStyle(nav).position !== "static" ? nav.offsetHeight : 0) + "px";
    } else hs.forEach(function(h){
      var b = el("button",{type:"button", text:tocLabel(h), "data-k":tocLabel(h)});
      b.addEventListener("click", function(){
        var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: top(h) - 14, behavior: calm ? "auto" : "smooth" });
        var fd = h.closest("details"); if(fd) fd.open = true;
        h.setAttribute("tabindex", "-1"); try{ h.focus({ preventScroll:true }); }catch(e){}
      });
      ul.appendChild(el("li", null, [b]));
    });
    slot.appendChild(ul);
    if(menu) tocShow(v, slot, hs);
  });
}
// Show the part of the page that holds an element the menu is hiding, then bring the element into view (audit of 17 December 2026).
function tocReveal(target){
  var e = typeof target === "string" ? $(target) : target; if(!e) return;
  if(e.id === "p-city" && !CITYEDIT){ CITYEDIT = true; cityShow(); drawAboutMe(); }
  if(e.closest && e.closest(".sethide")) setOpenFor(e);
  var v = e.closest(".view"), slot = v && v.querySelector("[data-toc].row");
  if(e.closest(".areahide")){ go(STATE.area === "training" ? "profile" : "training"); tocBuild(); } // the field is on the other of the two pages
  if(slot && slot._hs && e.closest(".tochide")){
    var parts = tocParts(v, slot._hs), hit = -1;
    parts.forEach(function(els, n){ if(els.some(function(x){ return x === e || x.contains(e); })) hit = n; });
    TOCSEL[v.id] = hit > -1 ? tocKey(v, slot._hs[hit]) : "all"; tocShow(v, slot, slot._hs);
  }
  var fd = e.closest("details"); if(fd) fd.open = true;
  try{ e.scrollIntoView({ block:"center" }); }catch(x){}
}
function tocSoon(){ clearTimeout(tocTimer); tocTimer = setTimeout(tocBuild, 150); }
function tocWatch(){
  if(tocObs) tocObs.disconnect();
  var v = $("v-" + STATE.view); if(!v || !v.querySelector("[data-toc]")) return;
  tocBuild();
  if(window.MutationObserver){ tocObs = new MutationObserver(tocSoon); tocObs.observe(v, { childList:true, subtree:true, attributes:true, attributeFilter:["hidden"] }); }
}
function go(v, push){
  var hash = v.split("?")[0]; if(hash === "coach" && CHAT) CHAT.fresh = true; // a visit to Coach opens clean; a redraw on a sign-in refresh keeps the choice
  if(hash === "progress") hash = "raceplan"; // the Progress page keeps the #raceplan address (step G1)
  // Profile holds the person and the account; Training settings holds the race, the week and the tests. Both are the view v-profile (17 December 2026).
  var area = hash === "training" ? "training" : hash === "profile" ? "you" : null; if(area === "training") hash = "profile";
  if(VIEWS.indexOf(hash) < 0) hash = "overview";
  if(NEEDS_IN[hash] && !STATE.user && LIVE) hash = "signin";
  if(LIVE && STATE.profile && STATE.profile.status === "pending_consent" && ["register","privacy","terms"].indexOf(hash) < 0) hash = "register";
  // Until the five setup questions are answered, the first visit to My week in a visit shows the setup (8 December 2026).
  if(LIVE && hash === "week" && !STATE.admin && !STATE.setupSeen && isBasicProfile()){ hash = "setup"; push = true; }
  // The terms and privacy texts open in the same tab (8 December 2026); from the registration form they offer a way back to it.
  if(hash === "privacy" || hash === "terms"){ if(STATE.view === "register") STATE.legalFrom = "register"; else if(STATE.view !== "privacy" && STATE.view !== "terms") STATE.legalFrom = null; }
  document.querySelectorAll(".legalBack").forEach(function(b){ b.hidden = STATE.legalFrom !== "register"; });
  var sameProfile = hash === "profile" && STATE.view === "profile"; // moving between Profile and Training settings keeps what was typed
  if(area) STATE.area = area;
  var shown = hash === "profile" && STATE.area === "training" ? "training" : hash; STATE.shown = shown;
  STATE.view = hash; pageView(hash);
  // App shell (15 December 2026): on phones the signed in app pages show one small line in place of the site footer.
  document.documentElement.classList.toggle("appview", !!NEEDS_IN[hash]);
  document.documentElement.classList.toggle("onlp", hash === "overview"); // the closing block of the landing page continues into the footer
  setTitle();
  VIEWS.forEach(function(x){ $("v-" + x).classList.toggle("on", x === hash); });
  document.querySelectorAll("#tabs a, #apptabs a").forEach(function(a){ if(a.dataset.go === shown) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); });
  if(window.__closeMenu) window.__closeMenu();
  if(window.__tabsMore) window.__tabsMore();
  if(push !== false){ try{ history.replaceState(null, "", "#" + shown); }catch(e){} }
  if(!sameProfile) render(hash);
  syncLangLink();
  tocWatch();
}
document.addEventListener("click", function(e){
  var sc = e.target.closest("[data-scroll]");
  if(sc){ e.preventDefault(); var tg = $(sc.dataset.scroll), nav = $("pnav"); if(tg) window.scrollTo({ top: tg.getBoundingClientRect().top + window.pageYOffset - (nav ? nav.offsetHeight : 0), behavior:"smooth" }); return; }
  var a = e.target.closest("[data-go]"); if(!a) return;
  e.preventDefault(); go(a.dataset.go);
  window.scrollTo(0, 0);
  if(a.dataset.reveal) setTimeout(function(){ tocBuild(); tocReveal(a.dataset.reveal); }, 250); // a link can name the field it is about
});
/* front page: buttons that scroll to a part of the page */
document.addEventListener("click", function(e){ var a = e.target.closest && e.target.closest("[data-scroll]"); if(!a) return; var t = document.getElementById(a.getAttribute("data-scroll")); if(!t) return; e.preventDefault(); var nav = document.getElementById("pnav"); window.scrollTo({ top: t.getBoundingClientRect().top + window.pageYOffset - (nav ? nav.offsetHeight + 8 : 0), behavior: (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ? "auto" : "smooth" }); });
window.addEventListener("hashchange", function(){ var h = (location.hash || "").slice(1); if(h) go(h, false); });

function render(v){
  banner("");
  if(v === "register") setupRegister();
  if(v === "setup") renderSetup();
  if(v === "week") renderWeek();
  if(v === "raceplan") renderRacePlan();
  if(v === "coach") renderCoach();
  if(v === "connect") renderConnect();
  if(v === "profile") renderProfile();
  if(v === "membership") renderMembership();
  if(v === "admin") renderAdmin();
  if(v === "new") renderNew();
}

/* ---------- auth ---------- */
async function loadUser(){
  if(!sb){ setTabs(); return; }
  var s = await freshSession();
  STATE.user = s ? s.user : null; STATE.profile = null; STATE.admin = false;
  if(STATE.user){
    var p = await sb.from("profiles").select("*").eq("user_id", STATE.user.id).maybeSingle();
    if(p.error && /jwt|token|401|PGRST30/i.test((p.error.code || "") + " " + (p.error.message || ""))){
      // The saved sign-in has gone stale (seen in Chrome on iPhone after the tab sleeps). Refresh it once; if that fails, ask for a fresh sign-in.
      var rr = await sb.auth.refreshSession();
      if(rr.error || !rr.data.session){ await sb.auth.signOut().catch(function(){}); STATE.user = null; setTabs(); banner(t("eSession"), true); return; }
      p = await sb.from("profiles").select("*").eq("user_id", STATE.user.id).maybeSingle();
    }
    STATE.profile = p.data;
    var a = await sb.from("admins").select("user_id").eq("user_id", STATE.user.id).maybeSingle();
    STATE.admin = !!a.data;
    await pvApply(); inviteClaim();
    if(STATE.profile && STATE.profile.lang !== LANG && !/[?&]lang=/.test(location.search)){ /* keep the browser choice; profile language is used for emails */ }
  }
  setTabs();
}
// A password reset link arrives with #access_token=...&type=recovery. Remember it, so the first
// routing after sign-in shows the new password form instead of the overview.
var RECOVERY = /type=recovery/.test(location.hash);
function showReset(){ go("signin"); $("signForm").hidden = true; $("resetForm").hidden = false; }
if(sb) sb.auth.onAuthStateChange(function(ev){
  if(ev === "PASSWORD_RECOVERY"){ RECOVERY = true; showReset(); }
  if(ev === "SIGNED_IN" || ev === "SIGNED_OUT") loadUser().then(function(){
    if(ev === "SIGNED_IN" && SIGNUP_LINK && STATE.user) trackOnce("email_confirmed");
    if(STATE.profile && STATE.profile.status === "pending_consent") return go("register");
    if(ev === "SIGNED_IN" && (STATE.view === "signin" || STATE.view === "register")) return go(STATE.admin ? "admin" : isBasicProfile() ? "setup" : "week");
    if(STATE.view) render(STATE.view);
  });
});

/* register */
$("spForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("spErr"); ok("spOk", false);
  var ar = LANG === "ar";
  var row = { full_name:$("sp-name").value.trim(), email:$("sp-email").value.trim(), phone:$("sp-phone").value.trim(),
    sport:$("sp-sport").value, goal:$("sp-goal").value.trim() || null, experience:$("sp-exp").value.trim() || null,
    reason:$("sp-reason").value.trim(), lang:LANG, adult_confirmed:$("sp-adult").checked };
  if(row.full_name.length < 2) return err("spErr", t("eName"));
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return err("spErr", t("eEmail"));
  if(row.phone.replace(/\D/g,"").length < 6) return err("spErr", ar ? "يرجى كتابة رقم هاتف صحيح." : "Please enter a valid mobile number.");
  if(row.reason.length < 10) return err("spErr", ar ? "يرجى كتابة سطر أو سطرين عن سبب تقديمك." : "Please write a line or two on why you are applying.");
  if(!row.adult_confirmed) return err("spErr", ar ? "يرجى تأكيد أن عمرك 18 عاما أو أكثر." : "Please confirm that you are 18 or older.");
  if(!sb){ ok("spOk"); return; }
  var r = await sb.from("sponsorship_applications").insert(row);
  if(r.error) return err("spErr", ar ? "تعذر إرسال الطلب. يرجى المحاولة مرة أخرى." : "The application could not be sent. Please try again.");
  ok("spOk"); $("spForm").querySelectorAll("input,textarea").forEach(function(x){ if(x.type === "checkbox") x.checked = false; else x.value = ""; });
});

$("regForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("regErr"); ok("regOk", false);
  var n = $("r-name").value.trim(), m = $("r-email").value.trim(), p = $("r-pass").value, p2 = $("r-pass2").value, y = parseInt($("r-year").value, 10);
  var thisYear = new Date().getFullYear();
  if(n.length < 2) return err("regErr", t("eName"));
  if(COMPLETING()){
    if(!y || y < 1920) return err("regErr", t("eYear"));
    if(thisYear - y < 18 || !$("c-age").checked) return err("regErr", t("eAge"));
    if(!["c-terms","c-health","c-transfer","c-ai"].every(function(id){ return $(id).checked; })) return err("regErr", t("eConsent"));
    var cr = await sb.rpc("complete_registration", { p_name:n, p_country:$("r-country").value, p_birth_year:y, p_lang:LANG, p_version:CONFIG.consentVersion,
      p_consents:{ age:true, terms:true, medical:true, health_data:true, transfer:true, ai_processing:true } });
    if(cr.error) return err("regErr", /Adults only/.test(cr.error.message) ? t("eAge") : t("eNet") + " " + cr.error.message);
    trackOnce("register_submitted", "register");
    await loadUser(); await pvApply(); return go("week");
  }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return err("regErr", t("eEmail"));
  if(p.length < 10) return err("regErr", t("ePass"));
  if(p !== p2) return err("regErr", t("ePass2"));
  if(await pwLeaked(p)) return err("regErr", t("eLeaked"));
  if(!y || y < 1920) return err("regErr", t("eYear"));
  if(thisYear - y < 18 || !$("c-age").checked) return err("regErr", t("eAge"));
  var all = ["c-terms","c-health","c-transfer","c-ai"].every(function(id){ return $(id).checked; });
  if(!all) return err("regErr", t("eConsent"));
  if(!sb){ ok("regOk"); $("regOk").textContent = t("ePreview"); return; }
  var r = await sb.auth.signUp({ email:m, password:p, options:{ emailRedirectTo: location.origin + location.pathname,
    data:{ full_name:n, country:$("r-country").value, birth_year:String(y), lang:LANG, consent_version:CONFIG.consentVersion,
      consents:{ age:true, terms:true, medical:true, health_data:true, transfer:true, ai_processing:true }, preview: pvKept() || undefined,
      ref: refCode() || undefined, group: g4Code() || undefined } } }); // step T4: the inviter and the group link survive a confirmation opened in another browser
  if(r.error) return err("regErr", t("eNet") + " " + r.error.message);
  trackOnce("register_submitted", "register");
  window.__regEmail = m; $("regForm").reset(); $("regOk").textContent = t("regOk"); ok("regOk"); $("regResendBox").hidden = false;
});

["input","change"].forEach(function(evn){ $("regForm").addEventListener(evn, function(){ trackOnce("register_started", "register"); }); });

/* Leaked password check (21 December 2026). The browser hashes the password with SHA-1 and sends only the first
   5 characters of the hash to the Have I Been Pwned range service (k-anonymity), which returns every leaked hash that
   starts with them; the match is made here. The password and its full hash never leave the device. If the service
   cannot be reached, the password is accepted, so a sign-up never fails because of it. */
async function pwLeaked(p){
  try{
    var h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(p));
    var hex = Array.from(new Uint8Array(h)).map(function(b){ return b.toString(16).padStart(2, "0"); }).join("").toUpperCase();
    var ctl = new AbortController(); var tm = setTimeout(function(){ ctl.abort(); }, 5000);
    var r = await fetch("https://api.pwnedpasswords.com/range/" + hex.slice(0, 5), { headers:{ "Add-Padding":"true" }, signal:ctl.signal, referrerPolicy:"no-referrer", credentials:"omit" });
    clearTimeout(tm);
    if(!r.ok) return false;
    var rest = hex.slice(5), lines = (await r.text()).split("\n");
    for(var i = 0; i < lines.length; i++){ var x = lines[i].trim().split(":"); if(x[0] === rest && parseInt(x[1], 10) > 0) return true; }
    return false;
  }catch(e){ return false; }
}

/* sign in, reset */
$("signForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("signErr"); ok("signOk", false);
  if(!sb) return err("signErr", t("ePreview"));
  var r = await sb.auth.signInWithPassword({ email:$("s-email").value.trim(), password:$("s-pass").value });
  if(r.error){ if(/not confirmed/i.test(r.error.message || "") || r.error.code === "email_not_confirmed") return err("signErr", L("Your email address has not been confirmed yet. Open the confirmation link we sent you, or use Send it again below.", "لم يُؤكد بريدك الإلكتروني بعد. افتح رابط التأكيد الذي أرسلناه إليك، أو استخدم أعد إرسالها في الأسفل.")); return err("signErr", t("eSignin")); }
  await loadUser(); go(STATE.admin ? "admin" : "week");
});
$("forgotBtn").addEventListener("click", async function(){
  err("signErr"); var m = $("s-email").value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return err("signErr", t("eEmail"));
  if(!sb) return err("signErr", t("ePreview"));
  await sb.auth.resetPasswordForEmail(m, { redirectTo: location.origin + location.pathname });
  $("signOk").textContent = t("forgotSent"); ok("signOk");
});
$("resetForm").addEventListener("submit", async function(e){
  e.preventDefault(); var p = $("n-pass").value;
  if(p.length < 10) return err("resetErr", t("ePass"));
  if(await pwLeaked(p)) return err("resetErr", t("eLeaked"));
  var cur = (await sb.auth.getSession()).data.session;
  if(!cur && RECOVERY_TOKENS){ await sb.auth.setSession(RECOVERY_TOKENS); cur = (await sb.auth.getSession()).data.session; }
  if(!cur) return err("resetErr", t("eLinkOld"));
  var r = await sb.auth.updateUser({ password:p });
  if(r.error){
    var c = r.error.code || "";
    if(c === "same_password") return err("resetErr", t("eSamePass"));
    if(c === "weak_password") return err("resetErr", t("ePass") + " " + r.error.message);
    return err("resetErr", t("eNet") + " " + r.error.message);
  }
  RECOVERY = false; $("resetForm").hidden = true; $("signForm").hidden = false; banner(t("resetDone")); go("week");
});
$("outBtn").addEventListener("click", async function(){ if(sb) await sb.auth.signOut(); forgetNotices(); STATE.user = null; setTabs(); go("overview"); });

/* ---------- the plan preview of the landing page (step T2, 17 December 2026) ----------
   Four answers go to the function plan-preview, which builds a first week from the first week rules in code and returns it. Nothing is
   stored there. "Save this plan" is the only thing that keeps the answers: in this browser until registration, then with the new account,
   and pvApply writes them to the new profile at the first sign-in. No analytics event carries any of it. */
var PV_SAMPLE = {"start":"2026-12-18","week":[{"day":"2026-12-18","race":false,"sessions":[{"sport":"run","kind":"long","intensity":"easy","title_en":"Long run","title_ar":"جري طويل","minutes":70,"purpose_en":"The longest run of the week, at an easy effort, builds the endurance your race needs.","purpose_ar":"أطول جري في الأسبوع بجهد سهل، وهو يبني التحمل الذي يحتاجه سباقك."}]},{"day":"2026-12-19","race":false,"sessions":[]},{"day":"2026-12-20","race":false,"sessions":[{"sport":"run","kind":"easy","intensity":"easy","title_en":"Easy run","title_ar":"جري سهل","minutes":55,"purpose_en":"An easy run keeps your legs used to running and leaves you fresh for the next session.","purpose_ar":"جري سهل يبقي ساقيك معتادتين على الجري ويتركك مرتاحا للحصة التالية."}]},{"day":"2026-12-21","race":false,"sessions":[]},{"day":"2026-12-22","race":false,"sessions":[{"sport":"run","kind":"threshold","intensity":"hard","title_en":"Threshold run","title_ar":"جري عند العتبة","minutes":55,"purpose_en":"Three blocks of 6 minutes at a comfortably hard effort raise the pace you can hold. This is the one harder session of the week.","purpose_ar":"ثلاث فترات من ٦ دقائق بجهد صعب لكنه محتمل ترفع السرعة التي تستطيع الحفاظ عليها. وهذه هي الحصة الشاقة الوحيدة في الأسبوع."}]},{"day":"2026-12-23","race":false,"sessions":[]},{"day":"2026-12-24","race":false,"sessions":[]}],"notes":[]};
var PV = { dist:"half_marathon", hours:"3to5", days:["Fri","Sun","Tue"], date:"", data:PV_SAMPLE, asked:null, busy:false }; // asked: the answers the shown week was built from
var PV_HOURS = { lt3:2.5, "3to5":4, "5to8":6.5, gt8:9 };
var PV_DIST = { "5k":["5 km","٥ كم"], "10k":["10 km","١٠ كم"], half_marathon:["Half marathon","نصف ماراثون"], marathon:["Marathon","ماراثون"], sprint:["Sprint triathlon","ترايثلون سبرنت"], olympic:["Olympic triathlon","ترايثلون أولمبي"], "70.3":["70.3 triathlon","ترايثلون ٧٠٫٣"], ironman:["Full distance triathlon","ترايثلون بالمسافة الكاملة"] };
var PV_HTXT = { lt3:["under 3 hours a week","أقل من ٣ ساعات في الأسبوع"], "3to5":["3 to 5 hours a week","٣ إلى ٥ ساعات في الأسبوع"], "5to8":["5 to 8 hours a week","٥ إلى ٨ ساعات في الأسبوع"], gt8:["over 8 hours a week","أكثر من ٨ ساعات في الأسبوع"] };
// The first day of the week where the visitor is: Friday in the Gulf, as the rest of the site starts its day pickers, and the locale's own day elsewhere.
function pvFirst(){
  var wk = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], tz = "";
  try{ tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; }catch(e){}
  if(/^Asia\/(Bahrain|Riyadh|Kuwait|Qatar|Dubai|Muscat)$/.test(tz)) return "Fri";
  try{
    var l = new Intl.Locale(navigator.language || "en"), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo;
    if(w && w.firstDay) return wk[w.firstDay % 7];
  }catch(e){}
  return LANG === "ar" ? "Fri" : "Mon";
}
function pvOrder(){ var i = DAYS.indexOf("Sun"); return DAYS.slice(i).concat(DAYS.slice(0, i)); } // Sunday first, at Dr. Saqer's request of 17 December 2026; pvFirst still tells the preview which days are the weekend
function pvDayList(days){
  var n = pvOrder().filter(function(d){ return days.indexOf(d) > -1; }).map(function(d){ return t("dayShort")[d]; });
  return LANG === "ar" ? n.join(" و") : n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n.join("");
}
function pvSay(a){ // the answers in one line
  var r = PV_DIST[a.dist];
  return L(r[0] + (a.date ? " on " + fmtDate(a.date) : ", no race date yet") + ", training on " + pvDayList(a.days) + ", " + PV_HTXT[a.hours][0],
    r[1] + (a.date ? " في " + fmtDate(a.date) : "، دون تاريخ سباق بعد") + "، والتدريب أيام " + pvDayList(a.days) + "، " + PV_HTXT[a.hours][1]);
}
function pvPress(box, vals){ $(box).querySelectorAll(".pchip").forEach(function(b){ b.setAttribute("aria-pressed", vals.indexOf(b.dataset.v) > -1 ? "true" : "false"); }); }
function pvDraw(){
  if(!$("pvForm")) return;
  var dbox = $("pvDays"); dbox.innerHTML = "";
  pvOrder().forEach(function(d){ dbox.appendChild(el("button",{type:"button", cls:"pchip", "data-v":d, "aria-label":t("dayShort")[d], text:LANG === "ar" ? t("dayShort")[d].replace(/^ال/, "") : t("dayShort")[d]})); });
  pvPress("pvDist", [PV.dist]); pvPress("pvHours", [PV.hours]); pvPress("pvDays", PV.days);
  $("pvDate").min = addDays(todayStr(), 1);
  var a = PV.asked || { dist:"half_marathon", hours:"3to5", days:["Fri","Sun","Tue"], date:"" };
  /* The answers as tags, then the week as a strip of seven days, a short tally, one card per session and one line for the rest days.
     Tidied at Dr. Saqer's request of 22 December 2026. The sample week is shown Sunday first like My week; a real week runs from tomorrow. */
  var r = PV_DIST[a.dist], line = $("pvLine"); line.innerHTML = "";
  if(!PV.asked) line.appendChild(el("span",{cls:"pvtag sample", text:L("Sample week", "أسبوع نموذجي")}));
  [L(r[0], r[1]), a.date ? L("Race on ", "السباق في ") + fmtDate(a.date) : L("No race date yet", "دون تاريخ سباق بعد"), L("Training on ", "التدريب أيام ") + pvDayList(a.days), L(PV_HTXT[a.hours][0], PV_HTXT[a.hours][1])]
    .forEach(function(x){ line.appendChild(el("span",{cls:"pvtag", text:x})); });
  var nb = $("pvNotes"); nb.innerHTML = "";
  (PV.data.notes || []).forEach(function(n){ nb.appendChild(el("p",{cls:"pvn", text:L(n.en, n.ar)})); });
  var days = PV.data.week.slice();
  if(!PV.asked){ var ord = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]; days.sort(function(x, y){ return ord.indexOf(dowKey(x.day)) - ord.indexOf(dowKey(y.day)); }); }
  var longDay = function(s){ try{ return new Intl.DateTimeFormat(LANG === "ar" ? "ar" : "en-GB", { weekday:"long", timeZone:"UTC" }).format(new Date(s + "T00:00:00Z")); }catch(e){ return t("dayShort")[dowKey(s)]; } };
  var box = $("pvWeek"); box.innerHTML = "";
  var strip = el("div",{cls:"pvstrip", "aria-hidden":"true"}), mins = 0, n = 0, hard = 0, rest = [];
  days.forEach(function(d){
    var cell = el("div",{cls:"pvcell"}); cell.appendChild(el("span",{text:LANG === "ar" ? t("dayShort")[dowKey(d.day)].replace(/^ال/, "") : t("dayShort")[dowKey(d.day)]}));
    if(d.race) cell.appendChild(el("span",{cls:"pvrace", text:L("Race", "سباق")}));
    else if(d.sessions.length) d.sessions.forEach(function(s){ cell.appendChild(sportDot(s.sport)); });
    else { cell.appendChild(sportDot("rest")); cell.classList.add("off"); }
    strip.appendChild(cell);
  });
  box.appendChild(strip);
  days.forEach(function(d){ d.sessions.forEach(function(s){ n++; mins += s.minutes || 0; if(s.intensity === "hard") hard++; }); if(!d.race && !d.sessions.length) rest.push(t("dayShort")[dowKey(d.day)]); });
  var tot = el("div",{cls:"pvtot"});
  [[String(n), L(n === 1 ? "session" : "sessions", n === 1 ? "حصة" : "حصص")], [hm(mins), L("in total", "في المجموع")], [String(hard), L(hard === 1 ? "harder session" : "harder sessions", hard === 1 ? "حصة شاقة" : "حصص شاقة")]]
    .forEach(function(x){ tot.appendChild(el("div",{},[el("b",{text:x[0]}), el("span",{text:x[1]})])); });
  box.appendChild(tot);
  days.forEach(function(d){
    if(d.race){ box.appendChild(el("div",{cls:"pvcard"},[el("div",{cls:"pvwhen"},[sportDot("other"), el("span",{text:longDay(d.day) + (PV.asked ? sep() + fmtDate(d.day) : "")})]), el("b",{text:L("Race day", "يوم السباق")})])); return; }
    d.sessions.forEach(function(s){
      var head = el("div",{cls:"pvwhen"},[sportDot(s.sport), el("span",{text:longDay(d.day) + (PV.asked ? sep() + fmtDate(d.day) : "")}),
        el("span",{cls:"pvint " + (s.intensity === "hard" ? "hard" : "easy"), text:s.intensity === "hard" ? L("Harder", "شاقة") : L("Easy", "سهلة")})]);
      box.appendChild(el("div",{cls:"pvcard"},[head, el("div",{cls:"pvtitle"},[el("b",{text:L(s.title_en, s.title_ar)}), el("span",{cls:"pvdur", text:hm(s.minutes)})]), el("p",{text:L(s.purpose_en, s.purpose_ar)})]));
    });
  });
  if(rest.length) box.appendChild(el("p",{cls:"pvrestline"},[sportDot("rest"), el("span",{text:L("Rest days: ", "أيام الراحة: ") + (LANG === "ar" ? rest.join("، ") : rest.join(", "))})]));
  pvCarryDraw();
}
function pvErr(m){ err("pvErr", m); }
$("pvForm").addEventListener("click", function(e){
  var b = e.target.closest(".pchip"); if(!b) return;
  var box = b.closest("#pvDist, #pvHours, #pvDays").id, v = b.dataset.v; pvErr("");
  if(box === "pvDist"){ PV.dist = v; pvPress(box, [v]); }
  else if(box === "pvHours"){ PV.hours = v; pvPress(box, [v]); }
  else { var i = PV.days.indexOf(v); if(i > -1) PV.days.splice(i, 1); else PV.days.push(v); pvPress(box, PV.days); }
});
$("pvForm").addEventListener("submit", async function(e){
  e.preventDefault(); pvErr("");
  if(PV.busy) return;
  var date = $("pvDate").value;
  if($("pvDate").validity && $("pvDate").validity.badInput) return pvErr(L("Please finish the race date, or leave it empty.", "يرجى إكمال تاريخ السباق أو تركه فارغا."));
  if(PV.days.length < 3) return pvErr(L("Please choose at least three training days.", "يرجى اختيار ثلاثة أيام تدريب على الأقل."));
  if(date && date <= todayStr()) return pvErr(L("The race date must be in the future. Leave it empty if you have no date yet.", "يجب أن يكون تاريخ السباق في المستقبل. اتركه فارغا إن لم يكن لديك تاريخ بعد."));
  if(date && date > addDays(todayStr(), 1095)) return pvErr(L("Please choose a race date within the next three years.", "يرجى اختيار تاريخ سباق خلال السنوات الثلاث القادمة."));
  var ask = { dist:PV.dist, hours:PV.hours, days:DAYS.filter(function(d){ return PV.days.indexOf(d) > -1; }), date:date }, go1 = $("pvGo");
  PV.busy = true; go1.disabled = true;
  try{
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function(){ if(ctl) ctl.abort(); }, 15000);
    var r = await fetch(CONFIG.supabaseUrl + "/functions/v1/plan-preview", { method:"POST", headers:{ "Content-Type":"application/json" }, signal:ctl ? ctl.signal : undefined,
      body:JSON.stringify({ distance:ask.dist, date:ask.date || null, days:ask.days, hours:ask.hours, weekend:pvFirst() === "Fri" || pvFirst() === "Sat" ? "fri" : "sun" }) });
    clearTimeout(tm);
    var j = await r.json();
    if(r.status === 429){ var m = Math.max(1, Math.ceil((j.retry_after || 60) / 60)); return pvErr(m === 1 ? L("You have looked at many weeks in a short time. Please try again in a minute.", "اطلعت على أسابيع كثيرة في وقت قصير. يرجى المحاولة مرة أخرى بعد دقيقة.") : L("You have looked at many weeks in a short time. Please try again in about " + m + " minutes.", "اطلعت على أسابيع كثيرة في وقت قصير. يرجى المحاولة مرة أخرى بعد " + hm(m) + " تقريبا.")); }
    if(!r.ok || !j.week) throw new Error("preview");
    PV.data = j; PV.asked = ask; pvDraw();
    var h = $("pvH"), nav = $("pnav"), calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: $("pvRes").getBoundingClientRect().top + window.pageYOffset - (nav ? nav.offsetHeight : 0), behavior: calm ? "auto" : "smooth" });
    h.focus({ preventScroll:true });
  }catch(x){ pvErr(L("Your week could not be loaded. Check your connection and try again.", "تعذر تحميل أسبوعك. تحقق من اتصالك وحاول مرة أخرى.")); }
  finally{ PV.busy = false; go1.disabled = false; }
});
function pvValid(a){ return !!a && !!PV_DIST[a.dist] && !!PV_HOURS[a.hours] && Array.isArray(a.days) && a.days.length >= 3 && a.days.every(function(d){ return DAYS.indexOf(d) > -1; }) && (!a.date || /^\d{4}-\d{2}-\d{2}$/.test(a.date)); }
var PV_KEEP = null; // the copy for a browser that refuses storage
function pvKept(){
  var a = PV_KEEP; try{ a = JSON.parse(localStorage.getItem("am-preview") || "null") || a; }catch(e){}
  return pvValid(a) ? { dist:a.dist, hours:a.hours, days:a.days, date:a.date || "" } : null;
}
function pvForget(){ PV_KEEP = null; try{ localStorage.removeItem("am-preview"); }catch(e){} pvCarryDraw(); }
function pvCarryDraw(){
  var c = $("regPv"); if(!c) return;
  var a = pvKept(); c.hidden = !a; $("regPvText").textContent = a ? pvSay(a) + L(". They are saved to your profile when you register.", ". وتُحفظ في ملفك عند التسجيل.") : "";
}
$("pvSave").addEventListener("click", function(){
  // Before a week was shown, the answers standing in the form are kept.
  var dt = $("pvDate").value, form = { dist:PV.dist, hours:PV.hours, days:DAYS.filter(function(d){ return PV.days.indexOf(d) > -1; }), date:dt > todayStr() ? dt : "" };
  var a = PV.asked || form; if(!pvValid(a)){ pvErr(L("Please choose at least three training days.", "يرجى اختيار ثلاثة أيام تدريب على الأقل.")); $("pvDays").scrollIntoView({ block:"center" }); return; }
  PV_KEEP = a; try{ localStorage.setItem("am-preview", JSON.stringify(a)); }catch(e){}
  go("register"); window.scrollTo(0, 0);
});
$("regPvDrop").addEventListener("click", pvForget);
$("faqAll").addEventListener("click", function(){ $("faqList").querySelectorAll(".faq.more").forEach(function(x){ x.hidden = false; x.classList.remove("more"); }); this.hidden = true; });
// The first sign-in of a new athlete: the kept answers go into the profile while it has no race distance yet, then every copy is removed.
var PV_APPLYING = false;
async function pvApply(){
  if(!sb || !STATE.user || !STATE.profile || STATE.profile.status !== "active" || PV_APPLYING) return;
  var meta = (STATE.user.user_metadata || {}).preview, a = pvValid(meta) ? meta : pvKept();
  if(!a && !meta) return;
  PV_APPLYING = true;
  try{
    if(a && !STATE.profile.race_distance){
      var d = a.days, row = { race_distance:a.dist, race_date:a.date && a.date > todayStr() ? a.date : null, train_days:d, weekly_hours:PV_HOURS[a.hours],
        long_day: d.indexOf("Fri") > -1 ? "Fri" : d.indexOf("Sat") > -1 ? "Sat" : d[d.length - 1] };
      var r = await sb.from("profiles").update(row).eq("user_id", STATE.user.id);
      if(r.error) return; // the copies stay for the next visit
      Object.assign(STATE.profile, row); delete $("setupForm").dataset.filled; $("su-days").innerHTML = "";
    }
    pvForget();
    if(meta){ STATE.user.user_metadata.preview = null; await sb.auth.updateUser({ data:{ preview:null } }); }
  }catch(e){} finally{ PV_APPLYING = false; }
}

/* ---------- my week ---------- */
var SAMPLE = { week_index:6, phase:"build", weeks_to_race:8, race_name:"Ironman 70.3", race_date:addDays(todayStr(), 56),
  note_en:"Your check-ins show under six hours of sleep on two nights, so Wednesday's tempo ride was made easy. Next week is a recovery week.",
  note_ar:"تُظهر تسجيلاتك أقل من ست ساعات نوم في ليلتين، لذلك خُففت حصة الدراجة يوم الأربعاء. والأسبوع القادم أسبوع استشفاء." };
function sampleSessions(){
  var ws = weekStartOf(todayStr());
  return [
    {id:9001, day:ws, sport:"brick", intensity:"easy", title_en:"Long ride and short run", title_ar:"دراجة طويلة وجري قصير", minutes:215, steps:[{min:195,zone:2,label_en:"bike, easy",label_ar:"دراجة، سهل"},{min:20,zone:2,label_en:"run off the bike",label_ar:"جري بعد الدراجة"}]},
    {id:9002, day:addDays(ws,1), sport:"swim", intensity:"moderate", title_en:"Swim, race pace set", title_ar:"سباحة بإيقاع السباق", minutes:60, steps:[{min:15,zone:2,label_en:"warm up",label_ar:"إحماء"},{min:3,zone:3,repeat:8,label_en:"100 m at race pace",label_ar:"100 م بإيقاع السباق"},{min:15,zone:1,label_en:"easy",label_ar:"سهل"}]},
    {id:9003, day:addDays(ws,2), sport:"rest", intensity:"rest", title_en:"Rest", title_ar:"راحة", minutes:0, steps:[]},
    {id:9004, day:addDays(ws,3), sport:"rest", intensity:"rest", title_en:"Rest", title_ar:"راحة", minutes:0, steps:[]},
    {id:9005, day:addDays(ws,4), sport:"run", intensity:"hard", title_en:"Threshold intervals", title_ar:"فترات عند العتبة", minutes:55, steps:[{min:15,zone:2,label_en:"easy with strides",label_ar:"جري سهل مع تسارعات قصيرة"},{min:6,zone:4,repeat:4,label_en:"threshold, 2 min easy between",label_ar:"عند العتبة، دقيقتان سهلتان بينها"},{min:10,zone:1,label_en:"easy",label_ar:"سهل"}]},
    {id:9006, day:addDays(ws,5), sport:"bike", intensity:"easy", title_en:"Easy ride", title_ar:"دراجة بإيقاع سهل", minutes:60, steps:[{min:60,zone:2,label_en:"easy",label_ar:"سهل"}], downgraded_reason:"sleep_floor"},
    {id:9007, day:addDays(ws,6), sport:"run", intensity:"easy", title_en:"Easy run", title_ar:"جري سهل", minutes:45, steps:[{min:45,zone:2,label_en:"easy",label_ar:"سهل"}]}
  ];
}
function stepText(s, km, inRound){
  // Arabic minutes follow the same number agreement as hm() (audit of 10 December 2026): ١٠ دقائق, not ١٠ دقيقة.
  // A step of a distance session shows its kilometers (1 January 2027).
  return (!inRound && s.repeat && s.repeat > 1 ? s.repeat + " × " : "") + (km ? km + L(" km", " كم") : LANG === "ar" ? hm(s.min) : s.min + " " + t("min")) + sep() + t("zone") + " " + s.zone + ": " + (LANG === "ar" ? s.label_ar : s.label_en);
}
// The kilometers of each step of a distance session, and the steps that alternate in rounds (1 January 2027). The same rules as amKm and
// amBlocks in daily, resend-week, evening-check, coach-chat, coach-nudge and calendar-feed, so the page and the watch say the same.
function stepKms(s){
  var total = Number(s.distance_km), st = s.steps || []; if(!(total > 0) || ["run", "bike", "swim"].indexOf(s.sport) < 0 || !st.length) return null;
  function rep(x){ return x.repeat > 1 ? x.repeat : 1; } function r2(x){ return Math.round(x * 100) / 100; }
  if(st.length === 1) return [r2(total / rep(st[0]))];
  var own = st.every(function(x){ return Number(x.km) > 0; });
  var km = st.map(function(x){ return own ? Number(x.km) : Number((String(x.label_en || "").match(/(\d+(?:\.\d+)?)\s*km\b/i) || [])[1] || 0); });
  if(km.some(function(x){ return !(x > 0); })) return null;
  var sum = km.reduce(function(p, x, i){ return p + x * rep(st[i]); }, 0);
  if(own) return km.map(function(x){ return r2(x * total / sum); });
  return Math.abs(sum - total) <= total * .03 ? km : null;
}
function stepBlocks(st){
  function rep(x){ return x.repeat > 1 ? x.repeat : 1; }
  var out = [], i = 0;
  while(i < st.length){
    var j = i + 1, idx = [], n; while(rep(st[i]) > 1 && j < st.length && rep(st[j]) === rep(st[i])) j++;
    for(n = i; n < j; n++) idx.push(n);
    var pairs = idx.length >= 4 && idx.length % 2 === 0 && idx.every(function(k, m){ return m % 2 || st[k].zone > st[k + 1].zone; });
    if(pairs) for(n = 0; n < idx.length; n += 2) out.push({ rep:rep(st[i]), idx:[idx[n], idx[n + 1]] }); else out.push({ rep:rep(st[i]), idx:idx });
    i = j;
  }
  return out;
}
function stepList(s){
  var st = s.steps || [], kms = stepKms(s), ol = el("ol");
  // A pace named in the step is its target, so the pace of the zone is not shown beside it.
  function one(i, inRound){ return el("li",{text:stepText(st[i], kms && kms[i], inRound) + zoneHint(s.sport, st[i].zone, /\d:\d\d/.test(st[i].label_en || ""))}); }
  stepBlocks(st).forEach(function(b){
    if(b.idx.length === 1){ ol.appendChild(one(b.idx[0])); return; }
    var sub = el("ul",{cls:"rounds"}); b.idx.forEach(function(i){ sub.appendChild(one(i, true)); });
    ol.appendChild(el("li",{},[el("span",{text:L(b.rep + " rounds of:", (b.rep === 2 ? "جولتان" : b.rep > 10 ? b.rep + " جولة" : b.rep + " جولات") + "، في كل جولة:")}), sub]));
  });
  return ol;
}
function sessionBlurb(s){
  if(s.sport === "rest" || !s.minutes) return t("rest");
  return hm(s.minutes);
}
/* ---------- the game layer, step G1 (10 December 2026) ----------
   Rules approved by Dr. Saqer AlKhalifa on 9 December 2026: following the plan is rewarded and exceeding it never is; weeks run
   Friday to Thursday with no daily streak; nothing is taken away and no message is sent about a missed session; the whole layer
   hides with one switch on the Profile page. A session is kept when the athlete tapped Done or a workout of the same sport arrived
   from a device that day; a rest day is kept once it has passed; a week is kept at four in five planned sessions, rounded down
   and never below one. */
var DONE = {};          // session id -> {source, created_at} from session_done
var WEEKCTX = null;     // {sessions, workouts:[{day, sport, id}], notes:{workout id: note}, ws, today}
var COACH_LINES = {
  en: [
    "That session added another steady layer to your aerobic base.",
    "Your heart and muscles adapt in the hours after a session like this one.",
    "That session moved your plan forward exactly as it was written.",
    "Doing the session as planned is what lets next week build on this one.",
    "That work now becomes fitness while you rest and sleep tonight.",
    "Your body has a little more practice at the effort your race will ask for.",
    "That session kept your training consistent, which matters more than any single day.",
    "You gave your body the stimulus it needed today and nothing more.",
    "Sessions like this one are how endurance is built over the weeks of a plan.",
    "That session counts in full, whether it felt easy or hard.",
    "Your plan can now set the coming days using what you did today.",
    "That session strengthened the habits your race preparation depends on."
  ],
  ar: [
    "أضافت هذه الحصة طبقة ثابتة أخرى إلى قاعدتك الهوائية.",
    "يتكيف قلبك وعضلاتك في الساعات التي تلي حصة كهذه.",
    "تقدمت خطتك بهذه الحصة كما كُتبت تماما.",
    "أداء الحصة كما خُطط لها هو ما يتيح للأسبوع القادم أن يبني على هذا الأسبوع.",
    "يتحول هذا الجهد إلى لياقة وأنت ترتاح وتنام الليلة.",
    "صار لجسمك قدر أكبر من التمرس على الجهد الذي سيطلبه منك سباقك.",
    "حافظت هذه الحصة على انتظام تدريبك، وهو أهم من أي يوم بمفرده.",
    "منحت جسمك اليوم الحافز الذي يحتاجه دون زيادة.",
    "بحصص كهذه تُبنى قدرة التحمل على مدى أسابيع الخطة.",
    "تُحسب هذه الحصة كاملة، سواء بدت سهلة أو صعبة.",
    "يمكن لخطتك الآن أن تضبط الأيام القادمة بناء على ما أنجزته اليوم.",
    "عززت هذه الحصة العادات التي يعتمد عليها استعدادك للسباق."
  ]
};
function marksOn(){ return !!CONFIG.g1 && (!STATE.profile || STATE.profile.progress_marks !== false); }
function trackLang(ev){ try{ if(window.amTrack) window.amTrack(ev, ""); else (window.amQ = window.amQ || []).push([ev, ""]); }catch(e){} } // language is the only property
function bahrainDay(isoTs){ return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bahrain",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(isoTs)); }
function sportKey(sp){ return sp === "swim" || sp === "bike" || sp === "run" ? sp : sp === "rest" ? "rest" : "other"; }
function sportDot(sp){ return el("span",{cls:"dot " + sportKey(sp), "aria-hidden":"true"}); }
function sportWord(sp){ var w = {swim:L("Swim","سباحة"), bike:L("Bike","دراجة"), run:L("Run","جري"), brick:L("Bike and run","دراجة وجري"), strength:L("Strength","قوة"), rest:t("rest")}; return w[sp] || L("Other","رياضة أخرى"); }
function sportMatch(ss, ws){ return ss === "brick" ? (ws === "bike" || ws === "run") : ss === ws; }
function isWork(s){ return s.sport !== "rest" && (s.minutes || 0) > 0; }
// The workout from the watch that keeps a session (the same rule as sessionDone in progress-marks, 1 January 2027): at least five minutes,
// or a quarter of a shorter session, and with two sessions of one sport on a day the second one needs a second workout.
function dayPeers(s){ return ((WEEKCTX && (WEEKCTX.view ? WEEKCTX.view.sessions : WEEKCTX.sessions)) || []).filter(function(x){ return x.day === s.day && isWork(x) && x.sport === s.sport; }).sort(function(a, b){ return a.id - b.id; }); }
function deviceWorkout(s){
  if(!WEEKCTX) return null;
  var need = Math.min(300, (s.minutes || 0) * 15), ws = WEEKCTX.workouts.filter(function(w){ return w.day === s.day && sportMatch(s.sport, w.sport) && (WEEKCTX.sample || w.secs == null || w.secs >= need); }).sort(function(a, b){ return (a.t || 0) - (b.t || 0); });
  return ws[Math.max(0, dayPeers(s).map(function(x){ return x.id; }).indexOf(s.id))] || null;
}
function isKept(s){ return !!DONE[s.id] || !!deviceWorkout(s); }
function weekTally(sessions){
  var work = sessions.filter(isWork), kept = work.filter(isKept).length, need = Math.max(1, Math.floor(work.length * 4 / 5));
  return { total:work.length, kept:kept, need:need, weekKept: work.length > 0 && kept >= need };
}
function dayKept(sessions, day, today){
  var work = sessions.filter(function(s){ return s.day === day && isWork(s); });
  return work.length ? work.every(isKept) : day < today; // a rest day is kept once the day has passed
}
function coachLine(s, weekNowKept, firstBadge){
  var base = COACH_LINES[LANG === "ar" ? "ar" : "en"][Number(s.id) % 12];
  // Step G2: when the tap earns the first badge, the same line says so, in at most two sentences.
  if(firstBadge && weekNowKept) return base + " " + L("With this session, this week is kept, and you earned your first badge.", "بهذه الحصة صار هذا الأسبوع مكتملا، ونلت شارتك الأولى.");
  if(firstBadge) return base + " " + L("This first session kept earns your first badge.", "هذه أول حصة تكملها، وبها تنال شارتك الأولى.");
  if(weekNowKept) return base + " " + L("With this session, this week is kept.", "بهذه الحصة صار هذا الأسبوع مكتملا.");
  var pur = LANG === "ar" ? s.purpose_ar : s.purpose_en;
  return pur ? base + " " + String(pur).trim() : base;
}
var WATCH = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 5V2.5h5V5M7.5 15v2.5h5V15M10 7.6V10l1.6 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M5.8 10.4l2.7 2.7 5.7-6" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/* The week star: the site's eight pointed star. Seven points are the days of the training week, the eighth is the week.
   The changeover week of 1 to 8 January 2027 has eight days, so its seventh point stands for Thursday 7 and Friday 8 together. */
function starSvg(lit, count, total, flash){
  var R = 76, r = 58, dir = LANG === "ar" ? -1 : 1;
  function P(rad, deg){ var a = deg * Math.PI / 180; return (rad * Math.cos(a)).toFixed(1) + "," + (rad * Math.sin(a)).toFixed(1); }
  var cnt = L(count + " of " + total, count + " من " + total);
  var s = '<svg viewBox="-80 -80 160 160" role="img" aria-label="' + L(count + " of " + total + " sessions kept this week", count + " من " + total + " حصص مكتملة هذا الأسبوع") + '">';
  for(var k = 0; k < 8; k++){
    var a = dir * k * 45 - 90;
    var on = !!lit[k], start = on && flash === k;
    s += '<polygon class="pt" data-k="' + k + '" points="0,0 ' + P(r, a - 22.5) + ' ' + P(R, a) + ' ' + P(r, a + 22.5) + '" fill="' + (on && !start ? "#E2A93B" : "#1C2C45") + '" stroke="#E2A93B" stroke-width="1.6" stroke-linejoin="round"/>';
  }
  s += '<circle r="45" fill="#0F1B2D" stroke="#E2A93B" stroke-width="1.6"/>';
  s += '<text x="0" y="9" text-anchor="middle" font-family="Readex Pro, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF">' + cnt + '</text></svg>';
  return s;
}
function drawStar(flashDay){
  var box = $("wkStar"); if(!box) return;
  if(!marksOn() || !WEEKCTX || !WEEKCTX.sessions.length){ box.hidden = true; box.innerHTML = ""; return; }
  var ss = WEEKCTX.sessions, tally = weekTally(ss), lit = [];
  for(var i = 0; i < 7; i++) lit.push(dayKept(ss, addDays(WEEKCTX.ws, i), WEEKCTX.today));
  if(weekEndOf(WEEKCTX.ws) > addDays(WEEKCTX.ws, 6)) lit[6] = lit[6] && dayKept(ss, addDays(WEEKCTX.ws, 7), WEEKCTX.today);
  lit.push(tally.weekKept);
  var flash = flashDay == null ? null : flashDay;
  box.innerHTML = starSvg(lit, tally.kept, tally.total, flash);
  box.appendChild(el("p",{cls:"wsline", text: !tally.total ? L("This week has no planned sessions to keep.", "لا توجد في هذا الأسبوع حصص مخطط لها.") : tally.weekKept ? L("This week is kept.", "هذا الأسبوع مكتمل.") : L("A week is kept when four in five of its planned sessions are done.", "يكتمل الأسبوع عندما تُنجز أربع من كل خمس حصص مخطط لها.")}));
  if(tally.weekKept && flashDay != null) drawPushAsk(); // the push request may show once, at the moment a week is first kept
  if(g2On() && PROG && PROG.weeks_in_row > 0) box.appendChild(el("p",{cls:"wsline", text:L("Weeks in a row: " + PROG.weeks_in_row, "أسابيع متتالية: " + arD(PROG.weeks_in_row))}));
  box.hidden = false;
  if(flash != null){ // the one animation of the layer: the point lights; skipped when the device asks for reduced motion
    var pt = box.querySelector('.pt[data-k="' + flash + '"]');
    if(pt) requestAnimationFrame(function(){ requestAnimationFrame(function(){ pt.setAttribute("fill", "#E2A93B"); }); });
  }
}
/* Done, with an optional effort rating, an undo on the same day, and a plain tick when the marks are switched off. */
/* Time zones (audit 1, finding 7): the database allows a tap up to one day ahead of the Bahrain date, so an athlete east of Bahrain
   can mark the session of their own day; the button follows the device's own date within that limit. Undo lasts 24 hours. */
function localDayStr(){ try{ return new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()); }catch(e){ return todayStr(); } }
function lastDoneDay(){ var lim = addDays(todayStr(), 1), loc = localDayStr(); return loc < lim ? loc : lim; }
function wkWhat(wx){ var c = ""; try{ c = new Intl.DateTimeFormat("en-GB",{ timeZone:"Asia/Bahrain", hour:"2-digit", minute:"2-digit" }).format(new Date(wx.t)); }catch(e){} return arD(c) + sep() + ((wx.secs || 0) < 60 ? L("under a minute", "أقل من دقيقة") : hm(wx.minutes)); }
function doneControl(s, onDark){
  var wrap = el("div",{cls:"donerow"}), today = todayStr();
  if(!isWork(s) || s.day > lastDoneDay() || !s.id) return wrap;
  var d = DONE[s.id], dev = !d && deviceWorkout(s);
  if(d || dev){
    var tk = el("span",{cls:"donetick"}); tk.innerHTML = TICK; tk.appendChild(el("span",{text: dev || (d && d.source === "device") ? L("Done, from your watch", "تم، من ساعتك") : L("Done", "تم")})); wrap.appendChild(tk);
    if(d && d.source === "tap" && Date.now() - Date.parse(d.created_at) < 864e5){
      var u = el("button",{cls:"linkbtn undo", type:"button", text:L("Undo", "تراجع")});
      u.addEventListener("click", function(){ undoDone(s); }); wrap.appendChild(u);
    }
    if(sb && STATE.user) wrap.appendChild(effortControl(s));
    // 24 December 2026, after Dr. Saqer tapped a notification and could not find its text: the coach's line that the notification
    // carries is shown on every kept session, also one kept by the watch, and each workout from the watch opens in full from here.
    var cl = s._line || COACH_LINES[LANG === "ar" ? "ar" : "en"][Number(s.id) % 12];
    if(cl && marksOn()) wrap.appendChild(el("p",{cls:"coachline", text:L("From your coach: ", "من مدربك: ") + cl}));
    if(WEEKCTX && !WEEKCTX.sample) WEEKCTX.workouts.filter(function(w){ return w.day === s.day && sportMatch(s.sport, w.sport); }).forEach(function(wx, i, all){
      var fb = el("button",{type:"button", cls:"btn ghost small wsfull", text:L("Open the full workout", "افتح التمرين كاملا") + (all.length > 1 ? sep() + wkWhat(wx) : "")});
      fb.addEventListener("click", function(){ openWorkout({ id:wx.id, sport:wx.sport, started_at:new Date(wx.t).toISOString(), duration_s:wx.secs, distance_m:wx.km ? wx.km * 1000 : 0 }, null, { ids:wx.ids || [wx.id], after:function(){ renderWeek(); } }); });
      // 28 December 2026, at Dr. Saqer's request: a workout recorded by mistake is deleted from the session itself, on My week.
      wrap.appendChild(sb && STATE.user ? removeControl(wx.ids || [wx.id], function(){ renderWeek(); }, fb) : fb);
    });
    return wrap;
  }
  var b = el("button",{cls:"btn small donebtn" + (onDark ? " gold" : ""), type:"button", text:L("Done", "تم")});
  b.addEventListener("click", function(){ markDone(s, b); });
  wrap.appendChild(b);
  return wrap;
}
/* The effort rating (20 December 2026, after Dr. Saqer said it did not save): the rating did save, but the page gave no sign.
   A saved rating now reads as one line, "Effort 5 of 10, saved", with Change beside it; the list opens only to choose. A change
   updates the session's rating in place instead of adding a row. Every copy of the session on the page (today's block and the
   week list) shows the same rating after a save. */
function effortWord(n){ return n <= 2 ? L("very easy", "سهلة جدا") : n <= 4 ? L("easy", "سهلة") : n <= 6 ? L("moderate", "متوسطة") : n <= 8 ? L("hard", "شاقة") : L("very hard", "شاقة جدا"); }
function effortControl(s){
  var box = el("div",{cls:"effort", "data-sid":String(s.id)});
  function shown(){
    box.innerHTML = "";
    var v = FEEDBACK[s.id];
    if(v){
      box.appendChild(el("span",{cls:"effsaved", text:L("Effort " + v + " of 10, " + effortWord(v) + ", saved", "الجهد " + arD(v) + " من " + arD(10) + "، " + effortWord(v) + "، تم الحفظ")}));
      var c = el("button",{cls:"linkbtn", type:"button", text:L("Change", "تغيير")});
      c.addEventListener("click", choose); box.appendChild(c);
    } else choose(true);
  }
  function choose(first){
    box.innerHTML = "";
    var lab = el("label",{cls:"efflab", text:L("How hard did it feel? (optional)", "ما مدى صعوبة الحصة؟ (اختياري)")});
    var r = el("select",{cls:"sel mini", "aria-label":L("How hard it felt, 1 to 10", "مدى صعوبة الحصة من 1 إلى 10")});
    r.appendChild(el("option",{value:"", text:L("Choose 1 to 10", "اختر من 1 إلى 10")}));
    for(var i = 1; i <= 10; i++) r.appendChild(el("option",{value:String(i), text:(LANG === "ar" ? arD(i) : String(i)) + ", " + effortWord(i)}));
    if(FEEDBACK[s.id]) r.value = String(FEEDBACK[s.id]);
    r.addEventListener("change", async function(){
      if(!r.value) return;
      var n = Number(r.value); r.disabled = true;
      var res = FEEDBACK[s.id]
        ? await sb.from("session_feedback").update({ rpe:n }).eq("user_id", STATE.user.id).eq("session_id", s.id)
        : await sb.from("session_feedback").insert({ user_id:STATE.user.id, session_id:s.id, day:s.day, rpe:n });
      r.disabled = false;
      if(res.error){ banner(t("eNet"), true); return; }
      FEEDBACK[s.id] = n;
      document.querySelectorAll('.effort[data-sid="' + s.id + '"]').forEach(function(b){ if(b !== box && b._shown) b._shown(); });
      shown();
    });
    lab.appendChild(r); box.appendChild(lab);
    if(first !== true && FEEDBACK[s.id]){ var k = el("button",{cls:"linkbtn", type:"button", text:L("Keep " + FEEDBACK[s.id], "إبقاء " + arD(FEEDBACK[s.id]))}); k.addEventListener("click", shown); box.appendChild(k); }
  }
  box._shown = shown; shown();
  return box;
}
async function markDone(s, btn){
  if(btn) btn.disabled = true;
  var before = WEEKCTX ? weekTally(WEEKCTX.sessions).weekKept : false;
  var firstBadge = g2On() && !!PROG && !hasBadge("first_session") && !Object.keys(DONE).length && !(WEEKCTX && WEEKCTX.workouts.length);
  if(sb && STATE.user){
    var res = await sb.from("session_done").insert({ user_id:STATE.user.id, session_id:s.id, day:s.day, source:"tap" }).select("created_at").maybeSingle();
    if(res.error){ if(btn) btn.disabled = false; banner(t("eNet"), true); return; }
    DONE[s.id] = { source:"tap", created_at:(res.data && res.data.created_at) || new Date().toISOString() };
  } else DONE[s.id] = { source:"tap", created_at:new Date().toISOString() }; // the preview keeps the tap in memory only
  var after = WEEKCTX ? weekTally(WEEKCTX.sessions).weekKept : false;
  s._line = coachLine(s, after && !before, firstBadge);
  if(firstBadge && PROG){ PROG.badges = (PROG.badges || []).concat([{kind:"first_session", earned_at:todayStr()}]); } if(!sb) SAMPLE_LINES[s.id] = s._line;
  trackLang("session_done"); if(after && !before) trackLang("week_kept");
  var dayIdx = WEEKCTX ? Math.round((Date.parse(s.day) - Date.parse(WEEKCTX.ws)) / 864e5) : null;
  var lightDay = WEEKCTX && dayKept(WEEKCTX.sessions, s.day, WEEKCTX.today) ? dayIdx : null;
  redrawWeek(after && !before ? 7 : lightDay);
}
async function undoDone(s){
  if(sb && STATE.user){
    var res = await sb.from("session_done").delete().eq("user_id", STATE.user.id).eq("session_id", s.id).eq("source", "tap");
    if(res.error){ banner(t("eNet"), true); return; }
  }
  delete DONE[s.id]; delete SAMPLE_LINES[s.id]; s._line = null; redrawWeek(null);
}
/* A tapped notification about a session kept today (24 December 2026): the service worker opens My week with ?open=today, and
   today's kept sessions are opened and brought into view, so the coach's line from the notification is on the screen. */
function openFromNotice(){
  // When the app comes back to the front it renews the sign-in and draws My week a second time, which closed the row again (found on
  // 2 January 2027). So the request holds for 15 seconds, and every redraw in that time opens the row again.
  if(/[?&]open=today/.test(location.hash)){ NOTICE.row = Date.now() + 15000; try{ history.replaceState(history.state, "", location.pathname + location.search + "#week"); }catch(e){} }
  if(!(NOTICE.row > Date.now())) return;
  var rows = document.querySelectorAll("#weekGrid .wday.today details.wrow"), first = null;
  rows.forEach(function(r){ if(r.querySelector(".donetick")){ r.open = true; first = first || r; } });
  if(first) setTimeout(function(){ try{ first.scrollIntoView({ block:"center" }); }catch(e){} }, 60);
}
/* The whole text of a notification (2 January 2027). A phone cuts a long notification, and the Home Screen app does not always open at
   the address in it, so the service worker keeps the text on the device and it is shown here whatever page opens. A tapped one
   always shows. One that was not tapped shows once when the app is opened within 12 hours, except a coach message, which is in the chat. */
var NOTICE = { busy:false, shown:0, row:0 };
async function readNotice(){
  if(!window.caches || !STATE.user || NOTICE.busy || document.visibilityState === "hidden") return;
  NOTICE.busy = true;
  try{
    var c = await caches.open("am-notice"), get = async function(k){ var r = await c.match("/am-notice/" + k); return r ? await r.json() : null; };
    var tap = await get("tapped"), last = await get("last"), n = null;
    if(tap){ await c.delete("/am-notice/tapped"); if(last && last.id === tap.id) await c.delete("/am-notice/last"); if(tap.id !== NOTICE.shown) n = tap; }
    else if(last && Date.now() - last.id > 12 * 3600000) await c.delete("/am-notice/last");
    else if(last && !/#coach/.test(last.url)){ await c.delete("/am-notice/last"); if(last.id !== NOTICE.shown) n = last; }
    if(n && n.body){ NOTICE.shown = n.id; showNotice(n); }
  }catch(e){}
  NOTICE.busy = false;
}
function showNotice(n){
  var old = $("noticeBox"); if(old) old.remove();
  var when = new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-arab" : "en-US",{weekday:"long", hour:"numeric", minute:"2-digit"}).format(new Date(n.id));
  var close = el("button",{cls:"btn", type:"button", text:L("Close", "إغلاق")});
  var box = el("dialog",{id:"noticeBox", "aria-labelledby":"noticeH"},[el("h3",{id:"noticeH", dir:"auto", text:n.title}), el("p",{cls:"note", text:when}), el("p",{cls:"nbody", dir:"auto", text:n.body}), close]);
  box.style.cssText = "margin:auto;border:0;border-radius:16px;padding:24px 22px;width:min(440px,calc(100vw - 40px));max-height:80vh;overflow:auto;background:#fff;color:#1B2430;box-shadow:0 18px 50px rgba(15,27,45,.35)";
  box.querySelector(".nbody").style.cssText = "font-size:18px;line-height:1.6;margin:10px 0 20px;white-space:pre-wrap";
  box.querySelector("h3").style.margin = "0 0 4px";
  close.addEventListener("click", function(){ if(box.close) box.close(); box.remove(); });
  box.addEventListener("click", function(e){ if(e.target === box){ if(box.close) box.close(); box.remove(); } });
  document.body.appendChild(box);
  if(box.showModal) box.showModal(); else { box.setAttribute("open", ""); box.style.cssText += ";position:fixed;inset:20% 0 auto;margin:auto;z-index:999"; }
  close.focus();
}
function forgetNotices(){ try{ if(window.caches) caches.delete("am-notice"); }catch(e){} }
// The text can arrive a moment after the page opens, and the sign-in takes a moment too, so the check is repeated.
function watchNotice(){ [200, 1500, 4000, 9000, 20000].forEach(function(ms){ setTimeout(readNotice, ms); }); }
watchNotice();
document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") watchNotice(); });
window.addEventListener("pageshow", function(e){ if(e.persisted) watchNotice(); });
if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function(e){ if(e.data && e.data.amNotice) readNotice(); });
if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function(e){
  var u = e.data && e.data.amOpen, h = u ? String(u).split("#")[1] : ""; if(!h) return;
  if(location.hash.slice(1) === h) go(h, false); else location.hash = h;
});
function redrawWeek(flash){ if(!WEEKCTX) return; drawWeek(WEEKCTX.sessions, WEEKCTX.meta); drawStar(flash); }
function dotKey(){
  var k = $("dotKey"); if(!k) return; k.innerHTML = "";
  [["swim",L("Swim","سباحة")],["bike",L("Bike","دراجة")],["run",L("Run","جري")],["other",L("Strength and other","قوة وغيرها")],["rest",L("Rest","راحة")]].forEach(function(x){ k.appendChild(el("span",{},[sportDot(x[0]), document.createTextNode(x[1])])); });
  k.hidden = false;
}
/* The week list (audit of 10 December 2026): one line per session with the sport dot, the day, the title with its duration and
   the state at the far side. The purpose, the intensity, Done with its effort rating and the actions open when the row is tapped.
   Today's row starts closed too, because the top block already shows today. A kept session shows its tick and loses the actions. */
// How a session done with a watch compares with its plan, by time: within 20 percent is as planned, within 50 percent is
// somewhat different, and beyond that very different (the bands TrainingPeaks uses). A session not done gets no mark (rule 9).
function planFit(s, day){
  if(!WEEKCTX || WEEKCTX.sample || !s.minutes) return null;
  var ws = (WEEKCTX.workouts || []).filter(function(w){ return w.day === day && sportMatch(s.sport, w.sport); }); if(!ws.length) return null;
  // Two planned sessions of one sport on a day: each is compared with its own workout, in the order they were planned and recorded.
  var peers = dayPeers(s);
  if(peers.length > 1){
    if(peers.length !== ws.length) return null;
    ws = ws.slice().sort(function(a, b){ return (a.t || 0) - (b.t || 0); }); ws = [ws[Math.max(0, peers.map(function(x){ return x.id; }).indexOf(s.id))]];
  }
  var done = ws.reduce(function(a, w){ return a + (w.minutes || 0); }, 0); if(!done) return null;
  // A session planned by distance is compared by distance (1 January 2027).
  var km = s.distance_km ? ws.reduce(function(a, w){ return a + (w.km || 0); }, 0) : 0;
  var r = km > 0 ? km / Number(s.distance_km) : done / s.minutes, k = r >= .8 && r <= 1.2 ? "Ok" : r >= .5 && r <= 1.5 ? "Near" : "Far";
  return { key:k, color:{Ok:"#2E6B47", Near:"#A67C00", Far:"#B5532F"}[k], text:t("fit" + k), done:done, km:km };
}
// The mark differs in shape as well as color: a filled square (as planned), an open square (somewhat different), a diamond (very different).
function fitMark(pf){
  var base = "display:inline-block;width:10px;height:10px;box-sizing:border-box;flex:0 0 auto;";
  if(pf.key === "Ok") return base + "border-radius:2px;background:" + pf.color;
  if(pf.key === "Near") return base + "border-radius:2px;border:2.5px solid " + pf.color;
  return base + "transform:rotate(45deg);background:" + pf.color;
}
function rowState(s, day, today){
  if(!isWork(s)) return {cls:"rest", text:t("rest")};
  var d = DONE[s.id], dev = !d && deviceWorkout(s);
  if(dev || (d && d.source === "device")) return {cls:"done", text:L("Done", "تم"), watch:true}; // the full words stay inside the opened row
  if(d) return {cls:"done", text:L("Done", "تم")};
  if(day === today) return {cls:"", text:t("todayL")};
  if(day === addDays(today, 1)) return {cls:"", text:L("Tomorrow", "غدا")};
  if(day > today) return {cls:"", text:L("Planned", "مخططة")};
  return {cls:"", text:""}; // a past session that was not marked: no word about it, only the row to open
}
// Tidy My week (17 December 2026): a duration never breaks across two lines, and a long race name shows up to its first comma or bracket.
function durSpan(min){ return el("span",{cls:"nb", text:hm(min)}); }
function durList(min){ return el("span",{cls:"nb", text:hm(min).replace(/ h 00$/, " h")}); } // in the week list a whole hour reads "1 h"
function shortRace(n){ var s = String(n || "").split(/[,(،]/)[0].trim(); return s || n; }
// Week calendar (17 December 2026): the day name over the date in each row, and a strip of seven day cells above the list.
var WEEKSEL = null; // the day chosen in the week calendar: null is the whole week (19 December 2026: My week opens on the whole week again)
var WEEKOFF = 0; // the week on screen, counted in weeks from this one: 1 is next week, -1 is last week
function weekSelect(day){
  var grid = $("weekGrid"); if(!grid) return;
  grid.querySelectorAll(".wday").forEach(function(b){ b.hidden = !!day && b.getAttribute("data-day") !== day; });
  grid.querySelectorAll(".wcell").forEach(function(x){ var on = !!day && x.getAttribute("data-day") === day; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", on ? "true" : "false"); });
  var all = grid.querySelector(".wall"); if(all) all.hidden = !day;
  if(day){ var box = grid.querySelector('.wday[data-day="' + day + '"]'), ds = box ? box.querySelectorAll("details") : []; if(ds.length === 1) ds[0].open = true; }
  var key = $("dotKey"); if(key) key.classList.toggle("oneday", !!day);
}
function dayLabel(day){ return el("span",{cls:"wdn"},[el("span",{cls:"wdw", text:t("dayShort")[dowKey(day)]}), el("span",{cls:"wdd", text:String(Number(day.slice(8)))})]); }
function drawWeek(sessions, meta, view){
  var today = todayStr(), grid = $("weekGrid"); grid.innerHTML = "";
  var cal = el("div",{cls:"wcal", role:"group", "aria-label":L("Choose a day of this week", "اختر يوما من هذا الأسبوع")}); grid.appendChild(cal);
  var off = view && view.off ? view.off : 0;
  var tc = $("todayCard"); if(!off){ tc.hidden = true; tc.innerHTML = ""; } // today's session stays in the top block while another week is on screen
  var ws = view ? view.start : (meta && meta.week_start) || weekStartOf(today);
  // Earlier and later weeks (19 December 2026): on a Saturday the Sunday to Saturday week has no day left, so the coming days were out of reach.
  if(view){
    var nav = el("div",{cls:"wnav"}), goWeek = function(n){ WEEKOFF = n; WEEKSEL = null; renderWeek(); };
    var pv = el("button",{type:"button", cls:"btn ghost small", text:L("Previous", "السابق"), "aria-label":L("Previous week", "الأسبوع السابق")}), nx = el("button",{type:"button", cls:"btn ghost small", text:L("Next", "التالي"), "aria-label":L("Next week", "الأسبوع التالي")});
    pv.disabled = off <= -8; nx.disabled = off >= 1;
    pv.addEventListener("click", function(){ goWeek(off - 1); }); nx.addEventListener("click", function(){ goWeek(off + 1); });
    var nm = off === 0 ? L("This week", "هذا الأسبوع") : off === 1 ? L("Next week", "الأسبوع القادم") : off === -1 ? L("Last week", "الأسبوع الماضي") : "";
    nav.appendChild(pv);
    nav.appendChild(el("p",{cls:"wnl"},[el("strong",{text:dayMonth(ws) + L(" to ", " إلى ") + dayMonth(addDays(ws, 6))})]));
    var wh = document.querySelector(".wkhd h3 [data-lang=\"" + (LANG === "ar" ? "ar" : "en") + "\"]"); if(wh) wh.textContent = nm || L("Earlier week", "أسبوع سابق"); // the heading names the week on screen, once
    nav.appendChild(nx);
    grid.insertBefore(nav, cal);
    if(off){ var bk = el("button",{type:"button", cls:"btn ghost small", text:L("Back to this week", "العودة إلى هذا الأسبوع")}); bk.addEventListener("click", function(){ goWeek(0); }); grid.insertBefore(el("p",{cls:"wall wback"},[bk]), cal); }
  }
  if(view) sessions = view.sessions;
  for(var i = 0; i < 7; i++){
    var day = addDays(ws, i), list = sessions.filter(function(s){ return s.day === day; });
    var notYet = !!view && !list.length && day > view.coveredTo; // days of next week's plan, which is written on Friday
    if(!list.length) list = [{sport:"rest", minutes:0, title_en:"Rest", title_ar:"راحة", intensity:"rest", steps:[], day:day}];
    var dayBox = el("div",{cls:"wday" + (day === today ? " today" : day < today ? " past" : ""), "data-day":day});
    var extra = WEEKCTX && !WEEKCTX.sample ? WEEKCTX.workouts.filter(function(w){ return w.day === day && !list.some(function(s){ return isWork(s) && sportMatch(s.sport, w.sport); }); }) : [];
    var noRestRow = extra.length && !list.some(isWork) && (!raceOn(day) || (WEEKCTX && (WEEKCTX.races || []).some(function(x){ return x.race_day === day && x.finished; }))); // the workout rows speak for the day; on a race day only once the result is saved, when a workout row carries the race
    list.forEach(function(s, n){
      var rest = !isWork(s), st = rowState(s, day, today);
      if(rest && noRestRow) return;
      var line = el(rest ? "div" : "summary",{cls:"wline"});
      var raceDay = rest && raceOn(day); // a day with no training session shows the race the athlete entered on it, inside a plan week too (17 December 2026)
      line.appendChild(n === 0 ? dayLabel(day) : el("span",{cls:"wdn"}));
      line.appendChild(sportDot(raceDay ? "other" : rest ? "rest" : s.sport));
      line.appendChild(rest || notYet ? el("span",{cls:"wtt", text: raceDay ? L("Race: ", "سباق: ") + shortRace(raceDay) : notYet ? (todayStr() < "2026-12-31" ? L("Next week's plan arrives on Thursday 31 December", "تصل خطة الأسبوع القادم يوم الخميس 31 ديسمبر") : L("Next week's plan arrives on Friday", "تصل خطة الأسبوع القادم يوم الجمعة")) : t("rest")}) : el("span",{cls:"wtt", text:LANG === "ar" ? s.title_ar : s.title_en}));
      if(!rest) line.appendChild(el("span",{cls:"wdur"},[s.minutes ? durList(s.minutes) : null]));
      var stEl = el("span",{cls:"wst " + st.cls});
      var pf = !rest && st.cls === "done" ? planFit(s, day) : null;
      // One mark for the state (30 December 2026): a tick when done, an open circle when still to come, nothing for a past session not
      // done (rule 9). The plan mark joins the tick only when the time differed from the plan. The words, and that the watch
      // recorded it, are in the label and in the opened row.
      if(st.cls === "done"){ stEl.innerHTML = TICK; if(pf && pf.key !== "Ok") stEl.insertBefore(el("span",{cls:"wfit", "aria-hidden":"true", style:fitMark(pf)}), stEl.firstChild); }
      else if(!rest && st.text) stEl.appendChild(el("span",{cls:"wtodo", "aria-hidden":"true"}));
      var said = pf ? pf.text : st.text; if(said && st.watch) said += sep() + L("from your watch", "من ساعتك");
      if(said && !rest){ stEl.setAttribute("role", "img"); stEl.setAttribute("aria-label", said); stEl.title = said; }
      if(!rest) line.appendChild(stEl);
      if(rest){ dayBox.appendChild(el("div",{cls:"wrow rest" + (raceDay ? " race" : "")},[line])); return; }
      var row = el("details",{cls:"wrow"}); row.appendChild(line);
      var body = el("div",{cls:"wbody"});
      body.appendChild(el("p",{cls:"wsport", text:sportWord(s.sport)})); // the sport in words as well as by its dot
      var pur = LANG === "ar" ? s.purpose_ar : s.purpose_en; if(pur) body.appendChild(el("p",{cls:"note", text:pur}));
      if(s.intensity && s.intensity !== "rest") body.appendChild(el("span",{cls:"badge z" + (s.downgraded_reason ? " wait" : ""), text: s.downgraded_reason ? t("made_easier") : t(s.intensity)}));
      if(pf) body.appendChild(el("p",{cls:"note"},[el("span",{"aria-hidden":"true", style:fitMark(pf) + ";margin-inline-end:8px"}), document.createTextNode(pf.text + ". " + t("fitPl") + " " + (pf.km ? Number(s.distance_km) + L(" km", " كم") : hm(s.minutes)) + sep() + t("fitDn") + " " + (pf.km ? pf.km.toFixed(1) + L(" km", " كم") : hm(pf.done)) + ".")]));
      if(s.id) body.appendChild(el("div",{"data-sid":String(s.id)}));
      if(s.id) body.appendChild(doneControl(s, false));
      if(s.id && !isKept(s)) body.appendChild(sessionActions(s, day, today));
      row.appendChild(body);
      dayBox.appendChild(row);
    });
    // A workout from the watch that matches no planned session of that day (an extra run on a rest day, say) is still shown.
    // A race day (18 December 2026): once the member's result is saved, the workout that was the race shows as the race. Until then
    // each workout from the watch on that day offers "This was my race", which saves the result with the time the watch recorded.
    var rEntry = extra.length && day <= today ? raceEntry(day) : null, rSaved = rEntry ? (WEEKCTX.races || []).filter(function(x){ return x.race_day === day && x.finished; })[0] : null;
    var raceW = rSaved ? (extra.filter(function(w){ return hmsFull(w.secs) === rSaved.finish_time; })[0] || extra.slice().sort(function(a, b){ return b.secs - a.secs; })[0]) : null;
    extra.forEach(function(w, xn){
      var lineX = el("summary",{cls:"wline"});
      lineX.appendChild(noRestRow && xn === 0 ? dayLabel(day) : el("span",{cls:"wdn"}));
      lineX.appendChild(sportDot(w.sport));
      var dist = w.km >= 0.1 ? (LANG === "ar" ? arD(w.km.toFixed(1)).replace(".", "٫") + " كم" : w.km.toFixed(1) + " km") : "";
      lineX.appendChild(el("span",{cls:"wtt"},[(w === raceW ? L("Race: ", "سباق: ") + shortRace(rSaved.race_name) : w.sport === "other" ? L("Other activity", "نشاط آخر") : sportWord(w.sport)) + (dist ? sep() : ""), dist ? el("span",{cls:"nb", text:dist}) : null, w === raceW ? el("span",{cls:"wraced", text:L("Race done", "أُنجز السباق")}) : null]));
      lineX.appendChild(el("span",{cls:"wdur"},[w.minutes ? durList(w.minutes) : null]));
      var stX = el("span",{cls:"wst done" + (w === raceW ? " raced" : "")}); stX.innerHTML = TICK; var saidX = (w === raceW ? L("Race done", "أُنجز السباق") : L("Done", "تم")) + sep() + L("from your watch, not in the plan", "من ساعتك، خارج الخطة");
      stX.setAttribute("role", "img"); stX.setAttribute("aria-label", saidX); stX.title = saidX;
      lineX.appendChild(stX);
      var rowX = el("details",{cls:"wrow extra"}); rowX.appendChild(lineX);
      var hrX = el("div",{cls:"hrbox"}); rowX.addEventListener("toggle", (function(r, hb, wid, sp, dy){ return function(){ if(r.open && sb) hrInto(hb, wid, sp, dy); }; })(rowX, hrX, w.id, w.sport, w.day));
      var raceBtn = null;
      if(rEntry && !rSaved && sb){
        raceBtn = el("div",{cls:"wrem"}); var rb = el("button",{type:"button", cls:"btn ghost small"}); isoText(rb, L("This was my race: \u2068" + shortRace(rEntry.name) + "\u2069", "هذا كان سباقي: \u2068" + shortRace(rEntry.name) + "\u2069"));
        rb.addEventListener("click", (function(w, box, btn, dayX, entry){ return function(ev){ // dayX and entry: the days are drawn in a for loop, so its variables must be captured here
          ev.stopPropagation(); box.innerHTML = "";
          box.appendChild(el("p",{cls:"note", text:L("Save this workout as your result for the race, with a finish time of " + hmsFull(w.secs) + "? Your medal goes on your Progress page.", "هل تريد حفظ هذا التمرين نتيجة لسباقك، بزمن وصول " + arD(hmsFull(w.secs)) + "؟ ميداليتك ستظهر في صفحة التقدم.")}));
          var y = el("button",{type:"button", cls:"btn ghost small", text:L("Yes, save it", "نعم، احفظه")}), nn = el("button",{type:"button", cls:"btn ghost small", text:L("No", "لا")}), ms = el("p",{cls:"note", role:"status"});
          box.appendChild(el("div",{cls:"wremb"},[y, nn])); box.appendChild(ms);
          nn.addEventListener("click", function(e){ e.stopPropagation(); box.innerHTML = ""; box.appendChild(btn); });
          y.addEventListener("click", async function(e){
            e.stopPropagation(); y.disabled = nn.disabled = true;
            var r = await sb.from("race_results").insert({ user_id:STATE.user.id, race_name:entry.name, race_day:dayX, distance:entry.distance, finished:true, finish_time:hmsFull(w.secs) });
            if(r.error){ y.disabled = nn.disabled = false; ms.textContent = t("eNet"); return; }
            box.innerHTML = ""; box.appendChild(el("p",{cls:"note", role:"status", text:L("Saved. Your medal is on your Progress page.", "تم الحفظ. ميداليتك في صفحة التقدم.")}));
            loadProg(); await renderWeek(); [12000, 30000].forEach(function(msx){ setTimeout(refreshNote, msx); });
          });
        }; })(w, raceBtn, rb, day, rEntry));
        raceBtn.appendChild(rb);
      }
      rowX.appendChild(el("div",{cls:"wbody"},[el("p",{cls:"note", text: w === raceW ? L("Race done. Your race, recorded by your watch", "أُنجز السباق. سباقك كما سجلته ساعتك") + (rSaved.finish_time ? L(", finish time ", "، زمن الوصول ") + arD(rSaved.finish_time) : "") + L(". Your medal is on your Progress page.", ". ميداليتك في صفحة التقدم.") : L("From your watch, not in the plan.", "من ساعتك، خارج الخطة.")}), raceBtn, removeControl(w.ids || [w.id], function(){ renderWeek(); }, (function(wx){ var b = el("button",{type:"button", cls:"btn ghost small wsfull", text:L("Open the full workout", "افتح التمرين كاملا")}); b.addEventListener("click", function(){ openWorkout({ id:wx.id, sport:wx.sport, started_at:new Date(wx.t).toISOString(), duration_s:wx.secs, distance_m:wx.km ? wx.km * 1000 : 0 }, null, { ids:wx.ids || [wx.id], after:function(){ renderWeek(); } }); }); return b; })(w)), hrX]));
      dayBox.appendChild(rowX);
    });
    grid.appendChild(dayBox);
    // The cell of this day in the strip: a filled dot for training done, a ring for training still to come, the word Race on a race day.
    // A past session that was not done gets no mark (layout rule 9).
    (function(box, d){
      var wd = t("dayShort")[dowKey(d)], cell = el("button",{type:"button", cls:"wcell" + (d === today ? " today" : d < today ? " past" : ""), "data-day":d, "aria-pressed":"false"});
      cell.appendChild(el("span",{cls:"cw", text:LANG === "ar" ? wd.replace(/^ال/, "") : wd}));
      cell.appendChild(el("span",{cls:"cd", text:String(Number(d.slice(8)))}));
      var marks = el("span",{cls:"cm"}), said = [];
      list.filter(isWork).forEach(function(s){
        if(isKept(s)){ marks.appendChild(sportDot(s.sport)); said.push(sportWord(s.sport) + sep() + L("done", "تمت")); }
        else if(d >= today){ var r = sportDot(s.sport); r.className += " ring"; marks.appendChild(r); said.push(sportWord(s.sport) + sep() + L("planned", "مخططة")); }
      });
      extra.forEach(function(w){ marks.appendChild(sportDot(w.sport)); said.push(sportWord(w.sport) + sep() + L("done", "تمت")); });
      if(!list.some(isWork) && raceOn(d)){
        var rDone = WEEKCTX && (WEEKCTX.races || []).some(function(x){ return x.race_day === d && x.finished; });
        var crx = el("span",{cls:"cr" + (rDone ? " done" : ""), text: rDone ? L("Race done", "أُنجز السباق") : L("Race", "سباق")}); marks.appendChild(crx); said.push(rDone ? L("race done", "أُنجز السباق") : L("race", "سباق"));
      }
      cell.appendChild(marks);
      cell.setAttribute("aria-label", wd + " " + Number(d.slice(8)) + (said.length ? ": " + said.join(sep()) : ""));
      // Tapping a day shows that day alone; tapping it again, or the button under it, shows the whole week.
      cell.addEventListener("click", function(){ WEEKSEL = cell.classList.contains("sel") ? null : d; weekSelect(WEEKSEL); });
      cal.appendChild(cell);
    })(dayBox, day);
    var work0 = list.filter(isWork);
    if(day === today && work0.length){
      tc.appendChild(el("p",{cls:"eyebrow", text:t("todayL")}));
      work0.forEach(function(s0, n){
        tc.appendChild(el("h3",{},[sportDot(s0.sport), document.createTextNode(" " + (LANG === "ar" ? s0.title_ar : s0.title_en) + sep() + (s0.distance_km ? L("about ", "نحو ") : "")), durSpan(s0.minutes)]));
        var pur0 = LANG === "ar" ? s0.purpose_ar : s0.purpose_en; if(pur0) tc.appendChild(el("p",{text:pur0}));
        var ol = stepList(s0);
        var kept0 = isKept(s0); // once the session is done its steps fold away and the line about the watch is left out
        if(kept0 && ol.children.length) tc.appendChild(el("details",{cls:"tsteps"},[el("summary",{text:L("Show the steps of this session", "عرض خطوات هذه الحصة")}), ol])); else tc.appendChild(ol);
        if(n === 0 && !kept0) tc.appendChild(el("p",{cls:"sent", text: s0.sent_at ? t("sentGarmin") : t("notSent")}));
        tc.appendChild(doneControl(s0, true));
        var w = deviceWorkout(s0), wn = w && WEEKCTX.notes[w.id];
        if(wn) tc.appendChild(el("details",{cls:"tsteps wnfold"},[el("summary",{text:L("Coach's note on this workout", "ملاحظة المدرب على هذا التمرين")}), el("p",{cls:"wnote", text: LANG === "ar" ? wn.text_ar : wn.text_en})]));
      });
      tc.hidden = false;
    }
  }
  var allBtn = el("button",{type:"button", cls:"btn ghost small", text:L("Show the whole week", "عرض الأسبوع كاملا")});
  allBtn.addEventListener("click", function(){ WEEKSEL = null; weekSelect(null); });
  grid.appendChild(el("p",{cls:"wall"},[allBtn]));
  var has = function(d){ return !!d && !!grid.querySelector('.wday[data-day="' + d + '"]'); };
  weekSelect(WEEKSEL && WEEKSEL !== "all" && has(WEEKSEL) ? WEEKSEL : null); // the whole week first; a tap on a day shows that day alone
  // A post race note already carries Arabic-Indic digits and keeps the race name as written, so it is shown as it is.
  var note = LANG === "ar" ? (meta.note_ar && !meta.post_race ? arD(meta.note_ar) : meta.note_ar) : meta.note_en;
  $("coachNote").hidden = !note;
  if(meta.post_race) isoText($("coachNoteText"), note || ""); else $("coachNoteText").textContent = note || "";
  dotKey();
}
function drawStats(sessions, checkins){
  var total = 0, low = 0, all = 0;
  sessions.forEach(function(s){ total += s.minutes || 0; (s.steps && s.steps.length ? s.steps : [{min:s.minutes, zone: s.intensity === "hard" ? 4 : 2}]).forEach(function(st){ var m = st.min * (st.repeat || 1); all += m; if(st.zone <= 2) low += m; }); });
  var last7 = (checkins || []).filter(function(c){ return c.day >= addDays(todayStr(), -6); });
  function avgOf(k){ var xs = last7.map(function(c){ return c[k]; }).filter(function(x){ return typeof x === "number"; }); return xs.length ? xs.reduce(function(a,b){ return a+b; },0)/xs.length : null; }
  var sl = avgOf("sleep_hours"), hr = avgOf("resting_hr");
  var box = $("stats"); box.innerHTML = "";
  // A tile with no data is left out (audit of 10 December 2026), so an athlete with no device sees no "0 h" or "0".
  [[hm(total), t("sPlanned"), "dur"], [all ? Math.round(low/all*100) + "%" : "0%", t("sLow")], sl !== null ? [sl.toFixed(1) + (LANG === "ar" ? " س" : " h"), t("sSleep")] : null, hr !== null ? [String(Math.round(hr)), t("sRhr")] : null]
    .filter(Boolean).forEach(function(x){ box.appendChild(el("div",{cls:"stat"},[el("p",{cls:"v" + (x[2] ? " " + x[2] : ""),text:x[0]}), el("p",{cls:"l",text:x[1]})])); });
}
function drawChart(weeks){
  if(!weeks.length){ $("loadChart").hidden = true; return; }
  var max = Math.max.apply(null, weeks.map(function(w){ return w.minutes; }).concat([1]));
  var svg = '<svg viewBox="0 0 640 200" role="img" aria-label="' + t("chartH") + '"><line x1="40" y1="170" x2="630" y2="170" stroke="#D9D0C2" stroke-width="1"/>';
  weeks.forEach(function(w, i){
    // Arabic runs right to left: the oldest week sits at the right edge and the newest at the left end (final audit, 10 December 2026).
    var h = Math.round(w.minutes / max * 140), x = LANG === "ar" ? 570 - i * 72 : 60 + i * 72;
    svg += '<rect x="' + x + '" y="' + (170 - h) + '" rx="6" width="44" height="' + h + '" fill="' + (w.recovery ? "#858E9B" : "#0F1B2D") + '"/>';
    svg += '<text x="' + (x + 22) + '" y="190" font-family="Readex Pro, sans-serif" font-size="13" fill="#5B6472" text-anchor="middle">' + dayMonth(w.week_start) + '</text>';
  });
  $("chartSvg").innerHTML = svg + "</svg>"; $("loadChart").hidden = false;
}
$("termsAccept").addEventListener("click", async function(){
  err("termsErr");
  if(!sb || !STATE.user){ $("termsCard").hidden = true; return; }
  // 10 December 2026: refresh the sign-in before saving. On 8 December one athlete's phone sent the save without his sign-in
  // and the database refused it twice; now a missing sign-in asks the athlete to sign in again instead of a network error.
  var ses = null;
  try{ ses = (await sb.auth.getSession()).data.session; if(!ses || (ses.expires_at && ses.expires_at * 1000 < Date.now() + 60000)) ses = (await sb.auth.refreshSession()).data.session; }catch(e){ ses = null; }
  if(!ses) return err("termsErr", L("Your sign-in has ended on this device. Please sign in again, then press Accept.", "انتهى تسجيل دخولك على هذا الجهاز. يرجى تسجيل الدخول من جديد ثم الضغط على أوافق."));
  var r = await sb.from("consents").insert({ user_id:STATE.user.id, kind:"terms", version:CONFIG.consentVersion, lang:LANG });
  if(r.error && /jwt|auth|permission|row-level|401|403/i.test((r.error.message || "") + " " + (r.error.code || ""))) return err("termsErr", L("Your sign-in has ended on this device. Please sign in again, then press Accept.", "انتهى تسجيل دخولك على هذا الجهاز. يرجى تسجيل الدخول من جديد ثم الضغط على أوافق."));
  if(r.error) return err("termsErr", t("eNet"));
  $("termsCard").hidden = true;
});
var SLOT_DISMISSED = {}; // a notice dismissed in the notice slot stays away for the rest of the visit
async function renderWeek(){
  var lead = $("wkLead"), st = $("wkStatus"); st.innerHTML = "";
  $("wkEyebrow").textContent = fmtDate(todayStr());
  var today = todayStr();
  if(!sb){
    $("wkH").textContent = t("wkH")(SAMPLE.week_index, t("phases")[SAMPLE.phase]);
    isoText(lead, t("wkLead")("\u2068" + SAMPLE.race_name + "\u2069", fmtDate(SAMPLE.race_date), weeksToRace(SAMPLE.race_date)));
    var ss = sampleSessions(), ws0 = weekStartOf(today);
    if(!WEEKCTX || WEEKCTX.sample !== true){ DONE = {}; }
    WEEKCTX = { sample:true, sessions:ss, workouts:[{id:1, day:ws0, sport:"bike"}], notes:{}, ws:ws0, today:today, meta:SAMPLE };
    WEEKCTX.sessions.forEach(function(s){ if(SAMPLE_LINES[s.id]) s._line = SAMPLE_LINES[s.id]; });
    drawWeek(ss, SAMPLE); drawStar(null);
    drawCheckin();
    drawRaceDoneCard(); drawTestCard(); drawNewCard(); loadProg().then(function(){ drawStar(null); drawPushAsk(); });
    return;
  }
  var p = STATE.profile || {};
  // The notice slot shows at most one notice (CSS shows the first visible one): updated terms, finish setup, race plan ready, install.
  if($("startCard")) $("startCard").hidden = !isBasicProfile(p) || !!SLOT_DISMISSED.startCard;
  drawCheckin(); // Step T5: the check-in card, and the clearance form while the plan is paused for health
  // Updated terms notice (3 December 2026): shown when the latest terms consent is older than CONFIG.consentVersion, or missing. It never blocks the page.
  (async function(){
    var card = $("termsCard"); if(!card) return;
    var tr = await sb.from("consents").select("version").eq("user_id", STATE.user.id).eq("kind","terms").order("given_at",{ascending:false}).limit(1);
    if(tr.error){ card.hidden = true; return; }
    var v = tr.data && tr.data[0] ? String(tr.data[0].version || "") : "";
    card.hidden = !!v && v >= CONFIG.consentVersion;
  })();
  WEEKCTX = null;
  if(p.status === "pending_payment"){ $("wkH").textContent = t("wkPending"); lead.textContent = t("wkPendingP"); clearWeek(); return; }
  if(p.status === "paused"){ $("wkH").textContent = t("wkPaused"); lead.textContent = t("wkPausedP"); clearWeek(); return; }
  var ws = weekStartOf(today);
  // Show the plan whose training week covers today; if there is none yet, show the coming week so athletes can see
  // tomorrow's session; and on the extra day of a plan, before the next plan is approved, show that plan.
  var plans = (await sb.from("plans").select("*").eq("user_id", STATE.user.id).gte("week_start", addDays(today, -9)).lte("week_start", nextWeekStart(ws)).in("status",["approved","sent"]).order("week_start",{ascending:true}).order("created_at",{ascending:false})).data || [];
  var plan = plans.filter(function(x){ return x.week_start <= today && weekEndOf(x.week_start) >= today; })[0] || plans.filter(function(x){ return x.week_start > today; })[0] || plans.filter(function(x){ return x.week_start <= today && planEndOf(x.week_start) >= today; }).pop();
  if(!plan){
    // T1 fixes (10 December 2026): a first week waiting for Dr. Saqer's approval says so, in place of "being prepared".
    var held = null; try{ held = (await sb.rpc("my_plan_waiting")).data; }catch(e){}
    if(held){ $("wkH").textContent = L("Your first week is being checked", "أسبوعك الأول قيد المراجعة"); lead.textContent = L(HELD_EN, HELD_AR); }
    else { $("wkH").textContent = t("wkNone"); lead.textContent = t("wkNoneP"); }
    clearWeek();
  }
  else{
    var sessions = (await sb.from("sessions").select("*").eq("plan_id", plan.id).order("day")).data || [];
    // The star and the tally count the days of the training week. The extra day of the plan belongs to the next week,
    // so it is left out here unless today is that day and the next plan is not approved yet. The list below shows every day.
    var wkEnd = today > weekEndOf(plan.week_start) ? planEndOf(plan.week_start) : weekEndOf(plan.week_start);
    sessions = sessions.filter(function(s){ return s.day <= wkEnd; });
    FEEDBACK = {}; DONE = {};
    var ids = sessions.map(function(s){ return s.id; });
    if(ids.length){
      var fbr = (await sb.from("session_feedback").select("session_id,rpe,created_at").in("session_id", ids).order("created_at")).data || []; fbr.forEach(function(f){ if(f.rpe) FEEDBACK[f.session_id] = f.rpe; });
      var dn = (await sb.from("session_done").select("session_id,source,created_at").in("session_id", ids)).data || []; dn.forEach(function(d){ DONE[d.session_id] = { source:d.source, created_at:d.created_at }; });
    }
    var pws = plan.week_start;
    // My week is shown Sunday to Saturday, the GCC work week (Dr. Saqer, 15 December 2026). Plans, the star and the
    // tally still follow the training week of the plan, so the list reads sessions from every approved plan in range.
    var vs = addDays(sundayOf(today), 7 * WEEKOFF), view = { start:vs, off:WEEKOFF, sessions:[], coveredTo: plans.reduce(function(m, x){ var e = planEndOf(x.week_start); return e > m ? e : m; }, planEndOf(pws)) };
    var vr = (await sb.from("sessions").select("*, plans!inner(status, week_start)").eq("user_id", STATE.user.id).gte("day", vs).lte("day", addDays(vs, 6)).in("plans.status", ["approved","sent"]).order("day")).data || [];
    var latest = {}; vr.forEach(function(x){ var w = x.plans && x.plans.week_start; if(!latest[x.day] || w > latest[x.day]) latest[x.day] = w; });
    view.sessions = vr.filter(function(x){ return !x.plans || x.plans.week_start === latest[x.day]; });
    var vids = view.sessions.map(function(x){ return x.id; }).filter(function(id){ return ids.indexOf(id) < 0; });
    if(vids.length){
      ((await sb.from("session_feedback").select("session_id,rpe,created_at").in("session_id", vids).order("created_at")).data || []).forEach(function(f){ if(f.rpe) FEEDBACK[f.session_id] = f.rpe; });
      ((await sb.from("session_done").select("session_id,source,created_at").in("session_id", vids)).data || []).forEach(function(d){ DONE[d.session_id] = { source:d.source, created_at:d.created_at }; });
    }
    var wFrom = vs < pws ? vs : pws, wTo = addDays(vs, 6) > planEndOf(pws) ? addDays(vs, 6) : planEndOf(pws);
    var wk = ((await sb.from("workouts").select("id,started_at,sport,duration_s,distance_m,duplicate_of").eq("user_id", STATE.user.id).gte("started_at", addDays(wFrom, -1) + "T00:00:00Z").lte("started_at", addDays(wTo, 2) + "T00:00:00Z").order("started_at")).data || []), wkOut = wk.filter(function(w){ return w.duplicate_of; });
    wk = wk.filter(function(w){ return !w.duplicate_of; }); // a record the athlete left out as a duplicate is not listed
    var wks = [];
    wk.forEach(function(w){
      var t0 = Date.parse(w.started_at), d0 = bahrainDay(w.started_at);
      // The same workout recorded by two devices (an Apple Watch and a Garmin band, say) counts once.
      var twin = wks.filter(function(x){ return sameEffort(x.raw, w); })[0];
      if(twin){ twin.ids.push(w.id); if((w.duration_s || 0) <= twin.secs * 1.5) return; // the first record stands for the effort, unless it is only a fragment of the other
        twin.id = w.id; twin.raw = w; twin.secs = w.duration_s || 0; twin.t = t0; twin.minutes = Math.round(twin.secs / 60); twin.km = w.distance_m ? Number(w.distance_m) / 1000 : 0; return; }
      wks.push({ raw:w, id:w.id, ids:[w.id], secs:w.duration_s || 0, sport:w.sport, day:d0, t:t0, minutes:Math.round((w.duration_s || 0) / 60), km:w.distance_m ? Number(w.distance_m) / 1000 : 0 });
    });
    // A copy the athlete left out goes with the workout it copies; otherwise removing the workout would bring the copy back.
    wkOut.forEach(function(w){ wks.forEach(function(x){ if(x.ids.indexOf(w.id) < 0 && x.sport === w.sport && x.ids.indexOf(w.duplicate_of) >= 0) x.ids.push(w.id); }); });
    var notes = {};
    var todays = wks.filter(function(w){ return w.day === today; });
    if(todays.length){ ((await sb.from("workout_notes").select("workout_id,text_en,text_ar").in("workout_id", todays.map(function(w){ return w.id; }))).data || []).forEach(function(n){ notes[n.workout_id] = n; }); }
    var meta = {note_en:plan.coach_note_en, note_ar:plan.coach_note_ar, week_start:plan.week_start, post_race:plan.post_race};
    // Post race note (17 December 2026): once a race of this plan week is over, or its result is saved, a note written before it no longer
    // shows. The function post-race-note writes the new one the next morning, or within seconds of a saved result.
    if(await raceOverUnnoted(plan, today)){ meta.note_en = ""; meta.note_ar = ""; }
    var races = []; try{ races = (await sb.from("race_results").select("race_name,race_day,finished,finish_time").eq("user_id", STATE.user.id).gte("race_day", addDays(wFrom, -1)).lte("race_day", addDays(wTo, 1))).data || []; }catch(e){}
    WEEKCTX = { sessions:sessions, workouts:wks, notes:notes, ws:pws, today:today, meta:meta, view:view, races:races };
    $("wkH").textContent = t("wkH")(plan.week_index || 1, t("phases")[plan.phase] || plan.phase || "");
    if(p.race_date && (p.race_date < today || (p.race_date === today && plan.post_race && plan.post_race.day === today))) isoText(lead, L("Your race, \u2068" + (p.race_name || distName(p.race_distance)) + "\u2069, was on " + fmtDate(p.race_date) + ".", "كان سباقك \u2068" + (p.race_name || distName(p.race_distance)) + "\u2069 في " + fmtDate(p.race_date) + "."));
    else isoText(lead, p.race_name || p.race_date ? t("wkLead")("\u2068" + (p.race_name || "") + "\u2069", p.race_date ? fmtDate(p.race_date) : "", (p.race_date ? weeksToRace(p.race_date) : plan.weeks_to_race) || "") : "");
    drawWeek(sessions, meta, view); drawStar(null);
    openFromNotice();
    var cond = (await sb.from("session_conditions").select("session_id,wbgt,action").in("session_id", ids.concat(vids))).data || [];
    cond.forEach(function(c){ var b = document.querySelector('#weekGrid [data-sid="' + c.session_id + '"]'); if(b && c.wbgt != null) b.appendChild(el("p",{cls:"note cond", text:t("condL")(c.wbgt, (t("condA") || {})[c.action] || "")})); });
    var hist = (await sb.from("plans").select("id").eq("user_id", STATE.user.id).in("status",["approved","sent"]).limit(2)).data || [];
    if(hist.length <= 1) trackOnce("first_plan_shown", "week"); // the athlete's first plan, once per page load
  }
  drawRacePlanCard(); drawCityCard(); drawGroupInvCard(); drawRaceDoneCard(); drawTestCard(); drawNewCard(); autoRaceTest();
  if(plan && g3On()) returnLine(WEEKCTX && WEEKCTX.sessions || [], plan, today, st);
  loadProg().then(function(){ if(WEEKCTX) drawStar(null); drawPushAsk(); });
}
var SAMPLE_LINES = {};
async function refreshNote(){
  if(!sb || !STATE.user || STATE.view !== "week" || !WEEKCTX) return;
  try{
    var r = (await sb.from("plans").select("coach_note_en,coach_note_ar,post_race").eq("user_id", STATE.user.id).eq("week_start", WEEKCTX.ws).in("status", ["approved","sent"]).order("created_at",{ascending:false}).limit(1)).data || [];
    if(!r[0] || !r[0].post_race) return;
    WEEKCTX.meta.note_en = r[0].coach_note_en; WEEKCTX.meta.note_ar = r[0].coach_note_ar; WEEKCTX.meta.post_race = r[0].post_race;
    var n = L(r[0].coach_note_en, r[0].coach_note_ar); isoText($("coachNoteText"), n || ""); $("coachNote").hidden = !n;
  }catch(e){}
}
// Look fixes of 12 December 2026: a name written between U+2068 and U+2069 is drawn in its own <bdi>, left to right when it holds
// Latin letters, so an English race name keeps its order in Arabic and the day number that follows stays after it.
function isoText(node, str){
  node.textContent = "";
  String(str || "").split(/(\u2068[^\u2069]*\u2069)/).forEach(function(part){
    if(!part) return;
    if(part.charAt(0) === "\u2068"){ var nm = part.slice(1, -1); if(nm) node.appendChild(el("bdi",{dir: /[A-Za-z0-9]/.test(nm) && !/[\u0600-\u06FF]/.test(nm) ? "ltr" : "auto", text:nm})); }
    else node.appendChild(document.createTextNode(part));
  });
}
function clearWeek(){ $("weekGrid").innerHTML = ""; $("todayCard").hidden = true; $("coachNote").hidden = true; $("wkStar").hidden = true; $("dotKey").hidden = true; }
/* ---------- Progress (the Race plan tab until 10 December 2026) ---------- */
function drawFounding(no){
  var f = $("pgFound"); f.innerHTML = "";
  if(!marksOn() || !no){ f.hidden = true; return; }
  f.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="translate(16 16)" fill="#E2A93B" stroke="#E2A93B" stroke-width="2" stroke-linejoin="round"><rect x="-10" y="-10" width="20" height="20"/><rect x="-10" y="-10" width="20" height="20" transform="rotate(45)"/></g></svg>';
  f.appendChild(el("span",{text:L("Founding member No. " + no, "عضو مؤسس رقم " + no)}));
  f.hidden = false;
}

/* ---------- charts from watch workouts (17 December 2026, at Dr. Saqer's direct request) ----------
   Fitness is the 42 day average of daily load, fatigue the 7 day average, form the difference (Banister and colleagues, 1975).
   Both charts read only the athlete's own workouts and are worked out in the browser; nothing is stored. */
function loadSeries(wk){
  var by = {}; wk.forEach(function(w){ var d = bahrainDay(w.started_at); by[d] = (by[d] || 0) + (Number(w.load) || 0); });
  var days = Object.keys(by).sort(); if(!days.length) return null;
  var out = [], f = 0, a = 0, today = todayStr();
  for(var d = days[0]; d <= today; d = addDays(d, 1)){ var l = by[d] || 0; f += (l - f) / 42; a += (l - a) / 7; out.push({day:d, fit:f, fat:a, form:f - a}); }
  return out;
}
// One effort often arrives twice (watch and bike computer), and a triathlon can arrive as one whole record beside its parts.
// A workout that overlaps one already counted for more than half of the shorter of the two is left out, so load and hours count once.
// The athlete's own choice comes first (17 December 2026): a workout marked duplicate_of is left out, and one the athlete reviewed
// and kept always counts. Only workouts not reviewed yet are checked, and the ones found are listed in found for the review card.
function onceEach(wk, found){
  var kept = [];
  wk.slice().sort(function(x, y){ return x.started_at < y.started_at ? -1 : x.started_at > y.started_at ? 1 : 0; }).forEach(function(w){
    if(w.duplicate_of) return;
    var s0 = Date.parse(w.started_at) / 1000, d0 = w.duration_s || 0, hit = null;
    if(!w.dup_reviewed_at) kept.some(function(k){ var ov = Math.min(s0 + d0, k.s + k.d) - Math.max(s0, k.s); if(ov > Math.min(d0, k.d) / 2){ hit = k; return true; } return false; });
    // A record shorter than a minute (a watch started and stopped by mistake) that falls inside a longer workout is left out without
    // asking: the review card never lists such a record, so it used to keep its day on the card for good (19 December 2026).
    if(hit){ if(found && d0 >= 60) found.push({drop:w, of:hit.w}); return; }
    kept.push({s:s0, d:d0, w:w});
  });
  return kept.map(function(k){ return k.w; });
}
/* The review card on Progress. It lists, day by day, the records of a day on which something looks recorded twice, with a box
   beside each: ticked counts, unticked is left out. Nothing changes in the athlete's data until Save. */
var DUPS = { all:[], showOut:false, more:false };
function dupLine(w){
  var tm = ""; try{ tm = new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{hour:"2-digit", minute:"2-digit"}).format(new Date(w.started_at)); }catch(e){}
  return sportWord(sportKey(w.sport) === "other" ? "other" : w.sport) + sep() + tm + sep() + hm((w.duration_s || 0) / 60) + (Number(w.distance_m) > 0 ? sep() + kmText(Number(w.distance_m)) : "") + (w.device_name ? sep() + "\u2068" + w.device_name + "\u2069" : "");
}
function drawDups(found){
  var box = $("pgDups"); if(!box) return;
  var all = DUPS.all, out = all.filter(function(w){ return w.duplicate_of; });
  var days = {}; found.forEach(function(f){ days[bahrainDay(f.drop.started_at)] = true; });
  if(DUPS.showOut) out.forEach(function(w){ days[bahrainDay(w.started_at)] = true; });
  var list = Object.keys(days).sort().reverse();
  if(!list.length && !out.length){ box.hidden = true; return; }
  var body = $("dupBody"); body.innerHTML = ""; $("dupMsg").textContent = "";
  $("dupLead").textContent = found.length ? t("dupLead")(found.length) : "";
  $("dupLead").hidden = !found.length;
  // One button takes the suggestion for every day at once; below it the first three days are open and the rest are one tap away.
  var todo = list.filter(function(day){ return found.some(function(f){ return bahrainDay(f.drop.started_at) === day; }); });
  if(todo.length){
    var useAll = el("button",{type:"button", cls:"btn", text:t("dupUse")(todo.length)});
    useAll.addEventListener("click", async function(){
      useAll.disabled = true;
      var pd = found.map(function(f){ return { id:f.drop.id, of:f.of.id }; }), dropIds = {}; pd.forEach(function(x){ dropIds[x.id] = true; });
      var keep = all.filter(function(w){ return todo.indexOf(bahrainDay(w.started_at)) > -1 && !dropIds[w.id] && !w.duplicate_of && (w.duration_s || 0) >= 60; }).map(function(w){ return w.id; });
      var r = null; try{ r = await sb.rpc("workouts_set_duplicates", { p_drop:pd, p_keep:keep }); }catch(e){ r = { error:e }; }
      if(!r || r.error){ $("dupMsg").textContent = t("dupErr"); useAll.disabled = false; return; }
      await drawProgressData(); if($("dupMsg")) $("dupMsg").textContent = t("dupSaved");
    });
    body.appendChild(el("div",{cls:"dupact", style:"margin:4px 0 14px"},[useAll]));
  }
  var shown = 0, hiddenDays = 0;
  list.forEach(function(day){
    var recs = all.filter(function(w){ return bahrainDay(w.started_at) === day && (w.duration_s || 0) >= 60; }).sort(function(x, y){ return x.started_at < y.started_at ? -1 : 1; });
    if(recs.length < 2) return;
    if(!DUPS.more){ hiddenDays++; return; } // closed until asked for, so the card stays short (17 December 2026)
    shown++;
    var blk = el("div",{cls:"dupday"},[el("p",{cls:"mdh", text:fmtDate(day)})]);
    recs.forEach(function(w){
      var sug = !w.duplicate_of && !found.some(function(f){ return f.drop.id === w.id; });
      var inp = el("input",{type:"checkbox", value:String(w.id), "aria-label":t("dupCount")}); inp.checked = sug;
      blk.appendChild(el("label",{cls:"duprow"},[inp, sportDot(w.sport), el("span",{text:dupLine(w)})]));
    });
    var save = el("button",{type:"button", cls:"btn", text:t("dupSave")}), allb = el("button",{type:"button", cls:"linkbtn", text:t("dupAll")});
    save.addEventListener("click", function(){ dupSave(blk, recs, found); });
    allb.addEventListener("click", function(){ Array.prototype.forEach.call(blk.querySelectorAll("input"), function(i){ i.checked = true; }); dupSave(blk, recs, found); });
    blk.appendChild(el("div",{cls:"dupact"},[save, allb]));
    body.appendChild(blk);
  });
  if(hiddenDays){ var mb = el("button",{type:"button", cls:"linkbtn", text:t("dupMore")(hiddenDays)}); mb.addEventListener("click", function(){ DUPS.more = true; drawProgressData(); }); body.appendChild(el("div",{cls:"dupact"},[mb])); }
  var ob = $("dupOut"); ob.hidden = !out.length || DUPS.showOut; ob.textContent = out.length ? t("dupOut")(out.length) : "";
  if(!ob.getAttribute("data-wired")){ ob.setAttribute("data-wired", "1"); ob.addEventListener("click", function(){ DUPS.showOut = true; drawProgressData(); }); }
  box.hidden = !body.children.length && ob.hidden;
}
async function dupSave(blk, recs, found){
  var on = {}, msg = $("dupMsg"); Array.prototype.forEach.call(blk.querySelectorAll("input"), function(i){ on[i.value] = i.checked; });
  var keep = recs.filter(function(w){ return on[String(w.id)]; }), drop = recs.filter(function(w){ return !on[String(w.id)]; });
  if(!keep.length){ msg.textContent = t("dupOne"); return; }
  // Each record left out names the record that counts in its place: the one it overlaps most, or the first one kept.
  var pd = drop.map(function(w){
    var s0 = Date.parse(w.started_at) / 1000, d0 = w.duration_s || 0, best = keep[0], bo = -1;
    keep.forEach(function(k){ var ks = Date.parse(k.started_at) / 1000, ov = Math.min(s0 + d0, ks + (k.duration_s || 0)) - Math.max(s0, ks); if(ov > bo){ bo = ov; best = k; } });
    return { id:w.id, of:best.id };
  });
  Array.prototype.forEach.call(blk.querySelectorAll("button"), function(b){ b.disabled = true; });
  var r = null; try{ r = await sb.rpc("workouts_set_duplicates", { p_drop:pd, p_keep:keep.map(function(w){ return w.id; }) }); }catch(e){ r = { error:e }; }
  if(!r || r.error){ msg.textContent = t("dupErr"); Array.prototype.forEach.call(blk.querySelectorAll("button"), function(b){ b.disabled = false; }); return; }
  await drawProgressData(); if($("dupMsg")) $("dupMsg").textContent = t("dupSaved");
}
function drawFit(all){
  var box = $("fitChart"); if(!box) return;
  if(!all || all.length < 14){ box.hidden = true; return; }
  var pts = all.slice(-84), ar = LANG === "ar", last = pts[pts.length - 1];
  var X0 = ar ? 14 : 46, X1 = ar ? 594 : 626, Y0 = 44, Y1 = 196; // the numbers of the scale sit on the right in Arabic
  var hi = Math.max.apply(null, pts.map(function(p){ return Math.max(p.fit, p.fat); }).concat([10]));
  var lo = Math.min.apply(null, pts.map(function(p){ return p.form; }).concat([0]));
  var step = [5,10,20,25,50,100,200].filter(function(s){ return (hi - lo) / s <= 5; })[0] || 500;
  hi = Math.ceil(hi / step) * step; lo = Math.floor(lo / step) * step;
  function xOf(i){ var fr = pts.length > 1 ? i / (pts.length - 1) : 0; return ar ? X1 - fr * (X1 - X0) : X0 + fr * (X1 - X0); }
  function yOf(v){ return Y1 - (v - lo) / (hi - lo) * (Y1 - Y0); }
  function path(k){ return pts.map(function(p, i){ return (i ? "L" : "M") + xOf(i).toFixed(1) + " " + yOf(p[k]).toFixed(1); }).join(" "); }
  var font = 'font-family="Readex Pro, sans-serif" font-size="13" fill="#5B6472"';
  var svg = '<svg viewBox="0 0 640 224" role="img" style="direction:ltr" aria-label="' + t("fitH") + '">';
  for(var v = lo; v <= hi; v += step){
    svg += '<line x1="' + X0 + '" y1="' + yOf(v) + '" x2="' + X1 + '" y2="' + yOf(v) + '" stroke="' + (v === 0 ? "#B9AE9C" : "#E5DED2") + '" stroke-width="1"/>';
    svg += '<text x="' + (ar ? X1 + 6 : X0 - 6) + '" y="' + (yOf(v) + 4) + '" ' + font + ' text-anchor="' + (ar ? "start" : "end") + '">' + (v < 0 ? "\u2212" + (-v) : v) + '</text>';
  }
  [0, Math.round((pts.length - 1) / 3), Math.round((pts.length - 1) * 2 / 3), pts.length - 1].forEach(function(i, n){
    svg += '<text x="' + xOf(i) + '" y="216" ' + font + ' text-anchor="' + (n === 0 ? (ar ? "end" : "start") : n === 3 ? (ar ? "start" : "end") : "middle") + '">' + dayMonth(pts[i].day) + '</text>';
  });
  var lines = [["fat", "#858E9B", 2, ""], ["form", "#8A5A00", 2, ' stroke-dasharray="6 5"'], ["fit", "#0F1B2D", 3, ""]];
  lines.forEach(function(l){ svg += '<path d="' + path(l[0]) + '" fill="none" stroke="' + l[1] + '" stroke-width="' + l[2] + '" stroke-linejoin="round" stroke-linecap="round"' + l[3] + '/>'; });
  // The legend sits above the plot, in reading order: a short sample of each line and its name.
  var lx = ar ? X1 : X0;
  [["fit", t("fitL")], ["fat", t("fatL")], ["form", t("formL")]].forEach(function(g, n){
    var l = lines.filter(function(q){ return q[0] === g[0]; })[0], at = lx + (ar ? -1 : 1) * n * 150;
    svg += '<line x1="' + at + '" y1="18" x2="' + (at + (ar ? -28 : 28)) + '" y2="18" stroke="' + l[1] + '" stroke-width="' + l[2] + '" stroke-linecap="round"' + l[3] + '/>';
    svg += '<text x="' + (at + (ar ? -36 : 36)) + '" y="23" font-family="Readex Pro, sans-serif" font-size="14" fill="#0F1B2D" text-anchor="' + (ar ? "end" : "start") + '">' + g[1] + '</text>';
  });
  $("fitSvg").innerHTML = svg + "</svg>";
  var st = $("fitStats"); st.innerHTML = "";
  function sign(n){ var r = Math.round(n); return "\u2066" + (r > 0 ? "+" : r < 0 ? "\u2212" : "") + Math.abs(r) + "\u2069"; } // kept left to right so the sign stays before the number in Arabic
  [[String(Math.round(last.fit)), t("fitL")], [String(Math.round(last.fat)), t("fatL")], [sign(last.form), t("formL")]].forEach(function(x){
    st.appendChild(el("div",{cls:"stat"},[el("p",{cls:"v", text:x[0]}), el("p",{cls:"l", text:x[1]})]));
  });
  $("fitNote").textContent = t("fitNote") + (all.length < 42 ? " " + t("fitEarly") : "");
  box.hidden = false;
}
function hoursWeeks(wk){
  var cur = weekStartOf(todayStr()), weeks = [];
  var wsl = [cur]; while(wsl.length < 8) wsl.unshift(prevWeekStart(wsl[0]));
  wsl.forEach(function(w0){ weeks.push({week_start:w0, swim:0, bike:0, run:0, other:0, z1:0, z2:0, z3:0}); });
  wk.forEach(function(w){
    var ws = weekStartOf(bahrainDay(w.started_at)), row = weeks.filter(function(x){ return x.week_start === ws; })[0]; if(!row) return;
    var k = sportKey(w.sport); if(k !== "swim" && k !== "bike" && k !== "run") k = "other";
    row[k] += (w.duration_s || 0) / 3600;
    row.z1 += Number(w.minutes_z1) || 0; row.z2 += Number(w.minutes_z2) || 0; row.z3 += Number(w.minutes_z3) || 0;
  });
  return weeks;
}
function drawHours(weeks, planned){
  var box = $("hoursChart"); if(!box) return;
  var tot = function(w){ return w.swim + w.bike + w.run + w.other; };
  if(!weeks || !weeks.some(function(w){ return tot(w) > 0; })){ box.hidden = true; return; }
  planned = planned || {};
  var hasPlan = weeks.some(function(w){ return planned[w.week_start] > 0; });
  var ar = LANG === "ar", max = Math.max.apply(null, weeks.map(tot).concat(weeks.map(function(w){ return (planned[w.week_start] || 0) / 60; })).concat([1]));
  var kinds = [["swim", "#2F6F9F"], ["bike", "#B5532F"], ["run", "#2E6B47"], ["other", "#5B6472"]].filter(function(k){ return weeks.some(function(w){ return w[k[0]] > 0; }); });
  var svg = '<svg viewBox="0 0 640 236" role="img" style="direction:ltr" aria-label="' + t("hrsH") + '"><line x1="40" y1="206" x2="630" y2="206" stroke="#D9D0C2" stroke-width="1"/>';
  var lx = ar ? 626 : 46, gap = hasPlan && kinds.length > 3 ? 108 : 130;
  kinds.forEach(function(k, n){
    var at = lx + (ar ? -1 : 1) * n * gap;
    svg += '<rect x="' + (ar ? at - 14 : at) + '" y="10" width="14" height="14" rx="3" fill="' + k[1] + '"/>';
    svg += '<text x="' + (at + (ar ? -22 : 22)) + '" y="22" font-family="Readex Pro, sans-serif" font-size="14" fill="#0F1B2D" text-anchor="' + (ar ? "end" : "start") + '">' + sportWord(k[0]) + '</text>';
  });
  if(hasPlan){
    var pa = lx + (ar ? -1 : 1) * kinds.length * gap;
    svg += '<line x1="' + pa + '" y1="17" x2="' + (pa + (ar ? -18 : 18)) + '" y2="17" stroke="#0F1B2D" stroke-width="2.5" stroke-linecap="round"/>';
    svg += '<text x="' + (pa + (ar ? -26 : 26)) + '" y="22" font-family="Readex Pro, sans-serif" font-size="14" fill="#0F1B2D" text-anchor="' + (ar ? "end" : "start") + '">' + t("hrsPlan") + '</text>';
  }
  weeks.forEach(function(w, i){
    var x = ar ? 570 - i * 72 : 60 + i * 72, y = 206, sum = tot(w);
    var pl = (planned[w.week_start] || 0) / 60, py = 206 - pl / max * 140;
    kinds.forEach(function(k){
      var h = w[k[0]] / max * 140; if(h <= 0) return;
      y -= h; svg += '<rect x="' + x + '" y="' + y.toFixed(1) + '" width="44" height="' + Math.max(h - 2, 1).toFixed(1) + '" rx="3" fill="' + k[1] + '"/>';
    });
    if(sum > 0) svg += '<text x="' + (x + 22) + '" y="' + (y - 6).toFixed(1) + '" font-family="Readex Pro, sans-serif" font-size="13" fill="#0F1B2D" text-anchor="middle">' + (sum >= 10 ? Math.round(sum) : sum.toFixed(1)) + ' ' + t("hrsUnit") + '</text>';
    if(pl > 0) svg += '<line x1="' + (x - 7) + '" y1="' + py.toFixed(1) + '" x2="' + (x + 51) + '" y2="' + py.toFixed(1) + '" stroke="#F6F2EB" stroke-width="5"/><line x1="' + (x - 7) + '" y1="' + py.toFixed(1) + '" x2="' + (x + 51) + '" y2="' + py.toFixed(1) + '" stroke="#0F1B2D" stroke-width="2.5" stroke-linecap="round"/>';
    svg += '<text x="' + (x + 22) + '" y="226" font-family="Readex Pro, sans-serif" font-size="13" fill="#5B6472" text-anchor="middle">' + dayMonth(w.week_start) + '</text>';
  });
  $("hrsSvg").innerHTML = svg + "</svg>"; box.hidden = false;
  // With a plan the chart is "Planned and done", and the older chart of planned time alone gives way to it.
  var h3 = box.querySelector("h3"), nt = box.querySelector("p.note"), k1 = hasPlan ? "hrsH2" : "hrsH", k2 = hasPlan ? "hrsNote2" : "hrsNote";
  if(h3){ h3.setAttribute("data-t", k1); h3.textContent = t(k1); } if(nt){ nt.setAttribute("data-t", k2); nt.textContent = t(k2); }
  if(hasPlan && $("loadChart")) $("loadChart").hidden = true;
}
function drawZones(weeks){
  var box = $("zonesChart"); if(!box) return;
  var tot = function(w){ return w.z1 + w.z2 + w.z3; };
  if(!weeks || !weeks.some(function(w){ return tot(w) > 0; })){ box.hidden = true; return; }
  var ar = LANG === "ar", kinds = [["z1", "#9DB2C7", t("znLow")], ["z2", "#4F6D8F", t("znMod")], ["z3", "#0F1B2D", t("znHigh")]];
  var svg = '<svg viewBox="0 0 640 236" role="img" style="direction:ltr" aria-label="' + t("znH") + '"><line x1="40" y1="206" x2="630" y2="206" stroke="#D9D0C2" stroke-width="1"/>';
  var lx = ar ? 626 : 46;
  kinds.forEach(function(k, n){
    var at = lx + (ar ? -1 : 1) * n * 130;
    svg += '<rect x="' + (ar ? at - 14 : at) + '" y="10" width="14" height="14" rx="3" fill="' + k[1] + '"/>';
    svg += '<text x="' + (at + (ar ? -22 : 22)) + '" y="22" font-family="Readex Pro, sans-serif" font-size="14" fill="#0F1B2D" text-anchor="' + (ar ? "end" : "start") + '">' + k[2] + '</text>';
  });
  weeks.forEach(function(w, i){
    var x = ar ? 570 - i * 72 : 60 + i * 72, y = 206, sum = tot(w);
    if(sum > 0){
      kinds.forEach(function(k){ var h = w[k[0]] / sum * 150; if(h <= 0) return; y -= h; svg += '<rect x="' + x + '" y="' + y.toFixed(1) + '" width="44" height="' + Math.max(h - 2, 1).toFixed(1) + '" rx="3" fill="' + k[1] + '"/>'; });
      svg += '<text x="' + (x + 22) + '" y="48" font-family="Readex Pro, sans-serif" font-size="13" fill="#0F1B2D" text-anchor="middle">' + Math.round(w.z1 / sum * 100) + '%</text>';
    }
    svg += '<text x="' + (x + 22) + '" y="226" font-family="Readex Pro, sans-serif" font-size="13" fill="#5B6472" text-anchor="middle">' + dayMonth(w.week_start) + '</text>';
  });
  $("znSvg").innerHTML = svg + "</svg>"; box.hidden = false;
}
// Distances and paces as words: 21.1 km, 5:42 per km, 2:05 per 100 m, 28.4 km/h.
function kmText(m){ return (m / 1000).toFixed(m >= 100000 ? 0 : 1) + L(" km", " كم"); }
function clock(sec){ sec = Math.round(sec); var m = Math.floor(sec / 60), x = sec % 60; return m + ":" + (x < 10 ? "0" : "") + x; }
function paceText(w){
  var d = Number(w.distance_m) || 0, s = w.duration_s || 0, k = sportKey(w.sport); if(d < 200 || s < 60) return "";
  if(k === "run") return t("wdPace") + " " + clock(s / (d / 1000)) + L(" per km", " لكل كم");
  if(k === "swim") return t("wdPace") + " " + clock(s / (d / 100)) + L(" per 100 m", " لكل 100 م");
  if(k === "bike") return t("wdSpeed") + " " + (d / 1000 / (s / 3600)).toFixed(1) + L(" km/h", " كم/س");
  return "";
}
function workoutDetail(w){
  var parts = [paceText(w)];
  if(w.avg_hr) parts.push(t("wdHr") + " " + Math.round(w.avg_hr));
  var z = [Number(w.minutes_z1) || 0, Number(w.minutes_z2) || 0, Number(w.minutes_z3) || 0];
  if(z[0] + z[1] + z[2] > 0) parts.push([t("znLow") + " " + hm(z[0]), t("znMod") + " " + hm(z[1]), t("znHigh") + " " + hm(z[2])].join(sep()));
  return parts.filter(Boolean).join(sep());
}
/* Remove a workout (18 December 2026): a recording started by mistake can be taken out. The database function workout_remove deletes
   the athlete's own row and remembers its source id, so the next sync does not bring it back. Two taps, and it cannot be undone. */
/* The same effort recorded by two devices (28 December 2026): same sport, started within 10 minutes, and the two overlap for more
   than half of the shorter one. Without the overlap, a watch started by mistake minutes before a real run counted as that run,
   and removing the mistake would have removed the run too. */
function sameEffort(a, b){
  if(a.sport !== b.sport) return false;
  var x = Date.parse(a.started_at) / 1000, y = Date.parse(b.started_at) / 1000, dx = a.duration_s || 0, dy = b.duration_s || 0;
  if(Math.abs(x - y) >= 600) return false;
  return Math.min(x + dx, y + dy) - Math.max(x, y) > Math.min(dx, dy) / 2;
}
/* 28 December 2026, at Dr. Saqer's request: deleting is not on show. A small Edit button sits next to the workout (opener is the
   button it stands beside); a tap on Edit offers Delete workout, and that asks once more before anything goes. */
function removeControl(ids, after, opener){
  var box = el("div",{cls:"wkact"}), panel = el("div",{cls:"wkpanel", hidden:"hidden"});
  var edit = el("button",{type:"button", cls:"btn ghost small wkedit", "aria-expanded":"false", text:L("Edit", "تعديل")});
  if(opener){ box.appendChild(opener); edit.setAttribute("aria-label", L("Edit", "تعديل") + sep() + opener.textContent); }
  box.appendChild(edit); box.appendChild(panel);
  function close(){ panel.innerHTML = ""; panel.hidden = true; edit.setAttribute("aria-expanded", "false"); }
  function offer(){
    panel.innerHTML = ""; panel.hidden = false; edit.setAttribute("aria-expanded", "true");
    var del = el("button",{type:"button", cls:"btn ghost small wkdel", text:L("Delete workout", "حذف التمرين")});
    del.addEventListener("click", function(e){ e.stopPropagation(); confirmDel(); });
    panel.appendChild(del);
  }
  function confirmDel(){
    panel.innerHTML = "";
    panel.appendChild(el("p",{cls:"note", text:L("Delete this workout? It leaves your week, your charts and what your coach reads, and it will not come back from your watch. This cannot be undone.", "هل تريد حذف هذا التمرين؟ سيختفي من أسبوعك ومن الرسوم ومما يقرؤه مدربك، ولن يعود من ساعتك. لا يمكن التراجع عن الحذف.")}));
    var yes = el("button",{type:"button", cls:"btn ghost small wkdel", text:L("Yes, delete it", "نعم، احذفه")}), no = el("button",{type:"button", cls:"btn ghost small", text:L("Keep it", "أبقه")}), msg = el("p",{cls:"note", role:"status"});
    panel.appendChild(el("div",{cls:"wremb"},[yes, no])); panel.appendChild(msg);
    no.addEventListener("click", function(e){ e.stopPropagation(); close(); edit.focus(); });
    yes.addEventListener("click", async function(e){
      e.stopPropagation(); yes.disabled = no.disabled = true;
      var r = null, bad = false;
      for(var i = 0; i < ids.length; i++){ try{ r = await sb.rpc("workout_remove", { p_id:ids[i] }); }catch(x){ r = { error:x }; } if(!r || r.error || r.data !== true) bad = true; }
      if(bad){ yes.disabled = no.disabled = false; msg.textContent = L("The workout could not be deleted. Please try again.", "تعذر حذف التمرين. حاول مرة أخرى."); return; }
      if(after) after();
    });
  }
  edit.addEventListener("click", function(ev){ ev.stopPropagation(); if(panel.hidden) offer(); else close(); });
  return box;
}
/* Heart rate through a workout (18 December 2026). The record comes from the function workout-stream, which reads it from
   Intervals.icu when the member opens the workout; nothing is stored. Drag on the chart, or move the slider under it, to read the
   heart rate at any second. In Arabic time runs right to left, like the other charts. */
var HRDATA = {};
function hmsClock(sec){ sec = Math.max(0, Math.round(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x; }
async function loadHr(id){
  if(HRDATA[id]) return HRDATA[id];
  var out = { none:"unavailable" };
  try{ var r = await callFn("workout-stream", { id:id }); if(r && r.ok){ var j = await r.json(); if(j && j.t && (j.hr || j.v || j.w || j.alt)) out = j; else if(j && j.none) out = { none:j.none }; } }catch(e){}
  if(!out.none) HRDATA[id] = out;
  return out;
}
/* The chart of one workout (build 20261218l): heart rate, pace or speed, power and elevation, each only when the workout has it.
   One line shows at a time, chosen with the buttons above the chart, and the line of numbers reads every value at the chosen moment. */
function last20Of(d){
  var T = d.t, H = d.hr; if(!H) return null; var n = H.length, t1 = T[n - 1]; if(t1 - T[0] < 1800) return null;
  var sum = 0, c = 0; for(var i = n - 1; i >= 0 && T[i] >= t1 - 1200; i--){ if(H[i] != null){ sum += H[i]; c++; } }
  return c >= 300 ? Math.round(sum / c) : null;
}
function paceOf(v, sport){ // speed in meters a second, written the way the sport is read
  if(v == null || v <= 0.2) return null; var k = sportKey(sport);
  if(k === "bike") return (v * 3.6).toFixed(1) + L(" km/h", " كم/س");
  if(k === "swim") return clock(100 / v) + L(" per 100 m", " لكل 100 م");
  return v < 0.9 ? null : clock(1000 / v) + L(" per km", " لكل كم");
}
function drawHrChart(box, d, sport, wid){
  box.innerHTML = "";
  var T = d.t, n = T.length, ar = LANG === "ar", k = sportKey(sport);
  function smooth(a, win){ if(!a) return null; var out = new Array(n), sum = 0, c = 0, q = []; for(var i = 0; i < n; i++){ var x = a[i]; q.push(x); if(x != null){ sum += x; c++; } if(q.length > win){ var y = q.shift(); if(y != null){ sum -= y; c--; } } out[i] = c ? sum / c : null; } return out; }
  var M = [];
  if(d.hr) M.push({ key:"hr", name:L("Heart rate", "النبض"), color:"#B5532F", a:d.hr, fmt:function(v){ return arD(Math.round(v)) + L(" beats a minute", " نبضة في الدقيقة"); }, tick:function(v){ return arD(Math.round(v)); }, pad:5 });
  if(d.v) M.push({ key:"v", name: k === "bike" ? L("Speed", "السرعة") : L("Pace", "الوتيرة"), color:"#2E6B47", a:smooth(d.v, 8), fmt:function(v){ var x = paceOf(v, sport); return x ? arD(x) : L("stopped", "توقف"); }, tick:function(v){ var x = k === "bike" ? (v * 3.6).toFixed(0) : v > 0.5 ? clock((k === "swim" ? 100 : 1000) / v) : ""; return arD(x); }, robust:true });
  if(d.w) M.push({ key:"w", name:L("Power", "القدرة"), color:"#6B3FA0", a:smooth(d.w, 10), fmt:function(v){ return arD(Math.round(v)) + L(" watts", " واط"); }, tick:function(v){ return arD(Math.round(v)); }, robust:true, zero:true });
  if(d.alt) M.push({ key:"alt", name:L("Elevation", "الارتفاع"), color:"#2F6F9F", a:d.alt, fmt:function(v){ return arD(Math.round(v)) + L(" m", " م"); }, tick:function(v){ return arD(Math.round(v)); }, pad:3, area:true });
  if(d.cad){ var cm = k === "run" ? 2 : 1, cu = k === "run" ? L(" steps a minute", " خطوة في الدقيقة") : k === "swim" ? L(" strokes a minute", " ضربة في الدقيقة") : L(" turns a minute", " دورة في الدقيقة");
    M.push({ key:"cad", name:L("Cadence", "الإيقاع"), color:"#8A5A00", a:smooth(d.cad.map(function(x){ return x == null ? null : x * cm; }), 6), fmt:function(v){ return arD(Math.round(v)) + cu; }, tick:function(v){ return arD(Math.round(v)); }, robust:true }); }
  M = M.filter(function(m){ var c = 0; for(var i = 0; i < n; i++) if(m.a[i] != null) c++; m.count = c; return c >= 10; });
  if(!M.length){ box.appendChild(el("p",{cls:"note", text:L("This workout has no record to draw.", "لا يوجد سجل لهذا التمرين.")})); return; }
  var t0 = T[0], t1 = T[n - 1], span = Math.max(1, t1 - t0), NS = "http://www.w3.org/2000/svg";
  function sv(tag, a, text){ var e = document.createElementNS(NS, tag); for(var q in a) e.setAttribute(q, a[q]); if(text != null) e.textContent = text; return e; }
  var W = Math.max(280, Math.min(900, Math.round(box.getBoundingClientRect().width) || 640)), Hh = W < 500 ? 200 : 240, padL = 40, padR = 10, padT = 10, padB = 24, pw = W - padL - padR, ph = Hh - padT - padB;
  function X(t){ var f = (t - t0) / span; return padL + (ar ? 1 - f : f) * pw; }
  var sumP = el("p",{cls:"hrsum"}), tabs = el("div",{cls:"hrtabs", role:"group", "aria-label":L("Choose what the chart shows", "اختر ما يعرضه الرسم")}), read = el("p",{cls:"hrread", role:"status", "aria-live":"polite"}), holder = el("div",{}), slider = el("input",{type:"range", cls:"hrrange", min:"0", max:String(n - 1), step:"1", value:String(n - 1), "aria-label":L("Move through the workout", "تنقل خلال التمرين")});
  if(ar) slider.setAttribute("dir", "rtl");
  var cur = null, dot = null, Y = null, active = M[0], at = n - 1, svg = null;
  function stats(m){ var lo = Infinity, hi = -Infinity, sum = 0, c = 0, vals = []; for(var i = 0; i < n; i++){ var x = m.a[i]; if(x == null) continue; vals.push(x); sum += x; c++; if(x < lo) lo = x; if(x > hi) hi = x; }
    if(m.robust){ vals.sort(function(a, b){ return a - b; }); lo = vals[Math.floor(vals.length * 0.03)]; hi = vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.995))]; if(m.zero) lo = 0; }
    return { lo:lo, hi:hi, avg:sum / c }; }
  function near(m, i){ if(m.a[i] != null) return i; for(var s = 1; s < 120; s++){ if(i - s >= 0 && m.a[i - s] != null) return i - s; if(i + s < n && m.a[i + s] != null) return i + s; } return -1; }
  function show(i){
    at = Math.max(0, Math.min(n - 1, Math.round(i))); slider.value = String(at);
    var parts = [arD(hmsClock(T[at] - t0))];
    M.forEach(function(m){ var q = near(m, at); if(q >= 0) parts.push(m.fmt(m.a[q])); });
    if(d.d && d.d[at] != null && d.d[at] >= 100) parts.push(ar ? arD((d.d[at] / 1000).toFixed(2)).replace(".", "٫") + " كم" : (d.d[at] / 1000).toFixed(2) + " km");
    read.textContent = parts.join(sep());
    if(routeDot && RX){ var rq = at, rpts = routeDot._pts; if(d.lat[rq] == null){ rq = rpts.reduce(function(b, c){ return Math.abs(c - at) < Math.abs(b - at) ? c : b; }, rpts[0]); } routeDot.setAttribute("cx", RX(rq)); routeDot.setAttribute("cy", RY(rq)); }
    var q2 = near(active, at); if(q2 < 0 || !cur) return;
    var x = X(T[at]), st = active._st, y = Y(Math.max(st.lo, Math.min(st.hi, active.a[q2])));
    cur.setAttribute("x1", x); cur.setAttribute("x2", x); dot.setAttribute("cx", x); dot.setAttribute("cy", y);
  }
  function draw(m){
    active = m; holder.innerHTML = "";
    var st = m._st || (m._st = stats(m)), lo = st.lo, hi = st.hi, padv = m.pad || (hi - lo) * 0.06 || 1;
    var yLo = m.zero ? 0 : lo - padv, yHi = hi + padv; if(yHi - yLo < 1e-6) yHi = yLo + 1; st.lo = yLo; st.hi = yHi;
    Y = function(v){ return padT + (1 - (v - yLo) / (yHi - yLo)) * ph; };
    svg = sv("svg",{ viewBox:"0 0 " + W + " " + Hh, class:"hrsvg", role:"img", direction:"ltr", "aria-label":m.name + L(" through the workout", " خلال التمرين") });
    for(var g = 0; g <= 4; g++){ var v = yLo + (yHi - yLo) * g / 4, y = Y(v); svg.appendChild(sv("line",{ x1:padL, x2:W - padR, y1:y, y2:y, stroke:"#E5DED2", "stroke-width":"1" })); svg.appendChild(sv("text",{ x:padL - 6, y:y + 4, "text-anchor":"end", "font-size":"11", fill:"#5B6472" }, m.tick(v))); }
    for(var q = 0; q <= 4; q++){ var tt = t0 + span * q / 4; svg.appendChild(sv("text",{ x:X(tt), y:Hh - 6, "text-anchor": q === 0 ? (ar ? "end" : "start") : q === 4 ? (ar ? "start" : "end") : "middle", "font-size":"11", fill:"#5B6472" }, arD(hmsClock(tt - t0)))); }
    var stride = Math.max(1, Math.ceil(n / 1600)), path = "", pen = false, firstX = null, lastX = null;
    for(var j = 0; j < n; j += stride){
      var mx = null; for(var k2 = j; k2 < Math.min(n, j + stride); k2++){ if(m.a[k2] != null && (mx == null || m.a[k2] > mx)) mx = m.a[k2]; }
      if(mx == null){ pen = false; continue; }
      var px = X(T[j]); if(firstX == null) firstX = px; lastX = px;
      path += (pen ? "L" : "M") + px.toFixed(1) + " " + Y(Math.max(yLo, Math.min(yHi, mx))).toFixed(1); pen = true;
    }
    if(m.area && firstX != null) svg.appendChild(sv("path",{ d:path.replace(/M/g, "L").replace(/^L/, "M") + "L" + lastX.toFixed(1) + " " + (padT + ph) + "L" + firstX.toFixed(1) + " " + (padT + ph) + "Z", fill:m.color, "fill-opacity":"0.14", stroke:"none" }));
    if(m.key === "hr") svg.appendChild(sv("line",{ x1:padL, x2:W - padR, y1:Y(st.avg), y2:Y(st.avg), stroke:"#8A5A00", "stroke-width":"1", "stroke-dasharray":"4 4" }));
    svg.appendChild(sv("path",{ d:path, fill:"none", stroke:m.color, "stroke-width":"1.6", "stroke-linejoin":"round" }));
    cur = sv("line",{ y1:padT, y2:padT + ph, stroke:"#0F1B2D", "stroke-width":"1" }); dot = sv("circle",{ r:"4.5", fill:"#0F1B2D", stroke:"#FFFFFF", "stroke-width":"1.5" });
    svg.appendChild(cur); svg.appendChild(dot);
    function fromPointer(ev){
      var r = svg.getBoundingClientRect(), f = ((ev.clientX - r.left) / r.width * W - padL) / pw; f = Math.max(0, Math.min(1, ar ? 1 - f : f));
      var target = t0 + f * span, a = 0, b = n - 1; while(b - a > 1){ var mid = (a + b) >> 1; if(T[mid] < target) a = mid; else b = mid; }
      show(Math.abs(T[a] - target) <= Math.abs(T[b] - target) ? a : b);
    }
    var down = false;
    svg.addEventListener("pointerdown", function(ev){ down = true; try{ svg.setPointerCapture(ev.pointerId); }catch(e){} fromPointer(ev); });
    svg.addEventListener("pointermove", function(ev){ if(down || ev.pointerType === "mouse") fromPointer(ev); });
    svg.addEventListener("pointerup", function(){ down = false; }); svg.addEventListener("pointercancel", function(){ down = false; });
    holder.appendChild(svg);
    Array.prototype.forEach.call(tabs.children, function(b){ var on = b.getAttribute("data-k") === m.key; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    show(at);
  }
  M.forEach(function(m){ var b = el("button",{type:"button", cls:"hrtab", "data-k":m.key},[el("span",{cls:"hrsw", style:"background:" + m.color, "aria-hidden":"true"}), m.name]); b.addEventListener("click", function(ev){ ev.stopPropagation(); draw(m); }); tabs.appendChild(b); });
  var bits = [], l20 = last20Of(d);
  if(d.hr){ var hs = stats({ a:d.hr }); bits.push(L("Heart rate: average ", "النبض: المتوسط ") + arD(Math.round(hs.avg)) + sep() + L("highest ", "الأعلى ") + arD(Math.round(hs.hi)) + (l20 ? sep() + L("average of the last 20 minutes ", "متوسط آخر 20 دقيقة ") + arD(l20) : "")); }
  if(d.w){ var ws = stats({ a:d.w }); bits.push(L("Power: average ", "القدرة: المتوسط ") + arD(Math.round(ws.avg)) + L(" watts", " واط")); }
  if(d.alt){ var up = 0, al = smooth(d.alt, 15), prev = null; for(var z = 0; z < n; z += 5){ if(al[z] == null) continue; if(prev != null && al[z] > prev) up += al[z] - prev; prev = al[z]; } if(up >= 5) bits.push(L("Climbing: about ", "الصعود: نحو ") + arD(Math.round(up)) + L(" m", " م")); }
  sumP.textContent = bits.join(". ") + (bits.length ? "." : "");
  box.appendChild(sumP); if(M.length > 1) box.appendChild(tabs); box.appendChild(read); box.appendChild(holder); box.appendChild(slider);
  // The route (18 December 2026): the line the workout followed, north at the top, with a dot that moves with the chart. It is drawn
  // from the record alone, with no map behind it, so no outside map service sees where the member trained.
  var routeDot = null, RX = null, RY = null;
  if(d.lat && d.lng){
    var pts = []; for(var ri = 0; ri < n; ri++) if(d.lat[ri] != null && d.lng[ri] != null && Math.abs(d.lat[ri]) < 85) pts.push(ri);
    if(pts.length >= 20){
      // Web Mercator, the projection of the street map tiles, in world units of 256 at zoom 0
      var mx = function(lng){ return (lng + 180) / 360 * 256; }, my = function(lat){ var r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 256; };
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, latMid = 0;
      pts.forEach(function(q){ var x = mx(d.lng[q]), y = my(d.lat[q]); if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; latMid += d.lat[q]; });
      latMid /= pts.length;
      var mPerUnit = 40075016.686 * Math.cos(latMid * Math.PI / 180) / 256, wM = (x1 - x0) * mPerUnit, hM = (y1 - y0) * mPerUnit;
      if(wM > 60 || hM > 60){
        var RW = W, pad = 22, RH = Math.round(Math.max(180, Math.min(W < 500 ? 320 : 400, (RW - 2 * pad) * (y1 - y0) / Math.max(1e-9, x1 - x0) + 2 * pad)));
        var sc = Math.min((RW - 2 * pad) / Math.max(1e-9, x1 - x0), (RH - 2 * pad) / Math.max(1e-9, y1 - y0)); sc = Math.min(sc, Math.pow(2, 17)); // pixels for one world unit, never closer than zoom 17
        var ox = (x0 + x1) / 2 - RW / 2 / sc, oy = (y0 + y1) / 2 - RH / 2 / sc; // world position of the top left corner
        RX = function(q){ return (mx(d.lng[q]) - ox) * sc; }; RY = function(q){ return (my(d.lat[q]) - oy) * sc; };
        var cid = "rc" + Math.random().toString(36).slice(2, 8);
        var rs = sv("svg",{ viewBox:"0 0 " + RW + " " + RH, class:"hrsvg route", role:"img", direction:"ltr", "aria-label":L("The route of this workout, north at the top", "مسار هذا التمرين، والشمال في الأعلى") });
        var defs = sv("defs",{}), cp = sv("clipPath",{ id:cid }); cp.appendChild(sv("rect",{ x:"0", y:"0", width:RW, height:RH, rx:"10" })); defs.appendChild(cp); rs.appendChild(defs);
        rs.appendChild(sv("rect",{ x:"0.5", y:"0.5", width:RW - 1, height:RH - 1, rx:"10", fill:"#FFFFFF", "fill-opacity":"0.55", stroke:"#E5DED2" }));
        var tiles = sv("g",{ "clip-path":"url(#" + cid + ")" }); rs.appendChild(tiles);
        var rstride = Math.max(1, Math.ceil(pts.length / 1500)), rp = "";
        for(var rj = 0; rj < pts.length; rj += rstride) rp += (rj ? "L" : "M") + RX(pts[rj]).toFixed(1) + " " + RY(pts[rj]).toFixed(1);
        var casing = sv("path",{ d:rp, fill:"none", stroke:"#FFFFFF", "stroke-width":"5.5", "stroke-linejoin":"round", "stroke-linecap":"round", "stroke-opacity":"0" }); rs.appendChild(casing);
        rs.appendChild(sv("path",{ d:rp, fill:"none", stroke:"#0F1B2D", "stroke-width":"2.6", "stroke-linejoin":"round", "stroke-linecap":"round" }));
        var pA = pts[0], pZ = pts[pts.length - 1];
        rs.appendChild(sv("circle",{ cx:RX(pA), cy:RY(pA), r:"6", fill:"#2E6B47", stroke:"#FFFFFF", "stroke-width":"2" }));
        rs.appendChild(sv("circle",{ cx:RX(pZ), cy:RY(pZ), r:"6", fill:"#FFFFFF", stroke:"#0F1B2D", "stroke-width":"2.5" }));
        var mPerPx = mPerUnit / sc, nice = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter(function(m){ return m / mPerPx <= RW * 0.4; }).pop() || 20;
        var barBg = sv("rect",{ x:pad - 6, y:RH - 24, width:nice / mPerPx + 60, height:18, rx:"4", fill:"#FFFFFF", "fill-opacity":"0" }); rs.appendChild(barBg);
        rs.appendChild(sv("line",{ x1:pad, x2:pad + nice / mPerPx, y1:RH - 12, y2:RH - 12, stroke:"#3B4451", "stroke-width":"2" }));
        rs.appendChild(sv("text",{ x:pad + nice / mPerPx + 6, y:RH - 8, "font-size":"11", fill:"#3B4451" }, arD(nice >= 1000 ? nice / 1000 : nice) + (nice >= 1000 ? L(" km", " كم") : L(" m", " م"))));
        routeDot = sv("circle",{ r:"6", fill:"#B5532F", stroke:"#FFFFFF", "stroke-width":"2" }); rs.appendChild(routeDot);
        routeDot._pts = pts;
        box.appendChild(el("p",{cls:"hrsum rth", text:L("Route. Green is the start, the ring is the finish, and the dot follows the chart.", "المسار. الأخضر هو البداية، والحلقة هي النهاية، والنقطة تتبع الرسم.")}));
        box.appendChild(rs);
        /* The street map (build 20261218l) is the member's own choice: the tiles come from OpenStreetMap, whose servers then see
           the area of this route, so nothing is asked of them until the member turns the map on. The choice is remembered on this
           device (localStorage am-map). Tiles are placed by hand, with no map library, at the zoom nearest the route's scale. */
        var mapOn = false, mapLine = el("p",{cls:"note maprow"}), mapBtn = el("button",{type:"button", cls:"linkbtn"}), credit = el("span",{cls:"mapcredit"});
        function drawTiles(on){
          mapOn = on; tiles.innerHTML = ""; casing.setAttribute("stroke-opacity", on ? "0.9" : "0"); barBg.setAttribute("fill-opacity", on ? "0.8" : "0");
          mapBtn.textContent = on ? L("Hide the street map", "إخفاء خريطة الشوارع") : L("Show the street map", "إظهار خريطة الشوارع");
          credit.innerHTML = "";
          if(on){ credit.appendChild(document.createTextNode(" " + L("Map data", "بيانات الخريطة") + " \u00A9 ")); credit.appendChild(el("a",{href:"https://www.openstreetmap.org/copyright", target:"_blank", rel:"noopener", text:"OpenStreetMap"})); }
          else credit.textContent = " " + L("The map comes from OpenStreetMap, which then sees the area of this route.", "الخريطة من OpenStreetMap، وسيرى عندها منطقة هذا المسار.");
          if(!on) return;
          var z = Math.max(1, Math.min(18, Math.round(Math.log(sc) / Math.LN2))), ts = sc * 256 / Math.pow(2, z), nt = Math.pow(2, z); // ts: one tile in pixels on screen
          var tx0 = Math.floor(ox * nt / 256), ty0 = Math.floor(oy * nt / 256), tx1 = Math.floor((ox + RW / sc) * nt / 256), ty1 = Math.floor((oy + RH / sc) * nt / 256);
          if((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 48) return;
          for(var ty = ty0; ty <= ty1; ty++) for(var tx = tx0; tx <= tx1; tx++){
            if(ty < 0 || ty >= nt) continue; var wx = ((tx % nt) + nt) % nt;
            tiles.appendChild(sv("image",{ href:"https://tile.openstreetmap.org/" + z + "/" + wx + "/" + ty + ".png", x:((tx * 256 / nt - ox) * sc).toFixed(2), y:((ty * 256 / nt - oy) * sc).toFixed(2), width:(ts + 0.6).toFixed(2), height:(ts + 0.6).toFixed(2), preserveAspectRatio:"none" }));
          }
        }
        mapBtn.addEventListener("click", function(ev){ ev.stopPropagation(); var on = !mapOn; try{ localStorage.setItem("am-map", on ? "1" : "0"); }catch(e){} drawTiles(on); });
        mapLine.appendChild(mapBtn); mapLine.appendChild(credit); box.appendChild(mapLine);
        var want = false; try{ want = localStorage.getItem("am-map") === "1"; }catch(e){}
        drawTiles(want);
      }
    }
  }
  box.appendChild(el("p",{cls:"note", text:L("Drag across the chart or move the slider to read every value at any moment." + (d.hr ? " On the heart rate line, the dashed line is the average." : ""), "اسحب على الرسم أو حرك المؤشر لقراءة كل القيم في أي لحظة." + (d.hr ? " في خط النبض، الخط المتقطع هو المتوسط." : ""))}));
  slider.addEventListener("input", function(){ show(Number(slider.value)); });
  draw(M[0]);
  var tb = testControl(d, sport, wid, l20); if(tb) box.appendChild(tb);
}
/* A workout as the fitness test (18 December 2026, Dr. Saqer's decision): the threshold heart rate is the average of the last 20
   minutes of an all out effort (Friel; inside a race the effort lasts about an hour). The member confirms it was all out. A run
   saves as run_test, with the threshold pace as the average pace for an effort up to 40 minutes and Riegel's formula to one hour
   for a longer one, written as the distance covered in 30 minutes, which is the form the insights function reads. A ride saves as
   bike_hr_test. data.source says where it came from. */
function testFromWorkout(d, sport, wid, l20, source){
  var k = sportKey(sport), T = d.t, n = T.length, secs = T[n - 1] - T[0], dist = d.d ? d.d[n - 1] : 0;
  if(k === "bike") return { kind:"bike_hr_test", data:{ hr_last20:l20, source:source, workout_id:wid } };
  if(k !== "run" || !dist || dist < 3000) return null;
  var tp = secs <= 2400 ? secs / (dist / 1000) : 3600 / ((dist * Math.pow(3600 / secs, 1 / 1.06)) / 1000);
  if(!(tp > 150 && tp < 720)) return null;
  return { kind:"run_test", data:{ hr_last20:l20, distance_m:Math.round(1800 / tp * 1000), source:source, workout_id:wid, race_distance_m:Math.round(dist), race_time_s:Math.round(secs) }, tp:tp };
}
var FITUSED = null; // the member's saved results, read once and again after a save, so a workout already used says so
async function fitUsed(){
  if(!FITUSED) FITUSED = (async function(){ try{ var r = await sb.from("fitness_results").select("id,day,kind,data").eq("user_id", STATE.user.id).order("day",{ascending:false}).limit(40); return (r && r.data) || []; }catch(e){ return []; } })();
  return FITUSED;
}
function testControl(d, sport, wid, l20){
  if(!sb || !STATE.user || !wid || !l20 || (d._day && d._day < addDays(todayStr(), -42))) return null; // the same six weeks as the test form
  var res = testFromWorkout(d, sport, wid, l20, "workout"); if(!res) return null;
  var box = el("div",{cls:"wrem"});
  function usedLine(){ box.innerHTML = ""; box.appendChild(el("p",{cls:"note", role:"status", text:L("This workout is your fitness test. Threshold heart rate " + l20 + (res.tp ? ", threshold pace " + clock(res.tp) + " per km" : "") + ". You can delete it under Fitness tests in Training settings.", "هذا التمرين هو اختبار لياقتك. عتبة النبض " + arD(l20) + (res.tp ? "، وعتبة الوتيرة " + arD(clock(res.tp)) + " لكل كم" : "") + ". يمكنك حذفه من اختبارات اللياقة في إعدادات التدريب.")})); }
  // the same effort from a second device counts as the same test: same day, same kind and the same last 20 minutes
  fitUsed().then(function(rows){ if(rows.some(function(r){ return r.kind === res.kind && r.data && (r.data.workout_id === wid || (r.day === d._day && Number(r.data.hr_last20) === l20)); })) usedLine(); else box.appendChild(ask); });
  var ask = el("button",{type:"button", cls:"linkbtn", text:L("Use this workout as my fitness test", "استخدم هذا التمرين كاختبار لياقة")});
  ask.addEventListener("click", function(ev){
    ev.stopPropagation(); box.innerHTML = "";
    box.appendChild(el("p",{cls:"note", text:L("Use it only if this was an all out effort: 30 minutes or more on your own as hard as you could hold, or a race of about an hour. Your threshold heart rate becomes " + l20 + ", the average of the last 20 minutes" + (res.tp ? ", and your threshold pace " + clock(res.tp) + " per km" : "") + ". Your zones update within the hour, and you can delete the result under Fitness tests.", "استخدمه فقط إذا كان مجهودا بأقصى ما تستطيع: 30 دقيقة أو أكثر وحدك بأقصى جهد تتحمله، أو سباقا مدته نحو ساعة. تصبح عتبة نبضك " + arD(l20) + "، وهي متوسط آخر 20 دقيقة" + (res.tp ? "، وعتبة وتيرتك " + arD(clock(res.tp)) + " لكل كم" : "") + ". تتحدث مناطقك خلال ساعة، ويمكنك حذف النتيجة من اختبارات اللياقة.")}));
    var yes = el("button",{type:"button", cls:"btn ghost small", text:L("Yes, it was all out", "نعم، كان بأقصى جهد")}), no = el("button",{type:"button", cls:"btn ghost small", text:L("No", "لا")}), msg = el("p",{cls:"note", role:"status"});
    box.appendChild(el("div",{cls:"wremb"},[yes, no])); box.appendChild(msg);
    no.addEventListener("click", function(e){ e.stopPropagation(); box.innerHTML = ""; box.appendChild(ask); });
    yes.addEventListener("click", async function(e){
      e.stopPropagation(); yes.disabled = no.disabled = true;
      var r = await sb.from("fitness_results").insert({ user_id:STATE.user.id, day:d._day || todayStr(), kind:res.kind, data:res.data });
      if(r.error){ yes.disabled = no.disabled = false; msg.textContent = t("eNet"); return; }
      if(res.kind === "run_test" && res.data.race_distance_m >= 3000 && res.data.race_distance_m < 42000) await sb.from("fitness_results").insert({ user_id:STATE.user.id, day:d._day || todayStr(), kind:"race", data:{ distance_m:res.data.race_distance_m, time_s:res.data.race_time_s, source:"workout", workout_id:wid } });
      FITUSED = null; usedLine();
    });
  });
  return box;
}
/* The race standard (18 December 2026, Dr. Saqer's decision "keep this way as a standard for all"): when a member entered a race
   on a day of the last 14 days and the watch sent a run of 50 to 90 minutes from that day, the threshold comes from that run
   without the member entering anything, and one message says where it came from. Friel: an effort inside a race gives a threshold
   heart rate when it lasts about an hour. It runs once a visit, never replaces a result saved on or after the race day, and
   localStorage am-race-test-<day> keeps it from saving the same race twice on one device. */
var RACE_AUTO = false;
async function autoRaceTest(){
  if(RACE_AUTO || !sb || !STATE.user) return; RACE_AUTO = true;
  try{
    var today = todayStr(), day = null;
    for(var i = 0; i <= 14 && !day; i++){ var dd = addDays(today, -i); if(raceOn(dd)) day = dd; }
    if(!day) return;
    var key = "am-race-test-" + day; try{ if(localStorage.getItem(key)) return; }catch(e){}
    var have = await sb.from("fitness_results").select("id").eq("user_id", STATE.user.id).gte("day", day).in("kind", ["run_test", "race"]).limit(1);
    if(have.error) return;
    if((have.data || []).length){ try{ localStorage.setItem(key, "1"); }catch(e){} return; }
    var wk = (await sb.from("workouts").select("id,started_at,sport,duration_s,duplicate_of").eq("user_id", STATE.user.id).eq("sport", "run").gte("started_at", addDays(day, -1) + "T12:00:00Z").lte("started_at", addDays(day, 1) + "T12:00:00Z")).data || [];
    wk = wk.filter(function(w){ return !w.duplicate_of && bahrainDay(w.started_at) === day && w.duration_s >= 3000 && w.duration_s <= 5400; }).sort(function(a, b){ return b.duration_s - a.duration_s; });
    if(!wk.length) return;
    var d = await loadHr(wk[0].id); if(d.none) return;
    var l20 = last20Of(d), res = l20 ? testFromWorkout(d, "run", wk[0].id, l20, "race") : null; if(!res) return;
    var r = await sb.from("fitness_results").insert({ user_id:STATE.user.id, day:day, kind:res.kind, data:res.data });
    if(r.error) return;
    // the race itself, with its real distance and time, which the finish time estimate reads in place of the 30 minute form
    if(res.data.race_distance_m >= 3000 && res.data.race_distance_m < 42000) await sb.from("fitness_results").insert({ user_id:STATE.user.id, day:day, kind:"race", data:{ distance_m:res.data.race_distance_m, time_s:res.data.race_time_s, source:"race", workout_id:res.data.workout_id } });
    FITUSED = null;
    try{ localStorage.setItem(key, "1"); }catch(e){}
    banner(L("Your training zones now come from your race on " + shortDate(day) + ": threshold heart rate " + l20 + ", the average of its last 20 minutes. Your zones update within the hour. You can delete this under Fitness tests in Training settings.", "مناطق تدريبك مأخوذة الآن من سباقك بتاريخ " + shortDate(day) + ": عتبة النبض " + arD(l20) + "، وهي متوسط آخر 20 دقيقة منه. تتحدث مناطقك خلال ساعة. يمكنك حذف النتيجة من اختبارات اللياقة في إعدادات التدريب."));
  }catch(e){}
}
async function hrInto(box, id, sport, day){
  if(box.getAttribute("data-done")) return; box.setAttribute("data-done", "1");
  box.appendChild(el("p",{cls:"note", text:L("Loading the heart rate record.", "جار تحميل سجل النبض.")}));
  var d = await loadHr(id);
  if(d.none){
    box.innerHTML = ""; if(d.none === "unavailable" || d.none === "busy") box.removeAttribute("data-done");
    box.appendChild(el("p",{cls:"note", text: d.none === "no_heart_rate" || d.none === "no_record" ? L("This workout has no heart rate record.", "لا يوجد سجل نبض لهذا التمرين.") : d.none === "not_connected" ? L("The heart rate chart needs your Intervals.icu connection. Connect it on the Watch and devices page.", "رسم النبض يحتاج إلى اتصال Intervals.icu. فعّل الاتصال من صفحة الساعة والأجهزة.") : L("The heart rate record could not be loaded just now. Close this workout and open it again to retry.", "تعذر تحميل سجل النبض الآن. أغلق هذا التمرين وافتحه مجددا للمحاولة.")}));
    return;
  }
  d._day = day || todayStr();
  drawHrChart(box, d, sport, id);
}
/* ---------- one workout, full page (20 December 2026) ----------
   At Dr. Saqer's request: tapping a workout anywhere on Progress opens its own page, the way Garmin Connect does: the summary
   (distance, time, pace or speed, heart rate, climbing, power, cadence, calories, load), the coach's note on it, the chart with
   heart rate, pace, power, elevation and cadence, the route, splits every kilometer (every 100 m in the pool, every 5 km on the
   bike), the laps from the watch and the time at each intensity. The record comes from workout-stream v4 and is not stored. */
var WSHEET = null;
function wsTile(label, val){ return val ? el("div",{cls:"wtile"},[el("span",{cls:"l", text:label}), el("span",{cls:"v", dir:"ltr", text:val})]) : null; }
function wsPace(v, k){ if(!v || v <= 0.2) return "-"; if(k === "bike") return (v * 3.6).toFixed(1); if(k === "swim") return clock(100 / v); return v < 0.9 ? "-" : clock(1000 / v); }
function wsSplits(d, k){
  if(!d.d) return [];
  var unit = k === "swim" ? 100 : k === "bike" ? 5000 : 1000, T = d.t, D = d.d, H = d.hr, A = d.alt, out = [], next = unit, i0 = 0, n = T.length;
  for(var i = 0; i < n; i++){
    if(D[i] == null) continue;
    if(D[i] >= next || i === n - 1){
      var dist = D[i] - (D[i0] || 0), sec = T[i] - T[i0]; if(dist < unit * 0.25 || sec <= 0){ break; }
      var hs = 0, hc = 0; if(H) for(var j = i0; j <= i; j++) if(H[j] != null){ hs += H[j]; hc++; }
      var el0 = A && A[i0] != null && A[i] != null ? A[i] - A[i0] : null;
      out.push({ n:out.length + 1, dist:dist, sec:sec, v:dist / sec, hr:hc ? Math.round(hs / hc) : null, elev:el0 });
      i0 = i; next += unit;
    }
  }
  return out;
}
function wsTable(heads, rows){
  var tb = el("table",{cls:"wstab"}), th = el("tr",{}); heads.forEach(function(h){ th.appendChild(el("th",{scope:"col", text:h})); }); tb.appendChild(el("thead",{},[th]));
  var body = el("tbody",{}); rows.forEach(function(r){ var tr = el("tr",{}); r.forEach(function(c, i){ tr.appendChild(el(i ? "td" : "th", i ? {dir:"ltr", text:c == null ? "-" : String(c)} : {scope:"row", text:String(c)})); }); body.appendChild(tr); });
  tb.appendChild(body); return el("div",{cls:"wstabw"},[tb]);
}
function closeWorkout(fromPop){
  if(!WSHEET) return; WSHEET.remove(); WSHEET = null; document.documentElement.classList.remove("wsopen");
  if(!fromPop && history.state && history.state.wsheet) history.back();
}
window.addEventListener("popstate", function(){ if(WSHEET) closeWorkout(true); });
document.addEventListener("keydown", function(e){ if(e.key === "Escape" && WSHEET) closeWorkout(); });
async function openWorkout(w, raw, rem){ // rem {ids, after}: the way to remove it when it was opened from My week
  if(!w || !w.id) return;
  closeWorkout(true);
  var k = sportKey(w.sport), ar = LANG === "ar";
  var sh = el("div",{cls:"wsheet", role:"dialog", "aria-modal":"true", "aria-label":L("Workout details", "تفاصيل التمرين")});
  var bar = el("div",{cls:"wsbar"}), back = el("button",{type:"button", cls:"wsback", text:L("Back", "رجوع")});
  back.addEventListener("click", function(){ closeWorkout(); });
  bar.appendChild(back); bar.appendChild(el("span",{cls:"wsbt", text:sportWord(w.sport)}));
  var body = el("div",{cls:"wsbody"});
  sh.appendChild(bar); sh.appendChild(body); document.body.appendChild(sh); WSHEET = sh; document.documentElement.classList.add("wsopen");
  try{ history.pushState({ wsheet:1 }, ""); }catch(e){}
  back.focus();
  var when = ""; try{ when = new Intl.DateTimeFormat(ar ? "ar-BH-u-nu-arab" : "en-GB",{ timeZone:"Asia/Bahrain", weekday:"long", day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit" }).format(new Date(w.started_at)); }catch(e){}
  var head = el("div",{cls:"wshead"},[sportDot(w.sport), el("div",{},[el("h2",{cls:"wsname", text:sportWord(w.sport)}), el("p",{cls:"wsmeta", text:when + (w.device_name ? sep() + w.device_name : "")})])]);
  body.appendChild(head);
  var tiles = el("div",{cls:"wstiles"}); body.appendChild(tiles);
  function drawTiles(sum){
    tiles.innerHTML = ""; sum = sum || {};
    var dist = Number(sum.distance || w.distance_m) || 0, mov = Number(sum.moving || w.duration_s) || 0, v = dist && mov ? dist / mov : 0;
    var cm = k === "run" ? 2 : 1;
    [ wsTile(L("Distance", "المسافة"), dist ? (k === "swim" ? Math.round(dist) + " m" : kmText(dist)) : ""),
      wsTile(L("Time", "الوقت"), mov ? hmsClock(mov) : ""),
      wsTile(k === "bike" ? L("Average speed", "متوسط السرعة") : L("Average pace", "متوسط الوتيرة"), v ? wsPace(v, k) + (k === "bike" ? " km/h" : k === "swim" ? " /100 m" : " /km") : ""),
      wsTile(L("Average heart rate", "متوسط النبض"), sum.hr_avg || w.avg_hr ? Math.round(sum.hr_avg || w.avg_hr) + " bpm" : ""),
      wsTile(L("Highest heart rate", "أعلى نبض"), sum.hr_max ? Math.round(sum.hr_max) + " bpm" : ""),
      wsTile(L("Climbing", "الصعود"), sum.gain ? Math.round(sum.gain) + " m" : ""),
      wsTile(L("Average power", "متوسط القدرة"), sum.watts ? Math.round(sum.watts) + " W" + (sum.np ? " (" + Math.round(sum.np) + " NP)" : "") : ""),
      wsTile(L("Cadence", "الإيقاع"), sum.cadence ? Math.round(sum.cadence * cm) + (k === "run" ? " spm" : k === "swim" ? " spm" : " rpm") : ""),
      wsTile(L("Calories", "السعرات"), sum.calories ? Math.round(sum.calories) + " kcal" : ""),
      wsTile(L("Training load", "حمل التدريب"), sum.load || w.load ? String(Math.round(sum.load || w.load)) : ""),
      wsTile(L("Pool length", "طول المسبح"), k === "swim" && sum.pool ? Math.round(sum.pool) + " m" : "")
    ].forEach(function(x){ if(x) tiles.appendChild(x); });
  }
  drawTiles(null);
  var note = el("div",{cls:"wsnote", hidden:"hidden"}); body.appendChild(note);
  if(sb){ sb.from("workout_notes").select("text_en,text_ar").eq("workout_id", w.id).maybeSingle().then(function(r){ if(r && r.data){ note.appendChild(el("p",{cls:"micro", text:L("From your coach", "من مدربك")})); note.appendChild(el("p",{text: ar ? r.data.text_ar : r.data.text_en})); note.hidden = false; } }, function(){}); }
  var chartH = el("h3",{text:L("Chart", "الرسم البياني")}), chart = el("div",{cls:"hrbox wschart"});
  body.appendChild(chartH); body.appendChild(chart);
  var splitsBox = el("div",{}), lapsBox = el("div",{}), zoneBox = el("div",{}), remBox = el("div",{cls:"wsrem"});
  body.appendChild(splitsBox); body.appendChild(lapsBox); body.appendChild(zoneBox); body.appendChild(remBox);
  // time at each intensity, from the row itself
  var z = [Number(w.minutes_z1) || 0, Number(w.minutes_z2) || 0, Number(w.minutes_z3) || 0], zt = z[0] + z[1] + z[2];
  if(zt > 0){
    zoneBox.appendChild(el("h3",{text:L("Time at each intensity", "الوقت في كل شدة")}));
    [[t("znLow"), z[0], "#2E6B47"], [t("znMod"), z[1], "#8A5A00"], [t("znHigh"), z[2], "#B5532F"]].forEach(function(r){
      var pct = Math.round(r[1] / zt * 100);
      zoneBox.appendChild(el("div",{cls:"wsz"},[el("span",{cls:"l", text:r[0]}), el("span",{cls:"b"},[el("i",{style:"width:" + pct + "%;background:" + r[2]})]), el("span",{cls:"v", dir:"ltr", text:hm(r[1]) + " (" + pct + "%)"})]));
    });
  }
  if(sb && raw) remBox.appendChild(removeControl(raw.filter(function(x){ return x.id === w.id || sameEffort(x, w); }).map(function(x){ return x.id; }), function(){ closeWorkout(); drawProgressData(); }));
  if(sb && rem) remBox.appendChild(removeControl(rem.ids, function(){ closeWorkout(); rem.after(); }));
  if(!sb){ chart.appendChild(el("p",{cls:"note", text:L("The chart shows for a signed in member.", "يظهر الرسم للعضو بعد تسجيل الدخول.")})); return; }
  chart.appendChild(el("p",{cls:"note", text:L("Loading the workout record.", "جار تحميل سجل التمرين.")}));
  var d = await loadHr(w.id);
  if(WSHEET !== sh) return;
  if(d.none){ chart.innerHTML = ""; chart.appendChild(el("p",{cls:"note", text: d.none === "not_connected" ? L("The chart needs your Intervals.icu connection. Connect it on the Watch and devices page.", "الرسم يحتاج إلى اتصال Intervals.icu. فعّله من صفحة الساعة والأجهزة.") : d.none === "no_record" || d.none === "no_heart_rate" ? L("This workout has no second by second record, for example because it was uploaded as a file.", "لا يوجد سجل ثانية بثانية لهذا التمرين، مثلا لأنه رُفع كملف.") : L("The record could not be loaded just now. Close this page and open the workout again.", "تعذر تحميل السجل الآن. أغلق الصفحة وافتح التمرين مجددا.")})); return; }
  if(d.sum){ drawTiles(d.sum); if(d.sum.name && !/^(Indoor |Outdoor )?(Running|Cycling|Swimming|Pool Swim|Run|Ride|Swim)$/i.test(d.sum.name)) $q(head, ".wsname").textContent = d.sum.name; }
  d._day = bahrainDay(w.started_at);
  // A treadmill run is corrected at the end (the runner enters the real distance), and the watch then saves that distance while the
  // second by second record keeps the uncorrected one. When the two differ by more than 2 percent, the record, the splits and the
  // laps are scaled to the saved distance, so they agree with Garmin Connect (20 December 2026).
  if(d.sum && d.sum.distance && d.d && !d._scaled){
    var lastD = null; for(var q = d.d.length - 1; q >= 0; q--){ if(d.d[q] != null){ lastD = d.d[q]; break; } }
    var f = lastD ? d.sum.distance / lastD : 1;
    if(lastD && Math.abs(f - 1) > 0.02 && f > 0.5 && f < 1.5){
      d.d = d.d.map(function(x){ return x == null ? null : x * f; });
      if(d.v) d.v = d.v.map(function(x){ return x == null ? null : x * f; });
      if(d.laps) d.laps.forEach(function(l){ if(l.dist) l.dist *= f; if(l.v) l.v *= f; });
      d._scaled = f;
    }
  }
  chart.innerHTML = ""; drawHrChart(chart, d, w.sport, w.id);
  var sp = wsSplits(d, k);
  if(sp.length > 1){
    var unitL = k === "swim" ? L("Splits every 100 m", "كل ١٠٠ م") : k === "bike" ? L("Splits every 5 km", "كل ٥ كم") : L("Splits every kilometer", "كل كيلومتر");
    splitsBox.appendChild(el("h3",{text:unitL}));
    var heads = [ k === "swim" ? "100 m" : "km", L("Time", "الوقت"), k === "bike" ? "km/h" : k === "swim" ? "/100 m" : "/km", L("Heart rate", "النبض") ];
    if(d.alt && k !== "swim") heads.push(L("Climb", "الصعود"));
    splitsBox.appendChild(wsTable(heads, sp.map(function(r){ var row = [ k === "swim" ? r.n * 100 : k === "bike" ? r.n * 5 : (r.dist < 990 ? (r.n - 1 + r.dist / 1000).toFixed(2) : r.n), hmsClock(r.sec), wsPace(r.v, k), r.hr ]; if(d.alt && k !== "swim") row.push(r.elev == null ? null : (r.elev > 0 ? "+" : "") + Math.round(r.elev) + " m"); return row; })));
  }
  if(d.laps && d.laps.length){
    lapsBox.appendChild(el("h3",{text:L("Laps from your watch", "الأشواط من ساعتك")}));
    var hasW = d.laps.some(function(l){ return l.w; }), hasC = d.laps.some(function(l){ return l.cad; }), cm2 = k === "run" ? 2 : 1;
    var lh = [ "#", L("Distance", "المسافة"), L("Time", "الوقت"), k === "bike" ? "km/h" : k === "swim" ? "/100 m" : "/km", L("Heart rate", "النبض"), L("Highest", "الأعلى") ];
    if(hasC) lh.push(L("Cadence", "الإيقاع")); if(hasW) lh.push("W");
    lapsBox.appendChild(wsTable(lh, d.laps.map(function(l, i){
      var row = [ String(i + 1), l.dist ? (k === "swim" ? Math.round(l.dist) + " m" : (l.dist / 1000).toFixed(2) + " km") : null, l.time ? hmsClock(l.time) : null, l.v ? wsPace(l.v, k) : (l.dist && l.time ? wsPace(l.dist / l.time, k) : null), l.hr ? Math.round(l.hr) : null, l.hr_max ? Math.round(l.hr_max) : null ];
      if(hasC) row.push(l.cad ? Math.round(l.cad * cm2) : null); if(hasW) row.push(l.w ? Math.round(l.w) : null); return row;
    })));
    var labeled = d.laps.filter(function(l){ return l.label; });
    if(labeled.length) lapsBox.appendChild(el("ol",{cls:"wslabels"}, d.laps.map(function(l){ return el("li",{text:l.label || "-"}); })));
  }
}
function $q(root, sel){ return root.querySelector(sel); }
function wireOpen(node, w, raw){ function go2(ev){ if(ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ") return; ev.preventDefault(); openWorkout(w, raw); } node.addEventListener("click", go2); node.addEventListener("keydown", go2); }
function drawBests(wk){
  var box = $("pgBests"); if(!box) return;
  var rows = [["run", "bestRun"], ["bike", "bestBike"], ["swim", "bestSwim"]].map(function(k){
    var b = wk.filter(function(w){ return sportKey(w.sport) === k[0] && Number(w.distance_m) > 0; }).sort(function(x, y){ return Number(y.distance_m) - Number(x.distance_m); })[0];
    return b ? [k[0], t(k[1]), b] : null;
  }).filter(Boolean);
  if(!rows.length){ box.hidden = true; return; }
  var ul = $("bestList"); ul.innerHTML = "";
  rows.forEach(function(r){
    var li = el("li",{cls:"wopen", role:"button", tabindex:"0", title:t("wdMore")},[el("span",{},[sportDot(r[0]), document.createTextNode(" " + r[1] + sep() + kmText(Number(r[2].distance_m)) + sep() + hm((r[2].duration_s || 0) / 60))]), el("span",{cls:"attrib", text:shortDate(bahrainDay(r[2].started_at))})]); wireOpen(li, r[2], DUPS.all || wk); ul.appendChild(li);
  });
  box.hidden = false;
}
/* The month: one cell a day, Sunday first. A filled dot is a workout from the watch or a session marked Done, a ring is a session
   still to come. A past session that was not done gets no mark at all (game layer rule 9). */
/* The calendar on Progress (Workouts tab). Month, Week or Day, chosen with three buttons (20 December 2026, at Dr. Saqer's request).
   MONTH.ref is a day inside the period on screen; Previous and Next move by a month, a week (Sunday to Saturday) or a day. */
var MONTH = { mode:"month", ref:"", wk:[], sel:"" };
function calRange(){
  var r = MONTH.ref || todayStr(), first, last;
  if(MONTH.mode === "week"){ first = sundayOf(r); last = addDays(first, 6); }
  else if(MONTH.mode === "day"){ first = last = r; }
  else { first = r.slice(0, 8) + "01"; var d = new Date(first + "T00:00:00Z"); last = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); }
  return { first:first, last:last };
}
function calStep(n){
  var r = MONTH.ref || todayStr();
  if(MONTH.mode === "week") MONTH.ref = addDays(r, 7 * n);
  else if(MONTH.mode === "day") MONTH.ref = addDays(r, n);
  else { var d = new Date(r.slice(0, 8) + "01T00:00:00Z"); MONTH.ref = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))); }
  MONTH.sel = ""; drawMonth();
}
async function drawMonth(){
  var box = $("pgMonth"); if(!box || !sb) return;
  var today = todayStr(); if(!MONTH.ref) MONTH.ref = today;
  var R = calRange(), first = R.first, last = R.last, mode = MONTH.mode;
  var ses = [], done = {};
  try{
    var vr = (await sb.from("sessions").select("id,day,sport,minutes,title_en,title_ar,intensity,plans!inner(status,week_start)").eq("user_id", STATE.user.id).gte("day", first).lte("day", last).in("plans.status", ["approved","sent"]).order("day")).data || [];
    var latest = {}; vr.forEach(function(x){ var w = x.plans && x.plans.week_start; if(!latest[x.day] || w > latest[x.day]) latest[x.day] = w; });
    ses = vr.filter(function(x){ return (!x.plans || x.plans.week_start === latest[x.day]) && isWork(x); });
    var ids = ses.filter(function(x){ return x.day <= today; }).map(function(x){ return x.id; });
    if(ids.length) ((await sb.from("session_done").select("session_id").in("session_id", ids)).data || []).forEach(function(d){ done[d.session_id] = true; });
  }catch(e){}
  if(MONTH.mode !== mode || calRange().first !== first) return; // the choice changed while this was loading
  var wk = MONTH.wk.filter(function(w){ var d = bahrainDay(w.started_at); return d >= first && d <= last && (w.duration_s || 0) >= 300; });
  if(!MONTH.wk.length && !ses.length && first <= today && today <= last && mode === "month"){ box.hidden = true; return; }
  var COL = {swim:"#2F6F9F", bike:"#B5532F", run:"#2E6B47", other:"#5B6472"};
  var fmt = function(o, d){ try{ return new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB", Object.assign({timeZone:"UTC"}, o)).format(new Date(d + "T00:00:00Z")); }catch(e){ return d; } };
  var title = mode === "month" ? fmt({month:"long", year:"numeric"}, first)
    : mode === "week" ? fmt({day:"numeric", month:"short"}, first) + L(" to ", " إلى ") + fmt({day:"numeric", month:"short"}, last)
    : fmt({weekday:"long", day:"numeric", month:"long"}, first);
  $("moTitle").textContent = title;
  // The three buttons
  var modes = $("moModes"); modes.innerHTML = ""; modes.setAttribute("aria-label", L("Show a month, a week or a day", "اعرض شهرا أو أسبوعا أو يوما"));
  [["month", L("Month", "شهر")], ["week", L("Week", "أسبوع")], ["day", L("Day", "يوم")]].forEach(function(m){
    var b = el("button",{type:"button", cls:"hrtab" + (mode === m[0] ? " on" : ""), "aria-pressed": mode === m[0] ? "true" : "false", text:m[1]});
    b.addEventListener("click", function(){ if(MONTH.mode === m[0]) return; MONTH.ref = MONTH.sel || ((today >= first && today <= last) ? today : first); MONTH.mode = m[0]; MONTH.sel = ""; drawMonth(); });
    modes.appendChild(b);
  });
  var back = $("moToday"), onNow = first <= today && today <= last;
  back.textContent = mode === "month" ? L("Back to this month", "العودة إلى هذا الشهر") : mode === "week" ? L("Back to this week", "العودة إلى هذا الأسبوع") : L("Back to today", "العودة إلى اليوم");
  back.hidden = onNow;
  var byDay = {};
  for(var d = first; d <= last; d = addDays(d, 1)){
    var dn = wk.filter(function(w){ return bahrainDay(w.started_at) === d; });
    var pl = ses.filter(function(x){ return x.day === d; });
    // A session marked Done by hand, with no workout of its sport that day, counts as done; one still to come is planned.
    var tapped = pl.filter(function(x){ return done[x.id] && !dn.some(function(w){ return sportMatch(x.sport, sportKey(w.sport)); }); });
    var coming = d >= today ? pl.filter(function(x){ return !done[x.id] && !dn.some(function(w){ return sportMatch(x.sport, sportKey(w.sport)); }); }) : [];
    byDay[d] = {done:dn, tapped:tapped, coming:coming};
  }
  var grid = $("moGrid"); grid.innerHTML = ""; grid.hidden = mode === "day";
  if(mode !== "day"){
    ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(function(k){ grid.appendChild(el("span",{cls:"mh", text: LANG === "ar" ? t("dayShort")[k] : t("dayShort")[k].slice(0,1), title:t("dayShort")[k]})); });
    for(var b0 = 0; b0 < new Date(first + "T00:00:00Z").getUTCDay(); b0++) grid.appendChild(el("span",{}));
    for(var d2 = first; d2 <= last; d2 = addDays(d2, 1)){
      var x0 = byDay[d2], dots = el("span",{cls:"md"});
      x0.done.slice(0, 4).forEach(function(w){ dots.appendChild(el("i",{style:"background:" + COL[sportKey(w.sport)]})); });
      x0.tapped.slice(0, 2).forEach(function(x){ dots.appendChild(el("i",{style:"background:" + (COL[x.sport] || COL.other)})); });
      x0.coming.slice(0, 3).forEach(function(x){ dots.appendChild(el("i",{cls:"pl", style:"color:" + (COL[x.sport] || COL.other)})); });
      var cell = el("button",{type:"button", cls:"mc" + (d2 === today ? " today" : "") + (d2 === MONTH.sel ? " sel" : ""), "data-day":d2, "aria-label":fmtDate(d2)},[el("span",{cls:"mn", text:String(Number(d2.slice(8,10)))}), dots]);
      cell.addEventListener("click", function(){
        var day = this.getAttribute("data-day");
        Array.prototype.forEach.call(grid.querySelectorAll("button.sel"), function(x){ x.classList.remove("sel"); });
        if(mode === "week" && MONTH.sel === day){ MONTH.sel = ""; showWeek(); return; } // a second tap shows the whole week again
        MONTH.sel = day; this.classList.add("sel"); showDays([day], true);
      });
      grid.appendChild(cell);
    }
  }
  function dayList(day){
    var x = byDay[day], ul = el("ul",{cls:"files"});
    x.done.forEach(function(w){ var li = el("li",{cls:"wopen", role:"button", tabindex:"0", title:t("wdMore")},[el("span",{},[sportDot(w.sport), document.createTextNode(" " + sportWord(sportKey(w.sport) === "other" ? "other" : w.sport) + sep() + hm((w.duration_s || 0) / 60) + (Number(w.distance_m) > 0 ? sep() + kmText(Number(w.distance_m)) : ""))]), el("span",{cls:"attrib", text:L("Details", "التفاصيل")})]); wireOpen(li, w, DUPS.all || MONTH.wk); ul.appendChild(li); });
    x.tapped.forEach(function(q){ ul.appendChild(el("li",{},[el("span",{},[sportDot(q.sport), document.createTextNode(" " + (LANG === "ar" ? q.title_ar : q.title_en) + sep() + hm(q.minutes))]), el("span",{cls:"attrib", text:t("moDone")})])); });
    x.coming.forEach(function(q){ ul.appendChild(el("li",{},[el("span",{},[sportDot(q.sport), document.createTextNode(" " + (LANG === "ar" ? q.title_ar : q.title_en) + sep() + hm(q.minutes))]), el("span",{cls:"attrib", text:t("moPlan")})])); });
    return ul;
  }
  // One or more days below the grid. Days with nothing are left out of a week list; a single day says that it has nothing.
  function showDays(list, single){
    var out = $("moDay"); out.innerHTML = ""; var any = false;
    list.forEach(function(day){
      var ul = dayList(day);
      if(!ul.children.length && !single) return;
      if(!single || mode !== "day") out.appendChild(el("p",{cls:"mdh", text:fmt({weekday:"long", day:"numeric", month:"long"}, day)}));
      if(ul.children.length){ out.appendChild(ul); any = true; } else out.appendChild(el("p",{cls:"note", text:t("moNone")}));
    });
    if(!single && !any) out.appendChild(el("p",{cls:"note", text:L("Nothing recorded or planned in this week.", "لا شيء مسجل أو مخطط في هذا الأسبوع.")}));
    if(mode === "week" && single){ var wb = el("button",{type:"button", cls:"linkbtn", text:L("Show the whole week", "اعرض الأسبوع كله")}); wb.addEventListener("click", function(){ MONTH.sel = ""; Array.prototype.forEach.call(grid.querySelectorAll("button.sel"), function(x){ x.classList.remove("sel"); }); showWeek(); }); out.appendChild(wb); }
    out.hidden = false;
  }
  function showWeek(){ var l = []; for(var q = first; q <= last; q = addDays(q, 1)) l.push(q); showDays(l, false); }
  if(mode === "day") showDays([first], true);
  else if(mode === "week"){ if(MONTH.sel >= first && MONTH.sel <= last) showDays([MONTH.sel], true); else showWeek(); }
  else if(MONTH.sel >= first && MONTH.sel <= last) showDays([MONTH.sel], true);
  else if(onNow){ MONTH.sel = today; showDays([today], true); var tc = grid.querySelector('button[data-day="' + today + '"]'); if(tc) tc.classList.add("sel"); }
  else $("moDay").hidden = true;
  if(!box.getAttribute("data-wired")){
    box.setAttribute("data-wired", "1");
    $("moPrev").addEventListener("click", function(){ calStep(-1); });
    $("moNext").addEventListener("click", function(){ calStep(1); });
    $("moToday").addEventListener("click", function(){ MONTH.ref = todayStr(); MONTH.sel = ""; drawMonth(); });
  }
  $("moPrev").setAttribute("aria-label", mode === "month" ? t("moPrev") : mode === "week" ? L("Previous week", "الأسبوع السابق") : L("Previous day", "اليوم السابق"));
  $("moNext").setAttribute("aria-label", mode === "month" ? t("moNext") : mode === "week" ? L("Next week", "الأسبوع التالي") : L("Next day", "اليوم التالي"));
  box.hidden = false;
}
async function drawWatchCharts(planned){
  try{
    // The newest 1,000 workouts, which is the most one request returns; the charts need the last 8 months at most.
    var wk = (await sb.from("workouts").select("id,started_at,sport,duration_s,distance_m,load,avg_hr,minutes_z1,minutes_z2,minutes_z3,device_name,duplicate_of,dup_reviewed_at").eq("user_id", STATE.user.id).order("started_at",{ascending:false}).limit(1000)).data || [];
    var found = []; DUPS.all = wk; wk = onceEach(wk, found); try{ drawDups(found); }catch(e){ if($("pgDups")) $("pgDups").hidden = true; }
    var recent = wk.filter(function(w){ return w.started_at >= addDays(todayStr(), -240); });
    drawFit(loadSeries(recent)); var hw = hoursWeeks(recent); drawHours(hw, planned); drawZones(hw); drawBests(wk);
    MONTH.wk = wk;
  }catch(e){ ["fitChart","hoursChart","zonesChart","pgBests"].forEach(function(id){ if($(id)) $(id).hidden = true; }); }
  try{ await drawMonth(); }catch(e){ if($("pgMonth")) $("pgMonth").hidden = true; }
}
async function drawProgressData(){
  if(!sb){
    var ss = sampleSessions(), sc = [6.1,5.8,7.2,6.9,7.4,6.6,7.0].map(function(h,i){ return {day:addDays(todayStr(), -i), sleep_hours:h, resting_hr:[53,52,51,52,52,51,53][i]}; });
    drawStats(ss, sc);
    drawChart([["10-03",300,0],["10-10",340,0],["10-17",380,0],["10-24",230,1],["10-31",400,0],["11-07",440,0],["11-14",470,0],["11-21",490,0]].map(function(x){ return {week_start:"2026-" + x[0], minutes:x[1], recovery:!!x[2]}; }));
    var sw = []; for(var q = 100; q >= 0; q--){ var qd = addDays(todayStr(), -q), dw = new Date(qd + "T00:00:00Z").getUTCDay(); if(dw === 5) continue; var rec = Math.floor(q / 7) % 4 === 3 ? .6 : 1; sw.push({started_at:qd + "T05:00:00Z", sport:["run","swim","bike","run","bike","run","swim"][dw], duration_s:Math.round(([55,45,70,50,80,0,150][dw]) * 60 * rec), load:Math.round(([52,35,60,48,75,0,140][dw]) * rec * (1 + (100 - q) / 260))}); }
    sw.forEach(function(w, n){ var mn = w.duration_s / 60, hard = n % 6 === 2 ? .22 : .05; w.minutes_z1 = Math.round(mn * (1 - hard - .1)); w.minutes_z2 = Math.round(mn * .1); w.minutes_z3 = Math.round(mn * hard); w.distance_m = Math.round(w.duration_s * (w.sport === "bike" ? 7.6 : w.sport === "swim" ? .8 : 2.9)); w.avg_hr = 138; });
    var shw = hoursWeeks(sw), spl = {}; shw.forEach(function(w, n){ spl[w.week_start] = Math.round((w.swim + w.bike + w.run + w.other) * 60 * [1.05, .95, 1, 1.1, .9, 1, 1.02, 1.3][n]); });
    drawFit(loadSeries(sw)); drawHours(shw, spl); drawZones(shw); drawBests(sw);
    return;
  }
  var ws = weekStartOf(todayStr());
  var cur = (await sb.from("plans").select("id,week_start").eq("user_id", STATE.user.id).in("status",["approved","sent"]).lte("week_start", todayStr()).order("week_start",{ascending:false}).limit(1)).data || [];
  var ses = cur[0] && planEndOf(cur[0].week_start) >= todayStr() ? ((await sb.from("sessions").select("minutes,steps,intensity").eq("plan_id", cur[0].id)).data || []) : [];
  var cks = (await sb.from("checkins").select("day,sleep_hours,resting_hr").eq("user_id", STATE.user.id).gte("day", addDays(todayStr(), -7))).data || [];
  drawStats(ses, cks);
  var hist = (await sb.from("plans").select("id,week_start,is_recovery").eq("user_id", STATE.user.id).in("status",["approved","sent"]).order("week_start",{ascending:false}).limit(8)).data || [];
  var weeks = [];
  for(var i = hist.length - 1; i >= 0; i--){
    var s2 = (await sb.from("sessions").select("minutes").eq("plan_id", hist[i].id)).data || [];
    weeks.push({week_start:hist[i].week_start, minutes:s2.reduce(function(a,b){ return a + b.minutes; },0), recovery:hist[i].is_recovery});
  }
  drawChart(weeks);
  var plannedBy = {}; weeks.forEach(function(w){ plannedBy[w.week_start] = w.minutes; });
  await drawWatchCharts(plannedBy);
  var wk = (await sb.from("workouts").select("id,started_at,sport,duration_s,distance_m,device_name,avg_hr,minutes_z1,minutes_z2,minutes_z3,duplicate_of,dup_reviewed_at").eq("user_id", STATE.user.id).order("started_at",{ascending:false}).limit(24)).data || [];
  var rawWk = wk.slice(); // the same effort from a second device is removed together with the one listed
  wk = onceEach(wk).reverse().slice(0, 8); // one effort recorded by two devices is listed once
  var notes = wk.length ? ((await sb.from("workout_notes").select("workout_id,text_en,text_ar").in("workout_id", wk.map(function(x){ return x.id; }))).data || []) : [];
  var rl = $("recentList"); rl.innerHTML = ""; $("recent").hidden = !wk.length;
  if($("recentN")) $("recentN").textContent = wk.length ? String(wk.length) : ""; // the count beside the folded heading
  wk.forEach(function(w){
    var left = shortDate(bahrainDay(w.started_at)) + sep() + sportWord(w.sport) + sep() + hm(w.duration_s/60) + (w.distance_m ? sep() + (w.distance_m/1000).toFixed(1) + L(" km", " كم") : "");
    var right = w.device_name && /garmin/i.test(w.device_name) ? t("garminAttr") + " " + w.device_name.replace(/^garmin\s*/i, "") : (w.device_name || "");
    var det = workoutDetail(w), row = el("li",{},[el("span",{},[sportDot(w.sport), document.createTextNode(" " + left)]), el("span",{cls:"attrib", dir:"ltr", text:right})]);
    rl.appendChild(row);
    // Tapping a workout opens its pace or speed, average heart rate and time at each intensity (17 December 2026).
    {
      var hrBox = el("div",{cls:"hrbox"}); var dl = el("li",{cls:"wnote wdet", hidden:"hidden"},[det ? el("span",{text:det}) : null, hrBox, removeControl(rawWk.filter(function(x){ return x.id === w.id || sameEffort(x, w); }).map(function(x){ return x.id; }), function(){ drawProgressData(); })]);
      row.setAttribute("role", "button"); row.setAttribute("tabindex", "0"); row.setAttribute("title", t("wdMore")); row.classList.add("wopen");
      // 20 December 2026: a workout opens its own page with every detail (openWorkout), like Garmin Connect.
      var tog = (function(wx){ return function(ev){ if(ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ") return; ev.preventDefault(); openWorkout(wx, rawWk); }; })(w);
      row.addEventListener("click", tog); row.addEventListener("keydown", tog);
    }
    var nt = notes.filter(function(n){ return n.workout_id === w.id; })[0];
    if(nt) rl.appendChild(el("li",{cls:"wnote"},[el("span",{text: LANG === "ar" ? nt.text_ar : nt.text_en})]));
  });
}
/* ---------- session buttons: missed, short on time, effort (rules 24 and 6.5) ---------- */
var FEEDBACK = {};
async function quickAsk(text){ go("coach"); await renderCoach(); await sendCoach(text, "chat"); }
function sessionActions(s, day, today){
  var wrap = el("div",{cls:"sact"});
  if(!sb) return wrap;
  if(day === today){
    var mb = el("button",{cls:"btn ghost small", type:"button", text:L("I missed this", "فاتتني هذه الحصة")});
    mb.addEventListener("click", function(){ quickAsk(L("I missed today's session (session id " + s.id + ", " + s.title_en + ", " + s.day + "). Please move it to a later day this week if the rules allow, or tell me what to do instead.", "فاتتني حصة اليوم (رقم الحصة " + s.id + "، " + s.title_ar + "، " + s.day + "). أرجو نقلها إلى يوم لاحق هذا الأسبوع إن سمحت القواعد، أو أخبرني بما أفعل بدلا منها.")); });
    wrap.appendChild(mb);
  }
  if(day >= today){
    var sel = el("select",{cls:"sel mini", "aria-label":L("Short on time", "وقتك ضيق")});
    sel.appendChild(el("option",{value:"", text:L("Short on time?", "وقتك ضيق؟")}));
    [20,30,45,60,75,90].filter(function(m){ return m < (s.minutes || 0); }).forEach(function(m){ sel.appendChild(el("option",{value:String(m), text:L("I have " + m + " minutes", "لدي " + m + " دقيقة")})); });
    sel.addEventListener("change", function(){ if(!sel.value) return; quickAsk(L("I only have " + sel.value + " minutes for my session on " + s.day + " (session id " + s.id + ", " + s.title_en + "). Please shorten it and keep its purpose.", "لدي " + sel.value + " دقيقة فقط لحصتي بتاريخ " + s.day + " (رقم الحصة " + s.id + "، " + s.title_ar + "). أرجو تقصيرها مع الحفاظ على هدفها.")); });
    if(sel.options.length > 1) wrap.appendChild(sel);
  }
  // The effort rating moved into the Done control on 10 December 2026 (step G1).
  return wrap;
}
/* ---------- race list (rule 25) ---------- */
var RACE_EVENTS = [], GCC = ["Bahrain","Saudi Arabia","United Arab Emirates","Kuwait","Qatar","Oman"];
function distName(k){ var n = k; t("opts").dist.forEach(function(o){ if(o[0] === k) n = o[1]; }); return n; }
async function drawRaces(){
  var sel = $("p-racepick"); if(!sel) return;
  sel.innerHTML = ""; sel.appendChild(el("option",{value:"", text:L("Choose an upcoming race", "اختر سباقا قادما")}));
  if(!sb){ drawMyRaces(); return; }
  var home = (STATE.profile && STATE.profile.country) || "Bahrain";
  RACE_EVENTS = (await sb.from("race_events").select("id,name,name_ar,day,country,city,distance,km").gte("day", addDays(todayStr(), 1)).order("day").limit(300)).data || [];
  var groups = [[L("In your country", "في بلدك"), RACE_EVENTS.filter(function(r){ return r.country === home; })],
    [L("Nearby in the region", "في المنطقة القريبة"), RACE_EVENTS.filter(function(r){ return r.country !== home && GCC.indexOf(r.country) >= 0; })],
    [L("Elsewhere", "في أماكن أخرى"), RACE_EVENTS.filter(function(r){ return r.country !== home && GCC.indexOf(r.country) < 0; })]];
  groups.forEach(function(g){
    if(!g[1].length) return;
    var og = el("optgroup",{label:g[0]});
    g[1].forEach(function(r){ og.appendChild(el("option",{value:String(r.id), text:fmtDate(r.day) + sep() + ((LANG === "ar" && r.name_ar) || r.name) + sep() + distName(r.distance) + (r.distance === "ultra" && r.km ? " " + r.km + L(" km", " كم") : "") + (r.city ? sep() + r.city : "")})); });
    sel.appendChild(og);
  });
  drawMyRaces();
}
/* Season planning (build step 2): each extra race has a role. A missing role reads as B, unless the name says controlled or rehearsal. */
function raceRole(r){ if(r.role && ["A","B","controlled","rehearsal"].indexOf(r.role) > -1) return r.role; var n = String(r.name || "").toLowerCase(); return /controlled/.test(n) ? "controlled" : /rehearsal/.test(n) ? "rehearsal" : "B"; }
function roleSelect(cur){ var s = el("select",{cls:"sel mini", "aria-label":L("Role of this race", "دور هذا السباق")}); t("opts").roleShort.forEach(function(o){ s.appendChild(el("option",{value:o[0], text:o[1]})); }); s.value = cur; return s; }
async function saveOtherRaces(list){
  var res = await sb.from("profiles").update({ other_races:list }).eq("user_id", STATE.user.id);
  if(res.error){ banner(t("eNet"), true); return false; }
  await loadUser(); drawMyRaces(); return true;
}
function pickedRace(){ var id = Number($("p-racepick").value); return RACE_EVENTS.filter(function(r){ return r.id === id; })[0]; }
function drawMyRaces(){
  var ul = $("myRaces"); if(!ul) return; ul.innerHTML = "";
  var list = ((STATE.profile && STATE.profile.other_races) || []).filter(function(r){ return r.day >= todayStr(); }).sort(function(a,b){ return a.day < b.day ? -1 : 1; });
  $("myRacesH").hidden = !list.length;
  list.forEach(function(r){
    var del = el("button",{cls:"btn ghost small", type:"button", text:L("Remove", "إزالة")});
    del.addEventListener("click", async function(){
      var rest = (STATE.profile.other_races || []).filter(function(x){ return !(x.day === r.day && x.distance === r.distance); });
      var res = await sb.from("profiles").update({ other_races:rest }).eq("user_id", STATE.user.id);
      if(res.error){ banner(t("eNet"), true); return; }
      await loadUser(); drawMyRaces();
    });
    var rs = roleSelect(raceRole(r));
    rs.addEventListener("change", async function(){
      if(!sb){ banner(t("ePreview")); return; }
      var all = (STATE.profile.other_races || []).map(function(x){ if(x.day === r.day && x.distance === r.distance){ var y = Object.assign({}, x); y.role = rs.value; return y; } return x; });
      rs.disabled = true;
      if(!(await saveOtherRaces(all))) rs.disabled = false;
    });
    ul.appendChild(el("li",{},[el("span",{},[el("span",{cls:"rn", text:r.name || distName(r.distance)}), el("span",{cls:"rm", text:fmtDate(r.day) + sep() + distName(r.distance)})]), el("span",{cls:"racectl"},[rs, del])]));
  });
}
$("raceUse").addEventListener("click", function(){
  var r = pickedRace(); if(!r){ banner(L("Choose a race from the list first.", "اختر سباقا من القائمة أولا."), true); return; }
  $("p-race").value = (LANG === "ar" && r.name_ar) || r.name; $("p-date").value = r.day; $("p-dist").value = r.distance;
  $("p-km").value = r.distance === "ultra" && r.km ? r.km : ""; $("p-kmRow").hidden = r.distance !== "ultra";
  banner(L("Race filled in. Press Save at the bottom of the form to make it your target race.", "تمت تعبئة السباق. اضغط حفظ في أسفل النموذج ليصبح سباقك المستهدف."));
});
$("raceAdd").addEventListener("click", async function(){
  var r = pickedRace(); if(!r){ banner(L("Choose a race from the list first.", "اختر سباقا من القائمة أولا."), true); return; }
  if(!sb){ banner(t("ePreview")); return; }
  var p = STATE.profile || {};
  if(p.race_date === r.day){ banner(L("This race is already your target race.", "هذا السباق هو سباقك المستهدف بالفعل.")); return; }
  var list = (p.other_races || []).filter(function(x){ return x.day >= todayStr() && !(x.day === r.day && x.distance === r.distance); });
  if(list.length >= 12){ banner(L("You can keep up to 12 extra races.", "يمكنك الاحتفاظ بما يصل إلى 12 سباقا إضافيا."), true); return; }
  var entry = { day:r.day, distance:r.distance, name:(LANG === "ar" && r.name_ar) || r.name, event_id:r.id, role:"B" };
  if(r.distance === "ultra" && r.km) entry.km = Number(r.km);
  list.push(entry);
  var res = await sb.from("profiles").update({ other_races:list }).eq("user_id", STATE.user.id);
  if(res.error){ banner(t("eNet"), true); return; }
  await loadUser(); drawMyRaces();
  banner(L("Added to your races. Your coach keeps the days around it easier, and it appears on your calendar and watch.", "أضيف إلى سباقاتك. سيخفف مدربك الأيام المحيطة به، وسيظهر في تقويمك وساعتك."));
});
$("ownRaceAdd").addEventListener("click", async function(){
  var name = $("or-name").value.trim(), day = $("or-date").value, dist = $("or-dist").value, role = $("or-role").value || "B";
  if(name.length < 2){ banner(L("Enter the name of the race, at least two characters.", "اكتب اسم السباق، حرفين على الأقل."), true); return; }
  if(!day || day <= todayStr()){ banner(t("eDate"), true); return; }
  if(!dist){ banner(t("eDist"), true); return; }
  if(!sb){ banner(t("ePreview")); return; }
  var p = STATE.profile || {};
  if(p.race_date === day){ banner(L("This date is already your target race.", "هذا التاريخ هو تاريخ سباقك المستهدف بالفعل.")); return; }
  var list = (p.other_races || []).filter(function(x){ return x.day >= todayStr() && !(x.day === day && x.distance === dist); });
  if(list.length >= 12){ banner(L("You can keep up to 12 extra races.", "يمكنك الاحتفاظ بما يصل إلى 12 سباقا إضافيا."), true); return; }
  list.push({ day:day, distance:dist, name:name, role:role });
  if(!(await saveOtherRaces(list))) return;
  $("or-name").value = ""; $("or-date").value = ""; $("or-dist").value = ""; $("or-role").value = "B";
  banner(L("Added to your races. Your coach plans the weeks around it from the role you chose, and it appears on your calendar and watch.", "أضيف إلى سباقاتك. سيخطط مدربك الأسابيع المحيطة به حسب الدور الذي اخترته، وسيظهر في تقويمك وساعتك."));
});
/* ---------- calendar subscription ---------- */
function calFeed(){ var p = STATE.profile || {}; return p.calendar_token ? CONFIG.supabaseUrl + "/functions/v1/calendar-feed?t=" + p.calendar_token : ""; }
function drawCal(){
  var url = calFeed(), c = $("calCard");
  if(!sb || !url){ c.hidden = true; return; }
  var web = url.replace(/^https:/, "webcal:");
  $("calApple").href = web;
  $("calGoogle").href = "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(web);
  $("calOutlook").href = "https://outlook.live.com/calendar/0/addfromweb?url=" + encodeURIComponent(url) + "&name=" + encodeURIComponent(LANG === "ar" ? "تدريب المنهج العربي" : "Arabian Method training");
  c.hidden = false;
}
$("calCopy").addEventListener("click", function(){
  var url = calFeed(); if(!url) return;
  var done = function(){ banner(t("calCopied")); };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function(){ prompt("", url); });
  else prompt("", url);
});
$("calReset").addEventListener("click", async function(){
  if(!sb || !confirm(t("calResetQ"))) return;
  var r = await sb.rpc("reset_calendar_token");
  if(r.error){ banner(t("eNet"), true); return; }
  STATE.profile.calendar_token = r.data; drawCal(); banner(t("calResetDone"));
});

function ramToggle(){ var v = $("p-ram").value; $("p-ram-more").hidden = !(v === "fasting" || v === "partly"); $("p-ram-daysf").hidden = v !== "partly"; }
$("p-ram").addEventListener("change", ramToggle);
/* ---------- diary ---------- */
async function drawDiary(){
  err("dyErr");
  if(!sb){ $("diaryOff").hidden = false; $("diaryOn").hidden = true; return; }
  var f = (await sb.from("diary_feeds").select("connected_at,last_sync,last_error").eq("user_id", STATE.user.id).maybeSingle()).data;
  $("diaryOff").hidden = !!f; $("diaryOn").hidden = !f;
  if(!f) return;
  var st = $("dyStatus"), dt = $("dyDetail");
  if(f.last_error){ st.className = "badge no"; st.textContent = t("dyH"); dt.textContent = t("dyFail")(f.last_error); return; }
  if(!f.last_sync){ st.className = "badge wait"; st.textContent = t("dyH"); dt.textContent = t("dyWaiting"); return; }
  var c = (await sb.from("busy_blocks").select("id", { count:"exact", head:true }).eq("user_id", STATE.user.id)).count || 0;
  st.className = "badge ok"; st.textContent = t("dyH"); dt.textContent = t("dyOk")(c, f.last_sync.slice(0,16).replace("T"," "));
}
$("dyConnect").addEventListener("click", async function(){
  err("dyErr"); var u = $("dy-url").value.trim();
  if(!/^(https|webcal):\/\/[^\s]+$/i.test(u) || !/(calendar\.google\.com|outlook\.(live|office365|office)\.com|icloud\.com)/i.test(u)) return err("dyErr", t("dyBad"));
  if(!sb){ banner(t("ePreview")); return; }
  var r = await sb.from("diary_feeds").upsert({ user_id:STATE.user.id, url:u, connected_at:new Date().toISOString(), last_sync:null, last_error:null }, { onConflict:"user_id" });
  if(r.error) return err("dyErr", t("eNet"));
  $("dy-url").value = ""; drawDiary();
});
$("dyDisconnect").addEventListener("click", async function(){
  if(!sb) return;
  var r = await sb.from("diary_feeds").delete().eq("user_id", STATE.user.id);
  if(r.error){ banner(t("eNet"), true); return; }
  await sb.from("busy_blocks").delete().eq("user_id", STATE.user.id);
  banner(t("dyGone")); drawDiary();
});

/* ---------- notifications ---------- */
function pushSupported(){ return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
// Coach page (20 December 2026): one thin line, shown only while notifications can still be turned on.
async function drawPush(){
  var c = $("pushCard"); c.hidden = true; if(!sb) return;
  var av = document.querySelector("#v-coach .chav"); if(av && !av.innerHTML) av.innerHTML = STAR_ICON;
  var btnP = $("pushBtn"), txt = $("pushText");
  if(!pushSupported() || Notification.permission === "denied") return;
  var reg = await navigator.serviceWorker.getRegistration("/");
  var sub = reg ? await reg.pushManager.getSubscription() : null;
  if(sub && Notification.permission === "granted") return;
  txt.textContent = L("Get a notification when your coach replies.", "استلم تنبيها عندما يرد مدربك."); btnP.hidden = false; c.hidden = false;
}
function b64uToBytes(s){ var p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); var a = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
$("pushBtn").addEventListener("click", async function(){
  try{
    var perm = await Notification.requestPermission();
    if(perm !== "granted"){ drawPush(); return; }
    var reg = await navigator.serviceWorker.register("/sw.js", { scope:"/" });
    await navigator.serviceWorker.ready;
    var k = (await sb.from("push_public_key").select("public_key").maybeSingle()).data;
    if(!k){ banner(t("eNet"), true); return; }
    var sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:b64uToBytes(k.public_key) });
    var j = sub.toJSON();
    var r = await sb.from("push_subscriptions").upsert({ user_id:STATE.user.id, endpoint:j.endpoint, p256dh:j.keys.p256dh, auth:j.keys.auth }, { onConflict:"endpoint" });
    if(r.error){ banner(t("eNet"), true); return; }
    banner(t("puDone")); drawPush();
  }catch(e){ banner(t("eNet"), true); }
});

/* ---------- voice (built into the browser or phone; no extra cost) ---------- */
function speak(text){
  try{
    speechSynthesis.cancel();
    var ar = /[\u0600-\u06FF]/.test(text), u = new SpeechSynthesisUtterance(text);
    u.lang = ar ? "ar-SA" : "en-US";
    var vs = speechSynthesis.getVoices().filter(function(v){ return v.lang && v.lang.toLowerCase().indexOf(ar ? "ar" : "en") === 0; });
    if(vs.length) u.voice = vs[0];
    speechSynthesis.speak(u);
  }catch(e){}
}
var REC = null;
function setupMic(){
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, mb = $("micBtn");
  mb.hidden = false;
  if(!SR){ mb.addEventListener("click", function(){ var n = $("micNote"); n.textContent = t("chMicNo"); n.hidden = false; }); return; }
  mb.addEventListener("click", function(){
    var n = $("micNote"), box = $("chatIn");
    if(REC){ REC.stop(); return; }
    REC = new SR(); REC.lang = LANG === "ar" ? "ar-BH" : "en-US"; REC.interimResults = true; REC.continuous = false;
    var before = box.value ? box.value.trim() + " " : "";
    REC.onresult = function(e){ var s = ""; for(var i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; box.value = before + s; box.dataset.source = "voice"; };
    REC.onerror = function(){ n.textContent = t("chMicErr"); n.hidden = false; };
    REC.onend = function(){ REC = null; mb.classList.remove("on"); growBox(); $("micLabel").textContent = t("chMic"); if(!n.textContent || n.textContent === t("chMicHint")) n.hidden = true; box.focus(); };
    n.textContent = t("chMicHint"); n.hidden = false; $("micLabel").textContent = t("chMicStop"); mb.classList.add("on");
    try{ REC.start(); }catch(err){ REC = null; n.textContent = t("chMicErr"); }
  });
}
setupMic();

/* ---------- coach chat ---------- */
/* Rebuilt 20 December 2026 at Dr. Saqer's request: one scroll, dates between days and a time on every message, the coach's
   short points and bold facts shown as such, automatic notes (weather and plan changes) as small cards apart from the talk,
   replies from the team marked with a badge, a speaker button in place of the Listen link, quick buttons to start, today's
   session at the top, search, and a typing bar that stays at the bottom of the screen. */
var WATCH_TALK = /Intervals\.icu|Check-in and watch page|Watch and devices page|صفحة الساعة والأجهزة|connect (your |a )?(watch|Garmin|Apple Watch)|صفحة التسجيل اليومي والساعة|ربط (ساعتك|الساعة)|اربط ساعتك/i;
var CHAT = { msgs:[], find:"", open:false };
var SPK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
function escH(x){ return String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
// The coach's text: **bold** becomes bold, lines that start with "- " or "• " become a list, headings lose their marks.
function richText(txt){
  var lines = String(txt || "").replace(/__([^_\n]+)__/g, "**$1**").replace(/(^|\n)#{1,3} +/g, "$1").split("\n"), out = "", list = false;
  function inl(x){ return escH(x).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>"); }
  lines.forEach(function(l){
    var m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if(m){ if(!list){ out += "<ul>"; list = true; } out += "<li>" + inl(m[1]) + "</li>"; return; }
    if(list){ out += "</ul>"; list = false; }
    if(l.trim()) out += "<p>" + inl(l) + "</p>";
  });
  if(list) out += "</ul>";
  return out || "<p></p>";
}
function chatTime(ts){
  if(!ts) return "";
  var x = new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-arab" : "en-GB", { timeZone:"Asia/Bahrain", hour:"2-digit", minute:"2-digit" }).format(new Date(ts));
  return x;
}
function chatDayLabel(day){
  var td = todayStr();
  if(day === td) return L("Today", "اليوم");
  if(day === addDays(td, -1)) return L("Yesterday", "أمس");
  var d = new Date(day + "T12:00:00Z");
  return new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-arab" : "en-GB", { weekday:"short", day:"numeric", month:"short", timeZone:"UTC" }).format(d);
}
// Automatic notes: the weather change for tomorrow (evening-check) and "your plan has been updated". The welcome and the
// pause after a health report stay in the coach's own voice.
var AUTO_WX = /^(A note on tomorrow's training:|ملاحظة لحصص الغد:)\s*/, AUTO_PLAN = /^Your plan for the week starting .* has been updated|^تم تحديث خطتك/;
function autoKind(m){ if(m.role === "athlete" || m.role === "admin") return ""; var x = String(m.body || ""); return AUTO_WX.test(x) ? "wx" : AUTO_PLAN.test(x) ? "plan" : ""; }
function chatBubble(m){
  var kind = autoKind(m), me = m.role === "athlete", admin = m.role === "admin", auto = !!kind;
  if(kind === "wx") m = Object.assign({}, m, { body:String(m.body).replace(AUTO_WX, "").replace(/moves indoors \((.*)\) (because of the forecast (?:heat|dust))\./, "moves indoors $2: $1.").replace(/إلى الداخل \((.*)\) (بسبب [^.]*)\./, "إلى الداخل $2: $1.") });
  var b = el("div",{cls:"msg " + (me ? "me" : auto ? "them auto" : admin ? "them admin" : "them")});
  if(!me){
    var h = el("div",{cls:"mh"},[el("span",{text: kind === "wx" ? L("Weather change for tomorrow", "تغيير بسبب طقس الغد") : kind === "plan" ? L("Plan update", "تحديث الخطة") : admin ? t("chDr") : t("chCoach")})]);
    if(admin) h.appendChild(el("span",{cls:"badge", text:L("Arabian Method team", "فريق المنهج العربي")}));
    b.appendChild(h);
  }
  var body = el("div",{cls:"mb", dir:"auto"});
  if(me) body.appendChild(el("p",{text:m.body || ""})); else body.innerHTML = richText(m.body);
  b.appendChild(body);
  // Coach replies about connecting a watch carry a button to the connection page while no watch is connected (8 December 2026).
  if(!me && WATCH_TALK.test(m.body || "") && STATE.profile && !STATE.profile.intervals_connected_at){
    b.appendChild(el("p",{style:"margin:8px 0 0"},[el("a",{cls:"btn small", href:"#connect", "data-go":"connect", text:L("Connect your watch", "اربط ساعتك")})]));
  }
  var f = el("div",{cls:"mf"});
  if(m.created_at) f.appendChild(el("span",{cls:"mt", text:chatTime(m.created_at)}));
  if(!me && "speechSynthesis" in window){
    var sp = el("button",{cls:"spk", type:"button", "aria-label":L("Listen to this message", "استمع إلى هذه الرسالة")});
    sp.innerHTML = SPK_SVG;
    sp.addEventListener("click", function(){ speak(body.textContent); });
    f.appendChild(sp);
  }
  if(!me && !auto && !admin && m.id && sb && STATE.user) f.insertBefore(voteBox(m.id), f.firstChild);
  if(f.childNodes.length) b.appendChild(f);
  return b;
}
// A thumbs up or down on each coach reply (20 December 2026, table coach_feedback). Tapping the same thumb again removes it.
var THUMB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9h3zm0 0l4-8a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 16.8 20H7"/></svg>';
function voteBox(id){
  var w = el("span",{cls:"votes"});
  [1, -1].forEach(function(v){
    var bt = el("button",{cls:"spk vote" + (v < 0 ? " down" : ""), type:"button", "aria-pressed":String((CHAT.fb || {})[id] === v), "aria-label": v > 0 ? L("Helpful reply", "رد مفيد") : L("Not helpful", "رد غير مفيد")});
    bt.innerHTML = THUMB;
    bt.addEventListener("click", async function(){
      var cur = (CHAT.fb || {})[id], r;
      if(cur === v) r = await sb.from("coach_feedback").delete().eq("user_id", STATE.user.id).eq("message_id", id);
      else r = await sb.from("coach_feedback").upsert({ user_id:STATE.user.id, message_id:id, vote:v }, { onConflict:"user_id,message_id" });
      if(r.error){ banner(t("eNet"), true); return; }
      CHAT.fb = CHAT.fb || {}; if(cur === v) delete CHAT.fb[id]; else CHAT.fb[id] = v;
      w.querySelectorAll("button").forEach(function(x, i){ x.setAttribute("aria-pressed", String(CHAT.fb[id] === (i ? -1 : 1))); });
      if(cur !== v && v < 0) banner(L("Thank you. Tell your coach in a message what would have helped more.", "شكرا لك. أخبر مدربك في رسالة بما كان سيساعدك أكثر."));
    });
    w.appendChild(bt);
  });
  return w;
}
/* The Coach page opens clean (20 December 2026, at Dr. Saqer's request): a question, the quick options and the typing bar.
   The conversation sits behind one button, and it opens by itself once the athlete sends a message or searches. */
function chatOpenState(){
  var n = CHAT.msgs.length, b = $("chHistBtn"), open = CHAT.open || !!CHAT.find.trim();
  $("chatLog").hidden = !open; $("chStart").hidden = open && n > 0;
  if(b){ b.hidden = !n; b.setAttribute("aria-expanded", String(open));
    b.textContent = open ? L("Hide the conversation", "أخفِ المحادثة") : (L("Show our conversation", "اعرض محادثتنا") + " (" + arD(n) + ")"); }
}
function drawChat(msgs){
  CHAT.msgs = msgs || [];
  var log = $("chatLog"); log.innerHTML = ""; chatOpenState();
  if(!CHAT.msgs.length){ log.appendChild(el("p",{cls:"note", text:t("chHello")})); drawChips(); return; }
  var last = "", q = CHAT.find.trim().toLowerCase(), hits = 0;
  CHAT.msgs.forEach(function(m){
    var d = m.created_at ? bahrainDay(m.created_at) : todayStr();
    if(q && String(m.body || "").toLowerCase().indexOf(q) < 0) return;
    if(d !== last){ log.appendChild(el("p",{cls:"chday", text:chatDayLabel(d)})); last = d; }
    var bb = chatBubble(m); if(q){ bb.classList.add("hit"); hits++; } log.appendChild(bb);
  });
  if(q){ $("chFindN").textContent = hits ? L(hits + (hits === 1 ? " message found." : " messages found."), "عدد الرسائل: " + arD(hits)) : L("No message has these words.", "لا توجد رسالة بهذه الكلمات."); }
  drawChips();
  if(!q && CHAT.open) chatBottom();
}
// Open on the newest message: the typing bar ends at the bottom of the screen, with the footer below it out of sight.
function chatBottom(){ if(STATE.view !== "coach") return; requestAnimationFrame(function(){ var d = document.querySelector("#v-coach .chdock"), c = $("chChips"); if(!d || !c) return; var tb = document.documentElement.classList.contains("appview") ? 68 : 0; window.scrollTo(0, Math.max(0, window.scrollY + c.getBoundingClientRect().bottom + d.offsetHeight + tb - window.innerHeight)); }); }
// Quick buttons: a full question goes at once; one that needs details fills the typing bar so the athlete can finish it.
function drawChips(){
  var box = $("chChips"); if(!box) return; box.innerHTML = "";
  var list = [
    { t:L("Explain today's session", "اشرح حصة اليوم"), send:true },
    { t:L("I feel tired today", "أشعر بالتعب اليوم"), send:true },
    { t:L("Shorten today's session", "قصّر حصة اليوم"), send:true },
    { t:L("Move a session", "انقل حصة"), fill:L("Please move my session on ", "أرجو نقل حصتي يوم ") },
    { t:L("I'm traveling", "سأسافر"), fill:L("I'm traveling from ", "سأسافر من ") },
    { t:L("Something hurts", "أشعر بألم"), fill:L("Something hurts: ", "أشعر بألم في ") }
  ];
  if(CHAT.lastWorkout) list.unshift({ t:L("How did my last workout go?", "كيف كان تمريني الأخير؟"), send:true });
  list.forEach(function(c){
    var bt = el("button",{type:"button", text:c.t});
    bt.addEventListener("click", function(){
      if(c.send){ sendCoach(c.t, "chat"); return; }
      var box2 = $("chatIn"); box2.value = c.fill; growBox(); box2.focus(); try{ box2.setSelectionRange(box2.value.length, box2.value.length); }catch(e){}
    });
    box.appendChild(bt);
  });
}
// Today's session at the top of the chat, with a way to My week.
async function drawChatToday(){
  var a = $("chToday"); if(!a) return; a.hidden = true;
  if(!sb || !STATE.user) return;
  try{
    var td = todayStr();
    var r = await sb.from("sessions").select("title_en,title_ar,minutes,kind,sport,plans!inner(status,week_start)").eq("user_id", STATE.user.id).eq("day", td).in("plans.status", ["approved","sent"]);
    var rows = r.data || [], top = rows.reduce(function(m, x){ var w = x.plans && x.plans.week_start; return w > m ? w : m; }, "");
    rows = rows.filter(function(x){ return !x.plans || x.plans.week_start === top; }).filter(function(x){ return x.kind !== "rest"; });
    var w = await sb.from("workouts").select("id").eq("user_id", STATE.user.id).gte("started_at", addDays(td, -2) + "T00:00:00Z").limit(1);
    CHAT.lastWorkout = !!(w.data && w.data.length); drawChips();
    a.innerHTML = "";
    a.appendChild(el("span",{text:L("Today:", "اليوم:")}));
    var txt = rows.length ? rows.map(function(x){ return (LANG === "ar" ? x.title_ar : x.title_en) + (x.minutes ? ", " + hm(x.minutes) : ""); }).join(L(" and ", " و")) : L("Rest day", "يوم راحة");
    a.appendChild(el("b",{text:txt}));
    a.appendChild(el("span",{cls:"go", text:L("My week", "أسبوعي")}));
    a.hidden = false;
  }catch(e){}
}
async function renderCoach(){
  if(CHAT.fresh){ CHAT.open = false; CHAT.fresh = false; window.scrollTo(0, 0); }
  drawPush(); drawChatToday(); chatToolsLabels();
  if(!sb){ drawChat([]); return; }
  var r = await sb.from("coach_messages").select("id,created_at,role,body,source,pending").eq("user_id", STATE.user.id).order("created_at",{ascending:false}).limit(120);
  await loadVotes();
  drawChat((r.data || []).reverse());
}
async function loadVotes(){ CHAT.fb = {}; try{ var f = await sb.from("coach_feedback").select("message_id,vote").eq("user_id", STATE.user.id).order("created_at",{ascending:false}).limit(300); (f.data || []).forEach(function(x){ CHAT.fb[x.message_id] = x.vote; }); }catch(e){} }
function typingBubble(){ var w = el("div",{cls:"msg them typing", "aria-label":t("chThinking")}); var d = el("span",{cls:"dots"}); d.innerHTML = "<i></i><i></i><i></i>"; w.appendChild(d); return w; }
async function sendCoach(text, source, extra){
  err("chatErr");
  if(!text){ err("chatErr", t("chEmpty")); return false; }
  if(!sb){ banner(t("ePreview")); return false; }
  if(CHAT.find){ CHAT.find = ""; $("chFindIn").value = ""; $("chFind").hidden = true; $("chFindBtn").setAttribute("aria-expanded","false"); drawChat(CHAT.msgs); }
  if(!CHAT.open){ CHAT.open = true; chatOpenState(); }
  var log = $("chatLog"); var hello = log.querySelector(".note"); if(hello) hello.remove();
  var now = new Date().toISOString();
  if(!CHAT.msgs.length || bahrainDay(CHAT.msgs[CHAT.msgs.length - 1].created_at || now) !== bahrainDay(now)) log.appendChild(el("p",{cls:"chday", text:chatDayLabel(bahrainDay(now))}));
  log.appendChild(chatBubble({role:"athlete", body:text, created_at:now}));
  var wait = typingBubble(); log.appendChild(wait); chatBottom();
  $("chatSend").disabled = true;
  try{
    var res = await callFn("coach-chat", Object.assign({ text:text, source:source || "chat" }, extra || {}));
    if(!res){ wait.remove(); err("chatErr", t("eSession")); return false; }
    var j = await res.json();
    if(!res.ok || !j.messages) throw new Error(j.error || res.status);
    drawChat(j.messages);
    await loadUser();
    drawChatToday();
    return true;
  }catch(e){ wait.remove(); err("chatErr", L("The message did not go through. Your text is still in the box, so you can press send again.", "لم تُرسل الرسالة. ما زال نصك في المربع، فيمكنك الضغط على إرسال مرة أخرى.")); return false; }
  finally{ $("chatSend").disabled = false; }
}
function growBox(){ var x = $("chatIn"); if(!x) return; x.style.height = "auto"; x.style.height = Math.min(x.scrollHeight, 160) + "px"; }
$("chatIn").addEventListener("input", growBox);
$("chatForm").addEventListener("submit", async function(e){
  e.preventDefault(); var box = $("chatIn"), text = box.value.trim();
  if(await sendCoach(text, box.dataset.source || "chat")){ box.value = ""; box.dataset.source = ""; growBox(); }
});
// Enter sends on a computer and Shift with Enter starts a new line; on a phone Enter starts a new line, as in messaging apps.
var FINE_POINTER = window.matchMedia && window.matchMedia("(pointer:fine)").matches;
$("chatIn").addEventListener("keydown", function(e){
  if(e.key !== "Enter" || e.isComposing) return;
  if(e.metaKey || e.ctrlKey || (FINE_POINTER && !e.shiftKey)){ e.preventDefault(); $("chatForm").requestSubmit(); }
});
function chatToolsLabels(){
  var hb = $("chHowBtn"), fb = $("chFindBtn"), fi = $("chFindIn"), ci = $("chatIn");
  if(hb) hb.textContent = $("chHow").hidden ? L("How it works", "كيف يعمل") : L("Hide", "إخفاء");
  if(fb) fb.textContent = $("chFind").hidden ? L("Search", "بحث") : L("Close search", "إغلاق البحث");
  if(fi){ fi.placeholder = L("Words to find", "كلمات للبحث"); fi.setAttribute("aria-label", L("Search the conversation", "ابحث في المحادثة")); }
  if(ci) ci.placeholder = L("Message your coach", "اكتب رسالة لمدربك");
}
$("chHowBtn").addEventListener("click", function(){ var h = $("chHow"); h.hidden = !h.hidden; this.setAttribute("aria-expanded", String(!h.hidden)); chatToolsLabels(); });
$("chHistBtn").addEventListener("click", function(){ CHAT.open = !CHAT.open; chatOpenState(); if(CHAT.open) chatBottom(); else window.scrollTo(0, 0); });
$("chFindBtn").addEventListener("click", function(){
  var f = $("chFind"); f.hidden = !f.hidden; this.setAttribute("aria-expanded", String(!f.hidden));
  if(f.hidden){ CHAT.find = ""; $("chFindIn").value = ""; $("chFindN").textContent = ""; drawChat(CHAT.msgs); } else $("chFindIn").focus();
  chatToolsLabels();
});
$("chFindIn").addEventListener("input", function(){ CHAT.find = this.value; if(!CHAT.find.trim()) $("chFindN").textContent = ""; drawChat(CHAT.msgs); });
$("p-dist").addEventListener("change", function(){ $("p-kmRow").hidden = $("p-dist").value !== "ultra"; });

/* ---------- setup (8 December 2026): five questions right after registration ---------- */
function isBasicProfile(p){ p = p || STATE.profile; return !!p && p.status === "active" && (!p.race_distance || !p.years_training); }
function setupDays(){
  var box = $("su-days"); if(!box) return;
  var p = STATE.profile || {}, have = Array.prototype.map.call(box.querySelectorAll("input:checked"), function(i){ return i.value; });
  var checked = box.children.length ? have : ((p.train_days || []).length ? p.train_days : ["Fri","Sun","Tue","Thu"]);
  box.innerHTML = "";
  DAYS.forEach(function(d){ var inp = el("input",{type:"checkbox",value:d}); inp.checked = checked.indexOf(d) > -1; box.appendChild(el("label",{cls:"day"},[inp, el("span",{text:t("dayShort")[d]})])); });
}
function setupKm(){ var row = $("su-kmRow"); if(row) row.hidden = $("su-dist").value !== "ultra"; var lr = $("su-lastkmRow"); if(lr) lr.hidden = $("su-lastdist").value !== "ultra"; }
function renderSetup(){
  var p = STATE.profile || {};
  STATE.setupSeen = true;
  setupDays();
  if(!$("setupForm").dataset.filled){
    $("su-dist").value = p.race_distance || ""; $("su-race").value = p.race_name || ""; $("su-date").value = p.race_date && p.race_date > todayStr() ? p.race_date : "";
    if($("su-city")) $("su-city").value = p.city || "";
    $("su-km").value = p.race_km || ""; $("su-years").value = p.years_training || ""; $("su-hours").value = p.weekly_hours || "";
    $("su-lastdist").value = p.last_race_distance || ""; $("su-lastdate").value = p.last_race_date || ""; $("su-lastkm").value = p.last_race_km || "";
    $("setupForm").dataset.filled = "1";
  }
  $("su-date").min = addDays(todayStr(), 1); $("su-lastdate").max = todayStr(); $("su-lastdate").min = addDays(todayStr(), -60);
  setupKm(); ok("setupOk", false);
  var carried = suCarried(); SU.seq = carried ? [2,5] : [1,2,3,4,5]; $("suCarry").hidden = !carried;
  if(carried && !SUC.asked){ SUC.asked = true; SUC.form = true; } // the short form opens first when two questions are left; the conversation stays one tap away
  if(carried) $("setupForm").querySelectorAll('[data-step="2"] > label > span, [data-step="5"] > legend > span').forEach(function(x){ x.textContent = x.textContent.replace(/^[0-9٠-٩]\.\s*/, ""); }); // the count above already numbers them
  suShow(SU.seq[0]);
  suMode();
  var sf = $("suFound"); if(sf){ sf.hidden = !CONFIG.g1; if(sb && CONFIG.g1) sb.rpc("founding_places_left").then(function(r){ sf.hidden = !(r && !r.error && r.data > 0); }, function(){ sf.hidden = true; }); }
}
/* Step T1 (10 December 2026): the first plan by conversation. The setup screen opens the coach's question (coach-chat start), the
   athlete answers in their own words, the coach confirms a short summary and saves it with update_profile, and the database trigger
   writes the first week at once. One screen: the conversation first, the short form behind "I prefer a short form". */
var SUC = { form:false, waiting:0 };
function suMode(){
  var chat = $("suChat"), form = $("setupForm"), back = $("suChatBtn"); if(!chat || !form) return;
  var conv = !!CONFIG.t1 && !SUC.form;
  chat.hidden = !conv; form.hidden = conv; if(back) back.hidden = !CONFIG.t1;
  if(conv) suChatLoad();
}
async function suChatLoad(){
  var log = $("suChatLog"); err("suChatErr");
  var open = L("Welcome to Arabian Method. I am your coach, and I will write your first week as soon as I know a little about you. To start, what are you training for? Tell me the race and its date if you have one, or the distance you want to train for, such as 10 km, a marathon or a 70.3. You can answer in your own words.",
    "أهلا بك في المنهج العربي. أنا مدربك، وسأكتب أسبوعك الأول حين أعرف عنك القليل. لنبدأ: لأي شيء تتدرب؟ أخبرني بالسباق وتاريخه إن كان لديك سباق، أو بالمسافة التي تريد أن تتدرب لها، مثل ١٠ كم أو الماراثون أو ٧٠٫٣. يمكنك أن تجيب بكلماتك.");
  var msgs = null;
  if(sb && STATE.user){
    try{
      var res = await callFn("coach-chat", { start:true, lang:LANG });
      if(res && res.ok){ var j = await res.json(); msgs = j.messages || null; }
    }catch(e){}
  }
  suChatDraw(msgs && msgs.length ? msgs.slice(-12) : [{ role:"coach", body:open }]);
}
function suChatDraw(msgs){
  var log = $("suChatLog"); log.innerHTML = "";
  msgs.forEach(function(m){ log.appendChild(chatBubble(m)); });
  log.scrollTop = log.scrollHeight;
}
async function suChatSend(text){
  err("suChatErr");
  if(!text){ err("suChatErr", t("chEmpty")); return false; }
  if(!sb){ banner(t("ePreview")); return false; }
  var log = $("suChatLog");
  log.appendChild(chatBubble({ role:"athlete", body:text }));
  var wait = el("p",{cls:"note typing", text:t("chThinking")}); log.appendChild(wait); log.scrollTop = log.scrollHeight;
  $("suChatSend").disabled = true;
  try{
    var res = await callFn("coach-chat", { text:text, source:"chat" });
    if(!res){ wait.remove(); err("suChatErr", t("eSession")); return false; }
    var j = await res.json();
    if(!res.ok || !j.messages) throw new Error(j.error || res.status);
    suChatDraw(j.messages.slice(-12));
    await loadUser();
    if(!isBasicProfile()) suWaitPlan();
    return true;
  }catch(e){ wait.remove(); err("suChatErr", t("eNet")); return false; }
  finally{ $("suChatSend").disabled = false; }
}
// T1 fixes (10 December 2026): the honest words for a first week that waits for approval, used on the setup screen and on My week.
var HELD_EN = "The Arabian Method team checks some first weeks. Your first week appears here once it has been approved.";
var HELD_AR = "يراجع فريق المنهج العربي بعض الأسابيع الأولى، وسيظهر أسبوعك الأول هنا بعد اعتماده.";
// Once the profile is finished, look every 15 seconds for the first approved week and open My week when it is there (at most 10 minutes).
async function suWaitPlan(){
  if(SUC.waiting) return;
  ok("suWait"); track("setup_done", "setup"); SUC.waiting = Date.now();
  var from = addDays(todayStr(), -7);
  async function look(){
    if(STATE.view !== "setup"){ SUC.waiting = 0; return; }
    var found = false;
    try{
      var r = await sb.from("plans").select("id").eq("user_id", STATE.user.id).in("status", ["approved","sent"]).gte("week_start", from).gte("created_at", new Date(SUC.waiting - 60000).toISOString()).limit(1);
      found = !!(r.data && r.data.length);
    }catch(e){}
    // A first week held for Dr. Saqer's approval: stop waiting and say so on My week (T1 fixes, 10 December 2026).
    if(!found){ var held = null; try{ held = (await sb.rpc("my_plan_waiting")).data; }catch(e){} if(held){ SUC.waiting = 0; go("week"); banner(L(HELD_EN, HELD_AR)); return; } }
    if(found || Date.now() - SUC.waiting > 600000){ SUC.waiting = 0; go("week"); if(!found) banner(L(HELD_EN, HELD_AR)); return; }
    setTimeout(look, 15000);
  }
  setTimeout(look, 15000);
}
$("suChatForm").addEventListener("submit", async function(e){
  e.preventDefault(); var box = $("suChatIn"), text = box.value.trim();
  if(await suChatSend(text)) box.value = "";
});
$("suChatIn").addEventListener("keydown", function(e){ if(e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width:768px)").matches){ e.preventDefault(); $("suChatForm").requestSubmit(); } });
$("suFormBtn").addEventListener("click", function(){ SUC.form = true; suMode(); var f = $("setupForm").querySelector("select, input"); if(f) f.focus(); });
$("suChatBtn").addEventListener("click", function(){ SUC.form = false; suMode(); $("suChatIn").focus(); });
/* Step G3 a: the five setup questions as steps with a count. Each step checks its own answers before Next; without G3 the form shows whole. */
// After a saved preview (17 December 2026) only the years of training and the recent race are left, so SU.seq holds the steps to show.
var SU = { step:1, seq:[1,2,3,4,5] };
function suCarried(){ var p = STATE.profile || {}; return g3On() && !!p.race_distance && !p.years_training && !!p.weekly_hours && (p.train_days || []).length >= 3 && !(FLAGS.city && needsCity()); }
function suStepCheck(n){
  var dist = $("su-dist").value, date = $("su-date").value, km = Number($("su-km").value);
  if(n === 1){
    if(!dist) return L("Please choose the distance you are training for.", "يرجى اختيار المسافة التي تتدرب لها.");
    if(dist === "ultra" && !(km > 42.2 && km <= 400)) return L("Please enter the ultramarathon distance in km, over 42.2.", "يرجى إدخال مسافة الألترا ماراثون بالكيلومتر، على أن تزيد على ٤٢٫٢.");
    if(date && date <= todayStr()) return L("The race date must be in the future. Leave it empty if you have no date yet.", "يجب أن يكون تاريخ السباق في المستقبل. اتركه فارغا إن لم يكن لديك تاريخ بعد.");
  }
  if(n === 2 && !$("su-years").value) return L("Please choose your years of training.", "يرجى اختيار سنوات تدريبك.");
  if(n === 3 && $("su-days").querySelectorAll("input:checked").length < 3) return L("Please choose at least three training days.", "يرجى اختيار ثلاثة أيام تدريب على الأقل.");
  if(n === 4){ var h = Number($("su-hours").value); if(!(h >= 1 && h <= 30)) return L("Please enter your weekly hours, between 1 and 30.", "يرجى إدخال ساعاتك الأسبوعية، بين ١ و٣٠."); }
  return "";
}
function suShow(n){
  var f = $("setupForm"), on = g3On();
  f.classList.toggle("stepped", on); $("suStep").hidden = !on; $("suNav").hidden = !on;
  if(!on){ $("suSubmit").hidden = false; return; }
  SU.step = SU.seq.indexOf(n) > -1 ? n : SU.seq[0];
  var at = SU.seq.indexOf(SU.step) + 1, of = SU.seq.length;
  f.querySelectorAll("[data-step]").forEach(function(x){ x.classList.toggle("on", Number(x.dataset.step) === SU.step); });
  $("suCount").textContent = L("Step " + at + " of " + of, "الخطوة " + arD(at) + " من " + arD(of));
  $("suBar").querySelectorAll("span").forEach(function(sp, i){ sp.hidden = i >= of; sp.classList.toggle("lit", i < at); });
  $("suBar").style.gridTemplateColumns = "repeat(" + of + ",minmax(0,1fr))";
  $("suBack").hidden = at === 1; $("suNext").hidden = SU.step === 5; $("suSubmit").hidden = SU.step !== 5;
}
$("suNext").addEventListener("click", function(){
  err("setupErr"); var e = suStepCheck(SU.step); if(e) return err("setupErr", e);
  suShow(SU.seq[SU.seq.indexOf(SU.step) + 1] || SU.step);
  var first = $("setupForm").querySelector("[data-step].on select, [data-step].on input"); if(first) first.focus();
});
$("suBack").addEventListener("click", function(){ err("setupErr"); suShow(SU.seq[SU.seq.indexOf(SU.step) - 1] || SU.seq[0]); });
$("su-dist").addEventListener("change", setupKm);
$("su-lastdist").addEventListener("change", setupKm);
$("setupForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("setupErr"); ok("setupOk", false);
  if(g3On() && SU.step < 5){ $("suNext").click(); return; } // Enter on an early step moves to the next step
  var dist = $("su-dist").value, date = $("su-date").value, km = Number($("su-km").value), years = $("su-years").value,
      hours = Number($("su-hours").value), days = Array.prototype.map.call($("su-days").querySelectorAll("input:checked"), function(i){ return i.value; }),
      lastDist = $("su-lastdist").value, lastDate = $("su-lastdate").value, lastKm = Number($("su-lastkm").value);
  if(!dist) return err("setupErr", L("Please choose the distance you are training for.", "يرجى اختيار المسافة التي تتدرب لها."));
  if(dist === "ultra" && !(km > 42.2 && km <= 400)) return err("setupErr", L("Please enter the ultramarathon distance in km, over 42.2.", "يرجى إدخال مسافة الألترا ماراثون بالكيلومتر، على أن تزيد على ٤٢٫٢."));
  if(date && date <= todayStr()) return err("setupErr", L("The race date must be in the future. Leave it empty if you have no date yet.", "يجب أن يكون تاريخ السباق في المستقبل. اتركه فارغا إن لم يكن لديك تاريخ بعد."));
  if(!years) return err("setupErr", L("Please choose your years of training.", "يرجى اختيار سنوات تدريبك."));
  if(days.length < 3) return err("setupErr", L("Please choose at least three training days.", "يرجى اختيار ثلاثة أيام تدريب على الأقل."));
  if(!(hours >= 1 && hours <= 30)) return err("setupErr", L("Please enter your weekly hours, between 1 and 30.", "يرجى إدخال ساعاتك الأسبوعية، بين ١ و٣٠."));
  if(!!lastDist !== !!lastDate) return err("setupErr", L("For a recent race, please give both the distance and the date, or leave both empty.", "للسباق الأخير، يرجى إدخال المسافة والتاريخ معا، أو ترك الحقلين فارغين."));
  if(lastDate && (lastDate > todayStr() || lastDate < addDays(todayStr(), -60))) return err("setupErr", L("The recent race date must be within the last 60 days.", "يجب أن يكون تاريخ السباق الأخير خلال الستين يوما الماضية."));
  if(lastDist === "ultra" && !(lastKm > 42.2 && lastKm <= 400)) return err("setupErr", L("Please enter the distance of your recent ultramarathon in km, over 42.2.", "يرجى إدخال مسافة الألترا ماراثون الأخير بالكيلومتر، على أن تزيد على ٤٢٫٢."));
  var p = STATE.profile || {}, longDay = days.indexOf(p.long_day) > -1 ? p.long_day : (days.indexOf("Fri") > -1 ? "Fri" : days.indexOf("Sat") > -1 ? "Sat" : days[days.length - 1]);
  var row = { race_distance:dist, race_km:dist === "ultra" ? km : null, race_name:$("su-race").value.trim() || null, race_date:date || null, years_training:years,
    weekly_hours:Math.round(hours * 2) / 2, train_days:days, long_day:longDay, last_race_distance:lastDist || null, last_race_date:lastDate || null, last_race_km:lastDist === "ultra" ? Math.round(lastKm * 10) / 10 : null };
  if(!sb){ ok("setupOk"); return; }
  var btn = $("setupForm").querySelector("button[type=submit]"); btn.disabled = true;
  try{
    var cf = await cityFields("su-city"); if(cf.error) return err("setupErr", cf.error); Object.assign(row, cf);
    var r = await sb.from("profiles").update(row).eq("user_id", STATE.user.id);
    if(r.error) return err("setupErr", t("eNet"));
    track("setup_done", "setup");
    await loadUser();
    ok("setupOk");
    setTimeout(function(){ if(STATE.view === "setup"){ go("week"); banner(L("Thank you. Your coach is writing your first week now, and it usually appears here in a few minutes.", "شكرا لك. يكتب مدربك أسبوعك الأول الآن، وعادة ما يظهر هنا خلال دقائق.")); } }, 1800);
  } finally { btn.disabled = false; }
});

/* ---------- Not feeling 100% (8 December 2026): one tap to tell the coach ---------- */
document.addEventListener("click", async function(e){
  var b = e.target.closest("[data-unwell]"); if(!b) return;
  e.preventDefault();
  var kind = b.dataset.unwell, msg = kind === "tired"
    ? L("I am not feeling 100% today. I am tired and my legs feel heavy. Please make today's and tomorrow's sessions easier.", "لست في أفضل حالاتي اليوم. أشعر بالتعب وبثقل في ساقيّ. أرجو أن تجعل حصص اليوم والغد أسهل.")
    : kind === "ill"
    ? L("I am not feeling 100% today because I am ill.", "لست في أفضل حالاتي اليوم لأنني مريض.")
    : L("I am not feeling 100% today because I have a mild ache.", "لست في أفضل حالاتي اليوم لأن لدي وجعا خفيفا.");
  go("coach"); window.scrollTo(0, 0);
  track("unwell_" + kind, "week");
  await sendCoach(msg, "chat", { unwell:kind });
});

/* ---------- new version prompt (8 December 2026): offer a reload when a newer build is published ---------- */
(function(){
  var shown = false;
  async function check(){
    if(shown || !window.fetch) return;
    try{
      var r = await fetch("/version.json?ts=" + Date.now(), { cache:"no-store" });
      if(!r.ok) return;
      var j = await r.json();
      if(j && j.build && j.build !== CONFIG.build){ shown = true; var bar = $("updateBar"); if(bar) bar.hidden = false; }
    }catch(e){}
  }
  var rb = $("updateReload"); if(rb) rb.addEventListener("click", function(){ location.reload(); });
  document.querySelectorAll(".buildno").forEach(function(x){ x.textContent = CONFIG.build; });
  setTimeout(check, 8000);
  setInterval(check, 30 * 60 * 1000);
  document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") check(); });
})();

/* ---------- check-in, watch, uploads, clearance ---------- */
async function renderConnect(){
  var q = location.hash.split("?")[1] || "";
  if(/intervals=ok/.test(q)){ banner(t("gDone")); trackOnce("watch_connected", "connect"); } else if(/intervals=/.test(q)) banner(t("gFail"), true);
  drawCal(); // the calendar subscription moved here from My week on 10 December 2026
  if(!sb) return;
  var p = STATE.profile || {};
  var gs = $("g-status"); gs.textContent = p.intervals_connected_at ? t("gOk") : t("gNot"); gs.className = "badge" + (p.intervals_connected_at ? " ok" : "");
  $("g-btn").textContent = p.intervals_connected_at ? t("gAgain") : t("gBtn");
  $("g-off").hidden = !(p.intervals_connected_at || p.intervals_athlete_id);
  // Send the week to the watch again (18 December 2026): the function resend-week writes the member's sessions from today onward
  // to Intervals.icu again with the current zones, for use after a fitness test changes the zones or a session looks out of date.
  var rs = $("g-resend");
  if(!rs && $("g-off") && $("g-off").parentNode){
    rs = el("div",{id:"g-resend", cls:"gresend"}); var rb = el("button",{type:"button", cls:"btn ghost small", text:L("Send my week to my watch again", "أرسل أسبوعي إلى ساعتي مجددا")}), rm = el("p",{cls:"note", role:"status"});
    rb.addEventListener("click", async function(){
      rb.disabled = true; rm.textContent = L("Sending.", "جار الإرسال."); var j = null;
      try{ var r = await callFn("resend-week", {}); if(r && r.ok) j = await r.json(); }catch(e){}
      rb.disabled = false;
      rm.textContent = !j || j.error || j.none === "unavailable" || j.none === "busy" ? L("The week could not be sent just now. Please try again in a few minutes.", "تعذر إرسال الأسبوع الآن. حاول مجددا بعد دقائق.")
        : j.none === "not_connected" ? L("Connect Intervals.icu first.", "اربط Intervals.icu أولا.")
        : !j.sent ? L("There are no sessions to send yet. Next week's plan arrives on Friday.", "لا توجد حصص لإرسالها بعد. خطة الأسبوع القادم تصل يوم الجمعة.")
        : L("Sent " + j.sent + " sessions with your current zones. They reach a Garmin watch at its next sync.", "تم إرسال " + arD(j.sent) + " حصص بمناطقك الحالية. تصل إلى ساعة Garmin عند مزامنتها التالية.");
    });
    rs.appendChild(rb); rs.appendChild(rm); $("g-off").parentNode.appendChild(rs);
  }
  if(rs) rs.hidden = !p.intervals_connected_at;
  // Bring older training in (18 December 2026): the function history-import reads up to three years of the member's activities
  // from Intervals.icu into workouts. It reads only what Intervals.icu holds, so the note says how to bring Garmin history there first.
  var hs = $("g-history");
  if(!hs && rs && rs.parentNode){
    hs = el("div",{id:"g-history", cls:"gresend"}); var hb = el("button",{type:"button", cls:"btn ghost small", text:L("Bring in my training history", "أحضر سجل تدريبي السابق")}), hm2 = el("p",{cls:"note", role:"status"});
    var hn = el("p",{cls:"note"}); hn.appendChild(document.createTextNode(L("Bring one to two years of your training in, so your coach knows your past races and best efforts. First bring your old Garmin data into Intervals.icu, then press this button. Arabian Method never asks for your Garmin password. ", "أحضر سنة إلى سنتين من تدريبك ليعرف مدربك سباقاتك السابقة وأفضل نتائجك. أحضر بيانات Garmin القديمة إلى Intervals.icu أولا ثم اضغط هذا الزر. المنهج العربي لا يطلب كلمة مرور Garmin أبدا. "))); hn.appendChild(el("a",{href:"/guide.html?lang=" + (LANG === "ar" ? "ar" : "en") + "#history", text:L("Show me the four steps", "أرني الخطوات الأربع")}));
    hb.addEventListener("click", async function(){
      hb.disabled = true; hm2.textContent = L("Reading your history. This can take a minute.", "جار قراءة سجلك. قد يستغرق ذلك دقيقة."); var j = null;
      try{ var r = await callFn("history-import", { years: 3 }); if(r && r.ok) j = await r.json(); }catch(e){}
      hb.disabled = false;
      hm2.textContent = !j || j.error || j.none === "unavailable" || j.none === "busy" ? L("Your history could not be read just now. Please try again in a few minutes.", "تعذرت قراءة سجلك الآن. حاول مجددا بعد دقائق.")
        : j.none === "not_connected" ? L("Connect Intervals.icu first.", "اربط Intervals.icu أولا.")
        : !j.read ? L("Intervals.icu holds no workouts for you yet.", "لا توجد تمارين لك في Intervals.icu بعد.")
        : L("Read " + j.read + " workouts, the earliest from " + shortDate(j.earliest) + ". They now show on Progress.", "تمت قراءة " + arD(j.read) + " تمرينا، أقدمها بتاريخ " + shortDate(j.earliest) + ". تظهر الآن في صفحة التقدم.");
    });
    hs.appendChild(hb); hs.appendChild(hm2); hs.appendChild(hn); rs.parentNode.appendChild(hs);
  }
  if(hs) hs.hidden = !p.intervals_connected_at;
}
/* Step T5 (31 December 2026): the daily check-in is a card at the top of My week. Last night's sleep and this morning's resting
   heart rate come filled in from the device (checkins rows with source intervals); the athlete only chooses how they feel, and
   types a value only when no device value arrived or to correct one. A value left as the device gave it is sent empty, so the
   device stays the source; a typed value is saved on the check-in row, and the migration t5_device_first keeps it ahead of
   the device value. The four safety boxes sit behind "Something is wrong" and pause the plan exactly as before (on_checkin). */
var CK = { open:false, hand:null, devS:null, devR:null, connected:false };
var FEELS = ["fresh","normal","tired","very_tired"];
function feelWord(v){ var o = (t("opts").feel || []).filter(function(x){ return x[0] === v; })[0]; return o ? o[1] : v; }
function ckNum(v){ return v === null || v === undefined || v === "" ? null : Number(v); }
function ckSrc(){
  var sv = ckNum($("c-sleep").value), rv = ckNum($("c-rhr").value);
  var tag = function(id, v, dev){ var e = $(id); if(!e) return; e.className = "cksrc";
    if(v === null){ e.textContent = ""; return; }
    if(dev !== null && v === dev){ e.textContent = L("from your watch", "من ساعتك"); return; }
    e.textContent = L("your own value", "قيمتك أنت"); e.className = "cksrc own"; };
  tag("ckSrcS", sv, CK.devS); tag("ckSrcR", rv, CK.devR);
}
function ckFeelSet(v){
  $("c-feel").value = v || "";
  $("ckFeel").querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-checked", b.dataset.feel === v ? "true" : "false"); b.tabIndex = (b.dataset.feel === v || (!v && b.dataset.feel === FEELS[0])) ? 0 : -1; });
}
function ckFeelDraw(){
  var box = $("ckFeel"); if(!box) return;
  box.querySelectorAll("button").forEach(function(b){ b.remove(); });
  FEELS.forEach(function(f){
    var b = el("button",{type:"button", role:"radio", "data-feel":f, "aria-checked":"false", text:feelWord(f)});
    b.addEventListener("click", function(){ ckFeelSet(f); err("ciErr"); });
    b.addEventListener("keydown", function(e){
      var i = FEELS.indexOf(f), n = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0; if(!n) return;
      if(LANG === "ar" && /Left|Right/.test(e.key)) n = -n; e.preventDefault();
      var nf = FEELS[(i + n + FEELS.length) % FEELS.length]; ckFeelSet(nf); box.querySelector('[data-feel="' + nf + '"]').focus(); });
    box.appendChild(b);
  });
  ckFeelSet($("c-feel").value);
}
function ckSafeOpen(on){ var sf = $("ckSafe"), b = $("ckWrong"); if(!sf) return; sf.hidden = !on; b.setAttribute("aria-expanded", on ? "true" : "false"); }
function ckSummary(h){
  var parts = [], sl = h.sleep_hours !== null && h.sleep_hours !== undefined ? Number(h.sleep_hours) : CK.devS, rh = h.resting_hr !== null && h.resting_hr !== undefined ? Number(h.resting_hr) : CK.devR;
  if(h.feel) parts.push(L("feeling " + feelWord(h.feel).toLowerCase(), "تشعر بأنك " + feelWord(h.feel)));
  if(sl !== null) parts.push(L("slept " + hm(sl * 60), "نمت " + hm(sl * 60)));
  if(rh !== null) parts.push(L("resting heart rate " + rh, "نبض الراحة " + arD(rh)));
  return L("Sent today: " + parts.join(", ") + ".", "أُرسل اليوم: " + parts.join("، ") + ".");
}
async function drawCheckin(){
  var card = $("ckCard"), clr = $("clearCard"); if(!card) return;
  var p = STATE.profile || {}, today = todayStr(), live = !!sb;
  var healthPause = live && p.status === "paused" && /pain|illness|warning|resting_hr/.test(p.pause_reason || "");
  if(clr) clr.hidden = !healthPause;
  CK.hand = null; CK.devS = null; CK.devR = null; CK.connected = live ? !!p.intervals_connected_at : true;
  if(live){
    var rows = (await sb.from("checkins").select("*").eq("user_id", STATE.user.id).eq("day", today)).data || [];
    var dev = rows.filter(function(r){ return r.source === "intervals"; })[0], hand = rows.filter(function(r){ return r.source === "checkin"; })[0];
    if(dev){ CK.devS = ckNum(dev.device_sleep_hours !== undefined && dev.device_sleep_hours !== null ? dev.device_sleep_hours : dev.sleep_hours); CK.devR = ckNum(dev.device_resting_hr !== undefined && dev.device_resting_hr !== null ? dev.device_resting_hr : dev.resting_hr); }
    CK.hand = hand || null;
  } else { CK.devS = 7.3; CK.devR = 48; CK.hand = SAMPLE_CK; }
  var stopToday = CK.hand && (CK.hand.pain || CK.hand.ill || CK.hand.fever || CK.hand.warning_symptom);
  // Shown while the plan is active, and on the day a safety box paused it so the message stays in view.
  card.hidden = live && !(p.status === "active" || stopToday);
  if(card.hidden) return;
  ckFeelDraw();
  var cs = $("c-status");
  if(CK.hand){ cs.textContent = stopToday ? t("ciPausedBadge") : t("ciSent"); cs.className = "badge " + (stopToday ? "no" : "ok"); }
  else { cs.textContent = t("ciNot"); cs.className = "badge"; }
  var showForm = !CK.hand || CK.open;
  $("ckDone").hidden = showForm; $("ciForm").hidden = !showForm;
  ok("ciPaused", !!stopToday && !CK.hand.warning_symptom); ok("ciUrgent", !!(CK.hand && CK.hand.warning_symptom));
  if(CK.hand && !showForm){ $("ckSum").textContent = ckSummary(CK.hand); $("ckEdit").hidden = !!stopToday; }
  if(showForm){
    var h = CK.hand || {};
    $("c-sleep").value = h.sleep_hours !== null && h.sleep_hours !== undefined ? Number(h.sleep_hours) : (CK.devS !== null ? CK.devS : "");
    $("c-rhr").value = h.resting_hr !== null && h.resting_hr !== undefined ? Number(h.resting_hr) : (CK.devR !== null ? CK.devR : "");
    ckFeelSet(h.feel || "");
    $("c-pain").checked = !!h.pain; $("c-ill").checked = !!h.ill; $("c-fever").checked = !!h.fever; $("c-warn").checked = !!h.warning_symptom; $("c-note").value = h.note || "";
    ckSafeOpen(!!stopToday);
    $("ckDev").textContent = CK.devS !== null || CK.devR !== null
      ? L("Last night's figures came from your watch. Change one only if it looks wrong.", "وصلت أرقام الليلة الماضية من ساعتك. غيّر أيا منها فقط إذا بدا غير صحيح.")
      : CK.connected ? L("Your watch has not sent last night's sleep yet. Type it if you know it, or send only how you feel.", "لم تُرسل ساعتك نوم الليلة الماضية بعد. اكتبه إن كنت تعرفه، أو أرسل شعورك فقط.")
      : L("Without a watch, type last night's sleep, and this morning's resting heart rate if you know it.", "من دون ساعة، اكتب ساعات نومك الليلة الماضية، ونبض الراحة هذا الصباح إن كنت تعرفه.");
    ckSrc();
  }
}
var SAMPLE_CK = null;
$("c-sleep").addEventListener("input", ckSrc); $("c-rhr").addEventListener("input", ckSrc);
$("ckWrong").addEventListener("click", function(){ ckSafeOpen($("ckSafe").hidden); });
$("ckEdit").addEventListener("click", function(){ CK.open = true; drawCheckin().then(function(){ var b = $("ckFeel").querySelector('[aria-checked="true"]') || $("ckFeel").querySelector("button"); if(b) b.focus(); }); });
$("ciForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("ciErr"); ok("ciPaused", false); ok("ciUrgent", false);
  var f = $("c-feel").value, sv = ckNum($("c-sleep").value), rv = ckNum($("c-rhr").value);
  if(!f) return err("ciErr", t("eFeel"));
  if(sv === null && CK.devS === null && CK.connected === false) return err("ciErr", t("eSleep"));
  if(sv !== null && (isNaN(sv) || sv < 0 || sv > 16)) return err("ciErr", t("eSleep"));
  if(rv !== null && (isNaN(rv) || rv < 25 || rv > 140)) return err("ciErr", L("Enter a resting heart rate between 25 and 140, or leave it empty.", "اكتب نبض راحة بين ٢٥ و١٤٠، أو اتركه فارغا."));
  // A value the athlete left as the device gave it is sent empty, so the device reading stays the source.
  var row = { day:todayStr(), source:"checkin", sleep_hours: sv !== null && sv === CK.devS ? null : (sv !== null ? Math.round(sv * 10) / 10 : null),
    resting_hr: rv !== null && rv === CK.devR ? null : (rv !== null ? Math.round(rv) : null), feel:f,
    pain:$("c-pain").checked, ill:$("c-ill").checked, fever:$("c-fever").checked, warning_symptom:$("c-warn").checked, note:$("c-note").value.trim() || null };
  var stop = row.pain || row.ill || row.fever || row.warning_symptom;
  var btn = $("ciForm").querySelector('button[type="submit"]'); btn.disabled = true;
  try{
    if(sb){
      row.user_id = STATE.user.id;
      var r = await sb.from("checkins").upsert(row, { onConflict:"user_id,day,source" });
      if(r.error) return err("ciErr", t("eNet"));
      track("checkin_sent", "week");
      await loadUser();
    } else { SAMPLE_CK = row; banner(t("ePreview")); }
    CK.open = false;
    if(stop){ await renderWeek(); } else await drawCheckin();
    if(row.warning_symptom) ok("ciUrgent"); else if(stop) ok("ciPaused");
    var c = $("ckCard"); if(c && c.scrollIntoView) c.scrollIntoView({ block:"nearest" });
  } finally { btn.disabled = false; }
});
$("g-btn").addEventListener("click", async function(){
  if(!sb || !CONFIG.intervalsClientId){ banner(t("ePreview")); return; }
  var state = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)) + Date.now().toString(36);
  var r = await sb.from("oauth_states").insert({ state:state, user_id:STATE.user.id });
  if(r.error){ banner(t("eNet"), true); return; }
  var redirect = CONFIG.supabaseUrl + "/functions/v1/intervals-oauth";
  location.href = "https://intervals.icu/oauth/authorize?client_id=" + encodeURIComponent(CONFIG.intervalsClientId) +
    "&redirect_uri=" + encodeURIComponent(redirect) + "&scope=" + encodeURIComponent("ACTIVITY:READ,WELLNESS:READ,CALENDAR:WRITE") + "&state=" + encodeURIComponent(state);
});
$("g-off").addEventListener("click", async function(){
  if(!sb){ banner(t("ePreview")); return; }
  if(!confirm(L("Disconnect Intervals.icu? New sessions will no longer reach your watch, and your workouts and sleep will no longer reach your coach.", "هل تريد قطع الاتصال بـ Intervals.icu؟ لن تصل الحصص الجديدة إلى ساعتك، ولن تصل تمارينك ونومك إلى مدربك."))) return;
  var b = $("g-off"); b.disabled = true;
  try{
    var r = await callFn("account", { action:"disconnect" });
    if(!r){ banner(t("eSession"), true); return; }
    if(!r.ok){ banner(t("eNet"), true); return; }
    await loadUser(); await renderConnect();
    banner(L("Intervals.icu is disconnected.", "تم قطع الاتصال بـ Intervals.icu."));
  }catch(e){ banner(t("eNet"), true); }
  finally{ b.disabled = false; }
});
var fileList = $("files"), drop = $("drop"), fin = $("fileIn");
async function addFiles(fs){
  for(var i = 0; i < fs.length; i++){
    var f = fs[i], good = /\.(fit|tcx|gpx)$/i.test(f.name) && f.size < 30 * 1024 * 1024;
    var status = el("span",{text: good ? "…" : t("uBad")}); status.style.color = good ? "#5B6472" : "#B42318";
    fileList.appendChild(el("li",{},[el("span",{text:f.name, dir:"ltr"}), status]));
    if(!good) continue;
    if(!sb){ status.textContent = t("uOk"); status.style.color = "#2E6B47"; continue; }
    var path = STATE.user.id + "/" + Date.now() + "-" + f.name.replace(/[^\w.\-]+/g, "_");
    var up = await sb.storage.from("workout-files").upload(path, f);
    if(up.error){ status.textContent = t("uErr"); status.style.color = "#B42318"; continue; }
    var res = await sb.functions.invoke("parse-upload", { body:{ path:path } });
    status.textContent = res.error ? t("uErr") : t("uOk"); status.style.color = res.error ? "#B42318" : "#2E6B47";
  }
  var n = fileList.querySelectorAll("li").length, us = $("u-status"); us.textContent = String(n); us.className = "badge ok";
}
fin.addEventListener("change", function(){ addFiles(fin.files); fin.value = ""; });
["dragenter","dragover"].forEach(function(ev){ drop.addEventListener(ev, function(e){ e.preventDefault(); drop.classList.add("over"); }); });
["dragleave","drop"].forEach(function(ev){ drop.addEventListener(ev, function(e){ e.preventDefault(); drop.classList.remove("over"); }); });
drop.addEventListener("drop", function(e){ if(e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
$("clearForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("clearErr");
  if(!$("clr-ok").checked) return err("clearErr", t("eClear"));
  if(sb){ var r = await sb.from("clearances").insert({ user_id:STATE.user.id, statement:t("clearCheck") }); if(r.error) return err("clearErr", t("eNet")); }
  ok("clearOk");
});

/* ---------- profile and data rights ---------- */
function setChecks(id, vals){ $(id).querySelectorAll("input").forEach(function(i){ i.checked = (vals || []).indexOf(i.value) > -1; }); }
function getChecks(id){ return Array.prototype.map.call($(id).querySelectorAll("input:checked"), function(i){ return i.value; }); }
var CITYEDIT = false;
function cityShow(){ var r = $("pCityRow"); if(r) r.hidden = !FLAGS.city || !CITYEDIT; }
function cityEdit(on){
  CITYEDIT = !!on; err("cityErr");
  if(!on && $("p-city")) $("p-city").value = (STATE.profile || {}).city || "";
  cityShow(); drawAboutMe();
  if(on && $("p-city")){ try{ $("p-city").focus(); $("p-city").select(); }catch(e){} }
}
function drawAboutMe(){
  var box = $("aboutMe"); if(!box) return; box.textContent = "";
  var p = STATE.profile || {}, u = STATE.user || {};
  [[L("Name", "الاسم"), p.full_name], [L("Email", "البريد الإلكتروني"), u.email], [L("Country", "البلد"), p.country], [L("Language", "اللغة"), LANG === "ar" ? "العربية" : "English"]].forEach(function(r){
    if(!r[1]) return; var dd = el("dd",{text:String(r[1])}); if(r[0] === L("Email", "البريد الإلكتروني")) dd.setAttribute("dir", "ltr");
    box.appendChild(el("div",{},[el("dt",{text:r[0]}), dd]));
    // The city sits under the country as a saved line with Edit; the field opens only to change it (20 December 2026).
    if(r[0] === L("Country", "البلد") && FLAGS.city){
      var cd = el("dd",{cls:"citydd"});
      cd.appendChild(p.city ? el("span",{text:p.city}) : el("span",{cls:"none", text:L("Not added", "لم تُضف")}));
      var eb = el("button",{type:"button", cls:"linkbtn", text: p.city ? L("Edit", "تعديل") : L("Add my city", "أضف مدينتي")});
      eb.addEventListener("click", function(){ cityEdit(true); });
      if(!CITYEDIT) cd.appendChild(eb);
      box.appendChild(el("div",{},[el("dt",{text:L("City", "المدينة")}), cd]));
    }
  });
  box.appendChild(el("div",{cls:"full", text:L("To change your name, email or country, write to contact@arabianmethod.com. The language follows the button at the top of the page.", "لتغيير اسمك أو بريدك أو بلدك، راسلنا على contact@arabianmethod.com. وتتبع اللغة الزر الموجود أعلى الصفحة.")}));
}
async function renderProfile(){ try{ await renderProfile0(); } finally { setApply(); drawInvite(); } }
async function renderProfile0(){
  drawAboutMe();
  var p = STATE.profile;
  if(p){
    $("p-race").value = p.race_name || ""; $("p-date").value = p.race_date || ""; $("p-dist").value = p.race_distance || ""; $("p-role").value = p.race_role || "A";
    $("p-km").value = p.race_km || ""; $("p-kmRow").hidden = $("p-dist").value !== "ultra";
    $("p-years").value = p.years_training || ""; $("p-hours").value = p.weekly_hours || "";
    if(p.train_days && p.train_days.length) setChecks("p-days", p.train_days); if(p.swim_days && p.swim_days.length) setChecks("p-swim", p.swim_days);
    $("p-long").value = p.long_day || "Fri"; $("p-time").value = p.train_time || "early";
    $("p-hr").checked = p.has_hr !== false; $("p-power").checked = !!p.has_power; $("p-trainer").checked = !!p.has_trainer; $("p-inj").value = p.injuries || ""; $("p-nudge").checked = p.nudges_enabled !== false; $("p-marks").checked = p.progress_marks !== false;
    $("p-heat").checked = !!(p.heat_new_until && p.heat_new_until >= todayStr());
    if($("p-city")) $("p-city").value = p.city || "";
    $("p-strength").value = p.strength_pref || "none"; $("p-recovery").value = p.recovery_pref || "standard"; $("p-summer").value = p.summer_mode || "auto"; $("p-racecond").value = p.race_conditions || "";
    $("p-ram").value = p.ramadan_mode || ""; setChecks("p-ram-days", p.ramadan_days || []);
    $("p-ram-start").value = p.ramadan_start || "";
    if(!p.ramadan_start && sb) sb.from("ramadan_dates").select("starts").in("country", [p.country, "Other"]).gte("ends", todayStr()).order("starts").limit(1).then(function(r){ if(r.data && r.data[0] && !$("p-ram-start").value) $("p-ram-start").value = r.data[0].starts; });
    ramToggle();
  }
  $("or-date").min = addDays(todayStr(), 1); if(!$("or-role").dataset.init){ $("or-role").value = "B"; $("or-role").dataset.init = "1"; }
  drawDiary(); drawFitness(); drawSweat(); drawRaces();
  var list = $("consList"); list.innerHTML = "";
  if(!sb) return;
  var cs = (await sb.from("consents").select("*").eq("user_id", STATE.user.id).order("given_at")).data || [];
  $("p-ram-cons-l").hidden = cs.some(function(c){ return c.kind === "religion" && !c.withdrawn_at; });
  var names = {age:"kAge", terms:"kTerms", medical:"kMedical", health_data:"kHealth", transfer:"kTransfer", ai_processing:"kAi", email:"kEmail", religion:"kReligion"};
  cs.forEach(function(c){
    var right = c.withdrawn_at ? el("span",{cls:"badge no", text:t("withdrawn")}) : el("button",{cls:"btn ghost small", type:"button", text:t("withdraw")});
    if(!c.withdrawn_at) right.addEventListener("click", async function(){
      if(!confirm(t("confirmWithdraw"))) return;
      await sb.from("consents").update({ withdrawn_at:new Date().toISOString() }).eq("id", c.id);
      await loadUser(); renderProfile();
    });
    list.appendChild(el("li",{},[el("span",{text:t(names[c.kind]) + ", " + t("given") + " " + c.given_at.slice(0,10) + ", " + c.version}), right]));
  });
}

/* Profile and Training settings show saved answers (20 December 2026, at Dr. Saqer's request). Each section under an h3.fgroup reads
   as a short list of what is saved, with Edit. Edit opens only that section's fields with Save and Cancel; Save sends the whole form,
   as before, and the section closes again. About you has its own city control. */
var SET = { open:null, secs:null };
// The sections are found once and each is wrapped in a white card (div.setbox) right under its heading.
function setSections(){
  if(SET.secs) return SET.secs;
  var form = $("profForm"); if(!form) return [];
  var out = [], cur = null;
  Array.prototype.forEach.call(form.children, function(k){
    if(k.matches("h3.fgroup")){ cur = { h:k, els:[] }; out.push(cur); return; }
    if(!cur || k.hasAttribute("data-tockeep")) return;
    cur.els.push(k);
  });
  out.forEach(function(sec){
    sec.fixed = sec.els.some(function(e){ return e.id === "aboutMe" || e.id === "pCityRow"; }); // About you keeps its own city control
    var box = el("div",{cls:"setbox"}); sec.h.parentNode.insertBefore(box, sec.h.nextSibling);
    sec.els.forEach(function(e){ box.appendChild(e); }); sec.box = box;
  });
  SET.secs = out; return out;
}
function langText(node){
  if(!node) return ""; var c = node.cloneNode(true);
  Array.prototype.forEach.call(c.querySelectorAll('[data-lang]:not([data-lang="' + LANG + '"]),.hint,input,select,textarea,button'), function(x){ x.remove(); });
  return (c.textContent || "").replace(/\s+/g, " ").trim();
}
function hiddenIn(e, stop){ for(var x = e; x && x !== stop; x = x.parentElement){ if(x.hidden) return true; } return false; }
function setItems(sec){
  var items = [], NS = L("Not set", "غير محدد");
  sec.els.forEach(function(root){
    if(root.hidden || root.id === "raceFinder" || root.id === "roleHint") return;
    var fields = root.matches(".field") ? [root] : Array.prototype.slice.call(root.querySelectorAll(".field"));
    fields.forEach(function(f){
      if(hiddenIn(f, root.parentElement) || f.closest("#raceFinder") || f.parentElement.closest(".field") && f.parentElement.closest(".field") !== f && fields.indexOf(f.parentElement.closest(".field")) > -1) return;
      var lab = langText(f.querySelector(":scope > label, :scope > legend")), checks = Array.prototype.filter.call(f.querySelectorAll('input[type="checkbox"]'), function(i){ return !hiddenIn(i, f); });
      var sel = f.querySelector(":scope > select, :scope > .sel"), inp = f.querySelector(':scope > input:not([type="checkbox"]), :scope > textarea'), val = null;
      if(sel && !hiddenIn(sel, f)){ var o = sel.options[sel.selectedIndex]; val = o && sel.value !== "" ? o.textContent.trim() : NS; }
      else if(inp){ var v = (inp.value || "").trim(); val = !v ? (inp.tagName === "TEXTAREA" ? L("None", "لا شيء") : NS) : inp.type === "date" ? fmtDate(v) : v; }
      if(val !== null) items.push([lab, val]);
      if(checks.length && !(sel && checks.length === 0)){
        var on = checks.filter(function(i){ return i.checked; }).map(function(i){ return langText(i.closest("label") || i.parentElement); });
        if(checks.length === 1 && !lab) items.push([langText(checks[0].closest("label")), checks[0].checked ? L("Yes", "نعم") : L("No", "لا")]);
        else if(checks.length === 1) items.push([lab, checks[0].checked ? L("Yes", "نعم") : L("No", "لا")]);
        else items.push([lab, on.length ? on.join(L(", ", "، ")) : L("None", "لا شيء")]);
      }
    });
  });
  if(sec.els.some(function(e){ return e.id === "raceFinder"; })){
    var roles = {}; (t("opts").roleShort || []).forEach(function(o){ roles[o[0]] = o[1]; });
    var list = ((STATE.profile && STATE.profile.other_races) || []).filter(function(r){ return r.day >= todayStr(); }).sort(function(a, b){ return a.day < b.day ? -1 : 1; });
    var it = [L("Extra races", "سباقات إضافية")]; it.races = list.map(function(r){ var rl = raceRole(r); return { name: r.name || distName(r.distance), meta: fmtDate(r.day) + sep() + distName(r.distance), role: roles[rl] || rl, a: rl === "A" }; });
    items.push(it);
  }
  return items.filter(function(it){ return it[0]; });
}
function setApply(){
  var secs = setSections(), pe = $("profErr"), form = $("profForm");
  secs.forEach(function(sec, n){
    if(sec.fixed) return;
    var h = sec.h, box = sec.box, editing = SET.open === n;
    var ed = h.querySelector(".seted"); if(!ed){ ed = el("button",{type:"button", cls:"linkbtn seted"}); ed.addEventListener("click", function(){ SET.open = n; setApply(); try{ h.scrollIntoView({ block:"start" }); }catch(x){} }); h.appendChild(ed); }
    ed.textContent = L("Edit", "تعديل"); ed.hidden = SET.open !== null;
    var sum = box.querySelector(":scope > .setsum"); if(!sum){ sum = el("div",{cls:"setsum"}); box.insertBefore(sum, box.firstChild); }
    var bar = box.querySelector(":scope > .setbar"); if(!bar){ bar = el("div",{cls:"setbar"}); box.appendChild(bar); }
    box.classList.toggle("editing", editing);
    sec.els.forEach(function(e){ e.classList.toggle("sethide", !editing); });
    sum.hidden = editing; sum.innerHTML = "";
    var dl = el("dl",{cls:"setrows"});
    setItems(sec).forEach(function(it){
      if(it.races){
        var dd = el("dd",{});
        if(!it.races.length) dd.appendChild(el("span",{cls:"none", text:L("None", "لا شيء")}));
        it.races.forEach(function(r){ dd.appendChild(el("div",{cls:"racerow"},[el("div",{},[el("div",{cls:"rn", text:r.name}), el("div",{cls:"rm", text:r.meta})]), el("span",{cls:"chip" + (r.a ? " a" : ""), text:r.role})])); });
        dl.appendChild(el("div",{cls:"setrow races"},[el("dt",{text:it[0]}), dd])); return;
      }
      var none = it[1] === L("Not set", "غير محدد") || it[1] === L("None", "لا شيء");
      dl.appendChild(el("div",{cls:"setrow"},[el("dt",{text:it[0]}), el("dd",{cls:none ? "none" : "", text:it[1]})]));
    });
    sum.appendChild(dl);
    bar.hidden = !editing; bar.innerHTML = "";
    if(editing){
      var sv = el("button",{type:"button", cls:"btn small", text:L("Save", "حفظ")}), cn = el("button",{type:"button", cls:"btn ghost small", text:L("Cancel", "إلغاء")});
      sv.addEventListener("click", function(){ $("profForm").requestSubmit(); });
      cn.addEventListener("click", function(){ SET.open = null; err("profErr"); renderProfile(); });
      bar.appendChild(sv); bar.appendChild(cn);
      if(pe) box.insertBefore(pe, bar);
    }
  });
  var saveRow = form && form.querySelector(".ck-cta[data-tockeep]");
  if(SET.open === null && pe && saveRow && pe.parentNode !== form) form.insertBefore(pe, saveRow);
  if(saveRow) saveRow.hidden = true; // each section saves with its own button
}
// The list of extra races arrives after the form is drawn, so the summary is drawn again when it changes.
if($("myRaces")) new MutationObserver(function(){ if(STATE.view === "profile") setApply(); }).observe($("myRaces"), { childList:true });
// A save error names a field: open that field's section for editing first.
function setOpenFor(e){ var secs = setSections(); for(var i = 0; i < secs.length; i++){ if(!secs[i].fixed && secs[i].box.contains(e)){ if(SET.open !== i){ SET.open = i; setApply(); } return; } } }
/* Show my progress marks (step G1): saved as soon as it changes, on by default. */
$("p-marks").addEventListener("change", async function(){
  var on = $("p-marks").checked;
  if(STATE.profile) STATE.profile.progress_marks = on;
  if(sb && STATE.user){ var r = await sb.from("profiles").update({ progress_marks:on }).eq("user_id", STATE.user.id); if(r.error) banner(t("eNet"), true); }
});
$("profForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("profErr"); ok("profOk", false);
  var date = $("p-date").value, days = getChecks("p-days");
  if(date && date <= todayStr()){ tocReveal("p-date"); return err("profErr", t("eDate")); }
  if(!$("p-dist").value){ tocReveal("p-dist"); return err("profErr", t("eDist")); }
  var kmv = Number($("p-km").value);
  if($("p-dist").value === "ultra" && !(kmv > 42.2 && kmv <= 400)){ tocReveal("p-km"); return err("profErr", L("Please enter the ultramarathon distance in km, over 42.2.", "يرجى إدخال مسافة الألترا ماراثون بالكيلومتر، على أن تزيد على ٤٢٫٢.")); }
  if(!$("p-years").value){ tocReveal("p-years"); return err("profErr", t("eYears")); }
  if(days.length < 3){ tocReveal("p-days"); return err("profErr", t("eDays")); }
  var row = { race_name:$("p-race").value.trim() || null, race_date:date || null, race_distance:$("p-dist").value, race_km:$("p-dist").value === "ultra" ? kmv : null, race_role:$("p-role").value || "A", years_training:$("p-years").value,
    weekly_hours:$("p-hours").value ? Number($("p-hours").value) : 0, train_days:days, swim_days:getChecks("p-swim"), long_day:$("p-long").value,
    train_time:$("p-time").value, has_hr:$("p-hr").checked, has_power:$("p-power").checked, has_trainer:$("p-trainer").checked,
    injuries:$("p-inj").value.trim() || null, nudges_enabled:$("p-nudge").checked, progress_marks:$("p-marks").checked, lang:LANG,
    ramadan_mode:$("p-ram").value || null, ramadan_start:$("p-ram").value && $("p-ram").value !== "not_fasting" ? ($("p-ram-start").value || null) : null, ramadan_days:$("p-ram").value === "partly" ? getChecks("p-ram-days") : [],
    strength_pref:$("p-strength").value || "none", recovery_pref:$("p-recovery").value || "standard", summer_mode:$("p-summer").value || "auto", race_conditions:$("p-racecond").value || null,
    heat_new_until:$("p-heat").checked ? ((STATE.profile && STATE.profile.heat_new_until && STATE.profile.heat_new_until >= todayStr()) ? STATE.profile.heat_new_until : addDays(todayStr(), 14)) : null };
  if(!sb){ ok("profOk"); $("profOk").textContent = t("ePreview"); return; }
  if(row.ramadan_mode === "fasting" || row.ramadan_mode === "partly"){
    var hasC = (await sb.from("consents").select("id").eq("user_id", STATE.user.id).eq("kind","religion").is("withdrawn_at", null).limit(1)).data;
    if(!hasC || !hasC.length){
      if(!$("p-ram-cons").checked){ tocReveal("p-ram-cons"); return err("profErr", t("eRamCons")); }
      var cr = await sb.from("consents").insert({ user_id:STATE.user.id, kind:"religion", version:"2026-11-10", lang:LANG });
      if(cr.error) return err("profErr", t("eNet"));
    }
  }
  var cf = await cityFields("p-city"); if(cf.error) return err("profErr", cf.error); Object.assign(row, cf);
  var r = await sb.from("profiles").update(row).eq("user_id", STATE.user.id);
  if(r.error) return err("profErr", t("eNet"));
  track("profile_saved", "profile");
  var wasOpen = SET.open; await loadUser(); CITYEDIT = false; cityShow(); drawAboutMe(); SET.open = null; setApply(); $("profOk").textContent = t("profOk"); ok("profOk");
  if(wasOpen !== null){ var sx = setSections()[wasOpen]; if(sx && sx.box){ var sm = sx.box.querySelector(".setsum"); if(sm) sm.appendChild(el("p",{cls:"setok", role:"status", text:L("Saved.", "تم الحفظ.")})); try{ sx.h.scrollIntoView({ block:"start" }); }catch(x){} } }
});
if($("citySave")) $("citySave").addEventListener("click", async function(){
  err("cityErr"); if(!sb || !STATE.user) return;
  var cf = await cityFields("p-city"); if(cf.error) return err("cityErr", cf.error);
  if(!Object.keys(cf).length) return cityEdit(false);
  var r = await sb.from("profiles").update(cf).eq("user_id", STATE.user.id);
  if(r.error) return err("cityErr", t("eNet"));
  track("profile_saved", "profile"); await loadUser(); cityEdit(false);
});
if($("cityCancel")) $("cityCancel").addEventListener("click", function(){ cityEdit(false); });
$("dlBtn").addEventListener("click", async function(){
  if(!sb){ banner(t("ePreview")); return; }
  var r = await callFn("account", { action:"export" });
  if(!r){ banner(t("eSession"), true); return; }
  if(!r.ok){ banner(t("eNet"), true); return; }
  var blob = await r.blob(), a = el("a",{ href:URL.createObjectURL(blob), download:"ai-coach-data.json" }); document.body.appendChild(a); a.click(); a.remove();
});
$("delBtn").addEventListener("click", async function(){
  err("delErr");
  if($("delConfirm").value.trim() !== "DELETE") return err("delErr", t("eDel"));
  if(!sb){ banner(t("ePreview")); return; }
  var res = await sb.functions.invoke("account", { body:{ action:"delete" } });
  if(res.error) return err("delErr", t("eNet"));
  await sb.auth.signOut(); forgetNotices(); STATE.user = null; setTabs(); go("overview"); banner(t("delDone"));
});

/* ---------- membership ---------- */
function dl(id, rows){ var d = $(id); d.innerHTML = ""; rows.forEach(function(r){ d.appendChild(el("dt",{text:r[0]})); d.appendChild(el("dd",{text:r[1], dir:"ltr"})); }); }
// free_until() in the database is 2099-12-31, which stands for free membership with no end date (30 December 2026).
function noEnd(d){ return !!d && String(d) >= "2099"; }
async function renderMembership(){
  var noDetails = /^\[/.test(CONFIG.benefitPay.number);
  $("bpDetails").hidden = noDetails; $("bankDetails").hidden = noDetails;
  if(noDetails && $("payLaterNote") === null){ var nt = el("p",{cls:"note", id:"payLaterNote"}); $("bpDetails").parentNode.insertBefore(nt, $("bpDetails")); }
  if($("payLaterNote")){ $("payLaterNote").textContent = t("payLater"); $("payLaterNote").hidden = !noDetails; }
  dl("bpDetails", [[t("dName"), CONFIG.benefitPay.name], [t("dNumber"), CONFIG.benefitPay.number], [t("dRef"), STATE.profile ? STATE.profile.full_name : "Arabian Method"]]);
  dl("bankDetails", [[t("dHolder"), CONFIG.bank.holder], [t("dBank"), CONFIG.bank.bank], [t("dIban"), CONFIG.bank.iban], [t("dSwift"), CONFIG.bank.swift], [t("dRef"), STATE.profile ? STATE.profile.full_name : "Arabian Method"]]);
  var ms = $("memStatus"), form = $("payForm");
  if(!STATE.user){ ms.textContent = sb ? t("signedOutMem") : t("memLead"); form.hidden = !!sb; return; }
  form.hidden = false;
  var p = STATE.profile || {};
  ms.textContent = p.trial && !p.trial_started_at && p.status === "active" ? t("stTrialWait") : p.status === "active" && noEnd(p.paid_until) ? t("stFree") : p.trial && p.status === "active" && p.paid_until && p.trial_started_at && !STATE.hasPaid ? t("stTrial")(fmtDate(p.paid_until)) : p.status === "active" ? t("stActive")(fmtDate(p.paid_until)) : p.status === "pending_payment" ? t("stPending") : p.status === "closed" ? t("stClosed") : t("stPaused");
  var list = $("payList"); list.innerHTML = "";
  var pays = (await sb.from("payments").select("*").eq("user_id", STATE.user.id).order("created_at",{ascending:false}).limit(12)).data || [];
  STATE.hasPaid = pays.some(function(x){ return x.status === "confirmed"; });
  if(STATE.hasPaid && p.status === "active" && !noEnd(p.paid_until)) ms.textContent = t("stActive")(fmtDate(p.paid_until));
  pays.forEach(function(x){
    var label = {reported:t("pReported"), confirmed:t("pConfirmed"), rejected:t("pRejected")}[x.status];
    list.appendChild(el("li",{},[el("span",{text:x.created_at.slice(0,10) + ", US$" + x.amount + ", " + x.reference, dir:"ltr"}), el("span",{cls:"badge" + (x.status === "confirmed" ? " ok" : x.status === "rejected" ? " no" : " wait"), text:label})]));
  });
}
$("payForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("payErr"); ok("payOk", false);
  var ref = $("pay-ref").value.trim(), months = Number($("pay-months").value);
  if(ref.length < 3) return err("payErr", t("eRef"));
  if(!sb){ ok("payOk"); $("payOk").textContent = t("ePreview"); return; }
  var r = await sb.from("payments").insert({ user_id:STATE.user.id, method:$("pay-method").value, amount:CONFIG.fee * months, months:months, reference:ref });
  if(r.error) return err("payErr", t("eNet"));
  $("pay-ref").value = ""; $("payOk").textContent = t("payOk"); ok("payOk"); renderMembership();
});

/* ---------- admin ---------- */
function table(head, rows){
  var tb = el("table"), tr = el("tr"); head.forEach(function(h){ tr.appendChild(el("th",{text:h})); }); tb.appendChild(tr);
  rows.forEach(function(r){ var row = el("tr"); r.forEach(function(c){ var td = el("td"); if(typeof c === "string") td.textContent = c; else td.appendChild(c); row.appendChild(td); }); tb.appendChild(row); });
  return tb;
}
function btn(label, fn, cls){ var b = el("button",{cls:"btn small " + (cls || ""), type:"button", text:label}); b.addEventListener("click", async function(){ b.disabled = true; await fn(); renderAdmin(); }); return b; }
async function renderAdmin(){
  if(!sb || !STATE.admin) return;
  var people = (await sb.from("profiles").select("user_id,full_name,status,pause_reason,paid_until,race_distance,race_date,created_at,intervals_connected_at,first_plan_approved").order("created_at",{ascending:false})).data || [];
  var name = {}; people.forEach(function(p){ name[p.user_id] = p.full_name; });
  function section(id, title, node){ var box = $(id); box.innerHTML = ""; box.appendChild(el("h3",{text:title})); box.appendChild(node || el("p",{cls:"note", text:t("none")})); }

  var apps = (await sb.from("sponsorship_applications").select("*").order("created_at",{ascending:false}).limit(100)).data || [];
  if(apps.length){
    var tb = el("table",{},[el("tr",{},["Date","Name","Sport","Contact","Goal","Why","Status"].map(function(h){ return el("th",{text:h}); }))]);
    apps.forEach(function(a){
      var st = el("select",{cls:"sel"},["new","accepted","declined"].map(function(v){ var o = el("option",{value:v, text:v}); if(v === a.status) o.selected = true; return o; }));
      st.addEventListener("change", async function(){ await sb.from("sponsorship_applications").update({status:st.value, reviewed_at:new Date().toISOString()}).eq("id", a.id); });
      tb.appendChild(el("tr",{},[el("td",{text:a.created_at.slice(0,10)}), el("td",{text:a.full_name}), el("td",{text:a.sport}), el("td",{text:a.email + " " + a.phone}), el("td",{text:a.goal || ""}), el("td",{text:a.reason}), el("td",{},[st])]));
    });
    section("admSponsor", "Sponsorship applications (" + apps.filter(function(a){ return a.status === "new"; }).length + " new)", el("div",{cls:"card"},[tb]));
  } else section("admSponsor", "Sponsorship applications");
  var chats = (await sb.from("coach_messages").select("id,created_at,user_id,role,body,pending").order("created_at",{ascending:false}).limit(300)).data || [];
  var byUser = {}; chats.forEach(function(m){ (byUser[m.user_id] = byUser[m.user_id] || []).push(m); });
  var cbox = el("div");
  Object.keys(byUser).forEach(function(uid){
    var list = byUser[uid].slice(0, 12).reverse();
    var waiting = byUser[uid].some(function(m){ return m.pending; });
    var card = el("div",{cls:"card"},[el("p",{cls:"micro", text:(name[uid] || "Athlete") + (waiting ? ", " + t("admWaiting") : "")})]);
    list.forEach(function(m){ card.appendChild(el("p",{cls:"note", dir:"auto", text:m.created_at.slice(5,16).replace("T"," ") + "  " + (m.role === "athlete" ? "Athlete" : m.role === "admin" ? "Dr. Saqer AlKhalifa" : "Coach") + (m.pending ? " (held)" : "") + ": " + m.body})); });
    var ta = el("textarea",{cls:"ta", rows:"2", maxlength:"2000"});
    card.appendChild(ta);
    card.appendChild(el("div",{cls:"ck-cta"},[btn(t("admReply"), async function(){
      var v = ta.value.trim(); if(!v) return;
      await sb.from("coach_messages").insert({ user_id:uid, role:"admin", body:v, source:"chat" });
      await sb.from("coach_messages").update({ pending:false }).eq("user_id", uid).eq("pending", true);
    })]));
    cbox.appendChild(card);
  });
  section("admChats", t("admChats"), Object.keys(byUser).length ? cbox : null);
  var flags = (await sb.from("flags").select("*").is("resolved_at", null).order("urgent",{ascending:false}).order("created_at")).data || [];
  section("admFlags", t("admFlags"), flags.length ? table([L("Reported", "تاريخ البلاغ"), L("Athlete", "الرياضي"), L("Reason", "السبب"), L("Action", "إجراء")], flags.map(function(f){
    return [f.created_at.slice(0,16).replace("T"," "), name[f.user_id] || "", (f.urgent ? "URGENT, " : "") + f.reason.replace(/_/g," ") + (f.detail ? ": " + f.detail : ""),
      btn(t("resolve"), function(){ return sb.from("flags").update({ resolved_at:new Date().toISOString() }).eq("id", f.id); }, "ghost")];
  })) : null);

  var plans = (await sb.from("plans").select("*").eq("status","awaiting_approval").order("week_start")).data || [];
  var pbox = el("div");
  for(var i = 0; i < plans.length; i++){
    (function(pl){
      var card = el("div",{cls:"card"},[el("p",{cls:"micro", text:(name[pl.user_id] || "") + ", " + pl.week_start + ", " + (pl.phase || "") + (pl.is_recovery ? ", recovery" : "") + (pl.is_taper ? ", taper" : "")}), el("p",{text:pl.coach_note_en || ""})]);
      pbox.appendChild(card);
      sb.from("sessions").select("*").eq("plan_id", pl.id).order("day").then(function(r){
        card.appendChild(table([L("Day", "اليوم"), L("Session", "الحصة"), L("Intensity", "الشدة"), L("Time", "المدة")], (r.data || []).map(function(s){ return [s.day + " " + dowKey(s.day), s.title_en + (s.downgraded_reason ? " (" + s.downgraded_reason + ")" : ""), s.intensity, hm(s.minutes)]; })));
        var v = pl.validation || [];
        if(v.length) card.appendChild(el("p",{cls:"note", text:t("ruleNotes") + ": " + v.map(function(x){ return x.message + " (" + (x.fixed ? t("fixed") : t("unresolved")) + ")"; }).join(" ")}));
        card.appendChild(el("div",{cls:"ck-cta"},[
          btn(t("approve"), async function(){ await sb.from("plans").update({ status:"approved", approved_at:new Date().toISOString(), approved_by:STATE.user.id }).eq("id", pl.id); await sb.from("profiles").update({ first_plan_approved:true }).eq("user_id", pl.user_id); }),
          btn(t("reject"), function(){ return sb.from("plans").update({ status:"rejected" }).eq("id", pl.id); }, "ghost")]));
      });
    })(plans[i]);
  }
  section("admPlans", t("admPlans"), plans.length ? pbox : null);

  var pays = (await sb.from("payments").select("*").eq("status","reported").order("created_at")).data || [];
  section("admPays", t("admPays"), pays.length ? table([L("Reported", "تاريخ البلاغ"), L("Athlete", "الرياضي"), L("Payment", "الدفعة"), L("Reference", "المرجع"), L("Action", "إجراء")], pays.map(function(x){
    return [x.created_at.slice(0,10), name[x.user_id] || "", "US$" + x.amount + ", " + x.months + " mo, " + (x.method === "benefitpay" ? "BenefitPay" : "bank"), x.reference,
      el("div",{cls:"ck-cta"},[btn(t("confirm"), function(){ return sb.from("payments").update({ status:"confirmed" }).eq("id", x.id); }), btn(t("notFound"), function(){ return sb.from("payments").update({ status:"rejected" }).eq("id", x.id); }, "ghost")])];
  })) : null);

  var cl = (await sb.from("clearances").select("*").is("reviewed_at", null).order("created_at")).data || [];
  section("admClear", t("admClear"), cl.length ? table([L("Confirmed", "تاريخ التأكيد"), L("Athlete", "الرياضي"), L("Action", "إجراء")], cl.map(function(c){
    return [c.created_at.slice(0,10), name[c.user_id] || "", btn(t("reactivate"), async function(){
      await sb.from("clearances").update({ reviewed_at:new Date().toISOString() }).eq("id", c.id);
      await sb.from("profiles").update({ status:"active", pause_reason:null }).eq("user_id", c.user_id);
      await sb.from("flags").update({ resolved_at:new Date().toISOString(), resolution:"cleared by doctor" }).eq("user_id", c.user_id).is("resolved_at", null);
    })];
  })) : null);

  section("admAthletes", t("admAth") + " (" + people.length + ")", people.length ? table([L("Athlete", "الرياضي"), L("Status", "الحالة"), L("Free access", "الوصول المجاني"), L("Target race", "السباق المستهدف"), L("Watch connection", "ربط الساعة")], people.map(function(p){
    return [p.full_name, p.status + (p.pause_reason ? " (" + p.pause_reason + ")" : ""), noEnd(p.paid_until) ? L("No end date", "بلا تاريخ انتهاء") : p.paid_until ? L("Until ", "حتى ") + fmtDate(p.paid_until) : L("Not started", "لم يبدأ"), (p.race_distance || "") + " " + (p.race_date || ""), p.intervals_connected_at ? "Intervals.icu" : ""];
  })) : null);
}

/* ---------- start ---------- */
if(!LIVE) $("previewBar").hidden = false;
applyI18n();
loadFlags().then(loadUser).then(function(){
  if(LINK_ERR){ go("signin", true); banner(t("eLinkOld"), true); history.replaceState(null, "", location.pathname + "#signin"); return; }
  if(RECOVERY){ showReset(); return; }
  if(SIGNUP_LINK && STATE.user) trackOnce("email_confirmed");
  var h = (location.hash || "").slice(1).split(/[#&]/)[0];
  // Signed in athletes open on My week, or on the setup until it is done (8 December 2026).
  if((!h || /access_token|type=signup/.test(location.hash)) && STATE.user) h = STATE.admin ? "week" : isBasicProfile() ? "setup" : "week";
  go(h || "overview", /access_token|error=/.test(location.hash) ? true : false);
});

/* ---------- zones, estimates, race plans, fitness results and sweat rate (added 11 November 2026) ---------- */
function L(en, ar){ return LANG === "ar" ? ar : en; }
function mmss(sec){ sec = Math.round(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60; return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(x).padStart(2, "0"); }
function rangeTxt(r, fmt){ if(!r) return ""; var a = r[0], b = r[1]; fmt = fmt || String; if(!a) return L("under ", "أقل من ") + fmt(b); if(b == null) return fmt(a) + "+"; return fmt(a) + L(" to ", " إلى ") + fmt(b); }
function paceTxt(r){ if(!r) return ""; var f = r[0], w = r[1]; if(w == null) return L("slower than ", "أبطأ من ") + mmss(f); if(f == null) return L("faster than ", "أسرع من ") + mmss(w); return mmss(f) + L(" to ", " إلى ") + mmss(w); }
function zoneHint(sport, zone, ownPace){
  var z = (STATE.profile || {}).zones; if(!z || !zone) return "";
  var i = zone - 1, out = [];
  if(sport === "run" && z.run){ if(z.run.hr) out.push(rangeTxt(z.run.hr[i]) + L(" bpm", " نبضة")); if(z.run.pace && !ownPace) out.push(paceTxt(z.run.pace[i]) + L(" per km", " لكل كم")); }
  if(sport === "bike" && z.bike){ if(z.bike.power) out.push(rangeTxt(z.bike.power[i]) + " W"); else if(z.bike.hr) out.push(rangeTxt(z.bike.hr[i]) + L(" bpm", " نبضة")); }
  if(sport === "swim" && z.swim && z.swim.pace) out.push(paceTxt(z.swim.pace[i]) + L(" per 100 m", " لكل 100 م"));
  return out.length ? " (" + out.join(sep()) + ")" : "";
}
// The runner's own marathon as the base of a marathon estimate (18 December 2026, AI Coach doc
// claude/Arabian_Method_Threshold_Algorithm_AM-CS1.md, part "Marathon estimate"). The same rule is written for insights in
// fn-applied/insights-v14.ts (ownMarathon); keep the two the same. Marathons are fitness_results rows of kind race, 42 km, saved by
// threshold-auto with the WBGT of the day and the critical speed of the 16 weeks before. Each time is brought to neutral weather
// (Ely 2007 slope per degree above 15 degrees WBGT, the top of the best band in Mantzios 2022), the newest one is scaled by critical
// speed then against now (held within 5 percent), and the range is half the spread of the runner's own marathons, between 2 and 5
// percent, or 3 percent with one marathon.
function ownHeatSlope(sec){ var a = 7800, b = 10800; return sec <= a ? 0.002 : sec >= b ? 0.006 : 0.002 + (sec - a) / (b - a) * 0.004; }
async function ownMarathonEstimate(){
  try{
    var from = addDays(todayStr(), -365);
    var rows = (await sb.from("fitness_results").select("day,kind,data").eq("user_id", STATE.user.id).in("kind", ["race", "run_test"]).gte("day", from)).data || [];
    var ms = rows.filter(function(r){ return r.kind === "race" && r.data && Number(r.data.distance_m) >= 42000 && Number(r.data.time_s) > 7000 && !r.data.excluded; }).map(function(r){
      var raw = Number(r.data.time_s), w = r.data.wbgt;
      return { day:r.day, neutral: typeof w === "number" && w > 15 ? raw / (1 + ownHeatSlope(raw) * (w - 15)) : raw, cs: Number(r.data.cs_then_ms) || null };
    }).sort(function(a, b){ return a.day < b.day ? 1 : -1; });
    if(!ms.length) return null;
    var base = ms[0];
    var tests = rows.filter(function(r){ return r.kind === "run_test" && r.data && Number(r.data.critical_speed_ms) > 0; }).sort(function(a, b){ return a.day < b.day ? 1 : -1; });
    var csNow = tests.length ? Number(tests[0].data.critical_speed_ms) : null;
    var f = base.cs && csNow ? base.cs / csNow : 1; f = Math.max(0.95, Math.min(1.05, f));
    var times = ms.map(function(m){ return m.neutral; });
    var band = ms.length > 1 ? Math.max(0.02, Math.min(0.05, (Math.max.apply(null, times) - Math.min.apply(null, times)) / 2 / base.neutral)) : 0.03;
    var mid = base.neutral * f;
    return { low: mid * (1 - band), high: mid * (1 + band), day: base.day, n: ms.length };
  }catch(e){ return null; }
}
async function drawPrediction(){
  var c = $("predCard"); c.hidden = true; c.innerHTML = "";
  if(!sb || !STATE.user) return;
  var pr = (await sb.from("predictions").select("*").eq("user_id", STATE.user.id).maybeSingle()).data;
  c.hidden = true; c.innerHTML = "";
  if(!pr) return;
  var own = pr.race_distance === "marathon" ? await ownMarathonEstimate() : null;
  c.hidden = true; c.innerHTML = "";
  // The card names the race it is about and gives the range in hours and minutes (18 December 2026: the bare range with seconds
  // read as a puzzle, and seconds claim a precision the estimate does not have).
  // The heading says what the number is (a finish time estimate), for which distance and for which race, in the size of a heading,
  // after Dr. Saqer found a bare range with a small label above it unreadable (18 December 2026).
  var prRace = (STATE.profile && STATE.profile.race_name) ? shortRace(STATE.profile.race_name) : "", prDist = (function(x){ x = String(x || "").split(/, |، /).pop(); return x.charAt(0).toUpperCase() + x.slice(1); })(distName(pr.race_distance)), prLab = el("h3",{cls:"predh"});
  isoText(prLab, L(prDist + " finish time estimate" + (prRace ? ": \u2068" + prRace + "\u2069" : ""), "تقدير زمن إنهاء " + prDist + (prRace ? ": \u2068" + prRace + "\u2069" : ""))); c.appendChild(prLab);
  if(pr.mid_s){
    // Arabic shows the range in Arabic words with Arabic-Indic digits; each time is isolated so it keeps its order (final audit, 10 December 2026).
    var predRange = hm(Math.round((own ? own.low : pr.low_s) / 60)) + L(" to ", " إلى ") + hm(Math.round((own ? own.high : pr.high_s) / 60));
    c.appendChild(el("p",{cls:"predv", text:predRange}));
    if(own) c.appendChild(el("p",{text:L("This starts from your own marathon of " + shortDate(own.day) + ", adjusted for the weather that day and for how your critical speed has changed since. The range comes from " + (own.n > 1 ? "the spread of your own marathons" : "the one marathon on record") + ". It is an estimate for a cool, flat road course, not a target.", "ينطلق هذا التقدير من ماراثونك بتاريخ " + shortDate(own.day) + "، بعد تعديله بحسب طقس ذلك اليوم وبحسب تغير سرعتك الحرجة منذ ذلك الحين. والمدى مأخوذ من " + (own.n > 1 ? "تفاوت أزمنة ماراثوناتك" : "الماراثون الوحيد المسجل") + ". وهو تقدير لمسار مستو معبد في جو معتدل، وليس هدفا.")}));
    else c.appendChild(el("p",{text:L("This is where your latest race or test result and your recent running point, not a target. It assumes a cool, flat road course, so a result from a trail, sand or hot race makes it slower than you are on the road. It updates when you add a newer result.", "هذا ما تشير إليه آخر نتيجة سباق أو اختبار لك وجريك الأخير، وليس هدفا. يفترض مسارا مستويا معبدا وجوا معتدلا، لذلك تجعله نتيجة من سباق على مسار ترابي أو رملي أو في الحر أبطأ من مستواك على الطريق. يتحدث عند إضافة نتيجة أحدث.")}));
    if(pr.heat_low_s && !own) c.appendChild(el("p",{text:L("With the race-day forecast (WBGT about " + pr.heat_wbgt + " degrees): " + mmss(pr.heat_low_s) + " to " + mmss(pr.heat_high_s) + ".", "مع توقعات طقس يوم السباق (مؤشر الحرارة الرطبة حوالي " + pr.heat_wbgt + " درجة): من " + mmss(pr.heat_low_s) + " إلى " + mmss(pr.heat_high_s) + ".")}));
    var h = (pr.history || []).slice(-8);
    if(h.length > 1 && !own) c.appendChild(LANG === "ar" ? el("p",{cls:"note", text:h.map(function(x){ return dayMonth(x.day) + " \u2066" + mmss(x.mid_s) + "\u2069"; }).join("، ")}) : el("p",{cls:"note", dir:"ltr", text:h.map(function(x){ return dayMonth(x.day) + " " + mmss(x.mid_s); }).join("   ")}));
  } else {
    var why = {triathlon:L("There is no finish time estimate for triathlon, because no tested method predicts it well. Your race plan gives targets for each discipline instead.", "لا نقدم زمنا متوقعا للترايثلون لعدم وجود طريقة مجربة تتنبأ به بدقة، وتعطيك خطة السباق أهدافا لكل رياضة بدلا من ذلك."), result:L("Add a race from the last eight weeks or a 30 minute running test in Training settings to see an estimate.", "أضف سباقا من الأسابيع الثمانية الأخيرة أو اختبار جري لمدة 30 دقيقة في إعدادات التدريب لترى التقدير."), four_weeks:L("A marathon estimate needs four weeks of training data. It will appear once that is in.", "يحتاج تقدير الماراثون إلى أربعة أسابيع من بيانات التدريب، وسيظهر عند توفرها."), ultra:L("There is no finish time estimate for ultramarathons, because no tested method predicts one well from training data. Your race plan gives effort, fuel and fluid targets instead.", "لا نقدم زمنا متوقعا لسباقات الألترا ماراثون لعدم وجود طريقة مجربة تتنبأ به بدقة من بيانات التدريب، وتعطيك خطة السباق أهدافا للجهد والوقود والسوائل بدلا من ذلك.")}[pr.missing];
    if(!why) return;
    c.appendChild(el("p",{text:why}));
  }
  c.hidden = false;
}
async function latestRacePlan(){
  if(!sb || !STATE.user) return null;
  var r = (await sb.from("race_plans").select("*").eq("user_id", STATE.user.id).gte("race_date", todayStr()).order("created_at",{ascending:false}).limit(1)).data;
  if(!r || !r[0]) return null;
  // On race day the plan stays until the athlete saves a result; after that day it is over (17 December 2026).
  if(r[0].race_date === todayStr()){ var d = (await sb.from("race_results").select("id").eq("user_id", STATE.user.id).eq("race_day", r[0].race_date).limit(1)).data; if(d && d.length) return null; }
  return r[0];
}
async function drawRacePlanCard(){
  var c = $("rpCard"); c.hidden = true; c.innerHTML = "";
  var rp = await latestRacePlan(); c.hidden = true; c.innerHTML = ""; if(!rp) return;
  if(SLOT_DISMISSED.rpCard) return;
  c.appendChild(el("p",{text:L("Your race plan is ready on your Progress page, with pacing, fueling and the forecast for race day.", "خطة سباقك جاهزة في صفحة التقدم، مع الإيقاع والتغذية وتوقعات الطقس ليوم السباق.")}));
  var a = el("a",{href:"#raceplan", "data-go":"raceplan", cls:"btn small", text:L("Open the race plan", "افتح خطة السباق")});
  var x = el("button",{type:"button", cls:"btn ghost small", text:L("Not now", "ليس الآن")});
  x.addEventListener("click", function(){ SLOT_DISMISSED.rpCard = 1; c.hidden = true; });
  c.appendChild(el("div",{cls:"ck-cta"},[a, x])); c.hidden = false;
}
/* ---------- the game layer, step G2, and the city for the forecast (built 10 December 2026) ----------
   Hidden until the database row feature_flags g2 is switched on, after every part of G2 passes. Weeks in a row with spare weeks,
   total weeks kept and the level come from progress_summary in the database, for complete weeks only (a week counts once its
   Thursday has ended). Badges are a small fixed set and are never taken away; a race medal follows a yes to "did you finish".
   The city field and the city notice appear once the table feature_flags exists, which the same migration creates. */
async function loadFlags(){
  if(!sb){ FLAGS = { city:true, g2:!!CONFIG.g2, g3:!!CONFIG.g3, g4:!!CONFIG.g4, g4_open:true }; }
  else {
    try{ var r = await sb.from("feature_flags").select("name,enabled"); if(!r.error){ FLAGS.city = true; (r.data || []).forEach(function(f){ FLAGS[f.name] = !!f.enabled; }); } }catch(e){}
  }
  document.documentElement.classList.toggle("citylive", !!FLAGS.city);
  document.querySelectorAll(".cityrow").forEach(function(x){ x.hidden = !FLAGS.city; }); cityShow(); drawAboutMe();
}
function g2On(){ return marksOn() && !!CONFIG.g2 && !!FLAGS.g2; }
// Step G3 (the paths) is behind the database row feature_flags g3; CONFIG.g3 is a kill switch. The road, the setup steps, the test
// challenge, the push request and the return line are not game marks, so the Progress marks switch does not hide them.
function g3On(){ return !!CONFIG.g3 && !!FLAGS.g3; }
function arD(s){ return LANG === "ar" ? String(s).replace(/\d/g, function(d){ return "٠١٢٣٤٥٦٧٨٩"[d]; }) : String(s); }
var SAMPLE_PROG = { weeks_in_row:3, total_kept:7, spares:2, level:1, next_level_at:12,
  badges:[{kind:"first_session", earned_at:"2026-10-17"}, {kind:"first_week", earned_at:"2026-10-22"}, {kind:"watch", earned_at:"2026-10-25"}, {kind:"level_1", earned_at:"2026-11-12"}],
  medals:[{race_name:"Bahrain Duathlon", race_day:"2026-11-20", distance:"sprint", finish_time:"1:12:40"}] };
async function loadProg(){
  if(!g2On()){ PROG = null; return null; }
  if(!sb){ PROG = SAMPLE_PROG; return PROG; }
  try{ var r = await sb.rpc("progress_summary"); PROG = r.error ? null : r.data; }catch(e){ PROG = null; }
  return PROG;
}
var BADGE = {
  first_session:["First session kept", "أول حصة مكتملة", "Tap Done after your next session, or let your watch send it.", "اضغط تم بعد حصتك القادمة، أو دع ساعتك ترسلها."],
  first_week:["First week kept", "أول أسبوع مكتمل", "Keep four in five of the planned sessions in one week.", "أكمل أربعا من كل خمس حصص مخطط لها في أسبوع واحد."],
  watch:["Watch connected", "ربط الساعة", "Connect your watch on the Watch and devices page, so your sessions count on their own.", "اربط ساعتك من صفحة الساعة والأجهزة، فتُحسب حصصك تلقائيا."],
  first_test:["First fitness test", "أول اختبار لياقة", "Record a fitness test in Training settings to get personal zones and a race estimate.", "سجّل اختبار لياقة في إعدادات التدريب لتحصل على مناطق تدريب شخصية وتقدير لزمن سباقك."],
  heat_block:["Heat block completed", "إتمام فترة التأقلم مع الحر", "Keep at least half of the sessions in your 14 days of heat acclimation.", "أكمل نصف الحصص على الأقل في أيام التأقلم مع الحر الأربعة عشر."],
  ramadan_block:["Ramadan block kept", "فترة رمضان مكتملة", "Keep every week of your training in Ramadan.", "أكمل كل أسابيع تدريبك في رمضان."]
};
var LEVEL_AT = [4, 12, 26, 52, 104];
function levelName(n){ return L("Level " + n, "المستوى " + arD(n)); }
function badgeName(k){ var m = /^level_(\d)$/.exec(k); if(m) return levelName(m[1]); var b = BADGE[k]; return b ? L(b[0], b[1]) : k; }
function hasBadge(k){ return !!(PROG && (PROG.badges || []).some(function(b){ return b.kind === k; })); }
function goalsFor(pr){
  var out = [], p = STATE.profile || {}, lv = pr.level || 0;
  ["first_session", "first_week"].forEach(function(k){ if(!hasBadge(k)) out.push({k:k}); });
  if(lv < 5 && pr.total_kept > 0) out.push({k:"level", n:lv + 1, at:LEVEL_AT[lv], have:pr.total_kept});
  if(!hasBadge("watch") && !p.intervals_athlete_id) out.push({k:"watch"});
  if(!hasBadge("first_test")) out.push({k:"first_test"});
  if(lv < 5 && !pr.total_kept) out.push({k:"level", n:1, at:4, have:0});
  return out;
}
var STAR_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="translate(16 16)" fill="#E2A93B" stroke="#E2A93B" stroke-width="2" stroke-linejoin="round"><rect x="-9" y="-9" width="18" height="18"/><rect x="-9" y="-9" width="18" height="18" transform="rotate(45)"/></g></svg>';
var MEDAL_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 3h4l3 8h-4zM22 3h-4l-3 8h4z" fill="#E2A93B"/><circle cx="16" cy="20" r="9" fill="none" stroke="#E2A93B" stroke-width="2.5"/><circle cx="16" cy="20" r="4" fill="#E2A93B"/></svg>';
function iconSpan(svg){ var s = el("span",{cls:"mi"}); s.innerHTML = svg; return s; }
function drawG2(){
  var cnt = $("pgCounts"), goals = $("pgGoals"), marks = $("pgMarks"), share = $("pgShare"), lvl = $("pgLevel");
  if(!cnt) return;
  [cnt, goals, marks, share].forEach(function(x){ x.hidden = true; x.innerHTML = ""; }); lvl.hidden = true; lvl.textContent = "";
  if(!g2On() || !PROG) return;
  var pr = PROG, fresh = !pr.total_kept && !(pr.badges || []).length && !(pr.medals || []).length;
  if(pr.level > 0){ lvl.textContent = levelName(pr.level); lvl.hidden = false; }
  if(!fresh){
    [[pr.weeks_in_row, L("Weeks in a row", "أسابيع متتالية"), " gold"], [pr.total_kept, L("Weeks kept", "أسابيع مكتملة"), ""], [pr.spares, L("Spare weeks", "أسابيع احتياطية"), ""]].forEach(function(x){
      cnt.appendChild(el("div",{cls:"pgc" + x[2]},[el("b",{text:arD(x[0] || 0)}), el("span",{text:x[1]})]));
    });
    cnt.hidden = false;
  }
  goals.appendChild(el("h3",{text:L("Next goals", "الأهداف القادمة")}));
  if(fresh) goals.appendChild(el("p",{cls:"lead", text:L("Your progress marks begin with your first session kept.", "تبدأ علامات تقدمك بأول حصة تكملها.")}));
  goalsFor(pr).slice(0, fresh ? 1 : 2).forEach(function(g){
    var row = el("div",{cls:"goal"});
    if(g.k === "level"){
      row.appendChild(el("p",{cls:"gt", text:levelName(g.n)}));
      row.appendChild(el("p",{cls:"gfig", text:L(g.have + " of " + g.at + " weeks kept", arD(g.have) + " من " + arD(g.at) + " " + (g.at <= 10 ? "أسابيع مكتملة" : g.at >= 100 ? "أسبوع مكتمل" : "أسبوعا مكتملا"))}));
      var bar = el("div",{cls:"gbar", "aria-hidden":"true"}), fill = el("span"); fill.style.width = Math.min(100, Math.round(g.have * 100 / g.at)) + "%"; bar.appendChild(fill); row.appendChild(bar);
    } else {
      row.appendChild(el("p",{cls:"gt", text:badgeName(g.k)}));
      row.appendChild(el("p",{cls:"gh", text:L(BADGE[g.k][2], BADGE[g.k][3])}));
    }
    goals.appendChild(row);
  });
  goals.hidden = false;
  if((pr.badges || []).length || (pr.medals || []).length){
    marks.appendChild(el("h3",{text:L("Badges and medals", "الشارات والميداليات")}));
    // A grid of four columns on the dark blue panel, medals first, the star above a short name; the date earned and the
    // race details show below the grid when a mark is tapped (audit 3, following the approved drawing).
    var grid = el("div",{cls:"mgrid"}), det = el("p",{cls:"mdet", "aria-live":"polite"}); det.hidden = true;
    var addMark = function(icon, name, detail){
      var b = el("button",{cls:"mcell", type:"button", "aria-expanded":"false"},[iconSpan(icon), el("span",{cls:"mt", text:name})]);
      b.addEventListener("click", function(){
        var open = b.getAttribute("aria-expanded") !== "true";
        grid.querySelectorAll(".mcell").forEach(function(o){ o.setAttribute("aria-expanded", "false"); });
        if(open){ b.setAttribute("aria-expanded", "true"); det.textContent = name + sep() + detail; det.hidden = false; } else det.hidden = true;
      });
      grid.appendChild(b);
    };
    (pr.medals || []).forEach(function(m){ addMark(MEDAL_ICON, m.race_name, [m.distance ? distName(m.distance) : "", shortDate(m.race_day), m.finish_time ? arD(m.finish_time) : ""].filter(Boolean).join(sep())); });
    (pr.badges || []).slice().reverse().forEach(function(b){ addMark(STAR_ICON, badgeName(b.kind), L("earned ", "حصلت عليها في ") + shortDate(b.earned_at)); });
    marks.appendChild(grid); marks.appendChild(det); marks.hidden = false;
  }
  var items = shareItems(pr);
  if(items.length){
    // Closed until tapped (25 December 2026): sharing is the athlete's own choice and never sits among their training data.
    var fold = el("details",{cls:"fold", id:"shareFold"},[el("summary",{},[el("h3",{text:L("Share what you earned", "شارك ما حققته")})])]); share.appendChild(fold);
    fold.appendChild(el("p",{cls:"note", text:L("The image shows the mark you earned, your name and the site address, and never your pace or distance.", "تُظهر الصورة العلامة التي حققتها واسمك وعنوان الموقع، ولا تُظهر سرعتك أو مسافاتك أبدا.")}));
    var sel = el("select",{cls:"sel", id:"pgShareSel"});
    items.forEach(function(it, i){ sel.appendChild(el("option",{value:String(i), text:it.option})); });
    var b1 = el("button",{cls:"btn", type:"button", text:L("Share to a story", "شارك في القصص")});
    var b2 = el("button",{cls:"btn ghost", type:"button", text:L("Share as a post", "شارك في منشور")});
    b1.addEventListener("click", function(){ shareImage(items[Number(sel.value)], 1080, 1920); });
    b2.addEventListener("click", function(){ shareImage(items[Number(sel.value)], 1080, 1080); });
    fold.appendChild(el("div",{cls:"field"},[el("label",{"for":"pgShareSel", text:L("What to share", "ما الذي تشاركه")}), sel])); fold.appendChild(el("div",{cls:"ck-cta"},[b1, b2])); share.hidden = false;
  }
}
function shareItems(pr){
  var out = [];
  if(pr.weeks_in_row > 0) out.push({big:pr.weeks_in_row, label:L("weeks in a row", "أسابيع متتالية"), option:L("Weeks in a row", "أسابيع متتالية")});
  if(pr.last_week && pr.last_week.status === "kept" || (!sb && pr.total_kept)) out.push({big:pr.total_kept, label:L("weeks kept", "أسابيع مكتملة"), option:L("Week kept", "أسبوع مكتمل")});
  if(pr.level > 0) out.push({big:pr.level, label:L("level", "المستوى"), option:levelName(pr.level)});
  (pr.badges || []).forEach(function(b){ if(!/^level_/.test(b.kind)) out.push({title:badgeName(b.kind), label:L("badge", "شارة"), option:L("Badge: ", "شارة: ") + badgeName(b.kind)}); });
  (pr.medals || []).forEach(function(m){ out.push({title:m.race_name, label:L("medal, ", "ميدالية، ") + arD(fmtDate(m.race_day)), option:L("Medal: ", "ميدالية: ") + m.race_name}); });
  return out;
}
function raceLine(){
  var p = STATE.profile || {};
  // The race name stays exactly as written and is isolated from the text around it; only the digits of the date are converted (audit 3).
  if(!sb) return "\u2068IRONMAN 70.3 Muscat\u2069" + L(", ", "، ") + arD(fmtDate(addDays(todayStr(), 56)));
  if(!p.race_date || p.race_date < todayStr()) return "";
  return "\u2068" + (p.race_name || distName(p.race_distance)) + "\u2069" + L(", ", "، ") + arD(fmtDate(p.race_date));
}
function wrapLines(x, text, maxW){
  var words = String(text).split(/\s+/), lines = [], cur = "";
  words.forEach(function(w){ var tr = cur ? cur + " " + w : w; if(x.measureText(tr).width > maxW && cur){ lines.push(cur); cur = w; } else cur = tr; });
  if(cur) lines.push(cur); return lines.slice(0, 3);
}
async function shareImage(it, W, H){
  if(!it) return;
  var F = '"Readex Pro", sans-serif';
  try{ await document.fonts.load("700 80px " + F); }catch(e){}
  var c = document.createElement("canvas"); c.width = W; c.height = H;
  var x = c.getContext("2d"), sq = W === H, ar = LANG === "ar";
  x.fillStyle = "#0F1B2D"; x.fillRect(0, 0, W, H);
  x.textAlign = "center"; x.textBaseline = "alphabetic"; x.direction = ar ? "rtl" : "ltr";
  // The gold star at the top, the site's eight pointed star with every point lit.
  var cx = W / 2, cy = sq ? 230 : 470, R = sq ? 140 : 220, r = R * 0.76;
  for(var k = 0; k < 8; k++){
    var a = (k * 45 - 90) * Math.PI / 180, a1 = a - Math.PI / 8, a2 = a + Math.PI / 8;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + r * Math.cos(a1), cy + r * Math.sin(a1)); x.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); x.lineTo(cx + r * Math.cos(a2), cy + r * Math.sin(a2)); x.closePath();
    x.fillStyle = "#E2A93B"; x.fill();
  }
  x.beginPath(); x.arc(cx, cy, R * 0.59, 0, 2 * Math.PI); x.fillStyle = "#0F1B2D"; x.fill(); x.lineWidth = sq ? 4 : 6; x.strokeStyle = "#E2A93B"; x.stroke();
  var y = cy + R + (sq ? 150 : 250);
  if(it.big != null){
    x.fillStyle = "#E2A93B"; x.font = "700 " + (sq ? 170 : 260) + "px " + F; x.fillText(arD(it.big), cx, y);
    y += sq ? 70 : 110; x.fillStyle = "#FFFFFF"; x.font = "500 " + (sq ? 50 : 64) + "px " + F; x.fillText(it.label, cx, y);
  } else {
    x.fillStyle = "#E2A93B"; x.font = "700 " + (sq ? 70 : 92) + "px " + F;
    var ls = wrapLines(x, it.title, W - 160).map(function(l){ return "\u2068" + l + "\u2069"; }); y -= sq ? 60 : 100;
    ls.forEach(function(l){ x.fillText(l, cx, y); y += sq ? 84 : 110; });
    x.fillStyle = "#FFFFFF"; x.font = "500 " + (sq ? 44 : 58) + "px " + F; x.fillText(it.label, cx, y);
  }
  var p = STATE.profile || {}, name = sb ? (p.full_name || "") : L("Sample athlete", "رياضي تجريبي"), fno = sb ? p.founding_no : 7;
  y += sq ? 100 : 180; x.fillStyle = "#FFFFFF"; x.font = "600 " + (sq ? 52 : 66) + "px " + F; x.fillText(name, cx, y);
  var sub = [PROG && PROG.level ? levelName(PROG.level) : "", fno ? L("Founding member No. " + fno, "عضو مؤسس رقم " + arD(fno)) : ""].filter(Boolean).join(sep());
  if(sub){ y += sq ? 64 : 90; x.fillStyle = "#E2A93B"; x.font = "500 " + (sq ? 38 : 48) + "px " + F; x.fillText(sub, cx, y); }
  var race = raceLine(); if(race){ y += sq ? 58 : 80; x.fillStyle = "#AEB7C4"; x.font = "400 " + (sq ? 34 : 44) + "px " + F; x.fillText(race, cx, y); }
  x.fillStyle = "#E2A93B"; x.font = "700 " + (sq ? 46 : 58) + "px " + F; x.fillText(L("Arabian Method", "المنهج العربي"), cx, H - (sq ? 100 : 170));
  x.direction = "ltr"; x.fillStyle = "#FFFFFF"; x.font = "400 " + (sq ? 32 : 42) + "px " + F; x.fillText("arabianmethod.com", cx, H - (sq ? 52 : 105));
  c.toBlob(async function(blob){
    if(!blob) return;
    var fname = "arabian-method-" + (sq ? "square" : "story") + ".png";
    try{ var file = new File([blob], fname, {type:"image/png"}); if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file]}); return; } }catch(e){ if(e && e.name === "AbortError") return; }
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }, "image/png");
}
/* ---------- Step T4, sharing and invitations (24 December 2026) ----------
   The share buttons on the race estimate and the race plan were removed on 25 December 2026: only something earned can be shared.
   refCode: a personal invitation link (?ref=<8 letters>) is kept on the device for 30 days and sent with the registration in the
   account metadata (key ref); the database records the inviter on the new profile. inviteClaim sends a kept code once after the
   first sign-in, for a sign-in with Google or Apple or a confirmation opened in another browser. The inviter sees only counts. */
function refCode(){
  try{ var q = new URLSearchParams(location.search).get("ref"); if(q && /^[a-z0-9]{8}$/i.test(q)){ localStorage.setItem("am-ref", JSON.stringify({ c:q.toLowerCase(), t:Date.now() })); return q.toLowerCase(); } }catch(e){}
  try{ var k = JSON.parse(localStorage.getItem("am-ref") || "null"); if(k && /^[a-z0-9]{8}$/.test(k.c) && Date.now() - k.t < 30 * 864e5) return k.c; }catch(e){}
  return "";
}
refCode();
function refForget(){
  try{ localStorage.removeItem("am-ref"); }catch(e){}
  if(sb && STATE.user && STATE.user.user_metadata && STATE.user.user_metadata.ref){ STATE.user.user_metadata.ref = null; sb.auth.updateUser({ data:{ ref:null } }).catch(function(){}); }
}
var INV_BUSY = false;
async function inviteClaim(){
  if(!sb || !STATE.user || !STATE.profile || STATE.profile.status !== "active" || INV_BUSY) return;
  var m = STATE.user.user_metadata || {}, code = refCode() || (/^[a-z0-9]{8}$/.test(m.ref || "") ? m.ref : "");
  if(!code) return;
  if(STATE.profile.invited_by || code === STATE.profile.invite_code) return refForget(); // already recorded at registration, or the member's own link
  INV_BUSY = true;
  try{ var r = await sb.rpc("invite_claim", { p_code:code }); if(!r.error) refForget(); } // an error keeps the code for the next visit
  catch(e){} finally{ INV_BUSY = false; }
}
var INVITES = null;
async function drawInvite(){
  var c = $("inviteCard"); if(!c) return;
  if(!sb){ INVITES = { code:"k7m2p9x4", joined:2, finished:1 }; }
  else { if(!STATE.user) { c.hidden = true; return; } try{ var r = await sb.rpc("my_invites"); INVITES = r.error ? null : r.data; }catch(e){ INVITES = null; } }
  if(!INVITES || !INVITES.code){ c.hidden = true; return; } // shown once the invitation code exists for this account
  var url = "https://arabianmethod.com/?ref=" + INVITES.code + (LANG === "ar" ? "&lang=ar" : "");
  $("invLink").value = url;
  var j = INVITES.joined || 0, f = INVITES.finished || 0;
  $("invCount").textContent = j ? L(j + (j === 1 ? " athlete has" : " athletes have") + " joined through your link, and " + f + (j === 1 ? (f ? " finished setup." : " has not finished setup yet.") : " of them finished setup."), (j === 1 ? "انضم رياضي واحد" : j === 2 ? "انضم رياضيان" : j <= 10 ? "انضم " + arD(j) + " رياضيين" : "انضم " + arD(j) + " رياضيا") + " عبر رابطك، " + (f === 0 ? "ولم يكمل أحد منهم الإعداد بعد." : f === 1 ? "وأكمل واحد منهم الإعداد." : f === 2 ? "وأكمل اثنان منهم الإعداد." : "وأكمل " + arD(f) + " منهم الإعداد.")) : L("Nobody has joined through your link yet.", "لم ينضم أحد عبر رابطك بعد.");
  c.hidden = false;
}
$("invCopy").addEventListener("click", async function(){
  var v = $("invLink").value, b = this; if(!v) return;
  try{ await navigator.clipboard.writeText(v); }catch(e){ $("invLink").select(); try{ document.execCommand("copy"); }catch(x){} }
  b.textContent = L("Copied", "نُسخ"); setTimeout(function(){ b.textContent = L("Copy link", "انسخ الرابط"); }, 2000);
});
$("invShare").addEventListener("click", async function(){
  var v = $("invLink").value; if(!v) return;
  var text = L("I train with Arabian Method, a free running and triathlon plan that adjusts every day. Join me here:", "أتدرب مع المنهج العربي، خطة مجانية للجري والترايثلون تتعدل كل يوم. انضم إلي من هنا:");
  try{ if(navigator.share){ await navigator.share({ title:L("Arabian Method", "المنهج العربي"), text:text, url:v }); return; } }catch(e){ if(e && e.name === "AbortError") return; }
  location.href = "https://wa.me/?text=" + encodeURIComponent(text + " " + v);
});
// After a registration through a group link, one notice in the slot leads to the invitation on Progress.
function drawGroupInvCard(){
  var c = $("groupInvCard"); if(!c) return; c.hidden = true; c.innerHTML = "";
  if(!sb || !STATE.user || !g4On() || SLOT_DISMISSED.groupInvCard || !g4Code() || STATE.view !== "week") return;
  c.appendChild(el("p",{text:L("You were invited to join a group. The invitation, and what its members would see, are on your Progress page.", "وصلتك دعوة للانضمام إلى مجموعة. تجد الدعوة وما سيراه أعضاؤها في صفحة التقدم.")}));
  var a = el("a",{href:"#raceplan", "data-go":"raceplan", cls:"btn small", text:L("See the invitation", "اطلع على الدعوة")});
  var x = el("button",{type:"button", cls:"btn ghost small", text:L("Not now", "ليس الآن")});
  x.addEventListener("click", function(){ SLOT_DISMISSED.groupInvCard = 1; c.hidden = true; });
  c.appendChild(el("div",{cls:"ck-cta"},[a, x])); c.hidden = false;
}
// Step T3: a search page opens the preview set to its distance (?pv=) and race date (?pvdate=) and shows the week at once.
(function pvPreset(){
  var q; try{ q = new URLSearchParams(location.search); }catch(e){ return; }
  var d = q.get("pv"), dt = q.get("pvdate") || "", n = 0; if(!d || !PV_DIST[d]) return;
  var t = setInterval(function(){
    if(++n > 40){ clearInterval(t); return; }
    if(!STATE.view) return; clearInterval(t);
    if(STATE.view !== "overview" || !$("pvForm")) return;
    PV.dist = d; pvPress("pvDist", [d]);
    if(/^\d{4}-\d{2}-\d{2}$/.test(dt) && dt > todayStr() && dt <= addDays(todayStr(), 1095)) $("pvDate").value = dt;
    var f = $("pvForm"); if(f.requestSubmit) f.requestSubmit(); else $("pvGo").click();
  }, 150);
})();
/* ---------- Step G3, the paths (10 December 2026) ---------- */
function weeksAr(n){ return n === 1 ? "أسبوع واحد" : n === 2 ? "أسبوعان" : n <= 10 ? arD(n) + " أسابيع" : arD(n) + " أسبوعا"; }
function daysTo(a, b){ return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
// Weeks to the race, the way weekly-plans sets weeks_to_race: whole weeks from the day that starts the current training week to
// the race day, rounded up and never below zero. My week and the road on Progress both use it, so they always show the same number.
function weeksToRace(rd){ return rd ? Math.max(0, Math.ceil(daysTo(weekStartOf(todayStr()), rd) / 7)) : ""; }
/* c. The road to the race at the top of Progress: the phases as stages on one line, following the calendar the way weekly-plans
   sets the phase (race week, taper by distance, peak in the last 4 weeks, build in the last 12, base before), so a missed session
   never moves the athlete back. The list runs right to left in Arabic because the page does. */
function drawRoad(){
  var c = $("pgRoad"); if(!c) return; c.hidden = true; c.innerHTML = "";
  if(!g3On()) return;
  var p = STATE.profile || {}, t0 = todayStr(), rd = sb ? p.race_date : addDays(t0, 56), dist = sb ? p.race_distance : "70.3";
  if(!rd || rd < t0) return;
  var days = daysTo(t0, rd), weeks = weeksToRace(rd);
  var tmax = dist === "marathon" || dist === "ironman" || dist === "ultra" ? 21 : dist === "half_marathon" || dist === "70.3" ? 14 : 10;
  var cur = days <= 6 ? 4 : days - 3 <= tmax ? 3 : weeks <= 4 ? 2 : weeks <= 12 ? 1 : 0;
  var names = [["Base", "الأساس"], ["Build", "البناء"], ["Peak", "الذروة"], ["Taper", "التخفيف"], ["Race", "السباق"]];
  c.appendChild(el("h3",{text:L("The road to your race", "الطريق إلى سباقك")}));
  var ol = el("ol",{cls:"road"});
  names.forEach(function(n, i){
    var li = el("li",{cls: i < cur ? "past" : i === cur ? "now" : ""},[el("span",{cls:"rdot", "aria-hidden":"true"}), el("span",{cls:"rname", text:L(n[0], n[1])})]);
    if(i === cur) li.setAttribute("aria-current", "step");
    ol.appendChild(li);
  });
  c.appendChild(ol);
  c.appendChild(el("p",{cls:"rfig", text: days <= 6 ? L("Race week", "أسبوع السباق") : L(weeks + " weeks to your race", "على سباقك " + weeksAr(weeks))}));
  c.hidden = false;
}
/* Step G4 (groups, kudos and challenges), behind the database row feature_flags g4, which stays off until Dr. Saqer approves the
   privacy wording. CONFIG.g4 is a kill switch. A coach or club captain creates a group and shares one link; an athlete who opens
   it chooses to join with its own consent. Members see each other's first name, level, founding number and whether each kept the
   current week, and nothing else; the database function group_view returns only those fields and only for groups the caller
   joined. A week not kept shows nothing, never a mark. One kudos a week goes to a member who kept their week. Challenges compare
   groups only on the share of members who kept every week. Approved by Dr. Saqer AlKhalifa on 10 December 2026 with these design
   points: the challenge between groups shows first, the members second and kudos last; at most ten members a group; nothing shows
   pace, distance, time, a rank of members or a mark for a week not kept. */
var G4_CONSENT = "g4-2026-12-10"; // consent text approved by Dr. Saqer AlKhalifa on 10 December 2026
var G4_MAX = 10; // a group holds at most ten members (10 December 2026)
// Staged start: until the row feature_flags g4_open is on, only an admin creates a group; then any athlete with a finished profile.
function g4CanCreate(){ return !sb || !!STATE.admin || (!!FLAGS.g4_open && !isBasicProfile()); }
function g4On(){ return !!CONFIG.g4 && !!FLAGS.g4; }
function g4Code(){
  try{ var q = new URLSearchParams(location.search).get("group"); if(q && /^[a-z0-9]{10}$/i.test(q)){ localStorage.setItem("am-group", q.toLowerCase()); return q.toLowerCase(); } }catch(e){}
  try{ var k = localStorage.getItem("am-group"); if(k) return k; }catch(e){}
  // A registration through a group link carries the code in the account metadata, so the invitation still shows when the
  // confirmation link is opened in another browser (step T4, 24 December 2026).
  try{ var m = STATE.user && STATE.user.user_metadata && STATE.user.user_metadata.group; if(m && /^[a-z0-9]{10}$/.test(m)) return m; }catch(e){}
  return "";
}
function g4Forget(){
  try{ localStorage.removeItem("am-group"); }catch(e){}
  if(sb && STATE.user && STATE.user.user_metadata && STATE.user.user_metadata.group){ STATE.user.user_metadata.group = null; sb.auth.updateUser({ data:{ group:null } }).catch(function(){}); }
  var c = $("groupInvCard"); if(c) c.hidden = true;
}
var SAMPLE_GROUPS = [{ id:"s1", name:"Manama Tri Club", coach:true, join_code:"k7m2p9x4qa", kudos_sent:false, kudos_received:1, members:[
  { me:true, coach:true, first_name:null, level:1, founding_no:7, kept_week:false },
  { uid:"a", first_name:"Mariam", level:2, founding_no:3, kept_week:true },
  { uid:"b", first_name:"Omar", level:1, founding_no:12, kept_week:true },
  { uid:"c", first_name:"Fatima", level:null, founding_no:null, kept_week:null },
  { uid:"d", first_name:"Yousif", level:0, founding_no:null, kept_week:false } ] }];
var SAMPLE_CHAL = [{ id:1, kind:"duel", name_en:"Four week challenge", name_ar:"تحدي الأسابيع الأربعة", starts:"2026-12-11", ends:"2027-01-07",
  groups:[{ name:"Manama Tri Club", mine:true, share:60 }, { name:"Riffa Runners", mine:false, share:50 }] }];
function g4Err(m){
  var map = { not_signed_in:L("Please sign in again, then try once more.", "يرجى تسجيل الدخول مرة أخرى ثم المحاولة من جديد."),
    groups_off:L("Groups are not open yet.", "المجموعات غير متاحة بعد."), no_such_group:L("We could not find that group. Check the link.", "لم نجد هذه المجموعة. تحقق من الرابط."),
    kudos_used:L("You have already sent this week's kudos.", "أرسلت تحية هذا الأسبوع من قبل."), week_not_kept:L("Kudos go to a member whose week is kept.", "تُرسل التحية لعضو أسبوعه مكتمل."),
    group_full:L("This group is full. A group holds at most ten members.", "هذه المجموعة ممتلئة. تضم المجموعة عشرة أعضاء على الأكثر."), create_closed:L("Groups are created by invitation for now.", "يقتصر إنشاء المجموعات حاليا على الدعوة."), too_many_groups:L("You can coach up to five groups.", "يمكنك تدريب خمس مجموعات على الأكثر."),
    coach_only:L("Only the group's coach can do this.", "هذا متاح لمدرب المجموعة فقط.") };
  var k = Object.keys(map).find(function(x){ return String(m || "").indexOf(x) >= 0; });
  return k ? map[k] : t("eNet");
}
async function g4Rpc(name, args){
  if(!sb){ banner(t("ePreview")); return { error:true }; }
  var r = await sb.rpc(name, args || {});
  if(r.error){ banner(g4Err(r.error.message)); return { error:true }; }
  return { data:r.data };
}
function g4ConsentBox(id){
  var cb = el("input",{type:"checkbox", id:id});
  return el("label",{cls:"gconsent", "for":id},[cb, el("span",{text:L(
    "I agree to join this group. Its members and its coach will see my first name, my level, my founding member number and whether I kept the current week. They will not see my health data, sleep, check-ins, injuries, pace or any other training detail. I can leave the group at any time on my Progress page.",
    "أوافق على الانضمام إلى هذه المجموعة. سيرى أعضاؤها ومدربها اسمي الأول ومستواي ورقم عضويتي المؤسسة وما إذا كان أسبوعي الحالي مكتملا. ولن يروا بياناتي الصحية أو نومي أو تسجيلاتي اليومية أو إصاباتي أو سرعتي أو أي تفصيل آخر من تدريبي. ويمكنني مغادرة المجموعة في أي وقت من صفحة التقدم.")})]);
}
async function drawGroups(){
  var c = $("pgGroups"); if(!c) return; c.hidden = true; c.innerHTML = "";
  if(!g4On()) return;
  var code = g4Code(), groups = SAMPLE_GROUPS, chal = SAMPLE_CHAL, open = [];
  if(sb){
    var a = await sb.rpc("group_view"), b = await sb.rpc("challenge_view"), o = await sb.rpc("challenge_open");
    groups = a.error ? [] : (a.data || []); chal = b.error ? [] : (b.data || []); open = o.error ? [] : (o.data || []);
  }
  c.appendChild(el("h3",{text:L("Groups", "المجموعات")}));
  // An invitation link opened earlier: show the group's name and the consent choice before anything is shared.
  if(code){
    var pv = sb ? (await sb.rpc("group_preview", { p_code:code })).data : { name:"Riffa Runners", members:9, joined:false, full:false };
    if(pv && pv.joined) g4Forget();
    else if(pv){
      var jc = el("div",{cls:"card"});
      jc.appendChild(el("p",{text:L("You were invited to join " , "دُعيت للانضمام إلى ") + "⁨" + pv.name + "⁩" + L(", a group of " + pv.members + " of " + G4_MAX + " members.", "، وفيها " + arD(pv.members) + " من " + arD(G4_MAX) + " أعضاء.")}));
      var nb = el("button",{cls:"btn ghost", type:"button", text:L("Not now", "ليس الآن")});
      nb.addEventListener("click", function(){ g4Forget(); jc.remove(); });
      if(pv.full || pv.members >= G4_MAX){
        jc.appendChild(el("p",{cls:"note", text:L("This group is full. A group holds at most ten members.", "هذه المجموعة ممتلئة. تضم المجموعة عشرة أعضاء على الأكثر.")}));
        nb.textContent = L("Close", "إغلاق");
        jc.appendChild(el("div",{cls:"row"},[nb]));
      } else {
        jc.appendChild(g4ConsentBox("gJoinOk"));
        var jb = el("button",{cls:"btn", type:"button", text:L("Join the group", "انضم إلى المجموعة")});
        jb.addEventListener("click", async function(){ if(!$("gJoinOk").checked){ banner(L("Please tick the box to agree first.", "يرجى وضع علامة في المربع للموافقة أولا.")); return; } var r = await g4Rpc("group_join", { p_code:code, p_consent:G4_CONSENT }); if(!r.error){ g4Forget(); drawGroups(); } });
        jc.appendChild(el("div",{cls:"row"},[jb, nb]));
      }
      c.appendChild(jc);
    } else g4Forget();
  }
  if(!groups.length) c.appendChild(el("p",{cls:"lead", text:L("A coach or club captain can create a group of up to ten members and share its link. Members see each other's first name, level and kept week, and nothing about health or pace.", "يمكن للمدرب أو قائد النادي إنشاء مجموعة تضم عشرة أعضاء على الأكثر ومشاركة رابطها. يرى الأعضاء الاسم الأول والمستوى والأسبوع المكتمل لبعضهم، ولا شيء عن الصحة أو السرعة.")}));
  // 1. The challenge between groups comes first: each group's share of members who kept every week.
  if(chal.length){
    c.appendChild(el("h4",{text:L("Challenges", "التحديات")}));
    chal.forEach(function(ch){
      c.appendChild(el("p",{cls:"note", text:L(ch.name_en, ch.name_ar) + sep() + fmtDate(ch.starts) + L(" to ", " إلى ") + fmtDate(ch.ends) + L(". The share of members who kept every week.", ". نسبة الأعضاء الذين أكملوا كل أسبوع.")}));
      var ul = el("ul",{cls:"glist gchal"});
      (ch.groups || []).forEach(function(gr){ ul.appendChild(el("li",{},[el("div",{cls:"gwho"},[el("div",{cls:"gname"},[el("bdi",{text:gr.name})])]), el("span",{cls:"gshare", text: LANG === "ar" ? "٪" + arD(gr.share) : gr.share + "%"})])); });
      c.appendChild(ul);
    });
  }
  groups.forEach(function(g){
    var n = (g.members || []).length;
    c.appendChild(el("h4",{text:g.name}));
    c.appendChild(el("p",{cls:"gmeta", text:L(n + " of " + G4_MAX + " members", arD(n) + " من " + arD(G4_MAX) + " أعضاء") + (n >= G4_MAX ? L(". The group is full.", ". المجموعة ممتلئة.") : "")}));
    if(g.coach && g.join_code){
      var link = "https://arabianmethod.com/?group=" + g.join_code + "#progress", cp = el("button",{cls:"btn ghost", type:"button", text:L("Copy link", "انسخ الرابط")});
      cp.addEventListener("click", function(){ try{ navigator.clipboard.writeText(link); banner(L("Link copied.", "نُسخ الرابط.")); }catch(e){} });
      c.appendChild(el("div",{cls:"glink"},[el("span",{text:L("You coach this group. Its link:", "أنت مدرب هذه المجموعة. رابطها:")}), el("code",{text:link}), cp]));
    }
    // 2. The members: first name, level, founding number and the tick for a kept week. No rank, and nothing for a week not kept.
    var ul = el("ul",{cls:"glist"}), kept = [];
    (g.members || []).forEach(function(m){
      var nm = m.me ? L("You", "أنت") : (m.first_name || L("Member", "عضو"));
      var meta = [];
      if(m.level) meta.push(L("Level " + m.level, "المستوى " + arD(m.level)));
      if(m.founding_no) meta.push(L("Founding member No. " + m.founding_no, "عضو مؤسس رقم " + arD(m.founding_no)));
      var who = el("div",{cls:"gwho"},[el("div",{cls:"gname"},[el("bdi",{text:nm}), m.coach ? L(", coach", "، المدرب") : ""])]);
      if(meta.length) who.appendChild(el("div",{cls:"gmeta", text:meta.join(sep())}));
      var li = el("li",{},[who]);
      if(m.kept_week){ var k = el("span",{cls:"gkept"}); k.innerHTML = TICK; k.appendChild(el("span",{text:L("Week kept", "أسبوع مكتمل")})); li.appendChild(k); }
      if(!m.me && m.kept_week && m.uid) kept.push({ uid:m.uid, name:m.first_name || L("Member", "عضو") });
      ul.appendChild(li);
    });
    c.appendChild(ul);
    // 3. Kudos last: one a week, to a member whose week is kept.
    if(g.kudos_received > 0 || kept.length){
      var kd = el("div",{cls:"gkudos"},[el("h5",{text:L("Kudos", "التحية")})]);
      if(g.kudos_received > 0) kd.appendChild(el("p",{cls:"note", text:L("You received kudos this week.", "وصلتك تحية هذا الأسبوع.")}));
      var sentTo = kept.find(function(x){ return x.uid === g.kudos_sent_to; });
      if(sentTo) kd.appendChild(el("p",{cls:"gmeta"},[L("Kudos sent to ", "أُرسلت التحية إلى "), el("bdi",{text:sentTo.name}), "."]));
      else if(!g.kudos_sent && kept.length){
        kd.appendChild(el("p",{cls:"gmeta", text:L("You can send one kudos a week to a member whose week is kept.", "يمكنك إرسال تحية واحدة في الأسبوع لعضو أسبوعه مكتمل.")}));
        var kr = el("div",{cls:"row"});
        kept.forEach(function(x){ var kb = el("button",{cls:"btn ghost", type:"button"},[L("Kudos to ", "تحية إلى "), el("bdi",{text:x.name})]); kb.addEventListener("click", async function(){ var r = await g4Rpc("send_kudos", { p_group:g.id, p_to:x.uid }); if(!r.error) drawGroups(); }); kr.appendChild(kb); });
        kd.appendChild(kr);
      }
      c.appendChild(kd);
    }
    var acts = el("div",{cls:"row"});
    if(g.coach){
      var di = el("input",{type:"text", maxlength:"80", placeholder:L("Link of the other group", "رابط المجموعة الأخرى"), "aria-label":L("Link of the other group", "رابط المجموعة الأخرى")});
      var db = el("button",{cls:"btn ghost", type:"button", text:L("Start a four week challenge", "ابدأ تحدي أربعة أسابيع")});
      db.addEventListener("click", async function(){ var m = String(di.value).match(/([a-z0-9]{10})(?![a-z0-9])/i); if(!m){ banner(g4Err("no_such_group")); return; } var r = await g4Rpc("challenge_duel", { p_group:g.id, p_other_code:m[1] }); if(!r.error) drawGroups(); });
      c.appendChild(el("div",{cls:"glink"},[di, db]));
      open.forEach(function(ch){ var eb = el("button",{cls:"btn ghost", type:"button", text:L("Enter ", "شارك في ") + L(ch.name_en, ch.name_ar)}); eb.addEventListener("click", async function(){ var r = await g4Rpc("challenge_enter", { p_challenge:ch.id, p_group:g.id }); if(!r.error) drawGroups(); }); acts.appendChild(eb); });
    }
    var lb = el("button",{cls:"btn ghost", type:"button", text: g.coach ? L("Close the group", "أغلق المجموعة") : L("Leave the group", "غادر المجموعة")});
    lb.addEventListener("click", async function(){ if(!confirm(g.coach ? L("Close this group for everyone?", "إغلاق هذه المجموعة للجميع؟") : L("Leave this group?", "مغادرة هذه المجموعة؟"))) return; var r = await g4Rpc("group_leave", { p_group:g.id }); if(!r.error) drawGroups(); });
    acts.appendChild(lb); c.appendChild(acts);
  });
  // Create a group: an admin during the staged start, then any athlete with a finished profile once g4_open is on.
  if(g4CanCreate()){
    var det = el("details",{}), sum = el("summary",{text:L("Create a group", "أنشئ مجموعة")}); det.appendChild(sum);
    det.appendChild(el("p",{cls:"gmeta", text:L("A group holds at most ten members.", "تضم المجموعة عشرة أعضاء على الأكثر.")}));
    var ni = el("input",{type:"text", maxlength:"60", placeholder:L("Group name", "اسم المجموعة"), "aria-label":L("Group name", "اسم المجموعة")});
    det.appendChild(ni); det.appendChild(g4ConsentBox("gNewOk"));
    var cb2 = el("button",{cls:"btn", type:"button", text:L("Create the group", "أنشئ المجموعة")});
    cb2.addEventListener("click", async function(){ if(String(ni.value).trim().length < 2){ banner(L("Please give the group a name.", "يرجى إعطاء المجموعة اسما.")); return; } if(!$("gNewOk").checked){ banner(L("Please tick the box to agree first.", "يرجى وضع علامة في المربع للموافقة أولا.")); return; } var r = await g4Rpc("group_create", { p_name:ni.value, p_consent:G4_CONSENT }); if(!r.error) drawGroups(); });
    det.appendChild(cb2); c.appendChild(det);
  }
  c.hidden = false;
}
/* b. The fitness test challenge in the notice slot, for an athlete with no test recorded. Tests stay optional (20 November 2026). */
/* The test notice shows on one visit a week at most (18 December 2026, at Dr. Saqer's request: it must not ask at every sign in).
   localStorage am-test-asked holds the time it was last shown or answered with Not now. */
var TEST_SHOWN = false;
function testAskDue(){ try{ var v = Number(localStorage.getItem("am-test-asked") || 0); return !v || Date.now() - v >= 7 * 864e5; }catch(e){ return true; } }
function testAsked(){ try{ localStorage.setItem("am-test-asked", String(Date.now())); }catch(e){} }
async function drawTestCard(){
  var c = $("testCard"); if(!c) return; c.hidden = true; c.innerHTML = "";
  if(!g3On() || SLOT_DISMISSED.testCard) return;
  if(!TEST_SHOWN && !testAskDue()) return;
  var p = STATE.profile || {};
  if(sb){
    if(!p.race_distance || !p.years_training) return;
    var r = await sb.from("fitness_results").select("id").eq("user_id", STATE.user.id).limit(1);
    if(r.error || (r.data || []).length) return;
  }
  var ultra = sb && p.race_distance === "ultra";
  c.appendChild(el("p",{text: ultra
    ? L("A fitness test takes one session and gives you personal training zones. It is optional, and you can do it whenever it suits you.", "يستغرق اختبار اللياقة حصة واحدة، ويمنحك مناطق تدريب شخصية. وهو اختياري، ويمكنك إجراؤه متى ناسبك.")
    : L("A fitness test takes one session and gives you personal training zones and a race estimate. It is optional, and you can do it whenever it suits you.", "يستغرق اختبار اللياقة حصة واحدة، ويمنحك مناطق تدريب شخصية وتقديرا لزمن سباقك. وهو اختياري، ويمكنك إجراؤه متى ناسبك.")}));
  var b1 = el("button",{cls:"btn small", type:"button", text:L("Choose a test", "اختر اختبارا")}), b2 = el("button",{cls:"btn ghost small slotx", type:"button", text:L("Not now", "ليس الآن")});
  b1.addEventListener("click", function(){ go("training"); setTimeout(function(){ tocBuild(); tocReveal("fitCard"); }, 250); });
  b2.addEventListener("click", function(){ SLOT_DISMISSED.testCard = true; c.hidden = true; testAsked(); });
  c.appendChild(el("div",{cls:"ck-cta", style:"margin-top:10px"},[b1, b2])); c.hidden = false;
  if(!TEST_SHOWN){ TEST_SHOWN = true; testAsked(); }
}
/* d. The request to allow push notifications, shown once in the notice slot at the moment an athlete first keeps a week. */
var PUSH_ASK_VISIT = false;
async function drawPushAsk(){
  var c = $("pushAskCard"); if(!c || !g3On() || SLOT_DISMISSED.pushAsk) return;
  if(!pushSupported() || Notification.permission !== "default"){ c.hidden = true; return; }
  var asked = false; try{ asked = localStorage.getItem("am-push-asked") === "1"; }catch(e){}
  if(asked && !PUSH_ASK_VISIT) return;
  var kept = (PROG && PROG.total_kept > 0) || (WEEKCTX && WEEKCTX.sessions.length && weekTally(WEEKCTX.sessions).weekKept);
  if(!kept) return;
  if(sb){ try{ var reg = await navigator.serviceWorker.getRegistration("/"); if(reg && await reg.pushManager.getSubscription()) return; }catch(e){} }
  if(!c.hidden) return;
  PUSH_ASK_VISIT = true; try{ localStorage.setItem("am-push-asked", "1"); }catch(e){}
  c.innerHTML = "";
  c.appendChild(el("p",{text:L("Your week is kept. Turn on notifications to hear on this device when your coach replies and when a session from your watch is marked done, at most once a day for your progress.", "أسبوعك مكتمل. فعّل الإشعارات لتعرف على هذا الجهاز متى يرد مدربك ومتى تُسجَّل حصة من ساعتك على أنها تمت، بإشعار واحد في اليوم على الأكثر عن تقدمك.")}));
  var b1 = el("button",{cls:"btn small", type:"button", text:L("Turn on notifications", "فعّل الإشعارات")}), b2 = el("button",{cls:"btn ghost small slotx", type:"button", text:L("Not now", "ليس الآن")});
  b1.addEventListener("click", function(){ c.hidden = true; SLOT_DISMISSED.pushAsk = true; if(!sb){ banner(t("ePreview")); return; } $("pushBtn").click(); });
  b2.addEventListener("click", function(){ SLOT_DISMISSED.pushAsk = true; c.hidden = true; });
  c.appendChild(el("div",{cls:"ck-cta", style:"margin-top:10px"},[b1, b2])); c.hidden = false;
}
/* e. Returning after a gap. With no kept session for 14 days, the status line says the plan was adjusted and the first session back is
   easy, and nothing about what was missed. It shows only when it is true: weekly-plans lowered the week because no workout had come in
   for at least 8 days when the plan was written, and the next session is easy. */
async function returnLine(sessions, plan, today, st){
  try{
    var uid = STATE.user.id, since = addDays(today, -14);
    var tap = (await sb.from("session_done").select("id").eq("user_id", uid).gte("day", since).limit(1)).data || [];
    if(tap.length) return;
    var last = (await sb.from("workouts").select("started_at").eq("user_id", uid).order("started_at",{ascending:false}).limit(1)).data || [];
    if(!last.length || bahrainDay(last[0].started_at) >= since) return;
    var made = String(plan.created_at || "").slice(0, 10); if(!made || daysTo(bahrainDay(last[0].started_at), made) < 8) return;
    var next = sessions.filter(function(s){ return s.day >= today && s.sport !== "rest" && s.minutes > 0; })[0];
    if(!next || next.intensity !== "easy") return;
    st.appendChild(el("p",{text:L("Welcome back. Your plan has been adjusted for your return, and your first session back is easy.", "أهلا بعودتك. عُدّلت خطتك لتناسب عودتك، وأولى حصصك بعد العودة سهلة.")}));
  }catch(e){}
}
/* The notice that asks once whether a race was finished. A yes adds a medal on Progress; a no is kept so the question is not repeated. */
async function drawRaceDoneCard(){
  var c = $("raceDoneCard"); if(!c) return; c.hidden = true; c.innerHTML = "";
  if(!g2On() || SLOT_DISMISSED.raceDone) return;
  var p = STATE.profile || {}, t0 = todayStr(), lim = addDays(t0, -120), cands = [];
  if(!sb) cands = [{name:"Bahrain Duathlon", day:addDays(t0, -3), distance:"sprint"}];
  else {
    if(p.race_date && p.race_date < t0 && p.race_date >= lim) cands.push({name:p.race_name || distName(p.race_distance), day:p.race_date, distance:p.race_distance || null});
    (Array.isArray(p.other_races) ? p.other_races : []).forEach(function(r){ if(r && r.day && r.day < t0 && r.day >= lim) cands.push({name:r.name || distName(r.distance), day:r.day, distance:r.distance || null}); });
  }
  if(!cands.length) return;
  var answered = sb ? ((await sb.from("race_results").select("race_name,race_day").eq("user_id", STATE.user.id)).data || []) : [];
  var r = cands.filter(function(x){ return !answered.some(function(d){ return d.race_name === x.name && d.race_day === x.day; }); }).sort(function(a, b){ return a.day < b.day ? 1 : -1; })[0];
  if(!r) return;
  var rq = el("p"); isoText(rq, L("Did you finish \u2068" + r.name + "\u2069 on " + fmtDate(r.day) + "?", "هل أنهيت \u2068" + r.name + "\u2069 في " + fmtDate(r.day) + "؟")); c.appendChild(rq);
  var e1 = el("p",{cls:"err", role:"alert"});
  var row = el("div",{cls:"ck-cta"});
  var yes = el("button",{type:"button", cls:"btn small", text:L("Yes, I finished", "نعم، أنهيته")});
  var no = el("button",{type:"button", cls:"btn ghost small", text:L("No", "لا")});
  var later = el("button",{type:"button", cls:"btn ghost small", text:L("Not now", "ليس الآن")});
  async function save(finished, time){
    if(!sb){ c.innerHTML = ""; c.appendChild(el("p",{text: finished ? L("Your medal is on your Progress page.", "ميداليتك في صفحة التقدم.") : L("Thank you for telling us.", "شكرا لإخبارنا.")})); return; }
    var res = await sb.from("race_results").insert({ user_id:STATE.user.id, race_name:r.name, race_day:r.day, distance:r.distance, finished:finished, finish_time:time || null });
    if(res.error){ e1.textContent = t("eNet"); e1.classList.add("on"); return; }
    c.innerHTML = ""; c.appendChild(el("p",{text: finished ? L("Your medal for " + r.name + " is on your Progress page.", "ميداليتك في " + r.name + " في صفحة التقدم.") : L("Thank you for telling us.", "شكرا لإخبارنا.")}));
    loadProg();
    // The saved result asks the server for the post race note of this week, so My week is read again after a few seconds.
    if(WEEKCTX && r.day >= WEEKCTX.ws){ $("coachNote").hidden = true; [12000, 30000].forEach(function(ms){ setTimeout(refreshNote, ms); }); }
  }
  yes.addEventListener("click", function(){
    row.innerHTML = "";
    var lab = el("label",{"for":"rdTime", text:L("Finish time, if you want to add it (h:mm:ss)", "زمن الوصول إن أردت إضافته (س:دد:ثث)")});
    var inp = el("input",{cls:"in", id:"rdTime", inputmode:"numeric", dir:"ltr", maxlength:"8", placeholder:"4:55:12"});
    var sv = el("button",{type:"button", cls:"btn small", text:L("Save my medal", "احفظ ميداليتي")});
    sv.addEventListener("click", function(){ var v = inp.value.trim(); if(v && !/^\d{1,2}:[0-5]\d(:[0-5]\d)?$/.test(v)){ e1.textContent = L("Write the time as h:mm:ss, or leave it empty.", "اكتب الزمن بصيغة س:دد:ثث، أو اتركه فارغا."); e1.classList.add("on"); return; } save(true, v); });
    c.insertBefore(el("div",{cls:"field"},[lab, inp]), e1); row.appendChild(sv);
  });
  no.addEventListener("click", function(){ save(false, null); });
  later.addEventListener("click", function(){ SLOT_DISMISSED.raceDone = 1; c.hidden = true; });
  row.appendChild(yes); row.appendChild(no); row.appendChild(later);
  c.appendChild(e1); c.appendChild(row); c.hidden = false;
}
/* The city for the forecast (audit 2, 10 December 2026). In a country larger than about one million square kilometers the capital
   can be far from the athlete, so evening-check makes no weather change there until a city is stored. */
var LARGE_COUNTRIES = ["Russia","Canada","China","United States","Brazil","Australia","India","Argentina","Kazakhstan","Algeria","Saudi Arabia","Mexico","Indonesia","Sudan","Libya","Iran","Mongolia","Peru","Egypt","Bolivia","Mauritania","Colombia"];
function needsCity(){ var p = STATE.profile || {}; return !!FLAGS.city && !!sb && LARGE_COUNTRIES.indexOf(p.country) > -1 && !(p.city_lat != null && p.city_lon != null); }
function drawCityCard(){ var c = $("cityCard"); if(c) c.hidden = !needsCity() || !!SLOT_DISMISSED.city; }
async function geocodeCity(name, country){
  try{
    var r = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=10&format=json&language=en&name=" + encodeURIComponent(name));
    var j = await r.json(), res = (j && j.results) || [];
    var m = res.filter(function(x){ return x.country === country; })[0] || (!country || country === "Other" ? res[0] : null);
    return m ? { lat:m.latitude, lon:m.longitude } : null;
  }catch(e){ return null; }
}
(function(){ var b = $("cityLater"); if(b) b.addEventListener("click", function(){ SLOT_DISMISSED.city = 1; $("cityCard").hidden = true; }); })();
async function cityFields(inputId){
  var inp = $(inputId); if(!FLAGS.city || !inp) return {};
  var v = (inp.value || "").trim().slice(0, 80), p = STATE.profile || {};
  if(!v) return { city:null, city_lat:null, city_lon:null };
  if(v === p.city && p.city_lat != null) return {};
  var g = await geocodeCity(v, p.country);
  if(!g) return { error:L("We could not find that city in your country. Check the spelling, or write the name in English letters.", "لم نجد هذه المدينة في بلدك. تحقق من كتابتها، أو اكتب الاسم بالحروف الإنجليزية.") };
  return { city:v, city_lat:Math.round(g.lat * 1e4) / 1e4, city_lon:Math.round(g.lon * 1e4) / 1e4 };
}
async function renderRacePlan(){
  var p = STATE.profile || {};
  $("pgName").textContent = sb ? (p.full_name || "") : L("Sample athlete", "رياضي تجريبي");
  drawFounding(sb ? p.founding_no : 7);
  drawPrediction(); drawProgressData();
  drawRoad(); drawG2(); loadProg().then(drawG2); drawGroups();
  var b = $("rpBody");
  var rp = await latestRacePlan();
  b.innerHTML = "";
  if(!rp){ $("rpH").textContent = L("Your race plan", "خطة سباقك"); b.appendChild(el("p",{cls:"lead", text:L("Your race plan appears here two weeks before your race, and is updated three days before with the latest forecast.", "تظهر خطة سباقك هنا قبل السباق بأسبوعين، وتُحدث قبله بثلاثة أيام بآخر توقعات الطقس.")})); return; }
  $("rpH").textContent = L("Race day, ", "يوم السباق، ") + fmtDate(rp.race_date);
  var lines = (LANG === "ar" ? rp.content.ar : rp.content.en) || [];
  var card = el("div",{cls:"card"}); lines.forEach(function(l){ card.appendChild(el("p",{text:l})); }); b.appendChild(card);
}
var FIT_FIELDS = {
  run_test:[["hr_last20", "Average heart rate, last 20 minutes", "متوسط النبض في آخر 20 دقيقة", 80, 220], ["distance_m", "Distance covered in 30 minutes (meters)", "المسافة المقطوعة في 30 دقيقة (متر)", 2000, 12000]],
  race:[["distance_km", "Race distance (km)", "مسافة السباق (كم)", 3, 42.2], ["time_hms", "Finish time (h:mm:ss)", "زمن الوصول (س:دد:ثث)", null, null]],
  bike_power_test:[["avg_power_20", "Average power over 20 minutes (watts)", "متوسط القدرة خلال 20 دقيقة (واط)", 50, 600]],
  bike_hr_test:[["hr_last20", "Average heart rate, last 20 minutes", "متوسط النبض في آخر 20 دقيقة", 80, 220]],
  swim_css:[["t400", "400 m time (m:ss)", "زمن 400 م (د:ثث)", null, null], ["t200", "200 m time (m:ss)", "زمن 200 م (د:ثث)", null, null]]
};
function toSec(v){ var p = String(v || "").trim().split(":").map(Number); if(p.some(isNaN) || !p.length) return null; return p.reduce(function(a, x){ return a * 60 + x; }, 0); }
function fitFields(){
  var k = $("f-kind").value, box = $("f-fields"); box.innerHTML = "";
  (FIT_FIELDS[k] || []).forEach(function(f){
    var inp = el("input",{cls:"in", id:"ff-" + f[0], dir:"ltr", inputmode: f[3] == null ? "text" : "decimal"});
    box.appendChild(el("div",{cls:"field"},[el("label",{for:"ff-" + f[0], text:L(f[1], f[2])}), inp]));
  });
}
$("f-kind").addEventListener("change", fitFields);
async function drawFitness(){
  if(!$("f-day").value) $("f-day").value = todayStr();
  fitFields();
  var zv = $("zonesView"), z = (STATE.profile || {}).zones; zv.innerHTML = "";
  var unit = function(v, u){ return [el("b",{dir:"ltr", text:v}), el("small",{text:u})]; };
  if(z && (z.run || z.bike || z.swim)){
    var g = el("div",{cls:"zgrid"});
    var tile = function(name, vals, day){ var zvv = el("div",{cls:"zv"}); vals.forEach(function(v){ if(v) zvv.appendChild(el("span",{}, unit(v[0], v[1]))); }); g.appendChild(el("div",{cls:"ztile"},[el("div",{cls:"zs", text:name}), zvv, day ? el("div",{cls:"zd", text:L("Set ", "ضُبطت في ") + fmtDate(day)}) : null])); };
    if(z.run) tile(L("Running threshold", "عتبة الجري"), [z.run.lthr ? [String(z.run.lthr), L("bpm", "نبضة")] : null, z.run.threshold_pace_s_km ? [mmss(z.run.threshold_pace_s_km), L("per km", "لكل كم")] : null], z.run.day);
    if(z.bike) tile(L("Cycling threshold", "عتبة الدراجة"), [z.bike.ftp ? [String(z.bike.ftp), "W"] : null, z.bike.lthr ? [String(z.bike.lthr), L("bpm", "نبضة")] : null], z.bike.day || z.bike.day_hr);
    if(z.swim) tile(L("Swim threshold", "عتبة السباحة"), [z.swim.css_s_100m ? [mmss(z.swim.css_s_100m), L("per 100 m", "لكل ١٠٠ م")] : null], z.swim.day);
    zv.appendChild(g);
    zv.appendChild(el("p",{cls:"znote", text:L("Zones 1 and 2 are easy, zone 3 is tempo to threshold, zones 4 and 5 are hard. The ranges show next to each step of your sessions.", "المنطقتان ١ و٢ سهلتان، والمنطقة ٣ من الإيقاع حتى العتبة، والمنطقتان ٤ و٥ صعبتان. تظهر النطاقات بجانب كل خطوة من حصصك.")}));
  } else zv.appendChild(el("p",{cls:"znote", text:L("No zones yet. Your sessions are guided by effort until a test or race result is in.", "لا مناطق بعد. تُوجَّه حصصك بالإحساس بالجهد حتى تتوفر نتيجة اختبار أو سباق.")}));
  var list = $("fitList"); list.innerHTML = ""; $("fitListH").hidden = true;
  if(!sb || !STATE.user) return;
  var rs = (await sb.from("fitness_results").select("id,day,kind,data").eq("user_id", STATE.user.id).order("day",{ascending:false}).limit(10)).data || [];
  list.innerHTML = ""; $("fitListH").hidden = !rs.length;
  var names = {}; t("opts").fitkind.forEach(function(o){ names[o[0]] = o[1]; });
  rs.forEach(function(r){
    var del = el("button",{cls:"linkbtn", type:"button", text:L("Delete", "حذف")});
    del.addEventListener("click", async function(){ if(!confirm(L("Delete this result?", "هل تريد حذف هذه النتيجة؟"))) return; await sb.from("fitness_results").delete().eq("id", r.id); FITUSED = null; drawFitness(); });
    var src = r.data && r.data.source === "race" ? L("from your race", "من سباقك") : r.data && r.data.source === "workout" ? L("from a workout", "من تمرين") : r.data && (r.data.source === "auto" || r.data.source === "auto_marathon") ? L("worked out from your runs", "محسوبة من جرياتك") : "";
    var d = r.data || {}, hmsT = function(x){ x = Math.round(x); var h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), q = x % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(q).padStart(2, "0"); };
    var what = r.kind === "race" && d.distance_m && d.time_s ? (d.distance_m / 1000).toFixed(1) + L(" km in ", " كم في ") + hmsT(d.time_s) : r.kind === "run_test" && d.distance_m ? (d.distance_m / 1000).toFixed(2) + L(" km in 30 minutes", " كم في ٣٠ دقيقة") + (d.hr_last20 ? sep() + d.hr_last20 + L(" bpm", " نبضة") : "") : "";
    list.appendChild(el("li",{},[el("div",{},[el("div",{cls:"rn", text:(names[r.kind] || r.kind) + (what ? ": " + what : "")}), el("div",{cls:"rm", text:fmtDate(r.day) + (src ? sep() + src : "")})]), del]));
  });
}
function fitOpen(on){ $("fitForm").hidden = !on; $("fitAdd").parentNode.hidden = on; err("fitErr"); if(on) try{ $("f-kind").focus(); }catch(x){} }
$("fitAdd").addEventListener("click", function(){ fitOpen(true); });
$("fitCancel").addEventListener("click", function(){ fitOpen(false); });
$("fitForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("fitErr");
  var k = $("f-kind").value, day = $("f-day").value, data = {};
  if(!day || day > todayStr() || day < addDays(todayStr(), -42)) return err("fitErr", L("Use a date within the last six weeks.", "استخدم تاريخا ضمن الأسابيع الستة الأخيرة."));
  var bad = false;
  (FIT_FIELDS[k] || []).forEach(function(f){
    var v = $("ff-" + f[0]).value.trim();
    if(f[3] == null){ var sec = toSec(v); if(!sec) bad = true; data[f[0]] = sec; }
    else { var n = Number(v); if(!v || isNaN(n) || n < f[3] || n > f[4]) bad = true; data[f[0]] = n; }
  });
  if(bad) return err("fitErr", L("Check the numbers; one of them is missing or out of range.", "راجع الأرقام، فأحدها ناقص أو خارج النطاق."));
  if(k === "race"){ data = { distance_m: Math.round(data.distance_km * 1000), time_s: data.time_hms }; }
  if(k === "swim_css"){ data = { t400_s: data.t400, t200_s: data.t200 }; if(data.t400_s <= data.t200_s) return err("fitErr", L("The 400 m time must be longer than the 200 m time.", "يجب أن يكون زمن 400 م أطول من زمن 200 م.")); }
  if(!sb){ banner(t("ePreview")); return; }
  var r = await sb.from("fitness_results").insert({ user_id:STATE.user.id, day:day, kind:k, data:data });
  if(r.error) return err("fitErr", t("eNet"));
  banner(L("Saved. Your zones update within the hour.", "تم الحفظ. تتحدث مناطقك خلال ساعة."));
  fitOpen(false); drawFitness();
});
function sweatCalc(){
  var b = Number($("sw-before").value), a = Number($("sw-after").value), d = Number($("sw-drink").value || 0), u = Number($("sw-urine").value || 0), m = Number($("sw-min").value);
  if(!b || !a || !m || b < 30 || a < 30 || m < 30) return null;
  var lph = ((b - a) + d / 1000 - u / 1000) / (m / 60);
  return lph > 0 && lph < 5 ? Math.round(lph * 100) / 100 : null;
}
["sw-before","sw-after","sw-drink","sw-urine","sw-min"].forEach(function(id){ $(id).addEventListener("input", function(){ var v = sweatCalc(); $("sweatNow").textContent = v ? L("Sweat rate: " + v + " liters an hour.", "معدل التعرق: " + v + " لتر في الساعة.") : ""; }); });
function drawSweat(){
  var p = STATE.profile || {}, v = $("sweatView"); v.innerHTML = ""; $("sweatNow").textContent = "";
  if(p.sweat_rate_lph){
    v.appendChild(el("div",{cls:"zgrid"},[el("div",{cls:"ztile"},[el("div",{cls:"zs", text:L("Your sweat rate", "معدل تعرقك")}), el("div",{cls:"zv"},[el("span",{},[el("b",{dir:"ltr", text:String(p.sweat_rate_lph)}), el("small",{text:L("liters an hour", "لتر في الساعة")})])]), p.sweat_day ? el("div",{cls:"zd", text:L("Measured ", "قيس في ") + fmtDate(p.sweat_day)}) : null])]));
  } else v.appendChild(el("p",{cls:"znote", text:L("Not measured yet.", "لم يُقس بعد.")}));
  $("sweatAdd").textContent = p.sweat_rate_lph ? L("Enter a new test", "أدخل اختبارا جديدا") : L("Enter a sweat test", "أدخل اختبار التعرق");
}
function sweatOpen(on){ $("sweatForm").hidden = !on; $("sweatAdd").parentNode.hidden = on; err("sweatErr"); }
$("sweatAdd").addEventListener("click", function(){ sweatOpen(true); });
$("sweatCancel").addEventListener("click", function(){ sweatOpen(false); });
$("sweatForm").addEventListener("submit", async function(e){
  e.preventDefault(); err("sweatErr");
  var v = sweatCalc();
  if(!v) return err("sweatErr", L("Check the numbers; the result does not look possible.", "راجع الأرقام، فالنتيجة لا تبدو ممكنة."));
  if(!sb){ banner(t("ePreview")); return; }
  var r = await sb.from("profiles").update({ sweat_rate_lph:v, sweat_mass_kg:Number($("sw-before").value), sweat_day:todayStr() }).eq("user_id", STATE.user.id);
  if(r.error) return err("sweatErr", t("eNet"));
  await loadUser(); sweatOpen(false); drawSweat(); banner(L("Sweat rate saved.", "تم حفظ معدل التعرق."));
});

/* ---------- standard website fixes, 12 November 2026 ---------- */
async function resendConfirm(email, outEl, errId){
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "")){ if(errId) err(errId, t("eEmail")); else if(outEl){ outEl.textContent = t("eEmail"); outEl.classList.add("on"); } return; }
  if(!sb){ if(outEl){ outEl.textContent = t("ePreview"); outEl.classList.add("on"); } return; }
  var r = await sb.auth.resend({ type:"signup", email:email, options:{ emailRedirectTo: location.origin + location.pathname } });
  var msg = r.error
    ? (/rate|seconds|too many/i.test(r.error.message || "") ? L("Please wait a minute before asking for another email.", "يرجى الانتظار دقيقة قبل طلب رسالة أخرى.") : L("The email could not be sent. Please try again in a few minutes, or write to contact@arabianmethod.com.", "تعذر إرسال الرسالة. حاول مرة أخرى بعد دقائق، أو راسلنا على contact@arabianmethod.com."))
    : L("We have sent the confirmation email again to " + email + ". Check your spam or junk folder if it is not in your inbox.", "أعدنا إرسال رسالة التأكيد إلى " + email + ". راجع مجلد البريد غير المرغوب فيه إن لم تجدها في صندوق الوارد.");
  if(errId && r.error){ err(errId, msg); return; }
  if(outEl){ outEl.textContent = msg; outEl.classList.add("on"); outEl.hidden = false; }
}
$("regResend").addEventListener("click", function(){ resendConfirm(window.__regEmail, $("regResendOk")); });
$("siResend").addEventListener("click", function(){
  err("signErr"); var m = $("s-email").value.trim();
  if(!m){ err("signErr", L("Type the email address you registered with in the Email box, then press Send it again.", "اكتب البريد الإلكتروني الذي سجّلت به في خانة البريد، ثم اضغط أعد إرسالها.")); return; }
  resendConfirm(m, $("signOk"), "signErr").then(function(){ if($("signOk").textContent) ok("signOk"); });
});

/* show password buttons */
(function(){
  var eye = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var eyeOff = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  document.querySelectorAll('input[type="password"]').forEach(function(inp){
    var w = document.createElement("span"); w.className = "pw-wrap";
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    var b = document.createElement("button"); b.type = "button"; b.className = "pw-eye"; b.innerHTML = eye;
    var label = function(){ var shown = inp.type === "text"; b.setAttribute("aria-label", shown ? L("Hide password", "إخفاء كلمة المرور") : L("Show password", "إظهار كلمة المرور")); b.setAttribute("aria-pressed", shown ? "true" : "false"); };
    label();
    b.addEventListener("click", function(){ inp.type = inp.type === "password" ? "text" : "password"; b.innerHTML = inp.type === "text" ? eyeOff : eye; label(); inp.focus(); });
    w.appendChild(b);
    inp.form && inp.form.addEventListener("submit", function(){ inp.type = "password"; b.innerHTML = eye; label(); });
  });
})();

/* phone tabs: fade the edge only while there are more tabs to swipe to */
(function(){
  var tabs = $("tabs"); if(!tabs) return;
  var upd = function(){
    var max = tabs.scrollWidth - tabs.clientWidth;
    var pos = Math.abs(tabs.scrollLeft);
    tabs.classList.toggle("more", max > 4 && pos < max - 4);
  };
  window.__tabsMore = upd;
  tabs.addEventListener("scroll", upd, { passive:true });
  window.addEventListener("resize", upd);
  setTimeout(upd, 300);
})();


/* ---------- Google sign-in ---------- */
if($("signSocial")) $("signSocial").hidden = !CONFIG.googleSignIn;
if($("regSocial")) $("regSocial").hidden = !CONFIG.googleSignIn;
function COMPLETING(){ return !!(STATE.profile && STATE.profile.status === "pending_consent"); }
function setupRegister(){
  var c = COMPLETING();
  pvCarryDraw();
  ["r-emailRow","r-passRow","regHaveAcc"].forEach(function(id){ var x = $(id); if(x) x.hidden = c; });
  if($("regSocial")) $("regSocial").hidden = c || !CONFIG.googleSignIn;
  if($("regDoneH")) $("regDoneH").hidden = !c;
  if(c && !$("r-name").value && STATE.profile.full_name && STATE.profile.full_name !== "Athlete") $("r-name").value = STATE.profile.full_name;
}
document.addEventListener("click", async function(e){
  var b = e.target.closest("[data-oauth]"); if(!b) return;
  e.preventDefault();
  var box = STATE.view === "signin" ? "signErr" : "regErr"; err(box);
  if(!sb) return err(box, t("ePreview"));
  var r = await sb.auth.signInWithOAuth({ provider:b.dataset.oauth, options:{ redirectTo: location.origin + location.pathname + (LANG === "ar" ? "?lang=ar" : "") } });
  if(r.error) err(box, L("Google sign-in is not available right now. Please use your email and password.", "تسجيل الدخول عبر Google غير متاح الآن، يرجى استخدام بريدك الإلكتروني وكلمة المرور."));
});

/* ---------- sign-in freshness ---------- */
// Chrome on iPhone can wake a sleeping tab with an access token that has already expired.
// freshSession() refreshes it before use, and callFn() retries once if the server still says 401.
async function freshSession(){
  var s = (await sb.auth.getSession()).data.session;
  if(s && (!s.expires_at || s.expires_at * 1000 < Date.now() + 60000)){
    var r = await sb.auth.refreshSession();
    s = r.error ? null : r.data.session;
  }
  return s;
}
async function callFn(name, body){
  for(var attempt = 0; attempt < 2; attempt++){
    var s = attempt ? (await sb.auth.refreshSession()).data.session : await freshSession();
    if(!s) return null;
    var r = await fetch(CONFIG.supabaseUrl + "/functions/v1/" + name, { method:"POST", headers:{ "Content-Type":"application/json", "Authorization":"Bearer " + s.access_token, "apikey":CONFIG.supabaseKey }, body:JSON.stringify(body) });
    if(r.status !== 401) return r;
  }
  return null;
}
document.addEventListener("visibilitychange", function(){
  if(document.hidden || !sb || !STATE.user) return;
  freshSession().then(function(s){ if(!s){ STATE.user = null; setTabs(); banner(t("eSession"), true); go("signin"); } });
});

/* ---------- presentation (refresh of 25 November 2026): menu panel, morning card, labels, Arabic-Indic digits ---------- */
(function(){
  var btn = $("menuBtn"), panel = $("hpanel");
  function setOpen(o){ if(!panel) return; panel.hidden = !o; if(btn) btn.setAttribute("aria-expanded", o ? "true" : "false"); }
  window.__closeMenu = function(){ setOpen(false); document.documentElement.classList.remove("pre"); };
  setTimeout(function(){ document.documentElement.classList.remove("pre"); }, 8000);
  if(btn && panel){
    btn.addEventListener("click", function(e){ e.stopPropagation(); var open = panel.hidden; setOpen(open); if(open){ var f = panel.querySelector("a:not([hidden])"); if(f) f.focus(); } });
    document.addEventListener("click", function(e){ if(!panel.hidden && !panel.contains(e.target) && e.target !== btn) setOpen(false); });
    panel.addEventListener("click", function(e){ if(e.target.closest("a")) setTimeout(function(){ setOpen(false); }, 0); });
    document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !panel.hidden){ setOpen(false); btn.focus(); } });
  }
  // aria labels in the page language
  function labels(){ document.querySelectorAll("[data-aria-ar]").forEach(function(n){ if(!n.dataset.ariaEn) n.dataset.ariaEn = n.getAttribute("aria-label") || ""; n.setAttribute("aria-label", LANG === "ar" ? n.dataset.ariaAr : n.dataset.ariaEn); }); }
  // Arabic pages use Arabic-Indic digits; money stays in Western digits, and anything marked dir="ltr" is left as written
  var AR = "٠١٢٣٤٥٦٧٨٩", NUM = /(US\$\s?\d[\d.,]*|\$\s?\d[\d.,]*|\d[\d.,]*\s?(?:US\$|USD|BHD|دولار[؀-ۿ]*))|(\d+(?:[.,]\d+)*%?)/g;
  var SKIP = /[\s\u2066-\u2069\u200e\u200f]/, LAT = /[A-Za-z]/;
  function latinSide(s, a, b){ var i = a - 1, j = b; while(i >= 0 && SKIP.test(s[i])) i--; while(j < s.length && SKIP.test(s[j])) j++; return (i >= 0 && LAT.test(s[i])) || (j < s.length && LAT.test(s[j])); }
  function toAr(s){ return s.replace(NUM, function(m, money, num, off){ if(money) return m; if(latinSide(s, off, off + m.length)) return m; return num.replace(/\d/g, function(d){ return AR[d]; }).replace(/([٠-٩])\.(?=[٠-٩])/g, "$1٫").replace(/([٠-٩]),(?=[٠-٩])/g, "$1٬").replace("%", "٪"); }); }
  function toEn(s){ return s.replace(/[٠-٩]/g, function(d){ return String(AR.indexOf(d)); }).replace(/(\d)٫(?=\d)/g, "$1.").replace(/(\d)٬(?=\d)/g, "$1,").replace(/(\d)٪/g, "$1%"); }
  function skip(n, ar){
    for(var e = n.parentNode; e && e.nodeType === 1; e = e.parentNode){
      var t = e.tagName;
      if(t === "SCRIPT" || t === "STYLE" || t === "TEXTAREA" || t === "INPUT") return true;
      if(e.classList && e.classList.contains("money")) return true;
      var lg = e.getAttribute("data-lang") || (e === document.documentElement ? null : e.getAttribute("lang"));
      if(ar){ if(e.getAttribute("dir") === "ltr") return true; if(lg === "en") return true; if(lg === "ar") return false; }
      else { if(lg === "ar") return true; if(lg === "en") return false; }
    }
    return false;
  }
  var busy = false;
  function digits(){
    busy = true;
    var ar = LANG === "ar", w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, re = ar ? /\d/ : /[٠-٩]/;
    while((n = w.nextNode())){ var v = n.nodeValue; if(!re.test(v) || skip(n, ar)) continue; var x = ar ? toAr(v) : toEn(v); if(x !== v) n.nodeValue = x; }
    busy = false;
  }
  var queued = false;
  function queue(){ if(queued || busy) return; queued = true; requestAnimationFrame(function(){ queued = false; digits(); labels(); }); }
  try{ new MutationObserver(queue).observe(document.body, { childList:true, subtree:true, characterData:true }); }catch(e){}
  queue(); syncLangLink();
})();
/*COACH-MODE-START (21 December 2026, coach-preview branch; hidden until feature_flags coach_mode is on) */
/* Coach mode, option 1 (21 December 2026, coach-preview branch).
   A coach is an ordinary member with a row in coaches. Everything here stays hidden until the database row feature_flags
   coach_mode is on (FLAGS.coach_mode), so loading this file changes nothing for members while the switch is off.
   Parts: the coach area (#studio), Join as a coach on #coaches, Coach checks on Admin, My coach on Profile,
   "From your coach" on My week, and the coach's latest message on the Coach page.
   The database functions are in db-pending/coach_mode.sql; a coach reads an athlete only through them, and only after
   the athlete has confirmed the coach. */
(function(){
"use strict";
var CM = { me:null, loadedFor:null, loading:null, tab:"athletes", ath:null, weekOff:0, dir:null, dirOpen:false, askId:null, invite:null };
var CM_CONSENT = "coach-consent-2026-12-21", CM_TERMS = "coach-terms-2026-12-21c"; // wording approved 21 December 2026; set to the go-live date when coach mode goes live
var SITE = "https://arabianmethod.com/";
function on(){ return !!FLAGS.coach_mode && !!sb; }
function coachOk(){ return on() && CM.me && CM.me.status === "approved"; }
function rpc(name, args){ return sb.rpc(name, args || {}); }
function errText(e){
  var m = (e && (e.message || e.details)) || "", ar = LANG === "ar";
  var map = {
    has_coach: L("You already have a coach. End that coaching first.", "لديك مدرب بالفعل. أنهِ ذلك التدريب أولا."),
    request_open: L("You already have a request waiting for an answer.", "لديك طلب ينتظر الرد."),
    consent_required: L("Please tick the box to confirm what your coach will see.", "يرجى التأشير لتأكيد ما سيراه مدربك."),
    terms_required: L("Please accept the coach terms.", "يرجى قبول شروط المدربين."),
    contract_required: L("Please write your full legal name and tick the box to sign the protection agreement.", "يرجى كتابة اسمك القانوني الكامل ووضع علامة في المربع لتوقيع اتفاقية الحماية."),
    bad_instagram: L("Please write your Instagram name as it appears after the @, such as coach.sara.", "يرجى كتابة اسمك في إنستغرام كما يظهر بعد @، مثل coach.sara."),
    invite_not_found: L("This invitation link no longer works. Ask your coach for a new one.", "رابط الدعوة هذا لم يعد يعمل. اطلب من مدربك رابطا جديدا."),
    own_invite: L("This is your own invitation link.", "هذا رابط دعوتك أنت."),
    past_session: L("A session that has already passed cannot be changed.", "لا يمكن تغيير حصة مضى يومها."),
    rest_day: L("A rest day stays a rest day.", "يبقى يوم الراحة يوم راحة."),
    minutes_out_of_range: L("A session can be 10 to 360 minutes.", "مدة الحصة من ١٠ إلى ٣٦٠ دقيقة."),
    request_not_found: L("This request has expired or was withdrawn.", "انتهت مدة هذا الطلب أو سُحب."),
    not_your_athlete: L("This athlete is no longer linked to you.", "لم يعد هذا الرياضي مرتبطا بك."),
    too_many: L("That is the limit of messages for today.", "هذا هو الحد الأقصى للرسائل اليوم."),
    pick_athletes: L("Please choose between 1 and 30 athletes.", "يرجى اختيار من ١ إلى ٣٠ رياضيا."),
    bad_body: L("Please write the message.", "يرجى كتابة الرسالة."),
    summary_required: L("Please write a summary of at least a sentence.", "يرجى كتابة ملخص من جملة على الأقل."),
    lab_values_required: L("Please enter at least one result or add the report.", "يرجى إدخال نتيجة واحدة على الأقل أو إضافة التقرير."),
    file_not_found: L("This item is no longer waiting.", "لم يعد هذا العنصر بانتظار الرد."),
    too_many_lines: L("A method can have up to 20 lines.", "يمكن أن يضم المنهج حتى ٢٠ سطرا."),
    bad_line: L("Each line needs 3 to 300 characters.", "يحتاج كل سطر من ٣ إلى ٣٠٠ حرف.")
  };
  var cap = /weekly_rise_limit:(\d+)/.exec(m);
  if(cap) return L("That change would take the week past " + hm(+cap[1]) + ", which is 10 percent above the week before (rule 1.2), so it was not saved.",
                   "هذا التغيير يتجاوز " + hm(+cap[1]) + " في الأسبوع، أي أكثر من ١٠٪ فوق الأسبوع السابق (القاعدة ١٫٢)، فلم يُحفظ.");
  for(var k in map){ if(m.indexOf(k) >= 0) return map[k]; }
  return ar ? "تعذر إكمال ذلك الآن. يرجى المحاولة مرة أخرى." : "That could not be done just now. Please try again.";
}
function btn(text, cls, fn){ var b = el("button",{cls:cls || "btn", type:"button", text:text}); if(fn) b.addEventListener("click", fn); return b; }
function msg(box, text, bad){ var p = el("p",{cls: bad ? "err on" : "note cmok", role: bad ? "alert" : "status", text:text}); box.appendChild(p); return p; }
function dmy(iso){ try{ return new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{weekday:"short", day:"numeric", month:"short", timeZone:"Asia/Bahrain"}).format(new Date(iso)); }catch(e){ return String(iso).slice(0,10); } }
function dayName(d){ try{ return new Intl.DateTimeFormat(LANG === "ar" ? "ar-BH-u-nu-latn" : "en-GB",{weekday:"long", day:"numeric", month:"short", timeZone:"UTC"}).format(new Date(d + "T00:00:00Z")); }catch(e){ return d; } }
function todayBH(){ return new Date(Date.now() + 3 * 3600000).toISOString().slice(0,10); }
function addDays(d, n){ var x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0,10); }
function sundayOfBH(d){ var x = new Date(d + "T00:00:00Z"); return addDays(d, -x.getUTCDay()); }
function sportWord(s){ var m = { run:["Run","جري"], bike:["Bike","دراجة"], swim:["Swim","سباحة"], brick:["Brick","تمرين مزدوج"], strength:["Strength","قوة"], rest:["Rest","راحة"] }[s] || [s, s]; return L(m[0], m[1]); }
function distWord(d){ var m = { "5k":["5 km","٥ كم"], "10k":["10 km","١٠ كم"], half_marathon:["Half marathon","نصف ماراثون"], marathon:["Marathon","ماراثون"], ultra:["Ultramarathon","ماراثون فائق"], sprint:["Sprint triathlon","ترايثلون سبرنت"], olympic:["Olympic triathlon","ترايثلون أولمبي"], "70.3":["IRONMAN 70.3","آيرونمان ٧٠٫٣"], ironman:["IRONMAN","آيرونمان"] }[d]; return m ? L(m[0], m[1]) : (d || ""); }
function sep(){ return L(", ", "، "); }
function phaseWord(p){ var m = { base:["base","الأساس"], build:["build","البناء"], peak:["peak","الذروة"], taper:["taper","التخفيف"], race:["race week","أسبوع السباق"], recovery:["recovery","التعافي"] }[p]; return m ? L(m[0], m[1]) : p; }
function iso(text){ var s = el("bdi",{dir:"auto", text:text || ""}); return s; }

/* ---------- styles (Night and sand) ---------- */
var css = document.createElement("style");
css.textContent = [
".cmcard{background:#fff;border-radius:16px;padding:20px;margin:0 0 16px}",
".cmrow{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid #E5DED2;flex-wrap:wrap}",
".cmrow:last-child{border-bottom:0}",
".cmrow .grow{flex:1 1 220px;min-width:0}",
".cmtabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid #E5DED2;margin:0 0 18px}",
".cmtabs button{background:none;border:0;border-bottom:3px solid transparent;padding:12px 10px;font:inherit;font-size:15px;color:#5B6472;min-height:44px;cursor:pointer}",
".cmtabs button[aria-current=page]{color:#0F1B2D;border-bottom-color:#0F1B2D;font-weight:600}",
".cmchip{display:inline-block;font-size:12px;padding:3px 9px;border-radius:999px;background:#F1ECE3;color:#3B4351;margin-inline-start:6px;vertical-align:middle}",
".cmchip.coach{background:#0F1B2D;color:#fff}",
".cmchip.wait{background:#FFF1D6;color:#7A4B00}",
".cmchip.ok{background:#E3F1E7;color:#1E5A3A}",
".cmstep{display:flex;align-items:center;gap:8px}",
".cmstep button{width:44px;height:44px;border-radius:10px;border:1px solid #CFC6B8;background:#fff;font-size:20px;cursor:pointer}",
".cmstep output{min-width:76px;text-align:center;font-weight:600}",
".cmsess{padding:14px 0;border-bottom:1px solid #E5DED2}",
".cmsess:last-child{border-bottom:0}",
".cmsess .t{font-weight:600}",
".cmsess .meta{color:#5B6472;font-size:14px}",
".cmsess .edit{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}",
".cmsess .edit .in{flex:1 1 200px;min-height:44px}",
".cmtotal{background:#F6F2EB;border-radius:12px;padding:12px 14px;margin:0 0 12px;font-size:15px}",
".cmthread{display:flex;flex-direction:column;gap:8px;margin:10px 0}",
".cmthread .b{max-width:85%;padding:10px 12px;border-radius:12px;background:#F1ECE3;white-space:pre-wrap}",
".cmthread .b.me{align-self:flex-end;background:#0F1B2D;color:#fff}",
".cmthread .b small{display:block;opacity:.75;font-size:12px;margin-top:4px}",
".cmsend{display:flex;gap:8px;align-items:flex-end}",
".cmsend textarea{flex:1;min-height:48px}",
".cmfrom{margin-top:8px;padding:8px 10px;border-inline-start:3px solid #0F1B2D;background:#F6F2EB;border-radius:6px;font-size:14px}",
".cmgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}",
".cmlist{margin:8px 0 0;padding-inline-start:20px}",
".cmlist li{margin:4px 0}",
".cmlink{font-family:ui-monospace,Menlo,monospace;font-size:14px;background:#F6F2EB;border-radius:8px;padding:12px;word-break:break-all}",
".cmok{color:#1E5A3A}",
"#hpanel [data-go=admin][data-n]::after{content:attr(data-n);display:inline-block;min-width:24px;padding:0 7px;margin-inline-start:10px;border-radius:12px;background:#C2571A;color:#fff;font-size:14px;line-height:24px;text-align:center}",
".gtc .cmsess{display:block;padding:14px 0}.gtc .cmsess p{margin:4px 0}.gtc .cmgrid{margin:10px 0}.gtc .in{width:100%;min-height:44px}.gtc summary{min-height:44px;padding:10px 0;cursor:pointer;color:#0F1B2D;font-weight:500}.gtb{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 10px}",
".cmh{font-size:18px;font-weight:600;margin:6px 0 8px;color:#0F1B2D}",
".cmnext li{color:#3B4351}",
"#v-studio .field .in,#v-studio .field .sel,#cmMyCoach .in,#cmJoin .in,#cmJoin .sel{min-height:44px}"
].join("\n");
document.head.appendChild(css);

/* ---------- the coach area view and its menu entries ---------- */
var sec = el("section",{cls:"view", id:"v-studio"});
sec.innerHTML = '<div class="topblock pghead"><div class="ck-wrap"><p class="eyebrow" id="cmEyebrow"></p><h2 id="cmH"></h2><p class="lead" id="cmLead"></p></div></div>' +
  '<div class="shellbody"><div class="ck-wrap" id="cmBody"></div></div>';
var adm = $("v-admin"); adm.parentNode.insertBefore(sec, adm);
if(VIEWS.indexOf("studio") < 0) VIEWS.push("studio");
NEEDS_IN.studio = 1;
function menuLink(){ var a = el("a",{href:"#studio", "data-go":"studio", "data-when":"coach", hidden:""}); a.appendChild(el("span",{"data-lang":"en", text:"Coach area"})); a.appendChild(el("span",{"data-lang":"ar", text:"منطقة المدرب"})); return a; }
var hn = document.querySelector("#tabs .hnav"), hp = document.querySelector("#hpanel nav");
if(hn) hn.appendChild(menuLink());
if(hp){ var ad = hp.querySelector('[data-go="admin"]'); hp.insertBefore(menuLink(), ad || null); }

/* ---------- wrapping the app's own functions ---------- */
var _setTabs = setTabs;
setTabs = function(){
  _setTabs();
  document.querySelectorAll('[data-when="coach"]').forEach(function(a){ a.hidden = !(on() && STATE.user && CM.me); });
};
async function loadMe(){
  if(!sb || !STATE.user){ CM.me = null; CM.loadedFor = null; return; }
  if(CM.loadedFor === STATE.user.id) return;
  var r = await sb.from("coaches").select("*").eq("user_id", STATE.user.id).maybeSingle();
  CM.me = r.error ? null : r.data; CM.loadedFor = STATE.user.id; setTabs();
}
var _loadUser = loadUser;
loadUser = async function(){ await _loadUser(); CM.loadedFor = null; if(on()) await loadMe(); else setTabs(); };
var _go = go;
go = function(v, push){
  if(STATE.user && on() && CM.loadedFor !== STATE.user.id){
    if(!CM.loading) CM.loading = loadMe().finally(function(){ CM.loading = null; });
    CM.loading.then(function(){ go(v, push); }); return;
  }
  var h = String(v || "").split("?")[0];
  // An invitation link from a coach (?coach=CODE) opens My coach on Profile once signed in.
  if(CM.invite && STATE.user && on() && h !== "profile" && h !== "register" && h !== "privacy" && h !== "terms") { v = "profile"; h = "profile"; }
  // A coach account that never filled in the athlete setup opens the coach area, not the setup.
  if(on() && CM.me && (h === "setup" || h === "week") && isBasicProfile()) v = "studio";
  // Someone who chose "I am a coach" at registration lands on the coach form after the first sign-in.
  try{ if(on() && STATE.user && !CM.me && localStorage.getItem("am-role") === "coach" && (h === "setup" || h === "week")){ localStorage.removeItem("am-role"); v = "coaches"; } }catch(e){}
  return _go(v, push);
};
var _render = render;
render = function(v){
  _render(v);
  if(!on()) return;
  if(STATE.admin && !CM.gt){ CM.gt = 1; gtCount(); }
  if(v === "studio") renderStudio();
  if(v === "coaches") renderJoin();
  if(v === "admin") { renderAdminCoaches(); renderAdminGroups(); }
  if(v === "profile") renderMyCoach();
  if(v === "week") setTimeout(markWeek, 900);
  if(v === "coach") setTimeout(coachNote, 600);
  if(v === "register") regChoice();
};
var _flip = flipLang;
flipLang = function(e){ _flip(e); if(on() && STATE.view) { if(STATE.view === "studio") renderStudio(); if(STATE.view === "coaches") renderJoin(); if(STATE.view === "profile") renderMyCoach(); if(STATE.view === "admin") { renderAdminCoaches(); renderAdminGroups(); } if(STATE.view === "register") regChoice(); } };
["langToggle","langToggle2"].forEach(function(id){ var a = $(id); if(a){ a.removeEventListener("click", _flip); a.addEventListener("click", flipLang); } });

/* An invitation link: ?coach=CODE is kept on the device until the athlete answers it. */
(function(){
  var m = /[?&]coach=([a-z0-9]{6,20})/i.exec(location.search);
  if(m){ try{ localStorage.setItem("am-coach-code", m[1].toLowerCase()); }catch(e){} history.replaceState(null, "", location.pathname + (LANG === "ar" ? "?lang=ar" : "") + location.hash); }
  try{ CM.invite = localStorage.getItem("am-coach-code"); }catch(e){}
})();

/* ---------- registration: athlete or coach ---------- */
function regChoice(){
  var f = $("regForm"); if(!f) return;
  var box = $("cmRole");
  if(!box){ box = el("fieldset",{id:"cmRole", cls:"field"}); f.insertBefore(box, f.firstChild); }
  box.innerHTML = "";
  box.appendChild(el("legend",{text:L("I am joining as", "أنضم بصفتي")}));
  var cur = "athlete"; try{ cur = localStorage.getItem("am-role") === "coach" ? "coach" : "athlete"; }catch(e){}
  [["athlete", L("An athlete", "رياضي"), L("Get a training plan for yourself.", "احصل على خطة تدريب لنفسك.")], ["coach", L("A coach", "مدرب"), L("Coach your own athletes. You fill in a short coach form after you confirm your email.", "درّب رياضييك. تملأ نموذج المدرب القصير بعد تأكيد بريدك.")]].forEach(function(o){
    var r = el("input",{type:"radio", name:"cmrole", value:o[0]}); if(o[0] === cur) r.checked = true;
    r.addEventListener("change", function(){ try{ localStorage.setItem("am-role", o[0]); }catch(e){} });
    box.appendChild(el("label",{cls:"check"},[r, el("span",{},[el("b",{text:o[1]}), document.createTextNode(" " + o[2])])]));
  });
}

/* ---------- Join as a coach (#coaches) ---------- */
function coachTerms(){
  // Coach terms as approved by Dr. Saqer AlKhalifa on 21 December 2026 (AI Coach project doc "Coach mode wording for approval").
  // The bracketed blanks are filled before coach mode goes live.
  var d = el("details",{cls:"about"});
  d.appendChild(el("summary",{text:L("Read the coach terms", "اقرأ شروط المدربين")}));
  var T = LANG === "ar" ? [
    ["١. من نحن", ["يدير المنهج العربي د. صقر بن سلمان آل خليفة، وهو فرد مقيم في مملكة البحرين، وهو الشخص المسؤول قانونا عن المنهج العربي والمُساءل عنه بموجب قوانين مملكة البحرين (\"نحن\"). تسري هذه الشروط على كل من يفتح حساب مدرب (\"أنت\")، إلى جانب شروط الاستخدام العامة وإشعار الخصوصية."]],
    ["٢. حسابك والتحقق منه", ["تقدم بيانات صحيحة عن نفسك وعن مؤهلك، وتحدّثها عند تغيرها.", "نتحقق من مؤهلك قبل أن يظهر اسمك في دليل المدربين أو يعمل رابط دعوتك. والتحقق يؤكد المؤهل الذي قدمته، ولا يحكم على جودة تدريبك.", "يجوز لنا رفض حساب مدرب أو إيقافه إذا تعذر علينا التأكد من المؤهل أو إذا خولفت هذه الشروط. وإيقاف الحساب ينهي فورا كل ارتباط له برياضيين.", "تحافظ على سرية بيانات دخولك، وتتحمل مسؤولية ما يجري في حسابك."]],
    ["٣. رياضيوك", ["المنهج العربي للبالغين من سن ١٨ عاما فما فوق، فلا تدعُ ولا تدرّب عبره من هم دون ١٨ عاما.", "لا يصبح الرياضي رياضيك إلا بعد أن يؤكدك في التطبيق، إما عبر رابط دعوتك، وإما بأن يطلبك من الدليل فتقبل خلال ٧ أيام. وقبل ذلك لا ترى شيئا من بياناته.", "للرياضي مدرب واحد في كل مرة، ويستطيع إنهاء التدريب متى شاء، وتستطيع أنت إنهاءه أيضا. ومن تلك اللحظة لا ترى شيئا من بياناته.", "لا نتواصل مع رياضييك لنعرض عليهم مدربا آخر أو خدمة مدفوعة من خدماتنا."]],
    ["٤. ما تراه وما تستطيع تغييره", ["ترى لكل رياضي اسمه الأول وسباقه المستهدف وحصص أسبوعه المخططة وما أُنجز منها، وتمارينه المنجزة في آخر ١٤ يوما (الرياضة والمدة والمسافة ومتوسط النبض).", "لا ترى ملاحظات الإصابة ولا تقارير الصحة ولا النوم ولا نبض الراحة ولا محادثته مع المدرب الآلي في المنهج العربي ولا بريده الإلكتروني ولا سنة ميلاده.", "تستطيع تغيير مدة حصة قادمة وإضافة ملاحظة إليها، ولا تستطيع تغيير حصة مضى يومها ولا تحويل يوم راحة إلى تدريب.", "تستطيع تبادل الرسائل مع كل رياضي داخل التطبيق."]],
    ["٥. السلامة", ["تبقى قواعد السلامة في المنهج العربي مفعلة لكل رياضي، ولا تستطيع إيقافها. ويُرفض أي تغيير يرفع الأسبوع أكثر من ١٠٪ فوق الأسبوع السابق، وتبقى قواعد التعافي بعد السباق سارية.", "لا تطلب من رياضي أن يتدرب مع الألم أو المرض أو الإصابة، ولا تقدم نصيحة طبية، وتحيل الرياضي الذي تظهر عليه أعراض مقلقة إلى مختص طبي مؤهل."]],
    ["٦. السعر والدفع", ["تحدد سعرك بنفسك، وتختار إن كان يظهر في الدليل.", "يُتفق على الدفع بينك وبين الرياضي. ولسنا طرفا في هذا الاتفاق، ولا نحصّل المال نيابة عنك، ولا نأخذ حاليا أي حصة.", "لا يوجد أي رسم على المدربين. وإن فُرض رسم لاحقا فسيكون نسبة من السعر الذي تتقاضاه من رياضييك، دون أي رسم منفصل على حساب المدرب. وسنخبرك مسبقا، ولا يسري عليك إلا بعد أن تقبله، وإن لم تقبله تستطيع إغلاق حساب المدرب والاحتفاظ بسجلاتك.", "أنت مسؤول عن تراخيصك وتأمينك وضرائبك."]],
    ["٧. بيانات الرياضيين", ["لا تستخدم بيانات الرياضي إلا لتدريبه عبر المنهج العربي، ولا تنسخها إلى مكان آخر ولا تبيعها ولا تشاركها.", "عند انتهاء التدريب تحذف أي نسخة صنعتها خارج التطبيق."]],
    ["٨. عملك وملكيتك الفكرية", ["منهجك التدريبي والأسطر التي تكتبها له، وخططك وتعديلاتك على الحصص، وملاحظاتك ورسائلك، والملفات التي تضيفها، ونص ملفك التعريفي، كلها عملك وملكيتك الفكرية. ولا يمنحنا استخدامك للمنهج العربي أي ملكية لشيء منها.", "لا نستخدم عملك إلا لتشغيل تدريبك على المنهج العربي: لنعرضه عليك، ولنطبق أسطر منهجك التي أكدتها على الخطط الأسبوعية لرياضييك المؤكَّدين أنت، ولنوصل رسائلك وملفاتك إلى الرياضي المقصود بها.", "لا نبيع عملك ولا نعطيه لمدرب آخر أو لأي جهة، ولا ننشره، ولا نستخدمه في التخطيط لأي رياضي ليس من رياضييك. ولا نضيفه إلى قواعد المنهج العربي ولا إلى المناهج المنشورة على المنصة، ولا نستخدمه في تدريب نماذج الذكاء الاصطناعي.", "يرى رياضيوك الحصص والملاحظات الناتجة عن منهجك كما يحدث مع أي مدرب، ولا يرون أسطر المنهج التي كتبتها، ولا يرى أي مدرب آخر شيئا من عملك. ولا يظهر ملفك في دليل المدربين إلا للأعضاء الذين سجلوا الدخول.", "لكتابة الخطط والمسودات يُعالَج النص اللازم لدى مزود الذكاء الاصطناعي لدينا، Anthropic، وشروطه التجارية لا تسمح له باستخدام هذا النص في تدريب نماذجه. ولا يفتح فريقنا محتوى حساب المدرب إلا للتحقق من طلبك، أو لإصلاح عطل، أو للرد على طلب منك أو من أحد رياضييك.", "عند إغلاق حساب المدرب تستطيع تنزيل سجلاتك أولا، وبناء على طلبك نحذف بعد ذلك أسطر منهجك ونص ملفك وشهادتك، إلا ما يلزمنا القانون بحفظه.", "ترد هذه الحمايات أيضا في اتفاقية حماية بيانات المدرب ومنهجه التدريبي التي توقعها أنت والدكتور صقر بن سلمان آل خليفة عند البدء، وتُقدَّم أحكامها في هذه المسائل."]],
    ["٩. التغيير والإنهاء", ["يجوز لنا تغيير هذه الشروط، ونخبرك قبل أن يسري أي تغيير، ويمكنك إغلاق حساب المدرب إن لم تقبله.", "تستطيع إغلاق حساب المدرب متى شئت بمراسلة contact@arabianmethod.com.", "تستطيع تنزيل سجلات تدريبك متى شئت من منطقة المدرب، والاحتفاظ بها بعد أن تغادر. وهي تضم عملك أنت، ولا تذكر الرياضي إلا باسمه الأول. ويبقى البند ٧ ساريا على كل ما فيها عن أي رياضي.", "تخضع هذه الشروط لقوانين مملكة البحرين، وتختص محاكم مملكة البحرين بالفصل في أي نزاع بشأنها. وأنت مسؤول عن مؤهلاتك وعن النصائح التي تقدمها وعن أي تأمين يتطلبه عملك. وفي الحدود التي يجيزها قانون مملكة البحرين، لا يُسأل د. صقر بن سلمان آل خليفة عن نصائح المدرب أو خططه أو سلوكه أو أتعابه، ولا عن أي اتفاق بين مدرب ورياضي، ولا عن أي إصابة أو مرض أو خسارة تنشأ عن التدريب، وتقتصر مسؤوليته الكاملة تجاهك فيما يتعلق بوضع المدرب على 50 دينارا بحرينيا أو ما يعادلها. ولا يحد أي من هذه الشروط من المسؤولية التي لا يجوز تحديدها بموجب القانون البحريني، بما في ذلك المسؤولية عن الغش أو الخطأ الجسيم."]]
  ] : [
    ["1. Who we are", ["Arabian Method is run by Dr. Saqer bin Salman AlKhalifa, an individual resident in the Kingdom of Bahrain, who is the person legally responsible and liable for Arabian Method under the laws of the Kingdom of Bahrain (\"we\"). These terms apply to anyone who opens a coach account (\"you\"), alongside the general Terms of Use and the Privacy Notice."]],
    ["2. Your account and the check", ["You give true details about yourself and your qualification, and keep them up to date.", "We check your qualification before your name appears in the coach directory or your invitation link works. A check confirms the qualification you showed us. It does not judge the quality of your coaching.", "We may refuse or stop a coach account if we cannot confirm the qualification or if these terms are broken. Stopping an account ends every athlete link at once.", "You keep your sign-in private and are responsible for what is done in your account."]],
    ["3. Your athletes", ["Arabian Method is for adults aged 18 and over. Do not invite or coach anyone under 18 through it.", "An athlete becomes your athlete only after they confirm you in the app, either through your invitation link or by asking you from the directory and you accepting within 7 days. Until then you see nothing of theirs.", "An athlete has one coach at a time and can end the coaching at any time. You can also end it. From that moment you no longer see anything of theirs.", "We do not contact your athletes to offer them another coach or a paid service of ours."]],
    ["4. What you see and what you can change", ["You see each athlete's first name, target race, planned sessions for the week with which ones are done, and their completed workouts from the last 14 days (sport, time, distance and average heart rate).", "You do not see their injury notes, health reports, sleep, resting heart rate, their conversation with the Arabian Method AI coach, their email address or their year of birth.", "You can change the length of a coming session and add a note to it. You cannot change a past session or turn a rest day into training.", "You can exchange messages with each athlete inside the app."]],
    ["5. Safety", ["The Arabian Method safety rules stay on for every athlete and you cannot switch them off. A change that would raise the week more than 10 percent above the week before is refused, and the rules for recovery after a race still apply.", "You do not ask an athlete to train through pain, illness or injury, and you do not give medical advice. You refer an athlete with worrying symptoms to a qualified medical professional."]],
    ["6. Price and payment", ["You set your own price and choose whether it shows in the directory.", "Payment is agreed between you and your athlete. We are not a party to that agreement, we do not collect payment for you, and at present we take no share.", "There is no charge for coaches. If a fee is introduced later, it will be a percentage of the price you charge your athletes, with no separate charge on coach accounts. We will tell you in advance, it applies to you only after you accept it, and if you do not accept it you can close your coach account and keep your records.", "You are responsible for your own licenses, insurance and taxes."]],
    ["7. Athletes' data", ["You use an athlete's data only to coach that athlete through Arabian Method. You do not copy it elsewhere, sell it or share it.", "When the coaching ends, you delete any copy you made outside the app."]],
    ["8. Your work and your intellectual property", ["Your coaching method and the lines you write for it, your plans and session changes, your notes, your messages, the files you add and your profile text are your work and your intellectual property. Using Arabian Method gives us no ownership of any of it.", "We use your work only to run your coaching on Arabian Method: to show it to you, to apply your confirmed method lines to the weekly plans of your own confirmed athletes, and to deliver your messages and files to the athlete they are meant for.", "We do not sell your work, give it to another coach or company, publish it, or use it to plan for any athlete who is not yours. We do not add it to the Arabian Method rules or to the published methods on the platform, and we do not use it to train AI models.", "Your athletes see the sessions and notes that come from your method, as they would with any coach. They do not see the method lines you wrote, and no other coach sees anything of yours. Your profile in the coach directory is shown only to signed-in members.", "To write plans and drafts, the text needed is processed by our AI provider, Anthropic, whose commercial terms do not allow it to use that text to train its models. Our team opens your coach account content only to check your application, to fix a fault, or to answer a request from you or one of your athletes.", "When you close your coach account you can download your records first. On your request we then delete your method lines, profile text and certificate, apart from anything the law requires us to keep.", "These protections are also set out in the Coach Data and Coaching Method Protection Agreement, which you and Dr. Saqer bin Salman AlKhalifa sign when you start, and which prevails on these points."]],
    ["9. Changes and ending", ["We may change these terms. We tell you before a change takes effect, and you can close your coach account if you do not accept it.", "You can close your coach account at any time by writing to contact@arabianmethod.com.", "You can download your own coaching records at any time from the coach area, and keep them after you leave. They hold your own work, and they name each athlete by first name only. Section 7 still applies to anything in them about an athlete.", "These terms are governed by the laws of the Kingdom of Bahrain, and the courts of the Kingdom of Bahrain decide any dispute about them. You are responsible for your own qualifications, the advice you give and any insurance your work needs. To the extent permitted by the law of the Kingdom of Bahrain, Dr. Saqer bin Salman AlKhalifa is not liable for the advice, plans, conduct or fees of a coach, for any agreement between a coach and an athlete, or for injury, illness or loss arising from training, and his total liability to you in connection with coach mode is limited to BHD 50 or its equivalent. Nothing in these terms limits liability that cannot be limited under Bahraini law, including liability for fraud or gross negligence."]]
  ];
  T.forEach(function(sec){
    d.appendChild(el("p",{style:"font-weight:600;margin:12px 0 4px", text:sec[0]}));
    if(sec[1].length === 1) d.appendChild(el("p",{style:"margin:0", text:sec[1][0]}));
    else d.appendChild(el("ol",{cls:"cmlist"}, sec[1].map(function(x){ return el("li",{text:x}); })));
  });
  return d;
}
function field(label, input, hint){ var w = el("div",{cls:"field"}); var id = "cm" + Math.random().toString(36).slice(2,8); input.id = id; w.appendChild(el("label",{"for":id, text:label})); if(hint) w.appendChild(el("span",{cls:"hint", text:hint})); w.appendChild(input); return w; }
function igLink(h){ if(!h) return null; var a = el("a",{cls:"cmig", href:"https://www.instagram.com/" + encodeURIComponent(h) + "/", target:"_blank", rel:"noopener noreferrer", dir:"ltr", text:"Instagram @" + h}); return el("p",{cls:"note"},[a]); }
/* The protection agreement (coach-agreement.js). agreementBody draws the text in the language on screen;
   agreementHash is the SHA-256 of the whole agreement in both languages, kept with each signature. */
function agreementBody(lang){
  var A = window.COACH_AGREEMENT; if(!A) return el("div");
  var ar = (lang || LANG) === "ar", d = el("div",{dir: ar ? "rtl" : "ltr", lang: ar ? "ar" : "en"});
  (ar ? A.ar : A.en).forEach(function(sec){
    d.appendChild(el("p",{style:"font-weight:600;margin:12px 0 4px", text:sec[0]}));
    sec[1].forEach(function(x){ d.appendChild(el("p",{style:"margin:0 0 6px", text:x})); });
  });
  return d;
}
async function agreementHash(){
  try{ var A = window.COACH_AGREEMENT; var b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([A.version, A.en, A.ar])));
    return Array.from(new Uint8Array(b)).map(function(x){ return x.toString(16).padStart(2, "0"); }).join(""); }catch(e){ return ""; }
}
/* A printable copy of the signed agreement, both languages, opened in a new window to print or save as PDF. */
function agreementPrint(sig){
  var A = window.COACH_AGREEMENT; if(!A || !sig) return;
  var w = window.open("", "_blank"); if(!w) return;
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"]/g, function(ch){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[ch]; }); };
  var part = function(secs){ return secs.map(function(s){ return "<h3>" + esc(s[0]) + "</h3>" + s[1].map(function(x){ return "<p>" + esc(x) + "</p>"; }).join(""); }).join(""); };
  var when = new Date(sig.signed_at).toLocaleString("en-GB", { timeZone:"Asia/Bahrain", dateStyle:"long", timeStyle:"short" }) + " (Bahrain)";
  var sign = "<div class=sig><div><b>For Arabian Method</b><br>Dr. Saqer bin Salman AlKhalifa<br>Signed electronically on publishing version " + esc(A.version) + ", " + esc(A.date_en) + "</div>" +
    "<div><b>The Coach</b><br>" + esc(sig.signed_name) + "<br>" + esc(sig.signed_email || "") + "<br>Signed electronically on " + esc(when) + "<br>Version " + esc(sig.version) + (sig.text_sha256 ? "<br><small>Text fingerprint (SHA-256) " + esc(sig.text_sha256) + "</small>" : "") + "</div></div>";
  w.document.write("<!doctype html><html><head><meta charset=utf-8><title>" + esc(A.title_en) + "</title><link rel=stylesheet href='" + location.origin + "/fonts/fonts.css'><style>body{font-family:'Readex Pro',sans-serif;color:#0F1B2D;max-width:760px;margin:24px auto;padding:0 20px;font-size:13px;line-height:1.55}h1{font-size:20px}h2{font-size:17px;margin-top:28px}h3{font-size:14px;margin:16px 0 4px}.ar{direction:rtl;text-align:right;line-height:1.85}.sig{display:grid;grid-template-columns:1fr 1fr;gap:16px;border-top:1px solid #E5DED2;margin-top:20px;padding-top:12px}small{color:#5B6472;word-break:break-all}@media print{.noprint{display:none}}</style></head><body>" +
    "<p class=noprint><button onclick='window.print()'>Print or save as PDF</button></p>" +
    "<h1>" + esc(A.title_en) + "</h1>" + part(A.en) + sign +
    "<div class=ar><h2>" + esc(A.title_ar) + "</h2>" + part(A.ar) + "</div></body></html>");
  w.document.close();
}
function coachForm(row, done){
  row = row || {};
  var f = el("form",{cls:"form formcard", novalidate:""});
  var name = el("input",{cls:"in", maxlength:"80", value:row.display_name || (STATE.profile && STATE.profile.full_name !== "Athlete" ? STATE.profile.full_name : "") || ""});
  var qual = el("input",{cls:"in", maxlength:"200", value:row.qualification || ""});
  var qnote = el("textarea",{cls:"in", maxlength:"600", rows:"3"}); qnote.value = row.qualification_note || "";
  var cert = el("input",{type:"file", accept:".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"});
  var ig = el("input",{cls:"in", maxlength:"80", dir:"ltr", autocomplete:"off", autocapitalize:"off", spellcheck:"false", placeholder:"@yourname", value:row.instagram ? "@" + row.instagram : ""});
  var certNow = el("p",{cls:"note", text: row.cert_path ? L("A certificate is on file. Choose a file only to replace it.", "توجد شهادة محفوظة. اختر ملفا فقط إن أردت استبدالها.") : ""});
  var yrs = el("input",{cls:"in", type:"number", min:"0", max:"60", inputmode:"numeric", value:row.years != null ? String(row.years) : ""});
  var bioE = el("textarea",{cls:"in", maxlength:"600", rows:"3", dir:"ltr"}); bioE.value = row.bio_en || "";
  var bioA = el("textarea",{cls:"in", maxlength:"600", rows:"3", dir:"rtl", lang:"ar"}); bioA.value = row.bio_ar || "";
  var sp = el("fieldset",{cls:"field"},[el("legend",{text:L("Sports you coach", "الرياضات التي تدربها")})]);
  [["run", L("Running", "الجري")], ["tri", L("Triathlon", "الترايثلون")], ["bike", L("Cycling", "الدراجات")], ["swim", L("Swimming", "السباحة")]].forEach(function(o){ var c = el("input",{type:"checkbox", value:o[0]}); if((row.sports || []).indexOf(o[0]) >= 0) c.checked = true; sp.appendChild(el("label",{cls:"check"},[c, el("span",{text:o[1]})])); });
  var lg = el("fieldset",{cls:"field"},[el("legend",{text:L("Languages you coach in", "اللغات التي تدرب بها")})]);
  [["en","English"],["ar","العربية"]].forEach(function(o){ var c = el("input",{type:"checkbox", value:o[0]}); if((row.languages || []).indexOf(o[0]) >= 0) c.checked = true; lg.appendChild(el("label",{cls:"check"},[c, el("span",{text:o[1]})])); });
  var amt = el("input",{cls:"in", inputmode:"decimal", dir:"ltr", maxlength:"8", value:row.price_amount != null ? String(row.price_amount) : ""});
  var cur = el("select",{cls:"sel"}, ["BHD","SAR","AED","KWD","QAR","OMR","USD"].map(function(c){ var o = el("option",{value:c, text:c + sep() + L("a month", "شهريا")}); if((row.price_currency || "BHD") === c) o.selected = true; return o; }));
  var show = el("input",{type:"checkbox"}); show.checked = !!row.price_show;
  var listed = el("input",{type:"checkbox"}); listed.checked = row.listed !== false;
  var terms = el("input",{type:"checkbox"}); terms.checked = !!row.terms_version;
  var sigName = el("input",{cls:"in", maxlength:"160", autocomplete:"name"});
  var sigBox = el("input",{type:"checkbox"});
  var out = el("div");
  f.appendChild(field(L("Your name as athletes will see it", "اسمك كما سيراه الرياضيون"), name));
  f.appendChild(field(L("Your coaching qualification", "مؤهلك في التدريب"), qual, L("For example World Triathlon Level 2 or UESCA Running Coach.", "مثل المستوى الثاني من الاتحاد الدولي للترايثلون أو مدرب جري معتمد من UESCA.")));
  f.appendChild(field(L("Your certificate (optional)", "شهادتك (اختياري)"), cert, L("A PDF or a photo, up to 5 MB. Only you and the Arabian Method team can open it.", "ملف PDF أو صورة، حتى ٥ ميغابايت. لا يفتحها إلا أنت وفريق المنهج العربي.")));
  if(row.cert_path) f.appendChild(certNow);
  f.appendChild(field(L("A link or note that shows it (optional)", "رابط أو ملاحظة تثبت ذلك (اختياري)"), qnote, L("For example the page of the body that certified you.", "مثل صفحة الجهة التي منحتك الشهادة.")));
  f.appendChild(field(L("Years coaching", "سنوات التدريب"), yrs));
  f.appendChild(sp); f.appendChild(lg);
  f.appendChild(field(L("About you, in English", "نبذة عنك بالإنجليزية"), bioE));
  f.appendChild(field(L("About you, in Arabic", "نبذة عنك بالعربية"), bioA));
  f.appendChild(field(L("Your Instagram (optional)", "حسابك في إنستغرام (اختياري)"), ig, L("Athletes see it on your coach profile.", "يراه الرياضيون في ملفك كمدرب.")));
  var pr = el("div",{cls:"split"}); pr.appendChild(field(L("Your price", "سعرك"), amt, L("Paid to you directly, never through Arabian Method.", "يُدفع لك مباشرة، ولا يمر عبر المنهج العربي."))); pr.appendChild(field(L("Currency", "العملة"), cur)); f.appendChild(pr);
  f.appendChild(el("label",{cls:"check"},[show, el("span",{text:L("Show my price in the directory", "اعرض سعري في الدليل")})]));
  f.appendChild(el("label",{cls:"check"},[listed, el("span",{text:L("List me in the coach directory so athletes can ask me", "أدرجني في دليل المدربين ليتمكن الرياضيون من طلبي")})]));
  f.appendChild(coachTerms());
  f.appendChild(el("label",{cls:"check"},[terms, el("span",{text:L("I accept the coach terms and I am 18 or older.", "أقبل شروط المدربين وعمري ١٨ عاما أو أكثر.")})]));
  var ag = el("div",{cls:"cmcard", style:"border:1px solid #E5DED2;margin:14px 0 8px"});
  ag.appendChild(el("h4",{cls:"cmh", text:L("Your protection agreement", "اتفاقية الحماية")}));
  ag.appendChild(el("p",{cls:"note", text:L("Before you start, you and Dr. Saqer bin Salman AlKhalifa sign an official agreement under the laws of the Kingdom of Bahrain. It states that your coaching method, plans, notes, messages and files stay yours, and that Arabian Method will not sell, give, publish or reuse them, or use them to train AI. You can download a signed copy at any time.", "قبل أن تبدأ توقّع أنت والدكتور صقر بن سلمان آل خليفة اتفاقية رسمية وفق قوانين مملكة البحرين، تنص على أن منهجك التدريبي وخططك وملاحظاتك ورسائلك وملفاتك تبقى ملكك، وأن المنهج العربي لن يبيعها أو يعطيها لأحد أو ينشرها أو يعيد استخدامها أو يستخدمها في تدريب الذكاء الاصطناعي. وتستطيع تنزيل نسخة موقعة في أي وقت.")}));
  var agd = el("details",{cls:"about"}); agd.appendChild(el("summary",{text:L("Read the agreement", "اقرأ الاتفاقية")})); agd.appendChild(agreementBody()); ag.appendChild(agd);
  ag.appendChild(field(L("Your full legal name, as your signature", "اسمك القانوني الكامل، بمثابة توقيعك"), sigName));
  ag.appendChild(el("label",{cls:"check"},[sigBox, el("span",{text:L("I have read the Coach Data and Coaching Method Protection Agreement and I sign it electronically.", "قرأت اتفاقية حماية بيانات المدرب ومنهجه التدريبي وأوقّعها إلكترونيا.")})]));
  f.appendChild(ag);
  var sub = el("button",{cls:"btn", type:"submit", text: row.user_id ? L("Save", "احفظ") : L("Send my coach application", "أرسل طلبي كمدرب")});
  f.appendChild(sub); f.appendChild(out);
  f.addEventListener("submit", async function(e){
    e.preventDefault(); out.innerHTML = "";
    var pick = function(fs){ return Array.prototype.filter.call(fs.querySelectorAll("input"), function(c){ return c.checked; }).map(function(c){ return c.value; }); };
    if(name.value.trim().length < 2) return msg(out, L("Please write your name.", "يرجى كتابة اسمك."), true);
    if(qual.value.trim().length < 2) return msg(out, L("Please write your qualification.", "يرجى كتابة مؤهلك."), true);
    if(amt.value.trim() && !/^\d+(\.\d{1,2})?$/.test(amt.value.trim())) return msg(out, L("Please write the price as a number, such as 40.", "يرجى كتابة السعر رقما، مثل 40."), true);
    if(!terms.checked) return msg(out, L("Please accept the coach terms.", "يرجى قبول شروط المدربين."), true);
    var file = cert.files && cert.files[0], certPath = null;
    var igv = ig.value.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[\/?#].*$/, "").replace(/^@/, "");
    if(igv && !/^[A-Za-z0-9._]{1,30}$/.test(igv)) return msg(out, L("Please write your Instagram name as it appears after the @, such as coach.sara.", "يرجى كتابة اسمك في إنستغرام كما يظهر بعد @، مثل coach.sara."), true);
    if(sigName.value.trim().length < 3 || !sigBox.checked) return msg(out, L("Please write your full legal name and tick the box to sign the protection agreement.", "يرجى كتابة اسمك القانوني الكامل ووضع علامة في المربع لتوقيع اتفاقية الحماية."), true);
    var agSha = await agreementHash();
    if(file){
      var okType = /\.(pdf|jpe?g|png)$/i.test(file.name);
      if(!okType) return msg(out, L("Please choose a PDF, JPEG or PNG file.", "يرجى اختيار ملف PDF أو JPEG أو PNG."), true);
      if(file.size > 5 * 1024 * 1024) return msg(out, L("That file is over 5 MB. Please choose a smaller one.", "حجم هذا الملف أكبر من ٥ ميغابايت. يرجى اختيار ملف أصغر."), true);
    }
    sub.disabled = true;
    if(file){
      var ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [,"pdf"])[1].toLowerCase().replace("jpeg","jpg");
      certPath = STATE.user.id + "/certificate-" + Date.now() + "." + ext;
      var up = await sb.storage.from("coach-docs").upload(certPath, file, { contentType: file.type || (ext === "pdf" ? "application/pdf" : "image/" + (ext === "jpg" ? "jpeg" : ext)), upsert: false });
      if(up.error){ sub.disabled = false; return msg(out, L("The certificate could not be uploaded. Please try again.", "تعذر رفع الشهادة. يرجى المحاولة مرة أخرى."), true); }
    }
    var r = await rpc("coach_apply", { p: { display_name:name.value.trim(), qualification:qual.value.trim(), qualification_note:qnote.value.trim(), years:yrs.value.trim(),
      bio_en:bioE.value.trim(), bio_ar:bioA.value.trim(), sports:pick(sp), languages:pick(lg), price_amount:amt.value.trim(), price_currency:cur.value,
      price_show:show.checked, listed:listed.checked, terms_version:CM_TERMS, cert_path:certPath, instagram:igv,
      contract_version:(window.COACH_AGREEMENT || {}).version, contract_name:sigName.value.trim(), contract_sha256:agSha } });
    sub.disabled = false;
    if(r.error) return msg(out, errText(r.error), true);
    CM.loadedFor = null; await loadMe();
    msg(out, row.user_id ? L("Saved.", "تم الحفظ.") : L("Thank you. The team will check your qualification and email you.", "شكرا لك. سيتحقق الفريق من مؤهلك ويراسلك بالبريد."));
    if(done) done();
  });
  return f;
}
function renderJoin(){
  var v = $("v-coaches"); if(!v) return;
  var box = $("cmJoin");
  if(!box){ box = el("div",{id:"cmJoin", cls:"ck-wrap", style:"padding-top:8px"}); var body = v.querySelector(".shellbody"); body.insertBefore(box, body.firstChild); }
  var eb = v.querySelector(".eyebrow"), h2 = v.querySelector("h2"), lead = v.querySelector(".lead");
  if(h2) { h2.textContent = L("Join Arabian Method as a coach", "انضم إلى المنهج العربي مدربا"); }
  if(lead) lead.textContent = L("Coach your own athletes with their plans, workouts and safety rules in one place. Your athletes confirm you before you see anything of theirs.", "درّب رياضييك وخططهم وتمارينهم وقواعد السلامة في مكان واحد. يؤكدك رياضيوك قبل أن ترى أي شيء من بياناتهم.");
  box.innerHTML = "";
  if(!STATE.user){
    var c = el("div",{cls:"cmcard"});
    c.appendChild(el("h3",{text:L("How it works", "كيف يعمل")}));
    c.appendChild(el("ol",{cls:"cmlist"}, [L("Create a free account and confirm your email.", "أنشئ حسابا مجانيا وأكد بريدك."), L("Fill in the short coach form with your qualification.", "املأ نموذج المدرب القصير مع مؤهلك."), L("The team checks it, then your invitation link and your place in the directory open.", "يتحقق الفريق منه، ثم يعمل رابط دعوتك ويظهر اسمك في الدليل."), L("Your athletes confirm you, and you see and adjust their weeks.", "يؤكدك رياضيوك، فترى أسابيعهم وتعدلها.")].map(function(x){ return el("li",{text:x}); })));
    var a = el("div",{cls:"acts", style:"display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"});
    a.appendChild(btn(L("Create my coach account", "أنشئ حسابي كمدرب"), "btn", function(){ try{ localStorage.setItem("am-role", "coach"); }catch(e){} go("register"); window.scrollTo(0,0); }));
    a.appendChild(btn(L("I already have an account", "لدي حساب بالفعل"), "btn ghost", function(){ try{ localStorage.setItem("am-role", "coach"); }catch(e){} go("signin"); window.scrollTo(0,0); }));
    c.appendChild(a); box.appendChild(c); return;
  }
  if(CM.me && CM.me.status === "approved"){
    var ok1 = el("div",{cls:"cmcard"},[el("h3",{text:L("You are a checked coach", "أنت مدرب تم التحقق منه")}), el("p",{text:L("Your coach area holds your athletes, your invitation link and your profile.", "تضم منطقة المدرب رياضييك ورابط دعوتك وملفك.")})]);
    ok1.appendChild(el("a",{cls:"btn", href:"#studio", "data-go":"studio", text:L("Open my coach area", "افتح منطقة المدرب")})); box.appendChild(ok1); return;
  }
  if(CM.me && CM.me.status === "pending"){
    box.appendChild(el("div",{cls:"cmcard"},[el("h3",{text:L("Your application is with the team", "طلبك لدى الفريق")}), el("p",{text:L("We check every coach before athletes can find them or join through their link, and we email you when it is done. You can change your details below while you wait.", "نتحقق من كل مدرب قبل أن يجده الرياضيون أو ينضموا عبر رابطه، ونراسلك عند الانتهاء. يمكنك تعديل بياناتك أدناه أثناء الانتظار.")})]));
    box.appendChild(coachForm(CM.me, function(){})); return;
  }
  if(CM.me && (CM.me.status === "refused" || CM.me.status === "closed")){
    box.appendChild(el("div",{cls:"cmcard"},[el("p",{text:L("Your coach account is not active. Please write to contact@arabianmethod.com if you think this is a mistake.", "حسابك كمدرب غير مفعل. يرجى مراسلة contact@arabianmethod.com إن رأيت أن ذلك خطأ.")})])); return;
  }
  box.appendChild(el("h3",{text:L("Your coach application", "طلبك كمدرب")}));
  box.appendChild(coachForm(null, function(){ renderJoin(); }));
}

/* ---------- the coach area (#studio) ---------- */
function studioHead(){
  $("cmEyebrow").textContent = L("Coach area", "منطقة المدرب");
  $("cmH").textContent = CM.me ? CM.me.display_name : L("Coach area", "منطقة المدرب");
  $("cmLead").textContent = CM.me && CM.me.status === "approved" ? L("Your athletes, their weeks and your messages. Every change still passes the Arabian Method safety rules.", "رياضيوك وأسابيعهم ورسائلك. كل تغيير يمر على قواعد السلامة في المنهج العربي.") : L("Your application is with the team.", "طلبك لدى الفريق.");
}
function exportCard(){
  var k = el("div",{cls:"cmcard"});
  k.appendChild(el("h4",{cls:"cmh", text:L("Your coaching records", "سجلات تدريبك")}));
  k.appendChild(el("p",{cls:"note", text:L("Download your own coaching work at any time and keep it, also after you leave: your profile and method, the athletes you coached (first name and dates), the sessions you changed with your notes, the messages you sent and the files you added. Your athletes' workouts, health details and their own messages belong to them and are not included.", "نزّل عملك التدريبي متى شئت واحتفظ به، حتى بعد أن تغادر: ملفك ومنهجك، والرياضيون الذين دربتهم (الاسم الأول والتواريخ)، والحصص التي غيرتها مع ملاحظاتك، والرسائل التي أرسلتها، والملفات التي أضفتها. أما تمارين رياضييك وبياناتهم الصحية ورسائلهم هم فهي ملك لهم ولا تدخل في الملف.")}));
  var out = el("div");
  k.appendChild(btn(L("Download my coaching records", "نزّل سجلات تدريبي"), "btn ghost", async function(){
    out.innerHTML = "";
    var r = await sb.rpc("coach_export");
    if(r.error) return msg(out, errText(r.error), true);
    var blob = new Blob([JSON.stringify(r.data, null, 2)], {type:"application/json"});
    var a = el("a",{ href:URL.createObjectURL(blob), download:"arabianmethod-coach-records-" + todayStr() + ".json" }); document.body.appendChild(a); a.click(); a.remove();
    msg(out, L("Downloaded.", "تم التنزيل."));
  }));
  k.appendChild(btn(L("Download my signed protection agreement", "نزّل اتفاقية الحماية الموقعة"), "btn ghost", async function(){
    out.innerHTML = "";
    var r = await sb.from("coach_contracts").select("version,signed_name,signed_email,signed_at,text_sha256").eq("coach_id", STATE.user.id).order("signed_at", { ascending:false }).limit(1);
    if(r.error || !(r.data || []).length) return msg(out, L("No signed agreement was found for your account.", "لم نجد اتفاقية موقعة لحسابك."), true);
    agreementPrint(r.data[0]);
  }));
  k.appendChild(out);
  return k;
}
async function renderStudio(){
  var body = $("cmBody"); if(!body) return;
  studioHead(); body.innerHTML = "";
  if(!CM.me){ body.appendChild(el("div",{cls:"cmcard"},[el("p",{text:L("This area is for coaches. You can apply on the coach page.", "هذه المنطقة للمدربين. يمكنك التقديم من صفحة المدربين.")}), el("a",{cls:"btn", href:"#coaches", "data-go":"coaches", text:L("Join as a coach", "انضم مدربا")})])); return; }
  if(CM.me.status !== "approved"){ renderJoinInto(body); if(CM.me.status === "closed" || CM.me.status === "refused") body.appendChild(exportCard()); return; }
  var tabs = el("nav",{cls:"cmtabs", "aria-label":L("Coach area sections", "أقسام منطقة المدرب")});
  [["athletes", L("Athletes", "الرياضيون")], ["insights", L("Insights", "الرؤى")], ["group", L("Group session", "حصة جماعية")], ["method", L("Your method", "منهجك")], ["invite", L("Invite and requests", "الدعوات والطلبات")], ["profile", L("Profile and pricing", "الملف والسعر")]].forEach(function(t1){
    var b = btn(t1[1], "", function(){ CM.tab = t1[0]; CM.ath = null; renderStudio(); });
    if(CM.tab === t1[0]) b.setAttribute("aria-current", "page"); tabs.appendChild(b);
  });
  body.appendChild(tabs);
  var pane = el("div"); body.appendChild(pane);
  if(CM.tab === "athletes") return CM.ath ? athleteView(pane) : athleteList(pane);
  if(CM.tab === "invite") return invitePane(pane);
  if(CM.tab === "profile"){ pane.appendChild(coachForm(CM.me, function(){ studioHead(); })); pane.appendChild(exportCard()); return; }
  if(CM.tab === "insights") return insightsPane(pane);
  if(CM.tab === "group") return groupPane(pane);
  if(CM.tab === "method") return methodPane(pane);
}
function renderJoinInto(body){ body.appendChild(el("div",{cls:"cmcard"},[el("p",{text:L("We check every coach before athletes can find them or join through their link, and we email you when it is done.", "نتحقق من كل مدرب قبل أن يجده الرياضيون أو ينضموا عبر رابطه، ونراسلك عند الانتهاء.")}), el("a",{cls:"btn ghost", href:"#coaches", "data-go":"coaches", text:L("See or change my application", "اعرض طلبي أو عدّله")})])); }
async function athleteList(pane){
  var r = await rpc("coach_athletes");
  if(r.error){ msg(pane, errText(r.error), true); return; }
  var list = r.data || [];
  if(!list.length){
    pane.appendChild(el("div",{cls:"cmcard"},[el("h3",{text:L("No athletes yet", "لا رياضيين بعد")}), el("p",{text:L("Send your invitation link to the athletes you coach. Each one confirms you before you see their week.", "أرسل رابط دعوتك إلى الرياضيين الذين تدربهم. يؤكدك كل واحد قبل أن ترى أسبوعه.")}), btn(L("Get my invitation link", "احصل على رابط دعوتي"), "btn", function(){ CM.tab = "invite"; renderStudio(); })]));
    return;
  }
  var c = el("div",{cls:"cmcard"}); c.appendChild(el("h3",{text:L("Your athletes", "رياضيوك")}));
  list.forEach(function(a){
    var row = el("div",{cls:"cmrow"});
    var g = el("div",{cls:"grow"}); var nm = el("div",{style:"font-weight:600"}); nm.appendChild(iso(a.first_name)); if(a.unread > 0) nm.appendChild(el("span",{cls:"cmchip coach", text:L(a.unread + " new", a.unread + " جديدة")})); g.appendChild(nm);
    var line = [a.race_name ? a.race_name : "", a.race_date ? fmtDate(a.race_date) : "", distWord(a.race_distance)].filter(Boolean).join(sep());
    g.appendChild(el("div",{cls:"note", dir:"auto", text:line}));
    g.appendChild(el("div",{cls:"note", text:L("This week: ", "هذا الأسبوع: ") + hm(+a.week_minutes || 0) + L(" planned, ", " مخططة، ") + (a.week_done || 0) + L(" sessions done", " حصص منجزة")}));
    row.appendChild(g);
    row.appendChild(btn(L("Open", "افتح"), "btn small", function(){ CM.ath = a; CM.weekOff = 0; renderStudio(); window.scrollTo(0,0); }));
    c.appendChild(row);
  });
  pane.appendChild(c);
}
async function athleteView(pane){
  var a = CM.ath;
  var top = el("div",{style:"display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px"});
  top.appendChild(btn(L("Back to my athletes", "عودة إلى رياضيي"), "btn ghost small", function(){ CM.ath = null; renderStudio(); }));
  pane.appendChild(top);
  var h = el("h3",{}); h.appendChild(iso(a.first_name)); pane.appendChild(h);
  pane.appendChild(el("p",{cls:"note", dir:"auto", text:[a.race_name, a.race_date ? fmtDate(a.race_date) : "", distWord(a.race_distance)].filter(Boolean).join(sep())}));
  // the week, Sunday to Saturday like My week
  var from = addDays(sundayOfBH(todayBH()), 7 * CM.weekOff);
  var wk = el("div",{cls:"cmcard"}); pane.appendChild(wk);
  var nav = el("div",{style:"display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px"});
  nav.appendChild(btn(L("Previous week", "الأسبوع السابق"), "btn ghost small", function(){ if(CM.weekOff > -4){ CM.weekOff--; renderStudio(); } }));
  nav.appendChild(el("b",{text: CM.weekOff === 0 ? L("This week", "هذا الأسبوع") : CM.weekOff === 1 ? L("Next week", "الأسبوع القادم") : CM.weekOff === -1 ? L("Last week", "الأسبوع الماضي") : dayName(from)}));
  nav.appendChild(btn(L("Next week", "الأسبوع القادم"), "btn ghost small", function(){ if(CM.weekOff < 1){ CM.weekOff++; renderStudio(); } }));
  wk.appendChild(nav);
  var r = await rpc("coach_week", { p_athlete:a.athlete_id, p_from:from });
  if(r.error){ msg(wk, errText(r.error), true); return; }
  var rows = r.data || [], today = todayBH();
  if(!rows.length) wk.appendChild(el("p",{cls:"note", text:L("No plan reaches this week yet. A new week arrives each week.", "لا تصل أي خطة إلى هذا الأسبوع بعد. يصل أسبوع جديد كل أسبوع.")}));
  var plans = {}; rows.forEach(function(s){ plans[s.plan_id] = s; });
  Object.keys(plans).forEach(function(pid){ var s = plans[pid];
    var ws = s.week_start, we = addDays(ws, 6); // the coach's limit is checked on the seven days of the week (coach_plan_cap)
    wk.appendChild(el("div",{cls:"cmtotal", text: L("Plan week " + dayName(ws) + " to " + dayName(we) + ": ", "أسبوع الخطة من " + dayName(ws) + " إلى " + dayName(we) + ": ") + hm(+s.plan_total) + L(" planned. The most it can rise to is ", " مخططة. وأقصى ما يمكن أن يصل إليه ") + hm(+s.plan_cap) + L(" (rule 1.2, 10 percent above the week before).", " (القاعدة ١٫٢، ١٠٪ فوق الأسبوع السابق).") + (s.phase ? L(" Phase: ", " المرحلة: ") + phaseWord(s.phase) + "." : "")}));
  });
  rows.forEach(function(s){
    var d = el("div",{cls:"cmsess"});
    var t1 = el("div",{cls:"t"}); t1.appendChild(document.createTextNode(dayName(s.day) + ": " + (LANG === "ar" ? s.title_ar : s.title_en)));
    if(s.done) t1.appendChild(el("span",{cls:"cmchip ok", text:L("Done", "تم")}));
    if(s.coach_edited_at) t1.appendChild(el("span",{cls:"cmchip coach", text:L("Changed by you", "غيّرتها أنت")}));
    d.appendChild(t1);
    d.appendChild(el("div",{cls:"meta", text: sportWord(s.sport) + (s.sport === "rest" ? "" : sep() + hm(s.minutes) + (s.orig_minutes && s.orig_minutes !== s.minutes ? L(" (planned " + hm(s.orig_minutes) + ")", " (كانت " + hm(s.orig_minutes) + ")") : ""))}));
    var editable = s.sport !== "rest" && s.day >= today && !s.done;
    if(s.coach_note && !editable) d.appendChild(el("div",{cls:"cmfrom", dir:"auto", text:s.coach_note}));
    if(editable){
      var val = s.minutes, out = el("output",{text:hm(val)});
      var minus = el("button",{type:"button", "aria-label":L("5 minutes less", "أقل بخمس دقائق"), text:"−"}), plus = el("button",{type:"button", "aria-label":L("5 minutes more", "أكثر بخمس دقائق"), text:"+"});
      minus.addEventListener("click", function(){ val = Math.max(10, val - 5); out.textContent = hm(val); });
      plus.addEventListener("click", function(){ val = Math.min(360, val + 5); out.textContent = hm(val); });
      var note = el("input",{cls:"in", maxlength:"300", placeholder:L("A note for the athlete (optional)", "ملاحظة للرياضي (اختيارية)"), "aria-label":L("A note for the athlete", "ملاحظة للرياضي")}); note.value = s.coach_note || "";
      var res = el("div");
      var save = btn(L("Save change", "احفظ التغيير"), "btn small", async function(){
        res.innerHTML = ""; save.disabled = true;
        var e2 = await rpc("coach_edit_session", { p_session:s.id, p_minutes:val, p_note:note.value });
        save.disabled = false;
        if(e2.error) return msg(res, errText(e2.error), true);
        msg(res, L("Saved. The athlete sees it on My week, marked From your coach, and it goes to their watch with the next send.", "تم الحفظ. يراها الرياضي في أسبوعي بعلامة من مدربك، وتصل إلى ساعته مع الإرسال التالي."));
        setTimeout(renderStudio, 1400);
      });
      var ed = el("div",{cls:"edit"},[el("div",{cls:"cmstep"},[minus, out, plus]), note, save]);
      d.appendChild(ed); d.appendChild(res);
    }
    wk.appendChild(d);
  });
  await seasonCard(pane, a);
  await filesCard(pane, a);
  // completed workouts
  var wc = el("div",{cls:"cmcard"},[el("h3",{text:L("Completed workouts, last 14 days", "التمارين المنجزة، آخر ١٤ يوما")})]); pane.appendChild(wc);
  var w = await rpc("coach_workouts", { p_athlete:a.athlete_id, p_days:14 });
  if(w.error) msg(wc, errText(w.error), true);
  else if(!(w.data || []).length) wc.appendChild(el("p",{cls:"note", text:L("No workouts from a watch in the last 14 days.", "لا تمارين من ساعة في آخر ١٤ يوما.")}));
  else (w.data || []).forEach(function(x){ wc.appendChild(el("div",{cls:"cmrow"},[el("div",{cls:"grow"},[el("b",{text:sportWord(x.sport) + sep() + dmy(x.started_at)}), el("div",{cls:"note", text: hm(x.duration_s / 60) + (x.distance_m ? sep() + (x.distance_m / 1000).toFixed(1) + L(" km", " كم") : "") + (x.avg_hr ? sep() + x.avg_hr + L(" bpm average", " نبضة في المتوسط") : "")})])])); });
  // messages
  var mc = el("div",{cls:"cmcard"},[el("h3",{text:L("Messages", "الرسائل")})]); pane.appendChild(mc);
  await thread(mc, a.link_id, "coach");
  var end = el("div",{cls:"cmcard"},[el("h3",{text:L("End coaching", "إنهاء التدريب")}), el("p",{cls:"note", text:L("You stop seeing this athlete's week and workouts at once. Their plan carries on as before.", "تتوقف فورا عن رؤية أسبوع هذا الرياضي وتمارينه. وتستمر خطته كما كانت.")})]);
  var endBox = el("div"); end.appendChild(endBox);
  end.appendChild(btn(L("End coaching this athlete", "أنهِ تدريب هذا الرياضي"), "btn ghost small", function(){ confirmBox(endBox, L("End coaching " + a.first_name + "?", "إنهاء تدريب " + a.first_name + "؟"), async function(){ var e3 = await rpc("coach_end", { p_link:a.link_id }); if(e3.error) return msg(endBox, errText(e3.error), true); CM.ath = null; renderStudio(); }); }));
  pane.appendChild(end);
}
function confirmBox(box, q, yes){
  box.innerHTML = ""; var w = el("div",{cls:"cmtotal", role:"alertdialog"},[el("p",{text:q, style:"margin:0 0 10px"})]);
  w.appendChild(btn(L("Yes", "نعم"), "btn small", yes)); w.appendChild(document.createTextNode(" "));
  w.appendChild(btn(L("No, keep it", "لا، أبقِه"), "btn ghost small", function(){ box.innerHTML = ""; }));
  box.appendChild(w);
}
async function thread(box, linkId, me){
  var list = el("div",{cls:"cmthread", "aria-live":"polite"}); box.appendChild(list);
  async function load(){
    var r = await rpc("coach_dm_thread", { p_link:linkId });
    list.innerHTML = "";
    if(r.error){ msg(list, errText(r.error), true); return; }
    var rows = (r.data || []).slice().reverse();
    if(!rows.length) list.appendChild(el("p",{cls:"note", text:L("No messages yet.", "لا رسائل بعد.")}));
    rows.forEach(function(m){ var b = el("div",{cls:"b" + (m.sender === me ? " me" : ""), dir:"auto"}); b.appendChild(document.createTextNode(m.body)); b.appendChild(el("small",{text:(m.sender === "coach" ? m.coach_name : L("Athlete", "الرياضي")) + sep() + dmy(m.created_at)})); list.appendChild(b); });
  }
  await load();
  var ta = el("textarea",{cls:"in", rows:"2", maxlength:"2000", "aria-label":L("Write a message", "اكتب رسالة"), placeholder:L("Write a message", "اكتب رسالة"), dir:"auto"});
  var out = el("div");
  if(me === "coach") draftBox(box, linkId, ta);
  var send = btn(L("Send", "أرسل"), "btn", async function(){
    out.innerHTML = ""; if(!ta.value.trim()) return;
    send.disabled = true; var r = await rpc("coach_dm_send", { p_link:linkId, p_body:ta.value }); send.disabled = false;
    if(r.error) return msg(out, errText(r.error), true);
    ta.value = ""; await load();
  });
  box.appendChild(el("div",{cls:"cmsend"},[ta, send])); box.appendChild(out);
}
async function invitePane(pane){
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("Your invitation link", "رابط دعوتك")}), el("p",{cls:"note", text:L("Send it to the athletes you coach. Each one signs in, reads what you will see, and confirms you. Nothing of theirs reaches you before that.", "أرسله إلى الرياضيين الذين تدربهم. يسجل كل واحد دخوله ويقرأ ما ستراه ثم يؤكدك. لا يصلك شيء من بياناته قبل ذلك.")})]);
  pane.appendChild(c);
  var r = await rpc("coach_invite_code", { p_reset:false });
  if(r.error){ msg(c, errText(r.error), true); return; }
  var link = SITE + "?coach=" + r.data + "#profile";
  c.appendChild(el("p",{cls:"cmlink", dir:"ltr", text:link}));
  var out = el("div");
  var acts = el("div",{style:"display:flex;gap:10px;flex-wrap:wrap"});
  acts.appendChild(btn(L("Copy link", "انسخ الرابط"), "btn small", function(){ out.innerHTML = ""; try{ navigator.clipboard.writeText(link).then(function(){ msg(out, L("Link copied.", "تم نسخ الرابط.")); }, function(){ msg(out, L("Select the link above and copy it.", "حدد الرابط أعلاه وانسخه.")); }); }catch(e){ msg(out, L("Select the link above and copy it.", "حدد الرابط أعلاه وانسخه.")); } }));
  acts.appendChild(el("a",{cls:"btn ghost small", href:"https://wa.me/?text=" + encodeURIComponent(L("Please join me on Arabian Method: ", "انضم إليّ في المنهج العربي: ") + link), target:"_blank", rel:"noopener", text:L("Share on WhatsApp", "شارك عبر واتساب")}));
  acts.appendChild(btn(L("Make a new link", "أنشئ رابطا جديدا"), "btn ghost small", function(){ confirmBox(out, L("The old link stops working. Make a new one?", "سيتوقف الرابط القديم عن العمل. هل تنشئ رابطا جديدا؟"), async function(){ var r2 = await rpc("coach_invite_code", { p_reset:true }); if(r2.error) return msg(out, errText(r2.error), true); renderStudio(); }); }));
  c.appendChild(acts); c.appendChild(out);
  var rq = el("div",{cls:"cmcard"},[el("h3",{text:L("Requests from the directory", "طلبات من الدليل")}), el("p",{cls:"note", text:L("An athlete who asks you shares nothing until you accept. Each request waits 7 days.", "لا يشاركك الرياضي الذي يطلبك شيئا حتى تقبل. ينتظر كل طلب ٧ أيام.")})]);
  pane.appendChild(rq);
  var q = await rpc("coach_requests");
  if(q.error){ msg(rq, errText(q.error), true); return; }
  if(!(q.data || []).length) rq.appendChild(el("p",{cls:"note", text:L("No requests waiting.", "لا طلبات تنتظر.")}));
  (q.data || []).forEach(function(x){
    var left = Math.max(0, Math.ceil((new Date(x.expires_at) - Date.now()) / 86400000));
    var row = el("div",{cls:"cmrow"}); var g = el("div",{cls:"grow"}); var n = el("b"); n.appendChild(iso(x.first_name)); g.appendChild(n);
    g.appendChild(el("div",{cls:"note", dir:"auto", text:[x.race_name, x.race_date ? fmtDate(x.race_date) : "", distWord(x.race_distance)].filter(Boolean).join(sep())}));
    if(x.note) g.appendChild(el("div",{cls:"cmfrom", dir:"auto", text:x.note}));
    g.appendChild(el("div",{cls:"note", text:L(left + " days left to answer", "باقي " + left + " أيام للرد")}));
    row.appendChild(g);
    var o2 = el("div");
    row.appendChild(el("div",{style:"display:flex;gap:8px"},[btn(L("Accept", "اقبل"), "btn small", async function(){ var r3 = await rpc("coach_respond", { p_link:x.link_id, p_accept:true }); if(r3.error) return msg(o2, errText(r3.error), true); renderStudio(); }), btn(L("Decline", "اعتذر"), "btn ghost small", async function(){ var r4 = await rpc("coach_respond", { p_link:x.link_id, p_accept:false }); if(r4.error) return msg(o2, errText(r4.error), true); renderStudio(); })]));
    row.appendChild(o2); rq.appendChild(row);
  });
}
/* ---------- coach area part 2 (21 December 2026): method, group session, insights, season, history and lab results, drafts, Friday brief ---------- */
async function aiCall(body){
  try{
    var r = await callFn("coach-ai", body);
    var j = null; try{ j = await r.json(); }catch(e){}
    if(r && r.ok && j) return j;
    return { error: (j && j.error) || "failed" };
  }catch(e){ return { error:"failed" }; }
}
function aiErr(code){
  return { too_short:L("Please paste a little more, so there is enough to read.", "يرجى لصق قدر أكبر قليلا ليكون هناك ما يكفي للقراءة."),
    too_many:L("That is the limit of help for today. Please try again tomorrow.", "هذا هو حد المساعدة لليوم. يرجى المحاولة غدا."),
    busy:L("The helper is busy this month. Please write it yourself for now.", "المساعد مشغول هذا الشهر. يرجى كتابتها بنفسك حاليا.") }[code] ||
    L("The helper could not answer just now. Please try again.", "تعذر على المساعد الرد الآن. يرجى المحاولة مرة أخرى.");
}
function readText(file){ return new Promise(function(res){ var fr = new FileReader(); fr.onload = function(){ res(String(fr.result || "")); }; fr.onerror = function(){ res(""); }; fr.readAsText(file); }); }
var TEXTY = /\.(csv|txt|json|tcx|gpx|xml|md)$/i;
async function uploadDoc(file, kind){
  var ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [,"bin"])[1].toLowerCase();
  var path = STATE.user.id + "/" + kind + "-" + Date.now() + "." + ext;
  var ct = { pdf:"application/pdf", jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", csv:"text/csv", txt:"text/plain", json:"application/json", gpx:"application/xml", tcx:"application/xml", xml:"application/xml" }[ext] || "application/pdf";
  var up = await sb.storage.from("coach-docs").upload(path, file, { contentType: ct, upsert:false });
  return up.error ? null : path;
}
function fileOk(file, out){
  if(!/\.(pdf|jpe?g|png|csv|txt|json|tcx|gpx|xml)$/i.test(file.name)){ msg(out, L("Please choose a PDF, image, CSV, TXT, JSON, TCX or GPX file.", "يرجى اختيار ملف PDF أو صورة أو CSV أو TXT أو JSON أو TCX أو GPX."), true); return false; }
  if(file.size > 5 * 1024 * 1024){ msg(out, L("That file is over 5 MB. Please choose a smaller one.", "حجم هذا الملف أكبر من ٥ ميغابايت. يرجى اختيار ملف أصغر."), true); return false; }
  return true;
}
function statusChip(s){ var m = { pending:[L("Waiting for the athlete", "بانتظار الرياضي"), " wait"], accepted:[L("Accepted, used in the plan", "مقبول، يُستخدم في الخطة"), " ok"], declined:[L("Declined", "مرفوض"), ""], withdrawn:[L("Replaced", "استُبدل"), ""] }[s] || [s, ""]; return el("span",{cls:"cmchip" + m[1], text:m[0]}); }
function labKeys(){ return [["lt1_hr", L("First lactate threshold heart rate (bpm)", "نبض العتبة اللاكتيكية الأولى (نبضة)"), "80", "220"], ["lt2_hr", L("Second lactate threshold heart rate (bpm)", "نبض العتبة اللاكتيكية الثانية (نبضة)"), "90", "225"],
  ["lt2_pace_s_km", L("Running pace at the second threshold (m:ss a km)", "سرعة الجري عند العتبة الثانية (د:ث لكل كم)"), "", ""], ["max_hr", L("Highest heart rate (bpm)", "أعلى نبض (نبضة)"), "120", "230"],
  ["vo2max", L("VO2max (ml/kg/min)", "الحد الأقصى لاستهلاك الأكسجين (مل/كغ/د)"), "20", "95"], ["ftp_w", L("Cycling threshold power (W)", "قدرة العتبة على الدراجة (واط)"), "60", "600"]]; }
function labLine(v){
  var parts = [];
  labKeys().forEach(function(k){ if(v && v[k[0]] != null){ var x = v[k[0]]; if(k[0] === "lt2_pace_s_km") x = Math.floor(x / 60) + ":" + String(x % 60).padStart(2, "0"); parts.push(k[1].replace(/ \(.*\)$/, "") + ": " + x); } });
  if(v && v.test_day) parts.push(L("tested ", "تاريخ الفحص ") + fmtDate(v.test_day));
  return parts.join(sep());
}

/* the athlete's season, history and lab results, inside the athlete view */
async function seasonCard(pane, a){
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("Season", "الموسم")}), el("p",{cls:"note", text:L("The athlete's races and the coming Ramadan, so you can see the whole season. The athlete changes races on Training settings.", "سباقات الرياضي ورمضان القادم، لترى الموسم كله. يغيّر الرياضي سباقاته من إعدادات التدريب.")})]);
  pane.appendChild(c);
  var r = await rpc("coach_season", { p_athlete:a.athlete_id });
  if(r.error){ msg(c, errText(r.error), true); return; }
  var rows = r.data || [], t = todayBH();
  if(!rows.length){ c.appendChild(el("p",{cls:"note", text:L("No races entered yet.", "لا سباقات مدخلة بعد.")})); return; }
  rows.forEach(function(x){
    var past = (x.ends || x.day) < t;
    var g = el("div",{cls:"grow"});
    if(x.kind === "ramadan"){
      g.appendChild(el("b",{text:L("Ramadan", "رمضان")}));
      g.appendChild(el("div",{cls:"note", text:fmtDate(x.day) + L(" to ", " إلى ") + fmtDate(x.ends) + sep() + L("plans move hard sessions to after iftar and shorten them", "تنقل الخطط الحصص الصعبة إلى ما بعد الإفطار وتقصّرها")}));
    } else {
      var b = el("b"); b.appendChild(iso(x.name || distWord(x.distance))); b.appendChild(el("span",{cls:"cmchip" + (x.kind === "target" ? " coach" : ""), text: x.kind === "target" ? L("Target race", "السباق المستهدف") : (x.role === "A" ? L("A race", "سباق رئيسي") : L("Other race", "سباق آخر"))})); g.appendChild(b);
      var wk = x.day >= t ? Math.ceil((new Date(x.day) - new Date(t)) / (7 * 86400000)) : null;
      g.appendChild(el("div",{cls:"note", text:fmtDate(x.day) + sep() + distWord(x.distance) + (wk != null ? sep() + L("in " + wk + " weeks", "بعد " + wk + " أسابيع") : sep() + L("done", "انتهى"))}));
    }
    var row = el("div",{cls:"cmrow"},[g]); if(past) row.style.opacity = ".6"; c.appendChild(row);
  });
}
async function filesCard(pane, a){
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("History and lab results", "السجل ونتائج المختبر")}),
    el("p",{cls:"note", text:L("What you add here reaches the athlete's plan only after the athlete accepts it on their Profile page.", "لا يصل ما تضيفه هنا إلى خطة الرياضي إلا بعد أن يقبله الرياضي في صفحة ملفه.")})]);
  pane.appendChild(c);
  var list = el("div"); c.appendChild(list);
  async function load(){
    list.innerHTML = "";
    var r = await rpc("coach_files_list", { p_athlete:a.athlete_id });
    if(r.error){ msg(list, errText(r.error), true); return; }
    if(!(r.data || []).length) list.appendChild(el("p",{cls:"note", text:L("Nothing added yet.", "لم يُضف شيء بعد.")}));
    (r.data || []).forEach(function(f){
      var g = el("div",{cls:"grow"}); var b = el("b",{text: f.kind === "lab" ? L("Lab results", "نتائج المختبر") : L("Training history", "سجل التدريب")}); b.appendChild(statusChip(f.status)); g.appendChild(b);
      if(f.file_name) g.appendChild(el("div",{cls:"note", dir:"auto", text:f.file_name}));
      g.appendChild(el("div",{cls:"note", dir:"auto", text: f.kind === "lab" ? labLine(f.vals) + (f.summary ? sep() + f.summary : "") : (f.summary || "")}));
      list.appendChild(el("div",{cls:"cmrow"},[g]));
    });
  }
  await load();
  var acts = el("div",{style:"display:flex;gap:10px;flex-wrap:wrap;margin-top:10px"}); c.appendChild(acts);
  var formBox = el("div"); c.appendChild(formBox);
  acts.appendChild(btn(L("Add training history", "أضف سجل التدريب"), "btn small", function(){ historyForm(formBox, a, load); }));
  acts.appendChild(btn(L("Add lab results", "أضف نتائج المختبر"), "btn ghost small", function(){ labForm(formBox, a, load); }));
}
function historyForm(box, a, done){
  box.innerHTML = "";
  var f = el("div",{cls:"cmtotal", style:"margin-top:12px"});
  var file = el("input",{type:"file", accept:".csv,.txt,.json,.tcx,.gpx,.xml,.pdf,.jpg,.jpeg,.png"});
  var raw = el("textarea",{cls:"in", rows:"5", maxlength:"40000", dir:"auto", placeholder:L("Or paste the athlete's past weeks here, as text or a table", "أو الصق أسابيع الرياضي السابقة هنا، نصا أو جدولا")});
  var sum = el("textarea",{cls:"in", rows:"5", maxlength:"2000", dir:"auto"});
  var out = el("div");
  f.appendChild(field(L("A file of past training (optional)", "ملف بالتدريب السابق (اختياري)"), file, L("A CSV, text or GPX file is read here to write the summary. A PDF or photo is kept for the athlete to see; write the summary yourself.", "يُقرأ ملف CSV أو نص أو GPX هنا لكتابة الملخص. ويُحفظ ملف PDF أو الصورة ليراه الرياضي، واكتب الملخص بنفسك.")));
  f.appendChild(field(L("Past training as text (optional)", "التدريب السابق نصا (اختياري)"), raw));
  var mk = btn(L("Write a summary from this", "اكتب ملخصا من هذا"), "btn ghost small", async function(){
    out.innerHTML = ""; var text = raw.value.trim();
    var fl = file.files && file.files[0];
    if(!text && fl && TEXTY.test(fl.name)) text = (await readText(fl)).slice(0, 40000);
    if(text.length < 100) return msg(out, aiErr("too_short"), true);
    mk.disabled = true; var j = await aiCall({ kind:"history", text:text }); mk.disabled = false;
    if(j.error) return msg(out, aiErr(j.error), true);
    sum.value = j.summary; msg(out, L("Read the summary and correct it before you send it.", "اقرأ الملخص وصححه قبل أن ترسله."));
  });
  f.appendChild(el("p",{},[mk]));
  f.appendChild(field(L("Summary the plan will use", "الملخص الذي ستستخدمه الخطة"), sum, L("Weekly hours or distance per sport, the biggest weeks, the longest sessions and past races. No health details.", "الساعات أو المسافة الأسبوعية لكل رياضة، وأكبر الأسابيع، وأطول الحصص، والسباقات السابقة. دون تفاصيل صحية.")));
  var send = btn(L("Send to the athlete to accept", "أرسله إلى الرياضي ليقبله"), "btn small", async function(){
    out.innerHTML = "";
    if(sum.value.trim().length < 20) return msg(out, L("Please write a summary of at least a sentence.", "يرجى كتابة ملخص من جملة على الأقل."), true);
    var fl = file.files && file.files[0], path = null;
    if(fl){ if(!fileOk(fl, out)) return; send.disabled = true; path = await uploadDoc(fl, "history"); if(!path){ send.disabled = false; return msg(out, L("The file could not be uploaded. Please try again.", "تعذر رفع الملف. يرجى المحاولة مرة أخرى."), true); } }
    send.disabled = true;
    var r = await rpc("coach_file_add", { p_athlete:a.athlete_id, p_kind:"history", p_name:fl ? fl.name : null, p_path:path, p_summary:sum.value.trim(), p_vals:{} });
    send.disabled = false;
    if(r.error) return msg(out, errText(r.error), true);
    box.innerHTML = ""; done();
  });
  f.appendChild(el("div",{style:"display:flex;gap:8px;flex-wrap:wrap"},[send, btn(L("Cancel", "إلغاء"), "btn ghost small", function(){ box.innerHTML = ""; })]));
  f.appendChild(out); box.appendChild(f);
}
function labForm(box, a, done){
  box.innerHTML = "";
  var f = el("div",{cls:"cmtotal", style:"margin-top:12px"}), inputs = {};
  labKeys().forEach(function(k){ var i = el("input",{cls:"in", inputmode: k[0] === "lt2_pace_s_km" ? "text" : "decimal", dir:"ltr", maxlength:"6", placeholder: k[0] === "lt2_pace_s_km" ? "4:15" : ""}); inputs[k[0]] = i; f.appendChild(field(k[1], i)); });
  var day = el("input",{cls:"in", type:"date", max:todayBH()}); f.appendChild(field(L("Date of the test", "تاريخ الفحص"), day));
  var note = el("textarea",{cls:"in", rows:"2", maxlength:"600", dir:"auto"}); f.appendChild(field(L("Your note (optional)", "ملاحظتك (اختيارية)"), note));
  var file = el("input",{type:"file", accept:".pdf,.jpg,.jpeg,.png"}); f.appendChild(field(L("The lab report (optional)", "تقرير المختبر (اختياري)"), file, L("A PDF or photo, up to 5 MB. The athlete can open it.", "ملف PDF أو صورة، حتى ٥ ميغابايت. يستطيع الرياضي فتحه.")));
  var out = el("div");
  var send = btn(L("Send to the athlete to accept", "أرسله إلى الرياضي ليقبله"), "btn small", async function(){
    out.innerHTML = ""; var v = {};
    var LK = labKeys();
    for(var i = 0; i < LK.length; i++){
      var k = LK[i], s = inputs[k[0]].value.trim(); if(!s) continue;
      if(k[0] === "lt2_pace_s_km"){ var m = /^(\d{1,2}):([0-5]\d)$/.exec(s); if(!m) return msg(out, L("Please write the pace as minutes and seconds, such as 4:15.", "يرجى كتابة السرعة دقائق وثوانيَ، مثل 4:15."), true); v[k[0]] = +m[1] * 60 + +m[2]; }
      else { if(!/^\d+(\.\d)?$/.test(s) || +s < +k[2] || +s > +k[3]) return msg(out, L("Please check: ", "يرجى التحقق من: ") + k[1], true); v[k[0]] = k[0] === "vo2max" ? +s : Math.round(+s); }
    }
    if(v.lt1_hr && v.lt2_hr && v.lt1_hr >= v.lt2_hr) return msg(out, L("The first threshold heart rate must be lower than the second.", "يجب أن يكون نبض العتبة الأولى أقل من الثانية."), true);
    var fl = file.files && file.files[0];
    if(!Object.keys(v).length && !fl) return msg(out, L("Please enter at least one result or add the report.", "يرجى إدخال نتيجة واحدة على الأقل أو إضافة التقرير."), true);
    if(day.value) v.test_day = day.value;
    var path = null;
    if(fl){ if(!/\.(pdf|jpe?g|png)$/i.test(fl.name) || !fileOk(fl, out)) return fl && !/\.(pdf|jpe?g|png)$/i.test(fl.name) ? msg(out, L("Please choose a PDF, JPEG or PNG file.", "يرجى اختيار ملف PDF أو JPEG أو PNG."), true) : null; send.disabled = true; path = await uploadDoc(fl, "lab"); if(!path){ send.disabled = false; return msg(out, L("The file could not be uploaded. Please try again.", "تعذر رفع الملف. يرجى المحاولة مرة أخرى."), true); } }
    send.disabled = true;
    var r = await rpc("coach_file_add", { p_athlete:a.athlete_id, p_kind:"lab", p_name:fl ? fl.name : null, p_path:path, p_summary:note.value.trim() || null, p_vals:v });
    send.disabled = false;
    if(r.error) return msg(out, /lab_value_out_of_range/.test(r.error.message || "") ? L("One of the values is outside the usual range. Please check it.", "إحدى القيم خارج النطاق المعتاد. يرجى التحقق منها.") : errText(r.error), true);
    box.innerHTML = ""; done();
  });
  f.appendChild(el("div",{style:"display:flex;gap:8px;flex-wrap:wrap"},[send, btn(L("Cancel", "إلغاء"), "btn ghost small", function(){ box.innerHTML = ""; })]));
  f.appendChild(out); box.appendChild(f);
}

/* drafting a message in the coach's voice, above the coach's own message box */
function draftBox(box, linkId, ta){
  var d = el("details",{cls:"about", style:"margin:6px 0"}); d.appendChild(el("summary",{text:L("Draft it in my voice", "صغها بأسلوبي")}));
  var intent = el("input",{cls:"in", maxlength:"800", dir:"auto", placeholder:L("What you want to say, in a few words", "ما تريد قوله، بكلمات قليلة"), "aria-label":L("What you want to say", "ما تريد قوله")});
  var out = el("div");
  var go1 = btn(L("Write the draft", "اكتب المسودة"), "btn ghost small", async function(){
    out.innerHTML = ""; if(intent.value.trim().length < 3) return;
    go1.disabled = true; var j = await aiCall({ kind:"draft", link_id:linkId, intent:intent.value.trim() }); go1.disabled = false;
    if(j.error) return msg(out, aiErr(j.error), true);
    ta.value = j.draft; ta.focus(); msg(out, L("The draft is in the box below. Edit it, then press Send.", "المسودة في المربع أدناه. عدّلها ثم اضغط أرسل."));
  });
  d.appendChild(el("p",{cls:"note", text:L("Written from your earlier messages to your athletes. Nothing is sent until you press Send.", "تُكتب من رسائلك السابقة إلى رياضييك. ولا يُرسل شيء حتى تضغط أرسل.")}));
  d.appendChild(el("div",{cls:"cmsend"},[intent, go1])); d.appendChild(out);
  box.appendChild(d);
}

/* your method */
async function methodPane(pane){
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("Your method", "منهجك")}),
    el("p",{cls:"note", text:L("Lines that describe how you plan a week. Once you confirm a line and switch the method on, the weekly plans of your athletes follow it. The Arabian Method safety rules always come first: the weekly rise, recovery after races, heat and the limits on hard sessions.", "أسطر تصف كيف تخطط الأسبوع. حين تؤكد سطرا وتشغّل المنهج، تتبعه الخطط الأسبوعية لرياضييك. وتأتي قواعد السلامة في المنهج العربي أولا دائما: الزيادة الأسبوعية، والتعافي بعد السباقات، والحر، وحدود الحصص الصعبة.")})]);
  pane.appendChild(c);
  var lines = (CM.me.method_lines || []).map(function(x){ return { text:x.text, confirmed:!!x.confirmed }; });
  var onBox = el("input",{type:"checkbox"}); onBox.checked = !!CM.me.method_on;
  var listBox = el("div"), out = el("div");
  function draw(){
    listBox.innerHTML = "";
    if(!lines.length) listBox.appendChild(el("p",{cls:"note", text:L("No lines yet. Write them yourself, or let the helper draft them from your past plans.", "لا أسطر بعد. اكتبها بنفسك، أو دع المساعد يصوغها من خططك السابقة.")}));
    lines.forEach(function(x, i){
      var t = el("input",{cls:"in", maxlength:"300", dir:"auto", value:x.text, "aria-label":L("Line " + (i + 1), "السطر " + (i + 1))}); t.addEventListener("input", function(){ x.text = t.value; });
      var ck = el("input",{type:"checkbox"}); ck.checked = x.confirmed; ck.addEventListener("change", function(){ x.confirmed = ck.checked; });
      var del = btn(L("Remove", "احذف"), "btn ghost small", function(){ lines.splice(i, 1); draw(); });
      listBox.appendChild(el("div",{cls:"cmrow"},[el("div",{cls:"grow"},[t]), el("label",{cls:"check", style:"margin:0"},[ck, el("span",{text:L("Confirmed", "مؤكد")})]), del]));
    });
  }
  draw(); c.appendChild(listBox);
  var acts = el("div",{style:"display:flex;gap:10px;flex-wrap:wrap;margin:10px 0"});
  acts.appendChild(btn(L("Add a line", "أضف سطرا"), "btn ghost small", function(){ if(lines.length < 20){ lines.push({ text:"", confirmed:false }); draw(); } }));
  c.appendChild(acts);
  var learn = el("details",{cls:"about"},[el("summary",{text:L("Draft the lines from my past plans", "صغ الأسطر من خططي السابقة")})]);
  var paste = el("textarea",{cls:"in", rows:"6", maxlength:"40000", dir:"auto", placeholder:L("Paste a few weeks of plans you wrote, or choose a file", "الصق بضعة أسابيع من خطط كتبتها، أو اختر ملفا")});
  var pf = el("input",{type:"file", accept:".csv,.txt,.json,.md"});
  var lo = el("div");
  var lb = btn(L("Draft the lines", "صغ الأسطر"), "btn ghost small", async function(){
    lo.innerHTML = ""; var text = paste.value.trim(); var fl = pf.files && pf.files[0];
    if(fl) text = (text + "\n" + (await readText(fl))).trim().slice(0, 40000);
    if(text.length < 200) return msg(lo, aiErr("too_short"), true);
    lb.disabled = true; var j = await aiCall({ kind:"method", text:text }); lb.disabled = false;
    if(j.error) return msg(lo, aiErr(j.error), true);
    (j.lines || []).forEach(function(t){ if(lines.length < 20) lines.push({ text:t, confirmed:false }); });
    draw(); msg(lo, L("The lines are added above, not confirmed. Read each one, correct it and tick Confirmed only if it is how you coach.", "أُضيفت الأسطر أعلاه دون تأكيد. اقرأ كل سطر وصححه، ولا تؤشر مؤكد إلا إن كان هكذا تدرّب."));
  });
  learn.appendChild(paste); learn.appendChild(field(L("Or a file", "أو ملف"), pf)); learn.appendChild(el("p",{},[lb])); learn.appendChild(lo);
  c.appendChild(learn);
  c.appendChild(el("label",{cls:"check", style:"margin-top:12px"},[onBox, el("span",{text:L("Use my confirmed lines in my athletes' weekly plans", "استخدم أسطري المؤكدة في الخطط الأسبوعية لرياضيي")})]));
  var save = btn(L("Save my method", "احفظ منهجي"), "btn", async function(){
    out.innerHTML = "";
    var clean = lines.filter(function(x){ return x.text.trim().length >= 3; }).map(function(x){ return { text:x.text.trim(), confirmed:x.confirmed }; });
    save.disabled = true; var r = await rpc("coach_method_save", { p_lines:clean, p_on:onBox.checked }); save.disabled = false;
    if(r.error) return msg(out, errText(r.error), true);
    CM.loadedFor = null; await loadMe();
    msg(out, CM.me.method_on ? L("Saved. Your athletes' next weekly plans follow your confirmed lines.", "تم الحفظ. تتبع الخطط الأسبوعية القادمة لرياضييك أسطرك المؤكدة.") : L("Saved. The method is off, so plans do not use it yet.", "تم الحفظ. المنهج متوقف، فلا تستخدمه الخطط بعد."));
  });
  c.appendChild(save); c.appendChild(out);
}

/* group session */
async function groupPane(pane){
  var r = await rpc("coach_athletes");
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("Group session", "حصة جماعية")}),
    el("p",{cls:"note", text:L("One message to several athletes. If you choose an intensity, each athlete's message ends with their own target from their own zones, so you never need their numbers.", "رسالة واحدة إلى عدة رياضيين. إن اخترت شدة، تنتهي رسالة كل رياضي بهدفه من مناطقه هو، فلا تحتاج إلى أرقامهم.")})]);
  pane.appendChild(c);
  if(r.error){ msg(c, errText(r.error), true); return; }
  var list = r.data || [];
  if(!list.length){ c.appendChild(el("p",{cls:"note", text:L("No athletes yet.", "لا رياضيين بعد.")})); return; }
  var fs = el("fieldset",{cls:"field"},[el("legend",{text:L("Who it goes to", "إلى من تُرسل")})]), boxes = [];
  list.forEach(function(a){ var ck = el("input",{type:"checkbox", value:String(a.link_id)}); ck.checked = true; boxes.push(ck); var s = el("span"); s.appendChild(iso(a.first_name)); fs.appendChild(el("label",{cls:"check"},[ck, s])); });
  c.appendChild(fs);
  var body = el("textarea",{cls:"in", rows:"4", maxlength:"1500", dir:"auto", placeholder:L("For example: Saturday 6:00 at the Bahrain Fort track. 4 x 1 km with 2 minutes easy between.", "مثال: السبت ٦:٠٠ في مضمار قلعة البحرين. ٤ × ١ كم بينها دقيقتان سهلتان.")});
  c.appendChild(field(L("The session", "الحصة"), body));
  var z = el("select",{cls:"sel"}, [["", L("No target", "بلا هدف")], ["1", L("Zone 1, very easy", "المنطقة ١، سهل جدا")], ["2", L("Zone 2, easy", "المنطقة ٢، سهل")], ["3", L("Zone 3, steady", "المنطقة ٣، ثابت")], ["4", L("Zone 4, threshold", "المنطقة ٤، العتبة")], ["5", L("Zone 5, very hard", "المنطقة ٥، قوي جدا")]].map(function(o){ return el("option",{value:o[0], text:o[1]}); }));
  c.appendChild(field(L("Each athlete's own target", "هدف كل رياضي"), z, L("Taken from the athlete's running zones. An athlete with no zones gets the effort in words.", "يؤخذ من مناطق الجري للرياضي. ومن لا مناطق له يأتيه الجهد بالكلمات.")));
  var out = el("div");
  var send = btn(L("Send to the athletes", "أرسل إلى الرياضيين"), "btn", async function(){
    out.innerHTML = "";
    var ids = boxes.filter(function(b){ return b.checked; }).map(function(b){ return +b.value; });
    if(!ids.length) return msg(out, L("Please choose at least one athlete.", "يرجى اختيار رياضي واحد على الأقل."), true);
    if(body.value.trim().length < 3) return msg(out, L("Please write the session.", "يرجى كتابة الحصة."), true);
    send.disabled = true; var q = await rpc("coach_group_send", { p_links:ids, p_body:body.value.trim(), p_zone:z.value ? +z.value : null }); send.disabled = false;
    if(q.error) return msg(out, errText(q.error), true);
    body.value = ""; msg(out, L("Sent to " + q.data + " athletes. Each sees it under Messages with their coach.", "أُرسلت إلى " + q.data + " رياضيين. يراها كل واحد في الرسائل مع مدربه."));
  });
  c.appendChild(send); c.appendChild(out);
}

/* insights and the Friday brief */
async function insightsPane(pane){
  var c = el("div",{cls:"cmcard"},[el("h3",{text:L("Your athletes, last 7 days and last 4 weeks", "رياضيوك، آخر ٧ أيام وآخر ٤ أسابيع")})]);
  pane.appendChild(c);
  var r = await rpc("coach_insights_me");
  if(r.error){ msg(c, errText(r.error), true); return; }
  var list = r.data || [], t = todayBH(), need = [];
  if(!list.length){ c.appendChild(el("p",{cls:"note", text:L("No athletes yet.", "لا رياضيين بعد.")})); }
  list.forEach(function(a){
    var pct = function(d, p){ return p > 0 ? Math.round(100 * d / p) + "%" : "-"; };
    var last = a.last_workout ? Math.round((new Date(t) - new Date(String(a.last_workout).slice(0,10))) / 86400000) : null;
    if(+a.sessions_1w >= 3 && +a.kept_1w / +a.sessions_1w < 0.5) need.push([a, L("kept " + a.kept_1w + " of " + a.sessions_1w + " sessions last week", "أنجز " + a.kept_1w + " من " + a.sessions_1w + " حصص الأسبوع الماضي")]);
    if(last != null && last >= 7) need.push([a, L("no workout recorded for " + last + " days", "لا تمرين مسجل منذ " + last + " أيام")]);
    if(+a.unread > 0) need.push([a, L(a.unread + " unread messages", a.unread + " رسائل لم تقرأها")]);
    var g = el("div",{cls:"grow"}); var n = el("b"); n.appendChild(iso(a.first_name)); g.appendChild(n);
    g.appendChild(el("div",{cls:"note", text:L("Last 7 days: ", "آخر ٧ أيام: ") + a.kept_1w + L(" of ", " من ") + a.sessions_1w + L(" sessions kept, ", " حصص منجزة، ") + hm(+a.done_1w) + L(" done of ", " منجزة من ") + hm(+a.planned_1w) + " (" + pct(+a.done_1w, +a.planned_1w) + ")"}));
    g.appendChild(el("div",{cls:"note", text:L("Last 4 weeks: ", "آخر ٤ أسابيع: ") + a.kept_4w + L(" of ", " من ") + a.sessions_4w + L(" sessions kept, ", " حصص منجزة، ") + hm(+a.done_4w) + L(" done of ", " منجزة من ") + hm(+a.planned_4w) + " (" + pct(+a.done_4w, +a.planned_4w) + ")"}));
    g.appendChild(el("div",{cls:"note", text:L("Coming 7 days: ", "الأيام السبعة القادمة: ") + hm(+a.next_minutes) + sep() + a.next_hard + L(" hard", " صعبة") + (a.race_date && a.race_date >= t ? sep() + L("race in " + Math.ceil((new Date(a.race_date) - new Date(t)) / (7 * 86400000)) + " weeks", "السباق بعد " + Math.ceil((new Date(a.race_date) - new Date(t)) / (7 * 86400000)) + " أسابيع") : "")}));
    c.appendChild(el("div",{cls:"cmrow"},[g, btn(L("Open", "افتح"), "btn ghost small", function(){ CM.tab = "athletes"; CM.ath = { athlete_id:a.athlete_id, link_id:a.link_id, first_name:a.first_name, race_name:a.race_name, race_date:a.race_date }; CM.weekOff = 0; renderStudio(); window.scrollTo(0,0); })]));
  });
  c.appendChild(el("p",{cls:"note", style:"margin-top:10px", text:L("Done time counts each effort once and comes from the watch. Kept sessions are those the athlete marked Done or the watch matched.", "يُحسب الوقت المنجز لكل جهد مرة واحدة ويأتي من الساعة. والحصص المنجزة هي التي أشّر عليها الرياضي بتم أو طابقتها الساعة.")}));
  var nd = el("div",{cls:"cmcard"},[el("h3",{text:L("Who may need a word from you", "من قد يحتاج إلى كلمة منك")})]);
  if(!need.length) nd.appendChild(el("p",{cls:"note", text:L("Nothing needs your attention this week.", "لا شيء يحتاج إلى انتباهك هذا الأسبوع.")}));
  else nd.appendChild(el("ul",{cls:"cmlist"}, need.map(function(x){ var li = el("li"); li.appendChild(iso(x[0].first_name)); li.appendChild(document.createTextNode(": " + x[1])); return li; })));
  pane.appendChild(nd);
  var br = el("div",{cls:"cmcard"},[el("h3",{text:L("The Friday brief", "موجز الجمعة")}), el("p",{cls:"note", text:L("Every Friday morning the same summary comes to your email, with who may need a word.", "كل صباح جمعة يصلك الملخص نفسه بالبريد، مع من قد يحتاج إلى كلمة منك.")})]);
  var ck = el("input",{type:"checkbox"}); ck.checked = CM.me.brief_email !== false;
  var bo = el("div");
  ck.addEventListener("change", async function(){ bo.innerHTML = ""; var q = await rpc("coach_brief_set", { p_email:ck.checked }); if(q.error){ ck.checked = !ck.checked; return msg(bo, errText(q.error), true); } CM.me.brief_email = ck.checked; msg(bo, ck.checked ? L("The Friday brief is on.", "موجز الجمعة مفعل.") : L("The Friday brief is off.", "موجز الجمعة متوقف.")); });
  br.appendChild(el("label",{cls:"check"},[ck, el("span",{text:L("Email me the Friday brief", "أرسل لي موجز الجمعة بالبريد")})])); br.appendChild(bo);
  pane.appendChild(br);
}

/* the athlete's side: files from the coach to accept */
async function myFiles(body){
  var r = await rpc("my_coach_files");
  if(r.error || !(r.data || []).length) return;
  var box = el("div",{style:"margin-top:16px"}); body.appendChild(box);
  box.appendChild(el("h4",{cls:"cmh", text:L("From your coach for your plan", "من مدربك لخطتك")}));
  box.appendChild(el("p",{cls:"note", text:L("Your plan uses these only if you accept them. You can remove one at any time.", "لا تستخدمها خطتك إلا إذا قبلتها. ويمكنك إزالة أي منها متى شئت.")}));
  (r.data || []).forEach(function(f){
    var g = el("div",{cls:"grow"}); var b = el("b",{text: f.kind === "lab" ? L("Lab results", "نتائج المختبر") : L("Your training history", "سجل تدريبك")}); b.appendChild(statusChip(f.status)); g.appendChild(b);
    g.appendChild(el("div",{cls:"note", dir:"auto", text: f.kind === "lab" ? labLine(f.vals) + (f.summary ? sep() + f.summary : "") : f.summary}));
    var o = el("div");
    var acts = el("div",{style:"display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"});
    if(f.file_name) acts.appendChild(btn(L("Open the file", "افتح الملف"), "btn ghost small", async function(){
      var q = await sb.from("coach_files").select("path").eq("id", f.id).maybeSingle(); if(q.error || !q.data || !q.data.path) return msg(o, L("The file could not be opened.", "تعذر فتح الملف."), true);
      var w = window.open("", "_blank"); var su = await sb.storage.from("coach-docs").createSignedUrl(q.data.path, 300);
      if(su.error || !su.data){ if(w) w.close(); return msg(o, L("The file could not be opened.", "تعذر فتح الملف."), true); } if(w) w.location = su.data.signedUrl; else location.href = su.data.signedUrl; }));
    if(f.status === "pending"){
      acts.appendChild(btn(L("Accept for my plan", "اقبله لخطتي"), "btn small", async function(){ var e = await rpc("coach_file_decide", { p_id:f.id, p_accept:true }); if(e.error) return msg(o, errText(e.error), true); renderMyCoach(); }));
      acts.appendChild(btn(L("Decline", "ارفض"), "btn ghost small", async function(){ var e = await rpc("coach_file_decide", { p_id:f.id, p_accept:false }); if(e.error) return msg(o, errText(e.error), true); renderMyCoach(); }));
    } else acts.appendChild(btn(L("Remove from my plan", "أزله من خطتي"), "btn ghost small", async function(){ var e = await rpc("coach_file_remove", { p_id:f.id }); if(e.error) return msg(o, errText(e.error), true); renderMyCoach(); }));
    g.appendChild(acts); g.appendChild(o);
    box.appendChild(el("div",{cls:"cmrow"},[g]));
  });
}

/* ---------- Admin: coach checks ---------- */
/* Group training sent from /calendar/add/ (31 December 2026). Nothing reaches the calendar before Approve is pressed here. */
var GDAYS = [["Sunday","الأحد"],["Monday","الاثنين"],["Tuesday","الثلاثاء"],["Wednesday","الأربعاء"],["Thursday","الخميس"],["Friday","الجمعة"],["Saturday","السبت"]];
function gtWhen(x){ return x.repeat === "weekly" ? L("every ", "كل ") + x.days.map(function(d){ return L(GDAYS[d][0], GDAYS[d][1].replace(/^ال/, "")); }).join(L(", ", " و")).replace(/, ([^,]*)$/, " and $1") : dayName(x.day) + " " + x.day.slice(0,4); }
async function renderAdminGroups(){
  if(!STATE.admin) return;
  var box = $("admGroups"), first = $("admFlags");
  if(!box){ box = el("div",{id:"admGroups", cls:"adm"}); first.parentNode.insertBefore(box, first.parentNode.querySelector(".adm")); }
  var r = await rpc("admin_group_trainings");
  box.innerHTML = "";
  var all = r.data || [], wait = all.filter(function(g){ return g.status === "waiting"; }), past = all.filter(function(g){ return g.status !== "waiting"; });
  var h = el("h3",{text:L("Group training to approve", "تدريبات مجموعات بانتظار موافقتك")}); if(wait.length) h.appendChild(el("span",{cls:"cmchip wait", text:String(wait.length)})); box.appendChild(h);
  if(r.error){ msg(box, errText(r.error), true); return; }
  if(!wait.length) box.appendChild(el("p",{cls:"note", text:L("No group is waiting. Groups send their training from the page Add your group's training on the calendar.", "لا توجد مجموعة بانتظار الموافقة. ترسل المجموعات تدريباتها من صفحة أضف تدريب مجموعتك في التقويم.")}));
  wait.forEach(function(g){ box.appendChild(gtCard(g)); });
  if(past.length){
    var d = el("details",{},[el("summary",{text:L("Last decisions", "آخر القرارات")})]);
    past.forEach(function(g){ var p = el("div",{cls:"cmrow"}), n = el("div"); n.appendChild(iso(g.group_name)); n.appendChild(el("span",{cls:"cmchip" + (g.status === "approved" ? " ok" : ""), text:g.status === "approved" ? L("Approved", "تمت الموافقة") : L("Refused", "مرفوض")})); n.appendChild(el("div",{cls:"note", text:g.ref + sep() + dmy(g.decided_at)})); p.appendChild(n); d.appendChild(p); });
    box.appendChild(d);
  }
}
function gtCard(g){
  var card = el("div",{cls:"cmcard gtc"}), inputs = [], id = "gt" + g.id;
  function fld(label, val, key, o, at){ var i = el("input",Object.assign({cls:"in", id:id + key, value:val || "", dir:"auto"}, at || {})); i.value = val || ""; o[key.replace(/^\d+/, "")] = i; return el("div",{cls:"field"},[el("label",{"for":id + key, text:label}), i]); }
  var top = {}, size = { s:L("up to 10 people", "حتى ١٠ أشخاص"), m:L("11 to 30 people", "من ١١ إلى ٣٠ شخصا"), l:L("31 to 100 people", "من ٣١ إلى ١٠٠ شخص"), xl:L("more than 100 people", "أكثر من ١٠٠ شخص") }[g.size];
  var cn = { "Bahrain":"البحرين", "Saudi Arabia":"السعودية", "United Arab Emirates":"الإمارات", "Qatar":"قطر", "Kuwait":"الكويت", "Oman":"عُمان" }[g.country], years = +todayBH().slice(0,4) - g.since_year;
  var t = el("div",{cls:"cmh"}); t.appendChild(iso(g.group_name)); card.appendChild(t);
  card.appendChild(el("p",{cls:"note", text:[L(g.country, cn), L("training together since ", "يتدربون معا منذ عام ") + g.since_year + (years > 1 ? L(" (about " + years + " years)", " (نحو " + (years === 2 ? "سنتين" : years + (years < 11 ? " سنوات" : " سنة")) + ")") : ""), size, { all:L("open to everyone", "للجميع"), women:L("women only", "للسيدات فقط"), men:L("men only", "للرجال فقط") }[g.who]].filter(Boolean).join(sep())}));
  card.appendChild(el("p",{},[el("a",{href:g.social_url, target:"_blank", rel:"noopener noreferrer nofollow", dir:"ltr", text:g.social_url.replace(/^https:\/\/(www\.)?instagram\.com\/([^/]+)\/$/, "Instagram @$2")})]));
  card.appendChild(el("p",{cls:"note", text:L("Sent ", "أُرسل ") + dmy(g.created_at) + sep() + L("reference ", "رقم الطلب ") + g.ref + L(". The sender has this number, so you can ask for it in a message to the group's account.", ". هذا الرقم لدى المرسل، ويمكنك أن تسأل عنه في رسالة إلى حساب المجموعة.")}));
  card.appendChild(el("div",{cls:"cmgrid"},[fld(L("Group name", "اسم المجموعة"), g.group_name, "group_name", top, { maxlength:"80" }), fld(L("Name in Arabic", "الاسم بالعربية"), g.group_name_ar, "group_name_ar", top, { maxlength:"80" })]));
  (g.shown || []).forEach(function(x, i){
    var o = {}, s = el("div",{cls:"cmsess"}), c = el("input",{type:"checkbox"}); c.checked = true; o.include = c;
    var km = x.km == null ? L("Distance changes", "المسافة تتغير") : x.km + (x.km_to ? L(" to ", " إلى ") + x.km_to : "") + L(" km", " كم");
    s.appendChild(el("label",{cls:"check"},[c, el("span",{},[el("b",{text:L(x.label.charAt(0).toUpperCase() + x.label.slice(1), x.label_ar) + sep() + gtWhen(x) + sep() + x.time})])]));
    s.appendChild(el("p",{cls:"note", text:[km, { all:L("all levels", "لكل المستويات"), beginner:L("beginners", "للمبتدئين"), intermediate:L("intermediate", "المستوى المتوسط"), advanced:L("advanced", "المستوى المتقدم") }[x.level], x.free === false ? L("with a fee", "برسوم") : x.free ? L("free", "مجاني") : ""].filter(Boolean).join(sep())}));
    var q = x.map || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([x.venue, x.city, g.country].join(", "));
    var pl = el("p"); pl.appendChild(iso(x.venue + sep() + x.city)); pl.appendChild(document.createTextNode(" ")); pl.appendChild(el("a",{href:q, target:"_blank", rel:"noopener noreferrer nofollow", text:L("Open the map", "افتح الخريطة")})); s.appendChild(pl);
    if(x.note) s.appendChild(el("div",{cls:"cmfrom", dir:"auto", text:x.note}));
    var d = el("details",{},[el("summary",{text:L("Edit this session", "عدّل هذه الحصة")})]);
    d.appendChild(el("div",{cls:"cmgrid"},[fld(L("Start time", "وقت البدء"), x.time, i + "time", o, { type:"time" }), fld(L("City", "المدينة"), x.city_en || x.city, i + "city", o, { maxlength:"60" }), fld(L("City in Arabic", "المدينة بالعربية"), x.city_ar, i + "city_ar", o, { maxlength:"60" }), fld(L("Meeting place", "مكان اللقاء"), x.venue, i + "venue", o, { maxlength:"120" }), fld(L("Meeting place in Arabic", "مكان اللقاء بالعربية"), g.lang === "ar" ? x.venue : "", i + "venue_ar", o, { maxlength:"120" }), fld(L("Note", "ملاحظة"), g.lang === "en" ? x.note : "", i + "note", o, { maxlength:"160" }), fld(L("Note in Arabic", "الملاحظة بالعربية"), g.lang === "ar" ? x.note : "", i + "note_ar", o, { maxlength:"160" })]));
    s.appendChild(d); inputs.push(o); card.appendChild(s);
  });
  var rep = null;
  if((g.listed || []).length){
    var b = el("div",{cls:"cmtotal"}); b.appendChild(el("b",{text:L("This group is already on the calendar with:", "هذه المجموعة موجودة في التقويم بهذه الحصص:")}));
    b.appendChild(el("ul",{cls:"cmlist"}, g.listed.map(function(x){ return el("li",{dir:"auto", text:x.name + sep() + (x.day || L(GDAYS[x.weekday][0], GDAYS[x.weekday][1])) + (x.time ? " " + x.time.slice(0,5) : "") + (x.venue ? sep() + x.venue : "")}); })));
    rep = el("input",{type:"checkbox"}); rep.checked = true; b.appendChild(el("label",{cls:"check"},[rep, el("span",{text:L("Take these off when I approve, and show the new sessions in their place", "أزلها عند الموافقة، واعرض الحصص الجديدة بدلا منها")})])); card.appendChild(b);
  }
  var out = el("div"), ab = btn(L("Approve and publish", "وافق وانشر"), "btn small", async function(){
    ab.disabled = true; out.innerHTML = "";
    var e = await rpc("admin_group_training_decide", { p_id:g.id, p_approve:true, p_replace:!!(rep && rep.checked), p_edit:{ group_name:top.group_name.value, group_name_ar:top.group_name_ar.value, sessions:inputs.map(function(o){ var v = { include:o.include.checked }; ["time","city","city_ar","venue","venue_ar","note","note_ar"].forEach(function(k){ v[k] = o[k].value; }); return v; }) } });
    if(e.error){ ab.disabled = false; return msg(out, /nothing_chosen/.test(e.error.message) ? L("Tick at least one session, or refuse the request.", "اختر حصة واحدة على الأقل، أو ارفض الطلب.") : /not_waiting/.test(e.error.message) ? L("This request has already been decided.", "تم اتخاذ قرار في هذا الطلب من قبل.") : errText(e.error), true); }
    card.innerHTML = ""; var p = msg(card, L("Published. The sessions are on the calendar now, and the group's card follows overnight. ", "تم النشر. الحصص في التقويم الآن، وتظهر بطاقة المجموعة خلال الليل. ")); p.appendChild(el("a",{href:(LANG === "ar" ? "/ar" : "") + "/calendar/?show=t&country=" + encodeURIComponent(g.country), text:L("See the calendar", "افتح التقويم")})); gtCount();
  });
  var row = el("div",{cls:"edit gtb"},[ab, btn(L("Refuse", "ارفض"), "btn ghost small", function(){ confirmBox(out, L("Refuse this request? Nothing is published, and the group gets no message.", "هل ترفض هذا الطلب؟ لن يُنشر شيء، ولن تصل رسالة إلى المجموعة."), async function(){ var e = await rpc("admin_group_training_decide", { p_id:g.id, p_approve:false }); if(e.error) return msg(out, errText(e.error), true); renderAdminGroups(); gtCount(); }); })]);
  card.appendChild(row); card.appendChild(out); return card;
}
// The number of waiting requests, beside Admin in the menu.
async function gtCount(){
  if(!STATE.admin) return; var r = await rpc("admin_group_trainings"); if(r.error) return;
  var n = (r.data || []).filter(function(g){ return g.status === "waiting"; }).length;
  document.querySelectorAll('#hpanel [data-go="admin"]').forEach(function(a){ if(n) a.setAttribute("data-n", n); else a.removeAttribute("data-n"); });
}
async function renderAdminCoaches(){
  if(!STATE.admin) return;
  var v = $("v-admin"), box = $("admCoaches");
  if(!box){ box = el("div",{id:"admCoaches", cls:"adm"}); var first = $("admFlags"); first.parentNode.insertBefore(box, first); }
  box.innerHTML = ""; box.appendChild(el("h3",{text:L("Coach checks", "التحقق من المدربين")}));
  var r = await rpc("admin_coaches");
  if(r.error){ msg(box, errText(r.error), true); return; }
  if(!(r.data || []).length){ box.appendChild(el("p",{cls:"note", text:L("No coach applications.", "لا طلبات مدربين.")})); return; }
  (r.data || []).forEach(function(c){
    var row = el("div",{cls:"cmrow"}); var g = el("div",{cls:"grow"});
    var n = el("b"); n.appendChild(iso(c.display_name)); n.appendChild(el("span",{cls:"cmchip" + (c.status === "pending" ? " wait" : c.status === "approved" ? " ok" : ""), text: { pending:L("Waiting", "بانتظار"), approved:L("Checked", "تم التحقق"), refused:L("Refused", "مرفوض"), closed:L("Closed", "مغلق") }[c.status] || c.status})); g.appendChild(n);
    g.appendChild(el("div",{cls:"note", dir:"auto", text:c.qualification + (c.years != null ? sep() + c.years + L(" years", " سنوات") : "") + sep() + c.email}));
    if(c.qualification_note) g.appendChild(el("div",{cls:"cmfrom", dir:"auto", text:c.qualification_note}));
    if(c.instagram) g.appendChild(igLink(c.instagram));
    g.appendChild(el("div",{cls:"note", text:L("Athletes: ", "الرياضيون: ") + c.athletes}));
    g.appendChild(el("div",{cls:"note", text: c.contract_signed_at ? L("Protection agreement signed ", "وُقّعت اتفاقية الحماية ") + dmy(c.contract_signed_at) : L("Protection agreement not signed yet", "لم تُوقَّع اتفاقية الحماية بعد")}));
    if(c.cert_path) g.appendChild(btn(L("Open the certificate", "افتح الشهادة"), "btn ghost small", async function(){ var w = window.open("", "_blank"); var su = await sb.storage.from("coach-docs").createSignedUrl(c.cert_path, 300); if(su.error || !su.data){ if(w) w.close(); return msg(g, L("The certificate could not be opened.", "تعذر فتح الشهادة."), true); } if(w) w.location = su.data.signedUrl; else location.href = su.data.signedUrl; }));
    else g.appendChild(el("div",{cls:"note", text:L("No certificate uploaded.", "لم تُرفع شهادة.")}));
    row.appendChild(g);
    var o = el("div");
    if(c.status !== "approved") row.appendChild(btn(L("Approve", "اعتمد"), "btn small", async function(){ var e = await rpc("admin_coach_decide", { p_user:c.user_id, p_approve:true, p_note:null }); if(e.error) return msg(o, errText(e.error), true); renderAdminCoaches(); }));
    if(c.status !== "refused") row.appendChild(btn(c.status === "approved" ? L("Stop this coach", "أوقف هذا المدرب") : L("Refuse", "ارفض"), "btn ghost small", function(){ confirmBox(o, L("This ends every athlete link of this coach. Go ahead?", "سينهي هذا كل روابط الرياضيين لهذا المدرب. هل تتابع؟"), async function(){ var e = await rpc("admin_coach_decide", { p_user:c.user_id, p_approve:false, p_note:null }); if(e.error) return msg(o, errText(e.error), true); renderAdminCoaches(); }); }));
    row.appendChild(o); box.appendChild(row);
  });
}

/* ---------- Profile: My coach ---------- */
function seesList(){
  return el("ul",{cls:"cmlist"}, (LANG === "ar" ? [
    "يرى: اسمك الأول، وسباقك المستهدف، وحصصك المخططة، وتمارينك المنجزة (المدة والمسافة والنبض).",
    "يستطيع: تعديل مدة الحصص القادمة وكتابة ملاحظة لك، ضمن قواعد السلامة.",
    "لا يرى: ملاحظات الإصابة، ولا تقارير الصحة، ولا النوم، ولا محادثتك مع المدرب الآلي، ولا بريدك، ولا سنة ميلادك.",
    "تستطيع إنهاء التدريب متى شئت، فيتوقف عن رؤية أي شيء فورا."
  ] : [
    "Sees: your first name, your target race, your planned sessions and your completed workouts (time, distance and heart rate).",
    "Can: change the length of your coming sessions and write you a note, within the safety rules.",
    "Does not see: your injury notes, health reports, sleep, your conversation with the AI coach, your email or your year of birth.",
    "You can end the coaching at any time, and they stop seeing anything at once."
  ]).map(function(x){ return el("li",{text:x}); }));
}
async function renderMyCoach(){
  var v = $("v-profile"); if(!v || !STATE.user) return;
  var card = $("cmMyCoach");
  if(!card){
    card = el("div",{cls:"card", id:"cmMyCoach"});
    var hd = el("p",{cls:"micro", "data-toch":"", "data-area":"you"}); hd.appendChild(el("span",{"data-lang":"en", text:"My coach"})); hd.appendChild(el("span",{"data-lang":"ar", text:"مدربي"}));
    card.appendChild(hd); card.appendChild(el("div",{cls:"cmbody"}));
    var anchor = $("diaryCard"); anchor.parentNode.insertBefore(card, anchor);
    try{ areaApply(v); }catch(e){}
  }
  var seq = CM.mcSeq = (CM.mcSeq || 0) + 1, body = el("div",{cls:"cmbody"});
  await buildMyCoach(body);
  if(seq !== CM.mcSeq) return; // a newer draw has started
  var old = card.querySelector(".cmbody"); card.replaceChild(body, old);
}
async function buildMyCoach(body){
  // an invitation waiting for an answer comes first
  if(CM.invite){
    var p = await rpc("coach_invite_preview", { p_code:CM.invite });
    var c0 = (p.data || [])[0];
    if(!c0){ try{ localStorage.removeItem("am-coach-code"); }catch(e){} CM.invite = null; body.appendChild(el("p",{cls:"err on", text:errText({message:"invite_not_found"})})); }
    else {
      var h = el("h4",{cls:"cmh"}); h.appendChild(document.createTextNode(L("Is ", "هل ") )); h.appendChild(iso(c0.display_name)); h.appendChild(document.createTextNode(L(" your coach?", " مدربك؟"))); body.appendChild(h);
      body.appendChild(el("p",{cls:"note", dir:"auto", text:c0.qualification + (c0.years != null ? L(", " + c0.years + " years coaching", "، " + c0.years + " سنوات في التدريب") : "")}));
      var bio = LANG === "ar" ? (c0.bio_ar || c0.bio_en) : (c0.bio_en || c0.bio_ar); if(bio) body.appendChild(el("p",{dir:"auto", text:bio}));
      if(c0.instagram) body.appendChild(igLink(c0.instagram));
      if(c0.has_coach){ body.appendChild(el("p",{cls:"err on", text:errText({message:"has_coach"})})); }
      body.appendChild(el("p",{style:"margin:12px 0 4px;font-weight:600", text:L("If you confirm, your coach:", "إن أكدت، فإن مدربك:")}));
      body.appendChild(seesList());
      var ck = el("input",{type:"checkbox"}); var lab = el("label",{cls:"check"},[ck, el("span",{text:L("I confirm this person is my coach, and I agree to share what is listed above.", "أؤكد أن هذا الشخص مدربي، وأوافق على مشاركة ما ورد أعلاه.")})]); body.appendChild(lab);
      var out = el("div");
      var yes = btn(L("Confirm my coach", "أكد مدربي"), "btn", async function(){ out.innerHTML = ""; if(!ck.checked) return msg(out, errText({message:"consent_required"}), true); yes.disabled = true; var r = await rpc("coach_invite_accept", { p_code:CM.invite, p_consent:CM_CONSENT }); yes.disabled = false; if(r.error) return msg(out, errText(r.error), true); try{ localStorage.removeItem("am-coach-code"); }catch(e){} CM.invite = null; renderMyCoach(); });
      var no = btn(L("Not my coach", "ليس مدربي"), "btn ghost", function(){ try{ localStorage.removeItem("am-coach-code"); }catch(e){} CM.invite = null; renderMyCoach(); });
      body.appendChild(el("div",{style:"display:flex;gap:10px;flex-wrap:wrap;margin-top:10px"},[yes, no])); body.appendChild(out);
      return;
    }
  }
  var r = await rpc("my_coach");
  if(r.error){ msg(body, errText(r.error), true); return; }
  var m = (r.data || [])[0];
  if(m && m.status === "active"){
    var h2 = el("h4",{cls:"cmh"}); h2.appendChild(iso(m.display_name)); h2.appendChild(el("span",{cls:"cmchip coach", text:L("Your coach", "مدربك")})); body.appendChild(h2);
    body.appendChild(el("p",{cls:"note", dir:"auto", text:m.qualification + L(", since ", "، منذ ") + dmy(m.since)}));
    if(m.instagram) body.appendChild(igLink(m.instagram));
    var det = el("details",{cls:"about"},[el("summary",{text:L("What your coach sees and can change", "ما يراه مدربك وما يستطيع تغييره")}), seesList()]); body.appendChild(det);
    body.appendChild(el("h4",{cls:"cmh", text:L("Messages with your coach", "الرسائل مع مدربك"), style:"margin-top:16px"}));
    await thread(body, m.link_id, "athlete");
    await myFiles(body);
    var endBox = el("div");
    body.appendChild(el("div",{style:"margin-top:14px"},[btn(L("End coaching", "أنهِ التدريب"), "btn ghost small", function(){ confirmBox(endBox, L("End coaching with " + m.display_name + "? They stop seeing your week and workouts at once.", "إنهاء التدريب مع " + m.display_name + "؟ سيتوقف فورا عن رؤية أسبوعك وتمارينك."), async function(){ var e = await rpc("coach_end", { p_link:m.link_id }); if(e.error) return msg(endBox, errText(e.error), true); renderMyCoach(); }); })]));
    body.appendChild(endBox); return;
  }
  if(m && m.status === "requested"){
    var p2 = el("p",{}); p2.appendChild(document.createTextNode(L("Your request went to ", "أُرسل طلبك إلى "))); p2.appendChild(iso(m.display_name)); p2.appendChild(document.createTextNode(L(". They have until " + dmy(m.expires_at) + " to answer, and they see nothing of yours unless they accept.", ". لديه حتى " + dmy(m.expires_at) + " للرد، ولا يرى شيئا من بياناتك إلا إذا قبل.")));
    body.appendChild(p2);
    var cb = el("div"); body.appendChild(btn(L("Withdraw my request", "اسحب طلبي"), "btn ghost small", async function(){ var e = await rpc("coach_end", { p_link:m.link_id }); if(e.error) return msg(cb, errText(e.error), true); renderMyCoach(); })); body.appendChild(cb); return;
  }
  body.appendChild(el("p",{cls:"setlead", text:L("Your plan is written by the Arabian Method coach. You can also work with a checked human coach, who sees only what you agree to. Price and payment are agreed between you and the coach, and Arabian Method is not a party to that agreement.", "يكتب خطتك مدرب المنهج العربي. ويمكنك أيضا العمل مع مدرب بشري تم التحقق منه، لا يرى إلا ما توافق عليه. ويُتفق على السعر والدفع بينك وبين المدرب، والمنهج العربي ليس طرفا في هذا الاتفاق.")}));
  var dirBox = el("div"); body.appendChild(dirBox);
  if(!CM.dirOpen){ dirBox.appendChild(btn(L("Find a coach", "ابحث عن مدرب"), "btn small", function(){ CM.dirOpen = true; renderMyCoach(); })); return; }
  var d = await rpc("coach_directory");
  if(d.error){ msg(dirBox, errText(d.error), true); return; }
  if(!(d.data || []).length){ dirBox.appendChild(el("p",{cls:"note", text:L("No coaches are listed yet.", "لا مدربين مدرجين بعد.")})); return; }
  var grid = el("div",{cls:"cmgrid"}); dirBox.appendChild(grid);
  (d.data || []).forEach(function(c){
    var k = el("div",{cls:"cmcard", style:"border:1px solid #E5DED2;margin:0"});
    var n = el("h4",{cls:"cmh"}); n.appendChild(iso(c.display_name)); k.appendChild(n);
    k.appendChild(el("p",{cls:"note", dir:"auto", text:c.qualification + (c.years != null ? L(", " + c.years + " years", "، " + c.years + " سنوات") : "")}));
    var bio = LANG === "ar" ? (c.bio_ar || c.bio_en) : (c.bio_en || c.bio_ar); if(bio) k.appendChild(el("p",{dir:"auto", text:bio}));
    if(c.instagram) k.appendChild(igLink(c.instagram));
    k.appendChild(el("p",{cls:"note", text: c.price_amount != null ? L("Price: ", "السعر: ") + c.price_currency + " " + Number(c.price_amount) + L(" a month, paid to the coach", " شهريا، يُدفع للمدرب") : L("Price: ask the coach", "السعر: اسأل المدرب")}));
    if(CM.askId === c.coach_id){
      k.appendChild(el("p",{style:"font-weight:600;margin:10px 0 4px", text:L("If this coach accepts, they:", "إن قبل هذا المدرب، فإنه:")})); k.appendChild(seesList());
      var nt = el("textarea",{cls:"in", rows:"2", maxlength:"500", placeholder:L("A line about your goal (optional)", "سطر عن هدفك (اختياري)"), "aria-label":L("A line about your goal", "سطر عن هدفك"), dir:"auto"}); k.appendChild(nt);
      var ck2 = el("input",{type:"checkbox"}); k.appendChild(el("label",{cls:"check"},[ck2, el("span",{text:L("I agree to share what is listed above if this coach accepts.", "أوافق على مشاركة ما ورد أعلاه إن قبل هذا المدرب.")})]));
      var o2 = el("div");
      var go2 = btn(L("Send my request", "أرسل طلبي"), "btn small", async function(){ o2.innerHTML = ""; if(!ck2.checked) return msg(o2, errText({message:"consent_required"}), true); go2.disabled = true; var e = await rpc("coach_request", { p_coach:c.coach_id, p_consent:CM_CONSENT, p_note:nt.value }); go2.disabled = false; if(e.error) return msg(o2, errText(e.error), true); CM.askId = null; CM.dirOpen = false; renderMyCoach(); });
      k.appendChild(el("div",{style:"display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"},[go2, btn(L("Cancel", "إلغاء"), "btn ghost small", function(){ CM.askId = null; renderMyCoach(); })])); k.appendChild(o2);
    } else k.appendChild(btn(L("Ask this coach", "اطلب هذا المدرب"), "btn small", function(){ CM.askId = c.coach_id; renderMyCoach(); }));
    grid.appendChild(k);
  });
  dirBox.appendChild(el("p",{style:"margin-top:10px"},[btn(L("Close the list", "أغلق القائمة"), "btn ghost small", function(){ CM.dirOpen = false; CM.askId = null; renderMyCoach(); })]));
}

/* ---------- My week: sessions a coach changed ---------- */
async function markWeek(){
  if(!STATE.user || STATE.view !== "week") return;
  var from = addDays(todayBH(), -14), to = addDays(todayBH(), 21);
  var r = await sb.from("sessions").select("id,coach_edited_at,coach_note,orig_minutes,minutes").eq("user_id", STATE.user.id).gte("day", from).lte("day", to).not("coach_edited_at", "is", null);
  if(r.error || !(r.data || []).length) return;
  r.data.forEach(function(s){
    document.querySelectorAll('#weekGrid [data-sid="' + s.id + '"]').forEach(function(b){
      if(b.querySelector(".cmfrom")) return;
      var t1 = L("From your coach", "من مدربك") + (s.orig_minutes && s.orig_minutes !== s.minutes ? L(": changed from " + hm(s.orig_minutes) + " to " + hm(s.minutes) + ".", ": غُيّرت من " + hm(s.orig_minutes) + " إلى " + hm(s.minutes) + ".") : ".") + (s.coach_note ? " " + s.coach_note : "");
      b.appendChild(el("p",{cls:"cmfrom", dir:"auto", text:t1}));
      var row = b.closest("details"); var tt = row && row.querySelector("summary .wtt");
      if(tt && !tt.querySelector(".cmchip")) tt.appendChild(el("span",{cls:"cmchip coach", text:L("Coach", "المدرب")}));
    });
  });
}

/* ---------- Coach page: the latest message from a human coach ---------- */
async function coachNote(){
  if(!STATE.user || STATE.view !== "coach") return;
  var old = $("cmCoachNote"); if(old) old.remove();
  var r = await rpc("my_coach"); var m = (r.data || [])[0];
  if(r.error || !m || m.status !== "active") return;
  var t1 = await rpc("coach_dm_thread", { p_link:m.link_id });
  var last = (t1.data || []).filter(function(x){ return x.sender === "coach"; })[0];
  var box = el("div",{cls:"cmcard", id:"cmCoachNote", style:"border:1px solid #E5DED2"});
  var h = el("p",{cls:"micro"}); h.appendChild(document.createTextNode(L("From your coach, ", "من مدربك، "))); h.appendChild(iso(m.display_name)); box.appendChild(h);
  box.appendChild(el("p",{dir:"auto", text: last ? last.body : L("No message yet.", "لا رسالة بعد.")}));
  box.appendChild(el("a",{cls:"btn ghost small", href:"#profile", "data-go":"profile", text:L("Reply to your coach", "رد على مدربك")}));
  var anchor = $("chToday"); if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor); else { var vc = $("v-coach").querySelector(".shellbody .ck-wrap") || $("v-coach"); vc.insertBefore(box, vc.firstChild); }
}

window.__coachMode = { state:function(){ return { view:STATE.view, user:!!STATE.user, flag:!!FLAGS.coach_mode, admin:STATE.admin, coach:CM.me ? CM.me.status : null }; } }; // read only, used by the browser tests
})();
/*COACH-MODE-END*/
/*METHODS-START (21 December 2026, coach-preview branch; hidden until feature_flags methods is on) */
/* How I am coached. An athlete chooses the Arabian Method algorithm (the default), one of 29 published methods, or their
   own coach (coach mode). Twelve methods approved by Dr. Saqer AlKhalifa on 21 December 2026 at 08:57 Bahrain (AI Coach doc
   "Training methods catalog draft") and seventeen more at 09:30 ("add them all"). The choice is saved in profiles.training_method; the database trigger profiles_method_check refuses a method that does
   not fit (db-pending/training_methods.sql), and weekly-plans adds the method's style inside every safety limit
   (fn-pending/methods.ts). Keep methodWhy in step with method_block_reason and methodAllowed. */
(function(){
"use strict";
var MT = { open:false, saving:false };
var M_RUN = ["3k","5k","10k","15k","half_marathon","marathon","ultra"], M_TRI = ["sprint","olympic","70.3","ironman"];
var METHODS = [
  { k:"daniels", name:"Daniels' Running Formula", coach:["Jack Daniels","جاك دانيلز"], sport:"run",
    d:["Paces from a recent race in five intensities, with two quality sessions a week.","سرعات مأخوذة من سباق حديث بخمس شدات، مع حصتين نوعيتين في الأسبوع."],
    s:["Runners from 5 km to marathon who like exact paces.","عداؤو مسافات من ٥ كم إلى الماراثون ممن يفضلون سرعات محددة."] },
  { k:"pfitzinger", name:"Advanced Marathoning", coach:["Pete Pfitzinger","بيت فيتزنجر"], sport:"run",
    d:["A midweek medium long run beside the weekend long run, with threshold runs and marathon pace runs.","جري متوسط الطول في منتصف الأسبوع إلى جانب الجري الطويل في عطلة الأسبوع، مع جري العتبة وجري بسرعة الماراثون."],
    s:["Experienced half marathon and marathon runners.","عداؤو نصف الماراثون والماراثون من ذوي الخبرة."] },
  { k:"hansons", name:"Hansons Marathon Method", coach:["Keith and Kevin Hanson","كيث وكيفن هانسون"], pl:2, sport:"run",
    d:["More days of running and three key sessions a week, with a longest run of about 26 km.","أيام جري أكثر وثلاث حصص رئيسية في الأسبوع، وأطول جري نحو ٢٦ كم."],
    s:["Runners who can run five or more days a week.","من يستطيع الجري خمسة أيام أو أكثر في الأسبوع."] },
  { k:"lydiard", name:"Lydiard base training", coach:["Arthur Lydiard","آرثر ليديارد"], sport:"run",
    d:["A long aerobic base, then hills, then faster work, sharpening and a taper.","قاعدة هوائية طويلة، ثم التلال، ثم عمل أسرع وصقل للسرعة وفترة تخفيف."],
    s:["Runners with a long build before one target race.","عداؤون أمامهم فترة إعداد طويلة قبل سباق مستهدف واحد."] },
  { k:"norwegian_dt", name:"Norwegian double threshold", coach:["Marius Bakken","ماريوس باكن"], sport:"run",
    d:["Mostly easy running with a large share of controlled threshold work, sometimes two sessions in one day.","جري سهل في معظمه مع نصيب كبير من عمل العتبة المضبوط، وأحيانا حصتان في يوم واحد."],
    s:["Runners with three or more years of training.","عداؤون لديهم ثلاث سنوات تدريب أو أكثر."] },
  { k:"eighty20", name:"80/20 Running", coach:["Matt Fitzgerald","مات فيتزجيرالد"], sport:"both", research:true,
    d:["About 80 percent of your training easy and 20 percent harder, with little in between, from Stephen Seiler's research.","نحو ٨٠٪ من تدريبك سهل و٢٠٪ أصعب، مع قليل مما بينهما، استنادا إلى أبحاث ستيفن سيلر."],
    s:["Any level, runners and triathletes.","كل المستويات، للعدائين ورياضيي الترايثلون."] },
  { k:"canova", name:"Canova marathon method", coach:["Renato Canova","ريناتو كانوفا"], sport:"run",
    d:["Marathon specific work close to race pace, with long fast runs.","عمل خاص بالماراثون قريب من سرعة السباق، مع جري طويل سريع."],
    s:["Marathon runners with three or more years of training.","عداؤو الماراثون الذين لديهم ثلاث سنوات تدريب أو أكثر."] },
  { k:"maf", name:"MAF low heart rate", coach:["Phil Maffetone","فيل مافيتون"], sport:"both",
    d:["All aerobic training under a heart rate of 180 minus your age, adjusted for your history.","كل التدريب هوائي تحت نبض يساوي ١٨٠ ناقص عمرك، مع تعديل بحسب تاريخك."],
    s:["Beginners, athletes returning to training and anyone rebuilding a base.","المبتدئون والعائدون إلى التدريب ومن يعيد بناء قاعدته."] },
  { k:"galloway", name:"Run Walk Run", coach:["Jeff Galloway","جيف غالواي"], sport:"run",
    d:["Planned walk breaks from the start of every run, at a ratio set by your pace.","فترات مشي مخططة من بداية كل جري، بنسبة تحددها سرعتك."],
    s:["New runners, older runners and first marathons.","العداؤون الجدد والأكبر سنا ومن يستعد لأول ماراثون."] },
  { k:"friel", name:"Triathlete's Training Bible", coach:["Joe Friel","جو فريل"], sport:"tri",
    d:["A season in periods, with the key sessions aimed at your weakest sport.","موسم مقسم إلى فترات، مع حصص رئيسية موجهة إلى رياضتك الأضعف."],
    s:["Age group triathletes planning a season.","رياضيو الترايثلون من الفئات العمرية الذين يخططون لموسم كامل."] },
  { k:"trisutto", name:"Trisutto", coach:["Brett Sutton","بريت ساتون"], sport:"tri",
    d:["Triathlon treated as one sport, with more frequent swimming and steady work over very hard days.","الترايثلون رياضة واحدة، مع سباحة أكثر تكرارا وعمل ثابت بدلا من الأيام الشاقة جدا."],
    s:["Triathletes who want more focus on the swim.","رياضيو الترايثلون الذين يريدون تركيزا أكبر على السباحة."] },
  { k:"norwegian_tri", name:"Norwegian triathlon method", coach:["Olav Aleksander Bu","أولاف ألكسندر بو"], sport:"tri",
    d:["High volume with strict control of intensity, most work easy and a steady share at threshold.","حجم تدريب عال مع ضبط صارم للشدة، معظمه سهل ونصيب ثابت عند العتبة."],
    s:["Long distance triathletes with three or more years of training.","رياضيو الترايثلون للمسافات الطويلة الذين لديهم ثلاث سنوات تدريب أو أكثر."] },
  { k:"first", name:"Run Less, Run Faster (FIRST)", coach:["Bill Pierce, Scott Murr and Ray Moss", "بيل بيرس وسكوت مر وراي موس"], pl:3, research:true, sport:"run",
    d:["Three quality runs a week (track intervals, a tempo run and a long run) with cross-training on other days.", "ثلاث حصص جري نوعية في الأسبوع (فترات على المضمار وجري إيقاعي وجري طويل) مع تمارين بديلة في الأيام الأخرى."],
    s:["Runners with little time, or who get injured when they run more often.", "العداؤون الذين لديهم وقت قليل، أو من يصابون عندما يركضون أكثر."] },
  { k:"mcmillan", name:"McMillan Running", coach:["Greg McMillan", "غريغ ماكميلان"], sport:"run",
    d:["Training zones from your race results, with the plan shaped to whether you are more of a speed type or an endurance type.", "مناطق تدريب من نتائج سباقاتك، مع خطة تراعي إن كنت أقرب إلى نمط السرعة أو نمط التحمل."],
    s:["Runners who want a plan built on their own strengths.", "العداؤون الذين يريدون خطة مبنية على نقاط قوتهم."] },
  { k:"hudson", name:"Adaptive Running", coach:["Brad Hudson", "براد هدسون"], sport:"run",
    d:["Short hill sprints all year, general work that turns race specific as the race nears, and a plan that adjusts each week.", "انطلاقات قصيرة على التلال طوال العام، وعمل عام يصبح خاصا بالسباق مع اقترابه، وخطة تتعدل كل أسبوع."],
    s:["Runners from 5 km to marathon.", "عداؤو المسافات من ٥ كم إلى الماراثون."] },
  { k:"magness", name:"The Science of Running", coach:["Steve Magness", "ستيف ماغنس"], sport:"run",
    d:["A mix of intensities through the whole block, faster and slower than race pace, that narrows toward race pace as the race nears.", "مزيج من الشدات طوال فترة الإعداد، أسرع وأبطأ من سرعة السباق، يقترب من سرعة السباق مع اقترابه."],
    s:["Experienced runners from 5 km to marathon.", "العداؤون ذوو الخبرة من ٥ كم إلى الماراثون."] },
  { k:"tinman", name:"Critical velocity (Tinman)", coach:["Tom Schwartz", "توم شوارتز"], sport:"run",
    d:["Intervals at critical velocity, a pace between 10 km and 5 km race pace, as the main hard session.", "فترات بالسرعة الحرجة، بين سرعة سباق ١٠ كم وسرعة سباق ٥ كم، كحصة صعبة رئيسية."],
    s:["Runners who like exact paces, from 5 km to half marathon.", "العداؤون الذين يفضلون سرعات محددة، من ٥ كم إلى نصف الماراثون."] },
  { k:"magill", name:"Build Your Running Body", coach:["Pete Magill", "بيت ماجيل"], sport:"run",
    d:["Running plus short strength and mobility work, with extra recovery between hard days.", "الجري مع تمارين قصيرة للقوة والمرونة، وتعافٍ أطول بين الأيام الصعبة."],
    s:["Runners over 40 and runners prone to injury.", "العداؤون فوق الأربعين ومن يتعرضون للإصابة كثيرا."] },
  { k:"higdon", name:"Hal Higdon plans", coach:["Hal Higdon", "هال هيغدون"], sport:"run",
    d:["Simple, steady weeks with one long run that grows a little each week and a lighter week every third or fourth week.", "أسابيع بسيطة وثابتة فيها جري طويل يزيد قليلا كل أسبوع، وأسبوع أخف كل ثلاثة أو أربعة أسابيع."],
    s:["First half marathons and marathons, and runners who like simple plans.", "أول نصف ماراثون أو ماراثون، ومن يفضلون الخطط البسيطة."] },
  { k:"c25k", name:"Couch to 5K", coach:["Josh Clark and the NHS", "جوش كلارك وهيئة الخدمات الصحية البريطانية"], pl:2, research:true, sport:"run",
    d:["Nine weeks of three walk and run sessions a week, from one minute of running to 30 minutes without stopping.", "تسعة أسابيع من ثلاث حصص مشي وجري في الأسبوع، من دقيقة جري واحدة إلى ٣٠ دقيقة بلا توقف."],
    s:["Complete beginners and people returning after a long break.", "المبتدئون تماما والعائدون بعد انقطاع طويل."] },
  { k:"koop", name:"Training Essentials for Ultrarunning", coach:["Jason Koop", "جيسون كوب"], sport:"run",
    d:["Training built around the demands of your ultramarathon: long days on similar ground, fueling practice and time on your feet.", "تدريب مبني على متطلبات سباق الألترا: أيام طويلة على أرض مشابهة، وتجربة التغذية، والوقت على القدمين."],
    s:["Ultramarathon runners.", "عداؤو الألترا ماراثون."] },
  { k:"uphill", name:"Training for the Uphill Athlete", coach:["Scott Johnston, Steve House and Kilian Jornet", "سكوت جونستون وستيف هاوس وكيليان جورنيت"], pl:3, sport:"run",
    d:["A large aerobic base below the first threshold, plus strength endurance work for climbing.", "قاعدة هوائية كبيرة تحت العتبة الأولى، مع تمارين تحمل عضلي للصعود."],
    s:["Trail and mountain runners.", "عداؤو المسارات الجبلية والطرق الوعرة."] },
  { k:"purple_patch", name:"Purple Patch", coach:["Matt Dixon", "مات ديكسون"], sport:"tri",
    d:["Fewer, purposeful sessions, with strength work, recovery and sleep treated as part of training.", "حصص أقل وذات هدف، مع اعتبار تمارين القوة والتعافي والنوم جزءا من التدريب."],
    s:["Busy triathletes who want to train well on limited time.", "رياضيو الترايثلون المشغولون الذين يريدون تدريبا جيدا بوقت محدود."] },
  { k:"iron_fit", name:"Be Iron Fit", coach:["Don Fink", "دون فينك"], sport:"tri",
    d:["Long distance triathlon on limited hours: short focused weekday sessions and long sessions at the weekend.", "ترايثلون المسافات الطويلة بساعات محدودة: حصص قصيرة مركزة في أيام العمل وحصص طويلة في عطلة الأسبوع."],
    s:["70.3 and Ironman athletes with full time jobs.", "رياضيو ٧٠٫٣ والآيرونمان الذين يعملون بدوام كامل."] },
  { k:"time_crunched", name:"Time-Crunched Triathlete", coach:["Chris Carmichael and Jim Rutberg", "كريس كارمايكل وجيم روتبرغ"], pl:2, sport:"tri",
    d:["Fewer hours at higher intensity, with interval sessions in each sport.", "ساعات أقل بشدة أعلى، مع حصص فترات في كل رياضة."],
    s:["Sprint, Olympic and 70.3 athletes with about 8 hours a week or less.", "رياضيو السبرنت والأولمبي و٧٠٫٣ الذين لديهم نحو ٨ ساعات في الأسبوع أو أقل."] },
  { k:"going_long", name:"Going Long", coach:["Joe Friel and Gordo Byrn", "جو فريل وغوردو بيرن"], pl:2, sport:"tri",
    d:["Steady, durable training for long distance: long aerobic rides and runs, race intensity in build weeks and fueling practice.", "تدريب ثابت للمسافات الطويلة: ركوب وجري طويلان هوائيان، وشدة السباق في أسابيع البناء، وتجربة التغذية."],
    s:["70.3 and Ironman athletes.", "رياضيو ٧٠٫٣ والآيرونمان."] },
  { k:"swim_smooth", name:"Swim Smooth", coach:["Paul Newsome and Adam Young", "بول نيوسوم وآدم يونغ"], pl:2, sport:"tri",
    d:["Swim sessions chosen for your swimmer type, with critical swim speed sets. The bike and run follow the Arabian Method.", "حصص سباحة تناسب نمطك في السباحة، مع مجموعات بسرعة السباحة الحرجة. ويتبع الدراجة والجري المنهج العربي."],
    s:["Triathletes who want to improve the swim.", "رياضيو الترايثلون الذين يريدون تحسين السباحة."] },
  { k:"total_immersion", name:"Total Immersion swimming", coach:["Terry Laughlin", "تيري لافلين"], sport:"tri",
    d:["Swim technique for balance, a long body line and relaxed strokes. The bike and run follow the Arabian Method.", "تقنية سباحة للتوازن وامتداد الجسم وضربات مسترخية. ويتبع الدراجة والجري المنهج العربي."],
    s:["Adults who find swimming hard or tiring.", "البالغون الذين يجدون السباحة صعبة أو متعبة."] },
  { k:"power_meter", name:"Training and Racing with a Power Meter", coach:["Hunter Allen and Andrew Coggan", "هنتر ألن وأندرو كوغان"], pl:2, sport:"tri",
    d:["Bike sessions set by power from your FTP. The swim and run follow the Arabian Method.", "حصص الدراجة تُحدد بالقدرة انطلاقا من FTP الخاص بك. وتتبع السباحة والجري المنهج العربي."],
    s:["Triathletes with a power meter on the bike.", "رياضيو الترايثلون الذين لديهم مقياس قدرة على الدراجة."] }
];
function on(){ return !!FLAGS.methods && !!sb; }
function byKey(k){ for(var i = 0; i < METHODS.length; i++){ if(METHODS[i].k === k) return METHODS[i]; } return null; }
function methodWhy(k, p){ // same rules as method_block_reason in the database
  var d = p.race_distance, y = p.years_training, days = (p.train_days || []).length, M = byKey(k);
  if(k === "am" || k === "coach") return null;
  if(!M) return "unknown";
  if(!d) return "no_race";
  if(M.sport === "run" && M_RUN.indexOf(d) < 0) return "running_only";
  if(M.sport === "tri" && M_TRI.indexOf(d) < 0) return "triathlon_only";
  if(["pfitzinger","hansons"].indexOf(k) >= 0 && ["half_marathon","marathon"].indexOf(d) < 0) return "half_or_marathon";
  if(k === "canova" && d !== "marathon") return "marathon_only";
  if(["norwegian_dt","first","hudson","magness","tinman","higdon"].indexOf(k) >= 0 && d === "ultra") return "not_ultra";
  if(k === "koop" && d !== "ultra") return "ultra_only";
  if(k === "uphill" && ["half_marathon","marathon","ultra"].indexOf(d) < 0) return "long_run";
  if(k === "c25k" && ["3k","5k"].indexOf(d) < 0) return "five_k_only";
  if(k === "c25k" && ["lt1","1to2"].indexOf(y) < 0) return "new_runner";
  if(["iron_fit","going_long"].indexOf(k) >= 0 && ["70.3","ironman"].indexOf(d) < 0) return "long_tri";
  if(k === "time_crunched" && d === "ironman") return "not_ironman";
  if(k === "power_meter" && !p.has_power) return "power_meter";
  if(["norwegian_dt","canova","norwegian_tri"].indexOf(k) >= 0 && ["3to5","gt5"].indexOf(y) < 0) return "three_years";
  if(k === "hansons" && days < 5) return "five_days";
  return null;
}
function whyText(c){
  var m = { no_race:["Choose your race first.","اختر سباقك أولا."], running_only:["For running races.","لسباقات الجري."], half_or_marathon:["For a half marathon or a marathon.","لنصف الماراثون أو الماراثون."],
    marathon_only:["For a marathon.","للماراثون."], triathlon_only:["For triathlon races.","لسباقات الترايثلون."], not_ultra:["Not for an ultramarathon.","ليس للألترا ماراثون."],
    three_years:["Needs three or more years of training.","يحتاج إلى ثلاث سنوات تدريب أو أكثر."], five_days:["Needs five or more training days a week.","يحتاج إلى خمسة أيام تدريب أو أكثر في الأسبوع."],
    ultra_only:["For an ultramarathon.","للألترا ماراثون."], long_run:["For a half marathon, a marathon or an ultramarathon.","لنصف الماراثون أو الماراثون أو الألترا ماراثون."],
    five_k_only:["For a 3 km or 5 km race.","لسباق ٣ كم أو ٥ كم."], new_runner:["For runners with under two years of training.","للعدائين الذين لديهم أقل من سنتين من التدريب."],
    long_tri:["For a 70.3 or a full Ironman.","لسباق ٧٠٫٣ أو آيرونمان كامل."], not_ironman:["Not for a full Ironman.","ليس للآيرونمان الكامل."],
    power_meter:["Needs a power meter on your bike (set it under Equipment).","يحتاج إلى مقياس قدرة على دراجتك (حدده في قسم المعدات)."] }[c];
  return m ? L(m[0], m[1]) : L("Not available for your current settings.", "غير متاح بإعداداتك الحالية.");
}
function credit(M){ return L("Based on the published work of " + M.coach[0] + ". Not endorsed by " + M.coach[0].replace(/ and /, " or ") + ".", "مبني على أعمال " + M.coach[1] + " المنشورة، وليس معتمدا من" + (M.pl === 2 ? "هما" : M.pl ? "هم" : "ه") + "."); }
function standing(M){ return M.research ? L("How strong the evidence is: a coach's published method built on observational research and some trials.", "مستوى الدليل: منهج منشور لمدرب مبني على أبحاث رصدية وبعض التجارب.")
                                         : L("How strong the evidence is: a coach's published method, not tested in controlled trials.", "مستوى الدليل: منهج منشور لمدرب، لم يُختبر في تجارب مضبوطة."); }
function nameNode(M){ return el("bdi",{dir:"ltr", text:M.name}); }

var css = document.createElement("style");
css.textContent = [
".mtcur{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}",
".mtcur .grow{flex:1 1 220px;min-width:0}",
".mtname{font-weight:600;color:#0F1B2D;font-size:17px;margin:0}",
".mtgrp{margin:18px 0 6px;font-weight:600;color:#0F1B2D}",
".mtopt{display:flex;gap:12px;align-items:flex-start;padding:14px 0;border-bottom:1px solid #E5DED2;cursor:pointer}",
".mtopt:last-child{border-bottom:0}",
".mtopt input{margin-top:4px;width:20px;height:20px;flex:0 0 auto;accent-color:#0F1B2D}",
".mtopt .t{font-weight:600;color:#0F1B2D}",
".mtopt p{margin:4px 0 0;font-size:15px;line-height:1.55}",
".mtopt .cr{color:#5B6472;font-size:13px}",
".mtopt.off{cursor:default;opacity:.62}",
".mtopt .why{color:#8A5A00;font-size:14px}",
"[dir=rtl] .mtopt p{line-height:1.8}",
".mtbar{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}"
].join("\n");
document.head.appendChild(css);

function card(){
  var v = $("v-profile"), c = $("amMethod");
  if(c) return c;
  c = el("div",{cls:"card", id:"amMethod"});
  var hd = el("p",{cls:"micro", "data-toch":"", "data-area":"training"}); hd.appendChild(el("span",{"data-lang":"en", text:"How I am coached"})); hd.appendChild(el("span",{"data-lang":"ar", text:"كيف أتدرب"}));
  c.appendChild(hd); c.appendChild(el("div",{cls:"mtbody"}));
  var f = $("profForm"); f.parentNode.insertBefore(c, f);
  try{ areaApply(v); }catch(e){}
  // the card arrives after the page menu chose its first part; on a phone, open on the card, which is now the first part
  try{ if(window.innerWidth < 1024) delete TOCSEL["v-profile"]; tocBuild(); }catch(e){}
  return c;
}
function current(){ var p = STATE.profile || {}; return p.training_method || "am"; }
function draw(){
  if(!on() || !STATE.user || !STATE.profile) { var o = $("amMethod"); if(o) o.hidden = true; return; }
  var c = card(); c.hidden = false;
  var body = el("div",{cls:"mtbody"}), p = STATE.profile, cur = current(), M = byKey(cur);
  body.appendChild(el("p",{cls:"setlead", text:L("Choose who writes your plan. Every choice keeps the Arabian Method safety rules: the weekly limits, recovery after a race, heat and Ramadan. A change applies from your next weekly plan.",
    "اختر من يكتب خطتك. كل الخيارات تحافظ على قواعد السلامة في المنهج العربي: حدود الأسبوع والتعافي بعد السباق والحرارة ورمضان. يسري التغيير من خطتك الأسبوعية التالية.")}));
  if(!MT.open){
    var row = el("div",{cls:"mtcur"}), g = el("div",{cls:"grow"});
    if(M){ var n = el("p",{cls:"mtname"}); n.appendChild(nameNode(M)); g.appendChild(n); g.appendChild(el("p",{cls:"cr micro", text:credit(M)}));
      var why = methodWhy(cur, p); if(why) g.appendChild(el("p",{cls:"note", role:"status", text:L("This method no longer fits your settings: ", "لم يعد هذا المنهج يناسب إعداداتك: ") + whyText(why) + L(" Your plan follows the Arabian Method until you choose again.", " تتبع خطتك المنهج العربي حتى تختار من جديد.")})); }
    else g.appendChild(el("p",{cls:"mtname", text:L("Arabian Method", "المنهج العربي")}));
    if(!M) g.appendChild(el("p",{cls:"micro", text:L("Our own algorithm, built on published research.", "خوارزميتنا المبنية على الأبحاث المنشورة.")}));
    row.appendChild(g);
    var ch = el("button",{cls:"btn ghost small", type:"button", text:L("Change", "تغيير")}); ch.addEventListener("click", function(){ MT.open = true; draw(); });
    row.appendChild(ch); body.appendChild(row);
  } else body.appendChild(chooser(p, cur));
  var c2 = $("amMethod"); c2.replaceChild(body, c2.querySelector(".mtbody"));
}
function opt(name, value, checked, off, kids){
  var lab = el("label",{cls:"mtopt" + (off ? " off" : "")}), r = el("input",{type:"radio", name:"amMethod", value:value});
  r.checked = !!checked; r.disabled = !!off; lab.appendChild(r);
  var box = el("div"); kids.forEach(function(k){ box.appendChild(k); }); lab.appendChild(box); return lab;
}
function chooser(p, cur){
  var wrap = el("div",{role:"radiogroup", "aria-label":L("How I am coached", "كيف أتدرب")});
  wrap.appendChild(el("p",{cls:"mtgrp", text:L("Arabian Method", "المنهج العربي")}));
  wrap.appendChild(opt("am","am", cur === "am" || cur === "coach" || !byKey(cur), false, [el("span",{cls:"t", text:L("Arabian Method", "المنهج العربي")}),
    el("p",{text:L("Our own algorithm, built on published research and checked against what the best coaches do. It reads your sleep, training and the heat every day.", "خوارزميتنا المبنية على الأبحاث المنشورة والمراجعة مقابل ما يفعله أفضل المدربين. تقرأ نومك وتدريبك والحرارة كل يوم.")})]));
  wrap.appendChild(el("p",{cls:"mtgrp", text:L("A published method", "منهج منشور")}));
  wrap.appendChild(el("p",{cls:"micro", text:L("Your AI coach writes the week in the style of a well-known coach's published method.", "يكتب مدربك الذكي أسبوعك بأسلوب منهج منشور لمدرب معروف.")}));
  var tri = M_TRI.indexOf(p.race_distance) >= 0, list = METHODS.slice().sort(function(a, b){ return (methodWhy(a.k, p) ? 1 : 0) - (methodWhy(b.k, p) ? 1 : 0); });
  var notFit = null, nOff = list.filter(function(M){ return !!methodWhy(M.k, p); }).length;
  list.forEach(function(M){
    var why = methodWhy(M.k, p), t = el("span",{cls:"t"}); t.appendChild(nameNode(M));
    var kids = [t, el("p",{cls:"cr", text:credit(M)}), el("p",{text:L(M.d[0], M.d[1])}), el("p",{cls:"micro", text:L("Suits: ", "يناسب: ") + L(M.s[0], M.s[1])}), el("p",{cls:"cr", text:standing(M)})];
    if(why) kids.push(el("p",{cls:"why", text:whyText(why)}));
    var o = opt(M.name, M.k, cur === M.k, !!why, kids);
    if(!why){ wrap.appendChild(o); return; }
    if(!notFit){ // methods that do not fit this athlete's race or training stay folded, so the list stays short
      notFit = el("details",{cls:"fold sub mtoff", "data-shut":""});
      notFit.appendChild(el("summary",{},[el("span",{cls:"foldt", text:L("Methods that do not fit your race or training (" + nOff + ")", "مناهج لا تناسب سباقك أو تدريبك (" + arD(nOff) + ")")})]));
      wrap.appendChild(notFit);
    }
    notFit.appendChild(o);
  });
  if(FLAGS.coach_mode){
    wrap.appendChild(el("p",{cls:"mtgrp", text:L("My own coach", "مدربي الخاص")}));
    var lk = el("a",{href:"#profile", "data-go":"profile", text:L("Choose or invite your coach under My coach on your Profile", "اختر مدربك أو ادعه من قسم مدربي في ملفك الشخصي")});
    wrap.appendChild(el("p",{},[document.createTextNode(L("A checked human coach adjusts the plan your AI coach writes, within the same safety rules. ", "مدرب بشري تم التحقق منه يعدّل الخطة التي يكتبها مدربك الذكي، ضمن قواعد السلامة نفسها. ")), lk, document.createTextNode(L(".", "."))]));
  }
  var out = el("div"), bar = el("div",{cls:"mtbar"});
  var save = el("button",{cls:"btn", type:"button", text:L("Save my choice", "احفظ اختياري")}), cancel = el("button",{cls:"btn ghost", type:"button", text:L("Cancel", "إلغاء")});
  cancel.addEventListener("click", function(){ MT.open = false; draw(); });
  save.addEventListener("click", async function(){
    out.textContent = ""; var r = wrap.querySelector("input[name=amMethod]:checked"); var k = r ? r.value : "am";
    if(k === current()){ MT.open = false; draw(); return; }
    save.disabled = true;
    var res = await sb.from("profiles").update({ training_method:k }).eq("user_id", STATE.user.id).select("training_method").single();
    save.disabled = false;
    if(res.error){ var m = /method_blocked:(\w+)/.exec(res.error.message || ""); out.appendChild(el("p",{cls:"err on", role:"alert", text: m ? whyText(m[1]) : L("Your choice could not be saved just now. Please try again.", "تعذر حفظ اختيارك الآن. يرجى المحاولة مرة أخرى.")})); return; }
    STATE.profile.training_method = res.data.training_method; MT.open = false; draw();
    var c = $("amMethod"); c.querySelector(".mtbody").appendChild(el("p",{cls:"note cmok", role:"status", text:L("Saved. Your next weekly plan follows this choice.", "تم الحفظ. تتبع خطتك الأسبوعية التالية هذا الاختيار.")}));
  });
  bar.appendChild(save); bar.appendChild(cancel); wrap.appendChild(bar); wrap.appendChild(out);
  return wrap;
}
var _render = render;
render = function(v){ _render(v); if(v === "profile") setTimeout(draw, 0); };
var _flip = flipLang;
flipLang = function(e){ _flip(e); if(STATE.view === "profile") draw(); };
["langToggle","langToggle2"].forEach(function(id){ var a = $(id); if(a){ a.removeEventListener("click", _flip); a.addEventListener("click", flipLang); } });
var _loadUser = loadUser;
loadUser = async function(){ await _loadUser(); if(STATE.view === "profile") draw(); };
window.__methods = { list:function(){ return METHODS.map(function(m){ return m.k; }); }, why:methodWhy }; // read only, used by the browser tests
})();
/*METHODS-END*/
})();


/* ---------- app mode (25 Nov 2026): Home Screen app on iPhone and Android ---------- */
(function(){
  var html = document.documentElement, ua = navigator.userAgent || "";
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  if(standalone) html.classList.add("standalone");
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var phone = ios || /Android/.test(ua);
  var deferred = null, KEY = "am-install-hide";
  function dismissed(){ try{ return localStorage.getItem(KEY) === "1"; }catch(e){ return false; } }
  function draw(){
    var card = document.getElementById("installCard"), b1 = document.getElementById("installBtn"),
        b2 = document.getElementById("appInstall"), done = document.getElementById("appDone");
    if(done) done.hidden = !standalone;
    if(b1) b1.hidden = !deferred;
    if(b2) b2.hidden = !deferred || standalone;
    if(card) card.hidden = standalone || dismissed() || !phone;
  }
  window.addEventListener("beforeinstallprompt", function(e){ e.preventDefault(); deferred = e; draw(); });
  window.addEventListener("appinstalled", function(){ try{ if(window.amTrack) window.amTrack("app_installed", "app"); }catch(e){} deferred = null; try{ localStorage.setItem(KEY, "1"); }catch(e){} draw(); });
  document.addEventListener("click", function(e){
    if(e.target.closest("#installClose")){ try{ localStorage.setItem(KEY, "1"); }catch(err){} draw(); return; }
    if(e.target.closest("#installBtn, #appInstall") && deferred){
      var d = deferred; d.prompt();
      d.userChoice.then(function(){ deferred = null; draw(); }, function(){ deferred = null; draw(); });
    }
  });
  if("serviceWorker" in navigator){
    window.addEventListener("load", function(){ navigator.serviceWorker.register("/sw.js", { scope:"/" }).catch(function(){}); });
  }
  draw();
})();
/* Front page: scroll chapters, stories and reveal (builds 20261221h and 20261221k). Off for reduced motion. */
(function(){
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduce || !("IntersectionObserver" in window)) return;
  var root = document.documentElement;
  root.classList.add("storyon"); root.classList.add("rvon");
  var STAR = '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke="#E2A93B" stroke-width="6" stroke-linejoin="round"><rect x="-30" y="-30" width="60" height="60"/><rect x="-30" y="-30" width="60" height="60" transform="rotate(45)"/></g><circle r="9" fill="#E2A93B"/></svg>';
  function esc(t){ return String(t).replace(/[&<>"]/g, function(ch){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]; }); }
  function build(list, slides){
    if(!list || list.getAttribute("data-built")) return;
    list.setAttribute("data-built", "1"); list.classList.add("storied");
    var h = '<div class="storypin"><div class="storycard"><div class="stdots">' + slides.map(function(){ return "<i></i>"; }).join("") + "</div>";
    slides.forEach(function(sl, i){
      h += '<div class="stslide" data-i="' + i + '"><div class="sttext">' + (sl.n ? '<span class="stn">' + esc(sl.n) + "</span>" : "") + "<h3>" + esc(sl.h) + "</h3>" + (sl.p ? "<p>" + esc(sl.p) + "</p>" : "") + '</div><div class="stvis' + (sl.big ? " big" : "") + '">' + sl.vis + "</div></div>";
    });
    h += "</div></div>";
    var st = document.createElement("div"); st.className = "story"; st.setAttribute("aria-hidden", "true"); st.style.setProperty("--n", slides.length); st.innerHTML = h;
    list.parentNode.insertBefore(st, list.nextSibling);
  }
  function isAr(el){ return !!el.closest('[data-lang="ar"]'); }
  function waysVis(i, ar){
    if(i === 0) return '<div class="mstar">' + STAR + "</div>";
    if(i === 1) return '<ul class="mbooks"><li>Daniels\' Running Formula<span>Jack Daniels</span></li><li>Advanced Marathoning<span>Pete Pfitzinger</span></li><li>Triathlete\'s Training Bible<span>Joe Friel</span></li><li class="more">' + (ar ? "و٢٦ منهجا آخر" : "and 26 more") + "</li></ul>";
    return '<div class="mcoach"><div class="who"><span class="av">' + (ar ? "م" : "C") + "</span><div><b>" + (ar ? "مدربك" : "Your coach") + '</b><br><span class="ck">' + (ar ? "تم التحقق منه" : "Checked") + '</span></div></div><p class="ln">' + (ar ? "يرى خطتك وتمارينك بعد موافقتك فقط." : "Sees your plan and workouts only after you agree.") + '</p><p class="ln">' + (ar ? "قواعد السلامة تبقى مفعلة." : "The safety rules stay on.") + "</p></div>";
  }
  function insideVis(i, ar){
    if(i === 0) return '<div class="mapp"><div class="row"><span><b>' + (ar ? "جري سهل" : "Easy run") + "</b> " + (ar ? "٤٥ د" : "45 min") + '</span><span class="done">' + (ar ? "تم" : "Done") + '</span></div><div class="row"><span><b>' + (ar ? "جري العتبة" : "Threshold run") + "</b> " + (ar ? "٥٠ د" : "50 min") + "</span><span>" + (ar ? "غدا" : "Tomorrow") + "</span></div></div>";
    if(i === 1) return '<div class="mapp"><p class="ask">' + (ar ? "هل يمكن نقل جري الغد إلى الجمعة؟" : "Can I move tomorrow's run to Friday?") + '</p><div class="row">' + (ar ? "تم. نقلتها إلى الجمعة وبقي الأسبوع ضمن القواعد." : "Done. It is on Friday now, and the week stays within the rules.") + "</div></div>";
    var st = ar ? ["الأساس","البناء","الذروة","التخفيف","السباق"] : ["Base","Build","Peak","Taper","Race"];
    return '<div class="mapp"><div class="mroad">' + st.map(function(x, k){ return "<span" + (k === 2 ? ' class="on"' : "") + ">" + x + "</span>"; }).join("") + '</div><div class="row"><span>' + (ar ? "أسابيع متتالية" : "Weeks in a row") + "</span><b>" + (ar ? "٦" : "6") + "</b></div></div>";
  }
  function setup(){
    Array.prototype.forEach.call(document.querySelectorAll("#v-overview .lpways .lp3l"), function(ol){
      var ar = isAr(ol), lis = ol.querySelectorAll(":scope > li");
      build(ol, Array.prototype.map.call(lis, function(li, i){ return { n: ar ? "١٢٣"[i] : String(i + 1), h: (li.querySelector("b") || {}).textContent || "", p: (li.querySelector("span") || {}).textContent || "", vis: waysVis(i, ar) }; }));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#v-overview #science .lpl.fig"), function(ul){
      build(ul, Array.prototype.map.call(ul.querySelectorAll(":scope > li"), function(li){ return { h: (li.querySelector("h3") || {}).textContent || "", p: (li.querySelector("p") || {}).textContent || "", vis: (function(){ var t = ((li.querySelector(".lpn") || {}).textContent || "").trim(); return '<span class="stbig' + (t.length > 4 ? " long" : "") + '">' + esc(t) + "</span>"; })(), big: true }; }));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#v-overview #inside .lpl"), function(ul){
      var ar = isAr(ul);
      build(ul, Array.prototype.map.call(ul.querySelectorAll(":scope > li"), function(li, i){ var b = li.querySelector("b"), t = (li.textContent || "").replace(b ? b.textContent : "", "").trim(); return { h: b ? b.textContent.replace(/[:：]\s*$/, "") : "", p: t, vis: insideVis(i, ar) }; }));
    });
  }
  function stories(){ return Array.prototype.filter.call(document.querySelectorAll("#v-overview .story"), function(s){ return s.offsetParent !== null; }); }
  var ticking = false;
  function update(){
    ticking = false;
    stories().forEach(function(st){
      var r = st.getBoundingClientRect(), vh = window.innerHeight, span = Math.max(1, r.height - vh * 0.85);
      var p = Math.min(0.999, Math.max(0, -r.top / span)), card = st.querySelector(".storycard");
      var sl = card.querySelectorAll(".stslide"), dots = card.querySelectorAll(".stdots i"), n = sl.length, i = Math.min(n - 1, Math.floor(p * n));
      if(card.getAttribute("data-active") === String(i) && sl[i].classList.contains("on")) return;
      card.setAttribute("data-active", String(i));
      Array.prototype.forEach.call(sl, function(x, k){ x.classList.toggle("on", k === i); });
      Array.prototype.forEach.call(dots, function(x, k){ x.classList.toggle("on", k <= i); });
    });
  }
  window.addEventListener("scroll", function(){ if(!ticking){ ticking = true; requestAnimationFrame(update); } }, { passive:true });
  window.addEventListener("resize", update);
  var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add("rvin"); io.unobserve(e.target); } }); }, { rootMargin:"0px 0px -8% 0px", threshold:0.08 });
  function mark(){
    var sel = "#v-overview .lps > .ck-wrap > *, #v-overview .lpwith, #v-overview .lpl li, #v-overview .lps h2, #v-overview .pvform, #v-overview .lpbig, #v-overview .lp3m";
    Array.prototype.forEach.call(document.querySelectorAll(sel), function(el){
      if(el.classList.contains("rv") || el.closest(".story") || el.querySelector(".story") || el.closest(".storied")) return;
      var par = el.parentElement, k = par ? Array.prototype.indexOf.call(par.children, el) : 0;
      if(el.tagName === "LI") el.style.transitionDelay = Math.min(k, 4) * 90 + "ms";
      el.classList.add("rv"); io.observe(el);
    });
  }
  function start(){ setup(); mark(); update(); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* The film at the top of the front page (24 December 2026). One tap plays it with sound; nothing of it loads before the tap.
   The narration is English, so the Arabic page shows each line in Arabic under the picture. */
(function(){
  var v=document.getElementById("filmV"),b=document.getElementById("filmPlay"),s=document.getElementById("filmSub"); if(!v||!b) return;
  var L=[[0.4,5.4,"النوم والعمل والحر والسفر تغيّر كل أسبوع تدريبي."],[5.9,9.2,"هذا هو المنهج العربي."],[9.7,17.2,"يبدأ بمحادثة من دقيقتين مع مدربك."],[17.4,25.2,"يصل أسبوعك الأول خلال دقائق، ويذهب إلى ساعتك."],[25.4,28.7,"بعد ليلة نوم قصيرة، تصبح حصة الغد أسهل."],[28.8,32.3,"وفي يوم حار أو مغبر، تنتقل الحصة إلى الداخل."],[32.6,38.2,"تابع لياقتك والوقت المتوقع لسباقك أسبوعا بعد أسبوع."],[41.9,44.8,"تدرّب أو درّب بالعلم."],[45.2,48.2,"المنهج العربي."]],first=s?s.textContent:"";
  b.addEventListener("click",function(){ b.hidden=true; v.controls=true; var p=v.play(); if(p&&p.catch) p.catch(function(){ b.hidden=false; v.controls=false; }); v.focus(); });
  v.addEventListener("ended",function(){ v.controls=false; b.hidden=false; if(document.fullscreenElement&&document.exitFullscreen) document.exitFullscreen(); v.load(); if(s) s.textContent=first; });
  if(s) v.addEventListener("timeupdate",function(){ if(v.ended||b.hidden===false) return; var t=v.currentTime,x=""; for(var i=0;i<L.length;i++) if(t>=L[i][0]&&t<L[i][1]) x=L[i][2]; s.textContent=x||"\u00a0"; });
})();
