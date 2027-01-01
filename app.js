(function(){
var $=function(s){return document.querySelector(s)};
var SLOTS=[['fast','صائم'],['bf_before','قبل الفطار'],['bf_after','بعد الفطار'],['ln_before','قبل الغداء'],['ln_after','بعد الغداء'],['dn_before','قبل العشاء'],['dn_after','بعد العشاء'],['bed','قبل النوم'],['other','عشوائي']];
var SLOT_LABEL={sn:'سناك'}, SLOT_ORD={sn:6.5}; SLOTS.forEach(function(s,i){SLOT_LABEL[s[0]]=s[1]; SLOT_ORD[s[0]]=i});
function ketOnly(e){return !!(e.ketT&&e.glucose==null&&!(e.apidra>0)&&!(e.tresiba>0)&&!(e.meal&&e.meal.length))}
function slotLbl(e){if(ketOnly(e))return 'اختبار كيتون'; if(e.slot==='bed'&&e.tresiba>0&&!(e.glucose!=null)&&!(e.apidra>0)){var h=e.tresibaTime?Number(String(e.tresibaTime).slice(0,2)):(e.d?e.d.getHours():new Date(e.ts).getHours()); return 'ترسيبا - '+((h>=4&&h<16)?'صباحًا':'مساءً')} return SLOT_LABEL[e.slot]||''}
function dayOrder(a,b){var ka=lk(a.d), kb=lk(b.d); return ka<kb?-1:ka>kb?1:(a.d-b.d)}
var NEEDLE={new:'سن قلم جديد',reuse:'نفس سن القلم'};
var SITES=[['ab_r','بطن يمين'],['ab_l','بطن شمال'],['th_r','رجل يمين'],['th_l','رجل شمال'],['ar_r','ذراع يمين'],['ar_l','ذراع شمال']];
var SITE_LABEL={}; SITES.forEach(function(x){SITE_LABEL[x[0]]=x[1]});
var DEFSUPP=[{k:'omega',n:'أوميجا',g:'bf',pc:30},{k:'milga',n:'ميلجا أدفانس',g:'bf',pc:30},{k:'calmag',n:'كال ماج',g:'ln',pc:30},{k:'d3',n:'فيتامين D3',g:'ln',pc:30}];
var SUPPS=DEFSUPP.map(function(x){return [x.k,x.n]});
var SUPP_LABEL={vit:'فيتامينات'}; SUPPS.forEach(function(x){SUPP_LABEL[x[0]]=x[1]});
var PREMEAL=['bf_before','ln_before','dn_before'];
var KET_U={neg:'سالب',small:'قليل',mod:'متوسط',large:'كبير'};
var DEFAULT_CHECKS=[{n:'عيون',d:null,m:12},{n:'كلى',d:null,m:12},{n:'غدة درقية',d:null,m:12},{n:'فحص القدم',d:null,m:12}];
var BEFORE=['fast','bf_before','ln_before','dn_before'];
var LOC='ar-EG-u-nu-latn', DAY=864e5;

/* ====== food database: merged from the two PDF tables ====== */
var DB=[], BY={};
function pushFood(o){o.i=DB.length; DB.push(o); if(o.k)BY[o.k]=o}
/* core list: key|name|portion|carbs per portion|grams per portion|e (estimate) */
var CORE_TXT=[
'qar|جبنة قريش|ربع كوب (30 جم)|0',
'egg|بيضة|بيضة|0',
'sal|سلطة|كوب|5',
'ful|فول مدمس|4 ملاعق (75 جم)|15|75',
'bread|رغيف بلدي|رغيف|60|120',
'sote|خضار سوتيه|نص كوب|5',
'chick|ربع فرخة مشوية|ربع فرخة|0',
'rice|رز أبيض|ملعقتين مليانين (50 جم)|15|50',
'basm|رز بسمتي|3 ملاعق (54 جم)|15|54',
'veg|خضار مطهي|نص كوب|5',
'liver|كبدة|حصة (100 جم)|5|100',
'meat|لحمة|حصة|0',
'fish|سمك|حصة|0',
'fruit|ثمرة فاكهة (اكتب الاسم)|ثمرة أو نص كوب|15',
'yog|زبادي|علبة صغيرة (110 جم)|7.5',
'pasta|مكرونة|ملعقتين مليانين (50 جم)|15|50',
'pot|بطاطس مشوية|ربع ثمرة (85 جم)|15|85',
'tuna|تونة|علبة|0',
'mahshi|محاشي ورق عنب|3 أصابع متوسطة (80 جم)|15|80',
'mosa|مسقعة|حصة صغيرة|15||e',
'cheese|جبنة|30 جم|0',
'burger|برجر|ساندوتش|30||e',
'pizza|بيتزا|شريحة (1/8 وسط سميكة)|30',
'crepe|كريب سادة|60 جم|15|60',
'bech|مكرونة بشاميل|ثلث قطعة (110 جم)|15|110',
'shaw|شاورما|ساندوتش|30||e',
'sweets|حلويات (تقدير)|قطعة صغيرة|30||e',
'milk|كوب لبن|كوب (250 مل)|12.5',
'molo|ملوخية|كوب (187 مل)|15|187'
];
CORE_TXT.forEach(function(l){var p=l.split('|'); pushFood({k:p[0],g:'أكلك المعتاد',n:p[1],d:p[2],c:Number(p[3]),w:Number(p[4])||0,e:p[5]==='e'})});
BY.egg.un={u:'بيضة',s:1,d:'بيضة'};
/* "point" tables: name|description|grams for one point (15 g carbs) */
function pts(g,t){t.split('\n').forEach(function(l){l=l.trim(); if(!l)return; var p=l.split('|'); pushFood({g:g,n:p[0],d:p[1]||'',c:15,w:Number(p[2])||0})})}
/* tables with carbs per piece: name|description|carbs|e */
function crb(g,t){t.split('\n').forEach(function(l){l=l.trim(); if(!l)return; var p=l.split('|'); pushFood({g:g,n:p[0],d:p[1]||'',c:Number(p[2]),w:0,e:p[3]==='e'})})}

pts('خبز',
'بقسماط||25\nبقسماط مطحون ناعم||21\nعيش الذرة||27\nعيش بلدي أبيض||30\nعيش بلدي أسمر||30\nعيش بلدي محمص||27\nعيش شامي||26\nعيش فينو الفرن||27\nعيش فينو المطاعم||25');
crb('خبز',
'توست|شريحة (30 جم)|15\nوافل أو بانكيك|قطعة صغيرة|15\nكورن فلاور أو دقيق|3 ملاعق كبيرة|15\nرقاق أو جلاش|3 قطع|15');
pts('أرز ومكرونة ونشويات',
'أرز أبيض مصري|ملعقتين مليانين|50\nأرز مصري بالشعرية|ملعقتين مليانين|50\nأرز مصري صيادية|ملعقتين مليانين|50\nأرز بسمتي أسمر|3 ملاعق مليانة|65\nبرغل مطبوخ|4 ملاعق|80\nشعرية محمرة أو مسلوقة|4 ملاعق|60\nلسان عصفور|5 ملاعق|48\nنودلز|شوكتين مليانين|43\nكشري|3 ملاعق|60\nفريك مطبوخ|2 ملعقة مليانة|50\nكسكسي مطبوخ|3 ملاعق كبيرة|70\nمكرونة بالصلصة الحمرا|3 ملاعق|60\nمكرونة بصوص الأجبان|4 ملاعق كبيرة|88\nمكرونة بولونيز (صوص اللحم)|3 ملاعق كبيرة|75\nمكرونة رافيولي محشوة لحم|2 ملعقة كبيرة|50\nلازانيا|قطعة بحجم ورقة كوتشينة|80');
crb('أرز ومكرونة ونشويات',
'شوفان مطبوخ|نص كوب|15\nكورن فليكس (حبوب جاهزة)|ثلاثة أرباع كوب|15\nبليلة|3 ملاعق كبيرة|15\nذرة مطبوخة (حبوب)|ثلث كوب|15');
pts('بقوليات',
'بسلة مسلوقة|4 ملاعق مليانة|94\nحمص|3 ملاعق|56\nعدس أسمر (بجبة)|4 ملاعق مليانة|75\nعدس أصفر|4 ملاعق مليانة|75\nفاصوليا بيضاء|3 ملاعق|60\nفاصوليا حمراء|3 ملاعق|65\nفاصوليا سوداء||62\nلوبيا|4 ملاعق مليانة|72\nطعمية|3 صغيرة أو 2 وسط أو 1 كبيرة|55\nشوربة عدس|ثلث كوب (136 مل)|136');
pts('خضار ونشويات الخضار',
'بطاطس مسلوقة||75\nبطاطس بوريه (باللبن والزبدة)||88\nبطاطس مقلية أو محمرة|حوالي 15 صباع رفيع|47\nبطاطس نص مقلية (معبأة)|حوالي 15 صباع|47\nبطاطا مشوية بقشرها||68\nبطاطا مسلوقة بقشرها||100\nبنجر مسلوق||150\nجزر مسلوق|4 متوسط|200\nجزر نيء|3 متوسط|150\nبسلة بالجزر مطبوخة||116\nبصل مقشر أو أخضر||167\nباذنجان مشوي أو مقلي||250\nباذنجان مقلي بخلطة النيئة (دقيق ولبن وبيض)||137\nقرنبيط مقلي بخلطة النيئة||168\nمحشي فلفل رومي|فلفلاية وسط|68\nمحشي كوسة أو باذنجان|صباع متوسط أو 2 صغيرين|105\nمحشي ورق عنب أو كرنب|3 أصابع متوسطة أو 6 صغيرة|80\nقرع عسلي مسلوق (يقطين)||300\nذرة محمصة||71');
pts('خضار (كارب قليل)',
'بامية مطبوخة (من غير الصوص)||300\nبروكلي على البخار||376\nبروكلي مسلوق أو نيء||300\nجرجير||300\nخرشوف مسلوق||250\nخس||752\nخيار||600\nسبانخ مطبوخة||376\nطماطم||555\nطماطم مجففة||27\nفاصوليا خضراء على البخار||300\nفاصوليا خضراء مطبوخة||335\nفلفل رومي||376\nقرنبيط مسلوق||376\nكرنب مسلوق||300\nكوسة مطبوخة||600\nمشروم||752\nملوخية مطبوخة|كوب (187 مل)|187');
pts('فاكهة',
'أفوكادو بدون بذر وقشر||200\nأناناس طازج||115\nبابايا|ثمرة صغيرة|150\nبرتقال بدون قشر|ثمرة متوسطة|115\nبرقوق|4 وسط|137\nبطيخ|3 قطع كبيرة|188\nبلح|3 بلحات|20\nتفاح|ثمرة متوسطة|107\nتوت أحمر|نص كوب|125\nتوت أزرق|نص كوب|100\nتوت أسود|ثلثين كوب|150\nتوت بري|نص كوب|125\nتين برشومي|2 وسط|79\nتين شوكي|2 وسط|166\nجوافة|ثمرة وسط|107\nحرنكش||136\nخوخ|2 صغيرة أو 1 كبيرة|150\nرمان (حب)|نص كوب|80\nعنب|10 حبات|83\nفراولة|10 حبات صغيرة|215\nكاكا|نص ثمرة كبيرة|75\nكريز|12 حبة|94\nكمثرى|ثمرة متوسطة|94\nكنتالوب|نص ثمرة وسط|166\nكيوي|ثمرة كبيرة|100\nمانجو|نص كوب|94\nمشمش|4 ثمرات|125\nموز|ثمرة صغيرة (نص كبيرة)|65\nيوسفي|2 ثمرة صغيرة|115');
crb('فاكهة',
'جريب فروت|نص ثمرة كبيرة|15\nمشمش مجفف|8 أنصاف|15\nفواكه مجففة|2 ملعقة كبيرة|15');
crb('عصائر ومشروبات',
'عصير تفاح|نص كوب|15\nعصير فاكهة مشكل 100%|ثلث كوب|15\nعصير عنب|ثلث كوب|15\nعصير جريب فروت|نص كوب|15\nعصير برتقال|نص كوب|15\nعصير أناناس|نص كوب|15\nعصير فاكهة أو ليموناضة|كوب (250 جم)|30\nمشروب طاقة|علبة (250 جم)|30\nصودا عادية|علبة|38\nمشروبات رياضة|كوب|15\nشيكولاتة ساخنة عادية|كيس|22\nشيكولاتة ساخنة بدون سكر|كيس|15');
pts('مكسرات وتسالي',
'صنوبر|ملء قبضتين|115\nلوز مقشر||75\nعين جمل مقشر||100\nفستق مقشر||56\nفول سوداني مقشر|ملء قبضة|100\nلب أسمر|ملء قبضتين|83\nلب سوري||83\nلب أبيض||137\nكستناء (أبو فروة)||28\nبندق||88\nكاجو||50\nفشار بدون زيت||24\nفشار بالزيت||31\nفشار المايكروويف||41\nجوز هند مبشور|3 ملاعق مليانة|65\nسمسم محمص|3 ملاعق مليانة|58\nترمس|كوب|215\nتمر (بدون نوى)|3 تمرات|20\nقراسيا (برقوق مجفف)|3 حبات|24\nقمر الدين||17\nمشمشية (مشمش مجفف)|4 حبات|25\nتينية (تين مجفف)|2 حبة|24\nزبيب (عنب مجفف)|ملعقة طعام|20\nمكسرات مشكلة|نص كوب|68');
pts('لبن وزبادي',
'حليب (كامل أو قليل أو منزوع الدسم)|كوب وثلث (320 مل)|320\nحليب الصويا|كوب وثلث (320 مل)|320\nحليب جوز الهند|كوب (250 مل)|250\nحليب بودرة مجفف|38 جم|38\nحليب مكثف|ملعقة ونص كبيرة|28\nزبادي بلدي كامل الدسم سادة|علبتين (220 جم)|220\nلبنة|ثلاثة أرباع كوب (200 جم)|200');
crb('لبن وزبادي',
'لبن بالشوكولاتة|كوب|30\nلبن بالأرز (خالي الدسم)|كوب|15\nزبادي بالفواكه (سموذيس)|280 جم|45\nزبادي مخلوط بعصير|كوب|30\nلبن صويا (لايت أو كامل)|كوب|15');
pts('شوربة وسلطات',
'شوربة بصل فرنسية|نص كوب|100\nشوربة خضار|كوب تقريبًا (200 جم)|200\nشوربة فطر بالكريمة|نص كوب|100\nشوربة لسان عصفور|5 ملاعق مع أي مرق|48\nسلطة باذنجان بالطحينة|كوب|100\nسلطة بطاطس بالمايونيز|نص كوب|50\nسلطة بقوليات|نص كوب|60\nسلطة بنجر|كوب|150\nسيزر سلاط|كوب|200\nكول سلو|كوب|100');
pts('حلويات',
'أرز باللبن|نص كوب|65\nأم علي|3 ملاعق كبيرة|50\nأيس كريم|نص كوب|80\nتشيز كيك||40\nتيراميسو||50\nجاتوه بالشوكولاتة||40\nجاتوه بالكريمة||60\nجيلي سادة|نص كوب|100\nحلاوة طحينية|ملعقة كبيرة|25\nعسل أسود|ملعقة كبيرة|20\nفطيرة تفاح||40\nكاسترد|نص كوب زبادي بلدي|50\nكريم كراميل||18\nمهلبية|ثلث كوب|70\nنوتيلا|ملعقة كبيرة|25\nهريسة بالمكسرات||25\nبسبوسة شربات زيادة|2 قطعة|25\nبسبوسة شربات قليل|3 قطع وسط|38\nبقلاوة نمورة بالمكسرات|قطعة كبيرة أو 2 صغيرة|27\nبلح الشام|2 قطعة|25\nجلاش بالكريمة|قطعة صغيرة|30\nدانش|قطعة أصغر من كف اليد|30\nقطايف بالمكسرات|2 وسط|30\nكب كيك|واحدة صغيرة|28\nكنافة بالجبنة|مربع وسط|50\nكنافة بالقشطة|ثلث متوسط|42\nكنافة بالمكسرات|مربع وسط|30\nكيك|شريحة رفيعة بحجم كف اليد|28\nلقمة القاضي|3 وحدات|30');
crb('حلويات',
'عسل أبيض أو نحل|ملعقة كبيرة|15|e\nمربى أو جيلي|ملعقة كبيرة|15\nسكر|ملعقة كبيرة (أو 3 صغيرة)|15\nكاتشب أو باربيكيو|3 ملاعق صغيرة|15\nدونت أو كيك سادة|واحدة متوسطة (50 جم)|22\nمفن|ربع مفن (30 جم)|15\nدنش|واحدة (70 جم)|38\nبراوني صغيرة|30 جم|15\nكوكيز بالشوكولاتة|2 صغيرة|15\nبودنج عادي|نص كوب|30\nفطيرة باي بالفواكه|سدس فطيرة 20 سم|45\nآيس كريم خالي الدسم|نص كوب|22\nآيس كريم لايت أو بدون سكر|نص كوب|15\nشربات|نص كوب|30');
pts('بيتزا ومعجنات ووجبات برة',
'بيتزا (1/8 كبيرة رفيعة)|نقطتين|30\nأصابع دجاج مقلي بقسماط|5 أصابع|75\nبانيه (سمك أو فراخ أو بوفتيك)|قطعة 8×8 تقريبًا|150\nجلاش باللحم|قطعة بحجم ورقة كوتشينة|50\nرقاق|قطعة بحجم الكوتشينة|32\nسمبوسك|2 قطعة|50\nفتة|3 ملاعق|65\nكريب سادة بدون حشو||60\nكبدة بقري أو ضاني متشوحة|6 شرائح|300\nكبدة بقري بانيه|2 شريحة|100\nمكرونة بشاميل|ثلث قطعة|110\nممبار|قطعة 10 سم|60\nناجتس|4 قطع وسط|100\nهوت دوج مقلي|كوب|100');
crb('بيتزا ومعجنات ووجبات برة',
'بيتزا (1/8 رفيعة صغيرة)|شريحة|22.5');
crb('منتجات سوبر ماركت (للقطعة)',
'أستروس كريسب بالشوكولاتة والفول السوداني||25\nأولكر بسكوت محشو بالبلح||25\nبرنش باتية بالجبنة والزيتون||40\nبرنش باتية جامبو بالجبنة البيضا||33\nبرنش باتية جامبو بالبسطرمة||46\nبرنش باتية جامبو بالجبنة الحارة||34\nبرنش جامبو كرواسون بالشوكولاتة||37\nبرنش ساندويتش غرقان بالجبنة البيضا||49\nبرنش ساندويتش غرقان بالجبنة الرومي||43\nبرنش ساندويتش غرقان بالجبنة والفلفل الحار||35.5\nبرنش ساندويتش غرقان بكريمة الشوكولاتة||51\nبرنش ساندويتش غرقان بمربى فراولة||54\nبسكوت بيمبو بالشوكولاتة||19\nبسكوت لمبادا ويفر بالشوكولاتة||13\nبسكويت بالزبدة جود داي||15\nبسكويت سادة نايس||23\nبسكويت كتاكيتو الشمعدان||17\nبسكويت ميني كتاكيتو الشمعدان||15\nتودو براوني (قطعة كيك شوكولاتة)||24.5\nتورتا ميجا كيكة بالشوكولاتة||15\nتوينكيز بالشوكولاتة||13.8\nتوينكيز بكريمة الفراولة||23\nدوريتوس بالجبنة ناتشوز||48\nدومتي ساندويتش فيتا بلس سادة||60\nراز ميني كب كيك بقطع الشوكولاتة||22\nرقائق البطاطس SPUDS||21\nالشمعدان ويفر محشو (شوكولاتة)||12\nشيبسي زنجر كنتاكي||37.5\nشيتوس بفس||35.5\nشيتوس حار نار||34.5\nفريسكا بسكوت شوكو ستيك (2 قطعة)||12\nفلامنكو بالشطة والليمون||42\nفلامنكو ذرة بالجبنة المتبلة||42\nكادبوري ديري ميلك شوكو أوريو||22\nكادبوري ديري ميلك شوكو دي لايت||22\nكادبوري بالبندق (أصغر وزن)||5\nكرانشي بالشطة والليمون||30\nكورونا بيمبو بسكويت بالشوكولاتة||19\nكورونا شوكولاتة دارك||12\nكوكونتي كوفرتينا جوز هند بالشوكولاتة||27.5\nمندولين بسكوت بالكراميل والشوكولاتة||17\nمولتو فينو بالشوكولاتة بالبندق||53\nمولتو مجنم حشو أكتر||46\nمولتو مجنم تشيز كيك فراولة||51.5\nمولتو ميني بالشوكولاتة||21.5\nمولتو ميني بالبندق||28\nمولتو ميني ماجنم||44\nنايس بسكويت بجوز الهند||23\nهوهوز بالكريمة والكاكاو||16\nهوهوز بجيلي الفراولة||16\nوافل بالكراميل ستروب وافل||18');
crb('مخبوزات العيد',
'بتيفور سادة|30 جم = نقطة|15\nبرازق بالسمسم|25 جم = نقطة|15\nبسكوت بالعجوة|24 جم = نقطة|15\nبسكوت نشادر سادة|22 جم = نقطة|15\nبيتيفور بالمربى والفرماسيل|20 جم = نقطة|15\nغريبة|24 جم = نقطة|15\nكحك العيد بالسكر|20 جم = نقطة|15\nكحك العيد بدون حشو وبدون سكر|22 جم = نقطة|15\nمعمول بالعجوة|22 جم = نقطة|15\nمعمول بالمكسرات|30 جم = نقطة|15');
/* extra items from the Hamad Medical Corporation food-exchange table (1 starch exchange = 15 g carbs) */
[['أرز ومكرونة ونشويات','سميد مطبوخ','نص كوب'],['أرز ومكرونة ونشويات','هريس مطبوخ','نص كوب'],['أرز ومكرونة ونشويات','جريش مطبوخ','نص كوب'],['خبز','بسكويت سادة (غير محلى)','4 حبات صغيرة']].forEach(function(r){pushFood({g:r[0],n:r[1],d:r[2],c:15,w:0,s:'hamad'})});
pushFood({g:'مكسرات وتسالي',n:'فشار جاهز',d:'',c:5,w:0,s:'hamad',un:{u:'كوب',s:1,d:'3 أكواب = حصة (15 جم كارب)'}});
/* extra items from the Oman Ministry of Health carbohydrate-counting guide */
[['بقوليات','حمص بالطحينية','ثلث كوب',15],['بيتزا ومعجنات ووجبات برة','سمبوسة','3 حبات صغيرة',15],['بيتزا ومعجنات ووجبات برة','فطاير','3 قطع صغيرة',15],['بيتزا ومعجنات ووجبات برة','كبة كبيرة','1 حبة كبيرة',15],['حلويات','فوشار بالكراميل أو العسل','كوب',30],['حلويات','كيك مافن','قطعة صغيرة',30]].forEach(function(r){pushFood({g:r[0],n:r[1],d:r[2],c:r[3],w:0,s:'om'})});
/* fix per-gram weights for the two groups above that carry 15 g per point */
DB.forEach(function(f){if(f.g==='مخبوزات العيد'){var m=/^(\d+)/.exec(f.d); if(m)f.w=Number(m[1]); f.d='نقطة = '+f.w+' جم'}});


/* أصناف مضافة من لقطات شاشة */
pushFood({g:'لبن وزبادي',n:'جبنة الموزاريلا من حليب كامل الدسم',d:'',c:15,w:750});
pushFood({g:'لبن وزبادي',n:'جبنة بارميزان المبشورة',d:'',c:15,w:375});
pushFood({g:'مكسرات وتسالي',n:'بطاطس شيبسي (بالجرام)',d:'',c:15,w:30});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'جلاش باللحمة المفرومة',d:'',c:15,w:50});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'الفسيخ المصري',d:'',c:15,w:156});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'كرشة مطبوخة',d:'',c:15,w:750});
pushFood({g:'مخبوزات العيد',n:'بسكوت النشادر / بسكوت العيد',d:'',c:15,w:22});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'كشك',d:'',c:15,w:60});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'محشي الكوسا (كوسة)',d:'',c:15,w:107});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'كفتة الأرز بالصلصة',d:'',c:15,w:93});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'صينية البطاطس بالفرن',d:'مكتوبة مسقعة في الصورة',c:15,w:115});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة جناح (فراخ) كنتاكي الخلطة الأصلية',d:'5 أجنحة = نقطة',c:3.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة صدر دجاج (فراخ) كنتاكي الخلطة الأصلية',d:'صدر ونصف = نقطة',c:11.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة فخذ Extra Crispy Chicken',d:'3 قطع = نقطة',c:5.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة صدر دجاج (فراخ) كنتاكي ناشفيل',d:'القطعة = 1.5 نقطة',c:21.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة جناح دجاج (فراخ مشوي كنتاكي)',d:'لا تحتسب بنقاط',c:0.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة صدر دجاج (فراخ) كنتاكي مشوي',d:'لا تحتسب بنقاط',c:1.0,w:0});
pushFood({pk:'قطعة',g:'بيتزا ومعجنات ووجبات برة',n:'قطعة تندر دجاج (فراخ كنتاكي مقرمش)',d:'3 قطع = نقطة',c:8.0,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'دجاج (فراخ) ليتل ساندويتش من كنتاكي',d:'السندويتش = نقطتين',c:27.0,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'ساندوتش دجاج (فراخ حار من كنتاكي)',d:'السندويتش = 3.5 نقطة',c:49.0,w:0});
pushFood({pk:'وجبة',g:'بيتزا ومعجنات ووجبات برة',n:'وجبة فيموس بول كنتاكي',d:'الوجبة = نقطتين',c:27.0,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'كريب شيش طاووق صغير 115 جرام',d:'السندويتش = نقطة',c:12.7,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'كريب شيش طاووق كبير 204 جرام',d:'السندويتش = 1.5 نقطة',c:22.7,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا بالجبنة وزن 105 جرام',d:'الشريحة = 2.4 نقطة',c:35.7,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا بالجبنة الإضافية وزن 105 جرام',d:'الشريحة = 2.3 نقطة',c:34.7,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا بالبيبروني وزن 105 جرام',d:'الشريحة = 2.4 نقطة',c:35.5,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا بالسجق وزن 105 جرام',d:'الشريحة = 2.4 نقطة',c:35.5,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا باللحوم والخضار وزن 105 جرام',d:'الشريحة = 1.7 نقطة',c:25.9,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا بالخضار وزن 105 جرام',d:'الشريحة = 1.9 نقطة',c:29.8,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا مارغريتا وزن 105 جرام',d:'الشريحة = 1.8 نقطة',c:26.9,w:0});
pushFood({pk:'شريحة',g:'بيتزا ومعجنات ووجبات برة',n:'شريحة بيتزا صقلية وزن 105 جرام',d:'الشريحة ≈ نقطتين',c:29.3,w:0});
pushFood({pk:'طبق',g:'بيتزا ومعجنات ووجبات برة',n:'طبق سلطة سيزر بالدجاج 100 جرام',d:'100 جم',c:6.0,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'سندويتش مخ مقلي 100 جرام',d:'السندويتش = 1.5 نقطة',c:21.9,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'سندويتش باذنجان مقلي 100 جرام',d:'السندويتش = نقطتين',c:31.9,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'سندويتش كبدة مقلي 100 جرام',d:'السندويتش = نقطتين',c:29.7,w:0});
pushFood({pk:'ساندويتش',g:'بيتزا ومعجنات ووجبات برة',n:'سندويتش جمبري مقلي 100 جرام',d:'السندويتش = نقطتين',c:29.1,w:0});
pushFood({pk:'كيس',g:'منتجات سوبر ماركت (للقطعة)',n:'دوريتوس (وزن الكيس 68-78 جم)',d:'الكيس = 3.2 نقطة',c:48.0,w:0});
pushFood({pk:'كيس',g:'منتجات سوبر ماركت (للقطعة)',n:'بطاطس شيبسي (كيس)',d:'الكيس = 2.6 نقطة',c:40.0,w:0});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'الرنجة',d:'لا تُحتسب بنقاط',c:0,w:0});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'لسان البقر مطبوخ',d:'لا تُحتسب بنقاط',c:0,w:0});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'لحم مفروم مطبوخ (معصج) 30% دهون',d:'لا تُحتسب بنقاط',c:0,w:0});
pushFood({g:'بيتزا ومعجنات ووجبات برة',n:'سمك سردين معلب بالزيت',d:'لا تُحتسب بنقاط',c:0,w:0});

/* ready meals: [group, name, [[key, portions], ...]] */
var PRESETS=[
 ['bf','فول وبيض وعيش',[['ful',2],['egg',2],['sal',1],['bread',0.5]]],
 ['bf','قريش وبيض وعيش',[['qar',1],['egg',2],['sal',1],['bread',0.5]]],
 ['bf','زبادي وفاكهة وعيش',[['yog',2],['fruit',1],['bread',0.25]]],
 ['bf','جبنة وبيض وسلطة',[['cheese',1],['egg',2],['sal',1],['bread',0.25]]],
 ['ln','فرخة مشوية ورز وخضار',[['chick',1],['rice',3],['sote',1],['sal',1]]],
 ['ln','سمك ورز بسمتي وسلطة',[['fish',1],['basm',3],['sal',1],['veg',1]]],
 ['ln','كبدة وبطاطس مشوية',[['liver',1],['pot',2],['sal',1]]],
 ['ln','ملوخية ولحمة ورز',[['molo',1],['meat',1],['rice',2]]],
 ['ln','مكرونة وتونة وسلطة',[['pasta',3],['tuna',1],['sal',1]]],
 ['ln','محاشي وفرخة',[['mahshi',3],['chick',1],['sal',1]]],
 ['ln','مسقعة وعيش',[['mosa',1],['bread',0.5],['sal',1]]],
 ['ln','مكرونة بشاميل وسلطة',[['bech',3],['sal',1]]],
 ['dn','تونة وسلطة وعيش',[['tuna',1],['sal',1],['bread',0.25]]],
 ['dn','جبنة وبيض (كارب قليل)',[['cheese',1],['egg',2],['sal',1]]],
 ['dn','لحمة وخضار سوتيه',[['meat',1],['sote',2],['sal',1]]],
 ['dn','زبادي وقريش وسلطة',[['yog',1],['qar',1],['sal',1]]],
 ['dn','كريب وجبنة وسلطة',[['crepe',2],['cheese',1],['sal',1]]],
 ['sn','ثمرة فاكهة',[['fruit',1]]],
 ['sn','كوب لبن',[['milk',1]]],
 ['sn','زبادي',[['yog',1]]],
 ['sn','قريش وسلطة',[['qar',1],['sal',1]]]
];

/* extra snack presets (packaged snacks from the food table) */
['بسكويت سادة نايس','شيتوس بفس','دوريتوس بالجبنة ناتشوز','توينكيز بالشوكولاتة','كادبوري ديري ميلك شوكو أوريو','مولتو ميني بالشوكولاتة','هوهوز بالكريمة والكاكاو','تودو براوني (قطعة كيك شوكولاتة)','بسكويت بالزبدة جود داي','رقائق البطاطس SPUDS'].forEach(function(n,i){
  var f=DB.filter(function(x){return x.n===n})[0]; if(f){BY['sn'+i]=f; PRESETS.push(['sn',n.replace(' (قطعة كيك شوكولاتة)',''),[['sn'+i,1]]])}
});
var GROUPS=[['bf','فطار'],['ln','غداء'],['dn','عشاء'],['sn','سناك']];

var nf=new Intl.NumberFormat('en',{maximumFractionDigits:1});
function fmt(n){return nf.format(n)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function pad(n){return String(n).padStart(2,'0')}
function dayKey(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
var SHIFT=4*36e5; /* the sugar day starts at 4 AM */
function modeOf(a){var c={},b=null,bn=0; a.forEach(function(v){c[v]=(c[v]||0)+1; if(c[v]>bn||(c[v]===bn&&v>b)){bn=c[v]; b=v}}); return b}
function penLeft(d){if(!d)return null; var o=new Date(d+'T12:00:00'); return 28-Math.floor((Date.now()-o.getTime())/DAY)}
function penStock(kind,E){
  var cnt=settings['stock'+kind], at=settings['stockAt'+kind]; if(!(cnt>0)||!at)return null; E=E||prep();
  var f=kind==='A'?'apidra':'tresiba', st=new Date(at).getTime(), now=Date.now(), used=0, sum=0, first=now, hist=0;
  E.forEach(function(e){if(!(e[f]>0))return; var t=e.d.getTime(); if(t<first)first=t; hist+=e[f]; if(t>=st)used+=e[f]; if(now-t<14*DAY)sum+=e[f]});
  var daily=kind==='A'?(settings.fixBf||0)+(settings.fixLn||0)+(settings.fixDn||0):(settings.plan||0);
  if(!(daily>0))daily=sum/Math.max(3,Math.min(14,(now-first)/DAY));
  var left=Math.max(0,cnt*300-used);
  return {left:left,hist:hist,days:daily>0?Math.floor(left/daily):null};
}
function stockTxt(){
  var el=$('#stocktxt'); if(!el)return; var h='';
  if(authed&&role!=='view'&&(mode!=='cloud'||settingsLoaded)){var ch=false,nl=toLocalInput(new Date()); ['A','T'].forEach(function(k){if(settings['stock'+k]>0&&!settings['stockAt'+k]){settings['stockAt'+k]=nl; ch=true}}); if(ch)persistSettings()}
  [['A','أبيدرا'],['T','ترسيبا']].forEach(function(x){var i=penStock(x[0]); if(!i)return;
    var used=Math.round(i.hist), total=Math.round(i.left+i.hist), cur=0, pct=total>0?(used>0?Math.max(2,Math.min(100,Math.round(used/total*100))):0):0, pn=Math.round(i.left/30)/10, lim=settings.stockDays||14, low=i.days!==null?i.days<=lim:i.left<=300;
    h+='<div class="stripline"><b>'+x[1]+': '+pn+' قلم</b><span>المتبقي '+Math.round(i.left)+' · المستخدم '+Math.round(used)+' من '+Math.round(total)+' وحدة'+(i.days!==null?' · يكفي '+i.days+' يومًا':'')+'</span></div><div class="stripbar'+(low?' low':'')+'"><i style="width:'+pct+'%"></i></div>';
  });
  el.innerHTML=h||'اكتب عدد الأقلام ليعمل الحساب.';
}
function penLeftTxt(){var el=$('#penleft'); if(!el)return; var a=penLeft(settings.penAStart), t=penLeft(settings.penTStart), p=[]; if(a!==null)p.push('أبيدرا: '+(a<0?'انتهى موعده':'المتبقي '+a+' يومًا')); if(t!==null)p.push('ترسيبا: '+(t<0?'انتهى موعده':'المتبقي '+t+' يومًا')); el.textContent=p.join(' · ')}
function ageTxt(){var b=settings&&settings.birth; if(!b)return ''; var d=new Date(b+'T12:00:00'),n=new Date(); if(isNaN(d)||d>n)return ''; var y=n.getFullYear()-d.getFullYear(), m=n.getMonth()-d.getMonth(); if(n.getDate()<d.getDate())m--; if(m<0){y--; m+=12} return y+' سنة'+(m?' و '+m+' شهر':'')}
function fixedDoses(E){
  var f=function(sl){return modeOf(E.filter(function(e){return e.slot===sl&&e.apidra>0&&!e.corr}).map(function(e){return e.apidra}))};
  return {bf:settings.fixBf>0?settings.fixBf:f('bf_before'),ln:settings.fixLn>0?settings.fixLn:f('ln_before'),dn:settings.fixDn>0?settings.fixDn:f('dn_before'),tr:settings.plan>0?settings.plan:modeOf(E.filter(function(e){return e.tresiba>0}).map(function(e){return e.tresiba}))};
}
function lk(d){return dayKey(new Date(d.getTime()-SHIFT))}
function dlog(d){return dayLong(new Date(d.getTime()-SHIFT))}
function toLocalInput(d){return dayKey(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())}
function timeStr(d){return d.toLocaleTimeString(LOC,{hour:'numeric',minute:'2-digit'})}
function dayLong(d){return d.toLocaleDateString(LOC,{weekday:'long',day:'numeric',month:'long'})}
function dayFull(d){return d.toLocaleDateString(LOC,{day:'numeric',month:'long',year:'numeric'})}
function relDay(d){
  var t=new Date(), y=new Date(t.getTime()-DAY);
  if(lk(d)===lk(t))return 'اليوم';
  if(lk(d)===lk(y))return 'امبارح';
  return d.toLocaleDateString(LOC,{weekday:'long',day:'numeric',month:'short'});
}
function midnight(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()}
function norm(s){
  return String(s).replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/[۰-۹]/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)}).replace(/[٫,،]/g,'.').trim();
}
function num(s){var t=norm(s); if(t==='')return null; var n=Number(t); return isFinite(n)?n:NaN}
function newId(){return 'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function r5(x){return Math.round(x*2)/2}
function r1(x){return Math.round(x*10)/10}

var LS_E='ysg-entries-v1', LS_S='ysg-settings-v1', LS_P='ysg-pin-v1', LS_D='ysg-dismissed-v1';
function lsGet(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}

var DEFAULTS={low:90,high:250,fastLow:75,fastHigh:150,plan:null,icr:null,icrBf:null,icrLn:null,icrDn:null,isf:null,target:null,maxd:null,scale:[],suppOmega:false,suppVit:false,omegaAt:null,vitAt:null,a1cDate:null,a1cVal:null,ketHigh:null,ketHours:null,ketExp:null,stripN:null,stripStart:null,needleN:null,needleUsed:null,needleStart:null,cgm:false,carbMode:false,myFoods:[],foodOv:{},meals:[],mealNo:[],medGot:null,stockAtA:null,stockAtT:null,stockA:null,stockT:null,primeU:null,stockDays:null,penAStart:null,penTStart:null,fixBf:null,fixLn:null,fixDn:null,birth:null,wt:null,ht:null,bps:null,bpd:null,bodyDate:null,visitLast:null,visitNext:null,visitNote:null};
var entries=[], settings=Object.assign({},DEFAULTS);
var mode='local', pin=lsGet(LS_P,''), weeksShown=1, loaded=false, netErr=false, started=false, authed=false, tab='add', tAsked=false;
function normPin(x){return String(x||'').replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-0x660)}).replace(/[\u06F0-\u06F9]/g,function(c){return String(c.charCodeAt(0)-0x6F0)}).trim()}
pin=normPin(pin);
var mealItems=[], shownAlertId=null, syncErr='', role='edit', prot=false;

var FAST_RNG={get lo(){var v=+settings.fastLow; return v>0?v:75}, get hi(){var v=+settings.fastHigh; return v>0?v:150}};
function rngOf(slot){return slot==='fast'?FAST_RNG:{lo:settings.low,hi:settings.high}}
function status(v,slot){
  var r=rngOf(slot);
  if(v<r.lo)return ['low','منخفض'];
  if(v>r.hi)return ['high','مرتفع'];
  return ['ok','في المعدل'];
}
function prep(){
  return entries.filter(function(e){return e&&e.ts}).map(function(e){var o=Object.assign({},e); o.d=new Date(e.ts); return o})
    .filter(function(e){return !isNaN(e.d)}).sort(function(a,b){return a.d-b.d});
}
function chkIco(){return '<svg class="ckx" viewBox="0 0 24 24" aria-hidden="true"><circle class="ckc" cx="12" cy="12" r="11"/><path class="ckp" d="M7 12.5l3.2 3.2L17 8.8" pathLength="1"/></svg>'}
var tt; function toast(m){var el=$('#toast'); var okm=/^(حُفظ|حُفظت|سُجّل|أُضيف|تم)/.test(m); if(okm)el.innerHTML=chkIco()+'<span>'+esc(m)+'</span>'; else el.textContent=m; el.classList.toggle('ok',okm); el.classList.add('show'); clearTimeout(tt); tt=setTimeout(function(){el.classList.remove('show')},2800)}

function adviceFor(v,slot){
  var R=rngOf(slot);
  if(v<54)return 'هبوط شديد. اتبع خطة الطبيب للهبوط فورًا، وإن كان الطفل غير واعٍ أو لا يستطيع البلع فاطلب الإسعاف.';
  if(v<R.lo)return 'اتبع خطة الطبيب للهبوط (كارب سريع) وأعد القياس بعد حوالي 15 دقيقة.';
  if(v>=300)return 'مرتفع جدًا. اتبع خطة الطبيب (مثل قياس الكيتونات) وتواصل معه إن استمر الارتفاع أو ظهرت أعراض.';
  if(v>R.hi)return 'اتبع خطة الطبيب للتصحيح، وراجع آخر جرعة أبيدرا، وأعد القياس حسب خطته.';
  return '';
}

/* ---------- server ---------- */
function ApiError(code){this.code=code}
async function api(body,qs){
  var r;
  try{
    r=await fetch('/api/data'+(qs||''),{method:body?'POST':'GET',headers:{'content-type':'application/json','x-pin':encodeURIComponent(pin||'')},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  }catch(e){throw new ApiError('net')}
  if(r.status===401)throw new ApiError('auth');
  if(r.status===429){var j429=await r.json().catch(function(){return {}}); var e429=new ApiError('locked'); e429.wait=j429.wait||900; throw e429}
  var ct=r.headers.get('content-type')||'';
  if(ct.indexOf('json')<0)throw new ApiError(r.status===404||r.ok?'noapi':'net');
  var j=await r.json().catch(function(){return {}});
  if(r.status===403&&j.error==='read_only')throw new ApiError('readonly');
  if(!r.ok&&/^cgm_/.test(j.error||''))throw new ApiError(j.error);
  if(!r.ok)throw new ApiError(j.error==='no_ai_key'?'noaikey':j.error==='ai_failed'?'aifail':j.error==='bad_key'?'badkey':j.error==='bad_image'?'badimage':j.error==='bad_pin_format'?'pinformat':j.error==='storage_not_configured'?'storage':j.error==='pin_not_configured'?'pinenv':(r.status===404?'noapi':'net'));
  return j;
}
var LS_Q='ysg-queue-v1', LS_SNAP='ysg-snap-v2';
function qGet(){return lsGet(LS_Q,[])}
function mergeQueue(){qGet().forEach(function(d){entries=entries.filter(function(e){return e.id!==d.id}).concat([d])})}
var settingsLoaded=false;
var cgSn=null, cgmReady=false, cgmInfo=null, SENSOR_DAYS=15;
function cgmStat(){
  var box=$('#cgmbox'); if(!box)return; var on=!!($('#scgm')&&$('#scgm').checked); box.hidden=!on; if(!on)return;
  var sd=$('#ssensor')&&$('#ssensor').value||settings.sensorStart||'', se=$('#cgmsen'), ls=$('#cgmlast'), wr=$('#cgmwarn'), now=Date.now();
  if(sd){var st=new Date(sd+'T00:00:00'), day=Math.floor((now-st.getTime())/864e5)+1, left=SENSOR_DAYS-day;
    se.textContent=day<1?'السينسر لم يُركَّب بعد.':left<0?'انتهت مدة السينسر ('+SENSOR_DAYS+' يومًا). استبدله.':left===0?'اليوم آخر يوم للسينسر (اليوم '+SENSOR_DAYS+' من '+SENSOR_DAYS+').':'اليوم '+day+' من '+SENSOR_DAYS+'. المتبقي '+left+' يوم.'}
  else se.textContent='اكتب تاريخ التركيب لتعرف المدة المتبقية.';
  var ok=cgmInfo&&cgmInfo.ok, er=cgmInfo&&cgmInfo.err;
  ls.textContent=ok?'آخر قراءة سُحبت: '+new Date(ok).toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'لم تُسحب قراءة من الحساس بعد.';
  var w='';
  if(er&&(!ok||er.at>ok))w=(CGM_MSG[er.c]||'فشلت آخر محاولة سحب.')+' راجع الربط.';
  else if(ok&&now-ok>2*864e5)w='لم تُسحب قراءة منذ '+Math.floor((now-ok)/864e5)+' أيام. تأكد أن الربط ما زال يعمل.';
  wr.textContent=w; wr.hidden=!w;
}
function cgmUI(early){
  var on=!!settings.cgm, b=$('#cgmbtn'), st=$('#cgmst');
  if(!early)try{cgmStat()}catch(_){}
  if(early){try{var c=JSON.parse(localStorage.getItem('ysg-cgm-v1')||'null'); if(c){on=!!c.on; cgmReady=!!c.ready; if(b)b.hidden=!(on&&cgmReady&&!document.body.classList.contains('ro'))}}catch(_){} return}
  try{localStorage.setItem('ysg-cgm-v1',JSON.stringify({on:on,ready:cgmReady}))}catch(_){}
  if(b)b.hidden=!(on&&cgmReady&&role==='edit');
  if(st){var c=$('#scgm'); st.hidden=!(c&&c.checked); st.textContent=cgmReady?'الربط بالحساس: مفعّل.':'الربط بالحساس: غير مفعّل (يحتاج إعدادًا على Vercel).'}
}
/* انتهت مدة السينسر ولم يُركَّب غيره: «أستخدم جهاز قياس مستمر» تتقفل ويرجع التطبيق لتنبيهات القراءة العادية */
var _cgmOffDone=null;
function cgmAutoOff(){
  if(!settings.cgm||!settings.sensorStart||role!=='edit'||!authed||!loaded)return;
  if(_cgmOffDone===settings.sensorStart)return;
  var st=new Date(settings.sensorStart+'T00:00:00'), day=Math.floor((Date.now()-st.getTime())/864e5)+1;
  if(!(day>SENSOR_DAYS+1))return;                       /* يوم سماح بعد آخر يوم */
  var ok=cgmInfo&&cgmInfo.ok;
  if(ok&&Date.now()-ok<12*36e5)return;                  /* لسه بيسحب قراءات = اتركبله سينسر جديد ولم يُحدَّث التاريخ */
  _cgmOffDone=settings.sensorStart;
  settings.cgm=false; try{persistSettings()}catch(_){}
  var c=$('#scgm'); if(c)c.checked=false;
  try{cgmUI()}catch(_){}
  toast('انتهى السينسر. أُغلق «استخدام جهاز قياس مستمر».');
}
var CGM_MSG={cgm_not_configured:'الربط بالحساس غير مُعدّ بعد.',cgm_net:'تعذّر الاتصال بخدمة الحساس. حاول مرة أخرى.',cgm_version:'خدمة الحساس تطلب تحديث الإعداد (LIBRE_VERSION).',cgm_login:'بيانات دخول الحساس غير صحيحة.',cgm_noconn:'لا يوجد حساب متابَع في الحساس.',cgm_noreading:'لا توجد قراءة متاحة الآن.'};
document.addEventListener('click',async function(e){
  var b=e.target.closest&&e.target.closest('#cgmbtn'); if(!b||b.disabled)return;
  b.disabled=true; var t0=b.textContent; b.textContent='جارٍ القراءة…';
  try{
    var r=await api({action:'cgm'});
    if(r&&r.ok){
      cgmInfo={ok:Date.now(),err:null}; try{cgmStat()}catch(_){}
      if(r.ageMin>10){toast('آخر قراءة قديمة (من '+r.ageMin+' دقيقة). لم تُكتب.')}
      else{cgSn=Number(r.mg); var g=$('#g'); g.value=String(r.mg); g.dispatchEvent(new Event('input',{bubbles:true})); toast('تم سحب القراءة')}
    }else toast(CGM_MSG[r&&r.error]||'تعذّرت القراءة من الحساس.');
  }catch(x){toast(CGM_MSG[x&&x.code]||'تعذّرت القراءة من الحساس.')}
  b.disabled=false; b.textContent=t0;
});
document.addEventListener('change',function(e){
  if(e.target&&e.target.id==='ssensor'){try{cgmStat()}catch(_){}return}
  if(!e.target||e.target.id!=='scgm')return;
  settings.cgm=!!e.target.checked; try{persistSettings()}catch(_){} cgmUI(); try{render()}catch(_){}
});
cgmUI(true);
function applyServer(j){
  if(!j.__snap)settingsLoaded=true;
  if(!j.__snap&&!j.partial)lsSet(LS_SNAP,{entries:j.entries||[],settings:j.settings||null,role:j.role,protected:j.protected});
  cgmReady=!!j.cgmReady; if(j.cgmInfo)cgmInfo=j.cgmInfo; entries=j.entries||[]; mergeQueue(); role=j.role==='view'?'view':'edit'; prot=!!j.protected;
  document.body.classList.toggle('ro',role==='view'); if(role==='view'&&tab==='add')tab='log'; renderSecurity();
  if(j.settings)settings=Object.assign({},DEFAULTS,j.settings,{scale:Array.isArray(j.settings.scale)?j.settings.scale:[]});
  cgmUI();
}
/* a calm card at the top when another phone has saved something new */
var nbItems=[], nbTimer=null, nbEl=null;
function nbLine(e){
  var p=[]; if(e.glucose!=null)p.push('سكر '+e.glucose);
  var sl=''; try{sl=slotLbl(e)}catch(_){} if(sl)p.push(sl);
  if(e.glucose==null&&e.carbs>0)p.push('كارب '+e.carbs);
  var s=p.join(' · '), tm=''; try{tm=timeStr(new Date(e.ts)).replace(/\s/g,'\u00A0')}catch(_){}
  return s+(tm?(s?'\u00A0·\u00A0':'')+tm:'');
}
function nbDoses(e){
  var d=[];
  function u(x){x=+x; var s=String(x); if(x===1)return 'وحدة واحدة'; if(x===2)return 'وحدتان'; if(x>=3&&x<=10&&x%1===0)return s+' وحدات'; return s+' وحدة'}
  if(e.apidra>0)d.push((e.corr?'جرعة تصحيحية: ':'أبيدرا: ')+u(e.apidra));
  if(e.tresiba>0)d.push('تريسيبا: '+u(e.tresiba));
  return d;
}
function nbHide(){clearTimeout(nbTimer); nbItems=[]; if(nbEl){nbEl.classList.remove('on'); setTimeout(function(){if(nbEl&&!nbEl.classList.contains('on'))nbEl.hidden=true},300)}}
function nbShow(list){
  if(!nbEl){
    nbEl=document.createElement('div'); nbEl.className='nbn'; nbEl.setAttribute('role','status'); nbEl.setAttribute('aria-live','polite'); nbEl.hidden=true;
    nbEl.innerHTML='<span class="nbi" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/><path d="M9.5 8.5l1.8 1.8 3.2-3.4"/></svg></span><div class="nbt"><em class="nbe">من جهاز آخر</em><b></b><small></small><div class="nbc"></div></div><div class="nbg" hidden><strong></strong></div><div class="nba"><button type="button" class="nbv">عرض</button><button type="button" class="nbx" aria-label="إغلاق"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>';
    document.body.appendChild(nbEl);
    nbEl.querySelector('.nbx').addEventListener('click',nbHide);
    nbEl.querySelector('.nbv').addEventListener('click',function(){nbHide(); go('log')});
  }
  nbItems=nbItems.concat(list).slice(-20);
  var last=nbItems[nbItems.length-1], ds=[]; nbItems.forEach(function(e){ds=ds.concat(nbDoses(e))});
  var nn=nbItems.length;
  nbEl.querySelector('b').textContent=nn===1?'أُضيف تسجيل جديد':nn===2?'أُضيف تسجيلان جديدان':nn<=10?'أُضيفت '+nn+' تسجيلات جديدة':'أُضيف '+nn+' تسجيلًا جديدًا';
  var sm=[], sl0=''; try{sl0=slotLbl(last)}catch(_){} if(sl0)sm.push(sl0); else if(last.glucose==null&&last.carbs>0)sm.push('كارب '+last.carbs);
  var tm0=''; try{tm0=timeStr(new Date(last.ts)).replace(/\s/g,'\u00A0')}catch(_){} if(tm0)sm.push(tm0);
  nbEl.querySelector('small').textContent=(nn>1?'آخر تسجيل: ':'')+sm.join('\u00A0·\u00A0');
  var gb=nbEl.querySelector('.nbg'); if(last.glucose!=null){gb.hidden=false; gb.querySelector('strong').textContent=String(last.glucose); gb.setAttribute('aria-label','قراءة السكر '+last.glucose)} else gb.hidden=true;
  nbEl.querySelector('.nbc').innerHTML=ds.map(function(t){return '<span class="nbd">'+esc(t)+'</span>'}).join('');
  nbEl.hidden=false; void nbEl.offsetWidth; nbEl.classList.add('on');
  clearTimeout(nbTimer); nbTimer=setTimeout(nbHide,12000);
}
async function refresh(){
  try{
    var seen={}; entries.forEach(function(e){seen[e.id]=1}); var had=entries.length>0;
    var j=await api(); applyServer(j); netErr=false; syncSettingsInputs(); render();
    if(had){var now=Date.now(), fresh=entries.filter(function(e){var t=Date.parse(e.ts); return !seen[e.id]&&t>now-12*3600e3&&t<now+3600e3}).sort(function(a,b){return Date.parse(a.ts)-Date.parse(b.ts)}); /* كارت «تسجيل جديد من جهاز آخر» مُلغى بطلب المستخدم */}
  }catch(e){if(mode==='cloud'){netErr=true; renderStore()}}
}
(function(){
  var y0=null, dy=0, busy=false, el=document.createElement('div'); el.id='ptr'; el.setAttribute('aria-hidden','true'); document.body.appendChild(el);
  function reset(){el.style.opacity='0'; el.style.transform='translate(-50%,-40px)'}
  reset();
  document.addEventListener('touchstart',function(e){
    var t=e.target; y0=null; dy=0;
    if(busy||e.touches.length!==1||(window.scrollY||document.documentElement.scrollTop)>0)return;
    if(document.querySelector('.sdlg')||smOpen()||(t.closest&&t.closest('input,textarea,select,[contenteditable]')))return;
    y0=e.touches[0].clientY;
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(y0==null)return; dy=e.touches[0].clientY-y0;
    if((window.scrollY||document.documentElement.scrollTop)>0){y0=null; reset(); return}
    if(dy<=0){reset(); return}
    var p=Math.min(dy,110); el.classList.remove('spin'); el.style.setProperty('--rot',(dy*3)+'deg'); el.style.opacity=String(Math.min(1,dy/60)); el.style.transform='translate(-50%,'+(p*0.5-20)+'px)';
  },{passive:true});
  document.addEventListener('touchend',function(){
    if(y0==null)return; var go=dy>=80; y0=null; dy=0;
    if(!go){reset(); return}
    busy=true; snd('pull'); el.classList.add('spin'); el.style.opacity='1'; el.style.transform='translate(-50%,30px)';
    Promise.resolve(refresh()).catch(function(){}).then(function(){busy=false; el.classList.remove('spin'); reset()});
  },{passive:true});
})();
(function(){
  var x0=null,y0=null,t0=0, TABSWIPE=false; /* page swipe between tabs is off: it clashed with swipe-to-delete */
  document.addEventListener('touchstart',function(e){
    x0=null; if(!TABSWIPE||e.touches.length!==1||document.querySelector('.sdlg')||smOpen()||!authed)return;
    var t=e.target; if(t.closest&&t.closest('input,textarea,select,[contenteditable],#tabs'))return;
    for(var n=t;n&&n!==document.body;n=n.parentElement){if(n.scrollWidth>n.clientWidth+4&&/(auto|scroll)/.test(getComputedStyle(n).overflowX))return}
    x0=e.touches[0].clientX; y0=e.touches[0].clientY; t0=Date.now();
  },{passive:true});
  document.addEventListener('touchend',function(e){
    if(x0==null)return; var c=e.changedTouches[0], dx=c.clientX-x0, dy=c.clientY-y0; x0=null;
    if(Math.abs(dx)<90||Math.abs(dy)>Math.abs(dx)*0.5||Date.now()-t0>700)return;
    var bs=[].filter.call(document.querySelectorAll('#tabs button'),function(b){return getComputedStyle(b).display!=='none'}).sort(function(x,y){var o=['log','add','report','ask','set'];return o.indexOf(x.dataset.go)-o.indexOf(y.dataset.go)}); if(bs.length<2)return;
    var i=-1; bs.forEach(function(b,k){if(b.dataset.go===tab)i=k}); if(i<0)return;
    var n=i+(dx>0?1:-1); if(n<0||n>=bs.length)return;
    go(bs[n].dataset.go);
  },{passive:true});
})();
/* first paint uses the last 60 days; the full history arrives right after and replaces it (the offline copy is only written from a full load) */
async function loadRest(first,tries){
  tries=tries||0; var known={}; (first.entries||[]).forEach(function(e){known[e.id]=1});
  try{
    var full=await api(); var have={}; (full.entries||[]).forEach(function(e){have[e.id]=1});
    var extra=entries.filter(function(e){return !known[e.id]&&!have[e.id]});   /* saved on this phone while the rest was loading */
    applyServer(full); extra.forEach(function(d){entries=entries.filter(function(e){return e.id!==d.id}).concat([d])});
    netErr=false; render();
  }catch(e){ if(tries<3)setTimeout(function(){loadRest(first,tries+1)},4000*(tries+1)); }
}
async function start(first){
  try{
    var j=await api(null,'?days=60'); mode='cloud'; applyServer(j); ready();
    if(j.partial)loadRest(j);
  }catch(e){
    if(e.code==='auth'){showGate(first?'':'الرقم السري غير صحيح، حاول مرة أخرى.'); return}
    if(e.code==='locked'){showGate('محاولات خاطئة كثيرة. انتظر '+Math.max(1,Math.ceil((e.wait||900)/60))+' دقيقة ثم حاول مرة أخرى.'); return}
    var snap=lsGet(LS_SNAP,null);
    if(e.code==='net'&&snap&&snap.entries){mode='cloud'; netErr=true; snap.__snap=true; applyServer(snap); ready(); return}
    syncErr=e.code||'net'; mode='local'; entries=lsGet(LS_E,[]); var s=lsGet(LS_S,null); if(s)settings=Object.assign({},DEFAULTS,s); ready();
  }
}
function showGate(msg){
  authed=false; loaded=true; $('#gate').hidden=false; $('#gate').classList.remove('tabhide'); $('#gerr').textContent=msg||''; $('#tabs').hidden=true; applyTab(); renderStore();
}
function renderSecurity(){
  var el=$('#secstat'); if(!el)return;
  $('#authEdit').placeholder=prot?'اتركه فارغًا إن لم ترد تغييره':'4 أرقام على الأقل';
  $('#logout').hidden=!prot;
  el.textContent=mode==='local'?'الحماية بالأرقام متاحة عند اتصال البرنامج بالخادم.':prot?'الحماية مفعّلة. أي هاتف جديد يجب أن يكتب الرقم.':'لا يوجد رقم سري بعد، أي شخص لديه الرابط يستطيع أن يرى ويعدّل. حدّد رقمًا الآن.';
}
async function saveAuth(){
  var ep=normPin($('#authEdit').value)||(prot?pin:''), vp=normPin($('#authView').value), err=$('#secerr'); err.textContent='';
  if(mode!=='cloud'){err.textContent='يجب أن يكون البرنامج متصلًا بالخادم.'; return}
  if(ep.length<4){err.textContent='يجب أن يكون رقم التعديل 4 أرقام على الأقل.'; return}
  if(vp&&(vp.length<4||vp===ep)){err.textContent='يجب أن يكون رقم المتابعة 4 أرقام على الأقل ومختلفًا عن رقم التعديل.'; return}
  var b=$('#authSave'); b.disabled=true;
  try{
    await api({action:'setauth',editPin:ep,viewPin:vp||null});
    pin=ep; lsSet(LS_P,pin); prot=true; $('#authEdit').value=''; $('#authView').value=''; renderSecurity(); toast('حُفظت الأرقام. ستطلب باقي الهواتف الرقم.');
  }catch(e){err.textContent=e.code==='pinformat'?'الأرقام غير مقبولة. جرّب أرقامًا أخرى.':'تعذّر الحفظ. حاول مرة أخرى.'}
  finally{b.disabled=false}
}
$('#kt').addEventListener('change',ketUI); $('#ku').addEventListener('change',ketUI); $('#kv').addEventListener('input',ketUI);
$('#authSave').addEventListener('click',saveAuth);
async function exportBackup(){
  var m=$('#bkmsg'); m.textContent='';
  try{
    var j=mode==='cloud'?await api():{entries:entries,settings:settings};
    var blob=new Blob([JSON.stringify({app:'sugar-tracker',v:1,exported:new Date().toISOString(),entries:j.entries||[],settings:j.settings||null},null,1)],{type:'application/json'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='sugar-backup-'+lk(new Date())+'.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},3000);
    m.textContent='اتنزّلت نسخة فيها '+(j.entries||[]).length+' تسجيل.';
  }catch(e){m.textContent='تعذّر تنزيل النسخة. حاول مرة أخرى.'}
}
async function importBackup(file){
  var m=$('#bkmsg'); m.textContent='';
  try{
    var data=JSON.parse(await file.text());
    var list=Array.isArray(data)?data:data.entries;
    if(!Array.isArray(list)||!list.length){m.textContent='هذا الملف ليس نسخة احتياطية صحيحة.'; return}
    if(!(await askC('ستتم إضافة '+list.length+' تسجيل (والتسجيلات الموجودة بنفس الرقم ستُحدَّث). هل تكمل؟','نعم، أكمل','إلغاء')))return;
    if(mode!=='cloud'){m.textContent='يجب أن يكون البرنامج متصلًا بالخادم.'; return}
    var n=0, sk=0;
    for(var i=0;i<list.length;i+=500){
      var r=await api({action:'import',entries:list.slice(i,i+500),settings:i===0&&!Array.isArray(data)&&data.settings?data.settings:undefined});
      n+=r.imported||0; sk+=r.skipped||0;
    }
    await refresh();
    m.textContent='اترجّع '+n+' تسجيل'+(sk?' (واتخطّى '+sk+' غير صالح)':'')+'.';
  }catch(e){m.textContent='فشل الاسترجاع. تأكّد من سلامة الملف وحاول مرة أخرى.'}
}
$('#bkexp').addEventListener('click',exportBackup);
$('#bkimp').addEventListener('click',function(){$('#bkfile').click()});
$('#bksrv').addEventListener('click',async function(){
  var m=$('#bkmsg'); m.textContent='';
  if(mode!=='cloud'){m.textContent='يجب أن يكون البرنامج متصلًا بالخادم.'; return}
  try{
    var r=await api({action:'backups'}), L=r.backups||[];
    if(!L.length){m.textContent='لا توجد نسخ على الخادم بعد. تُنشأ أول نسخة في الصباح.'; $('#bksrvbox').hidden=true; return}
    var MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    $('#bksel').innerHTML=L.map(function(b){var p=b.d.split('-'); return '<option value="'+b.d+'">'+(+p[2])+' '+MON[+p[1]-1]+' '+p[0]+(b.n?' ('+b.n+' تسجيل)':'')+'</option>'}).join('');
    $('#bksrvbox').hidden=false;
  }catch(e){m.textContent='تعذّر جلب النسخ. حاول مرة أخرى.'}
});
$('#bkrest').addEventListener('click',async function(){
  var m=$('#bkmsg'), d=$('#bksel').value; if(!d)return;
  if(!(await askC('سيتم استرجاع نسخة '+$('#bksel').selectedOptions[0].textContent+'. ستُضاف القراءات إلى الموجود، وستُستبدل الإعدادات بإعدادات النسخة. هل تكمل؟','نعم، استرجع','إلغاء')))return;
  var btn=this; btn.disabled=true; m.textContent='جارٍ الاسترجاع…';
  try{var r=await api({action:'restorebk',d:d}); await refresh(); m.textContent='اترجّع '+r.restored+' تسجيل'+(r.settings?' والإعدادات':'')+'.'}
  catch(e){m.textContent='تعذّر استرجاع هذه النسخة.'}
  btn.disabled=false;
});
$('#bkfile').addEventListener('change',function(){var f=this.files&&this.files[0]; this.value=''; if(f)importBackup(f)});
/* logout only forgets the number: the offline copy and any unsent entries stay on the phone */
$('#logout').addEventListener('click',function(){lsSet(LS_P,''); pin=''; location.reload()});
function ready(){
  setTimeout(function(){flushQ(); pushState(); pushSync()},1500);
  authed=true; $('#gate').hidden=true; $('#tabs').hidden=false; loaded=true; renderSecurity(); syncSettingsInputs(); render(); applyTab();
  if(!started){
    started=true;
    setInterval(function(){if(mode==='cloud'&&!document.hidden)refresh()},60000);
    document.addEventListener('visibilitychange',function(){if(mode==='cloud'&&!document.hidden)refresh()});
  }
}
$('#gbtn').addEventListener('click',function(){
  pin=normPin($('#pin').value); if(!pin)return;
  lsSet(LS_P,pin); start(false);
});
$('#pin').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('#gbtn').click()}});

async function addEntry(doc){
  doc.id=doc.id||newId(); window._freshId=doc.id; setTimeout(function(){window._freshId=null},4000);
  if(mode==='cloud'){
    lastQueued=false;
    try{await api({action:'add',entry:doc,src:lsGet('ysg-pushep','')})}
    catch(e){if(e.code==='net'){var q=qGet().filter(function(d){return d.id!==doc.id}); q.push(doc); lsSet(LS_Q,q); lastQueued=true; netErr=true; renderStore()} else throw e}
    entries=entries.filter(function(e){return e.id!==doc.id}).concat([doc])
  }
  else{entries=entries.filter(function(e){return e.id!==doc.id}).concat([doc]); lsSet(LS_E,entries)}
}
var lastQueued=false, flushing=false;
async function flushQ(){
  var q=qGet(); if(!q.length||mode!=='cloud'||flushing||!authed)return; flushing=true; var sentN=0;
  try{
    while(q.length){
      try{await api({action:'add',entry:q[0],src:lsGet('ysg-pushep','')}); q.shift(); lsSet(LS_Q,q); sentN++}
      catch(e){ if(e.code==='net'||e.code==='auth'||e.code==='readonly')break; q.shift(); lsSet(LS_Q,q) }
    }
  }finally{flushing=false}
  if(sentN){netErr=false; toast('أُرسل '+sentN+' تسجيل كانت بانتظار الإنترنت'); refresh()}
}
window.addEventListener('online',function(){setTimeout(flushQ,800)});
setInterval(flushQ,30000);
async function removeEntry(id){
  var qq=qGet();
  if(qq.some(function(d){return d.id===id})){lsSet(LS_Q,qq.filter(function(d){return d.id!==id})); entries=entries.filter(function(e){return e.id!==id}); return}
  if(mode==='cloud'){await api({action:'delete',id:id})}
  entries=entries.filter(function(e){return e.id!==id});
  if(mode!=='cloud')lsSet(LS_E,entries);
}
var forceDup=false, undoT;
function showUndo(id,q){var el=$('#undo'); el.innerHTML=chkIco()+'<span>'+(q?'حُفظ على الهاتف وسيُرسل عند عودة الإنترنت':'حُفظ')+'</span>'; el.classList.add('show'); clearTimeout(undoT); undoT=setTimeout(function(){el.classList.remove('show')},7000)}
document.addEventListener('click',async function(e){
  var u=e.target.closest&&e.target.closest('[data-undo]');
  if(u){var id=u.dataset.undo; $('#undo').classList.remove('show'); try{await removeEntry(id); toast('أُلغي التسجيل'); render()}catch(_){toast('تعذّر التراجع. جرّب من السجل.')} return}
  if(e.target.id==='dupok'){forceDup=true; $('#ferr').textContent=''; $('#f').requestSubmit()}
});
document.addEventListener('change',function(e){if(e.target&&e.target.id==='slot')updateAplan()});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#modebar'))setTimeout(updateAplan,30)});
function focusEntry(){var el=(imode==='tres')?$('#t'):$('#g'); if(el&&!el.closest('[hidden]')){try{el.focus({preventScroll:true})}catch(_){}}}
function showForm(){
  focusEntry();
  setTimeout(function(){var f=$('#f'); if(!f)return; var c=(f.closest('.card')||f); c.scrollIntoView({behavior:'smooth',block:'start'}); c.classList.add('flash'); setTimeout(function(){c.classList.remove('flash')},1400); if(document.activeElement!==((imode==='tres')?$('#t'):$('#g')))focusEntry()},60);
}
function persistSettings(){
  if(mode==='cloud'&&!settingsLoaded){toast('الإعدادات قيد التحميل. جرّب بعد لحظة'); refresh(); return}
  if(mode==='cloud')api({action:'settings',settings:settings}).catch(function(){toast('تعذّر حفظ الإعدادات')});
  else lsSet(LS_S,settings);
}

/* ---------- tabs ---------- */
var exportAcc=null;
function placeExport(){
  var rc=$('#rcard'), rp=$('#report'); if(!rc||!rp)return;
  if(!exportAcc){[].some.call(rc.querySelectorAll(':scope>details.acc'),function(d){var m=d.querySelector('summary'); if(m&&m.textContent.indexOf('تقرير الطبيب')>-1){exportAcc=d;return true}})}
  if(!exportAcc)return;
  var wide=window.matchMedia('(min-width:760px)').matches&&document.body.classList.contains('ro');
  if(wide&&exportAcc.parentNode!==rp)rp.insertBefore(exportAcc,rp.firstChild);
  else if(!wide&&exportAcc.parentNode===rp){var k=rc.querySelectorAll(':scope>details.acc'); rc.insertBefore(exportAcc,k[1]||null)}
}
try{new MutationObserver(function(){placeExport()}).observe($('#report'),{childList:true})}catch(x){}
function moveTabInd(){
  var d=document.querySelector('#tabs div'); if(!d)return; var ind=document.getElementById('tabind'); if(!ind){ind=document.createElement('i'); ind.id='tabind'; d.appendChild(ind)}
  var b=d.querySelector('button[data-go="'+tab+'"]'); if(!b||getComputedStyle(b).display==='none'||getComputedStyle(d).flexDirection==='column'){ind.style.opacity='0'; return}
  ind.style.opacity='1'; ind.style.width=(b.offsetWidth*0.4)+'px'; ind.style.transform='translateX('+(b.offsetLeft+b.offsetWidth*0.3)+'px)';
}
window.addEventListener('resize',function(){try{moveTabInd()}catch(_){}});
function applyTab(){
  if(typeof setDirty!=='undefined'&&setDirty&&tab!=='set'&&tab!=='report'){setDirty=false; try{syncSettingsInputs()}catch(_){} try{bpLive()}catch(_){}}
  document.querySelectorAll('[data-tab]').forEach(function(el){
    var t=el.dataset.tab;
    var show=(t==='all'||t===tab); if(role==='view'&&el.id==='hero')show=(tab==='log');
    el.classList.toggle('tabhide',!authed||!show);
  });
  var vis=[].filter.call(document.querySelectorAll('#tabs button'),function(b){return getComputedStyle(b).display!=='none'}).length||4; var td=document.querySelector('#tabs div'); if(td)td.style.gridTemplateColumns='repeat('+vis+',1fr)';
  document.querySelectorAll('#tabs button').forEach(function(b){if(b.dataset.go===tab)b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current')});
  var bb=$('#bellbtn'); if(bb)bb.hidden=!authed; var gb=$('#gearbtn'); if(gb){gb.hidden=!authed; if(tab==='set')gb.setAttribute('aria-current','page'); else gb.removeAttribute('aria-current')}
  document.body.dataset.t=tab; $('#top').classList.toggle('tabhide',false); updateSaveBar(); if(loaded){var bt=$('#boot'); if(bt)bt.remove()}
  placeExport(); moveTabInd(); try{renderModeHint()}catch(_){}
}
var TAB_ORD=['add','log','report','set'];
function go(t){
  var dir=TAB_ORD.indexOf(t)-TAB_ORD.indexOf(tab), same=(t===tab); tab=t; applyTab(); window.scrollTo({top:0}); if(t==='report')buildReport();
  if(!same&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
    var b=document.body; b.classList.remove('slN','slP'); void b.offsetWidth; b.classList.add(dir>0?'slN':'slP'); b.classList.add('barin');
    clearTimeout(window._slT); window._slT=setTimeout(function(){b.classList.remove('slN','slP','barin')},700);
  }
}
(function(){var h=document.getElementById('top'); if(!h)return; var last=window.scrollY, tk=false;
  function upd(){tk=false; var y=Math.max(0,window.scrollY), d=y-last, de=document.documentElement;
    de.classList.toggle('hs',y>8);
    var ae=document.activeElement, typing=ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if(y<40){h.classList.remove('hdr-hide')}
    else if(d>6&&!typing){h.classList.add('hdr-hide')}
    else if(d<-6){h.classList.remove('hdr-hide')}
    if(Math.abs(d)>6||y<40)last=y}
  window.addEventListener('scroll',function(){if(!tk){tk=true;requestAnimationFrame(upd)}},{passive:true});
})();
document.querySelectorAll('#tabs button').forEach(function(b){b.addEventListener('click',function(){go(b.dataset.go)})});
/* long-press the + button: quick shortcuts to a correction or a quick reading */
(function(){
  var ab=document.querySelector('#tabs [data-go=add]'); if(!ab)return;
  var timer=null, fired=false, menu=null, sx=0, sy=0;
  function close(){ if(menu){menu.remove(); menu=null} document.removeEventListener('pointerdown',away,true) }
  function away(e){ if(menu&&!menu.contains(e.target))close() }
  function choose(m){
    if(window.hap)window.hap();
    var tmp=document.createElement('input'); tmp.type='text'; tmp.inputMode='numeric'; tmp.setAttribute('aria-hidden','true'); tmp.style.cssText='position:fixed;left:0;top:40%;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0'; document.body.appendChild(tmp); try{tmp.focus()}catch(_){}
    close(); if(editingId&&typeof cancelEdit==='function'){try{cancelEdit()}catch(_){}}
    go('add'); setMode(m);
    var ff=function(){try{var f=$(m==='corr'?'#a':'#g'); if(f&&document.activeElement!==f){f.focus()}}catch(_){}};
    ff(); var n=0, iv=setInterval(function(){ n++; ff(); var f=$(m==='corr'?'#a':'#g'); if((f&&document.activeElement===f&&n>=3)||n>=12){clearInterval(iv); tmp.remove()} },90);
  }
  function open(){
    close(); if(window.hap)window.hap();
    menu=document.createElement('div'); menu.className='qmenu'; menu.setAttribute('role','menu');
    menu.innerHTML='<button type="button" role="menuitem" data-q="read"><i class="qi qr">'+ico('drop')+'</i><span>قراءة سريعة</span></button><button type="button" role="menuitem" data-q="corr"><i class="qi qc">'+ico('syr')+'</i><span>تصحيح</span></button>';
    document.body.appendChild(menu);
    var r=ab.getBoundingClientRect(), w=menu.offsetWidth, l=Math.max(10,Math.min(innerWidth-w-10,r.left+r.width/2-w/2));
    menu.style.left=l+'px'; menu.style.bottom=(innerHeight-r.top+16)+'px';
    menu.addEventListener('click',function(e){var b=e.target.closest('[data-q]'); if(b)choose(b.dataset.q)});
    setTimeout(function(){document.addEventListener('pointerdown',away,true)},0);
  }
  function cancel(){ clearTimeout(timer); timer=null; ab.classList.remove('hold') }
  ab.addEventListener('pointerdown',function(e){ ab.classList.add('hold'); fired=false; sx=e.clientX; sy=e.clientY; cancel(); timer=setTimeout(function(){timer=null; fired=true; open()},450) });
  ['pointerup','pointercancel','pointerleave'].forEach(function(n){ab.addEventListener(n,cancel)});
  ab.addEventListener('pointermove',function(e){ if(timer&&(Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12))cancel() });
  ab.addEventListener('contextmenu',function(e){e.preventDefault()});
  document.addEventListener('click',function(e){ if(fired&&e.target.closest&&e.target.closest('#tabs [data-go=add]')){e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); fired=false} },true);
})();
/* ضغطة مطوّلة على «التقرير»: PDF آخر 7 أيام للطبيب · على «السجل»: يوم النهاردة مفتوح وباقي الأيام مقفولة */
(function(){
  function lp(sel,onFire,onRelease){
    var b=document.querySelector('#tabs [data-go='+sel+']'); if(!b)return;
    var timer=null, fired=false, sx=0, sy=0;
    function cancel(){clearTimeout(timer); timer=null; b.classList.remove('hold')}
    b.addEventListener('pointerdown',function(e){b.classList.add('hold'); fired=false; sx=e.clientX; sy=e.clientY; cancel(); b.classList.add('hold');
      timer=setTimeout(function(){timer=null; fired=true; if(window.hap)window.hap(); if(onFire)onFire()},450)});
    var ran=false;
    function rel(){ if(fired&&!ran){ran=true; setTimeout(function(){ran=false},700); if(onRelease)onRelease()} }
    b.addEventListener('pointerdown',function(){ran=false},true);
    b.addEventListener('pointerup',function(){var f=fired; cancel(); if(f)rel()});
    /* على الآيفون والأندرويد المتصفح ممكن يلغي اللمسة (pointercancel) بعد الضغط المطوّل: نكمّل التنفيذ برضه */
    b.addEventListener('pointercancel',function(){var f=fired; cancel(); if(f)rel()});
    b.addEventListener('pointerleave',function(){cancel()});
    ['selectstart','dragstart'].forEach(function(n){b.addEventListener(n,function(e){e.preventDefault()})});
    b.addEventListener('pointermove',function(e){if(timer&&(Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12))cancel()});
    b.addEventListener('contextmenu',function(e){e.preventDefault()});
    document.addEventListener('click',function(e){if(fired&&e.target.closest&&e.target.closest('#tabs [data-go='+sel+']')){e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); fired=false}},true);
  }
  lp('report',null,function(){
    try{setPreset(7)}catch(_){}
    var v=document.getElementById('pdfview'); if(v)v.click();
  });
  lp('log',null,function(){
    go('log');
    var tk=dayKey(new Date(midnight(new Date(Date.now()-SHIFT))));
    var ds=[].slice.call(document.querySelectorAll('details.day')); if(!ds.length)return;
    var hit=ds.filter(function(d){return d.dataset.k===tk})[0]||ds[0];
    ds.forEach(function(d){d.open=(d===hit); try{openDays[d.dataset.k]=d.open}catch(_){}});
    window.scrollTo({top:0});
  });
})();
(function(){var g=$('#gearbtn'),prev='add'; if(g)g.addEventListener('click',function(){ if(tab==='set'){go(prev&&prev!=='set'?(role==='view'&&prev==='add'?'log':prev):(role==='view'?'log':'add'))} else {prev=tab; go('set')} })})();

/* ---------- static UI ---------- */
function defaultSlot(){var h=new Date().getHours(), b=h<4?'bed':h<11?'bf_before':h<13?'bf_after':h<16?'ln_before':h<18?'ln_after':h<21?'dn_before':'dn_after';
  /* لو القراءة دي اتسجلت النهارده، الافتراضي ينقل للي بعدها: قبل ← بعد ← قبل الوجبة اللي بعدها */
  try{var ORD=['bf_before','bf_after','ln_before','ln_after','dn_before','dn_after'], ix=ORD.indexOf(b);
    if(ix>=0&&typeof entries!=='undefined'){var tk=lk(new Date()), got=function(sl){return entries.some(function(e){return e&&e.slot===sl&&e.ts&&lk(new Date(e.ts))===tk})};
      while(ix<ORD.length-1&&got(ORD[ix]))ix++; return ORD[ix]}}catch(_){}
  return b}
$('#slot').innerHTML=SLOTS.map(function(s){return '<option value="'+s[0]+'">'+s[1]+'</option>'}).join('');
$('#slot').value=defaultSlot();
var slotTouched=false; $('#slot').addEventListener('change',function(){slotTouched=true});
function curSlot(){return $('#slot').value}
$('#site').innerHTML+=SITES.map(function(x){return '<option value="'+x[0]+'">'+x[1]+'</option>'}).join('');
$('#supp').insertAdjacentHTML('beforeend','<div class="suplist">'+SUPPS.map(function(x){return '<button type="button" class="chip" data-supp="'+x[0]+'" aria-pressed="false"><i class="sk"></i><span>'+x[1]+'</span></button>'}).join('')+'</div>');
function suppList(){var L=(settings&&settings.supps&&settings.supps.length)?settings.supps:DEFSUPP; return L.map(function(x){var y=(x.pc==null&&(x.k==='omega'||x.k==='milga'||x.k==='calmag'||x.k==='d3'))?Object.assign({},x,{pc:30}):x; return y.u>0?y:Object.assign({},y,{u:y.k==='omega'?30:10})})}
function unW(it){return it&&(it.un==='علبة'||it.un==='شريط')?it.un:((it&&it.k==='omega')?'علبة':'شريط')}
var _spSig='', _spNoMgr=false;
function applySupps(){
  var L=suppList(), sig=JSON.stringify(L); if(sig===_spSig)return; _spSig=sig;
  SUPPS=L.map(function(x){return [x.k,x.n]}); SUPP_LABEL={vit:'فيتامينات'}; SUPPS.forEach(function(x){SUPP_LABEL[x[0]]=x[1]});
  var keep=getSupp(), sl=document.querySelector('#supp .suplist');
  if(sl){sl.innerHTML=SUPPS.map(function(x){return '<button type="button" class="chip" data-supp="'+x[0]+'" aria-pressed="false"><i class="sk"></i><span>'+esc(x[1])+'</span></button>'}).join(''); setSupp(keep); refreshSuppChips()}
  if(!_spNoMgr)spMgr(); spTxt();
}
function suppLeft(it){
  if(!it||!(it.pc>0)||it.base==null||!it.at)return null; var st=new Date(it.at).getTime(), n=0;
  prep().forEach(function(e){if(Array.isArray(e.supp)&&e.supp.indexOf(it.k)>=0&&e.d.getTime()>=st)n++}); return Math.max(0,it.base-n);
}
/* monthly use: pills taken in the last 30 days (daily rate); with under a week of data it assumes one a day. The bar = stock / a month's use; the alert = under 7 days left. */
function suppRate(it){var st=new Date(it.at).getTime(), now=Date.now(); if(isNaN(st))return 1; var from=Math.max(st,now-30*864e5), obs=Math.min(30,Math.max(1,(now-from)/864e5)), n=0; prep().forEach(function(e){if(Array.isArray(e.supp)&&e.supp.indexOf(it.k)>=0&&e.d.getTime()>=from)n++}); return (obs>=7&&n>0)?n/obs:1}
function suppMonth(it){return Math.max(1,Math.round(suppRate(it)*30))}
function suppDaysLeft(it,l){return Math.floor(l/suppRate(it))}
function stripsTxt(l,u,w){u=u>0?u:10; w=w||'شريط'; var P=w==='علبة'?['علبة','علبتان','علب','علبة']:['شريط','شريطان','شرائط','شريطًا']; if(l==null)return ''; if(l<=0)return 'انتهى';
  var n=Math.ceil(l/u); return n===1?P[0]:n===2?P[1]:n<=10?n+' '+P[2]:n+' '+P[3]}
function suppLeftTxt(it){var l=suppLeft(it); return l==null?'':'باقي '+stripsTxt(l,it.u,unW(it))}
function spTxt(){var n=function(g){var a=suppList().filter(function(x){return x.g===g}).map(function(x){return x.n}); return a.length?a.join(' و'):'—'}; var a=$('#ssuppo-t'), b=$('#ssuppv-t'); if(a)a.textContent='تنبيه بعد الفطار: '+n('bf'); if(b)b.textContent='تنبيه بعد الغداء: '+n('ln')}
var _spOpen=-1;
function spPill(){return ico('pill')}
function spDays(n){return n===1?'يوم':n===2?'يومان':n>=3&&n<=10?n+' أيام':n+' يومًا'}
function spSub(x){return 'مكمل غذائي · '+(x.g==='bf'?'بعد الفطار':x.g==='ln'?'بعد الغداء':'بدون تنبيه')}
function spState(x,l){if(l==null)return ['none','بدون تتبّع'];if(l<=0)return ['out','انتهى'];if(suppDaysLeft(x,l)<7)return ['low','قارب على النفاد'];return ['ok','متاح']}
function spMgr(){
  var el=$('#suppmgr'); if(!el)return; if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  el.innerHTML=suppList().map(function(x,i){var l=suppLeft(x), tr=l!=null, w=unW(x), u=x.u||10, S=spState(x,l), open=(_spOpen===i);
    var cap=Math.max(x.pc||0,x.base||0,u,l||0), pct=tr?Math.max(0,Math.min(100,Math.round(l/suppMonth(x)*100))):0;
    var chip='<span class="spchip">'+S[1]+'</span>';
    var sum=tr?'<div class="spsum"><div class="spln">'+chip+'<span class="spmid">'+(l>0?'باقي <b>'+stripsTxt(l,u,w)+'</b> · يكفي '+spDays(Math.max(1,suppDaysLeft(x,l))):'<b>نفد المخزون</b>')+'</span></div><div class="spbar" role="img" aria-label="مستوى المخزون '+pct+'٪"><i style="width:'+pct+'%"></i></div></div>':'<div class="spsum"><div class="spln">'+chip+'<span class="spmid mut">لم يُفعَّل تتبّع المخزون</span></div></div>';
    var qty=tr?'<div class="spq"><b>إدارة الكمية</b><div class="spst"><button type="button" class="spb" aria-label="زيادة '+w+'">+</button><span class="spv">'+stripsTxt(l,u,w)+'</span><button type="button" class="spm2" aria-label="نقص '+w+'">−</button></div></div><p class="sphint">كل ضغطة = '+w+' واحد. <button type="button" class="link spe">ضبط الكمية يدويًا</button></p>':'<div class="spq"><b>إدارة الكمية</b><button type="button" class="link spe">+ تفعيل تتبّع المخزون</button></div>';
    return '<div class="spr'+(open?' open':'')+'" data-i="'+i+'" data-st="'+S[0]+'"><button type="button" class="sph" aria-expanded="'+open+'"><span class="spi">'+spPill()+'</span><span class="spt"><b>'+esc(x.n)+'</b><small>'+spSub(x)+'</small></span><i class="spch" aria-hidden="true"></i></button>'+sum+
     '<div class="spbody"'+(open?'':' hidden')+'><div class="spnm"><label>اسم المكمل</label><input type="text" class="spn" value="'+esc(x.n)+'" maxlength="24" aria-label="اسم المكمل"></div>'+qty+'<div class="spset"><div class="spopt"><select class="spg" aria-label="التنبيه"><option value="bf"'+(x.g==='bf'?' selected':'')+'>بعد الفطار</option><option value="ln"'+(x.g==='ln'?' selected':'')+'>بعد الغداء</option><option value=""'+(!x.g?' selected':'')+'>بدون تنبيه</option></select><div class="useg" role="group" aria-label="العد بـ"><button type="button" class="spw" data-w="شريط" aria-pressed="'+(w==='شريط')+'">شريط</button><button type="button" class="spw" data-w="علبة" aria-pressed="'+(w==='علبة')+'">علبة</button></div></div><button type="button" class="spx spdel">حذف المكمل</button></div></div></div>'}).join('')+(suppList().length<8?'<button type="button" class="ghost" id="spadd">+ إضافة مكمل</button>':'');
}
function spSave(L,keep){settings.supps=L; persistSettings(); _spSig=''; _spNoMgr=!!keep; try{applySupps()}finally{_spNoMgr=false} try{render()}catch(_){}}
document.addEventListener('change',function(e){var r=e.target.closest&&e.target.closest('#suppmgr .spr'); if(!r||role==='view')return; var i=Number(r.dataset.i), L=JSON.parse(JSON.stringify(suppList())); if(!L[i])return;
  if(e.target.classList.contains('spn')){var v=e.target.value.trim().slice(0,24); if(!v){spMgr(); return} L[i].n=v; var hb=r.querySelector('.spt b'); if(hb)hb.textContent=v}
  else if(e.target.classList.contains('spg')){L[i].g=e.target.value; var hs=r.querySelector('.spt small'); if(hs)hs.textContent=spSub(L[i])}
  else if(e.target.classList.contains('spc')){var pc=Math.round(num(e.target.value)); if(!(pc>0)||pc>1000){L[i].pc=0; delete L[i].base; delete L[i].at} else {var oldL=suppLeft(L[i]); L[i].pc=pc; if(oldL==null){L[i].base=pc; L[i].at=toLocalInput(new Date())}} spSave(L); return}
  else return; spSave(L,true)});
document.addEventListener('click',async function(e){
  if(role==='view')return; var b=e.target.closest&&e.target.closest('#suppmgr button'); if(!b)return; if(b.classList.contains('sph')){var hi=Number(b.closest('.spr').dataset.i); _spOpen=(_spOpen===hi?-1:hi); spMgr(); return} var L=JSON.parse(JSON.stringify(suppList()));
  if(b.classList.contains('spb')||b.classList.contains('spm2')||b.classList.contains('spe')){var j=Number(b.closest('.spr').dataset.i), it=L[j]; if(!it)return; if(!(it.pc>0))it.pc=it.u||10; var cur=suppLeft(it);
    if(b.classList.contains('spb')){it.base=(cur||0)+(it.u||10); it.at=toLocalInput(new Date())}
    else if(b.classList.contains('spm2')){if(!cur){return} it.base=Math.max(0,cur-(it.u||10)); it.at=toLocalInput(new Date())}
    else {var v=prompt('كم '+(unW(it)==='علبة'?'علبة':'شريطًا')+' متبقيًا الآن في «'+it.n+'»؟ (رقم صحيح)',String(cur==null?0:Math.ceil(cur/(it.u||10)))); if(v===null)return; var nv=Math.round(num(v))*(it.u||10); if(!(nv>=0)||nv>5000)return; it.base=nv; it.at=toLocalInput(new Date())}
    spSave(L); return}
  if(b.classList.contains('spw')){var q2=L[Number(b.closest('.spr').dataset.i)], w=b.dataset.w; if(!q2)return; var pl=prompt('كم حبة في '+(w==='علبة'?'العلبة':'الشريط')+' الواحد من «'+q2.n+'»؟',String(unW(q2)===w?(q2.u||(w==='علبة'?30:10)):(w==='علبة'?30:10))); if(pl===null)return; var pn=Math.round(num(pl)); if(!(pn>0)||pn>500)return; var cl2=suppLeft(q2); q2.un=w; q2.u=pn; if(cl2!=null){q2.base=cl2; q2.at=toLocalInput(new Date())} spSave(L); return}
  if(b.classList.contains('spu')){var q=L[Number(b.closest('.spr').dataset.i)], uv=prompt('كم حبة في '+(unW(q)==='علبة'?'العلبة':'الشريط')+' الواحد من «'+q.n+'»؟',String(q.u||10)); if(uv===null)return; var un=Math.round(num(uv)); if(!(un>0)||un>500)return; var cl=suppLeft(q); q.u=un; if(cl!=null){q.base=cl; q.at=toLocalInput(new Date())} spSave(L); return}
  if(b.id==='spadd'){if(L.length>=8)return; L.push({k:'s'+Date.now().toString(36).slice(-7),n:'مكمل جديد',g:'',un:'شريط',u:10}); _spOpen=L.length-1; spSave(L); var ins=document.querySelectorAll('#suppmgr .spn'); if(ins.length){var li=ins[ins.length-1]; li.focus(); li.select()}}
  else if(b.classList.contains('spx')){var i=Number(b.closest('.spr').dataset.i); if(!(await askC('حذف «'+L[i].n+'» من القائمة؟ السجلات القديمة تبقى كما هي.','حذف','إلغاء')))return; L.splice(i,1); _spOpen=-1; spSave(L.length?L:DEFSUPP.slice())}
});
function getSupp(){return [].slice.call(document.querySelectorAll('#supp .chip[aria-pressed=true]')).map(function(b){return b.dataset.supp})}
function suppDoneToday(k){var td=lk(new Date()), ks=(k==='calmag'||k==='d3')?[k,'vit']:[k]; return (typeof entries!=='undefined'?entries:[]).some(function(e){return e.id!==editingId&&(e.supp||[]).some(function(x){return ks.indexOf(x)>=0})&&lk(new Date(e.ts))===td})}
function refreshSuppChips(){[].forEach.call(document.querySelectorAll('#supp .chip'),function(b){var k=b.dataset.supp, done=suppDoneToday(k); b.disabled=done; b.classList.toggle('done',done); if(done)b.setAttribute('aria-pressed','false'); var base=(SUPPS.filter(function(x){return x[0]===k})[0]||[])[1]; var sp=b.querySelector('span'); if(sp)sp.textContent=done?base+' · سُجّلت اليوم':base})}
function setSupp(a){[].forEach.call(document.querySelectorAll('#supp .chip'),function(b){b.setAttribute('aria-pressed',(a||[]).indexOf(b.dataset.supp)>=0?'true':'false')})}
var imode='meal', keepSlot=null, slotKey='';
function trExtraHide(){return false}
function trExtraHide_old(){try{return imode==='tres'&&!editingId&&!(isNight()&&suppList().some(function(x){return !suppDoneToday(x.k)}))}catch(_){return false}}
function tresToday(){var tk=lk(new Date()); return prep().filter(function(e){return e.tresiba>0&&lk(e.d)===tk})}
var _ac=null;
function sndOn(){try{return localStorage.getItem('ysg-snd')!=='0'}catch(_){return true}}
function sndUnlock(){try{if(!sndOn())return; var C=window.AudioContext||window.webkitAudioContext; if(!C)return; if(!_ac)_ac=new C(); if(_ac.state==='suspended')_ac.resume()}catch(_){}}
function snd(kind){
  if(kind==='bub'&&window.hap){try{window.hap()}catch(_){}}
  try{ if(!sndOn())return; sndUnlock(); if(!_ac)return;
    if(kind!=='bub')kind='tick';
    if(kind==='bub'||kind==='tick'){
      var one=function(){var t0=_ac.currentTime+0.03,o=_ac.createOscillator(),g=_ac.createGain(),bub=kind==='bub',d=bub?.16:.06,v=bub?.14:.2;
        o.type=bub?'sine':'triangle'; o.frequency.setValueAtTime(bub?420:300,t0); if(bub)o.frequency.exponentialRampToValueAtTime(900,t0+d);
        o.connect(g); g.connect(_ac.destination); g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(v,t0+(bub?.015:.002)); g.gain.exponentialRampToValueAtTime(0.0001,t0+d); o.start(t0); o.stop(t0+d+0.05)};
      if(_ac.state==='running')one(); else {var p0=_ac.resume(); if(p0&&p0.then)p0.then(one,function(){}); else one()}
      return}
    var seq=kind==='low'?[[523,0,.22],[392,.2,.34]]:kind==='pull'?[[440,0,.08],[587,.07,.18]]:kind==='done'?[[660,0,.28]]:[[523,0,.16],[784,.14,.3]];
    var play=function(){var t0=_ac.currentTime+0.03;
      seq.forEach(function(n){var o=_ac.createOscillator(), g=_ac.createGain(); o.type='sine'; o.frequency.value=n[0]; o.connect(g); g.connect(_ac.destination);
        g.gain.setValueAtTime(0.0001,t0+n[1]); g.gain.exponentialRampToValueAtTime(0.11,t0+n[1]+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t0+n[2]+0.18); o.start(t0+n[1]); o.stop(t0+n[2]+0.2)})};
    if(_ac.state==='running')play(); else { var p=_ac.resume(); if(p&&p.then)p.then(play,function(){}); else play() }
  }catch(_){}
}
/* warm the audio engine on the very first touch so the first sound after opening the app is not lost (iOS starts audio suspended) */
(function(){var done=false; function warm(){ if(done)return; done=true; try{sndUnlock(); if(_ac){var b=_ac.createBuffer(1,1,22050), s=_ac.createBufferSource(); s.buffer=b; s.connect(_ac.destination); s.start(0)}}catch(_){}
  ['touchstart','touchend','pointerdown','click'].forEach(function(ev){document.removeEventListener(ev,warm,true)})}
  ['touchstart','touchend','pointerdown','click'].forEach(function(ev){document.addEventListener(ev,warm,{capture:true,passive:true})})})();
function isNight(){var h=new Date().getHours(); return h>=22||h<4}
/* ترتيب أزرار التسجيل حسب ترسيبا: صبح = قراءة الصايم ثم ترسيبا ثم الوجبات ... / ليل = ترسيبا آخر زر */
function ordModes(){
  var am=!!settings.tresAm, ord=am?{read:1,tres:2,meal:3,nofood:4,corr:5}:{read:1,meal:2,nofood:3,corr:4,tres:5};
  [].forEach.call(document.querySelectorAll('#modebar button[data-mode]'),function(b){var o=ord[b.dataset.mode]; if(o)b.style.order=o});
}
function paintTam(){try{ordModes(); var _f=document.getElementById('f'); if(_f)_f.classList.toggle('tresam',!!settings.tresAm)}catch(_){}
  [].forEach.call(document.querySelectorAll('[data-tam]'),function(b){b.setAttribute('aria-pressed',(b.dataset.tam==='1')===!!settings.tresAm?'true':'false')})}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-tam]'); if(!b||role==='view')return; settings=Object.assign({},settings,{tresAm:b.dataset.tam==='1'}); persistSettings(); paintTam(); try{renderTresRem()}catch(_){} toast(b.dataset.tam==='1'?'الترسيبا صباحًا — التنبيهات صباحًا':'الترسيبا مساءً — التنبيهات مساءً')});
function tresWin(){var h=new Date().getHours(); return settings.tresAm?(h>=6&&h<22):isNight()}
/* ترسيبا بالصبح: أول الصبح الافتراضي «قراءة» (الصايم)، وبعد تسجيلها يبقى «ترسيبا» لحد ما تتسجل، وبعدها الوجبة */
/* أول قراءة في اليوم قبل ١١ الصبح = قراءة الصايم */
function fastDue(){var now=new Date(), h=now.getHours(); if(h<4||h>=11)return false; var tk=lk(now); return !prep().some(function(e){return e.glucose!=null&&lk(e.d)===tk&&!(e.slot==='other'&&(e.sn||e.note==='تسجيل تلقائي من الحساس'))})}
function amSeq(){
  if(!settings.tresAm)return null; var now=new Date(), h=now.getHours(); if(h<5||h>=12)return null;
  var P=prep(), tk=lk(now);
  if(!P.some(function(e){return e.glucose!=null&&lk(e.d)===tk&&!(e.slot==='other'&&(e.sn||e.note==='تسجيل تلقائي من الحساس'))}))return h<11?'read':null;
  if(!P.some(function(e){return e.tresiba>0&&now-e.d.getTime()<18*36e5}))return 'tres';
  return null;
}
function defMode(){var _a=null; try{_a=amSeq()}catch(_){} if(_a)return _a; try{if(fastDue())return 'read'}catch(_){} var _n=new Date(), _hh=_n.getHours()+_n.getMinutes()/60; return ((_hh>=22.5||_hh<4)&&!settings.tresAm)?(tresToday().length?'read':'tres'):(defaultSlot()==='bed'?'read':'meal')}
function updateModeButtons(){
  var tb=document.querySelector('#modebar [data-mode=tres]'), sb=document.querySelector('#modebar [data-mode=nofood]');
  if(tb)tb.hidden=false;
  if(sb)sb.hidden=imode!=='nofood';
}
setInterval(function(){updateModeButtons(); renderTresRem(); renderReadRem()},60000);

/* شريط تسجيلات اليوم: 9 قراءات، وتحذير آخر اليوم لو أقل من 5 */
function fitDayBar(){
  try{var el=document.getElementById('dstrip'); if(!el||el.hidden)return; var okc=el.querySelectorAll('.dn.ok'), bar=el.querySelector('.dtr i'); if(!bar)return;
    var er=el.getBoundingClientRect(); if(!er.width)return;
    var w=0; if(okc.length){ var lastI=okc[okc.length-1].querySelector('i').getBoundingClientRect(); w=Math.max(0,Math.round(er.right-lastI.left)) }
    el._bw=w; if(bar.style.width!==w+'px')bar.style.width=w+'px'}catch(_){}
}
function renderDayStrip(){
  var el=document.getElementById('dstrip'); if(!el)return;
  var now=new Date(), tk=lk(now), T=prep().filter(function(e){return lk(e.d)===tk});
  var steps=[['fast','صايم'],['tres','ترسيبا'],['bf_before','قبل الفطار'],['bf_after','بعد الفطار'],['ln_before','قبل الغداء'],['ln_after','بعد الغداء'],['dn_before','قبل العشاء'],['dn_after','بعد العشاء'],['bed','قبل النوم']];
  if(!settings.tresAm){steps.splice(1,1); steps.push(['tres','ترسيبا'])}
  var sh=now.getHours()+now.getMinutes()/60; if(sh<4)sh+=24;
  var ENDS={fast:11,tresA:12,tresN:24,bf_before:11,bf_after:13,ln_before:16,ln_after:18,dn_before:21,dn_after:24,bed:99};
  var done=function(k){return k==='tres'?T.some(function(e){return e.tresiba>0}):T.some(function(e){return e.slot===k&&e.glucose!=null})};
  var nRead=T.filter(function(e){return e.glucose!=null}).length, nd=0, nxt=-1;
  var ar='<span class="dar{c}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></span>', h='';
  steps.forEach(function(st,i){var ok=done(st[0]); if(ok)nd++; else if(nxt<0&&!(sh>=(ENDS[st[0]==='tres'?(settings.tresAm?'tresA':'tresN'):st[0]]||99)))nxt=i});
  (function(){var f1=null,f2=null; steps.forEach(function(st){ if(st[0]==='tres'||done(st[0]))return; var od=sh>=(ENDS[st[0]]||99); if(!od&&!f1)f1=st[0]; if(!f2)f2=st[0]}); window._dueSlot=f1||f2||null})();
  steps.forEach(function(st,i){var ok=done(st[0]);
    var od=!ok&&sh>=(ENDS[st[0]==='tres'?(settings.tresAm?'tresA':'tresN'):st[0]]||99);
    h+='<span class="dn'+(ok?' ok':(od?' od':(i===nxt?' nx':'')))+'"><i><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>'+st[1].replace(' ','<br>').replace('قبل ','قبل<br>').replace('بعد ','بعد<br>')+'</span>';
    if(i<steps.length-1)h+=ar.replace('{c}',ok?' ok':'')});
  var hr=now.getHours(), late=(hr>=22||hr<4);
  var html='<div class="dtr"><i style="width:'+(el._bw||0)+'px"></i></div><div class="dst">'+h+'</div>'+(late&&nd<5?'<div class="dw">تحذير: '+(nd?('تم تسجيل '+nd+' من '+steps.length+' فقط'):'لا يوجد تسجيل اليوم')+'، والمطلوب 5 على الأقل</div>':'');
  if(el._h!==html){ el._h=html; el.innerHTML=html; var bi=el.querySelector('.dtr i'); if(bi)bi.style.transition='none'; el.hidden=false; if(bi){bi.offsetWidth; bi.style.transition=''} fitDayBar() }
  else{ el.hidden=false; fitDayBar() }
}
try{var _rrS=renderReadRem; renderReadRem=function(){var r=_rrS.apply(this,arguments); try{renderDayStrip()}catch(_){} return r}}catch(_){}
try{renderDayStrip()}catch(_){}
/* مسح الخط تدريجيًا (SMIL — شغال في سفاري) */
var _wid=0;
function wipeEl(el,dur){try{var sv=el.ownerSVGElement; if(!sv||!sv.viewBox||!sv.viewBox.baseVal)return; var vb=sv.viewBox.baseVal, NS='http://www.w3.org/2000/svg';
  var id='wp'+(++_wid), cp=document.createElementNS(NS,'clipPath'); cp.setAttribute('id',id);
  var r=document.createElementNS(NS,'rect'); r.setAttribute('x',vb.x-10); r.setAttribute('y',vb.y-30); r.setAttribute('height',vb.height+60); r.setAttribute('width',0);
  var an=document.createElementNS(NS,'animate'); an.setAttribute('attributeName','width'); an.setAttribute('from','0'); an.setAttribute('to',vb.width+20); an.setAttribute('dur',dur+'s'); an.setAttribute('begin','indefinite'); an.setAttribute('fill','freeze'); an.setAttribute('calcMode','spline'); an.setAttribute('keyTimes','0;1'); an.setAttribute('keySplines','.4 0 .2 1');
  r.appendChild(an); cp.appendChild(r); sv.insertBefore(cp,sv.firstChild); el.setAttribute('clip-path','url(#'+id+')');
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches){r.setAttribute('width',vb.width+20);return}
  setTimeout(function(){try{an.beginElement()}catch(_){r.setAttribute('width',vb.width+20)}},30)}catch(_){}}
/* رسالة الخطأ تفضل طول ما إنت في الصفحة، وتختفي لما تنتقل لصفحة تانية */
(function(){var _et=null, ap3=applyTab; applyTab=function(){var r=ap3.apply(this,arguments); try{if(_et&&_et!==tab){var er=document.getElementById('ferr'); if(er)er.textContent=''} _et=tab}catch(_){} return r}})();
/* القوايم اللي فتحتها بإيدك بتتقفل أول ما تخرج من التقارير أو الإعدادات (اللي بتفتح لوحدها تفضل زي ما هي) */
var _pt=null;
document.addEventListener('click',function(e){var sm=e.target&&e.target.closest&&e.target.closest('summary'); if(sm&&sm.parentNode&&sm.parentNode.tagName==='DETAILS')sm.parentNode.dataset.uo='1'},true);
(function(){var ap2=applyTab; applyTab=function(){var r=ap2.apply(this,arguments); try{var cur=tab;
  if(_pt&&_pt!==cur&&(_pt==='set'||_pt==='report')){document.querySelectorAll('[data-tab="'+_pt+'"] details, details[data-tab="'+_pt+'"]').forEach(function(d){if(d.dataset.uo==='1'){d.open=false; delete d.dataset.uo}})}
  _pt=cur}catch(_){} return r}})();
/* حركة رسم آخر 7 أيام في السجل */
var _c7=0;
function replayChart7(force){try{var cc=document.getElementById('chartcard'); if(!cc||cc.offsetParent===null)return; var g=cc.querySelector('svg .cw'); if(!g)return; var now=Date.now(); if(!force&&now-_c7<2500)return; _c7=now;
  var old=g.getAttribute('clip-path'); if(old){var m=/#(\w+)/.exec(old), c=m&&g.ownerSVGElement.querySelector('#'+m[1]); if(c&&c.parentNode)c.parentNode.removeChild(c)}
  wipeEl(g,1.4)}catch(_){}}
(function(){var ap=applyTab; applyTab=function(){var r=ap.apply(this,arguments); setTimeout(replayChart7,120); return r}})();
var _rc=renderChart; renderChart=function(){var r=_rc.apply(this,arguments); setTimeout(replayChart7,60); return r};
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')setTimeout(function(){replayChart7(true)},200)});
/* يعيد حركة رسمة آخر 24 ساعة كل ما ترجع للبرنامج */
function replaySpark(){try{var h=document.getElementById('hero'); if(!h||h.offsetParent===null)return; var sv=h.querySelector('.spark svg'), sl=sv&&sv.querySelector('.sl'); if(!sl)return;
  sv.classList.remove('still'); var sd=sv.querySelector('.sd'); if(sd){sd.style.animation='none'; void sd.getBoundingClientRect(); sd.style.animation=''}
  var old=sl.getAttribute('clip-path'); if(old){var m=/#(\w+)/.exec(old), c=m&&sv.querySelector('#'+m[1]); if(c&&c.parentNode)c.parentNode.removeChild(c)}
  h._vt=Date.now(); wipeEl(sl,1.3)}catch(_){}}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')setTimeout(replaySpark,150)});
window.addEventListener('pageshow',function(){setTimeout(replaySpark,150)});
window.addEventListener('focus',function(){setTimeout(replaySpark,150)});
/* يعيد تشغيل حركة الرسومات كل ما تفتح قايمة فيها رسومات */
document.addEventListener('toggle',function(e){var d=e.target; if(!d||d.tagName!=='DETAILS'||!d.open)return;
  if(!d.querySelector('svg .cb,svg .cw,.mbars,.pbars'))return;
  d.classList.remove('anim'); void d.offsetWidth; d.classList.add('anim');
  var ws=d.querySelectorAll('svg .cw'); for(var i=0;i<ws.length;i++)wipeEl(ws[i],1.4)},true);
/* يمنع إعادة حركة الرسم لو الرسم ما اتغيرش */
try{var _hr=document.getElementById('hero'); if(_hr&&window.MutationObserver)new MutationObserver(function(){
  var sv=_hr.querySelector('.spark svg'), sl=_hr.querySelector('.spark .sl'); if(!sv||!sl)return; var sig=sl.getAttribute('d'), now=Date.now(), vis=_hr.offsetParent!==null;
  if(sig===_hr._sig&&_hr._vt&&now-_hr._vt>2500)sv.classList.add('still');
  else{ if(sig!==_hr._sig){_hr._sig=sig; _hr._vt=0} wipeEl(sl,1.3)}
  if(vis&&!_hr._vt)_hr._vt=now}).observe(_hr,{childList:true})}catch(_){}
/* رابط مباشر: ?m=due (القراءة المستحقة الآن)|read|meal|corr|tres|nofood يفتح شاشة التسجيل على النوع المطلوب (لاختصارات سيري) */
(function(){
  var q; try{q=new URLSearchParams(location.search).get('m')||decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g,'').split('/')[0].replace(/^m[=:]/,'')}catch(_){return}
  if(!/^(read|due|meal|corr|tres|nofood)$/.test(q||''))return;
  var due=(q==='due'); if(due)q='read';
  /* ?g=120 : a reading typed/dictated in the shortcut itself (Ask for Input) is put in the box */
  var gv=''; try{gv=(new URLSearchParams(location.search).get('g')||'').replace(/[\u0660-\u0669]/g,function(c){return c.charCodeAt(0)-1632}).replace(/[^0-9]/g,'')}catch(_){}
  if(!(+gv>=20&&+gv<=600))gv='';
  var touched=false; document.addEventListener('pointerdown',function(){touched=true},{once:true,capture:true});
  /* iOS opens the keyboard only from a real touch, so the first tap anywhere (not on a button or field) puts the cursor in the box and opens it */
  var armedAt=Date.now();
  function offTap(){document.removeEventListener('touchend',tapFocus,true)}
  function tapFocus(e){
    if(Date.now()-armedAt>120000){offTap(); return}
    var t=e.target; if(t&&t.closest&&t.closest('button,a,input,select,textarea,summary,label,[role=button],[data-go],#tabs,#askfab,.askov,.sdlg')){offTap(); return}
    offTap(); var el=document.getElementById(q==='tres'?'t':'g'); if(el&&!el.closest('[hidden]')){if(e.cancelable)e.preventDefault(); try{el.blur(); el.focus()}catch(_){}}
  }
  document.addEventListener('touchend',tapFocus,true);
  var runs=0;
  function go(){ if(touched)return; runs++;
    if(runs===1){try{var g=document.querySelector('[data-go="add"]'); if(g)g.click()}catch(_){}}
    if(due){try{renderDayStrip()}catch(_){} q='read'}
    var b=document.querySelector('[data-mode="'+q+'"]'); if(b&&!b.classList.contains('on')&&b.getAttribute('aria-pressed')!=='true')b.click();
    if(due){var ds=window._dueSlot, sl=document.getElementById('slot'); if(ds&&sl&&[].some.call(sl.options,function(o){return o.value===ds})&&sl.value!==ds){sl.value=ds; sl.dispatchEvent(new Event('change',{bubbles:true}))}}
    /* fill the reading sent by the shortcut */
    if(gv){try{var _gi=document.getElementById('g'); if(_gi&&!_gi.value){_gi.value=gv; _gi.dispatchEvent(new Event('input',{bubbles:true}))}}catch(_){}}
    /* keep the reading box just under the header on every pass, until the first touch (layout shifts while data loads) */
    {try{var _in=document.getElementById(q==='tres'?'t':'g'), _hd=document.getElementById('top'); if(_in){var _hb=_hd?_hd.getBoundingClientRect().bottom:0; window.scrollTo(0,Math.max(0,_in.getBoundingClientRect().top+(window.scrollY||0)-_hb-150))}}catch(_){}}
    /* cursor + number keyboard in the reading box as soon as the shortcut opens the app */
    if(/^(read|meal|tres)$/.test(q)){try{var _t=(q==='tres')?document.getElementById('t'):document.getElementById('g'); if(_t&&!_t.closest('[hidden]')&&document.activeElement!==_t)_t.focus({preventScroll:true})}catch(_){}}
  }
  setTimeout(go,900); setTimeout(go,1700); setTimeout(go,2600); setTimeout(go,4200);
})();
try{var _rtS=renderTresRem; renderTresRem=function(){var r=_rtS.apply(this,arguments); try{renderDayStrip()}catch(_){} return r}}catch(_){}
window.addEventListener('resize',function(){try{renderDayStrip()}catch(_){}});
try{var _dsEl=document.getElementById('dstrip'); if(_dsEl&&window.ResizeObserver)new ResizeObserver(function(){fitDayBar()}).observe(_dsEl)}catch(_){}
document.addEventListener('visibilitychange',function(){if(!document.hidden)try{renderDayStrip()}catch(_){}});
window.addEventListener('pageshow',function(){try{renderDayStrip()}catch(_){}});
[250,1200,3000].forEach(function(t){setTimeout(function(){try{renderDayStrip()}catch(_){}},t)});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-tam]'))setTimeout(function(){try{renderDayStrip()}catch(_){}},0)});
var lastMode=null;
function recSite(kind){
  var from=Date.now()-14*864e5;
  var E=prep().filter(function(e){return e.site&&e.d.getTime()>=from&&((kind==='a'&&e.apidra>0)||(kind==='t'&&e.tresiba>0))});
  var cnt=siteCounts(E,kind), last=E.slice().sort(function(a,b){return b.d-a.d})[0];
  var PREF=kind==='a'?['ab_r','ab_l']:['th_r','th_l','ar_r','ar_l'], SEC=kind==='a'?['ar_r','ar_l','th_r','th_l']:['ab_r','ab_l'];
  var allIds=SITES.map(function(x){return x[0]}), li=last?allIds.indexOf(last.site):-1;
  function rot(id){return ((allIds.indexOf(id)-li-1)+6)%6}
  function rg(g){return g.slice().sort(function(a,b){return cnt[a]-cnt[b]||rot(a)-rot(b)})}
  var ranked=kind==='t'?rg(['th_r','th_l']):['ab_r','ab_l','ar_r','ar_l'].sort(function(a,b){return cnt[a]-cnt[b]||(a[0]==='a'&&a[1]==='b'?0:1)-(b[0]==='a'&&b[1]==='b'?0:1)||rot(a)-rot(b)});
  if(kind==='a'&&Date.now()<Date.parse('2026-12-29T00:00:00+02:00'))ranked=ranked.filter(function(x){return x!=='ar_l'}); /* left arm in a cast: left out of suggestions until 29 Dec 2026 */
  if(last&&ranked.length>1){ranked=ranked.filter(function(x){return x!==last.site}); ranked.push(last.site)}
  return {E:E,cnt:cnt,last:last,ranked:ranked,next:ranked[0]};
}
function renderSiteLine(){
  var el=$('#siteline'); if(!el)return;
  var kind=imode==='tres'?'t':'a';
  if(imode==='read'){el.hidden=true; return}
  var R=recSite(kind), all=prep().filter(function(e){return e.site&&e.id!==editingId&&((kind==='a'&&e.apidra>0)||(kind==='t'&&e.tresiba>0))}), l=all[all.length-1];
  el.innerHTML='<span class="sli">'+ico('pin')+'</span><span class="slt">'+(l?'<small>آخر مرة: '+(SITE_LABEL[l.site]||'')+'</small>':'')+'<b>يفضل: '+SITE_LABEL[R.next]+'</b></span><span class="slm">الخريطة ‹</span>';
  el.dataset.k=kind; el.hidden=false;
  var dose=kind==='t'?num($('#t').value):num($('#a').value), st=$('#site');
  if(!editingId){
    if(st.value&&st.value===siteAuto.v&&(siteAuto.k!==kind||dose<=0))st.value='';
    if(dose>0&&(!st.value||st.value===siteAuto.v)){st.value=R.next; siteAuto={v:R.next,k:kind}}
  }
}
var siteAuto={v:'',k:''};
function renderModeHint(){
  try{renderSiteLine()}catch(_){}
  var mh=$('#modehint'); if(!mh)return; var txt='';
  if(false){var ns=nextSite(); if(ns.last)txt='آخر حقنة: '+ns.last+(ns.needle==='reuse'?' · بنفس السن':ns.needle==='new'?' · بسن جديد':'')}
  else if(false){var L=prep().filter(function(e){return e.apidra>0&&e.site&&e.id!==editingId}), l=L[L.length-1]; if(l)txt='آخر حقنة أبيدرا: '+(SITE_LABEL[l.site]||'')+(l.needle==='reuse'?' · بنفس السن':l.needle==='new'?' · بسن جديد':'')}
  var was=mh.hidden||!mh.textContent; mh.textContent=txt; mh.hidden=!txt; if(txt&&was)snd('tick');
}
function nextSite(){
  var r=recSite('t'), L=prep().filter(function(e){return e.tresiba>0&&e.site});
  return {last:L.length?(SITE_LABEL[L[L.length-1].site]||''):'',needle:L.length?L[L.length-1].needleT:'',next:L.length?r.next:''};
}
function renderReadRem(E){
  var el=$('#readrem'); if(!el)return; if(role==='view'){el.hidden=true; return}
  var now=new Date(), h=now.getHours()+now.getMinutes()/60, h24=h<4?h+24:h, tk=lk(now);
  var T=(E||prep()).filter(function(e){return lk(e.d)===tk&&e.glucose!=null}), rows=[];
  var has=function(sl){return T.some(function(e){return e.slot===sl})};
  var anyIn=function(a,b){return T.some(function(e){var hh=e.d.getHours(); hh=hh<4?hh+24:hh; return hh>=a&&hh<b})};
  var later=function(ref){return T.some(function(e){return e!==ref&&e.d>ref.d})};
  if(settings.cgm){el.hidden=true; el.innerHTML=''; return}
  var dis=lsGet('ysg:rrdis',{}); if(dis.k!==tk)dis={k:tk,s:[]}; var isDis=function(sl){return (dis.s||[]).indexOf(sl)>=0};
  var TA=(E||prep()).filter(function(e){return lk(e.d)===tk});
  var fdue=(function(){var n=Date.now(), st=new Date(n-4*36e5); st=new Date(st.getFullYear(),st.getMonth(),st.getDate(),4).getTime(), din=0;
    prep().forEach(function(e){var t=null; if(e.slot==='dn_before')t=e.d.getTime(); else if(e.slot==='dn_after')t=e.d.getTime()-2*36e5; if(t!=null&&t<=n&&n-t<20*36e5&&t>din)din=t});
    return din?{at:Math.max(din+8*36e5,st),din:true}:{at:st+2*36e5,din:false}})();
  if(Date.now()>=fdue.at&&h<11&&!has('fast')&&!anyIn(4,11)&&!isDis('fast'))rows.push([fdue.din?'مرّت 8 ساعات على العشاء. سجّل قراءة الصائم':'لم تُسجَّل قراءة الصائم اليوم بعد','fast']);
  if(fdue.din&&Date.now()<fdue.at&&Date.now()>=fdue.at-8*36e5+20*6e4&&!prep().some(function(e){return e.slot==='fast'&&e.d.getTime()>fdue.at-8*36e5})&&!isDis('fastplan')){var _fd=new Date(fdue.at); rows.push(['قراءة الصائم الساعة '+_fd.toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'}),'fastplan'])}
  var bb=TA.filter(function(e){return e.slot==='bf_before'}).pop();
  var lunchStarted=TA.some(function(e){return e.slot==='ln_before'});
  if(bb&&!has('bf_after')&&!later(bb)&&!isDis('bf_after')&&!lunchStarted&&h24<14&&now-bb.d>=2*36e5)rows.push(['مضت ساعتان على الفطار. لم تُسجَّل قراءة ما بعد الفطار بعد','bf_after']);
  var lb=TA.filter(function(e){return e.slot==='ln_before'}).pop(), db=TA.filter(function(e){return e.slot==='dn_before'}).pop();
  if(lb&&!has('ln_after')&&!later(lb)&&!isDis('ln_after')&&!TA.some(function(e){return e.slot==='dn_before'})&&h24<20&&now-lb.d>=2*36e5)rows.push(['مضت ساعتان على الغداء. لم تُسجَّل قراءة ما بعد الغداء','ln_after']);
  if(db&&!has('dn_after')&&!later(db)&&!has('bed')&&!isDis('dn_after')&&h24<23&&now-db.d>=2*36e5)rows.push(['مضت ساعتان على العشاء. لم تُسجَّل قراءة ما بعد العشاء','dn_after']);
  if((h>=22||h<4)&&!has('bed')&&!has('dn_after')&&!anyIn(21,28)&&!isDis('bed'))rows.push(['لم تُسجَّل قراءة قبل النوم بعد','bed']);
  el.hidden=!rows.length;
  el.innerHTML=rows.map(function(r){return '<div class="rr"><span>'+esc(r[0])+'</span><span style="display:flex;gap:14px;flex:none"><button type="button" class="link" data-remslot="'+r[1]+'">سجّل الآن</button><button type="button" class="link" data-remdis="'+r[1]+'" style="color:var(--muted)">تجاهل</button></span></div>'}).join('');
}
function setStockInputs(){['A','T'].forEach(function(k){var el=$('#sstock'+k.toLowerCase()); if(el)el.value=settings['stock'+k]==null?'':settings['stock'+k]})}
function recvDlg(){
  var rows=[['A','أقلام أبيدرا'],['T','أقلام ترسيبا']].map(function(x){return {k:x[0],n:x[1],q:0,t:'p'}}).concat(suppList().filter(function(x){return x.pc>0}).map(function(x){return {k:x.k,n:x.n+' (علب)',q:0,t:'s'}}));
  var d=document.createElement('div'); d.className='sdlg'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true');
  function paint(){d.innerHTML='<div class="sdc"><h3>استلام العلاج الشهري</h3><p class="small">اكتب ما استلمته هذا الشهر. يُضاف إلى المتبقي لديك.</p><div class="rcv">'+rows.map(function(r,i){return (i===2?'<p class="subh">المكملات</p>':(i===0?'<p class="subh">الأنسولين</p>':''))+'<div class="rcr"><span>'+esc(r.n)+'</span><div class="stp"><button type="button" data-rq="'+i+':-1" aria-label="إنقاص">−</button><b>'+r.q+'</b><button type="button" data-rq="'+i+':1" aria-label="زيادة">+</button></div></div>'}).join('')+'</div><div class="acts"><button type="button" class="primary" data-rok>تأكيد</button><button type="button" data-rno>إلغاء</button></div></div>'}
  paint();
  d.addEventListener('click',function(e){
    var q=e.target.closest('[data-rq]'); if(q){var a=q.dataset.rq.split(':'), r=rows[Number(a[0])]; r.q=Math.max(0,Math.min(r.t==='p'?50:20,r.q+Number(a[1]))); paint(); return}
    if(e.target.closest('[data-rno]')||e.target===d){d.remove(); return}
    if(e.target.closest('[data-rok]')){
      var ch={medGot:monthKey()}, nl=toLocalInput(new Date()), E=prep(), L=JSON.parse(JSON.stringify(suppList())), sc=false;
      rows.forEach(function(r){ if(!r.q)return;
        if(r.t==='p'){var i=penStock(r.k,E), left=i?i.left:0; ch['stock'+r.k]=Math.round((left+r.q*300)/300*100)/100; ch['stockAt'+r.k]=nl}
        else {var it=L.filter(function(x){return x.k===r.k})[0]; if(it){var c=suppLeft(it); it.base=(c||0)+r.q*it.pc; it.at=nl; sc=true}}});
      if(sc)ch.supps=L; settings=Object.assign({},settings,ch); persistSettings(); setStockInputs(); _spSig=''; d.remove(); render(); snd('done'); toast('تم. سنُذكّرك الشهر القادم'); return}
  });
  document.body.appendChild(d);
}
function monthKey(){var d=new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)}
function renderMedRem(){
  var el=$('#medrem'); if(!el)return;
  var show=authed&&role!=='view'&&settings.medGot!==monthKey();
  el.hidden=!show; el.innerHTML=show?'<div class="rr"><span>العلاج الشهري: هل حصلتم عليه؟</span><button type="button" class="link" data-med="done">حصلنا عليه</button></div>':'';
}
function renderVisitRem(){
  var el=$('#visitrem'); if(!el)return; var vn=settings.visitNext, now=Date.now();
  if(role==='view'||!vn||new Date(vn).getTime()>now||now-new Date(vn).getTime()>30*DAY){el.hidden=true; return}
  var missed=false; try{missed=localStorage.getItem('ysg:vmiss')===vn}catch(e){}
  el.hidden=false;
  var pick=false; try{pick=localStorage.getItem('ysg:vpick')===vn}catch(e){}
  el.innerHTML=pick?'<div class="rr"><span>أجّل الموعد إلى</span><span style="display:flex;gap:14px;flex:none;flex-wrap:wrap"><button type="button" class="link" data-visit="p1">بكرة</button><button type="button" class="link" data-visit="p7">بعد أسبوع</button><button type="button" class="link" data-visit="new">تاريخ آخر</button></span></div>'
   :'<div class="rr"><span>فات موعد الطبيب ('+dayLong(new Date(vn))+'). هل ذهبت؟</span><span style="display:flex;gap:14px;flex:none"><button type="button" class="link" data-visit="done">نعم</button><button type="button" class="link" data-visit="skip">أجّل</button></span></div>';
}
function renderTresRem(){
  var el=$('#tresrem'); if(!el)return; var T=settings.tresAm?prep().filter(function(e){return e.tresiba>0&&Date.now()-e.d.getTime()<18*36e5}):tresToday();
  if(!tresWin()||role==='view'){el.hidden=true; return}
  if(T.length){el.hidden=true; el.innerHTML=''; return}
  el.hidden=false; el.classList.toggle('done',T.length>0);
  el.innerHTML=T.length?'<span>ترسيبا اليوم سُجّلت ✓ ('+fmt(T.reduce(function(a,e){return a+e.tresiba},0))+' وحدة)</span>':'<span>لم تُسجَّل ترسيبا اليوم بعد</span><button type="button" class="link" id="tresgo">سجّل ترسيبا</button>';
}
var MEAL_SLOTS=['bf_before','bf_after','ln_before','ln_after','dn_before','dn_after'], READ_SLOTS=['other','fast','bed'];
function setSlotOptions(){
  var allow=imode==='meal'?MEAL_SLOTS:imode==='read'?READ_SLOTS:null, order=imode==='read'?READ_SLOTS:null;
  var list=allow?SLOTS.filter(function(x){return allow.indexOf(x[0])>=0||x[0]===keepSlot}):SLOTS;
  if(order)list=list.slice().sort(function(a,b){var ia=order.indexOf(a[0]),ib=order.indexOf(b[0]); return (ia<0?9:ia)-(ib<0?9:ib)});
  var key=list.map(function(x){return x[0]}).join();
  if(key===slotKey)return; slotKey=key; var cur=$('#slot').value;
  $('#slot').innerHTML=list.map(function(x){return '<option value="'+x[0]+'">'+x[1]+'</option>'}).join('');
  var has=function(v){return list.some(function(x){return x[0]===v})}, ds=defaultSlot();
  $('#slot').value=has(cur)?cur:imode==='read'?((function(){try{return fastDue()}catch(_){return false}})()&&has('fast')?'fast':((function(){var n=new Date(),q=n.getHours()+n.getMinutes()/60; return q>=22.5||q<4})()&&has('bed')?'bed':'other')):has(ds)?ds:(has('dn_after')?'dn_after':list[0][0]);
}
function syncCorr(){
  try{var _ph=document.querySelector('.p-ins>h3'); if(_ph){var _tn=[].filter.call(_ph.childNodes,function(n){return n.nodeType===3})[0]; if(_tn)_tn.nodeValue=(imode==='corr')?'جرعة تصحيحية':'الأنسولين'}}catch(_){}
  $('#corr').checked=imode==='corr'; $('#nodose').checked=imode==='nofood';
  [].forEach.call(document.querySelectorAll('#modebar button'),function(b){b.setAttribute('aria-pressed',b.dataset.mode===imode?'true':'false')});
  $('#f').dataset.mode=imode; updateModeButtons(); setSlotOptions();
  var showT=imode==='tres'||(!!editingId&&num($('#t').value)>0);
  var showFood=imode==='meal'||imode==='nofood', showIns=imode==='meal'||imode==='corr'||showT;
  document.querySelector('.p-food').hidden=!showFood;
  var pr=document.querySelector('.p-read'); if(pr)pr.hidden=(imode==='tres'&&(!editingId||!$('#g').value))||(imode==='corr'&&!editingId); paintG();
  var pk=document.querySelector('.p-ket'); if(pk){var kshow=imode==='corr'||(!!editingId&&!$('#kbox').hidden); if(!kshow&&!pk.hidden&&!editingId)clearKet(); pk.hidden=!kshow}
  if(imode==='corr'&&!editingId&&!$('#a').value){$('#a').value='2'; window._corrDef=true} else if(imode!=='corr'&&window._corrDef){if($('#a').value==='2')$('#a').value=''; window._corrDef=false}
  document.querySelector('.p-ins').hidden=!showIns||(isSnack()&&!settings.carbMode);
  $('#slot').closest('.field').hidden=(imode==='corr'||imode==='nofood'||imode==='tres');
  var af=document.querySelector('.field.a'); af.hidden=!(imode==='meal'||imode==='corr'); if(af.hidden&&$('#a').value)$('#a').value='';
  var px=document.querySelector('.p-extra'); if(px)px.hidden=(imode==='corr'&&!editingId)||isSnack()||trExtraHide();
  $('#tbox').hidden=!showT; if(!showT&&$('#t').value){$('#t').value=''; $('#needleT').value=''}
  if(imode==='tres'&&lastMode!=='tres'&&!editingId){
    if(!$('#t').value&&settings.plan>0)$('#t').value=String(settings.plan);
    if(!$('#needleT').value)$('#needleT').value='new';
  }
  lastMode=imode;
  try{$('#tamf').hidden=!(imode==='tres'&&role!=='view'); paintTam()}catch(_){}
  renderModeHint();
  $('#calc').hidden=(imode!=='meal'&&!trCalcOn())||isSnack(); try{updateCalc()}catch(_){} var ib=$('#icrbox'); if(ib&&imode!=='meal')ib.hidden=true;
}
var modeTouched=false;
function setMode(m){
  modeTouched=true;
  if(window.__siteShield){window.__siteShield.hidden=false; clearTimeout(siteShieldT)}
  if(lastMode==='tres'&&m!=='tres'){$('#site').value=''; $('#needleT').value=''; $('#t').value=''}
  var _pm=imode; imode=m;
  keepSlot=null; if(m==='corr'||m==='nofood')$('#slot').value='other'; if(m==='tres')$('#slot').value='bed';
  setSlotOptions(); if(m==='read'&&PREMEAL.indexOf(curSlot())>=0)$('#slot').value='other'; try{if(m==='read'&&!editingId&&fastDue()&&!slotTouched&&[].some.call($('#slot').options,function(o){return o.value==='fast'}))$('#slot').value='fast'}catch(_){}
  if(m==='corr'||m==='read'||m==='tres'){if(!editingId&&_pm==='meal'){$('#a').value=''; try{autoA=null}catch(_){} window._corrDef=false} mealItems=[]; ['m1n','m1c','m2n','m2c'].forEach(function(i){$('#'+i).value=''}); renderMeal()}
  try{var tf=$('#tdf'); tf.hidden=!(imode==='tres'&&!editingId); $('#tamf').hidden=!(imode==='tres'&&role!=='view'); paintTam(); if(!tf.hidden)$('#tdt').value=toLocalInput(new Date())}catch(_){}
  try{applySnack()}catch(_){} syncInj(); renderHint(prep()); updateCalc();
}
document.addEventListener('click',function(e){
  var mb=e.target.closest&&e.target.closest('[data-med]');
  var ap=e.target.closest&&e.target.closest('[data-addpen]');
  if(ap){if(role==='view')return; var raw=ap.dataset.addpen, mn=raw.slice(-1)==='-', kk=raw.charAt(0), pi=penStock(kk,prep()), lf=pi?pi.left:0, cn=+settings['stock'+kk]||0, usd=Math.max(0,cn*300-lf), ch={}; if(mn&&lf<=0){toast('لا يوجد قلم لإنقاصه'); return} ch['stock'+kk]=Math.round(Math.max(mn?usd/300:0,cn+(mn?-1:1))*100)/100; if(!settings['stockAt'+kk])ch['stockAt'+kk]=toLocalInput(new Date()); settings=Object.assign({},settings,ch); persistSettings(); setStockInputs(); render(); toast((mn?'أُنقص قلم ':'أُضيف قلم ')+(kk==='A'?'أبيدرا':'ترسيبا')); return}
  if(mb){recvDlg(); return}
  var vb=e.target.closest&&e.target.closest('[data-visit]');
  if(vb){
    var act=vb.dataset.visit;
    if(act==='done'){settings=Object.assign({},settings,{visitLast:toLocalInput(new Date()),visitNext:null}); persistSettings(); syncSettingsInputs(); render(); toast('سُجّلت آخر زيارة اليوم. اكتب موعد الزيارة القادمة.'); act='new'}
    else if(act==='skip'){try{localStorage.setItem('ysg:vpick',settings.visitNext)}catch(x){} render(); return}
    else if(act==='p1'||act==='p7'){var o=new Date(settings.visitNext), n=new Date(); n.setDate(n.getDate()+(act==='p1'?1:7)); n.setHours(o.getHours(),o.getMinutes(),0,0); settings=Object.assign({},settings,{visitNext:toLocalInput(n)}); persistSettings(); syncSettingsInputs(); render(); toast('اتأجّل الموعد إلى '+dayLong(n)+'.'); return}
    if(act==='new'){gotoVisit()}
    return;
  }
  var uf=e.target.closest&&e.target.closest('[data-usefix]'); if(uf){$('#a').value=uf.dataset.usefix; syncInj(); return}
  var rd=e.target.closest&&e.target.closest('[data-remdis]'); if(rd){var dd=lsGet('ysg:rrdis',{}),tk0=lk(new Date()); if(dd.k!==tk0)dd={k:tk0,s:[]}; dd.s=(dd.s||[]).concat(rd.dataset.remdis); lsSet('ysg:rrdis',dd); renderReadRem(); return}
  var rb=e.target.closest&&e.target.closest('[data-remslot]'); if(rb){go('add'); setMode('read'); $('#slot').value=rb.dataset.remslot; syncInj(); showForm(); return}
  if(e.target.closest&&e.target.closest('#tresgo')){go('add'); setMode('tres'); showForm()}});
$('#modebar').addEventListener('click',function(e){var b=e.target.closest('button[data-mode]'); if(!b)return;
  setMode(b.dataset.mode);
  if(b.dataset.mode==='read'){var g=$('#g'); if(g&&!g.closest('[hidden]')){try{g.focus()}catch(_){}}}});
imode=defMode(); syncCorr();
function updateAplan(){var el=$('#aplan'); if(!el)return; el.innerHTML=''; return; var v={bf_before:settings.fixBf,ln_before:settings.fixLn,dn_before:settings.fixDn}[$('#slot').value]; el.innerHTML=(imode==='meal'&&v>0)?'جرعة الطبيب الثابتة: <b>'+fmt(v)+' وحدة</b> <button type="button" class="link" data-usefix="'+v+'">اكتبها في الخانة</button>':''}
var lastLinkSlot=null, autoA=null, autoSup=[];
var SLOT_SUPP={bf_after:['omega','milga'],ln_after:['calmag','d3']}, SLOT_FIX={bf_before:'fixBf',ln_before:'fixLn',dn_before:'fixDn'};
function slotLink(){
  if(editingId){lastLinkSlot=null; return}
  var sl=$('#slot').value; if(sl===lastLinkSlot)return; lastLinkSlot=sl;
  var a=$('#a');
  if(autoA!=null&&a.value===autoA){a.value=''} autoA=null;
  var k=SLOT_FIX[sl], v=k?settings[k]:null;
  if(imode==='meal'&&v>0&&role!=='view'&&a.value===''&&!isSnack()&&!settings.carbMode){a.value=String(v); autoA=a.value}
  autoSup.forEach(function(x){var b=document.querySelector('#supp .chip[data-supp="'+x+'"]'); if(b&&!b.disabled)b.setAttribute('aria-pressed','false')}); autoSup=[];
  /* المكملات مش بتتعلّم لوحدها: تتعلّم لما تدوس عليها، أو لو اتسجلت النهارده */
}
function autoNeedles(){try{if(editingId)return; if(num($('#a').value)>0&&!$('#needle').value)$('#needle').value='new'; if(num($('#t').value)>0&&!$('#needleT').value)$('#needleT').value='new'}catch(_){}}
function syncInj(){autoNeedles(); try{slotLink()}catch(_){} try{renderModeHint()}catch(_){} updateAplan(); syncCorr(); var on=num($('#a').value)>0||num($('#t').value)>0; $('#injrow').hidden=!on; $('#needleAwrap').hidden=!(num($('#a').value)>0); $('#needleTwrap').hidden=!(num($('#t').value)>0); if(num($('#t').value)>0&&!$('#ttime').value){var dv=$('#dt').value; $('#ttime').value=dv?dv.slice(11,16):''} if(!on)$('#injhint').hidden=true; else injHint()}
$('#needle').addEventListener('change',function(){injHint()}); $('#needleT').addEventListener('change',function(){injHint()}); $('#site').addEventListener('change',function(){injHint()});
['m1n','m1c','m2n','m2c'].forEach(function(i){$('#'+i).addEventListener('input',syncCorr)});
function syncInjKey(){autoNeedles(); try{renderModeHint()}catch(_){} updateAplan(); var on=num($('#a').value)>0||num($('#t').value)>0; $('#injrow').hidden=!on; $('#needleAwrap').hidden=!(num($('#a').value)>0); $('#needleTwrap').hidden=!(num($('#t').value)>0); if(num($('#t').value)>0&&!$('#ttime').value){var dv=$('#dt').value; $('#ttime').value=dv?dv.slice(11,16):''} if(!on)$('#injhint').hidden=true; else injHint()}
$('#a').addEventListener('input',function(){window._corrDef=false}); $('#a').addEventListener('input',syncInjKey); $('#t').addEventListener('input',syncInjKey);
function foodLabel(f){
  if(f.ov&&f.ov.u)return f.n+' — 1 '+f.ov.u+(f.ov.w>0?' ('+f.ov.w+' جم)':'')+' — '+fmt(f.ov.c)+' جم كارب';
  var d=f.d||''; if(f.w>0&&d.indexOf('جم')<0&&d.indexOf('مل')<0)d=(d?d+' · ':'')+f.w+' جم';
  return f.n+(d?' — '+d:'')+' — '+fmt(f.c)+' جم كارب';
}
(function(){
  var h='<option value="">🔍 بحث</option>', cur=null, open=false;
  DB.forEach(function(f){
    if(f.g!==cur){if(open)h+='</optgroup>'; h+='<optgroup label="'+esc(f.g)+'">'; cur=f.g; open=true}
    h+='<option value="'+f.i+'">'+esc(foodLabel(f))+'</option>';
  });
  if($('#foodpick'))$('#foodpick').innerHTML=h+'</optgroup>';
})();
(function(){var h='';for(var i=0;i<5;i++)h+='<div class="scalerow"><input type="text" inputmode="numeric" data-sc="'+i+'a" placeholder="من"><input type="text" inputmode="numeric" data-sc="'+i+'b" placeholder="إلى"><input type="text" inputmode="decimal" data-sc="'+i+'u" placeholder="وحدات"></div>';$('#sscale').innerHTML=h})();
function setNow(){$("#dt").value=toLocalInput(new Date()); try{$("#tdt").value=toLocalInput(new Date())}catch(_){} lastLinkSlot=null; autoA=null; autoSup=[]}
setNow();
function tickClock(){var d=new Date(); $('#today').innerHTML=esc(dayLong(d))+'<span class="clk">'+esc(timeStr(d))+'</span>'}
tickClock(); setInterval(tickClock,15000);

/* ---------- alert banner ---------- */
function renderBanner(E){
  var el=$('#alertbar');
  var gs=E.filter(function(e){return e.glucose!=null}), last=gs[gs.length-1];
  if(role==='view'||!authed||!last||!(last.glucose<rngOf(last.slot).lo||last.glucose>rngOf(last.slot).hi)||Date.now()-last.d.getTime()>6*36e5||lsGet(LS_D,'')===last.id){el.hidden=true; return}
  var low=last.glucose<rngOf(last.slot).lo, wasHidden=el.hidden, sev=last.glucose<54;
  el.dataset.k=low?'low':'high'; el.classList.toggle('mini',true); el.classList.remove('fade');
  el.innerHTML='<div><b>'+(low?'سكر منخفض ':'سكر مرتفع ')+fmt(last.glucose)+'</b><span>'+esc(slotLbl(last))+' · '+timeStr(last.d)+'</span>'+(sev?'<p>'+adviceFor(last.glucose,last.slot)+'</p>':'')+'</div><button type="button" class="x" aria-label="إغلاق" data-dismiss="'+esc(last.id)+'">×</button>';
  if(wasHidden&&shownAlertId!==last.id){try{if(navigator.vibrate)navigator.vibrate([250,120,250])}catch(e){}}
  shownAlertId=last.id; el.hidden=false;
  /* الشريط الصغير يختفي لوحده بعد 8 ثواني (الهبوط الشديد أقل من 54 يفضل لحد الإغلاق) */
  if(!sev&&window._bnId!==last.id){window._bnId=last.id; clearTimeout(window._bnT);
    window._bnT=setTimeout(function(){el.classList.add('fade'); setTimeout(function(){lsSet(LS_D,last.id); el.hidden=true; el.classList.remove('fade')},350)},8000)}
}

/* ---------- last reading ---------- */
function suppToday(T){var k={}; T.forEach(function(e){(e.supp||[]).forEach(function(x){k[x]=1})}); var n=SUPPS.filter(function(x){return k[x[0]]}).map(function(x){return x[1]}); return n.length?'<span>'+n.join(' + ')+' ✓</span>':''}
function ago(ms){var h=Math.floor(ms/36e5); return h>=48?Math.floor(h/24)+' يوم':h>=24?'يوم':h+' ساعة'}
function dtv(v){return !v?'':v.length===10?v+'T00:00':v}
function startOf(v){return new Date(dtv(v))}
function stripInfo(E){
  if(!settings.stripStart)return null;
  var total=settings.stripN||50, st=startOf(settings.stripStart), used=(E||prep()).filter(function(e){return e.glucose!=null&&e.d>=st&&!e.sn&&e.note!=='تسجيل تلقائي من الحساس'}).length;
  return {total:total,used:used,left:total-used};
}
function needleInfo(E){
  if(!settings.needleStart)return null;
  var total=settings.needleN||100, st=startOf(settings.needleStart), used=settings.needleUsed||0;
  (E||prep()).forEach(function(e){if(e.d<st)return; if(e.apidra>0&&penNeedle(e,'a')==='new')used++; if(e.tresiba>0&&penNeedle(e,'t')==='new')used++});
  return {total:total,used:used,left:total-used};
}
function renderNeedles(){
  var el=$('#needlebox'); if(!el)return; var i=needleInfo();
  if(!i){el.innerHTML='<p class="small">اكتب بداية العد، أو اضغط "بدء علبة أسنان جديدة".</p>'; return}
  var pct=Math.max(0,Math.min(100,Math.round(i.used/i.total*100)));
  el.innerHTML='<div class="stripline"><b>المتبقي '+Math.max(0,i.left)+'</b><span>المستخدم '+i.used+' من '+i.total+'</span></div><div class="stripbar'+(i.left<=10?' low':'')+'"><i style="width:'+pct+'%"></i></div>'+(i.left<=0?'<p class="small">العلبة خلصت. ابدأ علبة جديدة لما تفتحها.</p>':'');
}
function renderStrips(){ renderNeedles();
  var el=$('#stripbox'); if(!el)return; var i=stripInfo();
  if(!i){el.innerHTML='<p class="small">اكتب بداية استخدام العلبة، أو اضغط "بدء علبة جديدة".</p>'; return}
  var pct=Math.max(0,Math.min(100,Math.round(i.used/i.total*100)));
  el.innerHTML='<div class="stripline"><b>المتبقي '+Math.max(0,i.left)+'</b><span>المستخدم '+i.used+' من '+i.total+'</span></div><div class="stripbar'+(i.left<=5?' low':'')+'"><i style="width:'+pct+'%"></i></div>'+(i.left<=0?'<p class="small">العلبة خلصت. ابدأ علبة جديدة لما تفتحها.</p>':'');
}
function careNotes(E){
  var out=[], now=Date.now(), tk=lk(new Date()), yk=lk(new Date(now-DAY));
  if(settings.cgm&&settings.sensorStart){var sst=new Date(settings.sensorStart+'T00:00:00'), sday=Math.floor((now-sst.getTime())/864e5)+1, sleft=SENSOR_DAYS-sday;
    if(sday>=1&&sleft<=2)out.push(sleft<0?'انتهى السينسر. بدّله.':sleft===0?'اليوم آخر يوم للسينسر.':'السينسر ينتهي بعد '+spDays(sleft)+'.')}
  try{suppList().forEach(function(x){var l=suppLeft(x); if(l==null)return; var u=x.u||10, w=unW(x); if(l<=0)out.push('انتهى '+x.n+'.'); else if(suppDaysLeft(x,l)<7)out.push(x.n+': باقي '+stripsTxt(l,u,w)+' (يكفي '+spDays(Math.max(1,suppDaysLeft(x,l)))+').')})}catch(_){}
  var ni=needleInfo(E); if(ni&&ni.left<=10)out.push(ni.left<=0?'أسنان الأقلام خلصت.':'باقي '+ni.left+(ni.left<=10&&ni.left>2?' أسنان':' سنًّا')+' من أسنان الأقلام.');
  var si=stripInfo(E); if(si&&si.left<=5)out.push(si.left<=0?'شرائط السكر خلصت.':'باقي '+si.left+(si.left===1?' شريط':' شرائط')+' من شرائط السكر.');
  [['A','أبيدرا'],['T','ترسيبا']].forEach(function(x){var i=penStock(x[0],E); if(i&&i.days!==null&&i.days<=(settings.stockDays||14))out.push(i.days<=0?'مخزون '+x[1]+' شبه منتهٍ.':'مخزون '+x[1]+' يكفي '+spDays(i.days)+'.')});
  var inj=E.filter(function(e){return e.apidra>0||e.tresiba>0});
  var lastInj=inj[inj.length-1];
  if(lastInj&&now-lastInj.d.getTime()<2*DAY){
    [['a','أبيدرا'],['t','ترسيبا']].forEach(function(pn){
      var lastNew=null, lastInfo=null, lastUse=null;
      inj.forEach(function(e){var v=penNeedle(e,pn[0]); if(!v)return; lastUse=e; if(v==='new')lastNew=e; lastInfo=e});
      if(lastInfo&&penNeedle(lastInfo,pn[0])==='reuse'&&(!lastNew||now-lastNew.d.getTime()>=DAY)&&now-lastUse.d.getTime()<2*DAY)
        out.push(lastNew?'غيّر سن قلم '+pn[1]+' (آخر تغيير منذ '+ago(now-lastNew.d.getTime())+').':'غيّر سن قلم '+pn[1]+' قبل الحقنة القادمة.');
    });
    var withSite=inj.filter(function(e){return e.site&&SITE_LABEL[e.site]});
    if(withSite.length>=2){
      var a=withSite[withSite.length-1], b=withSite[withSite.length-2];
      if(a.site===b.site&&now-a.d.getTime()<2*DAY)out.push('حقنتان متتاليتان في '+SITE_LABEL[a.site]+'. بدّل المكان.');
    }
  }
  /* visit reminder shown by its own bar */
  var hasOld=E.some(function(e){return lk(e.d)<tk});
  var R=E.filter(function(e){return e.glucose!=null}), lastR=R[R.length-1], kHi=settings.ketHigh||300, kHr=settings.ketHours||3;
  if(lastR&&lastR.glucose>kHi&&now-lastR.d.getTime()<6*36e5){
    var t0=lastR.d; for(var ri=R.length-2;ri>=0&&R[ri].glucose>kHi;ri--)t0=R[ri].d;
    if(lastR.d-t0>=(kHr-0.25)*36e5&&!E.some(function(e){return e.ketT&&e.d>=t0}))out.push('السكر فوق '+kHi+' منذ '+ago(now-t0.getTime())+'. أجرِ تحليل كيتون.');
  }
  var lastK=null; E.forEach(function(e){if(e.ketT)lastK=e});
  if(lastK&&now-lastK.d.getTime()<12*36e5&&ketLevel(lastK.ketT,lastK.ketV)[0]==='danger')out.push('آخر نتيجة كيتون: '+ketText(lastK)+'. كلّم الطبيب فورًا.');
  if(settings.ketExp){var kl=Math.ceil((new Date(settings.ketExp+'T12:00:00').getTime()-now)/DAY); if(kl<0)out.push('انتهت صلاحية شرائط الكيتون.'); else if(kl<=30)out.push('شرائط الكيتون تنتهي بعد '+spDays(kl)+'.')}
  var ckMissing=false;
  checksList().forEach(function(c){
    if(!c.d){ckMissing=true; return}
    var nx=new Date(c.d+'T12:00:00'); nx.setMonth(nx.getMonth()+c.m); var cl=Math.ceil((nx.getTime()-now)/DAY);
    if(cl<=0)out.push('فات موعد فحص '+c.n+'.'); else if(cl<=14)out.push('فحص '+c.n+' بعد '+spDays(cl)+'.');
  });
  if(ckMissing&&hasOld&&E.length&&now-E[0].d.getTime()>7*DAY){out.push('سجّل تواريخ الفحوصات الدورية من الإعدادات.')}
  if(settings.a1cDate){
    var nx=new Date(settings.a1cDate+'T12:00:00'); nx.setMonth(nx.getMonth()+3);
    var left=Math.ceil((nx.getTime()-now)/DAY);
    if(left<=0)out.push('فات موعد التحليل التراكمي. أجرِه.');
    else if(left<=14)out.push('التحليل التراكمي بعد '+spDays(left)+'.');
  }else if(hasOld)out.push('سجّل تاريخ آخر تحليل تراكمي من الإعدادات.');
  if(hasOld){
    var vitDays={}, lastVit=null;
    E.forEach(function(e){if((e.supp||[]).some(function(x){return x==='vit'||x==='calmag'||x==='d3'||x==='milga'})){vitDays[lk(e.d)]=1; lastVit=e}});
    if(!vitDays[tk]&&!vitDays[yk])out.push(lastVit?'لم تُسجَّل الفيتامينات منذ '+relDay(lastVit.d)+'.':'لم تُسجَّل الفيتامينات بعد.');
  }
  return out;
}
var careN=[], careLast=0;
function careGlu(E){
  var now=Date.now(), lo=settings.low||90, hi=settings.high||250, o=[];
  (E||[]).forEach(function(e){var t=Date.parse(e.ts); if(e.glucose==null||isNaN(t)||now-t>DAY||t-now>36e5)return; var g=+e.glucose, k=g<lo?'منخفض':g>hi?'مرتفع':''; if(!k)return;
    o.push([t,'سكر '+g+' — '+k+' · '+new Date(t).toLocaleString('ar-EG',{weekday:'short',hour:'numeric',minute:'2-digit'})])});
  return o.sort(function(a,b){return b[0]-a[0]}).slice(0,8).map(function(x){return x[1]});
}
var careViewLoaded=false;
function careViewLoad(){ if(careViewLoaded||role!=='view')return; careViewLoaded=true; try{var v=JSON.parse(localStorage.getItem('ysg-care-v1')||'null'); if(v){settings.careSeen=v.s||[]; settings.careDis=v.d||{}}}catch(_){} }
/* a dismissed alert stays dismissed (any later day); only ketone-safety alerts are re-shown the next day. Numbers in the text are ignored so "12 days left" and "11 days left" count as the same alert; glucose alerts stay exact. */
function careSafe(t){return t.indexOf('تحليل كيتون')>-1||t.indexOf('آخر نتيجة كيتون')>-1||/خلصت|انتهى|انتهت|شبه منتهٍ/.test(t)}
function careKey(t){return (careSafe(t)||/^سكر /.test(t))?t:t.replace(/[0-9٠-٩]+/g,'#')}
function careVisible(n){careViewLoad();var tk=lk(new Date()), D=settings.careDis||{}; return (n||[]).filter(function(t){return careSafe(t)?D[t]!==tk:!(D[careKey(t)]||D[t])})}
/* notifications that reached the phone are pulled into the app and removed from the tray, so the bell and the icon show the same number */
var lastBn=0, pkNew={};
/* the icon badge is always cleared once the app has been opened; only a push that arrives later brings it back. The bell keeps its own unread number. */
function applyIconBadge(){try{if(navigator.clearAppBadge)navigator.clearAppBadge()}catch(_){}}
document.addEventListener('visibilitychange',applyIconBadge); window.addEventListener('pagehide',applyIconBadge);
var PKEY='ysg-push-v1';
function pushList(){try{var l=JSON.parse(localStorage.getItem(PKEY)||'[]')||[], lim=Date.now()-3*864e5; return l.filter(function(x){return x&&x.k&&(x.at||0)>lim})}catch(_){return []}}
function pushSave(l){try{localStorage.setItem(PKEY,JSON.stringify(l.slice(-40)))}catch(_){}}
function pushAdd(k,t,b,at){
  if(!k)return false; var base=String(k).split(':')[0]; if(base==='generic'||base==='test'||!t)return false;
  var l=pushList(); if(l.some(function(x){return x.k===k}))return false; l.push({k:String(k),t:String(t),b:String(b||''),at:at||Date.now()}); pushSave(l); return true;
}
var PEQ={tres:'tresrem',trY:'tresrem',visit:'visitrem',visitp:'visitrem',visitdone:'visitrem',med:'medrem',fast:'readrem',bed:'readrem',cgmfast:'readrem',cgmbed:'readrem',cgmr1:'readrem',cgmr2:'readrem'};
function pushVisible(){
  return pushList().filter(function(x){
    var base=String(x.k).split(':')[0], rid=PEQ[base];
    if(rid){var el=document.getElementById(rid); if(el&&!el.hidden&&el.innerHTML.trim())return false}
    if((base==='g-low'||base==='g-high')&&(careN||[]).some(function(t){return /^سكر /.test(t)}))return false;
    /* a fasting / bedtime reminder disappears once that reading has been logged after it arrived */
    var need=(base==='fast'||base==='fastplan'||base==='cgmfast')?'fast':(base==='bed'||base==='cgmbed')?'bed':'';
    if(need){try{if(prep().some(function(e){return e.slot===need&&e.glucose!=null&&e.d.getTime()>x.at}))return false}catch(_){}}
    return true;
  });
}
function pullDelivered(){
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.getRegistration().then(function(r){return r&&r.getNotifications()}).then(function(L){
    if(!L||!L.length)return; var ch=false;
    L.forEach(function(n){ if(pushAdd(n.tag,n.title,n.body,n.timestamp))ch=true; try{n.close()}catch(_){} });
    try{careSet(careN)}catch(_){}
  }).catch(function(){});
}
function careSet(n){
  careN=n; var b=$('#bellbtn'); if(!b)return; var bd=b.querySelector('.bdg');
  var vis=careVisible(n), S=settings.careSeen||[], fresh=vis.filter(function(t){return S.indexOf(t)<0}), rc=remCount()+pushVisible().filter(function(x){return !x.s}).length;
  var bn=fresh.length+rc; lastBn=bn; applyIconBadge();
  try{if(navigator.serviceWorker&&navigator.serviceWorker.controller)navigator.serviceWorker.controller.postMessage({appN:bn})}catch(_){}
  if(fresh.length+rc){bd.hidden=false; bd.className='bdg'; bd.textContent=(fresh.length+rc)>9?'9+':String(fresh.length+rc)}
  else if(vis.length){bd.hidden=false; bd.className='bdg dot'; bd.textContent=''}
  else bd.hidden=true;
  if(fresh.length>careLast&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); setTimeout(function(){b.classList.remove('ring')},1000)}
  careLast=fresh.length; var cs0=$('#caresheet'); if(cs0&&!cs0.hidden)careList();
}
var careNew={};
function remItems(){return ['medrem','visitrem','readrem','tresrem'].map(function(id){var el=document.getElementById(id); if(!el||el.hidden||!el.innerHTML.trim())return ''; return id==='tresrem'?'<div class="rr">'+el.innerHTML.replace(/ id="tresgo"/,' data-tresgo="1"')+'</div>':el.innerHTML}).join('').replace(/>تجاهل</g,'>مسح<')}
function remCount(){var c=0; ['medrem','visitrem','readrem','tresrem'].forEach(function(id){var el=document.getElementById(id); if(!el||el.hidden||!el.innerHTML.trim())return; c+=id==='tresrem'?1:el.querySelectorAll('.rr').length}); return c}
function careKind(t){
  if(/منخفض/.test(t))return ['dl','drop']; if(/مرتفع/.test(t))return ['dh','drop']; if(/تحليل كيتون|نتيجة كيتون/.test(t))return ['dk','drop'];
  if(/مخزون|باقي|يكفي|ينتهي|انتهى|انتهت|خلصت|منتهٍ|أسنان|شرائط|قلم|سينسر|السينسر|صلاحية/.test(t))return ['st','box']; return ['in','bell'];
}
function careList(){
  var l=$('#cslist'), vis=careVisible(careN), rem=remItems(), nrem=remCount(), PV=pushVisible().slice().reverse(), npv=PV.length;
  var sub=$('#cssub'); if(sub){var tot=vis.length+nrem+npv; sub.textContent=''}
  var ca=$('#csall'); if(ca)ca.hidden=!(vis.length+nrem+npv);
  if(!vis.length&&!rem&&!npv){l.innerHTML='<div class="csempty ncempty"><span class="nci k-ok">'+ico('bell')+'</span><b>لا توجد إشعارات</b></div>'; return}
  function card(t,i){var pp=t.split(' · '), tt=pp[0], tm=pp.length>1?pp.slice(1).join(' · '):'', k=careKind(t), nw=!!careNew[t];
    return '<div class="ncard k-'+k[0]+(nw?' isnew':'')+'"><span class="nci" aria-hidden="true">'+ico(k[1])+'</span><div class="ncb"><div class="nct">'+esc(tt)+'</div><div class="ncm">'+(nw?'<span class="csnew">جديد</span>':'')+'</div></div><button type="button" class="csdis ncx" data-ci="'+i+'" aria-label="مسح"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg></button>'+(tm?'<time class="nctm">'+esc(tm)+'</time>':'')+'</div>'}
  var H=[], O=[]; vis.forEach(function(t,i){((/^سكر |تحليل كيتون|نتيجة كيتون/.test(t))?H:O).push(card(t,i))});
  function pcard(x){var k=careKind((x.t||'')+' '+(x.b||'')), tm=''; try{tm=new Date(x.at).toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'})}catch(_){}
    var nw=!!pkNew[x.k]; return '<div class="ncard k-'+k[0]+(nw?' isnew':'')+'"><span class="nci" aria-hidden="true">'+ico(k[1])+'</span><div class="ncb"><div class="nct">'+esc(String(x.t).replace(/^\S+\s/,''))+'</div><div class="ncm">'+esc(x.b)+(nw?'<span class="csnew">جديد</span>':'')+'</div></div><button type="button" class="csdis ncx pkdis" data-pk="'+esc(x.k)+'" aria-label="مسح"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg></button>'+(tm?'<time class="nctm">'+tm+'</time>':'')+'</div>'}
  function sec(n,c){return '<div class="ncsec"><span>'+n+'</span><em>'+c+'</em></div>'}
  l.innerHTML=PV.map(pcard).join('')+(H.length?sec('تحتاج انتباهك',H.length)+H.join(''):'')+(rem?sec('تذكيرات',nrem)+'<div class="csrem ncrem">'+rem+'</div>':'')+(O.length?sec('المخزون والمتابعة',O.length)+O.join(''):'');
}
function careSync(body){ if(role==='view'){try{localStorage.setItem('ysg-care-v1',JSON.stringify({s:settings.careSeen||[],d:settings.careDis||{}}))}catch(_){} return Promise.resolve()} return api(Object.assign({action:'care'},body)).then(function(r){if(r&&r.settings){if(r.settings.careSeen)settings.careSeen=r.settings.careSeen; if(r.settings.careDis)settings.careDis=r.settings.careDis; careSet(careN)}}).catch(function(){})}
function careOpen(){
  var vis=careVisible(careN), S=settings.careSeen||[]; careNew={}; vis.forEach(function(t){if(S.indexOf(t)<0)careNew[t]=1});
  var pl=pushList(); pkNew={}; pl.forEach(function(x){if(!x.s)pkNew[x.k]=1}); if(pl.some(function(x){return !x.s})){pushSave(pl.map(function(x){x.s=1; return x})); setTimeout(function(){careSet(careN)},0)}
  careList(); $('#caresheet').hidden=false; document.body.classList.add('csopen'); try{$('#csclose').focus({preventScroll:true}); $('#caresheet .cspanel').scrollTop=0}catch(_){}
  if(vis.some(function(t){return careNew[t]})){settings.careSeen=vis.slice(); careSet(careN); careSync({seen:vis})}
}
function careClearAll(){
  var vis=careVisible(careN), tk=lk(new Date()), o={}; vis.forEach(function(t){o[careKey(t)]=tk});
  if(vis.length){settings.careDis=Object.assign({},settings.careDis||{},o); careSync({dis:o})}
  for(var k=0;k<12;k++){var b=document.querySelector('#readrem [data-remdis]'); if(!b)break; b.click()}
  var pv=pushVisible().map(function(x){return x.k}); if(pv.length)pushSave(pushList().filter(function(x){return pv.indexOf(x.k)<0}));
  careSet(careN); careList();
}
function careClose(){$('#caresheet').hidden=true; document.body.classList.remove('csopen'); careNew={}; pkNew={}; careList()}
document.addEventListener('click',async function(e){
  var pk=e.target.closest&&e.target.closest('.pkdis'); if(pk){if(!(window._swOK||await askC('مسح هذا الإشعار؟','مسح','إلغاء')))return; var kk=pk.dataset.pk; pushSave(pushList().filter(function(x){return x.k!==kk})); careSet(careN); careList(); return}
});
document.addEventListener('click',async function(e){
  var d=e.target.closest&&e.target.closest('.csdis:not(.pkdis)'); if(!d)return;
  var vis=careVisible(careN), t=vis[+d.dataset.ci]; if(!t)return; if(!(window._swOK||await askC('مسح هذا الإشعار؟','مسح','إلغاء')))return; var tk=lk(new Date()), o={}; o[careKey(t)]=tk;
  settings.careDis=Object.assign({},settings.careDis||{},o); careSet(careN); careSync({dis:o});
});
document.addEventListener('click',async function(e){
  var t=e.target; if(!t.closest)return;
  if(t.closest('#bellbtn')){var o=!$('#caresheet').hidden; if(o)careClose(); else careOpen(); return}
  if(t.closest('#csall')){if(await askC('مسح جميع الإشعارات؟','مسح الكل','إلغاء'))careClearAll(); return}
  if(t.closest('#csclose')||t.id==='cscrim')careClose();
});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('#caresheet').hidden)careClose()});
['renderReadRem','renderTresRem','renderMedRem','renderVisitRem'].forEach(function(nm){try{var f=eval(nm); eval(nm+'=function(){var r=f.apply(this,arguments); try{careSet(careN)}catch(_){} return r}')}catch(_){}});
document.addEventListener('click',function(e){var t=e.target; if(t.closest&&t.closest('.csrem')&&t.closest('button')){setTimeout(function(){if(!$('#caresheet').hidden&&t.closest('button')&&!/data-med|data-visit|data-remdis/.test(t.closest('button').outerHTML))careClose()},0)}});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-tresgo]'); if(b){var o=document.getElementById('tresgo'); if(o)o.click()}});
function renderCare(E){
  var n=careNotes(E), el=$('#carebar');
  var d0=el.querySelector('details'), wasOpen=d0?d0.open:false;
  el.innerHTML=n.length?'<details'+(wasOpen?' open':'')+'><summary><span>تنبيهات للمتابعة</span><span class="cnt">'+n.length+'</span></summary><div class="carelist">'+n.map(function(t){return '<p>'+esc(t)+'</p>'}).join('')+'</div></details>':''; el.hidden=!n.length; careSet(role==='view'?careGlu(E):n.concat(careGlu(E)));
}
function injHint(){
  var el=$('#injhint'), msgs=[];
  var site=$('#site').value;
  if(site){
    var inj=prep().filter(function(e){return (e.apidra>0||e.tresiba>0)&&e.site&&e.id!==editingId});
    var last=inj[inj.length-1];
    
  }
  el.textContent=msgs.join(' '); el.hidden=!msgs.length;
}
function mealPairs(E){
  var aft={bf_before:'bf_after',ln_before:'ln_after',dn_before:'dn_after'}, out=[], L=E.slice().sort(function(a,b){return a.d-b.d});
  L.forEach(function(e,i){
    var as=aft[e.slot]; if(!as||e.glucose==null||!e.meal||!e.meal.length)return;
    for(var j=i+1;j<L.length;j++){var f=L[j], dt=f.d-e.d; if(dt>5*36e5)break; if(f.slot===as&&f.glucose!=null&&dt>=30*6e4){out.push({e:e,f:f,rise:f.glucose-e.glucose}); break}}
  });
  return out;
}
function doctorNotes(E){
  var h='', notes=[], P=mealPairs(E);
  var groups={}, order=[];
  P.forEach(function(p){
    var k=p.e.meal.map(function(m){return m.n}).sort().join('، ');
    if(!groups[k]){groups[k]={n:k,r:[],a:[]}; order.push(k)}
    groups[k].r.push(p.rise); if(p.e.apidra>0)groups[k].a.push(p.e.apidra);
  });
  var rows=order.map(function(k){var g=groups[k]; return {n:g.n,c:g.r.length,r:g.r.reduce(function(a,b){return a+b},0)/g.r.length,a:g.a.length?g.a.reduce(function(a,b){return a+b},0)/g.a.length:null}})
    .filter(function(x){return x.c>=2}).sort(function(a,b){return b.r-a.r}).slice(0,8);
  if(rows.length){
    h+='<h3>تأثير الوجبات على السكر</h3><p class="cap">الفرق بين قراءة قبل الوجبة وقراءة بعدها (بعد نصف ساعة حتى 5 ساعات). الوجبات المسجَّلة مرتين أو أكثر فقط.</p><div class="tw"><table><thead><tr><th>الوجبة</th><th>عدد المرات</th><th>متوسط الفرق</th><th>متوسط أبيدرا</th></tr></thead><tbody>'+
      rows.map(function(x){return '<tr><td>'+esc(x.n.length>70?x.n.slice(0,70)+'…':x.n)+'</td><td>'+x.c+'</td><td>'+(x.r>0?'+':'')+Math.round(x.r)+'</td><td>'+(x.a!=null?fmt(r1(x.a)):'')+'</td></tr>'}).join('')+'</tbody></table></div>';
  }
  [['bf','الفطار'],['ln','الغداء'],['dn','العشاء']].forEach(function(m){
    var Q=P.filter(function(p){return p.e.slot===m[0]+'_before'});
    if(Q.length<3)return;
    var avg=Q.reduce(function(s2,p){return s2+p.rise},0)/Q.length, lows=Q.filter(function(p){return p.f.glucose<settings.low}).length;
    if(avg>60)notes.push('متوسط ارتفاع السكر بعد '+m[1]+' كان +'+Math.round(avg)+' ('+Q.length+' مرة).');
    if(lows>=2)notes.push('السكر نزل أقل من '+settings.low+' بعد '+m[1]+' في '+lows+' مرة من '+Q.length+'.');
  });
  var F=E.filter(function(e){return e.glucose!=null&&(e.slot==='fast'||e.slot==='bf_before')});
  var fd={}, hasFast={}; F.forEach(function(e){if(e.slot==='fast')hasFast[lk(e.d)]=1});
  F.forEach(function(e){var k=lk(e.d); if(hasFast[k]&&e.slot!=='fast')return; if(!fd[k])fd[k]=[]; fd[k].push(e.glucose)});
  var days=Object.keys(fd), dv=days.map(function(k){return fd[k].reduce(function(a,b){return a+b},0)/fd[k].length});
  if(days.length>=3){
    var hi=dv.filter(function(v){return v>130}).length, av=Math.round(dv.reduce(function(a,b){return a+b},0)/dv.length);
    if(hi/days.length>=0.5)notes.push('سكر الصيام مرتفع في '+hi+' من '+days.length+' يومًا (المتوسط '+av+'، والمرجع المعتاد 80–130، والطبيب هو من يحدد الهدف).');
  }
  if(notes.length)h+='<h3>ملاحظات من التسجيلات</h3><p class="cap">ملاحظات حسابية من التسجيلات فقط، وليست تعليمات علاجية.</p><ul>'+notes.map(function(n){return '<li>'+esc(n)+'</li>'}).join('')+'</ul>';
  return h;
}
function heroGauge(g,slot){
  var R=rngOf(slot), lo=40, hi=300, cw=9, iw=100-2*cw, c=function(v){return cw+Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*iw},
      a=c(R.lo), b=c(R.hi), m=g<lo?cw/2:g>hi?100-cw/2:c(g);
  return '<div class="gauge" aria-hidden="true"><div class="gz"><i class="ex l" style="width:'+cw+'%"></i><i class="l" style="width:'+(a-cw)+'%"></i><i class="o" style="width:'+(b-a)+'%"></i><i class="h" style="width:'+(100-cw-b)+'%"></i><i class="ex h" style="width:'+cw+'%"></i></div><b class="gm" style="left:'+m+'%"></b></div>'+
    '<div class="gl"><span style="left:'+cw+'%">'+lo+'</span><span style="left:'+a+'%">'+R.lo+'</span><span style="left:'+b+'%">'+R.hi+'</span><span style="left:'+(100-cw)+'%">'+hi+'</span></div>';
}
var SCR={};
function scrubReg(id,W,H,none,pts){SCR[id]={W:W,H:H,none:none,pts:pts}}
(function(){
  var act=null;
  function geo(svg,d){var r=svg.getBoundingClientRect(),sx=r.width/d.W,sy=r.height/d.H,ox=0,oy=0;
    if(!d.none){var k=Math.min(sx,sy);ox=(r.width-d.W*k)/2;oy=(r.height-d.H*k)/2;sx=sy=k}
    return {r:r,sx:sx,sy:sy,ox:ox,oy:oy}}
  function upd(ev){
    var a=act, g=geo(a.svg,a.d), px=ev.clientX-g.r.left, best=null, bd=1e9;
    a.d.pts.forEach(function(p){var dx=Math.abs(g.ox+p.x*g.sx-px); if(dx<bd){bd=dx;best=p}});
    if(!best)return;
    var par=a.svg.parentElement, pr=par.getBoundingClientRect(),
        cx=g.r.left-pr.left+g.ox+best.x*g.sx, cy=g.r.top-pr.top+g.oy+best.y*g.sy, e=best.e;
    a.ln.style.left=cx+'px'; a.ln.style.top=(g.r.top-pr.top)+'px'; a.ln.style.height=g.r.height+'px';
    a.dt.style.left=cx+'px'; a.dt.style.top=cy+'px';
    var c='var(--'+status(e.glucose,e.slot)[0]+')'; a.dt.style.background=c;
    var d=e.d, today=d.toDateString()===new Date().toDateString(),
        lab=e.sn?'الحساس':slotLbl(e);
    a.tp.innerHTML='<b>'+e.glucose+'</b><span>'+(today?'':d.toLocaleDateString(LOC,{weekday:'short'})+' ')+timeStr(d)+(lab?' · '+esc(lab):'')+'</span>';
    var w=a.tp.offsetWidth, L=Math.max(w/2,Math.min(pr.width-w/2,cx));
    a.tp.style.left=L+'px';
  }
  function end(){if(!act)return; act.ln.remove();act.dt.remove();act.tp.remove(); act=null}
  document.addEventListener('pointerdown',function(ev){
    var svg=ev.target.closest&&ev.target.closest('svg[data-scr]'); if(!svg||!SCR[svg.getAttribute('data-scr')])return;
    end(); var par=svg.parentElement; if(getComputedStyle(par).position==='static')par.style.position='relative';
    var mk=function(c){var n=document.createElement('div'); n.className=c; par.appendChild(n); return n};
    act={svg:svg,d:SCR[svg.getAttribute('data-scr')],ln:mk('scrln'),dt:mk('scrdt'),tp:mk('scrtp')};
    try{svg.setPointerCapture(ev.pointerId)}catch(_){}
    upd(ev);
  });
  document.addEventListener('pointermove',function(ev){if(act)upd(ev)});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(t){document.addEventListener(t,end)});
})();
function heroSpark(E){
  var now=Date.now(), t0=now-DAY, pts=E.filter(function(e){var t=e.d.getTime(); return e.glucose!=null&&t>=t0&&t<=now}).sort(function(a,b){return a.d-b.d});
  if(pts.length<2)return '';
  var W=300,H=64,pad=6, vs=pts.map(function(e){return e.glucose}), lo=Math.min(Math.min.apply(null,vs),settings.low)-15, hi=Math.max(Math.max.apply(null,vs),settings.high)+15, y=function(v){return H-pad-(v-lo)/(hi-lo)*(H-2*pad)}, x=function(t){return pad+(t-t0)/DAY*(W-2*pad)};
  var d=pts.map(function(e,i){return (i?'L':'M')+x(e.d.getTime()).toFixed(1)+' '+y(e.glucose).toFixed(1)}).join(' '), lp=pts[pts.length-1];
  scrubReg('h',W,H,true,pts.map(function(e){return {x:x(e.d.getTime()),y:y(e.glucose),e:e}}));
  return '<div class="spark"><span class="spl">آخر 24 ساعة</span><svg data-scr="h" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="اتجاه السكر خلال آخر 24 ساعة"><rect x="0" y="'+y(settings.high).toFixed(1)+'" width="'+W+'" height="'+(y(settings.low)-y(settings.high)).toFixed(1)+'" class="sb"/><path d="'+d+'" class="sl"/><circle cx="'+x(lp.d.getTime()).toFixed(1)+'" cy="'+y(lp.glucose).toFixed(1)+'" r="3.4" class="sd"/></svg></div>';
}
function renderHero(E){
  var tk=lk(new Date());
  var T=E.filter(function(e){return lk(e.d)===tk});
  var gs=E.filter(function(e){return e.glucose!=null});
  var last=gs[gs.length-1];
  var ap=T.reduce(function(s,e){return s+(e.apidra>0?e.apidra:0)},0), tr=T.reduce(function(s,e){return s+(e.tresiba>0?e.tresiba:0)},0);
  var st=last?status(last.glucose,last.slot):null;
  var trd='';
  try{var pv=gs.length>1?gs[gs.length-2]:null;
    if(last&&pv){var mi=(last.d-pv.d)/6e4;
      if(mi>=10&&mi<=60){var rt=(last.glucose-pv.glucose)/mi, ar=Math.abs(rt), dg=ar<1?0:ar<=2?45:90, sg=rt<0?1:-1, rot=dg===0?0:sg*dg,
        nm=dg===0?'ثابت تقريبًا':(rt>0?'صاعد':'نازل')+(dg===90?' بسرعة':'');
        trd='<span class="trd" title="اتجاه تقريبي من آخر قراءتين" aria-label="'+nm+'"><svg viewBox="0 0 24 24" style="transform:rotate('+rot+'deg)" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>'}}
  }catch(_){}
  var h=$('#hero'); h.dataset.s=st?st[0]:'none'; var _pv=window._heroPrev;
  h.innerHTML=
    '<div class="hero-top"><div><p class="eyebrow">آخر قراءة</p><p class="big"><span class="num">'+(last?fmt(last.glucose):'—')+'</span><span class="unit">mg/dL</span>'+trd+'</p></div>'+
    (st?'<span class="pill '+st[0]+'">'+st[1]+'</span>':'')+'</div>'+
    '<p class="meta">'+(last?esc(slotLbl(last))+' · '+relDay(last.d)+' '+timeStr(last.d):'سجّل أول قراءة من النموذج أدناه.')+'</p>'+(last?heroGauge(last.glucose,last.slot)+heroSpark(E):'')+
    '<div class="tiles"><div class="a"><span>وحدات أبيدرا اليوم</span><b>'+fmt(ap)+'</b></div><div class="t"><span>وحدات ترسيبا اليوم</span><b>'+fmt(tr)+'</b></div><div class="r"><span>عدد قراءات اليوم</span><b>'+gs.filter(function(e){return lk(e.d)===tk}).length+'</b></div></div>'+(suppToday(T)?'<p class="suppline">'+suppToday(T)+'</p>':'');
  try{var nm=h.querySelector('.num'), nv=last?Number(last.glucose):null;
    if(nm&&nv!=null&&window._heroPrev!=null&&window._heroPrev!==nv&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
      var fr=window._heroPrev, t0=performance.now(), dur=600; (function stp(now){var k=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-k,3); nm.textContent=fmt(Math.round(fr+(nv-fr)*e)); if(k<1)requestAnimationFrame(stp); else nm.textContent=fmt(nv)})(t0)
    }
    window._heroPrev=nv}catch(_){}
  try{ /* tiles (today's units / readings): count smoothly to the new value when it changes */
    var TP=window._tilePrev||(window._tilePrev={}), rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    [].forEach.call(h.querySelectorAll('.tiles>div'),function(d){var k=d.className, bb=d.querySelector('b'); if(!bb)return; var raw=bb.textContent.replace(/[^0-9.\-]/g,''), nvv=parseFloat(raw), pv=TP[k]; TP[k]=nvv;
      if(rm||isNaN(nvv)||pv==null||isNaN(pv)||pv===nvv)return; var t1=performance.now(), txt=bb.textContent, dec=(raw.split('.')[1]||'').length;
      (function st2(n){var q=Math.min(1,(n-t1)/600), e=1-Math.pow(1-q,3), v=pv+(nvv-pv)*e; if(q<1){bb.textContent=dec?v.toFixed(dec):String(Math.round(v)); requestAnimationFrame(st2)} else bb.textContent=txt})(t1)})
  }catch(_){}
}

/* ---------- chart ---------- */
function chartSVG(E,startMs,nDays,label){
  var end=startMs+nDays*DAY, span=end-startMs;
  var pts=E.filter(function(e){var t=e.d.getTime(); return e.glucose!=null&&t>=startMs&&t<end});
  if(pts.length<1)return null;
  var vals=pts.map(function(p){return p.glucose});
  var yMin=Math.max(0,Math.min(40,Math.floor((Math.min.apply(null,vals)-10)/10)*10));
  var yMax=Math.max(settings.high+40,Math.ceil((Math.max.apply(null,vals)+10)/10)*10);
  var W=360,H=200,pl=34,pr=4,pt=10,pb=26;
  function X(t){return pl+(t-startMs)/span*(W-pl-pr)}
  function Y(v){return pt+(yMax-v)/(yMax-yMin)*(H-pt-pb)}
  var sid='c'+nDays; scrubReg(sid,W,H,false,pts.map(function(p){return {x:X(p.d.getTime()),y:Y(p.glucose),e:p}}));
  var s='<svg data-scr="'+sid+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(label)+'">';
  s+='<rect x="'+pl+'" y="'+Y(settings.high)+'" width="'+(W-pl-pr)+'" height="'+(Y(settings.low)-Y(settings.high))+'" fill="var(--ok)" fill-opacity=".13"/>';
  var gstep=nDays>31?7:1;
  for(var k=0;k<=nDays;k+=gstep){var gx=X(startMs+k*DAY); s+='<line x1="'+gx+'" y1="'+pt+'" x2="'+gx+'" y2="'+(H-pb)+'" stroke="var(--line)" stroke-width="1"/>'}
  [settings.low,settings.high].forEach(function(v){
    s+='<line x1="'+pl+'" y1="'+Y(v)+'" x2="'+(W-pr)+'" y2="'+Y(v)+'" stroke="var(--muted)" stroke-opacity=".55" stroke-dasharray="3 3"/>';
    s+='<text x="'+(pl-6)+'" y="'+(Y(v)+3.5)+'" text-anchor="end" font-size="10" fill="var(--muted)">'+v+'</text>';
  });
  if(FAST_RNG.hi>yMin&&FAST_RNG.hi<yMax){
    s+='<line class="fsline" x1="'+pl+'" y1="'+Y(FAST_RNG.hi)+'" x2="'+(W-pr)+'" y2="'+Y(FAST_RNG.hi)+'" stroke-width="1.1" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>';
    s+='<text class="fsl" x="'+(pl-6)+'" y="'+(Y(FAST_RNG.hi)+3.5)+'" text-anchor="end" font-size="10">'+FAST_RNG.hi+'</text>';
  }
  var lstep=nDays<=7?1:Math.ceil(nDays/8);
  for(var k2=0;k2<nDays;k2+=lstep){
    var mid=startMs+k2*DAY+DAY/2, dd=new Date(mid);
    var lab=nDays<=7?WD[dd.getDay()]:(dd.getDate()+'/'+(dd.getMonth()+1));
    s+='<text x="'+X(mid)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="var(--muted)">'+lab+'</text>';
  }
  s+='<g class="cw"><polyline fill="none" stroke="var(--muted)" stroke-opacity=".6" stroke-width="1.5" stroke-linejoin="round" points="'+pts.map(function(p){return X(p.d.getTime()).toFixed(1)+','+Y(p.glucose).toFixed(1)}).join(' ')+'"/>';
  pts.forEach(function(p,i){
    var c='var(--'+status(p.glucose,p.slot)[0]+')', last=i===pts.length-1;
    s+='<circle cx="'+X(p.d.getTime()).toFixed(1)+'" cy="'+Y(p.glucose).toFixed(1)+'" r="'+((last||nDays<=14)?(last?5.5:4):3)+'" fill="'+c+'" stroke="var(--surface)" stroke-width="1.5"/>';
  });
  return s+'</g></svg>';
}
function renderChart(E){
  var t0=midnight(new Date()), wk=t0-((new Date(t0).getDay()+1)%7)*DAY, svg=chartSVG(E,wk,7,'رسم قراءات السكر لهذا الأسبوع من السبت إلى الجمعة');
  $('#chart').innerHTML=svg?svg+'<p class="cap">المنطقة الخضراء هي المعدل: من '+settings.low+' إلى '+settings.high+' mg/dL.<br>قراءة الصائم: من '+FAST_RNG.lo+' إلى '+FAST_RNG.hi+' mg/dL.</p>':'<p class="empty">يظهر الرسم بعد تسجيل أول قراءة هذا الأسبوع.</p>';
}

function rowGroup(sl){return sl==='fast'||sl==='bf_before'||sl==='bf_after'?'bf':sl==='ln_before'||sl==='ln_after'?'ln':sl==='dn_before'||sl==='dn_after'?'dn':sl==='bed'?'bed':'ot'}
function ketLevel(t,v){
  if(t==='b'){var n=Number(v); return n<0.6?['ok','طبيعي']:n<1.5?['watch','راقب']:n<=3?['danger','خطر: اتصل بالطبيب فورًا']:['danger','طوارئ: اتصل بالطبيب أو الإسعاف']}
  return v==='neg'?['ok','طبيعي']:v==='small'?['watch','راقب']:v==='mod'?['danger','خطر: اتصل بالطبيب فورًا']:['danger','طوارئ: اتصل بالطبيب أو الإسعاف'];
}
function ketText(e){var l=ketLevel(e.ketT,e.ketV); return 'كيتون '+(e.ketT==='b'?'دم '+e.ketV+' mmol/L':'بول '+(KET_U[e.ketV]||''))+' · '+l[1]}
function ketUI(){
  var u=$('#kt').value==='u'; $('#kvwrap').hidden=u; $('#kuwrap').hidden=!u;
  var h=$('#khint'), v=u?$('#ku').value:$('#kv').value.trim();
  if(!v||(!u&&isNaN(Number(v.replace(',','.'))))){h.hidden=true; return}
  var l=ketLevel(u?'u':'b',u?v:Number(v.replace(',','.'))); h.hidden=false; h.className='msg ket-'+l[0]; h.textContent=l[1];
}
function clearKet(){$('#kbox').hidden=true; $('#showk').hidden=false; $('#showkt').textContent='إضافة'; $('#showk').setAttribute('aria-pressed','false'); $('#kt').value='u'; $('#kv').value=''; $('#ku').value=''; ketUI(); $('#khint').hidden=true}
function readKet(){
  if($('#kbox').hidden)return {ok:true,t:null,v:null};
  if($('#kt').value==='u')return $('#ku').value?{ok:true,t:'u',v:$('#ku').value}:{ok:true,t:null,v:null};
  var raw=$('#kv').value.trim().replace(',','.'); if(!raw)return {ok:true,t:null,v:null};
  var n=Number(raw); if(!isFinite(n)||n<0||n>15)return {ok:false};
  return {ok:true,t:'b',v:String(n)};
}
function hm(t){var p=String(t).split(':'); return timeStr(new Date(2000,0,1,Number(p[0])||0,Number(p[1])||0))}
function checksList(){return Array.isArray(settings.checks)?settings.checks:DEFAULT_CHECKS}
function unitsTxt(n){n=Number(n); return n===1?'وحدة':n===2?'وحدتين':(Number.isInteger(n)&&n>=3&&n<=10)?n+' وحدات':fmt(n)+' وحدة'}
function penNeedle(e,pen){
  if(pen==='a')return e.apidra>0?(e.needle||null):null;
  return e.tresiba>0?(e.needleT||(e.apidra>0?null:e.needle)||null):null;
}
function penLbl(name,v){return v==='new'?'سن '+name+' جديد':v==='reuse'?'نفس سن '+name:''}
function extraText(e,rep){
  var p=[]; var na=penNeedle(e,'a'), nt=penNeedle(e,'t'); if(!rep&&na)p.push(penLbl('أبيدرا',na)); if(!rep&&nt)p.push(penLbl('ترسيبا',nt)); if(!rep&&e.site&&SITE_LABEL[e.site])p.push(SITE_LABEL[e.site]);
  (e.supp||[]).forEach(function(k){if(SUPP_LABEL[k])p.push(SUPP_LABEL[k])});
  return esc(p.join(' · '));
}
function mealText(e,hl){
  if(!e.meal||!e.meal.length)return '';
  var t=e.meal.map(function(m){return esc(m.n)+(m.u?' — '+qtxt(m.q,m.u):(m.q!==1?' ×'+fmt(m.q):''))+(m.x===1?' (كارب غير معروف)':m.x===2?' (كارب غير مؤكد)':'')}).join('، ');
  if(e.cx)return t+' (الإجمالي غير مكتمل'+(e.carbs>0?'، المعروف '+fmt(e.carbs)+' جم':'')+')';
  return t+(e.carbs>0?(hl?' <mark class="carbhl">الإجمالي '+fmt(e.carbs)+' جم كارب</mark>':' (الإجمالي '+fmt(e.carbs)+' جم كارب)'):'');
}

/* ---------- icons ---------- */
var ICONS={
 drop:'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
 syr:'<path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5M9 11l4 4M5 19l-3 3M14 4l6 6"/>',
 ut:'<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
 pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
 pill:'<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7"/>',
 cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
 box:'<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16ZM3.3 7 12 12l8.7-5M12 22V12"/>',
 moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
 chart:'<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
 clip:'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
 act:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
 user:'<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
 shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
 down:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
 target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
 clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
 note:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
 phone:'<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
 pen:'<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
 trash:'<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
 logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
var EXACTIC={'الكارب اليومي':'ut','التنبيهات والقياس':'bell','الجرعات':'syr','المخزون':'box','الهاتف':'phone','الحساب':'user','حدود التنبيه':'target','جهاز قياس مستمر':'act','الكيتون':'drop','نظام الجرعات':'syr','تصحيح السكر المرتفع':'target','مخزون الأقلام':'box','شرائط قياس السكر':'drop','أسنان الأقلام':'syr','المكملات':'pill','الأمان والمتابعة':'shield','نسخة احتياطية':'down','الفترة والتقرير':'cal','زيارة الطبيب':'cal','التحاليل والقياسات':'act','تقرير متابعة السكر':'clip','التحكم والتحليل':'chart','الجرعات والحقن':'syr','الفترة والملخص':'cal','تقرير الطبيب':'down','مؤشر التحكم في السكر':'target','الرسومات والتحليل':'chart','الجرعات الثابتة':'syr','جرعة ترسيبا':'syr','أماكن الحقن':'pin','التحليل التراكمي (HbA1c)':'drop','الفحوصات الدورية':'clip','بيانات الجسم':'act'};
function ico(n){return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[n]+'</svg>'}
var H3ICON=[['الكارب','ut'],['تقرير متابعة','clip'],['الفترة','cal'],['تقرير الطبيب','down'],['الرسومات','chart'],['قراءة السكر','drop'],['الأكل','ut'],['الأنسولين','syr'],['إضافات','pill'],['اختبار كيتون','drop'],['ملاحظات','note'],['الوزن والطول','act'],['زيارة الطبيب','cal'],['التحليل التراكمي','chart'],['الفحوصات','clip'],['حدود التنبيه','target'],['نظام الجرعات','ut'],['تصحيح السكر','syr'],['جهاز قياس','act'],['المكملات','pill'],['الأقلام المفتوحة','syr'],['مخزون الأقلام','box'],['الجرعات الثابتة','clock'],['شرائط قياس','drop'],['أسنان الأقلام','syr'],['الكيتون','drop'],['إشعارات الهاتف','bell'],['الحساب','user'],['نسخة احتياطية','down'],['الأمان','shield'],['تأثير الوجبات','ut'],['ملاحظات','note'],['أماكن الحقن','pin'],['مؤشر التحكم','target'],['قراءات السكر','chart'],['متوسط','chart'],['مجموع أبيدرا','syr'],['أنماط','act'],['بيانات','user'],['التفاصيل','note']];
function decorateIcons(){
  var hs=document.querySelectorAll('h3:not([data-ic]),details.acc>summary:not([data-ic]),details.msub>summary:not([data-ic])');
  for(var i=0;i<hs.length;i++){var h=hs[i]; h.setAttribute('data-ic','1'); if(h.closest('.dsum,.day,#pdfdoc'))continue; var t=h.textContent.trim(), hit=null; if(EXACTIC[t]&&h.tagName==='SUMMARY'){ var _sub=h.parentNode.classList.contains('msub'); hit=(_sub&&t==='الحساب')?'logout':EXACTIC[t]; h.insertAdjacentHTML('afterbegin',ico(hit)); continue}
    for(var j=0;j<H3ICON.length;j++){if(t.indexOf(H3ICON[j][0])===0||t.indexOf(H3ICON[j][0])>=0&&H3ICON[j][0].length>6){hit=H3ICON[j][1]; break}}
    if(hit)h.insertAdjacentHTML('afterbegin',ico(hit))}
}
(function(){var tm=null; try{new MutationObserver(function(){clearTimeout(tm); tm=setTimeout(decorateIcons,60)}).observe(document.body,{childList:true,subtree:true})}catch(_){} decorateIcons()})();

/* ---------- log ---------- */
var openDays={};
function renderLog(E){
  var el=$('#log');
  if(!E.length){el.innerHTML='<div class="card"><p class="empty">'+ico('note')+'لا توجد تسجيلات بعد. ستظهر أول قراءة أو جرعة هنا بعد حفظها.</p></div>'; return}
  var groups={}, order=[];
  E.slice().sort(dayOrder).forEach(function(e){var k=lk(e.d); if(!groups[k]){groups[k]=[]; order.push(k)} groups[k].push(e)});
  order.sort().reverse();
  var html='';
  var t0=new Date(Date.now()-SHIFT), since=(t0.getDay()+1)%7, nDays=since+1+(weeksShown-1)*7, cutoff='';
  for(var di=0;di<nDays;di++){
    var d=new Date(t0.getFullYear(),t0.getMonth(),t0.getDate()-di,12), k=dayKey(d), G=groups[k]||[];
    cutoff=k;
    if(di===0||d.getDay()===5){var ws=new Date(d.getFullYear(),d.getMonth(),d.getDate()-((d.getDay()+1)%7),12); html+='<h4 class="wkh">أسبوع من السبت '+esc(ws.toLocaleDateString(LOC,{day:'numeric',month:'long'}))+'</h4>'}
    var gs=G.filter(function(e){return e.glucose!=null});
    var avg=gs.length?Math.round(gs.reduce(function(s,e){return s+e.glucose},0)/gs.length):null;
    var ap=G.reduce(function(s,e){return s+(e.apidra>0?e.apidra:0)},0), tr=G.reduce(function(s,e){return s+(e.tresiba>0?e.tresiba:0)},0);
    var sum=[]; if(avg!=null)sum.push('متوسط '+avg); sum.push('أبيدرا '+fmt(ap)+' وحدة'); if(tr>0)sum.push('ترسيبا '+fmt(tr)+' وحدة');
    html+='<details class="day" data-k="'+k+'"'+((openDays[k]!==undefined?openDays[k]:di===0)?' open':'')+'><summary><div class="dsum"><h3>'+dayLong(d)+'</h3></div><span class="dcnt'+(G.length?'':' z')+'">'+G.length+'</span></summary><ul class="rows">'+(G.length?'':'<li class="row"><p class="empty">لا توجد تسجيلات في هذا اليوم</p></li>');
    G.forEach(function(e){
      var st=e.glucose!=null?status(e.glucose,e.slot):null, mt=mealText(e,1);
      html+='<li class="row g-'+rowGroup(e.slot)+(ketOnly(e)?' ketrow':(e.corr&&e.apidra>0)?' corrrow':'')+((e.sn||e.note==='تسجيل تلقائي من الحساس')?' autorow':'')+(window._freshId&&e.id===window._freshId?' fresh':'')+'"><div class="when"><b'+(ketOnly(e)?' class="ketb"':(e.corr&&e.apidra>0)?' class="corrb"':'')+'>'+esc((e.corr&&e.apidra>0&&!ketOnly(e))?'جرعة تصحيحية':slotLbl(e))+'</b><span>'+timeStr(e.d)+'</span></div>'+
        (st&&!(e.corr&&e.apidra>0&&!ketOnly(e))?'<div class="val"><span class="gnum"><b>'+fmt(e.glucose)+'</b><small>mg/dL</small></span><span class="tag '+st[0]+'">'+st[1]+'</span></div>':'')+
        '<div class="doses">'+(e.apidra>0?'<span class="dose a">'+ico('syr')+'أبيدرا '+fmt(e.apidra)+' وحدة</span>':'')+(e.corr&&e.apidra>0?'<span class="dose c">جرعة تصحيح (دون طعام)</span>':'')+(e.tresiba>0?'<span class="dose t">'+ico((e.d.getHours()>=4&&e.d.getHours()<15)?'syr':'moon')+'ترسيبا '+fmt(e.tresiba)+' وحدة</span>':'')+'</div>'+
        '<div class="acts"><button type="button" class="edt" aria-label="تعديل" title="تعديل" data-id="'+esc(e.id)+'">'+ico('pen')+'</button><button type="button" class="del" aria-label="حذف" title="حذف" data-id="'+esc(e.id)+'">'+ico('trash')+'</button></div>'+
        (mt?'<p class="mealtxt">'+ico('ut')+'الأكل: '+mt+'</p>':'')+
        ((extraText(e)||e.ketT||e.note)?'<div class="notes">'+(extraText(e)?'<p class="note">'+(e.site?ico('pin'):'')+extraText(e)+'</p>':'')+(e.ketT?'<p class="note ket-'+ketLevel(e.ketT,e.ketV)[0]+'">'+esc(ketText(e))+'</p>':'')+(e.note?'<p class="note">'+esc(e.note)+'</p>':'')+'</div>':'')+'</li>';
    });
    html+='</ul></details>';
  }
  if(order.some(function(k){return k<cutoff}))html+='<button type="button" class="ghost" id="more">عرض الأسابيع السابقة</button>';
  el.innerHTML=html;
}

/* ---------- Tresiba ---------- */
function renderHint(E){
  var el=$('#thint'), slot=curSlot(), tk=lk(new Date()), h='';
  var showT=true;
  if(showT){
    var tr=E.filter(function(e){return e.tresiba>0&&lk(e.d)===tk});
    if(tr.length&&imode==='tres'){
      var s=tr.reduce(function(a,e){return a+e.tresiba},0);
      var _lt=tr[tr.length-1], _lh=_lt.tresibaTime?Number(String(_lt.tresibaTime).slice(0,2)):_lt.d.getHours(); h+='<p><b class="warn">سُجّلت اليوم:</b> ترسيبا - '+((_lh>=4&&_lh<16)?'صباحًا':'مساءً')+'، '+fmt(s)+' وحدة، الساعة '+(tr[tr.length-1].tresibaTime?hm(tr[tr.length-1].tresibaTime):timeStr(tr[tr.length-1].d))+'. تأكّد أنك لا تكرر الجرعة.</p>';
    }
    $('#t').placeholder=settings.plan>0?fmt(settings.plan):'0'; if(settings.plan>0&&!editingId&&imode==='tres'&&!$('#t').value&&document.activeElement!==$('#t'))$('#t').value=String(settings.plan); $('#tplan').innerHTML=settings.plan>0?'':'جرعة الطبيب: اكتبها في الإعدادات وستظهر هنا كتذكير.';
  }
  el.innerHTML=h; el.hidden=!h;
}
var SYNC_MSG={
  noapi:'المزامنة لا تعمل: ملف الخادم (مجلد api) غير مرفوع على Vercel مع index.html',
  storage:'المزامنة لا تعمل: قاعدة البيانات (Upstash) غير موصولة بالمشروع',
  pinenv:'المزامنة لا تعمل: أضف المتغير FAMILY_PIN في Environment Variables ثم أعد النشر (Redeploy)',
  net:'المزامنة لا تعمل: لا يوجد اتصال بالخادم'
};
function renderStore(){
  var el=$('#store'), txt='';
  if(loaded&&mode==='cloud')txt=netErr?'لا يوجد اتصال الآن، ستُعاد المحاولة':'متزامن مع باقي الهواتف';
  else if(loaded&&syncErr)txt=SYNC_MSG[syncErr]||SYNC_MSG.net;
  el.classList.toggle('show',!!txt);
  el.classList.toggle('local',mode!=='cloud'||netErr);
  el.classList.toggle('bad',!!(loaded&&mode==='cloud'?false:(loaded&&syncErr)));
  el.querySelector('span').textContent=txt; el.setAttribute('aria-label',txt); el.setAttribute('title',txt); el.setAttribute('role','button');
}
(function(){var el=document.getElementById('store'); if(!el)return;
  el.addEventListener('click',function(){var t=el.getAttribute('aria-label')||''; if(!t)return;
    var m=el.classList.contains('local')||el.classList.contains('bad')?t:'بياناتك محفوظة ومتزامنة مع باقي الهواتف';
    var old=document.getElementById('storetip'); if(old){old.remove(); clearTimeout(window._stT)}
    var r=el.getBoundingClientRect(), tp=document.createElement('div'); tp.id='storetip'; tp.setAttribute('role','status'); tp.textContent=m; document.body.appendChild(tp);
    var w=tp.offsetWidth, cx=r.left+r.width/2, L=Math.max(8,Math.min(innerWidth-w-8,cx-w/2));
    tp.style.top=(r.bottom+8)+'px'; tp.style.left=L+'px'; tp.style.setProperty('--ax',(cx-L)+'px');
    requestAnimationFrame(function(){tp.classList.add('on')});
    window._stT=setTimeout(function(){tp.classList.remove('on'); setTimeout(function(){tp.remove()},200)},3200)});
  document.addEventListener('pointerdown',function(e){var tp=document.getElementById('storetip'); if(tp&&!el.contains(e.target))tp.remove()})})();
function gmsg(){
  var el=$('#gmsg'), v=num($('#g').value);
  if(v==null||isNaN(v)||v<=0){el.textContent=''; el.className='msg'; return}
  var sl=''; try{sl=curSlot()}catch(_){}
  var s=status(v,sl), R=rngOf(sl);
  if(s[0]==='ok'){el.textContent='في المعدل.'; el.className='msg ok'; return}
  el.className='msg '+s[0];
  el.innerHTML='<b>تنبيه: '+(s[0]==='low'?'أقل من '+R.lo:'أعلى من '+R.hi)+'.</b> '+adviceFor(v,sl);
}

/* ---------- meal items ---------- */
function slotGroup(slot){
  if(slot){ if(slot.indexOf('bf')===0)return 'bf'; if(slot.indexOf('ln')===0)return 'ln'; if(slot.indexOf('dn')===0)return 'dn'; return 'sn' }
  return 'sn';
}
function icrForGroup(g){if(!settings.carbMode)return null; var o={bf:settings.icrBf,ln:settings.icrLn,dn:settings.icrDn}[g]; return o||settings.icr||null}
function manualItems(){
  var out=[];
  [['m1n','m1c'],['m2n','m2c']].forEach(function(p){
    var n=$('#'+p[0]).value.trim(); if(!n)return;
    var c=num($('#'+p[1]).value);
    var bad=(c==null||isNaN(c)||c<0); out.push({name:n,disp:n,k:'man'+p[0],q:1,c:bad?null:c,missing:bad,manual:true,src:'man',u:'',pend:false});
  });
  return out;
}
function itemQ(m){return m.mode==='g'&&m.w>0?(m.gr||0)/m.w:m.q}
function allMeal(){return mealItems.concat(manualItems())}
function unk(m){return m.c==null||m.pend===true}
function mealCarbs(items){return items.reduce(function(s,m){return unk(m)?s:s+itemQ(m)*m.c},0)}
function unkItems(items){return items.filter(unk)}
function totHtml(m){
  if(m.c==null)return '<b data-tot class="unkv">غير معروف</b> <span class="rev">الكارب غير معروف</span>';
  return '<b data-tot>'+fmt(r1(itemQ(m)*m.c))+'</b> جم'+(m.pend?' <span class="rev">بانتظار تأكيد الكارب</span>':'');
}
function setTot(li,m){var t=li.querySelector('.mi-t'); if(t)t.innerHTML=totHtml(m)}
function ulabel(m){return m.u?unitLbl(m.u,m.q)+(m.q<1&&fracWord(m.q)?' ('+fracWord(m.q)+')':''):''}
var UPL={'معلقة':['معلقة','معلقتين','معالق'],'رغيف':['رغيف','رغيفين','أرغفة'],'ثمرة':['ثمرة','ثمرتين','ثمرات'],'كوب':['كوب','كوبين','أكواب'],'صباع':['صباع','صباعين','أصابع'],'حبة':['حبة','حبتين','حبات'],'قطعة':['قطعة','قطعتين','قطع'],'علبة':['علبة','علبتين','علب'],'حصة':['حصة','حصتين','حصص'],'شريحة':['شريحة','شريحتين','شرائح'],'كيس':['كيس','كيسين','أكياس'],'فلفلاية':['فلفلاية','فلفلايتين','فلفلايات'],'ساندويتش':['ساندويتش','ساندويتشين','ساندويتشات'],'وجبة':['وجبة','وجبتين','وجبات'],'عبوة':['عبوة','عبوتين','عبوات'],'طبق':['طبق','طبقين','أطباق']};
function unitLbl(u,q){var p=UPL[u]; if(!p)return u; if(q===2)return p[1]; if(q>=3&&q<=10&&Math.floor(q)===q)return p[2]; return p[0]}
var FRAC={'ربع':.25,'نص':.5,'ثلث':1/3,'سدس':1/6};
function unitOf(f){
  var o=f.ov; if(o&&o.u)return {u:o.u,n:1,c:o.c,w:o.w||0,desc:o.d||'',dunk:!o.d,drev:'',step:o.s||0.5,alts:o.a||[],src:'ov',raw:f.d||''};
  if(f.un)return {u:f.un.u,n:1,c:f.c,w:f.w||0,desc:f.un.d||'',dunk:!f.un.d,drev:'',step:f.un.s||0.5,alts:f.un.a||[],src:(f.s==='hamad'||f.s==='om')?f.s:'my',raw:f.d||''};
  if(f.pk)return {u:f.pk,n:1,c:f.c,w:0,desc:f.d||'',dunk:false,drev:'',step:1,alts:[],src:'tbl',raw:f.d||''};
  var d=String(f.d||''), n=1, u='حصة', step=.5, m;
  if(f.k==='fruit'||f.fruit){u='ثمرة'}
  else if((m=d.match(/(ربع|نص|ثلث)?\s*ثمرة/))){u='ثمرة'; n=m[1]?FRAC[m[1]]:1}
  else if(/ملعقتين/.test(d)){u='معلقة'; n=2; step=1}
  else if((m=d.match(/(\d+(?:\.\d+)?)\s*(?:ملاعق|ملعقة)/))){u='معلقة'; n=Number(m[1]); step=1}
  else if(/ملعقة ونص/.test(d)){u='معلقة'; n=1.5; step=1}
  else if(/ملعقة/.test(d)){u='معلقة'; n=1; step=1}
  else if((m=d.match(/(ربع|نص|ثلث)?\s*رغيف/))){u='رغيف'; n=m[1]?FRAC[m[1]]:1; step=.25}
  else if(/كوب وثلث/.test(d)){u='كوب'; n=4/3; step=.25}
  else if((m=d.match(/(ربع|نص|ثلث)?\s*كوب/))){u='كوب'; n=m[1]?FRAC[m[1]]:1; step=.25}
  else if((m=d.match(/(\d+)\s*(?:أصابع|صباع)/))){u='صباع'; n=Number(m[1]); step=1}
  else if(/(^|\s)صباع/.test(d)){u='صباع'; n=1; step=1}
  else if(/فلفلاية/.test(d)){u='فلفلاية'; n=1; step=1}
  else if((m=d.match(/(\d+)\s*(?:حبات|حبة|وسط|متوسط)/))){u='حبة'; n=Number(m[1]); step=1}
  else if((m=d.match(/(\d+)\s*(?:قطع|قطعة)/))){u='قطعة'; n=Number(m[1]); step=1}
  else if((m=d.match(/(ربع|نص|ثلث)\s*قطعة/))){u='قطعة'; n=FRAC[m[1]]; step=n}
  else if(/^علبتين/.test(d)){u='علبة'; n=2}
  else if(/^علبة/.test(d)){u='علبة'}
  else if(/^(قطعة|شريحة|كيس)/.test(d)){u=d.match(/^(قطعة|شريحة|كيس)/)[1]}
  else if(/^(واحدة|حبة)/.test(d)){u='حبة'}
  if(u==='حصة'&&/(ساندو[يت]ش|سندويتش)/.test(d)){u='ساندويتش';step=1}
  if(u==='حصة'&&f.g==='منتجات سوبر ماركت (للقطعة)'){u='عبوة';step=1}
  if(!(n>0))n=1;
  var dt=descOf(d,u);
  return {u:u,n:n,c:r4(f.c/n),w:r4((f.w||0)/n),desc:dt.t,dunk:dt.unk,drev:dt.rev,step:step,alts:[],src:f.e?'est':((f.s==='hamad'||f.s==='om')?f.s:f.g==='أكلك المعتاد'?'core':'tbl'),raw:d};
}
/* unit-size description: taken ONLY from the table text; never guessed */
function descOf(d,u){
  var size=d.match(/(كبير\w*|متوسط\w*|وسط|صغير\w*)/), fill=d.match(/(ممسوح\w*|مليان\w*|مكوم\w*)/), t=[], unk=false, rev='';
  if(u==='معلقة'){
    if(/كبير/.test(d))t.push('كبيرة');
    if(fill)t.push(fill[1].indexOf('ممسوح')===0?'ممسوحة':fill[1].indexOf('مكوم')===0?'مكوّمة':'مليانة'); else unk=true;
    if(!/كبير/.test(d)&&!unk)rev='حجم المعلقة غير مذكور';
  }else if(u==='صباع'||u==='فلفلاية'||u==='حبة'||u==='قطعة'){
    if(size)t.push(size[1]); else unk=true;
  }else{ if(size)t.push(size[1]); if(fill)t.push(fill[1]) }
  return {t:unk?'':t.join(' '),unk:unk,rev:rev};
}
function srcTxt(m){return {ov:'قيمة عدّلتها · من إدخالك',my:'صنف أضفته · من إدخالك',man:'أدخلته يدويًا · من إدخالك',est:'تقدير للمراجعة',core:'قائمة أكلك المعتاد · غير مراجَعة',tbl:'جدول الحصص (PDF) · مرجعي',hamad:'جدول التبادل الغذائي · مؤسسة حمد الطبية',om:'دليل عدّ الكربوهيدرات · وزارة الصحة (سلطنة عُمان)'}[m.src]||''}
function setUnit(m,idx){
  m.cur=idx; var a=idx>0?m.alts[idx-1]:null;
  if(a){m.u=a.u; m.c=m.bc==null?null:r4(m.bc*a.r); m.w=m.bw?r4(m.bw*a.r):0}
  else{m.u=m.bu; m.c=m.bc; m.w=m.bw}
}
function r4(x){return Math.round(x*10000)/10000}
function newItem(f,q){
  var o=unitOf(f), fr=f.k==='fruit', gm=!fr&&(o.u==='حصة'||o.u==='معلقة'||o.u==='كوب')&&o.w>0;
  var qq=(q||1)*o.n; if(f.k==='fruit')qq=q||1;
  var m={k:f.k||('x'+f.i),fk:f.n,name:fr?'':f.n,disp:f.n,d:o.desc,w:o.w,c:o.c,est:o.src==='est',q:qq,mode:gm?'g':'n',gr:Math.round(qq*o.w),fruit:fr,editc:false,
    u:o.u,step:o.step,src:o.src,bu:o.u,bc:o.c,bw:o.w,alts:o.alts||[],cur:0,dunk:o.dunk,drev:o.drev,raw:o.raw,d0:o.desc,pend:false};
  return m;
}
function addFood(f){
  var k=f.k||('x'+f.i), ex=mealItems.filter(function(m){return m.k===k})[0];
  if(ex&&!ex.fruit){if(ex.mode==='g'&&ex.w>0){ex.gr=Math.round((ex.gr||0)+ex.w)}else ex.q=r4(ex.q+(ex.step>=1?1:ex.step))}
  else mealItems.push(newItem(f,1));
  openMi=ex&&!ex.fruit?mealItems.indexOf(ex):mealItems.length-1;
  renderMeal(); updateCalc();
}
function descLine(m){
  var p=[];
  if(m.dunk&&!m.d)p.push('<span class="rev">الوصف غير محدد · راجع</span>');
  else{ if(m.d)p.push(esc(m.d)); if(m.drev)p.push('<span class="rev">'+esc(m.drev)+' · راجع</span>')}
  if(m.w>0)p.push('≈ '+r1(m.w)+' جم');
  return p.join(' · ');
}
function fracWord(q){var r=Math.round(q*100)/100,w={0.25:'ربع',0.33:'ثلث',0.5:'نص',0.67:'ثلثين',0.75:'تلات أرباع'}[r]; return w||''}
function qf(q){return String(Math.round(q*100)/100)}
function qtxt(q,u){return (q===2&&UPL[u]?'':qf(q)+' ')+(u?unitLbl(u,q):'')}
var openMi=-1;
function cntExtra(m,i){
  var h='';
  if(m.step<1)h+='<div class="mi-chips">'+[[0.25,'ربع'],[0.5,'نص'],[0.75,'٣ أرباع'],[1,'كامل']].map(function(k){return '<button type="button" data-qset="'+i+':'+k[0]+'"'+(Math.abs(m.q-k[0])<1e-6?' class="on"':'')+'>'+k[1]+'</button>'}).join('')+'</div>';
  if(m.w>0)h+='<label class="mi-wt">الوزن <input type="text" inputmode="decimal" data-f="wg" value="'+fmt(r1(m.q*m.w))+'" aria-label="الوزن بالجرام"> جم</label>';
  return h;
}
function pointG(m){return m.c>0&&m.w>0?15*m.w/m.c:m.w}
function miSum(m){
  if(m.mode==='g')return fmt(m.gr||0)+' جم';
  return qtxt(m.q,m.u)+(m.w>0?' · ≈ '+fmt(r1(m.q*m.w))+' جم':'');
}
function renderMeal(){ setTimeout(syncCorr,0);
  var el=$('#mlist'), ro=(role==='view');
  el.innerHTML=mealItems.map(function(m,i){
    var top=m.fruit
      ?'<input type="text" data-f="name" placeholder="اسم الفاكهة (مثلاً تفاح)" value="'+esc(m.name)+'" autocomplete="off">'
      :'<span><b>'+esc(m.disp)+'</b>'+(m.fruit?'':'<span class="u">'+(m.mode==='g'?'':descLine(m))+'</span>')+'</span>';
    var q=itemQ(m);
    var rmax=Math.max(m.step>=1?20:6,Math.ceil(q*2)), sl='';
    var amount=m.mode==='g'
      ?'<div class="mi-big mi-g"><button type="button" class="rb" data-gq="'+i+'" data-d="1" aria-label="زوّد الوزن">+</button><div class="bigq"><input type="text" inputmode="decimal" data-f="gr" value="'+(m.gr?fmt(m.gr):'')+'" aria-label="الوزن بالجرام"><span class="un">جم</span></div><button type="button" class="rb" data-gq="'+i+'" data-d="-1" aria-label="قلّل الوزن">−</button></div>'
       +(m.c>0&&m.w>0?'<p class="mi-gh">15 جم كارب = '+fmt(r1(pointG(m)))+' جم</p><div class="mi-chips">'+[0.5,1,2,3].map(function(k){var g=Math.round(pointG(m)*k); return '<button type="button" data-gset="'+i+':'+g+'">'+fmt(g)+'</button>'}).join('')+'</div>':'')
      :'<div class="mi-big"><button type="button" class="rb" data-q="'+i+'" data-d="1" aria-label="أكثر">+</button><div class="bigq"><input type="text" inputmode="decimal" data-f="q" value="'+qf(m.q)+'" aria-label="العدد">'
       +(m.alts&&m.alts.length?'<select class="unsel" data-unit="'+i+'" aria-label="الوحدة"><option value="0"'+(m.cur?'':' selected')+'>'+esc(m.bu)+'</option>'+m.alts.map(function(a,j){return '<option value="'+(j+1)+'"'+(m.cur===j+1?' selected':'')+'>'+esc(a.u)+'</option>'}).join('')+'</select>':'<span class="un" data-un>'+esc(ulabel(m))+'</span>')
       +'</div><button type="button" class="rb" data-q="'+i+'" data-d="-1" aria-label="أقل">−</button></div>'
       +'<input type="range" class="mi-rng" data-rng min="0" max="'+rmax+'" step="'+(m.step>=1?1:m.step)+'" value="'+Math.min(m.q,rmax)+'" aria-label="الكمية">';
    if(m.mode!=='g'&&!m.fruit)amount+=cntExtra(m,i);
    var opts='';
    if(m.w>0)opts+='<button type="button" class="link" data-mode="'+i+'">'+(m.mode==='g'?(m.u==='حصة'||m.u==='معلقة'||m.u==='كوب'?'بال'+m.u:'بالعدد'):'بالجرام')+'</button>';
    if(m.fruit||(m.editc&&!m.u))opts+='<label>كارب الوحدة <input type="text" inputmode="decimal" data-f="c" value="'+(m.c==null?'':fmt(m.c))+'"> جم</label>';
    if(!m.fruit&&!m.editc)opts+='<button type="button" class="link" data-editc="'+i+'">'+(m.u?'تعديل الكارب أو الوحدة':'غيّر الكارب')+'</button>';
    
    var ed='';
    if(m.editc&&!m.fruit&&m.u){
      ed='<div class="mi-ed" data-ed="'+i+'">'
        +(m.mode==='g'&&m.w>0?'<p class="small">التعديل هنا على «'+esc(m.bu||m.u)+'» واحدة: وزنها '+fmt(r1(m.bw||m.w))+' جم. لتغيير الوزن بالجرام استخدم الأرقام فوق.</p>':'')
        +'<div class="two"><label>الوحدة<input type="text" data-e="u" value="'+esc(m.bu)+'" maxlength="20"></label><label>كارب الوحدة (جم)<input type="text" inputmode="decimal" data-e="c" value="'+(m.bc==null?'':fmt(m.bc))+'"></label></div>'
        +'<label>وزن الوحدة (جم)<input type="text" inputmode="decimal" data-e="w" value="'+(m.bw?fmt(r1(m.bw)):'')+'" placeholder="اختياري"></label><label class="cgmrow edsw edsw1"><input type="checkbox" data-e="s"'+(m.step<1?' checked':'')+'><span>قابلة للتجزئة (نص، ربع…)</span></label>'
        +'<div class="pendbox" data-pendbox'+(m.pend?'':' hidden')+'><p>غيّرت وصف الوحدة. راجع كارب الوحدة وحدّد القيمة الجديدة. القيمة لم تتغيّر تلقائيًا، والصنف يُحسب «غير مؤكد» ولا يدخل في الإجمالي حتى تؤكّد.</p><button type="button" class="ghost" data-ccon="'+i+'">أكّد كارب الوحدة</button></div>'
        +(m.raw?'<p class="small">نص الجدول الأصلي: '+esc(m.raw)+'</p>':'')
        +(srcTxt(m)?'<p class="small">المصدر: '+esc(srcTxt(m))+'</p>':'')
        +'<div class="mi-eb">'+(ro?'':'<button type="button" class="ghost" data-ovsave="'+i+'">احفظ للصنف</button>')+'<button type="button" class="primary" data-edone="'+i+'">تم</button></div>'
        +(m.src==='ov'&&!ro?'<button type="button" class="link" data-ovreset="'+i+'">رجّع الأصلي</button>':'')
        +'<p class="small">التعديل لهذه الوجبة فقط، و«احفظ للصنف» يطبّقه على الوجبات الجديدة.</p></div>';
    }
    var isOpen=(openMi===i);
    return '<li class="mi'+(isOpen?' open':'')+'" data-i="'+i+'"><button type="button" class="mi-row" data-mopen="'+i+'" aria-label="تعديل '+esc(m.disp)+'"><span class="mr-n"><b>'+esc(m.fruit?(m.name||'فاكهة'):m.disp)+'</b><small>'+esc(miSum(m))+'</small></span><span class="mr-c">'+(m.c==null?'<em>؟</em>':'<b>'+fmt(r1(itemQ(m)*m.c))+'</b> جم')+'<small>كارب</small></span><span class="mr-ch" aria-hidden="true">‹</span></button><button type="button" class="mi-rx" data-rm="'+i+'" aria-label="شيل '+esc(m.fruit?(m.name||'فاكهة'):m.disp)+'">✕</button>'
      +'<div class="mi-body"><div class="mi-grip" aria-hidden="true"></div><div class="mi-top">'+top+'<button type="button" class="mi-x" data-rm="'+i+'" aria-label="شيل الصنف">✕</button></div>'+
      amount+'<div class="mi-sum"><span>الكارب التقريبي</span><span class="mi-t">'+totHtml(m)+'</span></div>'+
      '<div class="mi-opts">'+opts+'</div>'+ed+'<button type="button" class="primary mi-done" data-mclose="1">تم</button></div></li>';
  }).join('');
  var bd=$('#mbd'); if(bd)bd.hidden=!(openMi>=0&&openMi<mealItems.length);
  document.body.classList.toggle('mi-lock',openMi>=0&&openMi<mealItems.length);
  try{paintSaved()}catch(_){}
}

/* ====== smart search + packaged products ====== */
var CATIC={"أكلك المعتاد": "<circle cx=\"16\" cy=\"16\" r=\"13\" fill=\"#F6E3C2\" stroke=\"#E0A458\" stroke-width=\"2\"/><circle cx=\"16\" cy=\"16\" r=\"7\" fill=\"#fff\" stroke=\"#E0A458\" stroke-width=\"1.6\"/>", "خبز": "<path d=\"M5 16c0-6 5-10 11-10s11 4 11 10c0 2-1 3-2 3v7H7v-7c-1 0-2-1-2-3z\" fill=\"#E3A857\" stroke=\"#B9782C\" stroke-width=\"1.6\"/><path d=\"M12 10l-2 6M17 9l-2 7M22 10l-2 6\" stroke=\"#B9782C\" stroke-width=\"1.4\" stroke-linecap=\"round\"/>", "أرز ومكرونة ونشويات": "<path d=\"M4 15h24c0 7-5 12-12 12S4 22 4 15z\" fill=\"#fff\" stroke=\"#6F8FB5\" stroke-width=\"2\"/><path d=\"M8 15c0-4 3-6 8-6s8 2 8 6\" fill=\"#F4F1E6\" stroke=\"#6F8FB5\" stroke-width=\"1.6\"/><path d=\"M12 6c-1 2 1 2 0 4M20 6c-1 2 1 2 0 4\" stroke=\"#9AA9B8\" fill=\"none\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>", "بقوليات": "<path d=\"M6 20c-2-6 3-13 10-13 6 0 10 4 9 9-1 6-8 10-13 9-3 0-5-2-6-5z\" fill=\"#C8644E\" stroke=\"#8F3E2D\" stroke-width=\"1.6\"/><circle cx=\"19\" cy=\"12\" r=\"1.6\" fill=\"#8F3E2D\"/>", "خضار ونشويات الخضار": "<ellipse cx=\"16\" cy=\"17\" rx=\"12\" ry=\"9\" transform=\"rotate(-20 16 17)\" fill=\"#D9B27A\" stroke=\"#A8783A\" stroke-width=\"1.6\"/><circle cx=\"12\" cy=\"15\" r=\"1.2\" fill=\"#A8783A\"/><circle cx=\"19\" cy=\"19\" r=\"1.2\" fill=\"#A8783A\"/><circle cx=\"21\" cy=\"13\" r=\"1.2\" fill=\"#A8783A\"/>", "خضار (كارب قليل)": "<path d=\"M5 26C5 12 14 5 27 5c0 13-7 22-20 22z\" fill=\"#6FBF73\" stroke=\"#3E8F4A\" stroke-width=\"1.6\"/><path d=\"M6 26L20 12\" stroke=\"#3E8F4A\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>", "فاكهة": "<path d=\"M16 9c-5-3-11 0-11 7 0 6 4 11 8 11 1.5 0 2-.6 3-.6s1.5.6 3 .6c4 0 8-5 8-11 0-7-6-10-11-7z\" fill=\"#E4574C\" stroke=\"#A8322B\" stroke-width=\"1.6\"/><path d=\"M16 9c0-3 1-5 4-6\" stroke=\"#6B4A2B\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\"/>", "عصائر ومشروبات": "<path d=\"M8 8h16l-2 19H10z\" fill=\"#FFB347\" stroke=\"#D9822B\" stroke-width=\"1.6\"/><path d=\"M19 8l4-5\" stroke=\"#E4574C\" stroke-width=\"2\" stroke-linecap=\"round\"/>", "مكسرات وتسالي": "<path d=\"M16 4c6 5 9 12 6 18-2 4-6 6-6 6s-4-2-6-6c-3-6 0-13 6-18z\" fill=\"#C9935B\" stroke=\"#8C5E2E\" stroke-width=\"1.6\"/><path d=\"M16 10v13\" stroke=\"#8C5E2E\" stroke-width=\"1.3\"/>", "لبن وزبادي": "<path d=\"M10 6h12l2 6v15H8V12z\" fill=\"#fff\" stroke=\"#5B8FCB\" stroke-width=\"1.8\"/><path d=\"M8 12h16\" stroke=\"#5B8FCB\" stroke-width=\"1.8\"/><rect x=\"12\" y=\"17\" width=\"8\" height=\"6\" rx=\"2\" fill=\"#BFD8F2\"/>", "شوربة وسلطات": "<path d=\"M4 15h24c0 7-5 12-12 12S4 22 4 15z\" fill=\"#fff\" stroke=\"#3E8F4A\" stroke-width=\"2\"/><path d=\"M8 15c1-4 4-6 8-6s7 2 8 6z\" fill=\"#6FBF73\"/><circle cx=\"13\" cy=\"12\" r=\"1.6\" fill=\"#E4574C\"/><circle cx=\"19\" cy=\"13\" r=\"1.4\" fill=\"#F2C94C\"/>", "حلويات": "<path d=\"M8 17h16l-2 10H10z\" fill=\"#E7B98A\" stroke=\"#B9782C\" stroke-width=\"1.6\"/><path d=\"M7 17c0-6 4-10 9-10s9 4 9 10z\" fill=\"#F2A0B8\" stroke=\"#C86A8A\" stroke-width=\"1.6\"/><circle cx=\"16\" cy=\"6\" r=\"2\" fill=\"#E4574C\"/>", "بيتزا ومعجنات ووجبات برة": "<path d=\"M16 28L4 8c8-4 16-4 24 0z\" fill=\"#F2C94C\" stroke=\"#C99A1A\" stroke-width=\"1.6\"/><path d=\"M4 8c8-4 16-4 24 0\" stroke=\"#C9783A\" stroke-width=\"3\" fill=\"none\"/><circle cx=\"14\" cy=\"13\" r=\"2\" fill=\"#E4574C\"/><circle cx=\"19\" cy=\"16\" r=\"2\" fill=\"#E4574C\"/><circle cx=\"16\" cy=\"21\" r=\"1.6\" fill=\"#E4574C\"/>", "منتجات سوبر ماركت (للقطعة)": "<path d=\"M8 5h16l1 22H7z\" fill=\"#E4574C\" stroke=\"#A8322B\" stroke-width=\"1.6\"/><path d=\"M8 5l2 3 2-3 2 3 2-3 2 3 2-3 2 3\" stroke=\"#A8322B\" fill=\"none\" stroke-width=\"1.4\"/><circle cx=\"16\" cy=\"17\" r=\"5\" fill=\"#F2C94C\"/>", "مخبوزات العيد": "<circle cx=\"16\" cy=\"16\" r=\"12\" fill=\"#E3BC82\" stroke=\"#B9782C\" stroke-width=\"1.6\"/><circle cx=\"11\" cy=\"12\" r=\"1.6\" fill=\"#8C5E2E\"/><circle cx=\"20\" cy=\"11\" r=\"1.6\" fill=\"#8C5E2E\"/><circle cx=\"14\" cy=\"20\" r=\"1.6\" fill=\"#8C5E2E\"/><circle cx=\"21\" cy=\"19\" r=\"1.6\" fill=\"#8C5E2E\"/>", "أصنافي": "<path d=\"M16 4l3.5 8 8.5.8-6.4 5.7 1.9 8.5L16 22.4 8.5 27l1.9-8.5L4 12.8l8.5-.8z\" fill=\"#F2C94C\" stroke=\"#C99A1A\" stroke-width=\"1.6\"/>"};
function catIcon(g){return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">'+(CATIC[g]||CATIC['أكلك المعتاد'])+'</svg>'}
function nrm(t){return String(t||'').replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim().toLowerCase()}
(function(){
  var inp=$('#fsearch'), box=$('#fres');
  /* لما الخانة فاضية: الأصناف اللي بتاكلها كتير + تصنيفات للتصفح */
  var fgrp='';
  function recentFoods(){
    var cnt={}, lim=Date.now()-90*864e5, by={};
    DB.forEach(function(f){by[f.n]=f});
    (entries||[]).forEach(function(e){ if(!e||!Array.isArray(e.meal)||Date.parse(e.ts)<lim)return;
      e.meal.forEach(function(m){ var n=String((m&&m.n)||'').replace(/\s*\([^)]*جم\)\s*$/,'').trim(); if(by[n])cnt[n]=(cnt[n]||0)+1 }) });
    return Object.keys(cnt).sort(function(x,y){return cnt[y]-cnt[x]}).slice(0,5).map(function(n){return by[n]});
  }
  function badge(f){var o=unitOf(f); if((o.u==='حصة'||o.u==='معلقة'||o.u==='كوب')&&o.w>0&&o.c>0)return fmt(r1(15*o.w/o.c))+' جم = 15 كارب'; return fmt(r1(o.c))+' كارب / '+o.u}
  function item(f){return '<li><button type="button" class="fit" data-fi="'+f.i+'"><span class="fn"><b>'+esc(f.n)+'</b><span>'+esc(foodLabel(f).slice(f.n.length+3))+'</span></span><em>'+esc(badge(f))+'</em></button></li>'}
  function skipG(g){return g==='أصنافي'||g==='أكلك المعتاد'}
  var cgrp='';
  function renderCats(){
    var el=$('#fcats'); if(!el)return;
    if(cgrp){
      var L=DB.filter(function(f){return f.g===cgrp});
      el.innerHTML='<div class="cghd"><button type="button" class="fback" data-cback="1">‹ رجوع</button><b>'+esc(cgrp)+'</b><small>'+L.length+' صنف</small></div><ul class="cglist">'+L.map(item).join('')+'</ul>'; return}
    var groups=[]; DB.forEach(function(f){if(f.g&&!skipG(f.g)&&groups.indexOf(f.g)<0)groups.push(f.g)});
    el.innerHTML='<div class="fcg">'+groups.map(function(g){var n=DB.filter(function(f){return f.g===g}).length; return '<button type="button" class="fct" data-cat="'+esc(g)+'"><span class="ic">'+catIcon(g)+'</span><b>'+esc(g)+'</b><small>'+n+' صنف</small></button>'}).join('')+'</div>';
  }
  function home(){
    var h='', rf=[]; try{rf=recentFoods()}catch(_){}
    if(fgrp){
      var L=DB.filter(function(f){return f.g===fgrp});
      h='<li class="fhd"><button type="button" data-grp="" class="fback">‹ رجوع</button><b>'+esc(fgrp)+'</b><small>'+L.length+' صنف</small></li>'+L.map(item).join('');
    }else{
      if(!rf.length){box.hidden=true; box.innerHTML=''; box.classList.remove('fhome'); return}
      h='<li class="fhd"><b>الأكثر استخدامًا</b></li>'+rf.map(item).join('');
    }
    box.innerHTML=h; box.hidden=false; box.classList.add('fhome'); box.scrollTop=0;
  }
  function show(){
    var q=nrm(inp.value); if(q.length<1){fgrp=''; home(); return}
    box.classList.remove('fhome');
    var parts=q.split(' '), hits=[];
    DB.forEach(function(f){var hay=nrm(f.n+' '+(f.g||'')); if(parts.every(function(p){return hay.indexOf(p)>=0}))hits.push(f)});
    hits.sort(function(a,b){var sa=nrm(a.n).indexOf(parts[0])===0?0:1, sb=nrm(b.n).indexOf(parts[0])===0?0:1; return sa-sb});
    hits=hits.slice(0,8);
    box.innerHTML=hits.length?hits.map(function(f){return '<li><button type="button" data-fi="'+f.i+'"><b>'+esc(f.n)+'</b><span>'+esc(foodLabel(f).slice(f.n.length+3))+'</span></button></li>'}).join(''):'<li class="none">لا يوجد في القائمة.</li>';
    box.hidden=false;
  }
  renderCats();
  var fc=$('#fcats'); if(fc)fc.addEventListener('click',function(e){
    var t=e.target.closest('button[data-cat]'); if(t){cgrp=t.dataset.cat; renderCats(); return}
    if(e.target.closest('button[data-cback]')){cgrp=''; renderCats(); return}
    var b=e.target.closest('button[data-fi]'); if(b){addFood(DB[Number(b.dataset.fi)]); cgrp=''; renderCats(); var cb=$('#catbox'); if(cb)cb.open=false}
  });
  var _cb=$('#catbox'); if(_cb)_cb.addEventListener('toggle',function(){if(!this.open&&cgrp){cgrp=''; renderCats()}});
  inp.addEventListener('input',show);
  inp.addEventListener('focus',function(){if(!nrm(inp.value))show()});
  box.addEventListener('click',function(e){var g=e.target.closest('button[data-grp]'); if(!g)return; e.stopPropagation(); fgrp=g.dataset.grp; home()});
  document.addEventListener('pointerdown',function(e){if(box.hidden||box.contains(e.target)||e.target===inp)return; if(box.classList.contains('fhome')&&!nrm(inp.value)){box.hidden=true; box.innerHTML=''; fgrp=''}});
  box.addEventListener('click',function(e){var an=e.target.closest('button[data-addnew]'); if(an){var nm=inp.value.trim(); inp.value=''; box.hidden=true; box.innerHTML=''; nwOpen(nm); return} var b=e.target.closest('button[data-fi]'); if(!b)return; addFood(DB[Number(b.dataset.fi)]); inp.value=''; box.hidden=true; box.innerHTML=''});
})();
/* ====== unified "item not in list" box (replaces packaged-product + other-item boxes) ====== */
var nwMode='a';
function nwPaint(){
  [].forEach.call(document.querySelectorAll('#nwseg button'),function(b){b.setAttribute('aria-pressed',b.dataset.nm===nwMode?'true':'false')});
  $('#nwA').hidden=nwMode!=='a'; $('#nwB').hidden=nwMode!=='b'; $('#nwmore').hidden=nwMode!=='a';
  var r=$('#nwr'); r.className='nwr'; r.textContent='';
  if(nwMode==='a'){
    var c=num($('#nwc').value);
    if($('#nwc').value.trim()===''){r.className='nwr warn'; r.textContent='بدون كارب يُحسب الصنف «غير مكتمل» ولا يدخل في الإجمالي.'}
    else if(isNaN(c)||c<0){r.className='nwr warn'; r.textContent='اكتب الكارب رقمًا.'}
    else r.textContent='الكارب: '+fmt(c)+' جم';
  }else{
    var c1=num($('#nwc100').value), g=num($('#nwg').value);
    if(c1!=null&&g!=null&&!isNaN(c1)&&!isNaN(g)&&c1>=0&&g>0)r.textContent='الكارب: '+fmt(r1(c1*g/100))+' جم';
  }
}
function nwFillList(){var dl=$('#nwlist'); if(!dl)return; dl.innerHTML=(settings.myFoods||[]).map(function(m){return '<option value="'+esc(m.n)+'">'}).join('')}
function nwOpen(name){
  var d=$('#newbox'); d.open=true; if(name)$('#nwn').value=name; nwFillList(); nwMatch(); nwPaint();
  setTimeout(function(){d.scrollIntoView({block:'center',behavior:'smooth'}); var t=$(nwMode==='a'?'#nwc':'#nwc100'); if(t&&$('#nwn').value)try{t.focus({preventScroll:true})}catch(_){}},60);
}
/* a name that matches a saved item fills its carb */
function nwMatch(){
  var n=$('#nwn').value.trim(); if(!n)return;
  var m=(settings.myFoods||[]).filter(function(x){return x.n===n})[0]; if(!m)return;
  if(m.u){nwMode='a'; $('#nwc').value=fmt(Number(m.c)||0)} else {nwMode='b'; $('#nwc100').value=fmt(Number(m.c)||0)}
}
$('#nwseg').addEventListener('click',function(e){var b=e.target.closest('button[data-nm]'); if(!b)return; nwMode=b.dataset.nm; nwPaint()});
['nwc','nwc100','nwg'].forEach(function(i){$('#'+i).addEventListener('input',nwPaint)});
$('#nwn').addEventListener('change',function(){nwMatch(); nwPaint()});
$('#newbox').addEventListener('toggle',function(){if(this.open){nwFillList(); nwMine()}});
$('#nwadd').addEventListener('click',function(){
  var n=$('#nwn').value.trim(); if(!n){toast('اكتب اسم الصنف'); $('#nwn').focus(); return}
  var save=role!=='view', item;
  if(nwMode==='a'){
    var raw=$('#nwc').value.trim(), c=raw===''?null:num(raw);
    if(raw!==''&&(isNaN(c)||c<0)){toast('اكتب الكارب رقمًا'); $('#nwc').focus(); return}
    var xu=($('#nwu').value.trim()||'حصة').slice(0,20), xw=num($('#nww').value), xs=$('#nwsp').checked?0.5:1, xd='', xa=[];
    if(xw==null||isNaN(xw)||xw<0)xw=0;
    var f={k:'nw'+Date.now(),n:n.slice(0,40),d:'',c:c==null?0:c,w:xw,un:{u:xu,s:xs,d:xd,a:xa}};
    item=newItem(f,1); if(c==null){item.c=null; item.bc=null}
    item.d=xd||'كارب مُدخل يدويًا'; item.dunk=false; item.src='man';
    mealItems.push(item);
    if(save&&c!=null){settings.myFoods=(settings.myFoods||[]).filter(function(m){return m.n!==f.n}); settings.myFoods.push({n:f.n,c:c,u:xu,s:xs,w:xw,d:xd,a:xa}); settings.myFoods=settings.myFoods.slice(-60); persistSettings(); addMyFoodsToDb(); rebuildFoodPick()}
  }else{
    var c1=num($('#nwc100').value), g=num($('#nwg').value);
    if(c1==null||isNaN(c1)||c1<0||!(g>0)){toast('اكتب كارب 100 جم والكمية'); return}
    mealItems.push({k:'pk'+Date.now(),name:n,disp:n,d:'لكل 100 جم (من الملصق)',w:100,c:c1,est:false,q:g/100,mode:'g',gr:g,fruit:false,editc:false});
    if(save){settings.myFoods=(settings.myFoods||[]).filter(function(m){return m.n!==n}); settings.myFoods.push({n:n.slice(0,40),c:c1}); settings.myFoods=settings.myFoods.slice(-60); persistSettings(); addMyFoodsToDb(); rebuildFoodPick()}
  }
  ['nwn','nwc','nwc100','nwg','nwu','nww'].forEach(function(i){$('#'+i).value=''}); $('#nwsp').checked=true; nwPaint();
  $('#newbox').open=false; renderMeal(); updateCalc(); toast('أُضيف '+n+(save?' إلى قائمة الأصناف':'')); nwMine();
});
nwPaint();


/* ====== barcode scan: camera -> number -> name + carbs per 100 g (Open Food Facts, via the server) ====== */
/* barcode reader: EAN-13 / UPC-A / EAN-8 from a grayscale frame (no libraries) */
var BCX=(function(){
  var L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  var PAR=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
  function rl(b){var r=[],n=1,i; for(i=1;i<b.length;i++){if(b.charAt(i)===b.charAt(i-1))n++; else{r.push(n); n=1}} r.push(n); return r}
  var LV=L.map(rl), GV=LV.map(function(v){return v.slice().reverse()});
  function digit(r,i,left){
    var t=r[i]+r[i+1]+r[i+2]+r[i+3]; if(!(t>0))return null;
    var k=7/t, w0=r[i]*k, w1=r[i+1]*k, w2=r[i+2]*k, w3=r[i+3]*k, best=null, be=1e9, d, e, v, tag, pass;
    for(pass=0;pass<(left?2:1);pass++){
      for(d=0;d<10;d++){
        v=pass?GV[d]:LV[d];
        e=(w0-v[0])*(w0-v[0])+(w1-v[1])*(w1-v[1])+(w2-v[2])*(w2-v[2])+(w3-v[3])*(w3-v[3]);
        if(e<be){be=e; best={d:d,t:pass?'G':'L'}}
      }
    }
    return be<0.75?best:null;
  }
  function guard(r,i,n){var s=0,k,m; for(k=0;k<n;k++)s+=r[i+k]; m=s/n; if(!(m>0))return false; for(k=0;k<n;k++){if(r[i+k]<m*0.5||r[i+k]>m*1.75)return false} return true}
  function chk(s){var n=s.length,sum=0,i; for(i=0;i<n-1;i++){var d=+s.charAt(n-2-i); sum+=d*(i%2===0?3:1)} return (10-sum%10)%10===+s.charAt(n-1)}
  function try13(r,i){
    if(i+58>=r.length||!guard(r,i,3))return null;
    var p=i+3,ds='',par='',k,d;
    for(k=0;k<6;k++){d=digit(r,p,true); if(!d)return null; ds+=d.d; par+=d.t; p+=4}
    var f=PAR.indexOf(par); if(f<0)return null;
    if(!guard(r,p,5))return null; p+=5;
    for(k=0;k<6;k++){d=digit(r,p,false); if(!d)return null; ds+=d.d; p+=4}
    if(!guard(r,p,3))return null;
    var c=f+ds; return chk(c)?c:null;
  }
  function try8(r,i){
    if(i+42>=r.length||!guard(r,i,3))return null;
    var p=i+3,ds='',k,d;
    for(k=0;k<4;k++){d=digit(r,p,false); if(!d)return null; ds+=d.d; p+=4}
    if(!guard(r,p,5))return null; p+=5;
    for(k=0;k<4;k++){d=digit(r,p,false); if(!d)return null; ds+=d.d; p+=4}
    if(!guard(r,p,3))return null;
    return chk(ds)?ds:null;
  }
  function tryAll(r,firstBlack){
    var i=firstBlack?0:1, c;
    for(;i+42<r.length;i+=2){c=try13(r,i)||try8(r,i); if(c)return c}
    return null;
  }
  var BL=12;
  function line(a){
    var n=a.length, nb=Math.ceil(n/BL), mn=[],mx=[],i,b;
    for(b=0;b<nb;b++){mn.push(255); mx.push(0)}
    for(i=0;i<n;i++){b=(i/BL)|0; if(a[i]<mn[b])mn[b]=a[i]; if(a[i]>mx[b])mx[b]=a[i]}
    var runs=[], cur=-1, len=0, first=-1, lo, hi, k, thr, bl;
    for(i=0;i<n;i++){
      b=(i/BL)|0; lo=255; hi=0;
      for(k=b-3;k<=b+3;k++){if(k<0||k>=nb)continue; if(mn[k]<lo)lo=mn[k]; if(mx[k]>hi)hi=mx[k]}
      thr=(lo+hi)/2; bl=(hi-lo>=28&&a[i]<thr)?1:0;
      if(bl===cur)len++; else{if(cur>=0)runs.push(len); else first=bl; cur=bl; len=1}
    }
    runs.push(len);
    if(runs.length<43)return null;
    var lastBlack=((runs.length-1)%2===0)?first===1:first!==1;
    return tryAll(runs,first===1)||tryAll(runs.slice().reverse(),lastBlack);
  }
  /* g: Uint8 gray, w,h; box: {x,y,w,h} area to search; returns array of codes found */
  function frame(g,w,h,box){
    var out=[], x0=box?box.x:0, y0=box?box.y:0, bw=box?box.w:w, bh=box?box.h:h, y, x, a, c, i;
    a=new Array(bw);
    for(y=y0;y<y0+bh;y+=3){var o=y*w+x0; for(i=0;i<bw;i++)a[i]=g[o+i]; c=line(a); if(c)out.push(c)}
    var col=new Array(bh);
    for(x=x0;x<x0+bw;x+=6){for(i=0;i<bh;i++)col[i]=g[(y0+i)*w+x]; c=line(col); if(c)out.push(c)}
    return out;
  }
  return {frame:frame,line:line};
})();

var bcStream=null, bcTimer=null, bcDet=null, bcHits={}, bcBusy=false, bcOn=false, bcCan=null, bcCtx=null;
function bcSt(t,cls){var e=$('#bcst'); e.textContent=t; e.className='bcst'+(cls?' '+cls:'')}
var bcKill=null;
function bcRelease(){
  clearTimeout(bcKill); bcKill=null;
  try{if(bcStream)bcStream.getTracks().forEach(function(t){t.stop()})}catch(_){}
  bcStream=null; var v=$('#bcvid'); try{v.pause(); v.srcObject=null}catch(_){}
}
/* stop scanning but keep the camera stream for 2 minutes, so reopening the scanner does not ask for permission again */
function bcStop(hard){
  bcOn=false; clearTimeout(bcTimer); bcTimer=null;
  if(hard===true){bcRelease(); return}
  try{$('#bcvid').pause()}catch(_){}
  clearTimeout(bcKill); bcKill=setTimeout(bcRelease,120000);
}
function bcClose(hard){bcStop(hard===true); $('#bcsheet').hidden=true; document.body.classList.remove('bclock')}
async function bcOpen(){
  var sh=$('#bcsheet'); sh.hidden=false; sh.classList.remove('hit'); document.body.classList.add('bclock');
  $('#bcman').value=''; $('#bcagain').hidden=true; bcHits={}; bcBusy=false; bcStop();
  var live=bcStream&&bcStream.getTracks().some(function(t){return t.readyState==='live'});
  if(live){clearTimeout(bcKill); bcKill=null; var v0=$('#bcvid'); v0.srcObject=bcStream; try{await v0.play()}catch(_){} bcOn=true; bcSt('وجّه الكاميرا إلى الباركود وثبّتها'); try{if('BarcodeDetector' in window)bcDet=new BarcodeDetector({formats:['ean_13','ean_8','upc_a']})}catch(_){bcDet=null} bcLoop(); return}
  bcStream=null;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){bcSt('الكاميرا غير متاحة هنا. اكتب رقم الباركود بالأسفل.','warn'); return}
  bcSt('جارٍ فتح الكاميرا…');
  var st;
  try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})}
  catch(e){bcSt(e&&e.name==='NotAllowedError'?'لم يُسمح باستخدام الكاميرا. فعّلها من إعدادات الهاتف أو اكتب الرقم بالأسفل.':'تعذّر فتح الكاميرا. اكتب رقم الباركود بالأسفل.','warn'); return}
  if(sh.hidden){try{st.getTracks().forEach(function(t){t.stop()})}catch(_){} return}
  bcStream=st; var v=$('#bcvid'); v.srcObject=st; try{await v.play()}catch(_){}
  bcOn=true; bcSt('وجّه الكاميرا إلى الباركود وثبّتها');
  bcDet=null; try{if('BarcodeDetector' in window)bcDet=new BarcodeDetector({formats:['ean_13','ean_8','upc_a']})}catch(_){bcDet=null}
  bcLoop();
}
function bcVote(code,need){
  var now=Date.now(), k; for(k in bcHits){if(now-bcHits[k].t>2200)delete bcHits[k]}
  var o=bcHits[code]||(bcHits[code]={n:0,t:now}); o.n++; o.t=now;
  return o.n>=need;
}
async function bcLoop(){
  if(!bcOn)return;
  var v=$('#bcvid'), code=null;
  try{
    if(v.readyState>=2&&v.videoWidth){
      if(bcDet){var r=await bcDet.detect(v); if(r&&r.length&&r[0].rawValue)code=String(r[0].rawValue).replace(/\D/g,'')}
      if(!code){
        var vw=v.videoWidth, vh=v.videoHeight, sc=Math.min(1,960/vw), cw=Math.round(vw*sc), ch=Math.round(vh*sc);
        if(!bcCan){bcCan=document.createElement('canvas'); bcCtx=bcCan.getContext('2d',{willReadFrequently:true})}
        bcCan.width=cw; bcCan.height=ch; bcCtx.drawImage(v,0,0,cw,ch);
        var d=bcCtx.getImageData(0,0,cw,ch).data, g=new Uint8Array(cw*ch), i, n=cw*ch;
        for(i=0;i<n;i++)g[i]=(d[4*i]*77+d[4*i+1]*150+d[4*i+2]*29)>>8;
        var A=4/3, F=cw/ch, visW=F<A?cw:Math.round(ch*A), visH=F<A?Math.round(cw/A):ch, vx=Math.round((cw-visW)/2), vy=Math.round((ch-visH)/2);
        var box={x:vx+Math.round(visW*.05), y:vy+Math.round(visH*.18), w:Math.round(visW*.9), h:Math.round(visH*.64)};
        BCX.frame(g,cw,ch,box).forEach(function(c){if(!code&&bcVote(c,3))code=c});
      }else if(!bcVote(code,1))code=null;
    }
  }catch(e){if(bcDet)bcDet=null}
  if(!bcOn)return;
  if(code){bcLookup(code); return}
  bcTimer=setTimeout(bcLoop,bcDet?160:100);
}
async function bcLookup(code){
  if(bcBusy)return; bcBusy=true; bcStop(); var sh=$('#bcsheet'); sh.classList.add('hit'); $('#bcagain').hidden=true;
  try{if(window.hap)window.hap()}catch(_){}
  bcSt('الباركود '+code+' · جارٍ البحث…');
  var j=null, bad=null;
  try{
    var r=await fetch('/api/data?bc='+encodeURIComponent(code),{headers:{'x-pin':encodeURIComponent(pin||'')},cache:'no-store'});
    if(r.status===401)bad='تغيّر الرقم السري. أغلق البرنامج وافتحه من جديد.';
    else{j=await r.json().catch(function(){return null}); if(!j||j.ok===false)bad='تعذّر البحث الآن. تأكّد من الإنترنت وحاول مرة أخرى.'}
  }catch(e){bad='تعذّر البحث الآن. تأكّد من الإنترنت وحاول مرة أخرى.'}
  bcBusy=false;
  if(bad){sh.classList.remove('hit'); bcSt(bad,'warn'); $('#bcagain').hidden=false; return}
  bcApply(j&&j.found?j:null,code);
}
function bcApply(j,code){
  bcClose();
  var nm=j?(j.name||j.brand||''):'', note=$('#bcnote'), warn=false, txt;
  nwOpen(nm.slice(0,40));
  nwMode='b'; $('#nwc100').value=''; $('#nwg').value='';
  if(j&&j.carb100!=null){
    $('#nwc100').value=fmt(j.carb100);
    txt='من قاعدة بيانات عامة يضيفها الناس: '+fmt(j.carb100)+' جم كارب لكل 100 جم'+(j.serving?' (الحصة المكتوبة '+fmt(j.serving)+' جم)':'')+'. قارنها بالملصق قبل الإضافة.';
  }else if(j){warn=true; txt='المنتج موجود لكن بدون كارب في القاعدة. اكتب الكارب من الملصق.'}
  else{warn=true; txt='الباركود '+code+' غير موجود في القاعدة. اكتب الاسم والكارب من الملصق.'}
  clearTimeout(window._bcNT);
  note.textContent=txt; note.className='bcnote'+(warn?' warn':''); note.hidden=false;
  if(!j)window._bcNT=setTimeout(function(){note.hidden=true},5000);
  nwPaint();
  setTimeout(function(){var t=(j&&j.carb100!=null)?$('#nwg'):(nm?$('#nwc100'):$('#nwn')); if(t)try{t.focus({preventScroll:true})}catch(_){}},120);
}
function bcManual(){
  var c=$('#bcman').value.replace(/\D/g,'');
  if(c.length<8||c.length>14){bcSt('رقم الباركود من 8 إلى 14 رقمًا.','warn'); return}
  bcLookup(c);
}
$('#bcopen').addEventListener('click',bcOpen);
$('#bcclose').addEventListener('click',bcClose);
$('#bcsheet').addEventListener('click',function(e){if(e.target===this)bcClose()});
$('#bcagain').addEventListener('click',bcOpen);
$('#bcgo').addEventListener('click',bcManual);
$('#bcman').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault(); bcManual()}});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('#bcsheet').hidden)bcClose()});
document.addEventListener('visibilitychange',function(){if(document.hidden){if(!$('#bcsheet').hidden)bcClose(true); else bcRelease()}});
$('#nwadd').addEventListener('click',function(){setTimeout(function(){if(!$('#nwn').value)$('#bcnote').hidden=true},0)});

/* the floating save button is hidden while the saved-meals manager is open */
(function(){var vis=false,op=false;function ap(){document.body.classList.toggle('mgropen',op&&vis)}
var mg=document.getElementById('mealmgr');
if(mg&&window.IntersectionObserver){new IntersectionObserver(function(es){vis=es[es.length-1].isIntersecting;ap()},{threshold:0}).observe(mg)}else vis=true;
document.addEventListener('toggle',function(e){var t=e.target; if(t&&t.id==='mealmgr'){op=t.open;ap()}},true)})();

/* manage the items the user added: rename / edit carb / delete */
var nwEdit=-1, nwAll=false; var edOpen=false; document.addEventListener('toggle',function(e){var t=e.target; if(t&&t.classList&&t.classList.contains('mi-more'))edOpen=t.open},true);
function nwMine(){
  var L=settings.myFoods||[]; $('#nwcnt').textContent=L.length?'('+L.length+')':''; var nm=$('#nwmine'); if(nm)nm.hidden=!L.length; mmBar();
  var h;
  if(!L.length){h=['<li><span class="nwnote">لم تُضف أصنافًا بعد.</span></li>']}
  else h=L.map(function(m,i){
    var cl=fmt(Number(m.c)||0)+' جم '+(m.u?'للحصة':'لكل 100 جم');
    if(i===nwEdit){
      var ex=m.u?'<div class="mi-ed nwx"><div class="two"><label>الوحدة<input type="text" class="eu" value="'+esc(m.u)+'" maxlength="20"></label><label>كارب الوحدة (جم)<input type="text" class="ec" inputmode="decimal" value="'+esc(fmt(Number(m.c)||0))+'"></label></div><label>وزن الوحدة (جم)<input type="text" class="ew" inputmode="decimal" value="'+(Number(m.w)>0?esc(fmt(r1(Number(m.w)))):'')+'" placeholder="اختياري"></label><label class="cgmrow edsw edsw1"><input type="checkbox" class="es"'+((Number(m.s)||1)<1?' checked':'')+'><span>قابلة للتجزئة (نص، ربع…)</span></label></div>'
        :'<div class="mi-ed nwx"><label>كارب لكل 100 جم<input type="text" class="ec" inputmode="decimal" value="'+esc(fmt(Number(m.c)||0))+'"></label></div>';
      return '<li class="nwedl" data-i="'+i+'"><div class="ed"><label class="nwxn">اسم الصنف<input type="text" class="en" value="'+esc(m.n)+'" maxlength="40" aria-label="اسم الصنف"></label>'+ex+'</div><div class="acts"><button type="button" data-a="save">حفظ</button><button type="button" data-a="cancel">إلغاء</button></div></li>'}
    return '<li data-i="'+i+'"><div class="rowh"><b>'+esc(m.n)+'</b><small>'+cl+'</small></div>'+(role==='view'?'':'<div class="acts"><button type="button" class="ib" data-a="edit" aria-label="تعديل"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg></button><button type="button" class="ib del" data-a="del" aria-label="حذف"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button></div>')+'</li>';
  });
  var cut2=(nwEdit<0&&!nwAll&&h.length>MMLIM);
  h=(cut2?h.slice(0,MMLIM):h).join('');
  if(nwEdit<0&&L.length>MMLIM)h+='<li class="mmmore"><button type="button" class="ghost" data-a="'+(cut2?'all':'less')+'">'+(cut2?'عرض كل الأصناف':'إخفاء الباقي')+'</button></li>';
  [].forEach.call(document.querySelectorAll('.nwul'),function(ul){ul.innerHTML=h});
}
function nwRefresh(){persistSettings(); addMyFoodsToDb(); rebuildFoodPick(); nwFillList(); nwMine()}
document.addEventListener('click',async function(e){
  var b=e.target.closest('.nwul button[data-a]'); if(!b||role==='view')return;
  if(b.dataset.a==='all'||b.dataset.a==='less'){nwAll=(b.dataset.a==='all'); nwMine(); return}
  var li=b.closest('li'), i=Number(li.dataset.i), L=settings.myFoods||[], m=L[i]; if(!m)return;
  var a=b.dataset.a;
  if(a==='edit'){nwEdit=i; nwMine(); var f=document.querySelector('.nwul .en'); if(f)f.focus()}
  else if(a==='cancel'){nwEdit=-1; nwMine()}
  else if(a==='del'){
    if(!(await askC('حذف «'+m.n+'» من أصنافك؟ السجلات القديمة لن تتغير.','حذف','إلغاء')))return;
    var o=settings.foodOv||{}; delete o[m.n]; settings.foodOv=o;
    L.splice(i,1); settings.myFoods=L; nwEdit=-1; nwRefresh(); toast('حُذف '+m.n)
  }else if(a==='save'){
    var nn=li.querySelector('.en').value.trim().slice(0,40), cc=num(li.querySelector('.ec').value);
    if(!nn){toast('اكتب اسم الصنف'); return}
    if(cc==null||isNaN(cc)||cc<0){toast('اكتب الكارب رقمًا'); return}
    if(L.some(function(x,j){return j!==i&&x.n===nn})){toast('يوجد صنف بنفس الاسم'); return}
    if(nn!==m.n){var o2=settings.foodOv||{}; if(o2[m.n]){o2[nn]=o2[m.n]; delete o2[m.n]; settings.foodOv=o2}}
    if(m.u){var uu=li.querySelector('.eu'), ww=li.querySelector('.ew'), ss=li.querySelector('.es'); if(uu)m.u=(uu.value.trim()||m.u).slice(0,20); if(ww){var wv=num(ww.value); m.w=(wv==null||isNaN(wv)||wv<0)?0:wv} if(ss)m.s=ss.checked?0.5:1}
    m.n=nn; m.c=cc; nwEdit=-1; nwRefresh(); toast('حُفظ التعديل')
  }
});

/* ====== saved-meals manager (settings): rename, change group, edit / remove / add items, delete ====== */
var mmI=-1, mmD=null;
var MMG=[['bf','فطار'],['ln','غداء'],['dn','عشاء'],['sn','سناك']];
function mmTot(items){return r1((items||[]).reduce(function(a,m){return m.x?a:a+(Number(m.q)||1)*(Number(m.c)||0)},0))}
function mmRow(m,j){
  return '<div class="mmr" data-j="'+j+'"><input type="text" class="in" value="'+esc(m.n||'')+'" maxlength="60" placeholder="اسم البند" aria-label="اسم البند"><input type="text" class="iq" inputmode="decimal" value="'+esc(fmt(Number(m.q)||1))+'" aria-label="الكمية"><input type="text" class="ic" inputmode="decimal" value="'+(m.x?'':esc(fmt(Number(m.c)||0)))+'" placeholder="؟" aria-label="الكارب للوحدة"><button type="button" class="mmx" data-mm="rm" aria-label="حذف البند">✕</button></div>'
    +(m.u?'<div class="mmu">'+esc(m.u)+(m.d?' · '+esc(m.d):'')+'</div>':'');
}
var mmHost=null;
function mmBar(){var md=$('#mealmgr'); if(!md)return; var a=(settings.meals||[]).length,b=(settings.myFoods||[]).length; md.hidden=!(a+b)||role==='view'; var ct=$('#mmcnt'); if(ct)ct.textContent=''}
var mmAll=false, MMLIM=5;
function mmListHtml(L,editHere){
  if(!L.length)return '<p class="nwnote">لا توجد وجبات محفوظة بعد.</p>';
  var rows=L.map(function(m,i){
    var gl=(MMG.filter(function(x){return x[0]===m.g})[0]||[0,''])[1];
    if(i===mmI&&mmD&&editHere){
      return '<li class="mmed" data-i="'+i+'"><label>اسم الوجبة</label><input type="text" id="mmn" value="'+esc(mmD.n)+'" maxlength="40">'
        +'<label>تظهر في</label><div class="nwseg" id="mmg">'+MMG.map(function(x){return '<button type="button" data-g="'+x[0]+'" aria-pressed="'+(mmD.g===x[0])+'">'+x[1]+'</button>'}).join('')+'</div>'
        +'<div class="mmh"><span>البند</span><span>الكمية</span><span>كارب/وحدة</span><span></span></div>'
        +'<div id="mmrows">'+mmD.items.map(mmRow).join('')+'</div>'
        +'<button type="button" class="ghost" data-mm="add">+ بند</button>'
        +'<div class="acts"><button type="button" class="primary" data-mm="save">حفظ</button><button type="button" data-mm="cancel">إلغاء</button></div></li>';
    }
    return '<li data-i="'+i+'"><div class="rowh"><b>'+esc(m.n)+(mealOK(m.items.map(function(x){return x.n}))?' <small class="mgok">وجبة ناجحة</small>':'')+'</b><small>'+gl+' · '+m.items.length+' بنود · '+fmt(mmTot(m.items))+' جم</small></div>'
      +((role==='view'||(mmI>=0&&!editHere))?'':'<div class="acts"><button type="button" class="ib" data-mm="edit" aria-label="تعديل"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg></button><button type="button" class="ib del" data-mm="del" aria-label="حذف"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button></div>')+'</li>';
  });
  var cut=(mmI<0&&!mmAll&&rows.length>MMLIM);
  var more=(mmI<0&&rows.length>MMLIM)?'<button type="button" class="ghost mmall" data-mm="'+(cut?'all':'less')+'">'+(cut?'عرض كل الوجبات':'إخفاء الباقي')+'</button>':'';
  return '<ul class="mml">'+(cut?rows.slice(0,MMLIM):rows).join('')+'</ul>'+more;
}
function mmRender(force){
  if(mmI>=0&&!force)return;
  var L=settings.meals||[];
  [].forEach.call(document.querySelectorAll('.mmgr'),function(c){c.innerHTML=mmListHtml(L,mmI>=0&&c===mmHost)});
  var ms=$('#mmsec'); if(ms)ms.hidden=!L.length; mmBar();
}
function mmSyncDraft(){
  var li=document.querySelector('.mmgr .mmed'); if(!li||!mmD)return;
  mmD.n=$('#mmn').value;
  mmD.items=[].map.call(li.querySelectorAll('.mmr'),function(r,k){
    var o=mmD.items[k]||{}, c=r.querySelector('.ic').value.trim();
    return Object.assign({},o,{n:r.querySelector('.in').value.trim(),q:r.querySelector('.iq').value,c:c,_x:c===''});
  });
}
document.addEventListener('click',async function(e){
  var b=e.target.closest('.mmgr button'); if(!b||role==='view')return;
  var L=settings.meals||[];
  if(b.dataset.g){mmSyncDraft(); mmD.g=b.dataset.g; mmRender(true); return}
  var a=b.dataset.mm; if(!a)return;
  if(a==='all'||a==='less'){mmAll=(a==='all'); mmRender(true); return}
  if(a==='edit'){mmHost=b.closest('.mmgr'); mmI=Number(b.closest('li').dataset.i); var m=L[mmI]; mmD={n:m.n,g:m.g||'ln',items:JSON.parse(JSON.stringify(m.items||[]))}; mmRender(true)}
  else if(a==='cancel'){mmI=-1; mmD=null; mmRender(true)}
  else if(a==='del'){var i=Number(b.closest('li').dataset.i); if(!(await askC('حذف الوجبة «'+L[i].n+'»؟ السجلات القديمة لن تتغير.','حذف','إلغاء')))return; L.splice(i,1); settings.meals=L; persistSettings(); mmRender(true); try{renderPresets(); paintSaved()}catch(_){} toast('حُذفت الوجبة')}
  else if(a==='add'){mmSyncDraft(); mmD.items.push({n:'',q:'1',c:'',_x:true}); mmRender(true); var rs=document.querySelectorAll('#mmrows .in'); if(rs.length)rs[rs.length-1].focus()}
  else if(a==='rm'){mmSyncDraft(); var j=Number(b.closest('.mmr').dataset.j); mmD.items.splice(j,1); mmRender(true)}
  else if(a==='save'){
    mmSyncDraft();
    var nn=(mmD.n||'').trim().slice(0,40); if(!nn){toast('اكتب اسم الوجبة'); return}
    if(L.some(function(x,k){return k!==mmI&&x.n===nn})){toast('يوجد وجبة بنفس الاسم'); return}
    var out=[], bad=null;
    mmD.items.forEach(function(it){
      if(bad)return; if(!it.n){bad='اكتب اسم كل بند أو احذفه'; return}
      var q=num(it.q); if(q==null||isNaN(q)||q<=0||q>50){bad='كمية «'+it.n+'» غير صحيحة'; return}
      var o={n:it.n.slice(0,60),q:r4(q)};
      if(it._x||it.c===''){o.x=1; o.c=0}
      else{var c=num(it.c); if(c==null||isNaN(c)||c<0){bad='كارب «'+it.n+'» غير صحيح'; return} o.c=c}
      if(it.u)o.u=it.u; if(it.d)o.d=it.d; if(it.x===2&&o.x==null)o.x=2;
      out.push(o);
    });
    if(bad){toast(bad); return}
    if(!out.length){toast('الوجبة لازم يكون فيها بند واحد على الأقل'); return}
    L[mmI]={n:nn,g:mmD.g,items:out.slice(0,20)}; settings.meals=L; mmI=-1; mmD=null;
    persistSettings(); mmRender(true); try{renderPresets(); paintSaved()}catch(_){} toast('حُفظ التعديل');
  }
});
function addMyFoodsToDb(){
  DB=DB.filter(function(f){return f.g!=='أصنافي'});
  (settings.myFoods||[]).forEach(function(m){
    if(m.u)pushFood({g:'أصنافي',n:m.n,d:m.d||'',c:Number(m.c)||0,w:Number(m.w)||0,un:{u:m.u,s:m.s||1,d:m.d||'',a:m.a||[]}});
    else pushFood({g:'أصنافي',n:m.n,d:'لكل 100 جم (من الملصق)',c:Number(m.c)||0,w:100});
  });
  applyOv();
}
function applyOv(){var o=settings.foodOv||{}; DB.forEach(function(f){f.ov=o[f.n]||null})}
var MEALCAT={
  bf:['أكلك المعتاد','بقوليات','خبز','لبن وزبادي','فاكهة','عصائر ومشروبات','مخبوزات العيد','خضار (كارب قليل)'],
  ln:['أكلك المعتاد','أرز ومكرونة ونشويات','خضار ونشويات الخضار','بقوليات','خبز','خضار (كارب قليل)','شوربة وسلطات','فاكهة'],
  dn:['أكلك المعتاد','خبز','شوربة وسلطات','خضار (كارب قليل)','خضار ونشويات الخضار','لبن وزبادي','بقوليات','أرز ومكرونة ونشويات'],
  sn:['فاكهة','مكسرات وتسالي','لبن وزبادي','منتجات سوبر ماركت (للقطعة)','حلويات','عصائر ومشروبات','مخبوزات العيد','بيتزا ومعجنات ووجبات برة']
};
function topFoods(){
  var cnt={}; (typeof entries!=='undefined'?entries:[]).slice().sort(function(a,b){return new Date(b.ts)-new Date(a.ts)}).filter(function(e){return slotGroup(e.slot)===curGrp()}).slice(0,120).forEach(function(e){(e.meal||[]).forEach(function(m){if(m.n)cnt[m.n]=(cnt[m.n]||0)+1})});
  return Object.keys(cnt).filter(function(n){return cnt[n]>=2}).sort(function(a,b){return cnt[b]-cnt[a]}).map(function(n){return DB.filter(function(f){return f.n===n&&f.k!=='fruit'})[0]}).filter(Boolean).slice(0,6);
}
function rebuildFoodPick(){
  var h='<option value="">🔍 بحث</option>', cur=null, open=false;
  DB.forEach(function(f,i){f.i=i});
  var tf=topFoods(); if(tf.length){h+='<optgroup label="الأكثر استخدامًا في '+(GROUPS.filter(function(x){return x[0]===curGrp()})[0]||[0,''])[1]+'">'+tf.map(function(f){return '<option value="'+f.i+'">'+esc(foodLabel(f))+'</option>'}).join('')+'</optgroup>'}
  var ord=MEALCAT[curGrp()]||[], rank={}; ord.forEach(function(c,i){rank[c]=i});
  var order=DB.map(function(f,i){return i}).sort(function(a,z){
    var ra=DB[a].g==='أصنافي'?-1:rank[DB[a].g]==null?999:rank[DB[a].g], rz=DB[z].g==='أصنافي'?-1:rank[DB[z].g]==null?999:rank[DB[z].g];
    return ra!==rz?ra-rz:a-z});
  var sepDone=false;
  order.forEach(function(i){
    var f=DB[i];
    if(f.g!==cur){
      if(open)h+='</optgroup>';
      if(!sepDone&&rank[f.g]==null&&f.g!=='أصنافي'&&ord.length){h+='<option disabled>──── أقسام أخرى ────</option>'; sepDone=true}
      h+='<optgroup label="'+esc(f.g==='أصنافي'?'أضفتَها أنت':f.g)+'">'; cur=f.g; open=true}
    h+='<option value="'+i+'">'+esc(foodLabel(f))+'</option>';
  });
  if($('#foodpick'))$('#foodpick').innerHTML=h+'</optgroup>';
  try{renderPresets()}catch(_){}
}
function pkPreview(){var c=num($('#pkc').value), g=num($('#pkg').value), el=$('#pkr'); el.textContent=(c>=0&&g>0&&c!=null)?('الكارب = '+fmt(r1(c*g/100))+' جم'):''}
$('#pkc').addEventListener('input',pkPreview); $('#pkg').addEventListener('input',pkPreview);

function cleanNum(v){return String(v||'').replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/٫|،|,/g,'.').replace(/[^\d.]/g,'').replace(/(\..*)\./g,'$1')}
['pkc','pkg'].forEach(function(i){$('#'+i).addEventListener('input',function(){var c=cleanNum(this.value); if(c!==this.value)this.value=c; pkPreview()})});

$('#pkadd').addEventListener('click',function(){
  var n=$('#pkn').value.trim(), c=num($('#pkc').value), g=num($('#pkg').value);
  if(!n||c==null||isNaN(c)||c<0||!(g>0)){toast('اكتب الاسم وكارب 100 جم والكمية'); return}
  mealItems.push({k:'pk'+Date.now(),name:n,disp:n,d:'لكل 100 جم (من الملصق)',w:100,c:c,est:false,q:g/100,mode:'g',gr:g,fruit:false,editc:false});
  if($('#pks').checked&&role!=='view'){
    settings.myFoods=(settings.myFoods||[]).filter(function(m){return m.n!==n}); settings.myFoods.push({n:n.slice(0,40),c:c}); settings.myFoods=settings.myFoods.slice(-60);
    persistSettings(); addMyFoodsToDb(); rebuildFoodPick();
  }
  $('#pkn').value=''; $('#pkc').value=''; $('#pkg').value=''; $('#pkr').textContent='';
  renderMeal(); updateCalc(); toast('أُضيف '+n);
});


function paintSaved(){
  var box=$('#svbox'); if(!box)return;
  var has=mealItems.some(function(m){return !m.fruit||m.name}), sm=settings.meals||[];
  var snap=mealItems.filter(function(m){return m.fruit?m.name.trim():true}).map(function(m){return {n:m.fruit?m.name.trim():(m.fk||m.disp),q:itemQ(m),c:m.c==null?0:m.c,x:m.c==null?1:0}});
  var dup=false; try{var cs=coreSet(snap); dup=cs.length&&sm.some(function(x){return sameSet(coreSet(x.items),cs)})}catch(_){}
  box.hidden=!(has&&role!=='view')||dup;
}
$('#svadd').addEventListener('click',function(){
  var n=$('#svn').value.trim(); if(!n){toast('اكتب اسم الوجبة'); return}
  var its=mealItems.filter(function(m){return m.fruit?m.name.trim():true}).map(function(m){
    var nm=m.fruit?m.name.trim():(m.fk||m.disp), q=itemQ(m);
    var o={n:nm.slice(0,60),q:r4(q),c:m.c==null?0:m.c}; if(m.u&&!m.fruit)o.u=m.u.slice(0,20); if(m.d&&!m.fruit)o.d=String(m.d).slice(0,40); if(m.c==null)o.x=1; else if(m.pend)o.x=2; return o});
  if(!its.length){toast('أضف أصنافًا أولًا'); return}
  settings.meals=(settings.meals||[]).filter(function(x){return x.n!==n}); settings.meals.push({n:n,g:curGrp(),items:its.slice(0,20)}); settings.meals=settings.meals.slice(-30);
  persistSettings(); $('#svn').value=''; renderPresets(); paintSaved(); toast('حُفظت الوجبة');
});

/* ====== repeated-meal suggestion (uses the existing saved-meals list; never saves without approval) ====== */
var sugCur=null;
function baseName(n){return nrm(String(n||'').replace(/\s*\(\s*[\d.]+\s*جم\s*\)\s*$/,'').trim())}
function coreSet(items){
  var a=(items||[]).filter(function(m){return m.x||((Number(m.q)||0)*(Number(m.c)||0)>0)});
  if(!a.length)a=items||[];
  var o={}; a.forEach(function(m){var b=baseName(m.n); if(b)o[b]=1}); return Object.keys(o).sort();
}
function sameSet(a,b){return a.length===b.length&&a.every(function(x,i){return x===b[i]})}
/* a meal logged twice or more in the same meal-section is added to the saved meals automatically */
function buildRepeat(grp,sig,occ){
  var names={}; occ[occ.length-1].forEach(function(m){names[baseName(m.n)]=m});
  var out=[];
  Object.keys(names).forEach(function(b){
    var rows=[]; for(var i=occ.length-1;i>=0;i--){var m=occ[i].filter(function(x){return baseName(x.n)===b})[0]; if(m)rows.push(m)}   /* newest first */
    if(rows.length*3<occ.length*2)return;
    var cnt={}; rows.forEach(function(m){var k=(m.u||'')+'|'+r4(Number(m.q)||1); cnt[k]=(cnt[k]||0)+1});
    var best=Object.keys(cnt).sort(function(a,z){return cnt[z]-cnt[a]})[0];
    var pick=rows.filter(function(m){return (m.u||'')+'|'+r4(Number(m.q)||1)===best})[0];
    var o={n:pick.n.replace(/\s*\(\s*[\d.]+\s*جم\s*\)\s*$/,''),q:r4(Number(pick.q)||1),c:Number(pick.c)||0}; if(pick.u)o.u=pick.u; if(pick.d)o.d=pick.d; if(pick.x)o.x=pick.x;
    out.push(o);
  });
  if(!out.length)return null;
  var nm=out.filter(function(o){return !o.x&&o.c*o.q>0}).slice(0,2).map(function(o){return o.n.replace(/\s*\(.*\)\s*$/,'')}).join(' + ')||out[0].n;
  return {key:grp+'|'+sig.join('+'),grp:grp,items:out.slice(0,20),name:nm.slice(0,36)};
}
function addAutoMeal(sg){
  var nm=sg.name, k=2; settings.meals=settings.meals||[];
  while(settings.meals.some(function(x){return x.n===nm&&(!x.g||x.g===sg.grp)}))nm=sg.name+' '+(k++);
  settings.meals.push({n:nm,g:sg.grp,items:sg.items}); settings.meals=settings.meals.slice(-30); return nm;
}
function alreadySaved(grp,sig){return (settings.meals||[]).some(function(m){return (!m.g||m.g===grp)&&sameSet(coreSet(m.items),sig)})}
function checkRepeat(doc,items){
  if(role==='view'||!items||!items.length)return;
  var grp=slotGroup(doc.slot), sig=coreSet(items); if(!sig.length||sig.length>8)return;
  if((settings.mealNo||[]).indexOf(grp+'|'+sig.join('+'))>=0||alreadySaved(grp,sig))return;
  var since=Date.now()-90*DAY, occ=[];
  entries.slice().sort(function(a,z){return new Date(a.ts)-new Date(z.ts)}).forEach(function(e){
    if(e.id===doc.id||new Date(e.ts).getTime()===new Date(doc.ts).getTime()||!e.meal||!e.meal.length||new Date(e.ts).getTime()<since||slotGroup(e.slot)!==grp)return;
    if(sameSet(coreSet(e.meal),sig))occ.push(e.meal);
  });
  occ.push(items);
  if(occ.length<2)return;
  var sg=buildRepeat(grp,sig,occ); if(!sg)return;
  var nm=addAutoMeal(sg); persistSettings(); try{renderPresets()}catch(_){} toast('اتحفظت تلقائيًا في وجباتي: '+nm);
}
var _bfDone=false;
function backfillMeals(){
  if(_bfDone||role==='view'||settings.mealBF||typeof entries==='undefined'||!entries.length)return; _bfDone=true;
  var since=Date.now()-90*DAY, bag={};
  entries.slice().sort(function(a,z){return new Date(a.ts)-new Date(z.ts)}).forEach(function(e){
    if(!e.meal||!e.meal.length||new Date(e.ts).getTime()<since)return;
    var grp=slotGroup(e.slot), sig=coreSet(e.meal); if(!sig.length||sig.length>8)return;
    var k=grp+'|'+sig.join('+'); (bag[k]=bag[k]||{grp:grp,sig:sig,occ:[]}).occ.push(e.meal);
  });
  var made=0;
  Object.keys(bag).map(function(k){return bag[k]}).filter(function(g){return g.occ.length>=2&&!alreadySaved(g.grp,g.sig)&&(settings.mealNo||[]).indexOf(g.grp+'|'+g.sig.join('+'))<0})
   .sort(function(a,z){return z.occ.length-a.occ.length}).slice(0,12).forEach(function(g){var sg=buildRepeat(g.grp,g.sig,g.occ); if(sg){addAutoMeal(sg); made++}});
  settings.mealBF=true; persistSettings(); try{renderPresets()}catch(_){}
  if(made)toast('أضفت '+made+' وجبة من وجباتك السابقة إلى وجباتي');
}
function paintSug(){
  var box=$('#mealsug'); if(!box)return;
  if(!sugCur||role==='view'){box.hidden=true; box.innerHTML=''; return}
  var g=(GROUPS.filter(function(x){return x[0]===sugCur.grp})[0]||[0,''])[1];
  box.hidden=false;
  box.innerHTML='<p class="sgh"><b>وجبة متكررة في '+esc(g)+'</b> <span class="small">سجّلتها '+sugCur.count+' مرات تقريبًا بنفس الأصناف. تحب تحفظها في الوجبات الجاهزة؟</span></p>'
    +'<input type="text" id="sgname" maxlength="40" value="'+esc(sugCur.name)+'" aria-label="اسم الوجبة">'
    +'<ul class="sgl">'+sugCur.items.map(function(o,i){return '<li><span>'+esc(o.n)+'</span>'+(sugCur.varied?'<input type="text" inputmode="decimal" data-sgq="'+i+'" value="'+qf(o.q)+'" aria-label="الكمية"> <small>'+esc(o.u?unitLbl(o.u,o.q):'')+'</small>':'<b>'+(o.u?qtxt(o.q,o.u):'×'+qf(o.q))+'</b>')+'</li>'}).join('')+'</ul>'
    +(sugCur.varied?'<p class="small warnx">الكميات اختلفت بين المرات، راجعها قبل الحفظ.</p>':'')
    +'<div class="sgb"><button type="button" class="ghost" id="sgsave">'+(sugCur.varied?'أكّد الكميات واحفظ':'احفظ الوجبة')+'</button><button type="button" class="link" id="sgno">لا تقترح تاني</button><button type="button" class="link" id="sglater">ليس الآن</button></div>';
}
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('#sgsave,#sgno,#sglater'); if(!b||!sugCur)return;
  if(b.id==='sglater'){sugCur=null; paintSug(); return}
  if(b.id==='sgno'){settings.mealNo=((settings.mealNo||[]).concat(sugCur.key)).slice(-100); persistSettings(); sugCur=null; paintSug(); toast('تمام، مش هقترحها تاني'); return}
  var n=($('#sgname').value||'').trim(); if(!n){toast('اكتب اسم الوجبة'); return}
  var its=sugCur.items.map(function(o,i){var q=o.q; if(sugCur.varied){var iv=document.querySelector('[data-sgq="'+i+'"]'); var v=iv?num(iv.value):null; if(v==null||isNaN(v)||v<=0){q=null} else q=v} var r={n:o.n,q:q,c:o.c}; if(o.u)r.u=o.u; if(o.d)r.d=o.d; if(o.x)r.x=o.x; return r});
  if(its.some(function(r){return r.q==null})){toast('راجع الكميات: اكتب رقمًا أكبر من صفر'); return}
  settings.meals=(settings.meals||[]).filter(function(x){return !(x.n===n&&(!x.g||x.g===sugCur.grp))}); settings.meals.push({n:n,g:sugCur.grp,items:its.slice(0,20)}); settings.meals=settings.meals.slice(-30);
  persistSettings(); sugCur=null; paintSug(); renderPresets(); toast('حُفظت في الوجبات الجاهزة');
});

/* ====== smart suggestions: last meal for this slot + most used foods ====== */
function syncG(it){if(it.mode==='g'&&it.w>0)it.gr=Math.round(it.q*it.w); return it}
function savedItem(m){
  if(m&&(m.n==='نص رغيف بلدي'||m.n==='ربع رغيف بلدي')&&!m.x){m=Object.assign({},m,{q:(Number(m.q)||1)*(m.n==='نص رغيف بلدي'?0.5:0.25),n:'رغيف بلدي',u:'رغيف'})}
  if(m&&m.n==='2 بيضة'&&!m.x){m=Object.assign({},m,{n:'بيضة',q:(Number(m.q)||1)*2,u:'بيضة'})}
  var f=m.x?null:DB.filter(function(x){return x.n===m.n&&!x.fruit})[0], q=Number(m.q)||1;
  if(f){var it=newItem(f,1); if(m.u){ if(it.u===m.u){it.q=q; return syncG(it)} var ai=it.alts.map(function(a){return a.u}).indexOf(m.u); if(ai>=0){setUnit(it,ai+1); it.q=q; return syncG(it)} } else if(!m.fk){it=newItem(f,q); return it}}
  return {k:'sv'+Math.random().toString(36).slice(2,7),fk:m.n,name:m.n,disp:m.n,d:m.d||'',dunk:!m.d,drev:'',raw:'',d0:m.x===2?'':(m.d||''),pend:m.x===2,w:0,c:m.x===1?null:(Number(m.c)||0),est:false,q:q,mode:'n',gr:0,fruit:false,editc:false,u:m.u||'',step:0.5,src:'',bu:m.u||'',bc:m.x===1?null:(Number(m.c)||0),bw:0,alts:[],cur:0};
}
function foodSuggest(){
  var el=$('#fsug'); if(!el)return;
  var G=slotGroup(curSlot()), lab=(GROUPS.filter(function(x){return x[0]===G})[0]||[0,''])[1];
  var withMeal=(typeof entries!=='undefined'?entries:[]).filter(function(e){return e.meal&&e.meal.length}).sort(function(a,b){return new Date(b.ts)-new Date(a.ts)});
  var last=withMeal.filter(function(e){return slotGroup(e.slot)===G&&e.id!==editingId})[0];
  var cnt={}, lastQ={}, lastC={};
  withMeal.slice(0,80).forEach(function(e){e.meal.forEach(function(m){if(!m.n)return; cnt[m.n]=(cnt[m.n]||0)+1; if(lastQ[m.n]==null){lastQ[m.n]=m.q; lastC[m.n]=m.c}})});
  var top=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]}).slice(0,6);
  var h='';
  if(last){var cs=r1(last.meal.reduce(function(a,m){return m.x?a:a+(Number(m.q)||1)*(Number(m.c)||0)},0)); h+='<button type="button" class="sg main" data-sglast="'+esc(last.id)+'"><b>كرّر آخر '+esc(lab)+'</b><span>'+esc(last.meal.slice(0,3).map(function(m){return m.n}).join('، '))+(last.meal.length>3?'…':'')+' · '+fmt(cs)+' جم</span></button>'}
  if(top.length){h+='<div class="sgrow"><span class="sgl">الأكثر استخدامًا</span>'+top.map(function(n){return '<button type="button" class="sg chipf" data-sgf="'+esc(n)+'">'+esc(n)+'</button>'}).join('')+'</div>'}
  el._data={last:last,q:lastQ,c:lastC};
}
$('#fsug').addEventListener('click',function(e){
  var b=e.target.closest('button'); if(!b)return; var d=this._data||{};
  if(b.dataset.sglast!==undefined&&d.last){mealItems=d.last.meal.map(savedItem); renderMeal(); updateCalc(); toast('تم تحميل آخر وجبة. عدّل الكميات لو اختلفت'); return}
  if(b.dataset.sgf!==undefined){var n=b.dataset.sgf; var ex=mealItems.filter(function(m){return m.disp===n})[0]; if(ex){ex.q+=1} else mealItems.push(savedItem({n:n,q:d.q[n],c:d.c[n]})); renderMeal(); updateCalc()}
});

(function(){
  var inp=$('#nwn'), box=$('#nwsug'); if(!inp||!box)return;
  function nz(x){return String(x||'').toLowerCase().replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).trim()}
  var QW={'نص':1,'نصف':1,'ربع':1,'تلت':1,'ثلث':1,'واحد':1,'واحده':1,'اتنين':1,'اثنين':1,'تلاته':1,'ثلاثه':1,'قطعه':1,'حبه':1,'حبات':1,'كوب':1,'طبق':1,'ملعقه':1,'من':1,'مع':1,'و':1};
  function find(q){
    var t=nz(q).split(/\s+/).filter(function(w){return w.length>=2&&!QW[w]&&!/^[\d.\/]+$/.test(w)}); if(!t.length)return [];
    DB.forEach(function(f,i){f.i=i});
    return DB.filter(function(f){var n=nz(f.n); return t.every(function(w){return n.indexOf(w)>=0})||(n.length>=3&&nz(q).indexOf(n)>=0)}).slice(0,6);
  }
  function paint(){var q=inp.value, r=q.trim().length>=2?find(q):[]; if(!r.length){box.hidden=true; box.innerHTML=''; return}
    box.hidden=false; box.innerHTML='<small>موجود في القائمة. اضغط لاختياره</small>'+r.map(function(f){return '<button type="button" data-sg="'+f.i+'"><b>'+esc(f.n)+'</b> <span>'+esc(f.g==='أصنافي'?'أضفتَه أنت':(f.g||''))+'</span></button>'}).join('')}
  inp.addEventListener('input',paint);
  box.addEventListener('click',function(e){var b=e.target.closest('[data-sg]'); if(!b)return; var f=DB[Number(b.dataset.sg)]; if(!f)return; addFood(f); inp.value=''; box.hidden=true; box.innerHTML=''; toast('أُضيف للوجبة. عدّل الكمية من الأعلى')});
})();
if($('#foodpick'))$('#foodpick').addEventListener('change',function(){var v=this.value; this.value=''; if(v!=='')addFood(DB[Number(v)])});
$('#presetpick').addEventListener('change',function(){
  var v=this.value; this.value=''; if(v==='')return;
  if(v.charAt(0)==='m'){var sv=(settings.meals||[])[Number(v.slice(1))]; if(!sv)return; mealItems=sv.items.map(savedItem); renderMeal(); updateCalc(); toast('تم تحميل: '+sv.n+'. عدّل الكميات لو اختلفت'); return}
  var p=PRESETS[Number(v)]; if(!p)return;
  mealItems=p[2].map(function(x){return newItem(BY[x[0]],x[1])});
  renderMeal(); updateCalc(); toast('أُضيفت الوجبة: '+p[1]);
});
$('#mbd').addEventListener('click',function(){openMi=-1; renderMeal(); updateCalc()});
$('#mlist').addEventListener('click',function(ev){
  var b=ev.target.closest('button'); if(!b)return;
  if(b.dataset.mopen!==undefined){openMi=Number(b.dataset.mopen); renderMeal(); return}
  if(b.dataset.mclose!==undefined){openMi=-1; renderMeal(); updateCalc(); return}
  if(b.dataset.qset!==undefined){var qp=b.dataset.qset.split(':'), qm=mealItems[Number(qp[0])]; if(qm){qm.q=Number(qp[1]); renderMeal(); updateCalc()} return}
  if(b.dataset.gset!==undefined){var gp=b.dataset.gset.split(':'), gm3=mealItems[Number(gp[0])]; if(gm3){gm3.gr=Number(gp[1]); renderMeal(); updateCalc()} return}
  if(b.dataset.rm!==undefined){mealItems.splice(Number(b.dataset.rm),1); openMi=-1; renderMeal(); updateCalc(); return}
  if(b.dataset.q!==undefined){
    var i=Number(b.dataset.q), m=mealItems[i]; if(!m)return;
    var st=(m.step>=1||m.mode==='g')?1:m.step, dd=Number(b.dataset.d)*st;
    m.q=r4(Math.max(0,Math.round((m.q+dd)/st*1000)/1000*st));
    if(m.q<=0)mealItems.splice(i,1);
    renderMeal(); updateCalc(); return;
  }
  if(b.dataset.gq!==undefined){
    var gi=Number(b.dataset.gq), gm2=mealItems[gi]; if(!gm2)return;
    var pg=gm2.c>0?15*gm2.w/gm2.c:gm2.w, gs=pg>=150?10:pg>=30?5:pg>=12?2:1;
    gm2.gr=Math.max(0,Math.round(((gm2.gr||0)+Number(b.dataset.d)*gs)/gs)*gs);
    if(gm2.gr<=0)mealItems.splice(gi,1);
    renderMeal(); updateCalc(); return;
  }
  if(b.dataset.mode!==undefined){var m2=mealItems[Number(b.dataset.mode)]; if(m2){if(m2.mode==='g'){m2.q=Math.max(m2.step||0.5,Math.round(itemQ(m2)*4)/4); m2.mode='n'}else{m2.mode='g'; m2.gr=Math.round(m2.q*m2.w)} renderMeal(); updateCalc()} return}
  if(b.dataset.editc!==undefined){var m3=mealItems[Number(b.dataset.editc)]; if(m3){m3.editc=true; renderMeal()} return}
  if(b.dataset.edone!==undefined){var m4=mealItems[Number(b.dataset.edone)]; if(m4){m4.editc=false; renderMeal()} return}
  if(b.dataset.altadd!==undefined){var i5=Number(b.dataset.altadd), m5=mealItems[i5], li5=b.closest('.mi'); var an=li5.querySelector('[data-e=au]').value.trim(), ar=num(li5.querySelector('[data-e=ar]').value); if(!an||!(ar>0)){toast('اكتب اسم الوحدة البديلة وتساوي كم'); return} m5.alts.push({u:an.slice(0,20),r:ar}); renderMeal(); return}
  if(b.dataset.altx!==undefined){var pp=b.dataset.altx.split(':'), m6=mealItems[Number(pp[0])]; m6.alts.splice(Number(pp[1]),1); if(m6.cur>m6.alts.length)setUnit(m6,0); renderMeal(); updateCalc(); return}
  if(b.dataset.ccon!==undefined){var mc=mealItems[Number(b.dataset.ccon)]; if(!mc)return; if(mc.bc==null){toast('اكتب كارب الوحدة أولًا'); return} mc.pend=false; mc.d0=String(mc.d||'').trim(); mc.src='ov'; renderMeal(); updateCalc(); toast('تم تأكيد كارب الوحدة'); return}
  if(b.dataset.ovsave!==undefined){var m7=mealItems[Number(b.dataset.ovsave)]; if(!m7||role==='view')return; if(m7.pend||m7.bc==null){toast('أكّد كارب الوحدة أولًا'); return} settings.foodOv=settings.foodOv||{}; settings.foodOv[m7.fk]={u:m7.bu,c:m7.bc,w:m7.bw?r1(m7.bw):0,d:m7.d||'',s:m7.step<1?0.5:1,a:m7.alts.map(function(a){return {u:a.u,r:a.r}})}; m7.src='ov'; persistSettings(); applyOv(); rebuildFoodPick(); renderMeal(); toast('حُفظت قيمة الصنف للوجبات القادمة'); return}
  if(b.dataset.ovreset!==undefined){var m8=mealItems[Number(b.dataset.ovreset)]; if(!m8||role==='view')return; delete (settings.foodOv||{})[m8.fk]; persistSettings(); applyOv(); rebuildFoodPick(); var f8=DB.filter(function(x){return x.n===m8.fk})[0]; if(f8){var q8=m8.q; mealItems[Number(b.dataset.ovreset)]=syncG(Object.assign(newItem(f8,1),{q:q8}))} renderMeal(); updateCalc(); toast('رجع الأصلي'); return}
});
$('#mlist').addEventListener('input',function(ev){
  var inp=ev.target, li=inp.closest('.mi'); if(!li)return; var m=mealItems[Number(li.dataset.i)]; if(!m)return;
  if(inp.dataset.e){
    var e=inp.dataset.e;
    if(e==='u'){m.bu=inp.value.trim()||m.bu; if(!m.cur)m.u=m.bu}
    else if(e==='c'||e==='w'){var v=num(inp.value); var bad=(v==null||isNaN(v)||v<0); if(e==='c')m.bc=bad?null:v; else m.bw=bad?0:v; setUnit(m,m.cur||0)}
    else if(e==='d'){m.d=inp.value; m.dunk=!m.d.trim(); m.pend=(m.d.trim()!==String(m.d0||'').trim()); var pb=li.querySelector('[data-pendbox]'); if(pb)pb.hidden=!m.pend}
    else if(e==='s')m.step=inp.checked?0.5:1;
    setTot(li,m); updateCalc(); return;
  }
  if(inp.dataset.rng!==undefined){m.q=Number(inp.value); var qi=li.querySelector('[data-f=q]'); if(qi)qi.value=qf(m.q); var un0=li.querySelector('[data-un]'); if(un0)un0.textContent=ulabel(m); setTot(li,m); updateCalc(); return}
  if(!inp.dataset.f)return;
  if(inp.dataset.f==='name')m.name=inp.value;
  else{
    var v=num(inp.value); var vbad=(v==null||isNaN(v)); v=vbad?0:v;
    if(inp.dataset.f==='c'&&vbad){m.c=null; m.bc=null; setTot(li,m); updateCalc(); return}
    if(inp.dataset.f==='gr')m.gr=v; else if(inp.dataset.f==='wg'){if(m.w>0){m.q=r4(v/m.w); var qi2=li.querySelector('[data-f="q"]'); if(qi2)qi2.value=qf(m.q); var rg2=li.querySelector('[data-rng]'); if(rg2){if(m.q>Number(rg2.max))rg2.max=Math.ceil(m.q*2); rg2.value=m.q} var un2=li.querySelector('[data-un]'); if(un2)un2.textContent=ulabel(m)}} else if(inp.dataset.f==='q'){m.q=v; var wi=li.querySelector('[data-f="wg"]'); if(wi&&m.w>0)wi.value=fmt(r1(v*m.w)); var rg=li.querySelector('[data-rng]'); if(rg){if(v>Number(rg.max))rg.max=Math.ceil(v*2); rg.value=v} var un=li.querySelector('[data-un]'); if(un)un.textContent=ulabel(m)} else {m.c=v; m.bc=v}
    li.querySelectorAll('[data-qset]').forEach(function(bt){bt.classList.toggle('on',Math.abs(Number(bt.dataset.qset.split(':')[1])-m.q)<1e-6)});
    setTot(li,m);
  }
  updateCalc();
});
$('#mlist').addEventListener('change',function(ev){var sel=ev.target; if(sel.dataset.unit===undefined)return; var m=mealItems[Number(sel.dataset.unit)]; if(!m)return; setUnit(m,Number(sel.value)); m.q=1; renderMeal(); updateCalc()});
['m1n','m1c','m2n','m2c'].forEach(function(id){$('#'+id).addEventListener('input',updateCalc)});

/* ---------- ready meals list (depends on slot and ratio) ---------- */
function presetGroupOrder(){
  var g=slotGroup(curSlot()); var o=[g]; GROUPS.forEach(function(x){if(x[0]!==g)o.push(x[0])}); return o;
}
var foodGrp=null, foodGrpManual=false;
function curGrp(){if(!foodGrpManual||!foodGrp)foodGrp=slotGroup(curSlot()); return foodGrp}
function isSnack(){return imode==='meal'&&foodGrpManual&&foodGrp==='sn'&&!editingId}
function paintG(){try{var gf=$('#g').closest('.field'); gf.hidden=false; var pr=document.querySelector('.p-read'); if(!pr)return; var sn=(imode==='nofood'||isSnack())&&!editingId; pr.hidden=sn||(imode==='tres'&&(!editingId||!$('#g').value))||(imode==='corr'&&!editingId); if(sn&&$('#g').value)$('#g').value=''}catch(_){}}
function applySnack(){
  paintG();
  var sn=isSnack(), pe=document.querySelector('.p-extra'), c=$('#calc'), pi=document.querySelector('.p-ins');
  if(pe)pe.hidden=sn||(imode==='corr'&&!editingId)||trExtraHide(); if(c)c.hidden=sn||(imode!=='meal'&&!trCalcOn());
  var hideIns=sn&&!settings.carbMode;
  if(pi&&hideIns)pi.hidden=true;
  if(!hideIns&&pi&&imode==='meal')pi.hidden=false;
  if(sn){
    if(hideIns&&$('#a').value){$('#a').value=''; autoA=null}
    else if(autoA!=null&&$('#a').value===autoA){$('#a').value=''; autoA=null}
    [].forEach.call(document.querySelectorAll('#supp .chip[aria-pressed=true]'),function(b){b.setAttribute('aria-pressed','false')}); autoSup=[];
    try{syncInj()}catch(_){}
  }
}
function paintSeg(){try{applySnack()}catch(_){} var g=curGrp(); var pf=document.querySelector('.p-food'); if(pf)pf.dataset.mg=g; [].forEach.call(document.querySelectorAll('#mealseg button'),function(b){b.setAttribute('aria-pressed',b.dataset.mg===g?'true':'false')})}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#mealseg button'); if(!b)return; foodGrp=b.dataset.mg; foodGrpManual=true; var mp={bf:'bf_before',ln:'ln_before',dn:'dn_before'}[foodGrp]; if(mp&&!editingId&&imode!=='tres'){var so=$('#slot'); if([].some.call(so.options,function(o){return o.value===mp})){so.value=mp; lastLinkSlot=null; try{so.dispatchEvent(new Event('change'))}catch(_){}}} rebuildFoodPick()});
function renderPresets(){
  var h='<option value="">🔍 بحث</option>';
  var sm=(settings.meals||[]);
  var gm=function(g){var c=curGrp(); return !g||g===c||(g==='bf'&&c==='dn')||(g==='dn'&&c==='bf')};
  if(sm.some(function(x){return gm(x.g)}))h+='<optgroup label="وجباتي المحفوظة">'+sm.map(function(x,i){if(!gm(x.g))return '';var t=x.items.reduce(function(a,y){return y.x?a:a+(Number(y.q)||0)*(Number(y.c)||0)},0); return '<option value="m'+i+'">'+esc(x.n)+(mealOK(x.items.map(function(y){return y.n}))?' ✓ وجبة ناجحة':'')+' — '+fmt(r1(t))+' جم</option>'}).join('')+'</optgroup>';
  paintSeg();
  presetGroupOrder().filter(function(g){return gm(g)}).forEach(function(g){
    var label=GROUPS.filter(function(x){return x[0]===g})[0][1], icr=icrForGroup(g), rows='';
    PRESETS.forEach(function(p,i){
      if(p[0]!==g)return;
      var carbs=p[2].reduce(function(s,x){return s+BY[x[0]].c*x[1]},0);
      rows+='<option value="'+i+'">'+esc(p[1])+(mealOK(p[2].map(function(x){return BY[x[0]].n}))?' ✓ وجبة ناجحة':'')+' — '+fmt(r1(carbs))+' جم'+(icr?' — ≈ '+fmt(r5(carbs/icr))+' وحدة':'')+'</option>';
    });
    h+='<optgroup label="'+label+'">'+rows+'</optgroup>';
  });
  var sel=$('#presetpick'); sel.innerHTML=h; sel.value='';
  try{foodSuggest()}catch(_){}
}

/* ---------- dose calculator ---------- */
function corrUnits(bg){
  var sc=settings.scale||[];
  if(sc.length){
    var top=Math.max.apply(null,sc.map(function(r){return r.b}));
    for(var i=0;i<sc.length;i++){if(bg>=sc[i].a&&bg<=sc[i].b)return {u:sc[i].u,how:'جدول الطبيب ('+sc[i].a+'–'+sc[i].b+' = '+fmt(sc[i].u)+' وحدة)'}}
    var minA=Math.min.apply(null,sc.map(function(r){return r.a}));
    if(bg<minA)return {u:0,how:'تحت أول خانة في الجدول (لا يوجد تصحيح)'};
    if(bg>top)return {u:null,how:'فوق آخر خانة في الجدول',above:true};
    return {u:0,how:'لا يدخل في أي خانة من الجدول'};
  }
  if(settings.isf&&settings.target){
    var u=Math.max(0,(bg-settings.target)/settings.isf);
    return {u:u,how:'('+bg+' − '+settings.target+') ÷ '+settings.isf+' = '+fmt(r1(u))};
  }
  return null;
}
function trCalcOn(){return imode==='tres'&&settings.plan>0&&!editingId&&role!=='view'}
/* تأثير الوجبة: نفس الوجبة (تشابه الأصناف ٧٠٪ فأكتر) في تاريخك، وإيه القراءة بعدها. أرقام بس. */
function impNames(a){return a.map(function(n){return String(n||'').replace(/\s*\([^)]*جم\)\s*$/,'').trim()}).filter(Boolean)}
function impSim(a,b){var A={},B={},i=0,u=0; a.forEach(function(x){A[x]=1}); b.forEach(function(x){B[x]=1}); var k=Object.keys(A); k.forEach(function(x){if(B[x])i++}); u=k.length+Object.keys(B).length-i; return u?i/u:0}
function mealImpact(cur){
  var P=prep(), out=[];
  P.forEach(function(e){
    if(!Array.isArray(e.meal)||!e.meal.length||(editingId&&e.id===editingId))return;
    var nm=impNames(e.meal.map(function(m){return m&&m.n})); if(!nm.length||impSim(cur,nm)<0.7)return;
    var slot=e.slot||'', grp=slotGroup(slot); if(grp==='sn')return;
    var aft=null,bef=null,dose=null;
    if(slot.indexOf('_after')>0){
      if(e.glucose==null)return; aft=e.glucose;
      var bb=P.filter(function(x){return x.slot===grp+'_before'&&x.glucose!=null&&lk(x.d)===lk(e.d)&&x.d<e.d&&e.d-x.d<5*36e5}).pop();
      if(bb){bef=bb.glucose; if(bb.apidra>0)dose=bb.apidra}
      if(dose==null&&e.apidra>0)dose=e.apidra;
    }else if(slot.indexOf('_before')>0){
      var af=P.filter(function(x){return x.slot===grp+'_after'&&x.glucose!=null&&x.d>e.d&&x.d-e.d>=1.5*36e5&&x.d-e.d<=3.5*36e5})[0];
      if(!af)return;
      if(Array.isArray(af.meal)&&af.meal.length&&impSim(cur,impNames(af.meal.map(function(m){return m&&m.n})))>=0.7)return;
      aft=af.glucose; bef=e.glucose; if(e.apidra>0)dose=e.apidra;
    }else return;
    out.push({d:e.d,bef:bef,aft:aft,dose:dose});
  });
  out.sort(function(a,b){return b.d-a.d}); return out;
}
function mealOK(names){
  try{names=impNames(names); if(!names.length||!(settings.low>0&&settings.high>0))return false; var S=mealImpact(names); return S.length>=2&&S.every(function(x){return x.aft>=settings.low&&x.aft<=settings.high})}catch(_){return false}
}
function paintImp(){
  var el=$('#mimp'); if(!el)return;
  try{
    var cur=impNames(allMeal().filter(function(m){return (m.name&&m.name.trim())||m.fruit}).map(function(m){return m.fruit?('فاكهة'+(m.name.trim()?': '+m.name.trim():'')):m.name.trim()}));
    if(imode!=='meal'||!cur.length){el.hidden=true; el.innerHTML=''; return}
    var S=mealImpact(cur); if(S.length<2){el.hidden=true; el.innerHTML=''; return}
    S=S.slice(0,3);
    el.innerHTML='<b>'+(S.length===2?'آخر مرتين':'آخر '+S.length+' مرات')+' من الوجبة دي</b><ul>'+S.map(function(x){
      var dt=x.d.toLocaleDateString('ar-EG',{day:'numeric',month:'short'});
      return '<li><span class="idt">'+esc(dt)+'</span><span class="ird">'+(x.bef!=null?'قبلها <b>'+fmt(x.bef)+'</b> ← ':'')+'بعدها <b>'+fmt(x.aft)+'</b></span>'+(x.dose!=null?'<span class="idz">جرعة '+fmt(x.dose)+'</span>':'')+'</li>'}).join('')+'</ul><small>أرقام من تسجيلاتك، وممكن تتأثر بالرياضة أو جرعة تصحيح.</small>';
    el.hidden=false;
  }catch(_){el.hidden=true}
}
function paintTotal(){
  try{paintImp()}catch(_){}
  var items=allMeal(), carbs=mealCarbs(items), ui=unkItems(items), has=items.length>0;
  $('#mtotal').innerHTML=!has?'':ui.length?'كارب الوجبة (غير مكتمل) <b>'+fmt(r1(carbs))+'+ جم</b><span class="small warnx">يوجد '+ui.length+' صنف كارب غير معروف أو غير مؤكد: '+esc(ui.map(function(m){return m.disp||m.name}).join('، '))+'. هذا الرقم ناقص ولا يُستخدم في حساب الجرعة.</span>':'كارب الوجبة <b>'+fmt(r1(carbs))+' جم</b>';
}
function updateCalc(){
  paintTotal();
  var el=$('#calc'), slot=curSlot(), g=num($('#g').value); if(isNaN(g))g=null;
  if(imode==='tres'){if(trCalcOn()){el.innerHTML='<div class="calc"><p class="eyebrow">الجرعة الثابتة المحدّدة من الطبيب</p><p class="calcbig">'+fmt(settings.plan)+'<small>وحدة ترسيبا</small></p></div>'; el.hidden=false}else{el.innerHTML=''; el.hidden=true} return}
  var items=allMeal(), carbs=mealCarbs(items), ui=unkItems(items), has=items.length>0, before=BEFORE.indexOf(slot)>=0;
  var grp=slotGroup(slot), icr=icrForGroup(grp);
  paintTotal();
  var nt=$('#mnote'); if(nt)nt.hidden=!has;
  $('#icrbox').hidden=!(has&&settings.carbMode&&!icr);
  var afterSlot=slot.indexOf('_after')>0;
  var hiG=g!=null&&g>rngOf(slot).hi;
  var fixedM=!settings.carbMode;
  $('#a').placeholder='0';
  el.hidden=isSnack()||imode!=='meal';
  if(!(before&&(has||fixedM))&&!hiG){el.innerHTML=''; return}
  var h='<div class="calc"><p class="eyebrow">'+(fixedM?'الجرعة الثابتة المحدّدة من الطبيب':'أبيدرا المقترحة')+'</p>';
  if(g!=null&&g>0&&g<rngOf(slot).lo){
    h+='<div class="guide low"><b>القراءة منخفضة ('+fmt(g)+')</b><ul><li>اتبع خطة الطبيب للهبوط وأعد القياس بعد حوالي 15 دقيقة.</li></ul></div></div>';
    el.innerHTML=h; return;
  }
  if(hiG)h+='<div class="guide high"><p>اشرب ماءً، وأعد القياس حسب خطة الطبيب.</p></div>';
  var total=null;
  if(before&&fixedM){var fx=({bf:settings.fixBf,ln:settings.fixLn,dn:settings.fixDn}[grp])||0; if(fx>0)total=r5(fx); else h+='<p class="calcdis">لم تُدخل الجرعة الثابتة لهذه الوجبة في الإعدادات.</p>'}
  else if(before&&has){
    if(icr&&ui.length){h+='<p class="calcdis">إجمالي الكارب غير مكتمل (يوجد صنف كارب غير معروف)، لذلك لا يُعرض رقم مقترح. اكتب كارب الصنف أو راجع الطبيب.</p>'}
    else{
      var mealU=icr?carbs/icr:(({bf:settings.fixBf,ln:settings.fixLn,dn:settings.fixDn}[grp])||0);
      if(mealU>0)total=r5(mealU);
    }
  }
  if(total!=null&&!isSnack()&&!$('#a').value)$('#a').placeholder=fmt(total);
  if(total!=null)h+='<p class="calcbig">'+fmt(total)+'<small>وحدة أبيدرا</small></p>';
  if(total!=null&&!fixedM)h+='<p class="calcdis">الرقم تقديري، ارجع للطبيب لتحديد الرقم الفعلي</p>';
  var cc=(g!=null&&g>0&&(before||hiG))?corrUnits(g):null, corrH='';
  if(cc&&cc.above)corrH='<div class="calc corr"><p class="eyebrow">جرعة التصحيح</p><p class="calcdis">القراءة أعلى من آخر خانة في جدول الطبيب، راجع الطبيب.</p></div>';
  else if(cc&&cc.u>0)corrH='<div class="calc corr"><p class="eyebrow">جرعة التصحيح (جدول الطبيب)</p><p class="calcbig">'+fmt(cc.u)+'<small>وحدة أبيدرا</small></p></div>';
  if(total==null&&!corrH&&!hiG&&!(fixedM&&before)&&!(icr&&ui.length&&before)){el.innerHTML=''; return}
  h+='</div>'+corrH;
  el.innerHTML=h; el.hidden=isSnack()||imode!=='meal';
}

/* ---------- report ---------- */
function rangeInputs(){
  var f=$('#rfrom').value, t=$('#rto').value;
  if(!f||!t)return null;
  var a=new Date(f+'T00:00:00'), b=new Date(t+'T00:00:00');
  if(isNaN(a)||isNaN(b)||a>b)return null;
  return {from:a.getTime(), to:b.getTime()+DAY, days:Math.round((b-a)/DAY)+1, a:a, b:b};
}
function setPreset(n){
  var t=midnight(new Date(Date.now()-SHIFT)); setTimeout(rangeNote,0);
  $('#rto').value=dayKey(new Date(t)); $('#rfrom').value=dayKey(new Date(t-(n-1)*DAY));
  document.querySelectorAll('#presets button').forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.dataset.days)===n))});
}
function periodEntries(r){var ka=dayKey(r.a), kb=dayKey(r.b); return prep().filter(function(e){var k=lk(e.d); return k>=ka&&k<=kb})}
function rangeStats(E){
  var G=E.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose}), n=G.length;
  if(!n)return null;
  var avg=G.reduce(function(a,b){return a+b},0)/n, GE=E.filter(function(e){return e.glucose!=null}), lo=GE.filter(function(e){return status(e.glucose,e.slot)[0]==='low'}).length, hi=GE.filter(function(e){return status(e.glucose,e.slot)[0]==='high'}).length;
  var days={}; E.forEach(function(e){if(e.glucose!=null)days[lk(e.d)]=1}); var nd=Math.max(1,Object.keys(days).length);
  var pc=function(x){return Math.round(x/n*100)};
  return {n:n, avg:avg, a1c:Math.round(((avg+46.7)/28.7)*10)/10, inr:pc(n-lo-hi), lo:pc(lo), hi:pc(hi), perDay:n/nd, ok:(n/nd>=3&&n>=20)};
}
var siteKind='all';
function siteCounts(E,kind){
  var cnt={}; SITES.forEach(function(x){cnt[x[0]]=0});
  E.forEach(function(e){
    if(!e.site||cnt[e.site]==null)return;
    if(e.apidra>0&&(kind==='all'||kind==='a'))cnt[e.site]++;
    if(e.tresiba>0&&(kind==='all'||kind==='t'))cnt[e.site]++;
  });
  return cnt;
}
function siteSvg(cnt,ring){
  var mx=0; SITES.forEach(function(x){mx=Math.max(mx,cnt[x[0]])});
  /* [id, x, y, w, h, radius] zone rectangles over the silhouette */
  var Z=[['ar_r',67,96,24,76,12],['ar_l',209,96,24,76,12],['ab_r',110,128,36,56,16],['ab_l',154,128,36,56,16],['th_r',112,240,32,68,16],['th_l',156,240,32,68,16]];
  var out='<svg viewBox="0 0 300 340" role="img" aria-label="خريطة أماكن الحقن" style="width:260px;max-width:100%;height:auto;direction:ltr">'+
   '<defs><linearGradient id="smg" x1="0" y1="0" x2="0" y2="1"><stop class="sg0" offset="0" stop-color="#FFFFFF"/><stop class="sg1" offset="1" stop-color="#E9F1F4"/></linearGradient></defs>'+
   '<g class="sbody" fill="url(#smg)" stroke="#BFD0D6" stroke-width="1.4">'+
   '<circle cx="150" cy="32" r="20"/><rect x="141" y="50" width="18" height="16" rx="6"/>'+
   '<path d="M100 68 Q150 58 200 68 Q212 71 212 86 L206 196 Q204 220 198 230 L102 230 Q96 220 94 196 L88 86 Q88 71 100 68Z"/>'+
   '<rect x="64" y="76" width="28" height="136" rx="14"/><rect x="208" y="76" width="28" height="136" rx="14"/>'+
   '<rect x="108" y="226" width="40" height="110" rx="20"/><rect x="152" y="226" width="40" height="110" rx="20"/></g>';
  Z.forEach(function(z){
    var id=z[0], n=cnt[id], a=mx?(0.10+0.55*n/mx):0.10, cx=z[1]+z[3]/2, nm=SITE_LABEL[id].split(' '), isNext=ring===id;
    out+='<rect style="--o:'+(mx?n/mx:0).toFixed(2)+'" class="sz'+(isNext?' snext':'')+'" x="'+z[1]+'" y="'+z[2]+'" width="'+z[3]+'" height="'+z[4]+'" rx="'+z[5]+'" fill="#0D7480" fill-opacity="'+a.toFixed(2)+'" stroke="'+(isNext?'#0D7480':'#7FA3AD')+'" stroke-width="'+(isNext?'2.6':'1')+'"'+(isNext?'':' stroke-opacity=".6"')+'/>'+
      '<circle class="sbd'+(n?' on':'')+'" cx="'+cx+'" cy="'+(z[2]+15)+'" r="10.5" fill="#fff" stroke="'+(n?'#0D7480':'#BFD0D6')+'" stroke-width="1.2"/>'+
      '<text class="scn'+(n?' on':'')+'" x="'+cx+'" y="'+(z[2]+15.5)+'" style="font-weight:700;font-size:12px;fill:'+(n?'#0b3d44':'#7B8F96')+';text-anchor:middle;dominant-baseline:central">'+n+'</text>'+
      '<text class="sln'+(isNext?' snext':'')+'" x="'+cx+'" y="'+(z[2]+36)+'" style="font-size:8.5px;font-weight:'+(isNext?'700':'500')+';fill:'+(isNext?'#0b5a63':'#2c4a52')+';text-anchor:middle;dominant-baseline:central">'+nm[0]+'</text>'+
      '<text class="sln'+(isNext?' snext':'')+'" x="'+cx+'" y="'+(z[2]+47)+'" style="font-size:8.5px;font-weight:'+(isNext?'700':'500')+';fill:'+(isNext?'#0b5a63':'#2c4a52')+';text-anchor:middle;dominant-baseline:central">'+nm[1]+'</text>';
  });
  return out+'</svg>';
}
function siteMapHTML(E){
  var cnt=siteCounts(E,siteKind), tot=0; SITES.forEach(function(x){tot+=cnt[x[0]]});
  var chips=[['all','الكل'],['a','أبيدرا'],['t','ترسيبا']].map(function(k){return '<button type="button" class="chip" data-sk="'+k[0]+'" aria-pressed="'+(siteKind===k[0])+'">'+k[1]+'</button>'}).join('');
  return '<h3 class="dupt" style="margin:14px 0 6px">أماكن الحقن في الفترة</h3><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">'+chips+'</div>'+
    (tot?'<div style="display:flex;justify-content:center">'+siteSvg(cnt,null)+'</div><p class="small" style="text-align:center">اللون الأغمق = استخدام أكثر · الإجمالي '+tot+' حقنة</p>':'<p class="small">لا توجد حقن مسجَّلة بمكان في هذه الفترة.</p>');
}
var siteNativeUntil=0, siteShieldT=0;
var smAt=0;
function smOpen(){var m=document.getElementById('sitemodal'); return !!(m&&!m.hidden)}
function openSiteMap(kind){
  if(!smOpen()){smAt=Date.now(); document.body.classList.add('smopen')}
  if(kind!=='a'&&kind!=='t')kind=imode==='tres'?'t':'a';
  var R=recSite(kind), E=R.E, cnt=R.cnt, last=R.last, ranked=R.ranked, next=R.next;
  var alts=ranked.slice(1,3).map(function(id){return SITE_LABEL[id]});
  var tip=kind==='a'
    ?'الأفضل لأبيدرا: <b>البطن</b> (على بُعد 5 سم على الأقل من السرة)، ثم <b>الذراع</b>.'
    :'الأفضل لترسيبا: <b>الرجل</b>، يمين وشمال بالتناوب.';
  var ago='';
  if(last){var dd=Math.round((new Date(lk(new Date()))-new Date(lk(last.d)))/864e5); ago=dd<=0?'اليوم':dd===1?'أمس':'من '+dd+' أيام'}
  var seg=[['a','أبيدرا'],['t','ترسيبا']].map(function(k){return '<button type="button" class="smseg" data-smk="'+k[0]+'" aria-pressed="'+(kind===k[0])+'">'+k[1]+'</button>'}).join('');
  var nm=function(id){return SITE_LABEL[id]};
  $('#sitemodal').querySelector('.smbody').innerHTML=
    '<div class="smh"><span class="smhi">'+ico('pin')+'</span><div class="smht"><b>أماكن الحقن</b><small>آخر 14 يوم</small></div></div><div class="smsegs">'+seg+'</div>'+
    '<div class="smfig">'+siteSvg(cnt,next)+'</div><div class="smleg"><span>قليل</span><i></i><span>كتير</span></div>'+
    (last?'<div class="smlast"><span class="smli">'+ico('clock')+'</span><div><small>آخر مرة</small><b>'+nm(last.site)+'</b></div><em>'+ago+'</em></div>':'<p class="smempty" style="padding:2px 6px 0">لا توجد حقن '+(kind==='t'?'ترسيبا':'أبيدرا')+' مسجلة</p>')+
    '<div class="smpref"><span class="smpi">'+ico('target')+'</span><div><small>يفضل المرة القادمة</small><b>'+nm(next)+'</b>'+(alts.length?'<span class="smalts">بعده: '+alts.join(' · ')+'</span>':'')+'</div></div>'+
    '<p class="smtip">'+tip+'</p>';
  $('#smclose').innerHTML='<b>تمام</b>';
  $('#sitemodal').hidden=false;
}
function closeSiteMap(){
  document.body.classList.remove('smopen'); $('#sitemodal').hidden=true;
}
function buildReport(){
  var r=rangeInputs(), el=$('#report');
  if(!r){toast('اختر فترة صحيحة (من قبل إلى)'); el.hidden=true; return false}
  var E=periodEntries(r), G=E.filter(function(e){return e.glucose!=null});
  var vals=G.map(function(e){return e.glucose});
  var avg=vals.length?Math.round(vals.reduce(function(a,b){return a+b},0)/vals.length):null;
  var mn=vals.length?Math.min.apply(null,vals):null, mx=vals.length?Math.max.apply(null,vals):null;
  var lo=G.filter(function(e){return status(e.glucose,e.slot)[0]==='low'}).length, hi=G.filter(function(e){return status(e.glucose,e.slot)[0]==='high'}).length, okc=vals.length-lo-hi;
  var pc=function(n){return vals.length?Math.round(n/vals.length*100)+'%':'—'};
  var dayKeys={}; E.forEach(function(e){dayKeys[lk(e.d)]=1}); var nd=Object.keys(dayKeys).length;
  var apTot=E.reduce(function(s,e){return s+(e.apidra>0?e.apidra:0)},0);
  var trE=E.filter(function(e){return e.tresiba>0});
  var trTimes=trE.filter(function(e){return e.tresibaTime}).map(function(e){var p=e.tresibaTime.split(':'); return (Number(p[0])*60+Number(p[1]))/1440*2*Math.PI});
  var trAt=null; if(trTimes.length){var sx=0,sy=0; trTimes.forEach(function(a){sx+=Math.cos(a); sy+=Math.sin(a)}); var am=Math.atan2(sy,sx); if(am<0)am+=2*Math.PI; var mm=Math.round(am/(2*Math.PI)*1440)%1440; trAt=hm(pad(Math.floor(mm/60))+':'+pad(mm%60))}
  var trAvg=trE.length?trE.reduce(function(s,e){return s+e.tresiba},0)/trE.length:null;
  var h='<div class="rhead"><span class="rey">'+ico('clip')+'تقرير للطبيب</span><h2>تقرير متابعة السكر</h2><div class="rper"><span>'+ico('cal')+dayFull(r.a)+' ← '+dayFull(r.b)+'</span><span class="rpd">'+r.days+' يوم</span></div><p class="sub">تاريخ التقرير: '+dayFull(new Date())+'</p></div>';
  var RO=document.body.classList.contains('ro');
  var grp=function(t,sub,body,open){return '<details class="acc"'+(open?' open':'')+'><summary>'+t+'</summary><div class="accb">'+body+'</div></details>'};
  var infoH=reportInfo();
  if(!E.length){el.innerHTML=grp('تقرير متابعة السكر','',h+'<p class="empty">لا توجد تسجيلات في هذه الفترة.</p>',false)+grp('بيانات أساسية','',infoH,false); el.hidden=false; return true}
  var fd=fixedDoses(E), dz=function(v){return v!=null?fmt(v)+' <small>وحدة</small>':'—'};
  var dosesH='<dl class="rsum">'+
    '<div><dt>أبيدرا قبل الفطار</dt><dd>'+dz(fd.bf)+'</dd></div>'+'<div><dt>أبيدرا قبل الغداء</dt><dd>'+dz(fd.ln)+'</dd></div>'+'<div><dt>أبيدرا قبل العشاء</dt><dd>'+dz(fd.dn)+'</dd></div>'+'<div><dt>ترسيبا</dt><dd>'+dz(fd.tr)+'</dd></div></dl>';
  h+='<dl class="rsum">'+
    '<div><dt>عدد القراءات</dt><dd>'+vals.length+' <small>قراءة</small></dd></div>'+'<div><dt>أيام مسجّلة</dt><dd>'+nd+' <small>من '+r.days+' يوم</small></dd></div>'+
    '<div><dt>المتوسط</dt><dd>'+(avg!=null?avg:'—')+' <small>mg/dL</small></dd></div>'+
    '<div><dt>أقل / أعلى</dt><dd>'+(mn!=null?mn+' / '+mx:'—')+' <small>mg/dL</small></dd></div>'+
    (function(){var A=carbAnalysis(E,r); return A.avgC!=null?'<div><dt>متوسط الكارب يوميًا</dt><dd>'+Math.round(A.avgC)+' <small>جم</small></dd></div><div><dt>جم كارب لكل وحدة</dt><dd>'+(A.ratio!=null?fmt(r1(A.ratio)):'—')+'</dd></div>':''})()+
  '</dl>';
  h=grp('تقرير متابعة السكر','',h,false);
  h+=grp('مؤشر التحكم في السكر','',controlPanel(E),false);
  var _cr=carbReportHTML(E,r); if(_cr)h+=grp('الكارب اليومي','',_cr,false);
  if(settings.carbMode){
    h+=(fd.tr!=null?grp('جرعة ترسيبا','','<dl class="rsum"><div><dt>ترسيبا</dt><dd>'+dz(fd.tr)+'</dd></div></dl>',false):'');
  } else h+=grp('الجرعات الثابتة','',dosesH,false);
  h+='<div class="printonly">'+grp('بيانات أساسية','',infoH,false)+'</div>';
  if(!RO)h+=grp('أماكن الحقن','',siteMapHTML(E),false);
  var inj=E.filter(function(e){return e.apidra>0||e.tresiba>0});
  var sd={}; E.forEach(function(e){if(e.supp&&e.supp.length)sd[lk(e.d)]=1});
  h+='<details class="acc"><summary>الرسومات والتحليل</summary><div class="accb">'+dashCharts(E,r)+patternsHTML(E)+(RO?'':doctorNotes(E));
  h+='<div class="printonly"><h3>متوسط القراءات حسب وقت القياس</h3><div class="tw"><table><thead><tr><th>وقت القياس</th><th>العدد</th><th>المتوسط</th><th>أقل</th><th>أعلى</th></tr></thead><tbody>';
  SLOTS.forEach(function(s){
    var v=G.filter(function(e){return e.slot===s[0]}).map(function(e){return e.glucose});
    if(!v.length)return;
    h+='<tr><td>'+s[1]+'</td><td>'+v.length+'</td><td>'+Math.round(v.reduce(function(a,b){return a+b},0)/v.length)+'</td><td>'+Math.min.apply(null,v)+'</td><td>'+Math.max.apply(null,v)+'</td></tr>';
  });
  h+='</tbody></table></div></div>';
  h+='</div></details>';
  var SHOW_DAYS=false;
  if(SHOW_DAYS){
  h+='<h3>التفاصيل يومًا بيوم</h3>';
  var byDay={}, dOrd=[];
  E.slice().sort(dayOrder).forEach(function(e){var k=lk(e.d); if(!byDay[k]){byDay[k]=[]; dOrd.push(k)} byDay[k].push(e)});
  var weeks=[]; for(var wi=0;wi<dOrd.length;wi+=7)weeks.push(dOrd.slice(wi,wi+7));
  h+='<div class="wkbar"><button type="button" class="link" data-wk="open">فتح الكل</button> · <button type="button" class="link" data-wk="close">قفل الكل</button></div>';
  weeks.forEach(function(ws,wn){
    var all=[]; ws.forEach(function(k){all=all.concat(byDay[k])});
    var gl=all.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose});
    var gE=all.filter(function(e){return e.glucose!=null});
    var lo=gE.filter(function(e){return status(e.glucose,e.slot)[0]==='low'}).length, hi=gE.filter(function(e){return status(e.glucose,e.slot)[0]==='high'}).length;
    var rng=ws.length>1?dayLong(byDay[ws[0]][0].d)+' إلى '+dayLong(byDay[ws[ws.length-1]][0].d):dayLong(byDay[ws[0]][0].d);
    h+='<details class="wk"'+(wn===weeks.length-1?' open':'')+'><summary><b>'+rng+'</b><span class="wks">متوسط '+(gl.length?Math.round(gl.reduce(function(x,y){return x+y},0)/gl.length):'—')+' · واطي '+lo+' · عالي '+hi+'</span></summary>';
    ws.forEach(function(k){
      var G2=byDay[k];
      h+='<div class="daybox"><div class="dayh">'+dlog(G2[0].d)+'</div><div class="tw"><table class="dtab"><thead><tr><th>الوقت</th><th>السكر</th><th>أبيدرا</th><th>ترسيبا</th></tr></thead><tbody>';
      G2.forEach(function(e){
        var st=e.glucose!=null?status(e.glucose,e.slot)[0]:'', mark=st==='low'?' ↓':st==='high'?' ↑':'';
        var extra=[mealText(e),e.corr&&e.apidra>0?'جرعة تصحيح (دون طعام)':'',e.ketT?ketText(e):'',e.note||''].filter(Boolean).join(' · ');
        h+='<tr><td>'+timeStr(e.d)+' <small>'+esc(slotLbl(e))+'</small></td><td class="'+st+'">'+(e.glucose!=null?fmt(e.glucose)+mark:'')+'</td><td>'+(e.apidra>0?fmt(e.apidra)+'<small class="dtm">'+timeStr(e.d)+'</small>':'')+'</td><td>'+(e.tresiba>0?fmt(e.tresiba)+'<small class="dtm">'+(e.tresibaTime?hm(e.tresibaTime):timeStr(e.d))+'</small>':'')+'</td></tr>'+(extra?'<tr class="xr"><td colspan="4">'+esc(extra)+'</td></tr>':'');
      });
      h+='</tbody></table></div></div>';
    });
    h+='</details>';
  });
  }
  var _sy=window.scrollY||document.documentElement.scrollTop||0, _mh=el.offsetHeight; if(_mh>0)el.style.minHeight=_mh+'px';
  var _op={}; [].forEach.call(el.querySelectorAll('details'),function(d){var sm=d.querySelector(':scope>summary'); if(sm){var k=sm.textContent.trim(); if(k)_op[k]=d.open}});
  el.innerHTML=h; el.hidden=false; try{mergeAcc(el,['الجرعات الثابتة','جرعة ترسيبا','أماكن الحقن'],'الجرعات والحقن'); mergeAcc(el,['مؤشر التحكم في السكر','الرسومات والتحليل'],'التحكم والتحليل')}catch(_){} try{[].forEach.call(el.querySelectorAll('details'),function(d){var sm=d.querySelector(':scope>summary'); if(!sm)return; var k=sm.textContent.trim(); if(k in _op)d.open=_op[k]})}catch(_){} try{msRefresh('report')}catch(_){} try{window.scrollTo(0,_sy); requestAnimationFrame(function(){window.scrollTo(0,_sy); el.style.minHeight=''})}catch(_){} return true;
}

/* ---------- settings ---------- */
var SET_FIELDS=[['slow','low',40,120,true],['shigh','high',120,400,true],['sfastlow','fastLow',40,120,true],['sfasthigh','fastHigh',100,300,true],['splan','plan',0.5,100],['sfixbf','fixBf',0.5,100],['sstocka','stockA',0,50],['sstockt','stockT',0,50],['sstockd','stockDays',1,60],['sfixln','fixLn',0.5,100],['sfixdn','fixDn',0.5,100],['sstripn','stripN',1,500],['sneedn','needleN',1,1000],['sicr','icr',1,150],['sicrbf','icrBf',1,150],['sicrln','icrLn',1,150],['sicrdn','icrDn',1,150],['sisf','isf',5,400],['starget','target',70,200],['smax','maxd',0.5,50],['a1cv','a1cVal',3,20],['sketh','ketHigh',180,500],['skethr','ketHours',1,8],['swt','wt',20,250],['sht','ht',100,230],['sbps','bps',60,230],['sbpd','bpd',30,150]];
function renderChecks(){
  var w=$('#ckwrap'); if(!w)return;
  w.innerHTML=checksList().map(function(c,i){return '<div class="ckrow"><input type="text" data-ck="n" placeholder="اسم الفحص" value="'+esc(c.n)+'"><div class="field"><label>آخر مرة</label><input type="date" data-ck="d" value="'+esc(c.d||'')+'"></div><div class="field"><label>كل كام شهر</label><input type="text" inputmode="numeric" data-ck="m" value="'+esc(String(c.m))+'"></div><button type="button" class="link" data-ckdel="'+i+'">حذف</button></div>'}).join('');
}
function readChecks(){
  var rows=document.querySelectorAll('#ckwrap .ckrow'), out=[], bad=false;
  [].forEach.call(rows,function(r){
    var n=r.querySelector('[data-ck=n]').value.trim(), d=r.querySelector('[data-ck=d]').value||null, mv=num(r.querySelector('[data-ck=m]').value);
    if(!n&&!d)return;
    if(!n||mv==null||isNaN(mv)||mv<1||mv>60||Math.floor(mv)!==mv){bad=true; return}
    out.push({n:n,d:d,m:mv});
  });
  return bad?null:out;
}
function syncSettingsInputs(){
  if(setDirty)return;
  var a=document.activeElement; if($('#a1cd')!==a)$('#a1cd').value=settings.a1cDate||''; if($('#bodyd')!==a)$('#bodyd').value=settings.bodyDate||''; if($('#sbirth')!==a)$('#sbirth').value=settings.birth||''; $('#scgm').checked=!!settings.cgm; if($('#ssensor')&&$('#ssensor')!==a)$('#ssensor').value=settings.sensorStart||''; try{cgmStat()}catch(_){} paintDoseMode(!!settings.carbMode); $('#ssuppo').checked=!!settings.suppOmega; $('#ssuppv').checked=!!settings.suppVit; if($('#somegat')!==a)$('#somegat').value=settings.omegaAt||''; if($('#svitat')!==a)$('#svitat').value=settings.vitAt||''; if($('#spena')!==a)$('#spena').value=settings.penAStart||''; if($('#spent')!==a)$('#spent').value=settings.penTStart||''; penLeftTxt(); stockTxt(); $('#sage').textContent=ageTxt()||'—'; if($('#vlast')!==a)$('#vlast').value=settings.visitLast||''; if($('#vnext')!==a)$('#vnext').value=settings.visitNext||''; if($('#vnote')!==a)$('#vnote').value=settings.visitNote||'';
  if($('#sketexp')!==a)$('#sketexp').value=settings.ketExp||''; if($('#sstripd')!==a)$('#sstripd').value=dtv(settings.stripStart); if($('#sneedd')!==a)$('#sneedd').value=dtv(settings.needleStart);
  renderStrips();
  if(!a||!a.closest||!a.closest('#ckwrap'))renderChecks();
  SET_FIELDS.forEach(function(f){var el=$('#'+f[0]); if(el!==a)el.value=settings[f[1]]==null?'':settings[f[1]]});
  var sc=settings.scale||[];
  for(var i=0;i<5;i++){
    var r=sc[i]||{};
    [['a',r.a],['b',r.b],['u',r.u]].forEach(function(p){var el=document.querySelector('[data-sc="'+i+p[0]+'"]'); if(el&&el!==a)el.value=p[1]==null?'':p[1]});
  }
}
function readSettings(){
  var out={}, bad=false, incomplete=false;
  SET_FIELDS.forEach(function(f){
    var v=num($('#'+f[0]).value);
    if(isNaN(v)||(v==null&&f[4])||(v!=null&&(v<f[2]||v>f[3])))bad=true;
    out[f[1]]=v;
  });
  if(out.low>=out.high)bad=true;
  if(out.bps!=null&&out.bpd!=null&&out.bps<=out.bpd)bad=true;
  out.bodyDate=$('#bodyd').value||null; out.birth=$('#sbirth').value||null; out.penAStart=$('#spena').value||null; out.penTStart=$('#spent').value||null; out.cgm=!!$('#scgm').checked; out.sensorStart=$('#ssensor').value||null; out.carbMode=!!$('#scarb').checked; out.suppOmega=!!$('#ssuppo').checked; out.suppVit=!!$('#ssuppv').checked; out.omegaAt=$('#somegat').value||null; out.vitAt=$('#svitat').value||null; out.visitLast=$('#vlast').value||null; out.visitNext=$('#vnext').value||null; out.visitNote=($('#vnote').value.trim()||null);
  out.a1cDate=$('#a1cd').value||null; out.ketExp=$('#sketexp').value||null; out.stripStart=$('#sstripd').value||null; out.needleStart=$('#sneedd').value||null;
  var cks=readChecks(); if(cks===null)bad=true; else out.checks=cks;
  var scale=[];
  for(var i=0;i<5;i++){
    var a=num(document.querySelector('[data-sc="'+i+'a"]').value), b=num(document.querySelector('[data-sc="'+i+'b"]').value), u=num(document.querySelector('[data-sc="'+i+'u"]').value);
    if(a==null&&b==null&&u==null)continue;
    if(a==null||b==null||u==null){incomplete=true; continue}
    if(isNaN(a)||isNaN(b)||isNaN(u)||a<40||b>600||a>b||u<0||u>20){bad=true; continue}
    scale.push({a:a,b:b,u:u});
  }
  scale.sort(function(x,y){return x.a-y.a});
  out.scale=scale;
  if(incomplete&&!bad)return 'wait';
  return bad?null:out;
}
var setDirty=false;
function markDirty(v){setDirty=v; updateSaveBar()}
function updateSaveBar(){var b=$('#savebar'); if(!b)return; b.hidden=!(setDirty&&authed&&(tab==='set'||tab==='report')); document.body.classList.toggle('hasSave',!b.hidden)}
/* ====== blood pressure: reference classification + log (informational, not a diagnosis) ====== */
function bpClass(sy,di){
  if(!(sy>0&&di>0))return null;
  if(sy<90||di<60)return {t:'منخفض',c:'lo'};
  if(sy>=140||di>=90)return {t:'مرتفع',c:'hi'};
  if(sy>=130||di>=80)return {t:'مرتفع قليلًا',c:'mid'};
  if(sy>=120)return {t:'أعلى قليلًا من الطبيعي',c:'mid'};
  return {t:'طبيعي',c:'ok'};
}
function bpLive(){
  var el=$('#bpst'); if(!el)return;
  var sy=num($('#sbps').value), di=num($('#sbpd').value), k=(sy&&di&&sy>di)?bpClass(sy,di):null;
  el.className='bpst'+(k?' '+k.c:''); el.innerHTML=k?(k.t+' <small>· تصنيف إرشادي للمراهقين، والقرار للطبيب</small>'):'';
}
function bpPaint(){
  bpLive();
  var ul=$('#bpl'); if(!ul)return;
  var L=(settings.bpLog||[]).slice(-5).reverse();
  ul.innerHTML=L.map(function(r){var k=bpClass(r.s,r.d), d=new Date(r.t); return '<li><span><b>'+r.s+'/'+r.d+'</b> <small>'+dayFull(d)+'</small></span><span class="bpst '+(k?k.c:'')+'" style="margin:0;min-height:0;font-size:14px">'+(k?k.t:'')+'</span></li>'}).join('');
}
['sbps','sbpd'].forEach(function(i){$('#'+i).addEventListener('input',bpLive)});
function onSetChange(){
  if(mode==='cloud'&&!settingsLoaded){refresh(); return}
  var s=readSettings();
  if(s==='wait')return;
  if(!s){toast('راجع الأرقام في الإعدادات: في رقم خارج المسموح'); return}
  var at={supps:settings.supps||null,bpLog:settings.bpLog||[],myFoods:settings.myFoods||[],mealBF:settings.mealBF===true,mealNo:settings.mealNo||[],foodOv:settings.foodOv||{},meals:settings.meals||[],medGot:settings.medGot||null,stockAtA:settings.stockAtA||null,stockAtT:settings.stockAtT||null,tresAm:settings.tresAm===true,careSeen:settings.careSeen||[],careDis:settings.careDis||{}}, nowL=toLocalInput(new Date()); if((s.stockA||null)!==(settings.stockA||null)||(s.stockA>0&&!at.stockAtA))at.stockAtA=s.stockA>0?nowL:null; if((s.stockT||null)!==(settings.stockT||null)||(s.stockT>0&&!at.stockAtT))at.stockAtT=s.stockT>0?nowL:null;
  if(s.bps>0&&s.bpd>0&&(s.bps!==settings.bps||s.bpd!==settings.bpd)){var bdt=s.bodyDate?new Date(s.bodyDate+'T12:00:00'):null; if(!bdt||isNaN(bdt)||bdt>new Date())bdt=new Date(); at.bpLog=(at.bpLog||[]).concat([{t:bdt.toISOString(),s:Math.round(s.bps),d:Math.round(s.bpd)}]).slice(-60); var bk=bpClass(s.bps,s.bpd); setTimeout(function(){toast('سُجّل الضغط '+Math.round(s.bps)+'/'+Math.round(s.bpd)+(bk?' · '+bk.t:''))},1200)}
  settings=Object.assign({},DEFAULTS,at,s); persistSettings(); markDirty(false); render(); toast('حُفظت الإعدادات'); try{bpPaint()}catch(_){} try{mmRender(); nwMine()}catch(_){}
}
$('#stripnew').addEventListener('click',async function(){
  if(settings.stripStart&&!(await askC('هل تبدأ علبة شرائط جديدة من اليوم؟ سيبدأ العداد من صفر.','نعم، ابدأ','إلغاء')))return;
  var n=num($('#sstripn').value); $('#sstripn').value=n>0?String(n):'50'; $('#sstripd').value=toLocalInput(new Date());
  onSetChange();
});
$('#needlenew').addEventListener('click',async function(){
  if(settings.needleStart&&!(await askC('هل تبدأ علبة أسنان جديدة من اليوم؟ سيبدأ العداد من صفر.','نعم، ابدأ','إلغاء')))return;
  var n=num($('#sneedn').value); $('#sneedn').value=n>0?String(n):'100'; $('#sneedd').value=toLocalInput(new Date());
  onSetChange();
});
function paintDoseMode(c){
  $('#scarb').checked=c;
  [].forEach.call(document.querySelectorAll('#set .carbonly'),function(x){x.hidden=!c});
  [].forEach.call(document.querySelectorAll('#set .fixonly'),function(x){x.hidden=c});
  [].forEach.call(document.querySelectorAll('#dosemode button'),function(b){b.setAttribute('aria-pressed',String((b.dataset.dm==='carb')===c))});
  $('#carbhint').textContent=c?'الأبيدرا المقترحة تُحسب من كارب الوجبة والنسبة التي حدّدها الطبيب.':'الأبيدرا المقترحة هي الجرعة الثابتة التي حدّدها الطبيب لكل وجبة.';
}
$('#dosemode').addEventListener('click',function(e){var b=e.target.closest('button[data-dm]'); if(!b)return; paintDoseMode(b.dataset.dm==='carb'); $('#scarb').dispatchEvent(new Event('change',{bubbles:true}))});
['#set','#medcard'].forEach(function(q){['change','input'].forEach(function(ev){$(q).addEventListener(ev,function(e){var t=e.target; if(!t||t.type==='file'||(t.closest&&(t.closest('.acct')||t.closest('#secbox')||t.closest('#suppmgr')||t.id==='scgm'||t.id==='pushsw'||t.id==='sndsw')))return; markDirty(true)})})});
$('#savebtn').addEventListener('click',onSetChange);
$('#qicrsave').addEventListener('click',function(){
  var v=num($('#qicr').value);
  if(v==null||isNaN(v)||v<1||v>150){toast('اكتب رقم صحيح (من 1 إلى 150)'); return}
  settings=Object.assign({},settings,{icr:v}); persistSettings(); $('#qicr').value=''; syncSettingsInputs(); render(); toast('حُفظت النسبة');
});

/* ---------- report: info, control indicator, charts, patterns ---------- */
var BAND=[['vh','أعلى من 250','#A85A00'],['hi','181–250','#E0A030'],['ok','70–180','#1E7F47'],['lo','54–69','#C2412F'],['vl','أقل من 54','#7A1712']];
var WD=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
function avgOf(a){return a.reduce(function(x,y){return x+y},0)/a.length}
function addMonthsISO(iso,m){var d=new Date(iso+'T12:00:00'); d.setMonth(d.getMonth()+m); return d}
function glStats(E){
  var v=E.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose}), n=v.length; if(!n)return null;
  var mean=avgOf(v), sd=Math.sqrt(v.reduce(function(a,b){return a+(b-mean)*(b-mean)},0)/n);
  var c={vl:0,lo:0,ok:0,hi:0,vh:0};
  v.forEach(function(x){c[x<54?'vl':x<70?'lo':x<=180?'ok':x<=250?'hi':'vh']++});
  return {n:n,mean:mean,sd:sd,cv:mean?sd/mean*100:0,gmi:3.31+0.02392*mean,c:c};
}
function reportInfo(){
  var s=settings, t=[], now=Date.now();
  if(ageTxt())t.push(['السن',ageTxt()]);
  if(s.wt)t.push(['الوزن',fmt(s.wt)+' <small>كجم</small>']);
  if(s.ht)t.push(['الطول',fmt(s.ht)+' <small>سم</small>']);
  if(s.wt&&s.ht)t.push(['مؤشر كتلة الجسم',fmt(r1(s.wt/Math.pow(s.ht/100,2)))+' <small>BMI</small>']);
  if(s.bps&&s.bpd){var bk=bpClass(s.bps,s.bpd); t.push(['ضغط الدم',s.bps+'/'+s.bpd+' <small>mmHg</small>'+(bk?' <small>· '+bk.t+'</small>':'')])}
  var h='<h3>بيانات أساسية</h3>';
  if(t.length)h+='<dl class="rsum">'+t.map(function(x){return '<div><dt>'+x[0]+'</dt><dd>'+x[1]+'</dd></div>'}).join('')+'</dl>'+(s.bodyDate?'<p class="cap">تاريخ القياس: '+dayFull(new Date(s.bodyDate+'T12:00:00'))+(s.wt&&s.ht?'. يُقيَّم مؤشر الكتلة للمراهقين بمنحنيات النمو عند الطبيب.':'')+'</p>':'');
  else h+='<p class="cap">بيانات الجسم: لم تُسجَّل بعد.</p>';
  var vl=s.visitLast?new Date(s.visitLast):null, vn=s.visitNext?new Date(s.visitNext):null;
  if(vl||vn||s.visitNote){
    h+='<h3>زيارة الطبيب</h3><dl class="rsum">'+(vl?'<div><dt>آخر زيارة</dt><dd><small>'+dayFull(vl)+' · '+timeStr(vl)+'</small></dd></div>':'')+(vn?'<div><dt>الزيارة القادمة</dt><dd><small>'+dayFull(vn)+' · '+timeStr(vn)+(vn<now?' <span class="st-late">(فات ميعادها)</span>':'')+'</small></dd></div>':'')+'</dl>'+(s.visitNote?'<p class="cap">ملاحظات الطبيب: '+esc(s.visitNote)+'</p>':'');
  }
  var a=s.a1cDate?new Date(s.a1cDate+'T12:00:00'):null, nx=a?addMonthsISO(s.a1cDate,3):null;
  h+='<dl class="rsum"><div><dt>آخر تحليل تراكمي (HbA1c)</dt><dd>'+(s.a1cVal?fmt(s.a1cVal)+' <small>%</small>':(a?'—':'غير مسجل'))+(a?' <small>بتاريخ '+dayFull(a)+'</small>':'')+'</dd></div>'+
    (nx?'<div><dt>الموعد التقريبي القادم</dt><dd><small>'+dayFull(nx)+(nx<now?' <span class="st-late">(فات موعده)</span>':'')+'</small></dd></div>':'')+'</dl>';
  var C=checksList().filter(function(c){return c.n});
  if(C.length){
    h+='<div class="tw"><table><thead><tr><th>الفحص</th><th>آخر مرة</th><th>الموعد القادم</th><th>الحالة</th></tr></thead><tbody>'+C.map(function(c){
      var n=c.d?addMonthsISO(c.d,c.m):null, st=!c.d?'لم يُسجَّل':n<now?'<span class="st-late">متأخر</span>':(n-now<30*DAY?'<span class="st-soon">اقترب موعده</span>':'تمام');
      return '<tr><td>'+esc(c.n)+'</td><td>'+(c.d?dayFull(new Date(c.d+'T12:00:00')):'—')+'</td><td>'+(n?dayFull(n):'—')+'</td><td>'+st+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  }
  return h;
}
function tirTiles(S){
  var n=S.n, p=function(k){return S.c[k]/n*100}, f=function(x){var v=Math.round(x*10)/10; return fmt(v)+'%'};
  var G='#1E7F47', O='#B7650A', R='#C2412F', tir=p('ok'), tbr=p('lo')+p('vl'), tar=p('hi')+p('vh');
  var T=[['TIR','بين 70 و180',tir,tir>=70?G:tir>=50?O:R,'الهدف الدولي: أكثر من 70%'],['TBR','أقل من 70',tbr,tbr<4?G:tbr<8?O:R,'الهدف الدولي: أقل من 4%'],['TAR','أعلى من 180',tar,tar<25?G:tar<40?O:R,'الهدف الدولي: أقل من 25%']];
  return '<div class="tirt">'+T.map(function(t){return '<div style="--tc:'+t[3]+'"><em>'+t[0]+'</em><b>'+f(t[2])+'</b><span>'+t[1]+'</span><small>'+t[4]+'</small></div>'}).join('')+'</div>';
}
function controlPanel(E){
  var S=glStats(E); if(!S)return '';
  var n=S.n, pc=function(k){return S.c[k]/n*100}, r1p=function(x){return fmt(Math.round(x*10)/10)+'%'};
  var tir=pc('ok'), below=pc('vl')+pc('lo'), vlow=pc('vl');
  var goals=[['الوقت في المعدل (70–180)','المستهدف: أكثر من 70%',tir>=70,r1p(tir)],['الوقت تحت 70','المستهدف: أقل من 4%',below<4,r1p(below)],['الوقت تحت 54','المستهدف: أقل من 1%',vlow<1,r1p(vlow)],['تذبذب القراءات (CV)','المستهدف: 36% أو أقل',S.cv<=36,Math.round(S.cv)+'%']];
  var met=goals.filter(function(g){return g[2]}).length;
  var h='<div class="dcard"><h3 class="dupt" style="margin-top:0">مؤشر التحكم في السكر</h3>'+tirTiles(S)+'<div class="ctl"><div class="ctl-n"><b>'+met+' من 4</b><span>أهداف متحققة</span></div><ul class="goals">'+
    goals.map(function(g){return '<li><span>'+g[0]+': <b>'+g[3]+'</b> <small style="color:var(--r-muted)">'+g[1]+'</small></span><span class="tag '+(g[2]?'y':'n')+'">'+(g[2]?'متحقق':'لم يتحقق بعد')+'</span></li>'}).join('')+'</ul></div>';
  h+='<div class="tirbar" role="img" aria-label="توزيع القراءات حسب المدى">'+BAND.map(function(b){var p=pc(b[0]); return p>0?'<span style="flex:'+p+';background:'+b[2]+'"></span>':''}).join('')+'</div>';
  h+='<ul class="tirleg">'+BAND.map(function(b){return '<li><i style="background:'+b[2]+'"></i>'+b[1]+': <b>'+Math.round(pc(b[0]))+'%</b> <small style="color:var(--r-muted)">('+S.c[b[0]]+')</small></li>'}).join('')+'</ul>';
  h+='<dl class="kpis"><div><dt>GMI تقريبي</dt><dd>'+fmt(r1(S.gmi))+' <small>%</small></dd></div><div><dt>CV</dt><dd>'+Math.round(S.cv)+' <small>%</small></dd></div></dl>';
  h+='<p class="cap">هذه الأهداف هي المعايير الدولية للمقارنة، والطبيب هو من يحدد الهدف المناسب ليوسف. الحساب من قراءات الإصبع لا من حساس مستمر، فالنسب و GMI تقريبية'+(n<14?'، والقراءات قليلة ('+n+') فالمؤشر غير دقيق':'')+'.</p></div>';
  return h;
}
function topRound(x,y,w,h,r){r=Math.min(r,w/2,h); return 'M'+x+','+(y+h)+'V'+(y+r)+'Q'+x+','+y+' '+(x+r)+','+y+'H'+(x+w-r)+'Q'+(x+w)+','+y+' '+(x+w)+','+(y+r)+'V'+(y+h)+'Z'}
function leftRound(x,y,w,h,r){r=Math.min(r,w,h/2); return 'M'+(x+w)+','+y+'H'+(x+r)+'Q'+x+','+y+' '+x+','+(y+r)+'V'+(y+h-r)+'Q'+x+','+(y+h)+' '+(x+r)+','+(y+h)+'H'+(x+w)+'Z'}
function hbarSVG(rows,label){
  var mx=Math.max.apply(null,rows.map(function(r){return r.v}).concat([settings.high]))*1.12;
  var W=360,rh=28,pl=30,pr=108,H=rows.length*rh+8, base=W-pr, aw=base-pl;
  function L(v){return Math.min(v,mx)/mx*aw}
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" style="direction:ltr" aria-label="'+esc(label)+'">';
  s+='<rect x="'+(base-L(settings.high))+'" y="2" width="'+(L(settings.high)-L(settings.low))+'" height="'+(H-4)+'" fill="#1E7F47" fill-opacity=".12"/>';
  s+='<line x1="'+base+'" y1="2" x2="'+base+'" y2="'+(H-2)+'" stroke="#cfd8dd"/>';
  rows.forEach(function(r,i){
    var y=4+i*rh, w=Math.max(3,L(r.v));
    s+='<path class="cb ch" style="animation-delay:'+Math.min(i,12)*40+'ms" d="'+leftRound(base-w,y+5,w,14,4)+'" fill="#4F6F8F"><title>'+esc(r.l)+': '+Math.round(r.v)+' ('+r.n+' قراءة)</title></path>';
    s+='<text x="'+(base-w-5)+'" y="'+(y+16)+'" text-anchor="end" font-size="11" font-weight="600" fill="#111">'+Math.round(r.v)+'</text>';
    s+='<text x="'+(W-4)+'" y="'+(y+16)+'" text-anchor="end" font-size="11" fill="#111">'+esc(r.l)+' ('+r.n+')</text>';
  });
  return s+'</svg>';
}
function insulinSVG(E,r){
  var days=r.days, tot=[], mx=0;
  for(var k=0;k<days;k++)tot.push(0);
  E.forEach(function(e){if(!(e.apidra>0))return; var k=Math.floor((e.d.getTime()-r.from)/DAY); if(k>=0&&k<days){tot[k]+=e.apidra}});
  tot.forEach(function(v){if(v>mx)mx=v}); if(!mx)return '';
  var top=Math.ceil(mx*1.15), W=360,H=170,pl=30,pr=8,pt=16,pb=24, aw=W-pl-pr, ah=H-pt-pb, slot=aw/days, bw=Math.max(2,Math.min(18,slot-2));
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" style="direction:ltr" aria-label="أبيدرا يوميًا">';
  [0,top].forEach(function(v){var y=pt+ah-v/top*ah; s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" stroke="#cfd8dd"/><text x="'+(pl-4)+'" y="'+(y+3.5)+'" text-anchor="end" font-size="10" fill="#55656f">'+v+'</text>'});
  var step=days<=14?1:Math.ceil(days/8);
  tot.forEach(function(v,k){
    var cx=pl+slot*(k+0.5), h=v/top*ah, d=new Date(r.from+k*DAY+DAY/2);
    if(v>0){s+='<path class="cb cv" style="animation-delay:'+Math.min(k,30)*22+'ms" d="'+topRound(cx-bw/2,pt+ah-h,bw,h,4)+'" fill="#4F6F8F"><title>'+dayLong(d)+': '+fmt(r1(v))+' وحدة</title></path>'; if(days<=14)s+='<text x="'+cx+'" y="'+(pt+ah-h-4)+'" text-anchor="middle" font-size="10" font-weight="600" fill="#111">'+fmt(r1(v))+'</text>'}
    if(k%step===0)s+='<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="#55656f">'+d.getDate()+'/'+(d.getMonth()+1)+'</text>';
  });
  return s+'</svg>';
}
function curveSVG(E,r){
  var end=r.from+r.days*DAY, span=end-r.from;
  var P=E.filter(function(e){var t=e.d.getTime(); return e.glucose!=null&&t>=r.from&&t<end}).sort(function(a,b){return a.d-b.d});
  if(P.length<1)return null;
  var vals=P.map(function(p){return p.glucose}), hi=settings.high, lo=settings.low;
  var yMin=Math.max(0,Math.min(50,Math.floor((Math.min.apply(null,vals)-10)/50)*50));
  var yMax=Math.max(hi+50,Math.ceil((Math.max.apply(null,vals)+10)/50)*50);
  var W=360,H=250,pl=34,pr=4,pt=10,pb=26;
  function X(t){return pl+(t-r.from)/span*(W-pl-pr)}
  function Y(v){return pt+(yMax-v)/(yMax-yMin)*(H-pt-pb)}
  var s='<svg class="curve" viewBox="0 0 '+W+' '+H+'" role="img" style="direction:ltr" aria-label="منحنى السكر في الفترة">';
  s+='<rect x="'+pl+'" y="'+Y(hi)+'" width="'+(W-pl-pr)+'" height="'+(Y(lo)-Y(hi))+'" fill="var(--ok)" fill-opacity=".16"/>';
  for(var v=Math.ceil(yMin/50)*50;v<=yMax;v+=50){
    s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--line)" stroke-opacity=".4" stroke-width="1"/>'+(v===FAST_RNG.hi?'':'<text x="'+(pl-6)+'" y="'+(Y(v)+3.5)+'" text-anchor="end" font-size="10" fill="var(--muted)">'+v+'</text>');
  }
  s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(hi)+'" y2="'+Y(hi)+'" style="stroke:#E0A030" stroke-width="1.4" stroke-dasharray="4 3"/>';
  s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(lo)+'" y2="'+Y(lo)+'" style="stroke:#D9534F" stroke-width="1.4" stroke-dasharray="4 3"/>';
  if(FAST_RNG.hi>yMin&&FAST_RNG.hi<yMax){
    s+='<line class="fsline" x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(FAST_RNG.hi)+'" y2="'+Y(FAST_RNG.hi)+'" stroke-width="1.1" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>';
    s+='<text class="fsl" x="'+(pl-6)+'" y="'+(Y(FAST_RNG.hi)+3.5)+'" text-anchor="end" font-size="10">'+FAST_RNG.hi+'</text>';
  }
  var nD=r.days, ls=nD<=7?1:Math.ceil(nD/8);
  for(var k=0;k<nD;k+=ls){var mid=r.from+k*DAY+DAY/2, dd=new Date(mid), lab=nD<=7?WD[dd.getDay()]:(dd.getDate()+'/'+(dd.getMonth()+1));
    s+='<line x1="'+X(r.from+k*DAY)+'" x2="'+X(r.from+k*DAY)+'" y1="'+(H-pb)+'" y2="'+(H-pb+4)+'" stroke="var(--muted)" stroke-opacity=".6"/><text x="'+X(mid)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="var(--muted)">'+lab+'</text>'}
  /* smooth line (monotone cubic); a gap of more than 14 h starts a new segment */
  var segs=[], cur=[]; P.forEach(function(p,i){ if(i&&p.d-P[i-1].d>14*36e5){segs.push(cur); cur=[]} cur.push([X(p.d.getTime()),Y(p.glucose)]) }); segs.push(cur);
  segs.forEach(function(sg){
    if(sg.length<2)return;
    var n=sg.length, dx=[], m=[], t=[]; for(var i=0;i<n-1;i++){dx[i]=sg[i+1][0]-sg[i][0]; m[i]=(sg[i+1][1]-sg[i][1])/(dx[i]||1)}
    t[0]=m[0]; t[n-1]=m[n-2]; for(i=1;i<n-1;i++){t[i]=m[i-1]*m[i]<=0?0:(m[i-1]+m[i])/2}
    var d='M'+sg[0][0].toFixed(1)+','+sg[0][1].toFixed(1);
    for(i=0;i<n-1;i++){var h=dx[i]/3; d+=' C'+(sg[i][0]+h).toFixed(1)+','+(sg[i][1]+t[i]*h).toFixed(1)+' '+(sg[i+1][0]-h).toFixed(1)+','+(sg[i+1][1]-t[i+1]*h).toFixed(1)+' '+sg[i+1][0].toFixed(1)+','+sg[i+1][1].toFixed(1)}
    s+='<path d="'+d+'" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  });
  P.forEach(function(p,i){ s+='<circle cx="'+X(p.d.getTime()).toFixed(1)+'" cy="'+Y(p.glucose).toFixed(1)+'" r="'+(P.length>60?1.8:3)+'" fill="var(--ink)" stroke="var(--surface)" stroke-width="1"><title>'+p.glucose+' mg/dL · '+dayLong(p.d)+' '+timeStr(p.d)+'</title></circle>'});
  return s+'</svg>';
}

function entCarb(e){var c=e.carbs>0?e.carbs:((e.meal&&e.meal.length)?mealCarbs(e.meal):0); return c>0?c:0}
function mealGrp(sl){var m=/^(bf|ln|dn)_/.exec(String(sl||'')); return m?m[1]:'ot'}
var MG_L={bf:'الفطار',ln:'الغداء',dn:'العشاء',ot:'سناك / أخرى'};
function carbAnalysis(E,r){
  var days={}, mg={bf:{},ln:{},dn:{},ot:{}}; Object.keys(mg).forEach(function(k){mg[k]={n:0,c:0,a:0,cr:0,ar:0,nr:0,af:[]}});
  E.forEach(function(e){var k=lk(e.d), d=days[k]||(days[k]={k:k,d:e.d,c:0,a:0,cr:0,ar:0,g:[],nm:0}); var c=entCarb(e), a=e.apidra>0?e.apidra:0;
    if(c>0){d.c+=c; d.nm++} d.a+=a; if(c>0&&a>0){d.cr+=c; d.ar+=a} if(e.glucose!=null)d.g.push(e.glucose);
    var gk=mealGrp(e.slot); if(c>0){var m=mg[gk]; m.n++; m.c+=c; m.a+=a; if(a>0){m.cr+=c; m.ar+=a; m.nr++}}
    if(/_after$/.test(String(e.slot||''))&&e.glucose!=null)mg[gk].af.push(e.glucose)});
  var L=Object.keys(days).sort().map(function(k){return days[k]}), cd=L.filter(function(d){return d.c>0});
  var tc=cd.reduce(function(s,d){return s+d.c},0), ta=cd.reduce(function(s,d){return s+d.a},0), cr=L.reduce(function(s,d){return s+d.cr},0), ar=L.reduce(function(s,d){return s+d.ar},0);
  var mx=cd.reduce(function(b,d){return !b||d.c>b.c?d:b},null);
  return {days:L,cd:cd,avgC:cd.length?tc/cd.length:null,avgA:cd.length?ta/cd.length:null,ratio:ar>0?cr/ar:null,max:mx,mg:mg};
}
function carbDaySVG(E,r){
  var days=r.days, tot=[], mx=0, i; for(i=0;i<days;i++)tot.push(0);
  E.forEach(function(e){var c=entCarb(e); if(!(c>0))return; var k=Math.floor((e.d.getTime()-r.from)/DAY); if(k>=0&&k<days)tot[k]+=c});
  tot.forEach(function(v){if(v>mx)mx=v}); if(!mx)return '';
  var top=Math.ceil(mx*1.15/10)*10, W=360,H=170,pl=34,pr=8,pt=16,pb=24, aw=W-pl-pr, ah=H-pt-pb, slot=aw/days, bw=Math.max(2,Math.min(18,slot-2));
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" style="direction:ltr" aria-label="الكارب اليومي">';
  [0,top].forEach(function(v){var y=pt+ah-v/top*ah; s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" stroke="#cfd8dd"/><text x="'+(pl-4)+'" y="'+(y+3.5)+'" text-anchor="end" font-size="10" fill="#55656f">'+v+'</text>'});
  var step=days<=14?1:Math.ceil(days/8);
  tot.forEach(function(v,k){var cx=pl+slot*(k+0.5), h=v/top*ah, d=new Date(r.from+k*DAY+DAY/2);
    if(v>0){s+='<path class="cb cv" style="animation-delay:'+Math.min(k,30)*22+'ms" d="'+topRound(cx-bw/2,pt+ah-h,bw,h,4)+'" fill="#C58A2B"><title>'+dayLong(d)+': '+fmt(Math.round(v))+' جم كارب</title></path>'; if(days<=14)s+='<text x="'+cx+'" y="'+(pt+ah-h-4)+'" text-anchor="middle" font-size="10" font-weight="600" fill="#111">'+Math.round(v)+'</text>'}
    if(k%step===0)s+='<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="#55656f">'+d.getDate()+'/'+(d.getMonth()+1)+'</text>'});
  return s+'</svg>';
}
function carbMealBars(E){
  var A=carbAnalysis(E,{}), rows=['bf','ln','dn'].map(function(k){var m=A.mg[k]; return {l:MG_L[k],n:m.nr,v:m.ar>0?m.cr/m.ar:null,c:m.n?m.c/m.n:null,a:m.nr?m.ar/m.nr:null}}).filter(function(x){return x.v!=null});
  if(!rows.length)return '';
  var mx=Math.max.apply(null,rows.map(function(x){return x.v}).concat([settings.icr||0]))*1.15;
  var h='<div class="mbars">'; rows.forEach(function(x){h+='<div class="mbr"><span>'+x.l+' <small>('+x.n+')</small></span><div class="mbt"><u style="width:'+Math.max(4,x.v/mx*100)+'%"></u>'+(settings.icr?'<s style="inset-inline-start:'+Math.min(100,settings.icr/mx*100)+'%"></s>':'')+'</div><b>'+fmt(r1(x.v))+'</b></div>'}); h+='</div>';
  return h+'<p class="cap">كل شريط: عدد جرامات الكارب لكل وحدة أبيدرا فعليًا في الوجبات المسجَّلة بجرعة (الرقم بين القوسين عدد الوجبات)'+(settings.icr?'. الخط الرأسي هو المعامل المكتوب في الإعدادات (1:'+settings.icr+').':'.')+'</p>';
}

function icrCmp(E){
  var icrOf={bf:settings.icrBf,ln:settings.icrLn,dn:settings.icrDn}, out=[];
  ['bf','ln','dn'].forEach(function(k){var ic=icrOf[k]||settings.icr; if(!(ic>0))return;
    var L=E.filter(function(e){return mealGrp(e.slot)===k&&entCarb(e)>0&&e.apidra>0}); if(!L.length)return;
    var c=0,calc=0,tk=0; L.forEach(function(e){var cc=entCarb(e); c+=cc; calc+=cc/ic; tk+=e.apidra});
    out.push({k:k,l:MG_L[k],n:L.length,c:c/L.length,calc:calc/L.length,tk:tk/L.length,ic:ic})});
  return out;
}
function icrCmpHTML(E){
  var R=icrCmp(E); if(!R.length)return '';
  var mx=Math.max.apply(null,R.map(function(x){return Math.max(x.calc,x.tk)}))*1.1||1;
  var h='<h3>الجرعة بالمعامل مقابل المأخوذة</h3><div class="pbars">';
  R.forEach(function(x){h+='<div class="pbr"><span class="pbl">'+x.l+' <small>('+x.n+')</small></span><div class="pbt"><div><u class="a" style="width:'+Math.max(3,x.calc/mx*100)+'%"></u><b>'+fmt(r1(x.calc))+'</b></div><div><u class="b" style="width:'+Math.max(3,x.tk/mx*100)+'%"></u><b>'+fmt(r1(x.tk))+'</b></div></div></div>'});
  h+='</div><p class="cap pleg"><i class="a"></i>بمعامل الإعدادات &nbsp; <i class="b"></i>المأخوذة فعلًا (متوسط الوحدات لكل وجبة)</p>';
  h+='<div class="tw"><table><thead><tr><th>الوجبة</th><th>المعامل</th><th>الكارب</th><th>بالمعامل</th><th>المأخوذة</th><th>الفرق</th></tr></thead><tbody>';
  R.forEach(function(x){var d=x.tk-x.calc; h+='<tr><td>'+x.l+'</td><td>1:'+x.ic+'</td><td>'+Math.round(x.c)+'</td><td>'+fmt(r1(x.calc))+'</td><td>'+fmt(r1(x.tk))+'</td><td>'+(d>0?'+':'')+fmt(r1(d))+'</td></tr>'});
  return h+'</tbody></table></div>';
}
function carbReportHTML(E,r){
  var A=carbAnalysis(E,r); if(!A.cd.length)return '';
  var dz=function(v,u){return v!=null?fmt(r1(v))+' <small>'+u+'</small>':'—'};
  var _cs=carbDaySVG(E,r), _cm=carbMealBars(E);
  var h=(_cs?'<h3>الكارب اليومي (جم)</h3>'+_cs:'')+(_cm?'<h3>جم كارب لكل وحدة أبيدرا</h3>'+_cm:'')+icrCmpHTML(E)+'<dl class="rsum"><div><dt>متوسط الكارب يوميًا</dt><dd>'+dz(A.avgC,'جم')+'</dd></div><div><dt>أعلى يوم كارب</dt><dd>'+(A.max?fmt(Math.round(A.max.c))+' <small>جم</small>':'—')+'</dd></div><div><dt>متوسط أبيدرا يوميًا</dt><dd>'+dz(A.avgA,'وحدة')+'</dd></div><div><dt>جم كارب لكل وحدة</dt><dd>'+dz(A.ratio,'جم')+'</dd></div></dl>';
  if(settings.icr)h+='<p class="cap">المعامل المكتوب في الإعدادات: 1 وحدة لكل '+settings.icr+' جم. الرقم الفعلي أعلاه يعتمد على الجرعات المسجَّلة فقط.</p>';
  h+='<h3>حسب الوجبة</h3><div class="tw"><table><thead><tr><th>الوجبة</th><th>مرات</th><th>متوسط الكارب</th><th>متوسط أبيدرا</th><th>جم/وحدة</th><th>السكر بعدها</th></tr></thead><tbody>';
  ['bf','ln','dn','ot'].forEach(function(k){var m=A.mg[k]; if(!m.n)return;
    h+='<tr><td>'+MG_L[k]+'</td><td>'+m.n+'</td><td>'+Math.round(m.c/m.n)+'</td><td>'+(m.nr?fmt(r1(m.ar/m.nr)):'—')+'</td><td>'+(m.ar>0?fmt(r1(m.cr/m.ar)):'—')+'</td><td>'+(m.af.length?Math.round(avgOf(m.af)):'—')+'</td></tr>'});
  h+='</tbody></table></div><h3>حسب اليوم</h3><div class="tw"><table><thead><tr><th>اليوم</th><th>الكارب (جم)</th><th>أبيدرا (وحدة)</th><th>جم/وحدة</th><th>متوسط السكر</th></tr></thead><tbody>';
  A.cd.slice(-14).reverse().forEach(function(d){h+='<tr><td>'+d.d.toLocaleDateString(LOC,{day:'numeric',month:'numeric'})+'</td><td>'+Math.round(d.c)+'</td><td>'+(d.a?fmt(r1(d.a)):'—')+'</td><td>'+(d.ar>0?fmt(r1(d.cr/d.ar)):'—')+'</td><td>'+(d.g.length?Math.round(avgOf(d.g)):'—')+'</td></tr>'});
  return h+'</tbody></table></div><p class="cap">أرقام مسجَّلة فقط. تفسيرها وأي تعديل في الجرعات يحدده الطبيب.</p>';
}
function dashCharts(E,r){
  var G=E.filter(function(e){return e.glucose!=null}), h='';
  var svg=chartSVG(E,r.from,r.days,'رسم قراءات السكر في الفترة');
  if(svg)h+='<div class="dcard"><h3 style="margin-top:0">قراءات السكر على مدار الفترة</h3>'+svg+'<p class="cap">المنطقة الخضراء هي المعدل: من '+settings.low+' إلى '+settings.high+' mg/dL.<br>قراءة الصائم: من '+FAST_RNG.lo+' إلى '+FAST_RNG.hi+' mg/dL.<br>اللون: أحمر أقل من الحد، أخضر في المعدل، برتقالي أعلى من الحد.</p></div>';
  var sl=[]; SLOTS.forEach(function(s){var v=G.filter(function(e){return e.slot===s[0]}).map(function(e){return e.glucose}); if(v.length)sl.push({l:s[1],v:avgOf(v),n:v.length})});
  if(sl.length)h+='<div class="dcard"><h3 style="margin-top:0">متوسط السكر حسب وقت القياس</h3>'+hbarSVG(sl,'متوسط السكر حسب وقت القياس')+'<p class="cap">المنطقة الخضراء هي المعدل. الرقم بين القوسين عدد القراءات.</p></div>';
  var wd=[]; for(var d=0;d<7;d++){var v2=G.filter(function(e){return e.d.getDay()===d}).map(function(e){return e.glucose}); if(v2.length)wd.push({l:WD[d],v:avgOf(v2),n:v2.length})}
  if(wd.length>=3)h+='<div class="dcard"><h3 style="margin-top:0">متوسط السكر حسب اليوم</h3>'+hbarSVG(wd,'متوسط السكر حسب اليوم')+'</div>';
  var ins=insulinSVG(E,r);
  if(ins)h+='<div class="dcard"><h3 style="margin-top:0">مجموع أبيدرا يوميًا (وحدة)</h3>'+ins+'</div>';
  var cs=carbDaySVG(E,r); if(cs)h+='<div class="dcard"><h3 style="margin-top:0">الكارب اليومي (جم)</h3>'+cs+'</div>';
  var cm=carbMealBars(E); if(cm)h+='<div class="dcard"><h3 style="margin-top:0">الكارب مقابل الأنسولين لكل وجبة</h3>'+cm+'</div>';
  return h;
}
function patterns(E){
  var G=E.filter(function(e){return e.glucose!=null}), out=[];
  if(G.length<8)return {few:true,list:[]};
  var lowT=settings.low, highT=settings.high, all=avgOf(G.map(function(e){return e.glucose}));
  SLOTS.forEach(function(s){
    var v=G.filter(function(e){return e.slot===s[0]}).map(function(e){return e.glucose}); if(v.length<3)return;
    var rg=rngOf(s[0]), hT=rg.hi, lT=rg.lo; var hi=v.filter(function(x){return x>hT}).length, lo=v.filter(function(x){return x<lT}).length;
    if(hi>=2&&hi/v.length>=0.4)out.push('قراءات «'+s[1]+'» كانت أعلى من '+hT+' في '+hi+' من '+v.length+' مرة (المتوسط '+Math.round(avgOf(v))+').');
    if(lo>=2&&lo/v.length>=0.2)out.push('قراءات «'+s[1]+'» كانت أقل من '+lT+' في '+lo+' من '+v.length+' مرة.');
  });
  for(var d=0;d<7;d++){
    var W=G.filter(function(e){return e.d.getDay()===d}); if(W.length<3)continue;
    var dk={}; W.forEach(function(e){dk[lk(e.d)]=1}); if(Object.keys(dk).length<2)continue;
    var m=avgOf(W.map(function(e){return e.glucose}));
    if(m-all>=25)out.push('يوم '+WD[d]+': متوسط القراءات '+Math.round(m)+' أعلى من المتوسط العام '+Math.round(all)+' ('+W.length+' قراءة في '+Object.keys(dk).length+' أيام).');
    else if(all-m>=25)out.push('يوم '+WD[d]+': متوسط القراءات '+Math.round(m)+' أقل من المتوسط العام '+Math.round(all)+' ('+W.length+' قراءة في '+Object.keys(dk).length+' أيام).');
  }
  function per(h){return h>=5&&h<11?'الصباح (5–11)':h>=11&&h<17?'الظهر والعصر (11–5)':h>=17&&h<22?'المساء (5–10)':'الليل (10 مساءً–5 فجرًا)'}
  [['lows',function(x){return x<lowT},'القراءات المنخفضة'],['highs',function(x){return x>highT},'القراءات العالية']].forEach(function(t){
    var L=G.filter(function(e){return t[1](e.glucose)}); if(L.length<3)return;
    var c={}; L.forEach(function(e){var k=per(e.d.getHours()); c[k]=(c[k]||0)+1});
    var best=Object.keys(c).sort(function(a,b){return c[b]-c[a]})[0];
    if(c[best]/L.length>=0.6)out.push('معظم '+t[2]+' ('+c[best]+' من '+L.length+') كانت '+best+'.');
  });
  return {few:false,list:out};
}
function patternsHTML(E){
  var P=patterns(E), h='<div class="dcard ptn"><h3 style="margin-top:0">أنماط متكررة</h3>';
  if(P.few)return h+'<p class="cap">القراءات قليلة لاكتشاف أنماط (محتاج 8 قراءات على الأقل في الفترة).</p></div>';
  if(!P.list.length)return h+'<p class="cap">لا يوجد نمط متكرر واضح في هذه الفترة.</p></div>';
  return h+'<ul>'+P.list.map(function(t){return '<li>'+esc(t)+'</li>'}).join('')+'</ul><p class="cap">ملاحظات حسابية من التسجيلات فقط. ليست تشخيصًا ولا اقتراحًا لتغيير الجرعات، والطبيب هو من يفسّرها.</p></div>';
}

/* ---------- assistant (answers only from the recorded data) ---------- */
function nrm(t){return String(t||'').replace(/[ً-ٟـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[؟?!.,،:]/g,' ')}
function hasAny(t,a){return a.some(function(w){return t.indexOf(w)>=0})}
function askIntent(q){
  var t=nrm(q);
  if(hasAny(t,['جرعه','جرعات','اخد كام','كام وحده','ازود','اقلل','اغير','يزود','يقلل','علاج','دوا ']))return 'dose';
  if(hasAny(t,['ناقص','نسيت','مسجلتش']))return 'missing';
  if(hasAny(t,['ملخص','تلخيص','اسبوع']))return 'week';
  if(hasAny(t,['وجبه','وجبات','اكل','اكتر']))return 'meal';
  if(hasAny(t,['ارتفع','ارتفاع','عالي','زاد','زايد','ليه','النهارده','اليوم']))return 'high';
  return null;
}
var MED_DEF='هذا عرض لأرقام مسجَّلة فقط. تفسيرها طبيًا وأي قرار في الجرعات أو العلاج يحدده الطبيب، ويمكنك عرض التقرير عليه.';
function sinceDays(n){var m=new Date(Date.now()-SHIFT); m.setHours(0,0,0,0); var a=m.getTime()+SHIFT-(n-1)*DAY; return prep().filter(function(e){return e.d.getTime()>=a&&e.d.getTime()<=Date.now()+36e5})}
function slotName(e){return slotLbl(e)}
function ansHigh(){
  var tk=lk(new Date()), all=prep().slice().sort(function(a,b){return a.d-b.d}), T=all.filter(function(e){return lk(e.d)===tk&&e.glucose!=null});
  if(!T.length)return {obs:['لم تُسجَّل قراءات سكر اليوم بعد.'],med:MED_DEF};
  var hi=T.filter(function(e){return e.glucose>rngOf(e.slot).hi}), obs=[];
  var mx=T.slice().sort(function(a,b){return b.glucose-a.glucose})[0];
  if(!hi.length)return {obs:['لا توجد قراءة اليوم أعلى من '+settings.high+' ('+T.length+' قراءات). أعلى قراءة '+fmt(mx.glucose)+' ('+slotName(mx)+' '+timeStr(mx.d)+').'],med:MED_DEF};
  obs.push('اليوم '+hi.length+' قراءة أعلى من '+settings.high+' من '+T.length+'.');
  hi.slice(0,4).forEach(function(e){
    var line=timeStr(e.d)+' ('+slotName(e)+'): '+fmt(e.glucose)+'. ';
    if(PREMEAL.indexOf(e.slot)>=0)line+='هذه قراءة قبل الوجبة.';
    else{
      var prev=all.filter(function(p){var dt=e.d-p.d; return dt>0&&dt<=5*36e5&&(p.apidra>0||(p.meal&&p.meal.length))});
      var m=prev.filter(function(p){return p.meal&&p.meal.length}).pop();
      if(m){
        var hrs=Math.round((e.d-m.d)/36e5*10)/10;
        line+='قبلها بحوالي '+fmt(hrs)+' ساعة سُجّلت وجبة: '+m.meal.map(function(x){return x.n}).join('، ')+(m.cx?' (الإجمالي غير مكتمل)':(m.carbs>0?' (الإجمالي حوالي '+fmt(Math.round(m.carbs))+' جم كارب)':''))+'، '+(m.apidra>0?'وأبيدرا '+fmt(m.apidra)+' وحدة.':(m.corr?'':'ولا توجد أبيدرا مسجَّلة معها.'));
      }else line+='لا توجد وجبة مسجَّلة في الـ5 ساعات قبلها.';
    }
    obs.push(line);
  });
  var k=T.filter(function(e){return e.ketT}); if(k.length)obs.push('سُجّل تحليل كيتون اليوم ('+k.length+').');
  obs.push('هذا ربط زمني بين التسجيلات، وليس تأكيدًا لسبب الارتفاع.');
  return {obs:obs,med:MED_DEF};
}
function ansMeal(){
  var E=sinceDays(30), P=mealPairs(E), obs=[];
  if(!P.length)return {obs:['لا توجد وجبات كافية: يلزم وجبة مسجَّلة مع قراءة قبلها وقراءة بعدها (بعد نصف ساعة حتى 5 ساعات).'],med:MED_DEF};
  var it={}, cb={};
  P.forEach(function(p){
    var key=p.e.meal.map(function(m){return m.n}).sort().join('، ');
    (cb[key]=cb[key]||[]).push(p);
    p.e.meal.forEach(function(m){(it[m.n]=it[m.n]||[]).push(p)});
  });
  function rank(o){return Object.keys(o).filter(function(k){return o[k].length>=2}).map(function(k){return {k:k,n:o[k].length,r:avgOf(o[k].map(function(p){return p.rise})),a:avgOf(o[k].map(function(p){return p.f.glucose}))}}).sort(function(a,b){return b.r-a.r}).slice(0,3)}
  var rc=rank(cb), ri=rank(it);
  if(rc.length){obs.push('الوجبات المسجَّلة مرتين أو أكثر (آخر 30 يومًا)، مرتبة بأعلى فرق بين القراءة قبل الوجبة وبعدها:'); rc.forEach(function(x){obs.push(x.k+': متوسط الفرق '+(x.r>0?'+':'')+Math.round(x.r)+' والقراءة بعدها في المتوسط '+Math.round(x.a)+' ('+x.n+' مرات).')})}
  if(ri.length){obs.push('وبالأصناف منفردة:'); ri.forEach(function(x){obs.push(x.k+': متوسط الفرق '+(x.r>0?'+':'')+Math.round(x.r)+' ('+x.n+' وجبات).')})}
  if(!rc.length&&!ri.length)obs.push('لدينا '+P.length+' وجبة مسجَّلة بقراءتين، لكن لا يوجد صنف أو وجبة تكررت مرتين للمقارنة.');
  else obs.push('الأصناف تُؤكل معًا في الوجبة، فلا يمكن تحديد أي صنف بالضبط وراء الارتفاع.');
  return {obs:obs,med:MED_DEF};
}
function ansWeek(){
  var E=sinceDays(7), S=glStats(E);
  if(!E.length)return {obs:['لا توجد تسجيلات في آخر 7 أيام.'],med:MED_DEF};
  var obs=[], dk={}; E.forEach(function(e){dk[lk(e.d)]=1});
  obs.push('سُجّل في '+Object.keys(dk).length+' من 7 أيام.');
  if(S){
    obs.push('قراءات السكر: '+S.n+'، المتوسط '+Math.round(S.mean)+'.');
    obs.push('في المعدل (70–180): '+Math.round(S.c.ok/S.n*100)+'%، أقل من 70: '+(S.c.lo+S.c.vl)+' قراءة، أعلى من 180: '+(S.c.hi+S.c.vh)+' قراءة.');
    var G=E.filter(function(e){return e.glucose!=null}).sort(function(a,b){return a.glucose-b.glucose}), lo=G[0], hi=G[G.length-1];
    obs.push('أقل قراءة '+fmt(lo.glucose)+' ('+dlog(lo.d)+'، '+slotName(lo)+')، وأعلى قراءة '+fmt(hi.glucose)+' ('+dlog(hi.d)+'، '+slotName(hi)+').');
  }else obs.push('لا توجد قراءات سكر في هذا الأسبوع.');
  var ap=E.reduce(function(s,e){return s+(e.apidra>0?e.apidra:0)},0), tr=E.filter(function(e){return e.tresiba>0}).length;
  obs.push('أبيدرا: '+fmt(r1(ap/Math.max(1,Object.keys(dk).length)))+' وحدة في اليوم (على الأيام المسجَّلة). سُجّلت ترسيبا '+tr+' مرة.');
  var kt=E.filter(function(e){return e.ketT}); if(kt.length)obs.push('تحاليل الكيتون: '+kt.length+(kt.some(function(e){return ketLevel(e.ketT,e.ketV)[0]!=='ok'})?' (فيها نتيجة فوق الطبيعي)':' (كلها طبيعية)')+'.');
  var P=patterns(E); P.list.slice(0,2).forEach(function(t){obs.push(t)});
  var chart='', st7=midnight(new Date())-6*DAY, svg=chartSVG(E,st7,7,'قراءات السكر في آخر 7 أيام');
  if(svg)chart+='<p class="chtt">قراءات آخر 7 أيام</p>'+svg;
  if(S){chart+='<p class="chtt">توزيع القراءات</p>'+tirTiles(S)+'<div class="tirbar">'+BAND.map(function(b){var p=S.c[b[0]]/S.n*100; return p>0?'<span style="flex:'+p+';background:'+b[2]+'"></span>':''}).join('')+'</div><ul class="tirleg">'+BAND.map(function(b){return '<li><i style="background:'+b[2]+'"></i>'+b[1]+': <b>'+Math.round(S.c[b[0]]/S.n*100)+'%</b></li>'}).join('')+'</ul>'}
  var dv=[]; for(var di=6;di>=0;di--){var dd=new Date(st7+di*DAY+DAY/2), v=E.filter(function(e){return e.glucose!=null&&lk(e.d)===dayKey(dd)}).map(function(e){return e.glucose}); if(v.length)dv.push({l:WD[dd.getDay()],v:avgOf(v),n:v.length})}
  if(dv.length>=2)chart+='<p class="chtt">متوسط السكر لكل يوم</p>'+hbarSVG(dv.reverse(),'متوسط السكر لكل يوم');
  return {obs:obs,med:MED_DEF,chart:chart};
}
function ansMissing(){
  var obs=[], all=prep(), tk=lk(new Date()), E=sinceDays(7), now=Date.now();
  var days=[]; for(var k=1;k<=7;k++){days.push(new Date(now-k*DAY))}
  var dk={}; E.forEach(function(e){dk[lk(e.d)]=e});
  var empty=days.filter(function(d){return !dk[dayKey(d)]});
  if(empty.length)obs.push('أيام بلا أي تسجيل: '+empty.map(function(d){return dayLong(d)}).join('، ')+'.');
  var nf=days.filter(function(d){var x=E.filter(function(e){return lk(e.d)===dayKey(d)}); return x.length&&!x.some(function(e){return e.glucose!=null&&(e.slot==='fast'||e.slot==='bf_before')})});
  if(nf.length)obs.push('أيام بلا قراءة صائم أو قبل الفطار: '+nf.map(function(d){return dayLong(d)}).join('، ')+'.');
  var inj=E.filter(function(e){return e.apidra>0||e.tresiba>0}), ns=inj.filter(function(e){return !e.site}).length;
  var na2=E.filter(function(e){return e.apidra>0&&!penNeedle(e,'a')}).length, nt2=E.filter(function(e){return e.tresiba>0&&!penNeedle(e,'t')}).length;
  if(na2)obs.push(na2+' حقنة أبيدرا دون تسجيل سن القلم.'); if(nt2)obs.push(nt2+' حقنة ترسيبا دون تسجيل سن القلم.'); if(ns)obs.push(ns+' حقنة دون تسجيل مكان الحقن.');
  var nt=E.filter(function(e){return e.tresiba>0&&!e.tresibaTime}).length; if(nt)obs.push(nt+' جرعة ترسيبا دون وقت الحقن.');
  if(all.some(function(e){return e.tresiba>0})){var td=days.filter(function(d){return !E.some(function(e){return lk(e.d)===dayKey(d)&&e.tresiba>0})}); if(td.length)obs.push('أيام بلا ترسيبا مسجَّلة: '+td.map(function(d){return dayLong(d)}).join('، ')+'.')}
  var s=settings;
  if(s.visitNext&&new Date(s.visitNext)<now)obs.push('فات موعد زيارة الطبيب القادمة. حدّث الموعد.');
  if(!s.a1cDate)obs.push('لا يوجد تاريخ لآخر تحليل تراكمي.'); else if(addMonthsISO(s.a1cDate,3)<now)obs.push('فات موعد التحليل التراكمي (آخر مرة '+dayFull(new Date(s.a1cDate+'T12:00:00'))+').');
  var nd=checksList().filter(function(c){return c.n&&!c.d}).map(function(c){return c.n}); if(nd.length)obs.push('فحوصات بلا تاريخ آخر مرة: '+nd.join('، ')+'.');
  if(!s.wt||!s.ht||!s.bps)obs.push('لم يُسجَّل الوزن أو الطول أو الضغط بعد (في صفحة التقرير).'); else if(s.bodyDate&&new Date(s.bodyDate+'T12:00:00')<now-90*DAY)obs.push('مضى على قياس الوزن والطول والضغط أكثر من 3 أشهر.');
  if(s.ketExp&&new Date(s.ketExp+'T12:00:00')<now)obs.push('شرائط الكيتون منتهية الصلاحية.'); else if(!s.ketExp)obs.push('لا يوجد تاريخ صلاحية لشرائط الكيتون.');
  if(!s.plan)obs.push('جرعة ترسيبا الخاصة بالطبيب غير مكتوبة في الإعدادات.');
  if(!obs.length)obs.push('لا توجد بيانات ناقصة واضحة في آخر 7 أيام.');
  return {obs:obs,med:'هذه مجرد تسجيلات ناقصة في البرنامج. أي استفسار عن العلاج نفسه يكون مع الطبيب.'};
}
function ansDose(){
  var tk=lk(new Date()), T=prep().filter(function(e){return lk(e.d)===tk&&(e.apidra>0||e.tresiba>0)}), obs=[];
  obs.push(T.length?'المسجَّل اليوم: '+T.map(function(e){return timeStr(e.d)+' '+(e.apidra>0?'أبيدرا '+fmt(e.apidra):'')+(e.tresiba>0?' ترسيبا '+fmt(e.tresiba):'')}).join('، ')+'.':'لا توجد جرعات مسجَّلة اليوم.');
  return {obs:obs,med:'لا أستطيع اقتراح جرعات ولا تغييرها. الجرعات وأي تعديل فيها يحددهما الطبيب فقط، وفي الطوارئ (هبوط شديد أو الطفل غير واعٍ) اطلب الإسعاف.'};
}
function answer(q){
  var k=askIntent(q);
  return k==='high'?ansHigh():k==='meal'?ansMeal():k==='week'?ansWeek():k==='missing'?ansMissing():k==='dose'?ansDose():
    {obs:['لم أفهم السؤال. جرّب أحد الأسئلة أعلاه.'],med:null};
}
$('#log').addEventListener('toggle',function(ev){var d=ev.target; if(d&&d.classList&&d.classList.contains('day'))openDays[d.dataset.k]=d.open},true);

/* ---------- collapsible groups in settings and report data ---------- */
function accordion(root,openFirst){
  if(!root)return;
  [].slice.call(root.children).filter(function(h){return h.tagName==='H3'}).forEach(function(h,i){
    var d=document.createElement('details'); d.className='acc'; if(openFirst&&i===0)d.open=true;
    var sm=document.createElement('summary'); sm.textContent=h.textContent;
    var body=document.createElement('div'); body.className='accb';
    root.insertBefore(d,h); d.appendChild(sm); d.appendChild(body);
    var n=h.nextSibling; h.remove();
    while(n&&!(n.nodeType===1&&n.tagName==='H3')){var nx=n.nextSibling; if(n.nodeType===1||(n.nodeType===3&&n.textContent.trim()))body.appendChild(n); else if(n.parentNode)n.parentNode.removeChild(n); n=nx}
  });
}
accordion($('#set'),false); accordion($('#medcard'),false); accordion($('#rcard'),true);
function mergeAcc(root,titles,name){
  if(!root)return; var src=[].slice.call(root.querySelectorAll(':scope>.acc')).filter(function(d){return titles.indexOf(d.querySelector('summary').textContent.trim())>=0}); if(src.length<2)return;
  var nd=document.createElement('details'); nd.className='acc'; var sm=document.createElement('summary'); sm.textContent=name; var body=document.createElement('div'); body.className='accb'; nd.appendChild(sm); nd.appendChild(body);
  root.insertBefore(nd,src[0]); nd.open=src.some(function(d){return d.open});
  src.forEach(function(d){var t=d.querySelector('summary').textContent.trim(), b=d.querySelector('.accb'); var sd=document.createElement('details'); sd.className='msub'; sd.open=d.open; var ss=document.createElement('summary'); ss.textContent=t; var sb=document.createElement('div'); sb.className='msb'; sd.appendChild(ss); sd.appendChild(sb); while(b.firstChild)sb.appendChild(b.firstChild); body.appendChild(sd); d.remove()});
}
mergeAcc($('#set'),['حدود التنبيه','جهاز قياس مستمر','الكيتون'],'التنبيهات والقياس');
mergeAcc($('#set'),['نظام الجرعات','تصحيح السكر المرتفع'],'الجرعات');
mergeAcc($('#set'),['مخزون الأقلام','شرائط قياس السكر','أسنان الأقلام','المكملات'],'المخزون');
mergeAcc($('#set'),['الحساب','الأمان والمتابعة','نسخة احتياطية'],'الحساب');
(function(){function ol(){if(document.body.classList.contains('ro'))[].forEach.call(document.querySelectorAll('#set .msub.lo'),function(d){d.open=true})} try{new MutationObserver(ol).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(_){} ol();
[].forEach.call(document.querySelectorAll('#set .msub'),function(d){var t=d.querySelector('summary').textContent.trim(); if(t==='الأمان والمتابعة'||t==='نسخة احتياطية')d.classList.add('edonly'); if(t==='الحساب'){d.classList.add('lo'); d.open=false}})})();
mergeAcc($('#rcard'),['الفترة والملخص','تقرير الطبيب'],'الفترة والتقرير');
mergeAcc($('#medcard'),['التحليل التراكمي (HbA1c)','الفحوصات الدورية','بيانات الجسم'],'التحاليل والقياسات');
var _thR=null;
function applyTheme(m){
  try{
    var r=document.documentElement; if(m==='light'||m==='dark')r.setAttribute('data-theme',m); else r.removeAttribute('data-theme');
    if(!_thR){_thR=[]; [].forEach.call(document.styleSheets,function(ss){var rs; try{rs=ss.cssRules}catch(_){return} [].forEach.call(rs,function(ru){var mt=ru.media&&ru.media.mediaText; if(mt&&/prefers-color-scheme\s*:\s*dark/.test(mt))_thR.push([ru,mt])})})}
    _thR.forEach(function(p){p[0].media.mediaText=(m==='dark')?p[1].replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g,'all'):(m==='light')?'not all':p[1]});
    var dk=m==='dark'||(m!=='light'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);
    var tc=document.querySelector('meta[name=theme-color]'); if(tc)tc.setAttribute('content',dk?'#0E161C':'#F3F6F8');
    var cs=document.querySelector('meta[name=color-scheme]'); if(cs)cs.setAttribute('content',m==='dark'?'dark':m==='light'?'light':'light dark');
  }catch(_){}
}
(function(){var m='auto'; try{m=localStorage.getItem('ysg-theme')||'auto'}catch(_){} if(m!=='light'&&m!=='dark')m='auto'; applyTheme(m);
  var seg=$('#themeseg'); function pt(v){[].forEach.call(seg.querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',b.dataset.th===v?'true':'false')})} if(seg){pt(m); seg.addEventListener('click',function(e){var b=e.target.closest('button'); if(!b)return; var v=b.dataset.th; try{localStorage.setItem('ysg-theme',v)}catch(_){} pt(v); applyTheme(v)})}
  try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',function(){var v='auto'; try{v=localStorage.getItem('ysg-theme')||'auto'}catch(_){} if(v==='auto')applyTheme('auto')})}catch(_){}
})();

/* ===== landscape / wide: menus on the right, details on the left ===== */
var MSQ=window.matchMedia?matchMedia('(min-width:760px)'):{matches:false}, MS={report:null,set:null}, MSLAST={report:null,set:null};
function msTitle(el){var sm=el.querySelector(':scope>summary'); return sm?sm.textContent.trim():''}
function msIc(t,sub){var n=(sub&&t==='الحساب')?'logout':EXACTIC[t]; return n?ico(n):''}
function msOff(page){var st=MS[page]; if(!st)return;
  st.moved.forEach(function(m){ if(m.ph.parentNode){m.ph.parentNode.insertBefore(m.acc,m.ph); m.ph.remove(); m.acc.open=m.open; m.acc.classList.remove('on'); [].forEach.call(m.acc.querySelectorAll(':scope>.accb>.msub'),function(d,k){d.classList.remove('on'); if(m.subs&&m.subs[k]!==undefined)d.open=m.subs[k]})} else m.acc.remove()});
  st.box.remove(); MS[page]=null; document.body.classList.remove('msl-'+page)}
function msSel(page,i,j){var st=MS[page]; if(!st)return;
  var a=null; [].forEach.call(st.pane.children,function(x){var on=Number(x.dataset.mi)===i; x.classList.toggle('on',on); if(on)a=x});
  var subs=a?[].slice.call(a.querySelectorAll(':scope>.accb>.msub')):[]; if(subs.length&&(j==null||!subs[j]))j=0;
  subs.forEach(function(d,k){d.classList.toggle('on',k===j)});
  [].forEach.call(st.nav.querySelectorAll('.msi'),function(b){var on=Number(b.dataset.i)===i&&(b.dataset.j===undefined||Number(b.dataset.j)===j); b.classList.toggle('on',on); if(on)b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current')});
  MSLAST[page]={t:a?msTitle(a):'',s:(subs[j]?msTitle(subs[j]):'')}}
function msOn(page){
  if(MS[page])return;
  var ro=document.body.classList.contains('ro'), moved=[];
  (page==='report'?['rcard','medcard','report']:['set']).forEach(function(id){var r=$('#'+id); if(!r)return; if(ro&&id==='medcard')return;
    [].slice.call(r.children).forEach(function(c){ if(!c.classList.contains('acc')||c.hidden)return; if(ro&&id==='set'&&!c.classList.contains('acct'))return; moved.push({acc:c,src:id})})});
  if(!moved.length)return;
  var box=document.createElement('div'); box.className='msd'; box.id='msd-'+page; if(page==='report'){box.setAttribute('data-tab','report'); box.classList.toggle('tabhide',tab!=='report'||!authed)}
  var nav=document.createElement('nav'); nav.className='msn'; var pane=document.createElement('div'); pane.className='msp'; box.appendChild(nav); box.appendChild(pane);
  var nh='', idx=0, jdx=null, L=MSLAST[page];
  moved.forEach(function(m,i){var a=m.acc, t=msTitle(a), subs=[].slice.call(a.querySelectorAll(':scope>.accb>.msub'));
    m.ph=document.createComment('ms'); a.parentNode.insertBefore(m.ph,a); m.open=a.open; m.subs=subs.map(function(d){return d.open});
    a.setAttribute('data-mi',i); a.open=true; subs.forEach(function(d){d.open=true});
    if(L&&L.t===t){idx=i; jdx=null; subs.forEach(function(d,k){if(msTitle(d)===L.s)jdx=k})}
    if(subs.length){nh+='<div class="msg"><div class="msgh">'+msIc(t)+'<span>'+esc(t)+'</span></div>'+subs.map(function(d,k){if(ro&&d.classList.contains('edonly'))return ''; var st=msTitle(d); return '<button type="button" class="msi" data-i="'+i+'" data-j="'+k+'">'+msIc(st,true)+'<span>'+esc(st)+'</span></button>'}).join('')+'</div>'}
    else nh+='<button type="button" class="msi msit" data-i="'+i+'">'+msIc(t)+'<span>'+esc(t)+'</span></button>';
    pane.appendChild(a)});
  nav.innerHTML=nh;
  if(page==='report'){var an=$('#rcard'); an.parentNode.insertBefore(box,an)} else $('#set').appendChild(box);
  MS[page]={box:box,moved:moved,nav:nav,pane:pane};
  nav.addEventListener('click',function(e){var b=e.target.closest('.msi'); if(b)msSel(page,Number(b.dataset.i),b.dataset.j===undefined?null:Number(b.dataset.j))});
  box.addEventListener('change',function(e){var t=e.target; if(!t||t.type==='file'||(t.closest&&(t.closest('.acct')||t.closest('#secbox')||t.closest('#suppmgr')||t.id==='scgm'||t.id==='pushsw'||t.id==='sndsw')))return; markDirty(true)});
  box.addEventListener('input',function(e){var t=e.target; if(!t||t.type==='file'||(t.closest&&(t.closest('.acct')||t.closest('#secbox')||t.closest('#suppmgr')||t.id==='scgm'||t.id==='pushsw'||t.id==='sndsw')))return; markDirty(true)});
  document.body.classList.add('msl-'+page); msSel(page,idx,jdx)}
function msSync(){['set','report'].forEach(function(p){if(MSQ.matches)msOn(p); else msOff(p)})}
function msRefresh(page){if(!MSQ.matches)return; msOff(page); msOn(page)}
function msReveal(el){['report','set'].forEach(function(p){var st=MS[p]; if(!st||!el||!st.pane.contains(el))return; var a=el.closest('.acc'), sd=el.closest('.msub'); if(a)msSel(p,Number(a.dataset.mi),sd?[].indexOf.call(a.querySelectorAll(':scope>.accb>.msub'),sd):null)})}
try{MSQ.addEventListener('change',msSync)}catch(_){try{MSQ.addListener(msSync)}catch(__){}}
var _msro=document.body.classList.contains('ro'); try{new MutationObserver(function(){var r=document.body.classList.contains('ro'); if(r===_msro)return; _msro=r; if(MSQ.matches){msRefresh('set'); msRefresh('report')}}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(_){}
window.addEventListener('beforeprint',function(){['set','report'].forEach(msOff)}); window.addEventListener('afterprint',msSync);
setTimeout(msSync,0);
(function(){var sw=$('#sndsw'); if(!sw)return; sw.checked=sndOn(); var st=$('#sndst'); function p(){} p(); sw.addEventListener('change',function(){try{localStorage.setItem('ysg-snd',sw.checked?'1':'0')}catch(_){} p(); if(sw.checked)snd('tick')})})();
[].forEach.call(document.querySelectorAll('#set .acc'),function(d){var t=d.querySelector('summary').textContent.trim(); if(t==='الحساب'||t==='الهاتف'){d.classList.add('acct')} if(t==='الأقلام المفتوحة')d.hidden=true});

/* ---------- render all ---------- */
var _mfSig='';
function fixBpDate(){
  if(role==='view'||!authed||(mode==='cloud'&&!settingsLoaded))return; var L=settings.bpLog||[], x=L[L.length-1]; if(!x||!settings.bodyDate)return;
  if(!(x.s===settings.bps&&x.d===settings.bpd))return; var bd=new Date(settings.bodyDate+'T12:00:00'); if(isNaN(bd)||bd>new Date())return;
  if(dayKey(new Date(x.t))===settings.bodyDate)return; x.t=bd.toISOString(); persistSettings();
}
function render(){try{applySupps()}catch(_){} try{fixBpDate()}catch(_){} setTimeout(function(){try{if(entries.length||mode!=='cloud')stockPopup()}catch(_){}},700); try{var sg0=JSON.stringify([settings.myFoods||[],settings.foodOv||{},(typeof entries!=='undefined'?entries.length:0)]); if(sg0!==_mfSig){_mfSig=sg0; addMyFoodsToDb(); rebuildFoodPick()}}catch(_){}
  try{refreshSuppChips(); updateAplan(); penLeftTxt(); stockTxt(); var sg=$('#sage'); if(sg)sg.textContent=ageTxt()||'—'}catch(_){} 
  var E=prep();
  try{cgmAutoOff()}catch(_){}
  try{clearNotifs()}catch(_){} try{setTimeout(backfillMeals,600)}catch(_){} try{mmRender(); nwMine()}catch(_){} try{bpPaint()}catch(_){} renderMedRem(); renderStore(); renderBanner(E); renderCare(E); if(!modeTouched&&!editingId){var _dm=defMode(); if(imode!==_dm){imode=_dm; lastMode=null; syncInj()} if(!slotTouched&&imode==='meal'){var _ds=defaultSlot(), _so=$('#slot'); if(_so.value!==_ds&&[].some.call(_so.options,function(o){return o.value===_ds})){_so.value=_ds}}} renderHero(E); renderTresRem(); renderVisitRem(); renderReadRem(E); renderStrips(); renderChart(E); renderLog(E); renderHint(E); gmsg(); renderPresets(); updateCalc();
  if(!$('#report').hidden)buildReport();
  rangeNote(); try{syncInj(); updateCalc(); var _c=$('#calc'); if(_c&&imode!=='meal'&&!trCalcOn())_c.hidden=true; var _tm=$('#tamf'); if(_tm)_tm.hidden=!(imode==='tres'&&role!=='view'); paintTam()}catch(_){}
}

/* ---------- events ---------- */
document.addEventListener('click',function(ev){
  var t=ev.target.closest&&ev.target.closest('button'); if(!t)return;
  if(t.dataset.dismiss){lsSet(LS_D,t.dataset.dismiss); $('#alertbar').hidden=true; return}
  if(t.dataset.step){
    var inp=$('#'+t.dataset.step), cur=num(inp.value); if(cur==null||isNaN(cur))cur=0;
    var nv=Math.max(0,Math.round((cur+Number(t.dataset.d))*2)/2); inp.value=nv===0?'':String(nv); syncInj(); return;
  }
  if(t.dataset.supp){if(t.disabled)return; t.setAttribute('aria-pressed',t.getAttribute('aria-pressed')==='true'?'false':'true'); return}
  if(t.closest&&t.closest('#showk')){if($('#kbox').hidden){$('#kbox').hidden=false; $('#kt').value='u'; ketUI(); $('#showkt').textContent='إلغاء'; $('#showk').setAttribute('aria-pressed','true')} else clearKet(); return}
  if(t.id==='ckadd'){var cur=readChecks()||checksList(); settings=Object.assign({},settings,{checks:cur.concat([{n:'',d:null,m:12}])}); renderChecks(); var lastc=document.querySelector('#ckwrap .ckrow:last-child [data-ck=n]'); if(lastc)lastc.focus(); return}
  if(t.dataset.ckdel!==undefined){
    var idx=Number(t.dataset.ckdel), keep=[];
    [].forEach.call(document.querySelectorAll('#ckwrap .ckrow'),function(r,i){if(i===idx)return; var n=r.querySelector('[data-ck=n]').value.trim(), dd=r.querySelector('[data-ck=d]').value||null, mm=num(r.querySelector('[data-ck=m]').value); if(n&&mm>=1)keep.push({n:n,d:dd,m:mm})});
    settings=Object.assign({},settings,{checks:keep}); persistSettings(); renderChecks(); render(); return
  }
  if(t.id==='showt'){tAsked=true; renderHint(prep()); return}
  if('useplan' in t.dataset){$('#t').value=String(settings.plan); syncInj(); return}
  if(t.dataset.usecalc){$('#a').value=t.dataset.usecalc; syncInj(); toast('كُتبت في خانة أبيدرا، راجعها قبل الحقن'); $('#a').scrollIntoView({behavior:'smooth',block:'center'}); return}
  if(t.id==='more'){weeksShown++; renderLog(prep()); return}
  if(t.classList.contains('edt')){startEdit(t.dataset.id); return}
  if(t.classList.contains('del')){
    if(t.dataset.armed){
      var id=t.dataset.id; t.disabled=true; if(window.hap)window.hap();
      removeEntry(id).then(function(){toast('تم الحذف'); render()}).catch(function(){toast('تعذّر الحذف'); t.disabled=false});
    }else{
      var _old=t.innerHTML, _inLog=!!t.closest('details.day'); t.dataset.armed='1'; t.textContent=_inLog?'تأكيد الحذف':'اضغط مرة أخرى للتأكيد';
      setTimeout(function(){if(t.isConnected){delete t.dataset.armed; if(_inLog)t.innerHTML=_old; else t.textContent='حذف'}},3000);
    }
    return;
  }
  if(t.parentNode&&t.parentNode.id==='presets'){setPreset(Number(t.dataset.days)); buildReport(); return}
});
['rfrom','rto'].forEach(function(id){$('#'+id).addEventListener('change',function(){
  document.querySelectorAll('#presets button').forEach(function(b){b.setAttribute('aria-pressed','false')});
  var f=$('#rfrom').value, t=$('#rto').value, today=lk(new Date());
  if(t>today)t=$('#rto').value=today; if(f>today)f=$('#rfrom').value=today;
  if(f&&t&&f>t){if(id==='rfrom')$('#rto').value=f; else $('#rfrom').value=t}
  rangeNote();
  buildReport();
})});
function rangeNote(){
  var r=rangeInputs(), el=$('#rangenote'); if(el)el.textContent=r?'من '+dayFull(r.a)+' إلى '+dayFull(r.b)+' ('+r.days+' يوم)':'';
  var st=$('#rstats'); if(!st)return;
  if(!r){st.innerHTML=''; return}
  var E=periodEntries(r), G=E.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose}), days={}; E.forEach(function(e){days[lk(e.d)]=1});
  var GEn=E.filter(function(e){return e.glucose!=null}), inr=GEn.filter(function(e){return status(e.glucose,e.slot)[0]==='ok'}).length;
  var t=[['أيام مسجلة',Object.keys(days).length+' من '+r.days],['قراءات',G.length],['المتوسط',G.length?Math.round(avgOf(G)):'—'],['في المعدل',G.length?Math.round(inr/G.length*100)+'%':'—']];
  st.innerHTML=t.map(function(x){return '<div><b>'+x[1]+'</b><span>'+x[0]+'</span></div>'}).join('');
}
(function(){
  var sel=$('#site'), wrap=document.createElement('div'), shield=document.createElement('div');
  wrap.className='selwrap'; shield.className='selshield'; shield.setAttribute('role','button'); shield.setAttribute('aria-label','مكان الحقن');
  sel.parentNode.insertBefore(wrap,sel); wrap.appendChild(sel); wrap.appendChild(shield);
  shield.addEventListener('click',function(){snd('bub'); try{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur()}catch(x){} openSiteMap()});
  sel.addEventListener('blur',function(){setTimeout(function(){shield.hidden=false;clearTimeout(siteShieldT)},400)});
  sel.addEventListener('change',function(){shield.hidden=false; clearTimeout(siteShieldT)});
  window.__siteShield=shield;
})();
$('#sitemodal').addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-smk]'); if(b){ev.stopImmediatePropagation(); ev.preventDefault(); openSiteMap(b.dataset.smk); snd('tick')}});
$('#smclose').addEventListener('click',closeSiteMap);
$('#siteline').addEventListener('click',function(){snd('bub'); try{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur()}catch(x){} openSiteMap(this.dataset.k)});
var smPD=false; $('#sitemodal').addEventListener('pointerdown',function(ev){smPD=(ev.target===this)});
$('#sitemodal').addEventListener('click',function(ev){if(ev.target===this&&smPD&&Date.now()-smAt>600)closeSiteMap(); smPD=false});
document.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('[data-wk]'); if(!t||!t.closest('#report,#msd-report'))return; var o=t.dataset.wk==='open'; [].forEach.call(document.querySelectorAll('#report details.wk,#msd-report details.wk'),function(d){d.open=o})});
/* ---------- compact doctor PDF (drawn on canvas, wrapped in a minimal PDF) ---------- */
function u8(str){return new TextEncoder().encode(str)}
function makePdf(jpegs,W,H){
  var parts=[], off=0, xref=[], n=0;
  function add(x){var b=typeof x==='string'?u8(x):x; parts.push(b); off+=b.length}
  function obj(body){n++; xref[n]=off; add(n+' 0 obj\n'); add(body); add('\nendobj\n'); return n}
  add('%PDF-1.4\n');
  var N=jpegs.length, pagesId=2+N*3+0; /* ids: 1 catalog, 2.. pages placed after; compute explicitly below */
  /* ids: catalog=1, pages=2, then per page i: page=3+i*3, content=4+i*3, image=5+i*3 */
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  var kids=[]; for(var i=0;i<N;i++)kids.push((3+i*3)+' 0 R');
  obj('<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+N+' >>');
  for(var j=0;j<N;j++){
    obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+(5+j*3)+' 0 R >> >> /Contents '+(4+j*3)+' 0 R >>');
    var cs='q 595 0 0 842 0 0 cm /Im0 Do Q'; obj('<< /Length '+cs.length+' >>\nstream\n'+cs+'\nendstream');
    n++; xref[n]=off; add(n+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpegs[j].length+' >>\nstream\n'); add(jpegs[j]); add('\nendstream\nendobj\n');
  }
  var xo=off; add('xref\n0 '+(n+1)+'\n0000000000 65535 f \n'); for(var k=1;k<=n;k++)add(String(xref[k]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+(n+1)+' /Root 1 0 R >>\nstartxref\n'+xo+'\n%%EOF');
  return new Blob(parts,{type:'application/pdf'});
}
async function buildDoctorPdf(E,r){
  var FF="'IBM Plex Sans Arabic','Readex Pro','Noto Naskh Arabic','Noto Sans Arabic',system-ui,sans-serif";
  try{await Promise.all([document.fonts.load("700 20px 'IBM Plex Sans Arabic'"),document.fonts.load("400 20px 'IBM Plex Sans Arabic'"),document.fonts.load("700 20px 'Readex Pro'")])}catch(e){}
  var SC=2, PW=595, PH=842, M=28, CW=PW-2*M, C1=100, CA=68, CT=0, C3=CA+CT, C2=CW-C1-C3, R=PW-M;
  var pages=[], cv, cx, y;
  function newPage(){
    cv=document.createElement('canvas'); cv.width=PW*SC; cv.height=PH*SC; cx=cv.getContext('2d'); cx.scale(SC,SC); cx.direction='rtl'; cx.textBaseline='middle';
    cx.fillStyle='#fff'; cx.fillRect(0,0,PW,PH); pages.push(cv); y=M;
  }
  function T(t,x,yy,size,w,col,al){cx.font=(w||400)+' '+size+'px '+FF; cx.fillStyle=col||'#17303B'; cx.textAlign=al||'right'; cx.fillText(t,x,yy)}
  function rr(x,yy,w,h,rad,fill,stroke){cx.beginPath(); cx.roundRect?cx.roundRect(x,yy,w,h,rad):cx.rect(x,yy,w,h); if(fill){cx.fillStyle=fill; cx.fill()} if(stroke){cx.strokeStyle=stroke; cx.lineWidth=0.8; cx.stroke()}}
  var by={}, ord=[]; E.slice().sort(dayOrder).forEach(function(e){var k=lk(e.d); if(!by[k]){by[k]=[]; ord.push(k)} by[k].push(e)});
  var G=E.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose});
  newPage();
  /* header */
  rr(M,y,CW,68,10,'#0D7480');
  T('تقرير متابعة السكر',R-14,y+22,22,700,'#fff');
  T('الفترة: من '+dayFull(r.a)+' إلى '+dayFull(r.b)+'  ('+r.days+' يوم)',R-14,y+47,12.5,400,'#DDF1F3');
  T('تاريخ الإنشاء: '+dayFull(new Date()),M+14,y+47,10.5,400,'#DDF1F3','left');
  y+=80;
  /* summary tiles */
  var tiles=[['أيام فيها تسجيل',String(ord.length)],['عدد القراءات',String(G.length)],['A1c تقديري'+(rangeStats(E)&&!rangeStats(E).ok?' (غير موثوق)':''),rangeStats(E)?'~'+fmt(rangeStats(E).a1c)+'%':'—']];
  if(settings.carbMode){var fd0=fixedDoses(E); tiles.push(['ترسيبا',fd0.tr!=null?fmt(fd0.tr)+' وحدة':'—'])}
  var KN=E.filter(function(e){return e.ketT}).length; if(KN)tiles.push(['تحاليل الكيتون',String(KN)]);
  var tw=(CW-(tiles.length-1)*8)/tiles.length;
  tiles.forEach(function(t,i){var x=R-(i+1)*tw-i*8; rr(x,y,tw,52,8,'#F1F6F8','#D5E0E5'); T(t[1],x+tw/2,y+19,18,700,'#0D7480','center'); T(t[0],x+tw/2,y+40,10.5,400,'#3F505A','center')});
  y+=64;
  var fd=fixedDoses(E), dt4=[['أبيدرا قبل الفطار',fd.bf,'#2F6FD0'],['أبيدرا قبل الغداء',fd.ln,'#2F6FD0'],['أبيدرا قبل العشاء',fd.dn,'#2F6FD0'],['ترسيبا',fd.tr,'#7B3FD1']], dw=(CW-3*6)/4; if(settings.carbMode)dt4=[];
  dt4.forEach(function(t,i){var x=R-(i+1)*dw-i*6; rr(x,y,dw,52,8,'#F7F9FB','#D5E0E5'); T(t[1]!=null?fmt(t[1])+' وحدة':'—',x+dw/2,y+19,16.5,700,t[2],'center'); T(t[0],x+dw/2,y+40,10,400,'#3F505A','center')});
  if(dt4.length)y+=64;
  function header(){
    rr(M,y,CW,28,6,'#E3EEF3');
    T('اليوم والتاريخ',R-8,y+14,11.5,700,'#17303B'); T('قراءات السكر (النوع والرقم)',R-C1-8,y+14,11.5,700,'#17303B');
    T('تصحيح',M+CA/2,y+10,11.5,700,'#C2410C','center'); T('وحدات',M+CA/2,y+22,8,400,'#55656f','center');
    y+=33;
  }
  header();
  var CH_W=48, CH_H=56, GAP=3, PER=Math.max(1,Math.floor((C2-8+GAP)/(CH_W+GAP)));
  ord.forEach(function(k){
    var D=by[k], reads=D.filter(function(e){return e.glucose!=null});
    var ins=D.filter(function(e){return e.apidra>0||e.tresiba>0});
    var A=D.filter(function(e){return e.apidra>0}), Tr=D.filter(function(e){return e.tresiba>0});
    var kets=D.filter(function(e){return e.ketT}), nrows=Math.max(1,Math.ceil(reads.length/PER)), hR=nrows*(CH_H+GAP)+8, nCR=D.filter(function(e){return e.corr&&e.apidra>0}).length, corrH=nCR?nCR*36+4:0, ketH=kets.length?kets.length*14+4:0, hc=Math.max(58,hR), hb=Math.max(hc,corrH+ketH+6), h=hb;
    if(y+h>PH-M-18){newPage(); header()}
    var ld=new Date(D[0].d.getTime()-SHIFT);
    /* row bg + separators */
    cx.strokeStyle='#E1E8EC'; cx.lineWidth=0.8; cx.beginPath(); cx.moveTo(M,y+h+2); cx.lineTo(R,y+h+2); cx.stroke();
    T(ld.toLocaleDateString(LOC,{weekday:'long'}),R-8,y+hc/2-11,16.5,700,'#17303B');
    T(ld.toLocaleDateString(LOC,{day:'numeric',month:'long',year:'numeric'}),R-8,y+hc/2+11,12.5,400,'#3F505A');
    /* readings chips, right to left */
    reads.forEach(function(e,i){
      var col=i%PER, row=Math.floor(i/PER), x=R-C1-4-(col+1)*CH_W-col*GAP, yy=y+4+row*(CH_H+GAP), st=status(e.glucose,e.slot)[0];
      var bg=st==='low'?'#FBE3E1':st==='high'?'#FCEBD3':'#E6F4EC', fg=st==='low'?'#B3261E':st==='high'?'#A85A00':'#1E7F47';
      rr(x,yy,CH_W,CH_H,6,bg);
      var vt=String(e.glucose)+(st==='low'?'↓':st==='high'?'↑':''), vf=19; cx.font='700 '+vf+'px '+FF; while(vf>12&&cx.measureText(vt).width>CH_W-5){vf-=.5; cx.font='700 '+vf+'px '+FF} T(vt,x+CH_W/2,yy+16,vf,700,fg,'center');
      var sl=slotLbl(e), fs=9.6; cx.font='500 '+fs+'px '+FF; while(fs>5.8&&cx.measureText(sl).width>CH_W-3){fs-=.2; cx.font='500 '+fs+'px '+FF} T(sl,x+CH_W/2,yy+33,fs,500,'#3F505A','center'); T(timeStr(e.d),x+CH_W/2,yy+46,8.6,500,'#55656f','center');
    });
    if(!reads.length)T('—',R-C1-12,y+hc/2,11,400,'#98A6AE');
    /* only correction doses (the fixed doses are in the top tiles) */
    var CR=D.filter(function(e){return e.corr&&e.apidra>0});
    CR.forEach(function(e,i){var cy=y+4+i*36+17;
      T(fmt(e.apidra),M+CA/2,cy-11,15,700,'#C2410C','center'); T('وحدة',M+CA/2,cy+2,8.5,400,'#55656f','center'); T(timeStr(e.d),M+CA/2,cy+13,8,400,'#7A8A93','center')});
    if(kets.length){
      var ky=y+4+corrH+(CR.length?3:0);
      kets.forEach(function(e,i){var lv=ketLevel(e.ketT,e.ketV)[0], col=lv==='danger'?'#B3261E':lv==='watch'?'#A85A00':'#1E7F47', yy=ky+i*14+6;
        var tx='كيتون '+(e.ketT==='b'?'\u202A'+e.ketV+'\u202C':({neg:'سالب',small:'قليل',mod:'متوسط',large:'كبير'}[e.ketV]||'')), fs=9.5; cx.font='700 '+fs+'px '+FF; while(fs>6&&cx.measureText(tx).width>CA-2){fs-=.3; cx.font='700 '+fs+'px '+FF}
        T(tx,M+CA/2,yy,fs,700,col,'center')});
    }
    y+=h+8;
  });
  /* sensor-style curve of the period's readings, at the end of the report */
  (function(){
    var end=r.from+r.days*DAY, P=E.filter(function(e){var t=e.d.getTime(); return e.glucose!=null&&t>=r.from&&t<end}).sort(function(a,b){return a.d-b.d});
    if(P.length<1)return;
    var CHH=262; if(y+CHH+40>PH-M-18){newPage()}
    var hi=settings.high, lo=settings.low, vv=P.map(function(p){return p.glucose});
    var yMin=Math.max(0,Math.min(50,Math.floor((Math.min.apply(null,vv)-10)/50)*50)), yMax=Math.max(hi+50,Math.ceil((Math.max.apply(null,vv)+10)/50)*50);
    T('منحنى السكر في الفترة',R-4,y+10,13.5,700,'#17303B'); y+=24;
    var L=M+34, Rr=R-6, Tp=y+4, Bt=y+CHH-48, span=end-r.from;
    function X(t){return L+(t-r.from)/span*(Rr-L)} function Y(v){return Tp+(yMax-v)/(yMax-yMin)*(Bt-Tp)}
    cx.fillStyle='#E6F4EC'; cx.fillRect(L,Y(hi),Rr-L,Y(lo)-Y(hi));
    cx.lineWidth=0.6; for(var v=Math.ceil(yMin/50)*50;v<=yMax;v+=50){cx.strokeStyle='#D9E2E7'; cx.beginPath(); cx.moveTo(L,Y(v)); cx.lineTo(Rr,Y(v)); cx.stroke(); if(v!==FAST_RNG.hi)T(String(v),L-5,Y(v),8.5,400,'#55656f','right')}
    cx.lineWidth=1.1; cx.setLineDash([4,3]); cx.strokeStyle='#E0A030'; cx.beginPath(); cx.moveTo(L,Y(hi)); cx.lineTo(Rr,Y(hi)); cx.stroke(); cx.strokeStyle='#D9534F'; cx.beginPath(); cx.moveTo(L,Y(lo)); cx.lineTo(Rr,Y(lo)); cx.stroke(); cx.setLineDash([]);
    if(FAST_RNG.hi>yMin&&FAST_RNG.hi<yMax){cx.lineWidth=1; cx.setLineDash([1.5,3.5]); cx.lineCap='round'; cx.strokeStyle='rgba(47,111,143,.6)'; cx.beginPath(); cx.moveTo(L,Y(FAST_RNG.hi)); cx.lineTo(Rr,Y(FAST_RNG.hi)); cx.stroke(); cx.setLineDash([]); T(String(FAST_RNG.hi),L-5,Y(FAST_RNG.hi),8.5,400,'#2F6F8F','right')}
    var nD=r.days, ls=nD<=7?1:Math.ceil(nD/8);
    for(var k=0;k<nD;k+=ls){var mid=r.from+k*DAY+DAY/2, dd=new Date(mid-SHIFT), lab=nD<=7?WD[dd.getDay()]:(dd.getDate()+'/'+(dd.getMonth()+1));
      cx.strokeStyle='#98A6AE'; cx.beginPath(); cx.moveTo(X(r.from+k*DAY),Bt); cx.lineTo(X(r.from+k*DAY),Bt+4); cx.stroke(); T(lab,X(mid),Bt+14,8.5,400,'#55656f','center')}
    var segs=[], cur=[]; P.forEach(function(p,i){ if(i&&p.d-P[i-1].d>14*36e5){segs.push(cur); cur=[]} cur.push([X(p.d.getTime()),Y(p.glucose)]) }); segs.push(cur);
    cx.strokeStyle='#17303B'; cx.lineWidth=1.8; cx.lineJoin='round'; cx.lineCap='round';
    segs.forEach(function(sg){ if(sg.length<2)return; var n=sg.length, dx=[], m=[], t=[], i;
      for(i=0;i<n-1;i++){dx[i]=sg[i+1][0]-sg[i][0]; m[i]=(sg[i+1][1]-sg[i][1])/(dx[i]||1)}
      t[0]=m[0]; t[n-1]=m[n-2]; for(i=1;i<n-1;i++){t[i]=m[i-1]*m[i]<=0?0:(m[i-1]+m[i])/2}
      cx.beginPath(); cx.moveTo(sg[0][0],sg[0][1]);
      for(i=0;i<n-1;i++){var h=dx[i]/3; cx.bezierCurveTo(sg[i][0]+h,sg[i][1]+t[i]*h,sg[i+1][0]-h,sg[i+1][1]-t[i+1]*h,sg[i+1][0],sg[i+1][1])}
      cx.stroke()});
    cx.fillStyle='#17303B'; P.forEach(function(p){cx.beginPath(); cx.arc(X(p.d.getTime()),Y(p.glucose),P.length>60?1.6:2.6,0,6.2832); cx.fill()});
    T('من القراءات المسجّلة. المنطقة الخضراء: من '+lo+' إلى '+hi+' mg/dL.',R-4,y+CHH-20,9,400,'#55656f');
    T('قراءة الصائم: من '+FAST_RNG.lo+' إلى '+FAST_RNG.hi+' mg/dL.',R-4,y+CHH-7,9,400,'#55656f');
    y+=CHH+8;
  })();
  /* footers */
  pages.forEach(function(c,i){var g=c.getContext('2d'); g.direction='rtl'; g.textBaseline='middle'; g.font='400 9.5px '+FF; g.fillStyle='#8A99A2'; g.textAlign='center'; g.fillText('صفحة '+(i+1)+' من '+pages.length+'  ·  ملخص من تسجيلات الأهل للمتابعة، والقرارات العلاجية للدكتور',PW/2,PH-14)});
  var jpegs=await Promise.all(pages.map(function(c){return new Promise(function(res){c.toBlob(function(b){b.arrayBuffer().then(function(ab){res(new Uint8Array(ab))})},'image/jpeg',0.92)})}));
  return makePdf(jpegs,PW*SC,PH*SC);
}
document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-sk]'); if(!b||!b.closest('#report,#msd-report'))return; siteKind=b.dataset.sk; buildReport()});
$('#pdfview').addEventListener('click',async function(){
  var r=rangeInputs(); if(!r){toast('اختر فترة صحيحة'); return}
  var E=periodEntries(r); if(!E.length){toast('لا توجد تسجيلات في هذه الفترة'); return}
  var btn=this, tl=btn.querySelector('b'), old=tl.textContent; btn.disabled=true; tl.textContent='بجهّز الملف…';
  var w=null; try{w=window.open('','_blank')}catch(e){}
  try{
    var blob=await buildDoctorPdf(E,r), url=URL.createObjectURL(blob);
    if(w&&!w.closed){w.location.href=url}
    else{var a=document.createElement('a'); a.href=url; a.target='_blank'; a.download='sugar-report-'+$('#rfrom').value+'_'+$('#rto').value+'.pdf'; document.body.appendChild(a); a.click(); a.remove()}
    setTimeout(function(){URL.revokeObjectURL(url)},60000);
  }catch(e){if(w)try{w.close()}catch(x){} toast('تعذّر تجهيز الملف. حاول مرة أخرى.')}
  btn.disabled=false; tl.textContent=old;
});
var shareBlob=null;
$('#pdfshare').addEventListener('click',async function(){
  var btn=this, tl=btn.querySelector('b'), old='مشاركة التقرير (واتساب)';
  var name='sugar-report.pdf';
  async function doShare(blob){
    var f=new File([blob],name,{type:'application/pdf'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'تقرير السكر'}); return true}
    return false;
  }
  try{
    if(shareBlob){var b0=shareBlob; shareBlob=null; tl.textContent=old; await doShare(b0); return}
    var r=rangeInputs(); if(!r){toast('اختر فترة صحيحة'); return}
    var E=periodEntries(r); if(!E.length){toast('لا توجد تسجيلات في هذه الفترة'); return}
    btn.disabled=true; tl.textContent='بجهّز الملف…';
    var blob=await buildDoctorPdf(E,r); name='sugar-report-'+$('#rfrom').value+'_'+$('#rto').value+'.pdf';
    btn.disabled=false;
    try{
      if(!(await doShare(blob))){toast('المشاركة غير متاحة هنا. استخدم زر PDF'); tl.textContent=old}
      else tl.textContent=old;
    }catch(e){
      if(e&&e.name==='AbortError'){tl.textContent=old; return}
      shareBlob=blob; tl.textContent='الملف جاهز. اضغط هنا للمشاركة';
    }
  }catch(e){
    btn.disabled=false; tl.textContent=old;
    if(!(e&&e.name==='AbortError'))toast('تعذّر تجهيز الملف. حاول مرة أخرى.');
  }
});
/* ---------- Excel export (real .xlsx, built in the browser) ---------- */
var CRC_T=(function(){var t=[],c,n,k; for(n=0;n<256;n++){c=n; for(k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0} return t})();
function crc32(b){var c=0xFFFFFFFF; for(var i=0;i<b.length;i++)c=CRC_T[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0}
function zipStore(files){
  var enc=new TextEncoder(), parts=[], cen=[], off=0;
  function u16(n){return [n&255,(n>>8)&255]} function u32(n){return [n&255,(n>>8)&255,(n>>16)&255,(n>>>24)&255]}
  files.forEach(function(f){
    var name=enc.encode(f[0]), data=enc.encode(f[1]), crc=crc32(data);
    var lh=[].concat(u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0));
    parts.push(new Uint8Array(lh),name,data);
    cen.push([].concat(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off)),name);
    off+=lh.length+name.length+data.length;
  });
  var cs=0, cparts=[]; cen.forEach(function(c){var a=c instanceof Uint8Array?c:new Uint8Array(c); cparts.push(a); cs+=a.length});
  var end=new Uint8Array([].concat(u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cs),u32(off),u16(0)));
  return new Blob(parts.concat(cparts,[end]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xe(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')}
function buildXlsx(E,r){
  var COLS=['التاريخ','الوقت','وقت القياس','السكر (mg/dL)','أبيدرا (وحدات)','ترسيبا (وحدات)','الأكل','كارب (جم)','جرعة تصحيح','ملاحظة'], NC=COLS.length;
  var W=[14,11,16,14,14,14,38,11,13,30];
  function col(i){return String.fromCharCode(65+i)}
  var rowsX=[], merges=[], ri=0;
  function cell(i,v,st){ if(v===''||v==null)return '<c r="'+col(i)+(ri+1)+'" s="'+st+'"/>'; return typeof v==='number'?'<c r="'+col(i)+(ri+1)+'" s="'+st+'"><v>'+v+'</v></c>':'<c r="'+col(i)+(ri+1)+'" s="'+st+'" t="inlineStr"><is><t xml:space="preserve">'+xe(v)+'</t></is></c>'}
  function pushRow(cells,ht){ri++; rowsX.push('<row r="'+ri+'"'+(ht?' ht="'+ht+'" customHeight="1"':'')+'>'+cells.join('')+'</row>')}
  ri=0; rowsX.push(''); rowsX.pop();
  // title rows
  ri=0; pushRow([cell(0,'سجل متابعة السكر',7)].concat(Array.apply(null,Array(NC-1)).map(function(_,i){return cell(i+1,'',7)})),26); merges.push('A1:'+col(NC-1)+'1');
  pushRow([cell(0,'الفترة: من '+dayFull(r.a)+' إلى '+dayFull(r.b)+' ('+r.days+' يوم)',8)].concat(Array.apply(null,Array(NC-1)).map(function(_,i){return cell(i+1,'',8)})),20); merges.push('A2:'+col(NC-1)+'2');
  pushRow(COLS.map(function(c,i){return cell(i,c,1)}),30);
  var headRow=ri;
  var by={}, ord=[]; E.slice().sort(dayOrder).forEach(function(e){var k=lk(e.d); if(!by[k]){by[k]=[]; ord.push(k)} by[k].push(e)});
  ord.forEach(function(k){
    var G=by[k], gs=G.filter(function(e){return e.glucose!=null}).map(function(e){return e.glucose}), ap=G.reduce(function(a,e){return a+(e.apidra>0?e.apidra:0)},0), tr=G.reduce(function(a,e){return a+(e.tresiba>0?e.tresiba:0)},0);
    var sum=[dlog(G[0].d)]; if(gs.length)sum.push('متوسط السكر '+Math.round(avgOf(gs))); sum.push('أبيدرا '+fmt(ap)+' وحدة'); if(tr>0)sum.push('ترسيبا '+fmt(tr)+' وحدة');
    pushRow([cell(0,sum.join('   |   '),2)].concat(Array.apply(null,Array(NC-1)).map(function(_,i){return cell(i+1,'',2)})),22); merges.push('A'+ri+':'+col(NC-1)+ri);
    G.forEach(function(e){
      var st=e.glucose!=null?status(e.glucose,e.slot)[0]:'', gst=st==='low'?5:st==='high'?6:4;
      pushRow([cell(0,(function(x){return pad(x.getDate())+'/'+pad(x.getMonth()+1)+'/'+x.getFullYear()})(new Date(e.d.getTime()-SHIFT)),3),cell(1,timeStr(e.d),3),cell(2,slotLbl(e),3),
        cell(3,e.glucose==null?'':e.glucose,gst),cell(4,e.apidra>0?e.apidra:'',4),cell(5,e.tresiba>0?e.tresiba:'',4),
        cell(6,(e.meal||[]).map(function(m){return m.n+(m.u?' — '+qtxt(m.q,m.u):(m.q!==1?' ×'+fmt(m.q):''))+(m.x===1?' (كارب غير معروف)':m.x===2?' (كارب غير مؤكد)':'')}).join(' + '),9),cell(7,e.cx?(e.carbs>0?e.carbs+'+ (ناقص)':'ناقص'):(e.carbs>0?e.carbs:''),4),
        cell(8,e.corr&&e.apidra>0?'نعم':'',3),cell(9,e.note||'',9)]);
    });
  });
  var sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="'+headRow+'" topLeftCell="A'+(headRow+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'+W.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'}).join('')+'</cols><sheetData>'+rowsX.join('')+'</sheetData><mergeCells count="'+merges.length+'">'+merges.map(function(m){return '<mergeCell ref="'+m+'"/>'}).join('')+'</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>';
  var B='<border><left style="thin"><color rgb="FFCFD8DD"/></left><right style="thin"><color rgb="FFCFD8DD"/></right><top style="thin"><color rgb="FFCFD8DD"/></top><bottom style="thin"><color rgb="FFCFD8DD"/></bottom></border>';
  var styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="6"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF17303B"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFB3261E"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFA85A00"/><name val="Arial"/></font><font><b/><sz val="15"/><color rgb="FF0D7480"/><name val="Arial"/></font></fonts>'+
   '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D7480"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3EEF3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFBE3E1"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFCEBD3"/></patternFill></fill></fills>'+
   '<borders count="2"><border><left/><right/><top/><bottom/></border>'+B+'</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">'+
   '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
   '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'+
   '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'+
   '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'+
   '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>'+
   '</cellXfs></styleSheet>';
  return zipStore([
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="سجل السكر" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',styles],
    ['xl/worksheets/sheet1.xml',sheet]
  ]);
}
$('#csv').addEventListener('click',function(){
  var r=rangeInputs(); if(!r){toast('اختر فترة صحيحة'); return}
  var E=periodEntries(r); if(!E.length){toast('لا توجد تسجيلات في هذه الفترة'); return}
  var a=document.createElement('a'); a.href=URL.createObjectURL(buildXlsx(E,r));
  a.download='sugar-log-'+$('#rfrom').value+'_'+$('#rto').value+'.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
});
$('#slot').addEventListener('change',function(){foodGrpManual=false; try{slotLink(); syncInj()}catch(_){} try{rebuildFoodPick()}catch(_){} syncCorr(); renderHint(prep()); renderPresets(); updateCalc()});
$('#g').addEventListener('input',function(){var v=this.value.replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-0x660)}).replace(/[\u06F0-\u06F9]/g,function(c){return String(c.charCodeAt(0)-0x6F0)}).replace(/\D/g,'').slice(0,3); if(v!==this.value)this.value=v});
$('#g').addEventListener('input',function(){gmsg(); updateCalc()});
$('#t').addEventListener('input',function(){renderHint(prep())});
$('#dt').addEventListener('change',updateCalc);

var editingId=null;
function setEditing(id){
  editingId=id; $('#dtf').hidden=!id; if(id)$('#tdf').hidden=true; $('#editbar').hidden=!id; $('#save').textContent=id?'حفظ التعديل':'حفظ التسجيل';
}
function cancelEdit(){
  setEditing(null);
  ['g','a','t','n','m1n','m1c','m2n','m2c'].forEach(function(i){$('#'+i).value=''});
  $('#needle').value=''; $('#needleT').value=''; $('#site').value=''; $('#ttime').value=''; imode=defMode(); lastMode=null; keepSlot=null; clearKet(); setSupp([]); syncInj();
  mealItems=[]; renderMeal(); tAsked=false; slotTouched=false; $('#slot').value=defaultSlot(); setNow(); $('#ferr').textContent=''; render();
}
function startEdit(id){
  var e=entries.filter(function(x){return x.id===id})[0]; if(!e)return;
  setEditing(id);
  $('#slot').value=e.slot||defaultSlot();
  $('#g').value=e.glucose==null?'':String(e.glucose);
  $('#a').value=e.apidra>0?String(e.apidra):'';
  $('#t').value=e.tresiba>0?String(e.tresiba):'';
  tAsked=e.tresiba>0;
  $('#n').value=e.note||'';
  $('#needle').value=e.apidra>0?(e.needle||''):''; $('#needleT').value=e.tresiba>0?penNeedle(e,'t')||'':''; $('#site').value=e.site||''; $('#ttime').value=e.tresibaTime||''; imode=e.slot==='sn'?'nofood':e.corr&&e.apidra>0?'corr':(e.apidra>0||(e.meal&&e.meal.length))?'meal':e.tresiba>0?'tres':PREMEAL.indexOf(e.slot)>=0?'meal':'read'; keepSlot=e.slot; slotKey=''; $('#slot').value=e.slot||defaultSlot(); setSupp(e.supp); syncInj(); if(e.slot&&e.slot!=='sn')$('#slot').value=e.slot; syncCorr();
  clearKet(); if(e.ketT){$('#kbox').hidden=false; $('#showkt').textContent='إلغاء'; $('#showk').setAttribute('aria-pressed','true'); $('#kt').value=e.ketT; if(e.ketT==='u')$('#ku').value=e.ketV; else $('#kv').value=e.ketV; ketUI()}
  ['m1n','m1c','m2n','m2c'].forEach(function(i){$('#'+i).value=''});
  mealItems=(e.meal||[]).map(function(m,i){var c=m.x===1?null:(Number(m.c)||0); return {k:'ed'+i,fk:m.n,name:m.n,disp:m.n,d:m.d||'',dunk:!m.d,drev:'',raw:'',d0:m.x===2?'':(m.d||''),pend:m.x===2,w:0,c:c,est:false,q:Number(m.q)||1,mode:'n',gr:0,fruit:false,editc:false,u:m.u||'',step:m.u?0.5:0.5,src:'',bu:m.u||'',bc:c,bw:0,alts:[],cur:0}});
  renderMeal();
  $('#dt').value=toLocalInput(new Date(e.ts));
  var det=$('#dt').closest('details'); if(det)det.open=true;
  go('add'); render(); setSupp((e.supp||[]).reduce(function(r,x){return r.concat(x==='vit'?['calmag','d3']:[x])},[])); toast('عدّل وبعدين اضغط حفظ التعديل'); [0,120,350].forEach(function(d){setTimeout(function(){var f=$('#f'); if(f)f.scrollIntoView({block:'start'})},d)});
}
$('#editcancel').addEventListener('click',cancelEdit);
/* gentle check against the doctor's own numbers; it only asks the person to confirm, it never changes or suggests a dose */
function askC(msg,yes,no){
  return new Promise(function(res){
    var ov=document.createElement('div'); ov.className='askov'; ov.dir='rtl'; ov.setAttribute('role','alertdialog'); ov.setAttribute('aria-modal','true');
    ov.innerHTML='<div class="askc"><p class="askm"></p><div class="aska"><button type="button" class="asky"></button><button type="button" class="askn"></button></div></div>';
    ov.querySelector('.askm').textContent=msg; ov.querySelector('.asky').textContent=yes||'تأكيد'; ov.querySelector('.askn').textContent=no||'إلغاء';
    var done=false; function fin(v){if(done)return; done=true; document.removeEventListener('keydown',kd,true); ov.remove(); res(v)}
    function kd(e){if(e.key==='Escape'){e.preventDefault(); fin(false)}}
    ov.addEventListener('click',function(e){if(e.target===ov)fin(false)});
    ov.querySelector('.asky').addEventListener('click',function(){fin(true)});
    ov.querySelector('.askn').addEventListener('click',function(){fin(false)});
    document.addEventListener('keydown',kd,true);
    document.body.appendChild(ov); try{ov.querySelector('.askn').focus()}catch(_){}
  });
}
function doseGuard(g,a,t,ed){
  if(t>0&&!(ed&&ed.tresiba===t)){
    var tr=fixedDoses(entries).tr;
    if(tr>0&&Math.abs(t-tr)>Math.max(2,tr*0.3))return 'جرعة ترسيبا '+fmt(t)+' تختلف عن جرعتك المعتادة '+fmt(tr)+'.';
  }
  if(g!=null&&!(ed&&ed.glucose===g)&&(g<40||g>450))return 'قراءة السكر '+g+' خارج النطاق المعتاد.';
  return '';
}
$('#f').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var err=$('#ferr'); err.textContent='';
  var slot=(imode==='nofood'||(isSnack()&&!editingId))?'sn':imode==='tres'?'bed':(imode==='corr'&&!editingId)?'other':curSlot(), g=num($('#g').value), a=((isSnack()&&!editingId&&!settings.carbMode)?null:num($('#a').value)), t=num($('#t').value), note=($('#n').value||'').trim();
  var tdv=$('#tdt').value; if(!editingId)setNow();
  var d=new Date($('#dt').value);
  if(imode==='tres'&&!editingId&&tdv){var td=new Date(tdv); if(!isNaN(td)){if(td.getTime()>Date.now()+60000){err.textContent='وقت الجرعة في المستقبل. راجع اليوم والوقت.'; return} d=td}}
  if((imode==='corr'||imode==='tres')&&!editingId)g=null;
  if(isNaN(g)||isNaN(a)||isNaN(t)){err.textContent='توجد خانة فيها رقم غير مفهوم. اكتب أرقامًا فقط.'; return}
  if(g!=null&&(g<20||g>600)){err.textContent='يجب أن تكون قراءة السكر بين 20 و600. راجع الرقم.'; return}
  if(a!=null&&(a<0||a>50)){err.textContent='جرعة أبيدرا غير معتادة. راجع الرقم.'; return}
  if(t!=null&&(t<0||t>100)){err.textContent='جرعة ترسيبا غريبة. راجع الرقم.'; return}
  if(isNaN(d)){err.textContent='التاريخ والوقت غير صحيحين.'; return}
  var items=allMeal().filter(function(m){return (m.name&&m.name.trim())||m.fruit}).map(function(m){
    var nm=m.fruit?('فاكهة'+(m.name.trim()?': '+m.name.trim():'')):m.name.trim();
    var o;
    if(m.mode==='g')o={n:nm+' ('+fmt(m.gr)+' جم)',q:1,c:m.c==null?0:r4(itemQ(m)*m.c)};
    else{o={n:nm,q:m.q,c:m.c==null?0:m.c}; if(m.u&&!m.fruit)o.u=m.u}
    if(m.d&&!m.fruit)o.d=String(m.d).slice(0,40);
    if(m.c==null)o.x=1; else if(m.pend)o.x=2;
    return o;
  });
  var noExtra=imode==='corr'&&!editingId;
  var supp=noExtra?[]:getSupp().filter(function(k){return !suppDoneToday(k)}), ket=readKet();
  if(!ket.ok){err.textContent='يجب أن تكون نتيجة الكيتون (دم) رقمًا بين 0 و15.'; $('#kv').focus(); return}
  if(!editingId&&ket.t&&g==null&&!(a>0)&&!(t>0)&&!items.length&&imode!=='tres'&&imode!=='nofood'&&imode!=='corr')slot='other';
  if(imode==='tres'&&!(t>0)){err.textContent='اكتب جرعة ترسيبا.'; $('#t').focus(); return}
  var edE=editingId?entries.filter(function(x){return x.id===editingId})[0]:null;
  if(t>0&&isNight()&&(!editingId||(edE&&lk(new Date(edE.ts))===lk(new Date())))){
    var pend=[].filter.call(document.querySelectorAll('#supp .chip'),function(b){return !b.disabled&&!b.closest('[hidden]')&&b.getAttribute('aria-pressed')!=='true'}).map(function(b){return (SUPPS.filter(function(x){return x[0]===b.dataset.supp})[0]||[])[1]||''});
    if(pend.length){err.textContent='قبل تسجيل ترسيبا علّم أنك أخذت: '+pend.join('، ')+'.'; var sb=$('#supp'); var dd=sb&&sb.closest('details'); if(dd)dd.open=true; if(sb&&sb.scrollIntoView)sb.scrollIntoView({block:'center',behavior:'smooth'}); return}
  }
  if(imode==='nofood'&&!items.length){err.textContent='اختر السناك الذي أكلته.'; return}
  if(/^(bf|ln|dn)_(before|after)$/.test(slot)&&imode!=='corr'&&imode!=='tres'&&imode!=='nofood'&&!items.length&&(!editingId||(edE&&edE.meal&&edE.meal.length))&&!(/_after$/.test(slot)&&entries.some(function(e){return e.id!==editingId&&e.meal&&e.meal.length&&lk(new Date(e.ts))===lk(d)&&e.slot&&e.slot.slice(0,2)===slot.slice(0,2)}))){
    err.textContent='اكتب الوجبة التي أكلتها: قبل أو بعد أي وجبة (غير السناك) لا بد من تسجيل وجبة.'; return}
  if(PREMEAL.indexOf(slot)>=0&&imode!=='read'){
    var miss=[], isC=$('#corr').checked;
    if(isC){}
    else if(g==null&&!items.length)miss.push('قراءة السكر أو الأكل');
    else if(g==null&&imode==='meal'&&(!editingId||(edE&&edE.glucose!=null)))miss.push('قراءة السكر');
    if(!(a>0)&&!isC)miss.push('جرعة أبيدرا');
    if(a>0){if(!$('#needle').value)miss.push('سن القلم'); if(!$('#site').value)miss.push('مكان الحقن')}
    if(miss.length){err.textContent='قبل الوجبة يجب أن تسجّل: '+miss.join('، ')+'.'; return}
  }
  if(a>0&&!$('#needle').value){err.textContent='اختر سن قلم أبيدرا (جديد أم نفس السن).'; $('#needle').focus(); return}
  if(t>0&&!$('#needleT').value){err.textContent='اختر سن قلم ترسيبا (جديد أم نفس السن).'; $('#needleT').focus(); return}
  if((a>0||t>0)&&!$('#site').value){err.textContent='اختر مكان الحقن ليُحفظ التسجيل كاملًا.'; $('#site').focus(); return}
  if($('#corr').checked&&!(a>0)){err.textContent='في جرعة التصحيح يجب أن تكتب عدد وحدات الأبيدرا.'; $('#a').focus(); return}
  if(a>0&&!items.length&&!$('#corr').checked&&!editingId){err.textContent='الأبيدرا مع الأكل تستلزم اختيار الأكل. وإن كانت جرعة تصحيح دون أكل فاختر "تصحيح" من الأعلى.'; $('#modebar').scrollIntoView({block:'center'}); return}
  if(imode==='read'&&g==null&&(!editingId||(edE&&edE.glucose!=null))){err.textContent='اكتب قراءة السكر.'; $('#g').focus(); return}
  if(g==null&&!(a>0)&&!(t>0)&&!items.length&&!supp.length&&!ket.t){err.textContent='اكتب قراءة سكر أو جرعة أو أكل أو مكملات على الأقل.'; return}
  var liveItems=allMeal().filter(function(m){return (m.name&&m.name.trim())||m.fruit}), carbs=r1(mealCarbs(liveItems)), cx=unkItems(liveItems).length>0;
  if(!editingId&&!forceDup){
    var dup=entries.filter(function(e){var x=new Date(e.ts); return Math.abs(x-d)<=20*60000&&e.slot===slot&&((g!=null&&e.glucose===g)||(a>0&&e.apidra===a)||(t>0&&e.tresiba===t))})[0];
    if(dup){err.textContent='يوجد تسجيل مشابه سُجّل الساعة '+timeStr(new Date(dup.ts))+'. ربما سجّله شخص آخر.'; return}
    var trd=t>0?entries.filter(function(e){var x=new Date(e.ts); return e.tresiba>0&&lk(x)===lk(d)})[0]:null;
    var _th=trd?new Date(trd.ts).getHours():0, _nh=d.getHours(), _eve=!settings.tresAm&&(_nh>=16||_nh<4)&&_th>=4&&_th<16; if(_eve)trd=null;
    if(trd){err.textContent='جرعة ترسيبا مسجّلة بالفعل لهذا اليوم (الساعة '+timeStr(new Date(trd.ts))+'). لا يمكن تسجيلها مرتين.'; return}
  }
  var gmsg=doseGuard(g,a,t,edE);
  if(gmsg&&!(await askC(gmsg+'\n\nهل الرقم صحيح؟','نعم، الرقم صحيح','لا، سأراجعه')))return;
  var btn=$('#save'); btn.disabled=true; sndUnlock();
  try{
    if(window.hap)window.hap();
    var docNew={id:editingId||undefined,ts:d.toISOString(),slot:slot,glucose:g,apidra:a>0?a:null,tresiba:t>0?t:null,carbs:carbs>0?carbs:null,cx:cx?true:undefined,sn:((cgSn!=null&&cgSn===g)||(editingId&&(entries.find(function(x){return x.id===editingId})||{}).sn&&(entries.find(function(x){return x.id===editingId})||{}).glucose===g))?true:undefined,meal:items,note:note,needle:a>0?($('#needle').value||null):null,needleT:t>0?($('#needleT').value||null):null,site:(a>0||t>0)?($('#site').value||null):null,supp:supp,tresibaTime:t>0?(pad(d.getHours())+':'+pad(d.getMinutes())):null,corr:(a>0&&!items.length)?$('#corr').checked:false,ketT:ket.t,ketV:ket.v}; await addEntry(docNew); forceDup=false; var undoId=editingId?null:docNew.id;
    ['g','a','t','n','m1n','m1c','m2n','m2c'].forEach(function(i){$('#'+i).value=''}); cgSn=null;
    var wasEdit=!!editingId; setEditing(null); $('#needle').value=''; $('#needleT').value=''; $('#site').value=''; $('#ttime').value=''; imode=defMode(); lastMode=null; keepSlot=null; clearKet(); setSupp([]); syncInj();
    mealItems=[]; renderMeal(); tAsked=false; slotTouched=false; $('#slot').value=defaultSlot();
    setNow(); if(cx)toast('حُفظ. تنبيه: كارب الوجبة غير مكتمل لوجود صنف مجهول الكارب'); else if(undoId)showUndo(undoId,lastQueued); else toast(lastQueued?'حُفظ على الهاتف وسيُرسل عند عودة الإنترنت':'تم التعديل'); render(); if(wasEdit)go('log');
    if(g!=null)window.scrollTo({top:0,behavior:'smooth'});
    snd(g!=null&&g<settings.low?'low':'ok');
    try{if(!wasEdit)checkRepeat(docNew,items)}catch(_){}
  }catch(e){
    err.textContent=e&&e.code==='auth'?'تغيّر الرقم السري. أغلق الصفحة وافتحها من جديد.':'تعذّر الحفظ. تأكّد من الإنترنت وحاول مرة أخرى.';
  }finally{btn.disabled=false}
});

/* ---------- push + offline shell ---------- */

/* ---------- phone notifications: close when done; open the right field ---------- */
var _cnAt=0;
function clearNotifs(){
  if(!authed)return;
  var now=Date.now(); if(now-_cnAt<4000)return; _cnAt=now;
  var E=(typeof entries!=='undefined'?entries:[]), tk=lk(new Date()), yk=lk(new Date(now-DAY));
  function on(e,k){return lk(new Date(e.ts))===k}
  var lastG=0; E.forEach(function(e){if(e.glucose!=null){var t=new Date(e.ts).getTime(); if(t>lastG)lastG=t}});
  var done={
    fast:E.some(function(e){var hh=new Date(e.ts).getHours(); return on(e,tk)&&e.glucose!=null&&(e.slot==='fast'||(hh>=4&&hh<11))}),
    bed:E.some(function(e){var hh=new Date(e.ts).getHours(); hh=hh<4?hh+24:hh; return on(e,tk)&&e.glucose!=null&&(e.slot==='bed'||hh>=21)}),
    tres:E.some(function(e){return on(e,tk)&&e.tresiba>0}),
    trY:E.some(function(e){return on(e,yk)&&e.tresiba>0})||E.some(function(e){return on(e,tk)&&e.tresiba>0}),
    sp:SUPPS.length&&SUPPS.every(function(x){return suppDoneToday(x[0])}),
    med:settings.medGot===(tk||'').slice(0,7)
  };
  /* الإشعارات المحفوظة داخل الجرس: تتشال أول ما يتنفذ المطلوب (علاج شهري، قراءة صايم، ترسيبا...) */
  try{var _pl=pushList(), _kept=_pl.filter(function(x){
    var bb=String(x.k).split(':')[0], okk=false;
    if(bb==='fast'||bb==='cgmfast')okk=done.fast; else if(bb==='bed'||bb==='cgmbed')okk=done.bed;
    else if(bb==='tres'||bb==='trY'||bb==='med')okk=done[bb];
    else if(bb.indexOf('sp_')===0)okk=done.sp;
    else if(bb==='cgmr1'||bb==='cgmr2'||bb==='g-low'||bb==='g-high')okk=lastG>(x.at||0)+1000;
    return !okk});
    if(_kept.length!==_pl.length){pushSave(_kept); try{careSet(careN)}catch(_){}}}catch(_){}
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.getRegistration().then(function(reg){
    if(!reg||!reg.getNotifications)return;
    return reg.getNotifications().then(function(list){
      list.forEach(function(n){
        var b=String(n.tag||'').split(':')[0], ok=false;
        if(b==='fast'||b==='bed'||b==='tres'||b==='trY'||b==='med')ok=done[b];
        else if(b.indexOf('sp_')===0)ok=done.sp;
        else if(b==='g-low'||b==='g-high')ok=lastG>(n.timestamp||0)+1000;
        if(ok)n.close();
      });
    });
  }).catch(function(){});
}
var _spDone=false;
function stockPopup(){
  if(_spDone||!authed||role==='view')return; if(mode==='cloud'&&!settingsLoaded)return; if(typeof entries==='undefined')return;
  var tk=lk(new Date()); if(lsGet('ysg:stockpop','')===tk){_spDone=true; return}
  var rows=[], E=prep();
  [['A','أقلام أبيدرا'],['T','أقلام ترسيبا']].forEach(function(x){var i=penStock(x[0],E); if(!i)return; rows.push([x[1],(Math.round(i.left/30)/10)+' قلم'+(i.days!==null?' · يكفي '+i.days+' يومًا':'')])});
  suppList().forEach(function(x){var l=suppLeft(x); if(l!=null&&suppDaysLeft(x,l)<7)rows.push([x.n,'باقي '+stripsTxt(l,x.u,unW(x))])});
  var ni=needleInfo(E); if(ni)rows.push(['أسنان الأقلام','متبقٍّ '+Math.max(0,ni.left)]);
  var si=stripInfo(E); if(si)rows.push(['شرائط السكر','متبقٍّ '+Math.max(0,si.left)]);
  _spDone=true; if(!rows.length)return; lsSet('ysg:stockpop',tk);
  var d=document.createElement('div'); d.className='sdlg'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true');
  d.innerHTML='<div class="sdc"><h3>مخزون اليوم</h3><dl>'+rows.map(function(r){return '<div><dt>'+r[0]+'</dt><dd>'+esc(r[1])+'</dd></div>'}).join('')+'</dl><button type="button" class="primary">تمام</button></div>';
  d.addEventListener('click',function(e){if(e.target===d||e.target.tagName==='BUTTON')d.remove()}); document.body.appendChild(d); snd('bub');
}
function gotoVisit(){
  go('report');
  [0,200,600].forEach(function(d){setTimeout(function(){var v=$('#vnext'); if(!v)return; for(var x=v.closest('details');x;x=x.parentElement&&x.parentElement.closest('details'))x.open=true; v.scrollIntoView({block:'center'}); try{v.focus({preventScroll:true})}catch(_){}},d)});
}
function openFromNotif(tag){
  var b=String(tag||'').split(':')[0]; if(!authed||role==='view')return;
  if(b==='fast'||b==='bed'){go('add'); setMode('read'); $('#slot').value=b; syncInj(); showForm(); focusId('g')}
  else if(b==='cgmfast'||b==='cgmbed'||b==='cgmr1'||b==='cgmr2'){
    var sl2=b==='cgmfast'?'fast':b==='cgmbed'?'bed':'other';
    go('add'); setMode('read'); $('#slot').value=sl2; try{$('#slot').dispatchEvent(new Event('change'))}catch(_){} syncInj(); showForm();
    if(!(settings.cgm&&cgmReady)){focusId('g'); return}
    api({action:'cgm'}).then(function(r){
      if(r&&r.ok&&r.ageMin<=10){cgSn=Number(r.mg); var g=$('#g'); g.value=String(r.mg); g.dispatchEvent(new Event('input',{bubbles:true})); setTimeout(function(){var sv=$('#save'); if(sv&&!sv.disabled)sv.click()},50)}
      else{toast(r&&r.ok?'آخر قراءة قديمة. اكتبها يدويًا.':'تعذّرت القراءة من الحساس.'); focusId('g')}
    }).catch(function(x){toast(CGM_MSG[x&&x.code]||'تعذّرت القراءة من الحساس.'); focusId('g')});
  }
  else if(b==='tres'||b==='trY'){go('add'); setMode('tres'); if(b==='trY'){var yd=new Date(Date.now()-864e5); yd.setHours(22,0,0,0); $('#tdt').value=toLocalInput(yd)} showForm(); focusId('t')}
  else if(b.indexOf('sp_')===0){go('add'); setMode('read'); showForm(); [0,200,600].forEach(function(d){setTimeout(function(){var x=document.querySelector('.p-extra'); if(x){x.hidden=false; x.scrollIntoView({block:'center',behavior:'smooth'}); var sp=$('#supp'); if(sp)sp.classList.add('pulse')}},d)}); setTimeout(function(){var sp=$('#supp'); if(sp)sp.classList.remove('pulse')},2600)}
  else if(b==='med'){go('report'); [0,300,800].forEach(function(d){setTimeout(function(){var m=$('#medcard'); if(m){m.scrollIntoView({block:'center'})}},d)})}
  else if(b==='g-low'){go('add'); setMode('read'); focusId('g')}
  else if(b==='apd'||b==='nodose'||b==='hypo15'||b==='hypo30'||b==='low2h'){
    var tt=Number(String(tag).split(':')[1]), E2=(typeof entries!=='undefined'?entries:[]), en=null;
    E2.forEach(function(e){if(en)return; var d=Math.abs(new Date(e.ts).getTime()-tt); if(d<90e3)en=e});
    if(b==='nodose'&&en){go('add'); setMode('read'); startEdit(en.id); showFocusA(); return}
    go('add'); setMode('read');
    var AF={bf_before:'bf_after',ln_before:'ln_after',dn_before:'dn_after'}, sl='other';
    if(b==='apd'&&en){sl=AF[en.slot]||(function(){var h=new Date(en.ts).getHours(); return h<12?'bf_after':h<17?'ln_after':'dn_after'})()}
    var so=$('#slot'); if([].some.call(so.options,function(o){return o.value===sl}))so.value=sl; foodGrpManual=false; try{so.dispatchEvent(new Event('change'))}catch(_){} syncInj(); showForm(); focusId('g');
  }
  else if(b.indexOf('visit')===0){gotoVisit()}
  else if(b==='g-high'){
    var E=(typeof entries!=='undefined'?entries:[]), hi=null, tmax=0;
    E.forEach(function(e){if(e.glucose!=null){var t=new Date(e.ts).getTime(); if(t>tmax){tmax=t; hi=e}}});
    go('add'); setMode('read');
    if(hi&&hi.glucose>settings.high&&!(hi.apidra>0)&&Date.now()-tmax<4*3600e3){startEdit(hi.id)}
    showFocusA();
  }
}
function focusId(id){[0,150,500].forEach(function(d){setTimeout(function(){var a=$('#'+id); if(!a)return; try{a.focus({preventScroll:true})}catch(_){} if(d===500){a.classList.add('npulse'); setTimeout(function(){a.classList.remove('npulse')},3500)} var c=a.closest('.field')||a; c.scrollIntoView({block:'center',behavior:'smooth'})},d)})}
function showFocusA(){
  [0,150,500].forEach(function(d){setTimeout(function(){var a=$('#a'); if(!a)return; try{a.focus({preventScroll:true})}catch(_){} var c=a.closest('.field')||a; c.scrollIntoView({block:'center',behavior:'smooth'})},d)});
}
if('serviceWorker' in navigator){navigator.serviceWorker.addEventListener('message',function(ev){if(ev.data&&ev.data.ntf){try{pushAdd(ev.data.ntf,ev.data.t,ev.data.b,ev.data.at); careSet(careN)}catch(_){} openFromNotif(ev.data.ntf)}})}
window.addEventListener('load',function(){try{var sp=new URLSearchParams(location.search), q=sp.get('n'); if(q){try{pushAdd(q,sp.get('nt'),sp.get('nb'),+sp.get('na')||Date.now())}catch(_){} history.replaceState(null,'',location.pathname); var t0=0,iv=setInterval(function(){t0++; if((authed&&typeof entries!=='undefined'&&entries.length)||t0>25){clearInterval(iv); if(authed)openFromNotif(q)}},300)}}catch(_){}});

if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){}); setTimeout(pullDelivered,1500); setInterval(function(){if(!document.hidden)pullDelivered()},45000)}); document.addEventListener('visibilitychange',function(){if(!document.hidden)pullDelivered()})}
function b64uToU8(b){var p=(b+'===').slice(0,b.length+(4-b.length%4)%4).replace(/-/g,'+').replace(/_/g,'/'), r=atob(p), u=new Uint8Array(r.length); for(var i=0;i<r.length;i++)u[i]=r.charCodeAt(i); return u}
function pushSupported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
async function pushState(){
  var st=$('#pushst'), sw=$('#pushsw'), te={}; if(!st)return;
  if(!pushSupported()){st.textContent='غير متاحة هنا. افتح التطبيق من الأيقونة على الشاشة الرئيسية.'; sw.checked=false; sw.disabled=true; te.hidden=true; return}
  var sub=null; try{var reg=await navigator.serviceWorker.getRegistration(); sub=reg&&await reg.pushManager.getSubscription()}catch(_){}
  var perm=Notification.permission;
  sw.checked=!!sub&&perm==='granted'; sw.disabled=perm==='denied';
  st.textContent=perm==='denied'?'مقفولة من إعدادات الآيفون (الإعدادات ← متابعة السكر ← الإشعارات).':'';
  te.hidden=!sw.checked;
}
async function pushEnable(){
  var sw=$('#pushsw'); sw.disabled=true; var perm; try{perm=await Notification.requestPermission()}catch(_){perm='denied'}
  if(perm!=='granted'){sw.disabled=false; pushState(); return}
  try{
    var reg=await navigator.serviceWorker.ready, k=(await api({action:'vapid'})).key;
    var sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uToU8(k)});
    await api({action:'subscribe',sub:sub.toJSON()}); lsSet('ysg-pushep',sub.endpoint); toast('الإشعارات اتفعّلت');
  }catch(e){toast('تعذّر تفعيل الإشعارات. تأكّد من الإنترنت وحاول مرة أخرى.')}
  sw.disabled=false; pushState();
}
async function pushTest(){
  try{var reg=await navigator.serviceWorker.ready, sub=await reg.pushManager.getSubscription(); var r=await api({action:'testpush',endpoint:sub.endpoint}); toast(r.ok?'أُرسل إليك إشعار تجريبي':'تعذّر على الخادم الإرسال. جرّب تفعيلها من البداية.')}catch(e){toast('مقدرتش أجرّب الإشعار')}
}
async function pushOff(){
  $('#pushsw').disabled=true;
  try{var reg=await navigator.serviceWorker.ready, sub=await reg.pushManager.getSubscription(); if(sub){try{await api({action:'unsubscribe',endpoint:sub.endpoint})}catch(_){} await sub.unsubscribe(); lsSet('ysg-pushep','')}}catch(_){}
  $('#pushsw').disabled=false; pushState();
}
async function pushSync(){
  if(!pushSupported()||Notification.permission!=='granted'||!role||mode!=='cloud')return;
  try{var reg=await navigator.serviceWorker.ready, sub=await reg.pushManager.getSubscription(); if(sub){await api({action:'subscribe',sub:sub.toJSON()}); lsSet('ysg-pushep',sub.endpoint)}}catch(_){}
}
$('#pushsw').addEventListener('change',function(){if(this.checked)pushEnable(); else pushOff()}); 

/* ---------- start ---------- */
setPreset(7); renderMeal(); applyTab();
syncSettingsInputs(); render();
start(true);
/* Arabic display for native date / time inputs (the picker itself stays native) */
(function(){
  var MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function fmtD(v){var m=/^(\d{4})-(\d\d)-(\d\d)/.exec(v); return m?(+m[3])+' '+MON[+m[2]-1]+' '+m[1]:''}
  function fmtT(v){var m=/(\d\d):(\d\d)/.exec(v.split('T')[1]||v); if(!m)return ''; var h=+m[1], ap=h>=12?'م':'ص'; h=h%12||12; return h+':'+m[2]+' '+ap}
  function txt(el){var v=el.value; if(!v)return '—'; if(el.type==='date')return fmtD(v); if(el.type==='time')return fmtT(v); return fmtD(v)+' - '+fmtT(v)}
  function wrap(el){
    if(el.hidden||el.__dtw||el.closest('.dtw'))return;
    var w=document.createElement('div'); w.className='dtw'; el.parentNode.insertBefore(w,el); w.appendChild(el);
    var sp=document.createElement('span'); sp.className='dtv'; w.appendChild(sp); el.__dtw=sp; sp.__v=null;
  }
  function tick(){
    [].forEach.call(document.querySelectorAll('input[type=date],input[type=datetime-local],input[type=time]'),function(el){
      wrap(el); var sp=el.__dtw; if(!sp)return; var k=el.type+'|'+el.value; if(sp.__v!==k){sp.__v=k; sp.textContent=txt(el); sp.classList.toggle('empty',!el.value)}
    });
  }
  tick(); setInterval(tick,400); document.addEventListener('change',tick,true); document.addEventListener('input',tick,true);
})();
/* no zoom + keep the focused field above the keyboard */
(function(){
  ['gesturestart','gesturechange','gestureend'].forEach(function(n){document.addEventListener(n,function(e){e.preventDefault()},{passive:false})});
  document.addEventListener('touchmove',function(e){if(e.touches&&e.touches.length>1)e.preventDefault()},{passive:false});
  function lift(el){
    if(!el||!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)||/^(checkbox|radio|file|range|date|time|datetime-local)$/.test(el.type||''))return;
    [250,600].forEach(function(d){setTimeout(function(){
      if(document.activeElement!==el)return;
      var r=el.getBoundingClientRect(), vv=window.visualViewport, h=vv?vv.height:window.innerHeight;
      if(r.top>h*0.12&&r.bottom<h*0.55)return;
      window.scrollBy({top:r.top-h*0.18,behavior:'smooth'});
    },d)});
  }
  document.addEventListener('focusin',function(e){lift(e.target)});
})();
/* Arabic-Indic digits typed or pasted anywhere become English digits */
(function(){
  var AR='٠١٢٣٤٥٦٧٨٩', FA='۰۱۲۳۴۵۶۷۸۹', RX=/[٠-٩۰-۹٫٬،]/;
  function conv(t){return String(t).replace(/[٠-٩]/g,function(c){return AR.indexOf(c)}).replace(/[۰-۹]/g,function(c){return FA.indexOf(c)}).replace(/٫/g,'.').replace(/٬/g,',')}
  function isField(el){return el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')}
  document.addEventListener('beforeinput',function(ev){
    var el=ev.target; if(!isField(el))return;
    var d=ev.data; if(d==null&&ev.dataTransfer)try{d=ev.dataTransfer.getData('text')}catch(e){}
    if(!d||!RX.test(d)||/^(insertCompositionText)$/.test(ev.inputType))return;
    var t=el.type; if(t==='checkbox'||t==='radio'||t==='file')return;
    ev.preventDefault(); document.execCommand('insertText',false,conv(d).replace(/،/g,'،'));
  },true);
  document.addEventListener('input',function(ev){
    var el=ev.target; if(!isField(el)||!el.value||!RX.test(el.value.replace(/،/g,'')))return;
    var t=el.type; if(t==='number'||t==='date'||t==='time'||t==='datetime-local')return;
    var pos=null; try{pos=el.selectionStart}catch(e){}
    var nv=conv(el.value); if(nv!==el.value){el.value=nv; try{if(pos!=null)el.setSelectionRange(pos,pos)}catch(e){}}
  },true);
})();
/* silent error log: crashes on this phone are kept locally and sent to the server; a long press (about one second) on the app icon in the header opens it for copying */
(function(){
  var KEY='ysg-errs', last='', lastT=0;
  function ver(){var s=document.querySelector('script[src*="app.js"]'), m=s&&/v=(\w+)/.exec(s.getAttribute('src')||''); return m?m[1]:''}
  function rec(msg,src){
    msg=String(msg||'').slice(0,300); if(!msg||/ResizeObserver|^Script error\.?$/.test(msg))return;
    var it={t:Date.now(),m:msg,s:String(src||'').slice(0,160),v:ver(),u:((navigator.userAgent.match(/OS [\d_]+/)||[''])[0])};
    try{var a=JSON.parse(localStorage.getItem(KEY)||'[]'); a.push(it); localStorage.setItem(KEY,JSON.stringify(a.slice(-30)))}catch(_){}
    var k=msg+'|'+it.s; if(k===last&&Date.now()-lastT<600000)return; last=k; lastT=Date.now();
    try{if(mode==='cloud'&&authed)api({action:'clientlog',m:it.m,s:it.s,v:it.v,u:it.u}).catch(function(){})}catch(_){}
  }
  window.addEventListener('error',function(e){rec(e.message,String(e.filename||'').split('/').pop()+':'+e.lineno+':'+e.colno)});
  window.addEventListener('unhandledrejection',function(e){var r=e.reason; rec('promise: '+((r&&r.message)||r),'')});
  function fmtT(t){var d=new Date(t),p=function(n){return String(n).padStart(2,'0')}; return p(d.getDate())+'/'+p(d.getMonth()+1)+' '+p(d.getHours())+':'+p(d.getMinutes())}
  async function show(){
    var loc=[],srv=[]; try{loc=JSON.parse(localStorage.getItem(KEY)||'[]')}catch(_){}
    try{var j=await api(null,'?errlog=1'); srv=j.log||[]}catch(_){}
    var all=srv.length?srv:loc;
    var txt=all.length?all.map(function(x){return fmtT(x.t)+' | '+(x.v||'-')+' | '+x.m+(x.s?' | '+x.s:'')+(x.u?' | '+x.u:'')}).join('\n'):'لا توجد أخطاء مسجّلة.';
    var ov=document.createElement('div'); ov.className='errov';
    ov.innerHTML='<div class="errc"><b>سجل الأعطال</b><textarea readonly dir="ltr"></textarea><div class="erra"><button type="button" data-a="copy">نسخ</button><button type="button" data-a="close">إغلاق</button></div></div>';
    var ta=ov.querySelector('textarea'); ta.value=txt; document.body.appendChild(ov);
    ov.addEventListener('click',function(e){var b=e.target.closest('button'); if(e.target===ov||(b&&b.dataset.a==='close')){ov.remove(); return}
      if(b&&b.dataset.a==='copy'){ta.select(); try{navigator.clipboard.writeText(ta.value).catch(function(){document.execCommand('copy')})}catch(_){try{document.execCommand('copy')}catch(__){}} b.textContent='تم النسخ'}});
  }
  var lpT=null, lpX=0, lpY=0;
  function lpOff(){if(lpT){clearTimeout(lpT); lpT=null}}
  function lpOn(x,y){lpOff(); lpX=x; lpY=y; lpT=setTimeout(function(){lpT=null; try{if(navigator.vibrate)navigator.vibrate(15)}catch(_){} show()},650)}
  function onLogo(e){return e.target&&e.target.closest&&e.target.closest('header.top .logo')}
  /* touch: يتحمّل رعشة الإصبع الصغيرة، ويلغي فقط عند التحريك الفعلي أو رفع الإصبع */
  document.addEventListener('touchstart',function(e){if(!onLogo(e)||!e.touches[0])return; lpOn(e.touches[0].clientX,e.touches[0].clientY)},{passive:true});
  document.addEventListener('touchmove',function(e){if(!lpT||!e.touches[0])return; if(Math.abs(e.touches[0].clientX-lpX)>14||Math.abs(e.touches[0].clientY-lpY)>14)lpOff()},{passive:true});
  document.addEventListener('touchend',lpOff,true);
  /* mouse (الكمبيوتر) */
  document.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse'||!onLogo(e))return; lpOn(e.clientX,e.clientY)});
  document.addEventListener('pointerup',function(e){if(e.pointerType==='mouse')lpOff()},true);
  document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('header.top .logo'))e.preventDefault()});
})();

/* ===== المساعد: (1) أسئلة عن بياناتك تُحسب هنا، (2) إجابات عامة جاهزة، (3) ذكاء اصطناعي مقيّد (سؤالك المكتوب فقط يُرسل، بلا أي بيانات) ===== */
(function(){
  function botIco(n){return '<svg viewBox="0 0 24 24" width="'+n+'" height="'+n+'" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8.5" width="16" height="10.5" rx="4.2"/><path d="M12 8.5V5.6"/><circle class="ba" cx="12" cy="4.4" r="1.2" fill="currentColor"/><path d="M2 12.6v2.6M22 12.6v2.6"/><circle class="be" cx="9" cy="13.2" r="1.15" fill="currentColor" stroke="none"/><circle class="be" cx="15" cy="13.2" r="1.15" fill="currentColor" stroke="none"/><path d="M9.6 16.2c.8.6 1.7.9 2.4.9s1.6-.3 2.4-.9"/></svg>'}
  var fab=document.createElement('button'); fab.id='askfab'; fab.type='button'; fab.setAttribute('aria-label','المساعد');
  fab.innerHTML=botIco(30);
  document.body.appendChild(fab);
  var pan=null, box=null, inp=null, busy=false, bd=null;
  function nrm(s){return String(s||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ؤ]/g,'و').replace(/[ئ]/g,'ي').replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-0x660)})}
  var EMERG=/(اغماء|غيبوب|تشنج|كيتون|قيء|استفراغ|ضيق نفس|مش بيفوق|فقد الوعي|dka)/;
  var DOSE=/(جرع|وحد[ةه]|وحدات|units?\b|ازاي اخد|اخد كام|كام وحد|اغير|زود |قلل |نظام الانسولين|نسبه الكارب|correction|icr)/;
  var FAQ=[
   {k:/(hba1c|تراكمي|سكر تراكمي)/,a:'التحليل التراكمي (HbA1c) بيعكس متوسط السكر خلال حوالي 2–3 شهور. بيتعمل بتحليل في المعمل، وهدفه بيحدده الدكتور المتابع.'},
   {k:/(\btir\b|الوقت في المعدل|الوقت في النطاق)/,a:'TIR هو نسبة الوقت اللي السكر فيه بين 70 و180 mg/dL. الهدف الدولي المعتاد: أكتر من 70%.'},
   {k:/(\btbr\b|الوقت تحت)/,a:'TBR هو نسبة الوقت اللي السكر فيه أقل من 70 mg/dL. الهدف الدولي المعتاد: أقل من 4%.'},
   {k:/(\btar\b|الوقت فوق)/,a:'TAR هو نسبة الوقت اللي السكر فيه أعلى من 180 mg/dL. الهدف الدولي المعتاد: أقل من 25%.'},
   {k:/(اعراض.*(هبوط|انخفاض)|علامات.*(هبوط|انخفاض)|(هبوط|انخفاض).*(اعراض|علامات))/,a:'أعراض الهبوط الشائعة: رعشة، عرق، جوع، دوخة، خفقان، صداع، تعب، أو تغيّر في المزاج. اتبع خطة الهبوط اللي كتبها الدكتور، ولو الحالة شديدة اطلب الإسعاف.'},
   {k:/(اعراض.*(ارتفاع|عالي)|علامات.*(ارتفاع|عالي)|(ارتفاع|عالي).*(اعراض|علامات))/,a:'أعراض الارتفاع الشائعة: عطش، تبوّل كتير، تعب، جفاف الفم، وتشوّش الرؤية. لو معاها قيء أو ألم بطن أو تنفس سريع كلّم الدكتور فورًا.'},
   {k:/(ظاهره الفجر|dawn)/,a:'ظاهرة الفجر: ارتفاع السكر في الصباح الباكر بسبب هرمونات بيفرزها الجسم قبل الاستيقاظ. لو بتتكرر اعرض القراءات على الدكتور.'},
   {k:/(ليبري|libre|السينسر|الحساس).*(دم|فرق|تاخير|تأخر|دقه)|(فرق|تاخير|دقه).*(ليبري|libre|السينسر|الحساس)/,a:'الحساس بيقيس السكر في السائل اللي بين الخلايا، فقراءته بتتأخر شوية عن سكر الدم، خصوصًا وقت التغيّر السريع. لو الأعراض مش مطابقة للقراءة، قِس بالإصبع.'},
   {k:/(تبديل|تغيير|تدوير).*(مكان|اماكن|الحقن)|اماكن الحقن|مكان الحقن/,a:'بنبدّل أماكن الحقن عشان نمنع تكتّلات تحت الجلد، لأنها ممكن تأثر على امتصاص الإنسولين. التطبيق بيساعدك تتابع آخر موضع.'},
   {k:/(ابيدرا|apidra|ابدرا)/,a:'الأبيدرا إنسولين سريع المفعول، بيُستخدم عادةً مع الوجبات. الجرعات بيحددها الدكتور فقط.'},
   {k:/(تريسيبا|tresiba|ترسيبا)/,a:'التريسيبا إنسولين طويل المفعول (قاعدي) بيتاخد في ميعاد ثابت يوميًا. الجرعة بيحددها الدكتور فقط.'},
   {k:/(كيتون)/,a:'الكيتونات مواد بيكوّنها الجسم لما ما يلاقيش إنسولين كفاية. لو السكر عالي مع قيء أو ألم بطن أو تنفس سريع، ده يحتاج دكتور أو طوارئ فورًا.'},
   {k:/(مريض|مرض|دور برد|عيان|سخونيه|حراره)/,a:'السكر ممكن يعلى وقت المرض. تابع القراءات أكتر، واتبع خطة المرض اللي كتبها الدكتور، واسأله قبل أي تغيير في العلاج.'},
   {k:/(رياض|تمرين|كوره)/,a:'الرياضة ممكن تخفّض السكر أثناءها وبعدها بساعات. خطة الأكل والإنسولين وقت الرياضة بيحددها الدكتور.'}
  ];
  function periodOf(q){
    if(/اسبوعين/.test(q))return {n:14,l:'آخر 14 يومًا'};
    if(/شهر/.test(q))return {n:30,l:'آخر 30 يومًا'};
    if(/(النهارد|اليوم)/.test(q))return {n:1,l:'اليوم'};
    return {n:7,l:'آخر 7 أيام'};
  }
  function slotName(k){for(var i=0;i<SLOTS.length;i++)if(SLOTS[i][0]===k)return SLOTS[i][1]; return ''}
  function dataAnswer(q){
    if(/(يعني ايه|يعني اي|معني|ايه هو|ايه هي|اشرح|اعراض|علامات|اسباب|ليه|ازاي)/.test(q))return null;
    var all=prep().filter(function(e){return e.glucose!=null});
    if(!/(قراء|سكر|متوسط|هبوط|ارتفاع|معدل|مرات|عدد|اعلي|اقل)/.test(q))return null;
    if(/(اخر|اخري)\s*(قراء|قياس|سكر)|اخر مره/.test(q)){
      if(!all.length)return 'مفيش قراءات مسجلة لسه.';
      var l=all.reduce(function(a,b){return b.d.getTime()>a.d.getTime()?b:a});
      var mins=Math.max(0,Math.round((Date.now()-l.d.getTime())/6e4)), ago=mins<60?'من '+fmt(mins)+' دقيقة':mins<1440?'من '+fmt(Math.round(mins/60))+' ساعة':'من '+fmt(Math.round(mins/1440))+' يوم';
      return 'آخر قراءة '+fmt(l.glucose)+' mg/dL ('+slotName(l.slot)+')، '+ago+'.';
    }
    var p=periodOf(q), fastOnly=/(صايم|صائم)/.test(q);
    var E=sinceDays(p.n).filter(function(e){return e.glucose!=null&&(!fastOnly||e.slot==='fast')});
    var who=fastOnly?'قراءات الصائم':'القراءات';
    if(!E.length)return 'مفيش '+who+' في '+p.l+'.';
    var v=E.map(function(e){return e.glucose}), cnt=function(c){return E.filter(function(e){return status(e.glucose,e.slot)[0]===c}).length};
    if(/متوسط/.test(q))return 'متوسط '+who+' ('+p.l+'): '+fmt(Math.round(v.reduce(function(a,b){return a+b},0)/v.length))+' mg/dL، من إجمالي '+fmt(v.length)+' قراءة.';
    if(/(هبوط|منخفض|واطي|تحت)/.test(q)&&/(كام|عدد|مرات|كم)/.test(q))return 'عدد القراءات المنخفضة ('+p.l+'): '+fmt(cnt('low'))+' من إجمالي '+fmt(E.length)+'.';
    if(/(ارتفاع|عالي|مرتفع|فوق)/.test(q)&&/(كام|عدد|مرات|كم)/.test(q))return 'عدد القراءات المرتفعة ('+p.l+'): '+fmt(cnt('high'))+' من إجمالي '+fmt(E.length)+'.';
    if(/(في المعدل|tir|داخل المعدل)/.test(q))return 'القراءات في المعدل ('+p.l+'): '+fmt(Math.round(cnt('ok')/E.length*100))+'% ('+fmt(cnt('ok'))+' من '+fmt(E.length)+').';
    if(/(اعلي|اكبر)/.test(q))return 'أعلى قراءة ('+p.l+'): '+fmt(Math.max.apply(null,v))+' mg/dL.';
    if(/(اقل|اصغر|ادني)/.test(q))return 'أقل قراءة ('+p.l+'): '+fmt(Math.min.apply(null,v))+' mg/dL.';
    if(/(عدد|كام)\s*(ال)?قراء/.test(q))return 'عدد '+who+' ('+p.l+'): '+fmt(E.length)+'.';
    return null;
  }
  var HK='ysg-askchat-v1', WELCOME='أهلًا بك. أحسب لك أرقامًا من تسجيلاتك، وأشرح معلومات عامة عن السكر. الجرعات والقرارات العلاجية من الدكتور المتابع. أساعدك في إيه؟';
  var lastDay='', lastRole='';
  function loadH(){try{var a=JSON.parse(localStorage.getItem(HK)||'[]'); if(!Array.isArray(a))return []; var lim=Date.now()-30*864e5; return a.filter(function(m){return m&&typeof m.t==='string'&&m.at>lim}).slice(-50)}catch(_){return []}}
  function saveH(a){try{localStorage.setItem(HK,JSON.stringify(a.slice(-50)))}catch(_){}}
  function pushH(r,t,n,at){var a=loadH(); a.push({r:r,t:t,n:n||'',at:at||Date.now()}); saveH(a)}
  function tmStr(ms){try{return new Date(ms).toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'})}catch(_){return ''}}
  function dayKey(ms){var d=new Date(ms); return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()}
  function dayLbl(ms){var n=Date.now(); if(dayKey(ms)===dayKey(n))return 'اليوم'; if(dayKey(ms)===dayKey(n-864e5))return 'أمس'; try{return new Date(ms).toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'})}catch(_){return ''}}
  function stamp(d,at){var e=d.querySelector(':scope > .askts'); if(!e){e=document.createElement('em'); e.className='askts'; d.appendChild(e)} e.textContent=tmStr(at||Date.now())}
  function add(txt,me,note,opt){
    opt=opt||{}; var at=opt.at||Date.now();
    var dk=dayKey(at); if(dk!==lastDay){lastDay=dk; lastRole=''; var sp=document.createElement('div'); sp.className='askday'; sp.textContent=dayLbl(at); box.appendChild(sp)}
    var r=document.createElement('div'); r.className='askr '+(me?'me':'bot');
    var d=document.createElement('div'); d.className='askb '+(me?'me':'bot'); d.textContent=txt;
    if(note){var s=document.createElement('small'); s.textContent=note; d.appendChild(s)}
    if(txt)stamp(d,at);
    if(me){r.appendChild(d)}
    else{
      var av=document.createElement('span'); av.className='askav'; av.innerHTML=botIco(17); r.appendChild(av);
      var col=document.createElement('div'); col.className='askcol';
      if(lastRole!=='b'){var nm=document.createElement('span'); nm.className='askname'; nm.textContent='مساعد السكر'; col.appendChild(nm)}
      col.appendChild(d); r.appendChild(col);
    }
    lastRole=me?'u':'b';
    box.appendChild(r); box.scrollTop=box.scrollHeight;
    if(!opt.nosave&&txt)pushH(me?'u':'b',txt,note,at);
    return d;
  }
  function restore(){
    box.innerHTML=''; lastDay=''; lastRole='';
    var h=loadH(); if(!h.length){h=[{r:'b',t:WELCOME,n:'',at:Date.now()}]; saveH(h)}
    h.forEach(function(m){add(m.t,m.r==='u',m.n,{nosave:1,at:m.at})});
  }
  async function ask(raw){
    var t=String(raw||'').trim(); if(!t||busy)return; if(t.length>300)t=t.slice(0,300);
    add(t,true); inp.value=''; var q=nrm(t);
    if(EMERG.test(q)){add('ده يحتاج دكتور أو طوارئ الآن.',false); return}
    if(DOSE.test(q)){add('ده سؤال للدكتور المتابع. مش هينفع أجاوب عن الجرعات أو تغيير العلاج.',false); return}
    var d=null; try{d=dataAnswer(q)}catch(_){}
    if(d){add(d,false,'محسوبة من تسجيلاتك'); return}
    for(var i=0;i<FAQ.length;i++)if(FAQ[i].k.test(q)){add(FAQ[i].a,false,'معلومات عامة'); return}
    busy=true; var w=add('',false,null,{nosave:1}); w.classList.add('typing'); w.innerHTML='<i></i><i></i><i></i>';
    try{
      var j=await api({action:'ask',q:t});
      w.classList.remove('typing'); if(j&&j.limited)w.textContent='وصلت للحد اليومي للأسئلة. جرّب بكرة.';
      else if(j&&j.a){w.textContent=j.a; pushH('b',j.a,'')}
      else w.textContent='مقدرش أجاوب دلوقتي.';
    }catch(e){
      w.classList.remove('typing'); w.textContent=e&&e.code==='noaikey'?'الذكاء الاصطناعي غير مفعّل بعد. الأسئلة عن بياناتك والمعلومات الجاهزة شغالة.':e&&e.code==='net'?'مفيش اتصال بالإنترنت.':'مقدرش أجاوب دلوقتي، جرّب بعد شوية.';
    }
    stamp(w); busy=false; box.scrollTop=box.scrollHeight;
  }
  function open(){
    if(!pan){
      pan=document.createElement('div'); pan.id='askp'; pan.dir='rtl'; pan.setAttribute('role','dialog'); pan.setAttribute('aria-label','المساعد'); pan.hidden=true;
      pan.innerHTML='<div class="askph"><span class="askav big">'+botIco(24)+'</span><div class="askt"><b>مساعد السكر</b><span><i class="askdot"></i>معلومات عامة · بلا جرعات</span></div><button type="button" class="askx askclr" aria-label="مسح المحادثة"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/></svg></button><button type="button" class="askx" aria-label="إغلاق"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="askmsgs"></div><div class="askchips"></div><form class="askf"><input type="text" enterkeyhint="send" maxlength="300" placeholder="اكتب سؤالك هنا" autocomplete="off"><button type="submit" aria-label="إرسال"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form><p class="askfoot">لا يغني عن الدكتور المتابع</p>';
      document.body.appendChild(pan); box=pan.querySelector('.askmsgs'); inp=pan.querySelector('input');
      pan.querySelector('.askx:not(.askclr)').addEventListener('click',close);
      var sb=pan.querySelector('.askf button'); function sync(){sb.classList.toggle('idle',!inp.value.trim())} sync(); inp.addEventListener('input',sync);
      pan.querySelector('form').addEventListener('submit',function(e){e.preventDefault(); ask(inp.value); sync()});
      var ch=pan.querySelector('.askchips'); ['آخر قراءة','متوسط السكر هذا الأسبوع','كام قراءة منخفضة في الشهر','متوسط قراءات الصائم','نسبة القراءات في المعدل','أعلى قراءة هذا الشهر','يعني إيه TIR','يعني إيه السكر التراكمي','إيه أعراض الهبوط','إيه أعراض الارتفاع','يعني إيه ظاهرة الفجر','ليه القراءة بتتأخر عن الدم'].forEach(function(s){var b=document.createElement('button'); b.type='button'; b.textContent=s; b.addEventListener('click',function(){ask(s)}); ch.appendChild(b)});
      restore();
      var ub=pan.querySelector('.askclr'); if(ub)ub.addEventListener('click',function(){askC('مسح المحادثة؟','مسح','إلغاء').then(function(ok){if(!ok)return; try{localStorage.removeItem(HK)}catch(_){} restore()})});
    }
    pan.hidden=false; document.body.classList.add('askopen'); if(!bd){bd=document.createElement('div'); bd.id='askbd'; bd.addEventListener('click',close); document.body.appendChild(bd)} bd.hidden=false;
  }
  function close(){if(pan)pan.hidden=true; if(bd)bd.hidden=true; document.body.classList.remove('askopen')}
  fab.addEventListener('click',function(){pan&&!pan.hidden?close():open()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&pan&&!pan.hidden)close()});
})();

/* swipe left on a log row / notification card (iOS style): a short swipe reveals the delete button, a full swipe deletes at once. */
(function(){
  var cur=null, pid=null, sx=0, sy=0, dx=0, base=0, lock=0, W=0, PW=88, FULL=200, opened=null, lastSw=0;
  function pick(el){return el&&el.closest?(el.closest('#log .row')||el.closest('#cslist .ncard')):null}
  function isRow(r){return r.classList.contains('row')}
  function panel(r){
    var p=r.querySelector(':scope > .swact'); if(p)return p;
    p=document.createElement('div'); p.className='swact'; p.setAttribute('dir','ltr');
    if(isRow(r))p.innerHTML='<button type="button" class="swdel" data-sw="del">حذف</button>';
    else p.innerHTML='<button type="button" class="swdel" data-sw="clr">مسح</button>';
    r.appendChild(p); return p;
  }
  function pwOf(r){return 88}
  function setX(r,x){r.style.transform=x?'translateX('+x+'px)':''; r.style.setProperty('--swx',(-x)+'px'); r.classList.toggle('swfull',-x>=FULL)}
  function closeIt(r,fast){
    if(!r)return; if(opened===r)opened=null; r.classList.remove('swopen');
    if(fast){r.classList.remove('swiping','swback'); setX(r,0); var p0=r.querySelector(':scope > .swact'); if(p0)p0.remove(); return}
    r.classList.add('swback'); setX(r,0);
    setTimeout(function(){r.classList.remove('swback'); if(!r.classList.contains('swopen')){r.classList.remove('swiping'); var p=r.querySelector(':scope > .swact'); if(p)p.remove()}},240);
  }
  function openIt(r){
    if(opened&&opened!==r)closeIt(opened); opened=r; r.classList.add('swback','swopen'); setX(r,-pwOf(r)); setTimeout(function(){r.classList.remove('swback')},240);
  }
  function doDelete(r,ask){
    var b=r.querySelector('.del'), id=b&&b.dataset.id; if(!id)return closeIt(r);
    function go(){ if(window.hap)try{window.hap()}catch(_){} removeEntry(id).then(function(){toast('تم الحذف'); render()}).catch(function(){toast('تعذّر الحذف'); openIt(r)}) }
    if(!ask){r.classList.add('swback'); setX(r,-W); go(); return}
    askC('حذف هذا التسجيل؟','حذف','إلغاء').then(function(ok){if(ok)go()});
  }
  function doClear(r,ask){
    var b=r.querySelector('.ncx'); if(!b)return closeIt(r);
    if(!ask){r.classList.add('swback'); setX(r,-W); lastSw=0; window._swOK=1; try{b.click()}finally{window._swOK=0; lastSw=Date.now()} return}
    lastSw=0; b.click(); /* normal confirm dialog */
    var t=0, iv=setInterval(function(){t++; if(!document.querySelector('.askov')||t>600){clearInterval(iv); if(r.isConnected&&r.classList.contains('swopen'))setTimeout(function(){if(r.isConnected)closeIt(r)},60)}},120);
  }
  document.addEventListener('pointerdown',function(e){
    if(e.pointerType==='mouse'||e.isPrimary===false)return;
    var r=pick(e.target);
    if(opened&&opened!==r&&!(e.target.closest&&e.target.closest('.swact')))closeIt(opened);
    if(!r||cur)return; if(e.target.closest&&e.target.closest('.swact'))return;
    if(!(isRow(r)?r.querySelector('.del'):r.querySelector('.ncx'))||r.classList.contains('swback'))return;
    cur=r; pid=e.pointerId; sx=e.clientX; sy=e.clientY; W=r.offsetWidth; PW=pwOf(r); FULL=Math.max(PW+70,W*.55); base=r.classList.contains('swopen')?-PW:0; dx=base; lock=0;
  },true);
  document.addEventListener('pointermove',function(e){
    if(!cur||e.pointerId!==pid)return;
    var mx=e.clientX-sx, my=e.clientY-sy;
    if(!lock){ if(Math.abs(mx)<8&&Math.abs(my)<8)return; lock=(Math.abs(mx)>Math.abs(my)*1.4)?1:2; if(lock===1){panel(cur); cur.classList.add('swiping'); cur.classList.remove('swback'); try{cur.setPointerCapture(pid)}catch(_){}} }
    if(lock!==1)return;
    dx=Math.max(-W,Math.min(0,base+mx)); setX(cur,dx);
  },true);
  function up(e){
    if(!cur||e.pointerId!==pid)return;
    var r=cur, was=lock; cur=null; pid=null; lock=0; if(was!==1)return;
    lastSw=Date.now(); var x=-dx;
    if(x>=FULL){isRow(r)?doDelete(r,false):doClear(r,false); return}
    if(x>=PW*.45){openIt(r); return}
    closeIt(r);
  }
  document.addEventListener('pointerup',up,true);
  document.addEventListener('pointercancel',function(e){if(!cur||e.pointerId!==pid)return; var r=cur, was=lock; cur=null; pid=null; lock=0; if(was===1)closeIt(r)},true);
  window.addEventListener('click',function(e){
    if(lastSw&&Date.now()-lastSw<400){lastSw=0; e.stopPropagation(); e.preventDefault(); return}
    var t=e.target.closest&&e.target.closest('[data-sw]'); if(!t)return;
    e.stopPropagation(); e.preventDefault();
    var r=t.closest('.row,.ncard'); if(!r)return; var a=t.dataset.sw;
    if(a==='del')doDelete(r,true);
    else if(a==='clr')doClear(r,true);
  },true);
})();


/* calendar feed link */
(function(){
  var box=$('#calbox'), sub=$('#calsub'), cp=$('#calcopy'); if(!box||!sub||!cp)return;
  var url='';
  function vis(){box.hidden=!(role==='edit'&&authed)}
  vis(); setInterval(vis,1500);
  async function getUrl(){
    if(url)return url;
    var j=await api({action:'calkey'});
    if(!j||!j.key)throw new ApiError('net');
    url=location.host+'/api/data?cal='+j.key; return url;
  }
  sub.addEventListener('click',async function(){
    try{var u=await getUrl(); location.href='webcal://'+u}
    catch(e){toast('تعذّر تجهيز الرابط. جرّب بعد شوية')}
  });
  cp.addEventListener('click',async function(){
    try{
      var u='https://'+await getUrl();
      try{await navigator.clipboard.writeText(u)}
      catch(_){var t=document.createElement('textarea'); t.value=u; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove()}
      toast('تم نسخ الرابط');
    }catch(e){toast('تعذّر تجهيز الرابط. جرّب بعد شوية')}
  });
})();
})();


(function(){var fe=document.getElementById('ferr'); if(!fe||!window.MutationObserver)return;
new MutationObserver(function(){ if(!fe.textContent.trim())return; try{fe.scrollIntoView({block:'center',behavior:'smooth'})}catch(_){} try{if(navigator.vibrate)navigator.vibrate(60)}catch(_){} }).observe(fe,{childList:true,characterData:true,subtree:true});})();

(function(){var lab,inp;
 function mk(){if(lab)return; lab=document.createElement('label'); lab.setAttribute('aria-hidden','true'); lab.setAttribute('data-hap','1'); lab.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none'; inp=document.createElement('input'); inp.type='checkbox'; inp.setAttribute('switch',''); inp.tabIndex=-1; lab.appendChild(inp); document.body.appendChild(lab)}
 window.hap=function(){try{if(navigator.vibrate){navigator.vibrate(8); return} mk(); lab.click()}catch(_){}};
 var SEL='#modebar button,#mealseg button,.presets button,.supp button,button[aria-pressed],button[aria-selected],[role=tab],[role=radio],.csall,.csdis';
 document.addEventListener('click',function(e){var t=e.target; if(!t||!t.closest||t.closest('[data-hap]'))return; if(t.closest(SEL))window.hap()},true);
 document.addEventListener('change',function(e){var t=e.target; if(!t||t.closest&&t.closest('[data-hap]'))return; if(e.isTrusted&&t.tagName==='SELECT')window.hap()},true);
 var sv=document.getElementById('save');
 if(sv){sv.addEventListener('mousedown',function(e){var a=document.activeElement; if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))e.preventDefault()});}
})();

/* number boxes: selecting the old value on focus, so the first key replaces it (in RTL the caret lands on the right and the old number was hard to delete) */
(function(){
  function isNum(el){return el&&el.tagName==='INPUT'&&el.type==='text'&&/^(decimal|numeric)$/.test(el.getAttribute('inputmode')||'')}
  function sel(el){try{el.select(); el.setSelectionRange(0,el.value.length)}catch(_){}}
  var last=null;
  document.addEventListener('focusin',function(e){var el=e.target; if(!isNum(el)||!el.value)return; last=el; setTimeout(function(){if(document.activeElement===el)sel(el)},0); setTimeout(function(){if(document.activeElement===el&&last===el)sel(el)},80)});
  ['mouseup','touchend'].forEach(function(n){document.addEventListener(n,function(e){var el=e.target; if(el===last&&isNum(el)&&document.activeElement===el){if(n==='touchend'&&e.cancelable)e.preventDefault(); sel(el); last=null}},true)});
  document.addEventListener('focusout',function(e){if(e.target===last)last=null});
})();
