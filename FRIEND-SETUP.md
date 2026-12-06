# Ninja YT — تثبيت على جهاز صاحبك (macOS)

## الخطوات
1. فك ضغط `NinjaYT-friend.zip` في مكان ثابت، مثلاً `~/Applications/NinjaYT`. ما تشغلها من Downloads لو ح تمسحها.
2. افتح Terminal وشغل:
   ```bash
   cd ~/Applications/NinjaYT && bash install.sh
   ```
   السكربت بعمل الآتي:
   - بثبت `yt-dlp` و`ffmpeg` و`python` عن طريق Homebrew.
   - بظبط مسار بايثون في الـ host حسب الجهاز، سواء Apple Silicon أو Intel.
   - بربط الـ host بـ Chrome وBrave وEdge وArc.
   - بعمل اختبار، ولازم يطلع `"ok": true`.
3. في `chrome://extensions` شغل Developer mode، وبعدين اضغط **Load unpacked** واختار فولدر `extension`.
4. اقفل Chrome كامل بـ Cmd+Q وافتحه تاني.

لو Homebrew ما مثبت، ثبته من https://brew.sh أول حاجة.

## لو لسه في ايرور في تنزيل الفيديو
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
