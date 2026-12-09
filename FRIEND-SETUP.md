# Ninja YT — طريقة التثبيت (macOS و Windows)

نفس الفولدر بشتغل على الاتنين. اتبع القسم الخاص بجهازك.

## Windows
1. فك ضغط الـ zip في مكان ثابت، مثلاً `C:\Users\<اسمك>\NinjaYT`. ما تشغلها من Downloads لو ح تمسحها.
2. اضغط دبل كليك على `install.bat`. الملف ده بعمل الآتي:
   - بلقى Python، ولو ما لقاه بثبته عن طريق winget.
   - بثبت `yt-dlp` عن طريق pip.
   - بثبت `ffmpeg` عن طريق winget، ولو ما نفع بنزل نسخة pip بدلها.
   - بسجل الـ host في الـ registry لـ Chrome وEdge وBrave.
   - بعمل اختبار، ولازم في الآخر يطلع `All good.`
3. في `chrome://extensions` شغل Developer mode، وبعدين اضغط **Load unpacked** واختار فولدر `extension`.
   لو الإضافة كانت متحملة من فولدر تاني، امسحها الأول.
4. اقفل كل نوافذ Chrome وافتحه تاني.
5. لو حصل ايرور: اضغط دبل كليك على `doctor.bat`. التقرير بيتنسخ في الـ clipboard براهو.

## macOS — الخطوات
1. فك ضغط الـ zip في مكان ثابت، مثلاً `~/Applications/NinjaYT`. ما تخليهو في Desktop ولا Documents ولا Downloads.
2. اضغط دبل كليك على **`Install.command`**.
   - لو الماك قال "cannot be opened": اضغط على الملف بالزر اليمين، واختار **Open**، وبعدين **Open** تاني.
   - بيفتح Terminal ويعمل الآتي:
     - بيربط الإضافة بـ Chrome الأول. الخطوة دي ما محتاجة بايثون.
     - بيثبت `yt-dlp` و`ffmpeg` و`python` عن طريق Homebrew.
     - بيعمل اختبار.
   - لو Homebrew ما مثبت، بيطلع ليك سطر `!!`. ثبت Homebrew من https://brew.sh، واضغط `Install.command` تاني.
3. في `chrome://extensions` شغل Developer mode، وبعدين اضغط **Load unpacked** واختار فولدر `extension`.
4. اقفل Chrome كامل بـ Cmd+Q وافتحه تاني.

## لو حصل أي ايرور
- في الـ popup بيطلع مربع أحمر **PROBLEM**، أو زر **⧉ COPY REPORT** جنب الايرور في LOG أو في قائمة Pinterest.
  اضغط **COPY REPORT** والصق التقرير للـ AI مع ملف `HANDOFF.md`. التقرير فيهو كل التفاصيل المطلوبة.
- تقرير أكمل من الـ Terminal (بينسخ نفسو في الـ clipboard براهو):
  ```bash
  cd ~/Applications/NinjaYT && bash doctor.sh
  ```

## طريقة قديمة لو التقرير ما اشتغل
خد الآتي وأديهو للـ AI (ChatGPT) مع ملف `HANDOFF.md`:
- نص الايرور من LOG في الـ popup.
- ناتج الأمرين ديل:
  ```bash
  which yt-dlp ffmpeg python3; yt-dlp --version; uname -m
  ```
- ناتج الأمر ده، وهو تجربة الـ host براهو:
  ```bash
  cd ~/Applications/NinjaYT && python3 -c "import json,struct,sys;m=json.dumps({'action':'video','url':'https://www.youtube.com/watch?v=jNQXAC9IVRw','q':'360','vf':'mp4'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" | host/ytdlp_host.py | tail -c +5
  ```

## أسباب شائعة
| الايرور | الحل |
|---|---|
| `native host not found` / LINKING أحمر | شغل `install.sh` تاني، وبعدين أعد تشغيل Chrome |
| `ffmpeg not found` / `yt-dlp not found` | `brew install ffmpeg yt-dlp` |
| `Sign in to confirm you're not a bot` / `HTTP Error 403` | `brew upgrade yt-dlp` |
| `DRM-protected` | الموقع مشفر، والتنزيل ما ممكن |
| ماك سأل عن Keychain لـ "Chrome Safe Storage" | اختار Allow، عشان المواقع المحتاجة تسجيل دخول تشتغل |

> زر ⟳ UPDATE في الإضافة بشتغل بس لو الفولدر اتنزل بـ `git clone`. مع الـ zip حدّثها بـ zip جديد، وبعد داك شغل `install.sh` تاني.
