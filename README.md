# مختبر الفيزياء الفلكية (نسخة WebXR أولى)

## الرفع والتجربة
```bash
git init && git add . && git commit -m "First version"
git branch -M main
git remote add origin https://github.com/USERNAME/astrophysics-lab.git
git push -u origin main
```
على GitHub: Settings ← Pages ← Deploy from a branch ← main / root.
افتح `https://USERNAME.github.io/astrophysics-lab/` في متصفح Quest 3 واضغط START AR.

على الكمبيوتر: `python -m http.server` ثم افتح http://localhost:8000 (التحكم بالفأرة).

## التحكم
- أشر واضغط بإصبعيك (أو زناد اليد) لاختيار زر أو جرم، واسحب الجرم لنقله.
- اضغط بكلتا اليدين في الفراغ وباعد بينهما لتكبير العرض.

## افتراضات وحدود
- جاذبية نيوتن فقط، تكامل Velocity Verlet بخطوة متغيرة (فلا يبقى تناظرياً تماماً؛ راقب انحراف الطاقة).
- التصادم اندماج يحفظ الزخم. الثقب الأسود نيوتني بلا نسبية.
- كتلة المشتري وحجمه حقيقيان، لكن مسافته هنا 1.8 AU (الحقيقية 5.2).
- الخط يُحمّل من Google Fonts.
- غير منفّذ بعد: التطور النجمي، تطور الكواكب، المجرات، قائمة راحة اليد، التثبيت المكاني، إدخال المعاملات يدوياً.
